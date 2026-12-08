# TASK-P1.70：F5 残余 Evidence schema 扩展（executable / args + 合同命令绑定）专项报告

> **卡面**：`docs/specs/development-tasks-active.md` §3.4fg  
> **基线 main**：`eba8d7592d62f8cfef84b3149a33cec3b192f298`（[#700](https://github.com/he18718143986-design/IDE/pull/700) / P-523）  
> **施工分支**：`feat/p1-70-evidence-schema-extension`  
> **口径红线**：**扩展落地 ≠ F5 残余核销**（事后审计面仍挂账，核销另评估）；**不算独立验收**；不升格独立证据；不读 `.stagent/`、不读取 / 拷贝 / 打印任何真实凭据值与名称（测试只用固定假值）。

## 1. Schema 扩展字段清单与行号（施工后）

| 位置 | 字段 | 语义 | 可选 |
| --- | --- | --- | --- |
| `src/lib/evidence.schema.ts` L133 | `verificationResultSchema.executable` | 子进程实际 executable | 是 |
| `src/lib/evidence.schema.ts` L138 | `verificationResultSchema.args` | 子进程实际 args（已脱敏） | 是 |
| `src/lib/evidence.schema.ts` L146–151 | `evidenceCommandBindingSchema` | 绑定对象 | — |
| 同上 L148 | `approved_commands_canonical` | 批准时盘上 `verification_spec.commands` 的 RFC 8785 规范化摘要 | 是（随 binding） |
| 同上 L150 | `executed_commands_canonical` | 执行期内存清单（含底线注入 / 覆盖后）规范化摘要 | 是（随 binding） |
| `src/lib/evidence.schema.ts` L330 | `command_binding` | 挂到 `evidenceBundleSchema` | 是 |

既有六字段（`command_alias` / `exit_code` / `stdout_tail` / `stderr_tail` / `duration_ms` / `passed`）语义未改。签名器 / merger / 门禁逻辑零 diff。

## 2. 采集段填充位置

| 锚点 | 行号（施工后） | 行为 |
| --- | --- | --- |
| `VerificationResultInput` 注释 | `orchestrator.ts` L409–414 | 标明 F1 核对 + F5 可选写入 Evidence |
| 子进程形状映射 | L3255–3273 | `executable` 有值时写入；`args` 经 `redactSensitiveText`；合成条目无 `executable` → 不写形状 |
| 合同命令绑定 | L3276–3302 | `store.get` = 批准时盘上清单；`contract.verification_spec.commands` = 执行期内存清单；`canonicalizeJson` 只 import |
| 签名 | L3320（未改顺序） | 绑定与形状在 `signEvidencePayload` **之前**写入 bundle |

**绑定如何区分批准 / 执行期（采集段内、无越界快照）**：执行期注入只改内存 `current`，不 `save`；随后 `transition` 重读盘后只改生命周期再落盘——故采集时 `this.store.get(contract_id)` 仍是批准时命令清单，内存 `contract` 是执行期清单。诚实记录：未在注入前另开 writable 抓快照。

## 3. P157-B8-2 键集合改写前后对照

| | 改写前 | 改写后 |
| --- | --- | --- |
| 注释 | 「F1 形状只落内部中间态：Evidence 结果对象键集合不变（F5 排除）」 | 「TASK-P1.70（F5）：键集合 = 六字段 + 新增可选 executable / args」 |
| 期望键（排序） | `command_alias`, `duration_ms`, `exit_code`, `passed`, `stderr_tail`, `stdout_tail` | `args`, `command_alias`, `duration_ms`, `executable`, `exit_code`, `passed`, `stderr_tail`, `stdout_tail` |
| 其余断言 | 不动 | 不动 |

## 4. 新测试清单与结果

文件：`tests/daemon/p1-70-evidence-command-shape.test.ts`

| 用例 | 覆盖 | 结果 |
| --- | --- | --- |
| P170-S1 | 旧证据（无新字段）schema 解析 | PASS |
| P170-S2 | 新证据含形状 + binding 解析 | PASS |
| P170-SIG1 | 篡改 args → 验签失败 | PASS |
| P170-SIG2 | 篡改 command_binding → 验签失败 | PASS |
| P170-SIG3 | 旧证据签名验签仍通过 | PASS |
| P170-I1 | 子进程形状 + 脱敏 + 合成无形状 + 绑定一致 + 落盘验签 | PASS |

聚焦重跑：`p1-70` 6/6 + `p1-57` 16/16 = 22/22；`npm run typecheck` 通过。

## 5. 本地全量比对明细

顺序：干净 main `eba8d759`（`/private/tmp/p170-main-clean`）→ 本分支（`/private/tmp/p170-build`）；默认 Unit（排除 `*.slow.test.ts`）。

| 面 | Test Files | Tests | 备注 |
| --- | --- | --- | --- |
| 干净 main `eba8d759` | 3 failed / 419 passed / 3 skipped (425) | **5 failed** / 4038 passed / 25 skipped (4068) | 91.80s |
| 本分支 | 4 failed / 419 passed / 3 skipped (426) | **6 failed** / 4043 passed / 25 skipped (4074) | 92.16s；文件 +1 = 新测文件 |

**main 失败集合（5）**

1. `tests/daemon/create-empty-project-api.test.ts` › 鉴权后创建成功可走 recent-projects/open；#token=；响应无 Token
2. `tests/daemon/ws-security.test.ts` › 缺省配置在 3001~3010 内分配端口
3. `tests/unit/git-cwd-isolation.test.ts` › 对 process.cwd() 执行 git config 写入被拒绝…
4. `tests/unit/git-cwd-isolation.test.ts` › 对宿主仓库子目录写 config 同样被拒绝
5. `tests/unit/git-cwd-isolation.test.ts` › cwd 缺失（undefined）时不落到父进程目录，而是被拒绝  
   （3–5：worktree 下 `.git` 为文件 → `ENOTDIR`，环境性，非本卡）

**分支独有失败（1，重跑归零）**

- `tests/daemon/chaos-crash-recovery.test.ts` › 锁清理保守性：持有者存活的锁文件不会被误删，持有者死后才回收  
  → 单测 `-t "锁清理保守性"` **3/3 通过**（与 P1.69 同款偶发抖动）；**可归因新增失败 = 0**

passed 净增 5（4038→4043）= 新测 6 例 − 偶发 1 例抖动面；文件 425→426 为新测文件入列。

## 6. 改动文件清单与 writable / readonly 核对

**writable（本卡已改）**

- `src/lib/evidence.schema.ts` — 只增可选字段
- `daemon/pipeline/orchestrator.ts` — 仅中间形态注释 + Evidence 采集段（形状映射 + 绑定接线）；门禁判定段零 diff
- `tests/daemon/p1-57-alias-bypass-fix.test.ts` — 仅 P157-B8-2 键集合断言（及与之对齐的用例标题措辞）
- `tests/daemon/p1-70-evidence-command-shape.test.ts` — 新建
- `docs/ledger/p1-70-evidence-command-shape.md` — 本报告
- 台账五文件 + active 状态（施工中）— 见施工提交

**readonly 核对（本卡零 diff）**

- `daemon/guard/baseline-gates.ts`、`daemon/pipeline/evidence-signer.ts`、`daemon/pipeline/merger.ts`
- `daemon/server.ts`、`daemon/http/contract-routes.ts`
- `orchestrator.ts` 门禁判定段（注入 / `baselineRequired` / 真实层）
- 其余既有测试断言（除上述键集合）

## 7. 口径

- **扩展落地 ≠ F5 核销**：事后审计面挂账（F5-1/F5-2/F5-3 及 F2 覆盖记录不记被替换形状等）继续挂账；核销待落地 + 实测后另行评估。
- **不算独立验收**；不升格独立证据；第七次独立证据口径不变。
- 不改门禁语义、不改签名器 / merger / 签名顺序、不放宽尾截 / 条数 / 体积上限。
- 直读观察「签名后才 `clampEvidenceSize`」本卡不处置（卡面停工点：若确认影响签名校验须报审；本轮未改签名顺序，新测验签通过）。
