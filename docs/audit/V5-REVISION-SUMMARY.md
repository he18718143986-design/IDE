# v5 修订总结

**版本**: v5 (Python 实现)  
**修订时间**: 2026-12-14  
**修订原因**: v4 独立安全审查发现 5 个 P0 阻断问题和 6 个 P1 问题  
**审查者**: Tina  
**审查结论**: v4 `REQUIRES_REVISION`  

---

## 修订概述

v5 是基于 Tina 独立安全审查的完整修订版本，不是 v4 的增量补丁。

**修订原则**:
- 一次性修复所有 P0 和 P1 问题
- 重新核对所有安全声明与实际实现
- 保留 v4 分支作为审计记录
- v5 需要重新进行独立审查

---

## P0 阻断问题修复

### P0-1: Python f-string 语法错误 ✅ 已修复

**v4 问题**:
```python
print(f"执行时间: {os.popen('date +\"%Y-%m-%d %H:%M:%S %Z\"').read().strip()}")
```
- f-string 内部使用反斜杠转义
- Python 3.7-3.11 语法错误，程序无法启动

**v5 修复**:
```python
from datetime import datetime, timezone

exec_time = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S %Z")
print(f"执行时间: {exec_time}")
```
- 使用标准库 `datetime`
- 完全删除外部命令调用
- 兼容 Python 3.7+

**修改位置**: `verify_daemon_config.py` 第 1-19 行（import）、第 400-404 行（main）

---

### P0-2: Shell wrapper 错误处理失效 ✅ 已修复

**v4 问题**:
```bash
set -euo pipefail
# ...
python3 "$PYTHON_SCRIPT" "$1"
RESULT=$?
```
- `set -e` 导致 Python 返回非零时直接终止
- 后续错误处理和退出码汇总不工作

**v5 修复**:
```bash
# v5: 移除 set -e，改用显式错误检查
set -uo pipefail

# 使用条件判断包裹 Python 调用
RESULT=0
if [[ $# -gt 0 ]]; then
    if python3 "$PYTHON_SCRIPT" "$1"; then
        RESULT=0
    else
        RESULT=$?
    fi
else
    if python3 "$PYTHON_SCRIPT"; then
        RESULT=0
    else
        RESULT=$?
    fi
fi
```
- 移除 `set -e`
- 条件判断包裹 Python 调用
- 可靠捕获退出码

**修改位置**: `B-production-config-verify-v5.sh` 第 11-13 行、第 51-67 行

---

### P0-3: 自动进程搜索条件过于宽泛 ✅ 已修复

**v4 问题**:
```python
patterns = [b"daemon", b"stagent"]
if any(pattern in cmdline for pattern in patterns):
    candidates.append(pid)
```
- 只匹配 `b"daemon"` 或 `b"stagent"`
- 未验证可执行文件身份
- 开发/测试/无关进程被纳入候选

**v5 修复**:
```python
# 必须同时满足多个特征:
# 1. cmdline 包含 "daemon"
# 2. exe 包含 "node" 或 "tsx"（Node.js 或 TypeScript 运行时）
# 3. cwd 包含 "IDE" 或 "stagent"（项目目录）

if b"daemon" not in cmdline:
    continue

exe = str(exe_link.resolve())
if not (("node" in exe.lower()) or ("tsx" in exe.lower())):
    continue

cwd = str(cwd_link.resolve())
if not (("ide" in cwd.lower()) or ("stagent" in cwd.lower())):
    continue

candidates.append((pid, exe, cwd))
```
- 要求同时匹配三个特征
- 验证可执行文件路径
- 验证工作目录
- 统计跳过的无权限进程

**修改位置**: `verify_daemon_config.py` 第 68-157 行（`auto_discover_daemon`）

---

### P0-4: 进程身份验证不足 ✅ 已修复

**v4 问题**:
```python
if EXPECTED_UID is None and EXPECTED_USERNAME is None and EXPECTED_CWD_PATTERN is None:
    raise VerificationError(...)
```
- 只要求至少一个特征
- UID 和用户名本质是同一证据
- 工作目录单独不足以证明生产身份

**v5 修复**:
```python
# 统计已配置的独立身份特征数量
configured_features = []

# 特征 1: UID
uid_configured = EXPECTED_UID is not None
if uid_configured:
    configured_features.append("UID")

# 特征 2: 用户名（仅当 UID 未配置时才算独立特征）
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
        f"  推荐组合:\n"
        f"    - UID + 工作目录\n"
        f"    - 用户名 + 工作目录 + 可执行文件"
    )
```
- 要求至少两个独立身份特征
- UID 和用户名不算两个独立特征
- 新增可执行文件路径验证（可选）
- 明确推荐组合

