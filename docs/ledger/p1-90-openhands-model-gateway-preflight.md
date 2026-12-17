# TASK-P1.90 · OpenHands MODEL_GATEWAY 接线前技术预检报告

> **状态（2026-12-16）**：`IN_PROGRESS`。已建立 mock-only 测量脚本、专用 Gateway mock child 与单元测试；**尚未执行固定镜像 Docker 实测**。当前执行容器没有 Docker CLI / Engine，因此 P190-A～P190-C 均不登记 PASS，也不把测试夹具或 P1.67 raw HTTP 结果升格为真实 OpenHands 请求证据。
>
> **授权边界**：Tina 已批准按 #754 的既定范围合入文档并启动 P1.90 mock-only 预检。#754 已于 2026-12-16 squash merge，提交 `fe9c157129022d5984e79d16220876c03ea876fa`。本报告对应分支 `task/p1-90-openhands-gateway-preflight`。不修改 P1.81，不授权 P1.91，不使用真实供应商端点、凭据或计费调用。

## 1. 固定目标与已知代码事实

固定镜像（不可使用 tag / latest）：

```text
ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6
```

当前 main 代码事实：

1. `openhandsSandboxDispatchFactory` 创建 `OpenHandsSandboxAdapter` 时未传入 `modelGateway`；本任务不改该生产接线。
2. `OpenHandsSandboxAdapter` 已有可选 `modelGateway` 配置，能在启用时不挂载容器侧供应商 Key，并提供 `LLM_BASE_URL` / UDS 指针；但 `buildArgv()` 没有预设 `--override-with-envs`。
3. `ModelGatewayChildHost` / child entry 可通过 stdin 接收配置并启动 UDS Gateway 子进程；API key 不经 argv / 子进程 env。
4. `ModelGatewayProxy` 对入站 Authorization 做剥离，再按宿主 Gateway Key 覆盖为 Bearer；目标域名按精确 allowlist 检查。
5. Docker Host 已有 UDS socket bind mount 接口，P1.67 已验证 UDS raw HTTP allow/deny 和 `NetworkMode=none`；但 P1.67 不是 OpenHands/LiteLLM 模型客户端实测。

因此本次必须分辨两件事：**raw HTTP 可达不等于 LiteLLM 已正确读取配置**；**适配器预留字段不等于 Registry 已实际接线**。

## 2. 本轮新增的验证工具

| 文件 | 用途 | 边界 |
|---|---|---|
| `scripts/manual/p190-openhands-gateway-preflight.mts` | 拉取/核对固定 digest、读取该镜像自己的 CLI help、启动 TCP→UDS bridge、执行真实 headless 请求及负例 | 只在 Docker `NetworkMode=none` 中运行固定镜像 |
| `scripts/manual/p190-openhands-gateway-child.mts` | 测试专用 Gateway child，返回有效 OpenAI-compatible Chat Completion / SSE | 不替换生产 child entry；只提供本地 mock |
| `tests/unit/p1-90-openhands-gateway-preflight.test.ts` | 验证 CLI 参数解析、配置模式选择、mock completion 与无密钥观察记录 | 不冒充固定镜像集成验收 |
| 本报告 | 记录事实、证据等级、未验证项和收官条件 | 未验证内容明确标为未运行 |

脚本不从当前在线文档推断 OpenHands 0.59.0 的参数。它会先运行固定镜像内的 `python -m openhands.core.main --help`：若输出确实包含 `--override-with-envs`，才使用环境覆盖模式；若没有，则采用该镜像 help 所支持的配置文件方式。没有确认的 flag 不会硬塞给旧版 CLI。

## 3. 设计中的 mock-only 请求路径

```text
OpenHands 0.59.0 / LiteLLM（容器内）
        |
        | TCP 127.0.0.1:43123
        v
容器内 stdlib TCP → UDS bridge
        |
        | bind-mounted Unix socket
        v
ModelGatewayChildHost
        |
        v
ModelGatewayProxy
        |
        | 本地 mock forward（非公网、非真实供应商）
        v
OpenAI-compatible mock completion
```

隔离约束：

