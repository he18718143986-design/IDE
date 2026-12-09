# TASK-P1.72 · F4/F5/F6 效果面本机复测报告（核销前置）

- **卡**：TASK-P1.72（评估已 `COMPLETED` · P-527；本 PR **只落证据与复测报告**，不改卡面状态、不提前核销）
- **复测时间**：2026-12-10 05:49–05:52 Asia/Hong_Kong（UTC `2026-12-09T21:49:18Z`–`21:52:36Z`）
- **复测 tip**：`263fd325e2ee258d400ca55e3387abe053a6286f`（含 [#699](https://github.com/he18718143986-design/IDE/pull/699) F4 / [#701](https://github.com/he18718143986-design/IDE/pull/701) F5 / [#703](https://github.com/he18718143986-design/IDE/pull/703) F6 / [#706](https://github.com/he18718143986-design/IDE/pull/706) P1.72 评估回写）
- **证据**：[`p1-72-evidence/`](./p1-72-evidence/)（`all_effect_cases_ok=true`）
- **上游**：mock / 编排器夹具；不读现场 `.stagent/` / 真实凭据；F6 浏览器试玩未启 → 降级组件级
- **预占编号**：本证据/报告 PR 预占 **P-528**（版本头第 **512** 条，可见 **`343.`**）；**P-285 未占用、不改号**
- **口径红线**：**不宣称已核销**；不算独立验收；不升格独立证据；「已实测」限定本机 Docker Desktop / macOS arm64 / mock 上游

## 1. 方法与环境

| 项 | 事实 |
| --- | --- |
| 宿主机 | macOS Darwin 27.2.0 / arm64 |
| Docker | Desktop **4.80.0** (232116) / Engine **29.6.1**（与 P1.51 / P1.65 / P1.67 同环境） |
| Node | v22.23.4 |
| 隔离 worktree | `/private/tmp/p172-f4f5f6-effect-retest-20261210`（detached `263fd325`） |
| 依赖取得 | `package-lock.json` sha256 `2127651439c809198a497020545da44f377772ef16b4c9c3789d445ec297f779` 与既有目录一致；`node_modules` 以 APFS `cp -cR` 写时复制自 `/private/tmp/p171-work/node_modules` |
| 脚本 | 一次性外置 harness [`p1-72-evidence/p172-f4f5f6-effect-retest.mts.txt`](./p1-72-evidence/p172-f4f5f6-effect-retest.mts.txt)；仿 P1.67 仓外 runner；**未改** P1.65 / P1.67 原脚本；相对那些脚本的改动点：改为编排器 F4/F5 路径 + F6 组件 vitest，并补 P1.31 `writeRepoTrustRecord` + 仓内 `TMPDIR` |
| 对照报告 | [`p1-69-f4-baseline-exemption-closure.md`](./p1-69-f4-baseline-exemption-closure.md)、[`p1-70-evidence-command-shape.md`](./p1-70-evidence-command-shape.md)、[`p1-71-approval-card-baseline-hint.md`](./p1-71-approval-card-baseline-hint.md)、[`p1-72-f4-f5-f6-residual-empirical-eval.md`](./p1-72-f4-f5-f6-residual-empirical-eval.md) |
| 现场 | 未 pull/reset `/Users/tina/IDE`（仍 `b893b1f5`）；Daemon 3002–3012 Listen 前后一致（含 3004）；未碰 `.stagent/` / 密钥 |

## 2. F4 封堵效果（对照 `p1-69` / `orchestrator.ts` L1291–1311 / L1640–1645 / L1734–1741）

| 用例 | 步骤 | 观察 | 与预期对照 |
| --- | --- | --- | --- |
| F4-A | 缺 `creation_mode`（LEGACY_DIRECT 语义）+ 非空命令 → approve/execute | **PASSED**；合成 `baseline-real-check`；九条底线齐全；summary 无豁免标注；「已登记 9/9 项真实」 | D-A 注入 + 真实层一致 |
| F4-B | 显式 `creation_mode=LEGACY_DIRECT` | **PASSED**；合成条目存在；无豁免标注 | 同 D-A |
| F4-C | 零命令 LEGACY_DIRECT 语义 | **BLOCKED**；summary 含「零命令合同」；无合成条目 | 不注入，G1 / N-⑩ 一致 |
| F4-D | `SEALED_SPEC` + 占用保留别名 `baseline-real-check` | **FAILED** / `can_merge=false` | `reservedAliasTakenOutsideBaseline` 生效 |

官方单测：`tests/daemon/p1-69-zero-baseline-exemption-closure.test.ts` **6/6 PASS**。

## 3. F5 扩展效果（对照 `p1-70` / L3255–3301 / L3318–3329）

| 检查项 | 观察 |
| --- | --- |
| 落盘 | 隔离临时仓 `.stagent/evidence/*.json` 存在；脱敏摘要见 [`p1-72-evidence/evidence-samples/f5a-redacted-summary.json`](./p1-72-evidence/evidence-samples/f5a-redacted-summary.json) |
| `executable` / `args` | `verify` → `executable=node`；`args` 含 `[REDACTED]`、**无**夹具明文；文件内无夹具明文 |
| 合成条目 | `baseline-real-check` **无** `executable` / `args` |
| `command_binding` | 有 `approved_commands_canonical` 与 `executed_commands_canonical`；执行期因 D-A 注入与批准时不同 |
| 签名 | 落盘含 `signature`；验签通过 |
| **verdict** | **FAILED**（`credential_in_contract_text: baseline-safety-secrets`） |

**F5 verdict FAILED 成因（事实）**：与 P170-I1 同形——为验证 args 脱敏，故意把固定夹具串写入合同命令文本；底线真实层 `baseline-safety-secrets` 判定合同文本含凭据形态 → verdict 不得为 PASSED。该失败**不否定** `executable` / `args` / `command_binding` / 签名落盘效果。

官方单测：`tests/daemon/p1-70-evidence-command-shape.test.ts` **6/6 PASS**。

## 4. F6 提示效果

| 项 | 事实 |
| --- | --- |
| 浏览器试玩 | **未启**独立 UI 会话 |
| 降级 | 组件级 jsdom vitest：`tests/components/p1-71-contract-card-baseline-hint.test.tsx` **7/7 PASS** |
| 覆盖 | 可批准零底线显 `ZERO_BASELINE_APPROVAL_HINT`；含标准底线不显；不可批准不显；非标准形状逐条标注；批准按钮 / `onApprove` 不变 |

## 5. X-L / X-V

| ID | 结论 |
| --- | --- |
| X-L Linux 原生 Docker | 本机为 macOS Docker Desktop → **仍待 Linux 环境**；未强测 |
| X-V 真供应商链路 | **需真凭据另立卡**；本轮未测；未读任何真实凭据值或名称 |

## 6. 残留检查

| 项 | 事实 |
| --- | --- |
| Docker 容器 | 前后皆空；无 p172 残留容器 |
| 3002–3012 Listen | 前后一致（`residue-*.json`；`ports_unchanged=true`） |
| 本轮新端口 / socket | 无 |
| 仓库 | 复测 worktree 零产品改动；本 PR 仅 docs |

## 7. 核销评估（只列事实与倾向，不拍板）

**事实**：

1. F4-R1「封堵效果未实测」：本机编排器路径 F4-A…D 与官方 p1-69 6/6 已覆盖注入 / 不注入 / D-C / 真实层摘要；环境为 macOS Docker Desktop + mock。
2. F5-R1「扩展效果未实测」：现场隔离仓落盘 Evidence 已自证形状 / 绑定 / 签名；verdict FAILED 为脱敏夹具同形副作用。
3. F6-R1「提示效果未实测」：浏览器试玩未做；组件级 7/7 已覆盖提示可见性与批准语义不变。
4. X-L / X-V / F5-R2…R4 事后审计面 / F6-R2 B4 / F6-R3 B3：**本轮未消解**。
5. 不算独立验收；不升格独立证据；第七次独立证据口径不变。

**倾向（供拍板，非结论）**：

- **倾向 A（效果面部分核销）**：可在 Tina 授权后于 ledger L174 行首收窄记「F4 封堵效果 / F5 扩展落盘效果经本机复测已覆盖（限定 macOS Docker Desktop + mock）」；**F6 仅组件级**可记「组件提示已复测、浏览器试玩仍待」或不核销 F6-R1；X-L / X-V / 事后审计面 / B3 / B4 **继续挂账**；**不整行核销**。
- **倾向 B（继续全挂账）**：若要求浏览器试玩、Linux 原生、或更严「现场 Daemon 端口试玩目录」才算效果实测，则本复测不足，F4/F5/F6 效果面继续挂账。
- **倾向 C（仅附件、不改 L174）**：证据与报告入账，ledger 行首维持 P-527「评估完成 · 残余继续挂账 · 不核销」，待另轮拍板。

**本报告不选定 A/B/C；不宣称已核销。**

## 8. 明确不宣称

- 不宣称 F4/F5/F6 收窄后残余已核销
- 不宣称独立验收 / 不升格独立证据 / 不推翻 P-392（第六次仍是 P-427）
- 不宣称 Linux 原生 Docker 或真供应商链路已验证
- 不宣称浏览器试玩已完成
- 不把 F5 verdict FAILED 解读为 schema 扩展失败
