# P-458 · #6 golden-slice 预览 400 归因（只读深挖）

- **授权**：Tina t1669u / pt1669u — 评估型、先直读归因、**不动代码**；即使结论为产品缺陷也不在本 PR 修证 / 不立施工卡；`app-runner.ts` 为 readonly，直读不改；若修证需碰它，另报授权扩权。
- **基线 main**：`7b48e50b0c634305c783701b14800f0a3ab46a9d`（父 `b38484b6ee2f1df4abc44996e8767933a6764647` / #609；#610 P-457 完工回写已落）
- **编号**：本条 docs 流水 **P-458**（第 442 条 / 可见 `273.`）；**不立**施工卡（报告文件名 `p1-43-…` 仅为台账命名，≠ 立卡）；**P-285 未占用、不改号**
- **诚实口径**：不宣称 Windows 真机验收；不升格独立证据（第七次仍是 P1.31 / `contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427）；不推翻 P-392；**本条归因 ≠ #6 已修好**；ledger L162 **仍不整行核销**（继续改挂预览 400）；**不得**把 400 直接写成 EINVAL（响应体仍未捞到）

---

## 1. 结论（三选一 · 本条选定）

### **产品缺陷**

Windows 真预览启动路径 `daemon/supervisor/preview/app-runner.ts` 经 `npmExecutable()`（live **L82–83**）在 win32 返回 **`npm.cmd`**，再经 `spawnManaged`（`daemon/worker/cli-host/process-host.ts` live **L46–49**，硬编码 **`shell: false`**）直孵。`.cmd` 不是 PE；CreateProcess 得 `ERROR_BAD_EXE_FORMAT`(193) → Node 映射为 **`EINVAL`**——与 P-455 / L163 已定性的 **同族 cousin**（P-457 卡面明确排除、未改 `app-runner.ts`）。

HTTP **400** 不是 `handleRealPlaytest` 软失败口径：软 `status:"ERROR"` 仍 `sendJson(..., 200)`（`daemon/server.ts` live **L4383**）。实测断言拿到的是 **400**，只能走 **`catch` → `sendActionError`**（live **L4388–4389** / **L2537–2548**：非冲突码一律 **400**，body 形如 `{ error: message, code? }`）。最吻合的抛错点是 `startAppPreview` 在 `managed.pid === undefined` 时抛 `[E_APP_PREVIEW_SPAWN_FAILED]…`（`app-runner.ts` live **L200–204**）——Windows 上 `npm.cmd`+`shell:false` 孵化失败的典型表现；单测夹具注释亦写明「Windows CI：npm.cmd + spawnManaged(shell:false) → spawn EINVAL」（`tests/unit/app-preview-runner.test.ts` live **L141**）。

**诚实限定**：job `145666531140` / run `47517595350` 日志**仍无** 400 响应体原文；测试侧 L621 只断言 `status`，**未** `console.log(previewStart.body)`，故**不能**写「400 = EINVAL」或宣称 body 含 `spawn EINVAL`。本条结论是：**同族产品缺陷 + 400 由异常冒泡解释；400 字面内容仍未取证**。

**不**把本条升格为「#6 已修好」：归因落地 ≠ 修证合入；L162 维持「改挂预览 400、不整行核销」。

---

## 2. 失败现场（P-457 后 Windows Unit · 当场再引）

| 项 | 值 |
|----|-----|
| 用例 | `tests/e2e/golden-slice.test.ts` › 「一句需求 → … → 合入」 |
| 施工背景 | #609 → main `b38484b6ee2f1df4abc44996e8767933a6764647`；P-457 回写 → main `7b48e50b0c634305c783701b14800f0a3ab46a9d` |
| Windows Unit | job `145666531140` / run `47517595350`（tip `b45703a04e9ac2191d19d203163cdee5d5aa7828`） |
| execute / dump | `[TASK-P1.41 evidence-dump]`：`http_status=200`，`lifecycle_state=AUDITED`，`verdict.status=PASSED`，`can_merge=true`，`failed_aliases=[]`；`typecheck`/`test`/`obligation-tests` 均 `passed=true`/`exit_code=0`/stderr 空 |
| ENOENT | 同 job 日志 `spawn npm ENOENT` / `spawn npx ENOENT` 出现 **0** 次（execute/验证侧 ENOENT 已由 P-457 修证核销） |
| #6 现挂点 | **L621** `expect(previewStart.status).toBe(200)` → **AssertionError: expected 400 to be 200** |
| 400 响应体 | **不可得**（整份 job 日志无 `E_APP_PREVIEW_*` / `spawn EINVAL` / `plain_summary` / preview start JSON body） |

同 tip 上 Ubuntu/macOS Unit 历史不挡本用例；本失败为 **Windows 独有** 预览启动面。

---

## 3. 测试侧：400 是路由返回，body 被丢弃

| live | 内容 |
|------|------|
| `tests/e2e/golden-slice.test.ts` **L615–621** | `POST /api/preview/real/start`，`{ contract_id }`；**仅** `expect(previewStart.status).toBe(200)` |
| 同文件 **L276–290** `call()` | `fetch` 后 `res.text()` → `JSON.parse` 进 `body`；**status 与 body 都有**，但失败路径**无** dump |
| 同文件 **L559–580** | P1.41 dump 只覆盖 **execute** Evidence，**不含** previewStart |
| 夹具 **L103–119** | `package.json` `scripts.dev = "node server.js"` → 必走 `pickPreviewCommand` → `npmExecutable()` |

因此：400 是 **HTTP 路由真实返回值**（不是断言算错）；响应体在测试进程内曾被解析，但**未写入 CI 日志**。

---

## 4. 预览路由：哪些路径会 400

入口：`daemon/server.ts` **L6663–6672** → `handleRealPlaytest`（**L4258+**）。

| live | 条件 | 状态 |
|------|------|------|
| L4274–4278 | GET status 缺 `contract_id` | 400 `contract_id_required` |
| L4307–4311 | POST body 非 JSON | 400 `invalid_json` |
| L4317–4321 | POST 缺/空 `contract_id` | 400 `contract_id_required` |
| L4383 | `startRealPlaytest` 返回（含 `status:"ERROR"`） | **恒 200**（软失败） |
| L4388–4389 → L2537–2548 | `startRealPlaytest` / 下游 **抛错** | **400**（`sendActionError`；冲突码才 409） |
| L6668–6670 | 未鉴权 | 401（本用例有 Bearer，排除） |

golden-slice 传入非空 `contract_id` 且 JSON 合法 → **排除**三张参数校验 400。观测到 **400** ⇒ 走 **抛错 → sendActionError**，不是软 ERROR 200。

---

## 5. `startRealPlaytest` → `app-runner` → `spawnManaged`

| 步骤 | live | 行为 |
|------|------|------|
| 选脚本 | `app-runner.ts` **L122–136** `pickPreviewCommand` | 有 `dev`/`start`/`preview` 则 `command: npmExecutable()`，`args: ["run", script]` |
| win32 可执行名 | **L82–83** | `return process.platform === "win32" ? "npm.cmd" : "npm"` |
| 启动 | **L189–198** `startAppPreview` → `spawnManaged({ command: picked.command, … })` | 无 launcher 改写 |
| spawn | `process-host.ts` **L46–49** | `spawn(..., { shell: false, … })` |
| 无 pid | `app-runner.ts` **L200–204** | `throw new Error("[E_APP_PREVIEW_SPAWN_FAILED]…")` → 路由 400 |
| 有 pid 但未就绪 | `server.ts` **L1618–1638** | 停进程，返回 `status:"ERROR"` → 路由 **200**（本失败形态不符） |
| 静态/无脚本 | **L1647–1664** | 静态挂载或 `NO_PREVIEW` ERROR → 亦 **200** |

夹具有 `scripts.dev` → 走 npm 启动链，不走静态回退。

---

## 6. `resolveNpmLikeLauncher` **不**覆盖预览路径

| 项 | 证据 |
|----|------|
| 定义 | `daemon/runner/command-runner.ts` **L41+**（TASK-P1.42；注释写明「本函数不碰 app-runner」） |
| 调用点 | 同文件 **L538**（合同验证 `runCommand` 路径）；单测 `spawn-whitelist` / `test-obligations` |
| `app-runner.ts` | **无** `command-runner` / `resolveNpmLikeLauncher` import |
| P-457 范围 | 只修合同验证三处命令构造点；`app-runner.ts` **明确排除未改** |

故 P-457 修掉 execute/验证 ENOENT 后，预览面仍用 `npm.cmd`+`shell:false`——与现场「dump 已 PASSED、仍挂 L621 预览 400」一致。

---

## 7. 为何不是「测试/环境问题」

| 候选 | 排除依据 |
|------|----------|
| 缺 `contract_id` / 坏 JSON | 测试传入合法 body；且会留下固定 error 码（日志无） |
| 端口耗尽 | 软失败 → **200** ERROR（`E_REAL_PREVIEW_UNAVAILABLE`），与 **400** 不符 |
| 预览超时未就绪 | 同上，**200** ERROR（「预览没能在时限内就绪」） |
| 无 worktree / 无脚本 | 无脚本 → ERROR 200 或桩页；execute 已 AUDITED，worktree 存在 |
| CI 无 Node/npm | 同 job 数千用例 + evidence dump 义务命令已绿；失败在**产品另起的预览子进程** |
| 纯断言误判 | `call()` 返回真实 `res.status`；CI 打印 `expected 400 to be 200` |

---

## 8. 仍缺证据与下一步取证（建议 · 不立卡）

1. **400 响应体原文**仍缺。建议（仅挂建议）：参照 P1.41，在 L621 前 `console.log` `previewStart.status` + `previewStart.body`（或失败时 dump）；**不**在本 PR 实施、**不**立卡。
2. 若 dump 出现 `[E_APP_PREVIEW_SPAWN_FAILED]` 且 stderr/message 含 `spawn EINVAL` / `EINVAL`，即可把「400 字面」与 EINVAL **咬死**；若为其他 `E_REAL_PREVIEW_*` / 别的 message，再修正细分。
3. 本机 Windows 复现（当前仅 CI）；不挡本条「同族产品缺陷」结论。

---

## 9. 修证建议（只挂建议 · 待 Tina 点名立卡）

1. **主路径**：让预览启动与 P-457 同策略——win32 用 `process.execPath` + `npm-cli.js`（或复用/抽出 `resolveNpmLikeLauncher`），**继续 `shell:false`**；**禁止** naive `npm.cmd`+`shell:false`。
2. **必碰 readonly**：`daemon/supervisor/preview/app-runner.ts`（至少 `npmExecutable` / `pickPreviewCommand`）；可能连带单测 `app-preview-runner.test.ts`。**需另行授权扩权**。
3. **可选**：L163（#8–#11 产品挂账）与本条同源，宜同一补丁策略，避免两套启动器。
4. **不要**：`shell:true` 无审计放开；或只把裸名改成 `.cmd` 仍 `shell:false`。

---

## 10. 状态维持（本条不改）

合同 `MERGED`；端到端闭环第七次独立证据口径不变；CI.2 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工对象；#344 不动；SDK 剩余面挂账未动；本线无 active 施工卡；不自行合入、不用 `--admin`。
