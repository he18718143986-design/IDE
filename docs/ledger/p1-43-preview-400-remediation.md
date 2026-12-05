# TASK-P1.43 · 预览 400 修证（app-runner.ts npm.cmd 平台感知解析）

> 基线 official main：`f59c1d4318aeda68d98b26fc0935fc67d65d2063`（P-459 / #612；父 `788ed1a4a7138cea7d05c0679237075eb173b539` / #611）  
> 施工分支：`fix/p1-43-preview-400-remediation`  
> 操作者：由我执行  
> 日期：2026-12-05（Asia/Hong_Kong）  
> 口径：预览路径 spawn 修证；**不**改 `orchestrator.ts` / `command-runner.ts` / `gateway.ts` / `process-host.ts` 全局 `shell:false`；**不**宣称 #6 已修好；**不**核销 ledger L162（完工回写另出 docs PR）；**不得**把 400 写成 EINVAL（响应体仍未取证前只能写「同族缺陷」）；修证落地 ≠ #6 已修好；核销待 Windows CI 复跑。  
> 来源：P-458 归因报告 [`p1-43-preview-400-attribution.md`](./p1-43-preview-400-attribution.md)。

## 0. 本 PR 范围（对齐 #609 / #605 施工先例）

| 项 | 说明 |
| --- | --- |
| 施工 PR 写入 | `daemon/supervisor/preview/app-runner.ts`、`tests/unit/app-preview-runner.test.ts`、`tests/e2e/golden-slice.test.ts`（仅 Q3 dump）、本报告 |
| **不**写入（完工回写另出 docs PR） | changelog、版本头、索引、active、completed、ledger L162 行文正式回写、ledger README |
| readonly 零 diff | `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `gateway.ts` / `command-runner.ts` / `rules-l0.ts` / `scope-plan-builder.ts` / `obligations.ts` / `process-host.ts` / 归因报告 |
| 本卡未改 | `daemon/worker/cli-host/process-host.ts`（确认继续 `shell:false`，无需动） |

编号预告（完工回写时 live 复核）：期望下一 changelog 为 **P-460** = 第 444 条 / 可见 `275.`（本施工 PR 按先例不写 changelog）；**P-285 未占用、不改号**。立卡已是 P-459 / 第 443 条 / 可见 `274.`。

## 1. P143-P1 直读结论（基线 SHA `f59c1d43…` · 修证前行号）

### 1.1 链路（与 P-458 一致，无冲突）

| 步骤 | 修证前 live | 行为 |
| --- | --- | --- |
| win32 可执行名 | `app-runner.ts` **L82–83** `npmExecutable()` | `return process.platform === "win32" ? "npm.cmd" : "npm"` |
| 选脚本 | **L122–136** `pickPreviewCommand` | 有 `dev`/`start`/`preview` → `command: npmExecutable()`，`args: ["run", script]` |
| 启动 | **L189–198** `startAppPreview` → `spawnManaged({ command: picked.command, … })` | **无** launcher 改写 |
| spawn | `process-host.ts` **L46–49** | `spawn(..., { shell: false, … })`（本卡未改） |
| 无 pid | `app-runner.ts` **L200–204** | `throw [E_APP_PREVIEW_SPAWN_FAILED]…` → 路由 `catch` → **HTTP 400** |

**对照 P-458**：一致。同族 cousin 于 P-455 / L163（`.cmd` 非 PE → CreateProcess `ERROR_BAD_EXE_FORMAT`(193) → Node `EINVAL`）。  
**诚实限定**：400 响应体在归因与本施工前仍不可得；本卡只修同族缺陷，**不得**写「400 = EINVAL」。Q3 dump 供下次 CI 取证。

`command-runner.ts` `resolveNpmLikeLauncher`（P-457）**不**覆盖预览路径：`app-runner.ts` 无该 import（修证前直读确认）。

### 1.2 软失败排除（再次确认）

端口耗尽 / 未就绪 / 无脚本 → `status:"ERROR"` 仍 **HTTP 200**，不是本案观测到的 **400**。

## 2. 方案选定与 Q1–Q3 处置

### 2.1 Q1（默认落地）

| 候选 | 判定 |
| --- | --- |
| naive `npm.cmd` + `shell:false` | **禁止**（正是本案 / L163 EINVAL） |
| `shell:true` / 受控 `cmd.exe /c` | 须先落盘注入面分析并报审；**本卡不采用**；不改全局 `shell:false` |
| **对齐 P-457：win32 裸名 `npm`/`npx` → `process.execPath` + `*-cli.js`，继续 `shell:false`** | **采用** |

在 `app-runner.ts` **内复制**小助手 `resolvePreviewNpmLauncher`（与 `resolveNpmLikeLauncher` 同构），**不** import / **不**改 readonly `command-runner.ts`，也不为抽取共用而动其它文件。

### 2.2 Q2（一并处理 L163 同源 · 逐点列明）

`app-runner.ts` 内 `npmExecutable()` **唯一调用点**：

| # | 调用点（修证后 live） | 处置 |
| --- | --- | --- |
| 1 | `pickPreviewCommand` → `command: npmExecutable()`（现约 L222） | `npmExecutable()` 改为**恒返回裸名 `"npm"`**，不再返回 `npm.cmd` |
| 2 | `startAppPreview` spawn 前（现约 L282–289） | 对 `picked.command` / `picked.args` 调用 `resolvePreviewNpmLauncher`；覆盖默认 `pickPreviewCommand` 路径，以及调用方传入的裸名 `npm`/`npx` override |

无其它 `npmExecutable` / `npm.cmd` 产品调用点于本文件。L163（#8–#11 产品挂账）与本案同源：同一函数停产 `npm.cmd` + 同一解析器，**一并处理**，不另扩围。

### 2.3 Q3（默认落地）

在 `tests/e2e/golden-slice.test.ts` 预览 `expect(previewStart.status).toBe(200)` **之前**（修证后约 L621–631）增加：

```text
[TASK-P1.43 preview-start-dump] {"http_status":…,"body":…}
```

模式对齐 P1.41：`console.log` + `JSON.stringify`；**不改** expect 消息。供 Windows CI 若仍 400 时取证 body（仍不得在无 body 时把 400 写成 EINVAL）。

## 3. P143-P2 代码改动

### 3.1 `daemon/supervisor/preview/app-runner.ts`

- 新增导出 `resolvePreviewNpmLauncher`：  
  - `platform !== "win32"` → 原样返回；  
  - 仅改写裸名 `npm` / `npx`（**不**认 `npm.cmd`）；  
  - 候选：`dirname(execPath)/node_modules/npm/bin/*-cli.js`，以及 `PATH` 各目录下同相对路径；  
  - `platform==="win32"` 时用 `path.win32` 语义；  
  - 找不到 cli.js 时保持裸名。  
- `npmExecutable()`：恒 `return "npm"`（注释标明禁止再返回 `npm.cmd`）。  
- `startAppPreview`：`spawnManaged` 前解析；`process-host.ts` 仍 `shell: false`。

### 3.2 测试

- `tests/unit/app-preview-runner.test.ts`：`pickPreviewCommand` 断言裸名 `npm`；新增 `resolvePreviewNpmLauncher` 描述块（win32 解析 / PATH 旁路 / POSIX 不改写 / 拒绝 `npm.cmd` / 缺 cli 保持裸名）。  
- `tests/e2e/golden-slice.test.ts`：仅 Q3 dump。

### 3.3 未改

- `process-host.ts`：确认 L46–49 仍 `shell: false`，本卡无需改动。  
- readonly 全表：零 diff（见 §5）。

## 4. P143-P3 / P143-P5 与 #6 / L162 建议（诚实）

| 项 | 本施工 PR 结论 |
| --- | --- |
| 单测 | win32 / POSIX / 缺 cli 负向与回归已补 |
| #6 | **不宣称已修好**。修证消除 win32 预览路径 `npm.cmd`+`shell:false` 同族根因；整例是否转绿**待 Windows CI 复跑** |
| L162 | **不**在本 PR 核销或改 ledger 行文；若 Windows Unit #6 整例转绿，完工回写 PR 可核销；若仍挂，按 Q3 dump 的 400 body 修正描述 |
| 400 vs EINVAL | 无 body 取证前只写「同族缺陷，400 字面未取证」 |

## 5. writable / readonly 核对

| 路径 | 本 PR |
| --- | --- |
| `daemon/supervisor/preview/app-runner.ts` | 改（授权扩权） |
| `tests/unit/app-preview-runner.test.ts` | 改 |
| `tests/e2e/golden-slice.test.ts` | 改（仅 Q3 dump） |
| `docs/ledger/p1-43-preview-400-remediation.md` | 新建 |
| `daemon/worker/cli-host/process-host.ts` | **未改** |
| `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `command-runner.ts` / `gateway.ts` / `scope-plan-builder.ts` / `obligations.ts` / `rules-l0.ts` / 归因报告 | **零 diff** |
| changelog / 版本头 / 索引 / active / completed / ledger README / L162 | **零 diff**（回写另 PR） |

## 6. 状态维持（本条不改）

合同 `MERGED`；端到端闭环第七次独立证据口径不变（`contract_1796382160293_2ujcu` / 项目 main `f82781c4` / tip `94882522`；不推翻 P-392；第六次仍是 P-427）；CI.2 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工对象；#344 不动；SDK 剩余面挂账未动；本线 active 施工卡仅 TASK-P1.43；不自行合入、不用 `--admin`。

## 7. 落地回写（P-460）

- 施工 [#613](https://github.com/he18718143986-design/IDE/pull/613) squash 合入 official main **`92ea2a6d4fdbcb5e12011f5ce18d00bfc836dee9`**（2026-12-05 23:10:05 Asia/Hong_Kong；父 `f59c1d4318aeda68d98b26fc0935fc67d65d2063`）。
- 授权合入所依据 CI：run `47533552172` / Windows Unit job `145715930143`——**#6 整例转绿**；Q3 dump `http_status=200` / `status=RUNNING` / `url=http://127.0.0.1:4200/`。
- ledger **L162 于 P-460 整行核销**；不宣称产品验收或端到端闭环已稳定；不升格独立证据。

