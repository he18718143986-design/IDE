# TASK-P1.66 · G2 IPC 修复——V2 网关独立子进程宿主模块 + 测试（施工报告）

- **卡**：TASK-P1.66（施工型；估算 M · P1；卡面 `docs/specs/development-tasks-active.md` §3.4fc）
- **基线**：main `b1c4ee40993b86930ea5ebd1be708d5f1295997c`
- **来源**：P-511 / TASK-P1.65 O0a 判别实测（[报告](./p1-65-g2-ipc-o0a-rerun.md)、[证据](./p1-65-evidence/)）——超时根因为 `spawnSync` 阻塞事件循环，同进程 unix socket 无法 accept；V0/C3 复现超时，V1/V2/C1/C2 各 10/10。Tina 拍板选 **V2 网关独立子进程**（V1 弃选）
- **上游**：测试全部 mock（子进程内 loopback mock 上游）；不读 `.stagent/` / 真实凭据；无供应商调用、无容器出站
- **本 PR 不回写卡状态**：完工回写另出 docs PR（预占 P-513）

> **口径**：本卡只交付宿主模块与测试，**未接线**（`server.ts` / `contract-routes.ts` / 编排代码零改动，合入后 Daemon 运行时行为零变化）。**本卡合入不算修复生效、不算独立验收、不升格独立证据；G2 IPC 挂账与阶段 2 不核销**——须待接线卡落地并经 Docker 复测后才评估。

## 1. 改动文件与 writable / readonly 核对

| 文件                                                  | 状态 |   行数 | writable           |
| ----------------------------------------------------- | ---- | -----: | ------------------ |
| `daemon/worker/cli-host/model-gateway-child-host.ts`  | 新增 |   +511 | 是（宿主模块）     |
| `daemon/worker/cli-host/model-gateway-child-entry.ts` | 新增 |   +185 | 是（可选第二文件） |
| `tests/unit/p1-66-model-gateway-child-host.test.ts`   | 新增 |   +266 | 是（新测试）       |
| `docs/ledger/p1-66-g2-ipc-gateway-child-host.md`      | 新增 | 本文件 | 是（专项报告）     |

readonly 面（`server.ts`、`contract-routes.ts`、`daemon/pipeline/**`、`model-gateway-proxy.ts`、`docker-container-host.ts`、`baseline-gates.ts`、`evidence.schema.ts`、既有 `tests/**`、P1.49–P1.65 台账与证据、`scripts/manual/p165-g2-ipc-o0a-controls/**`）**零 diff**。两份新源码在仓库内**未被任何既有代码 import**（未接线）。

## 2. 两文件拆分理由

子进程需要一个**独立执行入口**：入口文件顶层即执行 `main()`（读 stdin、起网关、注册信号），若与宿主类放同一文件，任何 import 宿主类的代码（含测试、未来的 Daemon 接线）都会触发入口副作用。拆分后宿主模块是纯库（无顶层副作用），入口只由子进程执行。两文件为卡面上限。

## 3. 实现要点与关键行号

### 3.1 宿主模块 `model-gateway-child-host.ts`

| 要点                                                                                                                            | 行号      |
| ------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 握手行标签 `READY` / `SNAPSHOT` / `ERROR`                                                                                       | L28–32    |
| 错误码 `E_MODEL_GATEWAY_CHILD_{START_TIMEOUT,START_FAILED,EXITED,HEALTH_FAILED,STATE}`                                          | L34–41    |
| stdin 配置类型 `ModelGatewayChildConfig`（唯一含密钥通道）                                                                      | L48       |
| `parseModelGatewayChildConfig`（入口用，校验失败不回显配置值）                                                                  | L73       |
| `minimalChildEnv`：子进程 env 只保留 PATH/SystemRoot/TEMP/TMP/TMPDIR 等系统键                                                   | L168      |
| `probeModelGatewaySocket`：socket 连接探测                                                                                      | L196      |
| 类 `ModelGatewayChildHost`                                                                                                      | L222      |
| `describeSpawn`：`node --import <tsx loader> <entry>`（直连 Node，不经 tsx cli 包装层，避免 SIGKILL 漏杀孙进程）；argv 不含密钥 | L265      |
| `start()`：异步 `spawn` → stdin 写一行 JSON 配置（L390）→ 等 `READY` → socket 探测（L409）                                      | L311      |
| 子进程异常退出：状态置 `exited`、回调 `onExit`、清理 socket                                                                     | L338 附近 |
| `healthCheck()`                                                                                                                 | L466      |
| `stop()`：SIGTERM（L482）→ 默认 3s 超时 SIGKILL（L491）；幂等；清理 socket 文件（L304）                                         | L472      |

