# API Key 渠道（NewAPI）设计说明

[自包含预览](../preview/supplyhub-newapi.html) · [页面源稿](supplyhub-newapi.html) · [浅色](../shots/supplyhub-newapi-default-light.png) · [深色](../shots/supplyhub-newapi-default-dark.png)

## 1. 页面目标

平台管理员先判断哪些渠道可用、最近一次探测是否异常，再按需要检查站点吞吐、处理失败的同步任务或提交资源。仅在 Supply Hub 功能开启且当前用户为平台管理员时展示入口。设计稿使用虚构数据，所有交互均在浏览器内模拟，不发送业务请求。

## 2. 结构（自上而下）

1. 共享壳层展开 Supply Hub，选中「API Key 渠道」。面包屑为「管理 / Supply Hub / API Key 渠道」。顶栏展示全局连接状态、自动刷新、主题和用户。
2. 沿用账号供应页的标题、产品描边标签、说明和连接胶囊。右侧依次显示 Supply Hub 登录身份或未连接、最近更新时间、近 24 小时 / 近 72 小时 / 近 7 天、刷新。连接异常时下方插入红色提醒条。
3. 四格中号指标条显示聚合站点数及实时总吞吐、渠道数及启停分布、资源数及协议与分组数、周期请求数及所选时间窗。示例中 6 个站点合计 1,284 RPM、2.3M TPM，12 个渠道中启用 10 个。近 24 小时的滚动累计与大屏自然日的「今日请求」分开计算。
4. 表格面板顶部的四个页签常驻，计数均为各自列表总数。同步任务有失败项时总数变红，悬停可看失败数。资源页签右侧提供「新增资源」。抽屉与对话框置于共享应用容器末尾。

## 3. 关键交互与状态

- 默认浅色。按 D 切换主题。评审链接使用 `#主题/admin/状态[/画布]`，没有角色选择器。工具条切换会重新载入对应样例，页内切换页签或点刷新则保留本次演示的行内结果。
- 选时间窗更新周期请求数，保留当前页签与任务筛选。实时吞吐和当前存量不随时间窗回溯。时间基准为北京时间 2026-12-18 16:42。
- 渠道开关可直接启用。停用先显示渠道名、数量和对新请求的影响，取消后开关仍为启用。探测弹窗宽 420px，打开时清空模型和端点、关闭流式。可留空使用默认配置。结果留在弹窗并同步到对应行，可修改后重新探测。失败样例清空模型再重试，可看成功反馈。
- 站点测速时只锁定当前行，完成后在延迟列显示毫秒数。工具条的测速中样例定格广州站，点刷新可查看完成状态。其他行可直接体验加载和回填。
- 任务栏以全部、执行中、失败、已完成筛选。只有失败行显示重试。示例中重试后进入等待中，更新各组计数。真实状态以重新读取任务为准。
- 560px 抽屉分基本信息、目标站点、凭据与模型三组，正文独立滚动，底部固定取消和提交。默认 OpenAI 和 `default` 分组。选 Azure OpenAI 才显示版本。多选菜单再次点击可取消选中。模型支持回车、失焦、粘贴中英文逗号或换行列表，去除首尾空白、空项及完全相同的重复项，可单独移除。
- 名称、协议、至少一个目标站点、凭据和至少一个模型必填。校验失败保留表单并定位第一处错误。提交成功清空凭据、关闭抽屉、提示已提交并更新列表和计数。取消、遮罩或 Esc 关闭也清空密码。示例密码仅为圆点，请勿输入真实数据。
- 未连接时保留 16:35 的快照，顶栏为部分离线，页头可重连。禁用启停、探测、测速、重试与新增，允许浏览和筛选。空渠道样例保留可选站点，提供新增资源入口。