- Docker 固定 `--platform linux/arm64`、`--network none`、`--cap-drop ALL`、`no-new-privileges`。
- bridge 只监听容器内 loopback；不开放宿主 TCP 端口。
- 容器只挂载临时 Worktree、bridge 脚本和 Gateway UDS；不挂载 `.stagent/`、用户仓库、真实 secret 文件或 Docker socket。
- 容器内只使用专用假 sentinel；Host Gateway Key 只由现有 child host 经 stdin 交给宿主 child，不进入 Docker argv / env。
- Mock 观察文件仅记录 method、path、model、消息数、host key 是否正确覆盖、container sentinel 是否仍出现在转发 headers 等字段；不记录 key 值、Authorization 原文或请求内容。
- Mock 返回合法 `chat.completion` JSON；若请求 `stream=true`，返回对应 SSE chunk 与 `[DONE]`。

预期负例包括：allowlist 外域名返回 403；杀死 Gateway child 后 UDS 不再可连；不挂载 UDS 时相同 OpenHands 请求失败；独立网络探针在 `NetworkMode=none` 下失败。任何需要放宽容器网络或允许直连的情况都按卡面停工。

## 4. 当前实际执行情况与证据等级

| 项目 | 本轮结果 | 证据分类 |
|---|---|---|
| #754 文档 PR | 已合入，commit `fe9c1571` | GitHub 合并事实 |
| P1.90 独立分支 | 已建立 | GitHub 分支事实 |
| 固定镜像目标 digest | 已写入脚本 | 规格/配置，不是本轮镜像实测 |
| 0.59.0 CLI help 与环境覆盖 | 未运行 | 需要目标 Docker image |
| 实际 OpenHands/LiteLLM chat-completion 经 UDS | 未运行 | 需要目标 Docker image |
| Host Key 覆盖 / sentinel 不泄露 | 单测夹具已写，未执行 | 待 CI；不是端到端证据 |
| allowlist / child death / no Gateway / no-egress | 手工脚本已写，未执行 | 待 Mac Docker Desktop 现场运行 |
| typecheck / docs check / 单测 | 待 PR CI | 当前尚无 CI 结果 |

本轮执行环境检查结果为 `docker: command not found`，没有 Docker Engine。因此未拉取/inspect 镜像、未启动容器，也未运行 LiteLLM 请求。该环境限制不构成对用户 Mac Docker Desktop 的推断。

## 5. 尚未关闭的 DoD

- **P190-A — OPEN**：必须在精确 digest 容器中读取实际 CLI help，并记录 model / base URL / API Key 的真实取值路径及 `--override-with-envs` 是否存在与生效。
- **P190-B — OPEN**：必须观察到 OpenHands/LiteLLM 自己发出的 `/chat/completions` 请求到达 UDS Gateway mock。raw curl、直接 Node HTTP 或单测都不满足。
- **P190-C — OPEN**：必须从真实容器检查 NetworkMode、挂载、argv/env/log、Bearer 覆盖、allowlist deny、Gateway/socket down、无直连回退。
- **P190-D — OPEN**：新增单测、TypeScript、Docs CI 尚待运行。
- **P190-E — OPEN**：需要用实测结果冻结 P1.91 的逐文件施工范围、配置、生命周期、失败码和测试矩阵；若任何关键项失败，写明阻塞与替代方案。**本轮不创建或授权 P1.91。**

## 6. 后续施工边界（当前仅为候选，不是授权）

> **文件范围尚未冻结**：P190-A～P190-C 的固定镜像现场证据均未取得。下表是基于当前 main 源码事实的候选分层，不是 P1.91 施工合同；最终 writable / readonly 必须由真实 Docker 结果修订，并由 Tina 对新任务另行授权。

