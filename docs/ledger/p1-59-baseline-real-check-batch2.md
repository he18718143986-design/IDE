# TASK-P1.59 专项报告（WIP · 停工报审稿）：Baseline Gate 真实检查层第二批——回滚三项 + 主线回归登记

> **状态**：WIP，**停工报审**，未施工产品代码。基线 official main `a9b2f547692bd7e85154263066ddd5efb4e08d31`（[#662](https://github.com/he18718143986-design/IDE/pull/662) / P-494）。操作者由我执行。
> 触发停工点：**需改 readonly**——卡面 DoD (c)/P159-P3 要求把回滚三项与主线回归加入 `REAL_CHECK_BASELINE_GATE_ALIASES`，但 readonly 回归对照测试 `tests/daemon/p1-58-baseline-real-check-batch1.test.ts` 把「第一批四项登记状态」写成了硬断言，任何登记都会使其失败。
> 本稿不宣称独立验收已建立、不升格独立证据、不提前核销；未跑实测、未真调。

## 1. 停工事实（直读 + 本地探针）

### 1.1 readonly 测试钉死的第一批状态（main `a9b2f547` 直读）

| 用例（`tests/daemon/p1-58-baseline-real-check-batch1.test.ts`） | 行 | 钉死的内容 |
| --- | --- | --- |
| P158-R1 | L99–123 | 登记表**恰为**四个 S 项；回滚三项 / 主线回归 `isRealCheckRegisteredAlias === false` |
| P158-R2 | L125–132 | 「不适用」白名单**恰为** `["baseline-path-knowledge"]` |
| P158-R4 | L142–160 | `items` 恰 4 条；`counts.registered === 4` |
| NA ①②④⑥ | L358–377 | `counts.real_passed === 3`、`not_applicable === 1` |
| ③ | L429–442 | 四项以外不产生 NA |
| O4 单行 JSON | L445–462 | `registered === "4/9"` |
| summary | L488–505 | 「已登记 4/9 项真实」「其余 5 项仍为自检口径」 |
| P158-I1 | L612–673 | 集成 summary 含「已登记 4/9 项真实」（L665） |

### 1.2 本地探针（最小登记，最好情形）

在 `/tmp/repo`（main `a9b2f547` 解包）临时把四项加入登记表与白名单，判定体一律返回 `GATE_NOT_APPLICABLE`（模拟非 Stagent 仓、未触及发布面的最好情形），跑 `p1-58` + `p1-57` + `tests/unit/baseline-gates.test.ts`：

- `p1-58`：**8 例失败**——R1、R2、R4、NA ①②④⑥、③、O4 单行 JSON、summary、I1（即 §1.1 全部）；其余通过。
- `tests/unit/baseline-gates.test.ts`（writable）：1 例失败「登记表为四个 S 项、白名单仅知识库」。
- `p1-57`：16/16 通过。
- 探针已还原；还原后 `p1-58` + unit 57/57 通过。探针补丁存 `/mnt/scratchpad/p159/probe-registration.patch`。

结论：在不改 `p1-58` 的前提下，**P159-P3「逐项加入 `REAL_CHECK_BASELINE_GATE_ALIASES`」不可实现**。另设第二张登记表 / 第二个合成条目以绕开断言，会让 summary 继续写「4/9」而实际 8 项真实——等于用口径换测试通过，本稿判为不可接受，不采用。

## 2. 报审选项（只出不选定）

| 选项 | 做法 | 代价 / 风险 |
| --- | --- | --- |
| **A 修卡放开 p1-58 的状态断言**（倾向） | docs 修卡 PR 把 `tests/daemon/p1-58-baseline-real-check-batch1.test.ts` 移入 writable，**仅限**：§1.1 八处「第一批登记状态」断言改为批次并集口径（4→8、`4/9`→`8/9`、白名单加四项）；`cleanFacts` 等夹具补第二批新增事实字段；**不删、不弱化**任何反例 / 失败路径用例 | 触碰既有回归测试，需 Tina 明确授权范围；test-integrity 口径下属「授权修改」 |
| B 不改 p1-58，第二批另设登记表 | 第二张登记表 + 单独合成条目 | 违背 P159-P3 字面；summary 真实项数失真；**不建议** |
| C 本卡降为只做检查体不登记 | 检查体与测试落地，登记留后续卡 | 门禁强度不变，第二批实际不生效；登记另需修卡 |

## 3. 施工设计预告（放开后按此施工；仅供审阅，未写码）

- **回滚三项（R-γ + R-β）**：R-γ 决定是否适用——候选 diff 路径集（`base_branch..HEAD`，与 Evidence `scope_audit.files_changed` 同源 `collectRangeFactsForEvidence`）∩ 代码登记的发布面 glob（`daemon/release/**`、`src/lib/release/**`、`RELEASE_TARGETS_REL` 即 `.stagent/release-targets.json`，后者消费 readonly `targets-store.ts` 既有导出）为空 → `GATE_NOT_APPLICABLE`（谓词 `NA-RB-1`）；diff 读不到 → `BLOCKED`。命中 → 必须有本合同子进程结果以 `npx vitest run <文件>` 形态跑过并通过登记的回滚回归文件（R-β 机制回归，跑的是候选代码）。门禁时刻不读取、不伪造本合同发布记录。
- **直读事实（回滚回归覆盖缺口）**：现有测试中 `release-local-process.test.ts` RO-02（探活失败有上一 LIVE → ROLLED_BACK）/ RO-03（无上一 LIVE → FAILED）覆盖自动回滚；**全仓测试无任何用例调用 `ReleaseManager.rollback()` 或断言 `E_RELEASE_NO_PREVIOUS`**（直读 `release-manager.ts` L1005–1040 + 测试检索，检索仅辅助，结论以直读为准）。拟在新测试 `tests/daemon/p1-59-baseline-real-check-batch2.test.ts` 内补真实 `ReleaseManager` + 桩适配器的手动回滚 / 无 LIVE 回归，并登记为 manual / no-live 的回归文件——**登记文件落在卡号测试里是否可接受，请 Tina 定**。
- **主线回归（M-α）**：Stagent 仓判定 = base **或** candidate 提交内同时存在 `scripts/mainline-regression.mjs` 与 `daemon/pipeline/mainline-regression.ts`（取 base 防止合同删标识文件逃逸）；两者都否 → `GATE_NOT_APPLICABLE`（`NA-ML-1`）；读不到 → `BLOCKED`。Stagent 仓 → 必须有本合同子进程结果以 `node scripts/mainline-regression.mjs` 或 `npm run test:mainline` 跑过并通过；入口文件（npm 形态另加 `package.json`）出现在 diff 中则 `GATE_FAILED`（防改入口自证）。只消费 `.mjs` 入口的实际执行，**不依赖三清单对齐结论**，basis 标注 `alignment: pending`。
- **影响提示**：登记后，所有带底线命令的 Stagent 自身仓合同须自带主线回归命令，触及发布面的合同须自带回滚回归命令，否则 `GATE_FAILED`（只升不降，`scope-plan-builder.ts` 为 readonly，不自动注入）。
- **O4**：合成条目沿用 `baseline-real-check`、`subprocess:false`，不改 `zeroCommands`、不放宽 F1；8 项 basis 可能超 1800 字符，拟先丢 `GATE_PASSED` 项 basis、保留 NA / 失败项 basis，再不行全丢。

## 4. 主线回归三清单漂移（只记录，不施工）

TS 指纹 8 项（`daemon/pipeline/mainline-regression.ts` L20–29）/ `.mjs` 指纹 9 项（`scripts/mainline-regression.mjs` L26–36，多 `tests/e2e/golden-slice.test.ts`）/ `.mjs` 实跑 6 文件（L50–62）——main `a9b2f547` 直读与 P-485 一致；对齐另立评估卡。

## 5. 关系标注

与 Conformance Matrix（报告 P3）/ 层 3 独立审查挂账：关联不并入。凭据项（P1.60 已评估）、F4/F5/F6 不在本卡。ledger L173 本稿不改。
