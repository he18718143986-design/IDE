# 生产进程身份识别技术说明

**目标**: 解释如何识别"实际运行的生产 Stagent daemon 进程"以及为什么需要身份验证

**版本**: v4 (Python 实现)  
**生成时间**: 2026-12-13  

---

## 1. 问题背景

### 为什么需要进程身份验证？

**核心问题**: 在多租户或开发环境中，可能存在多个 Stagent daemon 进程同时运行：
- 生产实例（服务实际用户的进程）
- 测试实例（开发者测试环境）
- 旧版本实例（未正确停止的遗留进程）
- 其他用户实例（共享主机场景）

**风险**: 如果不验证进程身份，核验脚本可能会：
1. 读取测试环境的配置（误判为生产配置）
2. 读取其他用户的进程（违反隔离原则）
3. 读取遗留进程（不代表当前生产状态）

**目标**: 通过身份特征验证，确保核验的是**实际生产实例**

---

## 2. 身份特征设计

### A. UID (User ID)

**数据来源**: `/proc/<pid>/status` 文件的 `Uid:` 行

**格式示例**:
```
Uid:    501     501     501     501
        ^       ^       ^       ^
      Real  Effective SavedSet Filesystem
```

**验证逻辑**: 读取 Real UID（第一个值），与 `EXPECTED_UID` 对比

**适用场景**:
- 生产 daemon 由特定系统用户运行（如 `stagent` 用户，UID 1001）
- 需要与开发者用户（如 `tina`，UID 501）隔离

**配置示例**:
```python
EXPECTED_UID = 1001  # 生产 daemon 运行用户的 UID
```

**优点**:
- 精确验证（UID 是唯一标识符）
- 不受用户名变更影响

**缺点**:
- 需要知道生产用户的 UID（不同主机可能不同）
- 单用户环境中无法区分生产和测试实例

---

### B. USERNAME (用户名)

**数据来源**: 从 `/proc/<pid>/status` 读取 UID 后，使用 `pwd.getpwuid()` 解析用户名

**验证逻辑**: 对比 `identity.username == EXPECTED_USERNAME`

**适用场景**:
- 生产 daemon 由特定命名用户运行（如 `stagent`）
- 用户名比 UID 更直观，便于配置

**配置示例**:
```python
EXPECTED_USERNAME = "stagent"  # 生产 daemon 运行用户的用户名
```

**优点**:
- 直观易读
- 便于在不同主机间共享配置（如果用户名一致）

**缺点**:
- 用户名可能在不同主机不一致
- UID 更改但用户名未更改时可能失效

---

### C. CWD_PATTERN (工作目录正则模式)

**数据来源**: `/proc/<pid>/cwd` 符号链接（指向进程当前工作目录）

**验证逻辑**: 使用 `re.match()` 验证工作目录是否匹配正则模式

**适用场景**:
- 生产 daemon 在固定目录运行（如 `/opt/stagent/production`）
- 测试 daemon 在不同目录运行（如 `/home/tina/stagent-dev`）

**配置示例**:
```python
# 示例 1: 精确匹配单个路径
EXPECTED_CWD_PATTERN = r"^/opt/stagent/production$"

# 示例 2: 匹配用户主目录下的 IDE 目录
EXPECTED_CWD_PATTERN = r"^/Users/[^/]+/IDE$"

# 示例 3: 匹配生产部署目录（多环境）
EXPECTED_CWD_PATTERN = r"^/opt/stagent/(production|prod-backup)$"
```

**重要约束**:
- 必须使用 `^` 锚定起始（防止前缀匹配漏洞）
- 建议使用 `$` 锚定结尾（防止后缀匹配漏洞）
- 不能匹配包含 `..` 或 `//` 的路径（防止路径遍历）

**优点**:
- 灵活性高（支持多环境、多路径）
- 可以区分生产和测试实例（即使同一用户）

**缺点**:
- 正则表达式编写复杂，容易出错
- 进程可能通过 `chdir()` 改变工作目录（不常见但理论上可能）

---

## 3. 组合验证策略

### 推荐配置（按场景）

#### 场景 A: 单用户开发环境

**环境特征**:
- 生产和测试 daemon 由同一用户运行（如 `tina`）
- 工作目录不同（生产在 `/Users/tina/IDE`，测试在 `/Users/tina/IDE-test`）

**推荐配置**:
```python
EXPECTED_UID = None  # 不验证（同一用户）
EXPECTED_USERNAME = "tina"  # 验证用户名（防止误读其他用户进程）
EXPECTED_CWD_PATTERN = r"^/Users/tina/IDE$"  # 精确匹配生产目录
```

