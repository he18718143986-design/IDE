# P2-EVIDENCE-TRUST-ISOLATION-FIXTURE-GATE — 路径 A 生产代码修复设计

> **DESIGN ONLY — IMPLEMENTATION NOT AUTHORIZED**
>
> 本文仅提交生产代码修复设计。未授权实现、未授权修改生产源码/测试/配置、未授权创建 worktree/分支、未授权执行依赖安装、未授权运行 Daemon、合同、密钥或任何业务操作。本文的源码行号核对基线为 `03ae9ea38e4d898f831c085f9f26791afe30829f`（PR #781、#782 合并后代码；当前隔离验收仓库 `/Users/tina/.stagent-acceptance/repo` 已检出于该提交）；引用的相关文件行号在同类基线文件中保持一致。
>
> **第二轮修订标记（NEW/REVISED）**：新增 §0.1（B1 安全阻断）、§1.4.1（probe 逐行语义问答）、§4.0（当前真实 TypeScript 类型）、§5.4（SHARED_SYMLINK 安全边界）、§9.5（阻断项汇总）与测试 T19–T21；修订 §0 目标第 3/5 项、§2 Phase 2/3、§4.1/§4.2、§5.1–§5.3、§6 失败触发、§8 中 plan/probe 兼容性行、§9.1/§9.2/§9.4、§10。其余章节（§1.1–§1.3、§3、T2–T18 等）保留原设计成果。

## 0. 设计结论

**核心问题确认**：当前 `approve()` 在创建 task worktree 后调用私有方法 `prepareDependencies()`，后者重新对**实际 worktreePath** 调用 `planDependencyStrategy()`；该策略在 `package-lock` 一致且 `host node_modules` 存在、但 `.stagent` 写保护探针未能证明时，返回 `ISOLATED_INSTALL` 且 `requiresAuthorization=false`，随后直接进入 `runIsolatedInstall()`，在 worktree 内执行包管理器安装。预检阶段无法针对尚未存在的真实 worktree 完成证明，且 `approve()` 没有任何参数或前置守卫能够约束该二次计算，因此在写保护未证明时仍可能进入 `ISOLATED_INSTALL`。

### 0.1 第二轮修订：安全阻断结论（NEW / REVISED）

> **BLOCKED — CURRENT PROBE DOES NOT ESTABLISH THE REQUIRED SECURITY PROPERTY**
>
> **BLOCKED — CURRENT SHARED_SYMLINK DOES NOT ESTABLISH HOST NODE_MODULES WRITE ISOLATION**

- **B1 事实（VERIFIED）**：`probeWriteProtection(targetDir)`（`daemon/deps/write-protection-probe.ts:23-88`）只执行 `fs.mkdirSync(base)`（`:30`）、在 `base` 下创建临时目录 `probeDir=.stagent-wp-probe-<pid>-<hex>`（`:31-35`）、写 `marker`（`:36`）、**仅对 `probeDir` 执行 `fs.chmodSync(probeDir, 0o555)`**（`:38`），再尝试写 `probeDir/denied.txt`（`:42`），finally 仅恢复/删除 `probeDir`（`:75-85`）。它**不修改 `targetDir` 本身权限**，不检查 `targetDir`/`.stagent` 的可写性，不检查其他进程/其他用户/挂载/ACL，也不接触 host `node_modules`。
- `proven=true` 仅证明：在当前进程/当前用户/当前文件系统状态下，对新创建的临时子目录 `chmod 0555` 后，该子目录内写入返回 `EACCES/EPERM`（`method:"chmod-deny"`，`checkedPath=base` 仅表示探针所在父路径）。**不能表述为“`.stagent` 目录写保护已证明”，更不能表述为“host `node_modules` 只读已证明”。**
- **B3 事实（VERIFIED）**：`mountDependencySymlink` 使用普通 `fs.symlinkSync(hostNodeModules, worktreeNodeModules, ...)`（`daemon/deps/resolver.ts:79-81`）建立 worktree 到 host `node_modules` 的符号链接；没有 chmod/mount/read-only bind/OS 沙箱限制 host `node_modules` 写入；探针针对的是 `repoRoot/.stagent`（`strategy.ts:81`、`resolver.ts:50`），与 host `node_modules` 无关。worktree 中运行的进程或验证命令通过该 symlink 路径写入时会被操作系统解析到 host `node_modules`；若当前用户对 host `node_modules` 有写权限即可修改 host 依赖目录（见 §5.4）。
- **设计裁定**：本轮不得把当前 `probe.proven=true` 作为 `SHARED_SYMLINK` 的安全授权依据。**当前 probe 无法建立所需安全属性（`.stagent`/依赖目录不可被 worktree 写）**；当前 `SHARED_SYMLINK` 也无法证明 host `node_modules` 不可被 worktree 通过 symlink 修改。因此本轮设计最终裁定为 **BLOCKED**，保留路径 A 的三阶段拆分等结构作为后续设计基础，但 Phase 2 在缺少**新的、独立验证的只读依赖视图机制/安全证明**之前必须 fail-closed，不得应用当前 `SHARED_SYMLINK`，也不得进入 `ISOLATED_INSTALL`。

**路径 A 修复目标**（原设计保留；第 3、5 项按第二轮修订调整）：

1. 将 `approve()` 的依赖处理拆成三个不可跳过的逻辑阶段：**创建 worktree → 针对真实 worktreePath 验证 plan 及全部前置条件 → 仅验证通过后应用依赖策略**。
2. 第一、二阶段不写依赖、不删除 worktree 中已有 `node_modules`、不调用 `runIsolatedInstall()`。
3. **【第二轮修订】** 默认审批路径不得接受当前 `probeWriteProtection` 结论作为 `SHARED_SYMLINK` 的安全证明；只有未来引入并经独立验证的“host 依赖只读、worktree 无法经 symlink 写入”的机制/证明通过后，才可考虑应用；在此之前任何依赖策略不满足安全前置即 fail-closed，**绝不进入 `ISOLATED_INSTALL`，绝不执行依赖安装写入**。`runIsolatedInstall()` 不再由 `approve()` 自动调用；如需独立安装，必须走另行设计的显式授权入口。
4. plan 必须绑定**真实 worktreePath 与执行前现场状态指纹**，单次使用；在应用依赖操作前必须重新计算并比较绑定，任何输入或状态变化即令 plan 失效并 fail-closed（状态指纹只能用于失效检测，不能把无效 probe 转化为安全证明）。
5. **【第二轮修订】** 现有 `probeWriteProtection` 有受控写入副作用（创建/删除 `.stagent` 下临时子目录）**且其证明语义不足**：仅证明临时子目录 chmod 后当前进程写入被拒，不证明 `targetDir`/`.stagent` 本身写保护，也不证明 host `node_modules` 只读；不得以术语改写或假设消除该阻断。`probeFn` 注入缝仅用于测试/未来证明实现；生产默认不得将当前结果当作安全证明。
6. worktree 创建后验证失败：合同不得进入 `EXECUTING`，按现有状态机从 `PREPARING` 回退到 `PENDING_APPROVAL/PENDING_REVIEW`（或按实现评审选择 `ABORTED`，本文推荐回退待批并保留可审计记录）；已生成的 worktree、task branch、Git 元数据、`.stagent` 半配置现场**不自动清理**；重试需先显式识别/处理半配置现场，禁止静默清理未知或可能是用户/其他流程创建的资源。

---

## 1. 调用链梳理（源码与行号）

### 1.1 审批入口 → `approve`

- HTTP `POST /api/contracts/:id/approve`：
  - `daemon/http/contract-routes.ts:655-755`
  - 关键调用：`const contract = await server.orchestrator.approve(...)`（`contract-routes.ts:738`）。
  - 路由内先完成合同存在检查（`:662-666`）、Demo gate/方案快照检查（`:667-735`），再将调用交给 `orchestrator.approve`。
- Fast Path / 自动准入路径：
  - `daemon/pipeline/orchestrator.ts:1001` 调用 `this.approve(contractId, "stagent-auto", {...})`（同一 `approve` 方法）。
- `approve()` 本体：`daemon/pipeline/orchestrator.ts:742-861`：
  1. `withContractLock(contractLockPath(...))` 持合同排他锁（`:751-753`）。
  2. 读取合同并要求 `PENDING_APPROVAL`（`:754-762`）。
  3. Demo 门禁 `evaluateLatestDemoGate` / 传入 `options.demoGate`（`:764-776`）。
  4. `store.transition` 写入 `PREPARING` / `APPROVED` / `approvedBy` / `approvedAt` / `approvedRevision: contract_revision`（`:782-789`）。
  5. `try` 阶段：
     - `await createTaskWorktree({ repoRoot, contractId, baseBranch: current.authorization.git.base_branch, acknowledgeDirty })`（`:795-800`）；
     - `await this.prepareDependencies(contractId)`（`:802`）；
     - `store.transition({ contractId, lifecycleState: "EXECUTING" })`（`:803-806`）；
     - `prepareDispatchGate`（`:809`）；若 `!ok` 写 BLOCKED Evidence 并 transition 回 `PENDING_APPROVAL/PENDING_REVIEW` 后 return（`:810-826`）；
     - `issueExecForContract` → `seedReworkOnApprove`（`:829-831`）；
     - 成功 return `executing`（`:832`）。
  6. `catch` 阶段（`:833-858`）：
     - `DirtyWorktreeConfirmationRequiredError`：回退 transition 到 `PENDING_APPROVAL/PENDING_REVIEW` 后 rethrow（`:835-842`）；
     - 其它异常：`await this.writeEvidence(current, { status: "BLOCKED", reasonCode: "PREPARATION_INTERRUPTED", ...})`（`:844-852`，注意 `writeEvidence` 内会签名），随后 `store.transition` 回 `PENDING_APPROVAL/PENDING_REVIEW` 并 return（`:853-857`）。

### 1.2 `prepareDependencies`

`daemon/pipeline/orchestrator.ts:2649-2694`：

1. `const worktreePath = getWorktreePath(this.repoRoot, contractId)`（`:2650`）。
2. `const plan = await planDependencyStrategy({ repoRoot: this.repoRoot, worktreePath })`（`:2651-2654`）。
3. 若 `plan.strategy === "SHARED_SYMLINK"`：
   - `await mountDependencySymlink({ repoRoot: this.repoRoot, worktreePath })`（`:2656-2662`）；
   - 注意 `mountDependencySymlink` 内部**再次**调用 `probeWriteProtection`（见 §5），返回值 `success:false` 也被忽略，因为 `prepareDependencies` 直接 `return`。
