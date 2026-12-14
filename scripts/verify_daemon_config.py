#!/usr/bin/env python3
"""
B 阶段：生产配置只读核验脚本（Python 实现 v4）

目标：检查实际运行的 Stagent daemon 进程中的 STAGENT_VERIFICATION_IMAGE 环境变量
约束：只读核验，不修改配置，不重启 daemon，不输出其他环境变量或凭据
平台：仅支持 Linux（macOS 安全失败关闭）
"""

import sys
import os
import re
from pathlib import Path
from typing import Optional, Tuple, Dict

# 预期完整镜像引用（必须字节级完全匹配）
EXPECTED_IMAGE_REF = b"ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead"
EXPECTED_DIGEST = "sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead"

# 生产进程身份特征（待 Tina 确认）
# 注意：这些值必须由 Tina 根据实际生产环境配置，当前值标记为 PLACEHOLDER
EXPECTED_UID = None  # 待确认：生产 daemon 运行的 UID
EXPECTED_USERNAME = None  # 待确认：生产 daemon 运行的用户名（如 "tina"）
EXPECTED_CWD_PATTERN = None  # 待确认：生产工作目录正则模式（如 "^/Users/[^/]+/IDE$"）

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
    
    返回:
        int: 唯一匹配的 PID
    
    异常:
        VerificationError: 未找到进程、多个候选或搜索失败
    """
    print("自动搜索 Stagent daemon 进程...")
    
    # 搜索模式：匹配可能的 daemon 进程命令行
    # 注意：这里使用简化搜索，实际生产环境应使用更精确的特征
    patterns = [
        b"daemon",
        b"stagent",
    ]
    
    candidates = []
    
    try:
        # 遍历 /proc 目录查找进程
        proc_dir = Path("/proc")
        for entry in proc_dir.iterdir():
            if not entry.name.isdigit():
                continue
            
            pid = int(entry.name)
            cmdline_file = entry / "cmdline"
            
            try:
                cmdline = cmdline_file.read_bytes()
                # 检查命令行是否匹配任一模式
                if any(pattern in cmdline for pattern in patterns):
                    candidates.append(pid)
            except (PermissionError, FileNotFoundError):
                # 进程可能已退出或无权限，跳过
                continue
                
    except Exception as e:
        raise VerificationError(f"进程搜索失败: {e}")
    
    if len(candidates) == 0:
        raise VerificationError("未找到运行中的 Stagent daemon 进程")
    
    if len(candidates) > 1:
        print(f"错误: 发现 {len(candidates)} 个候选进程")
        print(f"候选 PIDs: {candidates}")
        print("")
        print("请手动确认目标进程后使用以下命令:")
        print(f"  {sys.argv[0]} <PID>")
        print("")
        raise VerificationError("多个候选进程")
    
    return candidates[0]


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
    
    # 解析 stat 文件（格式: pid (comm) state ppid ... starttime ...）
    # 注意：comm 可能包含括号和空格，需要特殊处理
    match = re.match(r'(\d+) \((.+?)\) (\S+) (.+)', stat_content)
    if not match:
        raise VerificationError(f"无法解析进程 {pid} stat 文件")
    
    stat_fields = match.group(4).split()
    
    # starttime 是第 22 个字段（从 stat 第 4 部分开始，索引 18）
    if len(stat_fields) < 19:
        raise VerificationError(f"进程 {pid} stat 文件格式异常")
    
    identity.comm = match.group(2)
    identity.starttime = int(stat_fields[18])
    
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
    
    return identity


def verify_process_identity(identity: ProcessIdentity) -> None:
    """
    验证进程身份是否匹配生产特征
    
    参数:
        identity: 进程身份对象
    
    异常:
        VerificationError: 身份不匹配或身份特征未配置
    """
    # 检查是否配置了生产身份特征
    if EXPECTED_UID is None and EXPECTED_USERNAME is None and EXPECTED_CWD_PATTERN is None:
        raise VerificationError(
            "生产进程身份特征未配置\n"
            "说明: EXPECTED_UID、EXPECTED_USERNAME、EXPECTED_CWD_PATTERN 均为 None\n"
            "要求: 必须由 Tina 根据实际生产环境配置这些值"
        )
    
    # 验证 UID
    if EXPECTED_UID is not None:
        if identity.uid != EXPECTED_UID:
            raise VerificationError(
                f"进程 UID 不匹配\n"
                f"  实际 UID: {identity.uid}\n"
                f"  预期 UID: {EXPECTED_UID}"
            )
        print(f"✓ 进程 UID 验证通过: {identity.uid}")
    
    # 验证用户名
    if EXPECTED_USERNAME is not None:
        if identity.username != EXPECTED_USERNAME:
            raise VerificationError(
                f"进程用户名不匹配\n"
                f"  实际用户名: {identity.username}\n"
                f"  预期用户名: {EXPECTED_USERNAME}"
            )
        print(f"✓ 进程用户名验证通过: {identity.username}")
    
    # 验证工作目录
    if EXPECTED_CWD_PATTERN is not None:
        if not re.match(EXPECTED_CWD_PATTERN, identity.cwd):
            raise VerificationError(
                f"进程工作目录不匹配生产特征\n"
                f"  实际工作目录模式不符合预期"
            )
        print(f"✓ 进程工作目录验证通过")
    
    print("✓ 生产 daemon 身份验证通过")


def verify_process_still_running(identity: ProcessIdentity) -> None:
    """
    验证进程是否仍在运行且身份未改变（防止 PID 复用）
    
    参数:
        identity: 进程身份对象（包含启动时间）
    
    异常:
        VerificationError: 进程已退出或 PID 被复用
    """
    stat_file = Path(f"/proc/{identity.pid}/stat")
    try:
        stat_content = stat_file.read_text()
    except FileNotFoundError:
        raise VerificationError(f"进程 {identity.pid} 在核验期间已退出")
    except PermissionError:
        raise VerificationError(f"权限不足，无法验证进程 {identity.pid} 状态")
    
    # 重新解析启动时间
    match = re.match(r'(\d+) \((.+?)\) (\S+) (.+)', stat_content)
    if not match:
        raise VerificationError(f"无法验证进程 {identity.pid} 状态")
    
    stat_fields = match.group(4).split()
    if len(stat_fields) < 19:
        raise VerificationError(f"进程 {identity.pid} stat 文件格式异常")
    
    current_starttime = int(stat_fields[18])
    
    # 对比启动时间（进程实例标识）
    if current_starttime != identity.starttime:
        raise VerificationError(
            f"进程 {identity.pid} 在核验期间被替换（PID 复用）\n"
            f"  原始启动时间: {identity.starttime}\n"
            f"  当前启动时间: {current_starttime}"
        )


def read_target_env_variable(pid: int) -> Tuple[str, Optional[bytes]]:
    """
    从进程环境中读取目标变量（字节级精确读取）
    
    参数:
        pid: 进程 PID
    
    返回:
        Tuple[status, value]:
            status: "FOUND" / "UNSET" / "EMPTY"
            value: 变量值的原始字节（status="FOUND" 时）或 None
    
    异常:
        VerificationError: 读取失败或权限不足
    """
    environ_file = Path(f"/proc/{pid}/environ")
    
    # 检查文件是否存在
    if not environ_file.exists():
        raise VerificationError(f"进程 {pid} environ 文件不存在（进程可能已退出）")
    
    # 检查文件是否可读
    if not os.access(environ_file, os.R_OK):
        raise VerificationError(f"权限不足，无法读取进程 {pid} 环境变量")
    
    try:
        # 按字节读取整个 environ 文件
        environ_data = environ_file.read_bytes()
    except Exception as e:
        raise VerificationError(f"读取进程 {pid} 环境变量失败: {e}")
    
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
    # 验证文件可读性：检查是否至少有一个环境变量
    if len(environ_data) > 0 and b'=' in environ_data:
        return ("UNSET", None)
    else:
        # 文件为空或格式异常
        raise VerificationError(f"进程 {pid} environ 文件格式异常或为空")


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
    print("=== B 阶段：生产配置只读核验（Python v4）===")
    print(f"执行时间: {os.popen('date +\"%Y-%m-%d %H:%M:%S %Z\"').read().strip()}")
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
