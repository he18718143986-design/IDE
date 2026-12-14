#!/usr/bin/env python3
"""
B 阶段：生产配置只读核验脚本（Python 实现 v5）

目标：检查实际运行的 Stagent daemon 进程中的 STAGENT_VERIFICATION_IMAGE 环境变量
约束：只读核验，不修改配置，不重启 daemon，不输出其他环境变量或凭据
平台：仅支持 Linux（macOS 安全失败关闭）

v5 修订（2026-12-14）：
- 修复 P0-1: f-string 语法错误，使用 datetime 替代外部命令
- 修复 P0-3: 收紧自动进程搜索，要求明确身份特征
- 修复 P0-4: 重新设计进程身份验证，要求足够的独立特征
- 修复 P1-1: 修正 /proc/PID/stat comm 字段解析
- 修复 P1-2: 修正 PID 复用防护声明，不过度保证
- 修复 P1-5: 区分空环境与读取错误
"""

import sys
import os
import re
from pathlib import Path
from typing import Optional, Tuple, List
from datetime import datetime, timezone

# 预期完整镜像引用（必须字节级完全匹配）
EXPECTED_IMAGE_REF = b"ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead"
EXPECTED_DIGEST = "sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead"

# 生产进程身份特征（待 Tina 确认）
# v5 要求：UID 和用户名本质是同一证据，必须配置至少两个独立特征
# 推荐组合：(UID + 工作目录) 或 (用户名 + 工作目录 + 可执行文件路径)
EXPECTED_UID = None  # 待确认：生产 daemon 运行的 UID
EXPECTED_USERNAME = None  # 待确认：生产 daemon 运行的用户名
EXPECTED_CWD_PATTERN = None  # 待确认：生产工作目录正则模式（必须 ^ 锚定）
EXPECTED_EXE_PATTERN = None  # 待确认：可执行文件路径正则模式（可选，增强身份验证）

# 环境变量名称
TARGET_ENV_VAR = b"STAGENT_VERIFICATION_IMAGE"


class VerificationError(Exception):
    """核验错误基类"""
    pass


class ProcessIdentity:
    """进程身份标识"""
    def __init__(self, pid: int):
        self.pid = pid
        self.uid: Optional[int] = None
        self.username: Optional[str] = None
        self.cwd: Optional[str] = None
        self.exe: Optional[str] = None  # 可执行文件路径
        self.starttime: Optional[int] = None  # 进程启动时间（jiffies）
        self.comm: Optional[str] = None  # 进程命令名称（不含参数）
        
    def __repr__(self):
        return f"ProcessIdentity(pid={self.pid}, uid={self.uid}, starttime={self.starttime})"


def verify_platform() -> None:
    """验证操作系统平台（仅支持 Linux）"""
    if sys.platform != "linux":
        print(f"平台: {sys.platform}")
        print("限制: 此脚本仅支持 Linux 平台")
        print("说明: macOS 无法在安全边界内读取进程环境变量")
        print("建议: 在 Linux 环境验证生产配置")
        print("结果: NOT VERIFIED / UNREADABLE (平台限制)")
        sys.exit(0)


def parse_pid_argument(args: list) -> Optional[int]:
    """
    解析 PID 参数
    
    返回:
        int: 有效的 PID
        None: 无参数（需要自动搜索）
    
    异常:
        ValueError: PID 格式无效
    """
    if len(args) < 2:
        return None
    
    if len(args) > 2:
        raise ValueError("参数过多，只接受一个 PID 参数")
    
    pid_str = args[1]
    
    # 验证 PID 格式（必须是正整数，不接受 0）
    if not pid_str.isdigit():
        raise ValueError(f"无效的 PID 格式: {pid_str}（必须是正整数）")
    
    pid = int(pid_str)
    if pid <= 0:
        raise ValueError(f"无效的 PID: {pid}（必须大于 0）")
    
    return pid


