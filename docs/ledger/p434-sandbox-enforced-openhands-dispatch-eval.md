# P-434 评估报告：`SANDBOX_ENFORCED` + OpenHands 官方派工路径（代码直读与一次最小实测）

> **编号**：P-434（版本头第 **419** 条，可见编号 **`250.`**）。预占号 **P-434 不回写**。P-435 / [#577](https://github.com/he18718143986-design/IDE/pull/577) 已占用第 418 条 / 可见 `249.`，故本条顺延。**P-285 未占用、不改号**。试玩台账 P-431 / [#578](https://github.com/he18718143986-design/IDE/pull/578) 已于 2026-12-04 19:29:06 Asia/Hong_Kong squash 合入 official main（第 415 条 / 可见 `246.`），本 PR 以该 tip 为基线。
> **日期**：2026-12-04（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina t1568u——评估报告 docs PR；**授权额度 0 次模型调用**；授权在独立临时目录、端口 ≥3020，于本机 darwin-arm64 + Docker Desktop 做 1 次 `SANDBOX_ENFORCED` + OpenHands 官方派工路径实测（DENY 出站、不注入模型 Key、预期失败关闭）；允许拉取 OpenHands 镜像；5 分钟未结束则中止。禁止打开容器出站、禁止改产品代码、禁止动试玩现场与 `/Users/tina/IDE`、禁止占用 3002–3012、禁止立施工卡。
> **性质**：评估型文档。只写 `docs/ledger/` 本报告与 docs 同步文件；产品代码全只读、零 diff。
> **官方 main（本 PR 基线）**：`181579b732019257e817cce948a0ed73530c4cc2`（P-431 / [#578](https://github.com/he18718143986-design/IDE/pull/578)，2026-12-04 19:29:06 Asia/Hong_Kong squash）。父提交 `b8f734a732721457e68b094876bed1aabfa2f821`（P-435 / #577，2026-12-04 19:12:28 Asia/Hong_Kong）。再父 `1a46f25e6c85996f8053ce6b9dfa6c7ba4be01b7`（P-433 / #576）。实测与代码直读发生在 P-431 合入前，所用产品代码与 `b8f734a7` / `181579b7` 相同（P-431 为纯 docs 台账）。
> **审查原文**：2026-12-03 外部工程架构审查报告原文**未入库**。`docs/ledger/README.md` L143 仍为「待提供原文」（P-422 只引用了该报告 P1-1 / P1-3 / P1-5 / P2-1，未引用 P1-2）。本报告标注 **「审查原文未提供、按代码现状评估」**，并对照 ledger 挂账行与 2026-12-01 已归档 ADR [`architecture-review-adr-20261201.md`](./architecture-review-adr-20261201.md) §5 / §11（相邻但不是 12-03 P1-2 原文）。

---

## 1. 来源与挂账锚点

ledger 既有挂账（本轮之前的诚实口径，P-355 历史行不予改写主张）：

- `docs/ledger/README.md` L181：P1.3 三项 alpine 容器场景已核销（P-355）；仍写「alpine ≠ OpenHands 适配器实测」「`SANDBOX_ENFORCED` + OpenHands 派工未做」；「仍挂账：跨平台容器运行验收、OpenHands 派工实测」。
- `docs/ledger/p13-docker-live-verification.md` L6：明确不含「`SANDBOX_ENFORCED` + OpenHands 真实派工（需 GB 级固定摘要镜像 + 容器内模型凭据 + 真实模型花费，另案）」。
- 既有施工期实测（不是本题要补的产品派工链）：[`../reports/w5c-iii-real-container-test-2026-11-02.md`](../reports/w5c-iii-real-container-test-2026-11-02.md)——2026-11-02 在 darwin-arm64 / Docker Desktop 29.6.1 上，用钉死摘要镜像跑 `STAGENT_REAL_OPENHANDS=1` 隔离负例 11/11；只声称「通过已知探测集」，明确不覆盖模型驱动端到端改动，也不走 `ContractOrchestrator.runWorker()`。

本轮要补的是：**产品路径**上一次真实 Daemon 合同的官方派工，而不是再跑一遍隔离 e2e。

---

## 2. 代码直读（官方 main `181579b7`；产品代码与 `b8f734a7` / `1a46f25e` 相同，P-431 仅 docs）

### 2.1 判定链路

- **合同层**：`src/lib/contract.schema.ts` L268-270 / L290-294 / L720-726。`worker_spec.control_mode` 三值；默认 `DEFAULT_WORKER_SPEC` 是 `adapter_id: "stagent.builtin.ai-sdk"`、`control_mode: "GATEWAY_ENFORCED"`，不是 OpenHands。
- **注册层**：`daemon/worker/default-worker-registry.ts` L166-172、L273-282。`openhandsControlMode(OPENHANDS_VERIFIED_ON)` 有实测记录则登记为 `SANDBOX_ENFORCED` 并挂 `openhandsSandboxDispatchFactory`。当前常量 `openhands-adapter.ts` L59-62（`verified_at: "2026-11-02"`）非空，故注册表把 `stagent.openhands.sandbox.v0` 标为可派工沙箱档。
- **Daemon 注入**：`daemon/server.ts` L700-727 缺省 `new DockerContainerHost()`（不传 image）；`STAGENT_DISABLE_CONTAINER=1` 时宿主置空并记 WARNING，合同若要求沙箱档仍 `E_ADAPTER_SANDBOX_LOCKED`，不降级本地执行。
- **派工门禁**：`daemon/pipeline/orchestrator.ts` 的 **`runWorker` / `runWorkerInternal`**（L1622 起、L1788 起、L1873-1883）按合同 `worker_spec.adapter_id` 调用 `requireControlledDispatch`。`daemon/worker/worker-dispatch.ts` L193-211：登记为 `SANDBOX_ENFORCED` 时，未注入宿主或 `isAvailable() !== true` → `E_ADAPTER_SANDBOX_LOCKED`。
- **注意**：`POST /api/contracts/:id/execute`（`contract-routes.ts` L1013-1035）只跑验证与证据，**不是** Worker 派工入口。官方施工派工入口是 **`POST /api/contracts/:id/run-worker`**（同文件 L693-726）。
- **Nonce**：仅当合同 `control_mode === "SANDBOX_ENFORCED"` 才在 `runWorker` 路径签发（`orchestrator.ts` L1924-1935、L2088-2098）。
- **证据「记实不记名」**：`resolveEvidenceControlMode`（`worker-adapter.interface.ts` L171-181）。声明档不是 `SANDBOX_ENFORCED` 则原样返回；声明是该档但无有效 `SandboxWitness` 则降记 `UNCONTROLLED_EXTERNAL`。
- **执行入口**：工厂（`default-worker-registry.ts` L183-238）→ `OpenHandsSandboxAdapter.run()` → `runInSandbox()`（`container-host.ts` L572-591）→ `DockerContainerHost.run()`。适配器无本地执行分支（`openhands-adapter.ts` L22-23、L158-161、L244-245）。

### 2.2 派工负载（代码声明；本轮官方派工未进入容器，故下列运行时项未在本轮容器内复证）

- 镜像钉死常量：`OPENHANDS_IMAGE` = `ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`（`openhands-adapter.ts` L41-42）。Daemon 缺省宿主用 `ghcr.io/all-hands-ai/openhands:latest`（`docker-container-host.ts` L193）。
- 命令：`python -m openhands.core.main -t <prompt> -d /work`。官方工厂不传 `-i` / `-b`。
- 网络：默认 `DENY` → `--network none`；`EXPLICIT_TARGETS` / `USER_APPROVED` 在 Docker 宿主层拒绝（`docker-container-host.ts` L367-373）。因此**在不改产品代码的前提下，容器内无法调用模型 API**。
- 挂载：任务 Worktree → `/work`。合同有非空 `writable_paths` 时适配器走 `scoped`（根 `:ro`、`/work/.git` tmpfs 遮蔽、授权路径 `:rw`）。`resolveScopedMounts` 把路径当字面量，不展开 glob。
- 权限：`--cap-drop ALL` + 回补 `DAC_OVERRIDE`、`no-new-privileges`、`--pids-limit 512`、`--memory 2g`、`--cpus 2`。
- 密钥：`LLM_API_KEY` 走 secret 文件，不以普通 `-e` 注入。工厂从 `process.env["LLM_API_KEY"]` 取钥。计费声明 `PER_TOKEN`；usage 为 `LOCAL_ESTIMATE`。
- 超时：适配器注释写 900_000 ms，工厂不传 `timeoutMs` 时宿主默认 60_000 ms（`docker-container-host.ts` L470）。
- 平台矩阵：仅 `darwin-arm64`。
- **`runWorker` 在派工前无条件构造 `OpenAiWorkerClient`**（`orchestrator.ts` L1868-1870）。`daemon/worker/openai-client.ts` L88-93：`getRuntimeKey()` 为空即抛 `OPENAI_API_KEY is not configured; set it via the console settings or the Daemon environment.`——本轮实测确认（见 §3）。设计步骤 `defaultDesignNoteGenerator`（`design-step.ts` L155-225）是本地模板，不调用模型。

### 2.3 控制台与合同字段

控制台高级选项只写 `worker_spec.adapter_id`（`src/routes/index.tsx` L4747-4750），与 `DEFAULT_WORKER_SPEC` 合并后 `control_mode` 仍可能是 `GATEWAY_ENFORCED`。本轮实测**未走控制台**，而是在请求体里同时写了 `adapter_id`、`control_mode: "SANDBOX_ENFORCED"`、`runtime_kind: "EXTERNAL_CLI"` 与字面可写路径 `src`；服务端保存的合同保留了这三项（见 §3）。该项仍待用控制台路径核对。

---

## 3. 实测记录（2026-12-04 Asia/Hong_Kong）

**环境**

- 机器：Tina 本机 `3188b222-8519-4d8d-bf85-1f8c0c6e9054`，Darwin arm64（macOS 27.2.1，Kernel 27.2.0）。
- Docker Desktop：**29.6.1**，`OperatingSystem=Docker Desktop`，`Architecture=aarch64`，`docker info` 成功（daemon 在场，不是仅客户端）。
- 临时目录：`/tmp/stagent-p434-sandbox-eval-20261204`（解析为 `/private/tmp/...`）。官方 main 浅克隆于 `.../ide`（`b8f734a732721457e68b094876bed1aabfa2f821`）；抛开式仓库于 `.../project`（`git init -b main`，字面目录 `src/`，head `418bb80bc6c2e39fe58b477b89bb30af11dd1a37`）。对该抛开式仓库执行了 `stagent trust`（记录写入该目录 `.stagent/trust.json`，确认者 `cli:tina`，时间 2026-12-04 19:20:49 Asia/Hong_Kong）。
- 临时 Daemon：`npx tsx bin/stagent.ts open <project> --port 3020 --no-browser`，pid **11927**，于 2026-12-04 19:22:50 Asia/Hong_Kong 起听 `127.0.0.1:3020`。进程环境显式去掉 `LLM_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `CURSOR_API_KEY` / `LLM_MODEL` / `LLM_BASE_URL` / `STAGENT_DISABLE_CONTAINER`。L1 补全报告未配置密钥（纯 L0）。
- **未占用、未停止**既有试玩 Daemon：3002 / 3003 / 3005 / 3006 / 3007 / 3008 / 3009 / 3010 / 3011 / 3012（测前、测后、清理后 PID 与端口一致）。未拉取或重置 `/Users/tina/IDE`。未把 `.stagent/` 或密钥拷离现场。
- 未跑可选对照 `STAGENT_REAL_OPENHANDS=1` 隔离 e2e（授权「至多 1 个短生命周期容器」；且它不能代替官方派工）。

**镜像拉取**

- 拉取生产缺省标签 `ghcr.io/all-hands-ai/openhands:latest`（授权范围内）。
- 当场 `RepoDigest` / `Id`：**`sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`**，`Created=2025-10-10T18:42:25Z`，`Architecture=arm64`。
- 与代码钉死的 `OPENHANDS_IMAGE`、与 2026-11-02 实测摘要**一致**。本轮 `:latest` 尚未漂移；这不能证明以后永远一致。

**合同与准入**

- 合同号：`contract_1796383386188_f9hz1`。
- `worker_spec`（创建请求与服务端保存一致）：`adapter_id=stagent.openhands.sandbox.v0`，`control_mode=SANDBOX_ENFORCED`，`runtime_kind=EXTERNAL_CLI`，`adapter_version=0.1.0`。
- `writable_paths=["src"]`（字面，非 `src/**`）；`execution_permissions.network_policy=DENY`。
- `POST /api/contracts` **201**（2026-12-04 19:23:06 Asia/Hong_Kong，39 ms）。服务端写入 `creation_mode=LEGACY_DIRECT`（无确认快照，符合 P1.31）。准入 `decision=NEEDS_APPROVAL`，理由：「这份合同不是经确认方案签署的，需要你人工批准后才会开工」。
- 首次 `POST /approve`（`acknowledge_dirty=false`）**409** `E_WORKTREE_DIRTY`：脏文件是 Daemon 自己写的 `.stagent-c14e-write-probe-11927.tmp`（文件名含 Daemon pid 11927）。此步未进入执行。
- 同合同再次 `POST /approve`（`acknowledge_dirty=true`，产品提示的确认路径）**200**（19:23:40 Asia/Hong_Kong，82 ms），`lifecycle_state=EXECUTING`，`approved_by=p434-eval`。`acknowledge_dirty` 不是 FAST_PATH 核销。

**误走验证入口（如实记录，不是 Worker 派工）**

- `POST /api/contracts/.../execute` 是验证/证据路径。该次 **200**（19:23:41 Asia/Hong_Kong，247 ms）。
- 证据 `evi_1796383421042_73rd0`：`worker_control_mode=UNCONTROLLED_EXTERNAL`（无 `SandboxWitness`，记实不记名降档）；`verdict.status=FAILED`，`reason_code=UNSAFE_EXECUTION`，`can_merge=false`；`verification_results` 中 `npm test` 退出码 **254**（worktree 无 `package.json`，ENOENT，81 ms）；`files_changed=[]`；空补丁指纹 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`；未见 Nonce / sandbox 见证文件。
- **未启动容器**（`docker events --filter label=stagent.sandbox=1` 为空；watcher 未观察到 `stagent-sbx`）。

**官方派工入口（本题实测）**

- `POST /api/contracts/contract_1796383386188_f9hz1/run-worker` **400**（2026-12-04 19:25:16–19:25:18 Asia/Hong_Kong；服务端 `duration_ms=3`，客户端约 16 ms）。
- 响应原文：`OPENAI_API_KEY is not configured; set it via the console settings or the Daemon environment.`
- 对应代码：`daemon/worker/openai-client.ts` L88-93；由 `runWorkerInternal` 在 `requireControlledDispatch` 之前 `new OpenAiWorkerClient({ repoRoot })`（`orchestrator.ts` L1868-1870）触发。按授权**未注入**任何模型 Key，故到此失败关闭。
- **容器启动次数：0**。未观察到 `stagent-sbx`。未能在容器内实测：宿主路径是否不可达、`CapEff`、出站是否 `BLOCKED`、Nonce 是否签发、沙箱见证。这些项标为**未练到**（不是通过，也不是失败于隔离围栏）。
- 5 分钟中止条件未触发（毫秒级返回）。

**额度与清理**

- 模型调用次数：**0**。额度消耗：**0**。未向任何 provider 发出请求。
- 清理：已停止临时 Daemon pid 11927 与 3020 端口、容器监视与 `docker events`；无残留 `stagent-sbx` 容器。试玩 3002–3012 端口与 PID 与测前一致。抛开式临时目录留在 `/tmp/stagent-p434-sandbox-eval-20261204`（非试玩现场）。

本轮**不能证明**：模型驱动改码、合入、端到端闭环、跨平台、第二层内核隔离、「绝对受控」、容器内文件系统/网络/进程隔离在官方派工路径上生效。`:latest` 本轮与钉死摘要碰巧相同，不构成长期保证。

---

## 4. 缺口清单（实测后）

### 4.1 本轮已确认

1. **高**：官方 `runWorker` 路径在派工 OpenHands / 启动容器之前，无条件要求 `OPENAI_API_KEY`（`openai-client.ts` L88-93，调用点 `orchestrator.ts` L1868-1870）。在 0 次模型调用、不注入 Key、且 OpenHands 路径本就 `DENY` 出站的约束下，**产品派工链无法进入容器**。这与「声明了隔离边界但未在官方派工路径上验证」直接相关：本轮验证到的是入口门禁，不是围栏本身。
2. **中（流程）**：验证入口 `/execute` 与施工派工入口 `/run-worker` 分离。只调 `/execute` 会得到无见证的 `UNCONTROLLED_EXTERNAL` 证据和验证命令失败，容易被误读成「沙箱派工已跑」。本轮已区分。
3. **低（体验）**：Daemon 写入的 `.stagent-c14e-write-probe-<pid>.tmp` 会使干净仓库在首次批准时走 `E_WORKTREE_DIRTY`，需 `acknowledge_dirty=true`。这是产品既有脏树确认，不是沙箱缺陷；本轮按提示确认后进入 `EXECUTING`。
4. **低（本轮环境）**：抛开式仓库默认验证命令 `npm test` 因无 `package.json` 失败（exit 254）。发生在误走的 `/execute` 路径，与容器隔离无关。

### 4.2 代码直读、仍待其他路径或后续实测核对

5. **高（结构限制，代码已见、本轮未改）**：Docker 宿主只兑现 `DENY`；`EXPLICIT_TARGETS` / `USER_APPROVED` 被拒绝。不改产品代码就无法做模型驱动端到端改动。p13「另案需模型花费」在当前代码下走不通。
6. **高（控制台路径未测）**：高级选项只改 `adapter_id`，可能留下 `control_mode=GATEWAY_ENFORCED`，证据「记实不记名」不会按沙箱档校正。本轮请求体已同时写对三项，**未用控制台复现**。
7. **中**：`resolveScopedMounts` 不展开 glob（如 `src/**`）。本轮用了字面 `src`，**未测 glob 拒写/错挂**。
8. **中**：生产缺省镜像标签是 `:latest`，与钉死摘要不是同一引用。本轮拉取结果碰巧与钉死摘要相同；漂移风险仍在。
9. **中**：工厂不传超时 / `-i` / `-b`；注释 15 分钟与宿主默认 60 秒不一致。本轮未进容器，未测墙钟。
10. **低**：`known_limitations` 仍写「`.git` 随根挂载」；有 `writable_paths` 的 scoped 路径已用 tmpfs 遮蔽。文档漂移。
11. **低**：`w5c-iii-real-container-test-2026-11-02.md` §4.2 仍写 Key 经环境变量注入；代码已改 secret 文件（W.9f）。
12. **既有挂账**：跨平台容器运行未在本机验证；平台矩阵只有 `darwin-arm64`。
13. **架构残余**（2026-12-01 ADR §5.4）：无容器内第二层 seccomp/AppArmor；Docker Engine 仍是信任边界。

---

## 5. 修证建议（只建议，不立卡）

本 PR 只落评估报告，**不为下列项立施工卡**。若 Tina 稍后点名，可分别考虑：

1. **优先（对「官方派工进容器」是阻塞项）**：`runWorker` 在 `adapter_id` 为 OpenHands / 控制模式为 `SANDBOX_ENFORCED` 时，不要为了装配 `WorkerDispatchContext.modelClient` 而强制构造需 `OPENAI_API_KEY` 的 `OpenAiWorkerClient`。沙箱路径的模型调用本就在容器内、且当前 `DENY` 下不会出站；缺少托管 AI 密钥不应阻止进入围栏。估算偏 S～M。未授权前不得为「打通派工」而注入密钥或打开出站。
2. 控制台 / 服务端在选择 `stagent.openhands.sandbox.v0` 时同步写入 `control_mode` 与 `runtime_kind`，避免证据误记 `GATEWAY_ENFORCED`。
3. `resolveScopedMounts` 对 glob：展开或 fail-closed 并给出明确错误。
4. Daemon 缺省 `DockerContainerHost` 注入 `OPENHANDS_IMAGE` 钉死摘要，避免 `:latest` 漂移。
5. 官方工厂补默认 `-i` / `-b` / 明确超时，并修正 15 分钟注释与 60 秒实现的漂移。
6. 若以后要做模型驱动闭环，需能兑现 `EXPLICIT_TARGETS` 的出站实现（超出本评估 M），并另授权模型额度。当前代码下不要把「派工实测」写成必须花费 token。
7. 文档同步：`known_limitations` 的 `.git` 口径、W.5c-iii 报告 §4.2 的 secret 文件事实。

跨平台容器运行验收维持原挂账，不在本条扩大。

---

## 6. 口径

- 合同 `MERGED`、端到端闭环走通一次口径更新为**第七次独立证据**（试玩合同 `contract_1796382160293_2ujcu`、项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a`、试玩 tip `94882522aad9549af5d120c1767000c056e13230`；已随 P-431 / #578 squash `181579b732019257e817cce948a0ed73530c4cc2` 落入 official main）。不推翻 P-392，不宣称产品验收或端到端闭环已稳定。第六次仍是 P-427 `contract_1796312298346_4qock`。
- 本评估**不**把本轮 `run-worker` 400 写成隔离围栏已验证，也不写成「派工已成功失败关闭于容器内 DENY」。它失败在进入容器之前的 `OPENAI_API_KEY` 门禁。
- 不宣称 P0 风险解除。TASK-P1.35 保持 `NEW_TASK`，本评估未开工该卡。

