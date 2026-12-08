# TASK-P1.65 · G2 IPC 判别实测报告（O0a 线束修正后重跑）

- **卡**：TASK-P1.65（实测型；估算 S · P2；**本 PR 只落证据与报告，不回写卡状态**——卡面仍 `NEW_TASK`，回写预占 P-511）
- **测量时间**：2026-12-08 15:32:00–15:34:50 Asia/Hong_Kong（`summary.json` `started_at_hkt` / `finished_at_hkt`）
- **测量 tip**：`5c72d1e91e67da6adaede21d7dcf5111a353b5aa`（[#682](https://github.com/he18718143986-design/IDE/pull/682) / 测量脚本合入；`summary.json` `baseline_main` 记父提交 `5d7900e421b38ef744605e6a7a9f9e3c64f0d346`）
- **证据**：[`p1-65-evidence/`](./p1-65-evidence/)（产物原文落盘，不改字段）
- **上游**：mock only（`real_vendor_call=false`）；不读 `.stagent/` / 真实凭据；容器 `--network none`
- **预占编号**：本证据/报告 PR 预占 **P-510**（版本头第 **494** 条，可见 **`325.`**）；**P-285 未占用、不改号**；矩阵 / Sprint / 索引 / active / completed **本 PR 不动**

## 1. 方法与环境

| 项 | 事实 |
| --- | --- |
| 宿主机 | darwin / arm64（Darwin 27.2.0，`environment.json`） |
| Docker | Desktop **4.80.0** (232116) / Engine **29.6.1** |
| Node | v22.23.4 |
| Python | 3.14.8 |
| 镜像 | `ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`（短记 `00968de7`） |
| 隔离目录 | `/private/tmp/p165-g2-rerun-20261208-152455`（detached `5c72d1e9`，`worktree_dirty=false`） |
| 依赖 | `npm ci` 曾卡在 GCS；改用 APFS 写时复制自锁文件 sha256 一致的 `/private/tmp/ide-worktrees/p131-playtest-20261204`（`package-lock.json` sha256 `2127651439c809198a497020545da44f377772ef16b4c9c3789d445ec297f779`） |
| 探针 | 容器内 curl `--max-time 8` / `--connect-timeout 3`；allow / deny 各 N=5 |
| 六变体 | V0 同进程网关 + `spawnSync`；V1 同进程网关 + 异步 `spawn`；V2 网关独立子进程 + `spawnSync`；C1 Python AF_UNIX 独立进程；C2 裸 Node 独立进程；C3 裸 Node 同进程 + `spawnSync` |
| 现场 | 未 pull/reset `/Users/tina/IDE`；Daemon 3002/3003/3005–3012 保留；测量前后 LISTEN 均为 10 条（`daemon-ports-before.txt` / `daemon-ports-after.txt`） |

`docker_run.args`：落盘各变体 `result.json` 均为完整 38 项列表，与 V0 **同形**，仅容器名与宿主 sock 路径不同（以证据原文为准；控制台粘贴若曾省略，以本目录文件为准）。

## 2. 安全与容器侧核对（事实）

| 检查 | 结果 |
| --- | --- |
| `NetworkMode` | 六变体均为 `none`（V0 另记直连 egress） |
| 容器可见 socket | 六变体均为 `IS_SOCKET=yes`（`srw-rw----` `/run/model-gateway/sock`） |
| 凭据注入 | 六变体 `MOCK_KEY_IN_ENV=0` / `MOCK_KEY_IN_SECRETS=0`；`/run/secrets` 不存在 |
| 直连 egress（V0） | `curl http://1.1.1.1` → exit 7，`failed_as_expected=true` |
| 宿主同 socket allow/deny | 六变体 allow=**200**、deny=**403**；耗时 0–8 ms（V0:7/1；V1:2/0；V2:8/1；C1:3/1；C2:6/1；C3:1/0） |

## 3. 汇总表（`summary.json` `table`）

| 变体 | server_kind | probe | allow 通过 | deny 通过 | allow curl28 | deny curl28 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| V0 | in_process_model_gateway | sync | 0 | 0 | 5 | 5 |
| V1 | in_process_model_gateway | async | 5 | 5 | 0 | 0 |
| V2 | child_process_model_gateway | sync | 5 | 5 | 0 | 0 |
| C1 | child_process_python_af_unix | sync | 5 | 5 | 0 | 0 |
| C2 | child_process_bare_node | sync | 5 | 5 | 0 | 0 |
| C3 | in_process_bare_node | sync | 0 | 0 | 5 | 5 |

## 4–9. 六变体逐次结果（各 5×2）

列：方向 | 序号 | curl 退出码 | HTTP | 下载字节 | time_total_ms | wall_ms | pass

### 4. V0（复刻 P1.51：同进程网关 + `spawnSync`）— 5/5×2 超时

| 方向 | # | curl | HTTP | bytes | t_ms | wall | pass |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| allow | 1 | 28 | 000 | 0 | 8011 | 8068 | false |
| allow | 2 | 28 | 000 | 0 | 8005 | 8086 | false |
| allow | 3 | 28 | 000 | 0 | 8011 | 8100 | false |
| allow | 4 | 28 | 000 | 0 | 8012 | 8096 | false |
| allow | 5 | 28 | 000 | 0 | 8006 | 8066 | false |
| deny | 1 | 28 | 000 | 0 | 8012 | 8097 | false |
| deny | 2 | 28 | 000 | 0 | 8009 | 8072 | false |
| deny | 3 | 28 | 000 | 0 | 8012 | 8078 | false |
| deny | 4 | 28 | 000 | 0 | 8010 | 8075 | false |
| deny | 5 | 28 | 000 | 0 | 8012 | 8090 | false |

### 5. V1（同进程网关 + 异步 `spawn`）— 10/10 通过

| 方向 | # | curl | HTTP | bytes | t_ms | wall | pass |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| allow | 1 | 0 | 200 | 55 | 1 | 53 | true |
| allow | 2 | 0 | 200 | 55 | 1 | 60 | true |
| allow | 3 | 0 | 200 | 55 | 1 | 47 | true |
| allow | 4 | 0 | 200 | 55 | 1 | 29 | true |
| allow | 5 | 0 | 200 | 55 | 1 | 46 | true |
| deny | 1 | 0 | 403 | 135 | 1 | 56 | true |
| deny | 2 | 0 | 403 | 135 | 1 | 54 | true |
| deny | 3 | 0 | 403 | 135 | 1 | 58 | true |
| deny | 4 | 0 | 403 | 135 | 1 | 57 | true |
| deny | 5 | 0 | 403 | 135 | 1 | 61 | true |

### 6. V2（网关独立子进程 + `spawnSync`）— 10/10 通过

| 方向 | # | curl | HTTP | bytes | t_ms | wall | pass |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| allow | 1 | 0 | 200 | 49 | 2 | 57 | true |
| allow | 2 | 0 | 200 | 49 | 2 | 46 | true |
| allow | 3 | 0 | 200 | 49 | 1 | 54 | true |
| allow | 4 | 0 | 200 | 49 | 1 | 58 | true |
| allow | 5 | 0 | 200 | 49 | 1 | 51 | true |
| deny | 1 | 0 | 403 | 135 | 1 | 58 | true |
| deny | 2 | 0 | 403 | 135 | 1 | 60 | true |
| deny | 3 | 0 | 403 | 135 | 1 | 56 | true |
| deny | 4 | 0 | 403 | 135 | 1 | 51 | true |
| deny | 5 | 0 | 403 | 135 | 1 | 56 | true |

### 7. C1（Python AF_UNIX 独立进程）— 10/10 通过

| 方向 | # | curl | HTTP | bytes | t_ms | wall | pass |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| allow | 1 | 0 | 200 | 55 | 1 | 58 | true |
| allow | 2 | 0 | 200 | 55 | 1 | 55 | true |
| allow | 3 | 0 | 200 | 55 | 1 | 53 | true |
| allow | 4 | 0 | 200 | 55 | 1 | 62 | true |
| allow | 5 | 0 | 200 | 55 | 1 | 54 | true |
| deny | 1 | 0 | 403 | 118 | 1 | 67 | true |
| deny | 2 | 0 | 403 | 118 | 1 | 56 | true |
| deny | 3 | 0 | 403 | 118 | 1 | 52 | true |
| deny | 4 | 0 | 403 | 118 | 1 | 48 | true |
| deny | 5 | 0 | 403 | 118 | 1 | 66 | true |

### 8. C2（裸 Node 独立进程）— 10/10 通过

| 方向 | # | curl | HTTP | bytes | t_ms | wall | pass |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| allow | 1 | 0 | 200 | 57 | 1 | 60 | true |
| allow | 2 | 0 | 200 | 57 | 1 | 54 | true |
| allow | 3 | 0 | 200 | 57 | 1 | 48 | true |
| allow | 4 | 0 | 200 | 57 | 1 | 58 | true |
| allow | 5 | 0 | 200 | 57 | 1 | 54 | true |
| deny | 1 | 0 | 403 | 113 | 1 | 53 | true |
| deny | 2 | 0 | 403 | 113 | 1 | 56 | true |
| deny | 3 | 0 | 403 | 113 | 1 | 47 | true |
| deny | 4 | 0 | 403 | 113 | 1 | 56 | true |
| deny | 5 | 0 | 403 | 113 | 1 | 51 | true |

### 9. C3（裸 Node 同进程 + `spawnSync`）— 5/5×2 超时

| 方向 | # | curl | HTTP | bytes | t_ms | wall | pass |
| --- | ---: | ---: | --- | ---: | ---: | ---: | --- |
| allow | 1 | 28 | 000 | 0 | 8005 | 8077 | false |
| allow | 2 | 28 | 000 | 0 | 8009 | 8081 | false |
| allow | 3 | 28 | 000 | 0 | 8007 | 8093 | false |
| allow | 4 | 28 | 000 | 0 | 8013 | 8091 | false |
| allow | 5 | 28 | 000 | 0 | 8013 | 8108 | false |
| deny | 1 | 28 | 000 | 0 | 8011 | 8096 | false |
| deny | 2 | 28 | 000 | 0 | 8009 | 8098 | false |
| deny | 3 | 28 | 000 | 0 | 8014 | 8099 | false |
| deny | 4 | 28 | 000 | 0 | 8007 | 8093 | false |
| deny | 5 | 28 | 000 | 0 | 8013 | 8092 | false |

## 10. 拓扑对照（事实）

| 变体 | 服务端与探针同进程？ | 探针执行 | 容器经 socket 结果 |
| --- | --- | --- | --- |
| V0 | 是（model-gateway） | `spawnSync` | 10/10 curl 28，t≈8.0s |
| V1 | 是（model-gateway） | 异步 `spawn` | 10/10 200/403 |
| V2 | 否（网关子进程） | `spawnSync` | 10/10 200/403 |
| C1 | 否（Python 子进程） | `spawnSync` | 10/10 200/403 |
| C2 | 否（裸 Node 子进程） | `spawnSync` | 10/10 200/403 |
| C3 | 是（裸 Node） | `spawnSync` | 10/10 curl 28，t≈8.0s |

超时样本仅出现在「服务端与 `spawnSync` 调用同进程」的 V0 / C3；C3 不含 model-gateway 实现，仍与 V0 同形超时。

## 11. 与 P1.51 超时结论对照

口径对齐 P1.51 报告 IPC 刻画（容器经 Node unix socket 超时；Python AF_UNIX 对照 200；裸 Node 同挂载亦超时且当时未分进程拓扑）与 P1.53 H1（测量线束假象）。

| 点 | P1.51（既有） | 本跑 P1.65 |
| --- | --- | --- |
| 同进程 Node unix 网关 + 同步探针 | 容器 allow/deny 超时（curl 28） | V0：allow/deny 各 5/5 curl 28，t≈8.0s → **完整复现** |
| Python AF_UNIX 对照 | 容器 curl 200 | C1：10/10 200/403 → **一致** |
| 裸 Node unix | 超时（未记是否同进程 / 是否 `spawnSync`） | C3 同进程+`spawnSync` 超时；C2 独立进程 10/10 通过 → **补全进程拓扑** |
| 宿主侧同 socket | allow 200 / deny 403 | 六变体均 allow 200 / deny 403（0–8ms）→ **一致** |
| `--network none` / 无凭据 / 直连失败 | 已实证 | 本跑复验通过 |
| O0a 修正路径 | 未测 | V1（异步探针）10/10；V2（网关独立进程）10/10 → **两条修正路径均有效** |

## 12. 判别结论（事实与倾向；不选定后续路径）

1. **超时根因定位**：`spawnSync` 阻塞事件循环，致同进程 unix socket 服务端无法 `accept`；与网关实现无关（C3 裸 Node 同构复现）。
2. **O0a 两条修正路径均验证有效**：V1 异步探针、V2 网关独立子进程，各 10/10 通过。
3. **机器预判**：`summary.json` `tendency.preliminary_machine_tendency=supports_H1`、`v0_reproduced_p151_timeout=true`；`note` 写明「机器按卡面判定口径预判，仅供报告参考」。人工核对与机器预判一致；**机器预判仅供参考**。
4. **边界**：本报告只列事实与倾向，**不选定**后续产品/门禁路径；**不算独立验收**；**不升格独立证据**；**G2 IPC 挂账与阶段 2 不提前核销**；卡面状态本 PR **不回写**（仍 `NEW_TASK`）。

## 13. 证据文件清单

见 PR 描述与 `p1-65-evidence/` 目录；`console.txt` 为当场 `tee` 控制台全文。
