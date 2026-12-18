# 星枢 · 04 代理管理

[交互预览](../preview/proxies.html) · [页面源文件](proxies.html) · [浅色截图](../shots/proxies-default-light.png) · [深色截图](../shots/proxies-default-dark.png)

## 1 页面目标

运营人员打开代理池即可看到有多少异常节点，筛出受影响的账号绑定，执行单条检测或批量质检。新增节点先预检，再决定是否接受未通过预检的节点。示例时间为北京时间 2026-12-18 16:42。

## 2 结构（自上而下）

1. 共享侧栏选中「运营 / 代理管理」。页头右侧依次显示最近更新时间、刷新和唯一主按钮「导入代理」。
2. 中号指标条展示代理总数 120、正常 104、异常 9、已绑定账号 331。异常值用红色强调。未提供全池延迟分布，省略堆叠条。
3. 表格面板先列全部 120、正常 104、异常 9、已停用 7，再列名称或地址搜索、协议下拉和当前结果数。指标和状态计数按当前身份可见的全池统计，筛选只改变结果数。
4. 勾选列后依次为名称、协议、状态与等级、脱敏地址、来源、绑定账号、延迟、最近检查、创建时间、操作。底部右侧分页，勾选后浮起批量操作条。
5. 右侧 560px 抽屉承载导入流程。单条与批量删除共用 420px 危险确认框。

## 3 关键交互与状态

收口补充　本页还可用 `supplier` 检查子供应商的菜单和连接数。此前的截图尺寸和矩阵保留为首轮记录。

- 在预览顶部切换管理员（majianwei）或供应商（北辰数据，总代理）。前者显示两条连接及 Supply Hub，后者只显示上游连接。两种角色用相同规模的虚构数据演示，供应商样例额外展示上级共享。真实可见范围由上游会话决定。
- 输入名称或地址、回车、清空、切协议或状态都回首页。默认创建时间降序，点击该列反转。其他可排序列依次升序、降序、恢复默认。状态列按状态排序，等级仅展示。可按每页 20、50、100 条翻页。
- 延迟按毫秒值分级，低于 300 用正常色，300 至 800（含边界）用警告色，超过 800 或明确超时用异常色。缺失、负值和无效值显示「—」。仅按检测结果判定状态，延迟颜色不改变等级或状态。最近检查显示相对时间，创建时间显示月日，两者悬停均可看完整北京时间。
- 点击「检测」时该行显示转圈和「检测中」，保留上次结果。完成后刷新状态、等级、延迟、最近检查和统计。若已不符合当前筛选，该行退出列表。勾选仅针对本页，批量质检后保留仍可见的选择。
- 自建节点的「⋯」提供删除。上级共享、系统共享不出现删除，混选时保留质检，隐藏批量删除并说明限制。确认框写明数量、节点、绑定账号数和不可撤销的后果。此为保守的设计决定，详见第 7、9 节。
- 从页头进入导入时默认留空，可点「填入示例」。第一步选协议，粘贴、拖入或多选文件，实时计数。第二步默认显示全部结果，可单看不可用项。第三步默认只导入 18 个可用节点，打开开关后变成 20 个，风险提醒与按钮数量同步显示。返回第一步重新预检会重置开关。
- 空池引导导入，筛选无结果提供「清空筛选」，加载用骨架屏。评审工具条的「单条检测中」定格在第三行，实际演示检测请从默认态点击。预检、检测、导入和删除均为内存模拟，评分与可用性为演示数据，不校验真实代理。切换评审选项重建样本，请勿输入真实凭据。
- 宽度 1280 时收紧单元格内边距，地址省略凭据占位符，仅保留主机和端口。悬停仍显示完整脱敏地址。宽屏让内容铺满，名称和地址等列按比例分配，操作列固定 102px，抽屉维持 560px。

