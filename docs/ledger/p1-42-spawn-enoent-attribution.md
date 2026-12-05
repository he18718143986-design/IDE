# P-455 · Windows CI #6 `spawn npm/npx ENOENT` 归因（只读深挖）

- **授权**：Tina t1655u / pt1655u — 评估型、先直读归因、**不动代码**；即使结论为产品缺陷也不在本 PR 修证 / 不立施工卡；readonly 源文件零 diff；若修证需碰这些文件，另报授权。
- **基线 main**：`456633a5dd4293d2c48a8dac4991426f86d75a12`（父 `160ea4fefde8f946a8f830ac1ee9b0d662288398` / #605；#606 P-454 完工回写已落）
- **编号**：本条 docs 流水 **P-455**（第 439 条 / 可见 `270.`）；**不立** `TASK-P1.42` 施工卡（报告文件名 `p1-42-…` 仅为台账命名，≠ 立卡）；**P-285 未占用、不改号**
- **诚实口径**：不宣称 Windows 真机验收；不升格独立证据（第七次仍是 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）；不推翻 P-392；**本条归因 ≠ #6 已修好**；ledger L162 **仍不核销**

---

## 1. 结论（三选一 · 本条选定）

### **产品缺陷**

Windows 上合同验证命令把可执行文件写成裸名 `npm` / `npx`，经网关 `stagent_exec_command` → `runCommand` → `child_process.spawn(..., { shell: false })` 直孵。Node 在 `shell: false` 下**不查 PATHEXT**，不会把 `npm` 解析成 `npm.cmd` / `npx.cmd`，于是 CreateProcess 找不到文件，抛 `ENOENT`，`Error.message` 形如 `spawn npm ENOENT` / `spawn npx ENOENT`——与 P-454 dump 原文逐字吻合。

这是**确定性产品缺陷**（命令构造 + spawn 策略在 win32 上不可达），不是「CI runner PATH 里没有 Node/npm」类环境问题：同一 Windows Unit job 仍有数千用例经 Vitest 宿主进程跑过；失败的是**产品在 worktree 里另起的验证子进程**。

**不**把本条升格为「#6 已修好」：归因落地 ≠ 修证合入；L162 维持「归因已落盘、仍不核销」。

---

## 2. 失败现场（P-454 dump 输入 · 当场再引）

| 项 | 值 |
|----|-----|
| 用例 | `tests/e2e/golden-slice.test.ts` › 「一句需求 → … → 合入」 |
| 施工 | #605 → main `160ea4fefde8f946a8f830ac1ee9b0d662288398`；dump 在 lifecycle 断言前 |
| Windows Unit | job `145640429295` / run `47509219713`（tip 当时 `bf4ad8ef…`） |
| HTTP | `execute` → `http_status=200`，`lifecycle_state=EXECUTING` |
| verdict | `status=FAILED`，`can_merge=false`，`reason_code=UNSAFE_EXECUTION` |
| `verification_retry_count` | `3`（见 §4.3：= 本轮失败命令条数，不是「已重试 3 次」） |
| `failed_aliases` | `["typecheck","test","obligation-tests"]` |
| stderr | `spawn npm ENOENT`、`spawn npm ENOENT`、`spawn npx ENOENT` |
| 对照 | `check-obligations`、`check-test-integrity` **passed**（二者 `executable: "stagent"`，走 J.62 解析，不经裸 `npm`/`npx`） |

同 tip ubuntu / macOS Unit 历史通过本用例；#6 **Windows 独有**。

---

## 3. 命令构造（裸 `npm` / `npx` 从哪里来）

> 授权点名路径与仓库 live 路径略有出入；下表以 main `456633a5…` 直读为准。

