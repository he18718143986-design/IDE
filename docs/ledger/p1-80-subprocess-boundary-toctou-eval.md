# TASK-P1.80 专项报告：子进程 OS 级边界方向与 TOCTOU 窗口处置评估（P1.73 遗留两项）

> **报告元信息**
>
> - **任务**：[`TASK-P1.80`](../specs/development-tasks-active.md#task-p1.80)（估算 M · P1 · **评估型** · 立卡 P-538 / [#720](https://github.com/he18718143986-design/IDE/pull/720) → main `b70dd06a`）
> - **基线**：official main `b70dd06a3f39dce017ec019a955bff54b792101b`（父 `78f2d161`）；下文行号均按该基线直读
> - **操作者**：由我执行（Tina 点名开工）
> - **时间**：2026-12-11 Asia/Hong_Kong
> - **方法**：**只读直读**；未改任何产品代码 / 测试；**未跑任何测试或实测**（含 P1.73 两份测试）；未做 Docker / 沙盒实跑；未读 `.stagent/`；未读取 / 拷贝 / 打印任何真实凭据值与名称；未动真供应商
> - **诚实口径**：评估 ≠ 施工 ≠ 核销；**不算独立验收**；**不升格独立证据**（第七次仍 `contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；第六次仍 P-427；不推翻 P-392）；P1.73 遗留两项**不提前核销**；处置选项**只列倾向、不替 Tina 选定**
> - **外部报告引用口径**：外部 P0 安全路径验证报告（修订版）原文未入库；本报告只按卡面转述「Gateway 工具级写权限控制 ≠ 普通子进程 OS 级文件访问控制」，**不逐条引用**

---

## 0. 结论摘要

| 项 | 结论（直读推断，均未实测） |
| :--- | :--- |
| (c) 事实分层 | P1.73 哨兵只证明「**通用** Node 子进程在无 OS 围栏时可写 Scope 外」；它**未经** `runCommand` / Gateway。Stagent 执行路径的直读事实是：`runCommand` 只约束**命令白名单、cwd、环境变量**，`spawn` 无文件访问围栏；验证命令会在**宿主**执行 Worker 写进 Worktree 的代码。两者结论方向一致，但后者**未实测**。 |
| (a) 子进程边界 | 列出 3 条路径 + 1 个组合：A 强制容器（改动面大、跨平台成本高）；B 文档声明边界（改动最小、残余不变）；C 复用 / 扩展 `os-sandbox.ts` 式逐命令 OS 沙盒（Darwin 侧有代码注释记载的应用失败事实，Linux 需特权，可行性低）；D = B 先行 + A 收窄到验证命令后续立卡。**倾向 D**，不选定。 |
| (b) TOCTOU | 窗口存在（`window_exists=true` 为设计事实）。P1.73 测试是**同线程顺序模拟**调换，不是并发竞态；利用前提是「同时期有能写 Worktree 的并发方」，而当前能当并发方的子进程本身已不受 OS 围栏（见 (a)）。列出 T1–T6 六种处置。**倾向 T4 文档声明先行，T1+T3 fd 级绑定写入暂缓并与 (a) 拍板联动**，不选定。 |
| (d) 处置 | 每项给出「转施工卡 / 暂缓 / 不做」三选及倾向理由（§5），待 Tina 拍板。 |

---

## 1. 来源与底稿

| 来源 | 落点 | 本报告用法 |
| :--- | :--- | :--- |
| P1.73 专项报告 | [`p1-73-p0-security-path-closure.md`](./p1-73-p0-security-path-closure.md) §0、§4、§5 | 遗留两项原始结论：`ARCHITECTURE_GAP_PENDING_DECISION`；`window_exists=true`、未稳定复现 |
| 子进程哨兵测试 | `tests/daemon/p1-73-subprocess-scope-boundary.test.ts` L12–47 | 只读；用于界定「通用子进程事实」的范围 |
| TOCTOU 测试 | `tests/daemon/p1-73-toctou-worktree-path.test.ts` L12–74 | 只读；用于界定「复现」的含义 |
| 宿主边界前序评估 | [`executor-independence-host-boundary-assessment.md`](./executor-independence-host-boundary-assessment.md)（P-374）§1、§3 | 只读；三类执行形态（Managed AI 同进程 / OpenHands 容器 / 宿主 CLI 非受控）作为背景 |
| 卡面 | active §3.4fq（L3017 起） | DoD、writable / readonly、停工点、默认、排除 |

---

## 2. 事实分层（DoD-(c)）

### 2.1 通用子进程事实（P1.73 哨兵测得）

- 方法：`spawnSync(process.execPath, ["-e", script], { cwd: scopeDir })`（L26–29），脚本向同一临时根下的 `outside/` 写哨兵文件（L21–25）。
- 断言：`r.status === 0` 且 `existsSync(outsideFile) === true`（L30–34）。
- **能证明的**：在没有任何 OS 级围栏时，cwd 设在「Scope 目录」**不构成**文件访问限制。这是操作系统的通用事实，与 Stagent 代码无关。
- **不能证明的**：Stagent 的 `runCommand` / Gateway 路径是否同样可越界——测试没有调用它们。

### 2.2 Stagent 执行路径事实（直读，**未实测**）

| # | 事实 | 锚点 |
| :--- | :--- | :--- |
| S1 | Worker 对外的命令入口只能走 `command_alias`；自由 `command` / `executable` 仅限编排器内部调用 | `daemon/mcp/gateway.ts` L1697–1719 |
| S2 | Gateway 执行命令时传给 `runCommand` 的是 `cwd: this.worktreeRoot`、`allowedCommands`、超时、`networkPolicy`、环境；**没有任何文件系统围栏参数** | `gateway.ts` L2021–2056 |
| S3 | `runCommand` 只做：shell 操作符拦截（字符串路径）、白名单**精确匹配**、环境组装，然后 `spawn(executable, args, { cwd, env, shell: false, detached: true })` | `daemon/runner/command-runner.ts` L431–459、L478–491、L548–556 |
| S4 | 网络策略 `DENY` 也是**环境变量级**：把 `HTTP(S)_PROXY` / `ALL_PROXY` 指向 `127.0.0.1:9` 并设离线标志，不是 OS 级断网 | `daemon/worker/policy-guard.ts` L50–65、L102–111 |
| S5 | 执行前威胁守卫只检查**命令行本身**（特权命令、绝对路径 / `~` / `..`、nohup 类），不检查被执行代码的行为 | `daemon/worker/threat-guard.ts` L1–15、L403；编排器调用 `orchestrator.ts` L1397–1417 |
| S6 | 验证阶段与义务测试阶段都经 `gateway.callTool("stagent_exec_command", …, { internal: true })` 在**宿主**执行，**不经** `ContainerHostPort.run` | `daemon/pipeline/orchestrator.ts` L1419–1426、L2044–2051 |
| S7 | 默认注册表：Managed AI 为 `GATEWAY_ENFORCED`（可派工）；Claude Code / cursor-agent 为 `UNCONTROLLED_EXTERNAL`（不挂工厂）；OpenHands 有实测记录时为 `SANDBOX_ENFORCED`（经 `runInSandbox`） | `daemon/worker/default-worker-registry.ts` L255–285 |
| S8 | Daemon 缺省注入 `DockerContainerHost`；`STAGENT_DISABLE_CONTAINER=1` 为逃生口（写 warn 日志后不注入，`SANDBOX_ENFORCED` 随即被拒） | `daemon/server.ts` L757–774；`orchestrator.ts` L220–221 |
| S9 | 容器路径围栏：`--network none`（DENY）、`--cap-drop ALL`、`no-new-privileges`、pids 限制；缺省把**整个 Worktree** 读写挂到 `/work`（未指定 scope / mountMode 时） | `daemon/worker/cli-host/docker-container-host.ts` L340–356、L375–381 |

### 2.3 由 2.2 推出的 Stagent 路径暴露面（推断，未实测）

- **E1（主暴露面）**：`GATEWAY_ENFORCED` 下，Worker 经 `stagent_write_file` 在 writable Scope 内写入代码（例如测试文件）；随后合同白名单内的验证命令（如 `npx vitest run …`）在宿主以 Daemon 用户身份执行这些代码（S2、S3、S6）。被执行的代码可以像 2.1 的哨兵一样写 Scope 外、Worktree 外路径。**Gateway 的写 Scope 只约束 Gateway 自身的写工具，不约束它启动的进程**——与外部报告转述结论一致。
- **E2**：同一机制在 `SANDBOX_ENFORCED` 合同里依然存在——容器只包住 Worker 的 CLI 执行；验证阶段仍在宿主跑（S6）。
- **E3**：网络 `DENY` 依赖进程是否尊重代理环境变量（S4）；直接开 socket 的代码不受限。属同一类「逻辑围栏 ≠ OS 围栏」，本卡只登记、不展开。
- **不在暴露面内**：`UNCONTROLLED_EXTERNAL` 适配器不挂派工工厂（S7），按 §9.1 不得产生可合并 Evidence，不作为本卡路径。
- **口径红线**：E1/E2 是**直读推断**，本卡未在 Stagent 路径上做任何越界写实测；不得写成「Stagent 执行路径已实测可越界」。

---

## 3. 子进程 OS 级边界：路径比较（DoD-(a)）

### 3.1 路径 A：强制容器

把「执行 Worker 产出代码的命令」统一放进容器（至少覆盖验证 / 义务测试命令；可扩到 `GATEWAY_ENFORCED` 的 `exec_command`）。

| 维度 | 直读事实 / 评估 |
| :--- | :--- |
| 已有基础 | `SANDBOX_ENFORCED` 档位、`ContainerHostPort`、`DockerContainerHost` 的网络 / 能力 / 挂载围栏、fail-closed 门禁（`contract.schema.ts` L255–272；`orchestrator.ts` L220–221；S8、S9） |
| 改动面 | ① 验证 / 义务测试执行入口从 `gateway.callTool(internal)` 改为经容器宿主（`orchestrator.ts` L1419、L2044 一带）；② `runCommand` 或 Gateway 增加容器执行分支；③ 镜像需带项目工具链（Node / npm 依赖、`node_modules` 挂载或安装策略）；④ 缺省档位与 `GATEWAY_ENFORCED` 语义：是否还允许宿主执行；⑤ Evidence 中「命令在哪执行」需可记录（现有字段能否承载**未核**，若需改 Evidence schema 属另卡停工点） |
| 跨平台 | Linux 原生 Docker 可行；macOS 依赖 Docker Desktop（虚拟机文件共享，性能与 inode / symlink 语义差异未评估）；Windows 需 WSL2 / Docker Desktop。Tina 现场为 macOS，**未实测** |
| 风险 | 改动面最大；P-392 / 第七次独立证据所用的宿主验证链路语义会变（不推翻历史证据，但新证据形态不同）；容器不可用时 fail-closed 会让当前可跑通的合同变为不可派工 / 不可验证；Docker Engine 仍是可信计算基（P-374 §1） |
| 收益 | 真正把「Worker 产出代码的执行」关进挂载 + 网络 + 能力围栏，同时消解 E1、E2、E3 |

### 3.2 路径 B：文档声明边界

保持现有执行形态，在规范 / 用户可见文案中明确「Gateway 控制的是工具级写权限与命令白名单；验证命令以 Daemon 用户身份在宿主执行 Worker 产出代码，不提供 OS 级文件隔离」。

| 维度 | 直读事实 / 评估 |
| :--- | :--- |
| 改动面 | docs（规范边界段落、ledger 挂账表述）；可选 UI / Evidence 摘要提示（若做则属产品改动，另卡） |
| 跨平台 | 无差异 |
| 风险 | 残余风险**原样保留**（E1–E3）；依赖用户只在可信仓库 / 可信模型输出上运行；与「强制隔离」类表述（如有）必须一致化，否则形成新的口径冲突 |
| 收益 | 成本最低；消除「Gateway 写 Scope = 进程隔离」的误读；不改变任何既有行为与证据语义 |

### 3.3 路径 C（第三条）：逐命令 OS 沙盒（参照 `os-sandbox.ts`）

| 维度 | 直读事实 / 评估 |
| :--- | :--- |
| 已有代码 | `daemon/baseline/os-sandbox.ts`：Darwin `sandbox-exec`（Seatbelt）、Linux `unshare -n` + 只读 bind mount、否则 `logical_fallback`（L1–9、L172–181） |
| 用途边界 | 文件头与 `container-host.ts` L10–11 均写明：它是**基线扫描器的自证工具**，「不是执行沙箱，边界不同、不混用」 |
| 现有配置形态 | Seatbelt 配置是「默认拒绝、允许读、仅 `/tmp` 可写、**禁写 repoRoot**、禁网」（L155–170）——与执行路径需要的「只许写 Worktree（甚至只许写 writable_paths）」方向相反，不能直接复用，需另写配置 |
| Darwin 可行性 | 代码注释记载：在 macOS 26.6 上，只要配置含 `deny` 子句，内核即拒绝应用（`sandbox_apply: Operation not permitted`，退出码 71），故另有 `isOsSandboxApplicable()` 实探（L55–74）。**这是代码注释中的既有事实，本卡未复测** |
| Linux 可行性 | `unshare` 只读挂载需特权，无权限即回落 `logical_fallback`（L267–311） |
| Windows | 无对应实现 |
| 风险 | 三平台都可能落到「逻辑回落」，若回落即放行则等于路径 B 但多了复杂度；若回落即拒绝则与路径 A 同样有可用性代价 |
| 结论 | 作为事实参照列出；可行性**低**，不建议单独作为方向 |

### 3.4 组合 D：B 先行 + A 收窄后续

- 现在：按路径 B 统一口径，消除误读，不改行为。
- 后续：如 Tina 认为需要，再立施工卡，把**验证 / 义务测试命令**（E1/E2 的执行点）收窄为容器执行，先覆盖 `SANDBOX_ENFORCED` 合同（已有宿主依赖），`GATEWAY_ENFORCED` 是否跟进另行拍板。
- 风险：两段之间残余照旧；收益：不在本线一次性改变缺省执行形态。

### 3.5 子进程边界比较表

| 路径 | 可行性 | 改动面 | 风险 | 对既有行为 |
| :--- | :--- | :--- | :--- | :--- |
| A 强制容器 | 中（Linux 高；macOS / Windows 依赖 Docker Desktop，未实测） | 大（编排器验证入口、执行器、镜像、档位缺省；Evidence 可能涉及） | 可用性、性能、证据形态变化 | 改变 |
| B 文档声明 | 高 | 小（docs） | 残余原样保留 | 不变 |
| C 逐命令 OS 沙盒 | 低（Darwin 有应用失败记载；Linux 需特权；Windows 无） | 中 | 回落语义两难 | 视回落策略 |
| D = B + A 收窄 | 高（第一段）/ 中（第二段） | 第一段小、第二段中 | 两段之间残余 | 第一段不变 |

---

## 4. TOCTOU 窗口（DoD-(b)）

### 4.1 窗口形态（直读）

- **上沿**：`resolveSafeWorktreePath`（`daemon/mcp/path-resolver.ts` L35）在 L99–132 向上找到已存在的 probe 路径后 `realpathSync` 比对根目录，**返回路径字符串，不持有 fd**（L134–139）。
- **写路径下沿**：`handleWriteFile` L1436 解析 → L1492 `await protectionDenied(…)` → L1588 起（有 `expected_hash` 时）`await readFile` → L1628–1631 `mkdir(recursive)` → L1633 `writeFile(safe.absolutePath)`。其间有多次 `await`，事件循环会让出，窗口被拉宽。
- **同族调用**：读 L908（L988 `open(…, "r")`）、删 L2217（L2273 `await protectionDenied`、L2356 `lstat` 只防末级 symlink、L2373 `unlink`）、列目录 L2424。另 `policy-guard.ts` 的 env 文件读取也用 `resolveSafeWorktreePath` 后 `readFileSync`（L80 一带、`collectAllContractSecrets`）。
- `mkdir(recursive)` 与 `writeFile` 都会跟随**中间目录**的 symlink；只检查末级的 `lstat` 不能覆盖父目录调换。

### 4.2 复现可能性

- P1.73 测试（L29–55）是在**同一线程**里：解析通过 → `rename` 父目录 → 在原位置建指向外部的目录 symlink → `writeFileSync(safe.absolutePath)`。这是**顺序模拟**，不需要赢得竞态。直读推断：在允许建目录 symlink 的 POSIX 平台上，该分支通常会写到外部（`reproduced=true`）；在 Windows 无 symlink 权限时会进 `catch`（`reproduced=false`）。**本卡未运行该测试，当次布尔值以 P1.73 报告所述为准**。
- 因此 `reproduced=true` 的含义是「**如果**调换发生在窗口内，写入会被导出」，**不等于**「真实并发下攻击者能稳定赢得竞态」。
- **真实利用的前提**：窗口期内存在一个能修改 Worktree 目录结构的并发方。直读可见的候选：
  1. 验证 / 命令子进程派生的后台后代——`runCommand` 正常退出时只经 `close` 进入 `finish`，仅在超时 / 中止已触发回收时才等待进程树回收（`command-runner.ts` L601–606、L672–674）；脱离进程组的后代能否残留到后续 Gateway 写入期，**未实测**。
  2. `SANDBOX_ENFORCED` 下容器内进程写挂载的 Worktree，同时宿主侧有 `resolveSafeWorktreePath` 消费者——两者是否在时间上重叠，**未核实**。
- **关键耦合**：候选 1 本身已经可以直接写 Scope 外（§2.3 E1），对它而言 TOCTOU 不增加能力；TOCTOU 只有在「子进程被关进 OS 围栏、而宿主 Gateway 仍对其可写的目录做路径操作」时才变成独立的提权通道——这正是路径 A 落地后的形态。

### 4.3 处置方案

| # | 方案 | 改动面 | 残余风险 |
| :--- | :--- | :--- | :--- |
| T1 | **fd 级写入**：用 `O_NOFOLLOW`（POSIX）打开目标后经 handle 写 | `gateway.ts` 写 / 读 / 删、`path-resolver.ts`（均 readonly，需施工卡） | `O_NOFOLLOW` 只管末级；父目录调换仍可能；Windows 无对应标志；Node 无 `openat2` / `RESOLVE_BENEATH` 的跨平台接口 |
| T2 | **二次校验**：在写入前紧邻处再次解析 / realpath（去掉中间 `await` 造成的宽窗口） | `gateway.ts` 写 / 删 | 只缩窄不关闭；仍有检查到写之间的窗口 |
| T3 | **打开后核验**：先打开得到 fd，再用 `fstat` 与路径 `lstat` / realpath 父目录比对设备号 + inode，一致才写；不一致则放弃 | 同 T1 | 与 T1 合用可让写入落在已核验的 inode 上；新建文件场景下若打开前父目录已被调换，可能在外部留下空文件，需额外处理；本卡只列方向、不设计实现（Q6） |
| T4 | **文档声明**：在规范中登记「Gateway 路径检查非原子，并发改写 Worktree 的进程可绕过；Gateway 不防同用户并发方」 | docs | 残余原样保留 |
| T5 | **消除并发方**：保证 Gateway 文件操作期间无存活的命令后代（例如命令结束即回收整组） | `command-runner.ts`、编排时序 | 依赖进程树回收的完备性（脱离进程组的后代）；未实测 |
| T6 | **移入容器**：若 Worker 写操作与执行都在容器内完成，宿主侧路径检查不再是边界 | 随路径 A | 与路径 A 同 |

### 4.4 TOCTOU 比较小结

- 在 Node 能力内，**T1 + T3（+T2）** 是最强组合，但仍非完全关闭；完全关闭需要内核级接口（`openat2` / 原生扩展）或 T6。
- 在当前「子进程无 OS 围栏」的架构下，T1–T3 的边际收益有限（§4.2 关键耦合）；在路径 A 落地后，T1–T3 的价值上升。

---

## 5. 处置选项与倾向（DoD-(d)，只列不选）

### 5.1 子进程 OS 级边界

| 选项 | 内容 | 倾向理由 |
| :--- | :--- | :--- |
| 转施工卡 | 路径 A（或其收窄版：仅验证 / 义务测试命令进容器） | 能实质关闭 E1/E2；但改动面大、需容器实测，触发本卡停工点，必须另卡 |
| 暂缓 | 维持 `ARCHITECTURE_GAP_PENDING_DECISION`，继续挂账 | 不改变任何东西；误读风险持续 |
| 不做（=路径 B） | 文档声明边界，残余按设计接受 | 成本最低、口径清楚；残余不变 |

**倾向：组合 D**——路径 B 的文档声明作为 docs 小卡先行（明确 Gateway 写 Scope ≠ 进程隔离、验证命令在宿主执行 Worker 产出代码）；路径 A 的「验证命令进容器」**暂缓**为候选施工卡，待 Tina 决定是否接受其跨平台与证据形态代价。路径 C **不做**（Darwin 应用失败记载 + Linux 特权要求 + Windows 缺失）。**此为倾向，不替 Tina 选定。**

### 5.2 TOCTOU 窗口

| 选项 | 内容 | 倾向理由 |
| :--- | :--- | :--- |
| 转施工卡 | T1 + T3（+T2）fd 级绑定写入，覆盖写 / 删 / 读 / env 文件读取 | 本地改动、可单测；但在当前架构下边际收益有限 |
| 暂缓 | 与 §5.1 的拍板联动：选路径 A 时再升为施工卡 | 避免先做收益有限的加固 |
| 不做（=T4） | 文档声明非原子、不防同用户并发方 | 与 §5.1 路径 B 口径一致 |

**倾向：T4 文档声明先行（可与 §5.1 的 docs 小卡合并），T1+T3 暂缓并与 §5.1 联动**——若 Tina 选路径 A，则 TOCTOU 加固随之转施工卡；若选路径 B，则文档声明即可。**此为倾向，不替 Tina 选定。**

---

## 6. 未实测 / 不确定清单（如实）

| # | 项 | 状态 |
| :--- | :--- | :--- |
| U1 | Stagent 验证命令执行 Worker 产出代码可越 Scope 写（E1/E2） | 直读推断，**未实测** |
| U2 | 网络 `DENY` 被直连 socket 绕过（E3） | 直读推断，**未实测** |
| U3 | P1.73 TOCTOU 测试当次 `reproduced` 值 | 本卡**未运行**；以 P1.73 报告为准 |
| U4 | 命令后代在正常退出后残留并与 Gateway 写入并发 | **未实测** |
| U5 | 容器内写与宿主侧路径检查的时间重叠 | **未核实** |
| U6 | macOS Docker Desktop 下 Worktree 挂载的性能与 symlink 语义 | **未实测**（需容器环境，属停工点，未执行） |
| U7 | `sandbox-exec` 在 Tina 现场 macOS 版本上的可应用性 | 仅引用 `os-sandbox.ts` 注释，**未复测** |
| U8 | Evidence 现有字段能否记录「命令执行位置」 | **未核**；如需改 schema 属另卡停工点 |

---

## 7. 停工点核对

| 停工点 | 是否触发 | 说明 |
| :--- | :--- | :--- |
| 需改代码才能判断 | 否 | 全部结论来自直读；需要代码才能证实的项已列入 §6 |
| 需读真凭据或 `.stagent/` | 否 | 未读取 |
| 需容器环境实测才能判定 | 否（以「未实测」标注代替） | U6/U7 未执行，不强行结论 |

---

## 8. 范围与红线

- 本 PR 仅新增本报告一个文件；产品代码、测试、`docs/ledger/README.md`、既有专项报告、台账五文件**零 diff**（台账回写按惯例另出 docs PR）。
- 不核销 P1.73 遗留两项；不核销任何挂账；不宣称独立验收；不升格独立证据；不动真供应商；不读凭据。
- 处置只列倾向，不替 Tina 选定；方向与 TOCTOU 是否转施工卡，待拍板后另出回写。