4. 否则若 `plan.requiresAuthorization || !plan.lockfile.name`：直接 `return`（`:2664-2665`），不安装也不报错。
5. 否则 `await runIsolatedInstall({ worktreePath, runner: ... })`（`:2667-2693`），在 worktree 内运行 `npm ci`/`pnpm install --frozen-lockfile`/`yarn install --immutable`（`daemon/deps/strategy.ts:136-163`）。`prepareDependencies` **不检查** `InstallResult.success`，也不向 `approve` 抛出安装失败。

### 1.3 `planDependencyStrategy`

`daemon/deps/strategy.ts:50-113`：

- 入参：`repoRoot`、`worktreePath`、可选 `probeFn`（`:50-54`）。
- 规范化：`path.resolve(repoRoot)` / `path.resolve(worktreePath)`（`:55-56`），**仅词法规范化，不做 realpath 校验**。
- 锁文件一致性：查找顺序 `package-lock.json`、`pnpm-lock.yaml`、`yarn.lock`（`:33-39`）；读取 `<repoRoot>/<name>` 与 `<worktreePath>/<name>`（`:59-64`）；`consistent = name !== null && hostLock !== null && worktreeLock !== null && hostLock === worktreeLock`（`:65-69`）；`hash()` 在 `:115-117`（`sha256(utf8 content)`）。
- 写保护：`const probeFn = options.probeFn ?? probeWriteProtection; const probe = await probeFn(path.join(repoRoot, ".stagent"))`（`:79-84`）。
- host 依赖存在：`fs.existsSync(path.join(repoRoot, "node_modules"))`（`:86-92`）。
- `strategy = consistent && probe.proven && hostNodeModulesExists ? "SHARED_SYMLINK" : "ISOLATED_INSTALL"`（`:94-97`）。
- `requiresAuthorization = !consistent`（`:111`）。
- 关键组合：**lockfile 一致为 true、host node_modules 存在为 true、probe.proven 为 false** → `strategy="ISOLATED_INSTALL"` 且 `requiresAuthorization=false` → `prepareDependencies` 进入 `runIsolatedInstall`。

### 1.4 写保护探针与挂载

- `probeWriteProtection(targetDir)`：`daemon/deps/write-protection-probe.ts:23-88`：
  - `fs.mkdirSync(base, {recursive:true})`（`:30`）——会创建 `.stagent`；
  - 在 `base` 下创建 `.stagent-wp-probe-<pid>-<hex>`（`:31-35`）、写 `marker`（`:36`）；
  - **【修订】** `fs.chmodSync(probeDir, 0o555)` **仅作用于临时子目录 `probeDir`**（`:38`），对 `base`/`targetDir` 本身没有 chmod；随后尝试写 `probeDir/denied.txt`（`:42`）；
  - 仅 `EACCES/EPERM` 视为 `proven=true`；写成功/其它错误/异常为 `proven=false`（`:46-73`）；
  - `finally` 仅恢复 `probeDir` 的 `0755` 并 `rmSync(probeDir)`（`:74-86`）。
  - **【修订】结论：该探针不是只读检查；它必然写入 `.stagent` 目录及临时子目录并删除子目录（`.stagent` 目录本身可能由不存在变为存在），并且证明范围仅限临时子目录（见 §1.4.1）。**

### 1.4.1 Probe 证明语义逐项核查（第二轮修订，VERIFIED）

所有 `probeWriteProtection` 生产调用点（`grep` 全仓）：

- `daemon/deps/strategy.ts:5` 导入、`:80` `probeFn = options.probeFn ?? probeWriteProtection`、`:81` `await probeFn(path.join(repoRoot, ".stagent"))`；
- `daemon/deps/resolver.ts:4` 导入、`:49` `probeFn = options.probeFn ?? probeWriteProtection`、`:50` `await probeFn(path.resolve(repoRoot, ".stagent"))`；
- 测试调用：`tests/daemon/write-protection.test.ts:7,44`（仅是测试注入/调用点，不是生产调用）。

逐项回答（源码依据均为 `daemon/deps/write-protection-probe.ts:23-88`）：

1. **`probeWriteProtection(targetDir)` 是否修改了 `targetDir` 本身权限？**
   **否（VERIFIED）**。`:26` 仅 `base = path.resolve(targetDir)`；`:30` `mkdirSync(base,{recursive:true})`；`:38` `fs.chmodSync(probeDir, 0o555)` 的变量是 `probeDir = path.join(base, ".stagent-wp-probe-<pid>-<hex>")`（`:31-34`），不是 `base`；`:77` 恢复权限同样只对 `probeDir`；全过程没有 `chmodSync(base)`。
2. **是否仅对其创建的临时子目录执行 chmod？**
   **是（VERIFIED）**。唯一 `chmodSync` 目标为 `probeDir`（`:38`、`:77`），最后 `rmSync(probeDir)`（`:82`）。
3. **`proven=true` 究竟证明了什么？**
   **仅证明（VERIFIED）**：当前进程能在 `base` 下创建 `probeDir`、写入 `marker`、将 `probeDir` mode 设为 `0555`，随后对该 `probeDir` 内写 `denied.txt` 被 OS 以 `EACCES/EPERM` 拒绝（`:30-45,66`）。返回 `{proven:true, method:"chmod-deny", checkedPath: base}`（`:66`）；`checkedPath` 只记录探针父路径，不表示 `base` 自身经过 chmod/只读验证。
4. **它能否证明 `targetDir` 本身不可写？**
   **不能（VERIFIED）**。没有对 `base` 做 chmod、写拒绝测试或权限/ACL 检查；反而 `probeDir` 能在 `base` 下被创建并写入（`:35-36`），说明探针运行时当前进程可在该目录创建条目（除非目录不存在时先 `mkdirSync(base)`，同样未证明 `base` 不可写）。无任何代码对 `base` 自身 try-write 并断言拒绝。
5. **它能否证明其他进程不能在 `targetDir` 下创建文件或目录？**
   **不能（VERIFIED）**。探针不检查 `base` 的 mode/owner/ACL/挂载属性，不读取/设置父目录权限，也不持有排他锁；只修改自己的临时子目录后删除。其他同用户/有权限进程不受临时子目录 chmod 影响。
6. **当前 `SHARED_SYMLINK` 策略为什么依赖这个 probe？**
   源码意图与逻辑（VERIFIED）：`planDependencyStrategy` 以 `consistent && probe.proven && hostNodeModulesExists` 决定 `SHARED_SYMLINK`（`daemon/deps/strategy.ts:94-97`）；`mountDependencySymlink` 默认 `requireWriteProtectionProof=true`（`resolver.ts:47-49`），未 proven 返回 `success:false`（`:51-63`）；注释声称要“证明当前 OS/FS 会拦截对只读目录的写入，才允许共享依赖”（`write-protection-probe.ts:5-14`、`resolver.ts:18-20`）。但实际代码把探针目标设为 `repoRoot/.stagent`（`strategy.ts:81`、`resolver.ts:50`），不是 host `node_modules`，且只 chmod 临时子目录。
7. **如果 probe 只证明 chmod 对临时子目录有效，为什么这足以授权 `SHARED_SYMLINK`？**
   **不足以（VERIFIED）**。源码中没有从“临时子目录 `0555` 拒绝当前进程写入”推导出“host `node_modules` 对 worktree 只读”或“`.stagent` 不可写”的证明链：`mountDependencySymlink` 仅检查 host `node_modules` 存在（`resolver.ts:35-44`），对 `.stagent` 运行上述 probe（`:47-63`），随后直接 `fs.symlinkSync(hostNodeModules, worktreeNodeModules, ...)`（`:79-81`）；无 host `node_modules` chmod/只读挂载/沙箱校验，symlink 的创建也不会限制写入目标。故此安全推论不成立，按任务要求标记：

```text
BLOCKED — CURRENT PROBE DOES NOT ESTABLISH THE REQUIRED SECURITY PROPERTY
```
- `mountDependencySymlink(options)`：`daemon/deps/resolver.ts:22-91`：
  - 检查 host `node_modules` 存在（`:35-44`）；不存在返回 `success:false`（不 throw）。
  - `requireWriteProtectionProof` 默认 true（`:47`）；再次执行 `probeWriteProtection(path.resolve(repoRoot, ".stagent"))`（`:48-50`）；未证明返回 `success:false`（`:51-63`）。
  - 若 worktree `node_modules` 已存在：符号链接则 `unlinkSync`，目录则 `rmSync`（`:66-77`）——这是额外写入/删除副作用。
  - `fs.symlinkSync(hostNodeModules, worktreeNodeModules, ...)`（`:79-81`）；返回 `success:true`（`:85-90`）。
- `runIsolatedInstall`：`daemon/deps/strategy.ts:136-163`：按 lockfile 选择 manager 并运行安装命令；由 `prepareDependencies` 的 runner 以 `detached:true` 子进程启动（`orchestrator.ts:2669-2692`）。

### 1.5 worktree 路径创建

- `getWorktreePath(repoRoot, contractId)`：`daemon/git/worktree-manager.ts:234-252`：
  - `assertSafeContractId(contractId)`（`:235`）；
  - `resolvedRoot = fs.existsSync(repoRoot) ? fs.realpathSync(repoRoot) : path.resolve(repoRoot)`（`:238-240`）；
  - `worktreesDir = path.resolve(resolvedRoot, ".stagent", "worktrees")`（`:241`）；
  - `targetPath = path.resolve(worktreesDir, \`task-${contractId}\`)`（`:242`）；
  - 仅检查 `targetPath.startsWith(worktreesDir + path.sep)`（`:245-249`）。
- `createTaskWorktree(options)`：`daemon/git/worktree-manager.ts:336-431`：
  - `resolvedRoot = path.resolve(repoRoot)`（`:351`），`worktreePath = getWorktreePath(resolvedRoot, contractId)`（`:352`），`branch = generateTaskBranch(contractId)`（`:353`；`branch-guard.ts:28-31` 生成 `task/<id>`）；
  - `ensureStagentExcluded(resolvedRoot)`（`:357`；实现 `:318-334` 追加 `.git/info/exclude`）；
  - 脏工作区检查/确认（`:359-367`）；
  - 创建 `.stagent/worktrees`（`:370-373`）、`git worktree prune`（`:376`）；
  - 已存在 worktree：`force=false` 时抛错（`:379-383`）；`force=true` 时删除；
  - 已存在分支：`force=true` 时删除分支；否则 `git worktree add <path> <branch>`（`:398-410`）；不存在分支则 `git worktree add -b <branch> <path> <baseBranch>`（`:411-414`）；
  - `git worktree add` 失败抛 `WorktreeError`（`:416-421`）。

### 1.6 当前缺陷的精确链路

