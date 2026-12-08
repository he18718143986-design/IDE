# TASK-P1.62 主线回归三清单对齐施工——B1 以实跑为准收窄声明 + S1 共享 JSON 事实源 + R1 关系规则 + A1 收尾（施工）

> **性质**：施工型专项报告，按卡 §3.4ey（`docs/specs/development-tasks-active.md#task-p1.62`，卡头 L2627、yaml `id` / `status` L2670–2671）DoD 落盘。本 PR 含产品代码、测试与本报告；ledger README / changelog / 版本头 / 索引 / active→completed 迁档留给完工回写 PR（预占 **P-501**，届时当场实读核对编号，P-285 未占用、不改号）。
> **基线**：official main `348e6e32bfc59679d91b3b9db31907c40663cefe`（#669 / P-500 立卡）。下文「改前」行号为该 SHA 直读，「改后」行号为本 PR head 直读。
> **实测口径**：本地跑了单元 / 集成测试与 `node scripts/mainline-regression.mjs`（沙箱内，非 Daemon 现场）；未跑 Daemon 现场实测、未读任何合同 Evidence（`.stagent/` 不出现场）、未真调模型。按名称做的节点映射已逐文件直读核对，仍属人工判断处标 `ai_inferred`。
> **明确排除**：不扩实跑（B2）；不做 B3；不改登记逻辑（登记表 / 不适用白名单 / Stagent 仓标识 / 判定分支）；不改 `orchestrator.ts` / Evidence schema / `package.json` / tsconfig；不并凭据项卡；不提前核销门禁接线挂账；不宣称独立验收已建立；不升格独立证据。

操作者：由我执行。

---

## 1. 三向 diff 收敛结果（DoD a / P162-P1，B1）

### 1.1 改前 → 改后

| 清单          | 改前（main `348e6e32`）                   | 改后（本 PR）                                     |
| :------------ | :---------------------------------------- | :------------------------------------------------ |
| TS 节点       | `mainline-regression.ts` L4–15 手抄 10 个 | 由 JSON 派生 8 个                                 |
| TS 指纹       | 同文件 L20–29 手抄 8 项                   | 由 JSON 派生 6 项（= 实跑集）                     |
| `.mjs` 节点   | L13–24 手抄 10 个（只打印）               | 读 JSON，8 个（只打印）                           |
| `.mjs` 指纹   | L26–36 手抄 9 项                          | 读 JSON，6 项（= 实跑集）                         |
| `.mjs` 实跑集 | L50–62 手抄 6 文件                        | 读 JSON，**同样 6 文件、同顺序**（B2 不做，未扩） |

### 1.2 指纹逐文件

| 文件                                                | 改前 TS / `.mjs` 指纹 | 改前实跑 | 改后指纹 = 实跑 | 处理               |
| :-------------------------------------------------- | :-------------------: | :------: | :-------------: | :----------------- |
| `tests/unit/task-h7-mainline-regression.test.ts`    |         ✓ / ✓         |    ✓     |        ✓        | 保留               |
| `tests/daemon/porcelain-leading-space.test.ts`      |         ✓ / ✓         |    ✓     |        ✓        | 保留               |
| `tests/e2e/golden-slice.test.ts`                    |         ✗ / ✓         |    ✓     |        ✓        | 保留（TS 侧补齐）  |
| `tests/unit/task-h5-draft-contract-id.test.ts`      |         ✗ / ✗         |    ✓     |        ✓        | **补存在性锁**     |
| `tests/unit/task-h6-dirty-guidance.test.ts`         |         ✗ / ✗         |    ✓     |        ✓        | **补存在性锁**     |
| `tests/unit/task-h8-records-export-cleanup.test.ts` |         ✗ / ✗         |    ✓     |        ✓        | **补存在性锁**     |
| `tests/unit/task-h1-worker-parse-retry.test.ts`     |         ✓ / ✓         |    ✗     |        ✗        | 移出声明，文件保留 |
| `tests/unit/task-h2-terminal-state-closure.test.ts` |         ✓ / ✓         |    ✗     |        ✗        | 移出声明，文件保留 |
| `tests/unit/task-h3-scan-hard-cap.test.ts`          |         ✓ / ✓         |    ✗     |        ✗        | 移出声明，文件保留 |
| `tests/unit/task-h4-empty-dir-git-init.test.ts`     |         ✓ / ✓         |    ✗     |        ✗        | 移出声明，文件保留 |
| `tests/unit/task-c15b-rework-live-path.test.ts`     |         ✓ / ✓         |    ✗     |        ✗        | 移出声明，文件保留 |
| `tests/unit/dispute-gray.test.ts`                   |         ✓ / ✓         |    ✗     |        ✗        | 移出声明，文件保留 |

