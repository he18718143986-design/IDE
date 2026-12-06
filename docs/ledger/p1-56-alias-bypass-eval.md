# TASK-P1.56 Baseline Gate 聚合判定「alias 匹配即算数」旁路评估（P-487 · 只读不施工）

> **性质**：评估型专项报告，**只读直读、不施工、不跑实测、不真调**（Q1）。修复方向**只出不选定**（Q2）。与真实检查层施工（P1.54 建议 A/B/C，未选定）的关系如实标注，**不并入本卡**（Q3）。
> **基线**：official main `d5f816c1613e6b493c6cd15877acf933527b090b`（[#650](https://github.com/he18718143986-design/IDE/pull/650) / P-486 立卡）。以下行号均为该 SHA 直读。
> **来源**：P-485 / [#648](https://github.com/he18718143986-design/IDE/pull/648) [`p1-55-baseline-real-check-qualitative.md`](./p1-55-baseline-real-check-qualitative.md) 附带发现。
> **明确排除**：不实现修复；不改合并门禁；不改 Evidence schema；不宣称独立验收已建立；不升格独立证据（第七次仍 P1.31 `contract_1796382160293_2ujcu` / 项目 main `f82781c4` / tip `94882522`；第六次仍 P-427；不推翻 P-392）；不提前核销。
> **标注口径（卡面 fail 条）**：「已挡」必须有直读依据；依据不足一律标「不确定」。本报告所有「未挡」也只是**直读推断的可达性**，**未经实测复现**。

操作者：由我执行。

---

## 1. 直读结论（DoD a）

### 1.1 alias 匹配链路（`daemon/pipeline/orchestrator.ts`）

| 位置       | 直读事实                                                                                                                                                                                                        |
| :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1126–1137 | 执行前补齐：**仅当**合同 `verification_spec.commands` 中已有任一底线 alias（L1128 `isBaselineGateAlias(command.alias)`）时，才调用 `injectBaselineGateCommands` 补缺项。合同一条底线 alias 都没有时**不注入**。 |
| L1170–1268 | 验证循环逐条执行合同命令；结果只记 `alias / exitCode / stdout / stderr / durationMs / passed`（L1255–1262），**不记录 executable / args**。运行前只过威胁守卫（L1226–1243，`assessCommandThreat`）与网关调用。  |
| L1437–1439 | `baselineRequired` 只看合同命令里**是否有底线 alias**。                                                                                                                                                         |
| L1440–1446 | `evaluateBaselineGateResults` 入参只有 `alias / exitCode / passed`，**不传 executable / args / stdout**。                                                                                                       |
| L1447–1453 | `baselineBlocked = baselineRequired && !baselineGate.ok`；注释明示「未登记底线命令的合同不走本卡 fail-closed」。`allPassed` 另要求每条结果 `passed`。                                                           |

结论：聚合判定把「某个底线 alias 的结果退出码 0」当作「该项底线通过」，**不核对这条命令是不是 `stagent check baseline-gate --id <alias>`**。

### 1.2 注入与去重（`daemon/guard/baseline-gates.ts`）

| 位置     | 直读事实                                                                                                                                          |
| :------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| L109–111 | `isBaselineGateAlias` 仅按字符串匹配登记表 9 个 alias。                                                                                           |
| L113–121 | 标准底线命令形状：`stagent check baseline-gate --id <alias>`，`expected_exit_code: 0`。                                                           |
| L123–137 | `injectBaselineGateCommands` 以合同现有 alias 建 `seen` 集合；**合同已有同名 alias 即跳过注入**（L129–131），不比较 executable / args，也不覆盖。 |
| L153–169 | `evaluateBaselineGateResults` 以 alias 建 `Map`（L156，同名多条时**后者覆盖前者**），逐项要求存在且 `exitCode === 0` 且 `passed !== false`。      |

调用点：`daemon/supervisor/scope-plan-builder.ts` L885–891 在 ScopePlan 末尾**无条件**注入底线清单（同样按 alias 去重）。

### 1.3 `--exit` 强制退出码（`bin/stagent.ts`）

| 位置     | 直读事实                                                                                                                                                                                                                                              |
| :------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L705–712 | `check baseline-gate` 要求 `--id` 是已登记底线 alias，否则退出 1。                                                                                                                                                                                    |
| L741–763 | 解析 `--exit <n>`：非负整数即直接返回 `exitCode: n`，stdout 为 `ok: n===0`、`mode/body: "forced"`、`semantic: "FORCED"`、`validates_current_contract: false`，**不执行任何检查体**。注释称「仅供测试 fail-closed」，但代码层**无环境 / 调用方限制**。 |

结论：`stagent check baseline-gate --id <alias> --exit 0` 会以退出码 0 结束；stdout 虽带 `semantic:"FORCED"`，但 §1.1 显示聚合判定**不读 stdout**。

---

## 2. 攻击面逐项核实（DoD b）

| #   | 问题                                                                               | 结论                                             | 直读依据                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :-- | :--------------------------------------------------------------------------------- | :----------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | **SEALED_SPEC**（带 `confirmation_id`）签署：请求体能否自带伪造的底线 alias 命令？ | **已挡（限请求体伪造这一面）**                   | `contract-routes.ts` 创建 L160、批准 L681 均调 `assertSignedContractMatchesSnapshot`；`scope-preflight.ts` L118–131 把合同 `verification_spec.commands` 纳入比对字段；`src/lib/journey/scope-plan.ts` L489–513 以 `stableStringify` 要求与快照 ScopePlan 投影**一字不差**，不一致抛 `SchemeSnapshotMismatchError`（409）。                                                                                                                                               |
| B2  | SEALED_SPEC：**快照 ScopePlan 本身**是否可能含非标准的底线 alias 命令？            | **不确定**                                       | ScopePlan 命令来源直读到：package.json scripts（`scope-plan-builder.ts` L299–358）、义务测试、check-knowledge、playtest、底线注入 L886；另有 `extraSources` 的 `extra.commands` **整体替换** base（L199–202，L498 遍历）。在 `daemon/`、`src/` 非测试代码中 grep 未见传入 `extraSources:` 的生产调用方，但未穷尽（简写传参等）；冻结侧 `assertScopePlanFreshForFreeze`（`scope-preflight.ts` L101–116）重算 digest，但未直读冻结路由是否必经该函数。依据不足，标不确定。 |
| B3  | **LEGACY_DIRECT**（无 `confirmation_id` 直签）：能否提交任意验证命令？             | **未挡（机制层）**                               | `contract-routes.ts` L132 只做 `softwareContractSchema.parse`；直签分支 L213 只校验 `writable_paths`；`contract.schema.ts` L237–244 命令只要求 `alias` 非空、`executable` 非空、`args` 数组，**无命令白名单、无底线 alias 保留、无 `--exit` 禁用**。                                                                                                                                                                                                                     |
| B4  | LEGACY_DIRECT 是否有人工核准兜底？                                                 | **有人工批准；其拦截有效性不确定**               | `orchestrator.ts` L786–787（P1.31 Q1）：直签取消「无交集自动批准」，一律 `NEEDS_APPROVAL`。但批准卡是否展示验证命令、是否提示底线 alias 被替换，属 Console 侧，本卡 readonly 未覆盖，**不确定**。                                                                                                                                                                                                                                                                        |
| B5  | `--exit 0` 能否出现在合同命令并被执行？                                            | **未挡（LEGACY_DIRECT）/ SEALED_SPEC 同 B1、B2** | B3 无参数过滤；威胁守卫 `daemon/worker/threat-guard.ts` L403–460 只拦未信任仓库、`PRIVILEGED`（L43 起）/ `UNBOUNDED`（L80–91）名单与 Worktree 外路径，`stagent` 不在名单；CLI 接受 `--exit`（§1.3）。                                                                                                                                                                                                                                                                    |
| B6  | alias 冲突时谁优先？                                                               | **合同自带命令优先（未挡）**                     | 执行期 `orchestrator.ts` L1126–1137 与 ScopePlan L886 都走 `injectBaselineGateCommands`，同名即跳过（`baseline-gates.ts` L129–131）。同名多条时聚合 `Map` 后者覆盖（L156），但 `allPassed` 要求每条 `passed`（`orchestrator.ts` L1450–1453），所以**不能用重复 alias 掩盖失败**，只能用**替换**。                                                                                                                                                                        |
| B7  | 不用 `--exit`，任意命令挂底线 alias 是否同样成立？                                 | **未挡（比 `--exit` 更宽）**                     | 聚合只用 alias/exitCode/passed（L1440–1446）；任何在威胁守卫放行范围内、退出码为 0 的命令，只要 alias 用底线名即算该项通过。`--exit` 只是其中一种写法。                                                                                                                                                                                                                                                                                                                  |
| B8  | 合同**完全不写**底线 alias 会怎样？                                                | **未挡（设计如此）**                             | `orchestrator.ts` L1126–1137 不注入；L1437–1448 `baselineRequired=false` → 底线判定整体跳过（注释 L1447 明示保留零命令 / 既有手写合同语义）。SEALED_SPEC 因 L886 无条件注入而不适用；**LEGACY_DIRECT 可达**。                                                                                                                                                                                                                                                            |
| B9  | Evidence 签名是否核验验证命令来源？                                                | **未挡（签名不核来源）**                         | `daemon/pipeline/evidence-signer.ts`（451 行）全文无 `alias` / `verification_spec` / `commands` 引用；签名证明内容未被篡改，不证明底线命令形状。                                                                                                                                                                                                                                                                                                                         |
| B10 | 网关白名单能否拦住伪造命令？                                                       | **不确定**                                       | 仅有注释依据：`orchestrator.ts` L1124–1125「使白名单与执行清单一致」、L1220「网关白名单精确匹配」，推断白名单由合同命令派生、伪造命令天然在白名单内；`buildRuntime` 未直读，标不确定。                                                                                                                                                                                                                                                                                   |
| B11 | 下游 `can_merge` 是否另读 stdout 识别 `FORCED`？                                   | **不确定**                                       | 本卡 readonly 未含 `deriveCanMerge`（`src/lib/evidence.schema.ts`）；直读范围内聚合不读 stdout。                                                                                                                                                                                                                                                                                                                                                                         |

**汇总**：已挡 1（B1）；未挡 6（B3、B5、B6、B7、B8、B9，均为直读推断可达性，未实测）；有人工兜底但有效性不确定 1（B4）；不确定 3（B2、B10、B11）。

---

## 3. 完整攻击面清单（DoD c）

1. **alias 匹配即算数**（B7）：底线 alias + 任意退出码 0 的命令。
2. **`--exit` 强制退出码**（B5、§1.3）：标准 CLI 自带的「零成本假绿」写法，stdout 虽标 `FORCED` 但无人读。
3. **注入按 alias 去重 / 合同优先**（B6）：合同先占 alias，系统标准命令就不注入。
4. **零底线合同整体豁免**（B8）：LEGACY_DIRECT 不写任何底线 alias，则底线判定不启用。范围比 1–3 更大。
5. **签名不核来源**（B9）：Evidence 签名无法事后区分真伪底线命令。
6. **LEGACY_DIRECT 唯一屏障是人工批准**（B3、B4）：批准卡呈现方式未核实。
7. **SEALED_SPEC 剩余不确定面**（B2）：`extraSources` 与冻结路由完整性未穷尽。

---

## 4. 修复方向建议（DoD d · 只出不选定）

| 编号 | 方向                                                                                                    | 覆盖攻击面 | 成本 | 影响面 / 风险                                                                                                |
| :--- | :------------------------------------------------------------------------------------------------------ | :--------- | :--- | :----------------------------------------------------------------------------------------------------------- |
| F1   | 聚合判定按 `baselineGateCommand(alias)` 核对 executable + args 精确一致，不一致按缺项 fail-closed       | 1、2、3    | S    | 只改 orchestrator / baseline-gates 判定；需同时决定 L.12/L.17f 式参数改写是否波及（底线命令当前无改写）。    |
| F2   | 底线 alias 保留：注入时**强制覆盖**同名命令而非跳过，或签署时拒绝非标准形状的底线 alias 命令            | 1、2、3    | S    | 改注入语义或签署校验；可能使既有手写合同在签署处被拒（需迁移提示）。                                         |
| F3   | `--exit` 限测试用：daemon 执行路径禁用（参数过滤 / 环境标记），或聚合解析 stdout 拒 `semantic:"FORCED"` | 2          | S    | 测试套件依赖 `--exit` 的用例需改走专用开关；单独做不覆盖 1、3。                                              |
| F4   | 取消零底线豁免：执行期对所有合同无条件注入并要求底线                                                    | 4          | M    | 改变 G1 / N-⑩ 零命令与既有手写合同语义（`orchestrator.ts` L1447 注释所保护的行为），影响面最大，需单独拍板。 |
| F5   | Evidence 记录底线命令 executable / args 并纳入签名                                                      | 5          | M    | **触及 Evidence schema**（本卡明确排除），只作为方向列出。                                                   |
| F6   | LEGACY_DIRECT 批准卡显式展示底线命令与标准形状差异                                                      | 6          | S–M  | Console 侧；属提示而非机制拦截。                                                                             |

各方向可组合；F1+F2 覆盖面与成本比最高，但这只是事实对比，**不构成选定**。

---

## 5. 与真实检查层（P1.54 建议 A/B/C）的关系（Q3）

真实检查层解决「检查体是否验证当前合同」，本卡解决「聚合判定是否确认跑的是检查体」。两者正交：即使真实检查层落地，只要 §3 第 1–4 项未修，伪造命令仍可绕过任何检查体。本卡**不并入**真实检查层施工，也不影响 A/B/C 未选定状态。

---

## 6. 停工点核对

- 需改 readonly：**否**（readonly 6 文件 + 4 份台账零 diff）。
- 需跑实测：**否**；本报告所有「未挡」结论均为直读推断，复现需另立实测卡并经 Tina 点名。
- 与既有台账冲突：**未发现**；与 P-485 附带发现一致，并补充 B8（零底线豁免）与 B9（签名不核来源）两项。

## 7. ledger 补记（DoD f）

按 #648 先例，本 PR 只落专项报告；ledger `README.md`「Baseline Gate 三层语义拆分」行（当前 L173）补记留给完工回写 PR，当场实读行号，**不核销**。
