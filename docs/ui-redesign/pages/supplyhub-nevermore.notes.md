# 账号供应 · Nevermore 设计说明

## 1. 页面目标

平台管理员打开页面后，先看还能接收多少账号，再按状态或标识核对收益。随后可按需批量导入、自助登录、提取 RT 或提交手动交付单。只有启用 Supply Hub 且当前用户为平台管理员时才显示此入口。

这是独立 HTML 评审稿。仅使用虚构示例，请勿输入实际凭据。刷新、重连、授权、提交、停止、复制 RT 均演示本地反馈。交付单 ID 与授权链接的共享复制按钮只处理示例内容。没有访问真实服务或修改 Vue 实现。

## 2. 结构（自上而下）

1. 顶部评审工具条切换主题、状态和画布。角色固定为平台管理员。壳层展开 Supply Hub，选中账号供应，面包屑为「管理 / Supply Hub / 账号供应」。
2. 页面标题旁标注 Nevermore。连接胶囊与顶栏使用同一示例账号 ops@example.com，右侧显示更新时间和刷新。断连时下方增加重连提醒。
3. 五个页签共用页头。概览放三格指标、筛选、列表和分页。批量导入放配置、并排的粘贴区与预览、两步操作和任务列表。自助登录左侧填表、右侧授权。RT 提取和手动交付单各自在操作区下方放历史列表。
4. 任务明细从右侧展开，宽 560px。停止和放弃使用 420px 危险确认框。

## 3. 关键交互与状态

[自包含预览](../preview/supplyhub-nevermore.html) 可以直接双击。按 D 切换深浅。地址片段采用 `#主题/admin/状态/画布`，1440 省略画布段。工具条切换评审场景，页内切换页签可保留当前演示进度。

