# TASK-P1.32 意图编译超时恢复缺口评估报告

- **任务卡**：`TASK-P1.32`（意图编译超时恢复缺口评估，Intent Compiler Timeout Recovery Gap Assessment · 纯评估型）
- **执笔时间**：2026-12-03
- **操作者**：由我执行
- **基线 commit**：`489342d7c33a79ca8379b69f703597feb415c089`（PR #562 squash 合入 main，P-423）
- **核验依据**：[`p419-official-playtest-20261203.md`](./p419-official-playtest-20261203.md) L144 官方真实试玩台账记录，以及只读核查以下 6 个核心代码文件：
  1. `daemon/supervisor/intent-compiler/compile-loop.ts`
  2. `daemon/supervisor/intent-compiler/openai-compiler-client.ts`
  3. `daemon/supervisor/intent-compiler/host.ts`
  4. `daemon/server.ts`
  5. `daemon/supervisor/journey/orchestrate.ts`
  6. `daemon/supervisor/journey/draft-contract-id.ts`
- **红线与审批边界**：**本报告纯属只读评估，不改写任何产品代码**；不修改编译器超时阈值与定时器逻辑、不修改微重试范围、不修改用户回合登记与旅程分流契约、不修改草案落盘状态机；所有修证建议须另行点名立卡。五项事实边界保留，P0/P1 风险未宣称完全解除。

---

## 1. 评估背景与问题再现

### 1.1 试玩现场真实记录（P-419 L144）

在 2026-12-03 的官方真实试玩中，试玩员执行意图输入 T1，触发了意图编译循环。日志记录了如下事件（时间戳 `2026-12-03T01:26:48.593Z`）：

```json
{
  "kind": "compiler_failure",
  "stage": "model",
  "detail": "timeout",
  "failure_count": 1,
  "prompt_version": 2,
  "elapsed_ms": 30005,
  "ua": 0,
  "ub": 1,
  "client_detail": "aborted"
}
```

### 1.2 故障现象与闭环阻断

1. **硬超时触发**：意图编译器调用底层模型请求在 30 秒硬超时（`COMPILER_MODEL_TIMEOUT_MS = 30_000`）处被 `AbortController.abort()` 中止，耗时 30005ms。
2. **静默失败清空横幅**：`compile-loop.ts` 捕获 abort 错误后记为 `stage="model", detail="timeout"`，由于 `failure_count === 1 < 3`，调用 `onBanner(null)` 清空横幅，界面未向用户展现任何显式超时错误。
3. **同 T1 无法恢复**：`runOnce` 失败直接退出，`batchCursor` 未推进；但内部未设置任何重新驱动或重试的定时器。
4. **旅程生成草稿与方案脱节**：前端已在 `POST /api/supervisor/turns` 中登记过 T1 并持有 `turn_id` 与 `turn_text_sha256`。后续调用 `POST /api/supervisor/journey` 时，`server.ts` 检查到 `registeredTurn === true`，因而跳过了 `host.commitUserTurn`；随后继续走 `orchestrateJourney` 生成了 `MAJOR_DRAFT` 草稿合同（落盘在 `.stagent/contracts/drafts/`）。此时系统陷入严重脱节：**右栏草案已就绪，但中栏方案账本 `scheme-active.json` 完全未生成增量（中栏始终 `available=false`）**。
5. **评测纪律阻断**：试玩纪律严格禁止官方擅自发送 T2 改述（改述不符合用户真实自然表达且会破坏评测客观性），导致整个旅程在方案阶段死锁，最终未能走到 `MERGED`。

---

## 2. P132-P1 超时路径与边界代码直读

### 2.1 完整时序流（ASCII Sequence Diagram）

