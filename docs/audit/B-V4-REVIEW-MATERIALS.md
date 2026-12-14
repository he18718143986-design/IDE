# B 阶段 v4 Python 实现完整审查材料

**生成时间**: 2026-12-13  
**版本**: v4 (Python 实现)  
**状态**: 待 Tina 安全审查  

---

## 1. Python 完整源码

**文件路径**: `/tmp/p1-81-evidence-check/verify_daemon_config.py`

**核心特性**:
- 529 行 Python 3 实现，仅依赖标准库（不依赖第三方包）
- 平台支持：仅 Linux（macOS 输出 UNREADABLE 安全失败关闭）
- 状态空间：VERIFIED / UNSET / EMPTY / UNREADABLE / READ_ERROR / IDENTITY_MISMATCH / AMBIGUOUS

**源码已生成**，请查看 `verify_daemon_config.py` 文件。

---

## 2. Shell Wrapper 源码

**文件路径**: `/tmp/p1-81-evidence-check/B-production-config-verify-v4.sh`

**功能**:
- 检查 Python 3 可用性
- 显示操作警告并要求明确确认 (`yes`)
- 调用 Python 脚本执行核验
- 传递 PID 参数（支持手动指定或自动搜索）

**源码已生成**，请查看 `B-production-config-verify-v4.sh` 文件。

---

## 3. 生产进程身份识别依据

### 当前配置状态

**关键代码**（`verify_daemon_config.py` 第 20-24 行）:
```python
# 生产进程身份特征（待 Tina 确认）
# 注意：这些值必须由 Tina 根据实际生产环境配置，当前值标记为 PLACEHOLDER
EXPECTED_UID = None  # 待确认：生产 daemon 运行的 UID
EXPECTED_USERNAME = None  # 待确认：生产 daemon 运行的用户名（如 "tina"）
EXPECTED_CWD_PATTERN = None  # 待确认：生产工作目录正则模式（如 "^/Users/[^/]+/IDE$"）
```

### 身份验证逻辑

**函数**: `verify_process_identity()` (第 212-253 行)

**验证步骤**:
1. **配置检查**: 如果三个特征全部为 `None`，抛出异常：`"生产进程身份特征未配置"`
2. **UID 验证**: 如果 `EXPECTED_UID` 不为 `None`，验证 `identity.uid == EXPECTED_UID`
3. **用户名验证**: 如果 `EXPECTED_USERNAME` 不为 `None`，验证 `identity.username == EXPECTED_USERNAME`
4. **工作目录验证**: 如果 `EXPECTED_CWD_PATTERN` 不为 `None`，使用 `re.match()` 验证工作目录匹配正则模式

**失败行为**: 任一验证失败，输出 `NOT VERIFIED / IDENTITY_MISMATCH` 并退出

### 待 Tina 确认的配置项

| 字段 | 当前状态 | 说明 | 示例值 |
|------|---------|------|--------|
| `EXPECTED_UID` | `None` (待确认) | 生产 daemon 运行的 UID | `501` |
| `EXPECTED_USERNAME` | `None` (待确认) | 生产 daemon 运行的用户名 | `"tina"` |
| `EXPECTED_CWD_PATTERN` | `None` (待确认) | 生产工作目录正则模式（需锚定） | `"^/Users/tina/IDE$"` |

**重要约束**:
- 正则模式必须使用 `^` 锚定起始，防止路径前缀匹配漏洞
- 工作目录路径不能包含 `..` 或 `//`，防止路径遍历攻击
- 三个特征不能全部为 `None`（至少配置一个）

---

## 4. 字节读取说明

### 读取过程（`read_target_env_variable()` 函数，第 274-328 行）

**步骤**:
1. **检查文件存在性**: `/proc/<pid>/environ` 是否存在（进程可能已退出）
2. **检查读取权限**: 使用 `os.access()` 验证读权限（防止权限不足时误判）
3. **原子读取**: 使用 `Path.read_bytes()` 一次性读取全部字节（无缓冲、无部分读取风险）
4. **解析环境变量**: 按 `\0` 分隔，查找 `STAGENT_VERIFICATION_IMAGE=` 前缀
5. **返回原始字节**: 不进行解码、不删除尾部换行、不修剪空格

