# P-443 评估报告：跨平台验收（收窄版 · macOS 真机对照 + Windows CI 定向验证 + 真机缺口挂账）

> **编号**：P-443（版本头第 **427** 条，可见编号 **`258.`**）。预占号 P-443；当场核对 official main `92bc393ed1252041ce27964aa1f5be807e89c5be`（#588 / P-441）上最新落地为第 425 条 / 可见 `256.`。并行开放 [#589](https://github.com/he18718143986-design/IDE/pull/589)（P-442）预占第 **426** 条 / 可见 **`257.`**（head `379336f0893f8257d872a76f2c2bf537eef327b3`）；本条按预占结算占用第 **427** / `258.`，后合入方 rebase 一次。**P-285 未占用、不改号**。
> **日期**：2026-12-05（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina 点名跨平台验收（收窄版，评估型，估算 M）。禁止改产品代码、禁止立施工卡、禁止宣称跨平台验收通过、禁止推翻 P-392、禁止动试玩现场与 `/Users/tina/IDE`、禁止占用 3002/3003/3005–3012、禁止改 CI、禁止重跑刷绿、禁止连接离线登记机、禁止注入密钥 / 打开出站 / 调用模型（若主路径必须则停手报审）。
> **性质**：评估型文档。只写 `docs/ledger/` 本报告与 docs 同步文件；产品代码全只读、零 diff。
> **实测所用产品 tip / official main**：`92bc393ed1252041ce27964aa1f5be807e89c5be`（docs: TASK-P1.37 完工回写 P-441 / [#588](https://github.com/he18718143986-design/IDE/pull/588)；父提交 `314a76109e5869046a640d268a3dbdcc0cf86057`）。

## 1. 来源与挂账锚点

- ledger 挂账短语「跨平台真机验收」（见 [`p1-27-recovery-boundaries.md`](./p1-27-recovery-boundaries.md) L138 维持挂账列表；P1.36 行亦写「跨平台、第二层隔离继续挂账」）。本轮将该挂账升级为独立开放项行，并改为**部分验收**描述，**不予整行核销**。
- 范围三段：(a) macOS 真机对照；(b) Windows CI 定向验证（分类，非真机）；(c) 真机缺口挂账。
- 不推翻 P-392。第七次独立证据仍是试玩合同 `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427。

## 2. 验收环境（2026-12-05 Asia/Hong_Kong）

| 项 | 事实 |
| --- | --- |
| 机器 | Tina 本机在线桌面，machineId `3188b222-8519-4d8d-bf85-1f8c0c6e9054`，ListMachines 标签 `192.168.0.105` |
| OS / 形态 | macOS ProductVersion **27.2.1**（Build 26B131）；Darwin Kernel 27.2.0；**darwin-arm64**（`uname`：`RELEASE_ARM64_T6050`）；hostname 标签同 `192.168.0.105` |
| Node | v22.23.4（`/Users/tina/.local/node/bin`） |
| Docker | Desktop **29.6.1**（本轮 e2e 未使用容器） |
| 产品 tip | official main `92bc393ed1252041ce27964aa1f5be807e89c5be`（当场核对） |
| 临时产品 worktree | `/private/tmp/ide-worktrees/p443-acceptance-20261205`（shallow clone main；用完已删） |
| 临时抛掷项目 | `/Users/tina/Downloads/stagent-p443-acceptance-20261205`（独立 git 绿场；用完已删） |
| 临时 Daemon | `npx tsx bin/stagent.ts open <proj> --port 3020 --no-browser`；监听 `127.0.0.1:3020`；node pid **26499**（launcher 26484）；启动 **2026-12-05 01:05:21–01:05:24 Asia/Hong_Kong**；停止与清理 **2026-12-05 01:07 左右 Asia/Hong_Kong** |
| 密钥 | **未**注入 `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `LLM_API_KEY`；未拷离 `.stagent/` |
| 现场持有 | 试玩 Daemon 3002/3003/3005–3012 与各试玩目录未动；3004 已停保持；`/Users/tina/IDE` 未拉取未重置 |

离线登记（**未确认、未使用、未连接**）：

| machineId | 标签 | 状态 |
| --- | --- | --- |
| `7c7c1cd9-7704-4c95-998a-edb04697ce15` | `192.168.0.100` | 已登记、不在线；OS 未知 |
| `431a268a-01db-428c-a8fd-62ce2d20a01a` | `192.168.0.100` | 已登记、不在线；OS 未知 |
| `b2de2e75-bc4f-4aa4-b507-5901af45d5ce` | `192.168.0.104` | 已登记、不在线；OS 未知（本台账不重连） |

## 3. 段 (a) macOS 真机对照

### 3.1 端到端主路径（建合同 → 派工 → …）

| 步骤 | 结果 |
| --- | --- |
| 建合同 | **跑通**：`POST /api/contracts` **201**，合同 `contract_1796404003216_2cur3`，`creation_mode=LEGACY_DIRECT`，`lifecycle_state=PENDING_APPROVAL`，`admission.decision=NEEDS_APPROVAL`（`stagent.managed-ai.v0` / `GATEWAY_ENFORCED`） |
| 确认开工 | **跑通**：首次批准 `E_WORKTREE_DIRTY`（未跟踪 `daemon-3020.log` / `unit-tests.log`）；`acknowledge_dirty=true` 后 **200**，进入 `EXECUTING` |
| 派工 | **停工报审**：`POST /api/contracts/:id/run-worker` **400**，正文 `OPENAI_API_KEY is not configured; set it via the console settings or the Daemon environment.`（未注入密钥、未打开出站、未调用模型）。属指令停工点「需要调用模型或注入密钥」 |
| 合入 / MERGED / archive_ok 透传 / 控制台交付说明可见 | **未练到**（派工停工，后续步骤未执行） |

诚实结论：本轮在无额度授权下**不能**完成「派工 → 合入 → MERGED → archive_ok → 中栏交付说明」全链；**不**把停工前的建合同/批准写成端到端闭环。若需继续，须 Tina 另行授权额度/密钥注入路径。

### 3.2 同机全量单测

- 命令：`npm test -- --reporter=verbose`（产品 tip `92bc393e`，目录 `/private/tmp/ide-worktrees/p443-acceptance-20261205`）
- 结果：**Test Files** 1 failed / 409 passed / 3 skipped（413）；**Tests** **1 failed** / 3842 passed / 25 skipped（3868）；Duration ~58.5s；Start 2026-12-05 01:05:35 Asia/Hong_Kong
- 唯一失败：`tests/daemon/chaos-crash-recovery.test.ts` › `Chaos 1 / 中途拔线党：崩溃恢复与锁清理` › `锁清理保守性：持有者存活的锁文件不会被误删，持有者死后才回收`（`cleanupStaleGitLocks` 在持有者死后未把 `liveLock` 列入 `removed`；推断为锁回收/计时或进程探测类抖动，**未**列入下方 Windows CI 28 例）

对照 Windows CI 存量失败：见 §4——**28 例在本 macOS 真机全量中均未复现**；Mac 独有 1 例为 chaos 锁清理，标为真机环境/抖动，不并入 Windows 分类表冒充同源。

## 4. 段 (b) Windows CI 定向验证（CI 环境，非真机）

- 来源：official main `92bc393e` 最近 push CI run [`47372748974`](https://github.com/he18718143986-design/IDE/actions/runs/47372748974)（#588 合入后）
- Windows Unit job：**`145179812425`**（`Unit tests (windows-latest)`，conclusion **failure**，2026-12-04T16:09:31Z–16:17:18Z）
- 汇总：Failed Tests **28**（指令口述「26 例」与本 job **不一致**；本台账以该 job 实数为准：**28**）。Test Files 16 failed / 394 passed / 3 skipped（413）
- **明确**：**CI 环境，非真机**；不做 workflow 改动；不重跑刷绿；不可拿本分类冒充 Windows 真机验收

| # | 文件 › 用例全名 | 分类 | 根因推断（只读） |
| --- | --- | --- | --- |
| 1 | `tests/daemon/deps-reuse.test.ts` › Task 1.2: Dependency Reuse and Cache Isolation › should mount host node_modules into worktree via zero-copy symlink in under 500ms | 文件锁 / 未定性（偏 Windows junction/symlink） | `result.success===false`；零拷贝软链在 Windows CI 失败 |
| 2 | `tests/daemon/diff-files.test.ts` › TASK-C.5 文件级 Diff 数据（真实 git） › 符号链接只给目标不读内容；未跟踪文件（AI 中途新建）也出现 | 路径分隔 | `symlinkTarget` 得 `src\a.ts`，期望 `src/a.ts` |
| 3 | `tests/daemon/merger.test.ts` › M8 / TASK-D.2 Squash-Merge 与 Git Trailer › 冲突后用 reset --merge 清场：部分冲突时保留用户版本且无冲突标记 | git 行为（行尾 CRLF） | 内容 `\r\n` vs 期望 `\n` |
| 4 | `tests/daemon/merger.test.ts` › M8 / TASK-D.2 Squash-Merge 与 Git Trailer › AI 改动全部被用户版本覆盖：不报错、不提交，白话告知以用户为准 | git 行为（行尾 CRLF） | 同上 |
| 5 | `tests/daemon/worktree-manager.test.ts` › Task 1.2: Git Worktree Manager Lifecycle › should list active worktrees accurately | 路径分隔 | 列表路径正斜杠 vs 期望反斜杠 |
| 6 | `tests/e2e/golden-slice.test.ts` › TASK-L.6 黄金切片 E2E（一句需求 → 合入） › 一句需求 → 方案 → 确认开工 → 红绿施工 → 真预览 → 合入 | 未定性（状态停留 EXECUTING） | 期望 `AUDITED`，得 `EXECUTING` |
| 7 | `tests/integration/ipc-stream.test.ts` › M4 / TASK-D.1 Local IPC / WebSocket 通信桥 › session-token 落盘为 0600，PID 文件仅存元数据 | 文件锁 / 权限位（Windows 无 POSIX 0600） | mode `438`（0666）vs 期望 `384`（0600） |
| 8 | `tests/unit/app-preview-runner.test.ts` › … › 启动后 waitReady 成功，GET 得到 200；端口落在 4200～4210 | 未定性（spawn EINVAL） | `spawnManaged` → `spawn EINVAL` |
| 9 | 同上 › 不监听端口时 timeoutMs:3000 失败且含 stderr 尾部 | 未定性（spawn EINVAL） | 同上 |
| 10 | 同上 › 不监听时外来 HTTP 监听不得判为 ready | 未定性（spawn EINVAL） | 同上 |
| 11 | 同上 › stopAppPreview 后端口可再次绑定 | 未定性（spawn EINVAL） | 同上 |
| 12 | `tests/unit/cli-host-claude-code.test.ts` › TASK-W.5a … › 适配器跑通假 CLI：session / tool_call / tool_result / delta | 路径分隔 / 进程孵化 | `spawn EFTYPE`（脚本后缀/关联） |
| 13 | 同上 › 打断：听 SIGINT 的 CLI 在 SIGINT 阶段停 | 路径分隔 / 进程孵化 | `spawn EFTYPE` |
| 14 | 同上 › 打断：不理 SIGINT 的 CLI 被升级到 SIGTERM，总耗时 <2s | 路径分隔 / 进程孵化 | `spawn EFTYPE` |
| 15 | 同上 › 通过 AbortSignal 打断适配器：2s 内迭代结束 | 路径分隔 / 进程孵化 | `spawn EFTYPE` |
| 16 | 同上 › CLI 失败时错误信息里的 Key 被抹掉 | 路径分隔 / 进程孵化 | 期望 `[REDACTED]`，实得 `spawn EFTYPE` |
| 17 | 同上 › 配置目录：注入 CLAUDE_CONFIG_DIR，目录自动创建且权限 0700；deny 禁读该目录 | 文件锁 / 权限位 | mode `438` vs 期望 `448`（0700） |
| 18 | `tests/unit/git-cwd-isolation.test.ts` › assertIsolatedGitCwd：拒绝一切可疑 cwd › 系统其它目录（非临时、非仓库）→ 抛错 | 路径分隔 / 未定性 | 期望 `OUTSIDE_ISOLATED_ROOTS`，得 `NOT_A_DIRECTORY`（Windows 盘符根） |
| 19 | `tests/unit/migration-v113.test.ts` › 文件级迁移… › apply 时写入 .stagent/migrations/<timestamp>/ 备份，原文件被升级 | 文件锁 | `EPERM: fsync` |
| 20 | 同上 › 幂等：已是 1.2.0 的文件返回 null 且不产生备份 | 文件锁 | `EPERM: fsync` |
| 21 | 同上 › 目录批量迁移只处理需要迁移的文件 | 文件锁 | `EPERM: fsync` |
| 22 | `tests/unit/multi-worktree-cross-talk.test.ts` › TASK-B.2 … › 解除 task-A 不干扰 task-B 的监听 | 计时抖动 / 未定性 | 期望 `STALE`，得 `PASSED` |
| 23 | 同上 › 收紧点 1：同一 contractId 重复武装… | 计时抖动 / 未定性 | 同上 |
| 24 | `tests/unit/pre-merge-fingerprint-fallback.test.ts` › … › 性能门禁③：合并前全量指纹复核耗时中位数 ≤ 80ms… | 计时抖动 | 中位数 ~258ms > 80ms |
| 25 | `tests/unit/protection-silent-contract.test.ts` › TASK-P.1 … › 撤销整轮：恢复已跟踪文件（含用户手改），删除本轮新建文件 | git 行为（行尾 CRLF） | `\r\n` vs `\n` |
| 26 | `tests/unit/task-h8-records-export-cleanup.test.ts` › TASK-H.8 … › 导出 zip 可解开且抽样无未脱敏密钥样式字段 | 未定性 | `expected false to be true`（zip/解包或抽样断言） |
| 27 | `tests/unit/worker-adapter.test.ts` › C. Worktree 边界… › 未提供宿主根时只要求绝对路径（单元/离线场景） | 路径分隔 | 得 `D:\tmp\...`，期望 `/tmp/...` |
| 28 | `tests/unit/worker-self-serve-verify.test.ts` › W.7 … › 容器内写到宿主 /tmp 可见 → 文件围栏判 fail | 路径分隔 / 未定性 | `ENOENT` 打开 `D:\tmp\stagent-probe-….escape` |

**macOS 真机对照小结**：上表 28 例 → 本机 **0 复现**（Windows-only / CI-only）；Mac 另有 chaos 锁清理 1 例失败（非上表）。

## 5. 段 (c) 真机缺口挂账

- Windows 真机验收：**未练到（无 Windows 真机）**。三台离线登记 OS 未知，本轮 **未确认、未使用、未连接**。
- ledger「跨平台真机验收」更新为：**部分验收：macOS 真机对照 + Windows CI 分类；Windows 真机未练到**（见开放项新行）。**不整行核销**。

## 6. 缺口清单

1. 无额度/密钥授权下，官方 `managed-ai` 派工无法越过 `OPENAI_API_KEY` 门禁 → 本轮 e2e 在派工停工，MERGED / archive_ok / 中栏交付说明未练到。
2. Windows 真机缺失；CI 28 例分类不能代替真机。
3. Windows CI 路径分隔 / CRLF / POSIX 权限 / spawn EFTYPE|EINVAL / fsync EPERM / 计时门禁等存量失败仍在。
4. macOS 真机 chaos 锁清理 1 例失败，需另观察是否抖动。
5. 离线三机 OS 未确认。

## 7. 修证建议（只建议，不立卡）

1. 单测与断言统一路径为 POSIX 风格或 `path.normalize` 比较；CRLF 场景用忽略行尾比较。
2. Windows 上权限位 0600/0700 断言改为「在 POSIX 上严格、在 win32 上跳过或只断言可读」。
3. `cli-host` / `app-preview-runner` 的 spawn 在 Windows CI 上对脚本扩展名与 `shell` 策略做平台分支（既有 J.43 路径分隔修证之外的残余）。
4. migration `fsync` 在 Windows CI 的 EPERM：评估临时目录属性或降级 fsync。
5. 性能门禁③在 Windows CI 放宽或按平台分阈值。
6. 跨平台真机：待有 Windows 真机在线后再跑与本 macOS 对称的对照；本行不立施工卡。

## 8. CI 补记（#588 macOS runner）

指令要求写入：「#588 回写 PR 自身 macOS 三项第一轮排队约 15 分钟无 runner 被取消，rerun-failed-jobs 第 2 次尝试转绿」。

- 当场核对开放 [#589](https://github.com/he18718143986-design/IDE/pull/589)（P-442）docs：**尚未**写入该句。
- **由本台账 PR（P-443）写入** changelog；报告注明，避免与 #589 重复。

## 9. 口径（维持）

- 不宣称跨平台验收通过；不宣称产品验收或端到端闭环已稳定；不推翻 P-392。
- 合同 `MERGED`、端到端闭环口径仍为**第七次独立证据**（上引）；第六次仍是 P-427。
- P0/P1 收敛口径维持；CI.2 继续 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工对象；#344 不动；SDK 剩余面挂账未动。
- 不正式关闭 P-441 / P-406 / P-416 / TASK-P1.28 / TASK-P1.32 / P-427 台账；不开工 TASK-P1.38；不碰 #589 施工面。

## 10. 拆除

- 临时 Daemon 3020 / pid 26499 已停；3020 已释放。
- 临时目录与 worktree 已删。
- 试玩持有端口与目录核对仍在；未触碰 `/Users/tina/IDE`；未拷离密钥。
