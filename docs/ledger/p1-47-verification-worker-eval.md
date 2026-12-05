# TASK-P1.47 评估报告：独立 Verification Worker 可行性评估

> **报告元信息**
>
> - **任务编号**：[`TASK-P1.47`](../specs/development-tasks-active.md#task-p1.47)（估算 M · 优先级 P1 · 纯评估型 · 立卡 P-467 / [#624](https://github.com/he18718143986-design/IDE/pull/624) squash `0887152c53e5c12464524d4dccef0ab8c71f969b`）
> - **授权**：Tina t1718u / pt1718u 点名开工 TASK-P1.47。本报告随评估施工 PR 落盘。**评估时卡面仍为 `NEW_TASK`**；正式闭卡 / changelog / 版本头 / 索引 / 矩阵 / ledger 转记留给**另出的完工回写 docs PR**（本 PR 按 #622 施工先例只落专项报告，不正式闭卡、不提前核销任何 ledger 行）。
> - **基线主线**：official main `0887152c53e5c12464524d4dccef0ab8c71f969b`（父 `a10095322af3ba49c798a74f452a5bb37a7dadd9` / [#623](https://github.com/he18718143986-design/IDE/pull/623)；其上 #624 / P-467 立卡即本基线）。下文所有行号均指该基线当场直读。
> - **编号预占（施工标题用）**：changelog 首条仍为 P-467 / 可见 `282.`（版本头 L216）；本施工标题预占 **P-468**（若回写沿用则为第 **452** 条 / 可见 **`283.`**）。**P-285 未占用、不改号**。正式 changelog 条目留给回写。
> - **操作者**：由我执行。
> - **评估时间**：2026-12-06，时间均标注 Asia/Hong_Kong（UTC+8）。
> - **方法**：只读源码盘点（静态阅读 + 符号检索）。**未运行 Daemon、未复现运行时、未实现 Verification Worker**。
> - **来源**：外部架构审查报告归档 [`external-arch-review-20261206.md`](./external-arch-review-20261206.md) P1 建议「独立 Verification Worker」——同一候选 SHA 在独立、只读、可重复环境中重新验证并生成独立报告，使「受控执行」与「独立可信证明」分层。
> - **诚实口径（逐字保留）**：**只评估不施工——不改任何产品/测试代码；不实现 Verification Worker；不宣称独立验收已建立；不升格独立证据（第七次仍是 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427；不推翻 P-392）；不提前核销任何 ledger 行（L153 仍「已核销（P-466）」；L160 仍「部分核销」跨平台真机验收；L161 仍「部分核销（P-449）」；L162/L163 已核销行位未挪；L169 仍「转立卡（P-467）」）。Q1 只出选项不选定；Q2 见 §5；Q3 报告 P2/P3 只挂账不并入本卡。900s 仍为缩短等价非满跑；不宣称运行态隔离已完全验证。**

---

## 0. 结论摘要

| 项 | 结论 |
| :--- | :--- |
| 现状信任模型 | **同一 Daemon 进程边界内**：Orchestrator 生成并签名 Evidence；Merger 在同进程内 Fail-Closed 重核（签名 / 版本 / Scope / 指纹 / 候选 SHA / `test_integrity` 记录），**不重跑完整业务测试套件**。私钥默认可被运行 Daemon 的本机用户进程读取。 |
| 「受控执行」vs「独立可信证明」 | 现状达到较强的**第一层受控执行 + 第二层同进程确定性裁决**；**尚未达到第三层独立可信验证**（独立主体对同一候选 SHA 重跑验证并出具独立报告）。不得把第一层描述成第三层。 |
| 与既有挂账关系 | 与 `finish()` journal 待设计、容器内 OS 级二次沙盒、跨平台真机验收部分核销均为**并列**——不合并不取代。 |
| Q1 | 给出三档候选形态（独立进程 / 独立容器 / 独立宿主），**本卡不选定**。 |
| Q2 | **现阶段不立施工卡**。信任缺口真实，但是中期架构升级；工程量至少 L～XL，且依赖私钥隔离与可重复环境设计先拍板。建议项只挂账。 |
| Q3 | 报告 P2（信任根分层）/ P3（Conformance Matrix）**只挂账、不并入本卡**。 |
| 产品/测试 diff | **零**（本 PR 仅本报告文件）。 |

---

## 1. DoD (a)：Evidence / Merger 链路直读结论

### 1.1 谁生成 Evidence、候选 SHA 如何绑定

| 锚点 | 行号（基线 `0887152c…`） | 直读摘要 |
| :--- | :--- | :--- |
| `daemon/pipeline/orchestrator.ts` · `writeEvidence` | L2694–L2978 | Orchestrator（Daemon 内）组装 EvidenceBundle：生成 `evidence_id`，读 worktree `HEAD` 作为 `head_sha` / `git_info.task_commit_sha`，计算 worktree 指纹，写入 `verification_results`、`test_integrity`、`sandbox_witness`（若有）、`verdict`（含 `deriveCanMerge` 派生的 `can_merge`）。 |
| 同上 · 签名落盘 | L2956–L2976 | 调用 `signEvidencePayload(bundle, { repoRoot })`；JSON 写入 `.stagent/evidence/<contract_id>-<evidence_id>.json`；独立 `.sig` 写入 `.stagent/signatures/`。 |
| 验证命令执行 | L1362–L1538 一带 | 合同 `verification_spec.commands` 经 `runCommand` 执行，结果进入 `verificationResults` 再写入 Evidence。**生成方与执行方同属 Orchestrator/Daemon。** |
| 候选 SHA | `writeEvidence` L2723–L2725、`git_info.task_commit_sha` L2948–L2952；Merger `assertCandidateCommitBound` L599–L612 | 证据绑定 worktree HEAD；合并前要求任务分支 tip == `worktree_snapshot.head_sha` == `git_info.task_commit_sha`，否则 `MergeGateError`。 |

**结论**：Evidence 由**执行编排方（Orchestrator）**生成并签名，不是独立第三方。候选 SHA 有强绑定，但绑定校验仍在同一 Daemon 内完成。

### 1.2 Ed25519 签名与密钥位置 / 权限口径（不打印私钥内容）

| 锚点 | 行号 | 直读摘要 |
| :--- | :--- | :--- |
| `daemon/pipeline/evidence-signer.ts` 模块头 | L6–L13 | Ed25519；私钥须在独立安全目录、POSIX `0o400`；禁止落在工作区或 Evidence 目录；合流 PRE_MERGE fail-closed。 |
| 默认密钥路径 | L121–L130 | 目录：`~/.stagent/keys/`；私钥文件名 `evidence-ed25519.pem`；公钥 `evidence-ed25519.pub.pem`。 |
| 路径/权限断言 | L136–L167 | `assertPrivateKeySecurity`：禁止落在 `repoRoot` 内或含 `.stagent/evidence`；非 Windows 要求 mode 恰好 `0o400`。 |
| 落盘 | L173–L196 | `savePrivateKeyWith0400`：目录 `0o700`，文件 `0o400`。 |
| 解析顺序 | L215–L286、`signEvidencePayload` | 环境变量 `STAGENT_EVIDENCE_PRIVATE_KEY_PATH` / `STAGENT_EVIDENCE_PRIVATE_KEY_PEM` 可覆盖；否则默认路径；缺失时可生成并写入默认路径。 |
| 验签 | L337 起 `verifyEvidenceSignature` | Merger 侧用公钥验签；算法字段须为 `Ed25519`。 |

**信任边界要点（只读口径）**：

- 私钥默认位于**本机用户主目录**下的 `.stagent/keys/`，与 Daemon 同属本机用户权限域。
- 能以该用户身份读该文件、或能注入 `STAGENT_EVIDENCE_PRIVATE_KEY_PEM` / 替换路径上的文件的主体，即可伪造可过验签的 Evidence。
- **本报告不读取、不打印、不拷贝任何私钥或 `.stagent/` 密钥内容。**

### 1.3 Merger 裁决：确定性 Fail-Closed，不重跑完整业务测试

| 锚点 | 行号 | 直读摘要 |
| :--- | :--- | :--- |
| `MergeGateError` | `merger.ts` L116–L120 | 失败关闭错误类型。 |
| `assertEvidenceSignatureGate` | L186 起 | PRE_MERGE 强核验 Ed25519；无有效签名一律拒合。 |
| `assertEvidenceTestIntegrity` | L363 起 | 核验证据内 `test_integrity` **记录**（含 `baseline_rerun_passed` 等），不是重新执行完整业务测试套件。 |
| `assertEvidenceControlAndRevision` | L463–L592 | 重核 `worker_control_mode`、`contract_revision`、SANDBOX_ENFORCED 下 `sandbox_witness` / nonce；调用 `verifySandboxWitness`。 |
| `mergeInternal` 门禁序列 | L1033–L1221 | 审批绑定 `approved_revision`↔`contract_revision`；磁盘 Evidence 为准；不信任快照 `can_merge` 而独立重核；签名门；Scope；墓地扫描；指纹；**候选提交绑定**；目标分支前进门禁；再 squash。 |
| 合同路由触发合并 | `contract-routes.ts` L810–L833 | `POST .../merge` 需 `evidence_id`，交给 merger / orchestrator 合并路径。 |

**明确结论（与归档标注、P0.1a 红线一致）**：

- Merger **确定性裁决**成立：同输入应同结果，缺项/错配 Fail-Closed。
- Merger **不重跑完整业务测试套件**；它审计 Evidence 结构、签名、Scope、指纹、候选 SHA、以及 `test_integrity` 中已记录的基线重跑布尔结果。
- 因此：**「独立重核记录」≠「独立重跑验证」**。外部报告所说的独立 Verification Worker，正是要补后者。

### 1.4 Evidence 结构（schema）

| 锚点 | 行号 | 直读摘要 |
| :--- | :--- | :--- |
| `src/lib/evidence.schema.ts` | L142–L154 `verdictSchema`；L261+ bundle | `evidence_id` / `contract_id` / `verdict` / `sandbox_witness` / `test_integrity` / `signature` 等；`can_merge` 在非 PASSED 时必须为 false；受控 Evidence 强制 `test_integrity`。 |

### 1.5 执行隔离现状（sandbox）

| 锚点 | 行号 | 直读摘要 |
| :--- | :--- | :--- |
| `docker-container-host.ts` | L314–L321 | **`--cap-drop ALL`** + 默认 **`--cap-add DAC_OVERRIDE`** + **`--security-opt no-new-privileges`**（当场确认）。 |
| 同上 · 网络 | L313、`networkMode` L384–L386 | `DENY` → `--network none`；非 DENY **拒绝**而非静默降级。 |
| `container-host.ts` | 检索无 `cap-drop`/`cap-add`/`no-new-privileges` | **不接线** cap 配置；提供 `verifySandboxWitness`（L273 起）与网络策略断言。与归档「需修正点」一致。 |

**与台账不冲突**：

- ledger **L153**：**已核销（P-466）**——CapEff/CapBnd 实读与上述配置匹配；900s 仍为 `timeoutMs=5000` 缩短等价、**未墙钟满跑**；**不宣称运行态隔离已完全验证**。
- ledger **L160**：跨平台真机验收仍为**部分核销**（非完全缺失）。
- 「独立验收」不得写成完全缺失；也不得写成已建立独立 Verification Worker。

### 1.6 现状信任模型图（文字）

```
本机用户权限域
└── Daemon 进程（同一 OS 用户）
    ├── Orchestrator ──执行验证命令──►（可选）Docker Worker / sandbox
    │       └── writeEvidence + signEvidencePayload
    │               ▲ 私钥：~/.stagent/keys/evidence-ed25519.pem (0o400)
    │               └── 或同用户可读的 env/路径覆盖
    ├── Merger ──验签 / 重核记录 / Scope / 指纹 / 候选 SHA──► squash（不重跑全套业务测试）
    └── HTTP contract-routes（approve / evidence / merge）

层 1「受控执行」：Scope / sandbox / cap / network / witness —— 已有较扎实实现与部分实测核销
层 2「同进程确定性裁决」：Merger Fail-Closed 重核 —— 已有
层 3「独立可信证明」：独立主体对同一候选 SHA 重跑验证并签独立报告 —— **未建立**
```

---

## 2. DoD (b)：设计选项（只出选项，不选定 · Q1）

目标共通：**同一候选 SHA**，在**独立、只读、可重复**环境中重新执行验证命令（或等价固定验证集），生成**独立验证报告**；该报告的签名私钥与「施工方 Evidence 签名私钥」隔离。

| 选项 | 形态 | 信任边界变化 | 私钥隔离 | 可重复性 | 工程量分级 | 主要代价 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A. 独立进程** | 同机另起 Verification 进程（或同二进制不同 entry），只读检出/绑定候选 SHA，重跑 `verification_spec`（或固定矩阵），写独立报告 | 与 Daemon **进程隔离**，但仍共本机用户 / 磁盘 / Docker socket（若用） | 可为 Verifier 单独密钥对；Daemon Evidence 私钥不装入 Verifier | 中：固定命令 + 固定镜像/工具链可重复；仍受本机环境漂移影响 | **L** | 同用户恶意进程仍可能两侧皆达；对「本机已被攻破」无效 |
| **B. 独立容器** | Verifier 跑在专用容器：只读挂载候选树（或 git fetch 指定 SHA），无 Evidence 签名私钥挂载，出站默认 none 或白名单 | 与 Worker/Daemon 容器边界分离；仍依赖宿主编排与镜像供应链 | 私钥不进 Verifier 容器；报告可用 Verifier 专用密钥在编排侧或容器内受限签 | 高：镜像 digest 钉死 + 只读根 + 固定命令 | **L～XL** | 需定义报告 schema、与 Merger 的消费关系、镜像/缓存；编排仍在本机信任域 |
| **C. 独立宿主 / 独立机器** | 另一台机器或另一 OS 用户（强隔离账户）拉取候选 SHA 重跑，回传独立报告 | 跳出原 Daemon 用户域；最接近「独立可信证明」 | 私钥物理/账户隔离；原机无法直接读 Verifier 密钥 | 高（若环境亦钉死）；跨机时钟/路径/密钥分发需协议 | **XL** | 运维与产品形态重；本地单机工作台场景成本高 |

**本卡不选定 A/B/C。** 选定待 Tina 拍板。

**与 Merger 的关系（选项共通设计约束，非实现）**：

- 独立报告应作为 Merger **额外门禁输入**（例如要求独立报告 PASSED 且绑定同一 `task_commit_sha`），而不是替换现有签名/Scope/指纹门禁。
- 不得让施工方 Orchestrator 代签「独立」报告。

---

## 3. DoD (c)：信任模型分层

| 层级 | 名称 | 现状 | 独立 Verification Worker 要动到的层级 |
| :---: | :--- | :--- | :--- |
| **0** | 本机用户 / OS 完整性 | Daemon 以本机用户运行；能读 `~/.stagent/keys` | C 显著增强；A/B 有限 |
| **1** | 受控执行（Worker / sandbox） | Scope、cap-drop ALL + DAC_OVERRIDE、no-new-privileges、DENY→none、witness；L153 已核销能力集实测，但仍有诚实边界（900s 非满跑、不宣称隔离完全验证；容器内无 OS 级二次沙盒挂账） | Worker 侧继续加固 ≠ Verifier；并列 |
| **2** | 同进程确定性裁决（Merger） | 验签 + 记录重核 + 候选 SHA 绑定；**不重跑全套测试** | 保留；Verifier 报告作为新增输入 |
| **3** | 独立可信证明 | **未建立** | **本评估对象** |

**等级差异一句话**：层 1 回答「施工时有没有按规定跑」；层 2 回答「落盘证据有没有被篡改、是否仍绑定当前合同与候选」；层 3 回答「另一个不持有施工私钥、尽量独立的主体，对同一 SHA 重跑后是否仍通过」。

---

## 4. 与现有挂账的关系（合并 / 取代 / 并列）

| 挂账项 | 关系 | 说明 |
| :--- | :---: | :--- |
| `finish()` journal 待设计 | **并列** | 关注执行链耐久/可审计落盘，不是「谁重跑验证」。 |
| 容器内 OS 级二次沙盒 | **并列** | 强化层 1 执行隔离（seccomp/apparmor/只读根等）；不产生独立验证主体。P0.1a 红线已诚实保留「容器内无 OS 级二次沙盒」。 |
| 跨平台真机验收部分核销（ledger L160） | **并列** | 平台覆盖现有控制的真机证据；独立 Verification Worker 是更进一步的信任模型变更（谁生成证据、谁裁决），**不取代**跨平台验收挂账，也不因其「部分核销」而写成独立验收已建立。 |

---

## 5. Q2：是否现阶段立施工卡？

**结论：现阶段不立施工卡；建议项只挂账。**

理由（如实，不勉强）：

1. **缺口真实**：层 3 未建立；外部审查 P1 指向正确。
2. **但非当前最高杠杆**：层 1/2 已较扎实；Merger 已 Fail-Closed 重核记录；L153 能力集已核销；队列上仍有跨平台部分核销、OS 级二次沙盒、`finish()` journal、Console/R23/CI.2 等并列项。
3. **工程量与拍板依赖**：即使选 A 也约 **L**；B/C 为 **L～XL**，且需先定「独立报告 schema、Merger 消费方式、密钥分发、可重复环境钉扎」。在选项未选定前立施工卡易空转。
4. **卡面 Q2 默认**：若现阶段不值得做，如实写、不勉强立施工卡——此处「不值得做」理解为**不值得立刻开工实现**，不是否认长期价值。

**挂账建议文案（供回写选用，本 PR 不改 ledger 行）**：

> 独立 Verification Worker（层 3 独立可信证明）：评估见 `p1-47-verification-worker-eval.md`；选项 A/B/C 未选定；**现阶段不立施工卡**；与 `finish()` journal、OS 级二次沙盒、跨平台真机验收部分核销并列。

---

## 6. Q3：本卡不覆盖（只挂账）

以下来自外部审查报告 P2 / P3，**登记挂账意向，不并入 TASK-P1.47 DoD，本评估不展开设计**：

| 编号 | 主题 | 本卡态度 |
| :--- | :--- | :--- |
| **P2** | 信任根分层（本机用户 / Daemon / Worker / Evidence 签名者之间的正式威胁模型与「受控执行 vs 独立可信证明」等级制度） | 本报告 §3 仅给出评估所需的最小分层图；**完整威胁模型与制度设计另挂账**，不立本卡施工范围。 |
| **P3** | Architecture Conformance Matrix（规范条款 ↔ 实现锚点 ↔ 自动化测试 ↔ 状态） | **只挂账**；不在本卡建立矩阵或 CI 接线。 |

---

## 7. 明确排除（本 PR / 本卡遵守）

- 不改任何产品 / 测试代码。
- 不实现 Verification Worker。
- 不宣称独立验收已建立。
- 不升格独立证据（第七次仍 P1.31；第六次仍 P-427；不推翻 P-392）。
- 不提前核销任何 ledger 行；不把 TASK-P1.47 标为 COMPLETED（闭卡留给回写）。
- 不选定 A/B/C。
- 不把 900s 写成满跑；不宣称运行态隔离已完全验证。
- 不动现场 Daemon 3002/3003/3005–3012；不拉/重置 `/Users/tina/IDE`；不拷 `.stagent/` 或密钥；#344 不动。

---

## 8. 本 PR 取舍说明

- **本施工 PR**：仅新增本文件 `docs/ledger/p1-47-verification-worker-eval.md`（对齐 #622 施工 PR「只落报告+证据、不正式闭卡」）。
- **留给完工回写 docs PR**：changelog P-468 正式条、版本头可见 `283.`、索引/矩阵/Sprint、active→completed 迁出、ledger L169 由「转立卡」改为评估结论挂账指针（**仍不提前核销**他行）、卡面 `NEW_TASK`→`COMPLETED`。
- `git diff --name-only base...HEAD -- . ':!docs/**'` 必须为空。