六个移出文件都没删，仍在 `NODE_INCLUDE`（`vitest.globs.ts`）里，由全量 `vitest run` 照常执行；只是不再算主线回归的声明。

### 1.3 节点（按实跑覆盖重定义）

| 节点               | 覆盖文件（`covered_by`，均在实跑集内） | 直读依据                                                                 |
| :----------------- | :------------------------------------- | :----------------------------------------------------------------------- |
| `open`             | golden-slice                           | 起 Daemon 打开夹具仓，第 1 段登记原话进旅程                              |
| `baseline_dirty`   | h6、porcelain                          | h6 未确认脏 → 409 / 确认后进排除；porcelain `inspectWorkspaceDirty` 计数 |
| `draft_demo`       | h5、golden-slice                       | h5 草案 contract_id；golden-slice 方案落盘 + `EMPTY_DEMO_GATE`           |
| `sign`             | golden-slice、h5                       | golden-slice freeze + create → `EXECUTING`；h5 签署时 `SEALED_SPEC` 赋值 |
| `execute`          | golden-slice                           | 两段式施工（T 红 → I 绿）                                                |
| `verify`           | golden-slice                           | `verification_results` 逐条通过、`can_merge`                             |
| `merged`           | golden-slice                           | `/merge` → `lifecycle_state === "MERGED"`                                |
| `porcelain_trim`   | porcelain、h7                          | ` M styles.css` 不切名                                                   |
| ~~`dispute_gray`~~ | —                                      | 对应 `dispute-gray.test.ts` 不在实跑集 → 移出                            |
| ~~`rework_limit`~~ | —                                      | 对应 `task-c15b-rework-live-path.test.ts` 不在实跑集 → 移出              |

`merged` / `verify` 保留且都由 golden-slice 实跑覆盖，停工点④未触发；自检 `baseline-gates.ts` L1170–1171（readonly）仍满足。h8 在实跑集但不对应任何节点——R1 只要求「节点 → 至少一个实跑文件」，不要求反向，如实保留。节点→文件映射是人工按测试内容判断（`ai_inferred`），由 JSON 显式写出，不再靠名称推断。

## 2. S1 共享 JSON 事实源（DoD b / P162-P2）

文件：`daemon/pipeline/mainline-regression.manifest.json`（新建）。

```json
{
  "$comment": "…单一事实源说明 + R1 规则…",
  "schema_version": 1,
  "run_files": ["…6 个，.mjs 原顺序…"],
  "fingerprint": ["…6 个，= run_files…"],
  "nodes": [
    { "id": "open", "covered_by": ["tests/e2e/golden-slice.test.ts"] },
    "…共 8 个…"
  ]
}
```

派生方式：

- **TS**（`daemon/pipeline/mainline-regression.ts`）：`fs.readFileSync(new URL("./mainline-regression.manifest.json", import.meta.url))` 读取（与 `baseline-gates.ts` `stagentPackageRoot()` 同为 `import.meta.url` 定位；未用 `import … from "*.json"`，tsconfig 未改）；`parseMainlineManifest` 做结构校验，形状不对直接抛错，不静默降级为空清单；导出 `MAINLINE_MANIFEST` / `MAINLINE_NODES` / `REGRESSION_FINGERPRINT` / `MAINLINE_RUN_FILES` / `MAINLINE_MANIFEST_PATH` / `checkMainlineManifestRelations`。原有导出名 `MAINLINE_NODES`、`REGRESSION_FINGERPRINT` 保留，`baseline-gates.ts` L28–31 的 import 与自检 L1165–1181 不改即可工作（类型由字面量元组变为 `readonly string[]`，`tsc --noEmit` 通过）。
- **`.mjs`**（`scripts/mainline-regression.mjs`）：以仓库根拼 `daemon/pipeline/mainline-regression.manifest.json` 读取；读不到 / 结构损坏 / R1 不成立 / 文件缺失 → exit 2，不进入实跑；通过后 `npx vitest run ...run_files`。
- **入口形态不变**：仍是 `node scripts/mainline-regression.mjs` 恰一参数；`package.json` L24 `test:mainline` 不改；`mainlineRunForm`（L654–675，readonly）不用改。
- **手抄清零**：TS 与 `.mjs` 源码里不再有任何测试路径或节点名字面量（一致性测试锁住）。h7 单测 L15–24 仍逐字断言节点清单，这是有意保留的锁，不是事实源。

