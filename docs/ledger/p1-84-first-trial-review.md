# 独立复核记录 · P-549 合并清账 docs PR（P1.84 规范首次试运行）

| 字段 | 内容 |
| :--- | :--- |
| 复核方 | 本会话只读复核角色（**与施工方为同一执行体**；非独立第三方） |
| 复核对象 | 合并清账 docs PR（预占 P-549）· 分支 `docs/p549-merge-settlement` · 基线 main `805093be4a5fe8d5e4a6b0e6261e997ac3111cca` |
| 基线 main | `805093be4a5fe8d5e4a6b0e6261e997ac3111cca`（#736 / P-548） |
| 复核时间 | 2026-12-12（Asia/Hong_Kong） |

> **试运行说明**：本记录按 [`docs/templates/06-independent-review.md`](../templates/06-independent-review.md) 填写，作为 P1.84 治理规范首次试运行附件。落盘路径：`docs/ledger/p1-84-first-trial-review.md`（未并入 PR 描述正文）。

## 核对项

| # | 核对项 | 证据出处（路径 / SHA / 行号） | 结论（三态） | 备注 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | G3 只核销「Demo 区无回流入口」，不整行核销；残余含 onReviseDemo 未接线与「日后右栏加聚焦/回流接口再评估接线」 | `docs/ledger/p1-74-interaction-audit.md` §11.2；依据 PR #726 / commit `1545aee1608fb6dd80144b26a712c3c3872398a0`（已用 `gh api` 核实 merge_commit_sha） | VERIFIED | §0–§10 原文保留 |
| 2 | G4 只核销「施工幕无任务图呈现」，不整行核销；残余含施工幕顶栏「方案审阅」标签瑕疵 | 同上 §11.2；依据 PR #727 / commit `75eb927bd20cf5a6fbc9a97f9e793b4963693d49`（已核实） | VERIFIED | |
| 3 | G5/G6 仍暂缓；红线「核销 ≠ 交互审计缺口全清零」写明 | §11.1 / §11.2 口径红线 | VERIFIED | |
| 4 | supervisor：指令 L1104 实读非滞后；同源「renderSchemeDiagrams 未交付」在 L1111 已按实态修订 | `docs/specs/supervisor.md` L1104 / L1111 | VERIFIED | 行号漂移留痕 |
| 5 | ledger README：原 L197 P1.73 行补 P-541 收窄；不整行核销 | `docs/ledger/README.md`（插入 decision-backlog 后现 L198） | VERIFIED | |
| 6 | 顶栏标签瑕疵与 D4 吞错未改产品代码，仅登记 decision-backlog §3 | `decision-backlog.md` DB-LAG-01 / DB-LAG-02；diff 无 `src/**` / `daemon/**` | VERIFIED | |
| 7 | `decision-backlog.md` 四节齐全；§1 无新增；商业方向缺出处标「待补」 | `docs/ledger/decision-backlog.md` DB-BIZ-01/02/04 | VERIFIED | 待补三项诚实标注 |
| 8 | `docs/README.md` / ledger README 有登记簿指针；`docs/specs/README.md` 零 diff | `git status`: docs/README.md + ledger/README.md 改动；无 docs/specs/README.md | VERIFIED | |
| 9 | 台账同步：changelog P-549、版本头可见 `363.`、Sprint 主线 P-549；未改 TASK-P1.81 状态 | changelog 首条 `## P-549`；版本头 L216 `> 363.`；Sprint L1406 当前主线 P-549；矩阵 P1.81 仍 NEW_TASK | VERIFIED | |
| 10 | 未读凭据 / 未动 #344 / 未改产品代码与测试 | 本 PR 范围自检 | VERIFIED | |

## 总结论

- 总评三态：**INCONCLUSIVE**
- 一句话：核对项 1–10 在本会话直读与 `gh api` / `git status` 核实下成立，但**复核方与施工方为同一执行体**，按治理规范 §3～§4 **不得**把本记录升格为独立验收；模板字段可用，首次试运行暴露「独立复核」需另会话/另角色才满足字面独立。

## 未验证项（必填）

| # | 未验证项 | 原因 | 建议 |
| :---: | :--- | :--- | :--- |
| 1 | 复核独立性 | 复核方与施工方同一执行体，非独立只读第三方 | 后续真实卡由另一只读会话/角色填写模板 06；评估是否纳入 DoD 时以此为前置 |
| 2 | PR 最终 CI 实跑/skipped 区分 | 记录填写时 PR 尚未开出 / CI 未跑完 | CI 结论以合入前汇报为准；不得把 CI 全绿写成产品验收 |
| 3 | 浏览器/产品行为 | 本 PR 纯 docs，未做 UI 实测 | 不需要；残余产品项仍挂账 |
| 4 | DB-BIZ-01/02/04 原始出处页 | 仓库内未定位到具名评估报告 | 保持「待补」；找到后补链，不虚构 |

## 红线确认

- [x] 未把施工方自报直接标为 VERIFIED（总评保持 INCONCLUSIVE）
- [x] 未把 CI 全绿写成产品验收
- [x] 实跑 / skipped 将在 CI 汇报中区分（本记录填写时尚无最终 run）
- [x] 本复核方未改动任何施工 writable 以外的产品代码（本 PR 仅 docs）

## 试运行结论（供后续 DoD 评估）

1. **模板是否够用**：够用——三态、核对表、「未验证项」必填栏足以暴露独立性缺口与待补出处。  
2. **复核是否发现遗漏**：发现并留痕：(a) L1104 行号漂移；(b) L197 行号因插入表行变为 L198；(c) 商业方向三项出处待补；(d) 同一执行体不可声称独立验收。  
3. **是否纳入 `task-card-standard.md` DoD**：建议**暂缓**——至少再跑一张「施工方 ≠ 复核方」的真实卡后再评。
