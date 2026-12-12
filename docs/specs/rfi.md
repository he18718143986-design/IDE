# RFI：施工中的非阻断式澄清

> **状态**：v0.1 骨架机制。RFI 是信息澄清记录，不是暂停状态、合同补丁或授权凭据。
> **权威边界**：本规格不改变现有 `suspend_reason`、`WAITING_EXTERNAL_APPROVAL`、`exec_token`、合同写范围或 Evidence 规则。

## 1. 目的与适用范围

Worker 在施工中发现规格歧义、缺失细节或验收口径不明确时，可以通过 MCP `stagent_raise_rfi` 提交问题。该流程允许 Worker 不因一般澄清而触发全合同 `PAUSED`，由用户在中栏查看并答复。

v0.1 仅提供登记、答复、状态流转和审计展示。它不提供节点级暂停、自动依赖阻断或自动合同修订。

## 2. 实体与存储

权威 Schema：`src/lib/rfi.schema.ts`。

记录路径：

```text
.stagent/rfis/<contract_id>/<rfi_id>.json
```

记录至少包含：

| 字段                    | 含义                                              |
| ----------------------- | ------------------------------------------------- |
| `rfi_id`                | RFI UUID                                          |
| `contract_id`           | 所属合同，由 Daemon 从当前 Gateway 合同上下文注入 |
| `raised_by`             | v0.1 固定为 `WORKER`                              |
| `question`              | 需要解释的规格问题                                |
| `evidence_refs`         | 相关方案、合同或证据引用                          |
| `affected_nodes`        | 可能受影响的 TaskNode ID；v0.1 仅审计标签         |
| `impact_assessment`     | 若不澄清可能产生的影响                            |
| `answer`                | 用户答复；未答复时为 null                         |
| `resolution`            | `CLARIFICATION`、`SCOPE_CHANGE` 或 null           |
| `status`                | `OPEN`、`ANSWERED`、`REJECTED`、`CLOSED`          |
| `authorization_granted` | 固定为 `false`，禁止将 RFI 当作授权               |
| `history`               | 只追加的状态事件与参与者、时间和说明              |

RFI 的业务状态更新采用原子文件替换；历史事件数组只追加，不删除既有事件。RFI 记录不是 Evidence，不替代现有证据追加策略。

## 3. 状态机

```text
OPEN ── answer ──> ANSWERED ── close ──> CLOSED
  └── reject ────> REJECTED ── close ──> CLOSED
```

不允许从 `OPEN` 直接关闭；`ANSWERED` 与 `REJECTED` 都是终态前置态；`CLOSED` 不可再次答复或拒绝。

### 3.1 `CLARIFICATION`

答复解释现有冻结方案与合同，不改变 Goal、Writable Paths、Forbidden Paths、Acceptance、Verification、Budget、Dependencies 或 Authorization。Worker 可以继续施工。Daemon 不因存在 OPEN RFI 自动暂停合同。

### 3.2 `SCOPE_CHANGE`

答复表明当前工作需要改变需求、技术边界、范围或验收标准。RFI 只记录这一结论，`authorization_granted` 始终为 `false`。后续必须通过既有 SchemePatch、重新密封、合同修订/重签及授权流程完成；RFI 答复本身不能解锁任何路径、命令或资产权限。

即使答复标记为 `SCOPE_CHANGE`，Worker 对合同外工作的执行仍受现有 Gateway Scope 门禁约束。不得把 RFI 当作临时扩权通道。

### 3.3 `REJECTED`

用户可说明暂不答复或拒绝该问题。拒绝原因写入记录与历史；Worker 不得将拒绝解释为隐含批准。

## 4. Gateway 与 Daemon 接口

- Worker 仅通过 MCP `stagent_raise_rfi` 写入当前合同的 RFI。工具输入不接受 `contract_id`、`raised_by`、状态、答复、resolution 或授权字段；这些字段由 Daemon 控制。
- 工具只创建 RFI 并返回编号，不改变合同状态，不改变 `suspend_reason`，不吊销或签发 `exec_token`，不开放新路径。
- Worker 工具调用写入既有 Gateway audit log。
- 用户答复与列表 API 走现有 Daemon HTTP 监听器，并复用现有 Bearer Session Token 鉴权；不新增监听端口。
- protected asset / 受保护路径仍完全遵守现有 `WAITING_EXTERNAL_APPROVAL` 阻断通道。RFI 不能代替外部审批。

## 5. v0.1 不做的能力

1. 不提供节点级暂停或节点状态覆盖；`affected_nodes` 只用于定位和审计。
2. 不由 Daemon 自动推断哪些节点应停止；Worker 应避免在关键歧义未澄清时自行猜测，合同外访问仍由既有 Scope 门禁阻断。
3. 不自动应用 SchemePatch、不自动重签合同、不自动授权。
4. 不改写 `suspend_reason` 枚举与既有原子越界熔断链。

节点级依赖暂停及多 Agent 间 RFI 路由可在 v0.2+ 单独评估。

## 6. 验收测试

- `tests/unit/rfi-state-machine.test.ts`：OPEN → ANSWERED / REJECTED → CLOSED；非法状态转换拒绝。
- `SCOPE_CHANGE` 答复后 `authorization_granted` 仍为 false。
- Worker 只能登记当前 Gateway 合同的 RFI，不能指定其他合同或伪造答复/状态。
- 新记录落在指定目录，历史事件只追加。