```text
[用户输入 T1] 
      │
      ▼
[前端 Web 界面] ── 1. POST /api/supervisor/turns { text: "..." } ──> [daemon/server.ts:4766]
                                                                        │
                                                               2. host.commitUserTurn()
                                                                        │
                                                                        ▼
                                                             [daemon/host.ts:202]
                                                             - seq++, userAliasSeq++
                                                             - persistTranscript()
                                                             - loop.notifyUserTurnCommitted("T1")
                                                                        │
                                                                        ▼
                                                             [compile-loop.ts:486]
                                                             - pendingTurnIds.push("T1")
                                                             - armDebounce(1200ms)
                                                                        │
                                                               (1200ms 防抖结束)
                                                                        │
                                                                        ▼
                                                             [compile-loop.ts:520 kick()]
                                                             - runOnce(0)
                                                             - onBanner("正在理解...")
                                                             - callModel()
                                                               │
                                                               ├── 启动 30s 定时器
                                                               │   setTimeout(controller.abort, 30000)
                                                               │
                                                               └── client.generate() 发起请求
                                                                        │
                                                                   (30005ms 耗尽)
                                                                        │
                                                                        ▼
                                                             [controller.abort() 触发]
                                                                        │
                                                                        ▼
                                                     [openai-compiler-client.ts:182]
                                                     - 检测到 req.signal?.aborted === true
                                                     - 跳过 P1.23 schema 微重试 (fail-closed)
                                                     - 返回 { ok: false, reason: "canceled", detail: "aborted" }
                                                                        │
                                                                        ▼
                                                             [compile-loop.ts:737]
                                                             - canceled 映射为 reason: "timeout"
                                                             - noteFailure("model", "timeout", 30005)
                                                             - failureCount = 1 (< 3)
                                                             - onBanner(null) 清空横幅！
                                                             - batchCursor 未推进 (维持 null)
                                                             - runOnce 结束退出，无后续定时器
                                                                        │
[前端 Web 界面] ── 3. POST /api/supervisor/journey { turn_id: "T1", ... } ──> [server.ts:4926]
                                                                                │
                                                                - registeredTurn = true (哈希匹配通过)
                                                                - if (!registeredTurn) 跳过 commitUserTurn!
                                                                - 不会重新 kick 编译循环
                                                                - orchestrateJourney() 生成 MAJOR_DRAFT
                                                                - persistJourneyDraft() 草稿落盘
                                                                                │
                                                                                ▼
                                                                 [返回 200 + draft contract_id]
                                                                 - 结果：草稿落盘，中栏 scheme 账本缺失！
```

### 2.2 状态机转移图（State Machine Diagram）

```text
       ┌────────────────────────┐
       │   Idle / Ready         │
       └───────────┬────────────┘
                   │
                   │ notifyUserTurnCommitted("T1")
                   ▼
       ┌────────────────────────┐
       │   Debouncing (1.2s)    │
       └───────────┬────────────┘
                   │
                   │ timer expires -> kick()
                   ▼
       ┌────────────────────────┐
       │   Running (callModel)  │ ──── 30s 定时器启动
       └───────────┬────────────┘
                   │
                   ├── (正常完成且 Schema 合法) ─────────> [Assemble & Merge & CAS] ──> [Applied]
                   │
                   ├── (Schema 校验失败 & 未 abort) ──────> [P1.23 反馈微重试限 1 次]
                   │
                   └── (30s 耗尽: controller.abort)
                           │
                           ▼
               ┌────────────────────────┐
               │   Timeout Aborted      │
               └───────────┬────────────┘
                           │
                           │ signal.aborted == true
                           │ (直接拒绝 P1.23 微重试)
                           ▼
               ┌────────────────────────┐
               │   Rejected (Failure=1) │
               │   - onBanner(null)     │
               │   - batchCursor 不变   │
               │   - 无重试驱动定时器   │
               └───────────┬────────────┘
                           │
                           │ 前端带原 turn_id 请求 /api/supervisor/journey
                           ▼
               ┌────────────────────────────────────────────────────────┐
               │   Journey 草案双轨脱节孤岛状态                         │
               │   - server.ts: 跳过 commitUserTurn (防重复设计)        │
               │   - server.ts: 继续走 orchestrateJourney              │
               │   - 产物: MAJOR_DRAFT 已落盘，但 scheme-active.json 无 │
               │   - 状态: 中栏 available=false，流水线停滞在方案阶段   │
               └────────────────────────────────────────────────────────┘
```