**修改位置**: `verify_daemon_config.py` 第 20-25 行（配置）、第 232-317 行（`verify_process_identity`）

---

### P0-5: 文档与实现不一致 ✅ 已修复

**v4 问题**:
- 文档宣称"不执行外部命令"
- 实际调用 `os.popen('date ...')`
- 安全声明与实际实现不符

**v5 修复**:
- 删除所有外部命令调用（P0-1 已修复）
- 只使用 Python 标准库
- 重新编写 v5 修订说明（本文档）
- 明确区分 v5 与 v4 的差异

**修改位置**: 
- Python 脚本：删除 `os.popen()` 调用
- 文档：创建 `V5-REVISION-SUMMARY.md`

---

## P1 高/中优先级问题修复

### P1-1: /proc/PID/stat comm 字段解析边界风险 ✅ 已修复

**v4 问题**:
```python
match = re.match(r'(\d+) \((.+?)\) (\S+) (.+)', stat_content)
```
- 使用非贪婪匹配 `(.+?)`
- comm 包含 `)` 时可能提前终止

**v5 修复**:
```python
# 找到第一个左括号
left_paren = stat_content.index('(')
# 找到最后一个右括号
right_paren = stat_content.rindex(')')

# 提取 pid、comm 和剩余字段
comm = stat_content[left_paren+1:right_paren]
remaining = stat_content[right_paren+1:].strip()
stat_fields = remaining.split()

# starttime 是剩余部分的第 20 个字段（索引 19）
identity.starttime = int(stat_fields[19])
```
- 按最后一个右括号解析
- 正确处理 comm 包含括号的情况

**修改位置**: `verify_daemon_config.py` 第 160-186 行（`read_process_identity`）、第 341-355 行（`verify_process_still_running`）

---

### P1-2: PID 复用防护声明修正 ✅ 已修复

**v4 问题**:
- 文档宣称"PID 复用后必定不同"
- starttime 单位是 jiffies，不能绝对保证无碰撞

**v5 修正**:
```python
"""
v5 修正 P1-2: starttime 是有用的辅助标识，但不能绝对保证无碰撞
- starttime 单位是 jiffies，同一启动时刻可能有多个进程
- 此检查降低 PID 复用风险，但不能宣称绝对防护
- 结合进程身份验证使用，提供合理的实例识别
"""

# 对比启动时间（进程实例辅助标识）
if current_starttime != identity.starttime:
    raise VerificationError(
        f"进程 {identity.pid} 在核验期间被替换（高概率 PID 复用）\n"
        f"  说明: starttime 变化表明进程实例已改变"
    )
```
- 修正函数文档字符串
- 修正错误消息（"高概率 PID 复用"而非"绝对 PID 复用"）
- 明确说明辅助标识性质

**修改位置**: `verify_daemon_config.py` 第 320-367 行（`verify_process_still_running`）

---

### P1-3: 自动搜索跳过逻辑 ✅ 已修复

**v4 问题**:
- 跳过无权限进程
- 未统计跳过数量
- 可能导致错误的"唯一匹配"判断

**v5 修复**:
```python
skipped_no_permission = 0

# 在搜索循环中
except (PermissionError, FileNotFoundError):
    skipped_no_permission += 1
    continue

# 搜索完成后
if skipped_no_permission > 0:
    print(f"跳过 {skipped_no_permission} 个无权限读取的进程")
    print("")
```
- 统计跳过的进程数量
- 向用户报告跳过情况
- 提醒可能存在未检查的候选

**修改位置**: `verify_daemon_config.py` 第 73-157 行（`auto_discover_daemon`）

---

### P1-4: os.access() 可靠性问题 ✅ 已修复

**v4 问题**:
```python
if not os.access(environ_file, os.R_OK):
    raise VerificationError(...)

environ_data = environ_file.read_bytes()
```
- `os.access()` 不能保证后续读取成功
- 存在 TOCTOU（time-of-check-time-of-use）竞态

**v5 修复**:
```python
# v5 修复 P1-4: 以实际读取结果为准
try:
    environ_data = environ_file.read_bytes()
except PermissionError:
    raise VerificationError(f"权限不足，无法读取进程 {pid} 环境变量")
except Exception as e:
    raise VerificationError(f"读取进程 {pid} 环境变量失败: {e}")
```
- 移除 `os.access()` 检查
- 直接尝试读取，捕获实际异常
- 以实际读取结果为准

**修改位置**: `verify_daemon_config.py` 第 370-412 行（`read_target_env_variable`）

---

### P1-5: 空环境误分类 ✅ 已修复