def auto_discover_daemon() -> int:
    """
    自动搜索 Stagent daemon 进程
    
    v5 修订：收紧搜索条件，要求明确身份特征
    - 必须同时匹配 "daemon" 和特定路径模式
    - 拒绝模糊匹配，优先要求手动指定 PID
    
    返回:
        int: 唯一匹配的 PID
    
    异常:
        VerificationError: 未找到进程、多个候选或搜索失败
    """
    print("自动搜索 Stagent daemon 进程...")
    print("注意: 自动搜索风险较高，建议手动指定 PID")
    print("")
    
    # v5 收紧搜索条件：必须同时满足多个特征
    # 1. cmdline 包含 "daemon"
    # 2. 可执行文件路径包含 "node" 或 "tsx"（Node.js 或 TypeScript 运行时）
    # 3. 工作目录看起来像项目目录（包含 "IDE" 或 "stagent"）
    
    candidates: List[Tuple[int, str, str]] = []  # (pid, exe, cwd)
    skipped_no_permission = 0
    
    try:
        # 遍历 /proc 目录查找进程
        proc_dir = Path("/proc")
        for entry in proc_dir.iterdir():
            if not entry.name.isdigit():
                continue
            
            pid = int(entry.name)
            cmdline_file = entry / "cmdline"
            exe_link = entry / "exe"
            cwd_link = entry / "cwd"
            
            try:
                # 读取命令行
                cmdline = cmdline_file.read_bytes()
                if b"daemon" not in cmdline:
                    continue
                
                # 读取可执行文件路径
                try:
                    exe = str(exe_link.resolve())
                except (FileNotFoundError, PermissionError):
                    # 进程可能已退出或无权限
                    skipped_no_permission += 1
                    continue
                
                # 读取工作目录
                try:
                    cwd = str(cwd_link.resolve())
                except (FileNotFoundError, PermissionError):
                    skipped_no_permission += 1
                    continue
                
                # v5 严格验证：可执行文件必须是 Node.js 或 TypeScript 运行时
                if not (("node" in exe.lower()) or ("tsx" in exe.lower())):
                    continue
                
                # v5 严格验证：工作目录必须看起来像项目目录
                cwd_lower = cwd.lower()
                if not (("ide" in cwd_lower) or ("stagent" in cwd_lower)):
                    continue
                
                # 通过所有验证，加入候选
                candidates.append((pid, exe, cwd))
                
            except (PermissionError, FileNotFoundError):
                # 进程可能已退出或无权限，跳过
                skipped_no_permission += 1
                continue
                
    except Exception as e:
        raise VerificationError(f"进程搜索失败: {e}")
    
    if skipped_no_permission > 0:
        print(f"跳过 {skipped_no_permission} 个无权限读取的进程")
        print("")
    
    if len(candidates) == 0:
        raise VerificationError(
            "未找到运行中的 Stagent daemon 进程\n"
            "搜索条件：cmdline 包含 'daemon'，exe 包含 'node'/'tsx'，cwd 包含 'ide'/'stagent'\n"
            "建议：手动确认进程后使用 PID 参数"
        )
    
    if len(candidates) > 1:
        print(f"错误: 发现 {len(candidates)} 个候选进程")
        print("")
        for pid, exe, cwd in candidates:
            print(f"  PID {pid}:")
            print(f"    exe: {exe}")
            print(f"    cwd: {cwd}")
        print("")
        print("请手动确认目标进程后使用以下命令:")
        print(f"  {sys.argv[0]} <PID>")
        print("")
        raise VerificationError("多个候选进程（无法自动选择）")
    
    pid, exe, cwd = candidates[0]
    print(f"找到唯一匹配进程:")
    print(f"  PID: {pid}")
    print(f"  exe: {exe}")
    print(f"  cwd: {cwd}")
    return pid


