# TASK-P1.36 专项修证报告：SANDBOX_ENFORCED + OpenHands 派工修证

> 状态：已交付（`COMPLETED`，完工回写 P-438）。卡号 `TASK-P1.36`（立卡 P-436）；施工基线 main `f275a3d26a76b9ef6e00c90867b43312e0904acd`；卡面 [`development-tasks-completed.md` §3.4dy](../specs/development-tasks-completed.md#task-p1.36)。操作者：由我执行。
>
> **交付锚点（P-438 完工回写补记）**：施工 PR [#583](https://github.com/he18718143986-design/IDE/pull/583)（head `6384619b342c82aa8db8ffdde0999e60ec792b9b`）squash **`139a935d2d8b8749c94fc820e9944652f9ad605f`** 于 2026-12-04 21:46:16（香港时间，UTC+8）合入 main（父提交 `f275a3d26a76b9ef6e00c90867b43312e0904acd` / [#582](https://github.com/he18718143986-design/IDE/pull/582) P-437），卡状态 `COMPLETED`。CI：必需面 12 项全绿（三平台 Lint / Typecheck + Ubuntu / macOS Unit + Detect / Docs / Knowledge / Perf 均 SUCCESS，macOS 当场跑完无排队无重跑）；Cursor Bugbot neutral——**Bugbot 未运行、无审查结论**（检查输出为 "Bugbot failed to run"，Request ID `421bfb0f-6a26-4bab-a766-4d8e61746363`，工具自身故障），按先例不挡合并，不视为审查通过，未补跑；`mergeable_state=unstable` 仅由非必需 Windows Unit 存量失败导致——26 failed / 3798 passed / 36 skipped（job 145083742520），与 main `f275a3d2` 同名作业（job 145069016040，26 failed / 3790 passed / 36 skipped）按「文件 › 用例全名」逐条比对 0 新增、0 消失，本卡新增测试文件 Windows 全过（8/8），按先例不挡。
> 来源：[`p434-sandbox-enforced-openhands-dispatch-eval.md`](./p434-sandbox-enforced-openhands-dispatch-eval.md) §4 缺口与 §5 修证建议。
> 本报告只记录本卡交付与验证事实；不做带模型额度的真实派工、不注入密钥、不打开出站；P0 风险未宣称解除。

## 1. 施工前直读与描述修正

| 卡面 / 拍板描述 | 直读结果（main `f275a3d2`） | 处理 |
| --- | --- | --- |
| `orchestrator.ts` L1868-1870 无条件构造 `OpenAiWorkerClient`，门禁 L1880 | 一致：构造在 L1868-1870，`requireControlledDispatch` 调用在 L1880-1884 | 按卡面方案修证 |
| `default-worker-registry.ts` L64-76 托管工厂消费 `context.modelClient` | 一致：只有 `managedAiDispatchFactory` 读 `modelClient`；OpenHands 沙箱工厂（L183-239）不读它，自取 `LLM_API_KEY` | 占位客户端不影响沙箱工厂 |
| 镜像与超时缺省值在 `sandbox/container-host.ts` | **出入**：`sandbox/container-host.ts` 只定义 `ContainerHostPort` 端口（readonly）；缺省镜像（L193 `:latest`）与超时（L470 `60_000`）实际在 `daemon/worker/cli-host/docker-container-host.ts`（卡面 writable） | 改 `docker-container-host.ts` 缺省镜像；宿主 60 秒缺省本身不改，改为官方工厂显式传入 900_000 |
| 11-02 报告「钥匙走环境变量」 | 一致：W.5c-iii 报告 §4 第 2 条仍写环境变量注入；代码自 W.9f 起为只读 secret 文件，宿主拒绝以 `-e` 传密钥 | §4 后追记现状注，原文逐字保留 |
| `known_limitations` 两行矛盾 | 一致：原 L86「宿主根 / .git / .stagent 均不挂载」与原 L94「.git 随根目录挂载」矛盾；实际按挂载模式区分（scoped / readonly_enforced 时 `/work/.git` tmpfs 遮蔽，兼容全量挂载时随根进入） | 两行改为一致的分模式表述；secret 一行不动 |

## 2. 交付项

| DoD | 改动 | 落点 |
| --- | --- | --- |
| P136-P1 | `options.modelClient` 未注入且 `registry.get(adapter_id)?.control_mode === "SANDBOX_ENFORCED"` 时，改用 `createSandboxModelClientPlaceholder()`（调用即抛 `E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`，不发任何请求）；其余档位（含未登记）原样 `new OpenAiWorkerClient(...)`，缺钥报错原文与先后顺序不变；`registry` 取值提前，`requireControlledDispatch` 位置与参数不变；单段与两段式沿用同一变量；`WorkerDispatchContext` 接口未改 | `daemon/pipeline/orchestrator.ts` L1868-1890、文件末尾占位客户端 |
| P136-P2 | `DockerContainerHost` 缺省镜像改为 `OPENHANDS_IMAGE`（`ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`，即 P-434 当场 RepoDigest）；显式传 `image` 的调用方不受影响；`server.ts` 与 `worker-registration-service.ts` 的无参构造随缺省值一并钉死，两文件零 diff | `daemon/worker/cli-host/docker-container-host.ts` L195 |
| P136-P3 | 新增导出 `OPENHANDS_DEFAULT_TIMEOUT_MS = 900_000`；适配器 `timeoutMs` 注释改为「工厂显式传入，适配器不内置缺省」；官方工厂 `openhandsSandboxDispatchFactory` 显式传入；`run()` / `buildArgv()` 零 diff | `openhands-adapter.ts` L49、L124-128；`default-worker-registry.ts` L200 |
| P136-P4 | `known_limitations` 第 1 条与 `.git` 一条改为一致的分模式表述；secret 一行逐字不动；W.5c-iii 报告 §4 后追记现状注（`.git` 分模式、Key 已改 secret 文件），§4 原文逐字保留 | `openhands-adapter.ts` L93、L101；`docs/reports/w5c-iii-real-container-test-2026-11-02.md` L159-163 |
| P136-P5 | 新建负向与回归测试 8 例 | `tests/daemon/p1-36-sandbox-dispatch-remediation.test.ts` |
| P136-P6 | 本报告与 ledger 登记 | 本文件、`docs/ledger/README.md` |

Q1～Q4 按卡面默认执行：超时 900_000 ms；镜像钉死改宿主缺省值（`server.ts` 零 diff）；`-i` / `-b` 不纳入；`known_limitations` 文字纳入修正。

## 3. 验证

- 专项 `tests/daemon/p1-36-sandbox-dispatch-remediation.test.ts`：8/8 通过。用例：默认注册表 OpenHands 仍登记 `SANDBOX_ENFORCED`（判定语义未改）；无 `OPENAI_API_KEY` / `LLM_API_KEY` 时 OpenHands 沙箱合同 `runWorker` 到达桩宿主 `run` 恰 1 次，`secretFiles` 为空、`networkPolicy=DENY`、`timeoutMs=900000`；占位客户端调用即抛错且 `fetch` 零调用；内置 `GATEWAY_ENFORCED` 合同缺钥仍抛原文 `OPENAI_API_KEY is not configured; set it via the console settings or the Daemon environment.`；宿主不可用仍 `E_ADAPTER_SANDBOX_LOCKED` 且桩宿主零调用；缺省镜像等于摘要引用、显式 image 不受影响；超时常量；`known_limitations` 无矛盾表述且 secret 一行不变。
- 反证：临时还原 `orchestrator.ts` 构造顺序后，「到达桩宿主」用例失败，报错为 `OPENAI_API_KEY is not configured; ...`（即 P-434 实测 400 原文）；恢复后通过。
- 卡面回归集（`openhands-sandbox`、`container-cli-secret-injection`、`docker-container-host-mounts`、`adapter-registry-dispatch`、`p0-3a`、`p0-3b` + 本卡专项）：7 文件、89 通过 / 4 跳过（跳过项为既有真实 Docker 场景）。
- `npx tsc --noEmit` 退出码 0；改动文件 eslint 0 错误。
- 全量同机比对：见 §4。

## 4. 全量同机比对

同一 Linux 沙箱（root 用户，无 Docker）先后运行 `npx vitest run --reporter=json`：先施工分支工作树，再 main `f275a3d26a76b9ef6e00c90867b43312e0904acd` 干净检出（共用同一 `node_modules`）。两轮退出码均为 1（两侧均有既有失败）。

| 运行 | 测试文件 | 用例 | 通过 | 失败 | 跳过 |
| --- | --- | --- | --- | --- | --- |
| main `f275a3d2` 基线 | 411 | 3852 | 3809 | 8 | 35 |
| 施工分支 | 412 | 3860 | 3817 | 8 | 35 |

差值恰为本卡新增专项文件 1 个、用例 8 个（全部通过）。按「文件 + 用例全名」比对失败集合：**新增失败 0**，基线独有失败 0，两侧共同失败 8 条：

1. `tests/daemon/approve-acknowledge-dirty.test.ts` — rejects approve on dirty main without acknowledgeDirty
2. `tests/daemon/baseline-c14.test.ts` — TASK-C.14c inspectWorkspaceDirty 在脏仓可读
3. `tests/daemon/baseline-c14d.test.ts` — TASK-C.14d Dirty Check 产出 dirty_exclusions 物理清单
4. `tests/daemon/deps-reuse.test.ts` — mount host node_modules into worktree via zero-copy symlink in under 500ms
5. `tests/daemon/write-protection.test.ts` — 探测能证明写保护，且不残留探针目录
6. `tests/unit/app-preview-runner.test.ts` — 不监听端口时 timeoutMs:3000 失败且含 stderr 尾部
7. `tests/unit/app-preview-runner.test.ts` — 不监听时外来 HTTP 监听不得判为 ready
8. `tests/unit/task-h6-dirty-guidance.test.ts` — 确认后脏路径出现在排除/禁写集合

上述 8 条与本卡改动面无交集（均不涉及编排器派工、容器宿主或 OpenHands 适配器），且在 main 基线同样失败。失败原因未逐条诊断；**推断**为本沙箱环境性因素（root 用户使写保护探测失效、计时阈值、脏仓 / 端口探测环境差异），不作为已验证结论。CI 结论以施工 PR 的检查结果为准。

## 5. P-434 开放项转记

| P-434 §4 / §5 | 本卡处置 |
| --- | --- |
| §4 第 1 条 / §5 第 1 条（官方 `runWorker` 进容器前无条件要 `OPENAI_API_KEY`） | 已修证（P136-P1）；桩宿主测试证明到达宿主 `run`。**真实 Docker + OpenHands 镜像的官方派工未在本卡实测**，容器内隔离负例仍未在官方派工路径练到 |
| §4 第 8 条 / §5 第 4 条（缺省镜像 `:latest`） | 已修证（P136-P2） |
| §4 第 9 条 / §5 第 5 条中「超时」 | 已修证（P136-P3）；墙钟未实测 |
| §4 第 10、11 条 / §5 第 7 条（文档漂移） | 已修证（P136-P4） |
| §5 第 5 条中 `-i` / `-b` | 未纳入（Q3），继续挂账 |
| §5 第 2 条（控制台同步写 `control_mode` / `runtime_kind`） | 未纳入，继续挂账 |
| §5 第 3 条（`resolveScopedMounts` glob） | 未纳入，继续挂账 |
| §5 第 6 条（`EXPLICIT_TARGETS` 出站、模型驱动闭环） | 未纳入，继续挂账（需另授权额度） |
| §4 第 12、13 条（跨平台、第二层 seccomp/AppArmor） | 未纳入，继续挂账 |

## 6. 口径与边界

- `SANDBOX_ENFORCED` 判定语义（`openhandsControlMode` / `OPENHANDS_VERIFIED_ON` / `requireControlledDispatch` / `resolveEvidenceControlMode` / Nonce 签发条件）未改；OpenHands 适配器核心派工逻辑（`run` / `buildArgv` / `containerEnv` / `secretFilesForKey` / `runInSandbox`）未改；合同 schema、`contract-routes.ts`、`server.ts` 未改。
- 未做真实模型调用，未注入密钥，未打开出站，未启动真实容器。
- 修证后官方 `run-worker` 在缺托管密钥时可进入容器围栏；容器内因缺 `LLM_API_KEY` 与 `DENY` 出站，模型调用仍不可达，「模型驱动的端到端改动」未实测，不宣称端到端闭环。
- 代码审查：施工 PR #583 的 Cursor Bugbot **未运行**（"Bugbot failed to run"，Request ID `421bfb0f-6a26-4bab-a766-4d8e61746363`），**无审查结论**；不视为审查通过，未补跑。
- 容器内隔离边界（宿主路径不可达、`CapEff`、出站 BLOCKED、Nonce 签发、沙箱见证）在官方派工路径上**仍未实测**，需模型额度二次派工，另行授权；已转 ledger 挂账。
- 五项事实边界保留；P0 风险未宣称解除。

## 现状注（P-440 · 2026-12-04）

官方路径二次派工已做（P-440，专项报告 [`p440-sandbox-enforced-openhands-post-p136-eval.md`](./p440-sandbox-enforced-openhands-post-p136-eval.md)）：已越过「缺 `OPENAI_API_KEY` 即 400」门槛，真实 Docker 容器已创建，但因 worktree `.git` 文件与 tmpfs `/work/.git` 冲突以 exit 125 未能 Running；容器内隔离负例与 900s 超时仍未练到。本报告历史正文不改写。不宣称 P0 风险解除。