| 场景入口 | 评审重点 |
| --- | --- |
| [概览](../preview/supplyhub-nevermore.html#light/admin/default) · [深色](../preview/supplyhub-nevermore.html#dark/admin/default) | 示例时间为北京时间 2026-12-18 16:42。可用 248，总数 352，近 24 小时活跃 296，占 84.09%。默认列表只查 Antigravity 328 个，另有 Claude Code 24 个。类型、状态和查询条件只影响列表。 |
| [批量预检](../preview/supplyhub-nevermore.html#light/admin/precheck) | 48 行里有效 46、重复 1、缺少 RT 1。预览可切换分类。选择或拖入文件可追加，粘贴支持 JSON 数组、每行 `email\|refresh_token` 或 `email\|refresh_token\|proxy_url`。凭据和代理用圆点遮盖。修改数据或配置后须重新预检。 |
| [任务明细](../preview/supplyhub-nevermore.html#light/admin/drawer) | NM-1218-042 成功 32、失败 2、未完成 16，列表仍按成功数显示 32 / 50。抽屉 50 行可滚动，第 3、8 行可悬停查看脱敏原因。仅等待中和执行中的任务能从行末菜单停止。 |
| [自助登录第 2 步](../preview/supplyhub-nevermore.html#light/admin/login) | 创建后锁定左侧设置。复制 ID 或链接，点打开模拟授权，也可直接进入回调。提交后刷新状态。各步均可确认放弃，尚无 ID 时只清空草稿。 |
| [提取成功](../preview/supplyhub-nevermore.html#light/admin/rt) | 成功提示邮箱，最新记录置顶。继续提取可从获取链接重新演示。历史只显示邮箱与复制操作，示例不写入 RT 到剪贴板。 |
| [交付单校验失败](../preview/supplyhub-nevermore.html#light/admin/validation) | 空白账号标识阻止提交，错误显示在字段下方。补全后提交，示例列表新增一行并清空表单。 |
| [未连接](../preview/supplyhub-nevermore.html#light/admin/offline) | 顶栏显示部分离线，页头显示 16:35 的快照。可切换页签、筛选、查看明细，禁用预检、提交、停止、创建与放弃会话、获取授权和提取等操作。重连恢复概览。 |
| [加载中](../preview/supplyhub-nevermore.html#light/admin/loading) | 保留壳层、标题、筛选和表头，指标、列表和页脚使用骨架。 |

宽度处理：表格和指标随内容区展开。自助登录左栏 412px，右栏弹性，组合最大 1300px。批量配置和 RT 流程最大 960px，粘贴与预览组合最大 1520px，手动表单含分组标题最大 1040px。解析区高度调整到 191px，让前五行完整显示。

验收使用仓库内 Node Playwright 和本机 Chromium，从 file:// 加载源稿。1280、1440、1920、2560 自适应 × 浅深两套 × 8 状态共 64 组，抽屉动画结束后测量。页面横向滚动为 0，未发现表头、按钮、步骤名或表单越界，未见脚本错误。1440 整页截图 9 张均已逐张查看，另看了 1280 预检、1920 登录与自适应 2560 交付表单。打包版复测查询、分页、排序、预检失效、示例提交、抽屉与停止确认、自助登录与放弃、RT、交付校验、断连禁用与重连，未发出网络请求。未做真实接口、账号授权或线上验收。

## 4. 用到的共享组件

- 壳层沿用 shared/shell.html、SP.review、SP.shell、sp-page-head、sp-pill、sp-tabs、sp-panel、sp-metrics。
- 数据展示使用 sp-filterbar、sp-search、sp-select、sp-table、sp-th-sort、sp-cell-trunc、sp-tag、sp-pagination、sp-row-actions、sp-menu、sp-bar。
- 操作区复用交付页同款 sp-paste、sp-parse、sp-seg、sp-steps、sp-copy、sp-disclosure、sp-field、sp-number、sp-check。任务汇总复用 sp-results，逐行明细内嵌共享表格以对齐四列。
- 反馈使用 sp-overlay、sp-drawer、sp-confirm、sp-alert、sp-empty、sp-skel、SP.toast。图标全部使用 SP.icon 或共享雪碧图。

## 5. 本页组合与共享组件

复用 `sp-tabs--panel`、`SP.hubConnection`、`SP.parseHead`、`sp-field-pair`、`sp-secret`。连接按钮可展开顶栏详情。空输入隐藏解析表，清空已有内容要确认，提交成功后的自动清理不重复确认。投放目标、并排预览、登录、任务和交付分组仍在本页。 见[共享层第 9 节](../shared/README.md)。

## 6. 与现有实现的差异及功能去向

对照 apps/admin/src/views/supplyhub/nevermore.vue。保留四个旧页签的业务入口，将「自助登录 & RT 提取」拆开。去掉页首并排的两个刷新大按钮、英文状态输入框和追加在下方的游离明细表。

| 现有位置及字段、操作 | 新位置与变化 |
| --- | --- |
| 全局刷新全部数据、刷新批次与模板 | 页头刷新全部。三个涉及投放目标的表单均在批次和模板旁提供刷新图标。 |
| 容量大屏与账号 · 可用容量、账号总数、近 24h 活跃账号 | 概览中号指标条，增加派生活跃占比与示例类型拆分。 |
| 搜索邮箱 / 账号 ID、清空、状态过滤、查询、默认类型 | 搜索框、六项中文状态下拉、查询与回车，新增类型切换，保留 Antigravity 默认值。 |
| 账号标识、类型、状态、本次 / 累计收益、分页 | 等宽标识、产品名、中文标签、两列右对齐金额。保留总数、上页下页、页码及每页 20 / 50 / 100 条。演示可排序。 |
| 批量导入任务 · 供应批次、客户端模板、并发数 | 顶部常用设置，并发默认 3，最小 1。 |
| 代理模式、代理国家、任务来源名、失败时自动清理 | 更多设置折叠摘要。可选供应商自带代理、平台代理、不指定（按国家），默认自带、US、自动命名、清理开启。 |
| 账号列表、已解析数、预检、可导入数、提交批量任务 | 粘贴区和分类预览，预检后才可提交。提交后清空输入、更新列表。 |
| 任务 ID、来源名称、状态、成功数 / 总数、查看明细、停止 | ID 等宽，数字旁加进度条。查看明细为行主操作，停止移入菜单，确认框注明任务、数量和后果。 |
| 行号、账号、状态、错误信息 | 带任务 ID、来源与完成情况的右侧抽屉。错误截断，悬停可查全文。 |
| 自助登录 · 批次、模板、账号标识、代理模式、自定义代理 URL、可选 Antigravity RT 直传 | 独立页签左栏。默认平台代理，可选自定义代理。代理与 RT 均遮盖。 |
| 创建会话、交付单 ID、授权链接、打开与复制、粘贴/提交回调、刷新状态、放弃会话 | 左侧创建，右侧四步。新增 ID 复制和放弃确认。 |
| Google RT 提取器 · 获取并打开链接、粘贴回调、换取 RT、显示成功邮箱、历史邮箱、复制 RT | 独立三步页签，历史表格在流程下方。没有明文 RT 列。 |
| 手动交付单 · 批次、模板、账号标识、登录密码、辅助邮箱、2FA 密钥、Session Key、代理材料、补充说明 | 投放目标、账号凭据、补充信息三组。账号标识必填，密码、2FA、Session Key、代理材料默认遮盖，可切换。 |
| 提交交付单，列表 ID、账号标识、状态 | 表单末尾单一主按钮，下方保留三列，状态取交付单 state。 |

## 7. 数据与接口

以 apps/admin/src/api/uploader.ts 的 supplyHubApi 为准，并核对 layouts/basic.vue 及服务端 supplyhub.controller.ts、supplyhub.service.ts。以下均为适配说明。

| 区块 | 现有接口与字段 |
| --- | --- |
| 连接 | basic.vue 按 VITE_ENABLE_SUPPLYHUB 与 admin 角色确定可见性。getStatus(verify) 取 connected、username、error，单独重连调用 reconnect()。顶栏全部重连还会刷新上游网关。 |
| 投放选项 | getNevermoreOptions(refresh) 返回 batches[].id/display_name、templates[].template_key/name/revision。无选择时取首项。强制刷新传 true，提交 batch_id 和 client_template 的 template_key、revision，旧逻辑缺版本取 0。 |
| 指标 | getNevermoreDashboard() 取 capacity.available，回退 dashboard.available。总数取 capacity.total，现有回退为账号查询 total，筛选后需避免误当全局总数。活跃数取 metrics.active_accounts。总数为正且口径相同时才算占比。observedAt 可用于仪表更新时间。 |
| 账号 | listNevermoreAccounts 传 client_type、q、status、limit、offset。offset 为 (page − 1) × limit。取 items、total、account_identifier、client_type、status、amounts.current/total。金额可能补查失败，空值显示「—」，保留真实零。 |
| 预检与创建 | precheckBatchJob 传 accounts_text 和固定 antigravity，页面读取 valid_count。createBatchJob 另带批次、模板、proxy_mode、proxy_country、concurrency、source_name、clean_on_failure。原逻辑提交 accounts_text，不能仅凭前端统计推断服务端已跳过问题行。 |
| 任务 | listBatchJobs 取前 15 条，使用 id、source_name、status、succeeded、total。getBatchJobRows(id) 兼容 items 或 rows，读取 row_index、account_identifier、status、error。完整行集可统计失败数。stopBatchJob(id) 返回后须重新查询，发出信号不代表已停止。 |
| 自助登录 | selfLoginStart 带批次、模板、account_identifier、proxy_mode、可选 proxy_url。直传时加 antigravity_account.email/refresh_token。取 delivery_id 或 id 后调 selfLoginAuthStart，展示 auth_url。selfLoginCallback(id,{callback})、selfLoginStatus(id)、selfLoginAbandon(id) 分别提交、查询、放弃。 |
| RT | rtExtractorAuthUrl 取 auth_url 或 url。rtExtractorExchange 传 callback_url，取 email，缺失时提示已保存。rtExtractorRecords 兼容数组或 items，使用 email 与仅供复制的 refresh_token。 |
| 手动交付 | createDelivery 传批次、模板、account_identifier，materials 包含 password、recovery_email、two_factor、session_key、proxy_material、supplement。listDeliveries 取前 20 条的 id、account_identifier、state。 |

### 需后端支持

- 当前账号查询未透传排序参数。跨页收益排序需网关与上游支持并明确空值顺序。类型拆分可分别查询每类 total，若要求同一快照的分布则需仪表聚合返回。
- 预检现有页面只确认总数。逐行权威判定、原行号、去重依据和跳过原因需要上游明确返回或补齐。未确认前把本地解析与预检计数分开，二者不一致时暂停提交并提示核对。
- RT 历史由服务直接转发，现有类型无法确认提取时间，本稿省略该列。若要展示，需提供时间字段和时区约定。自助会话的终态字段也需结合真实响应核对。

## 8. 适配注意

- Vue 3 使用 ElTabs、ElForm、ElSelect、ElInputNumber、ElCheckbox、ElInput、ElTable、ElPagination、ElDrawer、ElMessageBox 和 ElSkeleton。保留 onMounted、onActivated 及手动刷新，合并首次重复请求。按块处理 allSettled 失败，保留上次成功时间，勿覆盖输入中的表单。共享布局连接状态，断连时同时拦截按钮和提交函数。
- Nevermore 的 JOB_STATUS_LABEL / JOB_STATUS_TAG 对应 completed 已完成、succeeded 成功（绿色），failed 失败（红色），running 执行中（黄色），pending 等待中、stopped 已停止（中性）。区别于通用请求状态。遇到账号池状态按 DESIGN 3.4 映射，未知值显示「未知状态」。antigravity 和 ccmax_20x 分别显示 Antigravity、Claude Code（20x）。
- 金额统一美元两位小数和等宽数字。ID、账号、来源、邮箱、错误等列设 show-overflow-tooltip，单行省略并仅提供脱敏全文。先经 redactSensitiveText / formatSafeText 处理异常、提示、日志与审计。不得把原始 RT 放入 DOM、提示、URL、持久化缓存或示例数据。生产复制须等待剪贴板写入成功才反馈。
- 生产打开授权链接时校验目标，隔离新窗口。回调和敏感字段用完清空，切换页面恢复遮盖。已有 requestClient 的 /api 请求保留 X-Account-Uploader-Request: 1。模板刷新后复核版本。抽屉按任务 ID 隔离迟到响应。停止与放弃等待回读后更新界面。
- 复现打包命令为 `node docs/ui-redesign/shared/bundle.mjs docs/ui-redesign/pages/supplyhub-nevermore.html`。截图文件在 ../shots/，按 supplyhub-nevermore-场景-主题.png 命名。

## 9. 待确认问题

1. capacity.total 是否涵盖所有类型且与活跃数同口径？本稿假设是，列表默认仍只查 Antigravity。
2. 预检是否以邮箱去重并在创建时跳过问题行？示例按首次有效邮箱保留，原接口的实际处理规则待核对。
3. 是否需要跨页收益排序？本稿对全部示例数据排序，真实接口需扩展后再启用。
4. RT 历史是否有可靠的提取时间字段？未确认前隐藏时间列。
5. 自助登录状态返回中哪个字段表示最终成功？演示采用提交后等待、刷新后成功，正式适配只以服务端状态为准。
