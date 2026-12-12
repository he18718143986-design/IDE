# RFI 非阻断式澄清（TASK-P1.87）

> 状态：v0.1 实施规格。RFI 是问题与答复记录，不是合同授权、范围补丁或节点暂停指令。
> 权限边界：Worker 仅能通过当前 Gateway 绑定合同的 \`stagent_raise_rfi\` 创建 OPEN 记录；只有持主 Session Token 的控制台用户可列出、答复、驳回和关闭。Worker 不提供读取答复的工具。
> 真实数据只由 Daemon 存取；浏览器不得直读 \`.stagent/rfis/\`。

## 1. 目的与非目标

RFI（Request for Information）用于记录施工期间发现的澄清问题或潜在范围变化。它是非阻断式记录：创建 RFI 不暂停节点、不暂停 Worker、不改变合同，也不进入 EvidenceBundle。

- \`CLARIFICATION\`：仅澄清当前合同范围内的意图。
- \`SCOPE_CHANGE\`：记录可能超出现有范围的请求；答复只返回 \`requires_scheme_patch: true\`，不得改动合同 \`writable_paths\`、\`plan_digest\`、\`exec_token\`，不得自动生成 SchemePatch。用户必须另行走既有 SchemePatch 与重新签署流程。
- \`affected_nodes\` 只是关联标记，不产生节点级暂停或调度副作用。
- 不实现 \`WAITING_EXTERNAL_APPROVAL\`，不新增监听端口，不接入 Gateway 写门禁。

## 2. 持久化格式

主仓库路径：

\`\`\`text
.stagent/rfis/<contract_id>/<rfi_id>.json
\`\`\`

- 文件位置以 Gateway 的 Worktree 根通过 \`mainRepoRootOf()\` 反推主仓库根，不接受 Worker 输入的仓库根或合同 ID。
- \`rfi_id\` 使用 UUID；\`contract_id\` 固定取 Gateway 构造时绑定的合同。
- 每条记录包含 \`schema_version\`、\`kind\`、\`question\`、\`impact_assessment\`、\`affected_nodes\`、\`evidence_refs\`、\`state\`、时间戳与 \`history[]\`。
- \`evidence_refs\` 可空；RFI 记录不写入 EvidenceBundle。
- 每次状态变更以原子写入保存新记录；\`history[]\` 只能追加，不得删除或重排既有条目。

## 3. 状态机

允许的唯一状态边：

\`\`\`text
OPEN ──answer──> ANSWERED ──close──> CLOSED
  └────reject──> REJECTED ──close──> CLOSED
\`\`\`

其他任何操作均返回 \`409 E_RFI_ILLEGAL_TRANSITION\`。RFI 创建时只能为 \`OPEN\`，历史首项必须是 \`OPENED\`。答复、驳回、关闭记录的操作者均为 \`USER\`；创建者为 \`WORKER\`。

## 4. Worker Gateway 工具

\`stagent_raise_rfi\` 是唯一的 Worker RFI 工具，只允许创建 OPEN RFI。输入：

- \`kind\`：\`CLARIFICATION\` 或 \`SCOPE_CHANGE\`
- \`question\`：问题描述
- \`impact_assessment\`：影响评估
- \`affected_nodes?\`：受影响节点标记，默认空
- \`evidence_refs?\`：证据引用，默认空

输入 Schema 为 strict；不接受 \`contract_id\`、\`state\`、答复、权限或范围字段。工具从 Gateway 绑定合同读取 \`contract_id\`，只将记录写到主仓库 \`.stagent/rfis/\`。它不读写 Worktree 文件，不签发令牌、不改合同、不触发保护区批准。

## 5. 用户 HTTP API

所有 \`/api/rfis\` 路由均使用既有 \`isAuthorized()\` 主 Session Token 鉴权。缺少或错误 Bearer Token 返回 401；Worker 的受限 MCP Token 不适用。沿用现有 Daemon HTTP Server，不新增 listener。

| 方法与路径 | 用途 | 成功结果 |
| :--- | :--- | :--- |
| \`GET /api/rfis?contract_id=<id>\` | 列出指定合同 RFI | \`{ rfis }\` |
| \`POST /api/rfis/<rfi_id>/answer\` | 用户答复 | \`{ rfi, requires_scheme_patch }\` |
| \`POST /api/rfis/<rfi_id>/reject\` | 用户驳回 | \`{ rfi }\` |
| \`POST /api/rfis/<rfi_id>/close\` | 用户关闭已答复或已驳回的记录 | \`{ rfi }\` |

Answer 请求体包含 \`contract_id\`、\`answer\`、\`resolution\`。Reject 请求体包含 \`contract_id\`、\`reason\`；Close 请求体包含 \`contract_id\`。所有路由严格校验输入。未知记录返回 404，非法状态转换返回 409。

## 6. 本次开工默认值

本次按任务卡已记录的 defaults 执行，未引入额外默认行为：

1. Q1 答复主体：仅用户通过主 Session Token HTTP API 答复；不提供 Supervisor 代答。
2. Q2 Worker 是否可读答复：不可读；Worker 只持有创建工具。
3. Q3 \`evidence_refs\` 是否必填：可空，缺省为 \`[]\`。

这些是本任务卡 defaults 的采用记录，不代表另行修改架构决策。

## 7. 验收边界

- \`SCOPE_CHANGE\` 的答复不会修改合同或签发新 \`exec_token\`，不会创建 SchemePatch，必须另行改方案并重新签署。
- 提交 RFI 前后，对受保护路径的写仍由现有 Gateway \`protectionDenied()\` 拒绝，错误码保持 \`PROTECTED_PATH\`。
- RFI 不属于 EvidenceBundle，也不改变 \`can_merge\` 判定。
- 不暂停 Worker / 节点；RFI 只作为可追溯信息记录。