```
approve() [orchestrator.ts:742]
  -> transition PREPARING/APPROVED [782-789]
  -> createTaskWorktree [795-800 -> worktree-manager.ts:336-431]
       -> getWorktreePath(realpath(repoRoot), contractId) 得到真实 worktreePath
  -> prepareDependencies [802 -> orchestrator.ts:2649-2694]
       -> planDependencyStrategy({repoRoot, worktreePath}) [2651-2654]
            -> consistent(lock) [strategy.ts:59-69]
            -> probeWriteProtection(repoRoot/.stagent) [strategy.ts:79-84; probe:23-88] (副作用)
            -> hostNodeModulesExists [strategy.ts:86-92]
            -> strategy = SHARED_SYMLINK ? : ISOLATED_INSTALL [94-97]
            -> requiresAuthorization = !consistent [111]
       -> if SHARED_SYMLINK: mountDependencySymlink [2656-2662]
            -> 再次 probeWriteProtection [resolver.ts:47-63]
            -> 可能 unlink/rm worktree/node_modules [66-77]
            -> symlinkSync [79-81]
       -> else if requiresAuthorization or no lockfile.name: return [2664-2665]
       -> else runIsolatedInstall [2667-2693] (即使退出失败也被忽略)
  -> transition EXECUTING [803-806]
```

因此若校验时（或 `approve()` 内部二次计算时）probe 返回 `proven=false`，同时 lockfile 一致、host `node_modules` 存在，当前代码必然走到 `runIsolatedInstall`；预检针对 `REPO_ROOT` 的结果无法约束此处对真实 `worktreePath` 的重新计算。

---

## 2. `approve()` 拆分方案（三个逻辑阶段）

### 2.1 阶段定义

建议将依赖准备从 `approve()` 中的一个私有方法拆为三个显式阶段/方法（名称可调整；均保持默认 fail-closed）：

#### Phase 1 — 创建 worktree（`createPreparedWorktree`）

- 调用 `createTaskWorktree({...})`（仍处于 `approve` 的 `withContractLock` 内）。
- **不调用** `prepareDependencies`、**不调用** `planDependencyStrategy`、**不调用** `mountDependencySymlink`、**不调用** `runIsolatedInstall`。
- 成功后立即获取并规范化：
  - `repoRootReal = fs.realpathSync(this.repoRoot)`；
  - `worktreePathExpected = getWorktreePath(repoRootReal, contractId)`；
  - `worktreePathReal = fs.realpathSync(worktreePathExpected)`；
  - 断言 `worktreePathReal === worktreePathExpected`，且 `lstat` 为非 symlink 目录，父链无 symlink；不满足即抛错进入失败处理（不继续依赖阶段）。
- 任何 `createTaskWorktree` 异常保持现有 `approve` catch 语义处理；不在失败时自动删除已创建的 worktree/branch/Git 元数据（见 §6）。

#### Phase 2 — 针对真实 worktreePath 验证依赖策略与全部前置条件（`validateDependencyPlan`）

- 使用**真实的** `worktreePathReal`（不是 `REPO_ROOT`）调用一次：
  ```ts
  const plan = await planDependencyStrategy({
    repoRoot: repoRootReal,
    worktreePath: worktreePathReal,
  });
  ```
- 在同一验证函数内计算并冻结绑定对象 `ValidatedDependencyPlan`（见 §4）：
  - 必须满足全部条件，否则立即 fail-closed：
    - `plan.strategy === "SHARED_SYMLINK"`；
    - `plan.lockfile.consistent === true`；
    - `plan.lockfile.name !== null`；
    - `plan.hostNodeModulesExists === true`；
    - `plan.requiresAuthorization === false`；
    - **【第二轮修订】不得以当前 `plan.probe.proven === true` / `plan.probe.method === "chmod-deny"` 作为安全证明**：当前 probe 只证明临时子目录 chmod 后当前进程写入被拒，不证明 `.stagent`/host `node_modules` 只读（§1.4.1、§5.4）；Phase 2 必须额外要求一个经独立设计/验证的只读依赖视图安全证明（当前源码不存在，标记 `BLOCKED` / `NEEDS VERIFICATION`）；该证明缺失时必须失败，不得应用 `SHARED_SYMLINK`；
    - 真实路径/目录状态/lockfile 哈希/`node_modules` 状态与绑定指纹一致（见 §4；仅用于失效检测，不替代安全证明）。
  - **禁止**在 Phase 2 调用 `mountDependencySymlink`/`runIsolatedInstall`，也禁止调用任何会修改 worktree 内 `node_modules` 的操作。
  - 若 `plan.strategy === "ISOLATED_INSTALL"`，或当前仅有旧 probe 证明而缺少新安全证明：**直接抛出/返回明确失败**（例如新错误码 `E_DEPENDENCY_PLAN_NOT_SHARABLE` / `E_DEPENDENCY_WRITE_PROTECTION_UNPROVEN` / `E_DEPENDENCY_SECURITY_PROOF_MISSING`），**无论 `requiresAuthorization` 为何值都不得调用 `runIsolatedInstall`**。
- 将 `ValidatedDependencyPlan` 以**本地、单次使用对象**返回给 Phase 3，不写入磁盘、不跨请求缓存、不放入合同/Evidence/manifest 以外状态。

#### Phase 3 — 仅验证通过后才应用依赖策略（`applyValidatedDependencyPlan`）

- 再次实时重算绑定指纹与所有输入（`assertValidatedPlanCurrent(validated)`）；任何字段变化（见 §4）→ 抛错 fail-closed，不应用任何操作。
- **【第二轮修订】** 本阶段仅在将来已有经独立验证的“host 依赖只读、worktree 无法通过 symlink 修改 host 依赖”机制且 Phase 2 证明通过后才可进入；**当前实现下 Phase 3 的 `SHARED_SYMLINK` 应用路径处于 BLOCKED，不得实现/执行**。未来若该机制被设计并验证，需满足：
  - 调用修改后的挂载/依赖视图函数（不得直接沿用当前可能被绕过的普通 symlink，需与安全证明机制一致）；
  - 不再独立重新跑一份“可能改变结论”的 probe；复用经过验证的 proof/state 绑定；
  - 在应用前的最后同步步骤重新检查关键 `lstat/realpath` 绑定（见 §5）；
  - 如果 `worktreePath/node_modules` 已存在，**不要无条件删除**：仅当它是预期的同目标安全视图且一致时允许幂等；否则抛出 `E_DEPENDENCY_WORKTREE_NODE_MODULES_CONFLICT`，不删除未知现场；
  - 应用失败或返回 `success!==true` 时必须抛出错误，不再只返回 `success:false` 被忽略；
  - 应用完成后再次校验依赖视图实际属性与绑定一致。
- 只有 Phase 3 成功返回，`approve()` 才 `store.transition({ lifecycleState: "EXECUTING" })`（`orchestrator.ts:803-806`），再执行 `prepareDispatchGate`、`issueExecForContract`、`seedReworkOnApprove`。
- 建议将三阶段表达为清晰代码结构（示意）：

```ts
await createPreparedWorktree(contractId, current);
const validated = await validateDependencyPlanForWorktree(contractId);
await applyValidatedDependencyPlan(contractId, validated);
this.store.transition({ contractId, lifecycleState: "EXECUTING" });
```

- **不再存在**“验证未通过则自动转 `ISOLATED_INSTALL`”的分支。`runIsolatedInstall()` 不再从 `prepareDependencies`/`approve()` 调用；可保留该导出供显式独立授权入口/测试，但不得在默认审批路径可达。
- **【第二轮修订】当前源码状态**：没有任何已实现的只读依赖视图安全证明机制，故当前 `approve` 即使按三阶段改写，Phase 2 也必须对所有依赖情形 fail-closed / BLOCKED；不得通过放宽为当前 `SHARED_SYMLINK` 或 `ISOLATED_INSTALL` 来绕过。

---

## 3. 真实路径一致性

### 3.1 `getWorktreePath()` 推导与实际

- `getWorktreePath(repoRoot, contractId)`（`daemon/git/worktree-manager.ts:234-252`）：
  1. `assertSafeContractId(contractId)`（`:235`）；
  2. 若 `repoRoot` 存在，`resolvedRoot = fs.realpathSync(repoRoot)`，否则 `path.resolve(repoRoot)`（`:238-240`）；
  3. `worktreesDir = path.resolve(resolvedRoot, ".stagent", "worktrees")`（`:241`）；
  4. `targetPath = path.resolve(worktreesDir, "task-" + contractId)`（`:242`）；
  5. 校验 `targetPath.startsWith(worktreesDir + path.sep)`（`:245-249`）。
- `realpathSync` 影响：
  - macOS `/var` → `/private/var` 等路径别名会被统一为真实路径；`git worktree list` 也输出 realpath，因此后续路径需以 realpath 形式比较（源码注释 `:236-237`）；
  - 如果 `repoRoot` 或其任一父目录被替换成 symlink，`realpathSync` 结果会改变；不得仅比较词法字符串或 `path.resolve` 结果；
  - 对未来 worktreePath，`getWorktreePath(repoRootReal, contractId)` 只有在工作目录创建前后保持 `repoRootReal` 不变时才是稳定预期；worktree 创建后必须再次 `fs.realpathSync(worktreePath)` 并与预期比较，且检查父链 `lstat` 均非 symlink。
- `createTaskWorktree` 实际创建：
  - `resolvedRoot = path.resolve(repoRoot)`（非 realpath，`worktree-manager.ts:351`），但随后调用 `getWorktreePath(resolvedRoot, ...)`（`:352`）内部做 realpath；`git worktree add` 的目标路径即该实路径；
  - 创建前会 `ensureStagentExcluded`、`git worktree prune`、检查 worktree 是否已存在（`force=false` 抛错，`:379-383`）、检查 task branch 是否存在（`:396-414`）；这些步骤表明创建后路径可能存在历史/半配置现场，不能假设一定全新。
- 一致性断言要求（Phase 1 后、Phase 2 前）：
  1. `repoRootReal === fs.realpathSync(this.repoRoot)`；
  2. `expectedWorktreePath === getWorktreePath(repoRootReal, contractId)`；
  3. `actualWorktreeReal === fs.realpathSync(expectedWorktreePath)` 且 `actualWorktreeReal === expectedWorktreePath`；
  4. `lstat(actualWorktreeReal)` 为目录、非 symlink；父级 `repoRootReal/.stagent`, `repoRootReal/.stagent/worktrees` 逐级 `lstat` 非 symlink 且 realpath 等于词法路径；
  5. `actualWorktreeReal` 位于 `repoRootReal/.stagent/worktrees/` 下（用规范化 realpath 比较，不只 `startsWith` 原始字符串）。
- 明确禁止：把 `approve` 前对 `REPO_ROOT` 计算出的 `DependencyPlan` 作为 worktree 阶段的证明；Phase 2 必须使用真实 worktree path 重新计算并绑定。

### 3.2 稳定性假设

