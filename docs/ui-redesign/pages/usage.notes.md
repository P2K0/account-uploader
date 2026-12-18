# 星枢 · 05 供给用量

[离线预览](../preview/usage.html) · [源文件](usage.html) · [浅色](../shots/usage-default-light.png) · [深色](../shots/usage-default-dark.png)

## 1. 页面目标

运营人员选定时间和供应商后，可以核对账号就绪情况、请求结果、Token 消耗与两种金额，再沿结算进度查单或向下追溯每一条请求。平台固定为 Antigravity。设计稿使用虚构数据，时间固定在北京时间 2026-12-18 16:42。

## 2. 结构（自上而下）

1. 选中“监控 / 供给用量”。页头左侧用一行说明概括核对范围，右侧依次放更新时间、时间窗、供应商和刷新。下方只在有具体筛选条件时显示可移除标签。
2. 一条中号指标条展示供给账号就绪数、请求数、Token 总用量、缓存命中率、原价金额、结算金额。主数值 22px，辅助行保留分项或计价依据。
3. 结算面板头显示估算标记。三个阶段依次展示金额和占比，下方共用一条按金额分段的堆叠条。列表仅列已经出单的记录，未出单部分仍计入待结算。作废单保留在列表，不计入三段。
4. 请求流水面板左上角给出总条数，右侧说明时区和缓存口径。十列按请求时间、账号、供应商、模型、状态、输入、输出、缓存、耗时、原价排列，底部右对齐分页。

## 3. 关键交互与状态

打开预览后可在评审工具条切换角色、主题、状态和画布。按 D 切换主题。链接格式为 `#light/admin/default`，角色可换为 `agent` 或 `supplier`，深色用 `dark`。切换评审场景会重置演示条件。

| 场景 | 入口与行为 |
| --- | --- |
| [今日](../shots/usage-default-light.png) · `default` | 含实时估算。今日、昨日、近 1 小时、近 6 小时、近 7 天、近 30 天均可直接切换。近 1 / 6 小时也演示有消耗但尚未出单。 |
| [昨日](../shots/usage-history-light.png) · `history` | 已定稿，显示结算中与已打款的单据。定稿表示用量窗口结束，仍可能有金额尚未打款。 |
| [供应商筛选](../shots/usage-vendor-light.png) · `vendor` | 模拟下级供应商页带入澄星工作室。可用 `usage.html?vendor_id=chengxing` 演示。按名称或用户名搜索，选“全部供应商”或“本人及下级”清空，也可以移除标签。子供应商在此场景仍只看自己。 |
| [自定义区间](../shots/usage-custom-light.png) · `custom` | 双月面板预选 12 月 11 日至 17 日。选两次确定起止日，同日可选，未来日期禁用。应用后显示区间标签，取消、Esc 或点击外部均保留原条件。 |
| [流水为空](../shots/usage-empty-light.png) · `empty` | 用近 1 小时无请求演示，保留账号快照。无分母的比率用“—”，零金额保留空轨，结算单空态只占一行。点“查看近 7 天”恢复列表。 |
| [加载中](../shots/usage-loading-light.png) · `loading` | 暂停筛选和刷新，保留标题、指标名和表头，用骨架占位。手动刷新也可短暂看到该状态。 |

按北京时间判断所选区间是否与今天相交。近 7 天、近 30 天包含今天，自定义以所选起止日为准。相交显示警告色“含实时估算”，其余可选历史区间显示正常色“已定稿”。该标记是本稿的时间判断，未核实财务关账。

管理员可选 14 家示例供应商，总代理北辰数据可选本人和三家示例下级，子供应商南风科技无下拉。筛选和更换每页条数回到第一页，每页可选 20、50、100 条。耗时 **超过 5,000 ms** 才用警告色，慢请求的成功状态保持绿色。超时用警告色，失败用异常色，处理中用主色。

**布局与验证。** 内容区随窗口铺满。请求格为完整成功、失败数多留宽度。1280 时缩小控件和单元格内边距，模型前缀写作 AG，悬停可见完整平台和模型。1920 与自适应 2560 显示全称，列宽按比例分配。用本机 Node Playwright 和 Chromium 通过 `file://` 检查 4 种宽度 × 2 种主题 × 3 个角色 × 6 个场景，共 144 组。六格同排，页面及流水表无横向滚动。另检查了 30 天长数字，调整了请求格宽度。源文件和打包预览均试过搜索、清空、选日期、取消、刷新、翻页、切换每页条数、悬停原值和空态恢复。7 张 1440px 整页截图已逐张查看。仅验证 HTML 演示，未连接线上服务。

## 4. 用到的共享组件

