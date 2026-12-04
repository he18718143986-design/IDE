# TASK-P1.31 专项报告：授权来源可信度修证（仓库信任三级 + 合同 creation_mode）

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.31`](../specs/development-tasks-active.md#task-p1.31)（估算 M · 优先级 P1 · 施工型 · 立卡 P-422 / 修卡 P-428 / 二次修卡 P-429）
> - **授权**：Tina 点名开工 TASK-P1.31，并在 P-429 修卡合入后授权按新卡面（26 writable / 8 readonly）继续施工。本报告随施工 PR 落盘；施工时卡面为 `NEW_TASK`。**交付锚点（P-430 完工回写补记）**：施工 PR [#572](https://github.com/he18718143986-design/IDE/pull/572)（head `06788f803279b7b940e354295c7806fc56f15fb3`）squash `0af7c6b6a76163c80095a8b6d491825f61c15bb7` 合入 main，卡状态 `COMPLETED`。
> - **基线主线**：`5fcc8a819ecba1f9fb47e76d70a3bc2f84e118b7`（P-429 / [#571](https://github.com/he18718143986-design/IDE/pull/571) squash）。施工分支 `feat/p1.31-authorization-source-trust`。
> - **操作者**：由我执行。
> - **施工时间**：2026-12-04，时间均标注 Asia/Hong_Kong（UTC+8）。
> - **诚实口径（逐字保留）**：仓库信任改为显式记录三级判定、合同 `creation_mode` 由服务端判定并写一次锁定、`LEGACY_DIRECT` 直签取消零点击自动批准并留痕，均已交付并有测试实证；**Gateway 权限模型未改、证据信任语义未改、合入对外契约未改**；`FAST_PATH` 枚举保留但当前签署入口不写入；测试夹具中的 `SEALED_SPEC` 标记绕过真实快照路径；**P0 风险未宣称解除**，剩余面如实挂账。

---

## 1. 交付内容（按 DoD）

### 1.1 P131-P1 仓库信任三级（`daemon/worker/threat-guard.ts`）

- `resolveRepoTrust()` 返回 `UNKNOWN | REVIEW_REQUIRED | TRUSTED`：无 `.git` → `UNKNOWN`；有 `.git` 但无有效信任记录 → `REVIEW_REQUIRED`；仅当主仓库根 `.stagent/trust.json` 为有效记录（`trusted: true`、`level: TRUSTED`、合法 `confirmed_at`、非空 `confirmed_by`、`repo_root` 与当前主仓库根一致）才是 `TRUSTED`。`.git` 存在不再等同信任。
- 判定锚定主仓库根：任务 Worktree 经 `.git` 指针 / `commondir` 解析回主仓库根；`repo_root` 不一致的信任文件（例如随仓库拷入的）视为无效。
- `isRepoTrusted` 布尔签名保留（仅 `TRUSTED` 为 `true`），`daemon/mcp/gateway.ts` 零 diff。
- 写入路径：CLI `stagent trust [路径]`（`bin/stagent.ts`，确认者 `cli:<用户名>`）；绿场方案一由 `ensureGitInit` 成功新建仓库后写入（`daemon/git/ensure-git-repo.ts`）。写入后登记 `.git/info/exclude`，不污染 `git status`。
- 共享测试夹具 `tests/helpers/git.ts` 在 `git init` 后写显式信任记录；`p0-3a` / `p0-4` 本地建仓逐文件补记录。

### 1.2 P131-P2 合同 `creation_mode`（schema / 签署入口 / store / 准入）

- `src/lib/contract.schema.ts`：可选枚举 `SEALED_SPEC | FAST_PATH | LEGACY_DIRECT`，缺字段向后兼容；`effectiveCreationMode()` 把缺字段解释为 `LEGACY_DIRECT`。
- `daemon/http/contract-routes.ts`：`POST /api/contracts` 服务端判定——带 `confirmation_id`（且快照校验通过）→ `SEALED_SPEC`，否则 → `LEGACY_DIRECT`；请求体自带值一律覆盖。
- `daemon/pipeline/contract-store.ts`：写一次锁定（`E_CREATION_MODE_IMMUTABLE`）。已落盘值不得改写或删除；已签署（离开 `DRAFT`）的存量合同不得事后补写；仅允许「未签署 DRAFT 首次赋值」。
- `daemon/pipeline/orchestrator.ts`：准入记录携带 `creation_mode`。Q1（Tina 拍板）：`LEGACY_DIRECT` 即使无受保护交集也不自动批准，降为 `NEEDS_APPROVAL`，并写 `contract_pending_manual_legacy_direct` 留痕；显式批准后照常进入 `EXECUTING`。

### 1.3 P131-P3 负向与回归测试

| 文件                                                                       | 覆盖                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/threat-guard-runtime-check.test.ts`                            | 仅 `.git` → `REVIEW_REQUIRED` 拦截；显式信任 → 放行；Worktree 解析回主仓库根                                                                                                                                                                                      |
| `tests/integration/contract-creation-mode.test.ts`（新增，真 Daemon 4 例） | 快照分支 `SEALED_SPEC` 且伪造 `LEGACY_DIRECT` 被覆盖、准入记录携带 `creation_mode`；直签伪造 `SEALED_SPEC` / `FAST_PATH` / 不带值均落 `LEGACY_DIRECT`，降人工批准并留痕 1 条；批准后写一次锁定拒改；缺字段存量合同可读、按 `LEGACY_DIRECT` 语义处理、不得事后补写 |
| `tests/unit/task-h5-draft-contract-id.test.ts`（+3）                       | 旅程草案不带标记落盘；DRAFT 签署首次赋值 `SEALED_SPEC`；预标与签署判定冲突双向失败关闭且原 DRAFT 保留                                                                                                                                                             |
| `tests/unit/contract-auto-approve.test.ts`（+2）                           | 直签 `LEGACY_DIRECT` 降人工批准、留痕、显式批准后继续；`SEALED_SPEC` 自动批准记录携带 `creation_mode`                                                                                                                                                             |
| 卡外 10 文件 + `p0-4`（P-429 扩面）                                        | 直签 HTTP 用例断言 `LEGACY_DIRECT` / `NEEDS_APPROVAL` / 非 `stagent-auto` 后显式 `/approve`；已确认方案语义夹具显式标 `SEALED_SPEC`；`p0-4` 7 例 `NEEDS_APPROVAL` 后显式批准                                                                                      |

