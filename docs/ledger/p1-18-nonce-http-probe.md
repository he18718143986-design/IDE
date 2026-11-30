# TASK-P1.18 专项报告：Nonce HTTP 验收 / 运维探口

> **报告元信息**
> - **任务编号**：[`TASK-P1.18`](../specs/development-tasks-completed.md#task-p1.18)（估算 M · 优先级 P1 · 施工型 · 立卡 P-389 / [#513](https://github.com/he18718143986-design/IDE/pull/513) squash `f95898a40295a765acf57ed8f8875c4b9d5a1e56`；施工 [#516](https://github.com/he18718143986-design/IDE/pull/516) squash `f1e95fc84a2226889364c5698e40a94a26cd12a7`，完工回写 P-391）
> - **授权**：Tina 点名开工 `TASK-P1.18`（t1504u）；完工回写授权见 t1505u「按先例授权合并 #516」。本报告随施工 PR 落盘。施工时卡面仍为 `NEW_TASK`；完工回写（P-391）后正文迁至 completed。
> - **基线主线**：`30af10cf3e536f7ec2def620f4cc0aac5c055103`（P-390 / [#515](https://github.com/he18718143986-design/IDE/pull/515) squash；父提交 `940f9ae56de0d3a970e043b36743a1ebf9b3aeb1` / [#514](https://github.com/he18718143986-design/IDE/pull/514)）
> - **操作者**：由我执行
> - **施工时间**：2026-12-01，时间均标注 Asia/Hong_Kong（UTC+8）
> - **诚实口径（逐字保留）**：本卡只加验收 / 运维探口。不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除。不改绿场不签发 Nonce 的条件，不改状态机语义，不引入外部依赖，不按 `DES-P18-01` 多机模型画探口。继续挂账 8 条设计项维持不动。五项事实边界保留。不放宽「只有 MERGED 才算交付」。

---

## 1. 探口设计（P118-P1）

设计先于落地。探口是官方验收 / 运维入口，用来核对签发、消费与查询；**不是**改签发条件的通道，也不是生产派工替代路径。

### 1.1 官方 HTTP 路径与方法

| 能力 | 方法与路径 | 请求体要点 | 成功 | 关键失败 |
| :--- | :--- | :--- | :--- | :--- |
| 签发 | `POST /api/nonce/issue` | `contract_id`、`session_id`、`worktree_root`；可选 `contract_revision`（须与权威版本一致） | 200 `{ issued: true, control_mode, binding }` | 见下 |
| 消费 | `POST /api/nonce/consume` | `nonce`、`contract_id`、`contract_revision`、`worktree_root`；可选 `session_id` | 200 `{ consumed: true, binding }` | 已消费重放 409 `E_NONCE_ALREADY_CONSUMED` |
| 查询 | `POST /api/nonce/query` | `{ nonce }`（Nonce 放请求体，避免进入 URL / 访问日志） | 200 `{ found: true, binding }` | 404 `E_NONCE_NOT_FOUND` |

未知 `/api/nonce/*` 路径返回 404；已知路径但方法不是 POST 返回 405。鉴权失败统一 401 `{ error: "Unauthorized" }`，响应不含 Nonce。

### 1.2 鉴权主体

探口属于管理面，鉴权沿用既有 `StagentDaemon.isAuthorized`：只接受 `Authorization: Bearer <sessionToken>`，**不接受** `?token=` query（TASK-D.1 FAIL：query 会进访问日志与浏览器历史）。

受限 `mcpToken` 不得通行本探口。`mcpToken` 仍只允许访问 `/api/mcp`（`isMcpAuthorized`）。用 mcpToken 调签发 / 消费 / 查询一律 401。这与 `/api/contracts`、`/api/supervisor` 等管理面一致。

### 1.3 绿场边界与防绕过

签发条件的权威仍在编排器：`daemon/pipeline/orchestrator.ts` 仅当 `current.worker_spec.control_mode === "SANDBOX_ENFORCED"` 才调用 `generateNonce`。本卡**不改**这两处调用点。

探口是入口，必须自行守住同一条边界，否则会把 `WitnessNonceStore.generateNonce` 裸暴露成无 `control_mode` 检查的 HTTP（卡面 fail 条件）：

1. 签发前按合同权威存储查找 `worker_spec.control_mode`（`orchestrator.getStore().get(contract_id)`），**不信任请求体 `control_mode`**。测试覆盖：绿场合同请求体自称 `SANDBOX_ENFORCED` 仍拒绝。
2. 仅当权威档位是 `SANDBOX_ENFORCED` 才调用 `store.generateNonce`。
3. `GATEWAY_ENFORCED`（官方绿场默认）以及其他非 `SANDBOX_ENFORCED` 档位（含 `UNCONTROLLED_EXTERNAL`）返回 **409**：

```json
{
  "issued": false,
  "code": "E_NONCE_CONTROL_MODE_DENIES_ISSUE",
  "error": "当前档位不签发 Nonce",
  "control_mode": "GATEWAY_ENFORCED"
}
```

4. 该响应不含 `binding` / `nonce`，也不调用 `generateNonce`（测试用 spy 锁定）。
5. 合同不存在：404 `E_NONCE_PROBE_CONTRACT_NOT_FOUND`，不签发。
6. 消费走已交付的 `verifyAndConsume`，已消费重放仍 fail-closed（409 `E_NONCE_ALREADY_CONSUMED`）。消费探口不根据当前档位「补发」Nonce。
7. 存储仍是单机目录 `.stagent/security/nonces/`，不按 `DES-P18-01` 多机模型设计。

### 1.4 与卡面 / 评估的出入（如实标注，不暗默改写评估结论）

立卡前置直读基线是 main `47aabf77`（P-388）。本卡开工基线是 main `30af10cf`（P-390）。重新直读结论：

- `generateNonce` / `verifyAndConsume` / `peek` 仍是 `WitnessNonceStore` **实例方法**，不是顶层函数；库本身**不**检查 `control_mode`。与立卡更正一致，评估报告原文不改。
- 编排器绿场不签发条件仍在：当前行为 `daemon/pipeline/orchestrator.ts` L1900 与 L2064 的 `control_mode === "SANDBOX_ENFORCED"` 判断。立卡引文为「约 L1898–L1907、L2062 起」，属行号微调，语义未变。本卡未改这些文件。
- `daemon/server.ts` 在开工前按 pathname 检索仍无 `/api/*nonce*` 路由；Nonce 相关代码仅 import、启动绑定 `repoRoot`、启动恢复 / 定时 GC。与评估 §3.8 一致。本卡新增的正是这些路由。
- 评估 L37 / L127 写「只设计探口形态，不改签发条件」「本评估不设计具体路径，不授权施工」。点名 DoD 含设计 + 落地 + 负向测试 + 专项报告。本卡按点名施工；「不改绿场不签发条件」作为硬排除已守住；评估报告 §2 / §3 / §4 结论原文不改。

无足以停工修卡的出入。

---

## 2. 落地（P118-P2）

| 文件 | 变更 | 说明 |
| :--- | :--- | :--- |
| `daemon/pipeline/sandbox-witness-nonce-http.ts` | 新建 | 薄封装：路径常量、绿场签发门槛、`dispatchNonceProbe` / `issueNonceViaProbe` / `consumeNonceViaProbe` / `queryNonceViaProbe`。只调用已交付库方法。 |
| `daemon/server.ts` | 修改 | 路由入口：`isNonceProbePath` + `isAuthorized`（401）+ `handleNonceProbe`。不使用 `isMcpAuthorized`。 |
| `tests/daemon/p1-18-nonce-http-probe.test.ts` | 新建 | 负向与受控签发 / 查询 / 重放测试。端口段 5230–5239。 |
| `docs/ledger/p1-18-nonce-http-probe.md` | 新建 | 本报告。 |
| `docs/ledger/README.md` | 修改 | 登记本报告；不标卡面 COMPLETED，不顺延 changelog / P 号。 |

**只读零 diff（施工自证）**：`daemon/pipeline/sandbox-witness-nonce.ts`、`daemon/pipeline/orchestrator.ts`、`daemon/pipeline/merger.ts`，以及评估报告与 `docs/specs/development-tasks.md` 均未改。

`generateNonce` 只在薄封装确认权威档位为 `SANDBOX_ENFORCED` 之后调用。库语义（CSPRNG 签发、单次消费、TTL/GC、防重放、落盘恢复）未改。

---

## 3. 负向测试（P118-P3）

文件：`tests/daemon/p1-18-nonce-http-probe.test.ts`。

| 用例 | 断言 |
| :--- | :--- |
| 无凭证 / 错误凭证 / 受限 mcpToken 访问签发探口 | 均为 401 `Unauthorized`；store 大小仍为 0 |
| 绿场 `GATEWAY_ENFORCED` 签发，请求体自称 `SANDBOX_ENFORCED` | 409 `E_NONCE_CONTROL_MODE_DENIES_ISSUE`，`control_mode=GATEWAY_ENFORCED`，无 `binding`，`generateNonce` 未被调用 |
| 合同不存在 | 404 `E_NONCE_PROBE_CONTRACT_NOT_FOUND`，不签发 |
| `SANDBOX_ENFORCED` 受控签发 → 查询 → 消费 → 重放 | 200 签发与查询（`consumed=false`）；200 消费（`consumed=true`）；重放 409 `E_NONCE_ALREADY_CONSUMED` |
| mcpToken 查询 / 消费 | 均为 401，消费响应无 `consumed: true` |
| 薄封装单测：`GATEWAY_ENFORCED` / `UNCONTROLLED_EXTERNAL` | 均 409 且不调用 `generateNonce` |

---

## 4. 未做与挂账

- 未改编排器签发条件，未改库函数，未改 merger 缺绑定 fail-closed。
- 未做 `SANDBOX_ENFORCED` + OpenHands 真实派工验收（需模型额度授权，不是本卡）。
- 未按 `DES-P18-01` 做多机 / 多 Worker 见证协同。
- 未开工 SDK 剩余面（Daemon 呈现层 / 形式化表 / 控制台 `archive_ok` / 控制流 lifecycle 判断）。
- 未宣称产品验收通过、端到端闭环或 P0 风险解除。
- 施工 PR 当时不做完工回写；卡面迁档与 changelog / 版本头 / Sprint 同步由完工回写 P-391 完成。
- 未触碰 #344、试玩目录与 Daemon 3001/3002/3003、`/Users/tina/IDE`。

继续挂账 8 条设计项维持不动（`DESIGN-P16-02`、`DES-P18-01/02`、P-374 三条、`P113-P1-完整基线形态`、`P113-P1-不变量原因`）。