def read_process_identity(pid: int) -> ProcessIdentity:
    """
    读取进程身份标识
    
    参数:
        pid: 进程 PID
    
    返回:
        ProcessIdentity: 进程身份对象
    
    异常:
        VerificationError: 进程不存在或无法读取身份信息
    """
    identity = ProcessIdentity(pid)
    
    # 读取 /proc/<pid>/stat 获取进程启动时间和命令名称
    stat_file = Path(f"/proc/{pid}/stat")
    try:
        stat_content = stat_file.read_text()
    except FileNotFoundError:
        raise VerificationError(f"进程 {pid} 不存在或已退出")
    except PermissionError:
        raise VerificationError(f"权限不足，无法读取进程 {pid} 信息")
    
    # v5 修复 P1-1: 按最后一个右括号解析 comm 字段
    # 格式: pid (comm) state ppid ... starttime ...
    # comm 可能包含括号和空格，必须找到最后一个 ) 作为边界
    try:
        # 找到第一个左括号
        left_paren = stat_content.index('(')
        # 找到最后一个右括号
        right_paren = stat_content.rindex(')')
        
        # 提取 pid、comm 和剩余字段
        pid_str = stat_content[:left_paren].strip()
        comm = stat_content[left_paren+1:right_paren]
        remaining = stat_content[right_paren+1:].strip()
        
        # 解析剩余字段
        stat_fields = remaining.split()
        
        # starttime 是第 22 个字段（从 stat 文件整体算），即剩余部分的第 20 个字段（索引 19）
        # 剩余部分：state ppid pgrp session tty_nr tpgid flags minflt cminflt majflt cmajflt
        #          utime stime cutime cstime priority nice num_threads itrealvalue starttime ...
        # state=0, ppid=1, ..., starttime=19
        if len(stat_fields) < 20:
            raise VerificationError(f"进程 {pid} stat 文件格式异常")
        
        identity.comm = comm
        identity.starttime = int(stat_fields[19])
        
    except (ValueError, IndexError) as e:
        raise VerificationError(f"无法解析进程 {pid} stat 文件: {e}")
    
    # 读取 /proc/<pid>/status 获取 UID
    status_file = Path(f"/proc/{pid}/status")
    try:
        status_content = status_file.read_text()
        for line in status_content.splitlines():
            if line.startswith("Uid:"):
                # Uid: Real Effective SavedSet Filesystem
                uid_values = line.split()[1:]
                identity.uid = int(uid_values[0])  # 使用 Real UID
                break
    except (FileNotFoundError, PermissionError):
        raise VerificationError(f"无法读取进程 {pid} UID")
    
    # 读取用户名
    if identity.uid is not None:
        try:
            import pwd
            identity.username = pwd.getpwuid(identity.uid).pw_name
        except KeyError:
            identity.username = f"uid:{identity.uid}"
    
    # 读取工作目录
    cwd_link = Path(f"/proc/{pid}/cwd")
    try:
        identity.cwd = str(cwd_link.resolve())
    except (FileNotFoundError, PermissionError):
        raise VerificationError(f"无法读取进程 {pid} 工作目录")
    
    # v5 新增：读取可执行文件路径
    exe_link = Path(f"/proc/{pid}/exe")
    try:
        identity.exe = str(exe_link.resolve())
    except (FileNotFoundError, PermissionError):
        # 可执行文件路径不是强制要求，记录为 None
        identity.exe = None
    
    return identity