- 假设在同一 `approve` 调用期间没有恶意并发进程重命名/替换 `repoRoot`、`.stagent`、`worktrees` 或 worktree 目录；但代码需检测可检测的变化（realpath/lstat/指纹）并使 plan 失效；外部恶意并发在最后检查与系统调用之间的 TOCTOU 不能仅靠 Node 路径 API 完全消除（见 §9）。
- 假设 `fs.realpathSync(repoRoot)` 在验证窗口内不变；若外部改动（挂载点、symlink swap），指纹比较失败即 fail-closed。

---

## 4. plan 有效性和失效规则

### 4.0 当前源码真实 TypeScript 类型（第二轮修订，VERIFIED）

以下为当前源码**实际存在**的字段，不是设计提案；设计提案字段仅见 §4.1 并明确标注。

- `WriteProtectionProbe`（`daemon/deps/write-protection-probe.ts:16-21`）：
  - `proven: boolean`（`:17`）
  - `method: "chmod-deny" | "unavailable"`（`:18`）
  - `checkedPath: string`（`:19`）
  - `reason?: string`（`:20`，可选）
  - 当前没有 `validatedAt`、`probeId`、`targetDirWritable`、`hostNodeModulesWritable` 等字段。
- `DependencyStrategy`（`daemon/deps/strategy.ts:15`）：`"SHARED_SYMLINK" | "ISOLATED_INSTALL"`。
- `LockfileCheck`（`daemon/deps/strategy.ts:17-22`）：
  - `name: string | null`（`:18`）
  - `hostHash: string | null`（`:19`）
  - `worktreeHash: string | null`（`:20`）
  - `consistent: boolean`（`:21`）
- `DependencyPlan`（`daemon/deps/strategy.ts:24-31`）：
  - `strategy: DependencyStrategy`（`:25`）
  - `reasons: string[]`（`:26`）
  - `probe: WriteProtectionProbe`（`:27`）
  - `lockfile: LockfileCheck`（`:28`）
  - `hostNodeModulesExists: boolean`（`:29`）
  - `requiresAuthorization: boolean`（`:30`）
  - 当前 `plan.probe` 字段即上述 `WriteProtectionProbe`；`probe.proven` 的源码语义见 §1.4.1，不能将其解释为 `targetDir`/host `node_modules` 只读证明。
  - `DependencyMountResult`（`daemon/deps/resolver.ts:8-16`）：`success`、`durationMs`、`targetPath`、`linkPath`、可选 `warning`/`probe`。

### 4.1 建议的绑定数据结构（**DESIGN PROPOSAL，非当前已实现字段**，不实施）

> **【第二轮修订】** 以下字段除 `WriteProtectionProbe`/`DependencyPlan` 引用外均为**设计提案**，不是当前源码事实；其中 `observedProbe` 仅作为诊断/失效绑定记录，**不是安全证明**。`securityProof` 为未来待设计的安全证明占位设计提案，当前实现不存在，状态为 `BLOCKED`/`NEEDS VERIFICATION`。

```ts
interface DependencyPlanBinding {
  schemaVersion: 1;
  planId: string;                 // 设计提案：单次随机/递增 ID，仅内存，单次使用
  repoRootReal: string;
  repoRootDevIno: { dev: number; ino: number };
  contractId: string;
  worktreePathExpected: string;
  worktreePathReal: string;
  worktreeDevIno: { dev: number; ino: number; mode: number };
  hostLockfile: { name: string; path: string; sha256: string; size: number; dev: number; ino: number; mtimeMs: number };
  worktreeLockfile: { name: string; path: string; sha256: string; size: number; dev: number; ino: number; mtimeMs: number };
  stagentDir: { path: string; dev: number; ino: number; mode: number; mtimeMs: number; ctimeMs: number };
  hostNodeModules: { path: string; realPath: string; dev: number; ino: number; isSymlink: boolean };
  observedProbe: WriteProtectionProbe; // 仅记录现有 probe 观测；不构成 targetDir/host node_modules 写保护证明
  securityProof: null;            // 设计提案：当前源码无可用安全证明机制，保持 null / BLOCKED，直到另行设计并单独授权
}

interface ValidatedDependencyPlan {
  plan: DependencyPlan;           // 原 DependencyPlan 输出
  binding: DependencyPlanBinding;
  consumed: boolean;              // 设计提案：Phase 3 只能消费一次
}
```

### 4.2 失效判据表

| 输入/状态 | 采集内容（在 Phase 2、probe 之后采集） | 必须在 Phase 3 应用前重新核对；失效条件 | 失效动作 |
|---|---|---|---|
| `repoRoot` realpath | `fs.realpathSync(this.repoRoot)`；`stat` 的 `dev/ino`；父链无 symlink | realpath 变化、dev/ino 变化、路径变为 symlink/不可解析 | fail-closed，不应用任何依赖操作 |
| `worktreePath` | 预期 `getWorktreePath(repoRootReal, contractId)`；实际 `fs.realpathSync`；`dev/ino/mode`；`lstat` 目录/非 symlink；父链无 symlink | 任一不等、工作树被替换、变成 symlink、父目录链接变化、创建后路径被重新绑定到其它目录 | fail-closed |
| lockfile 内容及 hash | host/worktree 逐一定位 `firstLockfile` 名称；要求常规文件、非 symlink；读取原始 UTF-8 字节；`sha256`；size/dev/ino/mtime | 文件缺失、类型变化、内容 SHA-256 变化、路径变化、两文件 hash 不再相等、stat 变化 | fail-closed（不进入 ISOLATED_INSTALL） |
| `.stagent` 写保护状态及目录状态指纹 | `lstat(repoRootReal/.stagent)`：目录、非 symlink、`dev/ino/mode`、`mtimeMs`/`ctimeMs`；`fs.realpathSync` 等于词法路径；`observedProbe.checkedPath` realpath 相同。**当前 `probe.proven` 只记录临时子目录 chmod 结果，不是 `.stagent`/host `node_modules` 写保护证明（§1.4.1）** | 目录被替换/成为 symlink、dev/ino/mode 变化、`checkedPath` 不一致、目录状态指纹变化（注意探针本身会修改 `.stagent` 目录 mtime，因此绑定必须在 probe 完成后采集，且采集与 Phase 3 之间不得有其它写入）；**缺少独立安全证明即 BLOCKED，不得仅凭 `probe.proven` 放行** | fail-closed / BLOCKED |
| `node_modules` 状态 | host `repoRootReal/node_modules`：`realpath`、`lstat` 类型、`dev/ino`（是否存在、是否为 symlink）；worktree `node_modules`：必须不存在，或仅允许已是同一 `host` 目标的预期安全视图（**当前普通 symlink 不满足只读证明，§5.4**） | host 缺失/改为非目录或指向变化、dev/ino 变化；worktree 出现未知文件/目录/错误 symlink；仍缺少 host 只读安全证明 | fail-closed；不删除未知 `node_modules` |
| `worktreePath` 与 lockfile 路径绑定 | `worktreePathReal` 必须在 `repoRootReal/.stagent/worktrees/` 内且 `basename === task-<contractId>` | 路径越界、basename 不符、路径被重定向 | fail-closed |
| probe 结果有效期 | `planId` 单次、`ValidatedDependencyPlan.consumed`（设计提案）；`observedProbe` 仅诊断；不依赖松散 TTL 作为证明 | 任何字段重新计算不一致、已被消费、跨请求/跨异步任务复用、在验证与 Phase 3 之间发生任意文件写入/调用（含 `await` 间隙引入的操作）；无 `securityProof` | fail-closed / BLOCKED；要求重新从 Phase 2 验证 |
| plan 策略本身 | `strategy === "SHARED_SYMLINK"`、`lockfile.consistent === true`、`hostNodeModulesExists === true`、`requiresAuthorization === false`；**且须有独立有效 `securityProof`（当前不存在）** | 任一不满足（尤其 `ISOLATED_INSTALL`，即使 `requiresAuthorization=false`、probe 失败但 lock 一致）；或只有旧 `probe.proven=true` 而无安全证明 | **禁止进入 ISOLATED_INSTALL**；当前状态直接失败 / BLOCKED |
| 合同/worktree 关系 | 合同 ID、`authorization.git.base_branch`、任务分支/ worktree 路径 | 合同 revision/任务分支/worktree 被修改或复用别的 contract ID | fail-closed |

### 4.3 失效处理

- 任何失效均抛出/返回明确错误码（建议 `E_DEPENDENCY_PLAN_STALE`、`E_DEPENDENCY_SHARED_VIEW_UNAVAILABLE`、`E_DEPENDENCY_PLAN_NOT_SHARABLE`），由 `approve` 的失败路径处理（§6）。
- **不得**在失效后自动重新计算并继续执行、不得自动选择 `ISOLATED_INSTALL`、不得复用旧的已验证 plan 重试；重新审批必须重新走 Phase 1→2→3（或已有 worktree 的显式恢复流程需另行设计/授权）。

---

## 5. Probe 方案评估

### 5.1 现有注入缝与实现事实

- `planDependencyStrategy` 接受可选 `probeFn?: (dir) => Promise<WriteProtectionProbe>`（`daemon/deps/strategy.ts:53`，默认 `probeWriteProtection` `:80`）。
- `mountDependencySymlink` 接受 `requireWriteProtectionProof?: boolean` 与 `probeFn?`（`daemon/deps/resolver.ts:25-26`，默认 `true` 与 `probeWriteProtection` `:47-50`）。
- `prepareDependencies` 当前调用两者时均**未传** `probeFn`/`requireWriteProtectionProof`（`orchestrator.ts:2651-2660`），因此生产总是使用默认探针，且挂载阶段会**再次**探针。
- 探针实现（`write-protection-probe.ts:23-88`）具有写入副作用：
  - `mkdirSync(base)` 可能创建 `.stagent`；
  - 创建/写入/删除 `.stagent/.stagent-wp-probe-<pid>-<hex>`；`chmod 0555` 后尝试写并在 finally 改回 0755、`rmSync`；
  - 任何异常路径可能留下探测目录（finally 清理失败被 catch 忽略 `:78-85`）。

### 5.2 是否能只读验证（第二轮修订）

- 结论：**不能以严格只读方式可靠证明写保护**；且**当前 `probeWriteProtection` 即使执行写探针也不能证明本设计所需的 `.stagent`/host `node_modules` 写保护**（§1.4.1，`BLOCKED — CURRENT PROBE DOES NOT ESTABLISH THE REQUIRED SECURITY PROPERTY`）。
  - `fs.accessSync(dir, W_OK)` / 权限位检查只反映当前进程权限位/ACL 视图，不能证明内核/文件系统会拒绝实际写入（例如 root、Windows ACL、某些虚拟/网络 FS、只读挂载标志不可由 Node 统一读取）。
  - 现有 `probeWriteProtection` 的实现只对**自己创建的临时子目录**做 `chmod 0555` 并尝试写入被拒测试（`write-protection-probe.ts:31-45`），不修改/检查 `targetDir`（`.stagent`），不检查 host `node_modules`，不锁定/验证其他进程行为；因此不能以“实际写入被拒”作为 `proven=true` 的安全推论依据。
