# 独立复核记录模板

> 复制本模板填写。由**只读复核方**填写结论；施工方不得代填三态结论。  
> 采信规则见 [`../specs/ai-assisted-development-governance.md`](../specs/ai-assisted-development-governance.md) §3～§4。  
> 三态：`VERIFIED` / `INCONCLUSIVE` / `REJECTED`。  
> **「未验证项」为必填栏**（无未验证项时写「无」）。

~~~~markdown
# 独立复核记录 · [TASK-X.N / PR #N / head SHA 短号]

| 字段 | 内容 |
| :--- | :--- |
| 复核方 | [只读 AI 标识 / 会话；非施工方] |
| 复核对象 | [卡号 / PR / head SHA / 专报路径] |
| 基线 main | [SHA] |
| 复核时间 | [Asia/Hong_Kong 时间] |

## 核对项

| # | 核对项 | 证据出处（路径 / SHA / run·attempt / 行号） | 结论（三态） | 备注 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | [例：DoD (a) 规范六节齐全] | [例：`docs/specs/…` L..] | VERIFIED / INCONCLUSIVE / REJECTED | |
| 2 | [例：CI 结论与实跑/skipped 区分] | [例：run `…` attempt N] | | |
| 3 | [例：未改 readonly] | [例：`git diff --name-only`] | | |

## 总结论

- 总评三态：[VERIFIED / INCONCLUSIVE / REJECTED]
- 一句话：[…]

## 未验证项（必填）

| # | 未验证项 | 原因 | 建议 |
| :---: | :--- | :--- | :--- |
| 1 | [无则整表写「无」] | | |

## 红线确认

- [ ] 未把施工方自报直接标为 VERIFIED
- [ ] 未把 CI 全绿写成产品验收
- [ ] 实跑 / skipped 已区分
- [ ] 本复核方未改动任何施工 writable 文件
~~~~
