# TASK-P1.8 跨进程持久化评估专项报告：Nonce 与归档补偿队列

> **报告元信息**
> - **任务编号**：`TASK-P1.8`（估算 S · 优先级 P1 · 纯审计/设计型）
> - **承接来源**：P1.4 遗留残余（内存单例 Nonce、Daemon 重启即失效）+ P0.16 挂账项（跨进程归档补偿持久化重试队列，P-361 登记）
> - **基线主线**：`7f75ce4c52fb117f23adea4b5c844f6b22998153`（P-366 立卡合入）
> - **报告状态**：已交付（纯审计与设计，零产品代码改动，只读路径零 diff）
> - **操作者**：由我执行
> - **诚实口径与审计边界声明（逐字保留）**：
>   **本报告属于源码静态路径审计与架构设计方案，非运行时实机动态验证；本卡只评估不施工，严禁修改任何产品代码，不实现持久化机制；发现的缺口如实记录挂账，施工另立卡；硬件级 Attestation 缺失、Merger 不重跑全量测试、容器内无 OS 级二次沙盒、跨进程 Nonce 持久化未做、真实容器运行时无 Docker 降级等五项事实边界保留，不得表述为「P0 风险完全解除」或「具备完整合同级权限强制和独立验收能力」**。

---

## 1. 审计背景与任务目标

在 Stagent 架构演进过程中：
1. **P1.4 沙箱见证 Nonce**（`TASK-P1.4`）：引入了基于 CSPRNG 的 256 位随机安全 Nonce 与合同三元组（`contract_id`、`contract_revision`、`session_id`、规范化 `worktree_root`）强绑定及单次原子消费机制，用于防御针对见证的重放伪造。然而，当前 Nonce 管理层 `WitnessNonceStore` 采用纯 Node.js 进程内 `Map` 存储，一旦 Daemon 重启，所有登记及已消费记录全数重置，跨进程持久化防重放属于既有挂账项；
2. **P0.16 归档补偿机制**（`TASK-P0.16`）：针对受控合并成功后辅助性交付资产归档失败的场景，实现了强幂等、就地比对覆写的显式补偿入口 `compensateMergeRecordsArchive` / `compensateContractRecordsArchive`。但在缺乏后台持久化重试队列（Outbox/Retry Queue）的情况下，合并落地后若辅助归档失败且未显式重试即发生进程崩溃或重启，未归档状态将永久悬停，自愈能力缺失。

本卡（`TASK-P1.8`）作为两项同属「跨进程持久化与重启恢复」主题的专项评估卡，旨在：
- **P18-P1**：全量走查枚举 Nonce 产生、校验、消费与存储的代码路径，深度剖析 Daemon 重启后未消费与已消费 Nonce 的失效影响面；
- **P18-P2**：梳理归档补偿现状与显式入口，剖析无后台重试队列下的悬挂丢失面；
- **P18-P3**：系统对比轻量落盘、嵌入式数据库、派生凭证等选型，建立 Daemon 重启窗口下的威胁模型与风险分级；
- **P18-P4**：形成包含「建议修证项 / 可接受项 / 待设计项」的三分类评估结论与落地建议，发现缺口如实挂账，施工另行立卡；
- **P18-P5**：保持零产品代码改动，守住治理底线。

---

## 2. P18-P1: Nonce 产生/校验/存储全路径枚举与失效面剖析

### 2.1 源码路径全量枚举

经对 main 主线代码（`7f75ce4`）的静态走查，Nonce 相关的全链路逻辑分布于以下核心模块：

| 阶段 / 角色 | 代码路径与行号 | 核心逻辑与调用行为 | 存储与生命周期 |
|:---|:---|:---|:---|
| **生成与绑定** | `daemon/pipeline/orchestrator.ts:1898-1906` | 在标准派工流程中，当 `current.worker_spec.control_mode === "SANDBOX_ENFORCED"` 时，调用 `getDefaultWitnessNonceStore().generateNonce(...)` 产生 256 位 Nonce 并绑定 | 写入 `WitnessNonceStore` 内部 Map，返回绑定对象 |
| **阶段派工绑定** | `daemon/pipeline/orchestrator.ts:2059-2068` | 在两段式派工流程（T/I 阶段）中，独立调用 `generateNonce(...)` 生成阶段专属绑定 | 写入 `WitnessNonceStore` 内部 Map |
| **见证组装** | `daemon/pipeline/orchestrator.ts:1915-1924, 2075-2084` | 将生成的 `nonce`、`contract_id`、`contract_revision`、`session_id` 组装进 `boundWitness`，并调用 `this.recordSandboxWitness(...)` | 随合同运行时快照暂存 |
| **见证契约校验** | `daemon/worker/sandbox/container-host.ts:345-375` | `verifySandboxWitness` 验证见证中必须包含有效非空 `nonce`；若提供 `options.expectedNonce` 则核验严格全等 | 无状态纯函数校验 |
| **合流门禁校验** | `daemon/pipeline/merger.ts:547-568` | 受控合并 `checkSandboxWitnessGates` 前置门禁中，在 `options?.consumeNonce === true` 时，调用 `getDefaultWitnessNonceStore().verifyAndConsume(...)` | 触发单次消费并落账 |
| **存储单例实现** | `daemon/pipeline/sandbox-witness-nonce.ts:43-195` | `WitnessNonceStore` 类：使用 `crypto.randomBytes(32)` 生成 CSPRNG；`verifyAndConsume` 校验四元组匹配与 `consumed` 状态；`getDefaultWitnessNonceStore()` 提供进程单例 | **纯内存态 `Map<string, WitnessNonceBinding>`，无任何落盘机制** |

