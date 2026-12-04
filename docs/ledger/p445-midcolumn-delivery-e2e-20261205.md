# 2026-12-05 派工到中栏交付说明全链路实测台账（官方默认路径 · API 链路一次跑通）

> **台账编号**：P-445（预占号当场核对仍空闲后沿用；版本头第 **429** 条 / 可见编号 **`260.`**）。现场核对：P-444 = 第 428 条 / 可见 `259.`，P-443 = 第 427 条 / 可见 `258.`，P-442 = 第 426 条 / 可见 `257.`，P-441 = 第 425 条 / 可见 `256.`；**P-285 未占用、不改号**。official main 基线 `2886de46a6a1c31ac05865ae9ca36e1ba259ba10`（[#592](https://github.com/he18718143986-design/IDE/pull/592) P-444 squash；父提交 `5de29c82ae9a2c491a86ec7fbdb7c1237aebc7f9` / [#591](https://github.com/he18718143986-design/IDE/pull/591)）。P1.38 修证已在 tip 上（`.git`/tmpfs 阻塞解除）。
> **日期**：2026-12-05（Asia/Hong_Kong，UTC+8）
> **操作者**：由我执行
> **授权**：Tina t1604/t1605 授权额度上限 **5** 次官方派工后开跑；本台账依 t1605u 授权落盘。全绿后报授权普通 squash，不自行合入、不用 `--admin`。
> **诚实口径**：本文件是官方默认路径实测记录，**不是产品验收，不是端到端闭环已稳定的声明**。本跑 **不** 升格为新的独立证据口径。端到端闭环第七次独立证据仍是 P-431 / P1.31（`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`）；第六次仍是 P-427。不推翻 P-392。中栏交付说明 **仅 API 确认、无视觉确认**；本跑 `GATEWAY_ENFORCED` **未进 Docker 沙箱**，**不宣称运行态隔离已验证**。

## 1. 环境

| 项 | 就地数据 |
| --- | --- |
| official main / 试玩源码 tip | `2886de46a6a1c31ac05865ae9ca36e1ba259ba10`（P-444 / #592；父 `5de29c82ae9a2c491a86ec7fbdb7c1237aebc7f9` / #591）。worktree `/private/tmp/ide-worktrees/midcolumn-e2e-20261205` 检出该 tip；含 P1.38 施工代码。 |
| 绿场项目 | `/Users/tina/Downloads/stagent-midcolumn-e2e-20261205`。初始 / base `ec4e553109cb2b5bec9102201eaee0659f9b895c`。 |
| 官方 Daemon | 端口 **3022**。主跑启动 2026-12-05 04:21:42 Asia/Hong_Kong（launcher/daemon 曾为 34979/34989）；04:23:21 为加载 `dist/public` 重启后 launcher pid **35901** / daemon pid **35907**，仍在听 3022。`GATEWAY_ENFORCED` 官方默认路径。 |
| 模型密钥 | 按既有试玩方式 **只注入该 Daemon 进程环境**（`OPENAI_API_KEY` 与别名 `LLM_API_KEY` 均存在且长度 >0）；**未**写入仓库 / 日志 / 提交；**未**拷离现场。正文不写 env 文件绝对路径、不打印密钥。 |
| 现场保持 | 未拉、未重置 `/Users/tina/IDE`。未杀 3002/3003/3005–3012；3004 已停、未再启。B 线与各试玩目录保留。#344 未碰。`.stagent/` 与密钥未拷离现场。本轮结束后 Daemon 3022、worktree、绿场与截图目录 **暂时保留**（待台账合入后再清理；视觉确认若补做仍可用）。 |

## 2. 合同五要素与批准

| 字段 | 值 |
| --- | --- |
| `contract_id` | `contract_1796415734522_bfax1` |
| `adapter_id` | `stagent.builtin.ai-sdk` |
| `runtime_kind` | `MANAGED_TOOL_CALLING` |
| `control_mode` | `GATEWAY_ENFORCED` |
| `adapter_version` | `0.1.0` |
| `creation_mode` | `SEALED_SPEC` |
| 批准 | `APPROVED` / `stagent-auto` 于 2026-12-05 04:22:14 Asia/Hong_Kong；admission=`AUTO_APPROVED`；无脏树、无 `acknowledge_dirty` |

与 P1.31 / P1.33 官方默认路径一致。**未**另造 `SANDBOX_ENFORCED` 场景。

## 3. 步骤时间戳与返回（全部 2026-12-05 Asia/Hong_Kong）

| 时间 | 步骤 | 结果 |
| --- | --- | --- |
| 04:22:05 | `POST /api/supervisor/turns` | **201**，turn T1 |
| 04:22:05–04:22:14 | 意图编译 | `applied`；重试 0 次（**不计入**派工额度） |
| 04:22:14 | 冻结 / 分解 / 立合同 | 201/200/201；admission=`AUTO_APPROVED`；无脏树 |
| 04:22:14 | `POST /api/graph/proposal` | **200**，任务图已建 |
| 04:22:14–04:22:20 | `POST /run-worker` **#1（唯一一次派工）** | **200**，duration **5725ms**，`applied=true`；改了 `index.html` / `package.json` |
| 04:22:20–04:22:25 | `POST /execute` | **200**，duration **5343ms**；evidence `evi_1796415745336_9uodv`；verdict **PASSED**；`can_merge=true`；**9/9** 门禁 |
| 04:22:25 | `POST /merge` | **200**，duration **169ms**；**一次成功** |

**额度消耗：1/5**（仅上述一次 `run-worker`）。

## 4. 合入与归档

| 项 | 就地数据 |
| --- | --- |
| 合入时间 | 2026-12-05 04:22:25 Asia/Hong_Kong |
| 项目 main | `ef5b6806d7ff6fa5825b6d0af04a8b879c28c888` |
| named tip（合入前 task worktree head / `task_commit_sha`） | `40b0ff650686ea7f958e60c1c3cbc6adf6dc9def` |
| `base_commit_sha` | `ec4e553109cb2b5bec9102201eaee0659f9b895c` |
| `lifecycle_state` / `presentation_state` | `MERGED` |
| `archive_ok` | **true** |
| `GET /api/state` message | `出门前口袋检查清单：已交付归档` |
| `delivery-summary.json` | `archived_at=2026-12-04T20:22:25.865Z`（= 04:22:25 HKT）；`commit_sha=ef5b6806d7ff6fa5825b6d0af04a8b879c28c888`；路径 `.stagent/records/contract_1796415734522_bfax1/` |

### 4.1 P1.37 中栏交付说明（API 确认）

`resolveDeliveryNote({ lifecycle_state: "MERGED", archive_ok: true })` 原文：

> 本合同已合入（已交付归档）。下方施工图是合入前的核销快照（可能仍显示失败）；成品请看「真机试玩」，或打开仓库 / 本机 Vite（如 http://127.0.0.1:5180/）。归档在 .stagent/records/。

**仅 API 确认，无视觉确认。** Safari 截图目录 `/Users/tina/Downloads/stagent-midcolumn-e2e-20261205-screenshots/` 停在未带 3022 会话、指向 3001 `fresh-app` 的壳页（`Bearer session token required`），**未**看到 `data-testid="scheme-delivery-note"` 横幅。截图不进本 PR。视觉确认转挂账，待 Tina 点名补做。

## 5. 两处未练到（如实）

1. **中栏交付说明视觉确认未做**——见 §4.1。
2. **`SANDBOX_ENFORCED` 容器路径未触发**——本跑 `GATEWAY_ENFORCED`，未进 Docker 沙箱；无 exit=125；未观测到 `/work/.git` tmpfs 跳过。P1.38 代码在 tip 上，但本官方默认路径未触发容器挂载。**不宣称运行态隔离已验证**。ledger L149 继续不予整行核销。

## 6. 结论一句话

**「派工 → MERGED → archive_ok → 中栏交付说明」API 链路一次跑通**（额度 1/5）；视觉确认与沙箱路径仍挂账。不推翻 P-392；不宣称产品验收或端到端闭环已稳定；不升格独立证据（第七次仍是 P1.31；第六次仍是 P-427）。

## 7. 仍挂账 / 状态维持

- ledger L151 更新为：**API 链路已实测（P-445），视觉确认与沙箱路径仍挂账**。
- L149 容器内运行态隔离：**不予整行核销**。
- 合同 `MERGED`；端到端闭环第七次独立证据口径不变（`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`）；不推翻 P-392；第六次仍是 P-427。
- P0/P1 收敛口径维持；CI.2 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工对象；#344 不动；SDK 剩余面挂账未动；本线无 active 施工卡。
- 不正式关闭 P-441 / P-406 / P-416 / TASK-P1.28 / TASK-P1.32 / P-427 等其他挂账。

## 8. 本 PR 范围

纯 docs（新台账 + ledger README L151 / 文件清单 + changelog P-445 + 版本头第 429 条 / 可见 `260.` + Sprint 主线顺延为 P-445 + 顺手更正 `p1-38-git-file-tmpfs-remediation.md` L79 施工期旧句）。不改产品代码。不「修」预存在的 `check:docs` `[card-test-debt]` 警告。全绿后停，待授权再合入。