- 以 `shared/shell.html` 为壳，使用 `SP.review`、`SP.shell`、`SP.icon`、`SP.fmt`、`SP.tag`、`SP.dropdown`、`SP.toast` 和 `data-sp-tip`。
- 页头、分段选择、搜索框、选择器、菜单、浮层、条件标签、按钮、中号指标条、面板、色块、堆叠条、状态标签、数据表、分页、骨架与空状态均复用共享层。
- 通过 `node docs/ui-redesign/shared/bundle.mjs docs/ui-redesign/pages/usage.html` 内联共享 CSS 和 JS。预览可独立打开，无外部字体或脚本依赖。

## 5. 本页组合与共享组件

双月选区使用 `sp-calendar / SP.dateRange`，供应商下拉使用 `sp-menu--scroll`。供应商搜索、结算阶段、账单和流水列布局留在本页。 见[共享层第 9 节](../shared/README.md)。

## 6. 与现有实现的差异

对照 `apps/admin/src/views/usage/index.vue`、`components/DateRangeShortcutsPicker.vue` 和 `utils/date-range.ts`。

| 现有功能 | 新稿去向与变化 |
| --- | --- |
| 标题、说明、独立筛选卡、查询按钮 | 筛选并入页头，改变条件即查询。查询按钮改为刷新，新增最后更新时间。 |
| 日期快捷项和日期框 | 六个预设保持原顺序，中文改为今日、昨日和“近”系列。日期框收进自定义。通用工具中的本月、上月未加入本页。 |
| 可搜索、可清空的供应商下拉及路由监听 | 保留筛选，新增路由条件标签与角色差异。旧页所有角色都渲染下拉，只使用返回列表，未显式插入本人。 |
| 两排六张统计卡 | 合并为单行六格，保留所有主值、分项和计价说明。账号就绪取 339，包含冷却中的 21 个，大屏即时可用为 318。 |
| 四位小数金额 | 指标、结算阶段、单据和流水统一显示美元两位小数，悬停显示四位。小额请求可能显示 $0.00，核对时查看原值。计算保留源精度。 |
| 三个金额标签、估算标记 | 合并为结算流程与按金额分段的条形图。旧判断只列举今日、1 / 6 / 24 小时，新判断覆盖含今天的多日及自定义窗口。 |
| 有单才渲染的结算表 | 保留单号或周期、状态、金额、创建时间，空列表明确提示。补齐结算中与已作废的中文及语义色。 |
| 流水时间、账号、归属、平台与模型、状态 | 时间缩为 MM-DD HH:mm:ss，平台作小字前缀，模型等宽。超时由红改为警告色，处理中由警告色改为主色。 |
| 合并的 Token 列、耗时、原价 | 输入、输出、缓存读取拆为三个右对齐列，千以上显示 K 并可悬停核对整数。保留毫秒和秒的转换，新增慢请求提示。 |
| 总条数、分页、表格加载和空文本 | 总数跟随面板标题，分页保持原有档位，加载改用骨架，空态提供扩大时间范围的入口。 |

## 7. 数据与接口

字段对照 `apps/admin/src/api/uploader.ts`、用量页的 `kpi` 与金额提取函数，以及 `apps/server/src/upstream/usage.controller.ts` 和 `upstream.service.ts`。前端方法使用相对路径，网关入口带 `/api`。

| 区块 | 来源与口径 |
| --- | --- |
| 筛选与刷新 | `listVendors` 请求 `/vendors`，现取首页 200 条的 `items[].id/name/username`。下级页传 `route.query.vendor_id`。概览及流水共用 `provider=antigravity`、可选 `vendor_id` 和时间参数。预设传 `window`，自定义传 `start_date/end_date`，格式 YYYY-MM-DD。更新时间用概览 `observedAt`。 |
| 账号与请求 | `getUsageOverview` 请求 `/usage/overview`。账号取 `accountSummary.ready/total`，或 `metrics/analytics` 的 `ready_accounts/total_accounts`。账号是当前快照。请求取 `metrics` 或 `analytics` 的 `logical_requests`、`attempts`、`succeeded`、`failed`。总量按现有优先级选取，缺失时才以成功加失败兜底。 |
| Token 与缓存 | 同一指标对象的 `input_tokens/output_tokens/cache_read_tokens/cache_write_tokens`。总量优先 `tokens.total` 或 `total_tokens`，缺失时输入加输出。优先使用 `cache.hit_rate` 或 `cache_hit_rate`，否则以读取量除以输入加读取量。 |
| 原价与结算金额 | `costMetrics.costs[0]` 的 `estimated/estimated_amount/original` 与 `vendor/vendor_amount/settlement/billed`，或指标中的 `estimated_cost_usd/charged_cost_usd`，保留现有兼容字段映射。若只有估算原价，建议把缺失的结算金额标为“—”，避免用原价冒充结算金额。 |
| 结算三段 | `billingSummary` 有 `unsettled_amount` 时用作待结算，此时 `pending_amount` 可兜底结算中。否则待结算取 `pending/pending_amount`。结算中优先 `settling/processing_amount`，已打款取 `paid/paid_amount`。占比由各段除以三段和得出。 |
| 单据 | `settlements` 数组或 `settlements.items`。沿用 `period/settlement_no/id`、`status`、`amount/settlement_amount`、`created_at/settled_at`。状态按共享 `settle` 映射，未知值显示“未知”。 |
| 流水 | `listUsageRequests` 请求 `/usage/requests`，另传 `page/limit`。读取 `total`、`items[]`。时间取 `created_at/timestamp/time`，账号取 `account_name/account_email/account_id`，供应商取 `vendor_name/owner_name/vendor_id`。平台和模型取 `provider/model`，状态按 `REQUEST_STATUS_LABEL` 映射。 |
| 流水数字 | `input_tokens`、`output_tokens`、`cache_read_tokens ?? cache_tokens`、`duration_ms ?? latency_ms`。原价沿用 `getRowOriginalCost`，依序查找行本身及 `billing/cost` 内的估算、原价及账单兼容字段，兼容标量与金额对象。 |

