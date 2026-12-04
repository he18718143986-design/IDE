# TASK-P1.38 专项修证报告：`.git` 文件 vs tmpfs 遮蔽冲突

> 状态：已交付（`COMPLETED`，完工回写 P-444）。卡号 `TASK-P1.38`（立卡 P-442）；施工基线 official main `b7ddaa535a61a3ec9c37bc9b2f0b978793414cdc`；合入 tip `5de29c82ae9a2c491a86ec7fbdb7c1237aebc7f9`（[#591](https://github.com/he18718143986-design/IDE/pull/591) squash；父提交 `b7ddaa535a61a3ec9c37bc9b2f0b978793414cdc` / #589；合入 2026-12-05 03:39:33 Asia/Hong_Kong）。卡面 [`development-tasks-completed.md` §3.4ea](../specs/development-tasks-completed.md#task-p1.38)。操作者：由我执行。
>
> **交付锚点（P-444 完工回写补记）**：施工 PR [#591](https://github.com/he18718143986-design/IDE/pull/591)（head `4f881667b86d4416fc196c349c3171985ac35890`）squash **`5de29c82ae9a2c491a86ec7fbdb7c1237aebc7f9`** 于 2026-12-05 03:39:33 Asia/Hong_Kong 合入 main；不用 `--admin`。CI run `47407602879`：必需面 12 SUCCESS；Windows Unit 存量 UNSTABLE 不挡；Bugbot NEUTRAL 服务侧异常未审查。
>
> 来源：[`p440-sandbox-enforced-openhands-post-p136-eval.md`](./p440-sandbox-enforced-openhands-post-p136-eval.md) L81-86 / L101-108；ledger 本目录 [`README.md`](./README.md) L149。
> 本报告只记录本卡直读、选取方案、代码改动与验证事实；**不做**带模型额度的真实派工、不注入密钥、不打开出站；**不宣称**运行态隔离已验证；**不**整行核销 L149；P0 风险未宣称解除。

## 1. 直读挂载构造链路（P138-P1）

施工开始时对 main `b7ddaa53` 复核（与卡面 L848-863 一致）：

| 点 | 直读结论 |
| --- | --- |
| 冲突 tmpfs **生成点** | `daemon/worker/sandbox/container-host.ts` 的 `resolveScopedMounts`：在根目录只读挂载之后、`writable_paths` 独立 `:rw` 之前，对 `scoped`（缺省）与 `readonly_enforced` **无条件**写入 `gitTmpfsEntry` 与 `--tmpfs ${containerWorkRoot}/.git:rw,noexec,nosuid`。 |
| 生成条件 | 只要调用 `resolveScopedMounts`（即 `mountMode` / `scope` 存在时的官方 scoped / readonly_enforced 路径），就生成该 tmpfs；与 `writable_paths` 内容无关；与宿主 `${worktreeRoot}/.git` 形态无关。 |
| 判定缺失 | 函数**不** `lstat` / `stat` 宿主 `.git`，**不**解析 `gitdir:` 行；既有 `fileExists` 选项只服务占位文件计算。 |
| 消费方 | `daemon/worker/cli-host/docker-container-host.ts` 的 `buildArgs` / `run` 在 `mountMode` 或 `scope` 存在时调用 `resolveScopedMounts`，把 `spec.dockerArgs` **原样**拼进 `docker run`。消费方不是生成点。 |
| 实证根因（P-440） | git worktree 的 `.git` 为文件（典型 `gitdir: <path>`）；对该路径套 tmpfs 令 runc 报 `not a directory`，容器创建后从未 Running，`exit=125`。同机 `docker run` 已复现。 |
| `legacy_full_rw` | 未指定 `mountMode`/`scope` 时不走 `resolveScopedMounts`、不生成该 tmpfs；不在本卡修证范围。 |

## 2. 选取方案与理由（P138-P2 / Q1）

**选取：方案 (i) — 宿主 `.git` 为文件时跳过该 tmpfs，并在 `ScopedMountSpec` 如实记录降级。**

| 选项 | 结论 |
| --- | --- |
| (i) 跳过 tmpfs + 降级记录 | **采用**。根挂载仍为 `:ro`，容器可见只读的 `.git` 文件指针；其 `gitdir:` 指向的真实 gitdir 通常不在 `/work` 内，本卡**不**改挂、**不**把 git 元数据以可写方式暴露。直接消除 runc `not a directory` / `exit=125` 启动缺口。 |
| (ii) 解析 `gitdir:` 并改挂真实 gitdir 后再套 tmpfs | **不采用（本卡）**。需要额外 bind 真实 gitdir（常在 worktree 外），触及挂载围栏与「是否暴露元数据」边界，容易触发停工点；默认若改挂仍须遮蔽，收益相对 (i) 不构成解除 start-125 的必要条件。 |
| (i)+(ii) | **不采用**。本卡以解除 start-125 为范围；运行态隔离仍未实测，不借组合方案扩大宣称。 |

降级语义（规格字段）：

- `gitTmpfsSkippedDueToGitFile: true`
- `gitTmpfsSkipReason`: 说明宿主 `.git` 为文件、跳过 tmpfs、根仍 `:ro`、诚实降级、未改挂真实 gitdir

未跳过时（`.git` 为目录或不存在）：`gitTmpfsSkippedDueToGitFile: false`，`gitTmpfsSkipReason` 省略；**既有 tmpfs 遮蔽默认不变**。

未改：`/work:ro`、`writable_paths` `:rw`、`network_policy=DENY`、`SANDBOX_ENFORCED` 判定语义、适配器核心派工、合同 schema / `contract-routes.ts` / `server.ts`。

## 3. 代码改动（writable 核对）

| 路径 | 变更 | 说明 |
| --- | --- | --- |
| `daemon/worker/sandbox/container-host.ts` | modify | `resolveScopedMounts`：`lstat`（或注入 `hostGitEntryKind`）判定宿主 `.git`；文件则跳过 tmpfs 并写降级字段；目录/缺省仍遮蔽。扩展 `ScopedMountSpec` / `ResolveScopedMountsOptions`。 |
| `daemon/worker/cli-host/docker-container-host.ts` | **零 diff** | 消费方已原样使用 `spec.dockerArgs`；本方案只在生成点修证，无需改宿主。 |
| `tests/unit/container-mount-scope.test.ts` | modify | 既有 P03B1 快乐路径补断言 `gitTmpfsSkippedDueToGitFile === false`。 |
| `tests/unit/docker-container-host-mounts.test.ts` | modify | 注释标明文件场景归 p1-38 专项；缺省无 `.git` 文件时仍断言 tmpfs。 |
| `tests/unit/p1-38-git-file-tmpfs.test.ts` | create | 文件/目录/缺省三形态；scoped + readonly_enforced；`buildArgs` 消费透传。 |
| `docs/ledger/p1-38-git-file-tmpfs-remediation.md` | create | 本报告。 |
| `docs/ledger/README.md` | modify | L149 维持部分实测、不予整行核销；L150 由「立卡待开工」更正为施工交付描述（仍不宣称运行态隔离已验证）。 |

readonly 9 路径本 PR **零 diff**（含 `p440-…-eval.md` 原文逐字保留）。

## 4. 测试与验证（P138-P3）

卡面回归集：

```text
npx vitest run \
  tests/unit/container-mount-scope.test.ts \
  tests/unit/docker-container-host-mounts.test.ts \
  tests/unit/p1-38-git-file-tmpfs.test.ts
```

另：`npm run typecheck`、`npm run lint`（本卡触及文件 0 error）。全量同机失败集合比对 main `b7ddaa53`：0 新增才开施工 PR（结果见 PR 描述 / 会话汇报）。

## 5. ledger（P138-P4）

- **L149**（容器内隔离边界未在官方派工路径实测）：按本卡结果 **更正描述、不予整行核销**。本卡只解除 `.git` 文件导致的 start-125 缺口；配置层已观察，运行态隔离与 900s 仍未练到；不宣称运行态隔离已验证。
- **L150**（本卡挂账行）：已由完工回写 **P-444** 核销（#591 / `5de29c82`）。
- 不正式关闭 P-441 / P-406 / P-416 / TASK-P1.28 / TASK-P1.32 / P-427 等其他挂账。

## 6. 口径（不得扩大）

- 合同 `MERGED`；端到端闭环仍是第七次独立证据（`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`）；不推翻 P-392；不宣称产品验收或端到端闭环已稳定；第六次仍是 P-427。
- P0/P1 收敛口径维持。CI.2 Hold（P-245）。活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED。R23 暂缓。Console 拆分与第二批未立卡。J.53–J.62 关闭。J.16 COMPLETED。J.22 无可开工对象。#344 不动。SDK 剩余面挂账未动。
- TASK-P1.38 已于完工回写 **P-444** / [#592](https://github.com/he18718143986-design/IDE/pull/592) 落地为 `COMPLETED`（施工 #591 squash `5de29c82ae9a2c491a86ec7fbdb7c1237aebc7f9`）；版本头 / changelog / 索引 / active 迁出注记 / Sprint 回写已在 main；本线 **无** 其他 active 施工卡。（原施工期旧句「本施工 PR 不含版本头 / changelog…留给后续 docs 回写 PR」已作废，由 P-445 台账 PR 顺手更正。）
