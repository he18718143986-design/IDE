# TASK-P1.42 · spawn ENOENT 修证（裸名 npm/npx Windows 正确解析）

> 基线 official main：`760271663e634447303e8fee9aa331500a958661`（P-456 / #608；父 `a7d1820e5bd4bee97f6c1f31f5aabc846fabc96b` / #607）  
> 施工分支：`fix/p457-task-p142-spawn-enoent-remediation`  
> 操作者：由我执行  
> 日期：2026-12-05（Asia/Hong_Kong）  
> 口径：合同验证 spawn 修证；**不**改 `orchestrator.ts` / `app-runner.ts` / `gateway.ts`；**不**宣称 #6 已修好；**不**核销 ledger L162；修证落地 ≠ #6 已修好；核销待 Windows CI 复跑。  
> 来源：P-455 归因报告 [`p1-42-spawn-enoent-attribution.md`](./p1-42-spawn-enoent-attribution.md)。

## 0. 本 PR 范围（对齐 #605 施工先例）

| 项 | 说明 |
| --- | --- |
| 施工 PR 写入 | `daemon/runner/command-runner.ts`、`tests/unit/spawn-whitelist.test.ts`、`tests/unit/test-obligations.test.ts`、本报告 |
| **不**写入（完工回写另出 docs PR） | changelog、版本头、索引、active、completed、ledger L162 行文正式回写 |
| readonly 零 diff | `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `gateway.ts` / `app-runner.ts` / 归因报告 |

编号预告（完工回写时 live 复核）：期望下一 changelog 为 **P-457** = 第 441 条 / 可见 `272.`（本施工 PR 按 #605 先例不写 changelog）；**P-285 未占用、不改号**。

## 1. P142-P1 直读结论（基线 SHA `76027166…`）

### 1.1 四处命令构造点（裸名仍在；本卡未改构造面）

| 角色 | live 路径 | 摘录 |
| --- | --- | --- |
| typecheck / test 默认 | `daemon/supervisor/rules-l0.ts` L33–44 | `executable: "npm"`，`args: ["run","typecheck"]` / `["test"]` |
| typecheck / test 自 package.json | `daemon/supervisor/scope-plan-builder.ts` L330–347 | 同上：`executable: "npm"` |
| obligation-tests | `src/lib/verification/obligations.ts` L130–138 → `scope-plan-builder.ts` L765–774 | vitest/jest → `executable: "npx"`；装配 alias `obligation-tests` |
| check-\*（对照，只读） | `scope-plan-builder.ts` L776+ | `executable: "stagent"`（J.62 在 gateway 解析；本卡不改 gateway） |

### 1.2 spawn 链路

| 环节 | live 路径 | 结论 |
| --- | --- | --- |
| 编排下发 | `orchestrator.ts`（readonly） | `gateway.callTool("stagent_exec_command", { executable, args })` |
| 网关 | `gateway.ts`（readonly） | 仅对白名单裸名 `stagent` 做 `resolveStagentCli`；**不对** `npm`/`npx` 解析 |
| 执行 | `command-runner.ts` L454–457（修证前） | `spawn(executable, args, { shell: false, … })`；Node 在 win32 不查 PATHEXT → 裸名确定性 `spawn npm ENOENT` / `spawn npx ENOENT` |
| 错误回填 | `command-runner.ts` L568–575 | `child.on("error")` → `reject(err)`；消息即系统原文 |

与 P-455 归因**无冲突**。

## 2. P142-P2 / Q1：L163 EINVAL 根因与方案选定

### 2.1 直读 L163 现场（readonly · 零 diff）

| 位置 | 行为 |
| --- | --- |
| `daemon/supervisor/preview/app-runner.ts` L82–83 | `npmExecutable()`：`win32 ? "npm.cmd" : "npm"` |
| 同文件 L189–198 | `spawnManaged({ command: picked.command, … })`，`picked.command` 即上式 |
| `daemon/worker/cli-host/process-host.ts` L46–49 | `spawn(opts.command, opts.args, { shell: false, … })` |

### 2.2 根因（为何是 EINVAL 而非 ENOENT）

1. `npm.cmd` / `npx.cmd` 是 **cmd 批处理脚本**，不是 PE 可执行文件。  
2. Windows `CreateProcessW` 在无 shell 时只能直接启动 PE（或带 shebang 的情形不适用批处理）。对 `.cmd` 会返回 **`ERROR_BAD_EXE_FORMAT`（193）**。  
3. Node 将该错误映射为 **`EINVAL`**，故日志形如 `spawn EINVAL`（不是 ENOENT——文件往往找得到，只是不能无 shell 直 exec）。  
4. 因此 **naive `npm.cmd` + `shell:false` 不可行**（正是 L163 / #8–#11 挂账路径）。

### 2.3 方案选定（Q1 默认 · 本卡落地）

| 候选 | 判定 |
| --- | --- |
| naive `npm.cmd` + `shell:false` | **禁止**（L163 EINVAL） |
| `shell:true` / 受控 `cmd.exe /c` | Q2：须先报审 + 注入面分析；**本卡不采用** |
| **J.62 对齐：win32 上裸名 `npm`/`npx` → `process.execPath` + `npm-cli.js`/`npx-cli.js`，继续 `shell:false`** | **采用**（可执行体为 `node.exe` PE，安全且与归因建议 #1 一致） |

`gateway.ts` 为 readonly，解析挂在 **writable** 的 `command-runner.ts`：白名单仍按原始 `npm …` / `npx …` 精确匹配，**解析发生在校验之后、spawn 之前**。POSIX 不改写（shebang 脚本可被 `shell:false` 直接 exec）→ 回归不受影响。  
Q3：只修合同验证路径的 spawn 解析；三处命令构造点**保持裸名**（与归因「命令构造处可继续写裸名」一致）；`app-runner.ts` EINVAL cousin **另案**。

## 3. P142-P2 代码改动

### 3.1 `daemon/runner/command-runner.ts`

- 新增导出 `resolveNpmLikeLauncher`：  
  - `platform !== "win32"` → 原样返回；  
  - 仅改写裸名 `npm` / `npx`（**不**认 `npm.cmd`，避免滑向 L163）；  
  - 候选：`dirname(execPath)/node_modules/npm/bin/*-cli.js`，以及 `PATH` 各目录下同相对路径；  
  - 使用 `path.win32` 语义当 `platform==="win32"`（便于 POSIX 上单测模拟）；  
  - 找不到 cli.js 时保持裸名（行为与修证前一致，不发明新失败码）。  
- `runCommand`：白名单用原始 `trimmedCmd`；其后调用 `resolveNpmLikeLauncher`，再 `spawn(..., { shell: false })`。

### 3.2 未改文件（有意）

- `rules-l0.ts` / `scope-plan-builder.ts` / `obligations.ts`：构造面仍裸名（解析下沉到 runner）。  
- 全部 readonly 路径：零 diff。

## 4. P142-P3 负向与回归测试

| 文件 | 覆盖 |
| --- | --- |
| `tests/unit/spawn-whitelist.test.ts` | win32：`npm`/`npx` → `node`+cli.js；不返回 `.cmd`；PATH 旁路；POSIX 不改写；`stagent`/`npm.cmd` 不改写；cli 缺失保持裸名 |
| `tests/unit/test-obligations.test.ts` | `obligationCommand` / `DEFAULT_DRAFT_COMMANDS` 仍裸名；POSIX 回归；win32 经 resolver 变为 node+cli.js |

卡外测试受影响文件数：**0**（仅扩上述两个 writable 测试文件）。

## 5. P142-P4 本报告

路径：`docs/ledger/p1-42-spawn-enoent-remediation.md`（立卡只定名；本施工创建）。

## 6. P142-P5 ledger L162（当场实读 + 拟回写文案）

**当场实读** `docs/ledger/README.md` L162（基线 `76027166…`）：

> Windows CI #6 golden-slice 未定性（… **`TASK-P1.42` · P-456**） | **转立卡注明、不提前核销（P-456）**：… **修证落地 ≠ #6 已修好**，#6 核销待 Windows CI 复跑验证；**不核销**本行。…

**本施工 PR 不改 ledger。** 完工回写 docs PR 拟更新口径（仍 **不核销**，除非 Windows CI 已证明 #6 转绿——届时另授权）：

> …（P-456 立卡 → 施工 PR #N squash `…` 已落地：win32 裸名 `npm`/`npx` → `node`+`*-cli.js`，`shell:false` 保持）… **修证落地 ≠ #6 已修好**；期望 stderr 不再出现 `spawn npm ENOENT` / `spawn npx ENOENT`；若 #6 仍失败则记录新 stderr 并另案；**核销待 Windows CI 复跑验证**；**不核销**本行（除非复跑已转绿且 Tina 授权核销）。

## 7. writable / readonly 核对

| 路径 | 预期 |
| --- | --- |
| `daemon/runner/command-runner.ts` | modify |
| `tests/unit/spawn-whitelist.test.ts` | modify |
| `tests/unit/test-obligations.test.ts` | modify |
| `docs/ledger/p1-42-spawn-enoent-remediation.md` | create |
| 卡面所列 changelog / 版本头 / 索引 / active / completed / ledger README | **本 PR 不改**（#605 先例；完工回写另 PR） |
| 全部 readonly_paths | **零 diff** |

## 8. 停工点状态

| 停工条件 | 本 PR |
| --- | --- |
| 与 P-455 结论冲突 | 未触发 |
| 需动 readonly | 未触发（gateway 解析改挂 command-runner） |
| 需改全局 `shell:false` 策略 | 未触发（仍 `shell:false`） |
| 卡外测试受影响超 2 文件 | 未触发 |
| `.cmd` 路径不可行 → Q2 报审 | **已确认不可行**；未走 Q2，改走 node+cli.js |

## 9. 明确排除（再确认）

- 不改 `orchestrator.ts` / `app-runner.ts` / `gateway.ts`
- 不宣称 #6 已修好（即便 Windows CI stderr 变化或 #6 转绿，核销仍待授权回写）
- 不核销 L162
- 不升格独立证据（第七次仍 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍 P-427；不推翻 P-392）
- 不「修」存量 `check:docs` `[card-test-debt]` warn
- 不改 P-285；不动 #344

## 10. 本地验证记录

### 10.1 本机（Linux / 该 git worktree）

| 命令 | 结果 |
| --- | --- |
| `npx vitest run tests/unit/spawn-whitelist.test.ts tests/unit/test-obligations.test.ts` | **2 files / 40 passed** |
| 相关集（上两项 + w3 / j62 / j59 / app-preview / policy-guard-env） | **7 files / 87 passed** |
| `npx vitest run tests/unit`（分支） | 4 failed / **2693** passed / 1 skipped |
| 同环境 stashed 基线（origin/main 三文件） | 4 failed / **2683** passed / 1 skipped |
| **新增失败** | **0**（失败集同为 git worktree 环境项：`git-cwd-isolation`×3 + `multi-worktree-watcher` 性能门禁×1） |
| **新增通过** | **+10**（本卡新用例） |

### 10.2 Windows Unit 期望（CI · 不宣称 #6 已修好）

| 期望 | 口径 |
| --- | --- |
| 主目标 | `typecheck` / `test` / `obligation-tests` 的 `stderr_tail` **不再**为 `spawn npm ENOENT` / `spawn npx ENOENT` |
| 理想 | golden-slice #6 转绿（lifecycle `AUDITED`） |
| 若 #6 仍失败 | 如实记录新 stderr / verdict；说明修证生效但另有根因；**不**宣称修好 |

### 10.3 CI 占位

（开 PR 后回填 run id、Asia/Hong_Kong 时间、Windows job、Bugbot、macOS 排队/取消次数、mergeable / mergeStateStatus。）