**需后端支持**

- 管理员概览仅聚合 `analytics`、`costMetrics`。需补齐或确认账号就绪与总数、三段金额及单据来源。供应商已有 `accountSummary`、`metrics`、`costMetrics`、`billingSummary`、`settlements`，但后两项只按供应商查询，单据固定第一页 25 条。要实现同一窗口核对，需为结算汇总和单据提供一致的时间与平台范围，且明确单据是否有后续页。不可用第一页求总额。
- 管理员概览和流水都会经过 `normalizeAdminWindow`，今日和昨日目前都落到 `24h`。可以优先验证两端已有的同日起止日期参数能否按北京时间取自然日。若上游不支持，需修正网关映射。供应商预设直接透传。若“已定稿”需证明真实关账，还需权威的关账状态。
- `vendorsPrefix()` 区分管理员和供应商，`canManageVendors()` 对总代理和管理供应商开放管理能力。列表还可返回 `actor` 与 `self_direct`。能否用本人 ID 只取本人直供、如何排除越权 ID 需联调确认。若现有查询不能单独取本人，需支持该范围。页面隐藏选项不能代替服务端鉴权。
- 本稿没有增加模型或状态筛选，也不需要新增图表接口。管理员流水上游 404 会被网关折为空列表，概览分项失败也可能为 null。若需区分不可用与确实为空，网关需传回可区分的结果。

**示例校验。** 今日 697,965 次成功加 10,365 次失败等于 708,330 次请求。输入 906,662,400 加输出 242,248,860 等于 1,148,911,260 Token，读取 573,747,300，命中率 38.76%。原价 $1,842.37，待结算 $663.25、结算中 $386.90、已打款 $331.63，合计 $1,381.78。示例按 75% 生成结算金额，各阶段按原值分摊。流水为独立生成的分页样例，不能据此推断上游费率或复算真实账单。

## 8. 适配注意

- 复用 Vue 3、Element Plus 和原有日期工具。时间窗用 ElSegmented 与 ElDatePicker 的 daterange 模式，供应商用 ElSelect 的 filterable、clearable。大于 200 家时应通过分页或已有的搜索参数取全授权范围。清空时同步移除路由参数，避免 KeepAlive 恢复旧筛选。
- 保留 `onActivated` 刷新路由、选项和数据，避免首次挂载与激活重复查询。快速切换时丢弃过期响应，刷新成功才更新时刻。接口缺失与金额为零应分别展示。请求遵循项目的 `X-Account-Uploader-Request: 1` 约定。
- 金额用原始精度汇总，最后格式化为美元两位，ElTooltip 保留四位核对值。ElTable 数字列右对齐并开启等宽数字。账号、供应商、平台与模型、单号、长时间和错误信息单行截断并启用 `show-overflow-tooltip`，错误须先脱敏。用 ElPagination、ElSkeleton 和共享状态映射，未知枚举不直接展示。
- 结算流可继续用共享堆叠条，也能用 ECharts 横向堆叠柱还原。用量定稿标记与单据打款状态分别渲染。示例中的 75% 不写入产品逻辑。

## 9. 待确认问题

1. 结算归属按用量日期、出单日还是打款日划分？本稿按用量日期归属，含今天即提示估算，历史按日历显示已定稿。
2. 总代理选择本人时是否仅含本人直供？本稿将“本人及下级”和“本人”分开。
3. 供给账号就绪是否包含冷却中的账号？本稿按账号状态计 339 个，保留与大屏即时可用数的区别。
4. 慢请求是否需要按模型分别设阈值？本稿统一采用超过 5 秒。
