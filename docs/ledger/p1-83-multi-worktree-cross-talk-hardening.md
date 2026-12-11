# TASK-P1.83：`multi-worktree-cross-talk` 测试就绪门控加固专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4ft（完工后迁 `development-tasks-completed.md`）  
> **基线 main**：`220c02b9d85d2995bac134198b5c50b587735c20`（[#731](https://github.com/he18718143986-design/IDE/pull/731) / P-544）  
> **施工分支**：`feat/p545-task-p183-cross-talk-hardening`（新开，基于基线 main）  
> **编号**：按 P1.77 / #726 先例，施工 PR **不改 changelog、版本头与台账五文件**；changelog 条目与 `COMPLETED` 状态由完工回写 docs PR 当场实读核号登记（Tina 口径 P-545 起；P-285 不改号）。  
> **口径红线**：不改产品代码（`daemon/**` / `src/**`）；不加 vitest retry、不放宽断言、不放大预算掩盖；不核销任何挂账；**不算独立验收**、不升格独立证据（第七次仍 P1.31）；不读 `.stagent/`，不读取 / 拷贝 / 打印任何真实凭据；未做 Windows 真机实测；CI 绿 ≠ 真机验收。

## 1. 开放问题落定（卡面默认）

| 问题        | 落定                                                                | 依据                                    |
| ----------- | ------------------------------------------------------------------- | --------------------------------------- |
| Q1 超时预算 | **保持 3000ms**                                                     | 卡面 defaults；未报审调整               |
| Q2 固定睡眠 | **保留** `setTimeout(…, 100)`（L152 / L222 / L280 / L358 对应位置） | 卡面 defaults；门控为准，睡眠零语义影响 |

## 2. 实现落点（施工 tip 行号；以 PR tip 为准）

| 项           | 路径 / 说明                                                                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 就绪门控     | `tests/unit/multi-worktree-cross-talk.test.ts`：4 个子用例在每个 `watcher.start()` 后 `expect(await watcher.waitUntilReady(), "…未在超时内就绪…").toBe(true)`（对照 `multi-worktree-watcher.test.ts` / 生产 `daemon/server.ts` 只读模式） |
| 用例 1       | 双 watcher `start()` 后分别 wait（保留其后 100ms 睡眠）                                                                                                                                                                                   |
| 用例 2       | `arm` 改为 `async`，每次 `start()` 后 wait                                                                                                                                                                                                |
| 用例 3       | 双 watcher `start()` 后分别 wait，再 `stop` A（保留其后 100ms 睡眠）                                                                                                                                                                      |
| 用例 4       | `armWatcher` 内每次 `start()` 后 wait（含重复武装的新 watcher）                                                                                                                                                                           |
| 超时显式报错 | `waitForEvidenceStatus`：超时不再静默 `return lastContent`；改为抛出含「超时」、`expected`、`last`、`elapsedMs` 的 `Error`；预算仍 3000ms                                                                                                 |
| 断言         | STALE / PASSED / `can_merge` / `reason_code` 全部保留；无 retry、无 skip                                                                                                                                                                  |

## 3. 停工点核对

| 停工点                             | 结果                               |
| ---------------------------------- | ---------------------------------- |
| 需改产品代码或其他测试             | 未触发：diff 仅本测试文件 + 本报告 |
| 加门控后 CI 该文件仍复现同签名失败 | 施工时以 CI 为准；若复现即停工报审 |
| 需读真凭据或 `.stagent/`           | 未触发                             |
| 需 Windows 真机实测                | 未触发；仅依赖 CI 三平台 Unit 实跑 |

## 4. 与 P1.82 的关系

- 本卡落实 P1.82 拍板 **D1**（测试加固）；**D3** 存量偶发登记在 P1.83 合入前仍有效，合入后是否收窄以回写观察为准，不提前核销。
- 机理仍是推断级（M1 监听未就绪即写入），本卡不宣称生产缺陷已修复。
- **D4** 吞错可观测性仍挂账，本卡不碰。

## 5. 验证

见施工 PR 正文（本文件 vitest、同沙箱先分支后干净 main 全量比对、PR CI 三平台 Unit 实跑核对）。

## 6. 口径

- 只加固测试时序门控与超时报错，不交付产品行为变更。
- 不算独立验收；不升格独立证据；不核销挂账。
- 台账五文件与 `COMPLETED` 状态留给完工回写 docs PR。