**v4 问题**:
```python
# 文件为空或格式异常
if len(environ_data) > 0 and b'=' in environ_data:
    return ("UNSET", None)
else:
    raise VerificationError("environ 文件格式异常或为空")
```
- 合法空环境被当作格式异常
- 无法区分 EMPTY_ENV 与 READ_ERROR

**v5 修复**:
```python
# v5 修复 P1-5: 区分空环境与读取错误
if len(environ_data) == 0:
    return ("EMPTY_ENV", None)

# 解析环境变量...
# 变量不存在
return ("UNSET", None)
```
- 明确区分三种状态：
  - `EMPTY_ENV`: 进程环境为空（合法状态）
  - `UNSET`: environ 有内容但不包含目标变量
  - `READ_ERROR`: 读取失败（通过异常）
- 更新 main 函数处理 `EMPTY_ENV` 状态

**修改位置**: `verify_daemon_config.py` 第 370-412 行（`read_target_env_variable`）、第 465-471 行（main）

---

### P1-6: 退出码约定不明确 ⚠️ 部分修复

**v4 问题**:
- 多种 NOT VERIFIED 状态都返回退出码 0
- 无法从退出码区分成功/失败原因

**v5 当前状态**:
- Python 脚本仍主要使用退出码 0（NOT VERIFIED）和 1（ERROR）
- Shell wrapper 显示具体退出码：`"退出码: $RESULT"`

**待改进**（建议 v6 或后续）:
- 建立机器可识别的退出码约定：
  - 0: VERIFIED
  - 1: INTERNAL_ERROR
  - 2: IDENTITY_MISMATCH
  - 3: UNSET
  - 4: EMPTY / EMPTY_ENV
  - 5: DIGEST_MISMATCH
  - 等

**修改位置**: `B-production-config-verify-v5.sh` 第 73 行（显示退出码）

---

## 新增功能

### 可执行文件路径验证

**新增配置项**:
```python
EXPECTED_EXE_PATTERN = None  # 可执行文件路径正则模式（可选）
```

**用途**:
- 增强进程身份验证
- 区分不同运行时（node vs tsx vs python）
- 可选特征，推荐与 UID + 工作目录组合使用

**修改位置**: `verify_daemon_config.py` 第 25 行（配置）、第 213-216 行（读取）、第 300-313 行（验证）

---

## 文件变更清单

| 文件 | 变更 | 行数变化 |
|------|------|---------|
| `scripts/verify_daemon_config.py` | 重写多个函数，修复 P0-1/3/4/5, P1-1/2/3/4/5 | 529 → ~650 行 |
| `scripts/B-production-config-verify-v5.sh` | 重写错误处理，修复 P0-2 | 61 → ~78 行 |
| `docs/audit/V5-REVISION-SUMMARY.md` | 新增 | 本文档 |

---

## 未修复问题（建议 v6）

### P1-6: 退出码约定

**状态**: 部分修复（Shell wrapper 显示退出码，但未建立完整约定）

**建议**:
- 建立机器可识别的退出码约定
- 更新文档说明退出码含义
- 更新自动化测试验证退出码

---

## v5 验证清单

**开发者自测**（Kiro 执行）:
- [ ] Python 语法检查（`python3 -m py_compile verify_daemon_config.py`）
- [ ] Shell 语法检查（`shellcheck B-production-config-verify-v5.sh`）
- [ ] 单元测试（模拟各种状态）
- [ ] 文档与代码一致性检查

**独立审查**（Tina 执行）:
- [ ] P0-1: f-string 语法错误
- [ ] P0-2: Shell wrapper 错误处理
- [ ] P0-3: 自动进程搜索条件
- [ ] P0-4: 进程身份验证充分性
- [ ] P0-5: 文档与实现一致性
- [ ] P1-1: stat comm 字段解析
- [ ] P1-2: PID 复用防护声明
- [ ] P1-3: 自动搜索跳过逻辑
- [ ] P1-4: os.access() 可靠性
- [ ] P1-5: 空环境分类
- [ ] 七项安全检查

---

## 下一步

**立即行动**（Kiro）:
1. 执行语法检查和自测
2. 提交 v5 分支到 GitHub
3. 提供 v5 审查信息给 Tina

**后续行动**（Tina）:
1. 对 v5 进行独立安全审查
2. 决策：APPROVED / REQUIRES_REVISION / REJECTED
3. 如批准，确认生产进程身份特征配置
4. 如批准，决定是否执行测试和生产核验

---

**修订总结生成时间**: 2026-12-14  
**修订者**: Kiro  
**审查者**: Tina（待审查）  
**版本**: v5 (Python 实现)  
**状态**: 待 Tina 独立安全审查  
