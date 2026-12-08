# TASK-P1.67 · G2 IPC 接线后 Docker 复测报告（O0a · 核销前置）

- **卡**：TASK-P1.67（施工已 `COMPLETED` · P-515；本 PR **只落证据与复测报告**，不改卡面状态）
- **复测时间**：2026-12-08 18:05:16–18:05:18 Asia/Hong_Kong（UTC `2026-12-08T10:05:16.791Z`–`10:05:18.719Z`）
- **复测 tip**：`b93d650e6f931315b781d2e21d94798d22189889`（含施工 [#689](https://github.com/he18718143986-design/IDE/pull/689) 接线落地；完工回写 [#690](https://github.com/he18718143986-design/IDE/pull/690) / P-515）
- **证据**：[`p1-67-evidence/`](./p1-67-evidence/)（产物原文落盘；`overall_ok=true`）
- **上游**：inline-mock only；不读 `.stagent/` / 真实凭据；容器 `--network none`
- **预占编号**：本证据/报告 PR 预占 **P-516**（版本头第 **500** 条，可见 **`331.`**）；**P-285 未占用、不改号**
- **口径红线**：**不宣称「G2 IPC 已核销」**——核销待 Tina 拍板后回写；**阶段 2 不核销**；不算独立验收、不升格独立证据

## 1. 方法与环境

| 项 | 事实 |
| --- | --- |
| 宿主机 | darwin / arm64（Darwin 27.2.0） |
| Docker | Desktop **4.80.0** (232116) / Engine **29.6.1**（与 P1.51 / P1.65 同环境） |
| Node | v22.23.4（复测 runner 所用） |
| 镜像 | `ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6` |
| 隔离 worktree | `/private/tmp/p167-g2-wiring-retest-20261208`（detached `b93d650e`） |
| 依赖取得 | `package-lock.json` sha256 与 P1.65 目录一致（`2127651439c809198a497020545da44f377772ef16b4c9c3789d445ec297f779`）；`node_modules` 以 APFS `cp -cR` 写时复制自 `/private/tmp/p165-g2-rerun-20261208-152455/node_modules`（未跑通 `npm ci`） |
| 网关 | Daemon `modelGatewayChild` **opt-in** 拉起（`DaemonServerOptions.modelGatewayChild`）；**非** P1.65 V2 手搓子进程 |
| 探针 | 容器内 curl `--max-time 8` / `--connect-timeout 3`；allow / deny 各 N=5；宿主侧 `spawnSync docker exec`（与 P1.65 V0/V2 探针同形） |
| 脚本 | 一次性复测脚本副本 [`p1-67-evidence/p167-wiring-docker-retest.mts.txt`](./p1-67-evidence/p167-wiring-docker-retest.mts.txt)（原路径在 worktree 外）；**未改** `scripts/manual/p165-g2-ipc-o0a-rerun.mts` |
| 已知坑 | scoped 挂载需预建宿主 worktree `.git/` **目录**（与 P1.65 相同）；缺则 `/work/.git` tmpfs 在 RO 根上 mkdir → docker exit 125（首轮失败后按此修正重跑） |
| 现场 | 未 pull/reset `/Users/tina/IDE`；Daemon 3002–3012 Listen 前后一致（含 3004）；未碰 `.stagent/` / 密钥 |

## 2. 安全与容器侧核对（事实）

| 检查 | 结果 |
| --- | --- |
| `NetworkMode` | `none` |
| 直连 egress | `curl http://1.1.1.1` → exit 7，`failed_as_expected=true` |
| 容器 argv 含 mock key | `false` |
| 宿主同 socket allow/deny | allow=**200**（6 ms）/ deny=**403**（0 ms） |
| 容器 socket 可见 | `IS_SOCKET=yes`（证据 `summary.json` / `console.log`） |

## 3. 与 P1.65 V0 对照（事实）

| 项 | P1.65 V0（同进程网关 + `spawnSync`） | 本复测（Daemon 接线子进程 + `spawnSync`） |
| --- | --- | --- |
| allow 5 次 | curl **28** / 超时 ~8 s | HTTP **200** / 1–2 ms |
| deny 5 次 | curl **28** / 超时 ~8 s | HTTP **403** / 1 ms |
| curl 28 计数 | 10/10 | **0/10** |

结论性事实：**接线后 O0a 场景下，P1.65 V0 形态的 curl 28 超时已消除**（与 P1.65 V2 独立子进程通过形态一致，但本路径经产品 Daemon 接线）。

## 4. 逐次结果（allow / deny 各 N=5）

| 方向 | # | curl exit | HTTP | bytes | time_total_ms | wall_ms | pass |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| allow | 1 | 0 | 200 | 53 | 2 | 61 | true |
| allow | 2 | 0 | 200 | 53 | 2 | 50 | true |
| allow | 3 | 0 | 200 | 53 | 1 | 54 | true |
| allow | 4 | 0 | 200 | 53 | 1 | 55 | true |
| allow | 5 | 0 | 200 | 53 | 1 | 56 | true |
| deny | 1 | 0 | 403 | 135 | 1 | 55 | true |
| deny | 2 | 0 | 403 | 135 | 1 | 61 | true |
| deny | 3 | 0 | 403 | 135 | 1 | 46 | true |
| deny | 4 | 0 | 403 | 135 | 1 | 63 | true |
| deny | 5 | 0 | 403 | 135 | 1 | 53 | true |

汇总（`summary.json` `counts`）：`allow_pass=5/5`，`deny_pass=5/5`，`allow_curl28=0`，`deny_curl28=0`，`o0a_pass=true`。

## 5. 启停与异常回收（事实）

| 项 | 事实 |
| --- | --- |
| 启 | Daemon port **5411**；`gwState=ready`；`gwPid=80242`（≠ Daemon pid） |
| 停 | `child_dead=true`；socket 文件已清理；`gateway_state=null` |
| fail-closed | 对子进程 SIGKILL 后 `fault.unexpected=true`（`E_MODEL_GATEWAY_CHILD_EXITED`）；`assertModelGatewayChildReady` / `getModelGatewayChildSocketPath` 抛 **`E_MODEL_GATEWAY_CHILD_UNAVAILABLE`**；**非静默降级**（`fail_closed.pass=true`） |

## 6. 残留检查（事实）

| 项 | 事实 |
| --- | --- |
| 3002–3012 Listen | 前后一致（`residue-*.json`；`ports_unchanged=true`） |
| 网关子进程 | 复测后无 `model-gateway-child-entry` 残留 |
| 复测容器 | 无 `stagent-sbx-p167` 残留 |
| socket | stop 后宿主 socket 不存在 |

## 7. G2 IPC 挂账核销评估（只列事实与倾向，不拍板）

**事实**：

1. P1.65 已定位超时根因为同进程 `spawnSync` 阻塞事件循环；V2 独立子进程 10/10 通过。
2. P1.66 交付宿主模块；P1.67 将宿主 **opt-in 接入** `server.ts`（启停 / stdin / fail-closed）。
3. 本复测在含 #689 的 tip 上，经 Daemon 接线路径重跑 O0a：`overall_ok=true`，curl 28=0，allow/deny 全过；fail-closed 与启停回收通过；现场端口未扰动。

**倾向（供拍板，非结论）**：

- **倾向 A（核销 G2 IPC 挂账行内「IPC 超时」缺陷短语）**：复测已证明接线路径下 O0a 超时消除，且 fail-closed / 启停回收符合卡面默认；可在 Tina 授权后于 ledger L173 行首改记「G2 IPC（O0a 超时）经接线+复测核销」，并保留阶段 2 / 其他并列挂账。
- **倾向 B（继续挂账）**：若要求更严（例如 Linux 原生 Docker、真供应商、或非 opt-in 默认启网关），则本复测不足，继续挂账。

**本报告不选定 A/B；不宣称已核销；阶段 2 明确不核销。**

## 8. 明确不宣称

- 不宣称独立验收 / 不升格独立证据 / 不推翻 P-392
- 不宣称 MODEL_GATEWAY「完全建立」或阶段 2 核销
- 不宣称默认 Daemon（未传 `modelGatewayChild`）已自动起网关
- 无真实凭据值或名称入本报告与证据
