# TASK-P1.44 · #26 无系统 zip / #28 `/tmp` 硬编码修证专项报告

> 基线 official main：`d2575d757327276c2e08c93cb6c07aaab249b25c`（P-461 / #615；父 `94e651255ef6995d95ebe2c6cd1dd7fb1de2076c` / #614 / P-460）  
> 施工分支：`fix/p1-44-zip-tmp-remediation`  
> 操作者：由我执行  
> 日期：2026-12-06（Asia/Hong_Kong）  
> 口径：#26/#28 产品侧修证；**不**改 `SANDBOX_ENFORCED`/`DENY`；**不**动适配器派工；**不**宣称 Windows 真机验收；**不**升格独立证据；施工 PR 未核销 L163；**完工回写 P-462 已整行核销**（Windows CI 已全绿）；第七次独立证据口径不变（`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`；第六次仍是 P-427；不推翻 P-392）。  
> 辅助输入（只读）：[`p1-39-windows-ci-failures-remediation.md`](./p1-39-windows-ci-failures-remediation.md)（P-449）、[`p443-cross-platform-acceptance-20261205.md`](./p443-cross-platform-acceptance-20261205.md) §4。

## 0. 本 PR 范围（对齐 P1.43 / #613 施工先例）

| 项 | 说明 |
| --- | --- |
| 施工 PR 写入 | `daemon/pipeline/records-export-cleanup.ts`、`daemon/worker/verify/probe-execution-sandbox.ts`、`tests/unit/task-h8-records-export-cleanup.test.ts`、`tests/unit/worker-self-serve-verify.test.ts`、本报告 |
| **不**写入（完工回写另出 docs PR） | changelog、版本头、索引、active、completed、ledger L163 行文正式核销、ledger README |
| readonly 零 diff | `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `command-runner.ts` / `gateway.ts` / `app-runner.ts` / `process-host.ts` / `container-host.ts` / P-449 / P-443 原文 |
| 明确排除 | 不改 `SANDBOX_ENFORCED`/`DENY`；不动适配器派工；不宣称 Windows 真机验收；不升格独立证据；不提前核销 L163 |

编号预告（完工回写时 live 复核）：期望下一 changelog 为 **P-462** = 第 **446** 条 / 可见 `277.`（本施工 PR 按先例**不写** changelog / 版本头）；**P-285 未占用、不改号**。立卡已是 P-461 / 第 445 条 / 可见 `276.`。

## 1. 归因表（DoD a · 直读核实）

对照 P-449 归因表 #26/#28 与 P-443 §4；直读基线 tip 产品/测试落点后**无冲突**，不停工。

| # | 用例 | 类别 | 失败机制（直读） | 产品还是测试 | 修法 |
| --- | --- | --- | --- | --- | --- |
| 26 | `tests/unit/task-h8-records-export-cleanup.test.ts` › 导出 zip… | **产品真缺陷：外部 zip 依赖** | 产品 `records-export-cleanup.ts`（修证前 L142）`spawnSync("zip", …)`；Windows runner 通常无 Info-ZIP → `ok:false` / 成功路径被 `skipIf(!hasZipBin)` 跳过。P-449 Batch A 仅测试侧 skip + 无 zip 负向；**产品仍挂** | **产品**（测试曾用 skip 掩盖） | 产品改纯 JS zip（Node `zlib.deflateRawSync`）；去掉系统 zip/unzip 依赖；测试改 `readZipEntries` 抽样 + 空/缺失 records 负向 |
| 28 | `tests/unit/worker-self-serve-verify.test.ts` › /tmp 逃逸 | **产品真缺陷：宿主观察路径硬编码 `/tmp`** | 产品 `probe-execution-sandbox.ts`（修证前 L191）`path.join("/tmp", escapeName)`；win32 落成盘符根 `\tmp\…`（CI 曾 `ENOENT D:\tmp\…`）。容器内脚本仍写 Linux `/tmp/<name>`（正确）。P-449 Batch A 测试侧 mkdir 同路径转绿；**产品硬编码仍挂** | **产品**（测试已镜像硬编码） | 导出 `hostEscapeObservePath`：`win32` → `os.tmpdir()`（尊重 TEMP/TMP）；非 win32 仍观察 `/tmp` 与容器对齐。测试 fake host 与断言同步 |

### Q1–Q3（按卡面默认）

| Q | 默认 | 本卡落地 |
| --- | --- | --- |
| Q1 | 打包一张卡、归因后按类分批 | 两类均产品真缺陷、范围可控 → **同一施工 PR 两批一并落地**，不报审拆卡 |
| Q2 | 测试假设错误则修测试 | 两类均为**产品真缺陷** → 修产品；测试跟随产品契约更新（非「只跳过」） |
| Q3 | 基线再变则重比对 | 开工实读 main 仍为 `d2575d75…`，与点名一致；未换基线 |

## 2. 分批修证（DoD b/c）

### Batch 1 · #26 纯 JS zip（产品 + 测试）

**产品 `daemon/pipeline/records-export-cleanup.ts`**

- 删除 `spawnSync("zip")` / `child_process` 依赖。
- 新增 `createZipBuffer`（DEFLATE + CRC32 + local/central/EOCD）与 `readZipEntries`（自检/测试用）。
- `exportRedactedRecordsZip` 对 staging 文件调 `createZipBuffer` 后 `writeFileSync`；失败仍 `ok:false` + `E_RECORDS_EXPORT`。
- **不**新增 npm 依赖（`package.json` 非本卡 writable；纯 Node `zlib`）。

**测试 `tests/unit/task-h8-records-export-cleanup.test.ts`**

- 去掉 `hasZipBin` / `it.skipIf(!hasZipBin)` / 系统 `unzip`。
- 成功路径：`readZipEntries` 断言脱敏抽样。
- 负向：尚无 records → `ok:false`；空 records → `ok:false`；损坏 EOCD → `readZipEntries` 抛错。
- 清理幂等用例保留。

### Batch 2 · #28 宿主观察路径（产品 + 测试）

**产品 `daemon/worker/verify/probe-execution-sandbox.ts`**

- 新增导出 `hostEscapeObservePath(escapeName)`（见上表平台分支）。
- `probeFilesystemFence` 宿主侧 `existsSync(hostEscapeObservePath(…))`；容器脚本仍 `printf … > /tmp/${escapeName}`。
- `dispose()` 顺带清理宿主观察残留。
- 失败/通过 detail 改为「宿主临时目录」表述（win32 语义）；**不**改 `networkPolicy: "DENY"` / 沙箱派工。

**测试 `tests/unit/worker-self-serve-verify.test.ts`**

- fake host 逃逸写入改为 `hostEscapeObservePath`。
- 用例标题改为「宿主临时目录」；detail 含「宿主临时目录」。
- 新增平台断言：win32 观察路径 = `os.tmpdir()` 且 ≠ `path.join("/tmp",…)`；非 win32 仍 = `path.join("/tmp",…)`。

### 本地验证（box · Asia/Hong_Kong）

```text
npx vitest run tests/unit/task-h8-records-export-cleanup.test.ts tests/unit/worker-self-serve-verify.test.ts
→ Test Files  2 passed (2) / Tests  41 passed (41)
```

## 3. writable / readonly 核对

| 路径 | 本 PR | 核对 |
| --- | --- | --- |
| `daemon/pipeline/records-export-cleanup.ts` | 改（#26） | writable ✓ |
| `daemon/worker/verify/probe-execution-sandbox.ts` | 改（#28） | writable ✓ |
| `tests/unit/task-h8-records-export-cleanup.test.ts` | 改（#26） | writable ✓ |
| `tests/unit/worker-self-serve-verify.test.ts` | 改（#28） | writable ✓ |
| `docs/ledger/p1-44-zip-tmp-remediation.md` | 新建 | writable ✓ |
| `orchestrator.ts` / `evidence.schema.ts` / `contract-routes.ts` / `command-runner.ts` / `gateway.ts` / `app-runner.ts` / `process-host.ts` / `daemon/worker/sandbox/container-host.ts` | **未改** | readonly ✓ |
| P-449 / P-443 原文 | **未改** | readonly ✓ |
| changelog / 版本头 / 索引 / active / completed / ledger README / L163 正式核销 | **零 diff** | 回写另 PR ✓ |
| `package.json` / lockfile | **未改**（未加 zip 依赖） | 未超 writable ✓ |

卡外测试受影响文件数：0（仅卡面两份 unit）。停工点未触发。

## 4. L163 处理建议（本 PR 不核销）

| 项 | 本施工 PR 结论 |
| --- | --- |
| 权威行号（开工实读） | `docs/ledger/README.md` **L163** |
| 当前文字摘要 | 「转立卡注明、不整行核销（P-461）」；#8–#11 已随 P-460 处理；**仍挂** #26/#28；立卡 ≠ 开工 |
| 本 PR | **不**改 L163 行文、**不**宣称整行核销、**不**宣称 #26/#28 已在 Windows CI 验证通过 |
| 建议（回写 PR） | 待本施工合入后 Windows Unit 确认 #26/#28 相关用例转绿，再于 docs 回写 PR 按两类结果核销或改挂；**两类全核销才可整行核销** |

## 5. 状态维持（本条不改口径）

合同 `MERGED`；端到端闭环第七次独立证据口径不变；CI.2 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工对象；#344 不动；SDK 剩余面挂账未动；本线 TASK-P1.44 已完工回写（P-462）；不自行合入、不用 `--admin`。

## 6. 落地回写（P-462）

- 施工 [#616](https://github.com/he18718143986-design/IDE/pull/616) squash 合入 official main **`eb5a9a9f97c9abda0e3642ed781bc412b1094c4e`**（2026-12-06 02:07:24 Asia/Hong_Kong；预合入 head `52af7a56576f0214e6cdc966d9abd91af8348284`；父 `d2575d757327276c2e08c93cb6c07aaab249b25c` / #615 / P-461）。
- 授权合入所依据 CI：run `47550626896` / Windows Unit job `145769319349`——**3874 passed / 38 skipped / 0 failed**；`task-h8-records-export-cleanup.test.ts` **5/5**、`worker-self-serve-verify.test.ts` **36/36** 转绿。
- ledger **L163 于 P-462 整行核销**（#8–#11 随 P-460/#613；#26/#28 随本卡/#616）。不宣称 Windows 真机验收通过；不宣称产品验收或端到端闭环已稳定；不升格独立证据。