def verify_process_identity(identity: ProcessIdentity) -> None:
    """
    验证进程身份是否匹配生产特征
    
    v5 修订：要求至少两个独立身份特征
    - UID 和用户名本质是同一证据，不能单独作为充分凭据
    - 工作目录单独不足以证明生产身份
    - 推荐组合：(UID + 工作目录) 或 (用户名 + 工作目录 + 可执行文件)
    
    参数:
        identity: 进程身份对象
    
    异常:
        VerificationError: 身份不匹配或身份特征未配置
    """
    # 统计已配置的独立身份特征数量
    configured_features = []
    
    # 特征 1: UID（如果配置）
    uid_configured = EXPECTED_UID is not None
    if uid_configured:
        configured_features.append("UID")
    
    # 特征 2: 用户名（如果配置且 UID 未配置，才算独立特征）
    username_configured = EXPECTED_USERNAME is not None
    if username_configured and not uid_configured:
        configured_features.append("用户名")
    
    # 特征 3: 工作目录（独立特征）
    cwd_configured = EXPECTED_CWD_PATTERN is not None
    if cwd_configured:
        configured_features.append("工作目录")
    
    # 特征 4: 可执行文件路径（独立特征，可选）
    exe_configured = EXPECTED_EXE_PATTERN is not None
    if exe_configured:
        configured_features.append("可执行文件")
    
    # v5 要求：至少配置两个独立身份特征
    if len(configured_features) < 2:
        raise VerificationError(
            f"生产进程身份特征不足\n"
            f"  已配置特征: {configured_features if configured_features else '无'}\n"
            f"  要求: 至少配置两个独立特征\n"
            f"  说明: UID 和用户名本质是同一证据，不算两个独立特征\n"
            f"  推荐组合:\n"
            f"    - UID + 工作目录\n"
            f"    - 用户名 + 工作目录 + 可执行文件\n"
            f"    - UID + 工作目录 + 可执行文件"
        )
    
    print(f"身份特征验证: 已配置 {len(configured_features)} 个独立特征")
    print(f"  特征列表: {', '.join(configured_features)}")
    print("")
    
    # 验证 UID
    if uid_configured:
        if identity.uid != EXPECTED_UID:
            raise VerificationError(
                f"进程 UID 不匹配\n"
                f"  实际 UID: {identity.uid}\n"
                f"  预期 UID: {EXPECTED_UID}"
            )
        print(f"✓ 进程 UID 验证通过: {identity.uid}")
    
    # 验证用户名
    if username_configured:
        if identity.username != EXPECTED_USERNAME:
            raise VerificationError(
                f"进程用户名不匹配\n"
                f"  实际用户名: {identity.username}\n"
                f"  预期用户名: {EXPECTED_USERNAME}"
            )
        print(f"✓ 进程用户名验证通过: {identity.username}")
    
    # 验证工作目录
    if cwd_configured:
        if not re.match(EXPECTED_CWD_PATTERN, identity.cwd):
            raise VerificationError(
                f"进程工作目录不匹配生产特征\n"
                f"  工作目录模式不符合预期"
            )
        print(f"✓ 进程工作目录验证通过")
    
    # v5 新增：验证可执行文件路径
    if exe_configured:
        if identity.exe is None:
            raise VerificationError(
                f"无法读取进程可执行文件路径\n"
                f"  需要验证可执行文件但读取失败"
            )
        if not re.match(EXPECTED_EXE_PATTERN, identity.exe):
            raise VerificationError(
                f"进程可执行文件路径不匹配生产特征\n"
                f"  可执行文件模式不符合预期"
            )
        print(f"✓ 进程可执行文件验证通过")
    
    print("✓ 生产 daemon 身份验证通过")
    print(f"  已验证 {len(configured_features)} 个独立身份特征")


def verify_process_still_running(identity: ProcessIdentity) -> None:
    """
    验证进程是否仍在运行且身份未改变（辅助防护 PID 复用）
    
    v5 修正 P1-2: starttime 是有用的辅助标识，但不能绝对保证无碰撞
    - starttime 单位是 jiffies，同一启动时刻可能有多个进程
    - 此检查降低 PID 复用风险，但不能宣称绝对防护
    - 结合进程身份验证使用，提供合理的实例识别
    
    参数:
        identity: 进程身份对象（包含启动时间）
    
    异常:
        VerificationError: 进程已退出或 PID 被复用（高概率）
    """
    stat_file = Path(f"/proc/{identity.pid}/stat")
    try:
        stat_content = stat_file.read_text()
    except FileNotFoundError:
        raise VerificationError(f"进程 {identity.pid} 在核验期间已退出")
    except PermissionError:
        raise VerificationError(f"权限不足，无法验证进程 {identity.pid} 状态")
    
    # v5 使用修正后的 stat 解析方法
    try:
        left_paren = stat_content.index('(')
        right_paren = stat_content.rindex(')')
        remaining = stat_content[right_paren+1:].strip()
        stat_fields = remaining.split()
        
        if len(stat_fields) < 20:
            raise VerificationError(f"进程 {identity.pid} stat 文件格式异常")
        
        current_starttime = int(stat_fields[19])
        
    except (ValueError, IndexError) as e:
        raise VerificationError(f"无法验证进程 {identity.pid} 状态: {e}")
    
    # 对比启动时间（进程实例辅助标识）
    if current_starttime != identity.starttime:
        raise VerificationError(
            f"进程 {identity.pid} 在核验期间被替换（高概率 PID 复用）\n"
            f"  原始启动时间: {identity.starttime} jiffies\n"
            f"  当前启动时间: {current_starttime} jiffies\n"
            f"  说明: starttime 变化表明进程实例已改变"
        )