### 3.2 子进程入口 `model-gateway-child-entry.ts`

| 要点                                                                 | 行号       |
| -------------------------------------------------------------------- | ---------- |
| 复用既有 `ModelGatewayProxy`（readonly，未改）                       | L19、L135  |
| 读 stdin 首行配置                                                    | L30        |
| `inline-mock` 上游（子进程内 loopback mock，不出站）                 | L48、L132  |
| `READY <json>`（pid / 地址，无凭据）                                 | L150       |
| `ERROR <json>`（只含错误码）                                         | L123、L159 |
| `SNAPSHOT <json>`（无凭据见证快照）                                  | L169       |
| SIGTERM / SIGINT 回收；stdin `end`/`close`（父进程消失）自回收防孤儿 | L177–182   |

### 3.3 握手协议形态

1. 父进程 `spawn(node, ["--import", loader, entry], { env: minimalChildEnv() })`——**argv 与 env 均无密钥**；
2. 父进程向子进程 stdin 写**一行** JSON：`{ v:1, socketPath, apiKey, allowlist, upstream, ... }`；
3. 子进程起网关成功 → stdout `READY {"pid":…,"address":"unix:…"}`；失败 → `ERROR {"code":…}` 并退出 1；
4. 父进程收到 `READY` 后再做一次 socket 连接探测，通过才算 `running`；超时未握手 → SIGKILL 回收并抛 `E_MODEL_GATEWAY_CHILD_START_TIMEOUT`；
5. 回收：父进程 SIGTERM → 子进程 stdout `SNAPSHOT {…}` 后停网关退出；3s 未退出 → SIGKILL；父进程删除残留 socket 文件。

## 4. 新增测试（7 例）

`tests/unit/p1-66-model-gateway-child-host.test.ts`（`describe("TASK-P1.66 ModelGatewayChildHost")`，L129）

| #   | 用例                                                                                                         | 覆盖点                                                                                                                                           | 全量轮耗时 |
| --- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------: |
| 1   | starts the gateway child, passes READY handshake + socket probe, and stops cleanly                           | 起停、握手、socket 可达、stop 后 socket 文件清理、stop 幂等                                                                                      |     519 ms |
| 2   | keeps allow=200 / deny=403 on the same socket while the parent is blocked in spawnSync (10/10)               | **父进程被 `spawnSync` 阻塞**期间，由被阻塞调用拉起的探针经 socket 请求：allow=200、deny=403 各 10/10；快照计数 allow=10/deny=10 且不含 mock key |    5726 ms |
| 3   | detects an unexpected child exit (external SIGKILL), cleans the socket, and stop() stays idempotent          | 异常退出感知、回收无残留                                                                                                                         |     473 ms |
| 4   | rejects start when the child reports a config error (default upstream not allowlisted) and leaves no process | `ERROR` 握手、启动失败无孤儿进程                                                                                                                 |     447 ms |
| 5   | times out a child that never handshakes, kills it, and leaves no process                                     | 握手超时 → SIGKILL 回收                                                                                                                          |    1568 ms |
| 6   | never puts the API key into argv or the child env                                                            | 密钥不进 argv / env                                                                                                                              |       1 ms |
| 7   | validates the stdin config line shape                                                                        | 配置行校验                                                                                                                                       |       8 ms |

结果：7/7 通过；施工期连跑 5 轮均 7/7。既有网关回归 `tests/daemon/p1-50-model-gateway.test.ts` 6/6 通过。`tsc --noEmit` exit 0；eslint exit 0。

## 5. 与 P1.65 V2 实测形态对照