| 角色 | live 路径 | 关键摘录 |
|------|-----------|----------|
| typecheck / test 默认 | `daemon/supervisor/rules-l0.ts` L33–44 | `executable: "npm"`，`args: ["run","typecheck"]` / `["test"]` |
| typecheck / test 自 package.json | `daemon/supervisor/scope-plan-builder.ts` L330–347 | 同上：`executable: "npm"` |
| obligation-tests | `src/lib/verification/obligations.ts` L130–138 → `scope-plan-builder.ts` L765–774 | vitest/jest → `executable: "npx"`；装配 alias `obligation-tests` |
| check-\*（对照） | `scope-plan-builder.ts` L776+ | `executable: "stagent"`（另有 J.62 解析） |

`obligationCommand`（`obligations.ts` L122–156）对 vitest/jest **写死** `"npx"`，无 win32 分支、无 `.cmd`、无绝对路径。

---

## 4. 执行与判定链路（为何 dump 长这样）

### 4.1 Orchestrator 下发

`daemon/pipeline/orchestrator.ts` L1157–1255：遍历 `verification_spec.commands`，经威胁守卫后

```ts
gateway.callTool("stagent_exec_command", {
  executable: command.executable,
  args: commandArgs,
}, { internal: true });
```

`passed: !res.isError`（L1254）。spawn 失败时 gateway 返回 `isError: true` → 该 alias `passed=false`，stderr 回填 `res.error.message`（L1252：`data.stderr ?? (res.error?.message || "")`）。

### 4.2 Gateway → command-runner

`daemon/mcp/gateway.ts`：

- L1920–1974：仅对白名单内的裸名 **`stagent`** 做 `resolveStagentCli`；**不对 `npm`/`npx` 做同类解析**。
- L2021–2036：`runCommand(..., { argv: execArgv })`。
- L2138–2177：`spawn` 抛错且 `code === "ENOENT"|"EACCES"` → `E_COMMAND_SPAWN_FAILED`，`message` 为系统原文（即 `spawn npm ENOENT`）。

`daemon/runner/command-runner.ts` L454–457：

```ts
child = spawn(executable, args, {
  cwd: options.cwd,
  env,
  shell: false,  // 刻意关闭；注释 L423–424：防 subshell
  ...
});
```

L568–575：`child.on("error")` 直接 `reject(err)`——Node 标准消息即 `spawn <exe> ENOENT`。

**无** win32 / PATHEXT / `.cmd` 分支。

### 4.3 `allPassed` / `UNSAFE_EXECUTION` / `verification_retry_count=3` / `EXECUTING`

| 语义 | 行号 | 说明 |
|------|------|------|
| `allPassed` | orchestrator L1437–1440 | 非空结果且**每条** `passed` 且未 baselineBlocked |
| verdict `FAILED` + `UNSAFE_EXECUTION` | L1479–1509 | `!allPassed` 且非端口/威胁/预算/知识漂移等特判 → `status=FAILED`，`reasonCode=UNSAFE_EXECUTION` |
| 下一态 `EXECUTING` | L1583–1589 | `allPassed ? "AUDITED" : … : "EXECUTING"`——与断言 `expected AUDITED / got EXECUTING` 一致 |
| `verification_retry_count` | L2900–2902 | **`input.verificationResults.filter(r => !r.passed).length`**——本轮失败命令条数。dump 恰有 3 条失败 alias → 值为 `3`。**不是** `max_verification_retries` 耗尽计数（默认预算见 `rules-l0.ts` L65 / `contract.schema.ts` default 3，那是返工轮次上限） |

---

## 5. 与 L163 / P1.39 `npm.cmd`+`EINVAL` 的关系

| | 本条 ENOENT（#6） | L163 / P1.39 #8–#11 EINVAL |
|--|-------------------|----------------------------|
| 可执行名 | 裸 `npm` / `npx` | 已写成 `npm.cmd`（`app-runner.ts` L82–83 `npmExecutable()`） |
| spawn | `shell: false`（command-runner） | `spawnManaged(shell: false)`（process-host） |
| errno | **ENOENT**（找不到无扩展名文件） | **EINVAL**（`.cmd` 不能无 shell 直 exec） |
| 归类 | **同族cousin（Windows npm 启动器解析/孵化缺口）**，**不是同一处补丁的同一 errno** | 产品挂账仍在 L163 |