**验证流程**:
1. 验证用户名是 `tina`（排除其他用户进程）
2. 验证工作目录精确匹配 `/Users/tina/IDE`（排除测试实例）

---

#### 场景 B: 多用户生产环境

**环境特征**:
- 生产 daemon 由专用用户运行（如 `stagent`，UID 1001）
- 开发者用户（如 `tina`，UID 501）不应访问生产进程

**推荐配置**:
```python
EXPECTED_UID = 1001  # 验证 UID（唯一标识生产用户）
EXPECTED_USERNAME = "stagent"  # 验证用户名（双重保险）
EXPECTED_CWD_PATTERN = r"^/opt/stagent/production$"  # 验证工作目录
```

**验证流程**:
1. 验证 UID 是 1001（排除其他所有用户）
2. 验证用户名是 `stagent`（防止 UID 重用）
3. 验证工作目录精确匹配生产路径

---

#### 场景 C: 容器化环境

**环境特征**:
- 生产 daemon 在 Docker 容器内运行（UID 通常是 0 或 1000）
- 多个容器可能在同一主机运行

**推荐配置**:
```python
EXPECTED_UID = 1000  # 容器内用户 UID
EXPECTED_USERNAME = None  # 容器内用户名可能不一致，不验证
EXPECTED_CWD_PATTERN = r"^/app/production$"  # 容器内工作目录
```

**注意**: 容器环境中，工作目录是最可靠的区分标识

---

## 4. 当前状态与待确认项

### 当前配置（`verify_daemon_config.py` 第 20-24 行）

```python
EXPECTED_UID = None  # 待确认
EXPECTED_USERNAME = None  # 待确认
EXPECTED_CWD_PATTERN = None  # 待确认
```

### 为什么必须由 Tina 确认？

**原因 1: 安全边界**
- 错误的配置可能导致读取测试环境或其他用户进程
- Tina 是生产环境的所有者，必须由其确认实际运行配置

**原因 2: 环境差异**
- UID、用户名、工作目录在不同主机和环境中可能不同
- Kiro 无法自动推断（需要实际观察生产进程）

**原因 3: 合规要求**
- P1.81 验收证据要求"明确识别实际生产进程"
- 使用示例值或占位符不符合验收标准

---

## 5. 如何确认身份特征？

### 步骤 A: 查看当前运行的进程

**方法 1: 使用 `ps` 命令**
```bash
ps aux | grep daemon
```

**输出示例**:
```
tina     12345  0.1  0.5  123456  67890  ?  Ss  10:00  0:05  node daemon/index.js
```

**读取信息**:
- 用户名: `tina`
- PID: `12345`

---

**方法 2: 使用 `/proc` 文件系统**
```bash
# 假设 PID 是 12345
cat /proc/12345/status | grep Uid
cat /proc/12345/cwd
readlink /proc/12345/cwd
```

**输出示例**:
```
Uid:    501     501     501     501
/Users/tina/IDE
```

**读取信息**:
- Real UID: `501`
- 工作目录: `/Users/tina/IDE`

---

**方法 3: 使用 Python 脚本（推荐）**
```bash
# 创建临时脚本
cat > /tmp/check_process_identity.py << 'EOF'
#!/usr/bin/env python3
import sys
import pwd
from pathlib import Path

pid = int(sys.argv[1])

# 读取 UID
status_file = Path(f"/proc/{pid}/status")
for line in status_file.read_text().splitlines():
    if line.startswith("Uid:"):
        uid = int(line.split()[1])
        break

# 读取用户名
username = pwd.getpwuid(uid).pw_name

# 读取工作目录
cwd = Path(f"/proc/{pid}/cwd").resolve()

print(f"PID: {pid}")
print(f"UID: {uid}")
print(f"Username: {username}")
print(f"CWD: {cwd}")
EOF

chmod +x /tmp/check_process_identity.py

# 执行（替换 12345 为实际 PID）
python3 /tmp/check_process_identity.py 12345
```

**输出示例**:
```
PID: 12345
UID: 501
Username: tina
CWD: /Users/tina/IDE
```

---

### 步骤 B: 确认身份特征配置值

**根据上述输出，Tina 需要决定**:

1. **是否验证 UID**？
   - 如果生产和测试 daemon 由不同用户运行 → `EXPECTED_UID = 501`
   - 如果同一用户 → `EXPECTED_UID = None`