- 分层设计（修订后）：
  1. **快速只读前置检查**（不产生写入）：路径 realpath/lstat、模式、目录存在性、lockfile 类型与哈希、host `node_modules` 类型/目标；不满足直接 fail-closed，不调用探针。
  2. **安全证明缺口**：当前不存在可接受的写保护/只读依赖视图证明机制；不得将当前 `probe.proven=true`（临时子目录 chmod-deny）视为证明。任何未来证明（如 OS 只读 bind mount、容器/挂载隔离、独立依赖副本或其它可验证机制）必须另行设计、验证并授权；在此之前 Phase 2/3 必须 fail-closed / `BLOCKED`。
  3. 若部署环境要求预检绝不产生任何写入，同样应标记 `BLOCKED` 并另行设计；本设计不把做不到的事描述为解决。
  4. `probeFn` 测试注入仍可用于测试“当前 probe 行为/调用顺序”与失败分支，但生产默认不得把返回 `proven:true` 的测试替身作为安全证明，也不得放宽 fail-closed。

### 5.3 避免验证结果与实际依赖操作之间的状态漂移（保留并修订）

1. **单一验证点**：未来引入有效安全证明机制后，Phase 2 只对真实 worktree 做一次验证，随后立即采集 `DependencyPlanBinding`；当前旧 probe 不能作为该证明。
2. **禁止二次独立 probe 改变结论**：替换 `prepareDependencies` 中对 `mountDependencySymlink` 的调用，使用基于 `ValidatedDependencyPlan` 的应用路径；不要依赖 `mountDependencySymlink` 内部的二次 probe（它当前会返回 `success:false` 但调用方忽略结果）。若保留两次 probe，必须要求第二次成功且两次结论/绑定一致，否则 fail-closed。
3. **最后同步复检**：Phase 3 在执行依赖视图操作前同步重算并比较 §4 所有绑定字段；最后复检与应用操作之间不得有 `await`、事件循环让出、用户回调或其它写入机会；代码结构应把“复检 + 应用 + 结果校验”放在同一同步函数中（注意 `mountDependencySymlink` 目前是 `async` 且内部可能 `await probeFn`）。
4. **单次消费**：`ValidatedDependencyPlan.consumed = true` 在任何应用尝试前设置（或应用前原子检查后立即置 true），重试/重入必须拒绝；不在内存缓存跨调用复用。
5. **无法消除的残余（明确披露，不声称已解决）**：
   - 进程/文件系统外部并发可能在 `lstat/realpath` 复检之后、`symlinkSync` 之前替换父目录/`.stagent`/worktree 路径；Node 路径 API 无法原子化跨路径的 no-follow 操作（除非进一步引入基于目录 fd 的 OS 原语，属于未来增强）；
   - **当前 probe 不证明 `.stagent` 或 host `node_modules` 只读**；即使未来有证明，也只能覆盖当时当前用户/当前挂载/指定对象，不能保证后续 mount 变更、权限变更或其它用户/进程行为；
   - `probeWriteProtection` 自身创建临时目录失败/清理失败可能留下现场；失败时 fail-closed，不自动清理未知现场（可由后续审计处理）；
   - 当前 `mountDependencySymlink` 的普通 symlink 不限制 worktree 进程写入 host `node_modules`（§5.4），在证明机制上线前不得使用。
6. `probeFn` 测试注入仍可用于单元/集成测试验证调用顺序与失败分支；但生产默认不得注入返回 `proven:true` 的假探针。测试替身必须只存在于测试文件。

### 5.4 SHARED_SYMLINK 安全边界（第二轮修订，B3）

#### 5.4.1 源码事实（VERIFIED）

- `mountDependencySymlink` 目标路径：`hostNodeModules = path.resolve(options.repoRoot, "node_modules")`，`worktreeNodeModules = path.resolve(options.worktreePath, "node_modules")`（`daemon/deps/resolver.ts:29-33`）。
- 写保护检查只针对 `.stagent`：
  - `resolver.ts:47-50`：`probeFn = options.probeFn ?? probeWriteProtection; await probeFn(path.resolve(options.repoRoot, ".stagent"))`，不是 host `node_modules`；
  - `strategy.ts:80-84`：同样只对 `path.join(repoRoot, ".stagent")` 调用 probe。
- 检查通过后仅执行普通符号链接创建：`const symlinkType = process.platform === "win32" ? "junction" : "dir"; fs.symlinkSync(hostNodeModules, worktreeNodeModules, symlinkType);`（`resolver.ts:79-81`）。没有 `chmodSync(hostNodeModules)`、没有只读 bind mount/mount 选项、没有容器/OS 沙箱层、没有对目标目录权限/ACL/只读标志的检查或修改。
- Worktree 内的验证命令由 `runCommand` 以 `cwd: worktreeRoot` 直接 `spawn(executable,args,{cwd,env,shell:false,detached:true})` 执行（`daemon/runner/command-runner.ts:548-556`；`daemon/mcp/gateway.ts:2191-2192`）；`writable_paths`/Gateway 文件工具检查只约束 Gateway 工具调用，不能阻止子进程通过普通 `fs` API/系统调用沿 symlink 写入。当前用户对 host `node_modules` 有正常写权限（B1 安装产物为常规目录）时，`worktree/node_modules/some-file` 写入会被 OS 解析到 host `node_modules/some-file`。
- `probeWriteProtection` 只 chmod 临时 `.stagent/.stagent-wp-probe-*` 子目录（`write-protection-probe.ts:31-38,77`）；既不保护 host `node_modules`，也不限制 worktree `node_modules` symlink 指向的 host 目录写入。

#### 5.4.2 问题逐项回答

| 问题 | 结论与依据 |
|---|---|
| worktree 代码通过 `node_modules` symlink 能否修改 host `node_modules`？ | **能（VERIFIED，基于源码与 OS symlink 语义）**：`resolver.ts:79-81` 创建普通 symlink；`resolver.ts:29-33` 目标为 host `node_modules`；无 chmod/mount/sandbox 限制；同用户进程对 host `node_modules` 普通目录有写权限，写入 symlink 路径会落到目标目录。 |
| 当前 probe 是否对这种写入能力提供任何限制？ | **否（VERIFIED）**：probe 目标为 `repoRoot/.stagent`（`strategy.ts:81`、`resolver.ts:50`），只 chmod 自己创建的临时子目录（`write-protection-probe.ts:38,77`），不接触 host `node_modules`，不检查 symlink 目标权限。 |
| 当前设计的威胁模型是否允许 worktree 修改 host 依赖目录？ | **不允许**（本设计前文与验收约束明确 host `node_modules` 禁止写；原 `SHARED_SYMLINK` 注释也声称“只读共享依赖视图”，`resolver.ts:18-20`；但源码无任何机制实现该约束）。若产品威胁模型改为允许，必须显式重新审批；在此之前按禁止处理。 |
| 如果不允许，现有 `SHARED_SYMLINK` 是否满足要求？ | **不满足（VERIFIED）**。普通 symlink 不提供只读隔离；当前 probe 与 `.stagent` 权限无关；**必须标记：`BLOCKED — CURRENT SHARED_SYMLINK DOES NOT ESTABLISH HOST NODE_MODULES WRITE ISOLATION`**。 |
| 是否应将 `SHARED_SYMLINK` 也标记为 BLOCKED？ | **是（设计裁定）**。在引入并验证真正限制 host 依赖写入的机制前，`SHARED_SYMLINK` 与 `ISOLATED_INSTALL` 均不得在默认 `approve` 路径自动应用；默认 fail-closed。不得以“探针通过”或“`writable_paths` 只含 `src/**`”为由认定 host `node_modules` 安全。 |

#### 5.4.3 后续可行方向（DESIGN PROPOSAL / NEEDS VERIFICATION，不是当前已实现事实）

- 未来可评估的隔离方案（需单独设计、实现与验证，不在本轮授权）包括：操作系统级只读绑定挂载（若平台支持且可验证）、在容器/沙箱内运行验证命令（与 `SANDBOX_ENFORCED` 路线一致）、将 host 依赖复制到 worktree/隔离目录并由权限系统阻止写回，或通过平台能力实际测试 host 目标不可写并绑定该证明；任何方案都必须证明“worktree 任意子进程无法修改 host `node_modules`”，而非仅临时子目录 chmod 或文件名/路径检查。
- 在这些方案实现/验证前，禁止把 `SHARED_SYMLINK` 或 `ISOLATED_INSTALL` 作为默认审批可执行结果。

---

## 6. 失败与恢复语义

### 6.1 worktree 创建后验证失败的状态机

状态机约束（`src/lib/state-machine.ts:167-189`）：`PREPARING` 允许迁移到 `["EXECUTING", "PENDING_APPROVAL", "ABORTED"]`（`:176`）；`PENDING_APPROVAL` 允许到 `PREPARING`/`ABORTED`（`:174`）。

设计决策（推荐）：

