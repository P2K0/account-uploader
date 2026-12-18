# 09 常见问题 · B 仪表台设计说明

[独立预览](../preview/faq.html) · [源文件](faq.html) · [浅色](../shots/faq-default-light.png) · [深色](../shots/faq-default-dark.png)

## 1 页面目标

拿到报错后，用户可以直接粘贴原文，找到对应现象，按编号处理。没有明确关键字时，也可以扫读标题和摘要，或按分类缩小范围。各角色阅读同一份内容。

## 2 结构（自上而下）

1. 共享侧栏选中「帮助 / 常见问题」。页头放标题、说明、示例更新时间和「去交付」链接。
2. 「报错排查」「上号指引」「原因代码与代理规范」三个页签。默认显示报错排查。
3. 排查面板上方是 40px 高的搜索框。下一行左侧按原文顺序排列「全部」和六个分类，右侧是常用词。下方直接列出匹配条目。
4. 上号指引按 01–04 纵向串联，每步保留标题、摘要和要点，依次链接到代理管理、交付、交付、账号池。
5. 参考页依次展示不可上号原因和代理评分规则。原因代码用等宽字体，分值靠右，底部合计满分。

## 3 关键交互与状态

| 评审地址片段 | 预期表现 | 截图 |
| --- | --- | --- |
| `#light/admin/default` | 17 条全部收起，六类各 5、4、3、2、1、2 条 | [浅色](../shots/faq-default-light.png) · [深色](../shots/faq-default-dark.png) |
| `#light/admin/search` | 搜索 `invalid_grant`，OAuth 授权、凭据与导入各 1 条。首条展开，现象和相关词高亮 | [搜索](../shots/faq-search-light.png) |
| `#light/admin/network` | 网络与代理，5 条，全部收起 | [分类](../shots/faq-network-light.png) |
| `#light/admin/empty` | 用拼错的 `invalid_grannt` 展示建议词、联系管理员提示与清除筛选 | [无结果](../shots/faq-empty-light.png) |
| `#light/admin/onboarding` | 4 步顺序阅读 | [上号指引](../shots/faq-onboarding-light.png) |
| `#light/admin/reference` | 5 种原因、4 个评分维度，合计 100 分 | [参考表](../shots/faq-reference-light.png) |

- 搜索沿用现有前后去空白、不区分大小写的连续子串匹配。先按词统计每类数量，再按当前分类显示。搜索内容只用于本地查找，不写回地址。常用词和相关词都能一键填入，再点同词清空，保留分类。
- 有搜索词时自动展开匹配的首条，允许再打开其他条目对照。点击整行或用键盘 Enter、空格切换。匹配到的原文字段就地高亮。仅正文命中时不改标题。切换普通页签、主题和画布保留当前阅读位置对应的展开状态。
- 无结果时按相邻字符对重合度从常用词和条目关键字中推荐 2–3 项。点击建议回到全部分类重新检索，避免卡在零结果分类。「清除筛选」还原默认列表。
- 1280 / 1440 宽时分别直接显示 3 / 5 个常用词，其余放入「更多」。1920 和自适应 2560 显示全部 10 个。宽屏面板铺满，标题列上限 380px，展开正文和步骤内容分别限制在 880px 和 960px。摘要、长链接及步骤可换行。

**验收记录**　通过本机 Node Playwright 和 Chromium 从 `file://` 打开源文件，按 1440 宽截整页，逐张查看了 7 张 PNG。1280、1440、1920、自适应 2560 × 浅深色 × 6 个状态共 48 组，使用共享 `shoot.py` 的溢出检查逻辑，未发现页面横向滚动、越界或脚本报错。另检查全部条目展开后的正文宽度。1440×900 首屏完整显示 13 条标题，1280×720 显示 8 条。源文件和打包预览均通过渲染文案逐字段比对、搜索与分类联动、重复点词、无结果恢复、页签切换、直达参数和主题切换检查。

## 4 用到的共享组件

沿用 `shell.html`、`SP.review`、`SP.icon` 和可切换的管理员、总代理、子供应商壳层。使用 `.sp-page-head`、`.sp-link`、`.sp-tabs`、`.sp-panel`、`.sp-search--lg`、`.sp-status-tabs`、`.sp-chip`、`.sp-dropdown`、`.sp-menu`、`.sp-disclosure`、`.sp-tag`、`.sp-empty`、`.sp-step__index`、`.sp-table` 和 `.mono`。