2. **是否验证用户名**？
   - 如果需要防止误读其他用户进程 → `EXPECTED_USERNAME = "tina"`
   - 如果只在单用户环境 → `EXPECTED_USERNAME = None`

3. **是否验证工作目录**？
   - 如果生产和测试目录不同 → `EXPECTED_CWD_PATTERN = r"^/Users/tina/IDE$"`
   - 如果需要支持多环境 → 使用正则模式（如 `r"^/opt/stagent/(production|prod-backup)$"`）
   - 如果无法区分 → `EXPECTED_CWD_PATTERN = None`

**重要**: 至少配置一个特征（三个不能全部为 `None`）

---

### 步骤 C: 修改 `verify_daemon_config.py` 配置

**修改位置**: 第 20-24 行

**修改示例**（假设 Tina 确认的值）:
```python
# 生产进程身份特征（Tina 确认于 2026-12-13）
EXPECTED_UID = 501  # 生产 daemon 运行用户的 UID
EXPECTED_USERNAME = "tina"  # 生产 daemon 运行用户的用户名
EXPECTED_CWD_PATTERN = r"^/Users/tina/IDE$"  # 生产工作目录（精确匹配）
```

---

## 6. 身份验证失败示例

### 示例 A: UID 不匹配

**场景**: 生产配置 `EXPECTED_UID = 1001`，实际进程 UID 是 501

**输出**:
```
步骤 2: 验证生产 daemon 身份
---
错误: 进程 UID 不匹配
  实际 UID: 501
  预期 UID: 1001
结果: NOT VERIFIED / IDENTITY_MISMATCH (进程身份不匹配)
```

---

### 示例 B: 工作目录不匹配

**场景**: 生产配置 `EXPECTED_CWD_PATTERN = r"^/opt/stagent/production$"`，实际工作目录是 `/home/tina/stagent-dev`

**输出**:
```
步骤 2: 验证生产 daemon 身份
---
✓ 进程 UID 验证通过: 1001
✓ 进程用户名验证通过: stagent
错误: 进程工作目录不匹配生产特征
  实际工作目录模式不符合预期
结果: NOT VERIFIED / IDENTITY_MISMATCH (进程身份不匹配)
```

**说明**: 实际工作目录不会输出（防止信息泄露），只提示模式不匹配

---

### 示例 C: 身份特征未配置

**场景**: 三个特征全部为 `None`

**输出**:
```
步骤 2: 验证生产 daemon 身份
---
错误: 生产进程身份特征未配置
说明: EXPECTED_UID、EXPECTED_USERNAME、EXPECTED_CWD_PATTERN 均为 None
要求: 必须由 Tina 根据实际生产环境配置这些值
结果: NOT VERIFIED / IDENTITY_MISMATCH (进程身份不匹配)
```

---

## 7. 安全注意事项

### A. 防止路径遍历攻击

**风险**: 工作目录正则模式如果不正确锚定，可能匹配到非预期路径

**错误示例**:
```python
# 错误: 未使用 ^ 锚定，会匹配 /tmp/evil/opt/stagent/production
EXPECTED_CWD_PATTERN = r"/opt/stagent/production$"
```

**正确示例**:
```python
# 正确: 使用 ^ 和 $ 锚定，只匹配精确路径
EXPECTED_CWD_PATTERN = r"^/opt/stagent/production$"
```

---

### B. 防止 UID 重用

**风险**: 用户被删除后，UID 可能被新用户重用

**缓解**: 同时验证 UID 和用户名（双重保险）
```python
EXPECTED_UID = 1001
EXPECTED_USERNAME = "stagent"
```

---

### C. 防止工作目录变更

**风险**: 进程可能通过 `chdir()` 改变工作目录

**说明**: 
- Stagent daemon 通常不会在运行期间改变工作目录（符合常规 daemon 设计）
- 如果发生变更，身份验证将失败（符合预期，要求重新确认）

---

## 8. 总结

**核心原则**: 身份特征必须由 Tina 根据实际生产环境确认，不能使用占位符或示例值

**推荐流程**:
1. Tina 查看实际运行的生产 daemon 进程（使用上述方法 A/B/C）
2. 记录 UID、用户名、工作目录
3. 根据环境特点选择需要验证的特征（至少一个）
4. 修改 `verify_daemon_config.py` 第 20-24 行配置
5. 执行测试验证配置正确性
6. 批准生产核验（B.2）

---

**文档生成时间**: 2026-12-13  
**生成者**: Kiro  
**审查者**: Tina  
**版本**: v4 (Python 实现)  
