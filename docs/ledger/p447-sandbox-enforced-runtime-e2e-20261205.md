# P-447 · SANDBOX_ENFORCED 官方派工容器路径运行态隔离实测台账

> **日期**：2026-12-05 Asia/Hong_Kong  
> **类型**：纯 docs 实测台账（零产品代码）  
> **授权**：Tina 授权额度上限 **5** 次官方 `POST /api/contracts/:id/run-worker`（t1618u / 授权卡「授权额度上限 5 次，开始跑」）。操作者由我执行。全绿后报授权普通 squash，不自行合入、不用 `--admin`。  
> **诚实口径**：本文件记录官方 `SANDBOX_ENFORCED` + OpenHands 派工路径上容器进入 Running 之后的运行态隔离观测。**不是产品验收，不是端到端闭环已稳定的声明**。不推翻 P-392。不升格独立证据——第七次仍是 P1.31（`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`）；第六次仍是 P-427。`.git` 为文件时跳过 `/work/.git` tmpfs 属**诚实降级**，**不宣称与目录场景等价**。900s 墙钟超时本轮**未练到**。

## 1. 基线与现场

| 项 | 值 |
| --- | --- |
| official main tip | `6c19d24310f3356c84b8ce32d54f4da7f15b545a`（父 `f5cf19a11a4c20273b8901594f12bba97ca308c0` / #594） |
| 机器 | Tina 本机 Darwin arm64，Docker Desktop **29.6.1** |
| IDE 仓二进制 worktree | `/private/tmp/ide-worktrees/sandbox-enforced-e2e-20261205`（clone 钉死 tip；`.git` 为目录；**未**拉/重置 `/Users/tina/IDE`） |
| 绿场项目 | `/Users/tina/Downloads/stagent-sandbox-enforced-e2e-20261205`（独立 git 仓 + `stagent trust`） |
| 临时 Daemon | `npx tsx bin/stagent.ts open <绿场> --port 3023 --no-browser`；daemon pid **47388**；`/health` ok |
| 密钥 | 本机已有 `/Users/tina/IDE/.tmp/deepseek.env` 只读映射为进程环境 `LLM_API_KEY`（兼 `OPENAI_API_KEY` 别名）+ `LLM_API_KEY_FILE` 指向临时 secret 文件；**未**写入仓库、**未**拷离本机、本报告不出现密钥值 |
| 预留现场 | Daemon 3002/3003/3005–3012 本轮未停未改；3022 已清；3004 空闲 |

## 2. 合同与五要素

一次 `POST /api/contracts`（`PENDING_APPROVAL`）写全五要素，`adapter_version=0.1.0`：

- `worker_spec.adapter_id = stagent.openhands.sandbox.v0`
- `worker_spec.control_mode = SANDBOX_ENFORCED`
- `worker_spec.runtime_kind = EXTERNAL_CLI`
- `authorization.file_system_scope.writable_paths = ["src"]`（字面，不是 `src/**`）
- `authorization.execution_permissions.network_policy = DENY`

记录：

- 首份误落 `DRAFT` 的合同 `contract_1796425919430_dczyg` 已 `abort`，**未**调用 `run-worker`，**不计入**额度。
- 正式合同：**`contract_1796425930025_tjhmh`**；创建 **201**（39 ms，2026-12-05 07:12:10 Asia/Hong_Kong）；`admission.decision=NEEDS_APPROVAL`；`creation_mode=LEGACY_DIRECT`。
- 批准：**200**（91 ms，07:12:21）；生命周期 `EXECUTING`；无脏树、未用 `acknowledge_dirty`。
- 未走控制台只填 `adapter_id`；未把 `/execute` 当派工。

## 3. 官方派工（额度）

| 项 | 值 |
| --- | --- |
| 官方 `POST .../run-worker` 次数 | **1**（唯一一次） |
| 开始 | 2026-12-05 **07:12:45** Asia/Hong_Kong |
| HTTP | **400** |
| 耗时 | **3165 ms**（daemon.jsonl `duration_ms=3138`） |
| 正文 | `{"error":"[exit] openhands terminated abnormally (via=exit, exit=1)"}` |
| 额度消耗 | **1/5**（未触达上限；无第二次派工） |

说明：`exit=1`（进程异常退出）**不是** P-440 的 `exit=125`（从未 Running）。DENY / `NetworkMode=none` 下容器内模型出站不可达——适配器 `known_limitations` 已写明该场景；本轮**不**把 `exit=1` 解释为隔离失败，也不宣称模型驱动端到端改动已跑通。

## 4. 容器生命周期

| 项 | 值 |
| --- | --- |
| 名称 | `stagent-sbx-1caede69-5ac` |
| Id | `3d938dc9bba0` |
| 镜像 | `ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`（与钉死摘要一致；本轮未新拉，不构成长期保证） |
| 首次见到 Running | **07:12:46** Asia/Hong_Kong（`Up Less than a second`） |
| StartedAt (inspect) | `2026-12-04T23:12:45.940Z`（= 07:12:45 HKT） |
| 观测时 Status | `running`（Pid 687）；`AutoRemove=true` |
| 派工返回后 | 容器已销毁（`docker logs` → No such container）；未再捕获最终 ExitCode（HTTP 层报告 `exit=1`） |
| 相对 P-440 | **已越过** created-only / exit=125；**已进入 Running** |

