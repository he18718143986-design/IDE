# TASK-P1.39 · Windows CI 存量失败修证专项报告（定稿）

- 卡：TASK-P1.39（施工型；立卡 P-448；完工回写 P-449；本报告定稿）
- 操作者：由我执行
- 立卡基线 official main：`e8f4724121913da6a9a79d7647a469aa534df157`（#596 / P-448）
- 交付锚点：
  - Batch A [#597](https://github.com/he18718143986-design/IDE/pull/597) → main `751347ce689cd39f0a36888468533ae7d2599b3f`（合入 2026-12-05 08:40:48 Asia/Hong_Kong；提交 08:40:46；父 `e8f4724121913da6a9a79d7647a469aa534df157`；预合入 head `71285d57d64a13f86ede228a4a10ecb85b70b446`）
  - Batch B [#598](https://github.com/he18718143986-design/IDE/pull/598) → main `63bc7b8cb6bba4bb8524eb504a0d9543854634b5`（合入 2026-12-05 08:59:22 Asia/Hong_Kong；提交 08:59:20；父 `751347ce689cd39f0a36888468533ae7d2599b3f`；预合入 head `54f328bc62fab168344783d48d582188b15ae7f8`；分支 `fix/p139-windows-ci-28-batch-b` 已删；无 `--admin`）
- 来源台账：`docs/ledger/p443-cross-platform-acceptance-20261205.md` §4
- 来源 job（P-443 记账）：Windows Unit `145179812425` / run `47372748974` → **28** 例（立卡基线）
- **Q3 当场基线（开工 tip 实跑）**：run `47451728635` / Windows Unit job `145455008003`（head `e8f47241…`，2026-12-05 08:05–08:12 Asia/Hong_Kong）→ **26** 例失败
  - 相对 P-443 的 28 例：**消失 2 例**（`tests/unit/multi-worktree-cross-talk.test.ts` 两条 STALE 断言；归计时抖动，现 tip 未复现，不硬改号）
- **Batch A 后**：转绿约 22 例，新增 0，仍失败 4 例（#6 + migration-v113 #19–#21）
- **Batch B 后（定稿 tip）**：run `47456260133` / Windows Unit job `145470425933` → **1 failed / 3839 passed / 39 skipped**；#19–#21 转绿，`migration-v113` 现 **13/13**；新增 0；仍失败仅 **#6** golden-slice（`expected EXECUTING to be AUDITED`）
- 卡面 writable：16 份测试文件 + `src/lib/migration.ts`（Batch B Tina t1627u 授权）+ 专项报告/ledger/changelog/版本头/矩阵/索引/active（以 yaml 实读为准）
- readonly 零 diff：`daemon/server.ts`、SDK、`orchestrator.ts`、`openhands-adapter.ts`、P-443 台账、playtest 台账
- **不宣称 Windows 真机验收通过**（CI 绿 ≠ 真机验收）；不升格独立证据；不推翻 P-392；不动 `SANDBOX_ENFORCED`/`DENY`/适配器

## 1. 归因表（DoD a · 定稿）

说明：P-443 只读分类**不是**已完成归因。下表每条含 CI 证据与代码锚点。无法定论标「未定性」。P-443 未明确标成「端口占用」或「worktree `.git` 形态」的行，本表亦不假装这两类已完成。

| # | 用例 | 最终类别 | 证据（CI / 代码） | 修证策略 | 结果 |
| --- | --- | --- | --- | --- | --- |
| 1 | `deps-reuse` › zero-copy symlink | **文件锁 / 写保护探测（Windows ACL）** | CI：`expected false to be true` @ `tests/daemon/deps-reuse.test.ts:52`；代码：`daemon/deps/resolver.ts:46-63` 默认 `requireWriteProtectionProof`；`write-protection-probe.ts:56-63` 写明 Windows ACL 无法证明 | 修测试：对本用例注入 `probeFn`/`requireWriteProtectionProof:false`，断言挂载本身；写保护探测另测 | Batch A 转绿 |
| 2 | `diff-files` › 符号链接目标 | **路径分隔** | CI：`src\a.ts` vs `src/a.ts` @ `diff-files.test.ts:80`；`daemon/diff/diff-files.ts` 透传 `fs.readlink` | 修测试：断言前规范化为 `/` | Batch A 转绿 |
| 3 | `merger` › reset --merge 保留用户版 | **git 行为（CRLF）** | CI：`\r\n` vs `\n` @ `merger.test.ts:534` | 修测试：比较前 `replace(/\r\n/g,'\n')` | Batch A 转绿 |
| 4 | `merger` › 全部被用户覆盖 | **git 行为（CRLF）** | CI：同上 @ `merger.test.ts:577` | 同 #3 | Batch A 转绿 |
| 5 | `worktree-manager` › list active | **路径分隔** | CI：git porcelain `D:/...` vs `getWorktreePath` `D:\...` @ `worktree-manager.test.ts:122` | 修测试：`path.normalize` 双侧 | Batch A 转绿 |
| 6 | `golden-slice` › 一句需求合入 | **未定性** | CI：execute HTTP 200 后 `lifecycle_state` 仍为 `EXECUTING` 非 `AUDITED` @ `golden-slice.test.ts:549`；日志无更深栈；定稿 tip job `145470425933` 仍失败 | **本卡不处理、未定性挂账**；深挖可能碰 readonly `orchestrator.ts`，需另行报审 | **仍挂** |
| 7 | `ipc-stream` › session-token 0600 | **文件锁 / 权限位（Windows 无 POSIX）** | CI：mode `438` vs `384` @ `ipc-stream.test.ts:143` | 修测试：win32 跳过 POSIX mode 断言或改平台条件 | Batch A 转绿 |
| 8–11 | `app-preview-runner` › start/waitReady/stop×4 | **进程孵化（npm.cmd + shell:false → spawn EINVAL）** | CI：`spawn EINVAL` @ `process-host.ts:46`；`app-runner.ts:82-84,188-196` 使用 `npm.cmd` + `spawnManaged(shell:false)` | 单元测：覆盖 `command` 为 `node server.cjs` 验证 waitReady/stop；**产品 npm.cmd 路径**非 writable → **产品挂账** | 测试侧 Batch A 处置；**产品仍挂** |
| 12–16 | `cli-host-claude-code` › 假 CLI×5 | **进程孵化（shebang .mjs → spawn EFTYPE）** | CI：`spawn EFTYPE`；`fakeCli` 写 shebang 文件并作 `command` @ `cli-host-claude-code.test.ts:27-30,583+` | 修测试：`command=process.execPath` + `args=[script]` | Batch A 转绿 |
| 17 | `cli-host` › CONFIG_DIR 0700 | **文件锁 / 权限位** | CI：mode `438` vs `448` @ L793 | 修测试：win32 平台条件 | Batch A 转绿 |
| 18 | `git-cwd-isolation` › `/usr` | **路径分隔 / 平台路径假设** | CI：`NOT_A_DIRECTORY` vs `OUTSIDE_ISOLATED_ROOTS`；Windows 上 `/usr` → `D:\usr` 不存在 @ `test-isolation.ts:122-128` 先查目录 | 修测试：选用平台上**存在**且在隔离根外的目录 | Batch A 转绿 |
| 19–21 | `migration-v113` › apply/幂等/批量 | **文件锁（fsync EPERM）** | CI：`EPERM: fsync`；`src/lib/migration.ts` 备份 fd fsync | **Batch B**（Tina t1627u 授权仅该产品文件）：对 EPERM/ENOTSUP/EINVAL 尽力而为，不阻断迁移；附 EPERM 回归 + 非 EPERM 负向 | Batch B 转绿；文件现 **13/13** |
| 22–23 | `multi-worktree-cross-talk` › STALE×2 | **计时抖动** | P-443 job 失败；**开工 tip job 145455008003 已消失** | Q2/Q3：不改产品；记录为基线消失；不另放宽除非复现 | Q3 记消失；不改号 |
| 24 | `pre-merge-fingerprint` › ≤80ms | **计时抖动** | CI：中位数 ~258 > 80 @ L137 | Q2：win32 放宽平台阈值 400ms（不改产品逻辑）；**链 TASK-CI.2** | Batch A 测试处置；阈值挂靠 CI.2 |
| 25 | `protection-silent-contract` › 撤销整轮 | **git 行为（CRLF）** | CI：`// login\r\n` vs `\n` | 修测试：EOL 规范化 | Batch A 转绿 |
| 26 | `task-h8` › 导出 zip | **新增：外部 zip 依赖缺失** | CI：`result.ok===false` @ L53；产品 `records-export-cleanup.ts:142` `spawnSync("zip")`；Windows runner 通常无 zip | 测试：无 zip 时 skip/明确断言错误；**产品换 JS zip** 非 writable → **产品挂账** | 测试侧 Batch A 处置；**产品仍挂** |
| 27 | `worker-adapter` › 绝对路径 | **路径分隔** | CI：`D:\tmp\...` vs `/tmp/...`；`session-task-injector.ts:229` `path.resolve` | 修测试：期望 `path.resolve`/`canonical` 结果 | Batch A 转绿 |
| 28 | `worker-self-serve-verify` › /tmp 逃逸 | **路径分隔** | CI：`ENOENT D:\tmp\stagent-probe-…`；测试 mock `path.join("/tmp",…)` @ L200；产品探测亦 `path.join("/tmp",…)` @ `probe-execution-sandbox.ts:191` | 修测试：`mkdirSync` 后写入同一 resolve 路径；产品硬编码 `/tmp` 挂账（非 writable） | Batch A 测试转绿；**产品 `/tmp` 硬编码仍挂** |

### 类别汇总（施工归因后 · 定稿）

| 类别 | 条号 | 计数 |
| --- | --- | --- |
| 路径分隔 | 2,5,18,27,28 | 5 |
| git 行为（CRLF） | 3,4,25 | 3 |
| 文件锁 / 权限位 / 写保护 | 1,7,17,19–21 | 6 |
| 计时抖动 | 22–24 | 3（其中 22–23 开工 tip 已消失） |
| 进程孵化（spawn EINVAL/EFTYPE） | 8–16 | 9 |
| 未定性 | 6 | 1（**仍挂**） |
| 新增：外部 zip 依赖 | 26 | 1 |
| 「端口占用」已证实 | — | **0** |
| 「worktree `.git` 形态」已证实 | — | **0** |

## 2. 分批修证计划（已执行）

- **Batch A（#597 / main `751347ce…`）**：#1–5, #7–18, #24–25, #27–28, #26（skipIf no zip）；预览单测绕开 npm.cmd → 转绿约 22 例，新增 0，仍失败 4（#6 + #19–#21）
- **Batch B（#598 / main `63bc7b8c…`）**：#19–#21 `src/lib/migration.ts` fsync EPERM（Tina t1627u 授权仅该文件）→ migration-v113 **13/13**；仍失败仅 #6
- **#6**：本卡不处理、未定性挂账；深挖可能碰 readonly `orchestrator.ts`，需另行报审
- **产品挂账（测试侧已处置）**：npm.cmd #8–#11；无系统 zip #26；探测硬编码 `/tmp`（#28 产品面）
- **#24**：win32 400ms 阈值链 **TASK-CI.2**

## 3. 修证记录（定稿）

### Batch A（writable 内 · 测试修证 · #597）

| 改动文件 | 覆盖用例 | 修的是 | 负向/回归 |
| --- | --- | --- | --- |
| `tests/daemon/deps-reuse.test.ts` | #1 | 测试：`requireWriteProtectionProof:false`；junction 断言放宽 | 缺 node_modules 仍失败路径保留 |
| `tests/daemon/diff-files.test.ts` | #2 | 测试：symlinkTarget 规范化 `/` | 其它 diff 断言未放宽 |
| `tests/daemon/merger.test.ts` | #3,#4 | 测试：读盘内容 EOL 规范化 | 冲突语义断言未改 |
| `tests/daemon/worktree-manager.test.ts` | #5 | 测试：`path.normalize` 比路径 | list 长度等断言保留 |
| `tests/integration/ipc-stream.test.ts` | #7 | 测试：win32 跳过 POSIX 0600 | 非 win 仍断言 0600 |
| `tests/unit/app-preview-runner.test.ts` | #8–11 | 测试：`command=node server.cjs` 绕开 npm.cmd | 无脚本错误用例保留；**产品 npm.cmd 仍挂** |
| `tests/unit/cli-host-claude-code.test.ts` | #12–17 | 测试：execPath+脚本；0700 win32 条件；SIGINT 阶梯 win32 skip | AbortSignal/脱敏仍跑 |
| `tests/unit/git-cwd-isolation.test.ts` | #18 | 测试：平台存在的盘符根作 outsider | 其它拒绝理由保留 |
| `tests/unit/pre-merge-fingerprint-fallback.test.ts` | #24 | 测试：win32 阈值 400ms（Q2） | macOS/Linux 仍 80ms |
| `tests/unit/protection-silent-contract.test.ts` | #25 | 测试：EOL 规范化 | 撤销语义保留 |
| `tests/unit/task-h8-records-export-cleanup.test.ts` | #26 | 测试：无 zip skip + 无 zip 时 ok:false 负向 | **产品仍依赖系统 zip** |
| `tests/unit/worker-adapter.test.ts` | #27 | 测试：期望 `path.resolve` 结果 | 相对路径拒绝保留 |
| `tests/unit/worker-self-serve-verify.test.ts` | #28 | 测试：escape 目标 mkdir 后写入 | 围栏 fail 断言保留 |

### Batch B（`src/lib/migration.ts` · Tina t1627u 授权 · #598）

- 改动：备份文件 `fsyncSync` 捕获 `EPERM`/`ENOTSUP`/`EINVAL` 后继续；其它错误仍抛出
- 测试：`tests/unit/migration-v113.test.ts` 新增 EPERM 回归 + EIO 负向（不得削弱 macOS/Ubuntu 原断言）
- 卡面 yaml `writable_paths` 增补 `src/lib/migration.ts`
- 产品改动范围：仅 `src/lib/migration.ts` + 测试/文档；readonly 零 diff
- **仍挂**：#6 golden-slice；产品 npm.cmd / 无系统 zip / `/tmp` 探测硬编码；不宣称 Windows 真机验收通过

## 3.1 性能阈值挂卡

- 指纹门禁 win32 阈值放宽挂靠 **TASK-CI.2**（与 TASK-P1.39 Q2 一致：只改测试阈值、不改产品逻辑）。

## 4. DoD 对照（定稿）

| DoD | 原文要点 | 判定 |
| --- | --- | --- |
| P139-P1 | 28 例逐条归因落盘；可标未定性 | **满足**（#6 未定性；端口占用/worktree `.git` 形态证实 0） |
| P139-P2 | 按归因分批修证 | **主体满足**（Batch A/B；#6 本卡不处理转挂账） |
| P139-P3 | 每批负向与回归；不削弱 macOS/Ubuntu | **满足** |
| P139-P4 | 专项报告落盘并 ledger 登记 | **满足**（本报告定稿） |
| P139-P5 | ledger 按进度更新（**部分核销或整行核销**） | **部分核销**（#6 与产品挂账单列；不整行完全核销） |

卡面状态：DoD **不要求** 28 例全核销才可 COMPLETED（P139-P5 明文允许部分核销；P139-P1 允许未定性）。故标 **`COMPLETED`**，#6 与产品项单列挂账。

## 5. 诚实口径

- 不改 `SANDBOX_ENFORCED`/`DENY` 语义；不动适配器派工路径
- 不宣称 Windows 真机验收通过；不升格独立证据（第七次仍是 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）
- 不推翻 P-392；不宣称产品验收或端到端闭环已稳定
- ledger「Windows CI 28 例」**部分核销**（#6 未定性挂账 + 产品 npm.cmd/#26/`/tmp` 挂账）；跨平台真机验收行（Windows 真机未练到）不在本卡核销范围