| 场景 | 合同状态处理 | Worktree/分支/元数据 | 重试 | 半配置识别 |
|---|---|---|---|---|
| Phase 2 验证失败（`strategy !== SHARED_SYMLINK`、probe 未证明、**当前 probe 仅 chmod 临时子目录不构成 `.stagent`/host `node_modules` 写保护证明**、lockfile 不一致/缺失、绑定失败、路径不符、缺少独立 `securityProof`） | **不得进入 EXECUTING**；沿用 `approve` catch 路径回退 `PREPARING → PENDING_APPROVAL` 且 `approval.status → PENDING_REVIEW`（`approve` `:853-857`），并写 BLOCKED Evidence（`reasonCode: "PREPARATION_INTERRUPTED"`，summary 携带明确新错误码，如 `E_DEPENDENCY_PLAN_NOT_SHARABLE` / `E_DEPENDENCY_SECURITY_PROOF_MISSING`；是否写 Evidence 沿用现有签名流程与授权；不得静默成功） | **保留**已创建的 `.stagent/worktrees/task-<contractId>`、任务分支 `task/<contractId>`、`.git/worktrees` 元数据、`.git/info/exclude` 变更、`.stagent` 目录/探针已清理后的状态；**不自动删除/回退/重置** | 默认 **不允许直接重试 approve**：`createTaskWorktree` 已存在 worktree 会因 `force=false` 抛错（`worktree-manager.ts:379-383`）；必须先经显式恢复/清理授权（另行设计），或改由新合同/新 contract ID；禁止在 `approve` 中静默 `force=true`/自动删除 | 检测 `contract.lifecycle_state === PENDING_APPROVAL` 但 `worktreePath` 已存在 / task branch 已存在 / `.stagent/contracts/<id>.json` 残留 / 同 ID BLOCKED Evidence；在 `approve` 入口或新增恢复检查中返回显式 `E_HALF_CONFIGURED_WORKTREE`（不得自动清理，不将已有 worktree 当作可复用成功状态） |
| Phase 3 应用失败（symlink 创建失败、绑定复检失败、worktree `node_modules` 冲突） | 同上：不得进入 EXECUTING；catch 回退 `PENDING_APPROVAL/PENDING_REVIEW`；写 BLOCKED Evidence（若签名/写盘可执行）；不自动安装/不自动删除 | 可能留下部分 symlink/文件（按实际失败点）；连同 worktree/branch 一起保留审计；不自动清理 | 同 Phase 2；必须先人工/显式授权处理半配置现场 | 同上；记录错误码与已存在路径状态 |
| Phase 1 `createTaskWorktree` 失败 | 现有 catch：`DirtyWorktreeConfirmationRequiredError` 回退 PENDING_APPROVAL/PENDING_REVIEW 并抛（`:835-842`）；其它错误写 BLOCKED Evidence（`:844-852`）并回退 PENDING（`:853-857`），`writeEvidence` 失败则外抛，合同可能停留 PREPARING | 可能已创建 `.stagent/worktrees` 目录、部分 `.git/worktrees`/分支/Git 对象/`.git/info/exclude`；不自动清理 | 同上 | 检查 worktree 路径、branch ref、`.git/worktrees`、锁残留等；不自动 `force` 覆盖 |
| `createTaskWorktree` 前 `approve` 失败（状态/审批/Demo gate） | 现有语义；无依赖阶段 | 无/已有旧现场 | 按现有业务 | 现有逻辑 |
| Phase 3 成功但后续 `prepareDispatchGate` 失败/`issueExecForContract`/`seedRework` 失败 | 现有 gatePrep `!ok` 路径（`:809-826`）已有 BLOCKED Evidence + 回退；其它异常 catch 同上；EXECUTING 可能已 transition（`:803-806`）后失败 → catch 回退 | worktree/task branch/symlink/rework 等按已发生步骤保留 | 同上，不自动清理 | 检查实际存在状态；不把半配置当作成功 |

### 6.2 是否允许自动重试/清理

- **不自动清理任何未知现场**（worktree、branch、Git 元数据、Evidence、`.stagent`、可能的 node_modules symlink、锁/guard 文件）；也不在 `approve` 内自动 `git worktree remove`/`branch -D`/`rm -rf`。
- **不自动重试**在验证/应用失败后复用同一 plan 或同一 worktree；重试只能由调用方在明确检查/恢复后发起新的审批流程。
- 明确的半配置状态识别应做到：
  - 读取 contract 当前 lifecycle、approval、`authorization.git.task_branch`；
  - 读取 `getWorktreePath` 是否存在、是否匹配预期 realpath、branch ref 是否存在；
  - 记录失败阶段与新错误码；在 `approve` 前或恢复入口返回明确错误（具体恢复 API 需另行设计与授权，本文不授权自动修复）。
- 同一 `approve` 内的 `try/catch/finally` 不删除任何现场；仅可清理内存中的本地 plan 变量/释放合同锁（`withContractLock` finally 会删除锁文件 `contract-mutex.ts:182-195`）。锁文件属瞬时锁释放，不是现场清理。

---

## 7. 测试矩阵

> 以下测试均在实现阶段另行授权后编写/运行；本轮未执行。测试需使用 spy/注入点验证调用顺序，且用**失败即抛错**的 `runIsolatedInstall` 替身（或断言调用次数 0）证明绝不执行安装写入。

| # | 场景 | 前置/输入 | 期望结果 |
|---|---|---|---|
| T1 | **【第二轮修订，未来条件】** 成功路径 `SHARED_SYMLINK` | **只有当未来存在经独立验证的只读依赖视图/安全证明机制时**：真实 worktree 已创建、lockfile host/worktree 一致、该新机制证明通过、host `node_modules` 存在 | 未来该机制通过后 Phase 2 才可进入；Phase 3 创建只读受控依赖视图；随后才 transition `EXECUTING`；无 `runIsolatedInstall` 调用。**当前源码状态：该机制不存在，T1 不得通过当前 probe 成立，当前路径 BLOCKED** |
| T2 | **关键负向：probe 未证明 + lockfile 一致** | lockfile 一致、host `node_modules` 存在、`probeFn` 返回 `{proven:false}` | Phase 2 直接失败；`strategy` 即使计算为 `ISOLATED_INSTALL` 或已拒绝，`runIsolatedInstall` **调用次数严格为 0**；不进入 `EXECUTING`；合同回退 `PENDING_APPROVAL/PENDING_REVIEW`；不删除 worktree/branch；BLOCKED Evidence/错误码按设计记录 |
| T3 | host `node_modules` 缺失（即使`probe.proven=true`） | lockfile 一致、`hostNodeModulesExists=false`、探针结果按当前实现 `proven=true` | **【第二轮修订】** 不得把当前 probe 当作安全证明；不得调用 `runIsolatedInstall`；fail-closed（策略非 SHARED_SYMLINK / 缺少独立安全证明）；合同回退 |
| T4 | lockfile 不一致 | host/worktree `package-lock.json` 内容不同 | Phase 2 失败；不 mount/不 install；回退；记录原因（`requiresAuthorization` 不应导致静默 return） |
| T5 | lockfile 缺失 / 任一侧不存在 / symlink 或非常规文件 | 删除/替换 lockfile 或把 lockfile 设为 symlink | Phase 2 只读检查失败；不跟随 symlink、不 install；fail-closed |
| T6 | Phase 2 与 Phase 3 之间 lockfile 内容变化 | 在验证后修改 worktree/host lockfile（测试 hook/替换函数） | `assertValidatedPlanCurrent` 检测 SHA-256/size/stat 变化 → plan 失效 → 不创建 symlink、不 install；合同回退 |
| T7 | `.stagent` 被替换为 symlink/权限或 dev/ino 变化 | 验证后替换 `.stagent` 或 chmod/替换目录 | 绑定指纹不匹配 → fail-closed；不 mount/install |
| T8 | `worktreePath` 不匹配/被替换 | 修改 `getWorktreePath` 期望、重命名/软链替代真实 worktree、父目录 symlink | Phase 1/2 路径断言失败 → fail-closed；不操作依赖；保留现场 |
| T9 | repoRoot realpath 变化 | repoRoot 或其父级变为 symlink/替换 | 绑定失效 → fail-closed |
| T10 | host `node_modules` 状态变化 | 验证后删除/替换 host `node_modules` 或改为 symlink 指向变化 | 绑定失效 → fail-closed；不创建/修改 worktree node_modules |
| T11 | worktree `node_modules` 已存在（目录/错误 symlink/正确 symlink） | 预置不同状态 | 非预期的存在 → fail-closed/不删除；若为预期同目标 symlink 按设计实现幂等或明确错误策略；不得删除未知目录 |
| T12 | plan 被重复消费/跨调用复用 | 同一 `ValidatedDependencyPlan` 调用两次 | 第二次拒绝（`consumed` 标志/planId 校验）；不产生第二次操作 |
| T13 | Worktree 创建失败 | mock/真实 `createTaskWorktree` 抛错（脏工作区/路径已存在/git add 失败） | 现有 catch 语义：不调用依赖 plan/install；回退 PENDING（或 dirty 分支）；不自动清理 |
| T14 | 验证失败后重试 approve | 失败留下 worktree/branch 的半配置现场后再次调用 approve | 明确检测并拒绝（`E_HALF_CONFIGURED_WORKTREE` 或现有 worktree exists 错误）；不静默 `force`/不清理；需独立恢复授权 |
| T15 | Phase 3 应用失败 | symlink 创建抛错、挂载返回 `success:false`、绑定复检失败 | 视为失败并抛错；不转 EXECUTING；不调用 install；回退 PENDING；worktree/branch/部分现场保留 |
| T16 | `probeFn` 调用次数/顺序 | 注入记录调用参数的 probeFn | 验证只在真实 worktree 创建后对 `repoRoot/.stagent` 调用一次（或明确允许的验证次数）；`mount` 不重新探测改变结论；参数为 canonical repoRoot realpath |
| T17 | 无 `ISOLATED_INSTALL` 可达性 | 静态/动态测试覆盖所有 `approve` 分支 | `prepareDependencies`/`approve` 到 `runIsolatedInstall` 的调用路径删除/不可达；任何失败组合下 `runIsolatedInstall` 调用数 0 |
| T18 | 既有兼容性回归 | `tests/daemon/write-protection.test.ts`、`tests/daemon/deps-reuse.test.ts`、`tests/daemon/p1-73-toctou-worktree-path.test.ts`、`tests/daemon/approve-acknowledge-dirty.test.ts` 及相关 approve/orchestrator 测试 | 更新期望以符合新 fail-closed 语义（不得自动安装）；无回归遗漏；需在实现授权后执行 |
| T19 | **【第二轮新增】probe 仅 chmod 临时子目录，不改变 targetDir 权限** | 在测试临时目录调用 `probeWriteProtection(targetBase)`；记录调用前后 `lstat(targetBase).mode`；在 probe 返回后检查 targetBase 仍可被当前进程创建文件（若权限允许）并检查 `probeDir` 已删除 | 断言 `targetBase` mode 未被修改（仅临时 `probeDir` 被 chmod 0555/改回）、`probe.proven=true` 不被断言为 `targetBase` 不可写；验证 `checkedPath` 只记录 base 路径 |
| T20 | **【第二轮新增】worktree symlink 写入 host `node_modules` 实测（隔离临时目录，不触碰真实依赖）** | 在临时目录构造 host `node_modules-like` 目录与 worktree，创建同一 symlink（或调用当前 `mountDependencySymlink` 注入 `probeFn` 返回 proven）；通过 symlink 写文件 | 观察目标 host 目录文件被修改，证明普通 symlink 不限制写入且当前 probe/`.stagent` chmod 无关；记录当前 `SHARED_SYMLINK` 不满足 host 依赖只读要求（BLOCKED） |
| T21 | **【第二轮新增】Phase 2 拒绝当前 probe 作为安全证明** | 注入 `probeFn` 返回 `{proven:true, method:"chmod-deny", checkedPath: ".stagent"}`；不提供独立安全证明 | Phase 2 必须返回 `BLOCKED`/`E_DEPENDENCY_SECURITY_PROOF_MISSING`（或设计指定的安全失败），不得创建 worktree `node_modules` symlink、不得进入 EXECUTING、不得调用 `runIsolatedInstall` |

---

## 8. 调用者兼容性