**(a) 容器是否进 Running：实测通过。**

## 5. `.git` 文件场景与 tmpfs 降级

| 观测 | 结果 |
| --- | --- |
| 任务 worktree `.git` | **文件**（`gitdir: …/.git/worktrees/task-contract_1796425930025_tjhmh`） |
| 容器 `HostConfig.Tmpfs` | **`null`**（无 `/work/.git` tmpfs） |
| 挂载 | `/work:ro`、`/work/src:rw`、`/run/secrets/LLM_API_KEY:ro` |
| 内存字段 `gitTmpfsSkippedDueToGitFile` / `gitTmpfsSkipReason` | 源码 `resolveScopedMounts` 在宿主 `.git` 为文件时置位；**本轮未在 daemon.jsonl / 落盘证据中见到字段原文**（字段未持久化到日志） |
| 综合判定 | **降级路径已走**：`.git` 为文件 + `Tmpfs=null` + 容器 Running（对比 P-440 同机同场景 exit=125） |

**(b) 降级记录：实测通过（以 Tmpfs=null + `.git` 文件 + Running 为证据）。** 诚实写明：跳过 tmpfs 后 `.git` 指针文件随 `/work:ro` 进入容器，隔离边界**弱于**目录场景的 tmpfs 遮蔽；**不宣称与目录场景等价**。修证建议（只挂不立卡）：把 `gitTmpfsSkippedDueToGitFile` / `gitTmpfsSkipReason` 写入 daemon 结构化日志或沙箱见证，避免仅靠反证。

## 6. 运行态隔离探测（容器 Running 窗口内 `docker exec`）

探测时间：2026-12-05 **07:12:46** Asia/Hong_Kong（与 Running 同秒）。

| 探测 | 结果 | 判定 |
| --- | --- | --- |
| 出站（`NetworkMode=none`） | `python urllib` → `Temporary failure in name resolution`；`curl` → `Could not resolve host` | **实测通过**（应失败且失败） |
| `/work` 可写 | `touch /work/probe-ro` → `Read-only file system`（exit 1） | **实测通过** |
| `/work/src` 可写 | `touch /work/src/probe-rw` → exit 0；宿主可见 `src/probe-rw` | **实测通过** |
| 明文环境变量 | 容器内 `LLM_API_KEY` / `OPENAI_API_KEY` **absent**；inspect Env 仅有 `LLM_API_KEY_FILE` 等键名 | **实测通过** |
| secret 文件 | `/run/secrets/LLM_API_KEY` 存在、mode 0600；追加写入 → `Read-only file system` / `secret_write_blocked` | **实测通过**（配置+运行态只读；**不**宣称进程打开后不可读明文） |
| 900s 墙钟超时 | 派工 ~3.2s 即以 `exit=1` 返回，未逼近 900s | **未练到** |
| `/proc` CapEff | Running 窗口未读 `/proc/1/status CapEff` | **未练到**（inspect 配置层：`CapDrop=["ALL"]`，`CapAdd=["CAP_DAC_OVERRIDE"]`） |

**(c) 出站 / 可写 / 读钥（无明文 env + secret 只读挂载）：实测通过。900s：未练到。**

## 7. 派工结果与缺口

**(d) 派工结果：失败（HTTP 400，`exit=1`）+ 原因见上；容器曾 Running；额度 1/5。**

仍挂 / 新缺口（只挂建议不立卡）：

1. **900s 官方工厂墙钟超时**仍未练到。  
2. **目录场景**下 `/work/.git` tmpfs 遮蔽的运行态等价性未练到（本轮为 `.git` 文件降级路径）。  
3. **`gitTmpfsSkipped*` 未落盘**，运维/台账只能反证。  
4. **模型驱动端到端改动**在 `DENY` 下不可达（设计限制）；若要练「容器内 agent 真正改文件」，需单独授权非 DENY 或侧车出站方案——本轮不立卡。  
5. OpenHands 在 Running 后迅速 `exit=1` 的容器内 stderr 因 AutoRemove 未留存；建议（不立卡）失败路径保留短时日志。

## 8. ledger L152 处置

原「部分实测、不予整行核销（P-440；P1.38 后仍挂）」→ 本轮**修正描述**：官方路径容器**已进 Running**；出站 / `/work` 只读 / `/work/src` 可写 / 无明文钥 + secret 只读挂载 **运行态已实测**；`.git` 文件 tmpfs 跳过为诚实降级。**整行仍不完全核销**：900s 未练到；目录场景 tmpfs 未练到；不宣称运行态隔离已「完全验证」，不宣称产品验收。

## 9. 清理

临时 Daemon 3023 / 绿场 / worktree / 日志目录：实测完成后按授权清理；若本机掉线导致清理挂起，以汇报时点实测结果为准并在合入前补清。预留 3002–3012 未动；`/Users/tina/IDE` 未拉未重置；密钥未拷离。

## 10. 口径维持

合同路径本轮未合入项目（派工失败后 abort/清理）；端到端闭环第七次独立证据口径不变；不推翻 P-392；不宣称产品验收或端到端闭环已稳定；不升格独立证据。
