# TASK-P1.67 · 接线后 Docker 复测证据（O0a）

- **性质**：一次性本机复测产物原文落盘；**不算独立验收、不升格独立证据**。
- **复测 tip**：main `b93d650e`（含 [#689](https://github.com/he18718143986-design/IDE/pull/689) 接线）。
- **脚本**：`p167-wiring-docker-retest.mts.txt` 为一次性复测脚本副本（原跑于 worktree 外 `/private/tmp/p167-g2-wiring-retest-runner/`）；**非仓库常驻测量工具**；未改 `scripts/manual/p165-g2-ipc-o0a-rerun.mts`。
- **凭据**：仅 mock 常量；无真实凭据值或名称。
- **核销**：本目录只供评估；**不宣称 G2 IPC / 阶段 2 已核销**（待 Tina 拍板后回写）。

| 文件 | 说明 |
| --- | --- |
| `summary.json` | 总结果（`overall_ok` / counts / fail-closed / residue） |
| `samples.json` / `samples.jsonl` | allow/deny 各 N=5 逐次 |
| `console.log` / `progress.log` | 控制台与进度 |
| `env.json` | 运行环境摘要 |
| `docker-version.txt.json` | `docker version` 文本 |
| `docker-run-args.json` | 容器 argv（已 redact mock key） |
| `residue-before.json` / `residue-after.json` | 端口与残留对照 |
| `p167-wiring-docker-retest.mts.txt` | 一次性复测脚本副本（扩展名 `.mts.txt`，避免被知识库 KB-1 当作源码扫描；**非仓库常驻**） |