### 2.2 Daemon 重启后的失效面与安全影响剖析

由于 `WitnessNonceStore` 驻留于 Node.js 进程内存堆中，Daemon 发生异常崩溃、OOM 或管理员平滑重启时，内存态 `nonces` Map 完全清空。具体影响面呈现严格的分化：

#### (1) 未消费 Nonce 丢失面（Fail-Closed 阻断）
- **触发时序**：Worker 派工启动后生成 Nonce 登记于内存；Worker 成功执行产出 `SandboxWitness`；在调用 Merger 执行受控合并前，Daemon 进程重启；
- **代码行为**：重启后 Daemon 收到合并请求，Merger 调用 `store.verifyAndConsume(...)`；因内存 Map 为空，直接抛出 `[E_NONCE_NOT_FOUND] 未知或未登记的沙箱见证 Nonce`；
- **合流结论**：Merger 捕获后抛出 `MergeGateError("E_CANNOT_MERGE")`，合流被**严格拒绝**；
- **安全与可用性定性**：
  - **安全维度**：完全符合 **fail-closed（失败关闭）** 准则，没有任何未经验证或伪造的见证能够越过门禁，未造成安全降级；
  - **可用性维度**：产生「合法派工成果因服务重启无法合流」的可用性截断，用户必须重新触发派工流程。

#### (2) 已消费 Nonce 记录丢失面（理论重放窗口）
- **触发时序**：Worker 派工完成，Merger 核验通过并消费 Nonce（`consumed = true`），合流成功；随后 Daemon 重启，内存 Map 被清除；
- **潜在重放风险**：
  - 若此时恶意攻击者或并发时序持有一份合法的历史见证副本尝试再次请求合并：
    - 因重启后 Nonce 已从内存消失，直接触发 `E_NONCE_NOT_FOUND`，仍会被 fail-closed 拦截；
    - **真正的风险窗口**发生在**有状态恢复机制被不当引入时**：如果后续引入了从快照/日志盲目重建 Nonce 登记、却未同步恢复已消费状态（`consumed: true`）的机制，攻击者便可利用已被消费的见证实施重放；
    - 此外，因 CSPRNG 具备 256 位熵（碰撞概率为 $2^{-256}$），不存在新旧 Nonce 冲突利用可能；
  - **定性**：当前内存单例模式在重启后通过「无差别报错 `E_NONCE_NOT_FOUND`」阻止了重放，但本质上是以牺牲重启后的合流幂等性与可用性为代价换取的安全防御。

---

## 3. P18-P2: 归档补偿现状与丢失面枚举

### 3.1 现状入口枚举

当前代码中的归档补偿逻辑由 `TASK-P0.16` 引入，分布如下：

| 入口函数 | 文件与行号 | 职能定位 | 执行特性 |
|:---|:---|:---|:---|
| `compensateContractRecordsArchive` | `daemon/pipeline/records-archive.ts:229-445` | 底层强幂等补偿引擎：扫描 `repoRoot` 与 `.stagent/records/`，就地比对 `demo-confirm.json`、`demo-index.html`、`runs/` 等元数据与产物文件，对缺失损坏项进行原子重写，更新 `audit-manifest.json` | 同步阻塞执行、文件原子覆写、结果强结构化返回 |
| `compensateMergeRecordsArchive` | `daemon/pipeline/merger.ts:1464-1509` | 上层合并补偿接口：封装合同与提交上下文，调用底层引擎，并将结果通过 `publicDeliveryCopy` 投射为统一的 `deliveryTerminal`（成功收敛为「已交付归档」，失败维持「已合入未归档 (降级)」） | 仅在外部显式调用时触发，无自主调度与重试队列 |

### 3.2 悬挂丢失面剖析

当前系统缺乏后台跨进程持久化重试队列（Outbox Pattern），存在以下明确的丢失与悬挂面：

