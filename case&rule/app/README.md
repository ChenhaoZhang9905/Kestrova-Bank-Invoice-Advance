# Invoice Advance Desk — 前端原型

FRS-IA-HACK-001 v1.4 对应的案件视图界面。纯静态、零依赖、无需构建即可打开。

## 打开方式

直接双击 `app/invoice-advance-desk.html`（单文件，CSS/JS 全部内联，可离线演示）。

## 源文件与构建

| 文件 | 作用 |
|---|---|
| `app/engine.js` | 确定性规则引擎：C01 / T01–T12 / D01–D02 / P01 / S01 / L01、垫款/期限/到期日、风险分与路由 |
| `app/data.js` | 5 个案件的抽取结果（形状对齐 `schemas/extraction_record.schema.json`） |
| `app/ui.js` | 渲染、状态机、审批流、审计轨迹 |
| `app/style.css` | 样式 |
| `app/build.js` | `node build.js` 把上面四个文件内联成 `invoice-advance-desk.html` |

改完源文件后执行 `node app/build.js` 重新生成单文件。

## 已实现的 FRS 要求

**展示（FR-UI-01，10 个区块全齐）**
1 单据分类（类型 + 类型置信度 + UNKNOWN 处理）· 2 校验标记（rule id / severity / 分值 / 证据）· 3 字段抽取（值 / 置信度 / 页码 / 原文证据，低置信度高亮）· 4 逐票合格金额（采用值 / 折 USD / 比率 / 合格额 / 不合格原因）· 5 发货 vs 开票（含每份贡献单据）· 6 垫款结论（未舍入 + 舍入 + binding cap + 期限 + 到期 + 用信后利用率）· 7 风险分与档位（含计分明细）· 8 路由与所需层级（MUST 路由 + SHOULD 矩阵）· 9 客户备注（仅展示）· 10 动作区

**流程**
- 经办人：修正字段（保留原 AI 值）、确认 MAJOR 需备注、提交（三重前置校验）
- L1：批准 / 拒绝 / 退回；退回清空审批并回 NEEDS_REVIEW
- 合规：COMPLIANCE_HOLD 放行 / 拒绝
- 经办人不得审批本人提交的案件（FR-OF-02）
- 全量审计轨迹，append-only
- `results/<application_no>.json` 导出（FR-AU-02 字段）

**确定性**
FX、合计、折减、额度、期限、风险分全部在 `engine.js` 计算，界面不做算术（FR-GR-07）。

## 五个案件的结果

| 案件 | 客户 | 主要标记 | 垫款 USD | 期限 / 到期 | 风险 | 路由 | 状态 |
|---|---|---|---|---|---|---|---|
| CASE-001 | Sunfield Agro | 无 | 35,000 | 60 / 2027-01-17 | 0 LOW | L1 | NEEDS_REVIEW |
| CASE-002 | Northgate Textiles | T06 部分发货 90% | 174,000 | 90 / 2027-02-17 | 10 LOW | L1 | NEEDS_REVIEW |
| CASE-003 | Sunfield Agro | D01 重复融资 + T10 + P01 | 126,400 | 120 / 2027-03-20 | 65 HIGH | L1 | NEEDS_REVIEW |
| CASE-004 | Bluecrest Marine | T10 HIGH 国别 + T11 + T12 + S01 名单 | 58,800 | 90 / 2027-02-17 | 55 HIGH | L1 | COMPLIANCE_HOLD |
| CASE-005 | Pinecrest Electronics | C01 + T03 + T06 + 6 项低置信度 | — | — | 0 LOW | DOCS_REQUESTED | DOCS_REQUESTED |

CASE-001 / CASE-002 与 WE-001 / WE-002 逐项一致；CASE-004 的 58,800 与 WE-003 一致。

## 已知偏离

见根目录 `ASSUMPTIONS.md`，其中 A-01（合格金额含运费）、A-02（T06 按比例折减）、A-03（向下取整到百美元）三处是 FRS 内部矛盾，取 worked example 为准。
