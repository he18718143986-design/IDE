# TASK-P1.22 专项报告：证据与可观测性修证

> **报告元信息**
> - **任务编号**：[`TASK-P1.22`](../specs/development-tasks-completed.md#task-p1.22)（估算 M · 优先级 P1 · 施工型 · 立卡 P-401 / [#530](https://github.com/he18718143986-design/IDE/pull/530) squash `930c755982f1dd1d6ee35070497a4708c2beac31`；施工 [#531](https://github.com/he18718143986-design/IDE/pull/531) squash `f517abde4e91296c91000a6268b5158270a0326e`；完工回写 P-402）
> - **授权**：Tina 点名开工 `TASK-P1.22`（t1538u）；完工回写授权见 t1539u「按先例授权合并 #531」。本报告随施工 PR 落盘。施工时卡面仍为 `NEW_TASK`；完工回写（P-402）后正文迁至 completed。
> - **基线主线**：施工基线 `930c755982f1dd1d6ee35070497a4708c2beac31`（P-401 / [#530](https://github.com/he18718143986-design/IDE/pull/530) squash）；施工合入后 official main `f517abde4e91296c91000a6268b5158270a0326e`。
> - **操作者**：由我执行
> - **施工 / 合入时间**：2026-12-02，时间均标注 Asia/Hong_Kong（UTC+8）；#531 squash 合入于 2026-12-02 10:45:27。
> - **诚实口径（逐字保留）**：**证据与可观测性三条修证已交付（`writeEvidence` 改按 `base..task` 取数并填 `files_changed`/schema 误标拆出独立 `schema` 类/派工指令落 daemon.jsonl 哈希与章节清单）；证据信任模型语义未改、合入流程未改、schema 校验本身未改，五项事实边界保留，P0 风险未宣称解除**。待查证 / 待设计项与 `P113-P1-不变量原因` 不并入、不销账。

---

## 1. 修证范围

覆盖评估报告 [`p1-21-p398-playtest-six-gaps-assessment.md`](./p1-21-p398-playtest-six-gaps-assessment.md) §3.1 建议修证三条：

1. 执行证据 `git_info.diff_stat` / `patch_fingerprint` 在 `commitWorktree` 后系统性落空，以及旁系 `scope_audit.files_changed` 空数组。
2. 意图编译 schema / parse 失败误标 `reason: "network"`。
3. 派工 `system_prompt` 装配后无日常可查痕迹。

---

## 2. P122-P1 空差分指纹与 `files_changed`

### 2.1 取数命令口径（与 `collectGitRangeFacts` 相同）

`writeEvidence`（`daemon/pipeline/orchestrator.ts`）在 `commitWorktree` 之后不再对工作树执行 `git diff HEAD` / `git diff --stat HEAD`。改为调用 `collectGitRangeFacts`（`daemon/supervisor/dispute/evidence-triad.ts`），区间为 `base_commit_sha..task_commit_sha`。

`collectGitRangeFacts` 使用的命令（`repoRoot` 为第一尝试，失败再在工作树根重试；两端 SHA 必须匹配 `/^[0-9a-f]{7,64}$/`）：

```text
git diff --name-only -z <baseSha>..<taskSha>
git diff --numstat <baseSha>..<taskSha>
git diff --no-color --no-ext-diff <baseSha>..<taskSha>
```

其中：

- `git_info.base_commit_sha` 仍是在宿主根对 `contract.authorization.git.base_branch` 做 `git rev-parse`。
- `git_info.task_commit_sha` 仍是工作树 `git rev-parse HEAD`。
- `git_info.diff_stat` 取 `--numstat` 的 stdout，并 `trim()`（与 `collectGitRangeFacts` 返回的 `diff_stat` 一致）。这与修证前 `git diff --stat HEAD` 的人类可读 --stat 文本不同；同口径以 `base..task` 的 `collectGitRangeFacts` 为准。
- `scope_audit.files_changed` 由同一区间的 `--name-only` 路径与 `--numstat` 增减行解析而来（二进制行为 `additions=0` / `deletions=0` / `binary=true`）。当前 schema 持久化的是该数组，没有独立字段 `files_changed_count`；评估所称 `files_changed_count=0` 是空数组长度。若区间取数失败，回退为传入的 `modifiedFiles`（不再用 `git diff HEAD`）。

### 2.2 指纹所哈希的 patch 文本

`git_info.patch_fingerprint` 是对下面这段文本做 SHA-256（Node `crypto.createHash("sha256").update(patch).digest("hex")`）的结果：

- 文本来源：`collectGitRangeFacts(...).patch`
- 也就是 `git diff --no-color --no-ext-diff <baseSha>..<taskSha>` 的**原始 stdout**（不另做 trim，不改换行，不加文件头包装）
- 空区间或取数失败时 `patch` 为空字符串，指纹为 SHA-256 空字节串 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。这只应出现在 `base..task` 确实没有改动（或取数失败）时，不应再出现在「任务提交已包含改动、只是工作树已干净」的成功交付路径上。

合并闸门仍绑 `task_commit_sha` / `worktree_snapshot`，不靠该指纹生成合入。本卡未改 `merger.ts` 与 `evidence-integrity.ts`。

---

## 3. P122-P2 schema / parse 失败分类

- 新原因值：`schema`（schema / parse 类）。未占用已有的 `invalid`（`no_key` / `no_client` / 保险库密钥）。
- 分类函数：`classifyThrownCompilerModelError`（`daemon/supervisor/intent-compiler/compile-loop.ts`）。命中「did not match schema」「No object generated」、若干 parse / TypeValidation 文案时返回 `schema`，否则返回 `network`。
- 接线：`createOpenAiCompilerClient` 非 abort 的 catch；`IntentCompileLoop` 的 `runOnce` / `callModel` 兜底 catch。`noteFailure` 仍把 `modelResult.reason` 写入日志 `detail`，因此 schema 失败的 `compiler_failure.detail` 为 `schema`，`client_detail` 仍保留原文。
- 未改 `buildCompilerOutputSchema`，未改 `generateObject` 的 schema 校验本身。schema 连败的模型根因不在本卡。

---

## 4. P122-P3 派工指令日常 jsonl

- 装配函数仍是 `buildWorkerTaskInstruction`。新增 `summarizeWorkerTaskInstruction`，只返回 `system_prompt_sha256`、`system_prompt_length`、`section_titles`。
- `AiWorker.prepare` 在装配后调用 `appendDaemonLog`，落点为 `.stagent/logs/daemon.jsonl`，`kind=worker_instruction`。`detail` 含上述三字段与 `contract_revision`。生产派工经 `default-worker-registry` 传入 `repoRoot`，因此官方路径会落盘。
- 本卡不把完整 `system_prompt` 写入日常 jsonl，也不写入 worker jsonl。此落点是日常 jsonl，不是意图编译 `MergeJournal`。

---

## 5. 负向测试

`tests/daemon/p1-22-evidence-observability.test.ts` 覆盖：

1. `commitWorktree` 之后工作树干净、但 `base..task` 有改动时，`diff_stat` / `patch_fingerprint` 非空且与 `collectGitRangeFacts` 一致，`files_changed` 含实际文件且有增减行。
2. schema 不匹配不得标 `network`。
3. 真网络失败（`socket hang up`）不得标 `schema`。
4. `daemon.jsonl` 可查哈希 / 长度 / 章节清单，且日志中无完整 `system_prompt` 原文。

既有测试同步更新：`tests/unit/intent-compiler-openai-client.test.ts` 增加 schema 用例，并保留「socket hang up 仍为 network」；`tests/unit/intent-compiler-model-failure-log.test.ts` 增加 `detail=schema` 用例，并保留真网络失败的红action 用例。

---

## 6. 残余挂账

- schema 连败模型根因、带钥匙是否恢复中栏、P1.20(a) 未练到、冻结前 `E_PATCH_POST_INVARIANT`（`P113-P1-不变量原因`）维持挂账，不并入、不销账。
- 待设计项维持挂账。
- 五项事实边界保留。合同 `MERGED`、端到端闭环走通一次口径不变（本轮为第二次独立证据，不推翻 P-392 未走通记录）。
- 本报告不宣称产品验收通过或 P0 风险解除。