1. **瞬时 I/O 故障导致永久降级悬停**：
   受控合并在主干 Git 提交创建成功后，辅助归档若由于临时文件锁、磁盘配额抖动或网络文件系统短暂中断而返回 `recordsArchive.ok === false`；系统立即投射为降级态。若没有外部客户端再次显式调用 `POST /api/contracts/:id/compensate-archive`，该合同将**永久保持降级状态**，不会自愈；
2. **进程崩溃导致待重试意图丢失**：
   在合并发生且归档失败的瞬间，若 Daemon 遭遇宿主关机、崩溃，由于内存中没有记录「哪些合同需要异步补偿归档」，Daemon 重启后完全没有历史任务队列可读取，丢失了自动发起补偿的触发机制；
3. **缺乏指数退避与死信机制**：
   当前唯一的重试路径是人工或外部 HTTP 触发，缺少防雪崩的指数退避重试、最大重试次数限制和 Dead Letter Queue（死信队列）落盘告警，无法对永久性磁盘损坏与瞬态偶发故障进行梯级治理。

---

## 4. P18-P3: 持久化方案选型对比与威胁模型分析

### 4.1 持久化方案选型对比

针对 Stagent「本地优先、零重型外部依赖、轻量可移植」的架构原则，对比三类持久化设计路径：

| 维度 | 方案 A：本地原子文件落盘（推荐） | 方案 B：嵌入式数据库（SQLite） | 方案 C：HMAC 确定性派生凭证 |
|:---|:---|:---|:---|
| **基本思路** | 在 `.stagent/security/nonces/` 与 `.stagent/recovery/archive-retry/` 目录下按 ID 存放原子 JSON 文件 | 引入 `node:sqlite` 或 `better-sqlite3` 维护轻量本地表结构 | 不存储 Nonce，利用 Daemon 私钥与合同元数据通过 HMAC 派生确定性凭证 |
| **外部依赖** | **零外部依赖**（纯原生 `node:fs` + `writeAtomic`） | 需依赖原生 C++ 模块或绑定高版本 Node 实验特性 | 零外部依赖（纯原生 `node:crypto`） |
| **防重放能力** | **完全具备**（文件单次写入/原子重命名/已消费标记落盘） | **完全具备**（数据库事务行锁保证单次消费） | **无法单独防重放**（数学推导无法证明「未曾使用」，仍需状态存储已消费位图） |
| **崩溃恢复能力** | **高**（重启直接读取目录重构内存缓存或扫描重试） | **高**（WAL 模式崩溃自愈） | 不适用（无状态重试队列） |
| **跨平台兼容性** | **优秀**（已在多平台 CI 验证过原子写入模式） | 存量 Windows/macOS CI 存在编译/锁文件脆弱性 | 优秀 |
| **维护治理成本** | 需设计定期 TTL/GC 清理，防止文件泄漏膨胀 | 需维护迁移脚本、连接池与锁冲突重试 | 理论复杂度高、实际仍需存储层 |
| **综合评价** | **最优推荐路径**：与既有 `.stagent/records/` 风格统一，侵入性最小 | 次选：引入复杂度过高，暂不匹配当前阶段需求 | **否决**：无法真正消除状态持久化诉求 |

### 4.2 Daemon 重启窗口威胁模型与风险分级

针对 Daemon 重启的异常窗口，建立如下威胁矩阵与防护分级：

```
[重启窗口威胁分析拓扑]
                      +-------------------+
                      |   Daemon 发生重启  |
                      +---------+---------+
                                |
        +-----------------------+-----------------------+
        |                                               |
        v                                               v
[THREAT-01 / THREAT-02]                         [THREAT-03 / THREAT-04]
  Nonce 防重放与伪造                              归档补偿可靠性与并发竞争
        |                                               |
        +-- T1: 离线伪造 Nonce (LOW)                    +-- T3: 归档补偿意图丢失 (MEDIUM)
        +-- T2: 重启后旧 Nonce 重放 (MEDIUM)            +-- T4: 文件锁失效导致脏覆写 (LOW)
```

| 威胁编号 | 威胁场景描述 | 现有防御机制 | 风险级别 | 持久化实施建议与规避方案 |
|:---|:---|:---|:---|:---|
| **THREAT-01** | **离线伪造 Nonce**：攻击者在 Daemon 重启期间猜测合法 Nonce | 256 位 CSPRNG 熵空间（$2^{256}$），不可碰撞 | **LOW** | 维持 CSPRNG 生成标准；落盘文件权限设置为只允许宿主进程属主读写 |
| **THREAT-02** | **重启后旧 Nonce 重放**：攻击者利用重启时隙提交历史已消费见证 | 重启后内存清空触发 `E_NONCE_NOT_FOUND`，fail-closed 拦截 | **MEDIUM** | 将 `consumed: true` 标记原子落盘，重启后加载已消费黑名单或 TTL 过滤池 |
| **THREAT-03** | **归档补偿意图丢失**：合并落地但归档降级，重启后无后台调度导致永久挂起 | 仅支持客户端显式 HTTP 重新发起补偿，无自愈 | **MEDIUM** | 建立基于 `.stagent/recovery/archive-retry/` 的持久化 Outbox 队列与自启扫描器 |
| **THREAT-04** | **并发文件锁失效**：多进程同时尝试消费 Nonce 或覆写归档产生竞态 | 单 Daemon 进程模式；依赖 Node 事件循环排队 | **LOW** | 文件落盘采用 `writeAtomic`（临时文件写入 + 原子 `fs.rename`）杜绝脏读 |