| 工具条状态 | 直达预览 | 浅色验收图 |
| --- | --- | --- |
| 渠道 | [default](../preview/supplyhub-newapi.html#light/admin/default) | [查看](../shots/supplyhub-newapi-default-light.png) |
| 探测成功 | [probe-ok](../preview/supplyhub-newapi.html#light/admin/probe-ok) | [查看](../shots/supplyhub-newapi-probe-ok-light.png) |
| 探测失败 | [probe-fail](../preview/supplyhub-newapi.html#light/admin/probe-fail) | [查看](../shots/supplyhub-newapi-probe-fail-light.png) |
| 测速中 | [testing](../preview/supplyhub-newapi.html#light/admin/testing) | [查看](../shots/supplyhub-newapi-testing-light.png) |
| 同步失败 | [tasks](../preview/supplyhub-newapi.html#light/admin/tasks) | [查看](../shots/supplyhub-newapi-tasks-light.png) |
| 资源列表 | [resources](../preview/supplyhub-newapi.html#light/admin/resources) | [查看](../shots/supplyhub-newapi-resources-light.png) |
| 新增 Azure | [azure](../preview/supplyhub-newapi.html#light/admin/azure) | [查看](../shots/supplyhub-newapi-azure-light.png) |
| 校验出错 | [invalid](../preview/supplyhub-newapi.html#light/admin/invalid) | [查看](../shots/supplyhub-newapi-invalid-light.png) |
| 未连接 | [offline](../preview/supplyhub-newapi.html#light/admin/offline) | [查看](../shots/supplyhub-newapi-offline-light.png) |
| 无渠道 | [empty](../preview/supplyhub-newapi.html#light/admin/empty) | [查看](../shots/supplyhub-newapi-empty-light.png) |

**宽度与验收。** 表格占满内容区，名称、地址和错误信息吸收宽度变化，操作列保持 88 或 92px。宽屏不拉伸弹窗及抽屉。1280px 时共享评审工具条自然折行，业务页头仍为一行。用 Node Playwright 与 Chromium 从本地文件打开源稿和预览，分别检查 1280、1440、1920、2560 自适应 × 浅深色 × 10 状态，共 160 组。页面与表格无横向溢出，弹层宽度符合预期，无浏览器脚本报错或远程请求。1440px 整页截图共 11 张，均逐张查看。另实测时间窗、启停与取消、探测重试、测速、任务筛选及重试、协议联动、站点多选、模型粘贴、校验、提交、离线禁用与重连、空状态入口。以上仅覆盖 HTML 样例。

## 4. 用到的共享组件

- `SP.review`、`SP.shell`、`sp-page-head`、`sp-pill`、`sp-dot`、`sp-tag`、`sp-seg`、`sp-metrics`、`SP.fmt`。
- `sp-panel`、`sp-tabs`、`sp-status-tabs`、`sp-table`、`sp-cell-trunc`、`sp-switch`、`sp-link`、`sp-empty`。
- `sp-overlay`、`sp-dialog--sm`、`sp-confirm`、`sp-drawer`、`sp-section`、`sp-form`、`sp-field`、`sp-input`、`sp-check`、`sp-dropdown`、`sp-select`、`sp-menu`、`sp-chip`、`sp-btn`、`sp-alert`、`SP.icon`、`SP.toast`。

## 5. 本页组合与共享组件

共用 `sp-tabs--panel`、`SP.hubConnection`、`sp-tag-input`、`sp-inline-result` 和 `sp-menu--scroll`。重连成功后退出离线场景。协议联动、站点和模型拆分仍由本页处理。 见[共享层第 9 节](../shared/README.md)。

## 6. 与现有实现的差异

对照 `apps/admin/src/views/supplyhub/newapi.vue`。保留四个业务页签及原有表单字段。

| 现有字段或操作 | 新位置与变化 |
| --- | --- |
| 时间窗下拉、刷新大屏 | 移到页头，改为三段选择与「刷新」。补标题、产品标签、连接和更新时间。 |
| 四张统计卡 | 合为中号指标条，辅助行由当前列表计算。 |
| 渠道列表的名称、协议、启停标签、启用 / 停用按钮 | 名称保留，协议转产品名，状态与操作合并为一个带文字的开关。增加停用确认。 |
| 探测、渠道标识与名称、测试模型、测试端点、流式复选框、取消 / 开始探测 | 以行 ID 定位，名称和产品名放弹窗副标题。460px 缩至 420px，原成功消息和自动关闭改为弹窗反馈与最近探测结果列。 |
| 站点名称、地址、实时 RPM / TPM、测速 | 保留名称与地址，吞吐拆成两列右对齐，触发提示改为行内加载与延迟。 |
| 任务 ID、状态、错误信息、重试 | ID 等宽，中文状态标签，错误信息单行带提示。新增带数量的筛选栏，移除非失败行的重试入口。保留重试已触发提示。 |
| 新增 & 已提交资源中的名称、协议 / 分组、更新时间 | 改为「API Key 资源」。协议与分组拆列，时间改相对值，悬停显示北京时间。站点数量按数据可用性显示。 |
| 资源名称、协议类型、渠道分组、Azure API Version、备注 | 从列表上方移入抽屉基本信息组，协议控制版本显隐。 |
| 目标站点 | 放在独立多选组，至少一个。 |
| API Key / Secret、支持模型文本域、提交 API Key 资源 | 凭据使用密码框，模型改为可批量粘贴的标签输入。提交移至抽屉底部，保留成功消息、清空凭据、刷新列表，增加取消。 |

## 7. 数据与接口

依据 `apps/admin/src/api/uploader.ts`、`apps/admin/src/layouts/basic.vue` 和 `apps/server/src/supplyhub/supplyhub.service.ts`。下列方法均属 `supplyHubApi`。静态稿不调用接口。

| 区域 | 数据与动作 |
| --- | --- |
| 连接 | 与布局复用 `getStatus(verify)` 的 `configured / connected / username / error`，重连调用 `reconnect()`，按回读结果恢复操作。 |
| 更新与时间窗 | `getNewApiDashboard(hours)` 传 24 / 72 / 168。使用 `observedAt` 展示快照时间。服务端仅向上游用量查询传 hours。周期请求沿用 `usage.requests ?? overview.requests`，回退值若无相同时间语义，应标明口径或显示不可用。 |
| 列表及指标 | `sites / channels / tasks / resources` 均兼容数组与 `.items`。按当前列表长度计数，按 `enabled` 布尔值统计启停。站点 `rpm / tpm` 求和，资源按 `protocol / channel_group` 分别去重。接口若分页，不能将当前页当全量。 |
| 渠道 | `id / name / protocol / enabled`。切换调用 `enableChannel(id)` 或 `disableChannel(id)`。探测调用 `probeChannel(id, {model, endpoint, stream})`，模型和端点去空白后为空则省略。 |
| 站点 | `id / name / base_url / rpm / tpm`。测速调用 `testSite(id)`。地址显示前去除凭据和敏感参数。 |
| 任务 | `id / status / error`，仅 `failed` 调用 `retryTask(id)`。成功受理后重新加载，不预判最终执行结果。 |
| 资源 | `name / protocol / channel_group / updated_at`。分组缺省用 `default`。目标站点数的可用性见下。 |
| 创建 | `createResource` 提交 `name / protocol / channel_group / note / site_ids / secret / models`。站点显示名称、提交 ID，模型可传字符串数组。仅 Azure 且有值时传 `azure_api_version`。现有 `getNewApiOptions(protocol)` 可取选项，旧页面未调用，设计稿沿用静态协议集合。 |

**协议映射**，用于渠道表、资源表和下拉菜单。未知协议用「其他协议」，空值用「—」。

| 原值 | 展示名 |
| --- | --- |
| `openai` | OpenAI |
| `anthropic` | Anthropic |
| `gemini` | Gemini |
| `azure` | Azure OpenAI |
| `deepseek` | DeepSeek |
| `aws` | Amazon Bedrock |
| `vertex` | Vertex AI |
| `ali` | 阿里云百炼 |
| `volcengine` | 火山引擎 |
| `minimax` | MiniMax |
| `mistral` | Mistral AI |
| `doubao` | 豆包 |
| `custom` | 自定义 |

**任务口径**沿用原有五种标签。「全部」包含未知状态，未知值显示「未知状态」且不可重试。

| 原值 | 中文与颜色 | 筛选 |
| --- | --- | --- |
| `pending` | 等待中，中性 | 执行中 |
| `running` | 执行中，主色 | 执行中 |
| `failed` | 失败，异常色 | 失败 |
| `completed` | 已完成，正常色 | 已完成 |
| `succeeded` | 成功，正常色 | 已完成 |

### 需后端支持

1. 探测和测速目前透传上游响应，前端类型没有约定最终结果字段。若只有触发回执，需要返回最终成败、延迟毫秒值及脱敏原因，或提供任务 ID 和查询方式。只有回执时显示「已触发」，不能以 HTTP 成功或浏览器往返耗时替代上游测量值。
2. 当前稿按渠道或站点 ID 在本次会话内保留最近结果。跨会话展示需列表返回最近结果与测量时间，或另提供历史查询。
3. 创建参数含 `site_ids`，资源列表是否回传尚未确认。稿中演示可用时的数量列，落地优先取列表的站点 ID 数组长度或服务端计数。均无则隐藏整列，若要求常驻再补字段。

## 8. 适配注意

- Vue 保留 `SupplyHubNewApi`、`onMounted` 与 KeepAlive 的 `onActivated`。首次挂载和激活的重复请求应合并，切回刷新当前视图，保留筛选。按请求顺序防止旧时间窗结果覆盖新数据。
- 服务端分项并发读取，失败项可能为 `null`。区分无数据、加载中与获取失败。失败时标注旧时间或不可用，不把失败项当零。启停统计也需区分缺失与明确停用。
- 用 `ElSegmented / ElTabs / ElTable / ElSwitch`，停用在 `before-change` 中调用 `ElMessageBox`。写入前复核连接，按行锁定请求，失败保留原状态。表格长文本及错误列开启 `show-overflow-tooltip`，单行截断。数字右对齐，缩写悬停提供原值。
- 用 `ElDialog / ElDrawer / ElForm / ElSelect multiple / ElInput / ElCheckbox`。模型使用标签输入与粘贴解析。确认框默认焦点放取消，关闭后焦点返回触发控件。错误消息、日志、提示和 tooltip 均先经 `redactSensitiveText` 或 `formatSafeText`。凭据不进缓存、URL 或日志，使用项目请求客户端及既有来源校验。
- 从仓库根目录执行 `node docs/ui-redesign/shared/bundle.mjs docs/ui-redesign/pages/supplyhub-newapi.html` 重新打包。

## 9. 待确认问题

1. 探测、测速是否同步提供最终结果？默认只在本次会话展示，未约定跨会话保留。
2. 资源列表是否提供站点 ID 或数量？当前稿展示有数据的情形，缺失时隐藏列。
3. 等待中归入执行中、成功归入已完成是否符合运营筛选习惯？行标签仍保留原有区别。
4. `aws` 和 `ali` 是否分别特指 Amazon Bedrock 和阿里云百炼？当前按这两个产品名展示。