def read_target_env_variable(pid: int) -> Tuple[str, Optional[bytes]]:
    """
    从进程环境中读取目标变量（字节级精确读取）
    
    v5 修复 P1-5: 区分空环境与读取错误
    
    参数:
        pid: 进程 PID
    
    返回:
        Tuple[status, value]:
            status: "FOUND" / "UNSET" / "EMPTY" / "EMPTY_ENV"
            value: 变量值的原始字节（status="FOUND" 时）或 None
    
    异常:
        VerificationError: 读取失败或权限不足
    """
    environ_file = Path(f"/proc/{pid}/environ")
    
    # 检查文件是否存在
    if not environ_file.exists():
        raise VerificationError(f"进程 {pid} environ 文件不存在（进程可能已退出）")
    
    # v5 修复 P1-4: 以实际读取结果为准，不完全依赖 os.access()
    try:
        # 按字节读取整个 environ 文件
        environ_data = environ_file.read_bytes()
    except PermissionError:
        raise VerificationError(f"权限不足，无法读取进程 {pid} 环境变量")
    except Exception as e:
        raise VerificationError(f"读取进程 {pid} 环境变量失败: {e}")
    
    # v5 修复 P1-5: 区分空环境与读取错误
    # 空环境（长度为 0）是合法状态，不是错误
    if len(environ_data) == 0:
        return ("EMPTY_ENV", None)
    
    # 解析环境变量（null 分隔）
    # 格式: VAR1=value1\0VAR2=value2\0...
    env_entries = environ_data.split(b'\0')
    
    # 查找目标变量
    target_prefix = TARGET_ENV_VAR + b'='
    
    for entry in env_entries:
        if entry.startswith(target_prefix):
            # 找到目标变量
            value = entry[len(target_prefix):]
            
            if len(value) == 0:
                # 变量存在但值为空
                return ("EMPTY", None)
            
            # 变量存在且有值
            return ("FOUND", value)
    
    # 变量不存在
    # environ 有内容但不包含目标变量
    return ("UNSET", None)


def verify_image_reference(value: bytes) -> Tuple[str, str]:
    """
    验证镜像引用是否完全匹配预期值
    
    参数:
        value: 变量值的原始字节
    
    返回:
        Tuple[status, reason]:
            status: "VERIFIED" / "NOT_VERIFIED"
            reason: 失败原因（如 "INVALID_FORMAT" / "DIGEST_MISMATCH" 等）
    """
    # 字节级精确匹配（唯一 VERIFIED 条件）
    if value == EXPECTED_IMAGE_REF:
        return ("VERIFIED", "")
    
    # 不匹配，进行分类诊断（不输出实际变量值）
    
    # 检查是否包含换行或其他控制字符
    if b'\n' in value or b'\r' in value or any(b < 32 and b != 0 for b in value):
        return ("NOT_VERIFIED", "CONTAINS_CONTROL_CHARS")
    
    # 检查是否使用 @sha256: digest 格式
    if b'@sha256:' not in value:
        return ("NOT_VERIFIED", "INVALID_FORMAT")
    
    # 检查仓库和镜像名称
    if not value.startswith(b'ghcr.io/he18718143986-design/ide-verification@'):
        return ("NOT_VERIFIED", "INVALID_REPOSITORY")
    
    # 仓库和名称正确但完整引用不匹配，说明 digest 不一致
    return ("NOT_VERIFIED", "DIGEST_MISMATCH")