---

## 5. P18-P4: 专项评估三分类归拢与落地推荐

经全面评估，将本次审计发现项归拢为三大分类：

### 5.1 建议修证项（待后续立卡施工）
以下项目为本次评估识别出的可靠性提升项，按治理纪律**不直接在本次纯审计任务中施工，需单独立卡推进**：
1. **`REC-P18-01`（轻量本地文件 Nonce 持久化）**：
   - 目标：在 `WitnessNonceStore` 中增加可选的落盘支持（例如 `.stagent/security/nonces/`）；
   - 机制：Nonce 注册时原子落盘 `[nonce].json`，消费时通过原子重命名或追加 `.consumed` 标记落盘；
   - 恢复：Daemon 启动时加载有效窗口内的未消费/已消费记录，消除重启导致的合法派工被误判拦截；
2. **`REC-P18-02`（跨进程归档补偿持久化重试队列）**：
   - 目标：实现本地 Outbox 模式的归档补偿队列；
   - 机制：在 `merger.ts` 中当 `recordsArchive.ok === false` 时，原子写入待补偿意图文件到 `.stagent/recovery/archive-retry/`；
   - 调度：Daemon 启动及后台定时器挂载退避重试调度器（最多 5 次，指数退避），自愈归档资产并最终将交付态刷新为完全收敛；
3. **`REC-P18-03`（持久化资产生命周期与 GC 清理）**：
   - 目标：避免 Nonce 与重试任务文件无界增长；
   - 机制：引入 TTL 策略（如已消费 Nonce 保留 24 小时后自动清理；已成功归档任务立即清理），防止目录膨胀。

### 5.2 当前架构可接受项（维持挂账现状）
以下项目属于在当前系统约束下具备明确安全兜底、暂时无需紧急改造的项目：
1. **`ACC-P18-01`（单进程内存 Nonce 安全有效）**：
   在 Daemon 持续运行且无异常重启的主流场景下，`WitnessNonceStore` 的 CSPRNG 随机性与四元组（合同、版本、会话、工作树路径）校验机制严密，能完整阻止见证重放；
2. **`ACC-P18-02`（重启后丢失符合 Fail-Closed 边界）**：
   Daemon 重启后内存清空，导致未合流见证返回 `E_NONCE_NOT_FOUND` 被 Merger 坚决拒绝。此行为符合安全工程中的「宁拒不误合」原则，未发生越权放行；
3. **`ACC-P18-03`（单次显式归档补偿的强幂等性）**：
   `compensateContractRecordsArchive` 基于文件哈希比对与原子覆写，多次调用不会引入脏数据，已能满足上层显式补救的业务需要。

### 5.3 待深入设计项（长期演进）
以下项目涉及全局架构或硬件级信任根演进，需在更长周期内协同规划：
1. **`DES-P18-01`（分布式/多 Worker 见证协同）**：
   若未来 Stagent 演进为多机或跨物理节点 Worker 架构，需结合分布式 KMS、硬件 TPM 签名或基于共享密钥的跨节点可信 Nonce 服务，超出单机本地文件落盘范畴；
2. **`DES-P18-02`（Git 提交与审计资产原子两阶段提交）**：
   目前受控合并采用「先落地 Git 主线提交，后写入归档审计资产」的两阶段顺序，代码提交与文件系统归档并非同一个原子事务。未来可探讨将审计资产直接打入专用 Git Origns/Refs 分支，利用 Git 对象数据库实现真正的原生事务绑定。

---

## 6. P18-P5: 纯审计设计规范与零代码改动核验

本次任务恪守以下规范底线：
- **零产品代码修改**：未对 `daemon/pipeline/sandbox-witness-nonce.ts`、`daemon/pipeline/merger.ts`、`daemon/pipeline/records-archive.ts`、`daemon/pipeline/orchestrator.ts`、`daemon/worker/sandbox/container-host.ts` 做任何修改；
- **只读路径零 diff**：所有 readonly 文件保持完全干净；
- **治理落盘对齐**：仅落盘本专项报告 `docs/ledger/p1-8-cross-process-persistence-audit.md` 并更新 `docs/ledger/README.md` 台账状态；
- **诚实口径锁定**：五项安全事实边界保持挂账，绝不进行过度安全承诺。