### 2.3 关键代码锚点与事实查验表

| 序号 | 所在文件与行号 | 关键逻辑事实 |
| :--- | :--- | :--- |
| **A-1** | `daemon/supervisor/intent-compiler/compile-loop.ts` L52 | `export const COMPILER_MODEL_TIMEOUT_MS = 30_000;` 定义全局 30 秒硬超时常量。 |
| **A-2** | `daemon/supervisor/intent-compiler/compile-loop.ts` L722-751 | `callModel` 内部创建 `new AbortController()`，用 `setTimeoutFn(..., 30000)` 触发 `controller.abort()`；并在捕获 `result.reason === "canceled"` 时转换为 `{ ok: false, reason: "timeout", detail: "aborted" }`。 |
| **A-3** | `daemon/supervisor/intent-compiler/openai-compiler-client.ts` L182-184 | `if (req.signal?.aborted) return { ok: false, reason: "canceled", detail: "aborted" };`。在初次请求出错后，若已收到 abort 信号，直接 fail-closed 返回，绝不触发后续的 P1.23 反馈微重试。 |
| **A-4** | `daemon/supervisor/intent-compiler/compile-loop.ts` L638-644 | `runOnce` 内部如果 `!modelResult.ok`，调用 `this.noteFailure` 后直接 `return;`，**未推进 `this.batchCursor`**。 |
| **A-5** | `daemon/supervisor/intent-compiler/compile-loop.ts` L893-910 | `noteFailure` 递增 `this.failureCount`，若 `< COMPILER_FAILURE_PROMPT_THRESHOLD (3)`，执行 `this.deps.onBanner?.(null)`，导致横幅静默消失。 |
| **A-6** | `daemon/server.ts` L4766-4815 | `handleSchemeTurnRegister`（`POST /api/supervisor/turns`）将原话写入 transcript 并计算 sha256 返回给前端，同时触发编译宿主。 |
| **A-7** | `daemon/server.ts` L4930-4948 | `handleSupervisorJourney` 接收前端回传的 `turn_id` 与 `turn_text_sha256`，校验通过后将 `registeredTurn` 标为 `true`。 |
| **A-8** | `daemon/server.ts` L5044-5051 | `if (!registeredTurn) { host.commitUserTurn(...) }`。因 `registeredTurn === true`，彻底跳过意图编译通知；无论编译循环是成功还是失败。 |
| **A-9** | `daemon/server.ts` L4970+ 及 `orchestrate.ts` L8-43 | 无论意图编译器状态如何，依然执行 `orchestrateJourney` 并调用 `generateContractDraft`，生成并持久化 `MAJOR_DRAFT` 草稿合同。 |

---

## 3. P132-P2 定性三分类与深度依据

根据任务卡 DoD 要求，针对出现的三处关键机制分别进行定性分析：

### 3.1 机制一：30 秒硬超时阈值定义（`COMPILER_MODEL_TIMEOUT_MS = 30_000`）

- **定性结论**：**【设计如此 / 参数偏紧（待动态化）】**
- **依据与分析**：
  1. **防御性边界不可或缺**：意图编译运行在 Daemon 进程内部。若完全不设超时，一旦外部大模型网关发生挂死或长连接假死，将导致单个编译批次永久占用 `inFlight = true`，使后续所有的用户 turn 永远无法被处理。因此，必须存在硬超时断路器，这属于架构上的【设计如此】。
  2. **30s 阈值在复杂交互下偏紧**：意图编译器需接收当前完整的草案状态、历史 transcript、系统 prompt 以及庞大的 Zod 提取 Schema。在冷启动、模型网络波动或推理高负载时，单次请求容易在 25~35 秒区间浮动。当前一刀切定死为 30,000ms 常量，容错缓冲极小。
  3. **结论**：超时机制本身是设计如此，但静态写死 30s 属于参数偏紧，未来应考虑支持按 prompt 规模动态自适应或环境变量可配置。

