# 星枢 · 03 交付设计说明

## 1. 页面目标

让供应商在提交前看清能导入多少条、哪些行会跳过，提交后能从失败原因直接找到处理办法。建议将直连单条与批量合并为“粘贴凭据”，以去重后的有效条数分流。两者目前只支持 Refresh Token，服务端批量处理也逐项调用直连逻辑。

## 2. 结构（自上而下）

1. 共享评审栏、侧栏和顶栏。选中“运营 / 交付”，页头显示 Antigravity、16:42 更新时间及“常见问题”。
2. 左侧 280px 面板放三个带使用场景的选项。右侧依次展示对应的输入、预检或授权步骤、可选设置。
3. 粘贴区右边列五种格式，底部可选文件或清空。下方预览保留输入行号、名称、脱敏凭据和判定。单条时另显备注名。
4. 底栏左侧显示代理、账号并发和自动启用摘要，点“修改”展开。右侧按钮显示本次提交条数。授权模式的主操作留在当前步骤内。
5. 提交后工作区切换为本次任务结果。授权完成时保留步骤摘要。列表在面板内滚动。

## 3. 关键交互与状态

双击 `preview/uploader.html` 即可查看，默认 `#light/admin/paste`。按 D 切换主题。评审栏选择的是固定示例，直接操作页面可体验状态之间的转换。请只用虚构数据。

| 状态 ID | 评审重点 |
| --- | --- |
| `empty` | 空输入禁用导入。可填入示例、粘贴、拖放或多选文件 |
| `paste` | 132 行中有效 128、重复 3、无效 1。第 3 行与第 1 行相同，第 5 行缺凭据。四个页签筛选，“定位首个问题行”选中源文本 |
| `settings` | 展开设置时缩短预览，保留表头、计数和提交按钮。更改选项立即更新摘要 |
| `running` | 已处理 64 / 128，成功 59、失败 5。优先显示正在处理的 4 条，禁止重复提交 |
| `results` | 121 条成功，5 条代理连接超时、2 条凭据失效。按原因筛选或查看解决办法。重试回填全部 7 条，修改后再提交 |
| `oauth` | 生成链接前可修改设置，未生成时取消只退出本地流程 |
| `callback` | 复制或打开授权链接，登录后填回调链接或授权码。粘贴后第二步折叠，可回看链接，空值不能提交 |
| `oauth-done` | 三步收为摘要，显示入库结果，可继续授权或查看账号池 |
| `device` | 左栏点击设备码授权先显示“获取设备码”。评审状态直接进入第二步，支持复制、打开验证页、立即检查一次和取消等待 |
| `device-done` | 停止检查，隐藏设备码，展示单条结果 |
| `expired` | 标记第二步失败，停用旧码和轮询，提供重新获取入口 |

**判定与恢复。** 空白行跳过，文本保留原行号，JSON 数组按元素顺序编号。相同凭据保留首次出现项。有效只表示通过本地预检，不能保证上游接受。清空输入、清空结果、取消进行中的授权都需确认。结果清空后设计稿保留失败项，已入库账号不受影响。切换方式前若有进行中的授权，先确认取消。

**画布和实测。** 左栏定宽，右栏伸展。宽屏下粘贴框、授权表单和设置表单限宽 960px，表格铺满，任务行限制名称及原因列宽，避免操作与原因相距过远。小窗口底栏吸附，展开设置时滚到设置区。用项目 Playwright 和无头 Edge 从本地文件检查了 1280、1440、1920、2560 自适应四档，窗口高 940px。11 状态 × 2 主题 × 4 档共 88 组，未发现页面横向溢出。1440 宽整页截图 12 张均已逐张查看。另在独立预览测试五种文本格式、多文件、拖放、筛选与定位、设置摘要、模拟导入、解决办法、回填、取消及两种授权。

**演示边界。** 示例导入约 2.5 秒后切到结果，评审栏的“导入中”停在一半。登录、验证、计时、耗时和结果均为模拟，设备码时间定格在 08:24。没有请求上游、轮询或写入账号。设计稿将示例输入转成脱敏行，重新编辑或追加时无法可靠区分首尾相同的不同原文。跨页链接依赖同目录的 `accounts.html` 与 `faq.html`，本页解决办法可独立查看。

## 4. 用到的共享组件