**返回值**:
- `("FOUND", value)`: 变量存在且有值，`value` 是原始字节（`bytes` 类型）
- `("EMPTY", None)`: 变量存在但值为空字符串
- `("UNSET", None)`: 变量不存在

**错误处理**:
- 文件不存在 → 抛出 `VerificationError("进程可能已退出")`
- 权限不足 → 抛出 `VerificationError("权限不足")`
- 文件为空或格式异常 → 抛出 `VerificationError("environ 文件格式异常或为空")`

### 字节完整性保证

**验证函数**: `verify_image_reference()` (第 331-368 行)

**唯一 VERIFIED 条件**（第 342 行）:
```python
if value == EXPECTED_IMAGE_REF:
    return ("VERIFIED", "")
```

**预期值定义**（第 15 行）:
```python
EXPECTED_IMAGE_REF = b"ghcr.io/he18718143986-design/ide-verification@sha256:d677e96ebeabcf4d07aefbe143d59b611a693232ccb8a8cb05c4e68638708ead"
```

**对比方式**:
- **字节级精确相等** (`==` 运算符)
- **不解码**、**不剥离空格**、**不规范化**
- 长度、每个字节、仓库名称、digest 必须完全一致

**不匹配时的分类诊断**（不输出实际变量值）:
1. 包含换行或控制字符 → `CONTAINS_CONTROL_CHARS`
2. 未使用 `@sha256:` 格式 → `INVALID_FORMAT`
3. 仓库或镜像名称不正确 → `INVALID_REPOSITORY`
4. 仓库正确但 digest 不一致 → `DIGEST_MISMATCH`

---

## 5. PID 复用防护机制

### 机制设计

**核心思想**: 在读取环境变量前后，验证进程启动时间 (`starttime`) 未改变

**实现函数**: `verify_process_still_running()` (第 256-294 行)

**验证步骤**:
1. **初始读取**: `read_process_identity()` 读取进程启动时间（`/proc/<pid>/stat` 第 22 字段）
2. **环境变量读取**: 执行 `read_target_env_variable()`（可能耗时）
3. **二次读取**: `verify_process_still_running()` 再次读取启动时间
4. **对比验证**: 两次启动时间必须完全相等

**失败行为**（第 288-293 行）:
```python
if current_starttime != identity.starttime:
    raise VerificationError(
        f"进程 {identity.pid} 在核验期间被替换（PID 复用）\n"
        f"  原始启动时间: {identity.starttime}\n"
        f"  当前启动时间: {current_starttime}"
    )
```

**输出**: `NOT VERIFIED / UNREADABLE (PID 复用风险)`

### 时间字段说明

**来源**: `/proc/<pid>/stat` 第 22 字段 (`starttime`)

**单位**: jiffies（自系统启动以来的时钟周期数）

**特性**:
- 进程实例唯一标识（进程退出后 PID 复用时，新进程的 `starttime` 必定不同）
- 单调递增（系统时间回拨不影响）
- 不依赖系统时区或 NTP 同步

---

## 6. 不涉及生产主机的测试结果

### 测试环境声明

**当前状态**: 测试尚未执行

**原因**: 
1. 生产进程身份特征未配置（`EXPECTED_UID` 等字段为 `None`）
2. 需要 Tina 审查脚本安全性后，才能在测试环境执行模拟测试

### 计划测试场景

**A. 基本功能测试**（非生产环境）:
1. **Mock 进程测试**: 创建临时测试进程，设置 `STAGENT_VERIFICATION_IMAGE` 为正确/错误/空值
2. **边界条件测试**:
   - 变量不存在（UNSET）
   - 变量为空字符串（EMPTY）
   - 变量包含尾部换行（CONTAINS_CONTROL_CHARS）
   - Digest 不匹配（DIGEST_MISMATCH）
3. **错误处理测试**:
   - 进程不存在（无效 PID）
   - 权限不足（其他用户的进程）
   - 进程在读取期间退出（模拟 PID 复用）