| 路径 | 候选处理 | 当前依据 / 限制 |
|---|---|---|
| `daemon/worker/default-worker-registry.ts` | 候选 writable | 当前 `openhandsSandboxDispatchFactory` 未向适配器传入 `modelGateway`；仅在 P1.90 证明客户端配置与 UDS 路由可行后考虑最小传递。 |
| `daemon/worker/cli-host/openhands-adapter.ts` | 候选 writable | 已有 `modelGateway` options、Key 不入容器与 socket 指针逻辑；是否需补模型名 / Base URL / env 覆盖参数，必须以固定镜像实测为准。 |
| `daemon/worker/cli-host/docker-container-host.ts` | 默认 readonly，条件性复核 | 当前已有 UDS bind mount 与 DENY / `NetworkMode=none`；仅当实测证明现有接口不足，才在新卡中列为候选修改。不得放宽网络策略。 |
| `daemon/worker/cli-host/model-gateway-child-host.ts` | 默认 readonly / 复用 | 已有独立 child 生命周期、stdin 配置、健康检查和 socket 清理；若生命周期负例暴露具体缺陷，再另行评审。 |
| `daemon/worker/cli-host/model-gateway-child-entry.ts` | 默认 readonly / 复用 | 现有生产 child entry 复用 `ModelGatewayProxy`；P1.90 mock child 不替代它。 |
| `daemon/worker/cli-host/model-gateway-proxy.ts` | readonly / 复用 | 现有精确 allowlist 与 Bearer 覆盖实现；P1.90 不修改代理策略。 |
| `daemon/worker/worker-dispatch.ts` | readonly | 除非新证据证明派工 context 无法承载所需 options，否则不改派工主路径。 |
| `daemon/server.ts` | readonly | P1.90 未发现需要新增监听或 server lifecycle；不得为 Gateway 新开监听。 |
| `daemon/worker/sandbox/container-host.ts` | readonly | 继续使用现有容器 Host 约束，不放宽隔离。 |
| `tests/unit/openhands-sandbox.test.ts` | P1.91 候选测试扩展 | 在新授权后补充 Registry / adapter 注入的回归测试。 |
| `tests/unit/p1-67-model-gateway-wiring.test.ts` | P1.91 候选测试扩展 | 在新授权后扩展已有 lifecycle / UDS wiring 测试，不追改既有基线结论。 |
| `tests/integration/p1-91-openhands-model-gateway.test.ts` | P1.91 候选新建 | 应覆盖真实 OpenHands/LiteLLM 客户端、mock upstream、secret inspection、allowlist deny、Gateway crash 与 no-direct-fallback。 |
| `docs/ledger/p1-91-openhands-model-gateway-wiring.md` | P1.91 候选新建 | 记录独立验收证据；只有 P1.90 全部通过且新任务获批后才创建。 |

P1.90 阶段以上生产路径全部仍属 readonly。本任务当前阻塞为：没有可用 Docker Engine 的执行环境，故目标 ARM64 digest 未运行；P190-A / B / C 的真实 CLI、LiteLLM 请求和隔离负例证据缺失。替代方案不是放宽出站网络或回退直连，而是由用户在 Mac Docker Desktop 执行固定镜像 mock-only 脚本；若该路径仍不能通过，则停止并记录具体失败，不施工 P1.91。


若 P190-A～P190-D 全部通过，建议 P1.91 只考虑以下后续实施面，并在新卡中按实测修订：

- 将已验证的 `modelGateway` options 从受控派工 context 传入 OpenHands adapter。
- 为 Gateway child 生命周期、UDS mount 和容器启动/停止建立严格配对；无 Gateway / socket down 必须 BLOCKED，不可回退。
- 只允许一个 OpenAI-compatible + Bearer 上游；模型 Base URL 必须指向容器内 TCP→UDS bridge。
- 供应商 Key 留在宿主 Gateway；容器只有假 sentinel / 网关指针；精确 allowlist 不得放宽。
- 增加实际 OpenHands/LiteLLM 客户端端到端测试、secret inspection、NetworkMode、allowlist deny、Gateway crash 和 no-direct-fallback 负例。
- 不在首卡纳入 Anthropic `x-api-key`、其他供应商认证协议、多供应商路由或默认启用 Gateway。

以上是候选实施边界，只有 P1.90 报告通过后才可写成 P1.91 合同，并另行取得 Tina 的开工授权。

## 7. 状态结论

**TASK-P1.90 保持 `IN_PROGRESS`。** #754 已完成合入；mock-only 脚本、child mock 和单测夹具已落盘；固定镜像 / 真实 LiteLLM 路由仍没有执行证据。TASK-P1.81 不改状态、不并入本任务；TASK-P1.91 尚未立卡、未获施工授权。