- 共享 `shell.html`、`SP.review`、`SP.icon`、`.sp-grid-side`、页头、面板、按钮和文字链接。
- `.sp-paste`、`.sp-parse`、`.sp-seg`、紧凑数据表、语义标签、表单栅格、数字输入与复选框。
- `.sp-steps`、`.sp-step-body`、`.sp-copy` 及大号设备码、提醒条、对话框和消息提示。
- `.sp-results`、`.sp-result`、`.sp-bar`、筛选栏。颜色、图标、圆角和浮层阴影沿用共享变量。

## 5. 本页组合与共享组件

`sp-choice-cards / sp-choice-card`、`sp-settings-dock`、`sp-results--actions`、`sp-viewport--sticky` 分别承载方式选择、设置摘要与表单、结果操作、吸附。和 07 共用 `SP.parseHead`，按有效凭据条数分流。格式帮助、授权和工作区尺寸留在本页。 见[共享层第 9 节](../shared/README.md)。

## 6. 与现有实现的差异

对照 `apps/admin/src/views/uploader/index.vue`、`apps/admin/src/api/uploader.ts` 与 `apps/server/src/upstream/upstream.service.ts`。管理员和供应商使用相同的四种模式和表单。后端按会话切换账号路径及代理选项来源，数据权限仍由后端决定。评审栏可切换管理员、总代理及子供应商壳层。

| 现有模式、字段或操作 | 新位置与变化 |
| --- | --- |
| `direct`、`directToken`、提交上号 | 粘贴凭据中有效 1 条时显示备注名，按钮为“导入 1 条” |
| `batch`、`batchText`、开始批量导入 | 同一粘贴区内有效多条时按批量提交。移除重复的模式页签 |
| `PROVIDER`、`directMethod`、`batchMethod` | 固定 Antigravity 和 `refresh_token`，页头及左栏说明替代两个单选项下拉框 |
| 文件选择、`parsedBatchItems`、`batchPrecheck` | 保留多选追加，新增拖放。计数变成筛选页签，预览保留重复来源和无效原因 |
| 行级 `name / token / proxy / rawLine` | 前两项在预览显示，代理仅在提交数据中覆盖默认值。原始记录和源行映射用于回填，禁止在结果区展示明文 |
| `name` | 单条在预览下方，授权在设置中。批量在设置中称“备注名前缀”，沿用未命名行追加序号的逻辑 |
| `concurrency` | 设置中的账号并发数，最小 1，留空默认。批量工作线程上限由服务端控制，当前为 4 |
| `proxy` | 设置中的独立代理地址，隐藏输入，摘要只标明代理类型 |
| `proxy_pool_id`、`proxyPoolOptions` | 设置中的代理池 ID，可搜索、清空、输入自定义值。HTML 用候选列表示意 |
| `activate` | 设置中的“导入成功后自动启用账号”，默认勾选 |
| `oauth`、`oauthFlow`、`oauthAuthorizeUrl`、`oauthCode` | 生成链接 → 复制或打开并登录 → 回填和提交。标题栏保留取消当前授权 |
| `device`、`deviceFlow`、`deviceStatusText`、`devicePollTimer` | 获取 → 验证 → 完成。保留设备码复制、验证链接、每 5 秒检查、立即检查一次和取消等待，新增到期状态 |
| `submitting`、`resultAlert`、`batchResults` | 处理中和本次任务结果替代普通表格。保留序号映射、名称、成败、账号 ID、错误信息。整次请求失败用提醒条反馈 |
| `refillFailedBatchItems`、`clearResult` | “重试失败项”先回填再复核。“清空”只清本次结果并保留失败输入，另有“继续导入” |
| 常见问题、`loadOptions` | 页头文字链接和更新时间。新增行内解决办法及“去账号池查看” |

## 7. 数据与接口

**现有接口与前端派生数据**