**B. 平台兼容性测试**:
1. **Linux**: 完整测试上述所有场景
2. **macOS**: 验证输出 `UNREADABLE (平台限制)` 并安全退出

**C. 自动搜索测试**:
1. 无候选进程 → `UNREADABLE (未找到进程)`
2. 单个候选进程 → 自动选中
3. 多个候选进程 → 输出列表并要求手动指定

### 测试执行计划

**时机**: Tina 审查通过后，执行以下步骤：
1. 在测试环境创建 mock 进程（不影响生产）
2. 执行上述 A/B/C 类测试场景
3. 收集测试日志和输出结果
4. 生成测试报告（包含每个场景的预期输出和实际输出对比）

**测试输出示例**（待执行后补充）:
```
测试场景 1: 变量不存在（UNSET）
  预期输出: NOT VERIFIED / UNSET
  实际输出: [待测试]
  结果: [PASS/FAIL]

测试场景 2: 变量为空字符串（EMPTY）
  预期输出: NOT VERIFIED / EMPTY
  实际输出: [待测试]
  结果: [PASS/FAIL]

... (其他场景)
```

---

## 7. 安全审查清单

### A. 生产影响范围

| 检查项 | v4 实现 | 说明 |
|--------|---------|------|
| 修改配置文件 | ✗ | 不修改任何配置 |
| 重启 daemon | ✗ | 不发送信号或命令 |
| 修改环境变量 | ✗ | 只读 `/proc/<pid>/environ`（进程初始环境区域） |
| 写入文件系统 | ✗ | 不写入任何文件（除标准输出/标准错误） |
| 网络请求 | ✗ | 无网络操作 |
| 执行外部命令 | ✗ | 纯 Python 实现，不调用 shell 或外部命令 |

### B. 信息泄露风险

| 检查项 | v4 实现 | 说明 |
|--------|---------|------|
| 输出其他环境变量 | ✗ | 只解析 `STAGENT_VERIFICATION_IMAGE` |
| 输出实际变量值 | ✗ | 不匹配时只输出诊断分类（如 `DIGEST_MISMATCH`） |
| 输出凭据或 Token | ✗ | 不读取凭据相关变量 |
| 日志记录敏感信息 | ✗ | 无日志文件写入 |

### C. 字节完整性保证

| 检查项 | v4 实现 | 说明 |
|--------|---------|------|
| 原子读取 | ✓ | `Path.read_bytes()` 一次性读取 |
| 不删除尾部换行 | ✓ | 返回原始 `bytes`，不解码或修剪 |
| 不修剪空格 | ✓ | 完整保留所有字节 |
| 精确对比 | ✓ | 使用 `==` 运算符字节级对比 |

### D. PID 复用防护

| 检查项 | v4 实现 | 说明 |
|--------|---------|------|
| 读取启动时间 | ✓ | `/proc/<pid>/stat` 第 22 字段 |
| 前后对比验证 | ✓ | 环境变量读取前后验证 `starttime` 不变 |
| 检测进程退出 | ✓ | `FileNotFoundError` 检测 |
| 防止同用户 PID 复用 | ✓ | 启动时间变化即判定为复用 |

### E. 进程身份验证

| 检查项 | v4 实现 | 说明 |
|--------|---------|------|
| UID 验证 | ✓ | 可选配置 `EXPECTED_UID` |
| 用户名验证 | ✓ | 可选配置 `EXPECTED_USERNAME` |
| 工作目录验证 | ✓ | 可选配置 `EXPECTED_CWD_PATTERN`（正则必须锚定） |
| 防止全部为空 | ✓ | 至少一个特征必须配置 |

### F. 错误处理

| 检查项 | v4 实现 | 说明 |
|--------|---------|------|
| 进程不存在 | ✓ | 输出 `UNREADABLE (进程不存在或已退出)` |
| 权限不足 | ✓ | 使用 `os.access()` 显式检查，输出 `UNREADABLE` |
| 文件格式异常 | ✓ | 验证至少有一个环境变量存在 |
| 读取失败 | ✓ | 捕获异常并输出 `READ_ERROR` |
| 未预期错误 | ✓ | 顶层 `except Exception` 输出 `INTERNAL_ERROR` |