def main():
    """主函数"""
    # v5 修复 P0-1: 使用 datetime 替代外部命令
    exec_time = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S %Z")
    
    print("=== B 阶段：生产配置只读核验（Python v5）===")
    print(f"执行时间: {exec_time}")
    print("")
    
    try:
        # 步骤 0: 验证平台
        verify_platform()
        
        # 步骤 1: 定位进程
        print("步骤 1: 定位实际运行的 Stagent daemon 进程")
        print("---")
        
        try:
            pid = parse_pid_argument(sys.argv)
        except ValueError as e:
            print(f"错误: {e}")
            print("结果: NOT VERIFIED / INVALID_INPUT")
            sys.exit(1)
        
        if pid is None:
            # 自动搜索
            try:
                pid = auto_discover_daemon()
                print(f"找到唯一匹配进程: PID={pid}")
            except VerificationError as e:
                print(f"状态: {e}")
                print("结果: NOT VERIFIED / UNREADABLE (无法确认实际生产进程配置)")
                sys.exit(0)
        else:
            print(f"使用手动指定的 PID: {pid}")
        
        print("")
        
        # 步骤 2: 读取并验证进程身份
        print("步骤 2: 验证生产 daemon 身份")
        print("---")
        
        try:
            identity = read_process_identity(pid)
        except VerificationError as e:
            print(f"错误: {e}")
            print("结果: NOT VERIFIED / UNREADABLE (进程身份不明)")
            sys.exit(0)
        
        try:
            verify_process_identity(identity)
        except VerificationError as e:
            print(f"错误: {e}")
            print("结果: NOT VERIFIED / IDENTITY_MISMATCH (进程身份不匹配)")
            sys.exit(0)
        
        print("")
        
        # 步骤 3: 读取环境变量
        print("步骤 3: 读取 STAGENT_VERIFICATION_IMAGE 环境变量")
        print("---")
        
        try:
            status, value = read_target_env_variable(pid)
        except VerificationError as e:
            print(f"错误: {e}")
            print("结果: NOT VERIFIED / UNREADABLE (读取失败)")
            sys.exit(0)
        
        if status == "UNSET":
            print("状态: 变量不存在")
            print("结果: NOT VERIFIED / UNSET (环境变量未设置)")
            sys.exit(0)
        
        if status == "EMPTY":
            print("状态: 变量存在但值为空")
            print("结果: NOT VERIFIED / EMPTY (变量值为空)")
            sys.exit(0)
        
        # v5 新增：处理空环境状态
        if status == "EMPTY_ENV":
            print("状态: 进程环境为空（无任何环境变量）")
            print("结果: NOT VERIFIED / EMPTY_ENV (空环境)")
            sys.exit(0)
        
        print("✓ 变量读取成功")
        
        # 步骤 3.5: 验证进程在读取期间未退出或被替换
        try:
            verify_process_still_running(identity)
        except VerificationError as e:
            print(f"错误: {e}")
            print("结果: NOT VERIFIED / UNREADABLE (PID 复用风险)")
            sys.exit(0)
        
        print("")
        
        # 步骤 4: 验证镜像引用
        print("步骤 4: 验证完整镜像引用")
        print("---")
        
        result_status, reason = verify_image_reference(value)
        
        if result_status == "VERIFIED":
            print("✓ 镜像引用完全匹配（字节级精确）")
            print("")
            print("结果: VERIFIED")
            print("")
            print("=== 核验成功 ===")
            print(f"- 目标进程: PID={pid}")
            print(f"- 进程用户: {identity.username} (UID {identity.uid})")
            print(f"- 配置状态: 变量存在、完整镜像引用匹配")
            print(f"- 镜像仓库: ghcr.io/he18718143986-design/ide-verification")
            print(f"- Digest: {EXPECTED_DIGEST}")
            print("")
            print("注意: 此核验基于 /proc/<pid>/environ，反映进程初始环境区域")
            print("      不能无条件证明进程运行期间通过 API 修改后的环境状态")
            sys.exit(0)
        else:
            print("✗ 镜像引用不匹配")
            print(f"诊断: {reason}")
            print(f"结果: NOT VERIFIED / {reason}")
            sys.exit(0)
            
    except KeyboardInterrupt:
        print("\n\n核验被用户中断")
        sys.exit(130)
    except Exception as e:
        print(f"\n\n未预期的错误: {e}")
        print("结果: NOT VERIFIED / INTERNAL_ERROR")
        sys.exit(1)


if __name__ == "__main__":
    main()