| 区块 | 来源与约定 |
| --- | --- |
| 代理与设置 | `GET /options` 的 `proxies`、`defaults.proxy_pool_id`、`defaults.concurrency`。选项可为字符串或对象，ID 兼容 `id / proxy_pool_id / code / value`，显示名取 `name / label`。更新时间取最近成功读取时间 |
| 解析预览 | 本地解析 JSON 数组、NDJSON、名称加竖线或四个连字符、纯 Token。令牌兼容 `refresh_token / refreshToken / token / setup_token`，名称兼容 `name / email / account`，代理兼容 `proxy / proxy_url`。现有解析会过滤缺 Token 的数组项，部分错误行回退成纯文本。适配时须保留无效项及原因 |
| 有效 0 / 1 条 | 0 条禁用，1 条调用 `onboardDirect`，即 `POST /onboard/direct`。平铺基础字段与 `method / token`。显式备注优先，其次行名，行代理优先于通用独立代理。将返回的账号或异常转换为单条结果 |
| 有效多条 | `onboardBatch` 调用 `POST /onboard/batch`，提交 `provider / method / base / items[]`。基础字段为 `provider / name / concurrency / proxy / proxy_pool_id / activate`，行字段为 `name / token / proxy`。保留原有两条接口，合并入口无需新接口 |
| 汇总与回填 | 读取 `total / succeeded / failed / results[]`。用 `index - 1` 关联本次提交时冻结的去重数组，再映射原始行号。展示 `name / ok / account.id / error`，失败按原顺序回填，保留行代理。不能用排序后的列表位置索引 |
| OAuth | `oauthBegin(base)` 返回 `flow_id / id` 及 `authorize_url / auth_url / url`。提交 `oauthComplete(id, {...base, code})`，取消 `oauthCancel(id)`。成功显示账号名、邮箱或 ID |
| 设备码 | `deviceBegin(base)` 取流程 ID、`user_code`、`verification_uri_complete` 或 `verification_uri`。`devicePoll(id, base)` 返回完成状态或 `account` 时停止，取消走 `deviceCancel(id)` |
| 解决办法 | 复用 `apps/admin/src/views/faq/data.ts` 中网络与代理、凭据与导入两类。未知原因只显示脱敏错误，避免误导 |

**需后端支持**

- 当前批量方法等待所有工作线程结束才返回。逐项实时进度需要可查询的任务 ID 与进度快照，或服务端推送已处理数和各项状态。未支持前仅展示“处理中”和最终结果。
- 逐条耗时需服务端返回每项耗时，例如 `duration_ms`。稳定的错误分类建议补充 `error_code`，缺失时仅对能明确匹配的错误提供指引。
- 设备接口透传上游数据，当前页面没有确认到期字段。若已有有效期和明确过期状态即可复用，否则需补齐。没有可靠有效期时隐藏倒计时。

## 8. 适配注意

- Vue 3 用 `ElInput`、`ElUpload` 的本地读取、`ElTable`、`ElSteps`、`ElForm`、`ElInputNumber`、`ElSelect`、`ElCheckbox` 和 `ElMessageBox`。代理池保留 `filterable / clearable / allow-create`。表格名称和错误列单行截断并启用 `show-overflow-tooltip`，列表使用同等的 `ElTooltip`。
- `onMounted` 和 `onActivated` 更新选项与时间，保护输入和用户修改。离开、取消、过期和完成后暂停或停止轮询，切回时按当前流程恢复。手动与自动检查互斥，忽略旧流程迟到的响应。
- 真实实现按完整凭据去重，原始数据仅在当前流程内存中使用，展示、提示和回填预览均脱敏。不得从脱敏字符串还原提交数据。失败重试保留结构化行，避免现有 JSON 转文本时丢失代理。成功或退出后释放敏感数据。
- 真实跳转使用受信任的授权地址与 `noopener noreferrer`。通过项目请求客户端发送 API 请求，保留 `X-Account-Uploader-Request: 1` 和穿透校验。错误、日志与审计使用 `redactSensitiveText` 或 `formatSafeText`，禁止把凭据、回调或代理地址写入评审 hash、日志和提示。

## 9. 待确认问题

1. 设计已定为按去重后有效数分流，多行或重试仅剩 1 条时也走直连。沿用两套返回结构并在前端统一展示。
2. 格式损坏、缺少凭据或仅填邮箱的行是否统一标无效？本稿跳过并保留原因，其他有效行仍可提交。
3. 首版是否补充任务进度、逐项耗时和稳定错误码？若暂缓，建议保留最终汇总及能够明确匹配的 FAQ。
4. 上游能否提供可信的设备码到期时间和过期标志？本稿用示例倒计时和每 5 秒一次的检查频率。