### 3.2 机制二：同 T1 超时后无就地恢复 / 重试驱动通道

- **定性结论**：**【真缺陷（Defect）】**
- **依据与分析**：
  1. **数据未丢但驱动死锁**：`batchCursor` 在失败后没有推进，这保护了未成功编译的 turn 不会被丢弃。然而，`compile-loop.ts` 内部**没有安排任何重试驱动定时器**。一旦 `runOnce` 因超时退出，`inFlight` 重置为 `false`，但再也没有任何内部事件去唤醒它。
  2. **P1.23 微重试对超时完全盲区**：P1.23 设计的微重试机制其触发条件为 `failureInfo.kind === "schema"`。对于网络抖动或耗时恰好达到 30s 的超时中断，`req.signal.aborted` 被置为 `true`，客户端直接返回 `canceled`，微重试完全不生效。
  3. **UI 表现静默，用户与前端无法感知**：因为失败次数为 1（未达到 3 次的严重故障阈值），`noteFailure` 执行 `onBanner(null)`。前端既看不到报错，也看不到重试按钮，界面表现为“什么都没发生”，陷入完全死锁。
  4. **结论**：超时后无法在同一条原话上就地自愈或提供外部恢复通道，是导致主线在方案阶段停滞的直接机制缺陷。

### 3.3 机制三：二次 journey 绕过编译致草案脱节

- **定性结论**：**【待设计（Design Gap / 状态协同缺陷）】**
- **依据与分析**：
  1. **防重复逻辑与容错恢复的语义冲突**：`server.ts` 中的 `if (!registeredTurn) { host.commitUserTurn(...) }` 本意是为了防止在同一个 HTTP 交互中重复登记 transcript 原话（避免同一句话被多次计入流水）。这一机制在编译成功时运作正常。
  2. **缺乏意图编译结果与旅程草案生成的协同门禁**：当前架构下，“意图编译（方案生成）”与“旅程编排（合同草案生成）”实际上是两条松散解耦的管道：
     - `POST /api/supervisor/turns` 触发了意图编译管道；
     - `POST /api/supervisor/journey` 触发了旅程草案生成管道。
     旅程编排在执行 `generateContractDraft` 时，**完全不检查意图编译器的当前健康状态**。当意图编译器超时夭折时，旅程编排依然“假装一切正常”地生成并落盘了 `MAJOR_DRAFT` 合同。
  3. **导致系统状态裂解**：右栏已经出具了草案合同（带有 `contract_id`），但中栏的 `scheme-active.json` 完全空白（或停留在旧版本）。中栏状态为 `available=false`，用户无法对方案进行审查或推进，整体系统处于不一致的裂解孤岛状态。
  4. **结论**：属于架构上未对“编译失败时旅程如何协同反应”进行闭环设计，需要通过明确的状态协同契约来收口。

---

## 4. P132-P3 修证方向权衡与工作量估算

针对上述定性，提出以下四个候选修证方向及其技术权衡：

### 4.1 方向一：Client 层超时微重试（Micro-retry on Timeout）

- **技术方案**：
  - 在 `compile-loop.ts` 或 `openai-compiler-client.ts` 中，当检测到初次请求因超时 abort 时，若总耗时未超上限，重新创建带有独立超时定时器的请求，允许 1 次短暂微重试。
- **优缺点分析**：
  - *优点*：实现轻量，对上层透明。
  - *缺点*：若单次超时为 30s，重试 1 次意味着上层需要等待 60s，容易导致前端 HTTP 请求超时或用户失去耐心；且如果模型网关出现持续性故障，微重试依然无法根本解决问题。
- **估算**：**S**。

### 4.2 方向二：显式重试通道与前端状态感知（推荐核心方向）