`tests/helpers/e2e-repo.ts` 的 `pendingContract` 增加可选 `creationMode`，默认不写，其余调用方语义不变。

## 2. 验证（沙箱 Linux，Node v22.23.5 / npm 10.9.9，同 `package-lock.json`）

- 卡面验证命令：`trust-and-creation-focused`、`scheme-confirm-regression`、`creation-mode-approval-regression`、`typecheck`、`docs-check-tests` 均通过；P-429 扩面 12 个目标文件 74/74 通过。
- 全量 Vitest（`unit-all`）按测试名逐条与同机 main 基线对齐，见 §3。
- **CI 格式门禁（P-430 回写如实补记）**：首轮 CI（head `4d06137acf91a645290a85aeecc83c338c38df80`）Lint×3 失败，原因是 6 个文件（`ensure-git-repo.ts`、`contract-store.ts`、`orchestrator.ts`、`threat-guard.ts`、`tests/helpers/git.ts`、`threat-guard-runtime-check.test.ts`）共 13 处 `prettier/prettier` 格式错误；施工时本地未跑全量格式校验，「改动文件 ESLint 无报错」的说法不准确。以纯格式提交修正（去空白逐文件比对内容一致、零语义改动），最终 head `06788f80` Lint×3 通过。
- **CI 最终结论**：必需面 12 项 SUCCESS，Cursor Bugbot neutral；Windows Unit 26 failed 与 main `5fcc8a81` 基线按测试名完全一致（26 = 26，0 新增），按先例记 UNSTABLE。

## 3. 全量回归比对（同机实测，不沿用旧数）

