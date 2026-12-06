# P1.50 / P-475（预占）· 阶段 2：MODEL_GATEWAY 施工——最小切片 G2+C1+W1+E1

> **日期**：2026-12-06 Asia/Hong_Kong  
> **类型**：施工+实测专项报告（产品代码 + 测试 + mock 证据；**不**写 changelog 正式闭卡、**不**把卡标 `COMPLETED`、**不**把 ledger L172 改成核销——留给完工回写 docs PR）  
> **授权**：Tina t1742u / pt1742u 点名开工 TASK-P1.50（本会话执行）。操作者由我执行。全绿后报授权普通 squash，**不自行合入、不用 `--admin`**。  
> **基线 official main**：`b032cd4b694c1fbdda34eeaa7143febd7dc00696`（父 `5124c21b0f287ab7123405b2b7c3e2f0ef9fb1e3` / [#632](https://github.com/he18718143986-design/IDE/pull/632)；[#633](https://github.com/he18718143986-design/IDE/pull/633) / P-474 立卡已落地）  
> **编号**：施工标题预占 **P-475**；当场 live-check changelog 首条仍为 `## P-474`（第 **458** 条 / 可见 **`289.`**），无 `## P-475` → 下一条应为 **P-475**（第 **459** 条 / 可见 **`290.`**）。可见序号 `290.` ≠ 历史编号 P-290；**P-285 未占用、不改号**。正式 changelog / 版本头 / 矩阵 / 索引 / Sprint / L172 结果注记由后续回写 PR 落盘。  
> **诚实口径**：**不**宣称 MODEL_GATEWAY 已完全建立（本卡仅最小切片）；**不**兑现 `EXPLICIT_TARGETS`（阶段 4）；**不**改 DENY 默认语义；**不**升格独立证据（第七次仍是 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）；**不**推翻 P-392；**不**宣称产品验收或端到端闭环已稳定；**不**提前核销 L172 / 阶段 3/4；**不**调用真实供应商（Q3 mock）；box **无 Docker**，真容器 NetworkMode/exec 探针未在本机跑——见 §5。

---

## 1. DoD (a)：直读结论（基线 tip `b032cd4b…`）

### 1.1 `daemon/worker/sandbox/container-cli-executor.ts`（官方 Docker 派工 executor；**不是** `cli-host/container-cli-executor.ts`）

| 落点 | 行号（基线） | 结论 |
| --- | --- | --- |
| `ContainerCliExecutionInput` | **L102–L103** | 可选 `networkPolicy` / `allowedTargets` |
| `executeContainerCli` 组装 | **L232** / **L237–L239** | `networkPolicy: input.networkPolicy ?? "DENY"`；`allowedTargets` 有则透传 |
| `ContainerCliAdapter` | **L318–L321** / **L358–L367** | 适配器选项同样透传 |

### 1.2 `daemon/worker/cli-host/docker-container-host.ts`

| 落点 | 行号（基线） | 结论 |
| --- | --- | --- |
| 能力注释 | **L42–L45** | 兑现 `--network none`（DENY）；**不能**兑现 `EXPLICIT_TARGETS` / `USER_APPROVED` → 拒绝 |
| `networkMode` | **L384–L390** | `DENY` → `"none"`；其它策略抛 `NETWORK_TARGET_NOT_ALLOWED` |
| `allowedTargets` | （宿主内无读取） | Docker 宿主**不读** `allowedTargets`；`EXPLICIT_TARGETS` **未兑现**（阶段 4 挂账） |

### 1.3 `daemon/pipeline/orchestrator.ts` 占位客户端

| 落点 | 行号（基线） | 结论 |
| --- | --- | --- |
| 装配 | **L1876–L1881** | `SANDBOX_ENFORCED` → `createSandboxModelClientPlaceholder` |
| 实现 | **L3156–L3178** | 调用即抛 `E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`；不发请求、不降级 |
| 口径 | — | **占位客户端 ≠ MODEL_GATEWAY** |

### 1.4 `daemon/worker/sandbox/container-host.ts::assertNetworkAllowed`

| 落点 | 行号（基线） | 结论 |
| --- | --- | --- |
| 函数 | **L498–L516** / 调用 **L578** | `DENY` 禁任何出口目标；`EXPLICIT_TARGETS` 要求非空 `allowedTargets`（输入校验层；Docker 层仍拒绝） |

### 1.5 `src/lib/evidence.schema.ts::sandbox_witness`（基线）

| 落点 | 行号（基线） | 结论 |
| --- | --- | --- |
| schema | **L166–L187** | 有 `host_kind` / `via` / mount / nonce 等；**无** network/gateway/egress 字段 |

### 1.6 `daemon/worker/cli-host/openhands-adapter.ts`（**不在 writable**；张力已知）

| 落点 | 行号（基线） | 结论 |
| --- | --- | --- |
| `FORWARD_ENV` | **L151** | 透传 `LLM_MODEL` / `LLM_BASE_URL` |
| `secretFilesForKey` | **L216–L218** | 仍把 `LLM_API_KEY` 挂进容器 secret 文件 |

**处置（t1748u 更新）**：`openhands-adapter.ts` **不在**卡面 readonly 列表；C1 要求 Key 不进容器 → **已改**：新增 `modelGateway.enabled`；启用时 `secretFilesForKey` 恒返回 `[]`，`containerEnv` 只写网关指针（`LLM_BASE_URL` / `STAGENT_MODEL_GATEWAY_SOCKET`），不写任何 Key。Docker 宿主 gateway 模式与 `omitVendorSecrets` 仍作纵深防御。

---

## 2. DoD (b–e)：落地摘要

### 2.1 G2 · Daemon 宿主代理

- **新文件**：[`daemon/worker/cli-host/model-gateway-proxy.ts`](../../daemon/worker/cli-host/model-gateway-proxy.ts)
- **行为**：宿主 `http.Server` 听 loopback TCP 或 Unix socket；容器经网关地址访问；只用 Node 内置 `http`/`https`/`fs`（**无**新代理库依赖）
- **与 DENY 关系**：Docker 仍 `DENY→NetworkMode=none`；网关可达性靠 **Unix socket 挂载**（评估报告允许「DENY 网络 + 仅 loopback/socket 达网关」），**不等于**兑现 `EXPLICIT_TARGETS`

### 2.2 C1 · 凭据只留宿主

- Key 经 `ModelGatewayProxy` 构造参数 / `modelGatewayOptionsFromEnv`（宿主 env）注入网关
- `splitContainerEnvAndSecrets(..., { omitVendorSecrets: true })`：Key **不**进 `secretFiles` / plainEnv
- `DockerContainerHost` + `modelGateway.stripVendorSecrets`（默认 true）：`run`/`buildArgs` 路径剥离 `CONTAINER_SECRET_ENV_KEYS` 对应 secret；argv **不含** Key
- Evidence / witness 快照 **禁止**请求/响应体与凭据（测量脚本已脱敏）

### 2.3 W1 · 域名白名单

- `isExactDomainAllowlisted`：规范化小写后**精确匹配**；拒绝子域/后缀
- 非白名单 → HTTP 403 `E_MODEL_GATEWAY_TARGET_DENIED` + `egress_deny_count++`
- **未**实现路径/方法级（W2/W3）

### 2.4 E1 · 扩展 `sandbox_witness`

- [`src/lib/evidence.schema.ts`](../../src/lib/evidence.schema.ts) 增可选字段：`egress_via` / `network_policy` / `network_mode_effective` / `gateway_address` / `allowed_targets` / `egress_allow_count` / `egress_deny_count`
- `enrichSandboxWitnessWithModelGateway`（orchestrator）在 Evidence 装配前合并快照
- **未改** `container-host.ts` 的运行时 `SandboxWitness` 接口与 `sandboxWitness()` 产出点（不在 writable）；合并在编排器侧完成

### 2.5 占位 → 网关客户端

- `createSandboxModelGatewayClient` 替换装配调用；宿主 `generateChanges` **仍失败关闭**
- 错误码保持 `E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`（兼容 P1.36/P1.48 断言）
- `createSandboxModelClientPlaceholder` 保留为别名

---

## 3. 改动文件清单与 writable/readonly 核对

| 文件 | 角色 |
| --- | --- |
| `daemon/worker/cli-host/model-gateway-proxy.ts` | **新建** G2+C1+W1 |
| `daemon/worker/cli-host/docker-container-host.ts` | writable：gateway 挂载 / C1 剥离 / 仍 DENY→none |
| `daemon/worker/cli-host/openhands-adapter.ts` | writable（非 readonly；t1748u）：C1 `modelGateway.enabled` 不注入 Key |
| `daemon/worker/sandbox/container-cli-executor.ts` | writable：`omitVendorSecrets` + 指针 Env 白名单 |
| `daemon/pipeline/orchestrator.ts` | writable：网关客户端 + E1 enrich |
| `src/lib/evidence.schema.ts` | writable：E1 字段 |
| `tests/daemon/p1-50-model-gateway.test.ts` | 新建测试 |
| `scripts/manual/p150-model-gateway-measure.mts` | 新建测量脚本 |
| `docs/ledger/p1-50-model-gateway.md` | 本报告 |
| `docs/ledger/p1-50-evidence/**` | 证据 |

**未改（readonly / 未列）**：`contract-routes.ts`、`command-runner.ts`、`daemon/mcp/gateway.ts`、`merger.ts`、`evidence-signer.ts`、`container-host.ts`（运行时 `SandboxWitness`/`sandboxWitness()` 产出点未改；E1 由编排器 enrich）、P-447/P-434/P-449 台账原文、changelog 正式条、卡面 COMPLETED、L172 核销语句。

---

## 4. DoD (f)：实测（Q3 mock · 「仅网关可达」证据摘要）

入口：[`scripts/manual/p150-model-gateway-measure.mts`](../../scripts/manual/p150-model-gateway-measure.mts) + [`tests/daemon/p1-50-model-gateway.test.ts`](../../tests/daemon/p1-50-model-gateway.test.ts)

| 检查 | 结果 |
| --- | --- |
| 测量窗 | 2026-12-06 **11:48:03** Asia/Hong_Kong（见 [`summary.json`](./p1-50-evidence/summary.json)） |
| `summary.overall_ok` | **true** |
| 经网关白名单 mock 上游 | HTTP **200**；响应无 Key |
| 非白名单域名 | HTTP **403**；见证 `egress_deny_count=1` |
| C1 omitVendorSecrets | `secretFiles=[]` |
| Docker argv（stub host） | `--network none` + socket 挂载；argv **无** Key |
| `EXPLICIT_TARGETS` | 仍抛 `NETWORK_TARGET_NOT_ALLOWED` |
| E1 witness | `egress_via=model_gateway`；快照无凭据 |
| 真供应商调用 | **无** |
| box Docker | **不可用** → 真容器 NetworkMode/exec **未跑**（需 Tina 本机隔离 worktree 可选补测） |

对照阶段 1：IP 出站仍由 `NetworkMode=none` 切断；本阶段新增的是 **宿主网关 IPC**（socket），不是通用出站。

---

## 5. 残余 / 未做

1. **真容器探针**（Tina Mac Docker）：box 无 Docker；未碰 `/Users/tina/IDE` 与现场 Daemon。可选后续在隔离 worktree 跑测量脚本的容器扩展。  
2. **`openhands-adapter.ts`**：已支持 `modelGateway.enabled`（C1）；默认（未启用网关）仍走 secretFiles 旧路径，与阶段 1 OFFLINE 兼容。  
3. **`container-host.ts::sandboxWitness()` 未写 E1 字段**：由编排器 `enrichSandboxWitnessWithModelGateway` 合并；若要把产出点下沉到 `sandboxWitness()`，需另报审改未列文件。  
4. **阶段 3/4、W2/W3/G1/G3/E2/E3**：只挂账。  
5. **ledger L172 / 卡 COMPLETED / changelog P-475 正式条**：回写 PR，不在本施工 PR。

---

## 6. 本地验证

```text
npx vitest run tests/daemon/p1-50-model-gateway.test.ts \
  tests/daemon/p1-48-offline-no-egress.test.ts \
  tests/daemon/p1-36-sandbox-dispatch-remediation.test.ts \
  tests/unit/docker-container-host-mounts.test.ts
# → 4 files / 29 tests passed

npx tsx scripts/manual/p150-model-gateway-measure.mts docs/ledger/p1-50-evidence
# → overall_ok=true
```
