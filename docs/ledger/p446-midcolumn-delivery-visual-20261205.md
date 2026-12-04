# 2026-12-05 中栏交付说明视觉确认台账（P-445 遗留挂账核销）

> **台账编号**：P-446（预占号当场核对仍空闲后沿用；版本头第 **430** 条 / 可见编号 **`261.`**）。现场核对：P-445 = 第 429 条 / 可见 `260.`，P-444 = 428 / `259.`，P-443 = 427 / `258.`，P-442 = 426 / `257.`，P-441 = 425 / `256.`；**P-285 未占用、不改号**。official main 基线 `f5cf19a11a4c20273b8901594f12bba97ca308c0`（[#593](https://github.com/he18718143986-design/IDE/pull/593) P-445 squash；父提交 `2886de46a6a1c31ac05865ae9ca36e1ba259ba10` / [#592](https://github.com/he18718143986-design/IDE/pull/592)）。
> **日期**：2026-12-05（Asia/Hong_Kong，UTC+8）
> **操作者**：由我执行
> **授权**：Tina t1608u 点名中栏交付说明视觉确认；t1609u / t1611u「继续」。纯 docs 台账；全绿后报授权普通 squash，不自行合入、不用 `--admin`。
> **诚实口径**：本文件核销 P-445 遗留「中栏交付说明视觉确认未做」挂账。**不是产品验收，不是端到端闭环已稳定的声明，不升格为新的独立证据**。端到端闭环第七次独立证据仍是 P-431 / P1.31（`contract_1796382160293_2ujcu` / 项目 main `f82781c47c6b78ee171b1db70f9ff6f7c806f04a` / tip `94882522aad9549af5d120c1767000c056e13230`）；第六次仍是 P-427。不推翻 P-392。**`SANDBOX_ENFORCED` 仍未触发，不宣称运行态隔离已验证**。

## 1. 环境与会话

| 项 | 就地数据 |
| --- | --- |
| official main | `f5cf19a11a4c20273b8901594f12bba97ca308c0`（P-445 / #593） |
| 保留现场 | Daemon **3022**（launcher pid **35901** / daemon pid **35907**）；worktree `/private/tmp/ide-worktrees/midcolumn-e2e-20261205`；绿场 `/Users/tina/Downloads/stagent-midcolumn-e2e-20261205`；截图目录 `/Users/tina/Downloads/stagent-midcolumn-e2e-20261205-screenshots/` |
| 合同 | `contract_1796415734522_bfax1`；`lifecycle_state=MERGED`；`archive_ok=true`（`.stagent/state.json`）；records 目录存在 |
| 打开方式 | Tina Mac 本机 Microsoft Edge + CDP（远程调试 9222）+ `puppeteer-core`。同源 URL 形态：`http://127.0.0.1:3022/#token=[REDACTED]&base=http%3A%2F%2F127.0.0.1%3A3022`。**未**打印 token 全文；**未**用 `?token=`；**未**打 3001 壳页；**未**用 CloudAgent / 盒子 browser。 |
| 为何必须带 `base=` | 前端 `inferSameOriginDaemonBase` 仅把端口 **3001–3010** 视为同源；**3022 落在该区间外**，仅 `#token=` 时会回退 `DEFAULT_DAEMON_URL=http://127.0.0.1:3001`，复现 P-445 失败壳页（`Bearer session token required` / `fresh-app`）。显式 `base=http://127.0.0.1:3022` 后会话落到绿场。本条只记操作事实，**不**在本 PR 改产品代码。 |
| 现场保持 | 未拉、未重置 `/Users/tina/IDE`。未杀 3002/3003/3005–3012。#344 未碰。`.stagent/` 与密钥未拷离现场。 |

## 2. 视觉确认结果（可见 · 通过）

| 项 | 就地数据 |
| --- | --- |
| 时间 | 2026-12-05 约 05:29 Asia/Hong_Kong |
| 仓库名（UI） | `stagent-midcolumn-e2e-20261205` |
| `data-testid="scheme-delivery-note"` | **找到且可见**（`bannerFound=true`，`bannerVisible=true`；宽高 >0，非 hidden/opacity:0） |
| 补偿横幅 | `archive-compensation-banner` **未**出现（与 P1.37 互斥一致；`archive_ok=true`） |
| 横幅实际文案 | `本合同已合入（已交付归档）。下方施工图是合入前的核销快照（可能仍显示失败）；成品请看「真机试玩」，或打开仓库 / 本机 Vite（如 http://127.0.0.1:5180/）。归档在 .stagent/records/。` |
| 与 API / SDK 投影 | **一致**（`MERGED` + `archive_ok=true` → `projectDeliveryNote` / `ui_copy.deliveryNote` 原文；亦与 P-445 §4.1 API 确认句一致） |
| `hasBearerError` | **false**（带 `base=` 后） |
| 旁证 | 控制台曾报资源 409 Conflict 一次；**不**影响横幅可见性判定 |

### 2.1 截图（进仓留档）

路径：[`docs/ledger/evidence/p446-midcolumn-delivery-visual-20261205/`](./evidence/p446-midcolumn-delivery-visual-20261205/)

| 文件 | 内容 |
| --- | --- |
| `11-edge-3022-with-base-raw.png` | 带 3022 会话进入后的控制台全页（已连绿场；中栏已见交付说明文案） |
| `12-edge-3022-scheme-check.png` | 方案工作台中栏核对全页 |
| `13-edge-scheme-delivery-note-crop.png` | `scheme-delivery-note` 横幅裁切 |

现场目录另有失败教训旧图 `01`–`06`（3001 壳页）及本次 `07`–`10`（未带 `base=` 的对照）；**不以旧图宣称通过**。截图不含 token 全文。

## 3. 核销与仍挂

- **核销**：ledger 原 L152（本 PR 文件清单插入后为 **L153**）「视觉确认未做」→ 本条改为 **视觉确认已做（P-446）**；「**沙箱路径仍挂账**」**保留**。
- **仍挂**：`SANDBOX_ENFORCED` 容器路径未触发；L151 容器内隔离行仍不予整行核销。
- 不正式关闭 P-441 / P-406 / P-416 / TASK-P1.28 / TASK-P1.32 / P-427 等其他挂账。
- 可选后续（只挂建议、不立卡）：将 `inferSameOriginDaemonBase` 端口上界扩展到覆盖官方试玩常用高位端口（如 3022），避免仅 `#token=` 时误连 3001——**本 PR 不施工**。

## 4. 结论一句话

**中栏交付说明 `scheme-delivery-note` 在 Daemon 3022 本会话下实际渲染可见，文案与 API/`deliveryNote` 一致**；P-445 视觉确认挂账核销。沙箱路径仍挂。不推翻 P-392；不宣称产品验收或端到端闭环已稳定；不升格独立证据（第七次仍是 P1.31；第六次仍是 P-427）。

## 5. 状态维持

合同 `MERGED`；端到端闭环第七次独立证据口径不变；P0/P1 收敛口径维持；CI.2 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工对象；#344 不动；SDK 剩余面挂账未动；本线无 active 施工卡。

## 6. 本 PR 范围

纯 docs（新台账 + 证据图 3 张 + ledger README L152 / 文件清单 + changelog P-446 + 版本头第 430 条 / 可见 `261.` + Sprint 主线顺延为 P-446）。不改产品代码。不「修」预存在的 `check:docs` `[card-test-debt]` 警告。全绿后停，待授权再合入。
