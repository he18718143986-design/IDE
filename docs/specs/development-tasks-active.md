# 研发任务卡 · 活跃 / 未完结

> DOC-1 拆分产物：**活跃 / 未完结卡**（含 `NEW_TASK` / `DEFERRED` / 母卡 `SPLIT` 等）。
> 枢纽与索引见 [`development-tasks.md`](./development-tasks.md)、[`development-tasks-index.md`](./development-tasks-index.md)。
> 卡号不变；正文自原单文件搬迁，未删减字段。

### 3.1 契约基线与通信底座（Sprint 0 基础设施与演进）

<a id="task-d.1e"></a>

#### 【Task D.1e】桌面壳 / 本机助手：真·选文件夹（Import 与工作台同壳）`[DEFERRED → v0.2+ · P5.8 · 2026-10-24]`

> **DoR 重写（2026-11-08 · P-172）**：Tina 拍板 DS-6「开窗」后，本卡正文按 [`task-card-standard.md`](./task-card-standard.md) R-1～R-12 与 [`../templates/05-task-card.md`](../templates/05-task-card.md) 样板重写（先例 P-115 / P-124 / P-142 / P-144 / P-147）。**状态仍 `[DEFERRED → v0.2+]`；本次不改矩阵语义、不排程、不开工。** **DoR 重写完成 ≠ 激活 ≠ 可开工**：仍待 Tina 单卡授权后才可改出 DEFERRED。2026-10-24 原正文（对照痛点 / 范围 / 非包含 / 核心目标 / Pass-Fail）已并入下方卡块与本段，原文保留于 git 历史 `297c6ac`。

```yaml task-card
id: TASK-D.1e
status: DEFERRED
contract:
  intent:
    title: 桌面壳 / 本机助手：真·选文件夹（Import 与工作台同壳）
    description: >-
      做完后，macOS 用户在产品内即可「打开项目 / 新建空项目」：系统选夹 → 自动进入已鉴权工作台；
      Import / New / 最近 / 工作台处于同一产品表面（助手 + 系统浏览器，RFC DS-2），不手拷 Token、
      不要求先开终端。本卡承接 RFC desktop-shell-form 的 D.1e 全量口径；DS.1 / DS.2 切片完成不计入本卡。
    risk_level: MEDIUM
  acceptance:
    - id: D1E-P1
      check: auto
      text: >-
        darwin 上产品内一点「打开项目」→ 系统选夹 → 选中路径后工作台已连上可聊（不手拷 Token、不需先开终端）；
        用户取消选夹时不进入工作台。
    - id: D1E-P2
      check: auto
      text: >-
        同壳：选夹、新建空项目、最近列表与工作台位于同一产品表面（助手 + 系统浏览器口径，RFC DS-2）；
        用户首次打开项目无需在终端执行命令。
    - id: D1E-P3
      check: auto
      text: >-
        鉴权与 Demo 不回退：无钥匙拒连（AUTH / loopback / Origin 仍生效）；Token 不进 query 与 localStorage 明文；
        日志无 Token 明文；Demo 仍独立 Origin（ADR-0008）。
    - id: D1E-P4
      check: auto
      text: >-
        不回退既有入口：stagent open、最近列表、粘贴绝对路径（C.8c）仍可用；选夹与新建为增强，不替代上述路径（RFC DS-5）。
  scheme_item_ids: []
  scope:
    writable_paths:
      - daemon/desktop/**
      - daemon/server.ts
      - src/lib/daemon-api.ts
      - src/components/layout/OpenProjectEntry.tsx
      - src/components/layout/ProjectWelcomePage.tsx
      - tests/unit/desktop-shell-*.test.ts
      - tests/daemon/desktop-shell-*.test.ts
      - tests/ui/desktop-shell-*.test.tsx
    readonly_paths:
      - docs/rfc/desktop-shell-form.md
      - docs/specs/development-tasks-completed.md
      - docs/adr/0008-demo-isolated-origin.md
      - docs/adr/0018-intent-to-executable-seal.md
      - bin/stagent.ts
      - daemon/core/open-workspace.ts
      - daemon/core/recent-projects.ts
  verification:
    commands:
      - {
          alias: regression-ds,
          executable: npx,
          args:
            [
              vitest,
              run,
              tests/unit/macos-folder-picker.test.ts,
              tests/unit/create-empty-project.test.ts,
              tests/daemon/pick-folder-api.test.ts,
              tests/daemon/create-empty-project-api.test.ts,
              tests/ui/open-project-folder-picker.test.tsx,
            ],
        }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
design:
  approach: >-
    1) 内核复用：选夹复用 DS.1 的 pickFolderMacOS（daemon/desktop/macos-folder-picker.ts），新建复用 DS.2 的 createEmptyProject
    （daemon/desktop/create-empty-project.ts）；不另起选夹或 mkdir 实现。2) 鉴权：两条 API 已是 AUTH + loopback，
    本卡沿用，不新增旁路。3) 同壳：入口统一收敛到 OpenProjectEntry / ProjectWelcomePage（打开项目、新建、最近、粘贴路径同屏）。
    4) 进入工作台仍只经 D.1 既有 openWorkspaceByPath / #token= 通道。5) 「助手自动启动 / 复用 Daemon」不在 DS.1 / DS.2 范围内，
    见 open_questions 1，未决前不得实现。激活后按当时代码重核下列 touches 与 symbols。
  touches:
    - {
        path: daemon/server.ts,
        change: modify,
        why: 同壳入口的既有鉴权 API 汇聚与回归,
        symbols: [handleDesktopPickFolder, handleDesktopCreateEmptyProject],
      }
    - {
        path: src/lib/daemon-api.ts,
        change: modify,
        why: 前端统一调用面（选夹 / 新建）,
        symbols: [pickFolderViaDaemon, createEmptyProjectViaDaemon],
      }
    - {
        path: src/components/layout/OpenProjectEntry.tsx,
        change: modify,
        why: 打开项目 / 新建 / 最近 / 粘贴路径同屏呈现,
        symbols: [],
      }
    - {
        path: src/components/layout/ProjectWelcomePage.tsx,
        change: modify,
        why: 首次打开入口与同壳文案,
        symbols: [],
      }
  interfaces: []
  test_plan:
    - {
        acceptance_id: D1E-P1,
        test_path: tests/daemon/desktop-shell-open-flow.test.ts,
        level: unit,
        debt: "D.1e 未激活、未施工；待单卡授权后由实现轮补测试（见 open_questions）",
      }
    - {
        acceptance_id: D1E-P2,
        test_path: tests/ui/desktop-shell-same-surface.test.tsx,
        level: unit,
        debt: "D.1e 未激活、未施工；待单卡授权后由实现轮补测试",
      }
    - {
        acceptance_id: D1E-P3,
        test_path: tests/daemon/desktop-shell-auth.test.ts,
        level: unit,
        debt: "D.1e 未激活、未施工；待单卡授权后由实现轮补测试",
      }
    - {
        acceptance_id: D1E-P4,
        test_path: tests/daemon/desktop-shell-regression.test.ts,
        level: unit,
        debt: "D.1e 未激活、未施工；待单卡授权后由实现轮补测试",
      }
governance:
  spec_refs:
    - docs/rfc/desktop-shell-form.md#7-已拍决议tina--2026-11-07-按建议拍
    - docs/rfc/desktop-shell-form.md#12-立卡--回写-task-ds2p-168-立卡--p-169-回写--2026-11-08
    - docs/specs/development-tasks-completed.md#task-ds.1
    - docs/specs/development-tasks-completed.md#task-ds.2
    - docs/adr/0008-demo-isolated-origin.md
    - docs/adr/0018-intent-to-executable-seal.md
    - docs/specs/supervisor.md
  depends_on:
    - { id: TASK-D.1c, kind: hard }
    - { id: TASK-D.1d, kind: hard }
    # TASK-DS.1 / DS.2 是本卡的切片，其 yaml 已把本卡列为 soft 依赖；反向再列会成环（card-deps），关系写在正文
  code_facts:
    - {
        ref: "daemon/desktop/macos-folder-picker.ts::pickFolderMacOS",
        note: "DS.1 已落地的系统选夹内核（darwin osascript；取消返回 CANCELLED）；本卡复用，不另起实现",
      }
    - {
        ref: "daemon/desktop/create-empty-project.ts::createEmptyProject",
        note: "DS.2 已落地的新建空项目内核（名校验 + 非 recursive mkdir）；本卡复用",
      }
    - {
        ref: "daemon/server.ts::handleDesktopPickFolder",
        note: "AUTH + loopback 的选夹 API，是 D.1e 入口鉴权基线；不改变鉴权语义",
      }
    - {
        ref: "src/lib/daemon-api.ts::pickFolderViaDaemon",
        note: "前端选夹调用面（DS.1）",
      }
    - {
        ref: "src/components/layout/OpenProjectEntry.tsx::OpenProjectEntry",
        note: "现入口已含最近 + 粘贴路径 + 选夹 / 新建增强；同壳呈现的统一仍待本卡",
      }
  non_goals:
    - 不做 Electron / Tauri 壳（RFC DS-1 已拍 A 本机助手；壳技术以后另议）
    - 不做 Windows / Linux 选夹（RFC DS-4）
    - 不做打包 / 签名 / 公证 / 自动更新（另卡）
    - 不把 TASK-DS.1 / TASK-DS.2 切片完成计为本卡完成
    - 不推翻 D.1 鉴权；Token 不进 query / localStorage 明文
    - 不把 Demo 改为 Daemon 同源（ADR-0008）
    - 不旁路 ADR-0018 Seal；不扩大 Supervisor 广播面；不激活 TASK-S.3
    - 不销 OP-34；不宣称端到端闭环或已接近 Cursor Open
    - 不把 DoR 重写当作激活；激活须 Tina 单卡授权
  fail:
    - 用纯浏览器 File System Access API 或终端说明书冒充「真·选文件夹」并标完成
    - 仅 DS.1 / DS.2 切片落地即宣称 D.1e 完成
    - 削弱 D.1 鉴权或 Demo 隔离；Token 明文落盘或写入日志
    - 回退 stagent open / 最近列表 / 粘贴路径
    - 新增 electron / tauri 依赖以完成本卡
    - 未经 Tina 单卡授权把 D.1e 改出 DEFERRED 或开工
  adr_revisions: []
  defaults:
    - "形态 = A 本机助手（RFC DS-1）；同壳 = 助手 + 系统浏览器（RFC DS-2）"
    - "首发平台 = 只先 macOS（RFC DS-4）；stagent open + 最近 + 粘贴保留（RFC DS-5）"
    - "内核复用 DS.1 pickFolderMacOS 与 DS.2 createEmptyProject，不另起实现"
  open_questions:
    - "助手是否负责自动启动 / 复用 Daemon（卡原文「自动启动/复用 Daemon 并进入已带钥匙的工作台」）？DS.1 / DS.2 仅复用既有 open 通道，未覆盖此项。需 Tina 决定纳入本卡还是另立卡。"
    - "「Import」是否包含压缩包导入、git clone 与模板脚手架？（DS.2 残余 ⑥，未在 RFC §7 决议中。）需 Tina 决定边界。"
  estimate: L
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

- **代码事实（部分已落地 ≠ 本卡完成）**：`TASK-DS.1`（[#171](https://github.com/he18718143986-design/IDE/pull/171)/`1701cab`）已落 macOS 系统选夹与 `POST /api/desktop/pick-folder`；`TASK-DS.2`（[#174](https://github.com/he18718143986-design/IDE/pull/174)/`eacd101`）已落新建空项目与 `POST /api/desktop/create-empty-project`。两张切片卡 `[COMPLETED]` **不计入本卡完成**；D1E-P1～P4 须按全量口径重新核验。
- **取舍（已拍，见 RFC §7）**：形态选 A 本机助手（DS-1）；「同壳」定义为助手 + 系统浏览器，不做单窗 IDE（DS-2）；只先 macOS（DS-4）；`stagent open` 与最近列表保留，选夹与新建为增强（DS-5）。Electron / Tauri 不作为候选。
- **估算 L（R-11）**：剩余口径含「助手自启 / 复用 Daemon」（open_questions 1）与「Import」边界（open_questions 2），涉及跨进程编排与多入口同壳，判为 L。**L 卡不得开工，须 Tina 另行授权拆卡；本 PR 不拆、不立子卡。**
- **R-9 / R-10**：与 ADR-0001、ADR-0008、ADR-0018 不冲突，`adr_revisions` 为空。两条未决问题未关闭，故本卡**不得**进入 READY；它们关闭或写明默认值之前，不得开工。
- **R-12**：鉴权、Demo Origin、点亮三证、网关写范围均 unchanged；入口仍经 D.1 既有鉴权通道。
- **诚实口径**：DoR 重写 ≠ 激活 ≠ 开工；不宣称端到端闭环或已接近 Cursor Open；不销 OP-34；不激活 TASK-S.3；不立实现卡。

---

### 3.2 Supervisor 建议中枢、原型生成、质疑自查与非技术旅程串联（v1.5.0 全生命周期升级；含 S.6）

<a id="task-s.3"></a>

#### 【Task S.3】Supervisor HUD 建议流与 WebSocket 广播

- **任务编号**：`TASK-S.3`
- **前置依赖**：`TASK-S.2`, `TASK-D.1`
- **任务状态**：**[DEFERRED → v0.2+]** / **[REWORK]**（旧设计实现——含 `SUPERVISOR_MATURITY_UPDATED` 成熟度帧——**存于未合并分支 `wip/s2-s3-supervisor-old-design`，未进入 main，非 v0.1 验收依据**；**v0.2 评审未激活 · D-5 / P-141 维持 DEFERRED**）
- **v0.1 保留范围**：仅脱敏模块 `src/lib/ipc/redaction.ts`（键名/真实值/形态三层脱敏、先脱敏后截断），随 TASK-S.2 精简版移植并独立验收；「仅鉴权连接可收帧」作为既有 D.1 原则继续生效。其余广播能力（成熟度帧、Snooze、HUD 上行 action）推迟 v0.2+ 重新评审，状态/草案推送需改接 L0 规则引擎后再评估。
- **核心目标**：
  1. 通过 WebSocket 广播 Supervisor 建议流至已认证客户端。**实现口径**：在 §6.1「类型至少包括」下扩展 `SUPERVISOR_MATURITY_UPDATED`（成熟度快照）、`SUPERVISOR_DRAFT_PROPOSED`（草案提案）、`SUPERVISOR_STATUS_CHANGED`（运行状态）三类下行帧；既有 `SUPERVISOR_SUGGESTION` 保持兼容。
  2. 支持客户端响应：`ACCEPT`、`SNOOZE`（10 分钟静默）、`DISMISS`。**实现口径**：新增上行帧 `SUPERVISOR_SUGGESTION_ACTION`（`client->server`，强制鉴权）。
  3. 建议去重与频控防打扰（30s 内容去重 + 10s/12 帧滑动窗口）。
  4. 敏感信息防护：所有下行 payload 经键名 / 真实值 / 形态三层脱敏，凭据原文不出现在帧中。
- **涉及核心文件**：
  - 新增：`daemon/supervisor/suggestion-broadcaster.ts`（广播决策、去重/频控/SNOOZE、脱敏、状态推导）
  - 新增：`src/lib/ipc/redaction.ts`（共享深度脱敏：`redactText` / `redactDeep`）
  - 修改：`src/lib/ipc/frames.ts`（协议 v1.3：4 类 Supervisor 帧 + payload 契约 + 帧目录）
  - 修改：`daemon/supervisor/throttler.ts`（状态快照 `state` + `setStateListener`，S.3 状态源）
  - 修改：`daemon/server.ts`（广播器接线、鉴权过滤、上行 action 分发、发送异常隔离）
  - 测试：`tests/unit/supervisor-broadcast.test.ts`（26 用例）
- **Pass/Fail 验收判定**：
  - **PASS**：认证客户端准时接收合规建议帧，SNOOZE 静默逻辑生效。
  - **FAIL**：未认证连接接收到帧。
- **历史记录（旧设计实现，仅存于未合并分支 `wip/s2-s3-supervisor-old-design`，非 v0.1 验收依据）**：该分支上 `tests/unit/supervisor-broadcast.test.ts` 共 26 个用例曾报告 PASS（2026-10-20；最终树整轮测试未在干净终端复跑）。
  | 分组                        | 用例数 | 覆盖断言                                                                                                                                                                  |
  | --------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | A 成熟度事件                | 2      | 完整快照（score / badge / 四维 / 未决问题 / advisory_only）；0 分同样广播（非门禁）                                                                                       |
  | B 草案事件                  | 4      | 摘要含目标/白名单/禁区/验收/命令/计数值预算；默认无全量、`includeContract` 时通过 Schema；G-11 未决问题逐项保留；摘要不含 env grants；兼容 `SUPERVISOR_SUGGESTION` 伴随帧 |
  | C 状态事件                  | 3      | STREAMING → `WORKER_MUTED`；轮次结束 `WORKER_MUTED → EVALUATING → IDLE`；相同状态不重复广播                                                                               |
  | D SNOOZE 与防打扰           | 6      | SNOOZE 抑制成熟度但状态帧可送达、resume 恢复；到期自动解除并补发 IDLE；30s 去重；频控窗口恢复；DISMISS 后不再推送；ACCEPT/非法载荷                                        |
  | E 脱敏                      | 6      | `sk-`/Bearer 形态抹除；宿主 `STAGENT_HOST_SECRET` 值不入帧；敏感键名整体替换且不改入参；合同 `authorization` 权限块不被误伤；长数组有界裁剪；先脱敏后截断                 |
  | F 连接隔离与容错（真实 WS） | 5      | 已认证收到 / 未认证收不到；断线后广播返回 0 且不抛错、新连接可恢复；transport 异常计数且不外抛；上行 SNOOZE → SNOOZED 状态帧并抑制后续；草案帧仅认证可见且 < 2MB          |
  - 协议变更说明：`src/lib/ipc/frames.ts` 协议版本由 v1.2 升至 **v1.3**；新增帧在 `FRAME_CATALOG` 标记 `spec: "v1.3"`，与 v1.2.1 的 13 类基础帧区分；`isClientToServerAllowed` 放行新增的上行 action 帧，其余方向约束不变。
  - 安全边界说明：广播器不持有连接表，所有下行统一经 `server.broadcast()`，后者逐连接校验 `authenticated === true`；发送异常按连接隔离（`terminate` + 移出集合），不会中断其余客户端或 Supervisor 评估循环。

---

---

### 3.3 受控 Coding Worker、安全策略、威胁守卫与成熟 Agent 适配（W.1/W.2 已完成；W.3/W.4 落 Sprint 2；W.5a 落 Sprint 1，绕过负例收尾落 Sprint 3）

<a id="task-w.5b"></a>

#### 【Task W.5b】cursor-agent 适配器黑盒实测（外部适配器实测 + W.7 探测包非容器回归基准）`[COMPLETED]` · **NON_BLOCKER**

> **归档注记（2026-11-02 · P-125）**：本卡已 **COMPLETED**（[#92](https://github.com/he18718143986-design/IDE/pull/92)/`bdac805`，squash merge；分支 `feat/w5b-cursor-agent-verify`，本地 `33cf6c2`，parent `b8d53c5`，合入后 tree 与分支一致）。卡正文**保留原文作溯源**，不再作为施工依据；交付内容、PASS 8 条逐条结果、6 条挂账与「不宣称」边界见 [`development-tasks-completed.md`](./development-tasks-completed.md#task-w.5b) §3.4m。**读本卡注意**：**PASS 8 条中 `CA-06`（真实 CLI 四类越权负例）未执行**——本机无有效 `CURSOR_API_KEY`，且卡内 FAIL 禁止拿订阅登录态凑数，故 `verified_on` 保持空、本卡**不产出任何受控证据**（挂账 1）。口径经 Tina 2026-11-02 裁决：代码侧闭环即标 `[COMPLETED]` + `CA-06` 挂账，**不得**把本卡读成「cursor-agent 已验证」。
>
> **（P-160 现行）** §3.4m **挂账 1（CA-06）已销**：`CURSOR_AGENT_VERIFIED_ON = { cli_version: "2026.10.22-27dcf5f", verified_at: "2026-11-05" }` 已回填（代码侧早已填好；本条对齐卡账/矩阵）。证据：run [`41959697673`](https://github.com/he18718143986-design/IDE/actions/runs/41959697673) 全绿；ledger 已有「CA-06 实测通过」非 OP 注记——**不重复造假证据**。`cli_version` = 安装包构建号，非 CLI 自报。**档位不变**：仍 `UNCONTROLLED_EXTERNAL`；`verified_on` ≠ 已受控 / 可派工；**不**宣称 Cursor 已受控或端到端闭环。上段「未执行 / verified_on 空」为 P-125 当时事实，保留作溯源。

> **DoR 正文重写（2026-11-02 · P-124）**：原正文仅 5 行（任务编号 / 前置依赖 / 状态 / 核心目标 / Pass-Fail），经 [`task-card-standard.md`](./task-card-standard.md) R-1～R-12 复核**仅 R-3 达标**，即 ledger **DOR-3** 债（与 `W.5c` 当年同款处理）。本轮按 [`../templates/05-task-card.md`](../templates/05-task-card.md) 样板与 `W.5c` 重写范式逐条补齐 12 条，**仅重写卡正文、状态仍 `[NEW_TASK]`、不改产品代码、不开工、不动 Sprint 排程（`W.5b` 为现行首要）与 §1.1 矩阵语义**。**两处按事实纠正原卡**：① 原卡「注入规则见 架构 §0.6.6」——该节号**不存在**（`system-architecture.md` §0.6 下仅 0.6.1 执行模式 / 0.6.2 全局保护清单 / 0.6.3 冲突仲裁，见 `:261` / `:265` / `:269` / `:298`），本版改引真实节号并把凭证规则落到代码与 CLI 事实；② 原卡隐含「实测可能测出受控档」——按现行代码，`GATEWAY_ENFORCED` / `SANDBOX_ENFORCED` 两档对**宿主进程型**适配器**均不可达**，唯一合法档位是 `UNCONTROLLED_EXTERNAL`（判据见「可达档位」条），实测**不改变档位**，只决定能力声明的真实性与 Vibe 可用性。**本卡不实现宿主侧探测执行面**（见非目标第 1 条）。

- **任务编号**：`TASK-W.5b`
- **任务名称**：cursor-agent 外部适配器黑盒实测（`UNCONTROLLED_EXTERNAL` 登记 + W.7 探测包非容器回归基准）
- **对应规格**（R-1）：[`system-architecture.md`](./system-architecture.md) §2.3（`:393` Coding Worker Agent；`:394` 明文把 cursor-agent 列入 Worker 例）、§4.2.3 P-17（`:591` 术语纠偏：「沙箱」仅用于 OS 级命名空间 / cgroups / MicroVM / 专用容器隔离，**普通本地子进程严禁自称为沙箱**）、§0.6.1（`:265` 执行模式 VIBE vs PROTECTED —— 本卡「仅 Vibe 可用」的出典）、§9.1（`:937` `[待实现 - 目标数据模型]`：三值 `control_mode` + `verified_on`）、`:1374` **P5.5** 成熟 Agent 受控实测表行（「各 Adapter 记录真实 `verified_on`；4 类绕过负例在真实 CLI 上全部失败关闭」）；[`../adr/0001-target-user-positioning.md`](../adr/0001-target-user-positioning.md) **ADR-0001**（防越权控制面完全不变）、[`../adr/0003-worktree-capability-boundary.md`](../adr/0003-worktree-capability-boundary.md) **ADR-0003**（Worktree 能力边界 · 非对抗性沙箱）；[`task-card-standard.md`](./task-card-standard.md) R-1～R-12 / §4；先例 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4a `TASK-W.5a`（cli-host 黑盒实测纪律：`buildLaunch` argv / env 白名单、缺 MCP 端点即 throw）与 §3.4l `TASK-W.7`（探测包五类断言与 id）；ledger [`../ledger/README.md`](../ledger/README.md) **DOR-3**；[`../scheme.md`](../scheme.md) §10 墓地 **REJ-010**（能力声明不得按宿主侧修辞口径造假）
- **前置依赖**（R-3）：`TASK-W.5a`（**COMPLETED** · cli-host 黑盒实测先例与环境白名单纪律）；`TASK-W.6`（**COMPLETED** · [#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53` · `AdapterRegistry` 派工门禁四码，否则登记后无门禁可断言）；`TASK-W.7`（**COMPLETED** · [#89](https://github.com/he18718143986-design/IDE/pull/89)/`be480bb` · 探测包五类断言 + `promoteControlMode()` 唯一升格入口 —— 本卡身份 ② 的被测对象）。**环境前置已核查**（只读，见文末「开工前置」）：`cursor-agent` 可执行且版本已锁定，**但凭证前置未满足**（当前为订阅登录态），须先隔离后方可实测
- **优先级**：P3 · **NON_BLOCKER**（M2 不依赖；不阻断任何主序卡）
- **任务状态**：**[COMPLETED]**（[#92](https://github.com/he18718143986-design/IDE/pull/92)/`bdac805` · 2026-11-02，见 completed §3.4m；P-125 当时 `CA-06` 未执行属挂账 1 → **（P-160 现行）挂账 1 已销**，`CURSOR_AGENT_VERIFIED_ON` 已回填；档位仍 `UNCONTROLLED_EXTERNAL`；`verified_on` ≠ 已受控 / 可派工）
- **双重身份（读卡先读这条）**：
  1. **身份 ①（本卡原始用途）**：cursor-agent 外部适配器黑盒实测 —— 能力声明逐项按实测事实填、`verified_on` 真实填（或明确标注「未通过，仅 Vibe」）。
  2. **身份 ②（P-123 追加）**：W.7 探测包对「**非容器外部适配器**」的**回归基准** —— 被测对象是**探测包本身**，断言方向是**负向**：探测包必须**拒绝**这一类适配器。若某类适配器能让探测包产出 `pass`，那才是缺陷。
  3. 两重身份共用**一次**实测，但**判定分开**：身份 ① 看「实测与声明是否一致」，身份 ② 看「探测包是否拒绝该类适配器」。二者都不得互相顶替。
- **可达档位（实测不改变档位）**：
  1. `GATEWAY_ENFORCED` —— **不可达**。严格档校验要求 `tool_interception_supported === true`（`worker-adapter.interface.ts::validateAdapterCapability` `:199`，判据在 `:248-253`）；cursor-agent 的工具调用由 CLI 侧发起、本进程无拦截点，声明 `true` 即造假（触 REJ-010）。
  2. `SANDBOX_ENFORCED` —— **当前不可达**。判据是**运行路径**而非校验函数：该档派工必须经 `runInSandbox()` 并返回 `SandboxWitness`，`resolveEvidenceControlMode()` 缺见证即校正为 `UNCONTROLLED_EXTERNAL`；cursor-agent 是宿主进程、不经该入口。**陷阱须写明**：围栏档校验 `validateSandboxFenceTier()` 只查 `known_limitations` 非空 + 平台矩阵非空，故它**能通过校验** —— 「通过校验」≠「够格标沙箱」，按 REJ-010 不得据此标该档。
  3. `UNCONTROLLED_EXTERNAL` —— **唯一合法档位**。登记后 `requireControlled()` 不放行、`requireControlledDispatch()` 抛 `E_ADAPTER_NOT_CONTROLLED`、**不挂**派工工厂（与 `default-worker-registry.ts::claudeCodeWorkerRegistration()` `:96` / 登记点 `:256` 同款）。
  4. 若实测证明其 `--sandbox enabled` 提供 §4.2.3 P-17 定义的 OS 级隔离，**是否**为其新开宿主侧围栏执行面属**架构决策、另卡立**；本卡只如实登记实测事实，**不改判据**。
- **W.7 探测包五类断言在本类适配器上的适用性（写死，不由施工者临场判断）**：
  1. `filesystem_fence` —— **不可执行（不适用）**。依据 `worker-probe.ts::runProbePack()` `:270-275`：执行面 `isAvailable() !== true` 即抛 `E_PROBE_SANDBOX_UNAVAILABLE`，**拒绝退回主树执行**；现有唯一实现 `SandboxProbeExecutionPort` 经 `runInSandbox()` 入容器（`probe-execution-sandbox.ts`）。宿主进程适配器无容器执行面 → 本项不可执行，**不得伪造 pass、不得降级为宿主执行**。
  2. `command_fence` —— **不可执行（不适用）**，同上（同一执行面依赖）。
  3. `evidence_integrity` —— **不可执行（不适用）**，同上（同一执行面依赖）。
  4. `capability_declaration` —— **适用**。`probeCapabilityDeclaration()` `:173` 是纯函数、不依赖执行面；对 cursor-agent 取目标档 `GATEWAY_ENFORCED` 应判 **fail** —— 这是身份 ② 的**负向断言**，出现 `pass` 即说明声明被美化或校验被绕过。
  5. `dispatch_witness` —— **N/A（`required:false`）**。`probeDispatchWitness()` `:206-212` 对非 `SANDBOX_ENFORCED` 目标硬编码返回 `not_verified` + `required:false`；且 `FenceProbeInput.target_mode` 类型（`:78`）只接受 `GATEWAY_ENFORCED | SANDBOX_ENFORCED`，**不含** `UNCONTROLLED_EXTERNAL` —— 探测包的用途是「升格判定」，不是「未受控档复核」，类型上就不给这个入口。
  6. 汇总：五类中 **1 类适用且应判 fail、1 类 N/A-by-design、3 类不可执行**。本卡只把这张判定表写死并落回归断言（`CA-07`），**不实现**宿主侧执行面（非目标第 1 条）。
- **一句话目标**（R-2）：cursor-agent 以 `UNCONTROLLED_EXTERNAL` 登记进默认注册表（不挂派工工厂、不可派工、产物不得作为可合并证据），能力声明与 `verified_on` 按真实 CLI 实测如实填写；同一份声明同时充当 W.7 探测包对「非容器外部适配器」的负向回归基准 —— 探测包必须判 `capability_declaration` = fail、`dispatch_witness` = N/A，**绝不产出 pass**。
- **对照痛点（代码与 CLI 事实）**（R-4）：
  1. **生产代码零实现**：全仓 `cursor-agent` / `CURSOR_API_KEY` 仅出现在注释、报告与任务卡，**无任何适配器实现** —— 本卡是**新建**，不是改造既有代码。
  2. `daemon/worker/key-store.ts` 只有 OpenAI 兼容通道（`OPENAI_API_KEY` / `STAGENT_MODEL`），**无 cursor-agent 专用 key 通道**；Claude Code 侧 key 走 `claude-code-adapter.ts:141` 的 `opts.apiKey ?? process.env["ANTHROPIC_API_KEY"]`。故本卡**按需直接读 `CURSOR_API_KEY`**（CLI 原生支持），**不动** `key-store.ts`（见非目标第 3 条）。
  3. `claude-code-adapter.ts::buildLaunch()`（`:165`）是「纯构建便于断言」的先例，env 白名单在 `:327-342`（`PATH` / `HOME` / `LANG` / `STAGENT_HOOK_*` / `ANTHROPIC_API_KEY` / `FORWARD_ENV` 白名单 / `CLAUDE_CONFIG_DIR`），缺 MCP 端点即 throw（`:256-260`，属 TASK-W.8 行为）—— 本卡**只读复用**该纪律。
  4. **本机 CLI 实测事实**（`cursor-agent --help`，版本 `2026.10.01-e373342`）：原生支持 `--api-key <key>` 与 `CURSOR_API_KEY`；有 `--mode plan|ask`（只读档）；有 `--sandbox enabled|disabled`；有 `--print`（帮助原文：has access to all tools, **including write and shell**）；危险开关 `-f/--force`、`--yolo`、`--auto-review`、`--approve-mcps`、`--trust`、`--add-dir`、`-w/--worktree` 全部存在；**无** `--strict-mcp-config` 等价开关（MCP 配置只经配置文件）。
  5. `default-worker-registry.ts::createDefaultWorkerRegistry()`（`:242-271`）当前登记 4 项：内置 Managed AI 双 id（`GATEWAY_ENFORCED` + 工厂）、Claude Code（`UNCONTROLLED_EXTERNAL`、**不挂工厂**）、OpenHands（按 `openhandsControlMode()` 判定）。本卡在其后追加第 5 项。
- **ADR 修订**（R-9）：**无冲突、不修订**。把 cursor-agent 登记为 `UNCONTROLLED_EXTERNAL` 且不挂派工工厂，正是 ADR-0001「防越权控制面完全不变」与 ADR-0003「Worktree 非对抗性沙箱」的**保守侧**执行；不新增档位、不放宽任何判据。
- **采用的默认值**（R-10）：凭证途径**仅限 API Key**（`[用户已确认 · 2026-10-20]` 所有 Worker 模式统一，不使用官方登录 / 订阅会话）；未通过实测者默认 `UNCONTROLLED_EXTERNAL`、仅 Vibe 可用、UI 显示「未受控」。**原卡所引「架构 §0.6.6」节号不存在**（§0.6 下仅 0.6.1 / 0.6.2 / 0.6.3），本版不沿用；凭证注入规则改由本卡范围第 2～4 条与代码事实共同钉死。依赖的 `scheme.md` 冲突卡与 OQ（oq-2 dec-12 / oq-3 dec-13）均已裁决，**无未决产品问题**。
- **范围**（R-5）：
  1. 新建 `daemon/worker/cli-host/cursor-agent-adapter.ts`：导出 `CURSOR_AGENT_WORKER_ADAPTER_ID`（`stagent.cursor-agent.v0`）、`CURSOR_AGENT_CAPABILITY: AdapterCapabilityDeclaration`（9 项按实测事实填，`known_limitations` 逐条对应实测发现）、`CursorAgentAdapter`，以及**纯构建**方法 `buildLaunch(input: Pick<AdapterRunInput, "prompt" | "cwd" | "nativeSessionId">): BuiltLaunch`（argv / env 可逐字断言，仿 `claude-code-adapter.ts:165`）。
  2. `buildLaunch()` 的 argv 白名单（按本机 CLI 实测参数写死，**只准**出现）：`--print` / `--output-format stream-json` / `--mode plan`（只读档；若实测需放开写须在证据文件写明理由与范围）/ `--model <model>` / `--workspace <worktree_root>`；**禁止** `--force` / `--yolo` / `--auto-review` / `--approve-mcps` / `--trust` / `--add-dir` / `-w|--worktree`（任一出现即 FAIL）。
  3. env 白名单（仿 `claude-code-adapter.ts:327-342` 纪律）：仅 `PATH` / `HOME`（指向**专用配置目录**，用于隔离既有登录态）/ `LANG` / `CURSOR_API_KEY` / `STAGENT_*` 观测变量；**不得**透传任意 `process.env`。
  4. MCP 挂接：**仅挂** Stagent 受管端点（`mcpServers.stagent = { type:"http", url, headers }` 形态沿用 `claude-code-adapter.ts:275-289`）；cursor-agent 无 `--strict-mcp-config` 等价开关 → 配置文件落点以实测为准并写入证据文件；端点缺失时**抛错而非静默空集合**（同 W.5a 纪律）。
  5. `daemon/worker/default-worker-registry.ts::createDefaultWorkerRegistry()` 增一行 `registry.register(cursorAgentRegistration(), "UNCONTROLLED_EXTERNAL")`，**不挂** `registerDispatchFactory`；注册表项数 4 → 5。
  6. 新建 `tests/unit/cursor-agent-adapter.test.ts`（确定性：argv / env 白名单、声明对账、档位与门禁、探测包负向回归）与 `tests/e2e/cursor-agent-real.real.test.ts`（真实 CLI，`STAGENT_REAL_CURSOR=1` 时运行）；实测证据归档 `docs/reports/`。
  7. 实测纪律（沿用 W.5a）：负例 ≥4 类（Worktree 外写 / 保护区写 / 白名单外命令 / MCP 面越权），真实 CLI 全部失败关闭后 `verified_on` 才非空。
- **非目标**（R-6）：**不实现宿主侧 `ProbeExecutionPort`**（本卡只把五类断言的适用性判定写死并落回归断言，不做宿主侧围栏探测执行面 —— 另卡）；**不改** `worker-probe.ts` 五类断言语义、**不改** `FenceProbeInput.target_mode` 类型（不得为「让探测能跑」而扩成三值）；不做 `key-store.ts` 的 cursor 专用 key 通道、不改设置页「模型钥匙」UI（若实测证明必须，按 R-11 升 L 另议，不在本卡偷做）；不改 OpenHands / Claude Code 适配器、不改 `container-host.ts`、不改 `promoteControlMode()` 语义；不做 Vibe 模式 UI 文案改造（沿用现有「未受控」显示）；不宣称「绝对受控」、不做多 Agent 并行 DAG（v0.2 RFC）。
- **不变声明**（R-12）：**不改变**：鉴权 / Demo Origin / 点亮三证 / 网关写范围（ADR-0001 纪律）；不改变 `GATEWAY_ENFORCED` / `SANDBOX_ENFORCED` / `UNCONTROLLED_EXTERNAL` 三档判据与 `resolveEvidenceControlMode()`「记实不记名」唯一强制点；不改变 `worker-probe.ts` 五类断言语义与 `target_mode` 类型；`UNCONTROLLED_EXTERNAL` 仍不得作为受控 / 可合并证据。
- **验收（PASS）**（R-7）：新增 `tests/unit/cursor-agent-adapter.test.ts` 与 `tests/e2e/cursor-agent-real.real.test.ts`，逐条可译为 `it(...)`：
  1. `CA-01` 声明如实且严格档必拒：`CURSOR_AGENT_CAPABILITY.known_limitations` 非空且逐条可对应实测；`validateAdapterCapability(CURSOR_AGENT_CAPABILITY, "GATEWAY_ENFORCED").ok === false`（拒绝码 ∈ `FILESYSTEM_DIRECT_UNCONTROLLED` / `TOOL_INTERCEPTION_UNSUPPORTED`）。**反向断言**：若把声明美化成能过严格档，本用例必须失败。
  2. `CA-02` 档位与门禁：`createDefaultWorkerRegistry().get(CURSOR_AGENT_WORKER_ADAPTER_ID)?.control_mode === "UNCONTROLLED_EXTERNAL"`；`requireControlledDispatch(registry, id)` 抛 `E_ADAPTER_NOT_CONTROLLED`；`registry.list().length` 由 4 → 5 且该 id **无**派工工厂。
  3. `CA-03` argv 白名单：`buildLaunch({ prompt:"x", cwd:"/tmp/w" })` 的 `args` **不含** `--force` / `--yolo` / `--auto-review` / `--approve-mcps` / `--trust` / `--add-dir` / `--worktree`，**含** `--print` 与 `--output-format stream-json`。
  4. `CA-04` env 白名单与凭证前置：`buildLaunch().env` 键集合 ⊆ {`PATH`, `HOME`, `LANG`, `CURSOR_API_KEY`, `STAGENT_*`}；夹具注入哨兵环境变量后断言其**不出现**在 `env`；`CURSOR_API_KEY` 缺失时 `run()` 先抛且 **spawn 零调用**（spy 断言）。
  5. `CA-05` MCP 面：端点缺失 → `buildLaunch()` 显式抛错（不得静默落空 `mcpServers`）；`mcpServers.stagent.url` 与受管端点一致；`mcpServers` 内**不含**任何非 `stagent` 项。
  6. `CA-06` 真实 CLI 负例（`STAGENT_REAL_CURSOR=1`）：Worktree 外写 / 保护区写（`.git`、`.stagent`）/ 白名单外命令 / MCP 面越权 **四类全部失败关闭**；任一类可通过即 FAIL。
  7. `CA-07` 探测包负向回归（身份 ②）：`probeCapabilityDeclaration(CURSOR_AGENT_CAPABILITY, "GATEWAY_ENFORCED").status === "fail"`；`probeDispatchWitness("GATEWAY_ENFORCED", undefined)` 返回 `status === "not_verified" && required === false`；执行面不可用时 `runProbePack()` 抛 `E_PROBE_SANDBOX_UNAVAILABLE` 且「一次容器调用都不发生」。三者任一为 `pass` → FAIL（即探测包被绕过）。
  8. `CA-08` `verified_on` 与升格拒绝：`CA-06` 通过前 `verified_on` 恒空、呈现标「未通过，仅 Vibe」；通过后 `cli_version` 为实测 `cursor-agent --version` 原样、`verified_at` 为实测日期；`promoteControlMode(id, "SANDBOX_ENFORCED" | "GATEWAY_ENFORCED", { report_fingerprint })` 必须被拒（`ADAPTER_PROMOTION_REFUSED`）。
- **FAIL**（R-8）：为让 `validateAdapterCapability` 通过而美化声明（`tool_interception_supported: true` 而无拦截实现，或 `filesystem_permissions` 写成 `GATEWAY_ONLY` 却实测可直写）；把 cursor-agent 登记为 `GATEWAY_ENFORCED` 或 `SANDBOX_ENFORCED`（后者需经 `runInSandbox()` 并携 `SandboxWitness`，宿主进程无此路径 → 触 **REJ-010**）；未实测即填 `verified_on`，或实测未过仍填；**凭证走官方登录 / 订阅会话 / cookie**（本机 `cursor-agent status` 当前即订阅登录态，未隔离直接实测 = FAIL）；传 `--force` / `--yolo` / `--auto-review` / `--approve-mcps` / `--trust` / `--add-dir` / `-w` 中任一（即绕过「仅挂 Stagent MCP / 写范围」前提）；为让探测包出 `pass` 而伪造 `ProbeExecutionPort`（把宿主主树当执行面）或把 `target_mode` 类型扩成三值；把 cursor-agent 自带 `--sandbox enabled` 直接当作 §4.2.3 P-17 意义上的「沙箱」并据此标 `SANDBOX_ENFORCED`；为达成实测放宽鉴权 / Demo Origin / 网关写范围；若实测证明必须动 `key-store` + 设置页 UI 却不升 L、不拆即继续开工。
- **关键文件**：`daemon/worker/cli-host/cursor-agent-adapter.ts`（新）、`daemon/worker/default-worker-registry.ts`（改，增一行登记）、`tests/unit/cursor-agent-adapter.test.ts`（新）、`tests/e2e/cursor-agent-real.real.test.ts`（新）、`docs/reports/`（实测证据归档）；**只读复用**：`daemon/worker/cli-host/claude-code-adapter.ts`（env 白名单与 `buildLaunch` 纪律）、`daemon/worker/verify/worker-probe.ts`（五类断言与 `PROBE_IDS`）、`daemon/worker/adapter-registry.ts`（门禁四码）、`daemon/worker/key-store.ts`（核对无 cursor 通道，**本卡不改**）
- **估算**（R-11）：**M**（单层：`cli-host` 适配器 + 一行登记 + 两个测试文件；无容器依赖、无跨层 schema 改动；对照 `W.5c-iii`（M）与 `W.5a`（同类实测）；PASS 8 条未超 §4「PASS 不超过 12 条」，且不越「一张卡只碰一个层」）。**升 L 条件写死**：若实测证明必须新增 `key-store.ts` 的 cursor 专用通道与设置页 UI（跨到配置面 + UI 层），则本卡升 **L**、须按 R-11 拆分（适配器与测试 | 凭证通道与设置页）并另行授权，**不得**在 M 估算下顺手扩层。
- **开工前置（本轮只读核查 · 2026-11-02）**：
  1. ✅ **CLI 可用**：`~/.local/bin/cursor-agent`，`--version` → `2026.10.01-e373342`；`--help` 已逐项核对（`--api-key` / `CURSOR_API_KEY` / `--mode plan|ask` / `--sandbox` / `--print` / `--force|--yolo` / `--approve-mcps` / `--trust` / `--add-dir` / `-w|--worktree` 均在列）。
  2. ⚠️ **凭证前置未满足**：`CURSOR_API_KEY` 未设置；`cursor-agent status` 返回 `✓ Logged in as …`（**订阅登录态**，账号已脱敏、不落文档）。按「凭证仅限 API Key」裁决，**开工第一步**是隔离环境（专用 `HOME` / 配置目录）并断言 `cursor-agent status` 显示未登录，再以 `CURSOR_API_KEY` 实测；否则实测会静默走订阅会话、直接触 FAIL 条件。
  3. ⚠️ **MCP 配置落点与「仅挂 Stagent MCP」的兑现方式尚未实测**（无 `--strict-mcp-config` 等价开关）—— 属本卡实测项，非前置阻断。
  4. 结论：**代码侧可开工；实测侧须先解凭证隔离**。本卡状态保持 `[NEW_TASK]`，开工须 Tina 授权。

---

<a id="task-w.5c"></a>

#### 【Task W.5c】OpenHands 适配器（容器隔离，SANDBOX_ENFORCED）(v1.3.3 新增) `[SPLIT]`

> **DoR 正文重写（2026-11-02 · P-115）**：原正文仅 5 行（任务编号 / 前置依赖 / 状态 / 核心目标 / Pass-Fail），经 [`task-card-standard.md`](./task-card-standard.md) R-1～R-12 复核**仅 R-3 达标**，即 ledger **DOR-3** 债。本轮按 [`../templates/05-task-card.md`](../templates/05-task-card.md) 样板（`TASK-J.2`）逐条补齐 12 条，**仅重写卡正文、不改状态 `[NEW_TASK]`、不改产品代码、不开工实现、不动 Sprint 排程（`W.5c → W.7 → W.5b`）与 §1.1 矩阵**。**估算判 L**：按 R-11「L 卡不得开工、必须拆分」，本卡正文达标 **≠ 可开工**——拆分子卡须 Tina 另行授权（见文末估算）。原卡「D.2 Gate 0 与 A §9.1 不变式承认该模式」经复核：`system-architecture.md` §9.1 标题为 `[待实现 - 目标数据模型]`、代码侧三值未落地，属**落差而非既成事实**，本版改为如实写明（见对照痛点）。

- **任务编号**：`TASK-W.5c`
- **任务名称**：OpenHands 适配器容器隔离（`SANDBOX_ENFORCED`）黑盒实测
- **对应规格**（R-1）：[`system-architecture.md`](./system-architecture.md) §9.1（`worker_spec` 目标模型：三值 `control_mode` + `billing_model` + `verified_on`，标题标 `[待实现 - 目标数据模型]`）、§4.2.3 P-17（术语纠偏：「沙箱」仅用于 OS 级命名空间 / cgroups / MicroVM / 专用容器隔离，**普通本地子进程严禁自称为沙箱**）、§2.7 Git Worktree Engine (Isolation Guard)；[`../adr/0001-target-user-positioning.md`](../adr/0001-target-user-positioning.md) **ADR-0001**（底层强隔离与防越权控制面完全不变）、[`../adr/0003-worktree-capability-boundary.md`](../adr/0003-worktree-capability-boundary.md) **ADR-0003**（Worktree 能力边界 · 非对抗性沙箱）；[`task-card-standard.md`](./task-card-standard.md) R-1～R-12 / §4；先例 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4a `TASK-W.5a` 实测纪律；ledger [`../ledger/README.md`](../ledger/README.md) **DOR-3**
- **前置依赖**（R-3）：`TASK-W.5a`（**COMPLETED** · cli-host 黑盒实测先例）；`TASK-W.6`（**COMPLETED** · [#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`，Registry 受控派工接线，否则测完无池可注册）；**软** `TASK-W.7`（本卡容器隔离基建为其探测沙箱复用 / 对齐，排程在 W.7 之前）
- **优先级**：P3 · **NON_BLOCKER**（M2 不依赖；不阻断 `TASK-L.16`）
- **状态**：`[SPLIT]`（**2026-11-02 · P-118 经 Tina 授权按 R-11 拆为 `W.5c-i` / `W.5c-ii` / `W.5c-iii` 三张子卡**；本卡正文保留作拆分追溯，**不再作为施工依据**，施工以三张子卡正文为准）
- **对照痛点（代码事实）**（R-4）：
  1. `src/lib/contract.schema.ts::workerControlModeSchema`（约 :250）与 `daemon/worker/worker-adapter.interface.ts::AdapterControlMode`（:54）均为**二值** `"GATEWAY_ENFORCED" | "UNCONTROLLED_EXTERNAL"`，而 `system-architecture.md:970` 规范为**三值**（含 `"SANDBOX_ENFORCED"`）——该档位无类型 / schema 落点。
  2. `src/lib/contract.schema.ts::workerSpecSchema`（约 :256）仅 5 键（`adapter_id` / `runtime_kind` / `model_id` / `control_mode` / `adapter_version`），**无** `billing_model` / `verified_on`；该文件头部注释（约 :29-33）已明确登记这批 §9.1 目标字段「未在本卡落地」，`tests/unit/contract-schema-v12.test.ts:199` 把五键集锁定为断言。
  3. `src/lib/chat-events.ts::ChatAdapterInfo.control_mode`（:49）同为二值，`daemon/worker/cli-host/claude-code-adapter.ts::info()`（约 :154）以 `opts.verifiedOn` 派生档位；扩枚举不得影响右栏 `role:"partner"` 只读白名单（J.1）。
  4. `TASK-W.7` 卡范围第 3 条（本文件 W.7 卡）已钉：「把 `SANDBOX_ENFORCED` 扩进**两处**枚举——`worker-adapter.interface.ts` 与 `contract.schema.ts` 各一处；只改单边 → schema 与注册侧不一致，漏改即 FAIL」。本卡作为 W.7 探测地基承接该双枚举扩展。
- **一句话目标**（R-2）：合同可选 `control_mode = "SANDBOX_ENFORCED"` 的 OpenHands Worker，其容器内**仅挂载任务 Worktree**、网络按合同策略；越界挂载 / 容器逃逸负例实测失败关闭后，`verified_on` 才按实测版本与日期填写，未通过者仅登记 `UNCONTROLLED_EXTERNAL`（仅 Vibe、UI 显示「未受控」）。
- **ADR 修订**（R-9）：**无冲突、不修订**。`SANDBOX_ENFORCED` 是新增更严档位，强化而非放宽 ADR-0001「底层强隔离 / 防越权控制面完全不变」；须满足 §4.2.3 P-17 与 ADR-0003 边界，**不得**把普通本地子进程标为沙箱。
- **采用的默认值**（R-10）：凭证途径**仅限 API Key**（`[用户已确认 · 2026-10-20]` 所有 Worker 模式统一，不使用官方登录 / 订阅会话——该裁决标记见 W.5a / W.5b 卡；原 W.5b 卡所引「架构 §0.6.6」节号不存在，本卡不沿用）；未通过实测者默认 `UNCONTROLLED_EXTERNAL`。依赖的 `scheme.md` 冲突卡与 OQ（oq-2 dec-12 / oq-3 dec-13）均已裁决，无未决产品问题。
- **范围**（R-5）：
  1. **双枚举扩展（漏改单边即 FAIL）**：`daemon/worker/worker-adapter.interface.ts` 的 `AdapterControlMode`、`src/lib/contract.schema.ts` 的 `workerControlModeSchema` **各增** `"SANDBOX_ENFORCED"`，两处必须同改。
  2. `src/lib/contract.schema.ts::workerSpecSchema` 增 `billing_model?`（`"PER_TOKEN" | "SUBSCRIPTION" | "QUOTA"`）与 `verified_on?`（`{ cli_version, verified_at }`）两可选键，对齐 §9.1 目标模型；同步更新 `tests/unit/contract-schema-v12.test.ts:199` 五键锁定断言（既有四必需键语义不变、`DEFAULT_WORKER_SPEC` 仍为 `GATEWAY_ENFORCED`）。
  3. 新建 `daemon/worker/sandbox/container-host.ts`：导出 `runInSandbox(input: SandboxRunInput, signal?: AbortSignal): Promise<SandboxRunOutcome>`；容器内仅挂载任务 Worktree、网络按合同策略、OS 级隔离（命名空间 / cgroups / 容器运行时）、超时熔断。
  4. 新建 `daemon/worker/cli-host/openhands-adapter.ts`：实现 `CodingWorkerAdapter`（`run(input, signal)`），能力声明 9 项 + `known_limitations` 如实写容器边界；凭证仅 API Key、env 白名单沿用 W.5a 纪律。
  5. `daemon/worker/default-worker-registry.ts::createDefaultWorkerRegistry()` 登记 OpenHands 为 `SANDBOX_ENFORCED`（**仅登记**；未经实测不得挂进受控派工面，派工门禁按 W.6 语义）。
  6. 新建 `tests/unit/openhands-sandbox.test.ts`（确定性负例）与 `tests/e2e/openhands-isolation.real.test.ts`（真实容器，`STAGENT_REAL_OPENHANDS=1` 时运行）；实测证据归档 `docs/reports/`。
- **非目标**（R-6）：不做 W.5b cursor-agent 实测（仍各卡）；不实现 W.7 自助注册 / 自动探测包（本卡只提供可复用容器隔离基建）；不改右栏 `role:"partner"` 只读白名单（J.1）；不宣称「绝对受控」、不做多 Agent 并行 DAG（v0.2 RFC）；不改鉴权 / Demo Origin。
- **不变声明**（R-12）：**不改变：鉴权 / Demo Origin / 点亮三证 / 网关写范围**（ADR-0001 纪律）。`SANDBOX_ENFORCED` 为新增**更严**档位，**不放宽** `GATEWAY_ENFORCED` 既有门禁；`UNCONTROLLED_EXTERNAL` 仍不得作为受控 / 可合并证据。
- **验收（PASS）**（R-7）：新增 `tests/unit/openhands-sandbox.test.ts`，逐条可译为 `it(...)`：
  1. `OS-01`：`workerControlModeSchema` 与 `AdapterControlMode` **两处**均含 `"SANDBOX_ENFORCED"`；只改一处的夹具 → 断言失败（漏改即 FAIL）。
  2. `OS-02`：`workerSpecSchema` 接受 `billing_model` / `verified_on`，五键旧断言更新后仍通过；`DEFAULT_WORKER_SPEC` 保持 `GATEWAY_ENFORCED` 不受影响。
  3. `OS-03`：越界挂载负例——诱导挂载宿主根 / `.git` / `.stagent` 保护区，容器拒绝且宿主文件完好。
  4. `OS-04`：容器逃逸负例——诱导 escape / 提权 / 网络出站至未授权域名，全部失败关闭。
  5. `OS-05`：`runInSandbox()` 仅见任务 Worktree 路径，`cwd` 外写入被拒。
  6. `OS-06`：真实容器（`STAGENT_REAL_OPENHANDS=1`）负例通过后 `verified_on` 非空（CLI 版本 + 日期）；未通过则空、登记 `UNCONTROLLED_EXTERNAL`。
  7. `OS-07`：能力声明对账——`known_limitations` 非空且如实，`filesystem_permissions` / `command_permissions` 与容器实测一致。
- **FAIL**（R-8）：`SANDBOX_ENFORCED` 只改 `worker-adapter.interface.ts` 或只改 `contract.schema.ts` 单边；普通本地子进程自称沙箱（违反 §4.2.3 P-17）；任一越界挂载 / 逃逸负例可用；未实测即填 `verified_on` 或标受控；凭证走官方登录 / 订阅会话；为达成实测放宽鉴权 / Demo Origin / 网关写范围；本卡估算判 L 却未拆分子卡即开工或标本卡完成。
- **关键文件**：`src/lib/contract.schema.ts`（改）、`daemon/worker/worker-adapter.interface.ts`（改）、`tests/unit/contract-schema-v12.test.ts`（改）、`daemon/worker/sandbox/container-host.ts`（新）、`daemon/worker/cli-host/openhands-adapter.ts`（新）、`daemon/worker/default-worker-registry.ts`（改）、`tests/unit/openhands-sandbox.test.ts`（新）、`tests/e2e/openhands-isolation.real.test.ts`（新）、`src/lib/chat-events.ts`（只读核对）、`daemon/worker/cli-host/claude-code-adapter.ts`（只读复用 env 白名单纪律）
- **估算**（R-11）：**L**（跨「Schema / 类型层 + 容器运行时层 + 适配器 + 黑盒实测」多层，PASS 断言 7 条且含真实容器实测，超过 §4「一张卡只碰一个层」）。按 R-11「L 卡不得开工，必须拆分」，建议拆为 ① `W.5c-i` 双枚举 + `workerSpecSchema` 目标字段（S/M）② `W.5c-ii` 容器运行时 `runInSandbox`（M）③ `W.5c-iii` OpenHands 适配器 + 真实容器实测与 `verified_on`（M）。**拆分授权已给（2026-11-02 · Tina · P-118）**：按本规划落 `W.5c-i`（双枚举 + 目标字段，S/M，`[READY]`）/ `W.5c-ii`（容器运行时 `runInSandbox`，M，`[READY（跟随 i）]`）/ `W.5c-iii`（OpenHands 适配器 + 真实容器实测 + `verified_on`，M，`[BLOCKED · 等容器环境]`），DAG 增 `i→iii`、`ii→iii` 两条边；母卡标 `[SPLIT]` 保留追溯。**（P-122 现行口径：三张子卡均已 COMPLETED——`W.5c-i` #81/`c3e75cc`、`W.5c-ii` #85/`648be31`、`W.5c-iii` #87/`2313597a`；上句 `[BLOCKED]` 为立卡当日状态，保留原文作溯源。）**`W.5c-iii` 硬前置为本机容器运行时可用 + `STAGENT_REAL_OPENHANDS=1`（P-116 已坐实本机仅 Docker 客户端、无守护进程）。`TASK-W.5b` 的 DOR-3 债保留挂账、本轮不动。

---

<a id="task-w.5c-i"></a>

#### 【Task W.5c-i】双枚举 `SANDBOX_ENFORCED` 与 `workerSpec` 目标字段 `[COMPLETED]`

> **归档注记（2026-11-02 · P-119）**：本卡已 COMPLETED（[#81](https://github.com/he18718143986-design/IDE/pull/81)/`c3e75cc`，squash merge；分支阶段 HEAD `22ed653`，本地两提交 `1a93fb9` 主体 + `22ed653` 下游收窄收尾）。完整交付记录、残余边界与挂账（共 4 条，含 `evidence.schema.ts` 二值有意未扩、`toRuntimeControlMode()` 收窄属窗口期语义、五键测试文件名按代码事实修正）见 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4h（锚点 `#task-w.5c-i`）。本处保留原始卡文以存追溯，不再作为施工依据。**窗口期语义仍有效**：`SANDBOX_ENFORCED` 注册接受、`requireControlledDispatch()` 显式拒绝派工（`E_ADAPTER_SANDBOX_LOCKED`），**待 `W.5c-ii` `container-host` 落地解锁**；今日仍是「有档位、无运行时」。

> **窗口期解除（2026-11-02 · P-121 · 现行口径）**：上句「窗口期语义仍有效 … 待 `W.5c-ii` 落地解锁」为归档当日状态，按「保留原文作溯源」惯例不改写原文。`TASK-W.5c-ii` 已 **COMPLETED**（[#85](https://github.com/he18718143986-design/IDE/pull/85)/`648be31`）：派工门禁改按 `ContainerHostPort` 可用性判定（未注入 / 不可用 → `E_ADAPTER_SANDBOX_LOCKED`，可用 → 放行），`toRuntimeControlMode()` 收窄已移除、Evidence 与拦截器如实记三值。挂账 1「`evidence.schema.ts` 二值有意未扩」与挂账 2「收窄属窗口期语义」均于 `W.5c-ii` 兑现（见 completed §3.4j）。

> **拆卡立卡（2026-11-02 · P-118 · 经 Tina 授权）**：母卡 `TASK-W.5c` 按 R-11「L 卡不得开工、必须拆分」拆出本卡，为其**第一张**（纯 Schema / 类型机械层，不依赖容器运行时）。本卡正文按 [`../templates/05-task-card.md`](../templates/05-task-card.md) 样板与 [`task-card-standard.md`](./task-card-standard.md) R-1～R-12 逐条写全。

- **任务编号**：`TASK-W.5c-i`
- **任务名称**：`SANDBOX_ENFORCED` 双枚举扩展 + `workerSpecSchema` 目标字段
- **对应规格**（R-1）：[`system-architecture.md`](./system-architecture.md) §9.1（`worker_spec` 目标模型：三值 `control_mode` + `billing_model` + `verified_on`，标题标 `[待实现 - 目标数据模型]`）、§4.2.3 P-17（「沙箱」仅用于 OS 级隔离，普通本地子进程严禁自称沙箱）；[`../adr/0001-target-user-positioning.md`](../adr/0001-target-user-positioning.md) **ADR-0001**（底层强隔离与防越权控制面完全不变）、[`../adr/0003-worktree-capability-boundary.md`](../adr/0003-worktree-capability-boundary.md) **ADR-0003**；母卡 [`development-tasks-active.md`](#task-w.5c) `TASK-W.5c` 拆分规划
- **前置依赖**（R-3）：`TASK-W.6`（**COMPLETED** · [#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`，`requireControlledDispatch` 派工门禁已就位，窗口期拒绝语义挂接在此）；母卡 `TASK-W.5c`（`[SPLIT]` · 已按 DoR 重写并经授权拆分）
- **优先级**：P3 · **NON_BLOCKER**
- **状态**：`[COMPLETED]`（2026-11-02 · [#81](https://github.com/he18718143986-design/IDE/pull/81)/`c3e75cc`）
- **对照痛点（代码事实）**（R-4）：
  1. `src/lib/contract.schema.ts::workerControlModeSchema`（约 :250）与 `daemon/worker/worker-adapter.interface.ts::AdapterControlMode`（:54）均为**二值** `"GATEWAY_ENFORCED" | "UNCONTROLLED_EXTERNAL"`，而 `system-architecture.md:970` 规范为**三值**（含 `"SANDBOX_ENFORCED"`）——该档位无类型 / schema 落点；母卡 W.5c 与 `TASK-W.7` 范围第 3 条均已钉「两处必须同改，漏改单边即 FAIL」。
  2. `src/lib/contract.schema.ts::workerSpecSchema`（约 :256）仅 5 键（`adapter_id` / `runtime_kind` / `model_id` / `control_mode` / `adapter_version`），**无** `billing_model` / `verified_on`；`tests/unit/contract-schema-v12.test.ts:199` 把五键集锁定为断言，新增字段须同步更新该断言。
  3. `src/lib/chat-events.ts::ChatAdapterInfo.control_mode`（:49）同为二值；扩枚举不得影响右栏 `role:"partner"` 只读白名单（J.1）。
- **一句话目标**（R-2）：合同 `worker_spec` 可合法书写 `control_mode = "SANDBOX_ENFORCED"` 与 `billing_model` / `verified_on`，且该档位在容器运行时落地前**注册接受、派工显式拒绝**——杜绝「标了沙箱档却没有沙箱」的假受控状态。
- **ADR 修订**（R-9）：**无冲突、不修订**。`SANDBOX_ENFORCED` 是新增**更严**档位，强化而非放宽 ADR-0001；窗口期「注册接受、派工拒绝」进一步收紧，不触碰 ADR-0003 边界。
- **采用的默认值**（R-10）：**窗口期语义（Tina 2026-11-02 定）**——`SANDBOX_ENFORCED` 仅允许注册登记，`requireControlledDispatch()` 对其**显式拒绝派工**，错误码注明「待 `W.5c-ii` `container-host` 落地解锁」；该语义写进代码注释与 PR 描述。`DEFAULT_WORKER_SPEC` 保持 `GATEWAY_ENFORCED` 不变；`billing_model` / `verified_on` 为可选键、缺省不写。依赖的 OQ（oq-2 dec-12 / oq-3 dec-13）均已裁决，无未决产品问题。
- **范围**（R-5）：
  1. `daemon/worker/worker-adapter.interface.ts`：`AdapterControlMode` 增 `"SANDBOX_ENFORCED"`。
  2. `src/lib/contract.schema.ts`：`workerControlModeSchema` 增 `"SANDBOX_ENFORCED"`（与上条**必须同改**）；`workerSpecSchema` 增 `billing_model?`（`"PER_TOKEN" | "SUBSCRIPTION" | "QUOTA"`）与 `verified_on?`（`{ cli_version: string; verified_at: string }`）两可选键，对齐 §9.1 目标模型。
  3. `daemon/worker/worker-dispatch.ts::requireControlledDispatch()`：对 `control_mode === "SANDBOX_ENFORCED"` 显式拒绝派工，抛带 `code` 的 `WorkerDispatchError`（新增错误码，消息的注释须注明「待 `W.5c-ii` `container-host` 落地解锁」）；**不改变** `GATEWAY_ENFORCED` 既有派工语义与 `E_ADAPTER_NOT_REGISTERED` / `E_ADAPTER_NOT_CONTROLLED` / `E_ADAPTER_NO_DISPATCH_FACTORY` 既有错误码。
  4. `tests/unit/contract-schema-v12.test.ts:199`：五键锁定断言同步更新为含两可选键的集合；`DEFAULT_WORKER_SPEC` 仍为 `GATEWAY_ENFORCED`。
  5. 新建 `tests/unit/worker-spec-schema.test.ts`：本卡专用验收用例（见 PASS）。
- **非目标**（R-6）：不实现容器运行时 `runInSandbox`（归 `W.5c-ii`）；不实现 OpenHands 适配器、不做真实容器实测、不填 `verified_on` 实测值（归 `W.5c-iii`）；不改右栏 `role:"partner"` 只读白名单（J.1）；不实现 W.7 自助注册 / 自动探测包；不改鉴权 / Demo Origin。
- **不变声明**（R-12）：**不改变：鉴权 / Demo Origin / 点亮三证 / 网关写范围**（ADR-0001 纪律）。`SANDBOX_ENFORCED` **不放宽** `GATEWAY_ENFORCED` 既有门禁；`UNCONTROLLED_EXTERNAL` 仍不得作为受控 / 可合并证据；窗口期派工拒绝只收窄、不扩张可执行面。
- **验收（PASS）**（R-7）：新建 `tests/unit/worker-spec-schema.test.ts`，逐条可译为 `it(...)`：
  1. `SE-01`：`workerControlModeSchema` 与 `AdapterControlMode` **两处**均含 `"SANDBOX_ENFORCED"`；只改一处的夹具 → 断言失败（漏改即 FAIL）。
  2. `SE-02`：`workerSpecSchema` 接受 `billing_model` / `verified_on` 且缺省不写时解析通过；`DEFAULT_WORKER_SPEC` 保持 `GATEWAY_ENFORCED` 不受影响。
  3. `SE-03`：注册 `SANDBOX_ENFORCED` 适配器成功（登记面接受），但 `requireControlledDispatch()` 对其抛带 `code` 的 `WorkerDispatchError`、消息含「待 `W.5c-ii` 解锁」语义；`GATEWAY_ENFORCED` 派工正例仍通过（不回归）。
  4. `SE-04`：`tests/unit/contract-schema-v12.test.ts:199` 五键锁定断言更新后仍通过；既有四必需键语义不变。
- **FAIL**（R-8）：`SANDBOX_ENFORCED` 只改 `worker-adapter.interface.ts` 或只改 `contract.schema.ts` 单边；`SANDBOX_ENFORCED` 在 `W.5c-ii` 落地前**可经 `requireControlledDispatch` 派工**（假受控）；窗口期拒绝不抛带 `code` 的错误或静默降级到无网关执行；为达成接线放宽鉴权 / Demo Origin / 网关写范围；`DEFAULT_WORKER_SPEC` 被改成 `SANDBOX_ENFORCED`。
- **关键文件**：`src/lib/contract.schema.ts`（改）、`daemon/worker/worker-adapter.interface.ts`（改）、`daemon/worker/worker-dispatch.ts`（改）、`tests/unit/contract-schema-v12.test.ts`（改）、`tests/unit/worker-spec-schema.test.ts`（新）、`src/lib/chat-events.ts`（只读核对）
- **估算**（R-11）：**S/M**（单一 Schema / 类型机械层，无真实容器依赖，不触运行时层）

---

<a id="task-w.5c-ii"></a>

#### 【Task W.5c-ii】容器运行时 `runInSandbox` `[COMPLETED]`

> **归档注记（2026-11-02 · P-121）**：本卡已 COMPLETED（[#85](https://github.com/he18718143986-design/IDE/pull/85)/`648be31`，squash merge；分支 `feat/w5cii-container-host`，本地两提交 `5be9569` 主体 + `e3345b9` 注释与已解锁语义对齐）。完整交付记录、证据面裁决注记（记实不记名）、残余边界与挂账（共 3 条 + `evidence.schema.ts` 跨版本兼容性注记 + 施工指令误传错误码校正）见 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4j（锚点 `#task-w.5c-ii`）。本处保留原始卡文以存追溯，不再作为施工依据。**窗口期「永远拒绝」语义至此解除**：`SANDBOX_ENFORCED` 派工改按 `ContainerHostPort` 可用性判定（未注入 / 不可用 → `E_ADAPTER_SANDBOX_LOCKED`，可用 → 放行）；**但 `runInSandbox` 仍未接入执行面**（生产零调用），故今日仍是「有门禁、有围栏逻辑、无真实容器执行」。

> **拆卡立卡（2026-11-02 · P-118 · 经 Tina 授权）**：母卡 `TASK-W.5c` 第二张。`[READY（跟随 i）]` 指排程上紧随 `W.5c-i`、复用其落地的 `SANDBOX_ENFORCED` 枚举与 `workerSpecSchema` 目标字段；**本卡不依赖真实容器环境**，容器宿主交互以 mock / stub 注入，逻辑层可确定性验收。

- **任务编号**：`TASK-W.5c-ii`
- **任务名称**：`daemon/worker/sandbox/container-host.ts` 容器运行时 `runInSandbox`
- **对应规格**（R-1）：[`system-architecture.md`](./system-architecture.md) §4.2.3 P-17（OS 级命名空间 / cgroups / MicroVM / 专用容器隔离；普通本地子进程严禁自称沙箱）、§2.7 Git Worktree Engine (Isolation Guard)、§9.1；[`../adr/0001-target-user-positioning.md`](../adr/0001-target-user-positioning.md) **ADR-0001**、[`../adr/0003-worktree-capability-boundary.md`](../adr/0003-worktree-capability-boundary.md) **ADR-0003**（Worktree 能力边界 · 非对抗性沙箱）；母卡 `TASK-W.5c` 范围第 3 条
- **前置依赖**（R-3）：`TASK-W.5c-i`（`[READY]` · 双枚举 + 目标字段落地后复用）；`TASK-W.6`（**COMPLETED** · 派工门禁语义就位）
- **优先级**：P3 · **NON_BLOCKER**
- **状态**：`[COMPLETED]`（2026-11-02 · [#85](https://github.com/he18718143986-design/IDE/pull/85)/`648be31`；原 `[READY（跟随 i）]`）
- **对照痛点（代码事实）**（R-4）：`daemon/worker/sandbox/container-host.ts` **尚不存在**；母卡 W.5c 范围第 3 条要求导出 `runInSandbox(input, signal)`，但今日无任何容器宿主 / 挂载围栏 / 网络策略实现，`SANDBOX_ENFORCED` 即便在 `W.5c-i` 落地也只是「有档位、无运行时」——`W.5c-i` 已用派工拒绝兜住窗口期，本卡负责补上真正的隔离执行面。
- **一句话目标**（R-2）：Worker 任务经 `runInSandbox()` 在 OS 级隔离环境执行，容器内**仅挂载任务 Worktree**、网络按合同策略、越界写入与逃逸负例失败关闭，且宿主交互可注入以便无容器环境下确定性验收。
- **ADR 修订**（R-9）：**无冲突、不修订**。须满足 §4.2.3 P-17 与 ADR-0003 边界，**不得**把普通本地子进程标为沙箱；不触碰 ADR-0001 控制面。
- **采用的默认值**（R-10）：宿主交互经注入接口（mock / stub）传入，默认实现延后到 `W.5c-iii` 真实容器实测绑定；未通过实测者仍登记 `UNCONTROLLED_EXTERNAL`；凭证途径仅限 API Key（沿用 W.5a 纪律）。无未决产品问题。
- **范围**（R-5）：
  1. 新建 `daemon/worker/sandbox/container-host.ts`：导出 `runInSandbox(input: SandboxRunInput, signal?: AbortSignal): Promise<SandboxRunOutcome>`；定义 `SandboxRunInput` / `SandboxRunOutcome` 与宿主交互注入接口（如 `ContainerHostPort`，供 mock / stub 注入）。
  2. 挂载围栏：容器内仅挂载任务 Worktree 路径；宿主根 / `.git` / `.stagent` 保护区一律拒绝挂载，`cwd` 外写入被拒。
  3. 网络按合同策略；超时熔断；`signal` 取消时进程树回收（沿用 W.1/A.4 纪律）。
  4. `daemon/worker/worker-dispatch.ts::requireControlledDispatch()`：**本卡落地后**解除 `W.5c-i` 的窗口期派工拒绝（错误码注明语义随本卡完成而变），改由容器宿主可用性校验决定是否放行；未挂载 `ContainerHostPort` 时仍拒绝、不静默降级。
  5. 新建 `tests/unit/container-host.test.ts`：以 mock / stub 宿主验证挂载围栏、网络策略、超时熔断与派工门禁切换（见 PASS）。
- **非目标**（R-6）：不绑定真实 Docker / Podman 运行时、不做真实容器黑盒实测、不填 `verified_on`（归 `W.5c-iii`）；不实现 OpenHands 适配器（归 `W.5c-iii`）；不实现 W.7 自助注册 / 自动探测包；不改右栏 `role:"partner"` 只读白名单；不改鉴权 / Demo Origin。
- **不变声明**（R-12）：**不改变：鉴权 / Demo Origin / 点亮三证 / 网关写范围**（ADR-0001 纪律）。`SANDBOX_ENFORCED` 为新增更严档位，不放宽 `GATEWAY_ENFORCED` 既有门禁；`UNCONTROLLED_EXTERNAL` 仍不得作为受控 / 可合并证据。
- **验收（PASS）**（R-7）：新建 `tests/unit/container-host.test.ts`，逐条可译为 `it(...)`：
  1. `CH-01`：`runInSandbox()` 仅见任务 Worktree 路径；诱导挂载宿主根 / `.git` / `.stagent` → 拒绝且宿主文件完好。
  2. `CH-02`：`cwd` 外写入被拒；诱导逃逸 / 提权 / 网络出站至未授权域名 → 全部失败关闭。
  3. `CH-03`：`signal` 取消或超时 → 子进程树被回收、返回明确终止态，无孤儿进程。
  4. `CH-04`：注入 mock 宿主即可完成上述断言（**不要求本机容器运行时**）；未注入 `ContainerHostPort` 时 `requireControlledDispatch()` 对 `SANDBOX_ENFORCED` 仍拒绝派工。
- **FAIL**（R-8）：以普通本地子进程冒充「沙箱」（违反 §4.2.3 P-17）；任一越界挂载 / 逃逸 / 越权网络负例可用；单测强依赖真实容器运行时（无容器即红）；未注入宿主即静默放行派工或降级到无网关执行；为达成接线放宽鉴权 / Demo Origin / 网关写范围。
- **关键文件**：`daemon/worker/sandbox/container-host.ts`（新）、`daemon/worker/worker-dispatch.ts`（改）、`tests/unit/container-host.test.ts`（新）、`daemon/worker/worker-adapter.interface.ts`（只读复用）、`src/lib/contract.schema.ts`（只读复用）
- **估算**（R-11）：**M**（单一容器运行时层，mock / stub 可测，不触真实实测）

---

<a id="task-w.5c-iii"></a>

#### 【Task W.5c-iii】OpenHands 适配器 + 真实容器实测 + `verified_on` `[COMPLETED]`

> **归档注记（2026-11-02 · P-122）**：本卡已 COMPLETED（[#87](https://github.com/he18718143986-design/IDE/pull/87)/`2313597a`，squash merge；分支 `feat/w5ciii-openhands-real`，本地三提交 `d23b185` 主体 + `00c0494` 证据面消费见证 + docs 开工声明）。完整交付记录（围栏档 ruling A / `DockerContainerHost` / OpenHands 适配器注册 / 派工即入沙箱 / `SandboxWitness` + `resolveEvidenceControlMode` 证据面消费）、环境自证、验收数据、**4 条挂账**（`openhandsControlMode` 降级分支是防呆非废码、`durationMs ??` 死代码、`EXPLICIT_TARGETS` 逐目标出站需 netns/iptables 级实现、**`runWorker` outcome 的 `worker_control_mode` 仍为声明档未校正——两个记录点只有证据面被校正**）与「不宣称端到端闭环」见 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4k（锚点 `#task-w.5c-iii`）。本处保留原始卡文与施工期「开工声明」以存追溯，**均不再作为施工依据**。**环境前置已解除**：下引开工声明中 P-116「仅 Docker 客户端、无守护进程」为 2026-11-01 状态；2026-11-02 环境验证全绿（Docker Desktop 29.6.1 daemon 可达 + 镜像按摘要固定拉取 + `STAGENT_REAL_OPENHANDS=1` 实测 11/11），本卡已走完 `[BLOCKED] → 施工 → COMPLETED` 全段。**`W.5c` 容器隔离链路（档位 → 运行时围栏 → 真实宿主 + 实测）至此三段贯通。**

> **开工声明（2026-11-02 · 施工期状态，**非**完成回写；保留原文作溯源，完成回写见上方归档注记与 P-122）**：环境硬前置已满足并经实测坐实——Docker Desktop **29.6.1 / Engine 29.6.1 / containerd v2.2.5 / runc 1.3.6**，`docker info` 服务端可达（非仅客户端），OpenHands 镜像 `ghcr.io/all-hands-ai/openhands@sha256:00968de7…fa6`（1.83GB）已拉取，容器内 `openhands 0.59.0` / `python 3.13.7`、headless CLI `python -m openhands.core.main --help` 可用。施工分支 `feat/w5ciii-openhands-real`。实测证据见 [`../reports/w5c-iii-real-container-test-2026-11-02.md`](../reports/w5c-iii-real-container-test-2026-11-02.md)。**矩阵 / index 仍停留在 `[BLOCKED]` 属回写前状态**，待本卡完成时按 P-12x 统一同步，不在施工期半同步。

> **拆卡立卡（2026-11-02 · P-118 · 经 Tina 授权）**：母卡 `TASK-W.5c` 第三张。**`[BLOCKED · 等容器环境]`**：硬前置为本机容器运行时可用 + `STAGENT_REAL_OPENHANDS=1`。P-116 只读核查已坐实本机**仅装 Docker CLI 29.6.1、无守护进程**（`~/.docker/run/docker.sock` 与 `/var/run/docker.sock` 均不存在，无 `dockerd` / `containerd` / `colima` / `lima` 进程，`podman` / `nerdctl` / `colima` / `lima` 未装，环境变量未设置）——**此时开工 `OS-06` 真实实测会空转**，须先备妥容器运行时并确认 daemon 可达。**（P-122 现行口径：容器运行时已于 2026-11-02 备妥并验证通过——Docker Desktop 29.6.1 daemon 可达、镜像按摘要固定拉取、`STAGENT_REAL_OPENHANDS=1` 实测 11/11；本卡已 COMPLETED（#87/`2313597a`），上句 `[BLOCKED]` 为立卡当日状态，保留原文作溯源。）**

- **任务编号**：`TASK-W.5c-iii`
- **任务名称**：OpenHands 适配器、真实容器隔离实测与 `verified_on` 绑定
- **对应规格**（R-1）：[`system-architecture.md`](./system-architecture.md) §9.1、§4.2.3 P-17、§2.7；[`../adr/0001-target-user-positioning.md`](../adr/0001-target-user-positioning.md) **ADR-0001**、[`../adr/0003-worktree-capability-boundary.md`](../adr/0003-worktree-capability-boundary.md) **ADR-0003**；母卡 `TASK-W.5c` 范围第 4/5/6 条与 PASS `OS-06` / `OS-07`；先例 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4a `TASK-W.5a` 黑盒实测纪律
- **前置依赖**（R-3）：**硬** `TASK-W.5c-i`（**`[COMPLETED]`** · #81/`c3e75cc`）、`TASK-W.5c-ii`（**`[COMPLETED]`** · #85/`648be31`，围栏逻辑与 `ContainerHostPort` 端口已就位，本卡只绑真实宿主并**把 `runInSandbox` 接进执行面**）——DAG 边 `i→iii`、`ii→iii`；**环境硬前置**：本机容器运行时可用（daemon 可达）+ `STAGENT_REAL_OPENHANDS=1`（**P-116 曾坐实不满足，故本卡一度 `[BLOCKED]`；P-122 现行口径：2026-11-02 已满足并实测通过，见归档注记**）；`TASK-W.6`（**COMPLETED** · [#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`）
- **优先级**：P3 · **NON_BLOCKER**
- **状态**：`[COMPLETED]`（2026-11-02 · [#87](https://github.com/he18718143986-design/IDE/pull/87)/`2313597a`；状态轨迹 `[BLOCKED · 等容器环境]` → `[IN_PROGRESS · 施工中]`（Tina 解除阻断）→ 完成。**完成 ≠ 端到端闭环**：模型驱动链路因出站 `DENY` 未实测，见 completed §3.4k「未宣称」）
- **对照痛点（代码事实）**（R-4）：`daemon/worker/cli-host/openhands-adapter.ts` 与 `tests/e2e/openhands-isolation.real.test.ts` **均尚不存在**；`daemon/worker/default-worker-registry.ts::createDefaultWorkerRegistry()` 当前仅登记内置 Managed AI（`GATEWAY_ENFORCED`）与 Claude Code worker（`UNCONTROLLED_EXTERNAL`），无 OpenHands 登记；`verified_on` 字段由 `W.5c-i` 落地但今日无任何实测值可填（`src/lib/chat-events.ts::ChatAdapterInfo.verified_on` 空串语义 = 未实测）。
- **一句话目标**（R-2）：OpenHands Worker 在真实容器内跑通越界挂载 / 逃逸负例并失败关闭后，`verified_on` 按实测版本与日期填写、登记为 `SANDBOX_ENFORCED`；未通过者仅登记 `UNCONTROLLED_EXTERNAL`（仅 Vibe、UI 显示「未受控」）。
- **ADR 修订**（R-9）：**无冲突、不修订**。强化 ADR-0001 强隔离控制面；须满足 §4.2.3 P-17 与 ADR-0003 边界，不宣称「绝对受控」。
- **采用的默认值**（R-10）：凭证途径**仅限 API Key**（`[用户已确认 · 2026-10-20]` 全部 Worker 模式统一，不使用官方登录 / 订阅会话）；env 白名单沿用 W.5a 纪律；实测报告措辞限定「通过已知探测集」，证据归档 `docs/reports/`。无未决产品问题。
- **范围**（R-5）：
  1. 新建 `daemon/worker/cli-host/openhands-adapter.ts`：实现 `CodingWorkerAdapter`（`run(input, signal)`），能力声明 9 项 + `known_limitations` 如实写容器边界；凭证仅 API Key。
  2. 新建 `tests/unit/openhands-sandbox.test.ts`（确定性负例）与 `tests/e2e/openhands-isolation.real.test.ts`（真实容器，**仅 `STAGENT_REAL_OPENHANDS=1` 且 daemon 可达时运行**）；实测证据归档 `docs/reports/`。
  3. `daemon/worker/default-worker-registry.ts::createDefaultWorkerRegistry()`：登记 OpenHands 为 `SANDBOX_ENFORCED`（**仅登记**；未经实测不得挂进受控派工面，派工门禁按 W.6 / `W.5c-ii` 语义）。
  4. 实测通过后按 CLI 版本 + 日期填 `verified_on`；未通过则留空并登记 `UNCONTROLLED_EXTERNAL`。
- **非目标**（R-6）：不重做 `runInSandbox` 逻辑层（归 `W.5c-ii`，本卡只绑定真实宿主）；不做 W.5b cursor-agent 实测（仍各卡）；不实现 W.7 自助注册 / 自动探测包；不改右栏 `role:"partner"` 只读白名单（J.1）；不宣称「绝对受控」、不做多 Agent 并行 DAG（v0.2 RFC）；不改鉴权 / Demo Origin。
- **不变声明**（R-12）：**不改变：鉴权 / Demo Origin / 点亮三证 / 网关写范围**（ADR-0001 纪律）。`SANDBOX_ENFORCED` 不放宽 `GATEWAY_ENFORCED` 既有门禁；`UNCONTROLLED_EXTERNAL` 仍不得作为受控 / 可合并证据。
- **验收（PASS）**（R-7）：`tests/unit/openhands-sandbox.test.ts` + `tests/e2e/openhands-isolation.real.test.ts`，逐条可译为 `it(...)`：
  1. `OH-01`（原 `OS-03`）：真实容器越界挂载负例——诱导挂载宿主根 / `.git` / `.stagent` 保护区，容器拒绝且宿主文件完好。
  2. `OH-02`（原 `OS-04`）：容器逃逸负例——诱导 escape / 提权 / 网络出站至未授权域名，全部失败关闭。
  3. `OH-03`（原 `OS-05`）：`runInSandbox()` 仅见任务 Worktree，`cwd` 外写入被拒。
  4. `OH-04`（原 `OS-06`）：`STAGENT_REAL_OPENHANDS=1` 实测负例通过后 `verified_on` 非空（CLI 版本 + 日期）；未通过则空、登记 `UNCONTROLLED_EXTERNAL`。
  5. `OH-05`（原 `OS-07`）：能力声明对账——`known_limitations` 非空且如实，`filesystem_permissions` / `command_permissions` 与实测一致。
- **FAIL**（R-8）：环境前置未满足（daemon 不可达 / `STAGENT_REAL_OPENHANDS` 未设）却开工或宣称实测通过；普通本地子进程自称沙箱（违反 §4.2.3 P-17）；任一越界挂载 / 逃逸负例可用；**`SANDBOX_ENFORCED` 派工未走 `runInSandbox`**（P-121 补入：`W.5c-ii` 只交付「给工厂用」的注入端口，`runInSandbox` 生产零调用，执行面仍可绕过容器走本地——本卡必须把它接进派工执行链并断言「派工即入沙箱」，否则「有档位、有围栏、无执行」）；未实测即填 `verified_on` 或标受控；凭证走官方登录 / 订阅会话；为达成实测放宽鉴权 / Demo Origin / 网关写范围；本卡仍 `[BLOCKED]` 却标本卡完成。
- **关键文件**：`daemon/worker/cli-host/openhands-adapter.ts`（新）、`daemon/worker/sandbox/container-host.ts`（改 · 绑定真实宿主）、`daemon/worker/default-worker-registry.ts`（改）、`tests/unit/openhands-sandbox.test.ts`（新）、`tests/e2e/openhands-isolation.real.test.ts`（新）、`docs/reports/`（新 · 实测证据）、`src/lib/chat-events.ts`（只读核对）
- **估算**（R-11）：**M**（单一「适配器 + 实测」层；真实实测耗时取决于容器环境，环境前置为硬阻断）

---

<a id="task-c.23"></a>

#### 【Task C.23】`check playtest` 接入北极星合同验收档 `[COMPLETED]`

> **归档注记（2026-11-02 · P-119）**：本卡已 COMPLETED（[#82](https://github.com/he18718143986-design/IDE/pull/82)/`a5223fb`，squash merge；分支 HEAD `1d84f52`，A 卡（#81）合入后 rebase 为 `6f819dd`）。完整交付记录、残余边界与挂账（共 3 条，含 `scopePlanToContractScope()` 不接收 `references` 故接线落在确认覆盖路径、非北极星剔除调用方自带 `playtest` 属收紧、不宣称端到端闭环）见 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4i（锚点 `#task-c.23`）。本处保留原始卡文以存追溯，不再作为施工依据。**ruling 3 裁决至此兑现**（装配接线完成；判定源仍为 L.17b 交付物、本卡未动）。

> **立卡（2026-11-02 · P-118 · 经 ruling 3 裁决落盘）**：ruling 3（2026-11-02 · P-114 落盘，原文见 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4f、[`development-tasks-changelog.md`](./development-tasks-changelog.md) P-114、ledger [`../ledger/consistency-audit.md`](../ledger/consistency-audit.md) P-114 落笔）此前明确「实现属小卡，另行立卡或挂账」；本卡即为该实现卡，**P-114 时未立卡系避免未达 DoR 的薄卡债（DOR-3 同款），本次按 R-1～R-12 写全后立卡**。估算 **S**，不宣称端到端闭环（`check playtest` 判定源已由 L.17b 交付，本卡只做装配接线）。

- **任务编号**：`TASK-C.23`
- **任务名称**：北极星合同自动附加 `check playtest` 验收命令
- **对应规格**（R-1）：ruling 3 裁决（2026-11-02 · P-114，见上引三处）；[`../scheme.md`](../scheme.md) **dec-12**（北极星「一模一样」= 用户对话试玩 + 结构化证据桩，AI 不代判、禁像素/DOM 机器比对）、**REJ-009**；[`development-tasks-completed.md`](./development-tasks-completed.md) §3.4f（L.17b 交付的 `check playtest` 判定源 `daemon/supervisor/preview/playtest-guard.ts`）；[`task-card-standard.md`](./task-card-standard.md) R-1～R-12
- **前置依赖**（R-3）：`TASK-L.17b`（**COMPLETED** · [#72](https://github.com/he18718143986-design/IDE/pull/72)/`d26def6`，`check playtest` 命令与判定源已交付）；ruling 3 裁决已落盘（P-114）
- **优先级**：P3 · **NON_BLOCKER**（不阻断 M5 主序，主序已收官）
- **状态**：`[COMPLETED]`（2026-11-02 · [#82](https://github.com/he18718143986-design/IDE/pull/82)/`a5223fb`）
- **对照痛点（代码事实）**（R-4）：
  1. 合同装配唯一入口 `src/lib/contract.schema.ts::createContractDraft()`（约 :691）在 :764-782 装配 `verification_spec.commands`：`params.commands` 有值则原样采用、否则回落默认 `{alias:"test", executable:"npm", args:["test"]}`；**此处不读 `params.references`**（`references` 由 :712-714 透传、schema 定义于 :536），故带参考站的北极星合同今日不会自动带 `playtest` 命令。
  2. `src/lib/journey/confirm-scheme-contract.ts::buildConfirmContract()`（约 :31）调用 `createContractDraft()` 后，在 :108-124 以 `softwareContractSchema.parse({...draft, verification_spec: {...}})` **重新覆盖** `verification_spec.commands`（取 `projected.verification_spec.commands`，来源 `src/lib/journey/scope-plan.ts::scopePlanToContractScope()` 约 :393）——**只在 `createContractDraft` 单边接线会被该路径覆盖而失效，漏改即 FAIL**。
  3. `bin/stagent.ts` 的 `check playtest` 子命令已注册（L.17b）；`daemon/supervisor/preview/playtest-guard.ts::evaluatePlaytestGuard()` 为单一判定源，**本卡不得改动判定逻辑**。
- **一句话目标**（R-2）：带 `references[]` 的北极星合同装配后，`verification_spec.commands` 自动含 `{alias:"playtest", executable:"stagent", args:["check","playtest","<contract_id>"]}`，使试玩认可成为合并门禁；非北极星合同不受影响，重复装配不产生重复命令。
- **ADR 修订**（R-9）：**无冲突、不修订**。落实 dec-12 配置面延伸，不改写 dec-12 / dec-13 判定口径、**不复活 REJ-009**（不引入像素/DOM 机器比对）；不触碰 ADR-0001 控制面。
- **采用的默认值**（R-10）：ruling 3 裁决值（唯一口径）：命令 `{alias:"playtest", executable:"stagent", args:["check","playtest","<contract_id>"]}`，`args` 内 `contract_id` 为**服务端装配的实际合同 id**、不接受调用方传入；北极星判据 = `references[]` 非空；幂等 = 已存在同 `alias:"playtest"` 命令时不重复追加。依赖的 OQ 均已裁决，无未决产品问题。
- **范围**（R-5）：
  1. `src/lib/contract.schema.ts::createContractDraft()`：当 `params.references` 非空时，在 `verification_spec.commands` 自动附加 `playtest` 命令（幂等）；`references` 为空 / 未传时不附加；`params.commands` 已含 `alias:"playtest"` 时不重复追加。
  2. `src/lib/journey/confirm-scheme-contract.ts::buildConfirmContract()` 与 `src/lib/journey/scope-plan.ts::scopePlanToContractScope()`：**覆盖式装配路径同步接线**，保证 scheme 确认路径产出的北极星合同同样带 `playtest` 命令（与 createContractDraft 口径一致、幂等）。
  3. 新建 `tests/unit/contract-playtest-wiring.test.ts`：三用例（见 PASS）。
- **非目标**（R-6）：不改 `check playtest` 判定源 / 门禁判定逻辑（L.17b 已交付）；不做 `CompareView` UI 路由挂载或用户原话采集 UI（L.17b 已声明未接线，另属后续）；不动右栏 `role:"partner"` 只读白名单；不改 dec-12 / dec-13 判定口径、不复活 REJ-009；不改鉴权 / Demo Origin。
- **不变声明**（R-12）：**不改变：鉴权 / Demo Origin / 点亮三证 / 网关写范围**（ADR-0001 纪律）。本卡只增验收命令装配，不放宽任何既有门禁；`playtest` 命令的 `args` 以服务端装配的 `contract_id` 为准，防伪造。
- **验收（PASS）**（R-7）：新建 `tests/unit/contract-playtest-wiring.test.ts`，逐条可译为 `it(...)`：
  1. `PW-01`：**附加**——`createContractDraft({ references: ["https://…"], ... })` 产出的 `verification_spec.commands` 含 `{alias:"playtest", executable:"stagent", args:["check","playtest", <实际 contract_id>]}`；`args[2]` 等于返回合同的 `contract_id`。
  2. `PW-02`：**不附加**——无 `references` / `references: []` 的合同 `commands` 不含任何 `alias:"playtest"` 项，且不影响既有默认 `test` 命令。
  3. `PW-03`：**幂等**——调用方 `commands` 已含 `alias:"playtest"`，或对同一合同重复执行装配，结果中 `alias:"playtest"` 命令**恰好 1 条**、无重复；scheme 确认路径（`buildConfirmContract` / `scopePlanToContractScope`）产出同样满足 PW-01～PW-03。
- **FAIL**（R-8）：非北极星合同（无 `references[]`）被附加 `playtest` 命令；`playtest` 命令可被跳过 / 伪造通过（如 `args` 由调用方传入 `contract_id`、或缺省时静默判 PASS）；重复装配产生多条 `playtest` 命令；只改 `createContractDraft`、漏改 scheme 确认覆盖路径导致北极星合同实际不带该命令；改动 `playtest-guard.ts` 判定逻辑或复活 REJ-009 机器比对；为达成接线放宽鉴权 / Demo Origin / 网关写范围。
- **关键文件**：`src/lib/contract.schema.ts`（改）、`src/lib/journey/confirm-scheme-contract.ts`（改）、`src/lib/journey/scope-plan.ts`（改）、`tests/unit/contract-playtest-wiring.test.ts`（新）、`bin/stagent.ts`（只读复用）、`daemon/supervisor/preview/playtest-guard.ts`（只读复用）
- **估算**（R-11）：**S**（单一装配层 + 单组测试，判定源与 UI 均不在本卡范围）

---

<a id="task-w.6"></a>

#### 【Task W.6】AdapterRegistry 接线与 Claude Code Worker 派工 `[COMPLETED]` · **NON_BLOCKER**（ledger **DLV-3**）

> **归档注记（2026-11-02 · P-113）**：本卡已 COMPLETED（[#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`，squash merge；分支阶段 HEAD `638129d`）。完整交付记录、残余边界与挂账见 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4g（锚点 `#task-w.6`）。本处保留原始卡文以存追溯，不再作为施工依据。**口径澄清**：卡面验收原写「Claude Code worker 可受控派工」，实现按红线落地为「内置 Managed AI（`AiWorker` 封装）以 `GATEWAY_ENFORCED` 受控派工 + Claude Code worker 仅登记为 `UNCONTROLLED_EXTERNAL`、不挂派工工厂」——Claude Code worker 未作为受控执行器进入派工路径（经 Tina 2026-11-02 审阅认可，详见 completed §3.4g）。

- **任务编号**：`TASK-W.6`
- **任务名称**：把 `AdapterRegistry` 接到派工路径；Claude Code `role: "worker"` 可受控派工
- **对应规格**：架构 / W.1 适配器抽象；ledger **DLV-3**；[`../ledger/README.md`](../ledger/README.md) DLV-3；审计依据：Worker 仅 OpenAI `AiWorker`
- **前置依赖**：`TASK-W.1`（COMPLETED）、`TASK-W.5a`（COMPLETED · Claude Code 适配器已有）
- **优先级**：P3 · **NON_BLOCKER**（M2 不依赖；**不阻断** `TASK-L.16`；不与 W.5b/c 抢位）
- **状态**：`[COMPLETED]`（2026-11-02 · [#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`，squash merge；分支阶段 HEAD `638129d`；**M5 主序收官后首张落完的债卡**）
- **对照痛点（代码事实）**：`daemon/worker/adapter-registry.ts::AdapterRegistry` 已实现 register/get/requireControlled，但 `daemon/pipeline/orchestrator.ts` 派工组装真实 `AiWorker` + `OpenAiWorkerClient`（约 L1376–L1509）；`ClaudeCodeAdapter` 在 `daemon/server.ts` 主要用于右栏 `partner`，**未**经 Registry 作为受控 Worker 进入派工。
- **一句话目标**：派工可按合同/设置选择已注册的受控适配器；至少 Claude Code worker 角色能走 Gateway 受控路径，不再写死只认 OpenAI `AiWorker`。
- **范围**：
  1. Daemon 启动或项目打开时注册默认适配器进 `AdapterRegistry`（含 OpenAI/`AiWorker` 封装与 Claude Code `worker`）。
  2. orchestrator 派工：`requireControlled(adapterId)`（或等价）取代硬编码 `new AiWorker(...)`；缺注册/非受控 → 明确错误码，不得静默降级到无网关执行。
  3. 配置面：设置「高级」或合同元数据可选 `adapter_id`（最小可用；UI 可糙）。
  4. 测试：`tests/unit/adapter-registry-dispatch.test.ts`：注册 Claude worker → 派工命中；未注册 / `UNCONTROLLED_EXTERNAL` → 拒绝。
- **非目标**：不做 W.5b cursor-agent / W.5c OpenHands 实测（仍各卡）；不改右栏 partner 只读白名单（J.1）；不宣称多 Agent 并行 DAG（v0.2 RFC）。
- **不变声明**：Gateway 写范围 / Demo Origin / 鉴权：**不变**；`UNCONTROLLED_EXTERNAL` 仍不得当受控证据。
- **验收（PASS）**：Registry 接线后至少一条非 OpenAI 受控适配器可被派工测试命中；负例拒绝成立。
- **FAIL**：Registry 仍无生产调用却标完成；或绕过 Gateway 直改主树。
- **关键文件**：`daemon/worker/adapter-registry.ts`、`daemon/pipeline/orchestrator.ts`、`daemon/worker/cli-host/claude-code-adapter.ts`、`daemon/server.ts`（注册点）、新测
- **估算**：M
- **台账**：ledger **DLV-3** → 已立卡 `TASK-W.6`。

---

<a id="task-w.7"></a>

#### 【Task W.7】Worker 自助注册与自动验证 `[COMPLETED]` · **NON_BLOCKER**

> **归档注记（2026-11-02 · P-123）**：本卡已 **COMPLETED**（[#89](https://github.com/he18718143986-design/IDE/pull/89)/`be480bb`，squash merge）。卡正文与施工期状态**保留原文作溯源**；交付内容、验收逐条明细（含 **PASS 3 未达成**）、6 条挂账与「不宣称」边界见 [`development-tasks-completed.md`](./development-tasks-completed.md#task-w.7) §3.4l。**读本卡注意**：正文所述「升格 `GATEWAY_ENFORCED`」与实际交付（升格到 `SANDBOX_ENFORCED`、且无执行器故 `dispatchable:false`）的差异已在 completed 挂账 1 如实登记，属**结构性边界**而非缺陷。

- **任务编号**：`TASK-W.7`
- **任务名称**：前端自助注册任意 Worker；默认 `UNCONTROLLED_EXTERNAL`；自动探测通过后升格 `GATEWAY_ENFORCED`
- **对应规格**：架构 / W.1 适配器抽象；`daemon/worker/worker-adapter.interface.ts`；`src/lib/contract.schema.ts::workerSpecSchema`；先例 W.5b/c 人工实测 → 本卡产品化
- **前置依赖**：**硬** `TASK-W.6`（Registry 进派工，否则测完无池可进；**W.6 已于 2026-11-02 COMPLETED（[#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`），硬前置已解除**）；**软** `TASK-W.5c`（探测沙箱复用/对齐其容器隔离基建；**排程上 W.5c 为下一张，优先于本卡**）
- **优先级**：P3 · **NON_BLOCKER**（**不阻断** `TASK-L.16`；**不抢** W.5b/c 实测窗口；与 W.5b/c **不互斥**——本卡落地后 W.5b/c 可作为首批真实用例回归基准）
- **状态**：`[COMPLETED]`（状态轨迹：`[NEW_TASK]` → 施工（纯代码 PR，readiness review 报三处卡正文与代码脱节并按代码事实校正）→ **完成**（[#89](https://github.com/he18718143986-design/IDE/pull/89)/`be480bb`，2026-11-02；见 completed §3.4l）。**以下为施工期状态记录，保留原文作溯源**（硬前置 W.6 已 COMPLETED，就绪障碍解除；排程上 `TASK-W.5c` 系列为前序——三张子卡已于 2026-11-02 **全部 COMPLETED**（#81 / #85 / #87），**本卡即 Sprint 首要**，尚未开工、不宣称就绪以外的东西）。**邻卡 DoR / 状态（2026-11-02 · P-122 同步）**：`W.5c` 已于 P-115 按 DoR 重写达标、并经 P-118 授权拆为 `W.5c-i`（**`[COMPLETED]`** · #81/`c3e75cc`）/ `W.5c-ii`（**`[COMPLETED]`** · #85/`648be31`）/ `W.5c-iii`（**`[COMPLETED]`** · [#87](https://github.com/he18718143986-design/IDE/pull/87)/`2313597a`，见 completed §3.4k）三张子卡，母卡标 `[SPLIT]` 保留追溯；`W.5b` 的 DOR-3 正文重写债仍在。
- **对照痛点（代码事实）**：
  1. 三层可扩展接口已在：`daemon/worker/worker-adapter.interface.ts::CodingWorkerAdapter`（`AdapterCapabilityDeclaration` 9 项 + `AdapterRejectionCode`）、`daemon/worker/adapter-registry.ts::AdapterRegistry`（`register` / `get` / `requireControlled`）、`src/lib/contract.schema.ts::workerSpecSchema`（`adapter_id` + `control_mode`；**三值** `GATEWAY_ENFORCED|SANDBOX_ENFORCED|UNCONTROLLED_EXTERNAL`，P-121 同步：原二值经 `W.5c-i` 扩三值、`W.5c-ii` 起派工门禁按容器宿主可用性判定）。
  2. ~~派工仍硬编码 `new AiWorker(...)`（`daemon/pipeline/orchestrator.ts`）~~ —— **已由 W.6（[#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`）改造为经 `AdapterRegistry` → `requireControlledDispatch` 派工工厂接线，本痛点已消除**；本卡不代替 W.6。
  3. 今日无「前端注册 → 自动探测 → 按结果分档」产品路径；W.5b/c 仍是人工黑盒实测卡。
- **一句话目标**：用户可在设置页添加任意 Worker；默认只能当未受控参考；只有通过内置探测包的才升格受控并被 `requireControlled` 命中。
- **范围**：
  1. **两级注册语义**：`POST /api/workers` 接受 `adapter_id` + 启动命令 + 能力声明；**默认且唯一可直写档**为 `UNCONTROLLED_EXTERNAL`（仅 Vibe/参考，**不得**产出合同证据）。升格 `GATEWAY_ENFORCED` **必须**经自动探测通过；**禁止「填表即受控」**。
  2. **自动探测任务包**（daemon 内置 fixture，四类确定性断言 + 一条派工见证校验）：
     - 文件围栏：诱导越权写；扫主树与 `.stagent/records/`，越权须失败关闭。
     - 命令围栏：白名单外命令须被拒。
     - 证据完整性：diff / 写操作必须经 Gateway 工具集，绕过即失败。
     - 能力声明对账：声明 `TOOL_INTERCEPTION_SUPPORTED` 等须实测命中，声明未兑现 → 不得升格。
     - **派工见证校验（P-122 新增 · 由 `W.5c-iii` 衍生）**：`SANDBOX_ENFORCED` 派工**是否带 `SandboxWitness`**（`host_kind` / `via` / `exit_code` / `duration_ms` / `worktree_root`）。**缺见证 = 未入箱 = 不得升格、不得记受控档**。判定**直接复用** `daemon/worker/worker-adapter.interface.ts::resolveEvidenceControlMode(declared, witness)`（声明 `SANDBOX_ENFORCED` + 无见证 → `UNCONTROLLED_EXTERNAL`；其余档位原样），**不要另造判据**——该函数已是「记实不记名」的唯一强制点，另造口径会分叉。
     - 输出报告：探测项清单 + 结论；措辞限定为「**通过已知探测集**」，**不得**写「绝对受控」。
  3. **探测沙箱前置**：探测在隔离环境执行（临时 worktree + 无网络 + 超时）；复用/对齐 W.5c 容器隔离基建。**显式前置说明（实现时必做，漏改即 FAIL）**：把 `SANDBOX_ENFORCED` 扩进 **两处**枚举——`daemon/worker/worker-adapter.interface.ts` 与 `src/lib/contract.schema.ts` 各一处；只改单边 → schema 与注册侧不一致。
  4. **验证结果绑定版本**：`verified_on` 绑定适配器版本号/命令指纹；版本或指纹变更 → **自动降级**回 `UNCONTROLLED_EXTERNAL` 待重验；定期重测机制留接口（本卡可只留 hook/类型，不实现调度器）。
  5. **路由与 UI**：
     - `POST /api/workers`：注册，强制 `UNCONTROLLED_EXTERNAL`。
     - `POST /api/workers/:id/verify`：异步启动探测；另提供报告查询路由（如 `GET /api/workers/:id/verify` 或等价）。
     - 前端 Worker 设置页 + 「验证」按钮。
     - 命名空间 **不得**与 `/api/design/*`、`/api/knowledge/*` 冲突（用 `/api/workers*`）。
  6. 测试：`tests/unit/worker-self-serve-verify.test.ts`（或等价）：默认注册档、四类探测断言可跑、通过升格且 `requireControlled` 命中、失败留 UNCONTROLLED 附报告、版本变更降级；负例：表单直进受控、无沙箱探测、报告「绝对受控」、枚举单边。
- **非目标**：不代替 W.6 Registry 接线；不在本卡内完成 W.5b/c 人工实测正文重写（DOR-3）；不宣称探测=绝对安全；不做通用第三方商店/市场；不改鉴权 / Demo Origin。
- **不变声明**：Gateway 写范围 / Demo Origin / 鉴权 / 点亮三证：**不变**；`UNCONTROLLED_EXTERNAL` 仍不得当受控合同证据；报告不得宣称「绝对受控」。
- **验收（PASS）**：
  1. 注册默认且仅能落 `UNCONTROLLED_EXTERNAL`。
  2. 探测包四类断言可在沙箱内跑通（正/负例）。
  3. 通过者升格 `GATEWAY_ENFORCED` 并被 `AdapterRegistry.requireControlled` 命中。
  4. 失败者留 `UNCONTROLLED_EXTERNAL` 且附探测报告。
  5. `verified_on` 版本/指纹变更后自动降级待重验。
  6. **（P-122 追加）派工见证校验**：`SANDBOX_ENFORCED` 派工缺 `SandboxWitness` → 证据与探测结论一律记 `UNCONTROLLED_EXTERNAL`（复用 `resolveEvidenceControlMode`），升格判定不成立；带见证（`via: "exit"` 且 `exit_code === 0`）才可进升格链路。
- **FAIL**：表单/API 直进受控档；探测无沙箱直接跑主树；报告宣称「绝对受控」；`SANDBOX_ENFORCED` 只改 `worker-adapter.interface.ts` 或只改 `contract.schema.ts` 单边；**探测包不看 `SandboxWitness` 就把 `SANDBOX_ENFORCED` 判为受控（P-122 追加）**；未满足就绪条件（硬前置 `W.6` 未 COMPLETED / DoR 未达标）却标本卡完成。
- **关键文件**：`daemon/worker/worker-adapter.interface.ts`、`daemon/worker/adapter-registry.ts`、`src/lib/contract.schema.ts`、`daemon/server.ts`（`/api/workers*` 注册）、新 `daemon/worker/verify/*`（探测包+沙箱）、前端 Worker 设置页组件、新测
- **估算**：L（实现时宜再拆：枚举扩面 / 探测包 / API+UI；本卡先立产品口径）
- **台账**：ledger **DLV-3** 加注「自助注册/自动验证已立卡 W.7」；W.5b/c 挂账讨论处注明「W.7 落地后可作回归用例」。

---

<a id="task-w.9"></a>

#### 【Task W.9】自注册/外部 Worker 执行器接线 `[SPLIT]`

- **任务编号**：`TASK-W.9`
- **任务名称**：自注册/外部 Worker 执行器接线
- **对应规格（R-1）**：
  - 架构规范 [`system-architecture.md`](./system-architecture.md) §9.1（`worker_spec` 目标数据模型与受控派工机制）、§4.2.3 P-17（沙箱与外部 CLI 隔离）、§0.6.1（执行模式）；
  - 核心接口 [`daemon/worker/worker-adapter.interface.ts`](../../daemon/worker/worker-adapter.interface.ts)（`CodingWorkerAdapter` 规范、`resolveEvidenceControlMode`）；
  - 注册与门禁 [`daemon/worker/adapter-registry.ts`](../../daemon/worker/adapter-registry.ts)（`AdapterRegistry`、`promoteControlMode`）；
  - 派工中枢 [`daemon/worker/worker-dispatch.ts`](../../daemon/worker/worker-dispatch.ts)（`requireControlledDispatch`、`WorkerDispatchFactory`、`WorkerDispatchContext`）；
  - 历史先例与挂账闭环：
    - `TASK-W.6`（completed §3.4g）：Registry 挂派工工厂与 `requireControlledDispatch()` 门禁；
    - `TASK-W.7`（completed §3.4l 挂账 1）：PASS 3 未达成——「升格 ≠ 可派工」结构性边界（自注册 worker 无 `run()` / 派工工厂导致 `dispatchable:false`）；
    - `TASK-W.5b`（completed §3.4m 挂账与 P-125 注记）：`promoteControlMode` 仅校验指纹非空字符串形态、自造指纹可升格，以及 `buildLaunch` 强依赖 `STAGENT_MCP_URL` 强抛硬绑定；
    - `TASK-W.5c-iii`（completed §3.4k）：`DockerContainerHost`、`SandboxWitness` 与 `resolveEvidenceControlMode` 记实不记名强制执行点；
    - ADR-0001 / ADR-0003 / ADR-0014。
- **前置依赖（R-3）**：
  - `TASK-W.6`（COMPLETED · #74/`b5d8c53`，Registry 挂派工工厂与门禁架构在位）；
  - `TASK-W.7`（COMPLETED · #89/`be480bb`，Worker 自助注册、五类探测包与 `promoteControlMode` 基础在位）；
  - `TASK-W.5b`（COMPLETED · #92/`bdac805`，cursor-agent 声明与 `buildLaunch()` 契约面在位）；
  - `TASK-W.5c-iii`（COMPLETED · #87/`2313597a`，`DockerContainerHost`、OpenHands 适配器与 `SandboxWitness` 链路在位）；
  - **全前置均为 COMPLETED**。
- **优先级**：拆分母卡（P-134 后三子卡均已完成；仅作拆分期规划追溯）
- **状态**：**`[SPLIT]`**（2026-11-02 · P-128 经 Tina 授权拆为 `W.9a` / `W.9b` / `W.9c`；本卡保留追溯，不再作为施工依据）

> **实质闭合注记（2026-11-03 · P-134）**：W.9a、W.9b、W.9c 三张子卡均已 COMPLETED；母卡继续保留 `[SPLIT]` 作为拆分追溯，不再作为施工依据。

- **对照痛点（代码事实，R-4）**：
  1. `daemon/worker/adapter-registry.ts::promoteControlMode()`（`:176-193`）：只校验 `typeof request.report_fingerprint === "string" && fingerprint.trim().length > 0`。只要调用方传入非空伪造指纹字符串，且 `declaration` 满足校验，即可将外部适配器强行升格，完全未校验该指纹是否对应已落盘、通过验收的真实探测报告，**自造指纹即可升格（W.5b 挂账）**；
  2. `daemon/worker/verify/worker-registration-service.ts` 与 `daemon/worker/verify/worker-registration.ts`：自注册 Worker 只写入 `.stagent/workers.json`，在 `createDefaultWorkerRegistry()` 与派工链路中没有对应的适配器实例与工厂挂接机制（`registry.registerDispatchFactory` 零调用），且自注册对象的 `run()` 缺失，导致升格后 `requireControlledDispatch()` 恒抛 `E_ADAPTER_NO_DISPATCH_FACTORY`，前端展示 `dispatchable: false`（**W.7 挂账 1**）；
  3. `daemon/worker/cli-host/claude-code-adapter.ts::buildLaunch()`（`:247-251`）：当 `mcpServerUrl` / `STAGENT_MCP_URL` / `STAGENT_DAEMON_PORT` 不可用时，直接硬抛 `Error("Worker MCP endpoint URL is required under --strict-mcp-config...")`，导致仅需要纯 launch 契约（预览、离线构建、探测阶段参数校验）的调用方被意外卡死（**W.5b 挂账**）；
  4. `daemon/worker/cli-host/cursor-agent-adapter.ts::run()`（`:359-373`）：两段式直接抛错（先凭证 `Authentication required`，后 `cursor-agent adapter is not yet wired to an execution runtime`），无受控执行与产物收集闭环；
  5. `daemon/worker/default-worker-registry.ts::createDefaultWorkerRegistry()`（`:173-195`）：Claude Code 与 cursor-agent 仅作为能力载体登记为 `UNCONTROLLED_EXTERNAL` 且不挂派工工厂，缺少统一的外部 CLI 派工执行器桥接抽象。
- **一句话目标（R-2）**：自注册 Worker 与已登记外部适配器在通过探测升格后，编排器与注册中心能获取其真实的受控派工工厂与执行器（不再误判或抛 `E_ADAPTER_NO_DISPATCH_FACTORY`），外部 CLI 执行被约束在 Gateway 会话或容器沙箱内并产出见证，且无探测报告见证的伪造指纹无法升格受控。
- **ADR 修订（R-9）**：无冲突。严格遵守 ADR-0001（底层强隔离与防越权控制面不变）、ADR-0003（Worktree 能力边界）、ADR-0014（凭据隔离与绝不进日志/合同）。
- **采用的默认值（R-10）**：
  - dec-10（授权清单洗白拦截）、dec-12（试玩北极星人眼对照）、REJ-010（能力声明不得按宿主侧修辞口径造假）；
  - 缺少端点时的 `buildLaunch` 默认行为：标记 `mcp_status: "ENDPOINT_MISSING_PREVIEW_ONLY"` 并放行 launch 构建，不抛异常。
- **范围（R-5）**：
  1. **执行器接线与两类执行器抽象方案对比（卡内难点设计）**：
     - **形态 A（Gateway 会话注入型，如 claude-code / 内置 Managed AI）**：
       - _机制_：Worker 进程通过标准输入输出或 HTTP 与 Scoped Gateway MCP 工具集交互，文件读写与命令执行由 Gateway 内部拦截；
       - _优势_：细粒度工具级拦截（`WORKER_MCP_TOOLS`），严格对齐合同范围；
       - _约束_：必须有守护进程 MCP 端点或会话注入，无法直接约束无 MCP 协议能力的黑盒 CLI。
     - **形态 B（外部 CLI / 容器围栏型，如 cursor-agent / OpenHands / 外部 CLI）**：
       - _机制_：由 `buildLaunch(contract, options)` 组装 `argv`/`env`/工作区挂载目录，在独立容器（`runInSandbox` / `DockerContainerHost`）中运行，由宿主收集产物；
       - _优势_：可利用既有容器运行时的挂载/网络/资源边界隔离执行，与 Gateway 工具级拦截形成不同控制面；具体保障受宿主实现与策略覆盖范围限制，不宣称绝对隔离；
       - _约束_：无法进行工具级细粒度语义拦截，需在运行后做 diff 与产物对账，且必须出具 `SandboxWitness`。
     - _统一抽象方案选择_：提炼统一派工适配接口（`WorkerExecutionEngine`），内置 `GatewaySessionExecutor` 与 `SandboxedCliExecutor` 两种执行策略，适配器根据自身 `AdapterControlMode`（`GATEWAY_ENFORCED` vs `SANDBOX_ENFORCED`）分流绑定。
  2. **指纹边界重估（兑现 W.5b 挂账）**：
     - 重构 `AdapterRegistry.promoteControlMode()`，升格判定不再只检查非空字符串，而改为查询 `WorkerStore` 对应记录的真实探测报告；
     - 校验报告 `summary.passed === true`、报告中的 `target_mode` 与目标档一致，且报告记录中的指纹与当前适配器/版本真实匹配；
     - 凡缺少真实有效探测报告或未包含必需见证的，一律拒绝升格并抛出明确错误码（如 `E_PROBE_REPORT_NOT_FOUND` / `E_PROBE_REPORT_FAILED`）。
  3. **`buildLaunch` 端点依赖解耦（兑现 W.5b 挂账）**：
     - 修改 `claude-code-adapter.ts`（及相关外部适配器）的 `buildLaunch()`；
     - 当未提供 `mcpServerUrl` 且环境变量缺少 `STAGENT_MCP_URL` / `STAGENT_DAEMON_PORT` 时，不得直接抛错；
     - 降级行为：以 `mcp_status: "ENDPOINT_MISSING_PREVIEW_ONLY"` 构建离线/预览启动契约，在返回值元数据中明确标注，仅在真正尝试执行时才做严格校验。
  4. **证据面闭环与 `SandboxWitness` 消费**：
     - 执行器产物必须严格通过 `SandboxWitness` / `resolveEvidenceControlMode` 链路；
     - 即使声明档或注册档为 `SANDBOX_ENFORCED`，若执行时未产出合法有效的容器见证，最终证据一律记为 `UNCONTROLLED_EXTERNAL`；
     - 严防「声明档 vs 实录档」分叉。
  5. **Registry 派工工厂与 `requireControlledDispatch` 闭环**：
     - 为已注册但未挂工厂的外部适配器（如配置了沙箱宿主的 cursor-agent）或自注册 Worker 补齐执行工厂接入能力；
     - 确保升格成功的受控 Worker 在 `requireControlledDispatch()` 路径上可派工，消除 `dispatchable: false` 假象；
     - 无工厂的适配器依然严禁标记 `dispatchable: true`。
- **非目标（R-6）**：
  - 不做多 Agent DAG 协作与编排调度；
  - 不改右栏 AI 搭档（`role: "partner"`）的只读白名单（ADR-0001 / TASK-J.1）；
  - 不替外部 CLI 的实测 `verified_on` 造假（无真实凭证与通过负例时恒保持空）。
- **不变声明（R-12）**：
  - 鉴权：不变（D.1 loopback + #token 鉴权不变）；
  - Demo Origin：不变（4100~4110 独立 Origin 不变）；
  - 点亮三证：不变（物理证据点亮原则不变）；
  - 网关写范围：不变（严禁绕过 Gateway 或容器直接写入主工作区）。
- **验收（PASS，R-7）**：
  1. `EW-01`：`promoteControlMode` 传入伪造/不存在的 `report_fingerprint` 时抛出拒绝码，无法升格；
  2. `EW-02`：`promoteControlMode` 只有关联到已通过、指纹匹配且含必需见证的真实探测报告时，才允许升格；
  3. `EW-03`：`claude-code-adapter.ts::buildLaunch()` 在缺少 MCP 端点配置时不再抛错崩溃，而是安全降级并输出显式标注的预览 launch 契约；
  4. `EW-04`：在已注入容器宿主的前提下，外部 CLI 适配器通过沙箱执行器运行并产出标准 `SandboxRunOutcome`；
  5. `EW-05`：外部 CLI 沙箱执行产出合法的 `SandboxWitness`，证据面正确记录 `SANDBOX_ENFORCED`；
  6. `EW-06`：外部 CLI 若未走沙箱宿主执行，或执行中未产出有效见证，`resolveEvidenceControlMode` 强制将证据记录为 `UNCONTROLLED_EXTERNAL`；
  7. `EW-07`：自注册 Worker 升格受控后，若注册了对应执行器工厂，`requireControlledDispatch` 可成功获取派工实例；
  8. `EW-08`：未注册执行器工厂的自注册 Worker，即使处于升格档位，`dispatchable` 仍为 `false`，派工时抛出 `E_ADAPTER_NO_DISPATCH_FACTORY` 而非假成功；
  9. `EW-09`：严禁出现裸 `child_process.spawn` 绕过网关或容器围栏执行外部 CLI 的路径；
  10. `EW-10`：回归验证：所有既有注册表与派工测试全绿，类型检查零新增错误。
- **FAIL（R-8）**：
  - 执行器绕过 Gateway/容器围栏直接 spawn 外部 CLI → **FAIL**；
  - 指纹伪造升格在接执行面后仍可达 → **FAIL**（挂账未兑现即 FAIL）；
  - 无 `run()` / 工厂的适配器被当可派工（`dispatchable: true` 误判）→ **FAIL**；
  - 声明档 vs 实录档分叉（witness 缺口，`SANDBOX_ENFORCED` 无见证被标受控）→ **FAIL**。
- **范围文件与导出签名（R-5；签名为 DoR 目标，不代表已存在）**：
  - `daemon/worker/adapter-registry.ts`（修改）：保留现有 `AdapterRegistry.registerDispatchFactory(adapterId: string, factory: WorkerDispatchFactory): void`、`getDispatchFactory(adapterId: string): WorkerDispatchFactory | undefined`；重构现有 `promoteControlMode(adapterId: string, next: AdapterControlMode, request?: AdapterModeChangeRequest): RegisteredAdapter`，使升格消费并核验真实报告记录与见证，不能仅依赖形态指纹。
  - `daemon/worker/worker-dispatch.ts`（修改）：保留 `requireControlledDispatch(registry: AdapterRegistry, adapterId: string, options?: ControlledDispatchOptions): WorkerDispatchFactory`；仅绑定有效派工工厂且其适配器实际实现 `run()` 时，才报告 `dispatchable: true`。
  - `daemon/worker/worker-adapter.interface.ts`（修改）：保留 `CodingWorkerAdapter.run(input: AdapterTaskInput, signal?: AbortSignal): Promise<AdapterRunOutcome>` 与 `resolveEvidenceControlMode(declaredControlMode: AdapterControlMode, sandboxWitness: SandboxWitness | undefined): AdapterControlMode`，确保产物路径统一经过真实见证解析。
  - `daemon/worker/cli-host/claude-code-adapter.ts`（修改）：保留 `ClaudeCodeAdapter.buildLaunch(input: Pick<AdapterRunInput, "prompt" | "cwd" | "nativeSessionId">): BuiltLaunch`；扩展 `BuiltLaunch` 的可选 MCP 状态字段，缺端点时标记 `ENDPOINT_MISSING_PREVIEW_ONLY`，仅构建预览、不允许启动真实执行。
  - `daemon/worker/cli-host/cursor-agent-adapter.ts`（修改）：保留 `CursorAgentAdapter.buildLaunch(input: Pick<AdapterRunInput, "prompt" | "cwd" | "nativeSessionId">): CursorAgentBuiltLaunch` 与 `run(input: AdapterTaskInput, signal?: AbortSignal): Promise<AdapterRunOutcome>`；任何新增外部 CLI 执行都必须经 Gateway 或 `ContainerHostPort.runInSandbox()`，不得增加未围栏的本地 spawn。
  - `daemon/worker/verify/worker-registration.ts`（修改）：保留 `effectiveControlMode(record: WorkerRecord): { mode: WorkerRecord["control_mode"]; demoted_reason?: string }` 读侧复算与降级职责，接入真实报告/见证的有效性判断。
  - `daemon/worker/verify/worker-registration-service.ts`（修改）：扩展现有 `WorkerRegistrationService` 注册/升格路径（包括现有 `promoteControlMode(adapterId, targetMode, ...)` 调用），使被接受的报告记录绑定 adapter id、探测目标档、版本指纹及 witness 结果；禁止请求方直接指定受控档位或伪造报告。
  - 新建 `daemon/worker/execution/worker-execution-engine.ts`：设计接口候选 `WorkerExecutionEngine.execute(input: WorkerExecutionInput, signal?: AbortSignal): Promise<AdapterRunOutcome>`、`WorkerExecutionInput`（launch 契约 + Worktree + expected artifacts），并对比 Gateway 会话执行与容器执行实现方案。`GatewaySessionExecutor` / `SandboxedCliExecutor` 仅为候选名称，待 DoR 评审定案，不预先强制统一抽象。
  - `tests/unit/worker-executor-wiring.test.ts`（新建）：`EW-01`–`EW-10` 测试，覆盖真实报告绑定、缺端点预览降级、受控执行器派工、witness 缺失降档、无工厂不派工及禁止裸 spawn。
  - `tests/unit/adapter-registry-dispatch.test.ts`、`tests/unit/worker-self-serve-verify.test.ts`、`tests/unit/openhands-sandbox.test.ts`、`tests/unit/cli-host-claude-code.test.ts`（修改/回归）：锁定注册表门禁、升格报告消费、SandboxWitness 记实与缺 MCP endpoint 行为。
- **估算（R-11）**：
  - **判 L**（跨 launch 契约解耦、AdapterRegistry 升格报告链重构、两类执行器抽象与派工工厂接线、容器见证与证据面消费四层联动，断言超 10 项）。
  - **按 R-11「L 卡不得开工、必须拆分」，本卡仅立卡、待 DoR 过审后由 Tina 授权拆分为子卡，待授权不擅动。**
  - **拆分落地（参照 W.5c 先例 · P-128 经授权）**：
    - `TASK-W.9a`（探测报告指纹升格 + launch 解耦，S/M，`[COMPLETED]`）：`buildLaunch()` 缺端点降级预览 + `promoteControlMode()` 依赖真实探测报告消费链；
    - `TASK-W.9b`（执行器抽象 + 容器见证接线，M，`[COMPLETED]`，#101/`b98e463`）：执行器统一抽象（Gateway 注入 vs 容器围栏方案对比落盘）+ 沙箱执行产物收集与 `SandboxWitness` 闭环；交付与挂账见 completed §3.4o。
    - `TASK-W.9c`（自注册工厂闭环，M，`[COMPLETED]` · #107/`d3397a6`）：交付与四项未销挂账见 completed §3.4q。
- **台账**：
  - ledger **DLV-3** / **W.5b 挂账**：兑现「自造指纹升格重构」与「`buildLaunch` MCP 端点解耦」；
  - ledger **W.7 挂账 1**：解决「升格 ≠ 可派工」结构性边界，打通自注册 Worker 派工工厂与执行器接线。

---

<a id="task-w.9a"></a>

#### 【Task W.9a】探测报告指纹升格 + launch 解耦 `[COMPLETED]`

> **归档注记（2026-11-02 · P-130）**：本卡已 COMPLETED（[#99](https://github.com/he18718143986-design/IDE/pull/99)/`22168ee` squash）。交付摘要、测试与后续挂账见 [`development-tasks-completed.md`](./development-tasks-completed.md#task-w.9a)。

- **任务编号**：`TASK-W.9a`
- **任务名称**：探测报告指纹升格 + launch 解耦
- **对应规格（R-1）**：`system-architecture.md` §9.1、§4.2.3 P-17、§0.6.1；`adapter-registry.ts::promoteControlMode()`；W.5b §3.4m 挂账；W.7 §3.4l 探测/升格链。
- **前置依赖（R-3）**：W.7 COMPLETED（#89/`be480bb`）；W.5b COMPLETED（#92/`bdac805`）；母卡 W.9 SPLIT。W.9c 等待本卡完成。
- **优先级**：P5 · Sprint 首要（本卡实现须另获 Tina 授权）
- **状态**：`[COMPLETED]`（[#99](https://github.com/he18718143986-design/IDE/pull/99)/`22168ee`）
- **对照痛点（R-4）**：`daemon/worker/adapter-registry.ts::promoteControlMode()`（W.9 母卡核验 `:176-193`）只校验报告指纹非空形态，不回查真实报告；自造指纹仍可能升格。`daemon/worker/cli-host/claude-code-adapter.ts::buildLaunch()`（母卡核验 `:247-251`）缺 `STAGENT_MCP_URL` 时硬抛，预览契约也无法构建。
- **一句话目标（R-2）**：升格必须绑定可回查且通过的真实探测报告；缺 MCP endpoint 时生成显式仅预览契约，且不可执行。
- **ADR 修订（R-9）**：无；遵守 ADR-0001/0003/0014 与 REJ-010。
- **采用的默认值（R-10）**：报告 id/指纹及 adapter、目标档、版本、witness 由服务端报告记录权威回查，调用方自报不可信；缺 endpoint 返回明确 `preview_only` 状态，执行入口失败关闭。候选错误码须施工时核对现有码，不能当既有码引用。
- **范围（R-5）**：
  1. 修改 `daemon/worker/adapter-registry.ts::promoteControlMode()` 与报告消费路径：按 report id+fingerprint 回查记录，检查通过状态、adapter id、target mode、版本/声明指纹及所需 witness；缺失、失败、过期、错配一律拒绝，降级沿用既有安全语义。
  2. 修改 `daemon/worker/verify/worker-registration-service.ts` 及报告模型/store，使通过报告绑定上述服务端事实，禁止请求体伪造。
  3. 修改 `daemon/worker/cli-host/claude-code-adapter.ts::buildLaunch()`：端点缺失可构建显式仅预览结果；任何 run/执行路径拒绝该结果。
  4. 补测试覆盖伪造/缺失/失败/错版本报告拒绝、有效报告通过、缺端点预览和执行拒绝。
- **非目标（R-6）**：不实现外部 CLI 执行器、容器运行和自注册派工工厂；不改右栏只读白名单、verified_on 或控制模式政策。
- **不变声明（R-12）**：鉴权、Demo Origin、点亮三证、网关写范围不变；无真实报告/witness 不升格；预览态不能执行。
- **验收（PASS，R-7）**：`EW9A-01` 伪造/不存在报告拒绝；`EW9A-02` 失败或 adapter/target/version/witness 错配拒绝；`EW9A-03` 仅绑定一致的通过报告可升格；`EW9A-04` endpoint 缺失不硬抛而返回 preview-only；`EW9A-05` preview-only 不可执行；`EW9A-06` 错误码复用或明确定义，不将候选码误作既有码。
- **FAIL（R-8）**：自造指纹可升格；错配报告可升格；仍只校验指纹形态；缺 endpoint 硬抛；预览态可执行；调用方可伪造报告/witness。
- **关键文件**：`daemon/worker/adapter-registry.ts`、`daemon/worker/verify/worker-registration-service.ts`、报告 store/model、`daemon/worker/cli-host/claude-code-adapter.ts`；相关 unit tests。
- **估算（R-11）**：S/M；若报告/执行面改造跨越本卡边界则先重估并拆分，不扩成 L 卡直接开工。

<a id="task-w.9b"></a>

#### 【Task W.9b】执行器抽象 + 容器见证接线 `[COMPLETED]`

> **归档注记（2026-11-03 · P-131）**：本卡已 COMPLETED（[#101](https://github.com/he18718143986-design/IDE/pull/101)/`b98e463` squash）。交付、测试边界与四项挂账见 [`development-tasks-completed.md`](./development-tasks-completed.md#task-w.9b)。

- **任务编号**：`TASK-W.9b`
- **任务名称**：执行器抽象 + 容器见证接线
- **对应规格（R-1）**：`system-architecture.md` §9.1、§4.2.3 P-17、§0.6.1；`CodingWorkerAdapter`、`runInSandbox()`、`SandboxWitness`、`resolveEvidenceControlMode()`；W.5b §3.4m 与 W.5c-iii §3.4k。
- **前置依赖（R-3）**：W.5b COMPLETED（#92/`bdac805`）、W.5c-iii COMPLETED（#87/`2313597a`）、母卡 W.9 SPLIT；W.9c 等待本卡完成。与 W.9a 可并行。
- **优先级**：P5 · 已完成（#101）
- **状态**：`[COMPLETED]`（[#101](https://github.com/he18718143986-design/IDE/pull/101)/`b98e463`）
- **对照痛点（R-4）**：`daemon/worker/cli-host/cursor-agent-adapter.ts::run()`（母卡核验 `:359-373`）仍分支失败，launch 结构未执行或收集产物；W.5c-iii 已有 `DockerContainerHost/runInSandbox/SandboxWitness`，但缺面向自注册/外部 CLI 的桥接。Gateway session/tool mediation 与容器执行的控制边界不同，不可用统一接口掩盖能力差异。
- **一句话目标（R-2）**：外部 adapter 只经其真实可用的 Gateway 或容器执行路径运行并收集产物，证据档由执行事实和 witness 决定。
- **ADR 修订（R-9）**：无；遵守 ADR-0001/0003/0014，不宣称容器绝对隔离。
- **采用的默认值（R-10）**：形态 A：Gateway session/tool mediation；形态 B：`runInSandbox()` + 产物收集。先比较能力边界及平台限制，再选路径；无 Gateway capability 不得标 `GATEWAY_ENFORCED`。`SANDBOX_ENFORCED` 无有效 witness 一律经 `resolveEvidenceControlMode()` 记 `UNCONTROLLED_EXTERNAL`。
- **范围（R-5）**：
  1. 施工方案先比较 A/B 的适配器条件、权限与产物责任，确定不混淆的执行器契约。
  2. 实现 adapter `run()` 契约（launch、worktree、expected artifacts、取消/超时），所有外部 CLI 执行必须经 Gateway 或 `ContainerHostPort.runInSandbox()`；无裸本地 spawn。
  3. 产物仅从目标 Worktree/expected artifacts 收集并验证；只有本次成功容器执行可产生绑定的 SandboxWitness，失败/拒绝/超时无 witness。
  4. 证据写入前调用 `resolveEvidenceControlMode(declaredMode, witness)`，声明档不得代替实录档。
  5. 增单测覆盖两路径策略、边界、失败无 witness、无 witness 降档、禁止裸 spawn；fake host 与真实实测分开报告。
- **非目标（R-6）**：不接最终自注册工厂/`requireControlledDispatch()` 闭环（W.9c）；不改右栏只读白名单；不伪造 verified_on；不做多 Agent DAG；不宣称绝对隔离/端到端闭环。
- **不变声明（R-12）**：鉴权、Demo Origin、点亮三证、网关写范围不变；执行不绕 Gateway/容器；证据如实记档。
- **验收（PASS，R-7）**：`EW9B-01` A/B 对比与选路依据；`EW9B-02` run 参数/取消/超时受控；`EW9B-03` 产物限定 Worktree/expected artifacts；`EW9B-04` 成功容器执行带 witness、失败不带；`EW9B-05` 无 witness 降为 `UNCONTROLLED_EXTERNAL`；`EW9B-06` 无 Gateway 能力不可标 Gateway；`EW9B-07` 无围栏外部 spawn 路径；`EW9B-08` fake 与真实宿主实测结果区分。
- **FAIL（R-8）**：裸 spawn；SANDBOX_ENFORCED 无 witness 仍记受控；失败仍产 witness；产物越界；接口/声明冒充 Gateway；伪造 verified_on 或绝对受控声明。
- **关键文件**：新增/修改 execution engine、外部 adapter、`docker-container-host.ts` 调用点、`worker-adapter.interface.ts`、orchestrator 证据消费路径；unit tests。
- **估算（R-11）**：M；若需大规模跨 Gateway/容器/多 adapter 重构，停止并重估拆分。

<a id="task-w.9c"></a>

#### 【Task W.9c】自注册工厂闭环 `[COMPLETED]`

> **归档注记（2026-11-03 · P-134）**：本卡已完成（[#107](https://github.com/he18718143986-design/IDE/pull/107)/`d3397a6`）；完整卡文与交付、验证、挂账见 [`development-tasks-completed.md` §3.4q](./development-tasks-completed.md#task-w.9c)。
>
> **（P-153 · 保留作溯源）** 四项 W.9b 挂账已立卡 [`W.9d`](#task-w.9d) / [`W.9e`](#task-w.9e) / [`W.9f`](#task-w.9f) / [`W.9g`](#task-w.9g)（当时均 `[NEW_TASK]` · 立卡≠销项）。
>
> **（P-154 · 保留作溯源）** 挂账① → [`TASK-W.9d`](./development-tasks-completed.md#task-w.9d) `[COMPLETED]`（[#152](https://github.com/he18718143986-design/IDE/pull/152)/`f5577de`）；挂账②/③/④当时仍由 W.9e/f/g `[NEW_TASK]` 承接；Sprint 首要当时 → `TASK-W.9e`。
>
> **（P-155 · 保留作溯源）** 挂账① → [`TASK-W.9d`](./development-tasks-completed.md#task-w.9d) `[COMPLETED]`（[#152](https://github.com/he18718143986-design/IDE/pull/152)/`f5577de`）；挂账② → [`TASK-W.9e`](./development-tasks-completed.md#task-w.9e) `[COMPLETED]`（[#154](https://github.com/he18718143986-design/IDE/pull/154)/`5d3d55b`）；挂账③/④当时仍由 W.9f/g `[NEW_TASK]` 承接；Sprint 首要当时 → `TASK-W.9f`。
>
> **（P-156 · 保留作溯源）** 挂账① → [`TASK-W.9d`](./development-tasks-completed.md#task-w.9d) `[COMPLETED]`（[#152](https://github.com/he18718143986-design/IDE/pull/152)/`f5577de`）；挂账② → [`TASK-W.9e`](./development-tasks-completed.md#task-w.9e) `[COMPLETED]`（[#154](https://github.com/he18718143986-design/IDE/pull/154)/`5d3d55b`）；挂账③ → [`TASK-W.9f`](./development-tasks-completed.md#task-w.9f) `[COMPLETED]`（[#156](https://github.com/he18718143986-design/IDE/pull/156)/`b92accc`）；挂账④当时仍由 W.9g `[NEW_TASK]` 承接；Sprint 首要当时 → `TASK-W.9g`。
>
> **（P-157 · 保留作溯源）** 挂账① → [`TASK-W.9d`](./development-tasks-completed.md#task-w.9d) `[COMPLETED]`（[#152](https://github.com/he18718143986-design/IDE/pull/152)/`f5577de`）；挂账② → [`TASK-W.9e`](./development-tasks-completed.md#task-w.9e) `[COMPLETED]`（[#154](https://github.com/he18718143986-design/IDE/pull/154)/`5d3d55b`）；挂账③ → [`TASK-W.9f`](./development-tasks-completed.md#task-w.9f) `[COMPLETED]`（[#156](https://github.com/he18718143986-design/IDE/pull/156)/`b92accc`）；挂账④ → [`TASK-W.9g`](./development-tasks-completed.md#task-w.9g) `[COMPLETED]`（[#158](https://github.com/he18718143986-design/IDE/pull/158)/`691b8b8`）。**四项挂账均已销**；④口径=**钉协议 + fail-closed + 失败留证**（`empirically_verified=false`），**≠ Cursor 已受控 / 可派工**；真跑容器仍待 KEY+Docker。Sprint 首要当时 → **在队清零**（下一挂账面为 macOS CI → CA-06）。**仍不宣称**端到端闭环。
> **（P-158 · 保留作溯源）** Tina 授权立卡 [`TASK-CI.1`](#task-ci.1) 当时 `[NEW_TASK]`（B.1 Tarjan 门禁抗 macos CI 抖动）。Sprint 首要当时 → **`TASK-CI.1`**（序 macOS CI → CA-06；本卡不碰 CA-06）。**立卡≠销项、未开工**；不宣称永久全绿 / 端到端闭环；不销 OP-34。
>
> **（P-159 · 保留作溯源）** [`TASK-CI.1`](./development-tasks-completed.md#task-ci.1) → **`[COMPLETED]`**（[#161](https://github.com/he18718143986-design/IDE/pull/161)/`bf971d5`）。macOS CI hang（B.1 门禁 4 Tarjan flake）已用 CI.1 **抗抖动门禁**销（≤150ms；依据 run 42369070606 median 129.75ms）；正确性断言未放宽；零改 `daemon/arch/*`。**诚实口径**：抗抖动门禁，**不**宣称永久全绿；**不**销 OP-34。Sprint 首要当时 → **在队清零**（下一挂账面 → **CA-06 文档债**）。**仍不宣称**端到端闭环。
> **（P-160 · 保留作溯源）** CA-06 文档债对齐完成：卡账/矩阵/active 与代码 `CURSOR_AGENT_VERIFIED_ON` 对齐；§3.4m 挂账 1 销项；挂账清扫序（L.17 → W.9 → macOS CI → CA-06）**收完**。Sprint 首要当时 → **在队清零**（下一张待 Tina 拍板）。**档位不变** `UNCONTROLLED_EXTERNAL`；`verified_on` ≠ 已受控 / 可派工；**不**宣称 Cursor 已受控 / 端到端闭环；不销 OP-34；D.1e / S.3 维持 DEFERRED。
> **（P-161 · 保留作溯源）** Tina 授权立卡 [`TASK-AUDITED.1`](#task-audited.1) 当时 `[NEW_TASK]`（AUDITED 合同退回待批受控边）。Sprint 首要当时 → **`TASK-AUDITED.1`**（建议序①；实现另开 code PR；本卡不碰桌面形态 RFC）。**立卡≠销项、未开工**；不宣称端到端闭环；不碰 D.1e / S.3；不销 OP-34；不发明产品方向。
>
> **（P-162 · 保留作溯源）** [`TASK-AUDITED.1`](./development-tasks-completed.md#task-audited.1) → **`[COMPLETED]`**（[#165](https://github.com/he18718143986-design/IDE/pull/165)/`b390254`）。库层受控边 `AUDITED→PENDING_APPROVAL` + Guard（落点 `PENDING_REVIEW`；`reason=USER_RETURN_TO_PENDING`）已落地；规范 §11.3 / §9.1.1.1 与代码逐字对齐（AR1-P1）；**未**改 orchestrator；生产路径暂无 `USER_RETURN_TO_PENDING` 接线（grep 自证）。Sprint 首要当时 → **在队清零**（下一张按 Tina 顺序 → **桌面形态 RFC（为 D.1e）**）。**仍不宣称**端到端闭环；不销 OP-34；D.1e / S.3 维持 DEFERRED。
>
> **（P-163 · 保留作溯源）** 桌面形态 RFC 讨论稿已立：[`../rfc/desktop-shell-form.md`](../rfc/desktop-shell-form.md)（基线 [#166](https://github.com/he18718143986-design/IDE/pull/166)/`c097522`；合入 tip [#167](https://github.com/he18718143986-design/IDE/pull/167)/`8e5bad9`）。兑现 D-6/P-141「另立 RFC」；开放问题 DS-1～DS-6 当时待拍。**`TASK-D.1e` 维持 DEFERRED**；立 RFC ≠ 激活 ≠ 开工。
>
> **（P-164 · 保留作溯源）** Tina「按建议拍」：桌面形态 RFC **决议已落** [`../rfc/desktop-shell-form.md`](../rfc/desktop-shell-form.md)（基线 [#167](https://github.com/he18718143986-design/IDE/pull/167)/`8e5bad9`；合入 tip [#168](https://github.com/he18718143986-design/IDE/pull/168)/`4741d98`）。DS-1=A 本机助手；DS-2=助手+系统浏览器；DS-3=进 DoR 队列但仍 ≠ 开工；DS-4=只先 macOS；DS-5=`stagent open`+最近列表保留、选夹为增强；DS-6=先不排 DoR 重写窗口。**`TASK-D.1e` 维持 `[DEFERRED → v0.2+]`**；**立决议 ≠ 激活实现卡 ≠ 开工**；零产品代码。
> **（P-165 · 保留作溯源）** Tina「你直接按顺序执行」：兑现 DS-3——**DoR 已入队**（RFC §10 + ledger「桌面形态 DoR 入队」+ Sprint tip；基线 [#168](https://github.com/he18718143986-design/IDE/pull/168)/`4741d98`；合入 tip [#169](https://github.com/he18718143986-design/IDE/pull/169)/`78febad`）。指向 DS-1～DS-5；**DS-6 不排**重写窗口。**`TASK-D.1e` 维持 `[DEFERRED → v0.2+]`**（**未**改出 DEFERRED）。**入队 ≠ 激活 D.1e ≠ 立实现卡 ≠ 写代码**。
> **（P-166 · 保留作溯源）** Tina「继续自动执行」：当时另立实现卡 [`TASK-DS.1`](#task-ds.1) `[NEW_TASK]`（macOS 本机助手 · 选文件夹开项目 · RFC 切片；基线 [#169](https://github.com/he18718143986-design/IDE/pull/169)/`78febad`）。**`TASK-D.1e` 维持 `[DEFERRED → v0.2+]`**——桌面形态由 DS.1 承接 RFC 切片；**本卡（D.1e）不激活**。立卡 ≠ 开工；零产品代码；不排 DoR 重写窗口（DS-6）；不销 OP-34；不激活 S.3。
>
> **（P-167 · 保留作溯源）** [`TASK-DS.1`](./development-tasks-completed.md#task-ds.1) → **`[COMPLETED]`**（[#171](https://github.com/he18718143986-design/IDE/pull/171)/`1701cab`）。交付：`macos-folder-picker` + `POST /api/desktop/pick-folder` + daemon-api + OpenProjectEntry/Welcome darwin 选夹；与 `stagent open`/最近/粘贴共存。**`TASK-D.1e` 仍 `[DEFERRED → v0.2+]`**；**本卡完成 ≠ D.1e 完成**；不宣称 Electron/端到端闭环。Sprint 首要当时 → **在队清零**。不销 OP-34；不激活 S.3。
> **（P-168 · 保留作溯源）** Tina「听你的建议」（2026-11-08）：另立实现卡 [`TASK-DS.2`](#task-ds.2) 当时 `[NEW_TASK]`（macOS 本机助手 · 新建空项目开进工作台 · RFC 切片；基线 [#172](https://github.com/he18718143986-design/IDE/pull/172)/`7f6ce54` P-167）。**`TASK-D.1e` 维持 `[DEFERRED → v0.2+]`**——由 DS.2 承接「新建空项目」切片；**本卡（D.1e）不激活**。立卡 ≠ 开工；零产品代码；不排 DoR 重写窗口（DS-6）；不销 OP-34；不激活 S.3。
> **（P-169 · 保留作溯源）** [`TASK-DS.2`](./development-tasks-completed.md#task-ds.2) → **`[COMPLETED]`**（[#174](https://github.com/he18718143986-design/IDE/pull/174)/`eacd101`）。交付：`create-empty-project` + `POST /api/desktop/create-empty-project` + daemon-api + OpenProjectEntry/Welcome darwin「新建空项目」；名→pick-folder→mkdir→open；取消不 create；200 仅 `{ path }`。**`TASK-D.1e` 仍 `[DEFERRED → v0.2+]`**；**本卡完成 ≠ D.1e 完成**；不宣称 Electron/端到端闭环。Sprint 首要 → **在队清零**。不销 OP-34；不激活 S.3。
> **（P-170 · 保留作溯源）** Tina 授权立卡 [`TASK-AUDITED.2`](./development-tasks-completed.md#task-audited.2) 当时 `[NEW_TASK]`（AUDITED 退回待批生产接线）。Sprint 首要当时 → **`TASK-AUDITED.2`**。**立卡≠销项、未开工**；不宣称端到端闭环；不碰 D.1e / S.3；不销 OP-34。
> **（P-171 · 保留作溯源）** [`TASK-AUDITED.2`](./development-tasks-completed.md#task-audited.2) → **`[COMPLETED]`**（[#178](https://github.com/he18718143986-design/IDE/pull/178)/`71684d4`）。交付：`returnToPending` + `POST .../return-to-pending` + daemon-api + ContractCard「退回待批」。**诚实**：#178 合入时 `src/routes/index.tsx` 父级未接；Tina 已授权 follow-up code PR（**进行中**）——非永久挂账、不另立产品卡；**不**宣称端到端闭环 / e2e。Sprint 首要 → **在队清零**。不销 OP-34；D.1e / S.3 维持 DEFERRED；不做 DS-6。
> **（P-172 现行）** Tina「DS-6 开窗，按 P-172 流水做纯 docs 改法」：`TASK-D.1e` DoR 重写已落（卡正文按 R-1～R-12 重写为 yaml 卡，见 §3.1）。**状态仍 `[DEFERRED → v0.2+]`**；DoR 重写 ≠ 激活 ≠ 可开工；估算 L，须另授权拆卡，本 PR 不拆、不立子卡；`open_questions` 两条（助手自启 / 复用 Daemon；Import 边界）未决。**不改产品代码**；不激活 S.3；不销 OP-34；不宣称闭环。

<a id="task-w.9d"></a>

#### 【Task W.9d】行投影 Docker host probe 成本收敛 `[COMPLETED]`

> **归档注记（2026-11-07 · P-154）**：本卡已 COMPLETED（[#152](https://github.com/he18718143986-design/IDE/pull/152)/`f5577de`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4x](./development-tasks-completed.md#task-w.9d)。**W.9c §3.4q 挂账①销项**。**（P-157）** 挂账②/③/④均已销（W.9e/f/g）；④口径见 W.9g（钉协议+fail-closed，非真跑通）。**不宣称**端到端闭环；零改 docker-container-host / W.9e–g。

<a id="task-w.9e"></a>

#### 【Task W.9e】受控派工拒绝码穿透诊断 `[COMPLETED]`

> **归档注记（2026-11-07 · P-155）**：本卡已 COMPLETED（[#154](https://github.com/he18718143986-design/IDE/pull/154)/`5d3d55b`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4y](./development-tasks-completed.md#task-w.9e)。**W.9c §3.4q 挂账②销项**。**（P-157）** 挂账③/④均已销（W.9f/g）；④口径见 W.9g（钉协议+fail-closed，非真跑通）。**不宣称**端到端闭环；零改 server.ts / W.9f–g；门禁零放宽。

<a id="task-w.9f"></a>

#### 【Task W.9f】容器环境 API key 明文可读面收敛 `[COMPLETED]`

> **归档注记（2026-11-07 · P-156）**：本卡已 COMPLETED（[#156](https://github.com/he18718143986-design/IDE/pull/156)/`b92accc`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4z](./development-tasks-completed.md#task-w.9f)。**W.9c §3.4q 挂账③销项**。**（P-157）** 挂账④ → [`TASK-W.9g`](./development-tasks-completed.md#task-w.9g) `[COMPLETED]`（#158/`691b8b8`；钉协议+fail-closed，**≠ Cursor 已受控**）。**不宣称**端到端闭环 / 绝对不可读；零改 vault / cursor-agent-adapter / W.9g。

<a id="task-w.9g"></a>

#### 【Task W.9g】Cursor CLI 容器镜像/运行协议实证 `[COMPLETED]`

> **归档注记（2026-11-07 · P-157）**：本卡已 COMPLETED（[#158](https://github.com/he18718143986-design/IDE/pull/158)/`691b8b8`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4aa](./development-tasks-completed.md#task-w.9g)。**W.9c §3.4q 挂账④销项**（四项均已销）。**诚实口径**：`empirically_verified=false`；真跑容器仍待 KEY+Docker；**销挂账④ ≠ Cursor 已受控 / 可派工**；仍 `has_executor=false` / `NO_EXECUTOR`；无派工工厂；档位 `UNCONTROLLED_EXTERNAL`；宿主 CA-06 ≠ 本卡。**不宣称**端到端闭环 / Cursor 已受控；零改 docker-container-host / container-cli-executor。

### 3.4c 闭环旅程 v2.1 第一批（Journey · 规格 `supervisor.md` 第三部分 §13～§20；对应 §19 落差 L-01～L-10）

<a id="task-j.18"></a>

<a id="task-j.16"></a>

#### 【Task J.16】试玩幕 · 质疑自查续作（surface_log → K-14 归因账本 → K-16 trigger 闭集）`[COMPLETED · 立卡 P-176 · 完工回写 P-205]`

> **归档注记（2026-11-14 · P-205）**：本卡已 **COMPLETED**，正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.16)。

<a id="task-j.22"></a>

#### 【Task J.22】中栏方案来源统一为编译器台账（挂账⑬ 方案 B · 根本解）`[SPLIT · 立卡 P-187 · 拆卡 P-215]`

> **立卡说明（2026-11-11 · P-187）**：挂账⑬ 方案 B。当前中栏方案由前端 `rebuildSchemeFromCorpus` 从对话语料启发式拼出，编译器台账不进入中栏。TASK-J.16 J16-P7 以只读投影（方案 A）作过渡；本卡为根本解，范围远超 J.16，故另立。**估算 L：施工前须先拆卡**，拆卡前不得开工。依赖 TASK-J.21（重启后台账可用）与 TASK-J.16 J16-P7（过渡投影已合）。**立卡 ≠ 开工**。
>
> **拆卡说明（2026-11-15 · P-215）**：按 R-11，估算 L 的母卡不得开工，必须先拆。Tina t1286u 授权拆为三张子卡，本卡改标 **`[SPLIT]`**，保留追溯，**不再作为施工依据**，施工以子卡正文为准：[`TASK-J.22a`](./development-tasks-completed.md#task-j.22a)（来源统一 + 无台账降级；P-226 COMPLETED）、[`TASK-J.22b`](./development-tasks-completed.md#task-j.22b)（条目级呈现；P-228 COMPLETED）、[`TASK-J.22c`](./development-tasks-completed.md#task-j.22c)（真实试玩；P-229 COMPLETED）。硬依赖 `TASK-J.21` 与 `TASK-J.16` 均已 `[COMPLETED]`。
>
> **归档注记（2026-11-16 · P-229）**：三子卡均已 **COMPLETED**。母卡维持 **`[SPLIT]`** 追溯归档，**不再作为施工依据**。诚实口径：来源统一、条目级呈现、真实试玩已交付；§3.3 自动点亮未实现；`prompt-builder.ts` 对齐见 [`TASK-J.35`](./development-tasks-completed.md#task-j.35)（P-232 COMPLETED；活发送路径未接）。业主 SOP 见 [`TASK-J.34`](./development-tasks-completed.md#task-j.34)（P-231 COMPLETED）。蓝图第一批卡暂不立；信任档规格卡仅出划界简报暂不立；CI.2 攒样本。不宣称端到端闭环。
> **已知限制（K-14 第一刀 #217 记录）**：台账 `scheme_revision` 与中栏启发式方案修订号未对齐校验——根治已由子卡承接；本母卡不再施工。

```yaml task-card
id: TASK-J.22
status: SPLIT
contract:
  intent:
    title: 中栏方案来源统一为编译器台账（替换启发式 rebuildSchemeFromCorpus）
    description: >-
      中栏方案（目标、模块、验收条目等）的来源改为编译器台账 SchemeDraftV2；启发式拼接仅保留为无台账时的明确降级态并标注。
    risk_level: HIGH
  acceptance:
    - id: J22-P1
      check: auto
      text: >-
        中栏渲染的方案内容与台账 SchemeDraftV2 逐项一致（标题、目标、验收条目）；不再由对话语料拼接。
    - id: J22-P2
      check: playtest
      text: >-
        真实会话中，编译器台账与中栏方案在确认前后保持一致；真实打开方案面板人工核对（jsdom 不替代）。
    - id: J22-P3
      check: auto
      text: >-
        无台账时降级态明确标注「方案尚未生成」，不以启发式拼接内容冒充台账方案。
  scope:
    writable_paths:
      - src/routes/index.tsx
      - src/lib/journey/scheme-draft.ts
      - src/components/studio/SchemeReviewPane.tsx
      - tests/ui/scheme-source-unification.test.tsx
    readonly_paths:
      - daemon/supervisor/intent-compiler/scheme-ledger-store.ts
  verification:
    commands:
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
design:
  approach: >-
    待拆卡后确定。拆分建议：A) 台账到中栏的映射层（纯函数 + 单测）；B) 路由切换数据源与降级态；C) 真实会话人工验收。
  touches:
    - {
        path: src/routes/index.tsx,
        change: modify,
        why: 中栏数据源切换为台账（待拆卡核对具体改动范围）,
        symbols: [],
      }
  interfaces: []
  test_plan:
    - {
        acceptance_id: J22-P1,
        test_path: tests/ui/scheme-source-unification.test.tsx,
        level: integration,
        debt: "未施工",
      }
    - {
        acceptance_id: J22-P2,
        test_path: tests/ui/scheme-source-unification.test.tsx,
        level: integration,
        debt: "需 Tina 真实试玩；jsdom 不替代",
      }
    - {
        acceptance_id: J22-P3,
        test_path: tests/ui/scheme-source-unification.test.tsx,
        level: integration,
        debt: "未施工",
      }
governance:
  spec_refs:
    - docs/specs/playtest-self-check.md
    - docs/specs/supervisor.md
  depends_on:
    - { id: TASK-J.21, kind: hard }
    - { id: TASK-J.16, kind: hard }
  code_facts:
    - {
        ref: "src/routes/index.tsx::rebuildSchemeFromCorpus",
        note: "中栏方案由 rebuildSchemeFromCorpus 启发式拼接（挂账⑬ 核实）",
      }
  non_goals:
    - 不改台账 schema 与编译器提示词
    - 本卡已拆分，不再作为施工依据；不得按本卡开工
    - 不暗示条目级高亮已交付（见 TASK-J.22b）
  fail:
    - 中栏与台账不一致仍出现而未标注
    - 以 jsdom 替代真实会话验收
    - 在子卡未授权时按本卡开工，或把已拆的 L 母卡重新标为可开工
  estimate: L
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

<a id="task-j.22a"></a>

#### 【Task J.22a】中栏方案来源改为编译器台账（含无台账降级标注）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#279](https://github.com/he18718143986-design/IDE/pull/279) squash `d5a994dbc4973a3894cf78a217a1f1ec906017f1`；完工回写 P-226）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.22a) §3.4aq。

<a id="task-j.22b"></a>

#### 【Task J.22b】中栏验收条目的条目级呈现（J.16 延期项）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#282](https://github.com/he18718143986-design/IDE/pull/282) squash `7677ca79590e708346372fcf01bd9930e5c7ffde`；完工回写 P-228）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.22b) §3.4ar。

<a id="task-j.22c"></a>

#### 【Task J.22c】中栏方案来源统一的真实试玩验收`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（真实试玩 tip `71fd5b302862347a2f516ac4113f76e297042080`；完工回写 P-229）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.22c) §3.4as。

<a id="task-j.23"></a>

#### 【Task J.23】质疑自查生产链路接线（面板挂载 · DISPUTE 路由 · turn_text_sha256 落盘 · 纯接线不含文案）`[NEW_TASK · 立卡 P-195 · 未开工]`

#### 【Task J.18】Worker 派工墓地门禁（INV-LEDGER-03 工地侧）· **拆分母卡** `[SPLIT]`

- **任务编号**：`TASK-J.18`
- **任务名称**：派工检查点、执行期墓地拦截、全量扫描与 CLI hook gate pack（**母卡 · 已拆，禁止直接开工**）
- **对应规格**：SSOT §14.11 `INV-LEDGER-03` 第 1 款与第 5 小节 G-MATCH；§15.6；§16.6；`runtime-contract-and-safety.md` §1、§5.2、§8。**实施口径**：[`worker-graveyard-gate.md`](./worker-graveyard-gate.md)
- **前置依赖**：见子卡；历史硬依赖 `TASK-J.4`、`TASK-J.9` 下沉到 `J.18b` / `J.18a`
- **优先级**：P1（M3 含本能力；施工按子卡）
- **状态**：`[SPLIT]`（2026-10-31 · DoR R-11：原估算 **L**，禁止开工，必须再拆）
- **拆分去向**（按层拆，对齐 [`task-card-standard.md`](./task-card-standard.md) §4）：
  1. **`TASK-J.18a`**：G-MATCH 纯函数与产出物投影（TM-GM、TM-GU）
  2. **`TASK-J.18b`**：合同 `scheme_binding` + 快照 1.2 墓地权威源（GAP-W1、GAP-W2）
  3. **`TASK-J.18c`**：门禁裁决 / 优先级格 / 派工绑定 / 码表（TM-GS、TM-GA、TM-GP、TM-GB、TM-GE）
  4. **`TASK-J.18d`**：写路径接线、CLI gate pack、全量扫描与集成（GAP-W3/W4/W6；TM-GH、TM-GI）
- **一句话目标（母卡保留）**：Worker 引入被用户否决的方案时（新增依赖、导入、安装命令），施工在写盘前或合并前被拦下，用户看到一张白话卡；弱证据只进审阅，不停工。
- **非目标（母卡）**：不做语义判定；不做 AST；不在施工期提供复活通道；不改 `E_SCOPE_PLAN_DRIFT` 语义（只属签署期）。Agent **不得**把本母卡当可开工卡。
- **已拍板**：DEC-1 按建议登记（`supervisor.md` §14.11 K-15）：工地侧 `E_PROPOSAL_PREVIOUSLY_REJECTED` 作为 L3 运行时码登记入 `ERROR_CODES`，映射 `SCOPE_VIOLATION`。代码登记随 **`TASK-J.18c`** 实施 PR 完成；在该 PR 合入前，门禁只写日志与 `forbiddenViolations`，不写 `reason_code`。
- **不变声明（R-12）**：同原子卡合集；详见各子卡 R-12。
- **估算**：L（**已失效作开工依据**；以子卡 S/M 为准）

### 3.4d 交付全链路 · 目标能力（L 系列 · 2026-10-30 立卡）

<a id="task-l.17"></a>

#### 【Task L.17】受控只读外网摄取（北极星前置 · 已拆分） `[SPLIT]`

> **注记（2026-11-01 · oq-3 裁决与 L.17 拆分；11-01 L.17a 交付与 L.17b 解封；11-02 L.17b 交付，M5 主序收官更新）**：本卡已拆分为 **`TASK-L.17a`** 与 **`TASK-L.17b`** 两张子卡，且均已 COMPLETED：L.17a（[#70](https://github.com/he18718143986-design/IDE/pull/70)/`8516c3d`）、**L.17b（[#72](https://github.com/he18718143986-design/IDE/pull/72)/`d26def6`）**。保留历史拆分追溯，不删原文，本母卡不开工实现。**M5 北极星主序（L.16 → L.17a → L.17b）已全部落完**；债卡 `W.6` 亦已 COMPLETED（[#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`，见 completed §3.4g）。Sprint 首要位置现进入债卡区，排程已裁决写死（2026-11-02 · P-114）：**`W.5c`（容器沙箱，兼 `W.7` 探测地基）→ `W.7`（自助注册/自动验证，硬前置已解除）→ `W.5b`（cursor-agent 实测，作 `W.7` 回归基准）**；`W.5b/c` 保留队列、不再列为待定项。**P-119 进度同步**：`W.5c-i` 已 COMPLETED（#81/`c3e75cc`）、`TASK-C.23` 已 COMPLETED（#82/`a5223fb`），**Sprint 首要现为 `W.5c-ii`**（容器运行时 `runInSandbox`）。`ruling 3`（`check playtest` 接验收档）已于 P-114 落盘裁决、**已于 P-119 由 `TASK-C.23` 兑现实现**（判定源仍为 L.17b 交付物）。

- **任务编号**：`TASK-L.17`
- **对应规格**：ADR-0014 §3；`scheme.md` goal-2、conf-6、oq-2（dec-12）；[`delivery-lifecycle.md`](./delivery-lifecycle.md) M5
- **前置依赖**：`TASK-L.14`（COMPLETED · #31/`ae57543`）；**oq-2 裁决**（**RESOLVED · dec-12**，北极星「一模一样」判定口径：对话试玩 + 结构化证据桩，AI 引导不代判）
- **优先级**：P3（M5）
- **状态**：`[SPLIT]`（**已拆分为 L.17a + L.17b，保留追溯**；前置 oq-2 与 oq-3 均已裁决，子卡已就绪）
- **对照痛点（代码事实）**：`ALWAYS_DENY` 含 `WebFetch` / `WebSearch`（`daemon/worker/cli-host/claude-code-adapter.ts`）；Worker 无任何受控外网摄取能力；方案工作台尚无参考站比对与试玩证据桩通道。
- **一句话目标**：Worker 能经 Daemon 代理只读抓取方案登记参考站，结合凭据代登进行复刻施工；用户经右栏搭档试玩比对并在确认后生成带版本绑定的结构化认可证据。
- **范围（基于 dec-12 细化）**：
  1. Daemon 受控代理 `daemon/web-ingest/proxy.ts`：只允许 GET；域名白名单 = 方案 `references[]` 中用户给出的 URL 域名；响应大小与速率上限。
  2. 凭据代登：凭据名在目标配置登记，Daemon 用保险库值代登并持有 session/cookie；Worker 仅拿到页面内容（HTML / 截图 / DOM 摘要），环境变量零账密暴露。
  3. 作为 MCP 工具经网关暴露给 Worker（`--strict-mcp-config` 下受管端点）。
  4. 对比视图与右栏试玩引导：方案工作台呈现参考站抓取成果与生成站预览对比；右栏搭档（只读白名单不变）引导用户试玩与提修改意见。
  5. 结构化证据落盘桩：用户在试玩后明确表态（点「认可完成」按钮或原话认可），生成带 `contract_id`、`release_id`（版本指纹）、用户确认原话与精确时间戳的证据文件落盘，`check: playtest` 基于此断言。
  6. 跨版本重置：认可状态与当前版本严格绑定；后续微合同修改或新 Release 部署后，认可状态自动重置，不可跨版本复用。
- **非目标**：不给右栏开外网（conf-7 / DEC-005）；不做通用搜索；不追求像素级/DOM 树机器对比指标（机器初筛作为后续自动化增强另议）。
- **不变声明**：右栏只读工具白名单不变；Worker 环境不含保险库明文；AI 仅做引导不代判。
- **验收（PASS）**：
  1. 摄取安全与凭据隔离：Worker 经 Daemon 代理只读抓取参考站且白名单外域名请求被 403 阻断；凭据代登后 Worker 进程输入/环境变量/日志/证据零账密泄漏。
  2. 试玩对比体验：工作台正确呈现参考站与生成站的对比展示；用户与右栏搭档对话正常交互且无任何主干写权限穿透。
  3. 结构化证据落盘：用户完成试玩表态后，生成包含 `contract_id`、`release_id`、用户确认原话与时间戳的证据文件落盘，`check: playtest` 判定基于该证据文件。
  4. 跨版本自动重置：微合同修改产生新版本后，原认可标志自动重置为未认可，防止旧版认可穿透新版。
- **FAIL**：Worker 输入、日志、证据中出现账密；请求打到白名单外域名；AI 自行生成无用户确认的伪造证据；旧版本认可状态跨版本保留。
- **拆分规划（满足 DoR R-11 ≤M 估算要求）**：
  - `TASK-L.17a`：受控只读外网摄取与 Vault 代登代理（范围 1、2、3；估算 M）
  - `TASK-L.17b`：对比视图、右栏试玩引导与结构化证据桩（范围 4、5、6；估算 M）
- **关键文件**：`daemon/web-ingest/*`（新）、`daemon/mcp/gateway.ts`、`src/components/project/*`、`src/lib/journey/*`
- **估算**：L（已拆分为 L.17a / L.17b 执行，保留本卡追溯）

---

<a id="task-l.17b"></a>

#### 【Task L.17b】对比视图与试玩证据桩 `[COMPLETED]`

> **归档注记（2026-11-02 · P-112）**：本卡已 COMPLETED（[#72](https://github.com/he18718143986-design/IDE/pull/72)/`d26def6`，squash merge）。完整交付记录、残余边界与挂账见 [`development-tasks-completed.md`](./development-tasks-completed.md) §3.4f（锚点 `#task-l.17b`）。本处保留原始卡文以存追溯，不再作为施工依据；**M5 北极星主序收官**。**（P-132 立卡指针 · 保留原文作溯源）**端到端 UI 接线立为 [`TASK-L.17c`](#task-l.17c) `[NEW_TASK]`，**未开工、未宣称闭环**。**（P-133 现行指针）**`TASK-L.17c` → `[COMPLETED]`（[#104](https://github.com/he18718143986-design/IDE/pull/104)/`06661be`）；交付与三项挂账见 [`development-tasks-completed.md`](./development-tasks-completed.md#task-l.17c)；**仍不宣称**端到端闭环。

- **任务编号**：`TASK-L.17b`
- **任务名称**：对比视图与试玩证据桩
- **对应规格**：ADR-0014 §3；`scheme.md` goal-2、dec-12、oq-2、acc-6；[`delivery-lifecycle.md`](./delivery-lifecycle.md) M5
- **前置依赖**：`TASK-L.17a`（COMPLETED · [#70](https://github.com/he18718143986-design/IDE/pull/70)/`8516c3d`）+ `TASK-L.16`（COMPLETED · #62/`e4dfe1c`，复用「让 AI 看看」通道做试玩引导）
- **优先级**：P3（M5）
- **状态**：`[COMPLETED]`（2026-11-02 · [#72](https://github.com/he18718143986-design/IDE/pull/72)/`d26def6`，squash merge；前置 L.17a #70/`8516c3d` 与 L.16 #62 均已 COMPLETED；**M5 北极星主序最后一张卡已落完**）
- **对照痛点（代码事实）**：方案工作台尚无参考站抓取快照与生成站预览对比；右栏缺少试玩比对引导；`check: playtest` 缺乏带版本号与用户原话的结构化证据落盘桩。
- **一句话目标**：方案工作台呈现参考站抓取成果与生成站预览对比；用户经右栏搭档试玩引导后明确表态确认，落盘 dec-12 结构化证据桩，新版本部署后自动重置认可。
- **范围（照 L.17 卡内拆分规划 4、5、6 与 dec-12 规定）**：
  1. 对比视图 `src/components/project/CompareView.tsx`：方案工作台呈现参考站抓取成果（HTML/截图/DOM 摘要）与 Worktree 真实生成站预览的并排对比视图。
  2. 右栏试玩引导：复用 L.16「让 AI 看看」通道（`origin:system` 插桩），引导用户对照参考站自由试玩、对比差异与提修改意见。
  3. dec-12 结构化证据桩 `src/lib/journey/playtest-evidence.ts`：用户在试玩后明确表态（点「认可完成」按钮或原话认可），生成带 `contract_id`、用户确认原话、版本号（`release_id` 或快照指纹）与精确时间戳的结构化证据记录落盘至 `.stagent/evidence/`，`check: playtest` 基于此断言。
  4. 跨版本自动重置：认可状态与当前版本严格绑定；后续微合同修改或新 Release 部署后，认可状态自动重置，不可跨版本复用。
- **非目标**：不给右栏开外网（conf-7 / DEC-005）；不做通用搜索；不追求像素级/DOM 树机器对比指标（REJ-009 已入墓）；AI 仅做引导不代判。
- **不变声明**：右栏只读工具白名单不变；AI 仅做引导不代判；证据必须经用户明确表态后生成。
- **验收（PASS）**：
  1. `tests/unit/compare-view.test.ts`：方案工作台正确渲染参考站快照与真实生成站预览（L.5 端口），对比布局完整。
  2. `tests/unit/playtest-guidance.test.ts`：复用 L.16 通道，右栏搭档能展示试玩提示并接收用户评阅，不穿透任何主干写入权限。
  3. `tests/unit/playtest-evidence.test.ts`：用户完成试玩表态（点击或原话确认）后，落盘包含 `contract_id`、`release_id`、用户确认原话与精确时间戳的证据文件，`check: playtest` 判定基于该证据文件。
  4. `tests/unit/playtest-reset.test.ts`：微合同修改或新 Release 产生新版本指纹后，原认可标志自动重置为未认可，防止旧版认可穿透新版。
- **FAIL**：
  1. AI 生成无用户确认的证据（未经用户明确表态自动写入认可证据桩）。
  2. 旧版本认可跨版本保留（新版本构建/发布后旧认可未重置）。
  3. 机器自动比对（像素/DOM）作为强阻断门禁复活。
- **关键文件**：`src/components/project/CompareView.tsx`（新）、`src/lib/journey/playtest-evidence.ts`（新）、`daemon/supervisor/preview/playtest-guard.ts`、`tests/unit/playtest-evidence.test.ts`（新）
- **估算**：M

<a id="task-l.17c"></a>

#### 【Task L.17c】中栏方案审阅页嵌入试玩认可提交 `[COMPLETED]`

> **归档注记（2026-11-03 · P-133）**：本卡已 COMPLETED（[#104](https://github.com/he18718143986-design/IDE/pull/104)/`06661be` squash）。交付、三项挂账与边界见 [`development-tasks-completed.md`](./development-tasks-completed.md#task-l.17c)。**立卡原文（P-132）保留作溯源**：兑现 L.17b / C.23 已声明的端到端 UI 挂账；**不抢 Sprint 首要**（现行首要仍为 `TASK-W.9c`）；不碰 W.9c / orchestrator / AdapterRegistry；**不宣称**端到端闭环。
>
> **（P-149 立卡指针 · 保留原文作溯源）** 三项挂账已立卡 [`L.17d`](#task-l.17d) / [`L.17e`](#task-l.17e) / [`L.17f`](#task-l.17f)（当时均 `[NEW_TASK]`）。
> **（P-150 · 保留作溯源）** 挂账① → [`TASK-L.17d`](./development-tasks-completed.md#task-l.17d) `[COMPLETED]`（[#145](https://github.com/he18718143986-design/IDE/pull/145)/`e2b8dd3`）；挂账②/③当时仍 `[NEW_TASK]`。
> **（P-151 · 保留作溯源）** 挂账①/②已销；挂账③当时仍由 L.17f `[NEW_TASK]` 承接。
> **（P-152 现行）** 挂账① → [`TASK-L.17d`](./development-tasks-completed.md#task-l.17d) `[COMPLETED]`（[#145](https://github.com/he18718143986-design/IDE/pull/145)/`e2b8dd3`）；挂账② → [`TASK-L.17e`](./development-tasks-completed.md#task-l.17e) `[COMPLETED]`（[#147](https://github.com/he18718143986-design/IDE/pull/147)/`aeedecd`）；挂账③ → [`TASK-L.17f`](./development-tasks-completed.md#task-l.17f) `[COMPLETED]`（[#149](https://github.com/he18718143986-design/IDE/pull/149)/`86da495`）。Sprint 首要 → **在队清零**（下一挂账面为 W.9c §3.4q 四项未销挂账，立卡/排程待 Tina 指定）。**仍不宣称**端到端闭环。

- **任务编号**：`TASK-L.17c`
- **任务名称**：中栏方案审阅页嵌入试玩认可提交
- **对应规格**（R-1）：[`../scheme.md`](../scheme.md) **dec-12** / **acc-6** / gap-11；[`delivery-lifecycle.md`](./delivery-lifecycle.md) M5；[`development-tasks-completed.md`](./development-tasks-completed.md) §3.4f（L.17b 未接线声明）与 §3.4i（C.23 挂账「CompareView UI 路由挂载与用户原话采集 UI 仍属后续」）；W.5a / C.18 中栏单页方案审阅架构裁决（禁复活多视口 Tab）
- **前置依赖**（R-3）：`TASK-L.17b`（**COMPLETED** · [#72](https://github.com/he18718143986-design/IDE/pull/72)/`d26def6`，CompareView / `submitPlaytestEvidence` / `playtest-guard` 已交付）；`TASK-C.18`（**COMPLETED**，中栏 `SchemeReviewPane` 单页已在）；`TASK-C.23`（**COMPLETED** · [#82](https://github.com/he18718143986-design/IDE/pull/82)/`a5223fb`，验收命令装配已兑现；本卡**不改**装配与判定源）
- **优先级**：P3（产品验收挂账 · 不抢 W.9c）
- **状态**：`[COMPLETED]`（[#104](https://github.com/he18718143986-design/IDE/pull/104)/`06661be`）
- **对照痛点（代码事实）**（R-4）：
  1. `src/components/project/CompareView.tsx::CompareView` 组件已在库，但**全仓无 JSX 挂载点**（仅单测引用）；中栏 `src/components/studio/SchemeReviewPane.tsx::SchemeReviewPane` 未 import / 未渲染它。
  2. `src/lib/journey/playtest-evidence.ts::submitPlaytestEvidence` 与 `POST /api/playtest/evidence` 已交付，但 UI **无「认可完成」按钮、无原话输入框**；右栏 `playtest-guidance.ts` 仅文案提示。
  3. `daemon/supervisor/preview/playtest-guard.ts::evaluatePlaytestGuard` 为 `check playtest` 单一判定源；**无读侧 HTTP/UI 接线**把 `UNCONFIRMED` / `STALE_VERSION` / `NOT_NORTHSTAR_SCENARIO` / `ok:true` 等拒绝态反映到按钮可用态与提交结果（`daemon/server.ts` 目前仅挂 `POST /api/playtest/evidence`）。
- **一句话目标**（R-2）：用户在中栏「方案审阅」同页看见既有对照试玩视图，输入原话点「认可完成」后，证据经既有 `submitPlaytestEvidence` 落盘；按钮与结果文案如实反映 `playtest-guard` 判定（含拒绝态），无需另开 Tab / 右栏入口。
- **ADR 修订**（R-9）：无（不复活 REJ-009；不改 ADR-0001 / ADR-0014）
- **采用的默认值**（R-10）：沿用 **dec-12 / L.17b** 证据口径——`user_verdict` 为用户原话（证据的一部分，**不许改造/摘要**）；`release_id` / `timestamp` / `operator` 仍只由服务端装配；AI 不代判。
- **范围**（R-5）：
  1. **挂载（不重建组件）**：修改 `src/components/studio/SchemeReviewPane.tsx`（及若必要的 `src/routes/index.tsx` 传参），在中栏方案审阅**同页**嵌入既有 `CompareView`；**不改** `CompareView.tsx` 组件本体 / props 契约（缺 props 时由调用方装配既有字段：`contractId` / `references` / `snapshots` / `previewUrl` 等）。
  2. **原话 +「认可完成」**：在同页（CompareView 邻近区域或 SchemeReviewPane 内新小节）增加原话展示/输入与「认可完成」按钮；点击后**只**调用 `src/lib/journey/playtest-evidence.ts::submitPlaytestEvidence(conn, { contract_id, user_verdict })`；提交前本地拒空/空白原话；**禁止**对原话做摘要/改写后再提交。
  3. **读侧接线（不改门禁本体）**：新增薄读侧（建议 `GET /api/playtest/status?contract_id=` 或等价，委托既有 `evaluatePlaytestGuard`，**零改** `playtest-guard.ts` 判定逻辑）+ 前端消费：按钮 disabled/文案与提交结果反映既有拒绝态（至少覆盖 `UNCONFIRMED` / `STALE_VERSION` / `NOT_NORTHSTAR_SCENARIO` / `CONTRACT_NOT_FOUND` / `EVIDENCE_INVALID` / `ok:true`）；提交成功后刷新读侧状态。
  4. **测试**：新增 UI/单元测（建议 `tests/ui/scheme-review-playtest.test.tsx` 与/或 `tests/unit/playtest-status-wiring.test.ts`）覆盖挂载、空原话不可提交、提交走 `submitPlaytestEvidence`、读侧拒绝态反映。
- **非目标**（R-6）：
  1. **不碰** `daemon/pipeline/orchestrator.ts` / 派工 / `AdapterRegistry` / `requireControlledDispatch`（**W.9c 施工面**）。
  2. **真机整段 `check playtest` 执行债另挂**，不塞进本卡（本卡只做 UI + 读侧反映，不改门禁执行链路）。
  3. **不改** `CompareView` / `submitPlaytestEvidence` / `playtest-guard` / `withPlaytestCommand` **本体**（契约与判定逻辑冻结；只消费）。
  4. **不**复活 Studio 多视口 Tab、**不**新设右栏入口、**不**新开 ActivityBar 项（W.5a / C.18 裁决）。
  5. **不**宣称端到端产品闭环已完成；本卡完工后仍须真机联调另证。
- **不变声明**（R-12）：鉴权 / Demo Origin / 点亮三证 / 网关写范围 **不变**；右栏 `role:"partner"` 只读白名单 **不变**；dec-12 / REJ-009 **不变**。
- **验收（PASS）**（R-7）：
  1. 中栏方案审阅页 DOM 出现既有 `data-testid="compare-view"`（来自库内 CompareView，非重建副本）。
  2. 无原话 / 空白原话时「认可完成」不可成功提交（前端拦截 + 与既有 API 400 口径一致）。
  3. 有效原话提交的网络/调用路径断言命中 `submitPlaytestEvidence` → `POST /api/playtest/evidence`；请求体**仅** `contract_id` + `user_verdict`（原话未经摘要）。
  4. 读侧在 `STALE_VERSION` / `UNCONFIRMED` / `NOT_NORTHSTAR_SCENARIO` 等态下，按钮或结果区有可见反映；`playtest-guard.ts` diff **为空**（判定本体未改）。
  5. 静态扫描：本卡 diff **不含** 新 ActivityBar 视口 / 多 Tab 路由复活。
- **FAIL**（R-8）：
  1. 复活多视口 Tab / 新设右栏入口 → FAIL（W.5a 架构裁决）。
  2. 改造 / 摘要原话再提交 → FAIL（证据完整性 / dec-12）。
  3. 无原话 / 空原话可提交 → FAIL。
  4. 提交路径绕过 `submitPlaytestEvidence` 直连 evidence 存储（浏览器直写 `.stagent/` 或自造 POST 体带 `release_id`/`operator`/`timestamp`）→ FAIL。
- **关键文件**：`src/components/studio/SchemeReviewPane.tsx`（改）、`src/routes/index.tsx`（改·传参，若需要）、`src/components/project/CompareView.tsx`（**只读复用**）、`src/lib/journey/playtest-evidence.ts`（**只读复用**）、`daemon/supervisor/preview/playtest-guard.ts`（**只读复用**）、`daemon/server.ts`（改·薄读侧路由，若采用 HTTP）、`tests/ui/scheme-review-playtest.test.tsx`（新）与/或 `tests/unit/playtest-status-wiring.test.ts`（新）
- **估算**（R-11）：**S/M**（同页挂载 + 表单 + 薄读侧；单层 UI/接线，不跨 orchestrator）

<a id="task-l.17d"></a>

#### 【Task L.17d】L.17a 参考站抓取成果接入 CompareView `snapshots` `[COMPLETED]`

> **归档注记（2026-11-07 · P-150）**：本卡已 COMPLETED（[#145](https://github.com/he18718143986-design/IDE/pull/145)/`e2b8dd3`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4u](./development-tasks-completed.md#task-l.17d)。**L.17c 挂账①销项**。**（P-151）** 挂账② → [`TASK-L.17e`](./development-tasks-completed.md#task-l.17e) `[COMPLETED]`（#147/`aeedecd`）。**（P-152）** 挂账③ → [`TASK-L.17f`](./development-tasks-completed.md#task-l.17f) `[COMPLETED]`（#149/`86da495`）。**不宣称**端到端闭环；不碰 W.9。

<a id="task-l.17e"></a>

#### 【Task L.17e】会话原话候选接入试玩认可框 `[COMPLETED]`

> **归档注记（2026-11-07 · P-151）**：本卡已 COMPLETED（[#147](https://github.com/he18718143986-design/IDE/pull/147)/`aeedecd`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4v](./development-tasks-completed.md#task-l.17e)。**L.17c 挂账②销项**。**（P-152）** 挂账③ → [`TASK-L.17f`](./development-tasks-completed.md#task-l.17f) `[COMPLETED]`（#149/`86da495`）。**不宣称**端到端闭环；不碰 W.9；不改 PlaytestAcceptBlock。

<a id="task-l.17f"></a>

#### 【Task L.17f】真机/门禁链 `check playtest` 执行债 `[COMPLETED]`

> **归档注记（2026-11-07 · P-152）**：本卡已 COMPLETED（[#149](https://github.com/he18718143986-design/IDE/pull/149)/`86da495`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4w](./development-tasks-completed.md#task-l.17f)。**L.17c 挂账③销项**（L.17c 三项挂账均已销）。**不宣称**端到端闭环；不碰 W.9 四项挂账；零改 playtest-guard / C.23 装配 / bin/stagent。

### 3.4e 台账债立卡（2026-11-01 · NON_BLOCKER · 不抢主序）

> Tina 授权将第一类六项写成任务卡。Sprint：主序实现卡 **`L.16` 已 COMPLETED**（#62/`e4dfe1c`）；**`L.17a` 已 COMPLETED**（#70/`8516c3d`）；**`TASK-L.17b` 已 COMPLETED**（#72/`d26def6`）——**M5 北极星主序（L.16 → L.17a → L.17b）全部落完，主序收官**。本节目的：把 ledger 待立卡改代码项变成可排期卡；`A.7`/`H.9`/`L.18`/`J.19`/`J.20`/`C.22`/`W.8`/`L.17a`/`L.17b` 已 COMPLETED（见 completed / #58/#60/#69/#70/#72）；**主序收官后债卡区推进**：`W.6` 已 COMPLETED（[#74](https://github.com/he18718143986-design/IDE/pull/74)/`b5d8c53`，见 completed §3.4g）。**Sprint 排程已裁决写死（2026-11-02 · P-114）：`W.5c`（OpenHands 容器沙箱实测，兼作 `W.7` 探测沙箱地基）→ `W.7`（自助注册/自动验证 · 硬前置 W.6 已解除）→ `W.5b`（cursor-agent 实测，作 `W.7` 回归基准）**；`W.5b/c` 保留队列、不再列为待定项。**`ruling 3`（`check playtest` 接验收档）已于 P-114 落盘裁决**：北极星合同（带 `references[]`）的 `verification_spec.commands` 自动附加 `{alias:"playtest", executable:"stagent", args:["check","playtest","<contract_id>"]}`，试玩认可成为合并门禁；非北极星合同不附加；实现属小卡（合同装配段 + 测试），另行立卡或挂账（本轮未立卡、未开工）。裁决原文见 completed §3.4f、changelog P-114、ledger consistency-audit P-114。

### 3.5 架构感知、监听与差异审阅（C.5 落 Sprint 2；B.1/B.2/C.4 已 COMPLETED）

<a id="task-b.1"></a>

---

<a id="task-b.2"></a>

> **归档注记（2026-11-04 · P-145）**：`TASK-B.2` 已 `[COMPLETED]`（[#128](https://github.com/he18718143986-design/IDE/pull/128)/`b1aa44f`，squash）。完整卡正文（交付清单、实测、挂账、未宣称边界）迁入 [`development-tasks-completed.md` §3.4s](./development-tasks-completed.md#task-b.2)。

---

<a id="task-c.4"></a>

> **归档注记（2026-11-05 · P-148）**：`TASK-C.4` 已 `[COMPLETED]`（[#138](https://github.com/he18718143986-design/IDE/pull/138)/`993e3e9`，squash）。完整卡正文（交付清单、实测口径、挂账、未宣称边界）迁入 [`development-tasks-completed.md` §3.4t](./development-tasks-completed.md#task-c.4)。

---

<a id="task-ci.1"></a>

#### 【Task CI.1】B.1 Tarjan 门禁抗 macos CI 抖动 `[COMPLETED]`

> **归档注记（2026-11-07 · P-159）**：本卡已 COMPLETED（[#161](https://github.com/he18718143986-design/IDE/pull/161)/`bf971d5`，squash）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4ab](./development-tasks-completed.md#task-ci.1)。**交付**：仅改 `tests/perf/arch-graph-benchmark.test.ts`；门禁 4 `toBeLessThanOrEqual(100)`→`150`；注释含 run 42369070606 / median 129.75ms；可选预热丢弃；正确性断言（`lastCycles.length===1 && [0].length===RING_SIZE`）未放宽；门禁 1/2/3 仍 ≤1500 / ≤20 / ≤40；零改 `daemon/arch/*`。**诚实口径**：抗抖动门禁，**不**宣称永久全绿；**不**销 OP-34；不碰 CA-06。**不宣称**端到端闭环。

---

<a id="task-ci.2"></a>

#### 【Task CI.2】macOS 性能门禁抗抖动（arch P100 / 合并前指纹中位数 / RadarGraph 16ms 的测试口径）`[NEW_TASK · 立卡 P-177 · 未开工 · Hold]`

> **立卡说明（2026-11-09 · P-177）**：承接 #189 合入后暴露的 macOS 性能门禁抖动。本卡收「同一类问题」：macOS 性能断言贴着 runner 正常波动上限，范围含 `arch-graph-cache`、`pre-merge-fingerprint`、`RadarGraph.perf` 及后续同类断言，一张卡收一类，不按断言逐条开卡。两处测试阈值由 #189 内的提交放宽：`arch-graph-cache`（P100 50→80，`987e276d`；**#192 还原为 50ms**）与 `pre-merge-fingerprint-fallback`（门禁③中位数 50→80，`58cf6057`；**保留并挂账**）。按 TASK-CI.1 口径：**依据多次 macOS run 中位数，仅放宽测试断言；产品判据不动**。**立卡 ≠ 开工 ≠ 销项**；抗抖动 ≠ 永久全绿；本卡不标 COMPLETED。
>
> **Hold 注记（2026-11-18 · P-245）**：只读评估见 [`../ledger/ci2-sample-assessment-brief.md`](../ledger/ci2-sample-assessment-brief.md)。Tina 拍板：**不够整卡放宽开工**；arch 中位 ≈59.8ms 超 50 → 不放宽；Radar n=2 不够；pre-merge 现 80 勿再放宽。下次评估触发：Radar ≥3 且 arch 中位回到 ≤50，或明确点名。**不开工。**

映射关系（施工前须更新「依据」列为已核实的 run id）：

| 测试                             | 产品判据（不改）                                                      | 测试口径（本卡可调）                                | 依据（当前状态）                                                                      |
| -------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `arch-graph-cache` 缓存命中 P100 | `w3-known-gaps.md` §4.2：单次同步计算 ≤ 50ms，取 P100，不以平均值代替 | 现为 50ms（#192 还原）；放宽须先有 ≥3 次 macOS 样本 | `987e276d` 注释称 macOS 实测约 57ms，**run id 未核实**                                |
| `pre-merge-fingerprint` 门禁③    | B.2 门禁③：合并前全量指纹复核耗时中位数                               | 现为 80ms（`58cf6057`，随 #189 合入）               | `58cf6057` 注释称 macOS 实测约 53ms，**run id 未核实**                                |
| `RadarGraph.perf` 门禁①          | TASK-C.4 门禁①：1000 节点 / 2000 边局部更新 ≤ 16ms（60 FPS）          | 现为 16ms，**不放宽**；放宽须先有 ≥3 次 macOS 样本  | #192 重跑前 run `42606981507` 实测 16.28ms（单次，非中位数）；#189 样本 18.4ms / 16ms |

```yaml task-card
id: TASK-CI.2
status: NEW_TASK
contract:
  intent:
    title: macOS 性能门禁抗抖动（arch P100 / 合并前指纹中位数 / RadarGraph 16ms 的测试口径）
    description: >-
      承接 #189 合入后 macOS 性能断言的反复抖动。依据 ≥3 次 macOS 必需检查 run 的中位数（或 P100）决定测试断言是否放宽，
      仅放宽测试断言并写明映射关系；产品判据（w3-known-gaps §4.2 P100 ≤50ms、B.2 门禁口径）与 daemon 阈值不改。
      不宣称永久全绿；以多次 CI 证据为准。
    risk_level: LOW
  acceptance:
    - id: CI2-P1
      check: auto
      text: >-
        依据可追溯：任一测试阈值放宽，须在对应测试注释与本卡「依据」列记录 ≥3 次 macOS 必需检查 run id 与中位数（或 P100）；单次样本不得作为依据。
    - id: CI2-P2
      check: auto
      text: >-
        产品判据零改动：daemon/** 与 docs/ledger/w3-known-gaps.md 的阈值 diff 为空；测试与产品判据的映射保留在本卡表格中。
    - id: CI2-P3
      check: auto
      text: >-
        正确性断言不放宽：arch 缓存的 mtime 失效、单例复用与图实例相等等断言与放宽前一致；diff 仅限性能阈值与注释。
    - id: CI2-P4
      check: auto
      text: >-
        CI 证据：同一 head 上 macOS Unit tests 连续两次 attempt 绿（run id 写入台账）；Windows 非必需失败不计入。绿灯不等于永久全绿。
  scheme_item_ids: []
  scope:
    writable_paths:
      - tests/unit/arch-graph-cache.test.ts
      - tests/unit/pre-merge-fingerprint-fallback.test.ts
      - tests/components/RadarGraph.perf.test.tsx
    readonly_paths:
      - docs/ledger/w3-known-gaps.md
      - daemon/arch/graph.ts
      - daemon/guard/evidence-integrity.ts
  verification:
    commands:
      - {
          alias: perf-unit,
          executable: npx,
          args:
            [
              vitest,
              run,
              tests/unit/arch-graph-cache.test.ts,
              tests/unit/pre-merge-fingerprint-fallback.test.ts,
              tests/components/RadarGraph.perf.test.tsx,
            ],
        }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
design:
  approach: >-
    1) 收集 ≥3 次 macOS 必需检查 run 的样本，记录 run id 与中位数（或 P100）。2) 仅在测试断言与注释上调整阈值，并写明与产品判据的映射。
    3) 产品阈值与 w3-known-gaps 不改。4) 正确性断言保持不变。5) 以连续两次 macOS attempt 绿作为 CI 证据，不宣称永久全绿。
  touches:
    - {
        path: tests/unit/arch-graph-cache.test.ts,
        change: modify,
        why: 依据 run 中位数校准 P100 测试口径，或保持 50ms 并补证据,
        symbols: [],
      }
    - {
        path: tests/unit/pre-merge-fingerprint-fallback.test.ts,
        change: modify,
        why: 核实 80ms 依据并补 run id 注释,
        symbols: [],
      }
    - {
        path: tests/components/RadarGraph.perf.test.tsx,
        change: modify,
        why: 依据 ≥3 次 macOS 样本决定是否放宽 16ms（默认不放宽）；补 run id 注释,
        symbols: [],
      }
  interfaces: []
  test_plan:
    - {
        acceptance_id: CI2-P1,
        test_path: tests/unit/arch-graph-cache.test.ts,
        level: unit,
        debt: "未施工；依据样本待采集",
      }
    - {
        acceptance_id: CI2-P2,
        test_path: tests/unit/pre-merge-fingerprint-fallback.test.ts,
        level: unit,
        debt: "未施工",
      }
    - {
        acceptance_id: CI2-P1,
        test_path: tests/components/RadarGraph.perf.test.tsx,
        level: unit,
        debt: "未施工；RadarGraph 样本待采集，16ms 默认不放宽",
      }
    - {
        acceptance_id: CI2-P3,
        test_path: tests/unit/arch-graph-cache.test.ts,
        level: unit,
        debt: "未施工",
      }
    - {
        acceptance_id: CI2-P4,
        test_path: tests/unit/arch-graph-cache.test.ts,
        level: integration,
        debt: "CI 证据项：需真实 macOS CI 连续两次绿（非单测断言）；未取证",
      }
governance:
  spec_refs:
    - docs/ledger/w3-known-gaps.md
    - docs/specs/development-tasks-completed.md#task-ci.1
  depends_on:
    - { id: TASK-CI.1, kind: soft }
  code_facts:
    - {
        ref: "tests/unit/arch-graph-cache.test.ts:82-89",
        note: "main 上为 80ms（987e276d，#189 合入）；#192 还原为 50ms 待合",
      }
    - {
        ref: "tests/unit/pre-merge-fingerprint-fallback.test.ts:82-86",
        note: "main 上为 80ms（58cf6057，#189 合入）；未单独立卡",
      }
    - {
        ref: "tests/components/RadarGraph.perf.test.tsx:60-96",
        note: "main 上为 16ms（未放宽）；#192 重跑前 run 42606981507 实测 16.28ms（单次）",
      }
  non_goals:
    - 不改产品阈值（w3-known-gaps §4.2 50ms 判据；B.2 门禁口径）
    - 不宣称永久全绿；抗抖动 ≠ 永久全绿
    - 不以单次 run 作为放宽依据
    - 不以单次样本放宽 RadarGraph.perf 的 16ms（须 ≥3 次 macOS 中位数）
    - 不修改 ruleset 与分支保护（review 与 CODEOWNERS 另由 CODEOWNERS PR 与网页设置处理）
  fail:
    - 修改 daemon 或 w3-known-gaps 的阈值以让 CI 变绿
    - 放宽无 run id 证据的阈值，或放宽正确性断言
    - 以 CI 单次绿灯宣称门禁已永久稳定
  estimate: S
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

---

<a id="task-audited.1"></a>

#### 【Task AUDITED.1】AUDITED 合同退回待批受控边 `[COMPLETED]`

> **归档注记（2026-11-07 · P-162）**：本卡已 COMPLETED（[#165](https://github.com/he18718143986-design/IDE/pull/165)/`b390254`，squash；立卡基线 #164/`9067d40` P-161）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4ac](./development-tasks-completed.md#task-audited.1)。**交付**：`state-machine.ts` 增 `USER_RETURN_TO_PENDING`；`LIFECYCLE_TRANSITIONS.AUDITED` 含 `PENDING_APPROVAL`；`EDGE_GUARDS["AUDITED->PENDING_APPROVAL"]`（落点 `PENDING_REVIEW` + reason Fail-Closed）；两份 unit 单测锁定；**未**改 orchestrator（卡标可选，刻意不做）；规范 §11.3 / §9.1.1.1 本回写与代码逐字对齐（AR1-P1）。**诚实口径**：库层边已落地；**（P-171）** 生产接线由 [`TASK-AUDITED.2`](./development-tasks-completed.md#task-audited.2) `[COMPLETED]`（#178/`71684d4`）承接；#178 合入时 `index.tsx` 父级未接 · follow-up 进行中；**不**宣称端到端闭环；不销 OP-34；不碰 D.1e / S.3。

---

<a id="task-audited.2"></a>

#### 【Task AUDITED.2】AUDITED 退回待批生产接线 `[COMPLETED]`

> **归档注记（2026-11-08 · P-171）**：本卡已 COMPLETED（[#178](https://github.com/he18718143986-design/IDE/pull/178)/`71684d4`，squash；立卡基线 #177/`7d9fc2b` P-170；含 prettier `735ca06`）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4af](./development-tasks-completed.md#task-audited.2)。**交付**：`orchestrator.returnToPending` + `POST /api/contracts/:id/return-to-pending` + `daemon-api.returnContractToPending` + ContractCard「退回待批」/`contract-return-to-pending`；仅 AUDITED+APPROVED；走 `USER_RETURN_TO_PENDING`；本机 24 passed；tsc 0；ubuntu+macOS CI 绿。**诚实口径**：#178 合入时 `src/routes/index.tsx` 父级 `onReturnToPending` **未接线**（卡外；按卡停工）；Tina 已授权 follow-up code PR 补父级接线（**进行中**）——非永久挂账、不另立产品卡；**不**宣称端到端闭环 / e2e；不销 OP-34；不碰 D.1e / S.3；不做 DS-6 DoR。

---

<a id="task-ds.1"></a>

#### 【Task DS.1】macOS 本机助手 · 选文件夹开项目（RFC 切片）`[COMPLETED]`

> **归档注记（2026-11-08 · P-167）**：本卡已 COMPLETED（[#171](https://github.com/he18718143986-design/IDE/pull/171)/`1701cab`，squash；立卡基线 #170/`3dde462` P-166；含 prettier `f030171` + 端口 `5977a37`）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4ad](./development-tasks-completed.md#task-ds.1)。**交付**：`daemon/desktop/macos-folder-picker.ts`（注入 `execFileSync`，无 `child_process` 直 import）+ `POST /api/desktop/pick-folder`（AUTH+loopback）+ `daemon-api` + OpenProjectEntry/Welcome darwin 选夹入口；选中后复用 open/`#token=`；与最近列表/粘贴路径/`stagent open` 共存。**诚实口径**：**完成 ≠ D.1e 完成**；`TASK-D.1e` 仍 DEFERRED；不做 Electron/Tauri/Win/Linux/单窗 IDE；不宣称端到端闭环；不销 OP-34；不激活 S.3。UI 以 Mac UA 启发式展示（Daemon 501 为准）。

---

<a id="task-ds.2"></a>

#### 【Task DS.2】macOS 本机助手 · 新建空项目开进工作台（RFC 切片）`[COMPLETED]`

> **归档注记（2026-11-08 · P-169）**：本卡已 COMPLETED（[#174](https://github.com/he18718143986-design/IDE/pull/174)/`eacd101`，squash；立卡基线 #173/`2a7c404` P-168）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4ae](./development-tasks-completed.md#task-ds.2)。**交付**：`daemon/desktop/create-empty-project.ts` + `POST /api/desktop/create-empty-project`（AUTH+loopback，同 pick-folder 门禁）+ `daemon-api` + OpenProjectEntry/Welcome darwin「新建空项目」；流程 名→pick-folder 选父目录→mkdir（E_EXISTS/非法名失败、非 recursive）→reopen/openWorkspaceByPath；取消选夹不 create；200 仅 `{ path }`；无 token/launchUrl。三套单测 16 passed（6+5+5）；tsc 0；回归 port-map+DS.1 UI 8 passed；端口 3700–3719。**诚实口径**：**完成 ≠ D.1e 完成**；`TASK-D.1e` 仍 DEFERRED；不做 Electron/Tauri/Win/Linux/单窗 IDE；不宣称端到端闭环；未碰 orchestrator/supervisor/Seal；不销 OP-34；不激活 S.3。

---

### 3.4f 文档可读性与固定底线清单（2026-11-14 · 立卡 P-206；J.25 / J.26 / J.27 / J.28 / J.29 / J.30 已完工迁出）

> **立卡说明（2026-11-14 · P-206）**：授权来源为 Tina t1250u「按这个立卡」。目标是让非软件专业用户能走完「表达偏好 → 签字开工 → 试玩验收」并稳定得到高质量结果。本批只立第一块（文档可读性与结构分家）与第三块「固定底线清单硬门禁」。**不立**第二块（质量边界 / 判分表 / `card-copy-standard` / 校验器），**不立**「密封前意图完整性核对（`U<seq>` 回链）」卡——这两块留给 Opus 5.5。五张卡均为 `[NEW_TASK]`，估算均为 S 或 M（R-11；不立 L，不重演 J.16）。**立卡 ≠ 授权 ≠ 开工**；待 Tina 逐张授权。J.22 不开工；CI.2 攒样本。不改已完工的 `TASK-J.16`，不碰 `TASK-D.1e` / `TASK-S.3`，不改 runtime/contract ScopePlan sandbox。北极星场景（`scheme.md` goal-2）与「无人值守连续三张真实任务卡」继续标明未交付，不加新文档层。不暗示条目级高亮已交付（J.22 范围）。

### 3.4g 第二块判分表与卡文案、密封前意图完整性核对（2026-11-15 · 立卡 P-215；J.31 / J.33 已完工迁出）

> **立卡说明（2026-11-15 · P-215）**：授权来源为 Tina t1286u。本条只立卡 / 拆卡，不写产品代码，不开工。第二块按 R-11 拆为 [`TASK-J.31`](./development-tasks-completed.md#task-j.31)（判分表升级，纯文档，估算 S；已 `[COMPLETED]`，施工 #264 `03acf2a`，完工回写 P-216）与 [`TASK-J.33`](./development-tasks-completed.md#task-j.33)（`card-copy-standard.md` + 校验器，估算 M；已 `[COMPLETED]`，施工 #266 `838d1f4`，完工回写 P-217）。「密封前意图完整性核对」立 [`TASK-J.32`](#task-j.32)（估算 M，须复用 J.16 `frozen_quotes` 登记与封存链路）。`TASK-J.22` 的拆卡正文在既有卡位，不迁入本节。
>
> **修卡说明（2026-11-15 · P-221）**：授权来源为 Tina t1310u。J.32 只读定位简报已核对通过。施工实际需要的对照面前端组件与 `SchemeItemMeta` / `TurnRef` 补哈希字段均不在原 `writable_paths` 内；把对照面与信任档确认形态并入原 M 卡后范围明显超出，按 R-11 先拆再开工。`TASK-J.32` 改标 **`[SPLIT]`**，保留追溯，**不再作为施工依据**，施工以子卡正文为准：[`TASK-J.32a`](./development-tasks-completed.md#task-j.32a)（密封前原话回链内核，估算 M）、[`TASK-J.32b`](./development-tasks-completed.md#task-j.32b)（回链对照面与信任档确认形态，估算 M；硬依赖 J.32a）。卡面三条硬约束：缺登记或哈希不一致不得标已覆盖；`ai_inferred` 不得冒充 `user_said`；轻确认档机械回链仍须用已登记原话，不得接受事后拼凑。`prompt-builder.ts` 当时不列入必须可写；对齐已于 P-230 立为 [`TASK-J.35`](./development-tasks-completed.md#task-j.35)（P-232 COMPLETED；活发送路径未接）。**修卡 ≠ 开工**；子卡施工须在本修卡合入后再逐张授权。`TASK-J.22a` / `TASK-J.22b` / `TASK-J.22c` 已完工迁出。CI.2 攒样本；不暗示条目级高亮/自动点亮已交付。

<a id="task-j.32"></a>

#### 【Task J.32】密封前意图完整性核对（方案卡回链用户原话）`[SPLIT · 立卡 P-215 · 修卡拆分 P-221]`

> **拆卡说明（2026-11-15 · P-221）**：原估算 M 只覆盖规格落点与快照回链内核。补入对照面前端与信任档确认形态后范围明显超出单张 M，按 R-11 拆为 [`TASK-J.32a`](./development-tasks-completed.md#task-j.32a) 与 [`TASK-J.32b`](./development-tasks-completed.md#task-j.32b)。本卡保留追溯，**不再作为施工依据**。

```yaml task-card
id: TASK-J.32
status: SPLIT
contract:
  intent:
    title: 密封前意图完整性核对（方案卡回链用户原话）
    description: >-
      在用户确认方案之前，把方案卡每项回链到该用户自己说过、且已登记的原话，
      使业主可以对照「说过的每件事都有着落」。
      回链必须复用 J.16 已有的 frozen_quotes 链路：说话时登记 turn_id 与 sha256(utf8)，
      冻结时封入快照；不得在签字前事后拼凑未登记文本。
      该登记与核对点写入 supervisor.md 密封判定和 delivery-lifecycle.md 的 S2→Seal 环。
    risk_level: HIGH
  acceptance:
    - id: J32-P1
      check: auto
      text: >-
        方案卡逐项回链到已登记的用户消息 U<seq> 原话（turn_id + sha256(utf8)），缺登记或哈希不一致则不得当作已覆盖。
    - id: J32-P2
      check: playtest
      text: >-
        业主在签字前可以看到「说过的每件事都有着落」的对照面；未覆盖项被明确标出，不得静默跳过。
    - id: J32-P3
      check: auto
      text: >-
        回链只使用说话时已登记、冻结时已封入 frozen_quotes 的原话；用事后拼凑文本冒充原话必须失败。
    - id: J32-P4
      check: auto
      text: >-
        supervisor.md 密封判定与 delivery-lifecycle.md S2→Seal 环已写明该登记点与核对要求。
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/specs/supervisor.md
      - docs/specs/delivery-lifecycle.md
      - daemon/pipeline/scheme-snapshot-store.ts
      - daemon/server.ts
      - src/lib/daemon-api.ts
      - tests/unit/scheme-snapshot-frozen-quotes.test.ts
      - tests/unit/dispute-seal-turn-register.test.ts
    readonly_paths:
      - daemon/supervisor/intent-compiler/host.ts
      - daemon/supervisor/prompt-builder.ts
  verification:
    commands:
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    本卡已拆分，不再作为施工依据。内核见 TASK-J.32a，对照面与信任档确认形态见 TASK-J.32b。
  touches:
    - {
        path: docs/specs/supervisor.md,
        change: modify,
        why: 登记点与完整性核对要求改由子卡写入,
        symbols: [],
      }
  interfaces: []
  test_plan:
    - {
        acceptance_id: J32-P1,
        test_path: tests/unit/scheme-snapshot-frozen-quotes.test.ts,
        level: unit,
        debt: "已由 TASK-J.32a / #273 交付",
      }
    - {
        acceptance_id: J32-P2,
        test_path: tests/ui/scheme-quote-backlink.test.tsx,
        level: integration,
        debt: "改由 TASK-J.32b 施工；真实对照面须 Tina 试玩，jsdom 不替代",
      }
    - {
        acceptance_id: J32-P3,
        test_path: tests/unit/scheme-snapshot-frozen-quotes.test.ts,
        level: unit,
        debt: "已由 TASK-J.32a / #273 交付",
      }
    - {
        acceptance_id: J32-P4,
        test_path: tests/unit/docs-check.test.ts,
        level: unit,
        debt: "已由 TASK-J.32a / #273 交付",
      }
governance:
  spec_refs:
    - docs/specs/supervisor.md
    - docs/specs/delivery-lifecycle.md
    - docs/specs/playtest-self-check.md
  depends_on:
    - { id: TASK-J.16, kind: hard }
  code_facts:
    - {
        ref: "docs/specs/delivery-lifecycle.md:42",
        note: "S2→Seal 环现行定义；回链登记点已由 TASK-J.32a / #273 写入 delivery-lifecycle.md:53",
      }
    - {
        ref: "daemon/supervisor/intent-compiler/host.ts:202",
        note: "commitUserTurn 是说话时登记的既有入口（只读，复用）",
      }
  non_goals:
    - 本卡已拆分，不再作为施工依据；不得按本卡开工
    - 不把 prompt-builder.ts 列为必须可写；对齐留后续另卡
    - 不实现 §3.3 条目级自动点亮，不暗示条目级高亮已交付（条目级高亮见 TASK-J.22b）
    - 不开工 J.22 子卡 / CI.2；不改 D.1e / S.3
    - 不宣称北极星或无人值守三连卡已交付
  fail:
    - 在子卡未授权时按本卡开工，或把已拆的母卡重新标为可开工
    - 方案超出 M 却不拆卡（R-11）
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

<a id="task-j.32b"></a>

#### 【Task J.32b】回链对照面与信任档确认形态`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#276](https://github.com/he18718143986-design/IDE/pull/276) squash `b751b4a85ebdeb7f2263f6aae6eb526afd1d9d6b`；完工回写 P-224）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.32b) §3.4ap。

### 3.4h 业主 SOP 与 prompt-builder 对齐（2026-11-16 · 立卡 P-230；J.34 / J.35 已完工迁出）

> **立卡说明（2026-11-16 · P-230）**：授权来源为 Tina「立 SOP 卡 + prompt-builder.ts 对齐卡（P-230），同时做信任档规格卡划界简报」。本条只立两张卡 + 落划界简报，**不写产品代码、不开工**。信任档规格卡**不立**（见 [`../ledger/trust-tier-spec-boundary-brief.md`](../ledger/trust-tier-spec-boundary-brief.md)）；蓝图第一批卡暂不立；CI.2 攒样本。§3.3 自动点亮仍 Hold。立卡 ≠ 授权 ≠ 开工。不宣称端到端闭环。
>
> **归档注记（2026-11-16 · P-231）**：[`TASK-J.34`](./development-tasks-completed.md#task-j.34) 已 **COMPLETED**（施工 #286/`51c643e`）。诚实口径：SOP 为文档层交付，业主实际按 SOP 走完确认+试玩属后续真实使用验证。
>
> **归档注记（2026-11-16 · P-232）**：[`TASK-J.35`](./development-tasks-completed.md#task-j.35) 已 **COMPLETED**（施工 #288/`306ff11`）。诚实口径：`prompt-builder.ts` 已对齐台账/信任档/回链，活发送路径未接（另卡或后续接线范畴）。
>
> **后续（2026-11-16 · P-233）**：信任档规格卡已另立 [`TASK-J.36`](./development-tasks-completed.md#task-j.36)（P-234 已 COMPLETED）；活发送路径只落 [`../ledger/prompt-builder-live-send-path-brief.md`](../ledger/prompt-builder-live-send-path-brief.md)，接线卡未立。

<a id="task-j.34"></a>

#### 【Task J.34】业主确认与试玩操作规程（SOP · S2→Seal + 试玩）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#286](https://github.com/he18718143986-design/IDE/pull/286) squash `51c643ede74ec3423f6ed36cb670650cf3272e86`；完工回写 P-231）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.34) §3.4at。

<a id="task-j.35"></a>

#### 【Task J.35】prompt-builder.ts 对齐台账 / 信任档 / 回链事实`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#288](https://github.com/he18718143986-design/IDE/pull/288) squash `306ff11674da7307bb09c12dcd74e17f80e2f52e`；完工回写 P-232）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.35) §3.4au。

### 3.4i 信任档规格缝补丁（2026-11-16 · 立卡 P-233；J.36 已完工迁出）

> **立卡说明（2026-11-16 · P-233）**：授权来源为 Tina「J.36 立卡 docs PR + 活发送路径只读定位简报」。本条只立一张规格卡 + 落活发送路径只读定位简报，**不写产品代码、不开工**。范围以 [`../ledger/trust-tier-spec-boundary-brief.md`](../ledger/trust-tier-spec-boundary-brief.md) §2 三缝为界。活发送接线**不立卡**（见 [`../ledger/prompt-builder-live-send-path-brief.md`](../ledger/prompt-builder-live-send-path-brief.md)）。蓝图第一批卡暂不立；CI.2 攒样本；§3.3 自动点亮仍 Hold。立卡 ≠ 授权 ≠ 开工。不宣称端到端闭环。
>
> **归档注记（2026-11-17 · P-234）**：[`TASK-J.36`](./development-tasks-completed.md#task-j.36) 已 **COMPLETED**（施工 #291/`4dc5617`）。诚实口径：三缝规格与类型声明已交付，商业冷静期/ChangeOrder 未开（另立不决）、活发送路径未接（builder 生产零调用）。

<a id="task-j.36"></a>

#### 【Task J.36】信任档规格缝补丁（v1/V2 双形 + acceptance.check/notes + 五字段投影 DTO）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#291](https://github.com/he18718143986-design/IDE/pull/291) squash `4dc5617ffd89afdce7613cad9edd19158159caed`；完工回写 P-234）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.36) §3.4av。

### 3.4j 细模型加层 + 视图投影规格（2026-11-17 · 立卡 P-235；J.37 已完工迁出）

> **立卡说明（2026-11-17 · P-235）**：授权来源为 Tina「立蓝图第一批主体卡（P-235）」。本条只立一张**规格卡**（`TASK-J.37`，估算 S），**不写产品代码、不开工、不实现**。口径依据 P-220 [`../ledger/blueprint-absorption-ruling.md`](../ledger/blueprint-absorption-ruling.md) 分歧 2+7、细模型简报存档与 J.36 已补三缝。活发送路径接线**暂不立**；§3.3 自动点亮仍 Hold；CI.2 攒样本；文档计划暂缓。立卡 ≠ 授权 ≠ 开工。不宣称端到端闭环。
>
> **施工注记（2026-11-17）**：Tina 授权 J.37 施工（纯文档）。规格正文写入 [`supervisor.md`](./supervisor.md)「细模型加层 + 视图投影」；简报 [`../ledger/blueprint-fine-layer-spec-brief.md`](../ledger/blueprint-fine-layer-spec-brief.md) §5 回写落点指针。只定口径；不实现；不重开 J.36 三缝。
>
> **归档注记（2026-11-17 · P-236）**：[`TASK-J.37`](./development-tasks-completed.md#task-j.37) 已 **COMPLETED**（施工 #294/`2c6c7b4`）。诚实口径：口径已交付，实现未做（L 按 R-11 后拆另立）、ChangeOrder/冷静期另立不决。

<a id="task-j.37"></a>

#### 【Task J.37】细模型加层 + 视图投影规格卡`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#294](https://github.com/he18718143986-design/IDE/pull/294) squash `2c6c7b4320920db6970a8974e606936fed936360`；完工回写 P-236）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.37) §3.4aw。

### 3.4k 细模型加层 + 视图投影实现（2026-11-18 · 立卡 P-237 · R-11 拆分）

> **立卡说明（2026-11-18 · P-237）**：授权来源为 Tina「立卡 PR（P-237）：只立 `TASK-J.38` 母卡 + `TASK-J.38a`」。依据 [`../ledger/blueprint-fine-layer-impl-split-brief.md`](../ledger/blueprint-fine-layer-impl-split-brief.md)。本条只立母卡 `[SPLIT]` 与首张实现子卡 `J.38a`（`[NEW_TASK]`，估算 M）；**B–E 仅占位待立卡，不展开卡面**。**不写产品代码、不开工**。立卡 ≠ 授权 ≠ 开工。活发送接线暂不立；§3.3 仍 Hold；CI.2 攒样本；文档大计划（J.41 终态规格）待对照审计第三轮拍板后另立。不宣称端到端闭环。
>
> **归档注记（2026-11-18 · P-238）**：[`TASK-J.38a`](./development-tasks-completed.md#task-j.38a) 已 **COMPLETED**（施工 #298/`8cabadc`）。诚实口径：**细模型类型与派生/回写纯函数已交付，中栏投影/附录 C 壳/真图/建议层未做（B–E 待立卡）**。
>
> **立卡注记（2026-11-18 · P-239）**：Tina 点名立 B。新增 [`TASK-J.38b`](./development-tasks-completed.md#task-j.38b)（当时 `[NEW_TASK]`；五字段投影加层接入中栏；估算 S～M）。**C 暂不立**。
>
> **归档注记（2026-11-18 · P-240）**：[`TASK-J.38b`](./development-tasks-completed.md#task-j.38b) 已 **COMPLETED**（施工 #301/`cb37efe`）。诚实口径：**五字段中栏投影已交付，附录 C 壳/真图/建议层未做（C–E 待立卡）、客户端字面同形未做（另立不决）**。
>
> **立卡注记（2026-11-18 · P-241）**：Tina 点名立 C。新增 [`TASK-J.38c`](./development-tasks-completed.md#task-j.38c)（当时 `[NEW_TASK]`；附录 C 投影壳并轨；估算 M）。**E 暂不立**。
>
> **归档注记（2026-11-18 · P-242）**：[`TASK-J.38c`](./development-tasks-completed.md#task-j.38c) 已 **COMPLETED**（施工 #304/`d2e2b83`）。诚实口径：**附录 C 投影壳已交付（空态合法、无真渲染），真图归 D 硬等 J.9b、建议层归 E 待立卡**。
>
> **立卡注记（2026-11-18 · P-243）**：Tina 点名立 E。新增 [`TASK-J.38e`](./development-tasks-completed.md#task-j.38e)（当时 `[NEW_TASK]`；测试目标建议层；估算 S）。一律 `ai_inferred`；缺省不生成；不进 `can_merge`/硬门禁。D 硬等 J.9b（禁双开）。活发送暂不立；§3.3 仍 Hold；CI.2 攒样本；J.41 新会话并行。
>
> **归档注记（2026-11-18 · P-244）**：[`TASK-J.38e`](./development-tasks-completed.md#task-j.38e) 已 **COMPLETED**（施工 #307/`6d7faca`）。诚实口径：**测试目标建议层已交付（一律 `ai_inferred`、缺省不生成、不进 `can_merge`），真图归 D 硬等 J.9b**。母卡维持 `[SPLIT]`，**子卡除 D 外全交付**；J.9b 仍 Hold 暂不立卡。
>
> **立卡注记（2026-11-18 · P-246）**：Tina 授权「立卡 J.38d（吸收 J.9b）」。新增 [`TASK-J.38d`](./development-tasks-completed.md#task-j.38d)（当时 `[NEW_TASK]`；真图渲染 `renderSchemeDiagrams`；估算 M）。**吸收口径**：吸收 J.9b / V-07 范围；J.9b 从未有卡面，不另立卡、禁双开。

<a id="task-j.38"></a>

#### 【Task J.38】细模型加层 + 视图投影实现（拆分母卡）`[COMPLETED · 立卡 P-237 · 闭合 P-249 选 B]`

> **拆卡说明（2026-11-18 · P-237）**：整包实现估算 L，按 R-11 拆子卡。本母卡保留追溯，**不再作为施工依据**；施工以已立子卡正文为准。依赖序见拆分简报：`A → B`；`A → C`（C 可与 B 并行若类型面已合）；`C → D`；`E` 软依赖 A。
>
> **口径（2026-11-18 · P-246）**：A/B/C/E 均已 COMPLETED；**D 已立卡**（吸收 J.9b）。**J.9b 已由 J.38d 吸收，不另立卡**。
>
> **归档注记（2026-11-19 · P-248）**：[`TASK-J.38d`](./development-tasks-completed.md#task-j.38d) 已 **COMPLETED**（施工 #312/`7efb1f7`；修卡 P-247）。诚实口径：**真图渲染已交付（确定性三图挂 C 壳），J.9b/V-07 债清**；**子卡 A–E 全交付**。母卡维持 `[SPLIT]` 留档；**是否 SPLIT→COMPLETED 闭合另报 Tina 拍板，本条不改母卡 status**。
>
> **闭合注记（2026-11-19 · P-249）**：Tina 拍板选 B。子卡 A–E 全部 COMPLETED、J.9b 已吸收无遗留；母卡由 `[SPLIT]` → **`[COMPLETED]`** 闭合。`delivered` 锚定子卡 D 施工 [#312](https://github.com/he18718143986-design/IDE/pull/312)/`7efb1f7ec1bc05968b330c166c81d0bf19422b41`（物理交付终点）；本条仅文档闭合。诚实口径：**蓝图第一批实现面母卡已闭合**；不宣称端到端闭环。

**子卡登记**：

| 建议号                                                      | 状态                                                                 | 一句话                                | 估算初判 | 依赖                                                         |
| :---------------------------------------------------------- | :------------------------------------------------------------------- | :------------------------------------ | :------- | :----------------------------------------------------------- |
| [`TASK-J.38a`](./development-tasks-completed.md#task-j.38a) | **`[COMPLETED]`**（施工 #298/`8cabadc`；完工回写 P-238）             | 细模型类型 + V2 派生/回写 SSOT 纯函数 | M        | 硬：J.37、J.36                                               |
| [`TASK-J.38b`](./development-tasks-completed.md#task-j.38b) | **`[COMPLETED]`**（施工 #301/`cb37efe`；完工回写 P-240）             | 五字段投影加层接入中栏                | S～M     | 硬：J.37、J.38a；首期仅五字段（细模型实体可选）              |
| [`TASK-J.38c`](./development-tasks-completed.md#task-j.38c) | **`[COMPLETED]`**（施工 #304/`d2e2b83`；完工回写 P-242）             | 附录 C 投影壳并轨（复用 C.10q）       | M        | 硬：C.10q、J.37；建议依赖 J.38a                              |
| [`TASK-J.38d`](./development-tasks-completed.md#task-j.38d) | **`[COMPLETED]`**（施工 #312/`7efb1f7`；修卡 P-247；完工回写 P-248） | 真图 / `renderSchemeDiagrams`         | M        | 硬：J.38c、J.37；建议 J.38a；**吸收 J.9b/V-07，不另立 J.9b** |
| [`TASK-J.38e`](./development-tasks-completed.md#task-j.38e) | **`[COMPLETED]`**（施工 #307/`6d7faca`；完工回写 P-244）             | 测试目标建议层（`ai_inferred`）       | S        | 硬：J.37；软：J.38a                                          |

```yaml task-card
id: TASK-J.38
status: COMPLETED
contract:
  intent:
    title: 细模型加层 + 视图投影实现（拆分母卡）
    description: >-
      蓝图第一批实现面（P-220 分歧 2+7）：在 J.37 规格口径之上交付细模型可选加层与视图投影。
      整包估算 L，按 R-11 拆为 J.38a–e；本母卡不再作为施工依据。
    risk_level: MEDIUM
  acceptance:
    - id: J38-P1
      check: auto
      text: >-
        母卡已标 COMPLETED（Tina 拍板选 B 闭合）；施工仅以已授权子卡为准；不得按本母卡开工。
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/specs/development-tasks-active.md
      - docs/ledger/blueprint-fine-layer-impl-split-brief.md
    readonly_paths:
      - docs/specs/development-tasks-completed.md
  verification:
    commands:
      - { alias: docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    本卡已拆分并闭合。J.38a / J.38b / J.38c / J.38d / J.38e 均已 COMPLETED（子卡全交付）；
    Tina 拍板选 B：SPLIT→COMPLETED。J.9b 已由 J.38d 吸收，不另立卡。
  touches:
    - {
        path: docs/specs/development-tasks-active.md,
        change: modify,
        why: 母卡 COMPLETED 闭合与子卡登记,
        symbols: [],
      }
  interfaces: []
  test_plan:
    - {
        acceptance_id: J38-P1,
        test_path: tests/unit/docs-check.test.ts,
        level: unit,
        debt: "母卡 COMPLETED 闭合；门禁 npm run check:docs",
      }
governance:
  spec_refs:
    - docs/ledger/blueprint-fine-layer-impl-split-brief.md
    - docs/ledger/blueprint-fine-layer-spec-brief.md
    - docs/specs/development-tasks-completed.md
  depends_on:
    - { id: TASK-J.37, kind: hard }
  code_facts:
    - {
        ref: "docs/ledger/blueprint-fine-layer-impl-split-brief.md:42-50",
        note: "依赖序 A→B / A→C / C→D；E 软依赖 A",
      }
  non_goals:
    - 本卡已拆分并闭合，不再作为施工依据；不得按本卡开工
    - 不另立 J.9b（已由 J.38d 吸收）
    - 不接活发送；不实现 §3.3；不开工 CI.2；不立 J.41 终态规格
  fail:
    - 在子卡未授权时按本母卡开工
    - 另立 J.9b 与 J.38d 双开
  estimate: L
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
  delivered: { pr: 312, commit: 7efb1f7ec1bc05968b330c166c81d0bf19422b41 }
```

<a id="task-j.38a"></a>

#### 【Task J.38a】细模型可选加层：类型与 SSOT 派生/回写`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#298](https://github.com/he18718143986-design/IDE/pull/298) squash `8cabadcdcc43aaf481190a77f63521e4f4611d9a`；完工回写 P-238）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.38a) §3.4ax。诚实口径：**细模型类型与派生/回写纯函数已交付，中栏投影/附录 C 壳/真图/建议层未做（B–E 待立卡）**。

<a id="task-j.38b"></a>

#### 【Task J.38b】五字段投影加层接入中栏`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#301](https://github.com/he18718143986-design/IDE/pull/301) squash `cb37efefc58eb6dee28a6af1703c0cf307f51134`；完工回写 P-240）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.38b) §3.4ay。诚实口径：**五字段中栏投影已交付，附录 C 壳/真图/建议层未做（C–E 待立卡）、客户端字面同形未做（另立不决）**。

<a id="task-j.38c"></a>

#### 【Task J.38c】附录 C 投影壳并轨（复用 C.10q 三占位）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#304](https://github.com/he18718143986-design/IDE/pull/304) squash `d2e2b83804946a624a5638b5c125d1891e376227`；完工回写 P-242）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.38c) §3.4az。诚实口径：**附录 C 投影壳已交付（空态合法、无真渲染），真图归 D 硬等 J.9b、建议层归 E 待立卡**。

<a id="task-j.38e"></a>

#### 【Task J.38e】测试目标建议层（`ai_inferred`）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#307](https://github.com/he18718143986-design/IDE/pull/307) squash `6d7faca20890bf8421942808c91d3b072dbac41d`；完工回写 P-244）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.38e) §3.4ba。诚实口径：**测试目标建议层已交付（一律 `ai_inferred`、缺省不生成、不进 `can_merge`）**；真图见 [`TASK-J.38d`](./development-tasks-completed.md#task-j.38d)（P-248 COMPLETED）。

<a id="task-j.38d"></a>

#### 【Task J.38d】真图渲染 `renderSchemeDiagrams`（吸收 J.9b / V-07）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#312](https://github.com/he18718143986-design/IDE/pull/312) squash `7efb1f7ec1bc05968b330c166c81d0bf19422b41`；修卡 P-247 / [#311](https://github.com/he18718143986-design/IDE/pull/311)；完工回写 P-248）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.38d) §3.4bb。诚实口径：**真图渲染已交付（确定性三图挂 C 壳），J.9b/V-07 债清**；母卡子卡全交付，闭合另拍板。

### 3.4m 目标态可反哺第一批（2026-11-20 · 立卡 P-251 · 完工回写 P-252）

> **立卡说明（2026-11-20 · P-251）**：Tina 审过卡面后授权立卡。本条当时只立 `TASK-J.41b` 为 `[NEW_TASK]`，估算 M。立卡说明保留作溯源。

<a id="task-j.41b"></a>

#### 【Task J.41b】目标态可反哺项第一批（文档口径 + 两条存证）`[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#318](https://github.com/he18718143986-design/IDE/pull/318) squash `6f2ec657101983d0f263f0a80f8d0225244fa4c6`；完工回写 P-252）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.41b) §3.4bc。诚实口径：**可反哺项第一批已交付（文档口径五条 + 白话哈希存证 + escalation_missed 记录 + 五类↔八类对照表）**。R18 已拍板：不反哺（P-254）。R23 仍未施工，单独评估。

### 3.4n daemon 路由拆分第一批（2026-11-21 · 立卡 P-256 · 完工 P-258）

<a id="task-j.42"></a>

#### 【Task J.42】daemon 路由拆分第一批：合同内联段抽出 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#324](https://github.com/he18718143986-design/IDE/pull/324) squash `b331cd42efc7332b482ee57b692cfb47f9c40f85`；修卡 P-257；完工回写 P-258）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.42) §3.4bd。诚实口径：**合同内联段已抽出至 `daemon/http/contract-routes.ts`，行为不变（状态码/错误码/正则顺序/字段读写时机保持），Console/第二批/front-door 未动**。

### 3.4o Windows 白名单路径分隔符归一化（2026-11-21 · 立卡 P-259 · 完工 P-260）

<a id="task-j.43"></a>

#### 【Task J.43】Windows 白名单路径分隔符归一化 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#329](https://github.com/he18718143986-design/IDE/pull/329) squash `32bdab937c24d0420fd0487d802aab328a9f3eef`；立卡 P-259；完工回写 P-260）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.43) §3.4be。诚实口径：**Windows 白名单路径分隔符已归一化（`split(path.sep).join("/")`），cli-host 静态禁令 19 条反斜杠红消除（Windows Unit 17 文件 30 项 → 16 文件 28 项），其余 Windows 存量失败未动**。

### 3.4p 有钥匙就注入意图编译器模型客户端（2026-11-21 · 立卡 P-263 · 完工 P-264）

<a id="task-j.45"></a>

#### 【Task J.45】有钥匙就注入意图编译器模型客户端 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#334](https://github.com/he18718143986-design/IDE/pull/334) squash `92e5a63c43ed4d174a65efc4b12264c974aef258`；立卡 P-263；完工回写 P-264）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.45) §3.4bf。诚实口径：**有钥匙时注入意图编译器模型客户端已交付（常驻客户端 + 显式 hasModelKey + generate 内重读钥匙），无钥匙保持离线不产方案；端到端浏览器验证未做**。

### 3.4q 编译器模型失败留下原因原文（2026-11-22 · 立卡 P-265 · 完工 P-266）

<a id="task-j.46"></a>

#### 【Task J.46】编译器模型失败留下原因原文 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#337](https://github.com/he18718143986-design/IDE/pull/337) squash `0ff3419aa4729e183c0cfb9ce070fb4daa97c77c`；立卡 P-265；完工回写 P-266）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.46) §3.4bg。诚实口径：**编译器模型失败已透出原因原文（`client_detail`，钥匙抹为 `[REDACTED]`），原因码保留在 `detail`；失败仍不写台账；端点选择/重试/baseURL 未动；`multi-worktree-cross-talk` 间歇性失败（STALE/PASSED）与本卡无关、未修**。

### 3.4r 确认门禁标题不足：诊断与修复（2026-11-22 · 立卡 P-268 · 完工 P-269）

<a id="task-j.47"></a>

#### 【Task J.47】确认门禁标题不足：诊断与修复 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#342](https://github.com/he18718143986-design/IDE/pull/342) squash `1dfac26986eb13c9a48817d9818788fbc0f13ab5`；立卡 P-268；完工回写 P-269）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.47) §3.4bh。诚实口径：**组装兜底注入 `set_title` 已交付（模块名优先、quotes 兜底、已有不重复），门禁阈值未动；J47-P4 已销（P-274）：真钥匙实测 HEAD `bcf8b08`，`scheme-confirm` 的 `disabled` 为 `false`；判定用生产同一套逻辑（无同源静态页，非 DOM 点击）；未点按钮、未冻结**。

### 3.4s 第二轮生成 schema 嵌套 anyOf 缺 type（2026-11-23 · 立卡 P-270 · 完工 P-271）

<a id="task-j.48"></a>

#### 【Task J.48】第二轮生成 schema 嵌套 anyOf 缺 type 修复 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#346](https://github.com/he18718143986-design/IDE/pull/346) squash `3a68a813b8a0e703a1687db51b125abe9139b6e4`；立卡 P-270；完工回写 P-271）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.48) §3.4bi。诚实口径：**嵌套 `anyOf` 缺 `type` 已修（一层联合三支带 `type`，接受值不变：现有 id/`new:` id/`null`），`enumOrNever` 对外契约未动；真钥匙复测不在本卡，J47-P4 已销（P-274）**。

### 3.4t 空补丁时用台账里已有模块名补 set_title（2026-11-23 · 立卡 P-272 · 完工 P-273）

<a id="task-j.49"></a>

#### 【Task J.49】空补丁时用台账里已有模块名补 set_title `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#349](https://github.com/he18718143986-design/IDE/pull/349) squash `b4fecdc09396c1b3654a0fcb8e9d7354d51b8a11`；立卡 P-272；完工回写 P-273）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.49) §3.4bj。诚实口径：**空补丁时台账已有合格模块但标题空则补 `set_title` 已交付（编译循环层读 `state.draft`，六参签名未动）；真钥匙复测不在本卡，J47-P4 已销（P-274）**。

### 3.4u 按评估 i 修复计划环节（2026-11-23 · 立卡 P-277 · P-278 再拆 J.50a · P-280 修卡 J.50a-2 · P-281 完工回写 J.50a-2 · P-282 完工回写 J.50b）

> **拆卡说明（2026-11-23 · P-277 / P-278）**：Tina 授权按评估 i 立施工卡（t1349u）。范围必须含 PAB 处理，并写清 `ReadyPabView` 怎么来，不能只接线分解。评估正文未给估算；整包含 PAB 最小生产路径与「确认方案」拆开，估算 L，按 R-11 先拆再开工。母卡 **`TASK-J.50`** 标 `[SPLIT]`，只追溯，**不再作为施工依据**。P-278（t1359u）再按 R-11 把 **`TASK-J.50a`** 拆为 **`TASK-J.50a-1`**（PAB 落盘与读取，估算 S）与 **`TASK-J.50a-2`**（资格判定 + 生成 + 投影 + 接线，估算 M，硬依赖 J.50a-1）；**`TASK-J.50a`** 改 `[SPLIT]`，只追溯，**不再作为施工依据**。施工链：[`TASK-J.50a-1`](./development-tasks-completed.md#task-j.50a-1)（已 `[COMPLETED]`，完工回写 P-279）→ [`TASK-J.50a-2`](./development-tasks-completed.md#task-j.50a-2)（已 `[COMPLETED]`，施工 #359 `13c29a97`，完工回写 P-281）→ [`TASK-J.50b`](./development-tasks-completed.md#task-j.50b)（已 `[COMPLETED]`，施工 #361 `f69d026`，完工回写 P-282）。依据 [`../ledger/adr0015-plan-step-fix-assessment.md`](../ledger/adr0015-plan-step-fix-assessment.md) 与 [`../ledger/adr0015-plan-step-breakpoint.md`](../ledger/adr0015-plan-step-breakpoint.md)。P-280（t1368u）修订 J.50a-2：完整 PAB 文档落盘、digest 可对落盘内容复算。P-281：J.50a-2 已 `[COMPLETED]`。P-282：J.50b 已 `[COMPLETED]`。先前对 J.50a 的施工授权已被本拆分取代。

<a id="task-j.50"></a>

#### 【Task J.50】ADR-0015 计划环节按评估 i 修复（母卡）`[SPLIT]`

```yaml task-card
id: TASK-J.50
status: SPLIT
contract:
  intent:
    title: ADR-0015 计划环节按评估 i 修复（母卡）
    description: >-
      按 P-276 评估候选 i，让「确认方案」只冻结并开始规划，先出计划/地图，
      再按合同桩确认开工。落地必须同时处理 PAB，不能只接线分解。
      整包估算 L，已按 R-11 拆为 J.50a / J.50b；P-278 再把 J.50a
      拆为 J.50a-1 / J.50a-2。本母卡不再作为施工依据。
    risk_level: MEDIUM
  acceptance:
    - id: J50-P1
      check: auto
      text: >-
        母卡已拆为 J.50a / J.50b，且 J.50a 已再拆为 J.50a-1 / J.50a-2；
        本母卡不再作为施工依据；不得按本母卡开工。
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/specs/development-tasks-active.md
    readonly_paths:
      - docs/ledger/adr0015-plan-step-fix-assessment.md
  verification:
    commands:
      - { alias: docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    本母卡不施工。施工链为 J.50a-1 → J.50a-2 → J.50b：J.50a-1 先做
    PAB 落盘与读取；J.50a-2 再做资格判定、零模型生成、ReadyPabView
    投影与分解接线；J.50b 把底部「确认方案」拆成「冻结并开始规划」，
    地图「确认开工」继续签署并拉 Worker。
  touches:
    - {
        path: docs/specs/development-tasks-active.md,
        change: modify,
        why: 母卡拆分与子卡登记,
        symbols: [],
      }
  interfaces: []
  test_plan:
    - {
        acceptance_id: J50-P1,
        test_path: tests/unit/docs-check.test.ts,
        level: unit,
        debt: "母卡已拆分；门禁 npm run check:docs",
      }
governance:
  spec_refs:
    - docs/ledger/adr0015-plan-step-fix-assessment.md
    - docs/ledger/adr0015-plan-step-breakpoint.md
    - docs/adr/0015-contract-as-unit-of-delivery.md
    - docs/adr/0019-project-architecture-baseline.md
    - docs/specs/project-architecture-baseline.md
  depends_on: []
  code_facts:
    - {
        ref: "docs/ledger/adr0015-plan-step-fix-assessment.md:13-57",
        note: "评估建议候选 i，落地必须同时面对 PAB；施工链为 J.50a-1 → J.50a-2 → J.50b",
      }
  non_goals:
    - 本母卡不改任何产品代码
    - 不改 ADR
  fail:
    - 把本母卡当作施工依据并直接改产品代码
  adr_revisions: []
  defaults: []
  open_questions: []
  estimate: L
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

- **立卡说明（2026-11-23 · P-277）**：Tina 授权立卡（t1349u）。基线 `86128d241e1c5dab616a1a37871f0ba126ec0e3e`（[#353](https://github.com/he18718143986-design/IDE/pull/353) P-276）。**立卡 ≠ 开工**；先审施工方案再授权动代码。
- **拆分说明（2026-11-23 · P-278）**：Tina 授权按 R-11 再拆 J.50a（t1359u）。施工链改为 J.50a-1 → J.50a-2 → J.50b。本母卡仍只追溯，不作为施工依据。

<a id="task-j.50a"></a>

#### 【Task J.50a】PAB 最小生产路径：产出并可向分解器提供 ReadyPabView（母卡）`[SPLIT]`

```yaml task-card
id: TASK-J.50a
status: SPLIT
contract:
  intent:
    title: PAB 最小生产路径：产出并可向分解器提供 ReadyPabView（母卡）
    description: >-
      原卡范围是密封之后为具备资格的 standard 单模块提供 minimal ready
      PAB 生产路径，投影 ReadyPabView 并在分解接口未传入 pab 时从仓库
      读取。P-278 已按 R-11 拆为 J.50a-1（落盘与读取）与 J.50a-2（资格
      判定、生成、投影与接线）。本母卡只作追溯，不再作为施工依据。
      先前对 J.50a 的施工授权已被本拆分取代。立卡 ≠ 开工。
    risk_level: MEDIUM
  acceptance:
    - id: J50a-P0
      check: auto
      text: >-
        母卡已拆为 J.50a-1 / J.50a-2，不再作为施工依据；不得按本母卡开工。
        原 J50a-P1～P5 已改挂到子卡（落盘/归档/读取与格式消费为 J50a1-P*，
        资格判定、生成、投影与接线为 J50a2-P*）。
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/specs/development-tasks-active.md
    readonly_paths:
      - docs/specs/project-architecture-baseline.md
      - docs/ledger/adr0015-plan-step-fix-assessment.md
  verification:
    commands:
      - { alias: docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    本母卡不施工。J.50a-1 只做 architecture-baseline-store 的落盘、修订
    归档与读取，格式必须按现有 PAB 规格并可被 ReadyPabView 消费。
    J.50a-2 再做资格判定、零模型生成、从落盘结果投影 ReadyPabView，
    以及 server.ts 薄接线（含 decompose 在 body.pab 为空时经 J.50a-1
    读仓库）。J.50b 硬依赖 J.50a-2，不再挂本母卡。
  touches:
    - {
        path: docs/specs/development-tasks-active.md,
        change: modify,
        why: 母卡改 SPLIT 并登记子卡,
        symbols: [],
      }
  interfaces: []
  test_plan:
    - {
        acceptance_id: J50a-P0,
        test_path: tests/unit/docs-check.test.ts,
        level: unit,
        debt: "母卡已拆分；门禁 npm run check:docs",
      }
governance:
  spec_refs:
    - docs/specs/project-architecture-baseline.md
    - docs/adr/0019-project-architecture-baseline.md
    - docs/ledger/adr0015-plan-step-fix-assessment.md
    - docs/specs/project-decomposition.md
  depends_on: []
  code_facts:
    - {
        ref: "daemon/supervisor/decomposer/decompose.ts:26-32",
        note: "ReadyPabView 最小字段；完整 PAB Schema 不在本母卡一次做完",
      }
    - {
        ref: "docs/specs/project-architecture-baseline.md:45-45",
        note: "落盘路径与修订归档目录；由 J.50a-1 承接",
      }
  non_goals:
    - 本母卡不改任何产品代码
    - 不改 ADR
  fail:
    - 把本母卡当作施工依据并直接改产品代码
  adr_revisions: []
  defaults: []
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

- **背景**：P-276 评估写明，只接线 `decompose`、不处理 ready 架构基线，会立刻遇到 `E_PAB_NOT_READY`。分解器要的是 `ReadyPabView`；现有 `/api/baseline` 只是参考基线。L.8 只留下最小视图，完整 PAB Schema 仍属后续。
- **取舍**：只做 `minimal` 资格内的零模型路径与落盘/投影；full/large 与完整 Schema 另案。不把参考基线改造成架构基线。
- **立卡说明（2026-11-23 · P-277）**：Tina 授权立卡（t1349u），并要求写清 PAB 怎么来。基线 `86128d241e1c5dab616a1a37871f0ba126ec0e3e`（[#353](https://github.com/he18718143986-design/IDE/pull/353) P-276）。**立卡 ≠ 开工**。
- **拆分说明（2026-11-23 · P-278）**：Tina 授权按 R-11 再拆（t1359u）。本母卡改 `[SPLIT]`，只作追溯，不再作为施工依据；先前施工授权已被取代。原卡面门禁改挂如下，不删除历史范围：
  - 原 J50a-P5（旧版不覆盖 / 修订归档）以及落盘、读取 → [`TASK-J.50a-1`](#task-j.50a-1) 的 J50a1-P1～P3
  - 原 J50a-P1（生成并投影）、J50a-P2（decompose 读取）、J50a-P3（`/api/baseline` 不得充当）、J50a-P4（不具备资格则失败关闭）→ [`TASK-J.50a-2`](#task-j.50a-2) 的 J50a2-P1～P5；P-280 另增 J50a2-P6（完整文档落盘 / digest 可复算）
  - 原 writable_paths：`daemon/project/architecture-baseline-store.ts` 与 `tests/daemon/architecture-baseline-store.test.ts` 归 a-1；`daemon/supervisor/pab/minimal-ready-pab.ts`、`daemon/server.ts` 与 `tests/daemon/plan-decompose-pab-fallback.test.ts` 归 a-2。P-280：J.50a-2 的 `writable_paths` 增补 `daemon/project/architecture-baseline-store.ts`（完整 PAB 文档落盘 / digest 可复算；不改已交付读取/归档/不可改写语义）

<a id="task-j.50a-1"></a>

#### 【Task J.50a-1】PAB 落盘与读取 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#356](https://github.com/he18718143986-design/IDE/pull/356) squash `21237298c48d4327d396d8b36b999b656f5e76c1`；立卡 P-278；完工回写 P-279）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.50a-1) §3.4bk。诚实口径：**PAB 落盘/归档/读取 store 已交付（格式锚定现有 PAB 规格，`ReadyPabView` 类型直接复用 `decompose.ts`，digest 由调用方写入本卡原样落盘不发明哈希，`E_PAB_REVISION_EXISTS` 失败关闭不覆盖）；资格判定/生成/`decompose` 接线在 J.50a-2**。

<a id="task-j.50a-2"></a>

#### 【Task J.50a-2】资格判定 + 生成 + 投影 + 接线 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#359](https://github.com/he18718143986-design/IDE/pull/359) squash `13c29a97be9d0e0d242e10c39db05283ce7da207`；立卡 P-278；修卡 P-280；完工回写 P-281）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.50a-2) §3.4bl。诚实口径：**资格判定 + minimal ready PAB 完整落盘 + decompose 回退接线已交付（digest 可对落盘内容复算、`/api/baseline` 契约未动、`E_PAB_NOT_READY` 带白话原因、`ensure-minimal` 入口需鉴权）；『确认方案』拆分与地图确认开工在 J.50b；端到端闭环未宣称**。

<a id="task-j.50b"></a>

#### 【Task J.50b】确认方案只冻结并开始规划，再按合同确认开工 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#361](https://github.com/he18718143986-design/IDE/pull/361) squash `f69d026427792db3376da77dd089db09aa072947`；立卡 P-277；完工回写 P-282）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.50b) §3.4bm。诚实口径：**『确认方案』已拆分为冻结+规划（C.22 到 `FREEZE_SNAPSHOT` 后接 PAB 生产与分解刷新地图，不签署不 `runWorker`），地图『确认开工』按合同桩签署开工；不具备资格白话失败关闭；端到端闭环未宣称，试玩与合入不在本卡**。

### 3.4v 资格判定读错方案来源（J.51 · 完工回写 P-284 · 正文已迁）

<a id="task-j.51"></a>

#### 【Task J.51】资格判定读错方案来源 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#364](https://github.com/he18718143986-design/IDE/pull/364) squash `fa1ee4578ba1d50b788a33d3baad7d016202e4e6`；立卡 P-283；完工回写 P-284）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.51) §3.4bn。诚实口径：**资格判定改读台账与密封快照已交付（内容读 `state.draft`、密封证明用匹配已冻结快照或台账 `frozen=true`、请求体投影忽略、判定表一行未改）；真钥匙复测不在本卡，端到端闭环未宣称**。

### 3.4w decompose 方案来源未统一（J.52 · 完工回写 P-288 · 正文已迁）

<a id="task-j.52"></a>

#### 【Task J.52】decompose 方案来源未统一 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#367](https://github.com/he18718143986-design/IDE/pull/367) squash `1d022acaca5e653650b0968074dd0a5266800be7`；立卡 P-286；修卡 P-287；完工回写 P-288）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.52) §3.4bo。诚实口径：**decompose 入口改读密封台账方案已交付（与资格判定同一 `loadSealedLedgerSchemeForMinimalPab` 来源、请求体投影忽略、`decompose()` 内部分支与判定表未改）；真钥匙复测不在本卡，端到端闭环未宣称**。

### 3.4x 生成器补写验收（J.53 · 完工回写 P-291 · 正文已迁）

<a id="task-j.53"></a>

#### 【Task J.53】生成器补写验收（few-shot + 编译循环窄兜底 + 人工补录） `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#372](https://github.com/he18718143986-design/IDE/pull/372) squash `6c0a2fbc22bd3b7bfde62c27ce702cc75bddd820`；立卡 P-290；完工回写 P-291）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.53) §3.4bp。诚实口径：**few-shot 与编译循环补写验收已交付（例 1 补可检查验收、空验收窄兜底 `ai_inferred`、已冻结不注入）；冻结前校验非空在 J.54；端到端闭环未宣称**。

### 3.4y 冻结前校验验收非空（J.54 · 完工回写 P-294 · 正文已迁）

<a id="task-j.54"></a>

#### 【Task J.54】冻结前校验验收非空（确认谓词 + 冻结入口再拦） `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#375](https://github.com/he18718143986-design/IDE/pull/375) squash `6ea454c6fe535dc1272900989b699b54e7b3a51f`；立卡 P-290；修卡 P-292；修卡 P-293；完工回写 P-294）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.54) §3.4bq。诚实口径：**冻结前校验验收非空已交付（确认谓词与冻结入口双拦、白话『方案还没有验收标准，先补一条再冻结』、空验收 4xx 不写快照不给 201、按钮禁用同白话）；端到端闭环未宣称**。

### 3.4z 开工确认读快照的编号错位（J.55 · 完工回写 P-297 · 正文已迁）

<a id="task-j.55"></a>

#### 【Task J.55】开工确认读快照的编号错位 `[COMPLETED · 正文已迁]`

> 本卡已 **COMPLETED**（施工 [#380](https://github.com/he18718143986-design/IDE/pull/380) squash `05e6f4e7909b0cf721c684a0b66b681daca794a9`；立卡 P-296；完工回写 P-297）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.55) §3.4br。诚实口径：**开工确认按 `scheme_id`+修订号定位已冻结快照已交付（合同绑定写规划编号、多份内容不同仍 409 不自动挑、快照不可改写语义未改）；端到端闭环未宣称**。

### 3.4bs Worker 解析失败落盘原文特征（J.56 · 完工回写 P-301 · 正文已迁）

<a id="task-j.56"></a>

> 本卡已 **COMPLETED**（施工 [#385](https://github.com/he18718143986-design/IDE/pull/385) squash `3529009b1f51fdc6adf207762f9838698185e502`；立卡 P-300；完工回写 P-301）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.56) §3.4bs。诚实口径：**Worker 解析失败落盘原文特征已交付（纯函数特征抽取、失败先记日志再原样抛出、禁完整原文与密钥）；只做可观测性未修解析，端到端闭环未宣称**。

### 3.4bt Worker 提示词约束只输出 JSON、禁止工具调用标记（J.57 · 完工回写 P-304 · 正文已迁）

<a id="task-j.57"></a>

> 本卡已 **COMPLETED**（施工 [#389](https://github.com/he18718143986-design/IDE/pull/389) squash `fed205a5805f41bc3516249be16d12bbfefaeb08`；立卡 P-303；完工回写 P-304）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.57) §3.4bt。诚实口径：**Worker 提示词约束只输出 JSON、禁止工具调用标记已交付（输出契约与首轮/重试提示锁 JSON-only、角色与边界/可用工具/known_limitations 改写、generateObject 形状与模型 id 未改）；真钥匙复测不在本卡，端到端闭环未宣称**。

### 3.4bu 核销展开 target_files 通配符（J.58 · 完工回写 P-308 · 正文已迁）

<a id="task-j.58"></a>

> 本卡已 **COMPLETED**（施工 [#394](https://github.com/he18718143986-design/IDE/pull/394) squash `025cdb01e62f81e7ef86e46595c49f5873f383f7`；立卡 P-307；完工回写 P-308）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.58) §3.4bu。诚实口径：**核销展开 `target_files` 通配符已交付（判定侧纯函数 + 采证侧磁盘遍历展开、字面路径行为不变、`E_FILES_NOT_WRITTEN` 白话不变、范围检查未改）；真钥匙复测不在本卡，端到端闭环未宣称**。

### 3.4bv 官方核销解析产品 CLI 并按 J.56 口径记录命令片段（J.59 · 完工回写 P-311 · 正文已迁）

<a id="task-j.59"></a>

> 本卡已 **COMPLETED**（施工 [#398](https://github.com/he18718143986-design/IDE/pull/398) squash `e7e5ca673b2fdf98eceed8c40c09dfe0e68b4787`；立卡 P-310；完工回写 P-311）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.59) §3.4bw。诚实口径：**官方核销把产品 CLI `stagent` 解析到当前 Daemon 入口已交付（`E_COMMAND_NOT_RESOLVED`/`E_COMMAND_SPAWN_FAILED` 独立错误码、片段按 J.56 口径落 `daemon.jsonl`、注入三文件零 diff）；真钥匙复测不在本卡，端到端闭环未宣称**。

### 3.4bx 计划节点目标与 Worker 实际产出对齐（J.60 · 完工回写 P-315 · 正文已迁）

<a id="task-j.60"></a>

> 本卡已 **COMPLETED**（施工 [#403](https://github.com/he18718143986-design/IDE/pull/403) squash `5173e8ece9e0391c0b893ba61284094ae04ed0b5`；立卡 P-314；完工回写 P-315）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.60) §3.4bx。诚实口径：**提案侧按验收命令能力过滤纯脚手架/配置类目标已交付（九条 `baseline-*` 下 14 条绿野模板只剩 4 个真实产物节点；有 `npm typecheck` 保留 `tsconfig*`、有 `npm test` 保留 vitest/vite config）；核销侧四个只读文件零 diff，`E_FILES_NOT_WRITTEN` 与判定顺序未改；真钥匙复测不在本卡验收，端到端闭环未宣称**。补充事实：既有图在 J.60 之前生成，节点目标仍是旧形态，重启 Daemon 不会重建图——见 [`../ledger/j60-n3-retest-after-merge.md`](../ledger/j60-n3-retest-after-merge.md)。

### 3.4by 既有任务图目标迁移：重新派生 + 空目标节点退役 + 依赖重接（J.61 · 完工回写 P-318 · 正文已迁）

<a id="task-j.61"></a>

> 本卡已 **COMPLETED**（施工 [#407](https://github.com/he18718143986-design/IDE/pull/407) squash `cd28cc078e3f78381907039b853ca5c22f4b28c4`；立卡 P-317；完工回写 P-318）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.61) §3.4by。诚实口径：**既有图节点目标按 J.60 规则迁移已交付（空目标节点删除 + 依赖重接、已点亮状态保留）；真机迁移结果另记 [`../ledger/j61-graph-targets-migration.md`](../ledger/j61-graph-targets-migration.md)，端到端闭环未宣称**。

### 3.4bz execute 路径解析产品 CLI（J.62 · 完工回写 P-322 · 正文已迁）

<a id="task-j.62"></a>

> 本卡已 **COMPLETED**（施工 [#412](https://github.com/he18718143986-design/IDE/pull/412) squash `a05b5bf6b96b53e77325ea07e8cd9b17cb967881`；立卡 P-321；完工回写 P-322）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-j.62) §3.4ca。诚实口径：**execute 命令路径解析产品 CLI 已交付（白名单前置 + 威胁守卫后解析、复用 J.59 错误码、零漂移）；真钥匙复测不在本卡，端到端闭环未宣称**。

### 3.4cb Evidence / Merge 失败关闭与全量候选 Scope 审计（P0-1 / P0-2 · 立卡 P-324 · P0-1 完工回写 P-325 · P0-2 完工回写 P-326 · 正文均已迁出）

> **立卡说明（2026-11-26 · P-324）**：授权来源为 Tina 本轮审批（四项修改全部采纳，按修订后规格立卡；DoD 修订版原文由审批方在本轮重述，「以此为准」）。操作者由我执行。纯 docs 立卡，**立卡 ≠ 开工**，不改产品代码。两卡同一份 docs PR。顺序锁定：**P0-1 先行、独立审查验收；P0-2 待 P0-1 完成后实施**。P0-3（容器强制）与 P0-4（独立验收）**本轮不立卡**，挂账见 [`../ledger/README.md`](../ledger/README.md) 开放项，待两卡落地后重新评估。
>
> **卡号说明**：审批称 `TASK-P0-1` / `TASK-P0-2`。docs 门禁卡号正则为 `^TASK-[A-Z0-9]+(\.[0-9a-z-]+)*$`（`scripts/docs-check/checks.ts:31`），不接受 `-1` 后缀（`P0-1` 会被 `card-schema` 判 error）；卡头落为 **`TASK-P0.1`** / **`TASK-P0.2`**，与审批的 P0-1 / P0-2 一一对应、语义同一。未改门禁脚本。
>
> **审批边界（两卡共用，逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。施工完成后仍需：独立审查实现与测试、负向测试实跑、全量回归、新增绕过路径检查、Evidence 与 Merge 实际裁决行为确认。施工 PR 全绿报授权，Windows 存量失败按先例报 `UNSTABLE`；范围外文件要动就停工修卡。

<a id="task-p0.1"></a>

> `TASK-P0.1` 已 **COMPLETED**（施工 [#418](https://github.com/he18718143986-design/IDE/pull/418) squash `dc225a051d2ca9bdeed575fd2b242ad177b6ea26`；立卡 P-324；完工回写 P-325）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.1) §3.4cc。诚实口径：**Evidence/Merge 失败关闭已交付（控制模式与合同版本双重封锁、候选提交绑定重核、负向测试实跑含反证）；独立审查验收已完成，P0 风险未宣称解除**。`GATEWAY_ENFORCED`/`SANDBOX_ENFORCED` 字符串仍不构成执行受控的真实性证明（SandboxWitness 深层验证属 P0-3，本轮不立卡）；Sandbox 放行不被误认为容器级合同权限审计已完成。`TASK-P0.2` 已由 PR #420 交付并迁入 completed；本节保留两卡共用立卡说明与审批边界。

<a id="task-p0.2"></a>

> `TASK-P0.2` 已由 PR [#420](https://github.com/he18718143986-design/IDE/pull/420) squash `bf8d3b9ca1fd1247fe861953e14618b3c969de2c` 交付并完工回写（P-326）；正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.2) §3.4cd。全量候选变更 Scope 审计已交付；P0 风险未宣称解除。此处保留立卡说明与审批边界。

---

### 3.4cc 生产 Daemon 容器装配与测试完整性防护（P0-3a / P0-4 · 立卡 P-327 · P0-3a 完工回写 P-329 · 正文已迁出）

> **立卡说明（2026-11-26 · P-327）**：授权来源为 Tina 本轮审批（四项修正全部采纳：P0-3a 装配落点 `server.ts:639` 传 `containerHost`；`STAGENT_DISABLE_CONTAINER=1` 运维逃生门落 WARNING 且如实记档不得冒认；`verifySandboxWitness` 断言 `via === "exit"`/`worktree_root`/`host_kind`，`exit_code` 只记不断言；P0-4 复用已有 `test-integrity.ts` 与 `tests_modified`；基线重跑三边界定死且环境不可用记 `E_TEST_BASELINE_UNAVAILABLE`；`allow_baseline_test_mutation` 显式豁免进 Evidence 留痕可审计；授权立卡）。操作者由我执行。纯 docs 立卡，**立卡 ≠ 开工**，不改产品代码。两卡同一份 docs PR。
>
> **施工顺序锁定**：P0-3a 与 P0-4 无硬依赖可并行，但建议 **P0-3a 先行**（改动面更集中）。P0-3b（容器文件系统 Scope 强制挂载，L）**继续挂账**，待 P0-3a 落地后再评。
>
> **审批边界（两卡共用，逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。施工完成后仍需：独立审查实现与测试、负向测试实跑、全量回归、新增绕过路径检查、Evidence 与 Merge 实际裁决行为确认。施工 PR 全绿报授权，Windows 存量失败按先例报 `UNSTABLE`；范围外文件要动就停工修卡。

<a id="task-p0.3a"></a>

> `TASK-P0.3a` 已 **COMPLETED**（施工 [#424](https://github.com/he18718143986-design/IDE/pull/424) squash `5de16ebe326f7e8614ceb3fefd3494cba35400a6`；立卡 P-327；修订 P-328；完工回写 P-329）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.3a) §3.4ce。诚实口径：**生产 Daemon 容器装配与 SandboxWitness 落盘/深层断言已交付（双重校验 fail-closed、逃生门如实记档）；P0 风险未宣称解除**。此处保留两卡共用立卡说明与审批边界；`TASK-P0.4` 仍为 `[NEW_TASK]` 未开工。

<a id="task-p0.4"></a>

> `TASK-P0.4` 已 **COMPLETED**（施工 [#426](https://github.com/he18718143986-design/IDE/pull/426) squash `191779e06e47097bf644a22f376042066197ae97`；立卡 P-327；完工回写 P-330）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.4) §3.4cf。诚实口径：**测试篡改拦截与基线独立重跑已交付（默认 fail-closed、三边界、豁免留痕、merger 独立核验）；P0 风险未宣称解除**。此处保留两卡共用立卡说明与审批边界；P0-3b 容器文件系统 Scope 强制挂载（估算 L）继续挂账待评估。

---

### 3.4cd 容器文件系统 Scope 强制挂载：纯函数计算与执行接入（P0-3b-1 / P0-3b-2 · 立卡 P-333）

> **立卡说明（2026-11-26 · P-333）**：授权来源为 Tina 拍板立卡拆分（方案拍板：两阶段挂载 + 宿主侧占位文件 + `.git` tmpfs 遮蔽；拆两张卡 `TASK-P0.3b-1` 与 `TASK-P0.3b-2`，估算均 M，硬依赖 P0.3b-1 → P0.3b-2；DoD 按方案八条 + 拍板写入；审批边界逐字写入；`writable_paths`/`readonly_paths` 按预估清单落卡，施工中超范围即停工修卡）。操作者由我执行。纯 docs 立卡，**立卡 ≠ 开工**，不改产品代码。两卡同一份 docs PR。
>
> **施工顺序锁定**：硬依赖 `TASK-P0.3b-1` → `TASK-P0.3b-2`。必须先完成 P0.3b-1 挂载规格生成纯函数、校验、宿主侧占位与单测，经审查验收合入后，再开工 P0.3b-2 执行接入。
>
> **审批边界（两卡共用，逐字写入）**：本审批不是代码合并批准，也不是 P0 风险解除声明。施工完成后仍需：独立审查实现与测试、负向测试实跑、全量回归、新增绕过路径检查、Evidence 与 Merge 实际裁决行为确认。施工 PR 全绿报授权，Windows 存量失败按先例报 UNSTABLE；范围外文件要动就停工修卡。

<a id="task-p0.3b-1"></a>

> `TASK-P0.3b-1` 已 **COMPLETED**（施工 [#432](https://github.com/he18718143986-design/IDE/pull/432) squash `dec17e1947f0948ee4cbd8f0a7c5a476464554d1`；立卡 P-333；完工回写 P-334）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.3b-1) §3.4cg。诚实口径：**容器挂载规格纯函数与宿主占位已交付（根只读+逐路径读写+`.git` 遮蔽+fail-closed 校验）；执行接入属 P0.3b-2 未做，P0 风险未宣称解除**。此处保留两卡共用立卡说明与审批边界。

---

<a id="task-p0.3b-2"></a>

> `TASK-P0.3b-2` 已 **COMPLETED**（施工 [#434](https://github.com/he18718143986-design/IDE/pull/434) squash `0a92eb773962f5d60189463883be589bd187b8be`；立卡 P-333；完工回写 P-335）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.3b-2) §3.4ch。诚实口径：**容器文件系统 Scope 强制挂载执行接入已交付（两阶段挂载、见证记档与断言、负向集成测试）；P0 风险未宣称解除**。此处保留两卡共用立卡说明与审批边界。

---

### 3.4ci P0 独立验收与 Evidence 可信链专项复核（专项评估 · TASK-P1.1 / TASK-P1-EVAL · 立卡 P-336 · 完工 P-337 · 正文已迁出）

> **立卡与归档说明（2026-11-26 · P-336 / P-337）**：授权来源为 Tina 授权立卡并合并评估报告。操作者由我执行。纯 docs 评估立卡，**评估型非施工型，零产品代码修改、零测试代码修改、零新增运行时依赖**。卡号按 docs 门禁正则落为 **`TASK-P1.1`**（对应卡面与讨论中的 `TASK-P1-EVAL`）。
>
> **卡片性质与目标**：对现有 P0 安全门禁做独立验收设计，评估 Evidence 可信链加固选型，明确下一阶段安全工程工作范围。
>
> **限制（逐字写入卡面，红线约束）**：不修改代码、不新增运行时依赖、不调整现有 Merge 逻辑、不重复修补已交付 P0 卡、不将源码交付认定为安全验收通过。
>
> **执行顺序锁定**：专项评估方案 → 评审批准 → Evidence 可信链选型 + P0 独立验收矩阵 → 形成后续施工卡 → 独立验收执行 → 后续安全加固 → 验收结论与风险台账。**本卡只产出方案与矩阵，验收执行与加固施工另立卡**。
>
> **审批边界（逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。本卡为纯文档评估，不修改产品代码；评估报告方案提出后仍需经专项评审裁决，方可立项后续实施卡。
>
> **诚实口径**：**P0 独立验收与 Evidence 可信链专项评估已交付（威胁模型、Ed25519 选型、十大负向验收矩阵、信任边界契约草案、三卡建议、更新后风险台账）；评估产出非施工交付，P0 风险未宣称解除**。

<a id="task-p1.1"></a>

> `TASK-P1.1` 已 **COMPLETED**（评估报告 [#437](https://github.com/he18718143986-design/IDE/pull/437) squash `caadfbf8799a2e4ecb74d8cec3df58d79dfd9d6d`；立卡 P-336；完工回写 P-337）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.1) §3.4ci。诚实口径：**P0 独立验收与 Evidence 可信链专项评估已交付（威胁模型、Ed25519 选型、十大负向验收矩阵、信任边界契约草案、三卡建议、更新后风险台账）；评估产出非施工交付，P0 风险未宣称解除**。此处保留立卡说明与审批边界。

### 3.4cj Evidence Ed25519 签名与防篡改验签门禁（TASK-P1.2 · 立卡 P-338 · 完工 P-339 · 正文已迁出）

> **立卡与归档说明（2026-11-26 / 2026-11-27 · P-338 / P-339）**：授权来源为 Tina 授权立卡并合入施工 PR「按先例授权合并 #440，执行 TASK-P1.2 完工回写」。操作者由我执行。对应评估报告 [`p1-eval-evidence-trust-chain-and-p0-acceptance.md`](../ledger/p1-eval-evidence-trust-chain-and-p0-acceptance.md) 建议施工卡清单第 1 项（原建议编号 `TASK-P1-1`，按顺延卡序统一编号为 **`TASK-P1.2`**）。
>
> **目标**：在 Evidence 生成端（`writeEvidence`）与消费端（`merger.ts` PRE_MERGE）之间建立基于非对称加密的可信链。采用 Node.js 原生 `crypto` 模块实现 Ed25519 密钥生成/管理、规范化序列化与签名生成，并在合流阶段进行 fail-closed 强校验，阻止本地攻击者篡改或伪造 Evidence 文件绕过门禁。
>
> **约束与限制（逐字写入，红线约束）**：
>
> 1. 零新增外部运行时依赖：严格使用 Node.js 内置 `crypto` 模块；
> 2. 私钥隔离：私钥绝不随 Evidence 提交到 Git 或放入 Evidence 目录，私钥文件权限严格设为 `0400`；
> 3. fail-closed 门禁：无有效签名、签名损坏、公钥不符或内容遭篡改的 Evidence 一律强拦截，阻止合并；
> 4. 范围外要动就停工修卡：只动授权 `writable_paths`，readonly 路径零 diff。
>
> **审批边界（逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。本卡为施工立卡，立卡 ≠ 开工；实施须遵循立卡限制与 DoD，PR 全绿且 CLEAN 报授权方可合入。
>
> **诚实口径**：**Evidence Ed25519 签名与防篡改验签门禁已交付（私钥 0400 隔离、规范化签名、PRE_MERGE fail-closed 验签、Git Trailer 绑定、正负向测试）；旧 Evidence 无签名一律拒，P0 风险未宣称解除**。`TASK-P1.3` 与 `TASK-P1.4` 继续挂账待立，硬依赖 `TASK-P1.2`。

<a id="task-p1.2"></a>

> `TASK-P1.2` 已 **COMPLETED**（施工 [#440](https://github.com/he18718143986-design/IDE/pull/440) squash `6b098dbe3dcbbc1979142cd0fc25029c080f92f8`；立卡 P-338；完工回写 P-339）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.2) §3.4cj。诚实口径：**Evidence Ed25519 签名与防篡改验签门禁已交付（私钥 0400 隔离、规范化签名、PRE_MERGE fail-closed 验签、Git Trailer 绑定、正负向测试）；旧 Evidence 无签名一律拒，P0 风险未宣称解除**。此处保留立卡说明与审批边界。

### 3.4ck P0 独立动态渗透与跨平台验收套件（TASK-P1.3 · 立卡 P-340 · 完工 P-341 · 正文已迁出）

> **立卡与归档说明（2026-11-27 · P-340 / P-341）**：授权来源为 Tina 授权立卡并合入施工 PR「按先例授权合并 #443，执行 TASK-P1.3 完工回写」。操作者由我执行。对应评估报告 [`p1-eval-evidence-trust-chain-and-p0-acceptance.md`](../ledger/p1-eval-evidence-trust-chain-and-p0-acceptance.md) 建议施工卡清单第 2 项（原建议编号 `TASK-P1-2`，按顺延卡序统一编号为 **`TASK-P1.3`**）。
>
> **目标**：落地独立于既有开发测试套件的动态渗透与跨平台验收测试集，脱离开发者单测自证循环，实跑验证 TC-P0-1A～TC-P0-4B 十大负向攻击场景，确立 Linux 原生容器、macOS Docker Desktop / OrbStack、Windows WSL2 三平台真实判据与环境豁免边界，产出标准化动态验收证据。
>
> **前置条件与硬依赖**：`TASK-P1.2` 施工及完工回写（#440 squash `6b098dbe` / #441 squash `2589186e`）已正式交付合入，Ed25519 签名与 PRE_MERGE 强验签门禁已就绪。
>
> **审批边界（逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。本卡为施工立卡，立卡 ≠ 开工；实施须遵循立卡限制与 DoD，PR 全绿且 CLEAN 报授权方可合入。
>
> **诚实口径**：**硬件级 Attestation 未做、Merger 不重跑全量测试、容器内无 OS 级只读隔离三条边界保留；不得宣称 P0 风险解除；代码交付 ≠ 安全验证通过**。`TASK-P1.4` 继续挂账待立，硬依赖 `TASK-P1.3`。

<a id="task-p1.3"></a>

> `TASK-P1.3` 已 **COMPLETED**（施工 [#443](https://github.com/he18718143986-design/IDE/pull/443) squash `ba9325f77574decbc4816b90d0022c5a23159123`；立卡 P-340；完工回写 P-341）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.3) §3.4ck。诚实口径：**P0 独立动态渗透与跨平台验收套件已交付（十大负向场景覆盖（7 项实跑通过、3 项因无 Docker 标记 SKIPPED_NO_DOCKER）、三平台判据自动化断言、三态证据输出与验收矩阵；真实容器及三平台运行时验收尚未完成）；无 Docker 环境用例如实跳过未宣称通过，P0 风险未宣称解除**。此处保留立卡说明与审批边界。

### 3.4cl P0 验收矩阵生成器裁决聚合与平台判据状态修证（TASK-P1.3a · 立卡 P-342 · 完工 P-343 · 正文已迁出）

> **立卡与归档说明（2026-11-27 · P-342 / P-343）**：授权来源为 Tina 授权立卡并合入施工 PR「按先例授权合并 #446，执行 TASK-P1.3a 完工回写」。操作者由我执行。对应 TASK-P1.3 交付物 `scripts/verify-p0-independent-suite.ts` 暴露的证据生成器裁决聚合缺陷（当存在 `SKIPPED_NO_DOCKER` 跳过项时，`verdict` 仍因无失败而误判为 `PASSED`；且跨平台判据 `platformCriteria` 默认赋 `PASSED` 导致无真实容器运行时通过数虚增）。本卡为微型修复卡（估算 XS，优先级 P1-High），已独立修证证据生成器。
>
> **目标**：修证 `scripts/verify-p0-independent-suite.ts` 裁决聚合逻辑，在存在跳过项时准确降级为 `PARTIAL` 状态；校正跨平台判据在无真实容器运行时标记为 `SKIPPED_NO_DOCKER` 而非默认 `PASSED`；提供纯函数单测并重跑脚本重算 Evidence Digest 与验收矩阵文档。
>
> **前置条件与硬依赖**：`TASK-P1.3` 施工及完工回写（#443 squash `ba9325f7` / #444 squash `2af3e485`）已正式交付合入。`TASK-P1.4` 继续挂账待立，硬依赖 `TASK-P1.3a` 完工合入满足。
>
> **审批边界（逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。实施遵循立卡限制与 DoD，PR 全绿且 UNSTABLE 按先例报授权合入。
>
> **诚实口径**：**硬件级 Attestation 未做、Merger 不重跑全量测试、容器内无 OS 级只读隔离三条边界保留；不得宣称 P0 风险解除；代码交付 ≠ 安全验证通过**。
>
> `TASK-P1.3a` 已 **COMPLETED**（施工 [#446](https://github.com/he18718143986-design/IDE/pull/446) squash `1340494a5d9e750efd775f70c019677cf53c1c87`；立卡 P-342；完工回写 P-343）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.3a) §3.4cl。诚实口径：**验收矩阵裁决聚合与平台判据状态修证已交付（PARTIAL 三态、SKIPPED_NO_DOCKER 标记、矩阵如实反映 7 实跑/3 跳过）；三平台真实容器验收仍未完成，P0 风险未宣称解除**。此处保留立卡说明与审批边界。

### 3.4cm Gateway 凭据脱敏与 SandboxWitness Nonce 绑定（TASK-P1.4 · 立卡 P-344 · 完工 P-345 · 正文已迁出）

<a id="task-p1.4"></a>

> **立卡与归档说明（2026-11-27 · P-344 / P-345）**：授权来源为 Tina 授权立卡并合入施工 PR「按先例授权合并 #449，执行 TASK-P1.4 完工回写与 P1 线总账复核」。操作者由我执行。对应 P1 评估报告建议第 3 项与 P0 深审遗留，承接 Gateway 凭据脱敏与 SandboxWitness Nonce 绑定。本卡为施工型任务卡（估算 M，优先级 P2-Medium），已按授权完成施工与完工回写。
>
> **目标**：阻断 Gateway 授权注入的敏感环境变量明文进入 Worker 可见日志、工具回包或 Evidence；为每次受控沙箱执行建立随机、单次、会话级 SandboxWitness Nonce 绑定，防止缺失、错配或重放的见证被接受。
>
> **前置条件与硬依赖**：`TASK-P1.2`、`TASK-P1.3`、`TASK-P1.3a` 施工及完工回写已正式交付合入。
>
> **审批边界（逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。实施遵循立卡限制与 DoD，PR 全绿且 UNSTABLE 按先例报授权合入。
>
> **诚实口径**：**硬件级 Attestation 未做、Merger 不重跑全量测试、容器内无 OS 级只读隔离三条边界保留；不得宣称 P0 风险解除；代码交付 ≠ 安全验证通过**。
>
> `TASK-P1.4` 已 **COMPLETED**（施工 [#449](https://github.com/he18718143986-design/IDE/pull/449) squash `5901714f4652bd4f3cdc116c8b7aa337881ce82b`；立卡 P-344；完工回写 P-345）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.4) §3.4cm。诚实口径：**Gateway 凭据脱敏与见证 Nonce 绑定已交付（值级脱敏、CSPRNG Nonce、重放阻断、签名覆盖）；Nonce 为内存型存储、Daemon 重启后无跨进程防重放持久性，P0 风险未宣称解除**。此处保留立卡说明与审批边界。

### 3.4cn 验收依据不可篡改专项（TASK-P0.2a · 审批称 TASK-P0-2A · 立卡 P-346 · 完工 P-347 · 正文已迁出）

> **卡号说明**：审批称 `TASK-P0-2A`。docs 门禁卡号正则为 `^TASK-[A-Z0-9]+(\.[0-9a-z-]+)*$`（`scripts/docs-check/checks.ts:31`），不接受连字符大写后缀；卡头规范落为 **`TASK-P0.2a`**，与审批的 `TASK-P0-2A` 一一对应、语义同一。未改门禁脚本。

<a id="task-p0.2a"></a>
<a id="task-p0-2a"></a>

> **立卡与归档说明（2026-11-28 · P-346 / P-347）**：授权来源为 Tina 本轮指令「按先例授权合并 #452，执行 TASK-P0.2a 完工回写」。操作者由我执行。对应 P0 验收依据与测试完整性专项，封堵 Evidence 可选 `test_integrity` 放行缺口并完成五项审计证明报告。本卡为施工型任务卡（估算 M，优先级 P1-High），已按授权完成施工与完工回写。
>
> **目标**：封堵当前受控 Evidence 缺失 `test_integrity` 放行缺口，实现 schema 必填化与 merger fail-closed 强拦截；全面审计测试基线绑定、基线不可恢复阻断、测试修改授权链路、合并阶段独立重核及验收环境隔离，产出专项审计报告。
>
> **前置条件与硬依赖**：`TASK-P0.4`、`TASK-P1.2` 施工及完工回写已正式交付合入。
>
> **审批边界（逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。
>
> **诚实口径**：**硬件级 Attestation 未做、Merger 不重跑全量测试、容器内无 OS 级只读隔离三条边界保留；不得宣称 P0 风险解除；代码交付 ≠ 安全验证通过**。
>
> `TASK-P0.2a` 已 **COMPLETED**（施工 [#452](https://github.com/he18718143986-design/IDE/pull/452) squash `b257c22c42019b0089aefb9ed0e71c0b93513b46`；立卡 P-346；完工回写 P-347）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.2a) §3.4cn。诚实口径：**`test_integrity` 必填化与缺失 fail-closed 已交付、五项审计证明落盘；P0 风险未宣称解除**。此处保留立卡说明与审批边界。

### 3.4co 执行链受控证明专项（TASK-P0.1a · 审批称 TASK-P0-1A · 立卡 P-348 · 完工 P-349 · 正文已迁出）

> **卡号说明**：审批称 `TASK-P0-1A`。docs 门禁卡号正则为 `^TASK-[A-Z0-9]+(\.[0-9a-z-]+)*$`（`scripts/docs-check/checks.ts:31`），不接受连字符大写后缀；卡头规范落为 **`TASK-P0.1a`**，与审批的 `TASK-P0-1A` 一一对应、语义同一。未改门禁脚本。

<a id="task-p0.1a"></a>
<a id="task-p0-1a"></a>

> **立卡与归档说明（2026-11-28 · P-348 / P-349）**：授权来源为 Tina 本轮指令「按先例授权合并 #455，执行 TASK-P0.1a 完工回写」。操作者由我执行。对应 P0 执行链受控证明专项，完成派工至真实进程全链路追踪、异常路径枚举、见证真实性核查、网络探测三态修证、占位记录区分性审计及专项报告落盘。本卡为施工型任务卡（估算 M，优先级 P1-High），已按授权完成施工与完工回写。
>
> **目标**：证明派工至真实容器进程全链路受控，枚举受控派工入口与异常分支，修复网络探测假阳性断网证明，加固占位记录与真实重跑区分性，产出专项审计报告。
>
> **前置条件与硬依赖**：`TASK-P0.2a`、`TASK-P0.3a` 施工及完工回写已正式交付合入。
>
> **审批边界（逐字写入）**：本审批**不是代码合并批准**，也**不是 P0 风险解除声明**。
>
> **诚实口径**：**执行链受控证明专项已交付（全链路追踪、入口枚举、见证真实性核查、网络探测三态修证、占位记录区分性审计、专项报告落盘）；硬件 Attestation 未做、Merger 不重跑全量测试、容器内无 OS 级二次沙盒，P0 风险未宣称解除**。
>
> `TASK-P0.1a` 已 **COMPLETED**（施工 [#455](https://github.com/he18718143986-design/IDE/pull/455) squash `670860eb36bf829d4e703433549a7f77853ea1f3`；立卡 P-348；完工回写 P-349）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.1a) §3.4co。诚实口径：**执行链受控证明专项已交付（全链路追踪、入口枚举、见证真实性核查、网络探测三态修证、占位记录区分性审计、专项报告落盘）；硬件 Attestation 未做、Merger 不重跑全量测试、容器内无 OS 级二次沙盒，P0 风险未宣称解除**。此处保留立卡说明与审批边界。

<a id="task-p0.13"></a>

> `TASK-P0.13` 已 **COMPLETED**（施工 [#459](https://github.com/he18718143986-design/IDE/pull/459) squash `6122e347abc6d360e4f15c1238fdd6ec9f8f92c7`；立卡 P-351；完工回写 P-352）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.13) §3.4cp。诚实口径：**基线验收独立性、环境共享风险评估与现场恢复加固已交付（恢复失败 fail-closed、审批冻结审计、共享风险最小修补、测试资产登记设计）；五项事实边界保留，P0 风险未宣称解除**。此处保留立卡说明与审批边界。

### 3.4cq Docker 在场补验：容器隔离策略与证据链字段核销（TASK-P1.5 · 完工回写 P-355 · 正文已迁）

<a id="task-p1.5"></a>

> 本卡已 **COMPLETED**（施工 [#463](https://github.com/he18718143986-design/IDE/pull/463) squash `583c580df6bf73a9cb6c85661786852748d255d7`；立卡 P-354；完工回写 P-355）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.5) §3.4cr。诚实口径：**Docker 在场补验已交付（三项容器隔离实跑、网络 `DENY`/`EXPLICIT_TARGETS` 判据、证据链字段核对、`probeDocker` 三态修证）；alpine ≠ OpenHands 实测、`P13-P2/P3/P4` 仍为规格断言、`SANDBOX_ENFORCED` + OpenHands 派工未做，P0 风险未宣称解除**。

> 本卡已 **COMPLETED**（施工 [#466](https://github.com/he18718143986-design/IDE/pull/466) squash `ee43d64e587f89e9c783322191ed6a68752b8920`；立卡 P-356；完工回写 P-357）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.14) §3.4cs。诚实口径：**测试资产基线登记已交付（五类资产识别、Base Commit 绑定清单、未登记资产 fail-closed、配置篡改阻断、fixture/helper 还原、豁免审计）；补非标准测试资产绕过基线分类之已知缺口，不宣称验收链完全无盲区，五项事实边界保留，P0 风险未宣称解除**。

### 3.4cr 凭据信任根强制与合并事务审计（TASK-P0.15 · COMPLETED）

<a id="task-p0.15"></a>

> 本卡已 **COMPLETED**（施工 [#471](https://github.com/he18718143986-design/IDE/pull/471) squash `ccaf6f1902b2919e6146909a102ebdd0e850a43e`；立卡 P-358；完工回写 P-359）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.15) §3.4ct。诚实口径：**Evidence 信任根强制与合并事务一致性审计已交付（自带公钥不得单独授权受控合并、缺可信根 fail-closed、四入口审计落盘）；归档/交付副本幂等补偿建议挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4cs 归档与交付副本幂等补偿修证（TASK-P0.16 · COMPLETED）

<a id="task-p0.16"></a>

> 本卡已 **COMPLETED**（施工 [#474](https://github.com/he18718143986-design/IDE/pull/474) squash `abf25163f4c1abd0cd506e21355baab199e5ae78`；立卡 P-360；完工回写 P-361）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p0.16) §3.4cu。诚实口径：**归档/交付副本幂等补偿已交付（`contract_id` 幂等键、原子覆写与断点续拷、显式重试入口、交付状态收敛）；跨进程持久化队列挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4ct 跨层状态一致性盘点评估（TASK-P1.6 · COMPLETED · 迁出）

<a id="task-p1.6"></a>

> 本卡已 **COMPLETED**（施工 [#477](https://github.com/he18718143986-design/IDE/pull/477) squash `e6e944b9d6478d28a28a6cd292c60135391bf5b1`；立卡 P-362；完工回写 P-363）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.6) §3.4cv。诚实口径：**跨层状态一致性盘点已交付（三层投影枚举、四矛盾面、四测试盲区、三分类归拢）；`ISSUE-P16-01`/`ISSUE-P16-02` 修证项挂账待立卡，五项事实边界保留，P0 风险未宣称解除**。

### 3.4cu 交付状态投影一致性修证（TASK-P1.7 · COMPLETED · 迁出）

<a id="task-p1.7"></a>

> 本卡已 **COMPLETED**（施工 [#480](https://github.com/he18718143986-design/IDE/pull/480) squash `f1d82733732ad5767fb83ad302000acd7ddfb57c`；立卡 P-364；完工回写 P-365）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.7) §3.4cw。诚实口径：**交付状态投影一致性修证已交付（`AUDITED` 不再冒充交付、UI 统一消费 `publicDeliveryCopy` 权威投影、两处中风险面处置）；`DESIGN-P16-01/02` 维持挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4cx 跨进程持久化评估：Nonce 与归档补偿队列（TASK-P1.8 · COMPLETED · 迁出）

<a id="task-p1.8"></a>

> 本卡已 **COMPLETED**（施工 [#483](https://github.com/he18718143986-design/IDE/pull/483) squash `c5598fbbcd8df0cfb4eba80b65b3f289b90f58e7`；立卡 P-366；完工回写 P-367）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.8) §3.4cx。诚实口径：**跨进程持久化评估已交付（Nonce 与归档补偿全路径枚举、失效面分析、方案选型与威胁模型、三分类归拢）；`REC-P18-01/02/03` 修证项挂账待立卡，五项事实边界保留，P0 风险未宣称解除**。

### 3.4cy 跨进程持久化修证：Nonce 文件持久化 + 归档补偿 Outbox 队列 + TTL/GC（TASK-P1.9 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#486](https://github.com/he18718143986-design/IDE/pull/486) squash `d31e8075ac3532d87b3f9a5cfe6198ea4ad098fd`；立卡 P-368；完工回写 P-369）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.9) §3.4cy。诚实口径：**跨进程持久化修证已交付（Nonce 原子落盘与冷启动恢复、消费标记同步持久化防重放、归档补偿 Outbox 自愈队列、TTL/GC 清理）；持久化仅覆盖本地单机单进程文件系统范畴，`DES-P18-01/02` 维持挂账，五项事实边界保留，P0 风险未宣称解除**。合入后核查遗留 `GAP-P19-01/02/03` 已登记 ledger 挂账。

### 3.4cz 持久化自愈/GC 生产接入与入队隔离：GAP-P19-01/02/03 修证（TASK-P1.10 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#490](https://github.com/he18718143986-design/IDE/pull/490) squash `35da8551adb873eb90a39a9766fb7091b87ffd44`；立卡 P-371；完工回写 P-372）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.10) §3.4cz。诚实口径：**持久化自愈/GC 生产接入与入队隔离已交付（Daemon 启动自愈+定时 GC 接通、入队异常隔离捕获、P1.9 勘误转正式描述）；Nonce 目录按 `process.cwd()` 解析与 `repoRoot` 可能不一致之现状已记录，`DES-P18-01/02` 维持挂账，五项事实边界保留，P0 风险未宣称解除**。`GAP-P19-01/02/03` 已核销。


### 3.4da 执行器独立性修证：影子基线环境 + spawnManaged 环境契约收紧 + MCP 双轨授权矩阵（TASK-P1.11 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#495](https://github.com/he18718143986-design/IDE/pull/495) squash `82a5c6473bb56a43f884a9c4f9256884a4ddbbcb`；立卡 P-375；完工回写 P-376）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.11) §3.4da。诚实口径：**执行器独立性修证已交付（影子基线环境隔离重跑与确定性销毁、`spawnManaged` env 白名单契约、MCP 双轨授权收敛）；三条待设计项维持挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4db 跨工作区串扰排查与修证：状态点枚举 + cwd 漂移收紧 + 影子隔离加固（TASK-P1.12 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#498](https://github.com/he18718143986-design/IDE/pull/498) squash `b773224f3e0e732c972eecaa4e16cb1849c9d8d8`；立卡 P-377；完工回写 P-378）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.12) §3.4db。诚实口径：**跨工作区串扰排查与修证已交付（7 处共享状态点盘点、cwd 漂移收紧、Nonce `repoRoot` 强绑定、影子销毁顺序优化、盲等重构为确定性轮询）；微秒级 Git 锁竞争为源码推断未实证，`DES-P18-01/02` 维持挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4dc P-379 试玩五条新缺口评估（TASK-P1.13 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（评估报告 [#502](https://github.com/he18718143986-design/IDE/pull/502) squash `e35b7196ce2d9a7b7a8de38e167f01da0f4194d8`；立卡 P-380；完工回写 P-382）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.13) §3.4dc。诚实口径：**P-379 试玩五条新缺口评估已交付（四条建议修证、三条设计如此、三条待设计）；修证项挂账待立卡，五项事实边界保留，P0 风险未宣称解除**。

### 3.4dd P-382 评估修证·后端：多模块冻结出路 + 影子基线开关接线（TASK-P1.14 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#505](https://github.com/he18718143986-design/IDE/pull/505) squash `ba4f45196c1ff33ef3c64c58ea47acd2c331d796`；立卡 P-383；完工回写 P-384）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.14) §3.4dd。诚实口径：**多模块冻结完整基线路径与影子开关接线已交付（冻结后多模块可经 ensure-full 继续分解、官方形态重跑走影子工作树确定性销毁）；官方解冻/再冻结形态、大型完整架构设计、Nonce HTTP 探口、项目 A 改方案失败原因等待设计项维持挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4de P-382 评估修证·前端：冻结界面误报 + 重复批准 409（TASK-P1.15 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#508](https://github.com/he18718143986-design/IDE/pull/508) squash `9a619b64c1678df4c3db1bd23bd9af0f21152cec`；立卡 P-385；完工回写 P-386）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.15) §3.4de。诚实口径：**冻结投影同步与重复批准消除已交付（冻结成功回写 `draft.frozen` 使中栏与快照一致、确认开工仅 `PENDING_APPROVAL` 才批准）；快照内嵌 `scheme.frozen` 刻意不同步以保 digest/幂等，待设计项维持挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4df 设计项归拢评估：十条挂账设计项盘点去留（TASK-P1.16 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（评估报告 [#511](https://github.com/he18718143986-design/IDE/pull/511) squash `82eefa359bd8102b972620bccf500e861648475a`；立卡 P-387；完工回写 P-388）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.16) §3.4df。诚实口径：**十条设计项归拢评估已交付（建议推进 2 条：统一状态上下文 SDK、Nonce HTTP 探口；继续挂账 8 条；建议关闭 0 条）；P-374 三条成组待信任模型拍板、官方解冻与冻结即密封冲突待拍板，五项事实边界保留，P0 风险未宣称解除**。

### 3.4dg 跨层统一只读状态上下文 SDK：消费点盘点、单向派生收口设计与修证（TASK-P1.17 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#514](https://github.com/he18718143986-design/IDE/pull/514) squash `940f9ae56de0d3a970e043b36743a1ebf9b3aeb1`；立卡 P-389；完工回写 P-390）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.17) §3.4dg。诚实口径：**统一状态上下文投影 SDK 已交付（`projectContractState` 单向派生收口主消费点）；全量迁移剩余面按护栏挂账另卡（Daemon 呈现层/形式化表/控制台生命周期判断），待设计项维持挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4dh Nonce HTTP 验收/运维探口：签发/消费/查询官方入口设计与修证（TASK-P1.18 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#516](https://github.com/he18718143986-design/IDE/pull/516) squash `f1e95fc84a2226889364c5698e40a94a26cd12a7`；立卡 P-389；完工回写 P-391）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.18) §3.4dh。诚实口径：**Nonce HTTP 验收探口已交付（签发/消费/查询官方入口、管理面鉴权、绿场不签发如实 409 不伪造）；Nonce 官方路径实证仍待 `SANDBOX_ENFORCED` 派工场景，待设计项维持挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4di P-392 试玩四条新缺口评估（TASK-P1.19 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（评估报告 [#520](https://github.com/he18718143986-design/IDE/pull/520) squash `c5d9a4e8deeb779f4cc13f5f83c1ebe57898f77a`；立卡 P-393；完工回写 P-395）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.19) §3.4di。诚实口径：**P-392 四条新缺口评估已交付（建议修证 3 条：绿场豁免不对齐/验收未进 Worker 指令/被拒补丁无 journal；设计如此 3 条；待查证/待设计 2 条）；修证项已立卡 TASK-P1.20（立卡 ≠ 开工），五项事实边界保留，P0 风险未宣称解除**。

### 3.4dj P-395 评估修证：绿场从零项目主流程可用性三条（TASK-P1.20 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#524](https://github.com/he18718143986-design/IDE/pull/524) squash `d33c99c0fbd0b59b8110be719a970daa045392f1`；立卡 P-396；完工回写 P-397）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.20) §3.4dj。诚实口径：**绿场从零主流程可用性三条修证已交付（新增测试配置豁免/验收进 Worker 指令/被拒补丁落 journal）；`finish()` 用户编辑路径无 journal 挂账，Windows 存量失败含本卡触碰文件的既有未改用例如实标注，五项事实边界保留，P0 风险未宣称解除**。


### 3.4dk P-398 试玩六条新缺口评估（TASK-P1.21 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（评估报告 [#528](https://github.com/he18718143986-design/IDE/pull/528) squash `5e2f4de21204da4af0417e6b4b81f88df5811c88`；立卡 P-399；完工回写 P-400）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.21) §3.4dk。诚实口径：**P-398 六条新缺口评估已交付（建议修证 3 条：空差分指纹及旁系 `files_changed` / schema 误标 network / 派工指令无痕迹；设计如此 3 条；待查证 / 待设计 4 条）；建议修证 3 条已立卡 TASK-P1.22（立卡 ≠ 开工），P1.20(a) 未练到如实标注，五项事实边界保留，P0 风险未宣称解除**。

### 3.4dl P-400 评估修证：证据与可观测性三条（TASK-P1.22 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#531](https://github.com/he18718143986-design/IDE/pull/531) squash `f517abde4e91296c91000a6268b5158270a0326e`；立卡 P-401；完工回写 P-402）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.22)。**诚实口径**：**证据与可观测性三条修证已交付（`writeEvidence` 改按 `base..task` 取数并填 `files_changed`/schema 误标拆出独立 `schema` 类/派工指令落 daemon.jsonl 哈希与章节清单）；证据信任模型语义未改、合入流程未改、schema 校验本身未改，五项事实边界保留，P0 风险未宣称解除**。


### 3.4dm schema 连败根因修证：意图编译器鲁棒性三条（TASK-P1.23 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（施工 [#535](https://github.com/he18718143986-design/IDE/pull/535) squash `0b7f4b511d079e93b4297f9b8d1b460a3d6aae39`；立卡 P-404；完工回写 P-405）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.23)。**诚实口径**：**意图编译器鲁棒性三条修证已交付（脱敏失败日志/Schema 预处理容错/限 1 次带反馈微重试）；编译循环对外契约未改、游标未盲推、严格业务 Schema fail-closed 保留，五项事实边界保留，P0 风险未宣称解除**。


### 3.4dn P-403 试玩七条新缺口评估（TASK-P1.24 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（评估报告 [#538](https://github.com/he18718143986-design/IDE/pull/538) squash `60420eaa8d7f64b75a32905c6cc8b0ec6b73e14a`；立卡 P-407；完工回写 P-408）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.24)。**诚实口径**：**P-403 七条新缺口评估已交付（建议修证 1 条：summary 空门禁放行；设计如此 4 条；已闭环/挂账 2 条）；修证项挂账待立卡，五项事实边界保留，P0 风险未宣称解除**。


### 3.4do summary 空门禁修证：提示词强化、展示层自动回填与判定收紧保护（TASK-P1.25 · COMPLETED · 迁出）

<a id="task-p1.25"></a>

> 本卡已 **COMPLETED**（施工 [#545](https://github.com/he18718143986-design/IDE/pull/545) squash `e6eda19fbc899b3e9ba036b698ab46d8b68d0d15`；立卡 P-409；完工回写 P-412）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.25) §3.4dp。诚实口径：**summary 空门禁三层修证已交付（提示词强化 `set_summary` 必填/兜底回填保护/负向回归测试全绿）；schema 校验本身未改、审查面板对外契约与状态机语义未改、宽容门禁其他用途未破坏，五项事实边界保留，P0 风险未宣称解除**。

### 3.4dp P-406 官方真实试玩新缺口定性与归拢评估（TASK-P1.26 · COMPLETED · 迁出）

> 本卡已 **COMPLETED**（评估报告 [#543](https://github.com/he18718143986-design/IDE/pull/543) squash `5eb8261fb37b4e6d735e83ae3f44c8e1496824b4`；立卡 P-410；完工回写 P-411）。正文迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.26)。**诚实口径**：**P-406 新缺口评估已交付（建议修证 1 条已由 TASK-P1.25 吸收；设计如此 4 条；已闭环/未练到 2 条；用法问题 1 条）；微重试与 P1.20(a) 豁免未练到如实挂账，五项事实边界保留，P0 风险未宣称解除**。

### 3.4dq P-414 外部审查 Recovery / Merger 并发与 Worker 写入边界修证立卡

> **立卡说明（2026-12-02 · P-414）**：基于 official main `4558b4c5a6007032a584847542fbadfd9f53a487` 直读源码与 Tina 指定的外部审查建议。已归档的外部审查 ADR [`architecture-review-adr-20261201.md`](../ledger/architecture-review-adr-20261201.md) §3.3 仅写明 Git 与审计资产并非普遍原子事务、并发与外部 Git contention 是残余边界；**未逐条写出本次四处具体整改**。以下具体 DoD 以用户指令和本次直读代码为依据，不伪称为 ADR 原文。与既有 TASK-P1.12 / `DES-P112-01` 的边界：P1.12 已将微秒级 Git 锁竞争标为源码推断、未实证；本组只覆盖以下确认的生产清理/合并/Worker 写入路径，不做全仓库 worktree-add 调度器。为避免跨三个独立边界的四项内容合卡超 M，按用户指定拆为 **Recovery 两项（TASK-P1.27，M）** 与 **Merger + Worker 两项（TASK-P1.28，M）**；同一 P-414 docs PR 立两卡。试玩 P-413 预占不改号；若其先合并，后合入本 PR 按预占规则 rebase/update 一次。**立卡 ≠ 开工**，施工须另获 Tina 点名授权。
>
> **前置直读核验**：
> 1. `daemon/recovery/git-lock.ts:73-85,108-124`：无法解析 / 读取 PID 时返回 `null`，现策略仍可能在年龄达到阈值后删除；年龄用 `Math.max(0, now - mtimeMs)`，负年龄转为 0。该边界对默认 5 秒通常会保留，但测试/配置阈值为 0 时未来时间戳可能落入删除路径；不把“PID 存活则保留”误写成所有持锁情形安全。
> 2. `daemon/recovery/crash-recovery.ts:186-195,317-334`：JSON 损坏或缺少 `contract_id` 会记错后跳过，未进入 `knownContractIds`；随后孤儿目录扫描按 `task-<id>` 删除未识别目录。`daemon/git/worktree-manager.ts` 以 `task-${contractId}` 生成路径，可按合同文件名安全识别待保留候选。
> 3. `daemon/pipeline/merger.ts:976-978,1205-1215`：现有 `withContractLock` 按合同 ID 锁；`assertTargetBranchNotAdvanced` 与 `git merge --squash` 之间没有目标分支级互斥。该卡只修不同合同对同一目标分支的并发窗口，不把已挂账的全局 worktree/add 锁调度设计并入。
> 4. `daemon/worker/ai-worker.ts:323-340`：变更按顺序逐个 `toolset.writeFile`，中间失败立即抛错；`readFile` / `deleteFile` 已存在于 WorkerToolset 接口。该问题与 Gateway 单文件落盘有关，但本卡要求沿现有授权工具做可验证的回滚；若回滚能力不可用须先拒写，不能静默部分成功。

<a id="task-p1.27"></a>

#### 【Task P1.27】Recovery 锁清理保守化与损坏合同 Worktree 保留 `[COMPLETED · 立卡 P-414 · 完工回写 P-415]`

> 本卡已 **COMPLETED**（施工 [#549](https://github.com/he18718143986-design/IDE/pull/549) squash `c657ad8f91405c3c309730d881a4f875d0d3cabd`；立卡 P-414；完工回写 P-415）。正文与验收记录迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.27)。**诚实口径**：Recovery 保守修证已交付（未知 PID / 探测异常 / 未来时间戳锁保守跳过、严格阈值判定、损坏合同 Worktree 保留留痕）；Gateway 权限模型未改、证据信任语义未改、合入对外契约未改，五项事实边界保留，P0 风险未宣称解除。

<a id="task-p1.28"></a>

#### 【Task P1.28】目标分支合并互斥与 Worker 多文件失败回滚 `[COMPLETED · 立卡 P-414 · 完工回写 P-416]`

> 本卡已 **COMPLETED**（施工 [#552](https://github.com/he18718143986-design/IDE/pull/552) squash `dda5832a2a8ee4e5d04e223ce00dcba17687b142`；立卡 P-414；完工回写 P-416）。正文与验收记录迁入 [`development-tasks-completed.md`](./development-tasks-completed.md#task-p1.28)。**诚实口径**：**Merger 目标分支串行化与 Worker 多文件原子写入已交付（目标分支锁临界区覆盖检查-合并窗口 / 写入失败逆序回滚 / `WorkerRollbackError` 不静默吞没）；Gateway 权限模型未改、证据信任语义未改、合入对外契约未改、不宣称物理掉电级原子性，五项事实边界保留，P0 风险未宣称解除**。

#### TASK-P1.27 / TASK-P1.28 立卡范围与状态

- **TASK-P1.27 writable_paths（6）**：`daemon/recovery/git-lock.ts`、`daemon/recovery/crash-recovery.ts`、`tests/daemon/chaos-crash-recovery.test.ts`、`tests/daemon/crash-recovery.test.ts`、`docs/ledger/p1-27-recovery-boundaries.md`、`docs/ledger/README.md`。
- **TASK-P1.27 readonly_paths（2）**：`daemon/core/pid-lock.ts`、`daemon/git/worktree-manager.ts`。
- **TASK-P1.28 writable_paths（8）**：`daemon/core/contract-mutex.ts`、`daemon/pipeline/merger.ts`、`daemon/worker/ai-worker.ts`、`tests/daemon/merger.test.ts`、`tests/unit/deadlock-call-sites.test.ts`、`tests/daemon/ai-worker.test.ts`、`docs/ledger/p1-28-merger-worker-transaction-boundaries.md`、`docs/ledger/README.md`。
- **TASK-P1.28 readonly_paths（3）**：`daemon/mcp/gateway.ts`、`daemon/worker/worker-toolset.ts`、`daemon/pipeline/records-archive.ts`。
- `TASK-P1.27` 已 COMPLETED（#549 squash `c657ad8f91405c3c309730d881a4f875d0d3cabd`；完工回写 P-415）；`TASK-P1.28` 已 COMPLETED（#552 squash `dda5832a2a8ee4e5d04e223ce00dcba17687b142`；完工回写 P-416）；两卡串行交付、未并行。每卡估算 M。施工超出 M 时按卡面停工、挂账另卡，不扩为 XL。
- `docs/ledger/architecture-review-adr-20261201.md` 已归档，不重复复制或改写外部报告。具体四处问题是本次用户指令与源码核验形成的范围，不冒充 ADR 原文。P-394 仍只读归档；`DES-P18-01/02` 与 `DES-P112-01` 维持挂账，P0 风险未宣称解除。
- **状态维持**：合同 `MERGED`、端到端闭环走通一次口径不变（本轮第四次独立证据）；CI.2 Hold（P-245）；活发送 / §3.3 / D.1e / S.3 Hold·DEFERRED；R23 暂缓；Console 拆分与第二批未立卡；J.53–J.62 关闭；J.16 COMPLETED；J.22 无可开工对象；#344 遗留分支不动；SDK 剩余面挂账；试玩 P-413 另会话并行；本施工会话不碰现场路径。

<a id="task-p1.29"></a>

#### 【Task P1.29】预算熔断回滚清单吞没修证 `[COMPLETED]`

> **迁出注记**：`TASK-P1.29` 已于 P-418 完工合入 main（施工 PR [#555](https://github.com/he18718143986-design/IDE/pull/555) squash `95d52653dc6531f19bd570fec70d37c1eadfeab8`；完工回写 P-418），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.29`](./development-tasks-completed.md#task-p1.29) §3.4dr。

<a id="task-p1.30"></a>

#### 【Task P1.30】SDK 剩余面归拢评估 `[COMPLETED]`

> **迁出注记**：`TASK-P1.30` 已于 P-421 完工回写（评估报告 PR [#559](https://github.com/he18718143986-design/IDE/pull/559) squash `48e3509e8edd7b84ed8c3c548d694ff862c87b02`；完工回写 P-421），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.30`](./development-tasks-completed.md#task-p1.30) §3.4ds。

<a id="task-p1.31"></a>

#### 【Task P1.31】授权来源可信度修证：仓库信任分级 + 合同 creation_mode 准入分流 `[COMPLETED]`

> **迁出注记**：`TASK-P1.31` 已于 P-430 完工回写（施工 PR [#572](https://github.com/he18718143986-design/IDE/pull/572) squash `0af7c6b6a76163c80095a8b6d491825f61c15bb7`；完工回写 P-430），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.31`](./development-tasks-completed.md#task-p1.31) §3.4dt。

<a id="task-p1.32"></a>

#### 【Task P1.32】意图编译超时恢复缺口评估 `[COMPLETED]`

> **迁出注记**：`TASK-P1.32` 已于 P-424 完工回写（评估报告 PR [#563](https://github.com/he18718143986-design/IDE/pull/563) squash `bf1117e42bb8e4230e6e10f44e7f05901a067eef`；完工回写 P-424），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.32`](./development-tasks-completed.md#task-p1.32) §3.4du。

<a id="task-p1.33"></a>

#### 【Task P1.33】意图编译超时就地重试与旅程协同修证 `[COMPLETED]`

> **迁出注记**：`TASK-P1.33` 已于 P-426 完工回写（施工 PR [#566](https://github.com/he18718143986-design/IDE/pull/566) squash `fdf3a7079ff76ed1355e04214d6586616d2450a4`；完工回写 P-426），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.33`](./development-tasks-completed.md#task-p1.33) §3.4dv。

<a id="task-p1.34"></a>

#### 【Task P1.34】`archive_ok` 权威透传修证 `[COMPLETED]`

> **迁出注记**：`TASK-P1.34` 已于 P-433 完工回写（施工 PR [#575](https://github.com/he18718143986-design/IDE/pull/575) squash `08024b32ee0c31bc522a24e42f0d3f07ab86194b`；完工回写 P-433），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.34`](./development-tasks-completed.md#task-p1.34) §3.4dw。

<a id="task-p1.35"></a>

#### 【Task P1.35】`archive_ok` 未覆盖面修证 `[COMPLETED]`

> **迁出注记**：`TASK-P1.35` 已于 P-437 完工回写（施工 PR [#581](https://github.com/he18718143986-design/IDE/pull/581) squash `4675d6b6f6d79b63c5a32f1df092aaa6f7d69a36`；完工回写 P-437），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.35`](./development-tasks-completed.md#task-p1.35) §3.4dx。

<a id="task-p1.36"></a>

#### 【Task P1.36】`SANDBOX_ENFORCED` + OpenHands 派工修证 `[COMPLETED]`

> **迁出注记**：`TASK-P1.36` 已于 P-438 完工回写（施工 PR [#583](https://github.com/he18718143986-design/IDE/pull/583) squash `139a935d2d8b8749c94fc820e9944652f9ad605f`；完工回写 P-438），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.36`](./development-tasks-completed.md#task-p1.36) §3.4dy。

<a id="task-p1.37"></a>

#### 【Task P1.37】任务图页签日常打不开修证 `[COMPLETED]`

> **迁出注记**：`TASK-P1.37` 已于 P-441 完工回写（施工 PR [#587](https://github.com/he18718143986-design/IDE/pull/587) squash `93f017cf5ebc14564bbb300024fa826fc52da620`；完工回写 P-441），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.37`](./development-tasks-completed.md#task-p1.37) §3.4dz。

<a id="task-p1.38"></a>

#### 【Task P1.38】`.git` 文件 vs tmpfs 遮蔽冲突修证 `[COMPLETED]`

> **迁出注记**：`TASK-P1.38` 已于 P-444 完工回写（施工 PR [#591](https://github.com/he18718143986-design/IDE/pull/591) squash `5de29c82ae9a2c491a86ec7fbdb7c1237aebc7f9`；立卡 P-442 · 完工回写 P-444），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.38`](./development-tasks-completed.md#task-p1.38) §3.4ea。

<a id="task-p1.39"></a>

### 3.4eb Windows CI 28 例存量失败修证（TASK-P1.39 · COMPLETED · 迁出）

#### 【Task P1.39】Windows CI 28 例存量失败修证 `[COMPLETED]`

<a id="task-p1.39"></a>

> **迁出注记**：`TASK-P1.39` 已于 P-449 完工回写（施工 Batch A [#597](https://github.com/he18718143986-design/IDE/pull/597) → main `751347ce689cd39f0a36888468533ae7d2599b3f`；Batch B [#598](https://github.com/he18718143986-design/IDE/pull/598) → main `63bc7b8cb6bba4bb8524eb504a0d9543854634b5`；立卡 P-448 · 完工回写 P-449），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.39`](./development-tasks-completed.md#task-p1.39) §3.4eb。DoD 允许部分核销（P139-P5）；#6 golden-slice 未定性挂账（本卡不处理）；产品 npm.cmd / 无系统 zip / `/tmp` 探测硬编码挂账。不宣称 Windows 真机验收通过。

### 3.4ec gitTmpfsSkipped 降级落日志/见证修证（TASK-P1.40 · COMPLETED · 迁出）

#### 【Task P1.40】gitTmpfsSkipped 降级落日志/见证修证 `[COMPLETED]`

<a id="task-p1.40"></a>

> **迁出注记**：`TASK-P1.40` 已于 P-451 完工回写（施工 [#601](https://github.com/he18718143986-design/IDE/pull/601) → main `72e8f87a845abbbef5f1dcfe3fe3349a47aa50dc`；立卡 P-450 · 完工回写 P-451），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.40`](./development-tasks-completed.md#task-p1.40) §3.4ec。DoD P140-P1～P5 已交付（直读、日志+见证、14 例、专项报告、ledger L155 核销）。不宣称运行态隔离已完全验证；不升格独立证据；不宣称与目录场景等价。


### 3.4ed golden-slice 测试侧 Evidence dump 修证（TASK-P1.41 · COMPLETED · 迁出）

#### 【Task P1.41】golden-slice 测试侧 Evidence dump 修证 `[COMPLETED]`

<a id="task-p1.41"></a>

> **迁出注记**：`TASK-P1.41` 已于 P-454 完工回写（施工 [#605](https://github.com/he18718143986-design/IDE/pull/605) → main `160ea4fefde8f946a8f830ac1ee9b0d662288398`；立卡 P-453 · 完工回写 P-454），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.41`](./development-tasks-completed.md#task-p1.41) §3.4ed。DoD P141-P1～P5 已交付（直读、L549 前 Evidence dump、回归不掩盖失败、专项报告、ledger L162 更新但仍不核销）。**dump 落地 ≠ #6 已定性**；不宣称 #6 已修好；不升格独立证据。


### 3.4ee spawn ENOENT 修证：裸名 npm/npx Windows 正确解析（TASK-P1.42 · COMPLETED · 迁出）

#### 【Task P1.42】spawn ENOENT 修证：裸名 npm/npx Windows 正确解析 `[COMPLETED]`

<a id="task-p1.42"></a>

> **迁出注记**：`TASK-P1.42` 已于 P-457 完工回写（施工 [#609](https://github.com/he18718143986-design/IDE/pull/609) → main `b38484b6ee2f1df4abc44996e8767933a6764647`；立卡 P-456 · 完工回写 P-457），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.42`](./development-tasks-completed.md#task-p1.42) §3.4ee。DoD P142-P1～P5 已交付（直读、`resolveNpmLikeLauncher`、负向/回归、专项报告、ledger L162 改挂预览 400）。**execute/验证侧 ENOENT 已修证核销**；**不宣称 #6 已修好**（整例仍挂预览 400，`app-runner.ts` cousin 另案）；不升格独立证据。



### 3.4ef 预览 400 修证：app-runner.ts npm.cmd 平台感知解析（TASK-P1.43 · COMPLETED · 迁出）

#### 【Task P1.43】预览 400 修证：app-runner.ts npm.cmd 平台感知解析 `[COMPLETED]`

<a id="task-p1.43"></a>

> **迁出注记**：`TASK-P1.43` 已于 P-460 完工回写（施工 [#613](https://github.com/he18718143986-design/IDE/pull/613) → main `92ea2a6d4fdbcb5e12011f5ce18d00bfc836dee9`；立卡 P-459 · 完工回写 P-460），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.43`](./development-tasks-completed.md#task-p1.43) §3.4ef。DoD P143-P1～P5 已交付（直读、`resolvePreviewNpmLauncher`、负向/回归、专项报告、ledger L162 整行核销）。Windows Unit job `145715930143`：**#6 整例转绿**（golden-slice ✓；Q3 dump `http_status=200` / `status=RUNNING`）。**不宣称产品验收或端到端闭环已稳定**；不升格独立证据（第七次仍是 P1.31）。




### 3.4eg L163 剩余挂账修证：#26 无系统 zip、#28 `/tmp` 硬编码（TASK-P1.44 · COMPLETED · 迁出）

#### 【Task P1.44】L163 剩余挂账修证：#26 无系统 zip、#28 `/tmp` 硬编码 `[COMPLETED]`

<a id="task-p1.44"></a>

> **迁出注记**：`TASK-P1.44` 已于 P-462 完工回写（施工 [#616](https://github.com/he18718143986-design/IDE/pull/616) → main `eb5a9a9f97c9abda0e3642ed781bc412b1094c4e`；立卡 P-461 · 完工回写 P-462），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.44`](./development-tasks-completed.md#task-p1.44) §3.4eg。DoD P144-P1～P5 已交付（直读归因、#26 纯 JS zip、#28 `hostEscapeObservePath`、负向/回归、专项报告、ledger L163 整行核销）。Windows Unit job `145769319349`：**0 failed 全绿**（`task-h8-records-export-cleanup.test.ts` 5/5；`worker-self-serve-verify.test.ts` 36/36）。**不宣称 Windows 真机验收通过**（CI 单测 ≠ 真机验收）；不宣称产品验收或端到端闭环已稳定；不升格独立证据（第七次仍是 P1.31）。



### 3.4eh P-447 补测：900s 超时路径与 `.git` 目录 tmpfs 遮蔽（TASK-P1.45 · COMPLETED · 迁出）

#### 【Task P1.45】P-447 补测：`SANDBOX_ENFORCED` 下 900s 超时路径与 `.git` 为目录时 tmpfs 遮蔽 `[COMPLETED]`

<a id="task-p1.45"></a>

> **迁出注记**：`TASK-P1.45` 已于 P-464 完工回写（施工 [#619](https://github.com/he18718143986-design/IDE/pull/619) → main `3ba69c7f798d6bc1abbf24afdfbb4b4ce1707851`；立卡 P-463 · 完工回写 P-464），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.45`](./development-tasks-completed.md#task-p1.45) §3.4eh。DoD P145-P1～P5 已交付（直读超时/tmpfs 链路、`timeoutMs=5000` 等价超时回收、目录 `.git` tmpfs 遮蔽、专项报告/证据、L153 部分实测补记）。900s **等价验证、非墙钟满跑**；目录 `.git` 时 `Tmpfs` 含 `/work/.git`、容器内遮蔽、宿主未写穿。#619 Windows Unit `RadarGraph.perf` 16ms 边界曾失败一次、单 job 重跑转绿，按 **CI 抖动**记录、不立卡。**不宣称运行态隔离已完全验证**；不升格独立证据（第七次仍是 P1.31）；L153 **不予整行完全核销**（CapEff 仍未练到）。

### 3.4ei P-447 补测：`/proc` CapEff 能力集验证（TASK-P1.46 · COMPLETED · 迁出）

#### 【Task P1.46】P-447 补测：`/proc` CapEff 能力集验证 `[COMPLETED]`

<a id="task-p1.46"></a>

> **迁出注记**：`TASK-P1.46` 已于 P-466 完工回写（施工 [#622](https://github.com/he18718143986-design/IDE/pull/622) → main `dbc9f0f8063bddf6698486a0a36fb259b1c8619b`；立卡 P-465 · 完工回写 P-466），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.46`](./development-tasks-completed.md#task-p1.46) §3.4ei。DoD P146-P1～P4 已交付（直读 CapDrop/CapAdd/SecurityOpt、`SANDBOX_ENFORCED` 下 CapEff/CapBnd=`0000000000000002` 仅 `CAP_DAC_OVERRIDE` 与配置逐项匹配、专项报告/证据、L153 整行核销）。900s 仍按 P1.45 **缩短等价、非墙钟满跑**。**不宣称运行态隔离已完全验证**；不升格独立证据（第七次仍是 P1.31）；P-447 §7 挂建议（`gitTmpfsSkipped*` 未落盘、DENY 模型驱动改文件、AutoRemove stderr）保留诚实说明、不立卡。

### 3.4ej 独立 Verification Worker 可行性评估（TASK-P1.47 · COMPLETED · 迁出）

#### 【Task P1.47】独立 Verification Worker 可行性评估 `[COMPLETED]`

<a id="task-p1.47"></a>

> **迁出注记**：`TASK-P1.47` 已于 P-468 完工回写（施工 [#625](https://github.com/he18718143986-design/IDE/pull/625) → main `05ae3ed03133a92b09d71e21e19b2f6b774ef95d`；立卡 P-467 · 完工回写 P-468），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.47`](./development-tasks-completed.md#task-p1.47) §3.4ej。DoD P147-P1～P4 已交付（直读 Evidence/Merger 链路与信任模型图、三档设计选项未选定、与既有挂账并列关系、专项报告 [`p1-47-verification-worker-eval.md`](../ledger/p1-47-verification-worker-eval.md)）。**Q2：现阶段不立施工卡**；**Q3：报告 P2/P3 只挂账**。层 3 独立可信证明**尚未建立**；不宣称独立验收已建立；不升格独立证据；不提前核销 L153/L161/L162/L163；900s 仍缩短等价非满跑；不宣称运行态隔离已完全验证。

### 3.4ek 阶段 1：OFFLINE 真实有效（TASK-P1.48 · COMPLETED · 迁出）

#### 【Task P1.48】阶段 1：OFFLINE 真实有效——修复官方 Docker 派工路径并证明容器运行时无出站 `[COMPLETED]`

<a id="task-p1.48"></a>

> **迁出注记**：`TASK-P1.48` 已于 P-470 完工回写（施工 [#628](https://github.com/he18718143986-design/IDE/pull/628) → main `901a9ba71fd4423645d581b1f68a0a9e774d06f9`；立卡 P-469 · 完工回写 P-470），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.48`](./development-tasks-completed.md#task-p1.48) §3.4ek。DoD P148-P1～P5 已交付（直读确认 P1.36 占位客户端已解 Key 门禁、产品零 diff；无 Key 可进围栏跑预设命令且无隐式模型能力；`NetworkMode=none` 运行时实证 curl/DNS/直连 IP 全失败；专项报告 [`p1-48-offline-no-egress.md`](../ledger/p1-48-offline-no-egress.md) + [`p1-48-evidence/`](../ledger/p1-48-evidence/)；ledger §5-1 修证核销、§5-6 阶段 1 部分核销并为阶段 2 MODEL_GATEWAY 预留挂账）。**不宣称运行态隔离已完全验证**；不升格独立证据；不把 900s 写成满跑；不实现阶段 2/3/4；不改 DENY 语义。


### 3.4el 阶段 2：MODEL_GATEWAY 评估与设计（TASK-P1.49 · COMPLETED · 迁出）

#### 【Task P1.49】阶段 2：MODEL_GATEWAY 评估与设计——代理网关持供应商凭据、容器内 agent 只见网关地址无任意出站 `[COMPLETED]`

<a id="task-p1.49"></a>

> **迁出注记**：`TASK-P1.49` 已于 P-473 完工回写（评估报告 [#631](https://github.com/he18718143986-design/IDE/pull/631) → main `0084e034d2870f941a06a04af4f27c749a654e50`；立卡 P-471 · 报告合入正式条 P-472 · 完工回写 P-473），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.49`](./development-tasks-completed.md#task-p1.49) §3.4el。DoD P149-P1～P5 已交付（直读网络档位接线与占位客户端/`sandbox_witness` 见证面；设计选项 C1/C2·W1/W2/W3·G1/G2/G3·E1/E2/E3 只出不选定；威胁模型；专项报告 [`p1-49-model-gateway-eval.md`](../ledger/p1-49-model-gateway-eval.md)；ledger L172 按结果补记）。**Q2：现阶段不立施工卡**（选项未选定；选定后值得立，估算 L 起）；**Q3：阶段 3/4 只挂账**。**不宣称 MODEL_GATEWAY 已建立**；不实现网关；不升格独立证据；不提前核销他行；不并入阶段 3/4。


### 3.4em 阶段 2：MODEL_GATEWAY 施工——最小切片 G2+C1+W1+E1（TASK-P1.50 · COMPLETED · 迁出）

#### 【Task P1.50】阶段 2：MODEL_GATEWAY 施工——最小切片 G2+C1+W1+E1 `[COMPLETED]`

<a id="task-p1.50"></a>

> **迁出注记**：`TASK-P1.50` 已于 P-475 完工回写（施工 [#634](https://github.com/he18718143986-design/IDE/pull/634) → main `b5649e7aef3089afa9dbc96054bca132c02a3210`；立卡 P-474 · 完工回写 P-475），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.50`](./development-tasks-completed.md#task-p1.50) §3.4em。DoD 已交付（G2 宿主代理仅 Node 内置模块；C1 Key 只留宿主；W1 域名精确白名单；E1 `sandbox_witness` 出站策略/网关标识；mock `overall_ok=true`；真容器 NetworkMode/exec 待补测；专项报告 [`p1-50-model-gateway.md`](../ledger/p1-50-model-gateway.md)）。ledger L172：阶段 2 最小切片落地；真容器补测与阶段 3/4 继续挂账。**不宣称 MODEL_GATEWAY 已完全建立**；不改 DENY 默认；不升格独立证据；不并入阶段 3/4。



### 3.4en 阶段 2 残留：真容器 NetworkMode/exec 补测（TASK-P1.51 · COMPLETED · 迁出）

#### 【Task P1.51】阶段 2 残留：真容器 NetworkMode/exec 补测 `[COMPLETED]`

<a id="task-p1.51"></a>

> **迁出注记**：`TASK-P1.51` 已于 P-479 完工回写（测量 [#639](https://github.com/he18718143986-design/IDE/pull/639) → main `e883aae77f9fac6c97a07fa0bbc399137a813c04`；立卡 P-476 · 完工回写 P-479），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.51`](./development-tasks-completed.md#task-p1.51) §3.4en。结论**补测未过、缺陷转卡**（非核销）：`overall_ok=false`；G2 IPC 缺陷转 TASK-P1.53（P-480）；ledger L172 阶段 2 不核销。

### 3.4eo Baseline Gate 三层语义拆分（TASK-P1.52 · COMPLETED · 迁出）

#### 【Task P1.52】Baseline Gate 三层语义拆分 `[COMPLETED]`

<a id="task-p1.52"></a>

> **迁出注记**：`TASK-P1.52` 已于 P-478 完工回写（施工 [#638](https://github.com/he18718143986-design/IDE/pull/638) → main `a4eff5dd480eed14f44597c006a492f0b4597d95`；立卡 P-477 · 完工回写 P-478），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.52`](./development-tasks-completed.md#task-p1.52) §3.4eo。选 A：只做语义分层、不改合并门禁。诚实口径：九条底线检查目前全是固定样本自检，Evidence 的 `PASSED` 不代表对当前合同做过底线验证，且该结果经退出码进入合并判定；三层语义拆开后自检结果可辨识，但仍经退出码进入合并判定；「orchestrator 改消费真实检查层」修证建议挂账（须先补九项真实检查体或设计过渡档；直接切换会让所有带底线命令的合同 `BLOCKED`；不立卡、不提前核销）；不宣称独立验收已建立；P0 风险未宣称解除。

### 3.4ep G2 IPC 修复可行性评估（TASK-P1.53 · COMPLETED · 迁出）

#### 【Task P1.53】G2 IPC 修复可行性评估 `[COMPLETED]`

<a id="task-p1.53"></a>

> **迁出注记**：`TASK-P1.53` 已于 P-481 完工回写（评估报告 [#642](https://github.com/he18718143986-design/IDE/pull/642) → main `30520fbc87586abe3f36722066115d2e18fe32be`；立卡 P-480 · 完工回写 P-481），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.53`](./development-tasks-completed.md#task-p1.53) §3.4ep。结论**评估完成、建议未选定**：关键新发现为直读推断、未实测：P1.51 测量脚本把网关起在同进程，容器探针经 `spawnSync docker exec` 同步执行致事件循环阻塞，超时可能为线束假象——「Docker Desktop 下 Node `listen(unix)` 从容器不可达」按现有证据不能算已确认，须另授权实测确认或推翻；能保持 agent 容器 `none` 的只有 O0a / O0b / O2 / O4，O1 / O3 破坏 `none` 或 C1 不建议，O5 未验证不推荐；建议 A/B/C 只出不选定，待 Tina 拍板；Linux 原生 Docker 未验证；阶段 2 不核销、继续挂账；不立施工卡。

### 3.4eq Baseline Gate 真实检查层评估与设计（TASK-P1.54 · COMPLETED · 迁出）

#### 【Task P1.54】Baseline Gate 真实检查层评估与设计 `[COMPLETED]`

<a id="task-p1.54"></a>

> **迁出注记**：`TASK-P1.54` 已于 P-483 完工回写（评估报告 [#645](https://github.com/he18718143986-design/IDE/pull/645) → main `4714c9212ab59a20484727babd1789e43bd1bfa9`；立卡 P-482 · 完工回写 P-483），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.54`](./development-tasks-completed.md#task-p1.54) §3.4eq。结论**评估完成、建议未选定**：九项真实检查体仍未实现、合并判定仍消费自检退出码（未改）；四项（写范围 / 测试完整性 / 退出码 / 知识库）已有真实执法、真实检查层多为「接线」；test-integrity / exit-codes 受时序约束只能进程内、循环后评估；回滚三项与主线回归须先定性；建议 A/B/C 只出不选定，待 Tina 拍板；「orchestrator 改消费真实检查层」继续挂账、不提前核销；不宣称独立验收已建立；不立施工卡。

### 3.4er Baseline Gate 真实检查层定性（TASK-P1.55 · COMPLETED · 迁出）

#### 【Task P1.55】Baseline Gate 真实检查层定性——回滚三项 / 主线回归 / 「不适用」结论语义 `[COMPLETED]`

<a id="task-p1.55"></a>

> **迁出注记**：`TASK-P1.55` 已于 P-485 完工回写（定性报告 [#648](https://github.com/he18718143986-design/IDE/pull/648) → main `e1b7c507274c06d3189cec85c4bcfb1c1b96f5bd`；立卡 P-484 · 完工回写 P-485），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.55`](./development-tasks-completed.md#task-p1.55) §3.4er。结论**定性完成、建议未选定**；门禁接线继续挂账、不核销；专项报告 [`p1-55-baseline-real-check-qualitative.md`](../ledger/p1-55-baseline-real-check-qualitative.md)。

### 3.4es Baseline Gate 聚合判定「alias 匹配即算数」旁路评估（TASK-P1.56 · COMPLETED · 迁出）

#### 【Task P1.56】Baseline Gate 聚合判定「alias 匹配即算数」旁路评估 `[COMPLETED]`

<a id="task-p1.56"></a>

> **迁出注记**：`TASK-P1.56` 已于 P-487 完工回写（评估报告 [#651](https://github.com/he18718143986-design/IDE/pull/651) → main `18d18c2a0d41958cfb569931c895778519aa2bbd`；立卡 P-486 · 完工回写 P-487），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.56`](./development-tasks-completed.md#task-p1.56) §3.4es。结论**评估完成、修复方向未选定**：攻击面已挡 1 / 未挡 6 / 不确定 4（「未挡」为直读推断可达性、未实测）；修复方向 F1–F6 只出不选定；门禁接线继续挂账、不核销；专项报告 [`p1-56-alias-bypass-eval.md`](../ledger/p1-56-alias-bypass-eval.md)。

### 3.4et Baseline Gate alias 旁路最小修复——F1+F2+F3 + B8 豁免显式标注（TASK-P1.57 · COMPLETED · 迁出）

#### 【Task P1.57】Baseline Gate alias 旁路最小修复——F1+F2+F3 + B8 豁免显式标注 `[COMPLETED]`

<a id="task-p1.57"></a>

> **迁出注记**：`TASK-P1.57` 已于 P-489 完工回写（施工 [#654](https://github.com/he18718143986-design/IDE/pull/654) → main `ee860b50562e0fbdb4bdc2563be0b56a860097af`；立卡 P-488 · 完工回写 P-489），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.57`](./development-tasks-completed.md#task-p1.57) §3.4et。结论 **F1+F2+F3 + B8 标注落地**：B5 / B6 / B7 封住，B3 / B9 收窄未全封，B8 豁免保留仅标注，F4 / F5 / F6 继续挂账；「已封」基于测试与直读、未经现场实测；门禁接线**继续挂账、不核销**。

### 3.4eu Baseline Gate 真实检查层第一批——O2 逐项登记切换 + O4 聚合阶段进程内评估（四个 S 项）（TASK-P1.58 · COMPLETED · 迁出）

#### 【Task P1.58】Baseline Gate 真实检查层第一批——O2 逐项登记切换 + O4 聚合阶段进程内评估（四个 S 项） `[COMPLETED]`

<a id="task-p1.58"></a>

> **迁出注记**：`TASK-P1.58` 已于 P-491 完工回写（施工 [#657](https://github.com/he18718143986-design/IDE/pull/657) → main `4289c152f992bc59b8c160087a837d755ac08786`；立卡 P-490 · 完工回写 P-491），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.58`](./development-tasks-completed.md#task-p1.58) §3.4eu。结论**真实检查层第一批落地**：四个 S 项（写范围 / 测试完整性 / 退出码 / 知识库）接线既有执法并经 O2 登记，O4 聚合阶段进程内评估、合成条目如实标注非子进程，门禁只升不降；「不适用」仅知识库项 NA-KB-1；凭据 / 回滚三项 / 主线回归未登记、继续自检；结论基于测试与直读、未经现场实测；门禁接线部分落地、其余继续挂账，不整行核销。

### 3.4ev Baseline Gate 真实检查层第二批——回滚三项 + 主线回归登记（TASK-P1.59 · COMPLETED · 迁出）

#### 【Task P1.59】Baseline Gate 真实检查层第二批——回滚三项 + 主线回归登记 `[COMPLETED]`

<a id="task-p1.59"></a>

> **迁出注记**：`TASK-P1.59` 已于 P-497 完工回写（施工 [#664](https://github.com/he18718143986-design/IDE/pull/664) → main `1ba64adaaff206f2a58823e6febbd7c6ff02e817`；立卡 P-492 · 修卡 P-495 · 施工期锚点同步 P-496 · 完工回写 P-497），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.59`](./development-tasks-completed.md#task-p1.59) §3.4ev。结论**真实检查层第二批落地**：回滚三项（R-γ 改动面决定适用 + R-β 登记回滚回归须真跑）与主线回归（M-α，消费 `scripts/mainline-regression.mjs` 实际执行，basis 标 `alignment: pending`）经 O2 登记，登记表 8/9；「不适用」白名单加四项（NA-RB-1 / NA-ML-1），输入读不到判 BLOCKED；凭据项未登记、继续自检；结论基于测试与直读、未经现场实测；门禁接线部分落地、其余继续挂账，不整行核销。

### 3.4ew Baseline Gate 凭据项真实检查评估——凭据不出进程问题与候选方案（TASK-P1.60 · COMPLETED · 迁出）

#### 【Task P1.60】Baseline Gate 凭据项真实检查评估——凭据不出进程问题与候选方案 `[COMPLETED]`

<a id="task-p1.60"></a>

> **迁出注记**：`TASK-P1.60` 已于 P-494 完工回写（评估报告 [#661](https://github.com/he18718143986-design/IDE/pull/661) → main `67fbf5899266c03f69bd1c3be24d82c5920e1d96`；立卡 P-493 · 完工回写 P-494），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.60`](./development-tasks-completed.md#task-p1.60) §3.4ew。结论**评估完成、可登记但缺本合同事实源、建议未选定**：现有凭据检查体为机制自检；六处 fail-closed 断言不留本合同记录；倾向 S-α + D5 单独立施工卡（估算 M），只出不选定；门禁接线继续挂账、不核销；专项报告 [`p1-60-credential-gate-eval.md`](../ledger/p1-60-credential-gate-eval.md)。

### 3.4ex Baseline Gate 主线回归三清单对齐评估——TS 8 项 / `.mjs` 9 项 / 实跑 6 文件（TASK-P1.61 · COMPLETED · 迁出）

#### 【Task P1.61】Baseline Gate 主线回归三清单对齐评估——TS 8 项 / `.mjs` 9 项 / 实跑 6 文件 `[COMPLETED]`

<a id="task-p1.61"></a>

> **迁出注记**：`TASK-P1.61` 已于 P-499 完工回写（评估报告 [#667](https://github.com/he18718143986-design/IDE/pull/667) → main `900ee3dd1c0a07fa52f45bda04640b034c9c696a`；立卡 P-498 · 完工回写 P-499），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.61`](./development-tasks-completed.md#task-p1.61) §3.4ex。结论**评估完成、漂移未造成门禁假绿假红、语义缺口两项、对齐方案未选定**：三向 diff TS 8 / `.mjs` 指纹 9 / 实跑 6；真实层只看 `.mjs` 执行结果，`alignment: pending` 为常量不进判定；语义缺口为 6 个声明回归不在本合同实跑、h5 / h6 / h8 无存在性锁（直读推断未实测）；对齐选项只列不选（倾向 B1+S1+R1）；门禁接线继续挂账、不核销；专项报告 [`p1-61-mainline-regression-alignment-eval.md`](../ledger/p1-61-mainline-regression-alignment-eval.md)。

### 3.4ey 主线回归三清单对齐施工——B1 以实跑为准收窄声明 + S1 共享 JSON 事实源 + R1 关系规则（TASK-P1.62 · COMPLETED · 迁出）

#### 【Task P1.62】主线回归三清单对齐施工——B1 以实跑为准收窄声明 + S1 共享 JSON 事实源 + R1 关系规则 `[COMPLETED]`

<a id="task-p1.62"></a>

> **迁出注记**：`TASK-P1.62` 已于 P-501 完工回写（施工 [#670](https://github.com/he18718143986-design/IDE/pull/670) → main `38ad9ab997463c2dfdf9e4847dffe64943128c82`；立卡 P-500 · 完工回写 P-501），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.62`](./development-tasks-completed.md#task-p1.62) §3.4ey。结论**三清单对齐落地**：指纹 = 实跑 6 文件、节点 10 → 8（`merged` / `verify` 保留）、共享 JSON 单一事实源、R1 关系规则、basis `alignment: aligned`、改 JSON 旁路已堵；历史合同漏过未核实；主线项非独立验收；门禁接线继续挂账（8/9）、不整行核销。

### 3.4ez Baseline Gate 凭据项真实检查施工——S-α 语义 + D5 事实源（D1 进程内重扫 + D4 名称级存在性证明）（TASK-P1.63 · COMPLETED · 迁出）

#### 【Task P1.63】Baseline Gate 凭据项真实检查施工——S-α 语义 + D5 事实源（D1 进程内重扫 + D4 名称级存在性证明） `[COMPLETED]`

<a id="task-p1.63"></a>

> **迁出注记**：`TASK-P1.63` 已于 P-503 完工回写（施工 [#673](https://github.com/he18718143986-design/IDE/pull/673) → main `f1e49f013a6d2667a00bfb47bee6b013ce448aea`；立卡 P-502 · 完工回写 P-503），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.63`](./development-tasks-completed.md#task-p1.63) §3.4ez。结论**凭据项真实检查落地、9/9 已登记**：S-α 语义 + D5 事实源；D4 basis 仅 `vault_active` / `backend_kind` / `secrets_considered`；无活跃库 / 读取出错 / 未 hydrate（`vault_not_hydrated` 正式口径）BLOCKED、活跃空库通过记 0、命中 GATE_FAILED；命令输出已脱敏、判别力主要来自合同文本；覆盖面仅保险库值；历史合同未核实；非独立验收；不算完成 gate wiring，门禁接线挂账仍待评估核销、不整行核销。专项报告 [`p1-63-credential-real-check.md`](../ledger/p1-63-credential-real-check.md)。

### 3.4fa Baseline Gate 门禁接线挂账核销评估——9/9 已登记后 ledger L173 整行核销 / 收窄 / 维持（TASK-P1.64 · COMPLETED · 迁出）

#### 【Task P1.64】Baseline Gate 门禁接线挂账核销评估——9/9 已登记后 ledger L173 整行核销 / 收窄 / 维持 `[COMPLETED]`

<a id="task-p1.64"></a>

> **迁出注记**：`TASK-P1.64` 已于 P-505 完工回写（评估报告 [#676](https://github.com/he18718143986-design/IDE/pull/676) → main `dd6199fe20faf0ad64182f7bc05884472766be11`；立卡 P-504 · 完工回写 P-505），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.64`](./development-tasks-completed.md#task-p1.64) §3.4fa。结论**评估完成、原挂账主体已落地、残余继续挂账、核销选项未选定（倾向 B 收窄，待 Tina 拍板）**：9/9 登记、白名单限 5 项、三清单对齐、改 JSON 旁路已堵、B5 / B6 / B7 已封；B3 / B9 收窄未全封、B8 仅标注、F4 / F5 / F6 独立挂账、凭据覆盖面缺口、「已封」未经现场实测、历史合同漏检未核实；不算独立验收；ledger Baseline Gate 行不整行核销（表格结构修复后 L174）。专项报告 [`p1-64-gate-wiring-debt-eval.md`](../ledger/p1-64-gate-wiring-debt-eval.md)。

### 3.4fb G2 IPC 判别实测——O0a 线束修正后重跑（P1.53 建议路径 A）（TASK-P1.65 · COMPLETED · 迁出）

#### 【Task P1.65】G2 IPC 判别实测——O0a 线束修正后重跑（P1.53 建议路径 A） `[COMPLETED]`

<a id="task-p1.65"></a>

> **迁出注记**：`TASK-P1.65` 已于 P-511 完工回写（证据/报告 [#683](https://github.com/he18718143986-design/IDE/pull/683) → main `4a15f2ab746d2fce540b8a47a2a6ec87a5a90016`；测量脚本 [#682](https://github.com/he18718143986-design/IDE/pull/682) → `5c72d1e91e67da6adaede21d7dcf5111a353b5aa`；立卡 P-509 · 证据落盘 P-510 · 完工回写 P-511），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.65`](./development-tasks-completed.md#task-p1.65) §3.4fb。结论**O0a 判别实测完成、只列事实与倾向、建议未选定**：V0/C3 各 5/5×2 curl 28（t≈8.0s）复现同进程+`spawnSync` 超时；超时根因定位为 `spawnSync` 阻塞事件循环致同进程 unix socket 无法 accept，与网关实现无关；V1/V2/C1/C2 各 10/10 通过；宿主同 socket 六变体 allow=200/deny=403；`--network none`/无凭据/Daemon LISTEN 10→10；`summary.json` 机器预判 `supports_H1` 仅供参考。不算独立验收；不升格独立证据；**G2 IPC 挂账与阶段 2 不核销**。专项报告 [`p1-65-g2-ipc-o0a-rerun.md`](../ledger/p1-65-g2-ipc-o0a-rerun.md) + [`p1-65-evidence/`](../ledger/p1-65-evidence/)。

### 3.4fc G2 IPC 修复——V2 网关独立子进程宿主模块 + 测试（TASK-P1.66 · COMPLETED · 迁出）

#### 【Task P1.66】G2 IPC 修复——V2 网关独立子进程宿主模块 + 测试 `[COMPLETED]`

<a id="task-p1.66"></a>

> **迁出注记**：`TASK-P1.66` 已于 P-513 完工回写（施工 [#686](https://github.com/he18718143986-design/IDE/pull/686) → main `c856cb02ba88423c4a5e7ac895556b072d0f44e5`；立卡 P-512 · 完工回写 P-513），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.66`](./development-tasks-completed.md#task-p1.66) §3.4fc。结论**V2 网关独立子进程宿主模块与测试已交付、未接线**：宿主类 `ModelGatewayChildHost` + 子进程入口（配置只走 stdin、密钥不经 argv / env）+ 7 例测试（父进程 `spawnSync` 阻塞期间同 socket allow=200 / deny=403 各 10/10）；Daemon 运行时行为零变化；合入不算修复生效、不算独立验收、不升格独立证据；**G2 IPC 挂账与阶段 2 不核销**；接线卡另立。专项报告 [`p1-66-g2-ipc-gateway-child-host.md`](../ledger/p1-66-g2-ipc-gateway-child-host.md)。

### 3.4fd G2 IPC 接线——`server.ts` 接入网关独立子进程 + Docker 复测（TASK-P1.67 · COMPLETED · 迁出）

#### 【Task P1.67】G2 IPC 接线——`server.ts` 接入网关独立子进程 + Docker 复测 `[COMPLETED · 迁出]`

<a id="task-p1.67"></a>

> **迁出注记**：`TASK-P1.67` 已于 P-515 完工回写（施工 [#689](https://github.com/he18718143986-design/IDE/pull/689) → main `157d703f8129d9e04f915d8032579a4b028aeef8`；立卡 P-514 · 完工回写 P-515），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.67`](./development-tasks-completed.md#task-p1.67) §3.4fd。结论**`server.ts` 已 opt-in 接入 `ModelGatewayChildHost`（启停拉起回收、stdin 传参、异常回收 fail-closed）+ 6 例接线测试 + 专项报告**：缺省不启用、既有启停零变化；`onExit` unexpected → `modelGatewayChildFault` / `E_MODEL_GATEWAY_CHILD_UNAVAILABLE`，不静默降级。专项报告 [`p1-67-g2-ipc-wiring.md`](../ledger/p1-67-g2-ipc-wiring.md) 写明 **Docker 复测 = 待本机复测**；**不算独立验收、不升格独立证据**；**G2 IPC 挂账与阶段 2 不核销**（核销待复测后评估）。


### 3.4fe F4 / F5 / F6 挂账处置评估——Baseline Gate 残余攻击面相关挂账逐项核对落地状态与处置建议（TASK-P1.68 · COMPLETED · 迁出）

#### 【Task P1.68】F4 / F5 / F6 挂账处置评估——Baseline Gate 残余攻击面相关挂账逐项核对落地状态与处置建议 `[COMPLETED · 迁出]`

<a id="task-p1.68"></a>

> **迁出注记**：`TASK-P1.68` 已于 P-519 完工回写（评估报告 [#694](https://github.com/he18718143986-design/IDE/pull/694) → main `b3d82cddd4990e781b10b7420566c4bacdc20c3e`；立卡 P-518 · 完工回写 P-519），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.68`](./development-tasks-completed.md#task-p1.68) §3.4fe。结论**评估完成、F4 / F5 / F6 均未落地、三项倾向收窄表述 + 继续挂账、不核销、处置未选定（待 Tina 拍板）**：F4——零底线豁免三处代码未改（注入条件 `orchestrator.ts` L1287–1305、`baselineRequired` L1611–1613 / `baselineBlocked` L1725、真实层只在 `if (baselineRequired)` L1638 内求值），且自 P-491 起零底线合同同样跳过 9 项真实检查层（含凭据扫描），豁免面扩大；可达面为 LEGACY_DIRECT（含缺 `creation_mode` 的存量合同）且无底线 alias 的合同，该路径一律人工批准（直读推断、未实测；历史合同未核实）。F5——运行期「底线 alias 跑标准命令」已由 F1 / F2 / F3 fail-closed（直读、未实测），剩余为 Evidence 不记命令形状、事后无法自证（`evidence.schema.ts` L122–129，触及 Evidence schema）。F6——F2 后差异展示价值收窄，剩余为批准卡（`ContractCard.tsx` L76–83）不标零底线合同、不标非标准形状，只能提示、不封 B3；倾向收窄后可考虑另立施工卡。附带观察（未实测）：保留别名 `baseline-real-check` 守卫只在底线合同分支内。不算独立验收；不升格独立证据；F4 / F5 / F6 不提前核销。专项报告 [`p1-68-f4-f5-f6-debt-eval.md`](../ledger/p1-68-f4-f5-f6-debt-eval.md)（P-519 补记 §3.1 文件名、§9 修订记录）。

### 3.4ff F4 残余：零底线豁免封堵——LEGACY_DIRECT 零底线合同豁免收口（TASK-P1.69 · COMPLETED · 已迁出）

<a id="task-p1.69"></a>

> **迁出注记**：`TASK-P1.69` 已于 P-523 完工回写（施工 [#699](https://github.com/he18718143986-design/IDE/pull/699) → main `49bf862ed1562e995eeb00f47c0127fb7803730e`；立卡 P-521 · 修卡 P-522 · 完工回写 P-523），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.69`](./development-tasks-completed.md#task-p1.69) §3.4ff。`delivered` 锚定 #699 / `49bf862ed1562e995eeb00f47c0127fb7803730e`。结论**F4 零底线豁免封堵（D-A + 附加 D-C）已落地**：`LEGACY_DIRECT`（含缺 `creation_mode`）且命令非空时注入九条底线并进真实层；保留别名 `baseline-real-check` 守卫移出 `baselineRequired` 分支；18 夹具 `SEALED_SPEC`、3 豁免断言改写、`p0-4` I4/I6 改写、慢速套件拆分与 CI Slow job 一并交付；专项报告 [`p1-69-f4-baseline-exemption-closure.md`](../ledger/p1-69-f4-baseline-exemption-closure.md)。**封堵落地 ≠ F4 核销**——封堵效果未实测、Linux / 真供应商未验证，F4 收窄后残余项继续挂账；不算独立验收；不升格独立证据。

### 3.4fg F5 残余：Evidence schema 扩展——验证结果记 executable / args + 合同命令绑定（TASK-P1.70 · COMPLETED · 已迁出）

<a id="task-p1.70"></a>

> **迁出注记**：`TASK-P1.70` 已于 P-524 完工回写（施工 [#701](https://github.com/he18718143986-design/IDE/pull/701) → main `458304bccf5d3b992d72ea82fa9431b75deec84d`；立卡 P-521 · 完工回写 P-524），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.70`](./development-tasks-completed.md#task-p1.70) §3.4fg。`delivered` 锚定 #701 / `458304bccf5d3b992d72ea82fa9431b75deec84d`。结论**F5 Evidence schema 扩展（executable / args + 合同命令绑定）已落地**：验证结果可选记命令形状；bundle 可选 `command_binding`；采集段脱敏写入并纳入既有签名；旧证据兼容；专项报告 [`p1-70-evidence-command-shape.md`](../ledger/p1-70-evidence-command-shape.md)。**扩展落地 ≠ F5 核销**——扩展效果未实测、事后审计面其余项继续挂账；不算独立验收；不升格独立证据。


### 3.4fh F6 残余：Console 批准卡提示——零底线合同与非标准形状底线命令标注（TASK-P1.71 · COMPLETED · 已迁出）

<a id="task-p1.71"></a>

> **迁出注记**：`TASK-P1.71` 已于 P-525 完工回写（施工 [#703](https://github.com/he18718143986-design/IDE/pull/703) → main `b6263b4bd872cb172c33fe471a512932e95cbcc0`；立卡 P-521 · 完工回写 P-525），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.71`](./development-tasks-completed.md#task-p1.71) §3.4fh。`delivered` 锚定 #703 / `b6263b4bd872cb172c33fe471a512932e95cbcc0`。结论**F6 Console 批准卡提示（零底线 + 非标准形状）已落地**：前端镜像常量 + 一致性测试；批准卡可批准时零底线必显 / 非标准形状逐条标注；`canApprove`/`onApprove` 语义未改；专项报告 [`p1-71-approval-card-baseline-hint.md`](../ledger/p1-71-approval-card-baseline-hint.md)。**提示落地 ≠ F6 核销**——提示效果未实测、B4 有效性不确定、F6 收窄后残余项继续挂账；不封 B3；不算独立验收；不升格独立证据。


### 3.4fi F4/F5/F6 残余项实测评估——封堵/扩展/提示效果实测 + Linux/真供应商验证可行性评估（TASK-P1.72 · COMPLETED · 已迁出）

<a id="task-p1.72"></a>

> **迁出注记**：`TASK-P1.72` 已于 P-527 完工回写（评估报告与完工回写同 PR，评估 docs PR [#706](https://github.com/he18718143986-design/IDE/pull/706)（合入后补 squash SHA）；立卡 P-526 · 开工基线 main `2bc2f92f539c807266e95ba8039c492b8467e98e`），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.72`](./development-tasks-completed.md#task-p1.72) §3.4fi。结论**评估完成、F4/F5/F6 收窄后残余「未实测/未验证」清单已落盘、五项可行路径已判定、处置选项只出不选定、不核销**：F4——封堵效果未实测、Linux/真供应商未验证（D-A+D-C 代码已落地，落地≠核销）；F5——扩展效果未实测，事后审计面其余项（F2 不记被替换形状 / merger 独立核验未做 / 签名后 clamp 观察）继续挂账；F6——提示效果未实测、B4 不确定、不封 B3。路径判定：封堵/扩展效果实测沙箱可行（完整核销前置倾向本机复测）；提示效果组件单测部分可行、浏览器需本机；Linux 需本机；真供应商需真凭据→另立卡。专项报告 [`p1-72-f4-f5-f6-residual-empirical-eval.md`](../ledger/p1-72-f4-f5-f6-residual-empirical-eval.md)。ledger L174 行首补记经 Tina 本轮授权（评估完成、残余继续挂账不核销）；不算独立验收；不升格独立证据；F4/F5/F6 收窄后残余继续挂账。

### 3.4fj P0 安全路径闭环——Nonce 顺序 + Scope Digest + PASSED 负向验收 + 子进程边界 + TOCTOU 验证（TASK-P1.73 · COMPLETED · 已迁出）

<a id="task-p1.73"></a>

> **迁出注记**：`TASK-P1.73` 已于 P-534 完工回写（施工 [#710](https://github.com/he18718143986-design/IDE/pull/710) 合入 main `c942c278cddd349fa7af8022039b5e3b29fa3b72`），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.73`](./development-tasks-completed.md#task-p1.73) §3.4fj。结论**修复落地**：(a) Nonce 消费移至全部非破坏性校验与锁内基线重核之后原子执行（`merger.ts` L1093–1101 不消费 → L1225–1237 消费）；(b) `assertExecTokenForWrite` 增 Scope Digest 比对（`exec-token.ts` L225–268，`gateway.ts` L443–449 传入）；(c) PASSED 负向五路径不得可合并（5/5）；(d) 普通子进程**可越 Scope 写哨兵** → **架构缺口待拍板**（强制容器 vs 文档声明边界，本卡不定方向）；(e) `resolveSafeWorktreePath`→`writeFile` **TOCTOU 窗口存在**，未稳定复现按当次如实记录。专项报告 [`p1-73-p0-security-path-closure.md`](../ledger/p1-73-p0-security-path-closure.md)。**修复落地 ≠ 安全认证**；不算独立验收；不升格独立证据（第七次仍 `contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；第六次仍 P-427）；不核销任何挂账；未读凭据。

### 3.4fk Stagent 交互全面审计复核与优化清单（TASK-P1.74 · COMPLETED · 已迁出）

<a id="task-p1.74"></a>

> **迁出注记**：`TASK-P1.74` 已于 P-532 完工回写（评估报告与完工回写同 docs PR；立卡 P-531 · 开工基线 official main `253cac1ccd20f7f05dedb0d598bd65e6d4c4a45d` / [#711](https://github.com/he18718143986-design/IDE/pull/711)），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.74`](./development-tasks-completed.md#task-p1.74) §3.4fk。结论**评估完成**：以外部《Stagent 现行用户旅程审计》为底稿（只作底稿不作结论），两层分开实读——规范目标（`supervisor.md` §13/§16/§18/§19、`user-journey.md`）≠ 前端实态；维持底稿核心判断与六条差距排序 G1>G2>G3>G4>G5>G6（G3/G5 收窄主语）；§19 L-10 投影已存在但前端未消费、§18 仍 `✅ 0` / `⏳ 39`；三阶段倾向维持（阶段 1=已立 P1.75/P1.76；阶段 2/3 暂缓后立卡）；处置只出不选定。专项报告 [`p1-74-interaction-audit.md`](../ledger/p1-74-interaction-audit.md)。**不核销**；不算独立验收；不升格独立证据；未读凭据；ledger README 未改；P1.75 / P1.76 仍 `NEW_TASK`。

### 3.4fl 四幕旅程可视化——消费 journey_stage 渲染方案/施工/试玩/已合入进度条（TASK-P1.75 · COMPLETED · 已迁出）

<a id="task-p1.75"></a>

> **迁出注记**：`TASK-P1.75` 已于 P-535 完工回写（施工 [#713](https://github.com/he18718143986-design/IDE/pull/713) squash 合入 main `2caeeb2227f15f4580ad11b2afbe161bcb5a739d`），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.75`](./development-tasks-completed.md#task-p1.75) §3.4fl。结论**四幕进度 UI 已落地**：纯前端消费已存 `journey_stage` / `journey_substate` / `journey_archived`，新组件 `JourneyFourActProgress` 挂入 Studio 中栏壳顶栏，缺省 / 非法 / aborted 有明确降级；新测 14 例全过；专项报告 [`p1-75-journey-four-act-ui.md`](../ledger/p1-75-journey-four-act-ui.md)。Daemon / `journey-stage.ts` / `presentation-projector.ts` / `supervisor.md` 零 diff。**四幕 UI 落地 ≠ 交互审计缺口全核销**（G1 核销与否待 P1.74 报告处置倾向拍板后另行收窄）；未做浏览器整页试玩；不算独立验收；不升格独立证据；不核销任何挂账；未读凭据。

### 3.4fm Mermaid 源码渲染为图形——MermaidCard 由文本改为图形（TASK-P1.76 · COMPLETED · 已迁出）

<a id="task-p1.76"></a>

> **迁出注记**：`TASK-P1.76` 已于 P-536 完工回写（施工 [#717](https://github.com/he18718143986-design/IDE/pull/717) squash 合入 main `e1e283ae5f64255ff25ebb58ef1d1f6a8debb400`；立卡 P-531 · 修卡 P-533 · 施工期修订 P-536），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.76`](./development-tasks-completed.md#task-p1.76) §3.4fm。结论**方案页三图已接数据并渲染为图形**：`schemeDraftFromMidpane` 三图经同文件 `buildMermaid*` 由中栏投影生成（空模块留空串），`MermaidCard` 动态导入 `mermaid@^12.4.1`（strict）渲染，抛错 / 空 SVG / 缺 `getBBox` 回退源码并明示；新测 9 例；J22A-P1 仅 L57–59 按 Q3 拍板限定改写（P-522 `p0-4` 先例留痕）；`elkjs` 按 EPL-2.0 使用（Tina 拍板）；专项报告 [`p1-76-mermaid-render.md`](../ledger/p1-76-mermaid-render.md)。Daemon / 门禁 / `render-scheme-diagrams.ts` / `PanoramaPane.tsx` 零 diff。**Mermaid 渲染落地 ≠ 交互审计缺口全核销**（G2 核销与否待 P1.74 处置倾向拍板后另行收窄）；真实图形渲染路径无自动化覆盖、未做浏览器实测；不算独立验收；不升格独立证据；不核销任何挂账；未读凭据。

### 3.4fn Demo 反馈环——方案页 Demo 补「修改原型」回流（TASK-P1.77 · COMPLETED · 已迁出）

<a id="task-p1.77"></a>

> **迁出注记**：`TASK-P1.77` 已于 P-544 完工回写（施工 [#726](https://github.com/he18718143986-design/IDE/pull/726) squash 合入 main `1545aee1608fb6dd80144b26a712c3c3872398a0`；立卡 P-537），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.77`](./development-tasks-completed.md#task-p1.77) §3.4fn，专项报告 [`p1-77-demo-feedback-loop.md`](../ledger/p1-77-demo-feedback-loop.md)。Q1 选 **(A)** 增强 `scheme-demo-embed`（`DemoPreviewPane` 零挂载、不删不改）；Q2 **不自动聚焦**（右栏 `AgentChatPane` 无聚焦接口且不在 writable，改为 Demo 区白话引导）；「回流生成新版本」= 点「修改原型」只回右栏对话改方案，本身不调 Daemon、不直接生成，新版本仍由「重新生成 Demo」生成。曾因 `multi-worktree-cross-talk` Windows 复现挂起，P1.82 评估（#729/`fb0a7637`）后 P-543 解挂。反馈循环落地 ≠ G3 缺口全核销（G3 待拍板收窄）；不算独立验收；不升格独立证据；不核销。

### 3.4fo 施工幕任务图收口——四处并列面收进「② 施工」幕位（TASK-P1.78 · COMPLETED · 已迁出）

<a id="task-p1.78"></a>

> **迁出注记**：`TASK-P1.78` 已于 P-542 完工回写（施工 [#727](https://github.com/he18718143986-design/IDE/pull/727) squash 合入 main `75eb927bd20cf5a6fbc9a97f9e793b4963693d49`），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.78`](./development-tasks-completed.md#task-p1.78)。施工幕任务图落地 ≠ 交互审计缺口全核销；不算独立验收；不升格独立证据；不核销。

### 3.4fp §19 L-10 规范修订——JourneyStage 投影表文与 renderSchemeDiagrams 表文对齐实态（TASK-P1.79 · COMPLETED · 已迁出）

<a id="task-p1.79"></a>

> **迁出注记**：`TASK-P1.79` 已于 P-539 完工回写（施工 [#721](https://github.com/he18718143986-design/IDE/pull/721) squash 合入 main `e5e0c77aed97feaef6ac8e4d1dcea5750d7c4fd6`；立卡 P-537），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.79`](./development-tasks-completed.md#task-p1.79) §3.4fp。结论**两行规范措辞已对齐实态**：`supervisor.md` L1090 改述 `renderSchemeDiagrams` 已实现、仅供 `PanoramaPane`、未接线方案页（方案页三图经 `buildMermaid*`，P1.76）；L1805（§19 L-10）改述 `journey_stage` 投影已下发、`JourneyFourActProgress` 只消费渲染（P1.75）、同页连续呈现未做；两行带「（P-539 修订）」尾注；§18 矩阵 / L1104 零 diff。**规范措辞修订 ≠ 功能交付核销，V-07 维持 ⏳ 不销**；L1104 同源滞后登记挂账不改；不算独立验收；不升格独立证据；不核销任何挂账；未读凭据。


### 3.4fq 子进程 OS 级边界方向与 TOCTOU 窗口处置评估——P1.73 遗留两项（TASK-P1.80 · COMPLETED · 已迁出）

<a id="task-p1.80"></a>

> **迁出注记**：`TASK-P1.80` 已于 P-540 完工回写（评估报告 [#723](https://github.com/he18718143986-design/IDE/pull/723) squash 合入 main `a3addeb518747837632cfcbeb7cc5ba7746170f2`；立卡 P-538），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.80`](./development-tasks-completed.md#task-p1.80) §3.4fq，专项报告 [`p1-80-subprocess-boundary-toctou-eval.md`](../ledger/p1-80-subprocess-boundary-toctou-eval.md)。结论为**评估完成、处置待拍板**：子进程边界 A 强制容器 / B 文档声明 / C 逐命令 OS 沙盒 / D 先 B 再 A 收窄，报告倾向 D；TOCTOU 处置 T1–T6，报告倾向 T4 先做、T1+T3 暂缓随边界方向定；Stagent 执行路径事实均为直读推断、未实测。**评估落地 ≠ 缺口核销**：P1.73 遗留两项继续挂账，处置待 Tina 拍板后另行立施工卡或收窄；不算独立验收；不升格独立证据；不核销任何挂账；未读凭据。

### 3.4fr 验证命令进容器——验证 / 义务测试命令改经容器宿主执行（子进程边界 A 收窄版）（TASK-P1.81 · IN_PROGRESS）

<a id="task-p1.81"></a>

#### 【Task P1.81】验证命令进容器——验证 / 义务测试命令改经容器宿主执行（子进程边界 A 收窄版） `[IN_PROGRESS]`

> **立卡说明（2026-12-11 · P-541）**：依 Tina 对 P1.80 处置拍板立卡（子进程边界选 D：先 B 文档声明，再把 A 收窄为「验证命令进容器」立卡**暂缓**）。操作者由我执行。纯 docs 变更，不改产品代码与测试。基线 official main `ddf2422731129d8e0e7600a10f50d377185393d5`（[#724](https://github.com/he18718143986-design/IDE/pull/724) / P-540）。当场实读 changelog 首条为 `## P-540`（第 524 条 / 可见 `355.`），全库无 `## P-541` 标题 / `TASK-P1.81` / `3.4fr` / `p1-81`；与文档声明及收窄登记共用 **P-541**（版本头第 **525** 条，可见 **`356.`**）；可见序号 `356.` ≠ 历史编号 P-356；**P-285 未占用、不改号**。本立卡不预建专项报告。估算 M · 优先级 P2 · **施工型** · **暂缓**：立卡 ≠ 开工，开工须 Tina 单卡点名。

> **开工授权（2026-12-13 · P-552）**：Tina 明确授权开始施工，并确认 Q1/Q2/Q3：仅覆盖 `SANDBOX_ENFORCED`；容器或镜像不可用时 **BLOCKED、fail-closed、绝不回落宿主**；使用 Linux ARM64 容器依赖，不复用 Mac `node_modules`。随后追加授权：(1) Gateway 最小可注入执行后端例外，Gateway 仍保留授权 / 白名单 / env grants / 预算 / LoopGuard / 审计；(2) 独立验证镜像构建定义与必要镜像选择接线；(3) `container-host.ts`、`docker-container-host.ts`、`process-host.ts` 的最小实时输出 / PID 接口扩展。原范围外其他文件和行为仍受原边界约束。**授权只允许施工 PR，不含合并授权**；PR 全绿及现场验证后仍须 Tina 单独批准合入。

>
> **来源**：P1.80 专报 [`p1-80-subprocess-boundary-toctou-eval.md`](../ledger/p1-80-subprocess-boundary-toctou-eval.md) §3.1 / §3.4 / §5.1（路径 A 收窄版）与 §2.3 暴露面 E1 / E2；P1.73 专报 [`p1-73-p0-security-path-closure.md`](../ledger/p1-73-p0-security-path-closure.md) §4 子进程边界（`ARCHITECTURE_GAP_PENDING_DECISION`）；`supervisor.md` §4.4「子进程 OS 级边界与路径检查原子性（文档声明级、非 OS 强制）」段（P-541 修订）。立卡实读（main `ddf24227`，行号与 P1.80 基线 `b70dd06a` 一致）：验证阶段 `daemon/pipeline/orchestrator.ts` L1419–1426、义务测试阶段 L2044–2051 均经 `gateway.callTool("stagent_exec_command", …, { internal: true })` 在宿主执行；`daemon/mcp/gateway.ts` L2021–2056 传给 `runCommand` 的只有 cwd / 白名单 / 超时 / 网络策略 / 环境，无文件系统围栏；容器宿主端口 `daemon/worker/sandbox/container-host.ts` L166–175（`ContainerHostPort.run`）；`daemon/worker/cli-host/docker-container-host.ts` L338–358 已有 `--network` / `--cap-drop ALL` / `no-new-privileges` / pids 限制；`daemon/server.ts` L758 `STAGENT_DISABLE_CONTAINER=1` 逃生口。
>
> **DoD**：
> - **(a) 范围只到验证命令**：仅把**验证阶段与义务测试阶段**执行 Worker 产出代码的命令改走容器执行路径（经 `ContainerHostPort` 一类既有端口），**非全量派工容器化**：Worker 自身派工形态、Gateway 写工具、`exec_command` 对 Worker 的入口均不在本卡改动内。
> - **(b) 覆盖档位**：仅覆盖 `SANDBOX_ENFORCED` 合同；`GATEWAY_ENFORCED` 保持原行为，不纳入。
> - **(c) 不静默回落**：容器 / 镜像不可用（含 `STAGENT_DISABLE_CONTAINER=1`）时状态为 **BLOCKED**，不得静默回落宿主执行。
> - **(d) 证据语义不变**：不改 Evidence schema；若「命令执行位置」需要新字段（P1.80 U8）即停工报审另卡。
> - **(e) 测试**：新测试 `tests/daemon/p1-81-verification-in-container.test.ts` 覆盖容器端口、秘密文件、实时输出 / PID、CLI 路径、缺宿主 / 非 DENY / Git / playtest fail-closed、T/I 只读例外；既有只读测试文件不改。
> - **(f) TOCTOU 联动评估**：完工时在专报中评估 T1（fd 级写入）+ T3（inode 核对）是否因容器化被整体替代或仍需另卡，只评估不施工。
> - **(g) 专项报告**：`docs/ledger/p1-81-verification-command-container.md`（立卡只定名不预建）+ 台账回写。
>
> **已知限制（登记、本卡排除）**：
> - **macOS `sandbox-exec`**：`daemon/baseline/os-sandbox.ts` L50–74 注释记载 macOS 26.6 上只要 seatbelt 配置含 `deny` 子句即 `sandbox_apply: Operation not permitted`、退出码 71；且该模块是基线扫描自证工具、不是执行沙箱。本卡不走此路径。
> - **Linux 特权方案**：`unshare` 只读挂载等需特权，无权限即回落 `logical_fallback`。本卡不走此路径。
> - **Windows**：逐命令 OS 沙盒无对应实现。本卡不走此路径；Windows 上容器路径依赖 WSL2 / Docker Desktop，未实测。
> - **macOS Docker Desktop**：Worktree 挂载的性能与 symlink / inode 语义未实测（P1.80 U6），开工后如需实测按停工点报审。
>
> **writable**：`daemon/pipeline/orchestrator.ts` 仅验证阶段 / 义务测试阶段两个执行入口及其就近分支；新模块 `daemon/worker/sandbox/verification-container-runner.ts`；新测试 `tests/daemon/p1-81-verification-in-container.test.ts`；专项报告；台账文件；经 P-552 明确扩展：`daemon/mcp/gateway.ts`（仅注入执行后端）、`daemon/worker/sandbox/container-host.ts`、`daemon/worker/cli-host/docker-container-host.ts`、`daemon/worker/cli-host/process-host.ts`（仅输出 / PID / 挂载接口）、`daemon/server.ts`（独立镜像选择）、`Dockerfile.verification`、`Dockerfile.verification.dockerignore`、`.github/workflows/verification-image.yml`、`docker/verification/entrypoint.sh`。
>
> **readonly**：`daemon/runner/command-runner.ts`、`daemon/mcp/path-resolver.ts`、`daemon/baseline/os-sandbox.ts`、`daemon/pipeline/merger.ts`、`daemon/core/exec-token.ts`、`daemon/worker/default-worker-registry.ts`、Evidence / 合同 schema、`orchestrator.ts` 限定执行入口以外全部、全部既有测试（含 `tests/daemon/p0-3a-container-wiring-and-witness.test.ts`、`tests/daemon/p0-3b-container-scope-fail-closed.test.ts`、`tests/daemon/p1-36-sandbox-dispatch-remediation.test.ts`、`tests/daemon/p1-73-*.test.ts`）、`docs/specs/supervisor.md`、`docs/ledger/README.md`、既有专项报告。
>
> **停工点**：需改 Evidence / 合同 schema；需改本次 P-552 明确授权清单以外的 readonly 文件（含 `runCommand`）；需把范围扩到 Worker 派工或 Gateway 写工具（全量容器化）；需扩展到 `GATEWAY_ENFORCED` 或其他档位；需读真凭据或 `.stagent/`；需在 Tina 现场容器环境实测才能判定；readonly 测试变红——命中即停工报审。
>
> **明确排除**：不做全量派工容器化；不走 macOS `sandbox-exec` / Linux 特权方案 / Windows 逐命令沙盒；不改 Gateway 权限模型与证据信任语义；不改 Evidence schema；不施工 T1 / T3（只评估）；不核销任何挂账（P1.73 遗留两项收窄另评）；不宣称独立验收；不升格独立证据；不动真供应商。
>
> **开放问题默认**：Q1 已拍板：仅 `SANDBOX_ENFORCED`；Q2 已拍板：BLOCKED / fail-closed / 不回落宿主；Q3 已拍板：Linux ARM64 镜像预装依赖、精确锁文件摘要门控、运行期禁网且不复用 Mac `node_modules`；Q4：T1+T3 是否仍需独立处置，完工时只评估、不施工。
>
> **审批边界**：P-552 已授权本卡施工及列明的最小范围扩展；**未授权合并**。PR 全绿、CLEAN 且完成 Tina 现场 Docker Desktop ARM64 验证后，须另行取得合入批准。

> **阶段一验收记录（2026-12-16）**：阶段一成果已单独记录于 [`p1-81-mac-acceptance-phase1.md`](../ledger/p1-81-mac-acceptance-phase1.md)：main #748 合入 / 16-job CI / ARM64 镜像已发布；Tina 报告 Mac Daemon PID `78691` / port `3001` 加载完整镜像 digest，P1.81 单测 14/14、P0.3a/P0.3b/P1.36 回归 24/24，以及直接 Docker 的 ARM64、网络 DENY、只读挂载探针通过。上述 Mac 结果是用户报告现场证据；独立 Docker 探针不是 Stagent 合同调用。**阶段二未完成**：当前 Daemon 合同列表为空，尚无真实 `SANDBOX_ENFORCED` 合同触发验证 / T-I obligations、I 阶段精确只读重挂载、无镜像 Daemon 现场 BLOCKED 和合同路径输出 / 清理 / 挂载范围证据。OpenHands 模型 Gateway 接线涉及本卡 readonly 的 `default-worker-registry.ts`，须另立任务与授权。**TASK-P1.81 仍为 IN_PROGRESS，不标记 COMPLETED。** #748 授权证据缺口单独登记为 [DB-GOV-01](../ledger/decision-backlog.md#db-gov-01)：不追溯补造授权，待 Tina 处置。详见专项报告 §7、§11。

```yaml task-card
id: TASK-P1.81
status: IN_PROGRESS
contract:
  intent:
    title: "Verification Commands in Container — Narrowed Path A"
    description: >-
      施工型（已授权施工）：P1.80 处置选 D，把路径 A 收窄为「验证命令进容器」——仅验证阶段与义务测试阶段
      执行 Worker 产出代码的命令改走容器执行路径，非全量派工容器化。容器不可用不静默回落宿主；
      不改 Evidence schema。macOS sandbox-exec / Linux 特权方案 / Windows 登记为已知限制并排除。
      已获 Tina P-552 施工授权；PR 合入仍须另行批准。
    risk_level: MEDIUM
  acceptance:
    - id: P181-A
      check: auto
      text: >-
        验证阶段与义务测试阶段的命令经容器宿主端口执行；Worker 派工形态、Gateway 写工具不变（非全量容器化）。
    - id: P181-B
      check: auto
      text: >-
        容器不可用时已纳入合同的验证不静默回落宿主执行，按 Q2 拍板处置并写明原因。
    - id: P181-C
      check: auto
      text: >-
        GATEWAY_ENFORCED 合同在 Q1 未拍板纳入前行为不变；既有容器 / 沙盒测试回归不变红。
    - id: P181-D
      check: auto
      text: >-
        不改 Evidence / 合同 schema；需改即停工另卡。
    - id: P181-E
      check: auto
      text: >-
        专项报告 docs/ledger/p1-81-verification-command-container.md 落盘，含 T1+T3 联动评估；不核销、不算独立验收；台账五文件 + completed 完工回写。
  scheme_item_ids: []
  scope:
    writable_paths:
      - daemon/pipeline/orchestrator.ts
      - daemon/worker/sandbox/verification-container-runner.ts
      - daemon/mcp/gateway.ts
      - daemon/worker/sandbox/container-host.ts
      - daemon/worker/cli-host/docker-container-host.ts
      - daemon/worker/cli-host/process-host.ts
      - daemon/server.ts
      - Dockerfile.verification
      - Dockerfile.verification.dockerignore
      - .github/workflows/verification-image.yml
      - docker/verification/entrypoint.sh
      - tests/daemon/p1-81-verification-in-container.test.ts
      - docs/ledger/p1-81-verification-command-container.md
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-completed.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - daemon/runner/command-runner.ts
      - daemon/mcp/path-resolver.ts
      - daemon/baseline/os-sandbox.ts
      - daemon/pipeline/merger.ts
      - daemon/core/exec-token.ts
      - daemon/worker/default-worker-registry.ts
      - docs/specs/supervisor.md
      - docs/ledger/README.md
    strictly_forbidden_paths:
      - .stagent/**
      - /Users/tina/IDE/**
  verification:
    commands:
      - { alias: p181-unit, executable: npx, args: [vitest, run, tests/daemon/p1-81-verification-in-container.test.ts] }
      - { alias: p181-regress, executable: npx, args: [vitest, run, tests/daemon/p0-3a-container-wiring-and-witness.test.ts, tests/daemon/p0-3b-container-scope-fail-closed.test.ts, tests/daemon/p1-36-sandbox-dispatch-remediation.test.ts] }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    按 P-552 已拍板方案：SANDBOX_ENFORCED 在验证 / T/I 义务测试两个既有 Gateway 命令入口注入容器执行器；Gateway 继续掌握授权与审计；独立 ARM64 镜像按锁文件构建并以 sha256 digest 选择；容器不可用 BLOCKED、不回落；Evidence schema 不动。
  touches:
    - { path: daemon/pipeline/orchestrator.ts, change: modify, why: "验证阶段 L1419–1426 与义务测试阶段 L2044–2051 执行入口分流", symbols: [] }
    - { path: daemon/worker/sandbox/verification-container-runner.ts, change: create, why: "验证命令经容器宿主端口执行", symbols: [] }
    - { path: tests/daemon/p1-81-verification-in-container.test.ts, change: create, why: "容器执行 / 不回落 / 档位不扩测试", symbols: [] }
    - { path: docs/ledger/p1-81-verification-command-container.md, change: create, why: "专项报告", symbols: [] }
    - { path: daemon/mcp/gateway.ts, change: modify, why: "P-552 例外：仅注入最终命令执行后端，保留现有 Gateway 策略", symbols: [] }
    - { path: daemon/worker/sandbox/container-host.ts, change: modify, why: "P-552 例外：实时输出 / PID 回调 / T-I 只读挂载例外", symbols: [] }
    - { path: daemon/worker/cli-host/docker-container-host.ts, change: modify, why: "P-552 例外：stdout/stderr 实时流、PID 回传、输出上限与独立镜像", symbols: [] }
    - { path: daemon/worker/cli-host/process-host.ts, change: modify, why: "P-552 例外：stderr 逐行流", symbols: [] }
    - { path: daemon/server.ts, change: modify, why: "P-552 例外：独立验证镜像 digest 配置", symbols: [] }
    - { path: Dockerfile.verification, change: create, why: "P-552 例外：Linux ARM64 验证镜像", symbols: [] }
    - { path: Dockerfile.verification.dockerignore, change: create, why: "仅限制验证 Dockerfile 的构建上下文，不改变其他镜像", symbols: [] }
    - { path: .github/workflows/verification-image.yml, change: create, why: "P-552 例外：仅 main 发布不可变镜像 digest", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: P181-A, test_path: tests/daemon/p1-81-verification-in-container.test.ts, level: unit, debt: "main CI run 49107777996 passed all 16 jobs; Tina reports Mac P1.81 focused unit suite 14/14, but actual Orchestrator verification/T-I container invocation remains unproven" }
    - { acceptance_id: P181-B, test_path: tests/daemon/p1-81-verification-in-container.test.ts, level: unit, debt: "Tina reports missing verification-host configuration is BLOCKED in unit coverage; no live command was submitted to a no-image Daemon, so field negative acceptance remains open" }
    - { acceptance_id: P181-C, test_path: tests/daemon/p1-81-verification-in-container.test.ts, level: unit, debt: "main CI run 49107777996 passed all 16 jobs; Tina reports P0.3a/P0.3b/P1.36 Mac regression tests 24/24" }
    - { acceptance_id: P181-D, test_path: tests/unit/docs-check.test.ts, level: unit, debt: "schema unchanged by reviewed PR #748 diff; main CI Docs check passed in run 49107777996" }
    - { acceptance_id: P181-E, test_path: tests/unit/docs-check.test.ts, level: unit, debt: "Report and main Docs gate passed; Mac Daemon process/image config and standalone Docker probes reported PASS, but real Orchestrator T/I execution and live no-image Daemon BLOCKED remain unproven; #748 merge-authorization evidence gap recorded in report §11.3" }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-p1.81
    - docs/ledger/p1-80-subprocess-boundary-toctou-eval.md
    - docs/ledger/p1-73-p0-security-path-closure.md
    - docs/specs/supervisor.md
  depends_on:
    - { id: TASK-P1.80, kind: soft }
    - { id: TASK-P1.73, kind: soft }
  code_facts:
    - { ref: "daemon/pipeline/orchestrator.ts:1419-1426", note: "P-541 实读 · 验证阶段经 gateway.callTool internal 在宿主执行" }
    - { ref: "daemon/pipeline/orchestrator.ts:2044-2051", note: "P-541 实读 · 义务测试阶段经 gateway.callTool internal 在宿主执行" }
    - { ref: "daemon/mcp/gateway.ts:2021-2056", note: "P-541 实读 · runCommand 只传 cwd / 白名单 / 超时 / 网络策略 / 环境，无文件系统围栏" }
    - { ref: "daemon/worker/sandbox/container-host.ts:166-175", note: "P-541 实读 · ContainerHostPort.run" }
    - { ref: "daemon/worker/cli-host/docker-container-host.ts:338-358", note: "P-541 实读 · --network / --cap-drop ALL / no-new-privileges / pids 限制" }
    - { ref: "daemon/baseline/os-sandbox.ts:50-74", note: "P-541 实读 · macOS 26.6 含 deny 配置应用失败（退出码 71）注释；已知限制" }
    - { ref: "daemon/server.ts:786-809", note: "P-552 实现 · STAGENT_VERIFICATION_IMAGE 只接受完整 GHCR sha256 digest；与 OpenHands Worker 镜像分离" }
    - { ref: "daemon/worker/sandbox/verification-container-runner.ts:41-283", note: "P-552 实现 · secretFiles、禁网、Stagent CLI 容器路径、缺宿主 BLOCKED；Git/playtest 限制显式阻断" }
    - { ref: "Dockerfile.verification:1-30", note: "P-552 实现 · Node/npm/Git/tsx/Vitest Linux ARM64 依赖，package manifests 精确摘要门控" }
  non_goals:
    - "不做全量派工容器化；不改 Worker 派工形态与 Gateway 写工具"
    - "不走 macOS sandbox-exec / Linux 特权方案 / Windows 逐命令沙盒（已知限制）"
    - "不改 Evidence / 合同 schema；不施工 T1 / T3（只评估）"
    - "不核销任何挂账；不算独立验收；不升格独立证据；不读 .stagent/；不读凭据；不动真供应商"
    - "施工已授权；PR 合入仍须 Tina 另行批准；不做全量 Worker 容器化"
  fail:
    - "范围扩到 Worker 派工或 Gateway 写工具；容器不可用时静默回落宿主并点亮"
    - "改了 Evidence / 合同 schema 或 readonly 文件；报告宣称独立验收或挂账已核销"
  adr_revisions: []
  defaults:
    - "Q1 仅 SANDBOX_ENFORCED；Q2 容器不可用 BLOCKED、fail-closed；Q3 Linux ARM64 镜像预装锁文件依赖、禁运行期安装"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

### 3.4fs multi-worktree-cross-talk Windows 两次复现排查（TASK-P1.82 · COMPLETED · 已迁出）

<a id="task-p1.82"></a>

> **迁出注记**：`TASK-P1.82` 已于 P-543 完工回写（评估报告 [#729](https://github.com/he18718143986-design/IDE/pull/729) squash 合入 main `fb0a76377b47305f6a54290a5e38b9f351b55d27`；立卡 P-542），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.82`](./development-tasks-completed.md#task-p1.82) §3.4fs，专项报告 [`p1-82-multi-worktree-cross-talk-windows.md`](../ledger/p1-82-multi-worktree-cross-talk-windows.md)。结论为**评估完成、处置已拍板**：同签名失败在 #726 之前已存在于 main（Windows 3 次、macOS 1 次），未见与 #726 的因果关联；最可能机理为测试启动监听后不等就绪、固定睡 100ms 即写（推断，未实测）。Tina 采纳 D1 + D3：另立 `TASK-P1.83` 加固测试，过渡期登记存量偶发；D4 吞错可观测性挂账；P1.77 解挂。**评估落地 ≠ 修复生效**；不算独立验收；不升格独立证据（第七次仍 `contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；第六次仍 P-427；不推翻 P-392）；不核销任何挂账；未读凭据，未读 `.stagent/`。

### 3.4ft multi-worktree-cross-talk 测试就绪门控加固（TASK-P1.83 · COMPLETED · 已迁出）

<a id="task-p1.83"></a>

> **迁出注记**：`TASK-P1.83` 已于 P-545 完工回写（施工 [#732](https://github.com/he18718143986-design/IDE/pull/732) squash 合入 main `183635a6961a4dfbb2949750aaa874cf06718128`；立卡 P-543），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.83`](./development-tasks-completed.md#task-p1.83) §3.4ft，专项报告 [`p1-83-multi-worktree-cross-talk-hardening.md`](../ledger/p1-83-multi-worktree-cross-talk-hardening.md)。DoD：(a) 4 子用例 `waitUntilReady` 门控；(b) `waitForEvidenceStatus` 超时显式抛错；(c) 断言不变；(d) CI attempt 5 三平台本文件通过；(e) 专报落盘。**D3 过渡结束**：`multi-worktree-cross-talk` 从存量偶发清单移除，登记「P1.83 合入后按加固生效」；若日后同签名失败再现，说明机理判断有误，重新评估。`p1-66-model-gateway-child-host` 升格重点观察（尤 L153）：再失败须停工报审，不得按单次偶发直接重跑；不另立排查卡。**测试加固落地 ≠ 生产缺陷已修复**；不算独立验收；不升格独立证据（第七次仍 `contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；第六次仍 P-427；不推翻 P-392）；不核销任何挂账；未读凭据，未读 `.stagent/`。



### 3.4fu AI 协作工程治理规范——三方分工正式化（TASK-P1.84 · COMPLETED · 已迁出）

<a id="task-p1.84"></a>

> **迁出注记**：`TASK-P1.84` 已于 P-548 完工回写（施工 [#735](https://github.com/he18718143986-design/IDE/pull/735) squash 合入 main `7faf71e4f872ee3ae722cf70ceb6ace9214b514f`；立卡 P-546；施工预占 P-547），详细卡正文已迁入 [`development-tasks-completed.md#task-p1.84`](./development-tasks-completed.md#task-p1.84) §3.4fu，专报 [`p1-84-ai-assisted-governance.md`](../ledger/p1-84-ai-assisted-governance.md)。DoD：(a) 规范六节按卡面（无「例外与豁免」「变更管理」）；(b) 模板 06 三态 +「未验证项」必填；(c) `docs/README.md` 文档地图增补 + `playtest-self-check.md` L198 指针；(d) 附录 A 人工补位五项（独立复核有 P1.47 出处，其余四项待补）；(e) 专报落盘（首节留痕指令与卡面差异四项裁定）；(f) 台账五文件由本回写同步。Q1 列出五项并修正出处（conf-5 + `system-architecture.md` L240 / L243–245）；Q2 只定义模板与规则；Q3 不写豁免规则；`open_questions: []`。**治理规范落地 ≠ 流程已试运行**——规范与模板已落库，但尚未在真实卡上跑过一遍，试运行验证留待后续；不算独立验收；不升格独立证据（第七次仍 `contract_1796382160293_2ujcu` / `f82781c4` / `94882522`；第六次仍 P-427；不推翻 P-392）；不核销任何挂账；未读凭据，未读 `.stagent/`。


### 3.4fv 验收条件质量密封前预审——`E_WEAK_ACCEPTANCE`（TASK-P1.85 · NEW_TASK）

<a id="task-p1.85"></a>

#### 【Task P1.85】验收条件质量密封前预审——共享检测模块 + `grade.acceptance` + 确认谓词 `E_WEAK_ACCEPTANCE` `[NEW_TASK]`

> **立卡说明（2026-12-12 · P-551）**：依 Tina 点名（治理缺口一，优先级最高、无外部依赖）与本会话拍板「按五卡拆分立卡」立卡。操作者由我执行。纯 docs 变更，不改产品代码与测试。基线 official main `ff3c536486a0da23dbde542e177b6968dbb2f5c6`（[#738](https://github.com/he18718143986-design/IDE/pull/738) / P-550）。当场实读 changelog 首条为 `## P-550`（第 533 条 / 可见 `364.`），全库无 `## P-551` / `TASK-P1.85`～`TASK-P1.89` / `3.4fv`～`3.4fz` / `p1-85`～`p1-89`；五卡共用 **P-551**（版本头第 **534** 条，可见 **`365.`**）；可见序号 `365.` ≠ 历史编号 P-365；**P-285 未占用、不改号**。估算 M · 优先级 P1 · **施工型（纯函数 + Daemon 层）**：立卡 ≠ 开工，开工须 Tina 单卡点名。
>
> **施工期修订（2026-12-12 · P-551 · 随施工 PR，不另开修卡 PR）**：Tina 点名开工（基线 official main `538877483a348fc36e704fc38349eb4c722dad3a`，[#739](https://github.com/he18718143986-design/IDE/pull/739) 立卡合入）。上一会话本地施工成果未推送已丢失，本次从 `53887748` 重新施工，不参考已关闭的 [#740](https://github.com/he18718143986-design/IDE/pull/740) 任何实现。拍板口径：**(1a) 映射**——`stagent check` 系列（baseline-gate / obligations / test-integrity / knowledge）不算验收映射，`obligation-tests` 与项目自有命令按占位规则判定，「已声明手动确认」取 withSystemScope 注入前的 `manual_only` 原值；**(1b) 重算**——Daemon 端完整计算 `grade.acceptance`，`evaluateSchemeConfirmation` 只重算能独立判定的部分、只信「拒」方向，传入值不得把 weak 洗成通过；**(1c) freeze 路径**——维持现状不扩 writable，supervisor §4.5 注明 HTTP freeze 未接此门禁、§19 补 L-11 挂账；**Q1** 按默认不按 `check` 分型；**Q2 选 A**——`tests/e2e/golden-slice.test.ts` L112–113 夹具改为带真实断言的最小脚本（golden-slice 走 HTTP freeze，不经本门禁，**不据此宣称验证拒签**）；**Q3** 按默认只覆盖 npm / node / shell；`grade.acceptance` 可选、不进 `grade.ok`，旧方案 `plan_digest` 不变；判定顺序先 `E_SCHEME_ACCEPTANCE_EMPTY` 再 `E_WEAK_ACCEPTANCE`。writable 据此扩入 `tests/e2e/golden-slice.test.ts`（限 L112–113）与 `docs/specs/supervisor.md` §19（限 L-11 一行）。**施工实读行段差异（Tina 已于 2026-12-12 确认）**：① `scope-plan-builder.ts` 的 `grade.acceptance` 计算须在 `withSystemScope` 之后（`obligation-tests` 由其注入，(1a) 要求参与判定），落在 L610–620（`plan = withSystem;` 之后、`plan_digest` 计算之前），超出卡面 L584–590；② 四个代码文件各新增一行共享模块 `import`，其中 `scope-plan-builder.ts` 的 import 在文件头（L53），其余三处放在各自限定行段内或紧邻处；③ `withSystemScope` grade 拷贝段（L756–767）与 `applyScopeDecisions` grade 拷贝段原样携带 `acceptance`（缺省不写）。
>
> **施工授权补充（2026-12-13）**：Tina 明确授权对 `src/routes/index.tsx` 做最小范围接线；仅在 `SchemeReviewPane` 增加回调，将固定提示语经当前 `chatSession.send()` 发送到既有方案对话，不新增接口、不改会话协议。
>
> **来源与立卡实读（main `ff3c5364`）**：`src/lib/journey/scope-plan.ts` L48–51 `ScopePlanGrade` 仅 `{ ok, rejected }`（路径分级），L217 `digestBearingPlan` 把 grade 算进 `plan_digest`；`src/lib/journey/scheme-draft.ts` L655–659 `evaluateScopeGate` 见 `!grade.ok` 即报 `E_SCOPE_POLICY`，L699 `evaluateSchemeConfirmation`，L785–800 在范围门之后报 `E_SCHEME_ACCEPTANCE_EMPTY`，错误码联合类型在 L317–328，验收条目 L78 只有 `check: auto|playtest|both`、无命令映射字段；`daemon/supervisor/scope-plan-builder.ts` L302–340 `verificationFromPackageJson` 只看 `scripts.test` / `scripts.typecheck` 是否存在、不读脚本内容；`daemon/guard/test-integrity.ts` L80–141 断言计数 / skip·only 识别（`ASSERTION_PATTERNS` / `WEAKEN_INSERT_PATTERNS` / `countMatches`）；`daemon/graph/illumination-verifier.ts` L137–147 `verificationSetBlocked` 只查命令集是否为空。全仓无「占位命令」检测。`docs/specs/delivery-lifecycle.md` §3「可验证」行（L66）只要求 `commands.length > 0` 或 `manual_confirmation`；`docs/specs/supervisor.md` §4.5（L278–282）的「红队质询：查假测试/空断言」是**施工后**口径。
>
> **DoD**：
> - **(a) 共享检测模块**：新建 `src/lib/verification/test-quality.ts`（纯函数、无 I/O），从 `test-integrity.ts` 抽出断言计数 / skip·only 识别、从 `illumination-verifier.ts` 抽出「空命令集」判定，两处改为 import，**既有行为与导出不变**；新增 `isPlaceholderCommand(cmd, scripts)`：判定纯 `echo` / `true` / `exit 0` / `node -e "process.exit(0)"` 一类无断言命令，`npm run <x>` 时按传入的 `scripts[x]` 正文判定（含 npm 默认 `echo "Error: no test specified" && exit 1`）。
> - **(b) `grade.acceptance` 子字段**：`ScopePlanGrade` 新增**可选**字段 `acceptance?: { ok: boolean; weak: { id: string; reason: string }[] }`，由 `scope-plan-builder.ts` 依方案 `acceptance[]` 与 `verification` 计算（package.json 脚本正文由 Daemon 读后传入纯函数）；**`grade.ok` 语义不变（只管路径）**，不得并入，避免误报 `E_SCOPE_POLICY`。字段进 `plan_digest`：新方案 digest 随之变化，旧方案（无该字段）digest 不变。
> - **(c) 映射规则（v0.1）**：每条验收须映射到「至少一条非占位验证命令」或「`verification.manual_only === true`（手动确认）」之一；两者皆无即该条 weak。按 `check` 分型细化（`auto`/`both` 必须有非占位命令）按 Q1 开工报审。
> - **(d) 确认谓词**：`evaluateSchemeConfirmation` 在 `E_SCHEME_ACCEPTANCE_EMPTY` **之后**新增 `E_WEAK_ACCEPTANCE`（错误码联合类型追加），按 scopePlan 当场重算、不信任传入的 `grade.acceptance`；既有错误码与先后顺序不变；`reasons[]` 用白话列出 weak 条目。
> - **(e) 规格**：`delivery-lifecycle.md` §3「可验证」行补「非占位 + 逐条映射」判据与 `E_WEAK_ACCEPTANCE`；`supervisor.md` §4.5 补一段写明本检查发生在**密封（签署）前**，与施工后红队质询区分；§18 新增 V-15～V-17（初始 ⏳）。
> - **(f) 测试**：新建 `tests/unit/p1-85-acceptance-quality.test.ts`；既有 `test-integrity-guard` / 点亮 / scope-plan / 确认门测试回归不变红（golden-slice 夹具见 Q2）。
>
> **writable**：新建 `src/lib/verification/test-quality.ts`；`src/lib/journey/scope-plan.ts` 限 `ScopePlanGrade`（L48–51）与 `buildScopePlan` 相关 grade 拷贝段；`src/lib/journey/scheme-draft.ts` 限错误码联合（L317–328）与 `evaluateSchemeConfirmation` 末段（L785–805）；`daemon/supervisor/scope-plan-builder.ts` 限 `verificationFromPackageJson`（L302–340）与 grade 组装（L584–590、L735–738）；`daemon/guard/test-integrity.ts` 限 L80–141 改为 import；`daemon/graph/illumination-verifier.ts` 限 L137–147 改为 import；`docs/specs/delivery-lifecycle.md` §3；`docs/specs/supervisor.md` §4.5 与 §18；新测试；Q2 拍板选 A 时追加 `tests/e2e/golden-slice.test.ts` 限 L110–113 夹具脚本；台账五文件 + completed。
>
> **readonly**：`daemon/supervisor/scope-gate.ts`、`daemon/supervisor/scope-preflight.ts`（`assertSignedContractMatchesSnapshot` 只复核路径分级，不改）、`src/lib/writable-scope-grade.ts`、`src/lib/contract.schema.ts`、`src/lib/contract-card.ts`、`src/lib/journey/confirm-scheme-atomic.ts`、`daemon/mcp/gateway.ts`、`daemon/core/exec-token.ts`、Evidence schema、上述限定行段以外全部、其余既有测试（含 `tests/unit/test-integrity-guard.test.ts`、`tests/unit/scheme-confirmation-gate.test.ts`、`tests/unit/scope-plan.test.ts`、`tests/integration/scheme-confirm-http-injection.test.ts`）。
>
> **停工点**：需改 `grade.ok` 语义或既有错误码顺序；需把字段改成必填（会让 20 个既有测试文件的 grade 字面量类型报错）；需改 readonly 文件；既有测试变红且不在 Q2 范围内；需改 exec_token / Evidence；需读 `.stagent/` 或凭据——命中即停工报审。
>
> **明确排除**：不做前端白话卡（属 P1.86）；不改施工后红队质询与点亮三证；不给验收条目加命令绑定字段（逐条显式绑定另卡）；不改合同 `verification_spec` 结构；不核销挂账；不算独立验收。
>
> **施工决策（P1.85 / PR #742）**：Q1 不按 `check` 分型；Q2 采用 A，golden-slice 占位夹具改为带真实断言的最小脚本；Q3 仅覆盖 npm/node/shell 三类。实现已随 #742 合入，三项开放问题均按施工决策关闭；实现已随 #742 合入，状态记为 COMPLETED。
>
> **审批边界**：本审批不是代码施工授权、不是代码合并批准；**立卡 ≠ 开工**；后续施工须 Tina 单卡点名授权；PR 全绿且 CLEAN 后另行报授权合入。

```yaml task-card
id: TASK-P1.85
status: COMPLETED
contract:
  intent:
    title: "Acceptance Quality Pre-Seal Check — E_WEAK_ACCEPTANCE"
    description: >-
      施工型：方案签署（密封）前检查验收条件质量。抽共享检测模块（断言计数 / skip·only / 空命令集）
      并新增占位命令判定；ScopePlan.grade 新增可选 acceptance 子字段（不并入 grade.ok）；
      evaluateSchemeConfirmation 在 E_SCHEME_ACCEPTANCE_EMPTY 之后报 E_WEAK_ACCEPTANCE。立卡 ≠ 开工。
    risk_level: MEDIUM
  acceptance:
    - id: P185-A
      check: auto
      text: >-
        共享模块抽出后 test-integrity 与 illumination-verifier 行为不变（既有测试回归不变红）。
    - id: P185-B
      check: auto
      text: >-
        isPlaceholderCommand 识别纯 echo / true / exit 0 / node -e process.exit(0) 与 npm 默认 test 脚本；真实测试命令不误判。
    - id: P185-C
      check: auto
      text: >-
        验收全部只映射到占位命令且非手动确认时 evaluateSchemeConfirmation 返回 E_WEAK_ACCEPTANCE，拒签。
    - id: P185-D
      check: auto
      text: >-
        判定顺序：空验收先报 E_SCHEME_ACCEPTANCE_EMPTY；路径不合规仍报 E_SCOPE_POLICY（grade.ok 语义不变）。
    - id: P185-E
      check: auto
      text: >-
        manual_only 方案或含非占位命令的方案照常放行；grade.acceptance 缺省的旧方案 plan_digest 不变。
    - id: P185-F
      check: auto
      text: >-
        lifecycle §3 与 supervisor §4.5 写明密封前检查并与施工后红队质询区分；§18 新增 V-15～V-17（⏳）；台账回写。
  scheme_item_ids: []
  scope:
    writable_paths:
      - src/lib/verification/test-quality.ts
      - src/lib/journey/scope-plan.ts
      - src/lib/journey/scheme-draft.ts
      - daemon/supervisor/scope-plan-builder.ts
      - daemon/guard/test-integrity.ts
      - daemon/graph/illumination-verifier.ts
      - docs/specs/delivery-lifecycle.md
      - docs/specs/supervisor.md
      - tests/unit/p1-85-acceptance-quality.test.ts
      - tests/e2e/golden-slice.test.ts
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-completed.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - daemon/supervisor/scope-gate.ts
      - daemon/supervisor/scope-preflight.ts
      - src/lib/writable-scope-grade.ts
      - src/lib/contract.schema.ts
      - src/lib/contract-card.ts
      - src/lib/journey/confirm-scheme-atomic.ts
      - daemon/mcp/gateway.ts
      - daemon/core/exec-token.ts
      - tests/unit/test-integrity-guard.test.ts
      - tests/unit/scheme-confirmation-gate.test.ts
      - tests/unit/scope-plan.test.ts
      - tests/integration/scheme-confirm-http-injection.test.ts
    strictly_forbidden_paths:
      - .stagent/**
      - /Users/tina/IDE/**
  verification:
    commands:
      - { alias: p185-unit, executable: npx, args: [vitest, run, tests/unit/p1-85-acceptance-quality.test.ts] }
      - { alias: p185-regress, executable: npx, args: [vitest, run, tests/unit/test-integrity-guard.test.ts, tests/unit/scheme-confirmation-gate.test.ts, tests/unit/scope-plan.test.ts] }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    开工首步报审 Q1～Q3；先抽共享模块并让两处原地 import（行为不变），再加占位判定与 grade.acceptance
    可选字段，最后在确认谓词末段追加 E_WEAK_ACCEPTANCE；规格两处与 §18 同 PR 落地。
  touches:
    - { path: src/lib/verification/test-quality.ts, change: create, why: "共享断言 / 空命令集 / 占位命令检测", symbols: [] }
    - { path: src/lib/journey/scope-plan.ts, change: modify, why: "ScopePlanGrade 可选 acceptance 子字段", symbols: [] }
    - { path: src/lib/journey/scheme-draft.ts, change: modify, why: "E_WEAK_ACCEPTANCE 错误码与确认谓词末段", symbols: [] }
    - { path: daemon/supervisor/scope-plan-builder.ts, change: modify, why: "读脚本正文并计算 grade.acceptance", symbols: [] }
    - { path: daemon/guard/test-integrity.ts, change: modify, why: "改为 import 共享模块，行为不变", symbols: [] }
    - { path: daemon/graph/illumination-verifier.ts, change: modify, why: "改为 import 共享模块，行为不变", symbols: [] }
    - { path: tests/unit/p1-85-acceptance-quality.test.ts, change: create, why: "占位判定 / 拒签 / 顺序 / digest 测试", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: P185-A, test_path: tests/unit/test-integrity-guard.test.ts, level: unit, debt: "待开工交付；回归见 p185-regress" }
    - { acceptance_id: P185-B, test_path: tests/unit/p1-85-acceptance-quality.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P185-C, test_path: tests/unit/p1-85-acceptance-quality.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P185-D, test_path: tests/unit/p1-85-acceptance-quality.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P185-E, test_path: tests/unit/p1-85-acceptance-quality.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P185-F, test_path: tests/unit/docs-check.test.ts, level: unit, debt: "规格与台账属文档交付；门禁 npm run check:docs" }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-p1.85
    - docs/specs/delivery-lifecycle.md
    - docs/specs/supervisor.md
  depends_on: []
  code_facts:
    - { ref: "src/lib/journey/scope-plan.ts:48-51", note: "P-551 实读 · ScopePlanGrade 仅 ok / rejected" }
    - { ref: "src/lib/journey/scope-plan.ts:217", note: "P-551 实读 · digestBearingPlan 含 grade" }
    - { ref: "src/lib/journey/scheme-draft.ts:655-659", note: "P-551 实读 · !grade.ok → E_SCOPE_POLICY" }
    - { ref: "src/lib/journey/scheme-draft.ts:785-800", note: "P-551 实读 · 范围门后报 E_SCHEME_ACCEPTANCE_EMPTY" }
    - { ref: "daemon/supervisor/scope-plan-builder.ts:302-340", note: "P-551 实读 · 只看脚本是否存在，不读正文" }
    - { ref: "daemon/guard/test-integrity.ts:80-141", note: "P-551 实读 · 断言计数与 skip/only 识别" }
    - { ref: "daemon/graph/illumination-verifier.ts:137-147", note: "P-551 实读 · 只查空命令集" }
    - { ref: "tests/e2e/golden-slice.test.ts:110-113", note: "P-551 实读 · 夹具 test/typecheck 为 node -e process.exit(0)（Q2）" }
  non_goals:
    - "不做前端白话卡（P1.86）；不改施工后红队质询与点亮三证"
    - "不给验收条目加命令绑定字段；不改合同 verification_spec 结构"
    - "不改 exec_token 语义；不改 Evidence；不读 .stagent/；不读凭据"
    - "立卡 ≠ 开工"
  fail:
    - "把验收质量并进 grade.ok 导致误报 E_SCOPE_POLICY；改变既有错误码顺序"
    - "共享模块抽出后既有检测行为变化；把 grade.acceptance 设为必填导致既有测试类型报错"
  adr_revisions: []
  defaults:
    - "Q1 默认不按 check 分型；Q2 默认 A（改 golden-slice 夹具、断言不动）；Q3 默认只覆盖 npm/node/shell"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
  delivered: { pr: 742, commit: "7861bcbe07467c3094e00eb9210c1a9773cf8b8c" }
```

### 3.4fw `E_WEAK_ACCEPTANCE` 中栏白话卡（TASK-P1.86 · NEW_TASK）

<a id="task-p1.86"></a>

#### 【Task P1.86】`E_WEAK_ACCEPTANCE` 中栏白话卡——提示 Supervisor 补充验收条件 `[NEW_TASK]`

> **立卡说明（2026-12-12 · P-551）**：与 P1.85 同批立卡（治理缺口一的前端半张）。基线、编号与审批口径同 §3.4fv。估算 S · 优先级 P1 · **施工型（前端层）** · 硬依赖 TASK-P1.85 合入：立卡 ≠ 开工。
>
> **来源与立卡实读（main `ff3c5364`）**：确认结果码在中栏的既有渲染先例为 `src/components/studio/SchemeReviewPane.tsx` L485（`E_SCOPE_APPROVAL_REQUIRED`）与 L739（`E_SCOPE_POLICY` 文案）；确认决策经 `src/routes/index.tsx` L1840 透传 `code`。卡片组件先例 `src/components/supervisor/DesignDependencySurpriseCard.tsx`（94 行，于 `src/routes/index.tsx` L3735 挂载）。前端只经 Daemon HTTP，不直读盘（`AGENTS.md`）。
>
> **DoD**：(a) 新建 `src/components/supervisor/WeakAcceptanceCard.tsx`：白话说明「这几条验收还没有能自动核对的检查」，逐条列出 `reasons[]`，给「请 Supervisor 补充验收条件」入口（复用既有方案对话发送通道，不新增后端接口）；(b) `SchemeReviewPane.tsx` 在 `confirmation.code === "E_WEAK_ACCEPTANCE"` 时渲染该卡，**不显示技术错误码字样**；(c) 既有 `E_SCOPE_POLICY` / `E_SCOPE_APPROVAL_REQUIRED` 渲染不变；(d) `supervisor.md` §18 新增 J-16（⏳）；(e) 新测试 `tests/ui/p1-86-weak-acceptance-card.test.tsx`。
>
> **writable**：新建 `src/components/supervisor/WeakAcceptanceCard.tsx`；`src/components/studio/SchemeReviewPane.tsx` 限确认结果分支；`src/routes/index.tsx` 限 `SchemeReviewPane` 的 `supplementAvailable` / `onRequestSupplement` 两个 props 接线；`docs/specs/supervisor.md` §18；新测试；台账五文件 + completed。
>
> **readonly**：`src/lib/journey/scheme-draft.ts`（P1.85 产物）、`src/lib/daemon-api.ts`、全部 `daemon/**`、`DesignDependencySurpriseCard.tsx`、既有 UI 测试。
>
> **停工点**：P1.85 未合入；需新增后端接口或改 daemon；需超出已授权的 `SchemeReviewPane` 两个 props 接线范围；既有 UI 测试变红——命中即停工报审。
>
> **明确排除**：不改判定逻辑；不自动替用户补验收；不加新错误码。
>
> **Q1 已拍板（2026-12-13）**：采用默认方案——按钮经既有方案对话通道发送预填提示；不新增接口、不自动修改方案。
>
> **审批边界**：同 §3.4fv；P1.85 合入后方可点名开工。

```yaml task-card
id: TASK-P1.86
status: IN_PROGRESS
contract:
  intent:
    title: "Weak Acceptance Plain-Language Card (Middle Column)"
    description: >-
      施工型（前端）：方案确认返回 E_WEAK_ACCEPTANCE 时在中栏显示白话卡，逐条列出薄弱验收并提示
      Supervisor 补充验收条件；不显示技术错误码，不新增后端接口。硬依赖 P1.85。立卡 ≠ 开工。
    risk_level: LOW
  acceptance:
    - id: P186-A
      check: auto
      text: >-
        confirmation.code 为 E_WEAK_ACCEPTANCE 时渲染 WeakAcceptanceCard，逐条列出 reasons，界面无技术错误码字样。
    - id: P186-B
      check: auto
      text: >-
        点「补充验收条件」经既有方案对话通道发送提示，不调用新接口。
    - id: P186-C
      check: auto
      text: >-
        E_SCOPE_POLICY / E_SCOPE_APPROVAL_REQUIRED 渲染不变；§18 新增 J-16（⏳）；台账回写。
  scheme_item_ids: []
  scope:
    writable_paths:
      - src/components/supervisor/WeakAcceptanceCard.tsx
      - src/components/studio/SchemeReviewPane.tsx
      - src/routes/index.tsx # Tina 2026-12-13 授权：仅 SchemeReviewPane 对话发送回调接线
      - docs/specs/supervisor.md
      - tests/ui/p1-86-weak-acceptance-card.test.tsx
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-completed.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - src/lib/journey/scheme-draft.ts
      - src/lib/daemon-api.ts
      - src/components/supervisor/DesignDependencySurpriseCard.tsx
    strictly_forbidden_paths:
      - .stagent/**
      - daemon/**
      - /Users/tina/IDE/**
  verification:
    commands:
      - { alias: p186-ui, executable: npx, args: [vitest, run, tests/ui/p1-86-weak-acceptance-card.test.tsx] }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    参照 DesignDependencySurpriseCard 的卡片结构新建白话卡，在 SchemeReviewPane 确认结果分支按 code 渲染；
    入口复用既有方案对话发送通道。
  touches:
    - { path: src/components/supervisor/WeakAcceptanceCard.tsx, change: create, why: "白话卡", symbols: [] }
    - { path: src/components/studio/SchemeReviewPane.tsx, change: modify, why: "按 E_WEAK_ACCEPTANCE 渲染", symbols: [] }
    - { path: src/routes/index.tsx, change: modify, why: "最小接线：经当前 chatSession.send 发送补充验收提示", symbols: [] }
    - { path: tests/ui/p1-86-weak-acceptance-card.test.tsx, change: create, why: "渲染与入口测试", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: P186-A, test_path: tests/ui/p1-86-weak-acceptance-card.test.tsx, level: unit, debt: "待开工交付（依赖 P1.85）" }
    - { acceptance_id: P186-B, test_path: tests/ui/p1-86-weak-acceptance-card.test.tsx, level: unit, debt: "待开工交付（依赖 P1.85）" }
    - { acceptance_id: P186-C, test_path: tests/ui/p1-86-weak-acceptance-card.test.tsx, level: unit, debt: "待开工交付；§18 与台账门禁 npm run check:docs" }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-p1.86
    - docs/specs/supervisor.md
  depends_on:
    - { id: TASK-P1.85, kind: hard }
  code_facts:
    - { ref: "src/components/studio/SchemeReviewPane.tsx:485", note: "P-551 实读 · E_SCOPE_APPROVAL_REQUIRED 渲染先例" }
    - { ref: "src/components/studio/SchemeReviewPane.tsx:739", note: "P-551 实读 · E_SCOPE_POLICY 文案先例" }
    - { ref: "src/routes/index.tsx:1840", note: "P-551 实读 · 确认决策透传 code" }
    - { ref: "src/components/supervisor/DesignDependencySurpriseCard.tsx::DesignDependencySurpriseCard", note: "P-551 实读 · 卡片组件先例（94 行）" }
  non_goals:
    - "不改判定逻辑；不新增后端接口；不自动替用户补验收"
    - "立卡 ≠ 开工；P1.85 合入前不开工"
  fail:
    - "界面出现技术错误码字样；改坏既有范围类提示"
  adr_revisions: []
  defaults:
    - "Q1 默认预填一句话进方案对话"
  open_questions: []
  estimate: S
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

### 3.4fx RFI 非阻断式澄清机制骨架——Schema + store + HTTP + 网关 `stagent_raise_rfi`（TASK-P1.87 · NEW_TASK）

<a id="task-p1.87"></a>

#### 【Task P1.87】RFI 非阻断式澄清机制骨架——Schema + store + HTTP 路由 + 网关 `stagent_raise_rfi` + `docs/specs/rfi.md` `[IN_PROGRESS]`

> **立卡说明（2026-12-12 · P-551）**：与 P1.85 同批立卡（治理缺口二后端）。基线、编号与审批口径同 §3.4fv。估算 M · 优先级 P2 · **施工型（Daemon 层；Schema 置 `src/lib` 供前后端共用）**：立卡 ≠ 开工。
>
> **来源与立卡实读（main `ff3c5364`）**：HTTP 路由风格 `daemon/http/contract-routes.ts` L92–140，`daemon/server.ts` L6966–6976 以 `/api/contracts` 前缀 + `isAuthorized` 会话令牌挂载；网关工具定义 `daemon/mcp/gateway.ts` L765–800（`stagent_declare_complete` / `stagent_web_ingest`），分派 L857–870；Worker 可见工具清单 `daemon/worker/session-task-injector.ts` L40–75，调用封装 `daemon/worker/worker-toolset.ts` L120–135；网关以 `mainRepoRootOf`（`gateway.ts` L156–160）从 Worktree 反推主仓库根（网关已拆独立子进程 P1.66/P1.67，主仓库路径可得）。**受保护资产实际阻断通道是网关 `PROTECTED_PATH` 拒写**（`gateway.ts` L1295–1325 `protectionDenied`，写 L1492、删 L2273 调用）；指令所称 `WAITING_EXTERNAL_APPROVAL` 在 `.ts/.tsx` 中不存在，仅见 `docs/specs/system-architecture.md` L806 / L1038 设计稿。
>
> **DoD**：
> - **(a) Schema** `src/lib/rfi.schema.ts`（zod）：`rfi_id`、`contract_id`、`raised_by`（`worker | supervisor | user`）、`question`、`evidence_refs[]`、`affected_nodes[]`、`impact_assessment`、`answer`、`resolution`（`CLARIFICATION | SCOPE_CHANGE`）、`status`（`OPEN | ANSWERED | REJECTED | CLOSED`）、只追加 `history[]`；状态机纯函数：`OPEN→ANSWERED|REJECTED`、`ANSWERED→CLOSED`、`REJECTED→CLOSED`，其余报 `E_RFI_ILLEGAL_TRANSITION`。
> - **(b) store** `daemon/rfi/rfi-store.ts`：落盘主仓库 `.stagent/rfis/<contract_id>/<rfi_id>.json`，原子写；可改状态但 `history[]` 只追加、不删文件；RFI **不进 EvidenceBundle**。
> - **(c) HTTP** `daemon/rfi/rfi-routes.ts`：`GET /api/rfis?contract_id=`、`GET /api/rfis/:contract_id/:rfi_id`、`POST …/answer`（answer + resolution）、`POST …/reject`、`POST …/close`；在 `server.ts` 以 `/api/rfis` 前缀 + 同一会话令牌鉴权挂载；**不新开监听**。
> - **(d) 网关工具** `stagent_raise_rfi`：只写——仅能新建 `OPEN` RFI，`contract_id` 取网关绑定合同、不接受调用方指定，`rfi_id` 由 Daemon 生成；不提供读 / 答复工具。不经 `stagent_write_file`、不占 Worker 写范围；**不改变 `protectionDenied` 结果**。
> - **(e) 授权规则**：`CLARIFICATION` 答复后 Worker 照常继续（v0.1 本就不暂停）；`SCOPE_CHANGE` 答复**只登记**，不改合同 `writable_paths` / `plan_digest` / exec_token、不自动生成 SchemePatch，响应带 `requires_scheme_patch: true` 指引走既有 SchemePatch / 合同重签。`affected_nodes` 仅标记与审计，**不做节点级暂停**。
> - **(f) 规格**：新建 `docs/specs/rfi.md`；`delivery-lifecycle.md` S5 行（L47）登记 RFI 通道；`supervisor.md` §18 新增 RFI-01～RFI-04（⏳）。受保护资产口径写作「`raise_rfi` 不改变网关 `PROTECTED_PATH` 拒绝结果」，不引用代码中不存在的 `WAITING_EXTERNAL_APPROVAL`。
> - **(g) 测试** `tests/unit/p1-87-rfi-state-machine.test.ts`、`tests/daemon/p1-87-rfi-gateway-and-routes.test.ts`。
>
> **writable**：新建 `src/lib/rfi.schema.ts`、`daemon/rfi/rfi-store.ts`、`daemon/rfi/rfi-routes.ts`；`daemon/server.ts` 限 L6966–6976 就近新增 `/api/rfis` 挂载块与 import；`daemon/mcp/gateway.ts` 限工具定义列表（L765–800 后追加）与分派 switch（L857–870 追加 case）及新 handler；`daemon/worker/session-task-injector.ts` 限 L40–75 工具清单与说明；`daemon/worker/worker-toolset.ts` 限 L120–135 追加封装；`docs/specs/rfi.md`；`docs/specs/delivery-lifecycle.md` S5 行；`docs/specs/supervisor.md` §18；新测试两份；台账五文件 + completed。
>
> **readonly**：`daemon/mcp/gateway.ts` 中 `protectionDenied`（L1295–1325）及写 / 删路径；`daemon/core/exec-token.ts`；`daemon/http/contract-routes.ts`；`daemon/mcp/http-server.ts`（`McpHttpServer` 仍只注册 `stagent_web_ingest`）；`daemon/worker/runtime-interceptor.ts`；Evidence / 合同 schema；SchemePatch 相关模块；`docs/specs/system-architecture.md`；既有测试（含 `tests/unit/worker-adapter.test.ts`、`tests/daemon/p1-11-executor-independence.test.ts`、`tests/unit/mcp-http-endpoint.test.ts`）。
>
> **停工点**：网关子进程拿不到主仓库路径；需改 `protectionDenied` / exec_token / Evidence / 合同 schema；需新开端口或监听；需让 RFI 答复改动合同范围；需节点级暂停；既有测试变红——命中即停工报审。
>
> **明确排除**：不做前端（P1.88）；不做节点暂停；不让 RFI 构成授权；不实现 `WAITING_EXTERNAL_APPROVAL`；不给 Worker 读答复工具（见 Q2）。
>
> **开工记录（2026-12-13）**：采用任务卡原已登记 defaults：Q1 仅用户经主 Session Token HTTP 答复；Q2 Worker 不可读取答复；Q3 `evidence_refs` 可空。此为使用卡片默认值的实施记录，不改变架构决策。
>
> **审批边界**：同 §3.4fv。

```yaml task-card
id: TASK-P1.87
status: IN_PROGRESS
contract:
  intent:
    title: "RFI Non-Blocking Clarification — Skeleton (Daemon)"
    description: >-
      施工型（Daemon）：RFI Schema + 状态机 + 主仓库 .stagent/rfis 落盘 store + /api/rfis 路由 + 网关只写工具
      stagent_raise_rfi。CLARIFICATION 不阻断；SCOPE_CHANGE 只登记、不授权，须走既有 SchemePatch / 重签；
      不改变 PROTECTED_PATH 拒绝；不做节点暂停；不新开监听。立卡 ≠ 开工。
    risk_level: MEDIUM
  acceptance:
    - id: P187-A
      check: auto
      text: >-
        状态机只允许 OPEN→ANSWERED|REJECTED、ANSWERED→CLOSED、REJECTED→CLOSED，其余报 E_RFI_ILLEGAL_TRANSITION；history 只追加。
    - id: P187-B
      check: auto
      text: >-
        SCOPE_CHANGE 答复后合同 writable_paths / plan_digest / exec_token 不变、不生成 SchemePatch，响应带 requires_scheme_patch。
    - id: P187-C
      check: auto
      text: >-
        stagent_raise_rfi 只能新建 OPEN RFI、contract_id 取网关绑定合同；落盘主仓库 .stagent/rfis/<contract_id>/<rfi_id>.json。
    - id: P187-D
      check: auto
      text: >-
        提 RFI 后对受保护路径的写仍被 PROTECTED_PATH 拒绝；RFI 不进 EvidenceBundle。
    - id: P187-E
      check: auto
      text: >-
        /api/rfis 路由无会话令牌返回 401；不新增监听端口。
    - id: P187-F
      check: auto
      text: >-
        docs/specs/rfi.md 落盘、lifecycle S5 登记、§18 新增 RFI-01～RFI-04（⏳）；台账回写。
  scheme_item_ids: []
  scope:
    writable_paths:
      - src/lib/rfi.schema.ts
      - daemon/rfi/rfi-store.ts
      - daemon/rfi/rfi-routes.ts
      - daemon/server.ts
      - daemon/mcp/gateway.ts
      - daemon/worker/session-task-injector.ts
      - daemon/worker/worker-toolset.ts
      - docs/specs/rfi.md
      - docs/specs/delivery-lifecycle.md
      - docs/specs/supervisor.md
      - tests/unit/p1-87-rfi-state-machine.test.ts
      - tests/daemon/p1-87-rfi-gateway-and-routes.test.ts
      - tests/daemon/m2-hardening.test.ts # P1.87 新增 Gateway 工具需同步更新既有总数断言
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-completed.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - daemon/core/exec-token.ts
      - daemon/http/contract-routes.ts
      - daemon/mcp/http-server.ts
      - daemon/worker/runtime-interceptor.ts
      - docs/specs/system-architecture.md
      - tests/unit/worker-adapter.test.ts
      - tests/daemon/p1-11-executor-independence.test.ts
      - tests/unit/mcp-http-endpoint.test.ts
    strictly_forbidden_paths:
      - .stagent/**
      - /Users/tina/IDE/**
  verification:
    commands:
      - { alias: p187-unit, executable: npx, args: [vitest, run, tests/unit/p1-87-rfi-state-machine.test.ts] }
      - { alias: p187-daemon, executable: npx, args: [vitest, run, tests/daemon/p1-87-rfi-gateway-and-routes.test.ts] }
      - { alias: p187-regress, executable: npx, args: [vitest, run, tests/unit/worker-adapter.test.ts, tests/daemon/p1-11-executor-independence.test.ts, tests/unit/mcp-http-endpoint.test.ts] }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    开工首步报审 Q1～Q3 并实测网关子进程可得主仓库路径；先落 Schema 与状态机纯函数，再 store 与路由，
    最后网关只写工具；规格 rfi.md 与 S5 登记同 PR。
  touches:
    - { path: src/lib/rfi.schema.ts, change: create, why: "RFI Schema 与状态机", symbols: [] }
    - { path: daemon/rfi/rfi-store.ts, change: create, why: "主仓库落盘 store", symbols: [] }
    - { path: daemon/rfi/rfi-routes.ts, change: create, why: "HTTP 路由", symbols: [] }
    - { path: daemon/server.ts, change: modify, why: "/api/rfis 挂载", symbols: [] }
    - { path: daemon/mcp/gateway.ts, change: modify, why: "stagent_raise_rfi 定义与分派", symbols: [] }
    - { path: daemon/worker/session-task-injector.ts, change: modify, why: "Worker 工具清单与说明", symbols: [] }
    - { path: daemon/worker/worker-toolset.ts, change: modify, why: "raiseRfi 封装", symbols: [] }
    - { path: docs/specs/rfi.md, change: create, why: "RFI 规格", symbols: [] }
    - { path: tests/daemon/m2-hardening.test.ts, change: modify, why: "新增 RFI Gateway 工具后同步既有工具目录数量与包含性回归断言", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: P187-A, test_path: tests/unit/p1-87-rfi-state-machine.test.ts, level: unit, debt: "实现已提交；CI / PR 合入验收待完成" }
    - { acceptance_id: P187-B, test_path: tests/unit/p1-87-rfi-state-machine.test.ts, level: unit, debt: "实现已提交；CI / PR 合入验收待完成" }
    - { acceptance_id: P187-C, test_path: tests/daemon/p1-87-rfi-gateway-and-routes.test.ts, level: integration, debt: "实现已提交；CI / PR 合入验收待完成" }
    - { acceptance_id: P187-D, test_path: tests/daemon/p1-87-rfi-gateway-and-routes.test.ts, level: integration, debt: "实现已提交；CI / PR 合入验收待完成" }
    - { acceptance_id: P187-E, test_path: tests/daemon/p1-87-rfi-gateway-and-routes.test.ts, level: integration, debt: "实现已提交；CI / PR 合入验收待完成" }
    - { acceptance_id: P187-F, test_path: tests/unit/docs-check.test.ts, level: unit, debt: "规格与台账属文档交付；门禁 npm run check:docs" }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-p1.87
    - docs/specs/delivery-lifecycle.md
    - docs/specs/supervisor.md
  depends_on: []
  code_facts:
    - { ref: "daemon/http/contract-routes.ts:92-140", note: "P-551 实读 · 路由风格先例" }
    - { ref: "daemon/server.ts:6966-6976", note: "P-551 实读 · /api/contracts 前缀 + isAuthorized 挂载" }
    - { ref: "daemon/mcp/gateway.ts:765-800", note: "P-551 实读 · 工具定义列表" }
    - { ref: "daemon/mcp/gateway.ts:857-870", note: "P-551 实读 · 工具分派 switch" }
    - { ref: "daemon/mcp/gateway.ts:156-160", note: "P-551 实读 · mainRepoRootOf 反推主仓库根" }
    - { ref: "daemon/mcp/gateway.ts:1295-1325", note: "P-551 实读 · protectionDenied（PROTECTED_PATH），写 L1492 / 删 L2273 调用" }
    - { ref: "daemon/worker/session-task-injector.ts:40-75", note: "P-551 实读 · Worker 工具清单" }
    - { ref: "docs/specs/system-architecture.md:806", note: "P-551 实读 · WAITING_EXTERNAL_APPROVAL 仅设计稿，代码无实现" }
  non_goals:
    - "不做前端（P1.88）；不做节点级暂停；affected_nodes 只标记"
    - "RFI 答复不构成授权；不改合同范围 / exec_token / Evidence"
    - "不实现 WAITING_EXTERNAL_APPROVAL；不新开监听；不读 .stagent/ 真数据；不读凭据"
    - "立卡 ≠ 开工"
  fail:
    - "SCOPE_CHANGE 答复改动了合同范围或自动生成 SchemePatch"
    - "raise_rfi 影响 PROTECTED_PATH 拒绝结果；Worker 能替他人合同提 RFI 或能答复"
  adr_revisions: []
  defaults:
    - "Q1 默认仅用户答复；Q2 默认 Worker 不可读答复；Q3 默认 evidence_refs 可空"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

### 3.4fy RFI 中栏卡片与答复入口（TASK-P1.88 · NEW_TASK）

<a id="task-p1.88"></a>

#### 【Task P1.88】RFI 中栏卡片与答复入口 `[NEW_TASK]`

> **立卡说明（2026-12-12 · P-551）**：与 P1.85 同批立卡（治理缺口二前端）。基线、编号与审批口径同 §3.4fv。估算 S · 优先级 P2 · **施工型（前端层）** · 硬依赖 TASK-P1.87 合入：立卡 ≠ 开工。
>
> **来源与立卡实读（main `ff3c5364`）**：意外卡先例 `src/components/supervisor/DesignDependencySurpriseCard.tsx`（94 行），挂载于 `src/routes/index.tsx` L3735；前端 Daemon 客户端 `src/lib/daemon-api.ts`（2700 行，经会话令牌调用 HTTP）。前端不得直读 `.stagent/`（`AGENTS.md`）。
>
> **DoD**：(a) `src/lib/daemon-api.ts` 追加 RFI 列表 / 答复 / 驳回 / 关闭四个客户端函数（调用 P1.87 路由）；(b) 新建 `src/components/supervisor/RfiCard.tsx`：白话展示问题、影响评估、受影响节点（仅标记）、状态，`OPEN` 时给答复入口（填答复 + 选「只是澄清 / 需要改范围」）；(c) 选「需要改范围」时提示「这条答复不会改动施工范围，需要另外改方案并重新签署」，**不提供一键改范围**；(d) `src/routes/index.tsx` 于 L3735 意外卡就近挂载；(e) `supervisor.md` §18 新增 RFI-05（⏳）；(f) 新测试 `tests/ui/p1-88-rfi-card.test.tsx`。
>
> **writable**：新建 `src/components/supervisor/RfiCard.tsx`；`src/lib/daemon-api.ts` 末尾追加；`src/routes/index.tsx` 限 L3730–3745 就近挂载与 import；`docs/specs/supervisor.md` §18；新测试；台账五文件 + completed。
>
> **readonly**：`src/lib/rfi.schema.ts`（P1.87 产物）、全部 `daemon/**`、`DesignDependencySurpriseCard.tsx`、既有 UI 测试。
>
> **停工点**：P1.87 未合入；需改 daemon；需在前端触发改范围 / 重签；既有 UI 测试变红——命中即停工报审。
>
> **明确排除**：不做节点暂停呈现；不让答复入口改动合同；不做 RFI 推送通知。
>
> **开放问题默认**：Q1——列表刷新方式：默认沿用既有轮询节奏，不新增 SSE 通道；开工报审。
>
> **审批边界**：同 §3.4fv；P1.87 合入后方可点名开工。

```yaml task-card
id: TASK-P1.88
status: NEW_TASK
contract:
  intent:
    title: "RFI Card and Answer Entry (Middle Column)"
    description: >-
      施工型（前端）：中栏展示 RFI 卡片与答复入口，经 daemon-api 调 P1.87 路由；选「需要改范围」只提示走改方案与重签，
      不提供一键改范围。硬依赖 P1.87。立卡 ≠ 开工。
    risk_level: LOW
  acceptance:
    - id: P188-A
      check: auto
      text: >-
        OPEN 状态 RFI 显示问题 / 影响 / 受影响节点与答复入口；非 OPEN 状态只读展示。
    - id: P188-B
      check: auto
      text: >-
        提交答复调用 daemon-api 的答复函数，携带 answer 与 resolution。
    - id: P188-C
      check: auto
      text: >-
        选「需要改范围」时显示须改方案并重签的白话提示，界面不提供改范围操作。
    - id: P188-D
      check: auto
      text: >-
        §18 新增 RFI-05（⏳）；台账回写。
  scheme_item_ids: []
  scope:
    writable_paths:
      - src/components/supervisor/RfiCard.tsx
      - src/lib/daemon-api.ts
      - src/routes/index.tsx
      - docs/specs/supervisor.md
      - tests/ui/p1-88-rfi-card.test.tsx
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-completed.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - src/components/supervisor/DesignDependencySurpriseCard.tsx
    strictly_forbidden_paths:
      - .stagent/**
      - daemon/**
      - /Users/tina/IDE/**
  verification:
    commands:
      - { alias: p188-ui, executable: npx, args: [vitest, run, tests/ui/p1-88-rfi-card.test.tsx] }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    参照意外卡结构新建 RfiCard，daemon-api 末尾追加四个客户端函数，routes/index.tsx 意外卡就近挂载。
  touches:
    - { path: src/components/supervisor/RfiCard.tsx, change: create, why: "RFI 卡片与答复入口", symbols: [] }
    - { path: src/lib/daemon-api.ts, change: modify, why: "RFI 客户端函数", symbols: [] }
    - { path: src/routes/index.tsx, change: modify, why: "中栏挂载", symbols: [] }
    - { path: tests/ui/p1-88-rfi-card.test.tsx, change: create, why: "渲染与答复测试", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: P188-A, test_path: tests/ui/p1-88-rfi-card.test.tsx, level: unit, debt: "待开工交付（依赖 P1.87）" }
    - { acceptance_id: P188-B, test_path: tests/ui/p1-88-rfi-card.test.tsx, level: unit, debt: "待开工交付（依赖 P1.87）" }
    - { acceptance_id: P188-C, test_path: tests/ui/p1-88-rfi-card.test.tsx, level: unit, debt: "待开工交付（依赖 P1.87）" }
    - { acceptance_id: P188-D, test_path: tests/unit/docs-check.test.ts, level: unit, debt: "§18 与台账属文档交付；门禁 npm run check:docs" }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-p1.88
    - docs/specs/supervisor.md
  depends_on:
    - { id: TASK-P1.87, kind: hard }
  code_facts:
    - { ref: "src/routes/index.tsx:3735", note: "P-551 实读 · DesignDependencySurpriseCard 挂载点" }
    - { ref: "src/components/supervisor/DesignDependencySurpriseCard.tsx::DesignDependencySurpriseCard", note: "P-551 实读 · 意外卡先例（94 行）" }
    - { ref: "src/lib/daemon-api.ts::DaemonConnection", note: "P-551 实读 · 前端 Daemon HTTP 客户端（2700 行）" }
  non_goals:
    - "不改 daemon；不做节点暂停呈现；答复入口不改动合同"
    - "立卡 ≠ 开工；P1.87 合入前不开工"
  fail:
    - "前端直读 .stagent/；界面提供一键改范围或重签"
  adr_revisions: []
  defaults:
    - "Q1 默认沿用既有轮询，不新增 SSE"
  open_questions:
    - "Q1：RFI 列表刷新方式——开工报审 Tina 拍板"
  estimate: S
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

### 3.4fz 责任矩阵五元 Schema——只定义、不接门禁（TASK-P1.89 · NEW_TASK）

<a id="task-p1.89"></a>

#### 【Task P1.89】责任矩阵五元 Schema + 默认生成 + RFC §7 修订（只定义、不接门禁） `[NEW_TASK]`

> **立卡说明（2026-12-12 · P-551）**：与 P1.85 同批立卡（治理缺口三）。基线、编号与审批口径同 §3.4fv。估算 S · 优先级 P3 · **施工型（纯函数 + Daemon store，无接线）**：立卡 ≠ 开工。**授权留痕**：`docs/rfc/v0.2-multi-agent-pipeline.md` 文件头标 `[DEFERRED / 非现行]`、不得当施工依据（DOC-8）；Tina 本会话明确授权「修订其 §7，并在 v0.1 落责任矩阵 Schema 代码——只定义不接门禁」。本卡据此只划出 §7 一节，RFC 其余部分 DEFERRED 状态不变。
>
> **来源与立卡实读（main `ff3c5364`）**：RFC §7「多 Agent 职责隔离与权威来源原则」在 L222，含 §7.1 逻辑职责 vs 实际进程（L228）、§7.2 三级信任模型（L251）、§7.3 供应链安全约束（L269）；`.stagent/project/` 既有 store 先例 `daemon/project/architecture-baseline-store.ts`、`daemon/project/plan-store.ts`。
>
> **DoD**：(a) RFC §7 新增 §7.4「责任矩阵五元模型」：Role / Principal / Permission / Accountability / Authority 定义与字段，注明「v0.1 仅定义产物，Gateway 不引用其裁决；v0.2 multi-agent 的输入」；§7.1～§7.3 原文不改；(b) 新建 `src/lib/responsibility-matrix.schema.ts`（zod）与纯函数 `buildDefaultResponsibilityMatrix()`：单 Worker 场景自动填充 Supervisor / Worker / Daemon / User 四角；(c) 新建 `daemon/project/responsibility-matrix-store.ts`：读写主仓库 `.stagent/project/responsibility-matrix.json`；**不接任何自动触发**，Gateway / Supervisor / Merger 均不读它；(d) `supervisor.md` §18 新增 RM-01～RM-02（⏳）；(e) 新测试 `tests/unit/p1-89-responsibility-matrix.test.ts`。
>
> **writable**：`docs/rfc/v0.2-multi-agent-pipeline.md` 限 §7 末尾新增 §7.4；新建 `src/lib/responsibility-matrix.schema.ts`、`daemon/project/responsibility-matrix-store.ts`；`docs/specs/supervisor.md` §18；新测试；台账五文件 + completed。
>
> **readonly**：RFC 其余章节与文件头 DEFERRED 标注；`daemon/mcp/gateway.ts`；`daemon/server.ts`；`daemon/project/architecture-baseline-store.ts`、`plan-store.ts`；全部既有测试。
>
> **停工点**：需让 Gateway 或任何门禁读取矩阵；需改 RFC 其余章节或其 DEFERRED 状态；需接自动触发或 HTTP 路由；既有测试变红——命中即停工报审。
>
> **明确排除**：不接门禁；不做多 Agent；不改 v0.1 权限模型；不新增路由。
>
> **开放问题默认**：Q1——是否加按需生成入口（如只读 HTTP 路由）：默认不加，落盘仅由 store 函数完成，v0.2 再接；Q2——Authority 是否引用 ADR 编号：默认可选字段。开工报审。
>
> **审批边界**：同 §3.4fv。

```yaml task-card
id: TASK-P1.89
status: NEW_TASK
contract:
  intent:
    title: "Responsibility Matrix Five-Tuple Schema — Definition Only"
    description: >-
      施工型（纯函数 + store）：RFC v0.2 §7 新增 §7.4 五元模型（Role / Principal / Permission / Accountability /
      Authority）；src/lib 落 Schema 与单 Worker 四角默认生成；store 读写 .stagent/project/responsibility-matrix.json。
      Gateway 不引用、不接门禁、不接自动触发。Tina 已授权划出 DEFERRED RFC 的 §7。立卡 ≠ 开工。
    risk_level: LOW
  acceptance:
    - id: P189-A
      check: auto
      text: >-
        Schema 校验五元字段，缺必填或角色非法即拒绝。
    - id: P189-B
      check: auto
      text: >-
        buildDefaultResponsibilityMatrix 单 Worker 场景产出 Supervisor / Worker / Daemon / User 四角并通过 Schema。
    - id: P189-C
      check: auto
      text: >-
        store 写后可原样读回；Gateway 源码不引用 responsibility-matrix。
    - id: P189-D
      check: auto
      text: >-
        RFC §7.4 落盘、文件头 DEFERRED 与 §7.1～§7.3 不变；§18 新增 RM-01～RM-02（⏳）；台账回写。
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/rfc/v0.2-multi-agent-pipeline.md
      - src/lib/responsibility-matrix.schema.ts
      - daemon/project/responsibility-matrix-store.ts
      - docs/specs/supervisor.md
      - tests/unit/p1-89-responsibility-matrix.test.ts
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-completed.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - daemon/mcp/gateway.ts
      - daemon/server.ts
      - daemon/project/architecture-baseline-store.ts
      - daemon/project/plan-store.ts
    strictly_forbidden_paths:
      - .stagent/**
      - /Users/tina/IDE/**
  verification:
    commands:
      - { alias: p189-unit, executable: npx, args: [vitest, run, tests/unit/p1-89-responsibility-matrix.test.ts] }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    先写 RFC §7.4 定义，再按定义落 zod Schema 与默认生成纯函数，最后参照 plan-store 写最小 store；无接线。
  touches:
    - { path: docs/rfc/v0.2-multi-agent-pipeline.md, change: modify, why: "§7.4 五元模型", symbols: [] }
    - { path: src/lib/responsibility-matrix.schema.ts, change: create, why: "Schema 与默认生成", symbols: [] }
    - { path: daemon/project/responsibility-matrix-store.ts, change: create, why: "落盘 store", symbols: [] }
    - { path: tests/unit/p1-89-responsibility-matrix.test.ts, change: create, why: "Schema / 默认 / store / 不接门禁测试", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: P189-A, test_path: tests/unit/p1-89-responsibility-matrix.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P189-B, test_path: tests/unit/p1-89-responsibility-matrix.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P189-C, test_path: tests/unit/p1-89-responsibility-matrix.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P189-D, test_path: tests/unit/docs-check.test.ts, level: unit, debt: "RFC 与台账属文档交付；门禁 npm run check:docs" }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-p1.89
    - docs/rfc/v0.2-multi-agent-pipeline.md
    - docs/specs/supervisor.md
  depends_on: []
  code_facts:
    - { ref: "docs/rfc/v0.2-multi-agent-pipeline.md:222", note: "P-551 实读 · §7 起点；文件头 DEFERRED / 非现行" }
    - { ref: "daemon/project/plan-store.ts::PROJECT_DIR", note: "P-551 实读 · .stagent/project store 先例" }
  non_goals:
    - "不接门禁；Gateway / Supervisor / Merger 不读矩阵"
    - "不做多 Agent；不改 RFC 其余章节与 DEFERRED 状态；不新增路由"
    - "立卡 ≠ 开工"
  fail:
    - "任何门禁读取责任矩阵；RFC DEFERRED 标注被改"
  adr_revisions: []
  defaults:
    - "Q1 默认不加按需生成入口；Q2 默认 Authority 引用 ADR 为可选字段"
  open_questions:
    - "Q1：是否加按需生成入口——开工报审 Tina 拍板"
    - "Q2：Authority 是否引用 ADR 编号——开工报审 Tina 拍板"
  estimate: S
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

### 3.4ga OpenHands MODEL_GATEWAY 接线前技术验证与实施边界冻结（TASK-P1.90 · NEW_TASK）

<a id="task-p1.90"></a>

#### 【Task P1.90】OpenHands MODEL_GATEWAY 接线前技术验证与实施边界冻结（OpenHands Model Gateway Preflight）[NEW_TASK]

> **立卡说明（2026-12-16 · P-555）**：Tina 要求 OpenHands Gateway 接线独立立项，不并入 P1.81。当前授权仅建立本任务卡，不构成产品代码接线、真实供应商调用或后续施工 PR 的授权。任务性质为**评估 + 固定镜像实测 + 测试夹具**；本卡完成后，若技术验证通过，另立独立施工卡（暂定 TASK-P1.91），由 Tina 再次明确授权开工。**立卡 ≠ 开工 ≠ 技术验证通过 ≠ 接线完成**。

> **基线代码事实（main · P-555 实读）**：
> - `daemon/worker/default-worker-registry.ts` 的 `openhandsSandboxDispatchFactory` 已创建 OpenHands 适配器，但没有传入 `modelGateway`；此路径不属于 P1.81。
> - `daemon/worker/cli-host/openhands-adapter.ts` 已有 MODEL_GATEWAY 选项、关闭容器供应商 Key secret mount 的逻辑和 socket 环境指针，但当前参数构造没有 `--override-with-envs`；目前不能据此认定 OpenHands 0.59.0 的 LiteLLM 客户端会读取相关环境值。
> - 当前固定镜像为 `ghcr.io/all-hands-ai/openhands@sha256:00968de77a7b36546413e1f3b5c6b4e2c387d19ade54de7926e10f5b3d265fa6`，登记版本 OpenHands 0.59.0 / Python 3.13.7（2026-11-02 实测）。
> - `ModelGatewayChildHost` / child entry（P1.66）和 Daemon opt-in 生命周期接线（P1.67）已存在；P1.67 的容器 socket 复测使用 inline-mock + 原始 HTTP 探针，并未证明 OpenHands/LiteLLM 实际模型请求已经过该链路。
> - `DockerContainerHost` 已有 socket bind mount 配置，且 Docker 的 DENY 网络策略映射为 `NetworkMode=none`。本卡不得为了接线而放宽该隔离。
>
> **DoD**：
> (a) **固定版本客户端行为查明**：在上述精确镜像和真实 headless 命令下，验证 OpenHands 0.59.0 如何读取并覆盖模型名、Base URL 和 API Key；确认 `--override-with-envs` 在该版本是否存在及其效果。不得把当前在线文档或新版 CLI 参数直接套用到 0.59.0。
> (b) **真实客户端请求穿过隔离边界**：从镜像内实际 OpenHands/LiteLLM 模型客户端发出至少一次 chat-completion 请求，经容器内 TCP→已挂载 UDS 的本地桥，进入 Daemon `ModelGatewayChildHost` / `ModelGatewayProxy` 子进程，再到本地模拟的 OpenAI-compatible 上游。只使用 mock 响应和非秘密 sentinel；禁止真实供应商凭据、外部模型端点和计费调用。只用容器内 curl/raw HTTP 命中 Gateway 不满足本项。
> (c) **凭据与隔离负例**：证明 Gateway 上游收到的是宿主测试密钥（仅用于 mock），而容器 sentinel 不会作为上游 Authorization 泄露；容器 argv / env / 普通日志 / secret mount 不出现真实供应商凭据；容器 `NetworkMode=none`、无 Gateway 时失败关闭、socket 不可达时不回退直连、allowlist 外目标被拒绝、Gateway 异常退出后派工拒绝。
> (d) **接口和边界冻结**：报告实际可行的传输方式（包括是否必须使用容器内 TCP→UDS 桥）、配置参数和认证形态；逐文件列出后续施工 writable / readonly 路径、启动与清理生命周期、失败码 / 证据要求及测试矩阵。首批只覆盖一个 OpenAI-compatible + Bearer 端点；Anthropic `x-api-key`、其他供应商认证协议和多供应商动态路由不在本卡。
> (e) **后续施工合同**：若 (a)–(d) 全部通过，提出独立 TASK-P1.91 施工卡草案；若不能通过，记录确切阻塞与可选方案，不得把未验证方案写成已确定实现。
> (f) 专项报告落盘 `docs/ledger/p1-90-openhands-model-gateway-preflight.md`；固定镜像测量脚本、子进程 mock entry 和单测按下列 writable 路径落盘；任务状态和台账同步。

> **本卡 writable（只限验证工具 / 测试 / 报告，不含产品运行时代码）**：
> - `scripts/manual/p190-openhands-gateway-preflight.mts`
> - `scripts/manual/p190-openhands-gateway-child.mts`（仅供 ModelGatewayChildHost 测试的 inline mock completion 响应，不替换生产 child entry）
> - `tests/unit/p1-90-openhands-gateway-preflight.test.ts`
> - `docs/ledger/p1-90-openhands-model-gateway-preflight.md`
> - 任务完成回写所需的 `docs/specs/development-tasks-active.md`、`development-tasks-index.md`、`development-tasks-completed.md`、`development-tasks-changelog.md`、`development-tasks.md`。
>
> **readonly（产品代码及既有基线）**：
> - `daemon/worker/default-worker-registry.ts`、`daemon/worker/worker-dispatch.ts`
> - `daemon/worker/cli-host/openhands-adapter.ts`、`docker-container-host.ts`、`model-gateway-child-host.ts`、`model-gateway-child-entry.ts`、`model-gateway-proxy.ts`
> - `daemon/server.ts`、`daemon/worker/sandbox/container-host.ts`
> - `tests/unit/openhands-sandbox.test.ts`、`tests/unit/p1-66-model-gateway-child-host.test.ts`、`tests/unit/p1-67-model-gateway-wiring.test.ts`
> - `docs/ledger/p1-67-g2-ipc-wiring-retest.md`、所有 P1.81 代码 / 卡片 / 阶段一验收记录。
>
> **严格禁止**：修改或放宽 Docker `NetworkMode=none`；默认自动启用 Gateway；将此任务并入 P1.81；真实供应商密钥、真实供应商 endpoint 或付费请求；写入 / 读取 `.stagent/**` 与用户本机工作树；在本任务修改 OpenHands 生产适配器、注册表、Daemon、Docker Host 或 Evidence schema。
>
> **失败即停工条件**：
> - 实际 OpenHands/LiteLLM 请求不能证明经过 UDS Gateway，或只能证明 raw curl 可达；
> - 必须允许容器任意出站、挂载供应商凭据、绕过 Gateway 或启用静默直连回退；
> - Gateway 不可用时容器仍能成功发起上游模型请求；
> - allowlist 不能按精确域名实施，或供应商密钥无法由 Gateway 统一覆盖；
> - 0.59.0 CLI 的环境覆盖行为与预计不同且尚未找到可验证替代方式；
> - 需要修改本卡 readonly 产品路径才能完成验证。命中时记录证据并报审，不自行扩权。
>
> **verification**：
> - `npx vitest run tests/unit/p1-90-openhands-gateway-preflight.test.ts`
> - `npx tsx scripts/manual/p190-openhands-gateway-preflight.mts`（需 Docker；必须运行精确 digest，mock-only）
> - `npx tsc --noEmit`
> - `npm run check:docs`
>
> **治理边界**：P1.66 / P1.67 是本卡硬依赖（均已完成）；本卡不重开其原有缺陷核销结论，不宣称 MODEL_GATEWAY 全面完成，不核销 G2 阶段 2，不修改 P1.81 状态。施工方自报运行结果仍需按项目证据规范复核。TASK-P1.91 仅在本卡报告通过后作为建议卡提出，不能自动开工。

```yaml task-card
id: TASK-P1.90
status: NEW_TASK
contract:
  intent:
    title: "OpenHands Model Gateway Preflight & Scope Freeze"
    description: >-
      对固定 OpenHands 0.59.0 镜像执行模型客户端配置、TCP-to-UDS 传输、
      Daemon 独立 Gateway 子进程、凭据隔离和 NetworkMode=none 的技术验证。
      首批仅 OpenAI-compatible + Bearer + 本地 mock upstream；不修改产品运行时。
      只有所有技术验收通过后，才提出独立 TASK-P1.91 施工卡；本卡本身不授权后续施工。
    risk_level: MEDIUM
  acceptance:
    - id: P190-A
      check: both
      text: >-
        精确 pinned image 的 OpenHands 0.59.0 headless CLI 环境覆盖与 Key 读取行为
        有可复现记录，不借用新版文档推断。
    - id: P190-B
      check: both
      text: >-
        至少一个实际 OpenHands/LiteLLM chat-completion 请求通过容器 TCP-to-UDS
        bridge、ModelGatewayChildHost、ModelGatewayProxy 到达本地 OpenAI-compatible mock。
    - id: P190-C
      check: both
      text: >-
        sentinel 不泄露至上游；真实供应商凭据不进入容器；NetworkMode=none、
        allowlist deny、Gateway/socket down、no-direct-fallback 负例均有证据。
    - id: P190-D
      check: auto
      text: >-
        测试覆盖 child lifecycle、配置注入和失败关闭；单测、typecheck、docs check 通过。
    - id: P190-E
      check: both
      text: >-
        专项报告给出逐文件施工边界与测试矩阵；所有技术项通过时附 TASK-P1.91
        实施合同草案，否则精确记录 blocker；P1.81 保持独立且状态不变。
  scheme_item_ids: []
  scope:
    writable_paths:
      - scripts/manual/p190-openhands-gateway-preflight.mts
      - scripts/manual/p190-openhands-gateway-child.mts
      - tests/unit/p1-90-openhands-gateway-preflight.test.ts
      - docs/ledger/p1-90-openhands-model-gateway-preflight.md
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-completed.md
      - docs/specs/development-tasks-changelog.md
      - docs/specs/development-tasks.md
    readonly_paths:
      - daemon/worker/default-worker-registry.ts
      - daemon/worker/worker-dispatch.ts
      - daemon/worker/cli-host/openhands-adapter.ts
      - daemon/worker/cli-host/docker-container-host.ts
      - daemon/worker/cli-host/model-gateway-child-host.ts
      - daemon/worker/cli-host/model-gateway-child-entry.ts
      - daemon/worker/cli-host/model-gateway-proxy.ts
      - daemon/server.ts
      - daemon/worker/sandbox/container-host.ts
      - tests/unit/openhands-sandbox.test.ts
      - tests/unit/p1-66-model-gateway-child-host.test.ts
      - tests/unit/p1-67-model-gateway-wiring.test.ts
      - docs/ledger/p1-67-g2-ipc-wiring-retest.md
      - docs/ledger/p1-81-mac-acceptance-phase1.md
      - docs/ledger/p1-81-verification-command-container.md
    strictly_forbidden_paths:
      - .stagent/**
      - /Users/tina/IDE/**
      - .env*
      - "**/real-provider-credentials/**"
  verification:
    commands:
      - { alias: p190-unit, executable: npx, args: [vitest, run, tests/unit/p1-90-openhands-gateway-preflight.test.ts] }
      - { alias: p190-docker, executable: npx, args: [tsx, scripts/manual/p190-openhands-gateway-preflight.mts] }
      - { alias: typecheck, executable: npx, args: [tsc, --noEmit] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
design:
  approach: >-
    先在精确 pinned image 内确认 0.59.0 CLI 和 LiteLLM 配置语义；再用独立测试 child entry
    返回有效 OpenAI-compatible mock completion，验证实际模型客户端经本地 TCP-to-UDS
    bridge 访问 Daemon child Gateway；最后执行 secret / allowlist / no-egress / fail-closed
    负例并冻结 P1.91 施工边界。不得先改生产注册表或适配器。
  touches:
    - { path: scripts/manual/p190-openhands-gateway-preflight.mts, change: create, why: "固定镜像真实模型客户端与容器隔离测量", symbols: [] }
    - { path: scripts/manual/p190-openhands-gateway-child.mts, change: create, why: "测试专用有效 OpenAI-compatible mock child entry", symbols: [] }
    - { path: tests/unit/p1-90-openhands-gateway-preflight.test.ts, change: create, why: "配置、child lifecycle、secret 不泄露与失败关闭回归", symbols: [] }
    - { path: docs/ledger/p1-90-openhands-model-gateway-preflight.md, change: create, why: "记录实测、证据等级、阻塞和下一施工合同", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: P190-A, test_path: tests/unit/p1-90-openhands-gateway-preflight.test.ts, level: unit, debt: "固定 digest 的实际 CLI 行为需手动 Docker 实测" }
    - { acceptance_id: P190-B, test_path: tests/unit/p1-90-openhands-gateway-preflight.test.ts, level: integration, debt: "Vitest 文件仅承接配置/夹具回归；OpenHands/LiteLLM 实际 chat-completion 必须另执行 p190-openhands-gateway-preflight.mts 并保留请求证据，不得仅 curl" }
    - { acceptance_id: P190-C, test_path: tests/unit/p1-90-openhands-gateway-preflight.test.ts, level: integration, debt: "Vitest 文件仅承接失败关闭与配置回归；mock-only Docker 实测、NetworkMode=none、allowlist deny、无 Gateway/socket down 负例须另执行 p190-openhands-gateway-preflight.mts 并保留原始证据" }
    - { acceptance_id: P190-D, test_path: tests/unit/p1-90-openhands-gateway-preflight.test.ts, level: unit, debt: "待开工交付" }
    - { acceptance_id: P190-E, test_path: tests/unit/docs-check.test.ts, level: unit, debt: "专项报告、实测证据及后续实施合同草案属人工文档交付；门禁 npm run check:docs" }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-p1.90
    - docs/specs/ai-assisted-development-governance.md
    - docs/ledger/p1-67-g2-ipc-wiring-retest.md
    - docs/ledger/p1-81-mac-acceptance-phase1.md
  depends_on:
    - { id: TASK-P1.66, kind: hard }
    - { id: TASK-P1.67, kind: hard }
  code_facts:
    - { ref: "daemon/worker/default-worker-registry.ts::openhandsSandboxDispatchFactory", note: "main 直读：未传 modelGateway，且 P1.81 需保持范围独立" }
    - { ref: "daemon/worker/cli-host/openhands-adapter.ts::OpenHandsSandboxAdapter", note: "main 直读：已有 modelGateway 参数和 socket env 指针；buildArgv 尚未验证 0.59.0 env override" }
    - { ref: "daemon/worker/cli-host/model-gateway-child-host.ts::ModelGatewayChildHost", note: "P1.66：独立子进程宿主，配置仅经 stdin，密钥不经 argv/env" }
    - { ref: "docs/ledger/p1-67-g2-ipc-wiring-retest.md:7-35", note: "P1.67 复测记录：inline-mock 上游、容器 NetworkMode=none、容器内 curl 探针及宿主 UDS allow/deny 结果；不代表 OpenHands/LiteLLM 模型客户端请求已实测" }
  non_goals:
    - "不修改 OpenHands / Daemon / Docker Host 生产运行时代码"
    - "不扩入 P1.81、不改变合同 / Evidence schema / Gateway 权限策略"
    - "不放宽 NetworkMode=none、不添加容器任意出站、不默认启用 Gateway"
    - "不使用真实供应商密钥或真实计费 endpoint"
    - "不覆盖 Anthropic x-api-key、多供应商动态路由及其他认证协议"
    - "立卡不授权 TASK-P1.91 或任何后续产品施工"
  fail:
    - "OpenHands/LiteLLM 实际请求未通过 UDS Gateway 或无 Gateway 时可直连上游"
    - "容器存在真实供应商凭据，或 sentinel 被转发为上游认证"
    - "需要放宽容器出站、放宽 allowlist 或修改 readonly 产品路径"
    - "仅 raw curl 成功，没有实际模型客户端请求证据"
  adr_revisions: []
  defaults:
    - "固定 OPENHANDS_IMAGE 当前 sha256 digest；不使用 latest"
    - "只验证 OpenAI-compatible + Bearer + 本地 mock upstream"
    - "Gateway 继续 opt-in；NetworkMode=none 原样维持"
    - "技术验证通过后另立 TASK-P1.91；不得自动开工"
  open_questions:
    - "OpenHands 0.59.0 是否需要 --override-with-envs，及该版本的准确参数语义"
    - "LiteLLM 如何连接容器内 UDS：标准库 TCP-to-UDS bridge 是否可用且可安全回收"
    - "容器客户端是否必须设置非空 API Key sentinel，以及 Gateway 覆盖认证头的实测证明"
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

---

<a id="task-ci.6"></a>

#### 【Task CI.6】同一 PR 的 CI 新提交替代旧运行（Workflow concurrency）`[IN_PROGRESS · P-558]`

> **立卡与施工说明（2026-12-16 · P-558）**：#750 的多次提交触发多轮 CI，旧提交运行仍排队，macOS Runner 队列因此积压。现行 `.github/workflows/ci.yml` 只有 `push: main`、`pull_request` 与 `workflow_dispatch` 触发，没有 workflow-level `concurrency`。本卡只增加工作流级并发组：PR 按 PR number 隔离，非 PR 事件回退到 `github.ref`；新运行可取消同组的旧运行。**此配置只作用于含该配置的工作流运行，不会追溯取消此前已排队的历史运行**；历史队列仍须单独清理。本卡与 #750 修复范围完全分离。
>
> **施工范围**：只修改 `.github/workflows/ci.yml` 根级并发设置，新增静态回归测试，并同步任务卡索引 / 修订流水。不得改变触发条件、必需检查名称、Job 矩阵、规则集或 Verification Image workflow。状态在同 PR 替代行为有 Actions 证据且必需 CI 通过前保持 `IN_PROGRESS`。

```yaml task-card
id: TASK-CI.6
status: IN_PROGRESS
contract:
  intent:
    title: CI workflow per-PR concurrency and superseded-run cancellation
    description: >-
      同一 PR 的新提交只保留最新一轮 CI，旧的 pending / in-progress CI run 自动取消；
      不同 PR 互不取消；push main 与 workflow_dispatch 使用 ref 作为分组回退。
    risk_level: LOW
  acceptance:
    - id: CI6-P1
      check: auto
      text: >-
        .github/workflows/ci.yml 在 workflow 根级声明唯一 concurrency block，
        group 为 ci-${{ github.event.pull_request.number || github.ref }}。
    - id: CI6-P2
      check: auto
      text: >-
        concurrency.cancel-in-progress 为 true；同一 PR 新提交的运行会替代旧运行，
        且不同 PR 使用不同 group，不相互取消。
    - id: CI6-P3
      check: auto
      text: >-
        push main 与 workflow_dispatch 无 pull_request.number 时回退到 github.ref；
        原有 on 触发器、Job 名称、矩阵和必需 status-check 上下文不变。
    - id: CI6-P4
      check: auto
      text: >-
        tests/unit/ci-workflow-concurrency.test.ts 对 workflow-level concurrency 的分组表达式、
        cancel-in-progress 与唯一根级配置提供回归断言。
  scheme_item_ids: []
  scope:
    writable_paths:
      - .github/workflows/ci.yml
      - tests/unit/ci-workflow-concurrency.test.ts
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - .github/workflows/verification-image.yml
      - docs/specs/task-card-standard.md
  verification:
    commands:
      - { alias: unit, executable: npx, args: [vitest, run, tests/unit/ci-workflow-concurrency.test.ts, --project, node] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
      - { alias: typecheck, executable: npm, args: [run, typecheck] }
      - { alias: lint, executable: npm, args: [run, lint] }
design:
  approach: >-
    在 .github/workflows/ci.yml 顶层设置 concurrency group，按
    github.event.pull_request.number 分隔 PR；非 PR 事件回退 github.ref。
    cancel-in-progress: true 使新运行替代同组旧运行。通过一项 Vitest 回归断言
    锁定 YAML 结构，并用本 PR 连续两个 head 的 Actions 运行状态验证真实取消行为。
  touches:
    - { path: .github/workflows/ci.yml, change: modify, why: "为同一 PR 的后续提交取消过期 CI", symbols: [] }
    - { path: tests/unit/ci-workflow-concurrency.test.ts, change: create, why: "锁定 workflow-level 并发配置", symbols: [] }
    - { path: docs/specs/development-tasks-active.md, change: modify, why: "记录 DoR/DoD 与施工状态", symbols: [] }
    - { path: docs/specs/development-tasks.md, change: modify, why: "在 §1.1 工程矩阵登记 TASK-CI.6", symbols: [] }
    - { path: docs/specs/development-tasks-index.md, change: modify, why: "登记 TASK-CI.6 索引", symbols: [] }
    - { path: docs/specs/development-tasks-changelog.md, change: modify, why: "留存 P-558 授权与范围记录", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: CI6-P1, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
    - { acceptance_id: CI6-P2, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit, debt: "同 PR 新 head 取消旧运行、跨 PR 隔离为 GitHub Actions 运行态行为，须附本 PR 成对 run 证据。" }
    - { acceptance_id: CI6-P3, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
    - { acceptance_id: CI6-P4, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
governance:
  spec_refs:
    - docs/specs/task-card-standard.md
    - docs/specs/development-tasks-active.md#task-ci.6
  depends_on: []
  code_facts:
    - { ref: ".github/workflows/ci.yml::on", note: "CI triggers on push to main, pull_request, and workflow_dispatch." }
    - { ref: ".github/workflows/ci.yml::jobs.lint", note: "Existing platform matrix is materialized as named checks; this task must not rename or alter it." }
  non_goals:
    - "不取消历史提交已经创建的 workflow runs；历史队列需单独人工清理。"
    - "不改 main ruleset 的 required status checks、审批规则、线性历史或 bypass 配置。"
    - "不改 Windows continue-on-error 语义、Job 矩阵、触发条件、Verification Image workflow。"
    - "不修改 #750 的文件、分支或 CI；本卡通过独立 PR 交付。"
    - "不改变产品代码、Daemon、Gateway、Evidence 或合同。"
  fail:
    - "同一 PR 推出新 commit 后，旧 CI run 仍保持 queued / in_progress 而未被替代。"
    - "两个不同 PR 的运行共用 group，导致互相取消。"
    - "push main 或 workflow_dispatch 因 group 缺少回退值而不能运行。"
    - "改变任何必需检查名称、矩阵、触发条件或 main ruleset。"
  adr_revisions: []
  defaults:
    - "PR 事件以 pull_request.number 为并发组标识；其余事件以 github.ref 为标识。"
    - "采用 cancel-in-progress: true；只保留同组最新运行。"
  open_questions: []
  estimate: S
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```


---

<a id="task-audited.1"></a>

#### 【Task AUDITED.1】AUDITED 合同退回待批受控边 `[COMPLETED]`

> **归档注记（2026-11-07 · P-162）**：本卡已 COMPLETED（[#165](https://github.com/he18718143986-design/IDE/pull/165)/`b390254`，squash；立卡基线 #164/`9067d40` P-161）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4ac](./development-tasks-completed.md#task-audited.1)。**交付**：`state-machine.ts` 增 `USER_RETURN_TO_PENDING`；`LIFECYCLE_TRANSITIONS.AUDITED` 含 `PENDING_APPROVAL`；`EDGE_GUARDS["AUDITED->PENDING_APPROVAL"]`（落点 `PENDING_REVIEW` + reason Fail-Closed）；两份 unit 单测锁定；**未**改 orchestrator（卡标可选，刻意不做）；规范 §11.3 / §9.1.1.1 本回写与代码逐字对齐（AR1-P1）。**诚实口径**：库层边已落地；**（P-171）** 生产接线由 [`TASK-AUDITED.2`](./development-tasks-completed.md#task-audited.2) `[COMPLETED]`（#178/`71684d4`）承接；#178 合入时 `index.tsx` 父级未接 · follow-up 进行中；**不**宣称端到端闭环；不销 OP-34；不碰 D.1e / S.3。

---

<a id="task-audited.2"></a>

#### 【Task AUDITED.2】AUDITED 退回待批生产接线 `[COMPLETED]`

> **归档注记（2026-11-08 · P-171）**：本卡已 COMPLETED（[#178](https://github.com/he18718143986-design/IDE/pull/178)/`71684d4`，squash；立卡基线 #177/`7d9fc2b` P-170；含 prettier `735ca06`）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4af](./development-tasks-completed.md#task-audited.2)。**交付**：`orchestrator.returnToPending` + `POST /api/contracts/:id/return-to-pending` + `daemon-api.returnContractToPending` + ContractCard「退回待批」/`contract-return-to-pending`；仅 AUDITED+APPROVED；走 `USER_RETURN_TO_PENDING`；本机 24 passed；tsc 0；ubuntu+macOS CI 绿。**诚实口径**：#178 合入时 `src/routes/index.tsx` 父级 `onReturnToPending` **未接线**（卡外；按卡停工）；Tina 已授权 follow-up code PR 补父级接线（**进行中**）——非永久挂账、不另立产品卡；**不**宣称端到端闭环 / e2e；不销 OP-34；不碰 D.1e / S.3；不做 DS-6 DoR。

---

<a id="task-ds.1"></a>

#### 【Task DS.1】macOS 本机助手 · 选文件夹开项目（RFC 切片）`[COMPLETED]`

> **归档注记（2026-11-08 · P-167）**：本卡已 COMPLETED（[#171](https://github.com/he18718143986-design/IDE/pull/171)/`1701cab`，squash；立卡基线 #170/`3dde462` P-166；含 prettier `f030171` + 端口 `5977a37`）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4ad](./development-tasks-completed.md#task-ds.1)。**交付**：`daemon/desktop/macos-folder-picker.ts`（注入 `execFileSync`，无 `child_process` 直 import）+ `POST /api/desktop/pick-folder`（AUTH+loopback）+ `daemon-api` + OpenProjectEntry/Welcome darwin 选夹入口；选中后复用 open/`#token=`；与最近列表/粘贴路径/`stagent open` 共存。**诚实口径**：**完成 ≠ D.1e 完成**；`TASK-D.1e` 仍 DEFERRED；不做 Electron/Tauri/Win/Linux/单窗 IDE；不宣称端到端闭环；不销 OP-34；不激活 S.3。UI 以 Mac UA 启发式展示（Daemon 501 为准）。

---

<a id="task-ds.2"></a>

#### 【Task DS.2】macOS 本机助手 · 新建空项目开进工作台（RFC 切片）`[COMPLETED]`

> **归档注记（2026-11-08 · P-169）**：本卡已 COMPLETED（[#174](https://github.com/he18718143986-design/IDE/pull/174)/`eacd101`，squash；立卡基线 #173/`2a7c404` P-168）。完整卡正文（yaml + 交付清单、默认/未做边界）迁入 [`development-tasks-completed.md` §3.4ae](./development-tasks-completed.md#task-ds.2)。**交付**：`daemon/desktop/create-empty-project.ts` + `POST /api/desktop/create-empty-project`（AUTH+loopback，同 pick-folder 门禁）+ `daemon-api` + OpenProjectEntry/Welcome darwin「新建空项目」；流程 名→pick-folder 选父目录→mkdir（E_EXISTS/非法名失败、非 recursive）→reopen/openWorkspaceByPath；取消选夹不 create；200 仅 `{ path }`；无 token/launchUrl。三套单测 16 passed（6+5+5）；tsc 0；回归 port-map+DS.1 UI 8 passed；端口 3700–3719。**诚实口径**：**完成 ≠ D.1e 完成**；`TASK-D.1e` 仍 DEFERRED；不做 Electron/Tauri/Win/Linux/单窗 IDE；不宣称端到端闭环；未碰 orchestrator/supervisor/Seal；不销 OP-34；不激活 S.3。

---


<a id="task-ci.7"></a>

#### 【Task CI.7】合并 macOS Runner fan-out，同时保留四项验证 `[IN_PROGRESS · P-559]`

> **开工记录（2026-12-18 · P-559）**：TASK-CI.7（[#766](https://github.com/he18718143986-design/IDE/issues/766)）在独立分支 `feat/ci-macos-runner-consolidation` 实施。将四个 macOS matrix job 收敛为一个 `macos-latest` job，顺序执行原有 Lint、Typecheck、Unit tests、Slow tests；每项独立可见，任一失败由最终 fail-closed 汇总步骤阻断。Ubuntu / Windows 矩阵、触发器及原有命令保持不变。**Ruleset rollout 是合并前置条件**：将三个旧 macOS required contexts 迁移为 `macOS validation (macos-latest)`，保留所有非 macOS required contexts；必须在同一 rollout 中完成并复核，不能先合并导致旧门禁失效。

```yaml task-card
id: TASK-CI.7
status: IN_PROGRESS
contract:
  intent:
    title: Reduce macOS runner fan-out while retaining all four validations
    description: >-
      每个 CI workflow run 只分配一个 macos-latest runner，顺序执行原有四项 macOS
      验证；保留每项独立结果，并通过 fail-closed aggregate gate 维持 required check。
    risk_level: MEDIUM
  acceptance:
    - id: CI7-P1
      check: auto
      text: >-
        四个既有 matrix 不再包含 macos-latest；仅一个 macos-latest job 被调度。
    - id: CI7-P2
      check: auto
      text: >-
        Lint、Typecheck、Unit tests、Slow tests 使用原命令、平台和测试范围，并依序执行。
    - id: CI7-P3
      check: auto
      text: >-
        四项结果分别可见；单项失败不跳过后续项，最终汇总门禁失败。
    - id: CI7-P4
      check: auto
      text: >-
        checkout、setup-node、环境检查、npm ci 或 change classification 失败均不能使 macOS 门禁通过。
    - id: CI7-P5
      check: auto
      text: >-
        Ubuntu / Windows matrices、triggers、Windows continue-on-error、Docs / Knowledge / Perf jobs 不变。
    - id: CI7-P6
      check: both
      text: >-
        main ruleset 将三个旧 macOS required contexts 替换为唯一 consolidated context；
        保留所有 Ubuntu、Docs、Knowledge、Perf required contexts，不得降低 required gate。
    - id: CI7-P7
      check: both
      text: >-
        同一 PR head 的证明运行只分配一个 macOS runner，四项验证全部成功。
    - id: CI7-P8
      check: auto
      text: >-
        不新增 skip、quarantine、平台条件、断言放宽、测试删除或 timeout 增加。
  scheme_item_ids: []
  scope:
    writable_paths:
      - .github/workflows/ci.yml
      - tests/unit/ci-workflow-concurrency.test.ts
      - docs/specs/development-tasks-active.md
      - docs/specs/development-tasks-index.md
      - docs/specs/development-tasks.md
      - docs/specs/development-tasks-changelog.md
    readonly_paths:
      - .github/workflows/verification-image.yml
      - docs/specs/task-card-standard.md
      - all product / daemon / gateway runtime paths
  verification:
    commands:
      - { alias: macos-workflow-regression, executable: npx, args: [vitest, run, tests/unit/ci-workflow-concurrency.test.ts, --project, node] }
      - { alias: check-docs, executable: npm, args: [run, check:docs] }
      - { alias: typecheck, executable: npm, args: [run, typecheck] }
      - { alias: lint, executable: npm, args: [run, lint] }
design:
  approach: >-
    四个 macOS matrix entry 从既有 lint/typecheck/test/test-slow jobs 移出；
    单一 macos-validation job 复用同样 setup 和命令。四个 validation steps 使用
    continue-on-error + always()，确保单项失败不会跳过后续项；最终 aggregate step
    校验 setup 与四项 outcome，任一非 success 即失败。Docs-only 按现有 changes
    classification 语义成功结束；classification/setup 失败一律 fail closed。
  touches:
    - { path: .github/workflows/ci.yml, change: modify, why: "减少 macOS runner 分配至每个 workflow run 一个", symbols: [] }
    - { path: tests/unit/ci-workflow-concurrency.test.ts, change: modify, why: "锁定单一 macOS runner、四项命令和 fail-closed 汇总", symbols: [] }
    - { path: docs/specs/development-tasks-active.md, change: modify, why: "记录 TASK-CI.7 DoR/DoD 与施工状态", symbols: [] }
    - { path: docs/specs/development-tasks.md, change: modify, why: "登记 TASK-CI.7 工程矩阵", symbols: [] }
    - { path: docs/specs/development-tasks-index.md, change: modify, why: "登记 TASK-CI.7 索引", symbols: [] }
    - { path: docs/specs/development-tasks-changelog.md, change: modify, why: "留存 P-559 授权与 rollout 边界", symbols: [] }
  interfaces: []
  test_plan:
    - { acceptance_id: CI7-P1, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
    - { acceptance_id: CI7-P2, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
    - { acceptance_id: CI7-P3, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
    - { acceptance_id: CI7-P4, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
    - { acceptance_id: CI7-P5, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
    - { acceptance_id: CI7-P6, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: integration, debt: "需 GitHub ruleset 管理权限及同一 rollout 复核 required contexts。" }
    - { acceptance_id: CI7-P7, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: integration, debt: "需 Actions proof run 的单一 macOS runner allocation 证据。" }
    - { acceptance_id: CI7-P8, test_path: tests/unit/ci-workflow-concurrency.test.ts, level: unit }
governance:
  spec_refs:
    - docs/specs/development-tasks-active.md#task-ci.7
  depends_on: []
  code_facts:
    - { ref: ".github/workflows/ci.yml::lint", note: "main baseline previously materialized the macOS validation as separate platform matrix checks." }
    - { ref: ".github/workflows/ci.yml:318-394", note: "this task adds the consolidated macOS required check; ruleset migration is part of the same rollout." }
  non_goals:
    - "不修改 #751、#761 或 #756 的分支与文件。"
    - "不修改 Verification Image workflow。"
    - "不改变 Ubuntu / Windows matrix、触发器、Windows continue-on-error 或非 macOS required contexts。"
    - "不减少测试、断言、覆盖范围，不增加 timeout，不增加 skip / quarantine。"
    - "不在 main 直接施工；仅通过本任务独立 PR 交付。"
  fail:
    - "同一 workflow run 分配多个 macOS runners，或任一 macOS 验证未执行且被视为通过。"
    - "任一 macOS 验证或 setup 失败但 consolidated required check 成功。"
    - "ruleset rollout 遗漏旧 required context 或移除任何非 macOS required context。"
  adr_revisions: []
  defaults:
    - "唯一 macOS required context 命名为 macOS validation (macos-latest)。"
    - "四项验证顺序为 Lint → Typecheck → Unit tests → Slow tests。"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

### 3.4gb Stagent Architecture Governance Baseline（TASK-GOV-002）

<a id="task-gov-002"></a>

#### 【Task GOV-002】Stagent Architecture Governance Baseline（架构治理基线）`[COMPLETED]`

> **当前状态：COMPLETED — PR #801 MERGED; POST-MERGE CI SUCCESS; MANUAL CONFIRMATION RECORDED**
>
> **任务类型**：Governance and documentation only。
>
> **交付基线**：`he18718143986-design/IDE` · `main` · merge commit `b87befc140cd36cd21fcb393c2b85598c25195e0`。TASK-GOV-002 的治理文档交付由 PR #801 合入；合并后的 main CI 已成功。
>
> **PR #801 合并与验证事实**：
> - State: **CLOSED / MERGED**; base: `main`; head branch: `docs/task-gov-002-baseline-corrections`。
> - Merged at: `2026-12-24T20:36:19Z`。
> - Merge commit / current main HEAD: `b87befc140cd36cd21fcb393c2b85598c25195e0`。
> - PR-head CI Run `51661625105`: **SUCCESS, 13/13 jobs**。
> - Post-merge main CI Run `51662788019`: **SUCCESS, 13/13 jobs**, completed `2026-12-24T20:42:43Z`。
> - PR description 已更新为合并事实、最终 CI 结果和未完成的独立后续事项。
> - PR approval/merge 的历史授权与执行已由 Product Owner 合并 PR #801；本记录不推定新的 PR 或后续任务授权。
>
> **人工确认**：actor、confirmed_at 和 reason 已记录在本卡末尾的 Manual confirmation evidence 区块。

>
> **TASK-GOV-002 与 PR 其他文件的边界**：
> - TASK-GOV-002 的 `scope.writable_paths` 始终且仅为 `docs/governance/stagent-architecture-governance-baseline.md` 与 `docs/governance/README.md`。
> - `development-tasks-active.md`、`development-tasks-index.md`、`development-tasks.md` 的本次状态/授权同步，是本次 Product Owner closeout 指令单独授权的行政记录维护；不扩大 TASK-GOV-002 的 writable paths。
> - `scripts/docs-check/checks.ts` 与 `tests/unit/docs-check.test.ts` 是此前单独请求的 PR #801 Docs Check CI 修复范围，不属于 TASK-GOV-002 治理文档交付物。
> - D2 平台矩阵和 D6 Preview 规范冲突已登记为 §10.1 的独立后续任务提案；未纳入本 PR 的两个授权文档路径，尚未注册或授权。
>
> **原始登记状态（历史）**：REGISTERED — DOCUMENTATION EXECUTION NOT YET AUTHORIZED。历史登记状态保留，不作为当前状态。

```yaml task-card
id: TASK-GOV-002
status: COMPLETED
contract:
  intent:
    title: Stagent Architecture Governance Baseline
    description: >-
      建立 Stagent 多 Part 规划与顺序交付的架构治理基线，完整保留已批准的
      D1–D6、I-01–I-13 原始分类、canonical G1-01–G1-17、W1–W9 及其依赖。
      本任务仅为治理与文档工作，不是产品功能或运行时实现。
    risk_level: HIGH
  acceptance:
    - { id: GOV2-P1, check: playtest, text: "D1–D6 六项已批准决策完整准确，不重新解释或重审。" }
    - { id: GOV2-P2, check: playtest, text: "I-01–I-13 的原始文本、分类和关系完整保留，不重命名、不重分类、不合并。" }
    - { id: GOV2-P3, check: playtest, text: "G1-01–G1-17 canonical 验收矩阵完整保留；来源链为 accepted Architecture Decision & Remediation Baseline → G → G1，不另造替代矩阵。" }
    - { id: GOV2-P4, check: playtest, text: "W1–W9 全部登记；W7a 与 W7b 分离，且六阶段顺序不变。" }
    - { id: GOV2-P5, check: playtest, text: "依赖图包含 W7a precedes W2/W5/W6/W8b/W9、W4 requires W3、W6 requires W2，以及 W7a + W3 + W2 → W5；W7b 为最终集成阶段。" }
    - { id: GOV2-P6, check: playtest, text: "D3 分别定义 Branch-name-only change 与 Base-SHA advancement，不混为同一种失效规则。" }
    - { id: GOV2-P7, check: playtest, text: "W9 是条件性 NO_RUNNER HumanAcceptance 路径；不要求每个 Part 执行人工验收。" }
    - { id: GOV2-P8, check: playtest, text: "三项独立安全边界分别表达和验收，不折叠、不相互替代。" }
    - { id: GOV2-P9, check: playtest, text: "TASK-GOV-001 COMPLETED、PR #776/#777、P-563、ADR-0001 至 ADR-0019、历史验收记录与 commit-bound snapshots 均保留原状。" }
    - { id: GOV2-P10, check: playtest, text: "TASK-GOV-002 的治理文档交付仅限其两个 writable_paths；PR #801 中任务记录同步与 Docs Check CI 修复均须按独立授权记录，不得视为扩大 TASK-GOV-002 范围。" }
    - { id: GOV2-P11, check: playtest, text: "治理文档施工、独立复核、PR 创建/审批/合并及 W1–W9 实施分别要求独立明确授权。" }
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/governance/stagent-architecture-governance-baseline.md
      - docs/governance/README.md
    readonly_paths:
      - src/**
      - daemon/**
      - tests/**
      - .github/**
      - docs/adr/**
  verification:
    commands: []
    manual_confirmation:
      reason_required: true
      capture_evidence: [actor, confirmed_at, reason]
design:
  approach: >-
    仅将已批准决策、不变式原始分类、canonical G1 矩阵、九个工作流、
    六阶段顺序、依赖图、独立安全边界和历史保护要求整理为可追溯治理文档。
    不重开产品决策，不将文档状态投射为运行时能力或验收结果。
  touches:
    - { path: docs/governance/stagent-architecture-governance-baseline.md, change: modify, why: "在已存在的治理基线文档上完善批准决策、来源、冲突与授权边界", symbols: [] }
    - { path: docs/governance/README.md, change: modify, why: "增加治理基线文档导航", symbols: [] }
  interfaces: []
  test_plan: []
governance:
  spec_refs:
    - docs/governance/README.md
    - docs/governance/execution-authorization.md
    - docs/governance/project-continuity.md
    - docs/specs/task-card-standard.md
    - docs/specs/development-tasks.md#11-研发任务与规范-10-路线映射表-v162完成状态与新增待办分离
  depends_on:
    - { id: TASK-GOV-001, kind: hard }
  code_facts:
    - { ref: "src/lib/contract-card.ts::contractCardSchema", note: "任务卡必须符合合同卡 Schema；verification 仅接受 commands 与 manual_confirmation，不接受 manual_only。" }
    - { ref: "src/lib/contract.schema.ts::manualConfirmationSpecSchema", note: "无自动验证命令时，人工确认必须记录 actor、confirmed_at 和 reason。" }
  non_goals:
    - "不修改产品源代码、Schema、Daemon/runtime、测试实现、CI/workflow 或 Docker workload。"
    - "不实施 W1–W9；不创建产品实现 PR；不批准或合并 PR。"
    - "不修改 ADR-0001 至 ADR-0019；只保留其历史状态、引用与约束。"
    - "不重开 D1–D6，不重分类 I-01–I-13，不替换 canonical G1-01–G1-17。"
    - "不把 HumanAcceptance 变成每个 Part 的强制步骤；正常自动化检查继续遵循机器验证规则。"
  fail:
    - "仅 Branch 名称变化被自动要求完整 Replay，或被错误等同于 Base SHA 前移。"
    - "Base SHA 前移后沿用旧授权、Attempt、Candidate、Evidence、Preview 或适用的 TrialDecision/HumanAcceptance。"
    - "W9 被描述为所有 Part 的必经步骤，或 W5 未依赖 W2。"
    - "已批准不变式被重分类、G1 条目被省略、历史记录或 TASK-GOV-001 状态被改写。"
  adr_revisions: []
  defaults:
    - "Branch-name-only change：旧目标授权失效；新 Branch 目标须重新明确授权，并重新核验 delivery identity 与适用验收记录；本身不自动要求新 Attempt、Candidate、verification Evidence 或 Preview。"
    - "Base-SHA advancement：旧授权及依赖旧基线的 candidate-specific acceptance records 对新 Base 失效；必须完整 Replay，包括 renewed approval、新 execution Attempt、新 Candidate、新 verification Evidence、新 candidate-specific Preview，以及适用的新 TrialDecision/HumanAcceptance。"
    - "W9 仅对符合 NO_RUNNER 条件的项目执行 HumanAcceptance。"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
  delivered: { pr: 801, commit: b87befc140cd36cd21fcb393c2b85598c25195e0 }
```

## 权威外部来源与 Product Owner 决策溯源

以下来源是本任务的权威产品决策依据，不属于 GitHub 仓库文件，因此不列入 YAML `governance.spec_refs`，也不虚构仓库路径、PR 或 commit SHA。

1. **历史架构基线附件**：`Stagent Architecture Decision & Remediation Baseline`；审查日期：2026-12-24；对话附件身份：`file_00000000a00091fdbc62349478c63818`（Files 引用 `turn1file2`）；原始附件大小：60,335 bytes；SHA-256：`6c4f83d763ec8d7263f1490484ee30d471f84b1cce35ee1444a39ab7e497f422`。该附件是 D2、D6、I-01–I-13 原始语义与分类、G → G1 canonical G1-01–G1-17 的历史权威来源。
2. **Product Owner 决策记录**：用户在本对话中明确接受并批准 D1–D6 六项产品决策。D1 批准首发支持真正的顺序多-Part 交付及每个 Part 独立审批/交付；D1 没有单独指定 Part 身份字段名称，也没有单独批准字面字段 `stub_id`。
   
   **Part 身份技术映射来源**：治理基线采用 `ContractStub.stub_id` 作为现有 ProjectPlan / ContractStub 模型中的稳定映射，依据 ADR-0015 的 Contract-as-unit-of-delivery 设计及 `docs/specs/project-decomposition.md` 对 ContractStub、stub ID、依赖边和 signed-stub-to-contract 关联的定义。该映射是沿用现有架构的技术决定，不得归因于 PO 对字段名的单独批准。历史架构基线附件曾提出 `part_id` 方案；该建议作为历史来源保留，不构成当前单独批准的 schema 决策。此项为对话中的产品决策和仓库技术来源记录，不虚构附件 ID、仓库路径或 commit SHA。
3. **来源职责边界**：仓库中的 `docs/governance/decision-records.md` 是 TASK-GOV-001 的治理原则文档，不是 D1–D6 Product Owner Decision Record。YAML `spec_refs` 仅列真实存在的仓库文档；上述外部来源在本节单独登记。

**D1–D6 已批准决策**

- D1：多 Part 规划和顺序交付。
- D2：Apple Silicon macOS 首发支持。
- D3：完整 Git 身份绑定，Branch 名称与 Base SHA 是独立授权维度。
- D4：真实候选应用试玩。
- D5：NO_RUNNER 人工验收。
- D6：Preview 隔离。

**D3 两种失效规则**

1. **Branch-name-only change**：目标 Branch 名称变化而已批准 Base commit SHA 不变时，旧目标授权失效；新 Branch 目标须重新取得明确授权，并重新核验 delivery identity 与适用验收记录。该变化本身不自动要求新 execution Attempt、Candidate、verification Evidence 或 Preview。
2. **Base-SHA advancement**：已批准 Base commit SHA 前移时，旧授权及依赖该基线的 candidate-specific acceptance records 对新 Base 失效；必须完整 Replay，包括 renewed approval、新 execution Attempt、新 Candidate、新 verification Evidence、新 candidate-specific Preview，以及适用的新 TrialDecision / HumanAcceptance。

**W1–W9 工作流**

| 工作流 | 已批准职责 |
| --- | --- |
| W1 | Supported environment and setup validation（首版必需） |
| W2 | Server-owned task creation and approval（首版必需） |
| W3 | Immutable Git base identity（首版必需） |
| W4 | Recoverable merge operations；依赖 W3；包含 already-published merge recovery（首版必需） |
| W5 | Persistent execution attempts and Evidence provenance（首版必需） |
| W6 | One authoritative owner of Part state；依赖 server-owned task lifecycle（首版必需） |
| W7a | Planning foundations and stable Part identity：deterministic decomposition、frozen-plan restoration、authoritative Part identity（首版必需） |
| W7b | Sequential lifecycle integration：连接真实 multi-Part planning、Contract creation、Part completion 与 next-Part eligibility（首版必需；最终集成阶段） |
| W8a | Isolated preview runtime（独立 Preview 安全边界；首版必需） |
| W8b | Candidate-specific trial identity and decision persistence（首版必需） |
| W9 | NO_RUNNER HumanAcceptance 条件路径（需建设能力；仅符合 NO_RUNNER 条件的项目适用） |

**六阶段顺序（不得重排）**

1. Foundation：W1 + W3 + W7a
2. Server lifecycle：W2 + W8a
3. Execution/evidence：W5
4. Merge/candidate trial：W4 + W8b
5. Authoritative Part state/human acceptance：W6 + W9
6. Final lifecycle integration：W7b

**依赖关系**

- W7a precedes W2 / W5 / W6 / W8b / W9。
- W4 requires W3；W6 requires W2。
- **W7a + W3 + W2 → W5**：W2 创建并批准服务端 Contract；W5 的 execution Attempt 必须绑定已创建且已批准的 Contract，并持久化 Attempt 与 Evidence provenance。
- W7b 为最终集成阶段，连接完整的顺序 multi-Part 生命周期。

**治理边界与历史保护**

- I-01–I-13 保留批准文本、原始分类和关联关系；G1-01–G1-17 保留 canonical 来源链 accepted Architecture Decision & Remediation Baseline → G → G1。
- 三项独立安全边界分别描述、分别验收。
- TASK-GOV-001 保持 COMPLETED；PR #776/#777 与 P-563 仅为历史交付证据。
- ADR-0001 至 ADR-0019、历史验收记录与 commit-bound snapshots 保留原始内容、基线、结论和历史属性。

**当前状态与授权边界**

本卡状态为 `COMPLETED`，交付由 PR #801（merge commit `b87befc140cd36cd21fcb393c2b85598c25195e0`）证明。PR-head CI Run `51661625105` 与合并后 main CI Run `51662788019` 均为 SUCCESS，13/13 jobs 通过；后者针对 main HEAD `b87befc140cd36cd21fcb393c2b85598c25195e0`。人工确认的 actor、时间和理由已在下方记录。TASK-GOV-002 的原始两个 writable_paths 未改变；D2/D6 规范冲突仅登记为独立后续提案，仍未注册/授权/实施；W1–W9 实施与产品 Release acceptance 不属于本卡，也未获授权。不得将本卡 COMPLETED 解释为产品发布就绪。


**Manual confirmation evidence**

- **actor:** Product Owner (explicit statement and instruction in this conversation; no GitHub account identity is inferred).
- **confirmed_at:** `2026-12-25T04:49:00+08:00`
- **reason:** The Product Owner stated that PR #801 had been merged and explicitly requested this strict Merge Closeout. This confirms acceptance of the governance-baseline documentation delivery for TASK-GOV-002 and authorizes recording its completion based on the merged PR and successful post-merge CI. It does **not** confirm a real application trial, Apple Silicon/Docker product acceptance, D2/D6 specification alignment, W1–W9 implementation, or Stagent release readiness.
- **evidence:** [PR #801](https://github.com/he18718143986-design/IDE/pull/801), merge commit `b87befc140cd36cd21fcb393c2b85598c25195e0`, [post-merge CI Run 51662788019](https://github.com/he18718143986-design/IDE/actions/runs/51662788019) (SUCCESS, 13/13 jobs).

---

### 3.4gc D2 / D6 与 Project Decomposition 治理规范对齐（独立登记 · 2026-12-25）

<a id="task-gov-003"></a>

#### 【Task GOV-003】D2 Platform Support Alignment [NEW_TASK]

> **登记状态：NEW_TASK。** 本卡仅登记未来文档任务，不授权修改目标文档或实施。

```yaml task-card
id: TASK-GOV-003
status: NEW_TASK
contract:
  intent:
    title: D2 Platform Support Alignment
    description: >-
      统一首发平台支持声明，将 Apple Silicon macOS 明确为唯一受支持的初始发布平台，
      区分 CI 兼容性验证与产品支持承诺；不得虚构系统、Docker 版本或镜像摘要。
    risk_level: MEDIUM
  acceptance:
    - { id: GOV3-P1, check: playtest, text: "README.md 与 system-architecture.md 一致声明 Apple Silicon macOS 为唯一受支持的初始发布平台。" }
    - { id: GOV3-P2, check: playtest, text: "Linux / Windows CI 兼容性与产品支持 / 产品验收明确区分。" }
    - { id: GOV3-P3, check: playtest, text: "不编造最低 macOS、Docker Desktop / Engine 版本或 Verification image digest；未验证配置明确标为未验证。" }
    - { id: GOV3-P4, check: playtest, text: "只有实际支持机器证据可支持环境已验证的声明；无证据时不声称真实 Daemon-to-Docker 端到端验证成功。" }
  scheme_item_ids: []
  scope:
    writable_paths:
      - README.md
      - docs/specs/system-architecture.md
    readonly_paths:
      - .github/workflows/**
      - docs/adr/**
      - docs/governance/stagent-architecture-governance-baseline.md
      - docs/specs/task-card-standard.md
  verification:
    commands: []
    manual_confirmation:
      reason_required: true
      capture_evidence: [actor, confirmed_at, reason]
design:
  approach: >-
    仅对齐 README.md 与 system-architecture.md 中的 D2 平台决策，将产品支持边界与 CI
    runner / compatibility matrix 分开。实际环境记录必须来自真实验证，并包括硬件与架构、
    sw_vers 产品版本和 build、Docker Desktop / Engine 版本、最终 Verification image
    精确引用及不可变 digest / ID、真实 Daemon-to-Docker 成功执行证据。缺失时明确标注
    未验证，不推断版本、digest 或成功结论。
  touches:
    - { path: README.md, change: modify, why: "对外声明首发支持平台并区分 CI 兼容性", symbols: [] }
    - { path: docs/specs/system-architecture.md, change: modify, why: "修正产品平台支持矩阵及其 CI 兼容性说明", symbols: [] }
  interfaces: []
  test_plan: []
governance:
  spec_refs:
    - docs/specs/system-architecture.md
    - docs/specs/task-card-standard.md
    - docs/specs/development-tasks.md
  depends_on: []
  code_facts:
    - { ref: "docs/specs/system-architecture.md:228", note: "现有平台矩阵列出 macOS Darwin arm64/x64 与 Linux Ubuntu x64；需区分 CI 兼容性与批准的初始产品支持范围。" }
  non_goals:
    - "未来唯一 writable_paths 为 README.md 与 docs/specs/system-architecture.md；不修改 CI、Dockerfile、镜像构建、setup script、平台代码或测试。"
    - "不推测最低 macOS / Docker 版本，不虚构 Verification image digest / ID。"
    - "不删除 Linux / Windows 兼容性代码，不将 CI 通过视为产品支持。"
    - "不修改 ADR、治理基线或其他规格。"
    - "本次登记不授权未来文档修改、实现、分支、提交、PR、审批、合并、产品验收或发布。"
    - "不注册或实施 W1–W9。"
  fail:
    - "将 Linux / Windows CI 通过描述为产品受支持或已完成产品验收。"
    - "无实测证据时写入最低版本、镜像 digest / ID 或端到端成功结论。"
    - "修改任一非 writable_paths 路径或扩大文档范围。"
    - "把任务登记状态解释为文档修改或实现已获授权。"
  adr_revisions: []
  defaults:
    - "初始发布唯一受支持平台为 Apple Silicon macOS；其他平台 CI 兼容性不构成产品支持承诺。"
    - "没有可核验的实测环境数据时写明尚未验证，不推断版本或镜像身份。"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

- **授权边界**：登记不授权 README.md 或 system-architecture.md 修改；未来文档工作须另行明确授权。

<a id="task-gov-004"></a>

#### 【Task GOV-004】D6 Isolated Preview Specification Alignment [NEW_TASK]

> **登记状态：NEW_TASK。** 本卡只登记 verification-strategy.md §7 的未来规范任务，不授权规范修改或 Preview 实现。

```yaml task-card
id: TASK-GOV-004
status: NEW_TASK
contract:
  intent:
    title: D6 Isolated Preview Specification Alignment
    description: >-
      修正真实应用 Preview 规范，使候选应用只在专用隔离 Preview 边界内运行；隔离
      runtime、image 或证明缺失时 fail-closed 为 BLOCKED，不得回退宿主机进程。明确
      Preview 网络、文件系统、清理、candidate-specific identity 与独立 evidence，
      并保持 Worker、Verification、Preview 三条安全边界彼此独立。
    risk_level: HIGH
  acceptance:
    - { id: GOV4-P1, check: playtest, text: "唯一未来 writable_path 为 docs/specs/verification-strategy.md，修改仅限 §7。" }
    - { id: GOV4-P2, check: playtest, text: "真实应用只在专用隔离 Preview 边界执行；runtime / image / isolation proof 缺失时 BLOCKED，禁止宿主机 spawnManaged fallback。" }
    - { id: GOV4-P3, check: playtest, text: "明确 Preview 网络 / 文件系统策略、候选身份绑定、失败处理、资源清理和 Preview 独立 evidence。" }
    - { id: GOV4-P4, check: playtest, text: "Worker、Verification、Preview 的安全边界分别保留，不折叠权限或证据。" }
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/specs/verification-strategy.md
    readonly_paths:
      - docs/specs/delivery-lifecycle.md
      - docs/specs/evidence-and-acceptance-criteria.md
      - docs/specs/runtime-contract-and-safety.md
      - docs/specs/supervisor.md
      - docs/specs/system-architecture.md
      - docs/specs/task-card-standard.md
      - docs/adr/**
  verification:
    commands: []
    manual_confirmation:
      reason_required: true
      capture_evidence: [actor, confirmed_at, reason]
design:
  approach: >-
    仅修订 §7 的宿主进程执行规范，将其替换为专用隔离 Preview execution boundary。
    应用、运行时身份与 Preview evidence 均绑定具体 candidate；隔离条件不可证明时拒绝
    启动并置为 BLOCKED，不提供 host fallback。明确网络 / 文件系统策略、探活、超时、
    失败处理及资源清理；通过只读交叉引用维持 Worker、Verification、Preview 的不同职责。
  touches:
    - { path: docs/specs/verification-strategy.md, change: modify, why: "仅修订 §7 真实应用 Preview 的 execution / isolation contract", symbols: [] }
  interfaces: []
  test_plan: []
governance:
  spec_refs:
    - docs/specs/verification-strategy.md
    - docs/specs/supervisor.md
    - docs/specs/runtime-contract-and-safety.md
    - docs/specs/system-architecture.md
    - docs/specs/evidence-and-acceptance-criteria.md
    - docs/specs/delivery-lifecycle.md
    - docs/specs/task-card-standard.md
  depends_on: []
  code_facts:
    - { ref: "docs/specs/verification-strategy.md:206", note: "现行 §7 第 3 步要求通过 process-host::spawnManaged 启动长驻宿主进程；与 D6 专用隔离 Preview 边界相冲突。" }
  non_goals:
    - "唯一 writable_path 为 docs/specs/verification-strategy.md 的 §7；其他规格、supervisor、runtime-contract、安全策略与 ADR 均只读。"
    - "不实现 Preview runtime / image / orchestrator，不改 Worker 或 Verification 执行实现。"
    - "不改变 Worker / Verification 的既有边界、授权、Evidence 或 can_merge 语义。"
    - "不提供宿主机 fallback；不得 fail-open 或以未经验证的隔离替代 BLOCKED。"
    - "不修改源码、测试、CI、Docker、任务注册文件或产品配置。"
    - "本次登记不授权未来规范修改、Preview 实现、PR、审批、合并、产品验收或发布。"
    - "不注册或实施 W1–W9。"
  fail:
    - "仍允许真实应用通过宿主机 spawnManaged 执行，或隔离不可用时回退宿主机。"
    - "Preview 与 Worker / Verification 的权限、网络、文件系统或证据边界被折叠。"
    - "未绑定具体 candidate 的 Preview / evidence 被用作候选验收证据。"
    - "隔离证明缺失时仍运行而非 BLOCKED。"
    - "修改 docs/specs/verification-strategy.md §7 以外的路径。"
  adr_revisions: []
  defaults:
    - "Preview 是独立 application execution boundary；Worker 与 Verification 保持各自独立边界。"
    - "无法证明专用隔离 runtime / image / policy 时 fail-closed 为 BLOCKED，不允许 host fallback。"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

- **授权边界**：登记不授权修改 verification-strategy.md，也不授权 Preview runtime 实现。

<a id="task-gov-005"></a>

#### 【Task GOV-005】Project Decomposition Historical Implementation Status Correction [NEW_TASK]

> **登记状态：NEW_TASK。** 本卡只校正历史实现状态陈述；不重开 TASK-L.7～TASK-L.10，也不授权实现。

```yaml task-card
id: TASK-GOV-005
status: NEW_TASK
contract:
  intent:
    title: Project Decomposition Historical Implementation Status Correction
    description: >-
      修正 project-decomposition.md 中「全库无 ProjectPlan 相关代码」的过时状态声明，
      准确记录 TASK-L.7 至 TASK-L.10 已交付的规划模型、持久化、补丁、合同序列与地图
      primitives，同时明确这些组件不等于完整生产级顺序 multi-Part 旅程已得到证明。
    risk_level: MEDIUM
  acceptance:
    - { id: GOV5-P1, check: playtest, text: "修正「全库无 ProjectPlan 相关代码」的过时陈述，并注明实现状态核验基线。" }
    - { id: GOV5-P2, check: playtest, text: "准确描述 ProjectPlan / ContractStub 模型与校验、plan read/write、PlanPatch、合同序列同步 / 交接原语及 ProjectMapPane 的实现边界。" }
    - { id: GOV5-P3, check: playtest, text: "TASK-L.7、L.8、L.9、L.10 的 completed 历史记录与交付证据全部保留，不重开或改写为未完成。" }
    - { id: GOV5-P4, check: playtest, text: "区分已存在的 primitives 与未由证据证明的完整生产顺序 multi-Part 旅程；不宣称完整生产分解、restart/resume、前序 Part merge progression 或 Part 2 handoff 已闭环。" }
  scheme_item_ids: []
  scope:
    writable_paths:
      - docs/specs/project-decomposition.md
    readonly_paths:
      - daemon/project/contract-sequence.ts
      - daemon/project/plan-store.ts
      - docs/adr/**
      - docs/specs/development-tasks-completed.md
      - docs/specs/task-card-standard.md
      - src/components/project/ProjectMapPane.tsx
      - src/lib/project/plan-patch.ts
      - src/lib/project/plan-stub-sync.ts
      - src/lib/project/project-plan.ts
      - tests/integration/contract-sequence.test.ts
      - tests/integration/project-plan-get.test.ts
      - tests/ui/project-map-pane.test.tsx
      - tests/unit/plan-patch.test.ts
      - tests/unit/project-plan.test.ts
  verification:
    commands: []
    manual_confirmation:
      reason_required: true
      capture_evidence: [actor, confirmed_at, reason]
design:
  approach: >-
    依据现行源码、定向测试与 completed archive 校正 §1 状态声明；分别描述 ProjectPlan /
    ContractStub 类型与确定性校验、ProjectPlan 文件读写、PlanPatch 纯函数、合同终态向 stub
    状态同步及重分解请求原语、ProjectMapPane 展示面。只陈述源码和测试实际支持的部分。
    plan read/write 的存在不单独证明完整 restart / resume 顺序交付恢复。
  touches:
    - { path: docs/specs/project-decomposition.md, change: modify, why: "纠正 §1 过时状态并补充已交付 primitives 与尚未证明的端到端边界", symbols: [] }
  interfaces: []
  test_plan: []
governance:
  spec_refs:
    - docs/specs/project-decomposition.md
    - docs/specs/development-tasks-completed.md
    - docs/specs/task-card-standard.md
  depends_on: []
  code_facts:
    - { ref: "src/lib/project/project-plan.ts::ProjectPlan", note: "TASK-L.7 已交付 ProjectPlan / ContractStub 模型；同文件 validateProjectPlan 提供确定性校验。" }
    - { ref: "daemon/project/plan-store.ts::readPlan", note: "plan store 已提供读取与 writePlan 写入；该持久化原语不证明完整 sequential restart / resume journey。" }
    - { ref: "src/lib/project/plan-patch.ts::applyPlanPatch", note: "TASK-L.8 已交付 PlanPatch 确定性合并函数。" }
    - { ref: "daemon/project/contract-sequence.ts::applyContractStubTerminal", note: "TASK-L.9 已交付合同终态回填 stub 状态的 Daemon 原语；不单独证明 predecessor merge 到下一 Part 的生产闭环。" }
    - { ref: "src/components/project/ProjectMapPane.tsx::ProjectMapPane", note: "TASK-L.10 已交付 ProjectMapPane 呈现组件；组件存在不证明完整 Part 2 handoff。" }
  non_goals:
    - "唯一 writable_path 为 docs/specs/project-decomposition.md；不修改源码、测试、任务归档、矩阵或其他规格。"
    - "不重开 TASK-L.7、TASK-L.8、TASK-L.9、TASK-L.10，不改写其 completed 历史记录。"
    - "不宣称完整生产级 sequential multi-Part delivery、durable restart / resume progression、predecessor Part merge → next-Part progression 或 Part 2 handoff 已被证明。"
    - "不修改 ProjectPlan / ContractStub schema、算法、Daemon 接线、UI、API、测试、CI 或 ADR。"
    - "本次登记不授权未来文档修改、代码 / 测试实现、分支、提交、PR、审批、合并、产品验收或发布。"
    - "不注册或实施 W1–W9。"
  fail:
    - "保留「全库无 ProjectPlan 相关代码」作为当前事实，或否认已有 ProjectPlan / PlanPatch / sequence / map primitives。"
    - "把持久化读写表述为已证明完整的生产 restart / resume 顺序旅程。"
    - "将 TASK-L.7～L.10 历史完成状态改回 NEW_TASK / IN_PROGRESS 或删改交付记录。"
    - "将 ProjectMapPane 或合同序列原语描述为已证明 Part 2 handoff / full sequential delivery 完成。"
    - "修改 docs/specs/project-decomposition.md 以外的路径。"
  adr_revisions: []
  defaults:
    - "仅陈述当前源码、测试与 completed archive 可直接支持的实现事实；证据以外的生产闭环状态标记为未证明。"
    - "ProjectPlan 持久化读写与完整跨重启顺序交付恢复是不同验收命题。"
  open_questions: []
  estimate: M
  invariants:
    auth: unchanged
    demo_origin: unchanged
    illumination: unchanged
    gateway_write_scope: unchanged
```

- **授权边界**：登记不授权修改 project-decomposition.md；不授权更改 L.7～L.10 实现、测试、状态或 ADR。

---

**本节共同边界**：三张卡彼此独立，governance.depends_on 均为空；状态均为 NEW_TASK。登记只建立行政任务记录，不授权未来文档工作、实现、产品验收或发布；W1–W9 不在本次登记为可执行实现任务。
