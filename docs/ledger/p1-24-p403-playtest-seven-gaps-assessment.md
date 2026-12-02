# TASK-P1.24 评估报告：P-403 官方真实试玩七条新缺口审计与定性评估

> **状态**：立卡待开工（NEW_TASK · 立卡 P-407）  
> **依据**：[`docs/ledger/p403-official-playtest-20261202.md`](./p403-official-playtest-20261202.md) §6 L120–L126  
> **性质**：纯评估型任务卡，立卡 ≠ 开工。只评估不施工，不改动任何产品代码。  
> **诚实口径**：五项事实边界保留，P0 风险未宣称解除；合同 `MERGED`、端到端闭环走通一次口径不变（本轮为第三次独立证据）。

---

## 1. 待开工评估目标与架构映射

本报告为 `TASK-P1.24`（P-403 试玩七条新缺口评估，估算 M，纯评估型）的待开工占位报告。待 Tina 明确点名授权开工后，将针对以下七条缺口完成全量源码直读、链路跟踪与三分类归拢：

1. **未跟踪 `.tmp/` 环境符号链接致开工未自动批准（`AUTO_APPROVAL_FAILED` / `E_WORKTREE_DIRTY`）**：
   - 映射：`daemon/git/worktree-manager.ts`（`inspectMainWorktree`, `ensureStagentExcluded`）与 `daemon/pipeline/orchestrator.ts`（`admit()`, `approve()`）；
   - 定性：评估环境符号链接/临时目录是否应纳入本地 exclude，对比白名单严格确认策略，定性真缺陷 vs 设计如此。
2. **`E_TARGET_BRANCH_ADVANCED` 与官方 `REPLAY_ON_CURRENT_BASELINE` 重演路径**：
   - 映射：`daemon/pipeline/merger.ts`、`daemon/http/contract-routes.ts`；
   - 定性：核对基线推进重演后证据链（`base_commit_sha`, `diff_stat`, `patch_fingerprint`）完整性与签名状态一致性。
3. **意图编译成功后方案 `summary` 为空却放行冻结**：
   - 映射：`src/lib/journey/scheme-draft.ts`（`isReviewableScheme`, `evaluateSchemeConfirmation`）；
   - 定性：分析 `modules.length >= 1` 时放行空摘要的门禁合理性与兜底机制。
4. **意图编译器连续六次 schema 不匹配**：
   - 映射：已由 `TASK-P1.23`（#535/#536）施工交付并完工回写关闭，核对与 P1.23 修证范围的对应关系。
5. **冻结回链未覆盖 1（覆盖 6）**：
   - 映射：`daemon/pipeline/scheme-snapshot-store.ts` 中 `item.source === "ai_inferred"` 规则核实。
6. **带钥匙 `launchUrl` 打开首屏为最近项目列表**：
   - 映射：`WorkspaceLayout` 初始状态无激活标签时的默认展示行为定性。
7. **工人未写出 `tsconfig.json` / `vitest.config.ts`**：
   - 映射：纯 HTML 任务未触发 P1.20(a) 测试配置豁免路径，如实记录未练到。

---

## 2. 结论归拢三分类（待开工落地）

- **建议修证**：待开工后依据代码直读定性；
- **设计如此**：待开工后依据代码直读定性；
- **待查证 / 待设计**：待开工后依据代码直读定性。