## 5. 本页组合与共享组件

使用 `sp-keywords / sp-keyword`、`sp-disclosure--row / sp-answer` 和 `sp-guide / sp-guide__step`。本页控制关键字折叠、分类、搜索别名、空态及参考表。 见[共享层第 9 节](../shared/README.md)。

## 6 与现有实现的差异

保留 `apps/admin/src/views/faq/index.vue` 的三个内容区、原文和筛选范围。去掉逐条常开的大卡片、独立匹配总数及单独一排常用词。总数并入「全部」，分类单选改为计数切换栏。新增正文高亮、搜索首条展开、空状态建议、跨页入口和评分合计。上号步骤由四张卡片合并为一条纵向流程。

## 7 数据与接口

唯一业务数据源为 `apps/admin/src/views/faq/data.ts`。原型内嵌全部五组数据的静态快照。适配时直接导入原数组，避免维护两份文案。

| 区域 | 常量及字段 |
| --- | --- |
| 常用词 | `QUICK_SEARCH_TAGS` 全部 10 个，调整展示优先级 |
| 排查 | `TROUBLESHOOTING_GUIDES` 的 `category / title / summary / symptoms / reason / solutions / tip / keywords` 均参与检索。无 `tip` 时不留空段 |
| 上号指引 | `ONBOARDING_STEPS` 的 `step / title / summary / tips`，目的页面由前端指定 |
| 不可上号原因 | `INELIGIBLE_REASONS` 的 `code / meaning / action` |
| 代理评分 | `PROXY_SCORE_RULES` 的 `dimension / maxScore / detail`，合计对 `maxScore` 求和 |

**前端跳转改动**

1. 现有路由为 `UploaderFaq`（`/faq`）。交付结果和账号池错误旁增加「查看解决办法」，通过 `router.push({ name: 'UploaderFaq', query: { q: keyword } })` 传入已知错误码或安全关键字。只传已识别的词，避免把完整错误、邮箱、凭据及回调地址写入历史记录。
2. FAQ 现有 Vue 页未读参数。首次进入和同页参数变化时，通过 `useRoute()` 和立即执行的 `watch` 读取 `route.query.q`，数组取首个字符串，去除首尾空白。检查当前路由名，避免离开后响应其他页面的参数。
3. 新的非空参数到达时，切回报错排查、分类置为全部、回填搜索词，再计算计数与首个展开项。无匹配显示空态。首次无参数或移除原参数时恢复默认。缓存页再次激活时也要处理相同关键字的再次跳转。原型可用 `faq.html?q=invalid_grant` 体验，评审 hash 独立控制主题和预设。

**需后端支持**　无。检索、计数、建议词、跳转和评分汇总均在前端完成，无新增 API。

## 8 适配注意

- 对应 `ElTabs`、可清空的 `ElInput`、计数切换栏、`ElDropdown`、多项可展开的 `ElCollapse`、`ElEmpty`、纵向 `ElSteps` 或有序列表及 `ElTable`。普通页签切换不重建检索区。
- KeepAlive 的 `onActivated` 重新核对路由、计算筛选结果并刷新页面更新时间。稿中「16:42 更新」为统一示例，静态内容无需请求服务器。
- 用文本节点和 `mark` 渲染片段，避免将输入拼接到 HTML 或正则。表格长文本单行省略、设置 `show-overflow-tooltip`，原型以 `title` 提供全文。原因代码和报错关键字按原文展示，不作为系统状态标签。
- 本次仅验收 HTML 原型。使用 `node docs/ui-redesign/shared/bundle.mjs docs/ui-redesign/pages/faq.html` 重建独立预览。跨页链接使用相邻 HTML 文件，单独复制预览时需一起保留目标页才能跳转。

## 9 待确认问题

1. 账号池原型会传入 `429`，现有 17 条指南没有这个词。当前显示无结果，是否补充限流与冷却说明，或由来源页调整入口？
2. `UNSUPPORTED_LOCATION` 同时出现在代理出口地区指南和账号登记地区原因表，二者的处理建议不同。是否补充适用场景，帮助用户区分？
3. 原文中的「自助上号」「账号管理」「认证异常」等与新导航或状态叫法不同。收口后保留原始数据，展示时映射为交付、账号池、需重新授权，旧词仍可查找。