### G. 平台安全

| 检查项 | v4 实现 | 说明 |
|--------|---------|------|
| Linux 支持 | ✓ | 完整功能实现 |
| macOS 安全关闭 | ✓ | 输出 `UNREADABLE (平台限制)` 并退出 |
| Windows 未支持 | ✓ | 同 macOS 处理 |

---

## 8. 执行前置条件

**A. 身份特征配置** (P0 级别):
- Tina 必须根据实际生产环境配置以下至少一项：
  - `EXPECTED_UID`
  - `EXPECTED_USERNAME`
  - `EXPECTED_CWD_PATTERN`

**B. 脚本安全审查** (P0 级别):
- Tina 完成对 `verify_daemon_config.py` 的安全审查
- 确认字节完整性保证、PID 复用防护、错误处理符合要求

**C. 测试验证** (P1 级别):
- 在非生产环境执行模拟测试（上述测试场景 A/B/C）
- 验证各状态输出符合预期

**D. 生产执行批准** (P0 级别):
- Tina 明确批准在生产主机执行 B.2 核验
- 确认执行时机（避免业务高峰期或关键操作期间）

---

## 9. 执行后步骤

**A. 记录核验结果**:
1. 执行输出（完整 stdout/stderr）
2. 退出码
3. 核验时间戳
4. 目标进程 PID 和身份信息

**B. 生成验收证据**:
1. 将核验结果附加到验收总结报告
2. 更新 B.2 状态：`PENDING` → `VERIFIED` 或 `NOT_VERIFIED`
3. 记录结论和任何需要说明的异常情况

**C. 清理临时文件**:
1. 保留核验脚本和输出日志（作为证据）
2. 不删除 `/tmp/p1-81-evidence-check/` 工作目录

---

## 10. 已知限制

### A. 环境变量来源

**限制**: `/proc/<pid>/environ` 反映进程启动时的初始环境区域

**影响**: 如果进程运行期间通过 `setenv()` 或类似 API 修改环境变量，`/proc/<pid>/environ` **可能不会更新**

**说明**: 此核验只能证明进程启动时的配置状态，不能无条件证明运行时状态

### B. 自动搜索精度

**限制**: 自动搜索使用命令行模式匹配（`b"daemon"` 或 `b"stagent"`）

**影响**: 在复杂环境中可能匹配到非预期进程（如其他开发工具或测试进程）

**缓解**: 
- 要求配置生产进程身份特征（UID/用户名/工作目录）进行二次验证
- 多个候选时要求手动指定 PID

### C. 平台限制

**限制**: 仅支持 Linux，macOS/Windows 无法读取 `/proc/<pid>/environ`

**影响**: 无法在 macOS 生产主机执行核验

**说明**: 如果生产环境是 macOS，此方案不适用（需要采用其他方案，如读取配置文件或进程启动参数）

---

## 11. 文件清单

| 文件 | 路径 | 说明 |
|------|------|------|
| Python 脚本 | `verify_daemon_config.py` | 529 行，核心核验逻辑 |
| Shell Wrapper | `B-production-config-verify-v4.sh` | 61 行，用户交互和确认 |
| 审查材料 | `B-V4-REVIEW-MATERIALS.md` | 本文档 |

---

## 12. 下一步行动

**当前状态**: B.1 脚本准备和审查阶段，等待 Tina 审查

**待 Tina 执行**:
1. 审查 `verify_daemon_config.py` 源码（529 行）
2. 确认身份特征配置值（`EXPECTED_UID` / `EXPECTED_USERNAME` / `EXPECTED_CWD_PATTERN`）
3. 决定是否执行测试（测试场景 A/B/C）
4. 审查通过后，决定是否批准生产核验（B.2）

**待 Kiro 执行**（Tina 审查通过后）:
1. 根据 Tina 提供的值配置身份特征
2. 在测试环境执行模拟测试
3. 生成测试报告
4. 等待 Tina 批准后，执行生产核验（B.2）
5. 生成最终验收证据补齐总结

---

**审查材料生成时间**: 2026-12-13  
**生成者**: Kiro  
**审查者**: Tina  
**版本**: v4 (Python 实现)  