评审链接格式为 `#主题/角色/状态[/画布]`，例如 [供应商异常筛选](../preview/proxies.html#light/vendor/error/1280)。主题用 `light` 或 `dark`，角色用 `admin` 或 `vendor`。

| 状态 | 截图 |
| --- | --- |
| 默认 | [浅色](../shots/proxies-default-light.png) · [深色](../shots/proxies-default-dark.png) |
| error 异常筛选 | [9 个异常节点](../shots/proxies-error-light.png) |
| selected 多选 | [批量操作条](../shots/proxies-selected-light.png) |
| checking 单条检测中 | [行内加载](../shots/proxies-checking-light.png) |
| import-1 粘贴或上传 | [默认协议与粘贴区](../shots/proxies-import-1-light.png) |
| import-2 预检评分 | [18 个可用、2 个不可用](../shots/proxies-import-2-light.png) |
| import-3 确认导入 | [默认跳过未通过项](../shots/proxies-import-3-light.png) |
| delete 删除确认 | [删除 3 个自建节点](../shots/proxies-delete-light.png) |
| empty 空状态 | [引导导入](../shots/proxies-empty-light.png) |
| loading 加载中 | [指标与表格骨架](../shots/proxies-loading-light.png) |

## 4 用到的共享组件

沿用 `shared/shell.html` 和 `SP.review`。使用共享页头、中号指标条、状态切换栏、筛选栏、搜索框、下拉菜单、数据表格、表头排序、复选框、状态标签、行操作、批量操作条和分页。浮层复用抽屉、步骤条、粘贴区、解析预览表格、分段选择、键值对、开关、提醒条和危险确认。反馈使用共享消息、骨架、空状态及图标。

## 5. 本页组合与共享组件

`sp-confirm-summary` 统一确认摘要，`sp-viewport--sticky` 保持批量操作条可见。协议选择、节点列宽、地址、检测时间和预检列表高度为页面局部样式。 见[共享层第 9 节](../shared/README.md)。

## 6 与现有实现的差异

对照 [代理管理 Vue 页面](../../../apps/admin/src/views/proxies/index.vue)。

| 原有功能 | 设计稿去向 | 变化 |
| --- | --- | --- |
| 三张统计卡，正常卡附异常数 | 四格中号指标 | 异常独立，已停用进入状态栏 |
| 状态下拉 | 顶部四项切换栏 | 增加计数，停用统一为「已停用」 |
| 搜索、清空、回车、查询按钮、协议下拉 | 搜索框、四协议下拉、页头刷新 | 输入即筛选，保留回车和清空，合并查询按钮 |
| 排序字段下拉和方向按钮 | 名称、协议、状态、绑定账号、创建时间表头 | 保留五个字段和双向排序，补显示创建日期 |
| 名称、协议、状态及等级 | 名称、协议中性标签、状态标签与等级并排 | 单行展示 |
| 脱敏地址、来源、绑定账号数 | 地址与来源相邻，绑定数右对齐 | 脱敏结果也用于提示 |
| 延迟、最近检查时间 | 语义色延迟、相对时间 | 悬停显示绝对时间 |
| 单条检测、批量质检 | 行内检测、勾选后底部浮条 | 行内反馈，保留批量完成提示 |
| 批量删除与确认 | 浮条最右、危险确认 | 增加单行删除，复用批量接口，限定自建 |
| 总数、页码、每页条数 | 筛选栏右侧与底部分页 | 保留全部分页选项 |
| 导入弹窗、默认协议、文本、多文件 | 页头主按钮及抽屉第一步 | 可追加 .txt、.json、.jsonl，支持拖放、清空 |
| 预检评分、结果五列 | 第二步 | 增加可用性汇总和仅不可用筛选 |
| 强制导入复选框、确认导入、取消 | 第三步开关、动态数量按钮、各步取消 | 先预检后确认，增加风险说明和返回上一步 |
| 挂载与重新激活刷新 | 页头更新时间与手动刷新 | 适配时保留自动刷新 |

## 7 数据与接口

依据 [前端 API](../../../apps/admin/src/api/uploader.ts)、[代理控制器](../../../apps/server/src/upstream/proxies.controller.ts)、[上游服务](../../../apps/server/src/upstream/upstream.service.ts) 和 [供应商协议](../../sub-club-vendor-protocol.md)。下表相对路径以 `/api/proxies` 为起点。网关按会话分别访问上游 `/proxies` 与 `/vendor/proxies`。

| 区块 | 当前字段或调用 |
| --- | --- |
| 列表 | `listProxies` GET，参数 `q/protocol/status/sort/order/page/limit`，状态查 `ready/error/disabled`。协议为 socks5、http、https、socks5h。接口另收 grade，旧页面未提供等级筛选。排序字段为 name、protocol、status、accounts_count、created_at，方向 asc/desc。上游 search 返回 404 时基础列表降级请求不带排序和等级。 |
| 指标与结果 | Vue 尝试读取 `summary.total`、`healthy ?? ready`、`error ?? unhealthy` 和 `bound_accounts`，缺值时退回当前页统计。列表 `total` 用于当前查询结果和分页。更新时间取前端最近成功刷新时刻。 |
| 节点 | 名称按 name、label、id 取值。protocol 大写，等级取 quality_grade 或 grade。地址依次取 masked_address、address、url、endpoint 并再次脱敏。账号数取 bound_accounts 或 accounts_count。延迟取 latency_ms 或 latency。检查时间取 last_checked_at、checked_at，旧页最后回退 updated_at。创建列取 created_at，缺失显示「—」。 |
| 状态与来源 | 按 PROXY_STATUS_LABEL 将 ready/active/healthy/normal 归正常，error/offline/unhealthy 归异常，disabled/inactive/paused 归已停用。source 或 origin 中 local/self 为自建，parent/parent_shared/shared/upstream 为上级共享，system/system_shared 为系统共享。未知值不能按格式化函数的「自建」兜底授权。 |
| 检测、删除 | `checkProxy` POST `/:id/check`，传 quality=true、revision。批检复用单检，原实现最多 5 路并发。删除用 `batchDeleteProxies` POST `/batch-delete`，items 中每项带 id 和 revision，单删传一项。版本缺失沿用 0。网关没有启停接口，未放启停菜单。 |
| 预检 | `inspectProxies` POST `/inspect`，传 text 和 default_protocol，默认 socks5。结果兼容数组、items 或 results。地址取 masked_address/address/url/raw/input 并脱敏，出口取 exit_ip/egress_ip/exit，延迟同主表，评分取 score 或 grade。先取 available、ok、reachable、healthy 中首个布尔值，再回退正常状态集合。 |
| 导入 | `importProxies` POST `/import`，传 text、commit=true、force，默认 force=false。成功数兼容 imported、succeeded、count。实际以服务端回执为准，完成后回首页刷新。 |

### 需后端支持

- 网关 `listProxies` 实际只组装 items、total、page、limit。请按当前会话可见范围透传或计算未分页的汇总，含总数、正常、异常、已停用（建议 `summary.disabled`）和绑定账号数。缺失时用「—」，不能从一页或简单差值推断全池。
- Vue 与网关均无逐行来源授权判断，删除请求转给上游。建议返回逐行删除权限并在实际删除时校验。现有代码无法证明管理员或供应商可以删除共享节点，也未明确绑定中的节点能否删除。
- 导入请求不透传 default_protocol。若上游不能按预检结果复用协议，需支持显式协议或约定提交前规范化方式。还需确认 force=false 对混合批次的行为，若不能仅导入通过项，需提供可准确对应输入的逐项标识或预检批次凭据。

## 8 适配注意

- 用 Vue 3、Element Plus 的 ElTable、ElDropdown、ElPagination、ElDrawer、ElSteps、ElInput、ElUpload、ElSwitch、ElMessageBox 与共享样式还原。使用自定义远程排序、稳定的 id 行键。批量质检区分请求失败与检测结果异常。
- 保留 onMounted 和 onActivated，避免首次重复请求。切回时保留筛选并刷新列表和统计，成功后更新时刻。搜索加防抖并丢弃过期响应。检测或删除失败时保留原行，版本冲突后刷新重试。
- 名称、地址、错误等长文本单行截断并开 show-overflow-tooltip。地址、文件内容、预检结果、错误和审计输出先脱敏，提示不得泄露原始凭据。使用项目的 redactSensitiveText / formatSafeText，沿用请求客户端和来源校验头。预检输入改变后必须重新预检。
- 已用 Playwright 与独立无头 Edge 离线打开源稿和打包预览。1440px 整页截图 11 张已逐张查看。1280、1440、1920、2560 自适应下检查两主题、两角色和十种状态，页面与主表均未横向溢出。未连接真实上游，未做 Vue 或生产验收。

## 9 待确认问题

1. 上游是否按角色和节点归属返回删除权限？暂只允许明确自建的节点删除，混选不允许批量删除。
2. 仍有绑定的节点能否删除？暂提示绑定账号数量及连接风险，不承诺自动解绑或改派。
3. 非 SOCKS5 默认协议如何同步到正式导入，混合批次是否会按 force=false 跳过未通过项？稿中按预检选择和通过项数量演示。
4. 是否沿用 300 / 800 ms 的延迟阈值？暂按此分色，不参与服务端评分。