- **施工分支**（工作树 = 远端 `c2063fa4` 内容）：全量 3813 例，**失败 7 例 / 7 文件**，通过 3771，跳过 35。
- **同机 main 基线 `5fcc8a81`（普通 clone，与分支同目录布局）**：全量 3803 例，**失败 7 例 / 7 文件**，通过 3761，跳过 35。
- **逐条比对**：两边失败集合按测试名**完全一致**（7 = 7），分支无新增、无「转绿」；P1.31 相关文件零失败。分支多出的 10 例为本卡新增用例，全部通过。
- **同机基线实测 7 例**，不沿用卡面旧数「11 例 / 8 文件」。差异 4 例已定位为环境因素：
  - 在 `git worktree` 中跑 main 时实测 11 例：`tests/unit/git-cwd-isolation.test.ts` 3 例因 worktree 的 `.git` 为指针文件而 `ENOTDIR: stat .git/config`；`tests/unit/app-preview-runner.test.ts`「不监听时外来 HTTP 监听不得判为 ready」1 例为端口类用例。
  - 普通 clone 中单跑这两个文件，main 与分支均 35/35 通过。
- **7 例存量失败（两边一致，沙箱环境类：dirty 检测 / 写保护 / 依赖符号链接 / 预览端口，root 运行）**：

1. `tests/daemon/approve-acknowledge-dirty.test.ts > approve + acknowledgeDirty > rejects approve on dirty main without acknowledgeDirty`
2. `tests/daemon/baseline-c14.test.ts > TASK-C.14c dirty + guard + scope > inspectWorkspaceDirty 在脏仓可读`
3. `tests/daemon/baseline-c14d.test.ts > TASK-C.14d dirty_exclusions → forbidden_paths > Dirty Check 产出 dirty_exclusions 物理清单`
4. `tests/daemon/deps-reuse.test.ts > Task 1.2: Dependency Reuse and Cache Isolation > should mount host node_modules into worktree via zero-copy symlink in under`
5. `tests/daemon/write-protection.test.ts > M8-fix / TASK-A.3 写保护探测与依赖降级 > 探测能证明写保护，且不残留探针目录`
6. `tests/unit/app-preview-runner.test.ts > app-preview-runner（TASK-L.5） > start / waitReady / stop > 不监听端口时 timeoutMs:3000 失败且含 stderr 尾部`
7. `tests/unit/task-h6-dirty-guidance.test.ts > TASK-H.6 dirty guidance > 确认后脏路径出现在排除/禁写集合`

## 4. 局限与未覆盖面（如实挂账）

1. **夹具 `SEALED_SPEC` 绕过真实快照路径**（design 4c）：已确认方案语义的测试夹具直接标 `SEALED_SPEC`，不经 `confirmation_id` 快照校验；真实快照路径由 `contract-creation-mode.test.ts` 快照分支用例与 readonly `scheme-confirm-http-injection.test.ts` 覆盖。
2. **旅程 FAST_PATH 小修多一次批准点击（源码直读确认，未做 UI 实测）**：`src/routes/index.tsx` `confirmBossFastPath()` 经 `createContractWithAdmission`（`src/lib/daemon-api.ts`）`POST /api/contracts` 签署，不带 `confirmation_id`，服务端落 `LEGACY_DIRECT` → `NEEDS_APPROVAL`；用户需再点一次（同函数 `PENDING_APPROVAL` 分支调 `approveContract`）。P-429 的源码推断经直读成立，属 Q1 预期降级代价，不在本卡展开。
3. **`FAST_PATH` 不写入**：当前签署入口没有服务端可验证的快速通道信号，枚举保留以备后续；伪造值被覆盖为 `LEGACY_DIRECT`。
4. **信任记录本身是本地文件**：防的是「`.git` 存在即信任」与随仓库拷入的信任文件；不防本机已有写权限的进程自行写记录。这不是 OS 级隔离。
5. **五项事实边界保留**：Gateway 权限模型、证据信任语义、合入对外契约均未改；`daemon/server.ts` 维持 forbidden，`draft-contract-id.ts` 等 8 条 readonly 零 diff；P0 风险未宣称解除。