P-452 假说写的是「`npx`+`shell:false` 可能 EINVAL」；dump 实锤是 **ENOENT**（因命令侧从未改成 `.cmd`）。假说方向（Windows 启动器 × `shell:false`）正确，errno 需按本条更正。**切勿**把修证做成「只改成 `npm.cmd` 仍 `shell:false`」——那会滑向 L163 的 EINVAL。

---

## 6. 已排除 / 为何不是「环境/测试问题」

| 候选 | 判定 | 依据 |
|------|------|------|
| CI PATH 根本没有 npm | **排除** | 同 job 数千 Vitest 用例通过；失败仅产品子进程裸名 spawn |
| 义务命令本不该在 Windows 跑 | **排除** | 合同/规则默认装配 typecheck/test/obligation-tests；ubuntu/mac 同路径通过 |
| 测试等待/轮询不足 | **排除（P-452 已证）** | 单次读 execute 响应；200+EXECUTING = 产品已选定下一态 |
| 仅测试夹具种坏报告 | **排除** | dump 显示失败在 spawn 层；check-obligations / check-test-integrity 仍 passed |
| 与 L163 同一补丁即可 | **否** | errno 不同；naive `.cmd` 会 EINVAL |

残余不确定（不挡本结论）：未在本机 Windows 复现；未打印 CreateProcess 底层路径探测；未排除个别 runner 上 `npm.cmd` 不在 PATH 的叠加因素——但即便 PATH 有 `npm.cmd`，当前裸名 + `shell:false` 仍必然 ENOENT。

---

## 7. 修证建议（**只挂建议 · 不立卡 · 本 PR 不施工**）

待 Tina 点名立卡 / 扩权后再动。候选方向（安全优先）：

1. **推荐（对齐 J.62）**：在 gateway 或共用 helper 为白名单内的 `npm`/`npx`（及必要的 `pnpm`/`yarn`/`bun`）做 **resolve-to-node-script**——解析到 `node` + `npm-cli.js` / `npx-cli.js` 绝对路径，继续 `shell: false`，避免 `.cmd`。涉及：`daemon/mcp/gateway.ts`（解析挂点）、新建或扩展类似 `daemon/cli-host/resolve-stagent-cli.ts` 的解析器；命令构造处可继续写裸名。
2. **次选**：`command-runner.ts` 在 win32 对已知启动器做 PATHEXT 感知查找，但若结果是 `.cmd`/`.bat`，必须改为可安全执行的形态（例如受控 `cmd.exe /d /s /c` + 严格引号），**禁止**「只改名 `npm.cmd` 仍 `shell:false`」。
3. **同步审计**：`rules-l0.ts` / `scope-plan-builder.ts` / `obligations.ts` 的裸名构造；`app-runner.ts` L82–83 的既有 `npm.cmd` 路径（L163）应纳入同一修证，避免两套策略。
4. **验证**：Windows CI 再跑 golden-slice；期望 `typecheck`/`test`/`obligation-tests` 不再 ENOENT，lifecycle 能进 `AUDITED`（仍不宣称真机验收）。

readonly 提醒：改 `orchestrator.ts` **非必须**（本缺陷在命令构造与 spawn 层）；若修证方案要动 orchestrator，需另授权。

---

## 8. 状态维持（照抄授权）

合同 `MERGED`；第七次独立证据仍为 P1.31；第六次 P-427；不推翻 P-392；CI.2 Hold（P-245）；活发送/§3.3/D.1e/S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工；#344 不动；SDK 剩余面挂账；本线无 active 施工卡；**不立 TASK-P1.42**；Daemon / 试玩目录原样；不拉不重置 `/Users/tina/IDE`。
