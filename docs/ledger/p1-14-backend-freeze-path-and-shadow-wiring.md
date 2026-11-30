# TASK-P1.14 专项修证报告：冻结后完整基线路径 + 影子开关接线

> **生成流水**：TASK-P1.14 施工交付（2026-11-30 · Asia/Hong_Kong）。本报告随施工 PR 预落盘；卡面状态回写与 docs 枢纽文件更新另出完工回写 docs PR，不在本施工 PR 改 `development-tasks*.md`。
> **任务卡**：[`TASK-P1.14`](../specs/development-tasks-completed.md#task-p1.14)（估算 M，优先级 P1，施工型；立卡 P-383 / [#504](https://github.com/he18718143986-design/IDE/pull/504) squash `551a19da73dc363f8145e47a31c56179a9cc9ee3`）。
> **对比基线**：仓库 `main` `551a19da73dc363f8145e47a31c56179a9cc9ee3`（父提交 `63d7b74f16de6ab6bbf0419cd3f4f7332848d457`）。
> **选型**：按卡面推荐方案施工——**冻结后提供完整基线路径**，不在本卡做官方解冻，不改冻结状态机语义，不放宽 `assessMinimalReadyPabEligibility`。本卡不是一次性交付 `size_hint=large` 的「完整架构设计」产品。
> **诚实口径**：本卡只修 P-382 评估给出的两条后端可用性 / 接线缺口。五项事实边界保留；待设计项维持挂账。**不宣称产品验收通过，不宣称端到端闭环，不宣称 P0 风险解除。**

---

## 1. 修证对象与调用关系

### 1.1 冻结后完整基线路径（P114-P1）

现场死锁（项目 A）是：方案 freeze 201 之后，`POST /api/project/architecture-baseline/ensure-minimal` 与 `POST /api/project/plan/decompose` 都因模块数打在精简资格表上返回 422 `E_PAB_NOT_READY`。官方链要继续，分解器需要一份可用的 `status=ready` `ReadyPabView`。store 已能落盘和投影；精简路径已有「零模型生成 → 落盘 → 投影」。缺的是：已密封、但不满足精简资格的标准档多模块方案，如何走官方路径得到可用于分解的基线。

本卡落地的路径：

1. **`assessMinimalReadyPabEligibility` 保持不放宽**。`scheme.modules.length !== 1` 仍返回 `E_PAB_NOT_READY`，白话句「这个需求涉及多个模块，不能用精简架构基线。」；`user_visible` 模块数不是恰好 1 时，仍返回「这个需求不是单个用户可见模块，不能用精简架构基线。」`POST /api/project/architecture-baseline/ensure-minimal` 与 `ensureMinimalReadyPab` 仍走这张表，多模块不得走精简基线。
2. 新增 **`assessFullReadyPabEligibility` / `ensureFullReadyPab` / `buildFullReadyDocument`**（`daemon/supervisor/pab/minimal-ready-pab.ts`）：只接受已密封、`size_hint === "standard"`、且**不满足**精简资格、至少有一个模块的方案。零模型按已密封方案的全部模块做确定性展开，落盘 `mode: "full"`、`status: "ready"` 的 PAB 文档，再从 store 投影 `ReadyPabView`。已有 ready 当前文件时不改写。不具备资格或读不到仓库 HEAD 时失败关闭、不写盘。
3. **官方 HTTP 入口** `POST /api/project/architecture-baseline/ensure-full`（`daemon/server.ts`）：鉴权后读台账与密封证明（忽略请求体中栏投影），调用 `ensureFullReadyPab`。
4. **`resolvePabForDecompose`**：先读 store；为空时先走精简路径；精简资格不过时再走完整基线路径。因此 `POST /api/project/plan/decompose` 在仓库尚无 PAB 时，已冻结的标准档多模块不再因 `E_PAB_NOT_READY` 停住。
5. **`size_hint === "large"` / `"tiny"` 不走本路径**。large 仍返回「需要完整架构设计」；这不是本卡交付的独立完整架构设计产品。具备精简资格的单模块方案仍走精简路径；调用 `ensure-full` 会被拒绝，以免把精简方案写成 `mode=full`。

完整基线文档的诚实边界：不发明跨模块接口；未标注归属的实体暂归第一个用户可见模块（若无则归第一个模块），并以非阻断假设说明；明确写入「本基线按已密封方案模块边界做确定性展开，使分解可以继续，不是 `size_hint=large` 的独立完整架构设计产品」。`architecture-baseline-store.ts` 已支持 `PabMode = "initial" | "minimal" | "full"`，本施工无需改 store。

### 1.2 影子开关接线（P114-P2）

接线前：`executeBaselineRerun`（`daemon/guard/test-integrity.ts`）把 `useShadowWorktree` 当作可选参数，只有显式为真时才在 `.stagent/tmp/shadow-baselines/` 下建影子工作树。编排器生产调用（`daemon/pipeline/orchestrator.ts`，改动已有测试需要重跑时）未传入该开关，官方形态走原位。

接线后：同一处生产调用**显式传入** `useShadowWorktree: true`。官方调用形态（不另开测试专用开关、等价于编排器生产调用）走影子工作树，不在候选工作树原位重跑。影子先按 `baseRef` 检出，再把候选工作树中的非测试 / 非夹具改动覆盖上去，并在影子内隐藏 Worker 新增测试；这样不改候选原位文件，但仍用 Worker 产品代码跑基线测试，能抓住「改产品代码并篡改测试」的回归（若只检出干净 `baseRef`、不覆盖产品改动，官方接线会把这类回归误判为通过）。创建失败仍 fail-closed 返回 `E_TEST_BASELINE_UNAVAILABLE`，并在创建失败路径上确定性销毁可能的部分残留。成功路径（含命令失败、隐藏恢复失败与清理异常）在 `finally` 中先恢复隐藏、再解除软链、`worktree remove --force`、物理删除、`worktree prune`。本卡采用卡面推荐的显式传参接线，而不是只改函数默认值、生产调用仍不传开关。

---

## 2. 三条红线自证

| 红线 | 施工结论 |
| --- | --- |
| 不得放宽 `assessMinimalReadyPabEligibility` | 资格表原文保留。多模块 / 非单个用户可见模块仍拒绝精简基线。`ensure-minimal` HTTP 对已冻结标准档多模块仍 422。负向测试覆盖该断言。 |
| 不得改做官方解冻 | 未新增 `unfreeze` 路由或状态转移。产品代码与本卡测试源码不含解冻通道。 |
| 不得改冻结状态机语义 | 未改 `scheme-patch-engine`、台账 `draft.frozen` 语义或冻结闸门。完整基线路径只在「已经密封」的前提下生成 PAB，不新增解冻转移。 |

其他排除项：未动 merge gate 门禁断言；未引入外部依赖；未改前端冻结投影或确认开工重复批准路径（属尚未发出的 TASK-P1.15）；待设计项不因本卡销账。

---

## 3. 影子接线前后对照

| 项目 | 接线前（main `551a19da`） | 接线后（本施工） |
| --- | --- | --- |
| 编排器生产调用 `executeBaselineRerun` | 传入 worktree / baseRef / classification / commands / gitRunner / allowTestConfigMutation，**不传** `useShadowWorktree` | 同上，并**显式传入** `useShadowWorktree: true` |
| 官方调用形态（等价于编排器、不另开测试专用开关） | 走原位还原 / 隐藏，不出现 `.stagent/tmp/shadow-baselines/` 影子工作树 | 在 `.stagent/tmp/shadow-baselines/shadow-*` 下先检出 `baseRef`，再覆盖候选产品改动并隐藏新增测试；命令 `cwd` 为影子路径，候选原位测试文件不被改写 |
| 影子创建失败 | 函数在显式开开关时已 fail-closed；生产路径未走到该分支。创建失败时若已留下部分目录，原先未统一销毁 | 官方形态也会走该分支；创建失败返回 `E_TEST_BASELINE_UNAVAILABLE`，并销毁可能的部分残留 |
| 成功路径销毁 | 显式开开关时已有 `finally` 四步清理；生产路径未走影子 | 生产路径走同一套成功路径销毁；清理失败仍 fail-closed |

---

## 4. 负向测试结果（P114-P3）

本地命令（施工工作树，基线 `551a19da73dc363f8145e47a31c56179a9cc9ee3`）：

```text
npx vitest run \
  tests/daemon/plan-decompose-pab-fallback.test.ts \
  tests/daemon/p1-11-executor-independence.test.ts \
  tests/daemon/p1-14-multi-module-pab-and-shadow-wiring.test.ts
```

结果：3 个测试文件全部通过，28 项全部通过（其中本卡新文件 10 项，既有 plan-decompose 与 P1.11 共 18 项继续绿）。

覆盖要点：

- **（a）完整基线路径**：已冻结的标准档多模块方案，精简资格表仍拒绝（两个用户可见模块命中「不是单个用户可见模块」；一个可见模块加一个隐藏模块命中「多个模块」）；`ensure-minimal` 不写盘，HTTP 仍 422。`ensureFullReadyPab` 落盘 `mode=full`、`status=ready` 的 ReadyPabView；`resolvePabForDecompose` 在仓库为空时会走完整基线路径；`POST /api/project/plan/decompose` 返回 200，不再 422 `E_PAB_NOT_READY`，并写出引用该基线 digest 的计划。`size_hint=large` 仍不能走本路径。具备精简资格的单模块方案仍走 `mode=minimal`。
- **（b）官方形态影子**：编排器源码可检索到 `useShadowWorktree: true`；官方调用形态创建 `.stagent/tmp/shadow-baselines/` 影子工作树，命令不在候选工作树原位执行，结束后目录销毁、无 `shadow-*` 残留。同一官方形态下，候选产品代码被覆盖进影子、基线测试保持 `baseRef` 版本，能抓住「改产品并篡改测试」的回归（`E_TEST_BASELINE_REGRESSION`），且候选原位测试文件不被改写。影子创建失败（模拟 `worktree add` 失败并留下部分目录）返回 `E_TEST_BASELINE_UNAVAILABLE`，残留被销毁。因本卡不选官方解冻，测试不把解冻幂等当作替代验收。

---

## 5. 仍挂账项（不因本卡销账）

本卡只兑现 P113-P1-完整基线形态里「冻结后提供可用于分解的完整基线，使官方链可继续」这一段。下列仍挂账：

1. **官方解冻 / 再冻结的产品形态**（本卡明确不选这条路）。
2. **`size_hint=large` / `tiny` / `change_existing` 等是否需要独立的「完整架构设计」产品**。本卡为已冻结、不满足精简资格的**标准档**方案提供确定性完整基线，使分解可继续；不是 large 档完整架构设计产品，也不把该待设计项整条销账。
3. **Nonce 的 HTTP 验收探口**。
4. **项目 A 后续改方案 `E_PATCH_POST_INVARIANT` 的具体原因**（属前端投影 / 待查证，不是本卡范围）。
5. **TASK-P1.15**（冻结界面误报 / 重复批准 409）尚未立卡，本施工未改前端。

`DES-P18-01/02`、`DESIGN-P16-01/02`、P1.11 除本卡已接线影子开关之外的残余，维持挂账。

五项事实边界保留：硬件级 Attestation 缺失、Merger 不重跑全量测试等既有口径不变。不因本卡宣称 P0 风险已解除。

---

## 6. 范围与未完成

- 本施工只改卡面 `writable_paths`：`minimal-ready-pab.ts`、`server.ts`、`orchestrator.ts`、`test-integrity.ts`、新测试、本报告与 `docs/ledger/README.md` 登记行。`architecture-baseline-store.ts` 与既有 PAB / P1.11 测试无需改动，故保持零 diff。readonly 路径零 diff。
- 卡面状态、changelog、index、Sprint 的完工回写**不在本 PR**，待本施工 PR 授权合入后另出 docs PR。
- 本报告记录的是施工工作树本地单测结果；CI 必需面结论以合入前检查为准。
- 本地全量 `npm test` 中，`tests/daemon/p0-4-test-integrity-fail-closed.test.ts` 与 `tests/integration/p1-3-independent-dynamic-suite.test.ts` 在影子覆盖候选产品改动后已通过。同次全量里 `tests/unit/git-cwd-isolation.test.ts` 有 3 项失败，原因是本施工工作树的 `.git` 是文件而不是目录；`tests/unit/task-h8-records-export-cleanup.test.ts` 有 1 项失败，原因是本机没有 `zip` 命令（错误为「zip 命令失败」）。这两类失败与本卡改动无关，也不在本卡测试名单内。

