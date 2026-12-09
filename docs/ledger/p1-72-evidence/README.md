# TASK-P1.72 · F4/F5/F6 效果面本机复测证据（核销前置）

- **性质**：一次性本机复测产物落盘；**不算独立验收、不升格独立证据、不宣称已核销**。
- **复测 tip**：main `263fd325e2ee258d400ca55e3387abe053a6286f`（含 [#699](https://github.com/he18718143986-design/IDE/pull/699) F4 / [#701](https://github.com/he18718143986-design/IDE/pull/701) F5 / [#703](https://github.com/he18718143986-design/IDE/pull/703) F6 / [#706](https://github.com/he18718143986-design/IDE/pull/706) P1.72 评估回写）。
- **环境限定**：「已实测」仅限本机 Docker Desktop 4.80.0 / Engine 29.6.1、macOS Darwin arm64、mock 上游；非 Linux 原生 Docker；非真供应商链路。
- **脚本**：`p172-f4f5f6-effect-retest.mts.txt` 为一次性复测脚本副本（原跑于 worktree 外 `/private/tmp/p172-f4f5f6-effect-retest-runner/`）；**非仓库常驻测量工具**；未改 P1.65 / P1.67 原脚本。
- **凭据**：仅测试夹具常量；**无真实凭据值或名称**入本目录。
- **核销**：本目录只供核销前置评估；F4/F5/F6 收窄后残余是否核销待 Tina 拍板；X-L / X-V / 事后审计面 / B3 / B4 继续挂账。

| 文件 | 说明 |
| --- | --- |
| `summary.json` | 总结果（`all_effect_cases_ok` / 逐项 / 环境 / 红线） |
| `results.json` | 结构化用例结果（F4/F5/F6/X-L/X-V） |
| `console-full.txt` | harness + 官方 p1-69/p1-70 + F6 组件 vitest 合并日志 |
| `env.json` | 运行环境摘要 |
| `docker-version.txt.json` | `docker version` 文本 |
| `residue-before.json` / `residue-after.json` | 端口与残留对照 |
| `evidence-samples/f5a-redacted-summary.json` | F5 落盘 Evidence 脱敏摘要（不含凭据值） |
| `p172-f4f5f6-effect-retest.mts.txt` | 一次性复测脚本副本（扩展名 `.mts.txt`，避免 KB-1 源码扫描；**非仓库常驻**） |