| 受影响调用/接口 | 当前签名/位置 | 建议变化 | 兼容性风险 |
|---|---|---|---|
| `ContractOrchestrator.approve(contractId, reviewer, options?)` | `orchestrator.ts:742-750`；调用者 HTTP `contract-routes.ts:738`、Fast Path `orchestrator.ts:1001` | 方法签名可保持不变；内部依赖处理拆为 Phase 1/2/3；失败时抛出/返回新错误码的语义需明确，并更新 HTTP 错误映射（现有 `sendActionError` 默认 400、`server.ts:2743-2755`） | HTTP 调用方/前端可能原期待失败的 approve 返回 PENDING 合同；若改为抛错需同步错误映射/UI；Fast Path 自动路径需保证不会因依赖失败错误地自动重试或静默忽略 |
| `prepareDependencies(contractId)`（private） | `orchestrator.ts:2649-2694` | 替换/拆为 `validateDependencyPlanForWorktree` + `applyValidatedDependencyPlan`；删除 `runIsolatedInstall` 自动分支 | 私有方法无外部直接调用；内部测试/子类若依赖需同步；无外部 API 兼容负担 |
| `planDependencyStrategy(options)` | `daemon/deps/strategy.ts:50-113`；调用者 `orchestrator.ts:2651`、测试 `tests/daemon/deps-reuse.test.ts`/`write-protection.test.ts` | 【第二轮修订】当前真实字段 `strategy/reasons/probe/lockfile/hostNodeModulesExists/requiresAuthorization`（§4.0）；建议保留现有签名/枚举；新增绑定/安全证明 helper 均为**设计提案**，不得改动既有字段语义；当前 `probe.proven` 不得作为安全证明 | 现有测试 mock 仍可通过 `probeFn` 注入；若修改 `reasons`/返回字段需检查测试断言；`probeFn` 测试语义需保持一致；新增 `securityProof` 字段及错误码需单独审查 |
| `mountDependencySymlink(options)` | `daemon/deps/resolver.ts:22-91`；调用者 `orchestrator.ts:2657`、测试 | 新增 `validatedPlan`/`prevalidatedProbe` 路径，成功/失败改为可区分抛错；仅在 Phase 3 使用；旧调用签名可保留但需避免生产走“忽略 success:false/重复 probe”的不安全行为 | 现有测试可能断言 `success:false` 返回值；实现时需同步更新测试期望；不删除未知 `node_modules` 行为变更需明确 |
| `runIsolatedInstall(options)` | `daemon/deps/strategy.ts:136-163`；调用者仅 `orchestrator.ts:2667`（另有测试） | 从 `approve` 默认路径移除调用；保留导出供显式独立授权/未来独立入口或测试（可考虑增加默认拒绝/显式 opt-in 注释/守卫） | 依赖自动安装的既有流程（若有）将变为 fail-closed；需在变更说明/测试中明确这是安全行为变化；不得在其他生产入口引入隐式 install |
| `probeWriteProtection(targetDir)` / `WriteProtectionProbe` | `daemon/deps/write-protection-probe.ts:23-88`；调用者 `strategy.ts:5,80`、`resolver.ts:4,49`、测试 `write-protection.test.ts:7,44` | 【第二轮修订】当前真实字段仅 `proven/method/checkedPath/reason?`（§4.0）；**不得把当前实现当作 targetDir/host `node_modules` 写保护证明**；实现阶段需按 B1/B3 阻断提供新的安全证明机制或保持 fail-closed；`probeFn` 保留测试注入 | 现有测试 `write-protection.test.ts`/`deps-reuse.test.ts` 若依赖 `proven=true` 授权 `SHARED_SYMLINK` 的语义必须随阻断重新审查；probe 仍产生 `.stagent` 临时目录写入副作用；当前普通 symlink 的 host 依赖写入风险需在实现/测试中先解决 |
| 状态机/Evidence/HTTP | `state-machine.ts:167-189`、`orchestrator.ts` catch、`contract-routes.ts:655-755` | 不新增状态迁移边（使用已有 PREPARING→PENDING_APPROVAL）；若新增错误码，HTTP 错误返回和测试需同步；若为 BLOCKED Evidence 添加新 summary/错误码需避免修改 Evidence schema（或按单独授权） | 状态机不变可降低风险；新增错误码若被前端处理需同步；HTTP 状态码 400/409 语义需确认 |
| 测试/脚本 | `tests/daemon/write-protection.test.ts`、`deps-reuse.test.ts`、`p1-73-toctou-worktree-path.test.ts`、`approve-acknowledge-dirty.test.ts` 等 | **【第二轮修订】** 需新增 T1–T21（含 T19 probe 仅临时子目录、T20 symlink host 写入、T21 拒绝旧 probe 证明）并更新依赖旧 fallback/旧 `proven` 授权语义的断言；P0-15 fixture 预检脚本/文档中旧 `planDependencyStrategy(REPO_ROOT)` 方案需废止，改用真实 worktree validation 设计；实现安全证明机制需另行授权 | 旧测试若依赖自动 `ISOLATED_INSTALL`/`success:false`/当前 `probe.proven=true` 授权 `SHARED_SYMLINK` 的语义会被新 fail-closed/阻断影响；实现前需逐一确认测试用例目的，不盲目改断言 |

---

## 9. 风险与未解决问题

### 9.1 已由源码证明的事实

1. `approve()` 在 `createTaskWorktree` 后调用私有 `prepareDependencies`（`orchestrator.ts:795-802`），后者对真实 `worktreePath` 调用 `planDependencyStrategy`（`:2650-2654`）。
2. `planDependencyStrategy` 在 `consistent && probe.proven && hostNodeModulesExists` 为真时返回 `SHARED_SYMLINK`，否则 `ISOLATED_INSTALL`（`strategy.ts:94-97`）；`requiresAuthorization = !consistent`（`:111`）。
3. 当 lockfile 一致、host `node_modules` 存在而 probe 未证明时，`requiresAuthorization=false` 且 `lockfile.name` 存在，`prepareDependencies` 会执行 `runIsolatedInstall`（`orchestrator.ts:2664-2693`）。
4. `planDependencyStrategy`/`mountDependencySymlink` 均默认调用有副作用的 `probeWriteProtection`（`strategy.ts:80-84`、`resolver.ts:47-63`、`write-protection-probe.ts:29-88`）。
5. `mountDependencySymlink` 在 worktree `node_modules` 存在时会 `unlink`/`rmSync`（`resolver.ts:66-77`），且未证明时返回 `success:false` 而非抛错（`:51-63`）；`prepareDependencies` 未检查返回值/安装结果。
6. `getWorktreePath` 以 `fs.realpathSync(repoRoot)` 计算路径（`worktree-manager.ts:238-242`），`createTaskWorktree` 使用该路径执行 `git worktree add`（`:352,407-416`）。
7. `PREPARING` 允许合法回退到 `PENDING_APPROVAL`（`state-machine.ts:176`）；`approve` 已在错误 catch 中使用该路径（`orchestrator.ts:835-842,853-857`）。
8. `approve` 调用者包括 HTTP `contract-routes.ts:738` 与 Fast Path `orchestrator.ts:1001`。
9. **【第二轮新增，VERIFIED】** `probeWriteProtection` 仅对其创建的临时子目录 `probeDir` 执行 `chmod 0555`/恢复 `0755`（`write-protection-probe.ts:31-38,77`），从不修改 `base`/`targetDir` 权限；`proven=true` 仅表示临时子目录内写入得到 `EACCES/EPERM`（`:40-66`），不证明 `targetDir` 不可写或其他进程不能在 `targetDir` 下创建条目（§1.4.1）。
10. **【第二轮新增，VERIFIED】** 当前 `WriteProtectionProbe` 字段为 `proven/method/checkedPath/reason?`；`DependencyPlan` 字段为 `strategy/reasons/probe/lockfile/hostNodeModulesExists/requiresAuthorization`（§4.0，`write-protection-probe.ts:16-21`、`strategy.ts:15-31`）；本设计中的 `planId`、`securityProof` 等均为设计提案，不是已实现字段。
11. **【第二轮新增，VERIFIED】** `mountDependencySymlink` 创建普通 symlink `worktree/node_modules -> host/node_modules`（`resolver.ts:29-33,79-81`），没有 host `node_modules` 只读挂载/chmod/沙箱限制；probe 目标为 `.stagent`（`strategy.ts:81`、`resolver.ts:50`），与 host `node_modules` 无关；worktree 进程可通过该 symlink 写入 host 目录（§5.4）。

### 9.2 设计假设

1. Phase 1/2/3 在同一持锁 `approve` 调用内依次执行，期间无外部并发修改 repoRoot/worktree/.stagent/node_modules/lockfile；源码只能检测可见变化，不能排除恶意并发竞态。
2. `fs.realpathSync` 在目标存在时可靠解析当前 symlink；目标不存在/父目录缺失由路径链检查控制；`lstat` 不跟随最终 symlink 的前提成立。
3. **【第二轮修订】** 不再假设现有 `probeWriteProtection` 能证明 `.stagent` 或 host `node_modules` 写保护；已确认其仅对临时子目录 chmod。Windows/macOS/Linux 的 `chmod 0555`/ACL 差异仍为 NEEDS VERIFICATION，但无论如何当前探针证明范围不足以授权 `SHARED_SYMLINK`。
4. 合同/Evidence 状态机与 schema 在实现阶段不变，除新增错误码/日志字段外不引入新字段或新生命周期状态；若需新增 `reason_code` 枚举值、`securityProof` 或其他 schema/类型字段，必须另走 schema 变更授权与兼容审查（`securityProof` 目前是设计提案）。
5. 默认审批不应自动进行任何依赖安装是产品安全预期；若产品确实需要自动隔离安装，应另立显式授权入口/配置设计，不将 `ISOLATED_INSTALL` 作为隐式 fallback。
6. 本设计中“host `node_modules` 禁止被 worktree 写入”的威胁模型来自前文验收/设计约束（manifest 等明确禁止写 host 依赖）；若产品决定改变该威胁模型，必须显式重新审批，不能由实现默认放宽。

### 9.3 NEEDS VERIFICATION（实现阶段必须验证）