已知代价：事实源 JSON 若被写坏，TS 模块在加载时抛错，所有导入 `mainline-regression.ts` 的模块（`baseline-gates.ts`、`orchestrator.ts`、`scope-plan-builder.ts`、`bin/stagent.ts`）都会在启动时失败。效果和把 `.ts` 源文件写出语法错误一样；选择抛错是因为另一种做法（静默降级为空清单）会把自检做成假绿。

## 3. R1 关系规则与一致性测试（DoD c / P162-P3）

三条主规则（TS `checkMainlineManifestRelations` 与 `.mjs` 内联检查口径相同）：

1. **声明指纹 ⊆ 实跑集**（违例码 `fingerprint_not_run:<file>`）；
2. **每个节点至少一个覆盖文件，且覆盖文件都在实跑集内**（`node_uncovered:<id>` / `node_cover_not_run:<id>:<file>`）；
3. **实跑集文件均存在**（`run_file_missing:<file>`；`.mjs` 报 `fingerprint missing:`）。

附带卫生约束：实跑集非空、无重复、节点 id 无重复、节点必须含 `merged` / `verify`（与自检硬约束一致）；路径必须匹配 `^tests/…\.test\.tsx?$` 且不含 `..`，这样清单里塞不进 `--passWithNoTests` 之类的 vitest 参数，也指不到仓库外。

「新增回归文件须同步事实源」的锁法：TS 与 `.mjs` 源码禁止出现测试路径字面量，`.mjs` 实跑集只能来自 JSON，所以要加实跑文件只能改 JSON；而改 JSON 会触发主线项 `mainline_entry_modified`（§5），必须经 Stagent 仓直接维护，合同改不动。

新测试 `tests/unit/p1-62-mainline-regression-alignment.test.ts`，共 13 个用例：

| 组          | 用例                                                                                                                                                     |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1          | JSON ↔ TS 导出逐项一致；TS 与 `.mjs` 源码无手抄路径 / 节点名、`.mjs` 引用 JSON 路径；结构损坏解析即抛错（4 种）                                          |
| B1          | 指纹 = 实跑 6 文件且实跑集保持原 6 文件；移出 6 项不在指纹、文件仍存在；merged / verify 保留且有覆盖，dispute_gray / rework_limit 移出                   |
| R1          | 当前事实源违例为空；反例：声明超出实跑；反例：节点无覆盖 / 覆盖不在实跑；反例：实跑文件缺失 / 缺 merged / 注入 `--passWithNoTests` / 空实跑集            |
| R1 · `.mjs` | 把 `.mjs` 拷到临时目录配篡改的 JSON：声明超出实跑 → exit 2；节点无覆盖 / 缺 verify → exit 2；JSON 损坏 / 实跑文件缺失 → exit 2（都在启动 vitest 前退出） |

## 4. A1 收尾：basis 前后对照（DoD d / P162-P4）

`daemon/guard/baseline-gates.ts` 只动了卡面限定的两处：

| 位置（改后行号）  | 改前                                                | 改后                                                                                      |
| :---------------- | :-------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| L14 注释          | 三清单对齐未评估，basis 标 alignment: pending       | TASK-P1.62 三清单对齐落地（B1+S1+R1），basis 标 alignment: aligned                        |
| L743–744 注释     | 不依赖三清单对齐结论（basis.alignment = "pending"） | 三清单已按 TASK-P1.62 对齐（"aligned"）；共享事实源 JSON 同属入口                         |
| L755 BLOCKED 分支 | `{ markers, alignment: "pending" }`                 | `{ markers, alignment: "aligned" }`                                                       |
| L763 NA 分支      | `{ markers, alignment: "pending" }`                 | `{ markers, alignment: "aligned" }`                                                       |
| L780 主 basis     | `alignment: "pending"`                              | `alignment: "aligned"`                                                                    |
| L792–795 入口集合 | `new Set([BASELINE_MAINLINE_ENTRY])`                | `new Set([BASELINE_MAINLINE_ENTRY, "daemon/pipeline/mainline-regression.manifest.json"])` |

basis 示例对照（Stagent 仓、node 形态跑过且通过）：

- 改前 `{"markers":"present","runs":1,"form":["node"],"alignment":"pending"}`
- 改后 `{"markers":"present","runs":1,"form":["node"],"alignment":"aligned"}`

`aligned` 比 `pending` 少 0 个字符（都是 7 个），合成条目长度不变，不会撑到 L926–928 截断（p1-59 O4「≤ 上限」用例照常通过）。登记表 L308–331、Stagent 仓标识 L377–383、判定分支、自检 L1165–1181 零改动；`orchestrator.ts` 零 diff。P1.59 登记的「对齐落地后收尾为 A1」到此闭环。

`tests/daemon/p1-59-baseline-real-check-batch2.test.ts` 只做了两类改动：