| 维度       | P1.65 V2（`gateway-child.mts`，手工线束） | P1.66（宿主模块 + 单测）                                                                |
| ---------- | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| 网关进程   | 独立子进程，内用 `ModelGatewayProxy`      | 同（入口复用 `ModelGatewayProxy`，未改）                                                |
| 父进程阻塞 | `spawnSync`                               | `spawnSync`（用例 2）                                                                   |
| 上游       | mock                                      | 子进程内 loopback mock（`inline-mock`）                                                 |
| 判定       | allow=200 / deny=403，10/10               | allow=200 / deny=403，10/10                                                             |
| 客户端     | 容器内 curl（`--network none`）           | 宿主侧 Node 探针经同一 unix socket（**未做 Docker 复测**）                              |
| 新增能力   | —                                         | 宿主化：握手、健康检查、SIGTERM→SIGKILL 回收、异常退出感知、socket 清理、密钥只走 stdin |

差异如实记录：本卡测试不经容器，Docker 复测归接线卡。

## 6. 本地全量比对（同一沙箱，顺序跑，不并行）

| 轮                      | 窗口（UTC）       | 总数 | 通过 | 失败 | 跳过 |
| ----------------------- | ----------------- | ---: | ---: | ---: | ---: |
| 分支（main + 3 新文件） | 08:26:48–08:34:08 | 4057 | 4015 |    7 |   35 |
| 干净 main `b1c4ee40`    | 08:34:08–08:40:43 | 4050 | 4009 |    6 |   35 |

- 用例集合差：分支多出 7 例，全部为 P1.66 新测试（全过）；其余逐条一一对应。
- **两边都失败（6，环境性）**：`tests/daemon/approve-acknowledge-dirty.test.ts` › rejects approve on dirty main without acknowledgeDirty；`tests/daemon/baseline-c14.test.ts` › TASK-C.14c … inspectWorkspaceDirty 在脏仓可读；`tests/daemon/baseline-c14d.test.ts` › TASK-C.14d … 产出 dirty_exclusions 物理清单；`tests/daemon/write-protection.test.ts` › 探测能证明写保护，且不残留探针目录；`tests/unit/task-h6-dirty-guidance.test.ts` › 确认后脏路径出现在排除/禁写集合；`tests/unit/app-preview-runner.test.ts` › 不监听时外来 HTTP 监听不得判为 ready。
- **main 独有失败**：0。
- **分支独有失败（1）**：`tests/e2e/golden-slice.test.ts` › TASK-L.6 黄金切片 E2E（一句需求 → 方案 → 确认开工 → 红绿施工 → 真预览 → 合入）——`TypeError: fetch failed`，100.3 s；main 同例 passed 67.8 s。按停工点停工，推 WIP `wip/task-p1-66-gateway-child-host`（`f9d5a6ad`）报审；Tina 拍板单独重跑判定。

### 6.1 `golden-slice` 单独重跑判定（Tina 拍板方案 1）

同一沙箱，先分支 3 轮、再干净 main 3 轮，顺序跑：

| 轮     | 结束（UTC） | 结果   | 用例耗时 | 进程墙钟 |
| ------ | ----------- | ------ | -------: | -------: |
| 分支-1 | 08:47:58    | passed |   31.8 s |   39.0 s |
| 分支-2 | 08:48:39    | passed |   31.9 s |   40.9 s |
| 分支-3 | 08:49:22    | passed |   34.7 s |   43.3 s |
| main-1 | 08:50:00    | passed |   32.0 s |   38.2 s |
| main-2 | 08:50:34    | passed |   27.2 s |   33.7 s |
| main-3 | 08:51:09    | passed |   27.2 s |   35.3 s |

- **判定**：两边 3/3 通过、形态一致（无失败），单独运行耗时 27–35 s，远低于全量轮的 67.8 s / 100.3 s → 全量轮中的分支失败记为**环境性 / 偶发**（全量并发负载下真预览链路 `fetch failed`），依据为重跑实据而非推断。
- **残留检查**（重跑前 / 分支 3 轮后 / main 3 轮后各一次）：无 `model-gateway-child` 进程、无网关 socket 残留；三次快照一致。另见两个既有测试遗留的 `stagent start --repo …/stagent-ds2-api-parent-*/fresh-app` 进程，分别起于 08:31:22（分支全量轮内）与 08:36:17（main 全量轮内），**两轮各一个、对称**，与新增文件无关，如实记录、未清理。

## 7. 状态

- 卡面状态由完工回写 PR（P-513）处理；回写时把 `development-tasks-completed.md` 补入 writable（本次 Tina 拍板）。
- 接线卡另立（启停、传参、异常回收、Docker 复测）；G2 IPC 挂账与阶段 2 **不核销**。
- 不宣称修复已生效、不宣称独立验收、不升格独立证据。