- 现有测试对 `mountDependencySymlink` 返回 `success:false`、`prepareDependencies` 自动 fallback、`approve` 错误返回形状的断言；实现前需逐项检查。
- `approve` 失败写入 BLOCKED Evidence 时使用 `current` 合同对象还是 transition 后的合同对象，以及 HTTP 调用方对返回值/异常的实际期望（`contract-routes.ts:738` 附近完整处理逻辑未在本文展开需实现前复核）。
- 在真实 macOS 文件系统上 `.stagent` 目录 mtime/ctime/dev/ino 在 `probeWriteProtection` 完成后的稳定性；是否需要更粗粒度指纹以避免探针自身 mtime 干扰（设计明确应在 probe 完成后采集）。
- `createTaskWorktree` 在已有 task branch/worktree 的半配置现场下具体产生的异常/Git 状态（可能在 `git worktree add` 或先前检查失败）；需实现前实测（本轮禁止创建 worktree）。
- 是否要给 `WriteProtectionProbe`/`DependencyPlan` 增加字段及序列化兼容性；是否引入新错误码与 HTTP/前端的映射策略。
- **【第二轮新增】** T19–T21 的执行验证：目标目录权限未变、普通 symlink 可写 host 目标、Phase 2 拒绝当前 probe 证明；以及未来只读依赖视图安全证明机制（OS 只读 bind mount/容器隔离/独立副本等）的可行性、跨平台行为和实际攻击测试；在该机制设计验证前，B1/B3 保持 `BLOCKED`。
- **【第二轮新增】** 对 `tests/daemon/write-protection.test.ts`/`deps-reuse.test.ts` 现有“probe 通过即 SHARED_SYMLINK”的测试语义进行复核；不得把临时子目录 chmod 测试误读为 host 依赖只读证明。
- 并发 TOCTOU 是否可通过 Node 现有 API 进一步改用基于目录 fd/no-follow 的 OS 原语增强；当前设计未解决该残余风险，不得宣称并发绝对安全。

### 9.4 无法消除的风险/限制

1. **TOCTOU**：Phase 3 最后绑定复检到 `symlinkSync`（以及 `runCommand` 等系统调用）之间仍存在外部进程替换路径/修改权限的窗口；Node 路径 API 无法提供原子 no-follow 操作。只能通过紧邻同步复检、单次消费、失败即停和审计降低，不能证明绝对无竞态。
2. **【第二轮修订】Probe 局限性**：当前探针只对 `.stagent` 下自己创建的临时子目录 `chmod 0555` 并测试当前进程写拒绝；**不证明 `.stagent`/targetDir 写保护、不证明其他进程不能创建条目、不证明 host `node_modules` 只读**；探针有受控写入副作用（创建/删除临时目录、可能留下清理失败现场）。
3. **【第二轮新增】SHARED_SYMLINK host 依赖写入风险**：普通 symlink 不限制 worktree 进程写入 host `node_modules`；当前 probe 与该目标无关；在未实现/验证真正隔离机制前无法满足 host 依赖不被修改的约束（`BLOCKED — CURRENT SHARED_SYMLINK DOES NOT ESTABLISH HOST NODE_MODULES WRITE ISOLATION`）。
4. **半配置现场**：worktree/branch/Evidence/可能的 node_modules 冲突/锁残留不会被自动清理；人工恢复流程未在本设计授权。
5. **失败审计**：若在 Phase 2/3 失败，可能没有完整的持久化 plan/Evidence 审计（取决于现有 catch/Evidence 是否成功写入）；失败现场需人工检查；`approve` 内 `writeEvidence` 本身也可能失败。
6. **外部并发与既有状态**：其他进程对隔离仓库/Git/依赖目录的并发修改不在控制范围；`createTaskWorktree` 对已存在 task branch 的行为可能复用旧分支（`worktree-manager.ts:396-414`），新的半配置检测/恢复必须在实现阶段覆盖。

### 9.5 第二轮阻断项汇总（NEW）

| 阻断 ID | 当前状态 | 历史事实（原 BLOCKED 裁定，保留） | 解除依据 / 当前处理 |
|---|---|---|---|
| B1 | **已解除（Phase 2B 前置阻断解除）** | 原审查确认：`write-protection-probe.ts:30-38,66,74-86` 仅对临时子目录 chmod 并测试其写入拒绝；不修改/检查 `.stagent` targetDir；不能证明 targetDir 不可写或其他进程不能在其下创建（§1.4.1）。该结论作为当时的 BLOCKED 事实保留。 | **解除依据：PR #788 / 合并提交 `73bff9f2`。** B1 前置批次已合并，原 B1 冻结条件按该合并基线解除；本表仅更新当前状态，不删除原阻断事实。 |
| B3 | **已解除（2026-12-22 签署裁定）** | 原审查确认：`resolver.ts:29-33,79-81` 创建普通 symlink；无 host `node_modules` 只读控制；probe 目标是 `.stagent`（`strategy.ts:81`、`resolver.ts:50`）；worktree 进程可经 symlink 写 host 依赖（§5.4）。该结论作为当时的 BLOCKED 事实保留。 | **解除依据：PR #792 / 合并提交 `a5efd6b1`，以及 2026-12-22 签署裁定。** PR #792 归档的真实 Docker 边界证据与签署裁定构成本项解除依据；不删除原风险描述。 |
| 原 B1（approve 两阶段路径） | **已解除（按 B1 合并基线解除）** | 原设计曾将 `approve` 先创建真实 worktree、再校验/应用，以及安全证明缺失时 Phase 2 fail-closed，列为 BLOCKED 整体的一部分；该历史设计状态保留。 | **解除依据：PR #788 / 合并提交 `73bff9f2`。** 本行只表示原 B1 冻结前置状态已解除，不扩大生产源码、合同 schema 或 P1.81 验收授权。 |

- **历史设计裁定（第二轮修订时）：`BLOCKED`**。该历史结论及其三阶段拆分、真实 worktreePath 绑定、plan 失效规则、fail-closed、半配置不自动清理、T1–T18 测试矩阵、兼容性分析与 TOCTOU 披露均予保留。
- **当前阶段状态（2026-12-22）：B1/B3 原冻结前置条件已按上表解除，Phase 2B 可进入 B2/B3 Gate 验证。** 解除冻结不等于 Phase 2B Gate 已通过，也不等于 P1.81 阶段二验收通过；Gate 结论以本轮 `PHASE2B_GATE_EVIDENCE` 记录为准。

---

## 10. 交付声明（阶段状态更新：2026-12-22）

- **状态更新范围**：本次仅更新本文 §9.5 与本节的文档状态；不修改生产源码、测试源码、配置、package 文件或合同 schema，不移除任何 skip/环境门禁，不操作 Daemon/进程/合同/密钥/端口，不执行 P1.81 阶段二验收。
- **B1/B3 解除依据**：B1 按 PR #788 / 合并提交 `73bff9f2` 解除；B3 按 PR #792 / 合并提交 `a5efd6b1` 与 2026-12-22 签署裁定解除。原第二轮 BLOCKED 事实描述保留于 §0.1、§1.4.1、§5.4 和 §9.5，§9.5 当前状态以解除记录为准。
- **B2/B3 Gate 执行记录**：指定的四个 Gate 文件已在 GitHub Actions CI #1904 的 Ubuntu 单测 job（job `157562657331`）执行成功，运行 head SHA 与授权基线完全一致。B2：`deps-reuse.test.ts` 4/4、`phase2a-dependency-preparation-evidence.test.ts` 2/2；B3：真实 Docker 边界测试 2/2；A2 escape-hatch 负例 8/8。真实 Docker 证据报告 Linux / Docker Engine `29.4.2`，`B3_REAL_CONTAINER_EVIDENCE.status=PASSED`。完整 Ubuntu 回归汇总：444 个测试文件通过、4 个跳过；4219 项测试通过、39 项跳过。跳过项与既有平台/环境条件保持不变。
- **证据来源说明**：CI #1904 是对 `a5efd6b1eed3801644fe1e84c695a1d58f504488` 的 push 运行，四个目标 Gate 文件及完整 Ubuntu suite 已在该提交上实际执行；该记录验证的是与本次文档变更前相同的代码树，不应误述为本次文档 PR 新触发的测试运行。检查证据时 workflow 总体仍在 queued，剩余 macOS validation job 尚未完成；Ubuntu 单测 job 本身已 success。
- **PHASE2B_GATE_EVIDENCE 原始结构化记录**：

```text
PHASE2B_GATE_EVIDENCE {"baseline_sha":"a5efd6b1eed3801644fe1e84c695a1d58f504488","workflow":"CI","run_number":1904,"run_id":51033260503,"run_url":"https://github.com/he18718143986-design/IDE/actions/runs/51033260503","event":"push","head_sha":"a5efd6b1eed3801644fe1e84c695a1d58f504488","ubuntu_test_job_id":157562657331,"ubuntu_test_job_conclusion":"success","gates":{"B2":{"tests/daemon/deps-reuse.test.ts":"4 passed, 0 skipped","tests/daemon/phase2a-dependency-preparation-evidence.test.ts":"2 passed, 0 skipped","negative_assertions":{"tampered_lockfile_binding":{"evidence_status":"BLOCKED","reason_code":"PREPARATION_INTERRUPTED","apply_calls":0,"worktree_node_modules_created":false},"legacy_probe_proof":{"applyValidated_rejected_with":"E_FIXTURE_DEPENDENCY_SECURITY_PROOF_INVALID","copy_assertion_rejected_with":"E_DEPENDENCY_COPY_INVALID"},"lockfile_mismatch":{"rejected_with":"E_DEPENDENCY_LOCKFILE_MISMATCH","worktree_node_modules_created":false,"host_node_modules_preserved":true}}},"B3":{"tests/integration/b3-real-container-boundary.test.ts":"2 passed, 0 skipped","docker":{"platform":"linux","server_version":"29.4.2","evidence_status":"PASSED"},"attack_symlink_negative":{"host_absolute_symlink_detected":true,"dispatch_once":true,"rejection":"MOUNT_SCOPE_INVALID","container_created":false,"host_fallback_write":false,"host_sentinel_unchanged":true},"normal_tmpfs_positive":{"container_exit_code":0,"tmpfs_visible":true,"container_write_succeeded":true,"host_sentinel_masked":true,"host_overlay_file_not_written":true,"container_auto_removed":true}},"A2_escape_hatch":{"tests/daemon/a2-execution-mode-gate.test.ts":"8 passed, 0 skipped","environment":"STAGENT_DISABLE_CONTAINER=1","non_sandbox_contract_rejected_with":"E_CONTROL_MODE_NOT_ENFORCED","host_executor_called":false},"regression":{"test_files_passed":444,"test_files_skipped":4,"tests_passed":4219,"tests_skipped":39}},"workflow_overall_at_capture":{"status":"queued","remaining":"macOS validation job queued; Ubuntu test job completed successfully"},"execution_provenance":"These four gate files ran in CI #1904 on the exact authorized baseline SHA. This is the existing push-triggered run on the unchanged code tree, not a fresh workflow_dispatch launched by this document-only change."}
```

- **裁定边界**：以上仅记录 B1/B3 冻结前置解除及当前基线上的 B2/B3 Gate 执行结果。Phase 2B Gate 记录不等于 P1.81 阶段二验收通过；P1.81 阶段二仍需单独授权、独立执行及单独裁定。
- 后续实现（若另行授权）仍应遵循本文对 Phase 1→2→3、真实 worktreePath 验证、fail-closed、绑定/失效规则及失败现场处理的设计约束。任何生产实现、schema/接口/状态机改动均不属于本次授权。
