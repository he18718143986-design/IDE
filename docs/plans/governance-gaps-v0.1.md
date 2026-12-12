# Stagent v0.1 治理缺口实施计划

## 目标与边界

按规格先行、实现后接线、§18 初始登记为 ⏳ 的纪律补齐三个治理缺口。文档覆盖不等同于实现或运行验证。

## 阶段 A：验收标准密封前预审（P1.85）

1. 新建纯函数模块 src/lib/verification/test-quality.ts，集中测试断言/skip 检测、空命令集判定和占位命令判定。
2. 让 test-integrity.ts 与 illumination-verifier.ts 复用共享函数，保持施工后红队检查与物理点亮语义。
3. 在 ScopePlan.grade 增加可选 acceptance 质量摘要；grade.ok 仍只表示路径分级。保留相关 package scripts 片段供纯函数密封预审使用。
4. 在 evaluateSchemeConfirmation 中独立重算质量，放在空验收错误之后；弱验收返回 E_WEAK_ACCEPTANCE。
5. 更新 delivery-lifecycle §3、supervisor §4.5；新增 V-15～V-17，初始 ⏳。
6. 测试覆盖占位命令、真实命令、manual confirmation、谓词重算和错误优先级。

## 阶段 B：RFI 非阻断式澄清骨架（P1.87）

1. 定义严格 RFI Schema、历史事件和 OPEN → ANSWERED / REJECTED → CLOSED 状态机。
2. 使用既有原子 JSON 写入，将记录保存至 .stagent/rfis/<contract_id>/<rfi_id>.json；历史只追加，不删除、不进入 EvidenceBundle。
3. 在现有 Daemon Listener 增加授权 GET/POST 路由，不新增监听端口。
4. MCP Gateway 增加只写 stagent_raise_rfi；contract_id 来自已绑定合同，rfi_id 由 Daemon 生成。
5. CLARIFICATION 仅记录答复；SCOPE_CHANGE 返回 requires_scheme_patch=true，不修改合同、Scope、plan_digest 或 exec_token；受保护路径仍由既有门禁阻断。
6. affected_nodes v0.1 仅作审计元数据，不触发节点暂停；测试状态机、工具只写与答复不授权。
7. 新增 docs/specs/rfi.md、S5 环登记和 RFI-01～04（初始 ⏳）。

## 阶段 C：责任矩阵五元 Schema（P1.89）

1. 仅在 docs/rfc/v0.2-multi-agent-pipeline.md §7 增加 §7.4；不改变 DEFERRED 文件头、§7.1～§7.3 或 RFC 其他章节。
2. 新建责任矩阵 Zod Schema 与 Supervisor / Worker / Daemon / User 单 Worker 默认生成纯函数。
3. 新建 store，显式读写 .stagent/project/responsibility-matrix.json；v0.1 不接 Gateway、Supervisor、Merger 或门禁，不新增路由和自动触发。
4. 增加 RM-01～RM-02（初始 ⏳）及 Schema、默认生成、store 往返测试。

## 后续项与验证口径

- RFI 中栏卡片/答复入口属于后续 P1.88，依赖 P1.87；验收质量白话卡属于后续 P1.86，依赖 P1.85。本计划不越过当前任务卡的 UI 授权边界。
- 新增 §18 项在自动测试实际执行并留证前均保持 ⏳；类型通过和文档完成不等同运行行为已验。
- 不改变 exec_token 语义，不写 Evidence，不改变既有 PROTECTED_PATH 拒绝，不增加网络监听。
