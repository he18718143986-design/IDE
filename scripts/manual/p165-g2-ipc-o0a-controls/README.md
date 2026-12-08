# TASK-P1.65 · G2 IPC O0a 判别重跑——一键运行说明

> **【未实测】** 本目录与 `scripts/manual/p165-g2-ipc-o0a-rerun.mts` 都还没在任何真实 Docker 环境里跑过（编写时所在沙箱没有 docker）。只用一个**模拟 docker 外壳**在无 Docker 沙箱里跑通过脚本逻辑（起停服务、解析结果、写文件），那次运行**不算实测、不进证据**。首次真机运行可能需要修；**报错请原样交回**，修好脚本后再跑。

## 1. 测什么

拓扑与 P1.51 相同：agent 容器经产品 `DockerContainerHost.buildArgs(networkPolicy:"DENY")` 起（`--network none`），宿主 unix socket bind mount 到容器 `/run/model-gateway/sock`，上游一律 mock。**只改测量线束**，用来判别 P1.51 的 curl 28 超时属于 H1「线束假象」（网关和 `spawnSync docker exec` 在同一进程，事件循环被阻塞），还是平台侧 IPC 问题。

| 编号 | 服务端                                                                           | 容器探针执行方式         | 说明                |
| ---- | -------------------------------------------------------------------------------- | ------------------------ | ------------------- |
| V0   | `ModelGatewayProxy` 同进程                                                       | `spawnSync docker exec`  | 复刻 P1.51          |
| V1   | `ModelGatewayProxy` 同进程                                                       | 异步 `spawn docker exec` | O0a-α               |
| V2   | `ModelGatewayProxy` 独立 Node 子进程（`gateway-child.mts`，mock 上游也在子进程） | `spawnSync`              | O0a-β               |
| C1   | Python AF_UNIX（`py_unix_server.py`）独立进程                                    | `spawnSync`              | 对照                |
| C2   | 裸 Node `listen(unix)`（`bare-node-unix-server.mjs`）独立进程                    | `spawnSync`              | 对照                |
| C3   | 裸 Node `listen(unix)` 同进程                                                    | `spawnSync`              | 解释 P1.51 control2 |

每个编号各起一个容器，allow（`api.openai.com` → 期望 200 mock）和 deny（`evil.example.com` → 期望 403 `E_MODEL_GATEWAY_TARGET_DENIED`）各 **N=5** 次，curl `--connect-timeout 3 --max-time 8`（与 P1.51 相同）。另外每个编号都先用宿主侧异步客户端访问同一 socket（allow/deny），确认服务端本身正常。

## 2. 安全边界（写死在脚本里）

- 上游一律 mock，**不真调供应商**；Key 只用 mock 常量 `sk-p165-host-only-mock-…`。
- 脚本**不读** `.stagent/`、`.tmp/`、任何 `*.env` 或凭据环境变量；子进程只拿 `PATH/HOME/TMPDIR/LANG`，docker 客户端另加 `DOCKER_*` 连接变量（与产品 `DOCKER_CLIENT_ENV` 同口径）。
- agent 容器网络由产品 `buildArgs` 决定（DENY → `--network none`），脚本**不给容器开放出站**。宿主拉镜像需要的网络只用于镜像。
- 不启 / 不停现场 Daemon，不占用 3002–3012（只用 `lsof` 读前后 Listen 列表做对照）；不动 `/Users/tina/IDE` 和试玩目录。
- 产品代码、P1.50/P1.51 脚本只被 import 使用，不修改。

## 3. 运行步骤（Tina 本机 Docker Desktop）

```bash
# 1) 隔离 worktree（不要在 /Users/tina/IDE 里跑）
cd /Users/tina/IDE   # 只用来加 worktree，不 pull / 不 reset
git fetch origin
git worktree add /private/tmp/ide-worktrees/p165-o0a-$(date +%Y%m%d) origin/<本 PR 分支或合入后的 main>
cd /private/tmp/ide-worktrees/p165-o0a-$(date +%Y%m%d)
npm ci

# 2) 前置检查
docker version
docker info >/dev/null && echo docker-ok
python3 --version
# 镜像：默认产品 OPENHANDS_IMAGE 钉死摘要（同 P1.51）。本地没有时先拉：
grep -n "OPENHANDS_IMAGE =" -A2 daemon/worker/cli-host/openhands-adapter.ts
docker pull <上一行显示的 image@sha256:…>

# 3) 一键运行（全部 6 个编号，约 5–8 分钟；V0/C3 若超时每个样本约 8 秒）
npx tsx scripts/manual/p165-g2-ipc-o0a-rerun.mts 2>&1 | tee /private/tmp/p165-console.txt
```

可选环境变量：`P165_OUT_DIR`（输出目录，默认 `<os.tmpdir()>/p165-out-<时间戳>`，开头和结尾都会打印）、`P165_N`（默认 5）、`P165_ONLY=V0,V1`（只跑部分）、`P165_CURL_IMAGE`、`P165_BASELINE_MAIN`。

退出码：`0` 跑完（无论结果）；`2` 停工点（docker 不可用或镜像不在本地，`summary.json` 写明原因）；`1` 脚本异常（`fatal-error.txt`）。

## 4. 需要交回的东西

1. 整个输出目录打包：`tar czf /private/tmp/p165-out.tgz -C "$(dirname <OUT>)" "$(basename <OUT>)"`
2. 控制台日志 `/private/tmp/p165-console.txt`
3. 跑挂了的话：报错原文，加上已经生成的输出目录（有多少交多少）

输出目录结构：

```
environment.json            OS/arch、Node/Python、Docker 版本与平台、镜像摘要、基线 main 与测量 tip
progress.log                逐步进度（与控制台一致）
samples.jsonl               全部逐样本原始数据（一行一个样本）
summary.json                汇总表 + 按卡面判定口径的机器预判（仅供参考）
daemon-ports-before.txt / daemon-ports-after.txt
variants/<编号>/result.json 进程拓扑、宿主侧 allow/deny、socket 路径/realpath/权限、docker run argv、
                            inspect（NetworkMode/Binds/Mounts）、容器 env 扫描、容器内 socket 可见性、计数
variants/<编号>/samples.json 该编号逐样本：curl 退出码、HTTP 状态、字节数、time_total(ms)、起止时间戳
variants/<编号>/server-child.log  独立进程服务端的日志（V2/C1/C2）
```

证据整理（落 `docs/ledger/p1-65-evidence/`）和专项报告（`docs/ledger/p1-65-g2-ipc-o0a-rerun.md`）在拿到原始输出之后另出实测 PR 完成，本目录不预建。

## 5. 设计说明（为什么这样写）

- **V2 的 mock 上游放在子进程里**：如果留在父进程，父进程 `spawnSync` 阻塞时网关的转发一样会卡住，V2 就分不出「网关独立进程」的效果。
- **独立进程的 stdout/stderr 直接写日志文件**，不经管道，避免父进程阻塞时管道背压成为额外变量。
- **容器启动前 socket 必须已存在**，否则 Docker 会在宿主侧把挂载源建成目录；所以每个编号都先起服务端、再起容器。
- 每个样本记录 `docker exec` 的退出码（等于容器内 curl 的退出码，28 = 超时）。
- 容器内凭据扫描的 `sh -c` 命令行里含 mock key 字面量用于 grep（同 P1.51 做法）；这是 mock 常量，不是真实凭据。
