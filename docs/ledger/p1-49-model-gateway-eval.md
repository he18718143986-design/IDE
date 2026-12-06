# TASK-P1.49 评估报告：阶段 2 MODEL_GATEWAY（评估与设计）

> **卡**：TASK-P1.49 · 评估/设计型（只读直读不施工）  
> **基线 official main**：`e1fba9eb62921b22da16f637ff00c03415d99743`（父 `453d35352862afed7633ad7fc9ab7233227440f9` / P-471 立卡 #630）  
> **本 PR 角色**：只落本专项报告（对齐 #625 / P1.47 评估 PR「只交报告、不正式闭卡」）  
> **P 号**：标题/提交预占 **P-472**；**changelog / 版本头 / 矩阵 / 索引 / Sprint / ledger 正式条留给完工回写**（同 #625→#626 先例）。**P-285 未占用、不改号**。  
> **诚实口径**：不实现网关；不引入代理/sidecar 代码；不宣称 MODEL_GATEWAY 已建立；不升格独立证据（第七次仍 P1.31：`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍 P-427）；不推翻 P-392；不提前核销 ledger（L172 仍「转立卡（P-471）」至回写）；不把卡标 `COMPLETED`；不改产品/测试；不动现场 Daemon 3002/3003/3005–3012；不拉/重置 `/Users/tina/IDE`；#344 不动。

---

## 0. 结论摘要

1. **阶段 1 基线仍成立（复读，不重证）**：`DENY` → Docker `NetworkMode=none`；`SANDBOX_ENFORCED` 宿主侧用占位客户端，调用即抛 `E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`（不发请求、不降级）；无 Key 可进围栏跑预设命令（P-470 / P1.48）。本卡不重跑容器探针、不升格独立证据。
2. **网络档位接线**：`networkPolicy` / `allowedTargets` 从 `ContainerCliAdapter` → `executeContainerCli` → `SandboxRunInput` → `validateSandboxInput`/`assertNetworkAllowed` 透传；**Docker 宿主只兑现 `DENY→none`**，非 DENY **拒绝**（`NETWORK_TARGET_NOT_ALLOWED`），**不**静默放行也不静默全禁。`EXPLICIT_TARGETS` 在输入校验层要求非空 `allowedTargets`，但 **docker run 层仍无逐目标出站实现**（与 P-434 §5-6 / P-470「阶段 4 继续挂账」一致）。
3. **现状凭据路径与 MODEL_GATEWAY 目标张力**：OpenHands 适配器今日把 `LLM_API_KEY` 经 `secretFiles` 挂进容器（`/run/secrets/...`），并透传 `LLM_BASE_URL`/`LLM_MODEL`；这与「网关持供应商 Key、容器内 agent 只见网关地址、Key 不进容器」**方向相反**——MODEL_GATEWAY 若落地，需改注入语义（本卡不改代码）。
4. **见证面缺口**：`sandbox_witness` **无** `networkPolicy` / `allowedTargets` / egress 请求记录字段；只能证宿主种类、终止态、挂载、Nonce 绑定等，**不能**单独证明「出站策略/目标清单/网关请求」已按声明执行。
5. **`daemon/mcp/gateway.ts` 是 MCP `ScopedWorktreeGateway`**，不是 MODEL_GATEWAY 实现；勿混读。
6. **Q1**：下列设计选项**只出不选定**。**Q2**：建议 **Tina 选定网关形态与凭据注入选项后再立施工卡**；选项未选定前**不勉强立施工卡**（避免空转）。若暂不推进「沙箱内模型驱动闭环」，可继续只挂账。**Q3**：阶段 3/4 只挂账不并入。

---

## 1. DoD (a)：直读结论（路径 · 行号 · 摘录）

直读基线：`e1fba9eb62921b22da16f637ff00c03415d99743`。

### 1.1 `daemon/worker/sandbox/container-cli-executor.ts` · 透传

| 位置 | 结论 |
| :--- | :--- |
| L102–L103 `ContainerCliExecutionInput` | 可选 `networkPolicy?: SandboxRunInput["networkPolicy"]`、`allowedTargets?: string[]` |
| L232–L239 `executeContainerCli` | 组装 `SandboxRunInput`：`networkPolicy: input.networkPolicy ?? "DENY"`；`allowedTargets` 有则透传 |
| L318–L321 / L358–L367 `ContainerCliAdapter` | 适配器选项同样透传 `networkPolicy` / `allowedTargets` 进 `executeContainerCli` |

摘录（L229–L239）：

```ts
const sandboxInput: SandboxRunInput = {
  worktreeRoot: input.worktreeRoot,
  argv: [...input.argv],
  networkPolicy: input.networkPolicy ?? "DENY",
  // ...
  ...(input.allowedTargets === undefined
    ? {}
    : { allowedTargets: input.allowedTargets }),
```

**结论**：官方 Docker 派工 executor **透传**档位与目标清单，**自身不解释、不兑现**出站。

### 1.2 `daemon/worker/sandbox/container-host.ts` · 输入围栏（只读辅助；卡面未单列但为透传下一跳）

| 位置 | 结论 |
| :--- | :--- |
| L117–L120 `SandboxRunInput` | `networkPolicy?`、`allowedTargets?`（注释：`EXPLICIT_TARGETS` 时允许的出口目标） |
| L498–L519 `assertNetworkAllowed` | `DENY`：若 `targets` 非空 → `NETWORK_TARGET_NOT_ALLOWED`；`EXPLICIT_TARGETS`：要求非空 `allowedTargets` |
| L578 `validateSandboxInput` | 调用 `assertNetworkAllowed(input.networkPolicy ?? "DENY", input.allowedTargets)` |

**结论**：围栏层对 `EXPLICIT_TARGETS` 只做「有白名单」校验，**不**实现逐目标放行；真正执行仍交宿主。

### 1.3 `daemon/worker/cli-host/docker-container-host.ts` · 唯一兑现点

文件头 L40–L45（能兑现 / 不能兑现）：

- 兑现：`--network none`（`DENY`）、cap-drop、资源围栏等。
- **不能兑现**：`EXPLICIT_TARGETS` / `USER_APPROVED` → **直接拒绝**（`NETWORK_TARGET_NOT_ALLOWED`），不假装放行。

`buildArgs` L312–L313：`"--network", this.networkMode(input)`。

`networkMode` **L384–L390**：

```ts
private networkMode(input: SandboxRunInput): string {
  const policy = input.networkPolicy ?? "DENY";
  if (policy === "DENY") return "none";
  throw new SandboxRejectedError(
    "NETWORK_TARGET_NOT_ALLOWED",
    `docker host cannot enforce per-target egress (policy: ${policy}); refusing instead of silently allowing or silently denying egress`,
  );
}
```

**结论**：

- `DENY` → Docker `NetworkMode=none`（阶段 1 已运行时实证；本卡不重证）。
- 非 `DENY`（含 `EXPLICIT_TARGETS`）→ **拒绝启动**，不是「接上代理网关」。
- **`allowedTargets` 在 Docker 宿主内未被读取**（无 per-target iptables/HTTP 代理/`--add-host` 白名单实现）。
- 与 P-434「若要模型驱动闭环需兑现 `EXPLICIT_TARGETS` 出站」（§5 建议第 6 条）及 P-470「`EXPLICIT_TARGETS` 兑现仍属阶段 4」**不冲突**；MODEL_GATEWAY 是另一条受控出站路径（阶段 2），不是静默把 `EXPLICIT_TARGETS` 写成已实现。

### 1.4 `daemon/pipeline/orchestrator.ts` · 占位客户端与注入点

| 位置 | 结论 |
| :--- | :--- |
| L1872–L1881 | 适配器 `control_mode === "SANDBOX_ENFORCED"` 时：`createSandboxModelClientPlaceholder(...)`；**不再**为装配上下文构造需 `OPENAI_API_KEY` 的 `OpenAiWorkerClient` |
| L1924 / 同类派工上下文 | `modelClient` 注入 `WorkerDispatchContext` |
| L3157–L3178 | `E_SANDBOX_MODEL_CLIENT_PLACEHOLDER`；`generateChanges` **立即抛错**，注释写明「不做任何网络请求，也不降级」 |

摘录（L3166–L3177）：

```ts
export function createSandboxModelClientPlaceholder(
  adapterId: string,
): WorkerModelClient {
  return {
    generateChanges: async () => {
      const error = new Error(
        `适配器 ${adapterId} 登记为 SANDBOX_ENFORCED，模型调用只在容器内发生；宿主侧托管模型客户端是失败关闭占位，拒绝调用（不降级为托管模型执行）`,
      ) as Error & { code: string };
      error.code = E_SANDBOX_MODEL_CLIENT_PLACEHOLDER;
      throw error;
    },
  };
}
```

**结论**：`SANDBOX_ENFORCED`+OFFLINE/DENY 路径上，**宿主托管模型客户端不会发请求**；真实模型调用若发生，只可能在**容器内适配器**（今日仍受 `NetworkMode=none` 挡住供应商 API）。占位客户端**不是** MODEL_GATEWAY。

### 1.5 `src/lib/evidence.schema.ts` · `sandbox_witness`

`sandboxWitnessSchema` **L166–L187** 现有字段：

`host_kind` · `via` · `exit_code` · `duration_ms` · `worktree_root` · `mount_mode?` · `mount_count?` · `nonce?` · `contract_id?` · `contract_revision?` · `session_id?` · `gitTmpfsSkippedDueToGitFile?` · `gitTmpfsSkipReason?`

**缺口（相对 MODEL_GATEWAY / 受控出站）**：

- 无 `network_policy` / `networkMode` 实然字段；
- 无 `allowed_targets` / 生效白名单快照；
- 无 egress 请求记录（目标、方法、状态、是否经网关、字节数等）；
- 无「网关身份 / 网关策略版本」字段。

派生门禁（约 L353+）检查 witness 是否存在、`via===exit`、host_kind、挂载与 Nonce 绑定等——**不**检查出站策略一致性。

### 1.6 只读周边面（卡面 readonly）

| 文件 | 与 MODEL_GATEWAY 关系 |
| :--- | :--- |
| `daemon/mcp/gateway.ts` | **MCP** `ScopedWorktreeGateway`（工作树 Scope + 命令/文件工具）。L2029 一带把合同 `network_policy` 传给 `runCommand`——属 **GATEWAY_ENFORCED / 宿主命令** 面，**不是**容器 MODEL_GATEWAY。 |
| `daemon/runner/command-runner.ts` | L134 `networkPolicy`；DENY 时经 env sanitizer 注入离线约束（规范 §9.1）。宿主验证命令路径，**不**实现容器代理网关。 |
| `daemon/http/contract-routes.ts` | 合同 HTTP / gateway-violation 路由；**无** MODEL_GATEWAY 实现。 |

### 1.7 现状「模型 Key 如何进容器」（只读，说明张力）

`daemon/worker/cli-host/openhands-adapter.ts`：

- L151 `FORWARD_ENV = ["LLM_MODEL", "LLM_BASE_URL"]` → 普通 Env 透传；
- L216–L218 `secretFilesForKey` → `containerSecretFile("LLM_API_KEY", key)`；
- L239 默认 `networkPolicy: ... ?? "DENY"`。

`container-host.ts` L83 一带：`OPENAI_API_KEY` 等属 `CONTAINER_SECRET_ENV_KEYS`，禁止明文 `-e`，必须 `secretFiles`。

**含义**：今日设计是「Key 以 secret 文件进容器 + DENY 断网」；阶段 1 验证的是断网与无 Key 可进围栏。阶段 2 MODEL_GATEWAY 目标是「**Key 不进容器**、只见网关地址」——落地时必须显式改这条注入语义（选项见 §2），本卡不动代码。

### 1.8 台账复读（不改原文结论）

| 台账 | 复读要点 |
| :--- | :--- |
| P-434（`p434-sandbox-enforced-openhands-dispatch-eval.md`） | Docker 只兑现 DENY；`EXPLICIT_TARGETS` 拒绝；模型驱动闭环需另做出站实现（§5 建议第 6 条）。§5-1 Key 门禁已由 P1.36 修证（P-470 核销）。 |
| P-447 | 运行态 e2e 能力集；900s 缩短等价等诚实边界仍在；本卡不升格。 |
| P-470 / `p1-48-offline-no-egress.md` | 阶段 1 正式关闭；§5-6 **部分**核销（DENY 无出站实证；`EXPLICIT_TARGETS` 仍属阶段 4）；阶段 2/3/4 未实现。 |
| ledger L172 | **转立卡（P-471）**；本 PR **不**改为「评估完成」或正式关闭（回写补记）。 |

---

## 2. DoD (b)：设计选项（只出不选定 · Q1）

目标共通（产品意图，非选定方案）：**代理网关持供应商凭据**；容器内 agent **只见网关地址**；**无任意出站**；尽量可证。

### 2.1 凭据注入

| 选项 | 形态 | 与现状关系 | 工程量 | 主要代价 |
| :--- | :--- | :--- | :---: | :--- |
| **C1. 网关侧持 Key（对齐 MODEL_GATEWAY 目标）** | 供应商 Key 只在网关进程/宿主密钥库；容器仅得网关 URL + 会话/租约令牌（或无令牌、靠网络隔离） | 需停止/可选关闭 OpenHands `secretFilesForKey(LLM_API_KEY)` 进沙箱路径；`LLM_BASE_URL` 指向网关 | **M～L** | 网关成密钥新边界；需令牌/租约与审计；适配器环境语义变更 |
| **C2. 容器内注入 Key（维持现状方向）** | 继续 `secretFiles` 挂 Key；出站靠白名单/代理 | 与「Key 不进容器」目标冲突；最多作过渡或非沙箱档 | **S～M**（出站仍另算） | 容器逃逸/镜像恶意读 secret 即丢供应商 Key；**不满足**本卡陈述目标 |

**本卡不选定 C1/C2。** 若坚持卡面「Key 不进容器」，工程上应偏向 C1；选定仍待 Tina。

### 2.2 白名单粒度

| 选项 | 形态 | 工程量 | 主要代价 |
| :--- | :--- | :---: | :--- |
| **W1. 域名级** | 仅允许 `api.openai.com` 等宿主名（或网关自己的固定上游集合） | **M** | 路径级滥用（若上游 API 面过大）仍可能；DNS/SNI 绕过需防 |
| **W2. 域名 + 路径前缀** | 如只允许 `/v1/chat/completions` | **M～L** | 供应商 API 变更脆弱；需维护清单 |
| **W3. 域名 + 路径 + 方法** | 再限 `POST` 等 | **L** | 最严；实现与测试面最大；对「模型网关」通常过剩 |

对 **仅模型 API** 的阶段 2，W1 或轻量 W2 通常足够；**完整 `EXPLICIT_TARGETS` 通用出站**属阶段 4，不在本卡并入（Q3）。

### 2.3 网关形态

| 选项 | 形态 | 信任/运维 | 工程量 | 主要代价 |
| :--- | :--- | :--- | :---: | :--- |
| **G1. Sidecar 代理容器** | 与任务容器同 pod/同网络命名空间旁路；任务容器 `--network` 仅达 sidecar；sidecar 持 Key 访外 | 隔离较好；编排复杂（Docker Compose/自定义 network） | **L～XL** | 本地 Docker 单机编排重；生命周期与回收；镜像供应链 |
| **G2. Daemon 宿主代理** | Daemon（或 cli-host 旁路进程）在宿主听本地端口；容器只连 `host.docker.internal`/网桥 IP；Daemon 持 Key 转发 | 与现有 Daemon 同信任域；实现面集中 | **L** | Daemon 被攻陷则 Key+代理皆失；需严格绑定合同/会话 |
| **G3. 独立进程网关** | 同机另起 gateway 二进制（非请求路径内嵌），Daemon 只配置地址 | 进程隔离于 Daemon 业务逻辑 | **L～XL** | 部署/升级/健康检查；仍共本机用户与密钥文件域（除非再拆用户） |

**本卡不选定 G1/G2/G3。**

### 2.4 见证面扩展

| 选项 | 形态 | 工程量 | 主要代价 |
| :--- | :--- | :---: | :--- |
| **E1. 扩展 `sandbox_witness`** | 增可选字段：如 `network_policy`、`network_mode_effective`、`allowed_targets_digest`、`egress_via`（`none`/`model_gateway`）、`gateway_policy_id` | **M** | schema/派生门禁/旧证据兼容；字段语义需防「只声明不证明」 |
| **E2. 新 Evidence 字段/子对象** | 如 `egress_witness` 与 sandbox 并列 | **M～L** | 门禁与 SDK/UI 消费面更宽 |
| **E3. 网关侧请求日志 + 摘要哈希写入 Evidence** | 逐请求审计落盘，Evidence 只挂 Merkle/哈希 | **L** | 隐私与日志红线；存储与红acted；时钟/关联 ID |

阶段 2 最小可证集合建议讨论范围（**非选定**）：实然 `network_mode` + 是否经网关 + 策略/白名单摘要；逐请求正文默认不进 Evidence。

### 2.5 与 `DENY` / `EXPLICIT_TARGETS` 的关系

| 档位 | 现状 | 与 MODEL_GATEWAY 可能关系（选项，未选定） |
| :--- | :--- | :--- |
| **DENY** | → `NetworkMode=none`；阶段 1 已证 | 保持默认；OFFLINE/无模型出站路径不变 |
| **MODEL_GATEWAY（新语义或新策略值）** | **不存在** | 可选：新 `networkPolicy` 枚举值；或 DENY 网络 + 仅 loopback/sidecar 到达网关（容器仍无通用出站） |
| **EXPLICIT_TARGETS** | 输入校验要白名单；Docker **拒绝** | **阶段 4**：通用受控出口；**不要**把 MODEL_GATEWAY 施工卡写成已兑现 EXPLICIT_TARGETS |
| **USER_APPROVED** | 同样被 Docker 拒绝 | 继续挂账；本卡不并入 |

**关键诚实句**：MODEL_GATEWAY ≠ 实现 `EXPLICIT_TARGETS`。前者是「经网关的模型出站」；后者是「合同声明的任意显式目标出站」。

### 2.6 工程量总览（粗分，供拍板）

| 切片 | 粗估 | 说明 |
| :--- | :---: | :--- |
| 最小 Daemon 宿主代理 + C1 + W1 + E1 字段子集 | **L** | 单机工作台较贴现状；仍需密钥、会话绑定、适配器改 `LLM_BASE_URL`、测试 |
| Sidecar（G1）+ C1 + W2 + E3 | **XL** | 编排与审计完整，但不适合「先打通」 |
| 仅文档/策略枚举、无代理 | **S** | **不**达成「可调用模型」；不能冒充 MODEL_GATEWAY 已建立 |

---

## 3. DoD (c)：威胁模型（网关成新信任边界）

### 3.1 资产

- 供应商 API Key / 计费额度；
- 合同 Scope 内源码与秘密文件；
- Evidence / witness 真实性（防「伪造成功出站」）；
- 模型提示与补全中的敏感内容。

### 3.2 期望不变式（阶段 2 意图）

1. 供应商长期 Key **不**出现在任务容器文件系统/Env；  
2. 任务容器 **无任意出站**（不能直连公网供应商）；  
3. 仅经网关到达允许的模型上游（粒度见 W*）；  
4. 见证可区分「断网 OFFLINE」与「经网关受控出站」（见 E*）。

### 3.3 威胁与爆炸半径

| 威胁 | 爆炸半径 | 缓解方向（设计层，非实现） |
| :--- | :--- | :--- |
| **网关被攻陷**（RCE/逻辑漏洞） | 可读宿主侧 Key、伪造上游请求、可能对容器投毒响应；若网关与 Daemon 同进程则接近「Daemon 全陷」 | 最小权限；G3/G1 缩小共命运；Key 用 OS 密钥环/独立用户；会话级短时令牌 |
| **凭据泄露** | 供应商账号被盗用、额度被刷 | C1；禁止 C2 作为沙箱默认；日志红acted；轮换 |
| **白名单绕过** | SSRF、DNS rebinding、HTTP 连接复用、CONNECT 隧道、IPv6/别名 | 网关自己做上游连接（容器不到公网）；钉死上游 IP/SNI；禁 CONNECT；W2/W3 |
| **容器逃逸后打网关** | 本机端口上的网关成跳板 | 网关鉴权绑定 contract/nonce；loopback + Unix socket；防火墙仅桥接 |
| **伪造成站见证** | 证据显示经网关但实际直连或未调用 | 网关签名的 egress 摘要；Daemon 与网关共享的会话 ID 与 Nonce 绑定 |
| **混淆 MCP gateway** | 运维误开「gateway」权限以为已有 MODEL_GATEWAY | 命名与文档隔离（本报告 §1.6） |

### 3.4 与阶段 1 边界

阶段 1 证明「DENY 下无出站」。阶段 2 **引入一条受控通道**，必然扩大攻击面；收益是沙箱内可做模型驱动闭环而不把供应商 Key 塞进容器。是否值得，见 Q2。

---

## 4. Q2：是否现阶段立施工卡？

**结论：选项未选定前不立施工卡；选定后值得立（估算 L 起）。不勉强「立即开工实现」。**

理由：

1. **缺口真实**：无 MODEL_GATEWAY 则 `SANDBOX_ENFORCED`+DENY 下容器内模型 API 不可达；与「模型驱动端到端改文件」冲突（P-434 已写明）。  
2. **但依赖拍板**：G*/C*/W*/E* 未选时立施工卡易空转（卡面 Q1/Q2 默认）。  
3. **与四阶段规划一致**：阶段 1 已关闭（P-470）；阶段 2 是下一候选；**不是**否认长期价值。  
4. **若 Tina 暂不需要沙箱内模型出站**：可继续 L172 挂账，不立施工卡——同样诚实。

**回写可用挂账建议文案（本 PR 不改 ledger）**：

> 阶段 2 MODEL_GATEWAY：评估见 `p1-49-model-gateway-eval.md`；设计选项 G1/G2/G3 × C1/C2 × W1/W2/W3 × E1/E2/E3 **未选定**；与 `EXPLICIT_TARGETS`（阶段 4）**不混同**；**选定前不立施工卡**；选定后施工估算 **L** 起（Daemon 宿主代理+C1+W1+E1 子集）。不宣称 MODEL_GATEWAY 已建立。

---

## 5. Q3：阶段 3 / 4（只挂账，不并入）

| 阶段 | 主题 | 本卡态度 |
| :---: | :--- | :--- |
| **3** | DEPENDENCY_FETCH（受控拉依赖） | **只挂账**；不设计、不施工 |
| **4** | 通用受控出口 / **`EXPLICIT_TARGETS` 兑现** | **只挂账**；不把本评估写成已兑现；不与 MODEL_GATEWAY 混核销 |

---

## 6. 明确排除（本 PR / 本卡遵守）

- 不改任何产品 / 测试代码；不引入代理或 sidecar 代码。  
- 不实现 MODEL_GATEWAY；不宣称已建立。  
- 不升格独立证据；不推翻 P-392；不宣称产品验收或端到端闭环已稳定。  
- 不提前核销 ledger（含 L172/L171/L153/L161/L162/L163/L169）；不把 TASK-P1.49 标为 `COMPLETED`。  
- 不选定实现方案（Q1）。  
- 不把阶段 3/4 并入本卡。  
- 不动现场 Daemon 3002/3003/3005–3012；不拉/重置 `/Users/tina/IDE`；不拷 `.stagent/` 或密钥；#344 不动。

---

## 7. 本 PR 取舍说明

- **本评估 PR**：仅新增本文件 `docs/ledger/p1-49-model-gateway-eval.md`（对齐 #625「只落报告」）。未建 `p1-49-evidence/`（本卡为设计评估、无新运行时探针；阶段 1 证据仍见 `p1-48-evidence/`）。  
- **留给完工回写 docs PR（预占 P-472 正式 changelog 条）**：changelog / 版本头可见序号 / 矩阵 / 索引 / Sprint、active 状态与 ledger L172「评估完成 · 设计选项挂账」、是否立施工卡——**按 Tina 对 Q2/选项的拍板如实写**；卡面 `NEW_TASK`→`COMPLETED` 仅在回写。  
- `git diff --name-only base...HEAD -- . ':!docs/**'` 必须为空。  
- 编号核对：changelog 顶条仍为 `## P-471`（第 455 条 / 可见 `286.`）；无标题 `## P-285` / `## P-286` / `## P-472`。**P-285 未占用、不改号**。可见序号与历史 P 号无关。

---

## 8. 操作记录

- 操作者：由我执行。  
- 只读直读；未改 readonly 列表中的产品文件。  
- 未自行合入；未使用 `--admin`。  