1. basis 断言同步 `pending` → `aligned`：L325、L374、L514、L536、L882（改前行号为 L325 / L374 / L490 / L512 / L858；插入新用例后行号后移）；
2. 新增反例 L447「反例（P1.62）：改了共享 JSON 事实源（缩小实跑集）→ node / npm 两形态均 GATE_FAILED mainline_entry_modified」。

其余断言不删不弱化。**测试标题保留原文（已拍板）**：L320、L356 两个标题里仍写着「alignment: pending」。已归档的 TASK-P1.59 卡（`development-tasks-completed.md` L22011 test_plan）按标题字面引用这两个用例，试改标题时全量 `check:docs` 当场报 2 个 error（找不到标题）；若反过来改 completed 卡锚点，又会造成「标题说 pending、断言是 aligned」的假话。处理与 P-496 锚点互锁同类：标题字面「alignment: pending」作为历史引用锚点保留，断言已如实改为 `aligned`——标题字面过时但断言如实，优于标题说假话。文件头注释 L8「不依赖三清单对齐（alignment: pending）」不在授权的两类改动内，也保留原文。

## 5. JSON 入口防自证（DoD d）

接入位置：`realCheckMainlineRegression` 内入口集合 `entries`（改后 L792–795），在「已跑过」判定之后、「跑了是否通过」判定之前，与 `.mjs` 入口同级，node / npm 两种形态都生效（npm 形态再加 `package.json`，逻辑不变）。

被堵住的旁路：S1 之后 `.mjs` 的实跑集来自 JSON。如果 JSON 不在入口集合里，合同可以把 JSON 里的 `run_files` / `fingerprint` / `nodes` 同步缩小（R1 关系仍成立，一致性测试也挡不住两份清单一起缩），再跑 `node scripts/mainline-regression.mjs` 拿 `GATE_PASSED`。现在只要候选 diff 含该 JSON，主线项就是 `GATE_FAILED mainline_entry_modified`（p1-59 新反例锁定两种形态）。

## 6. 残余风险与未核实项（DoD e / Q1–Q4）

1. **h5 / h6 / h8 补上了存在性锁**（进入指纹）。
2. **六个移出项失去「不得静默删除」锁**（Q1）：h1–h4、c15b、dispute-gray 已不在主线指纹里。走合同路径删改仍有 test-integrity 兜底；合同外直接提交 main 没有保护。按卡面默认不在本卡补，另列候选。
3. **历史合同是否从 E2 缺口漏过：未核实**（Q2）。要读各合同 Evidence，而 `.stagent/` 不出现场。本卡的对齐只影响今后的合同。
4. **主线项仍不是独立验收**（Q3）：主线回归仍由同一 Daemon、在同一 Worktree 里，以合同自带的验证命令执行。`GATE_PASSED` 现在的含义是「事实源声明的 6 个文件在本合同里跑过且通过、关系规则成立」，比改前诚实，但依然不是独立验收，也不升格独立证据。
5. **与其他挂账的关系**（Q4）：凭据项施工卡（S-α+D5，待五件前置事项拍板）、门禁接线 8/9 挂账、层 3 独立审查都只做关联标注，不并入、不核销。CI 仍未调用 `test:mainline`（P1.55 已记，未改）。
6. **p1-59 两个测试标题仍写「alignment: pending」**（§4）。已拍板保留原文作为 P1.59 归档卡的历史引用锚点（与 P-496 互锁同类），断言已改 `aligned`；残余仅为标题字面过时，不影响判定。
7. **事实源损坏会让 Daemon 启动失败**（§2 已知代价），属于 fail-closed，如实记录。

## 7. 本地验证

- 改动文件的单测与集成测试：`p1-62`（13）/ h7（3）/ p1-59（30）/ `baseline-gates.test.ts`（18）/ p1-58（39）/ p1-57（16），全部通过；`baseline-gates` / p1-57 / p1-58 测试文件零 diff。
- `node scripts/mainline-regression.mjs`：exit 0，节点打印为 `open → baseline_dirty → draft_demo → sign → execute → verify → merged → porcelain_trim`，6 文件 21 用例通过。
- `tsc --noEmit` 通过；改动文件 eslint 通过；Prettier 通过。
- 沙箱环境说明：沙箱的系统级 git 配置挂了全局 ignore（`/etc/gitignore.global` 含 `.env.local`），会让 h6 用例在干净 main 上也失败。所有本地运行（分支与干净 main）都统一用 `GIT_CONFIG_SYSTEM=/dev/null` 屏蔽，这与产品代码无关。
- 全量比对（分支跑完再跑干净 main，同一沙箱顺序执行）的结果写在 PR 描述里。
