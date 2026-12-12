# RFI：施工中非阻断式澄清（v0.1 骨架）

## 1. 目标与边界

RFI（Request for Information）用于记录 Worker 在执行已签合同期间发现的规格歧义、信息缺项或接口疑问。它补充现有阻断式挂起通道，不替代 suspend_reason、保护清单或合同授权机制。

v0.1 的 RFI 是非阻断式信息登记：发起 RFI 不触发 PAUSED，不改变节点状态，不修改合同，不写入 EvidenceBundle。affected_nodes 仅用于审计和后续 UI 展示；Worker 对尚未澄清且可能受影响的节点须避免猜测性实现，其余独立工作可继续。

## 2. 持久化与标识

每条 RFI 写入 .stagent/rfis/<contract_id>/<rfi_id>.json。contract_id 由当前绑定合同提供，rfi_id 由 Daemon 生成。Worker 不得指定任一标识，不得通过此工具读取 RFI、答复或关闭 RFI。写入使用 Daemon 既有原子 JSON 写入函数。

记录至少包含 rfi_id、contract_id、raised_by、question、evidence_refs、affected_nodes、impact_assessment、answer、resolution、status 与 history。history 只能追加，不能覆写或删除既有事件。

## 3. 状态机

- OPEN → ANSWERED
- OPEN → REJECTED
- ANSWERED → CLOSED
- REJECTED → CLOSED

其他边返回 E_RFI_ILLEGAL_TRANSITION。新建时状态为 OPEN。

ANSWERED 必须记录 answer 与 resolution：

- CLARIFICATION：答复澄清现有合同含义，不改变合同、Scope、验证条件或授权。Worker 可按答复继续。
- SCOPE_CHANGE：答复表明需要改变需求、范围、技术边界或验收条件。RFI 只记录此事实，答复返回 requires_scheme_patch: true；必须另行走既有 SchemePatch、合同修订和重新授权流程。RFI 不生成 SchemePatch，也绝不直接授权。

REJECTED 表示用户拒绝该问题/提议；随后可关闭。

## 4. 通道与权限

Worker 仅通过 MCP stagent_raise_rfi 发起。该工具只接收问题、证据引用、受影响节点和影响说明；只允许创建 OPEN 记录。用户通过 Daemon 已有 HTTP Listener 上的授权 API 查看与答复：

- GET /api/rfis?contract_id=<id>
- GET /api/rfis/<contract_id>/<rfi_id>
- POST /api/rfis/<contract_id>/<rfi_id>/answer
- POST /api/rfis/<contract_id>/<rfi_id>/reject
- POST /api/rfis/<contract_id>/<rfi_id>/close

这些路由复用现有 Bearer 会话授权，不新建监听端口。Worker 没有对应的读取/答复工具。

受保护资产继续由现有 Gateway protectionDenied 门禁拒绝（错误码 PROTECTED_PATH）；RFI 不允许绕过该门禁，也不替代合同中的外部审批流程。

## 5. v0.1 非目标

不做节点级暂停/恢复、不自动重排任务、不自动改合同或 Token、不把 RFI 伪装成 Evidence、不增加 SSE 或新 HTTP Listener、不提供中栏卡片。中栏 RFI 卡片与答复入口属于后续 P1.88，依赖本骨架合入。affected_nodes 暂不触发 Daemon 调度动作。