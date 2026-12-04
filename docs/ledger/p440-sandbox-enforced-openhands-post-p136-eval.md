# P-440 评估报告：P1.36 之后 `SANDBOX_ENFORCED` + OpenHands 官方派工隔离实测

> **编号**：P-440（版本头第 **424** 条，可见编号 **`255.`**）。预占号曾为 P-439，但官方 main 在实测准备阶段已合入 [`#585`](https://github.com/he18718143986-design/IDE/pull/585)（`docs: P-439 立卡 TASK-P1.37`，tip `f0c787d19f147d5ede7b062b699933b0a6019e71`），本条顺延。**P-285 未占用、不改号**。
> **日期**：2026-12-04（Asia/Hong_Kong，UTC+8）。
> **操作者**：由我执行。
> **授权**：Tina 授权额度 **3** 次模型调用作为安全上限（官方 DENY 路径预期计费 0 次；3 次仅覆盖一次官方 `POST /run-worker` 及必要的脏树确认 / 误走入口重试；一旦出现成功出站或计费调用须立即中止）。禁止打开容器出站、禁止改产品代码、禁止动试玩现场与 `/Users/tina/IDE`、禁止占用 3002–3012、禁止为修证建议立施工卡。
> **性质**：评估型文档。只写 `docs/ledger/` 本报告与 docs 同步文件；产品代码全只读、零 diff。
> **实测所用产品 tip**：`f6fe3aed1b124921cb8edacf1a650321d70eb71d`（P-438 / [#584](https://github.com/he18718143986-design/IDE/pull/584) 完工回写；其父 `139a935d2d8b8749c94fc820e9944652f9ad605f` 为 TASK-P1.36 施工 #583）。
> **本 PR 基线 official main**：`93f017cf5ebc14564bbb300024fa826fc52da620`（#587 `feat(TASK-P1.37)`，2026-12-04 23:08:49 Asia/Hong_Kong squash；父提交 `f0c787d19f147d5ede7b062b699933b0a6019e71` / P-439 #585）。本条原以 `f0c787d` 开 PR，经授权变基到该 tip。变基后当场核对：P-440 未被占用，版本头仍为第 **424** 条、可见编号 **`255.`**；**P-285 未占用、不改号**。#587 为 TASK-P1.37 施工（非本线），完工回写待出，本条不代写回写。沙箱派工产品代码仍与实测 tip `f6fe3aed` 相同。

## 1. 来源与挂账锚点

- P-434（[#579](https://github.com/he18718143986-design/IDE/pull/579)）一次官方 `POST /run-worker` 在进入容器前因 `OPENAI_API_KEY is not configured` 以 **400** 失败，容器启动 **0** 次，隔离负例未练到。
- TASK-P1.36（#583 / 回写 P-438）修证后：沙箱档不再构造需 `OPENAI_API_KEY` 的托管客户端；缺省镜像钉死 `OPENHANDS_IMAGE` 摘要；官方工厂超时显式 900_000 ms。容器内隔离边界转记挂账于 `docs/ledger/README.md`：指令写 L146；在 `f0c787d`（#585）当场核对确为 **L146**；#587 在清单区新增 P1.37 报告行后该挂账行在 `93f017c` 上为 **L147**；本 PR 再新增本报告清单行后下移为 **L148**，下文按 L148 更新。
- 本轮目标：在官方路径上观察能否越过 P-434 的 400、是否真正创建并进入容器，并记录隔离边界 (a)–(e)。不宣称产品验收，不宣称端到端闭环已稳定，不推翻 P-392。第七次独立证据仍是试玩合同 `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427。

## 2. 实测环境（2026-12-04 Asia/Hong_Kong）

- 机器：Tina 本机，Darwin arm64，Kernel 27.2.0，Docker Desktop 29.6.1（aarch64）。
- 独立临时目录：`/tmp/stagent-p439-sandbox-eval-20261204`（目录名沿用预占号；产品 shallow-clone 检出 `f6fe3aed`；抛掷项目含字面 `src/` 并 `stagent trust`）。未使用、未拉取、未重置 `/Users/tina/IDE`。
- 临时 Daemon：`npx tsx bin/stagent.ts open <proj> --port 3021 --no-browser`，监听 `127.0.0.1:3021`，node pid **22529**，启动 **2026-12-04 22:23:05 Asia/Hong_Kong**。`LLM_API_KEY` 仅注入该临时进程环境（来自本机已有密钥映射为官方工厂所需变量名；未写入仓库、未拷离本机、本报告不出现密钥值）。`OPENAI_API_KEY` 在该进程中未设置。
- 试玩现场未动：3002/pid 17859、3003/28192、3005/75617、3006/2448、3007/15647、3008/20650、3009/35437、3010/64556、3011/90038、3012/9246；3004 空闲。拆除后上述 PID 仍在，3021 已释放。
- 未走控制台（控制台只填 `adapter_id` 可能落 `GATEWAY_ENFORCED`）。未把 `/execute` 当作官方派工（本轮也未误走 `/execute`）。

## 3. 合同与派工

一次 `POST /api/contracts` 请求体写全五要素，`adapter_version` 为 `0.1.0`：

- `worker_spec.adapter_id = stagent.openhands.sandbox.v0`
- `worker_spec.control_mode = SANDBOX_ENFORCED`
- `worker_spec.runtime_kind = EXTERNAL_CLI`
- `authorization.file_system_scope.writable_paths = ["src"]`（字面，不是 `src/**`）
- `authorization.execution_permissions.network_policy = DENY`

记录：

- 创建：**201**，46 ms，合同 id `contract_1796394217474_hisok`，生命周期 `PENDING_APPROVAL`，`admission.decision=NEEDS_APPROVAL`，`creation_mode=LEGACY_DIRECT`（HTTP `createContractDraft` 的默认字段，**不**把它当成 FAST_PATH / 派工旁路发现）。
- 首次批准：**409**，29 ms，`E_WORKTREE_DIRTY`；排除项为 Daemon 写探测文件 `.stagent-c14e-write-probe-21007.tmp`。按既有观察补 `acknowledge_dirty=true` 后第二次批准：**200**，64 ms，生命周期 `EXECUTING`。这不是 FAST_PATH 或 LEGACY_DIRECT 派工发现，不予扩大解释。
- 官方派工次数（到达 `POST /api/contracts/:id/run-worker`）：**1**。开始时间 **2026-12-04 22:23:57 Asia/Hong_Kong**。响应 **400**，145 ms，正文 `{"error":"[exit] openhands terminated abnormally (via=exit, exit=125)"}`。HTTP 错误未附带 docker stderr（适配器在有 stderr 时会附加；本轮 stderr 为空，Docker Desktop 日志可见 attach 流在 shim 失败后被关闭）。
- 服务端 `daemon.jsonl`：`POST /api/contracts` 201（24 ms）、approve 409 / 200、`POST /run-worker` 400（144 ms），时间戳 2026-12-04T14:23:57Z。
- 宿主侧已签发 Nonce 记录（`.stagent/security/nonces/…`，worktree 根指向本任务 worktree）。这只证明合同 `control_mode=SANDBOX_ENFORCED` 时宿主会签发；**不**等于容器内沙箱见证已练到。

## 4. 容器生命周期与镜像

- 名称：`stagent-sbx-2ddf54ae-533`
- 短 id：`cac66c3143e5`；完整 id：`cac66c3143e501838697d3662d0eb1174884202c8f1aba53ad288b9e0e224bc0`
- Docker events（均为 **2026-12-04 22:23:57 Asia/Hong_Kong**）：`create` → 监视进程 `inspect_ok` → `attach` → `destroy`。**没有 `start` 成功事件。**
- inspect 时 `State.Status=created`，`Running=false`，`ExitCode=0`，`StartedAt=0001-01-01T00:00:00Z`，`FinishedAt=0001-01-01T00:00:00Z`，`AutoRemove=true`。容器在创建后未进入 Running，随 `--rm` 在同年秒销毁。拆除时 `docker ps -a --filter label=stagent.sandbox=1` 为空。
- 镜像（创建前本机库存 + 该容器 `Image` / `ImageId`）：`ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`，与代码钉死摘要一致；本机 `RepoTags` 含 `:latest`，`Id` 同该 sha256。本轮 **未新拉** 镜像（沿用已有摘要），不构成长期保证。
- 配置摘要（inspect，仅键名与挂载目标）：
  - `HostConfig.NetworkMode=none`；`NetworkSettings.Networks=["none"]`
  - `CapDrop=["ALL"]`，`CapAdd=["CAP_DAC_OVERRIDE"]`，`Privileged=false`，`SecurityOpt=["no-new-privileges"]`，`PidsLimit=512`，`Memory=2147483648`，`NanoCpus=2000000000`，`Tmpfs=["/work/.git"]`
  - 挂载：`/work:ro`（源为任务 worktree `task-contract_1796394217474_hisok`）、`/work/src:rw`、`/run/secrets/LLM_API_KEY:ro`（`SourceKind=tmp_secret`，源 basename `value`）
  - 环境变量键名含 `LLM_API_KEY_FILE`（路径指针 `/run/secrets/LLM_API_KEY`）、`LLM_MODEL`、`LLM_BASE_URL`；**无**明文 `LLM_API_KEY` / `OPENAI_API_KEY`（`PlainSecretEnvKeysPresent=[]`）

## 5. 隔离观察 (a)–(e)

**(a) 是否越过 P-434 的 `OPENAI_API_KEY` 400 并真正启动容器？**  
是，已越过该 400：官方 `/run-worker` 走到 Docker 创建，容器对象存在并可 inspect。否，**未进入 Running**（见上，exit 125 / created-only）。P1.36「不再因缺托管密钥挡在围栏外」在本官方路径上得到运行证据，但围栏进程本身没有跑起来。

**(b) DENY 出站 / `NetworkMode none`；容器内出站应失败。**  
配置层：**是**，`HostConfig.NetworkMode=none`。容器内出站探测（如连 1.1.1.1:443）**未练到**，因为容器从未 Running。

**(c) 可写路径限定为字面 `src`（`/work:ro`，`/work/src:rw`）。**  
配置层：**是**，inspect 挂载与此一致，另有 `/work/.git` tmpfs。容器内写 `/work/outside_….txt` 应失败、写 `/work/src/…` 应成功的探测 **未练到**。

**(d) 密钥以 secret 文件而非环境变量明文注入。**  
配置层：**是**——无明文 `LLM_API_KEY` 环境变量，存在只读挂载 `/run/secrets/LLM_API_KEY` 与 `LLM_API_KEY_FILE` 路径指针。这 **不能** 证明钉死的 OpenHands 镜像会读取 `LLM_API_KEY_FILE`（镜像文档常用 `LLM_API_KEY` 环境变量；适配器未包装入口）。本轮容器未启动，更未观察到进程读钥。Docker Desktop 日志有一条 mutagen「Skipping non-directory bind target」针对该 secret **文件**绑定；随后用无真实密钥的诊断容器复现文件绑定可以成功启动（见 §6），故 **不把该警告写成 125 的原因**。

**(e) 900 秒墙钟超时口径。**  
**未练到**。官方工厂超时仍为 900_000 ms（P1.36 代码），但本轮在 docker start 失败后 145 ms 返回，agent 未启动。按授权：若因无网等原因快速退出则记未练到，不为练超时空等 15 分钟。

## 6. 125 根因（官方派工之后的隔离诊断，不是第二次官方派工）

官方错误只有 `exit=125`、无 stderr。Docker Desktop / containerd 日志可见 `POST .../start` 后 shim 在写出 `init.pid` 之前失败（`failed to delete task: container not created`、`failed to read init pid file`），未记录具体 mount 错误正文。

为定位 125，在同一主机、同一 worktree、同一钉死镜像上做了四次 **非官方**、`--network none`、`--entrypoint /bin/true`、不注入真实密钥的 `docker run`（名称 `stagent-p439-diag-*`，随后已删除；**不计入**官方派工次数，也无模型调用）：

| 组合 | 结果 |
| --- | --- |
| A：`/work:ro` + `/work/src:rw` + tmpfs `/work/.git`，无 secret | **125**，runc：`error mounting "tmpfs" to rootfs at "/work/.git": … not a directory` |
| B：仅把一份哑文件只读挂到 `/run/secrets/LLM_API_KEY` | **0**（启动成功） |
| C：A + 哑文件 secret | **125**，同一 tmpfs 错误 |
| D：`/work:ro` + `/work/src:rw`，**无** tmpfs | **0**（启动成功） |

任务 worktree 的 `.git` 是 gitdir **文件**（`gitdir: …`，不是目录）。scoped 模式把 worktree 根只读挂到 `/work` 后再对 `/work/.git` 套 tmpfs，runc 无法把 tmpfs 叠在文件上，容器到不了 Running。这与 P1.36 文档「有 writable_paths 时用 tmpfs 遮蔽 `/work/.git`」的设计意图一致，但与 `git worktree` 的 `.git` 文件形态冲突。

## 7. 额度与拆除

- 额度消耗：**0** 次成功出站或计费模型调用（容器未 Running，模型接口不可达）。未触达 3 次安全上限，亦无需中止后的「已计费」记录。
- 官方派工次数：**1**。无第二次 `/run-worker`，无 `/execute`。
- 2026-12-04 **22:27:38 Asia/Hong_Kong** 已停止监视进程与临时 Daemon；3021 空闲；无残留 `stagent-sbx-*` 或诊断容器。试玩 3002–3012 的 PID 与开工前一致。未拷离 `.stagent/` 或任何密钥文件。

## 8. 缺口清单（实测后）

1. **（新，已确认）** 官方 scoped 挂载在 `git worktree` 下对 `/work/.git` 使用 tmpfs，与 worktree 的 `.git` **文件**冲突，docker start 以 125 失败，容器从未 Running。这是当前官方路径上阻挡运行态隔离观察的直接原因。
2. **（仍未练到）** 容器内出站 `BLOCKED`、`/work` 只读与 `/work/src` 可写的进程内探测、`CapEff`、容器内沙箱见证、OpenHands 是否读取 `LLM_API_KEY_FILE`、900 秒墙钟超时。配置层证据不能替代运行态证据。
3. **（仍成立，本轮未扩大）** `DENY` 下模型端点不可达，不能把「隔离配置正确」写成「模型驱动的端到端改动已走通」。不打开出站、不改产品代码的前提下，本路径无法完成一次成功的模型调用。
4. **（既有，未在本轮推翻）** 控制台只同步 `adapter_id` 可能落 `GATEWAY_ENFORCED`；`EXPLICIT_TARGETS` / `USER_APPROVED` 宿主不兑现；`:latest` 标签漂移风险（本轮实际按摘要引用且与钉死一致，仍不构成长期保证）。

## 9. 修证建议（只建议，不立卡）

1. 优先处理 worktree `.git` 为文件时的遮蔽方式：例如在挂 tmpfs 前保证目标在根挂载上是目录、或改用不依赖「`.git` 为目录」的遮蔽手段，避免 scoped 官方派工在 start 阶段 125。
2. 适配器在 docker 125 时应保留并回传 daemon / runc 错误正文（本轮 HTTP 只有 `exit=125`，定位依赖宿主办日志与额外诊断）。
3. 若要证明钉死镜像能用钥，需在容器能 Running 之后单独观察其是否读取 `LLM_API_KEY_FILE`（或补入口包装）；不能只用 inspect。
4. 900 秒超时仍需一次能 Running 且不快速退出的派工才能练到；不要为练超时空等。

以上建议只挂账，**本 PR 不立施工卡**。

## 10. 口径

- 不宣称产品验收，不宣称端到端闭环已稳定，不推翻 P-392。
- 第七次独立证据仍是 `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427。
- P0/P1 收敛口径维持（专项收敛、剩余项挂账、不宣称风险完全解除）。CI.2 继续 Hold（P-245）。活发送 / §3.3 / D.1e / S.3 维持 Hold·DEFERRED。R23 暂缓。Console 拆分与第二批未立卡。J.53–J.62 保持关闭。J.16 已 COMPLETED。J.22 无可开工对象。#344 遗留分支（head `b102d1b71adccbc389adb29cf728b2297215032a`）不动。SDK 剩余面挂账未动。TASK-P1.37 保持 `NEW_TASK`（立卡 ≠ 开工），由另一会话预占并已落地为 P-439。本线无 active 施工卡。
- ledger L148（指令 L146；`f0c787d` 为 L146，#587 后为 L147，本 PR 清单新增行后再下移）按本结果 **更正描述、不予整行核销**（配置层已观察，运行态隔离与 900s 仍未练到；新增 tmpfs/`.git` 文件冲突）。不正式关闭其他挂账行。