- **技术方案**：
  1. **编译失败态显式化**：当 `failureCount < 3` 且发生 `timeout` 时，不再调用 `onBanner(null)` 抹除状态，而是下发专属提示（如 `BANNER_TEXT = "方案意图解析超时，请点击重试"`），并向前端透传该状态。
  2. **显式重试接口**：在 Daemon 提供 `POST /api/supervisor/turns/:turn_id/retry`，或者在 `POST /api/supervisor/journey` 发现该 `turn_id` 处于未完成/超时状态时，主动触发编译宿主的重新唤醒（`host.recompileTurn(turn_id)` 或 `loop.retryPending()`）。
  3. **解除 `registeredTurn` 阻断**：在 `server.ts` 中，当 `registeredTurn` 匹配但编译状态处于 `rejected` 或 `timeout` 时，允许有条件地重新唤起意图编译，而不是直接跳过。
- **优缺点分析**：
  - *优点*：闭环完备，彻底根除“静默死锁”与“双轨脱节”，用户与官方评测员拥有明确的操作路径。
  - *缺点*：改动面涉及 Daemon 端点、状态感知与 `compile-loop` 内部驱动。
- **估算**：**M**。

### 4.3 方向三：动态分级超时阈值（Adaptive / Configurable Timeout）

- **技术方案**：
  - 将 `COMPILER_MODEL_TIMEOUT_MS` 改为可配置（支持环境变量 `STAGENT_COMPILER_TIMEOUT_MS`，默认从 30s 放宽至 45s~60s）；或根据输入 prompt 字符量/Token 预估进行阶梯式超时分配（如首轮冷启动 60s，后续小增量 30s）。
- **优缺点分析**：
  - *优点*：直接减少因正常慢请求导致的超时触发率。
  - *缺点*：属于参数调优，无法替代失败后的恢复机制。
- **估算**：**S**。

### 4.4 方向四：评测纪律与官方指引规范

- **技术方案**：
  - 在官方试玩指南与评测纪律中明确规定：当界面出现方案超时提示时，试玩员点击界面“重试”按钮属于合规操作，不违反“禁止改述原话”的纪律约束。
- **估算**：**S**（纯文档与规范说明）。

### 4.5 综合修证建议与立卡推荐

**推荐实施组合：方向二（核心修复：显式重试通道与状态协同） + 方向三（辅助放宽：超时阈值适当放宽至 45s 并支持环境配置）**。
- **建议立卡**：建议 Tina 另行点名立卡 **`TASK-P1.33`（意图编译超时就地重试与旅程协同修证）**，估算为 **M**。
- **改动面预估**：
  - `daemon/supervisor/intent-compiler/compile-loop.ts`（增加显式重试入口与失败状态保留）
  - `daemon/supervisor/intent-compiler/host.ts`（暴露重试方法）
  - `daemon/server.ts`（journey 遇到未完成 turn 时的协同处理逻辑，以及新增重试路由）
  - `src/lib/journey/compiler-banners.ts`（新增超时提示文案）
  - 相应单元测试与集成测试。

---

## 5. 结论与账本状态更新

1. **定性总结**：
   - 30s 超时阈值属于【设计如此 / 参数偏紧】；
   - 超时后无就地恢复驱动属于【真缺陷】；
   - 二次 journey 绕过编译致草案脱节属于【待设计（状态协同缺口）】。
2. **零代码改动保证**：本评估过程严格遵守 2 条 writable / 6 条 readonly 边界，**未改动任何产品代码**。
3. **挂账核销与后续动作**：
   - 本报告落盘后，`TASK-P1.32` 的评估任务全部完成；
   - `docs/ledger/README.md` 开放项中的 `TASK-P1.32` 更新为已评估核销，并将修证建议挂账登记；
   - 待 Tina 另行点名立卡实施修证（推荐 `TASK-P1.33`，估算 M）。
4. **状态维持**：合同 `MERGED`、端到端闭环走通一次口径不变（第五次独立证据）；五项事实边界保留，P0/P1 风险未宣称完全解除。
