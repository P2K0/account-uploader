# 星枢 B 仪表台 · Vue 适配交接

**设计完成，待适配。** 2026-12-18 对照 main 的 `7e56774`。这是下一轮的实施清单，文中「新增」和接口建议都待实现。开工前复核当前 HEAD 和本地修改。适配用 Vue 3、TypeScript、Vben、Element Plus 和现有 ECharts。保留协议、鉴权、计算精度、业务校验和用户数据。

[设计总览](index.html) · [设计规范](DESIGN.md) · [共享层](shared/README.md) · [组件](preview/components.html) · [壳层](preview/shell.html) · [审查记录](REVIEW.md) · [任务分发](adapt-prompts/README.md)

## 1. 全局改造 · A0

以下前端路径相对 `apps/admin/src/`。`bootstrap.ts` 已加载 `./styles/starpivot.css`，直接在此文件更新。以 [starpivot-b.css](shared/starpivot-b.css) 的「变量定义块」为准，迁入 `:root`、`html.dark` 和派生变量三段。不要拷入评审工具条、缩放、固定画布、全局重置、演示 JS 或样例数据。局部布局跟随实际内容容器，浮层的主题变量要在挂到 body 时仍可继承。

### 1.1 变量迁移

先新增目标变量，对在用旧名做短期别名，再逐页换用新变量。拆分项逐处判定用途。A0 负责兼容，等 A1–A10 合入后由 A0 复查引用，删除不再使用的旧选择器和别名，避免切换期间登录和列表失色。

| 旧变量 | 新变量 | 说明 |
| --- | --- | --- |
| `--sp-bg` | `--sp-bg` | #FAFAFA → #F2F3F5，深色 #0A0A0A → #121418 |
| `--sp-sidebar` | `--sp-side` | 白色侧栏，另有 `--sp-side-fg / -muted / -active / -line` |
| `--sp-well` | `--sp-surface-2` | 表头、面板头 |
| `--sp-surface` | `--sp-surface` | |
| `--sp-surface-2` | `--sp-surface-2` | 值变（#F4F4F5 → #F7F8FA） |
| `--sp-surface-elevated` | `--sp-surface` | 浮层不再单独一档，靠 `--sp-shadow-pop` |
| `--sp-surface-muted` | `--sp-track`（条形底轨）/ `--sp-press`（按下） | 按用途拆 |
| `--sp-border-subtle` | `--sp-line` | 半透明 → 实色 |
| `--sp-border-strong` | `--sp-line-strong` | 按钮、输入框描边 |
| `--sp-hover` | `--sp-hover` | 保留，值调整 |
| `--sp-table-row-hover` | `--sp-surface-2` | 仍是不透明色，fixed 列悬停不透底 |
| `--sp-edge` | **废弃** | B 方向没有内高光 |
| `--sp-card-shadow` | **废弃** | 面板只有细线框，无阴影 |
| `--sp-pop-shadow` | `--sp-shadow-pop` | 另增 `--sp-shadow-float`（批量操作条）、`--sp-shadow-drawer` |
| `--sp-t1` / `--sp-t2` / `--sp-t3` | `--sp-fg` / `--sp-fg-2` / `--sp-muted` | |
| `--sp-t4` | `--sp-placeholder`（占位）/ `--sp-disabled-fg`（禁用） | 按用途拆 |
| `--sp-accent` | `--sp-accent` | sky #0284C7 → 蓝 #2D5BE3（深色 #7393F7） |
| `--sp-accent-contrast` | `--sp-on-accent` | |
| `--sp-green` / `--sp-yellow` / `--sp-red` | `--sp-ok` / `--sp-warn` / `--sp-bad` | 色块、条形用原色，小字号文字用 `--sp-ok-text / -warn-text / -bad-text` |
| `--sp-indigo` | **废弃** → 层级标签用 `.sp-tag--outline`，数据系列用 `--sp-m3` | A10 移除旧引用 |
| `--sp-cache` | **废弃** → 需要时用数据系列 `--sp-m*` | |
| `--sp-claude` | **废弃** → 模型颜色按 `--sp-m1…m7` 固定顺序 | |
| `--sp-fresh` | `--sp-track` | |
| `--sp-primary-btn-bg / -fg / -hover` | `--sp-accent` / `--sp-on-accent` / `--sp-accent-hover` | 主按钮从反白改为 accent 蓝 |
| `--sp-ease-out` | `--sp-ease` | 另有 `--sp-dur: .15s` |
| — | 新增 | `--sp-accent-2`、`--sp-accent-soft`、`--sp-track`、`--sp-m1…m7`、`--sp-*-soft / -line / -wash / -halo`、`--sp-mask`、`--sp-focus-outline / -ring`、`--sp-tip-bg/-fg`、圆角 `--sp-r-*`、间距 `--sp-s1…s8`、尺寸 `--sp-h-*`、字体 `--sp-font*`、字号 `--sp-fs-*` |

老类按[共享说明第 5 节](shared/README.md)替换，例如 `sp-kpi-card` 改用指标条或状态栏，`sp-status-pill` 改用 `SpStatusTag`，`sp-selection-bar` 改用 `SpBatchBar`。登录去掉旧高光，层级改用中性描边。间距 `--sp-gap` 12px，面板、控件、标签、进度条圆角 6/4/3/2px，行高基准 40px。保留双行账号 52px、供应商 46px，避免等高压字。

### 1.2 Element Plus 和 Vben

以下为同一变量块里的映射，表内短后缀接在本行主名后，引用值用 `var(...)`。先对照两个主题下的计算样式，再对组件根元素或专属 `popper-class` 覆盖局部变量。

| `--el-*` | 取值 |
| --- | --- |
| `--el-color-primary` / `-dark-2` | `--sp-accent` / `--sp-accent-hover`，`-light-3/5/7/8/9` 用 `color-mix(accent, surface)` 依次 70/50/30/20/8% |
| `--el-color-success / warning / danger / info` | `--sp-ok / --sp-warn / --sp-bad / --sp-muted`，`-light-9` 用成功、警告、危险和中性的 soft 背景 |
| `--el-bg-color` / `-page` / `-overlay` | `--sp-surface` / `--sp-bg` / `--sp-surface` |
| `--el-fill-color` / `-light` / `-lighter` / `-blank` / `-dark` | `--sp-surface-2` ×3 / `--sp-surface` / `--sp-track` |
| `--el-border-color` / `-light` / `-lighter` / `-hover` | `--sp-line-strong` / `--sp-line` / `--sp-line` / `--sp-muted` |
| `--el-text-color-primary / regular / secondary / placeholder / disabled` | `--sp-fg / --sp-fg-2 / --sp-muted / --sp-placeholder / --sp-disabled-fg` |
| `--el-border-radius-base` / `-small` | 4px / 3px |
| `--el-component-size` / `-small` | 32px / 28px（EP 默认 small 是 24，要改） |
| `--el-font-size-base` / `--el-font-family` | 13px / `--sp-font` |
| `--el-box-shadow-light` / `--el-overlay-color-lighter` | `--sp-shadow-pop` / `--sp-mask` |
| Vben HSL token（`--primary`、`--background` 等） | 需换算成 HSL 写死在同一变量块（Vben 要求 HSL 三元组），值与 `--sp-*` 对齐 |

- `--el-disabled-bg-color / -text-color / -border-color` 分别用禁用底、禁用字和细线。`.el-table` 内设置 `--el-table-header-bg-color`、`--el-table-row-hover-bg-color` 为 `--sp-surface-2`，`--el-table-tr-bg-color`、`--el-table-bg-color` 为 `--sp-surface`，`--el-table-border-color` 为 `--sp-line`。选中行也需合成为不透明底，横滚时检查两端固定列。
- `.el-button--primary` 内的 `--el-button-text-color / -hover-text-color / -active-text-color` 均取 `--sp-on-accent`。检查暗色主按钮、危险确认、禁用、焦点环、下拉、日期弹层和抽屉。标签文字用 `--sp-*-text`，色块和图表用基础色。图表在换肤时从根节点重新读色并更新配置。
- `preferences.ts` 的 `overridesPreferences.theme.mode` 从 `'dark'` 改为 `'light'`，`colorPrimary` 换成与浅蓝主色 #2D5BE3 对应的 HSL，`radius` 按控件 4px 对齐。保留已有用户显式偏好，分别用新会话与已保存深色的会话检查刷新后结果。检查 Vben 运行时注入的 `--primary` 等 HSL 三元组，勿将十六进制写到 `hsl(var(...))` 里。
- `header.height` 48 → 52，`sidebar.width` 236 → 224，折叠宽 56，保持 `tabbar.enable: false`、水印、锁屏、退出和偏好设置。内容区上 24、两侧 28、底 40px，只由一层负责，不重复叠加 Vben 默认边距。表单按稿限宽，内容主体铺满。

### 1.3 字体仍待选择

| 选项 | 实施与取舍 |
| --- | --- |
| A · 系统栈，当前稿采用 | 直接用 `--sp-font`（HarmonyOS Sans SC、苹方、微软雅黑、Noto、系统）、`--sp-font-num`（Bahnschrift、DIN Alternate、Barlow 等）及 `--sp-font-mono`。数字用等宽数字特性。零下载，需容纳系统间字宽差异 |
| B · 自托管 | 先确认 Barlow 数字和 HarmonyOS Sans SC 中文字体的分发许可、字重、WOFF2 体积和缺字回退，再单独批准资产路径。用本地 `@font-face`、`font-display: swap`，复测首屏和截断。禁止依赖外部 CDN |

未选前沿用 A，避免阻塞视觉验收。两种方案都要检查数字列右对齐、中文标点和省略号。

## 2. 壳层与访问边界 · A0

### 2.1 分组和路由

`router/routes/modules/uploader.ts` 管路由。`packages/utils/src/helpers/generate-menus.ts` 从路由取标题、顺序、图标、徽标与隐藏等属性，没有分组标题字段。`packages/@core/ui-kit/menu-ui/src/sub-menu.vue` 会把有子项的父级渲染成可开合菜单。`packages/effects/layouts/src/basic/layout.vue` 内部消费 `#menu` 和 `#breadcrumb`，向应用转发 `#extra`、头部动态插槽和 `#user-dropdown`。直接给 BasicLayout 写 `#menu` 或加 `meta.group` 无法产生这四个非交互标题。

| 分组 | order、路由名与显示文字 | 授权边界 |
| --- | --- | --- |
| 监控 | 1 UploaderDashboard 数据大屏，2 UploaderUsage 供给用量 | admin、vendor |
| 运营 | 3 UploaderWorkbench 交付，4 UploaderAccounts 账号池，5 UploaderProxies 代理管理 | admin、vendor |
| 管理 | 6 UploaderVendors 下级供应商 | admin、vendor:agent、vendor:manager |
| 管理 | 7 SupplyHubRoot → SupplyHubNevermore 账号供应、SupplyHubNewApi API Key 渠道 | `VITE_ENABLE_SUPPLYHUB === 'true'` 且 admin，父子均保留权限 |
| 帮助 | 8 UploaderFaq 常见问题 | admin、vendor |

建议在应用层这样接入，A0 先以四种身份验证可行性，再固定组件接口。

1. 保留原有路径、name 和 Supply Hub 重定向，更新 `meta.order/title`。在 `layouts/basic.vue` 把 `useAccessStore().accessMenus` 按路径映射至上述四组，先读已授权树，再分组并丢弃空组。参考 `packages/effects/layouts/src/basic/menu/use-mixed-menu.ts`。仅 Supply Hub 使用真实子菜单，默认收起，子项激活则展开；跳转沿用路由和现有守卫。标题用语义化标题，无焦点。徽标、底部「sub-club 上游 · Antigravity」和品牌放同一个侧栏。
2. 保留 BasicLayout 的尺寸和滚动机制。可由 `#extra` 承载 Vue Teleport，挂载并 `nextTick` 后定位当前布局的 `aside[data-layout-region="sidebar"]`，见 `packages/@core/ui-kit/layout-ui/src/components/layout-sidebar.vue`。仅在桌面普通侧栏展开、目标存在且浏览器支持 :has() 时将 `SpSidebar` 作为直接子节点传入，高度 100%，菜单区独立滚动。仅在新根存在时用 `aside[data-layout-region="sidebar"]:has(> .sp-side) > div.h-full:not(.sp-side)` 隐去原包装层，验证只命中原包装层。保留折叠入口，给新侧栏接好折叠动作。移动、折叠、混合布局、目标被替换或卸载时解除传送并恢复原侧栏。此处依赖当前 Vben DOM，升级需复查切换、路由高亮、键盘无重复焦点及空目标退路。不要改 `packages/`。
3. 分组路径表也供 `#header-left-1` 输出面包屑，使用自定义面包屑时关掉内置 `breadcrumb.enable`，防止旧偏好重复渲染。个人中心和异常用自定义路径。`router/routes/index.ts` 的静态路由为空，个人中心当前无路由。A0 在业务路由中补有权限、`hideInMenu: true` 的 `/profile` 指向 `views/_core/profile/index.vue`，用户菜单跳转此处。不得放进免鉴权清单。
4. `router/routes/core.ts` 现有 `/auth/login` 和根布局外的 `FallbackNotFound`，`router/access.ts` 提供 403 组件，500 和离线暂无独立入口。A0 在已鉴权布局内提供隐藏的错误展示入口或复用已有错误分发，A10 负责四种视图。登录和离线无壳，403/404/500 在已登录时保留壳，未登录兜底不得挂载受保护菜单。根外 404 需显式复用布局或交由已授权分支渲染，避免通配路由循环。先核实守卫并保留原登录回跳。

### 2.2 账号池红色徽标

`apps/server/src/upstream/accounts.controller.ts` 接收筛选参数，当前列表只得到角色、分页、`total` 和 `items`。同一身份及平台分别调 `uploaderApi.listAccounts`，参数如下，状态依次为 `needs_auth`、`banned`。

```ts
{ provider: 'antigravity', page: 1, limit: 1, status,
  include_runtime: '0', include_revenue: '0' }
```

两次都返回有效非负整数总数才求和。忽略搜索、分组、归档、暂停及本页行数。样例 4 + 7 = 11。为 0 隐藏，任一未知隐藏并允许重试。A0 的 `usePoolBadge` 按身份和平台合并重复请求，供壳层及 A2 共用。首次登录、刷新、A2 状态变化、A3 完成交付后失效重取，切换身份先清旧值，丢弃迟到响应。原生折叠菜单如需徽标，可派生菜单项的 `badge` 字符串与 `badgeVariants: 'destructive'`。勿直接改路由静态元数据。后续若有聚合用 B09 替换。

### 2.3 顶栏

- 在 `layouts/basic.vue` 延用 `statusHeaderSlot` 的顺序控制。把两枚状态、独立重连按钮收进 `SpConnection`。`fetchGatewayStatuses` 按 `canShowSupplyHub` 决定是否发第二个请求，`Promise.allSettled` 分别处理失败。按 `connected` 数量显示绿、黄、红和在线数/可见总数。初查显示检查中，失败时标明未确认或最近成功时间，禁止把上次在线当成本次成功。详情含登录账号、中文角色、最近登录与脱敏原因。`handleReconnectAll` 防重复，重连后重查逐条结果，部分失败给明确反馈。
- 把状态、打开详情、重连通过 `useGatewayStatus` 在壳层提供给 A7/A8。保留 60 秒连通检查，与 `REFRESH_PRESETS` 的 0/1800/3600/7200/14400 秒互相独立。`startCountdownTimer`、`countdownText` 接自动刷新胶囊，`triggerGlobalRefresh` 的 `uploader:refresh` 由活跃页订阅，停用和卸载时清理，避免大屏原监听重复执行。
- 右侧顺序为连接、刷新、主题、用户。优先复用 Vben 的 `widget.themeToggle` 和 `updatePreferences`，核对 `preferences.widget.order` 及已有偏好，只渲染一次。用户区 `roleTagText` 使用第 4 节的中文口径。`store/auth.ts` 检查登录返回与 `/auth/me` 恢复的两条链路，保存已有层级与 `canManageVendors`。权限仍由路由及服务端校验。保留 `normalizeAvatarUrl`、退出、锁屏及水印更新。

## 3. 公共 Vue 组件契约 · A0

以下为建议新增的 `apps/admin/src/components/starpivot/<名称>.vue`。表中 `?` 表示可选，`model` 事件简写为 `update:modelValue`。数组的元素类型在同目录 `types.ts` 定义，用稳定业务 id，状态用第 4 节命名空间。插槽只接脱敏值。模板优先组合现有控件，避免复制静态稿的 DOM 操作。

| 名称 | Props | 事件 | 插槽 | 对应类 | 实现基础 |
| --- | --- | --- | --- | --- | --- |
| SpSidebar | groups, activePath, badge?, collapsed | navigate(path), collapse | brand, foot | .sp-side、.sp-nav-group、.sp-nav-item、.sp-badge | nav + RouterLink、ElBadge、ElTooltip |
| SpConnection | entries, checking, reconnecting, compact? | open, reconnect | trigger, footer | .sp-pill、.sp-dot、.sp-conn | ElPopover、ElButton |
| SpPageHead | title, description?, updatedAt?, loading?, stale? | refresh | titleExtra, beforeTime, filters, actions | .sp-page-head、.sp-updated、.sp-stale | header、ElButton |
| SpPanel | title?, meta?, flush? | 无 | tools, default, footer | .sp-panel | section 或 ElCard 无阴影 |
| SpMetrics | items, large?, firstWide? | select(key) | value(item), detail(item), chart(item) | .sp-metrics、.sp-metric | CSS Grid、按钮、ElTooltip |
| SpStatusTag | kind, value, outline?, dot? | 无 | icon | .sp-tag | ElTag，映射中文 |
| SpStatusTabs | modelValue, items, archiveKey? | model, change(key) | extra | .sp-status-tabs、.sp-status-tab | ElTabs 或可聚焦按钮组 |
| SpFilterBar | total?, busy? | reset | default, chips, right | .sp-filterbar、.sp-chip | ElForm、ElInput、ElSelect |
| SpColumns | modelValue, options, requiredKeys? | model, reset | trigger | .sp-columns | ElPopover、ElCheckboxGroup |
| SpRowActions | primary?, items, busy? | command(key) | primary, trigger | .sp-row-actions、.sp-menu--row | ElButton、ElDropdown 传送到 body |
| SpBatchBar | count, actions, pending? | clear, command(key) | hint, default | .sp-batchbar-dock、.sp-batchbar | sticky 容器、ElButton |
| SpMeter | value?, max?, segments?, legend? | 无 | label, detail | .sp-bar、.sp-stack、.sp-mix、.sp-meter-list | ElProgress 或 CSS 条、ElTooltip |
| SpDrawer | modelValue, title, wide?, busy?, dirty? | model, cancel, confirm, closed | header, default, footer | .sp-drawer | ElDrawer 560/720px |
| SpConfirm | modelValue, title, description, danger?, busy?, names? | model, confirm, cancel, closed | default, summary, footer | .sp-dialog、.sp-confirm、.sp-name-list、.sp-confirm-summary | ElDialog、ElButton |
| SpNotice | tone, title?, closable? | close, retry | default, actions | .sp-alert | ElAlert、ElButton |
| SpState | mode, title?, detail?, code?, compact?, page? | retry | icon, default, actions | .sp-empty、.sp-empty__http、.sp-skel | ElEmpty、ElSkeleton |
| SpChoices | modelValue, items, disabled? | model, change(key) | description(item) | .sp-choice-cards、.sp-radio-card | ElRadioGroup 或按钮组 |
| SpPaste | modelValue, count, disabled?, accept? | model, append(file), clearRequest | help, actions | .sp-paste | ElInput textarea、本地文件选择，禁自动上传 |
| SpParsePreview | rows, counts, modelValue, title? | model, selectLine(line) | identity(row), reason(row), footer | .sp-parse、.sp-seg | ElTable、ElSegmented |
| SpTaskResults | items, pending?, progress? | retry(ids), inspect(id) | actions, rowActions(item) | .sp-results、.sp-result | ElProgress、ElButton、ElTooltip |
| SpCopy | display, disabled?, large? | copy, error | label | .sp-copy | ElButton、ElTooltip，父组件执行复制并反馈 |
| SpSecretField | modelValue, disabled?, strength?, autocomplete? | model, blur | suffix, help | .sp-field-pair、.sp-secret、.sp-strength | ElInput 密码、ElFormItem |
| SpInlineResult | tone, message, measuredAt? | retry | actions | .sp-inline-result | ElIcon、ElTooltip |

**复用已有文件。** 扩展 `components/DateRangeShortcutsPicker.vue`，保留 `modelValue: TimeRangeFilterValue, presets?, size?, width?`，事件 `update:modelValue, change`，无需新插槽。用 ElDatePicker 日期区间和 `.sp-calendar` 样式，沿用 `utils/date-range.ts` 的 `createPresetTimeRange`、`resolveTimeRangeLabel`、`buildTimeRangeParams`。两个月份、周一开头、未来禁选，草稿按日升序，确认才提交，取消或 Esc 不触发查询。

**复用行为。** 同目录 `useGatewayStatus.ts` 暴露只读 entries、checking、reconnecting、open、refresh、reconnect，`usePoolBadge.ts` 暴露 count、refresh、invalidate，`usePageRefresh.ts` 统一激活、停用、全局刷新和并发去重。调用者负责保留草稿、取消轮询、过滤过期响应。`SpParsePreview` 只接收行号、可显示标识、掩码、分类和原因，四档计数顺序为全部、有效、重复、无效。原始凭据留在当前表单短期内存。`SpMeter` 负载低于 70% 正常，70% 至不足 90% 警告，90% 起危险，分母未知不推算。

**只用样式组合。** ElTable、ElPagination、ElTabs、ElSteps、ElMessage、ElForm 和普通按钮直接应用主题。`.sp-tabs--panel` 用于 A7/A8/A10，`.sp-settings-dock` 用于 A3，`.sp-rate-field` 用于 A6，`.sp-tag-input` 用于 A8，`.sp-keywords/.sp-answer/.sp-guide` 用于 A9。宽表只在面板内滚动，浮条是表格滚动层的兄弟节点。Vue 里按真实滚动容器做 sticky，勿搬用评审工具的固定视口。所有浮层支持 Esc、焦点回到触发点及忙时防重复。

## 4. 状态与角色 · A0 建表，各页删除重复映射

在 `api/uploader.ts` 按业务域导出统一的 `formatStatus(kind, raw)` 和 `statusTone(kind, raw)`，原有 LABEL、TAG 和 format 函数在过渡期从同一组数据派生。`ok/warn/bad/neutral/accent` 对应 success/warning/danger/info/primary 的视觉含义，旧类型不支持 primary 时通过 `SpStatusTag` 类呈现。仅为查表小写化，保持提交原值。空值显示「—」，未知显示「未知」，不得把未知角色、代理来源当成有权限。错误码和产品名只在确有业务意义时保留。

| 域与当前入口 | 目标标签与颜色 |
| --- | --- |
| account · ACCOUNT_STATUS_LABEL/TAG、formatAccountStatus | ready 从正常改为可调度 ok，paused 已暂停 neutral，needs_auth 从需认证改为需重新授权 warn，banned 已封禁 bad。运行态冷却中 accent，已归档 neutral，二者单独派生 |
| proxy · PROXY_STATUS_LABEL/TAG、formatProxyStatus | ready/active/healthy/normal 正常 ok，error/offline/unhealthy 异常 bad，disabled/inactive/paused 已停用 neutral |
| source · PROXY_SOURCE_LABEL、formatProxySource | local/self 自建，parent/parent_shared/shared/upstream 上级共享，system/system_shared 系统共享。取消兜底「自建」 |
| request · REQUEST_STATUS_LABEL、formatRequestStatus | success/ok/succeeded 成功 ok，failed/error/fail 失败 bad，timeout 超时 warn，pending/running 处理中 accent |
| settle · 新增 | pending 待结算 warn，settling 结算中 accent，paid 已打款 ok，void 已作废 neutral |
| vendor、tier · VENDOR_LEVEL_LABEL、formatVendorLevel | enabled 真/假为启用 ok、停用 neutral。agent 总代理、manager 管理供应商、standard 子供应商用中性描边 |
| role · ROLE_LABEL、formatRoleLabel | admin 平台管理员，vendor 渠道供应商，supplier 供应商。用户区供应商优先显示明确的层级，不能拿演示角色别名做鉴权 |
| job · 新增 | pending 等待中 neutral，running 执行中 accent，completed 已完成 ok，succeeded 成功 ok，failed 失败 bad，stopped 已停止 neutral。连接状态按检查结果显示在线、离线或检查中 |

逐处清理，防止仅更新字典后页面继续直出旧称。

| 位置 | 检查项 |
| --- | --- |
| layouts/basic.vue、views/_core/profile | roleTagText、上游返回的角色及身份卡统一，移除「管理商」和原始角色回退 |
| views/dashboard/index.vue | 账号汇总区分暂停、授权和未知错误，侧栏待处理数只按第 2 节 |
| views/accounts/index.vue | STATUS_CAPSULES、筛选 ElOption、getStatusPillClass、模型 statusLabel、行菜单和抽屉统一，避免模型限流替代账号冷却 |
| views/uploader/index.vue | 解析分类、结果、设备授权状态要分域。保留 completed 或返回 account 的终态判断，展示全用中文 |
| views/proxies/index.vue | getStatusPillClass、来源、检测结果和筛选共用别名表 |
| views/usage/index.vue | getStatusTagType 的 timeout 从危险改警告，pending/running 改主色。结算单模板移除 row.status 直出 |
| views/vendors/index.vue | enabled 三元表达式和层级选项统一，未知值不可误判为停用或子供应商 |
| views/supplyhub/nevermore.vue、newapi.vue | 收回 JOB_STATUS_LABEL/TAG、formatJobStatus、TASK_STATUS_LABEL 和模板中的原值兜底；自助会话、渠道启停与任务分域 |
| views/faq/index.vue | 在展示层转换 data.ts 里的旧称和枚举，并保留旧词搜索。检查展开答案、步骤与关键字；正文不改原始知识数据 |

## 5. 逐页实施清单 · A1–A10

下列每页均执行三个检查。KeepAlive 列表和表单用 `onActivated` 重新拉取可变数据，首次挂载去重，成功才记更新时间。表格长文本和错误列用 `show-overflow-tooltip` 加单行省略，提示内容也要脱敏。状态、角色和筛选选项均按第 4 节中文化。页头最多一个主按钮，连接标签在两供应页位置相同。不要在业务端显示评审工具条。

### A1 · 数据大屏

[dashboard 预览](preview/dashboard.html) · [说明](pages/dashboard.notes.md) · [执行提示](adapt-prompts/A1-dashboard.md) · B01–B04

- **文件**　[views/dashboard/index.vue](../../apps/admin/src/views/dashboard/index.vue)
- **复用**　SpPageHead、SpNotice、SpMetrics、SpMeter、SpPanel、SpState
- **结构**　整合号池和消耗为同一个六档时段控件，角色范围放副标题。大号指标条下放授权分组表、双轴趋势和按请求数降序的模型排行，保留在途、容量和实时标记。
- **行为**　沿用 uploaderApi.getDashboard 和 @vben/plugins/echarts。分别处理管理员和供应商响应，区分即时可用 318 与含冷却的 339。只有确认包含关系才做减法。长窗分组回落要标清范围。需重新授权、已封禁分别跳 UploaderAccounts 的 status 查询。
- **约束**　onActivated 刷新快照和图表尺寸，避免重复监听 uploader:refresh。切主题重绘，停用暂停计时。分组、模型及错误列单行提示，状态用统一中文。
- **复核**　核对两条跳转、90% 阈值、实时和历史口径、悬停时金额与轴单位、无异常隐藏提醒、离线旧快照时间。数据缺失时别绘制虚构趋势。

### A2 · 账号池

[accounts 预览](preview/accounts.html) · [说明](pages/accounts.notes.md) · [执行提示](adapt-prompts/A2-accounts.md) · B05–B09

- **文件**　[views/accounts/index.vue](../../apps/admin/src/views/accounts/index.vue)
- **复用**　SpPageHead、SpStatusTabs、SpFilterBar、SpColumns、SpStatusTag、SpRowActions、SpBatchBar、SpDrawer、SpConfirm、SpMeter、SpState
- **结构**　将统计卡改成在池五档状态和独立的只读归档入口。明确本页收益与全池总数，保留录入账号、列选择、右侧固定操作、详情抽屉、换代理、申诉与危险确认。
- **行为**　用 syncStatusFromRoute 处理 query.status，查询 listAccounts 或 listArchivedAccounts。筛选换页清除本页选择，保留列偏好和已申诉 ID 的原键。版本敏感操作传 revision，暂停、刷新授权、配额、换代理、归档、删除按原契约回读并刷新 A0 徽标。仅明确登记才记作已申诉。
- **约束**　onActivated 同步路由和授权范围，同页监听参数变化，旧请求不覆盖新条件。账号、分组、代理、模型和异常列单行提示。模型限制、中文账号状态和申诉标记分别呈现。
- **复核**　从大屏分别进入两种异常，检查归档无写操作、全选不跨页、空表菜单不裁切、批量部分失败和版本冲突。用合成数据验证低于一美分及归档精度，申诉外链不真实提交。

### A3 · 交付

[uploader 预览](preview/uploader.html) · [说明](pages/uploader.notes.md) · [执行提示](adapt-prompts/A3-uploader.md) · B10–B12

- **文件**　[views/uploader/index.vue](../../apps/admin/src/views/uploader/index.vue)
- **复用**　SpPageHead、SpChoices、SpPaste、SpParsePreview、SpTaskResults、SpCopy、SpConfirm、SpNotice、SpState
- **结构**　把直连与批量合并为粘贴凭据，另保留 OAuth 授权与设备码授权。可选设置放底部摘要，结果行支持安全指引、重试失败项和进入账号池。
- **行为**　Antigravity 按完整凭据去重，0 条禁用、1 条 onboardDirect、多条 onboardBatch，重试相同。冻结实际提交数组，以 result.index 减 1 找回原行号、备注和代理。清空先确认，重试只回填待复核行。保留 oauthBegin/Complete/Cancel 与 deviceBegin/Poll/Cancel、每 5 秒和手动检查，成功后刷新 A0 徽标。
- **约束**　onActivated 刷新选项，保留未提交编辑且不自动重交。停用清理轮询，退出清掉敏感数据。预览凭据掩码，行错误单行提示，授权和结果用中文。
- **复核**　验证空、同凭据不同备注、无效、混合、多行只剩一条、部分失败及重试。检查取消后迟到回调、设备到期和返回账号即终止。授权链接限定受信任来源，FAQ 只带已知错误词。

### A4 · 代理管理

[proxies 预览](preview/proxies.html) · [说明](pages/proxies.notes.md) · [执行提示](adapt-prompts/A4-proxies.md) · B13–B15

- **文件**　[views/proxies/index.vue](../../apps/admin/src/views/proxies/index.vue)
- **复用**　SpPageHead、SpMetrics、SpStatusTabs、SpFilterBar、SpStatusTag、SpBatchBar、SpPaste、SpConfirm、SpInlineResult、SpState
- **结构**　四项指标、状态栏、即时搜索和协议筛选取代分散卡片。名称、协议、状态、绑定和创建时间保留服务端排序。检测就地反馈，批量质检与删除放浮条，导入按粘贴或文件、预检评分、确认三步。
- **行为**　沿用 listProxies、checkProxy、batchDeleteProxies。inspectProxies 支持 default_protocol，importProxies 只接受 text、commit、force。文本或协议变更即废弃预检，明确同一批次和允许范围后才提交。按 id 和 revision 处理删除，不推定共享节点或绑定节点权限。
- **约束**　onActivated 重取列表和可用汇总，防止旧检测覆盖新行。地址、来源和错误列脱敏后单行提示，代理状态别名统一为中文。
- **复核**　比对多协议、清空、混合预检、未授权行、检测超时和部分失败。确认横滚和吸附互不干扰，原始代理凭据在表格、提示、控制台和截图中均不可见。

### A5 · 供给用量

[usage 预览](preview/usage.html) · [说明](pages/usage.notes.md) · [执行提示](adapt-prompts/A5-usage.md) · B16–B19

- **文件**　[views/usage/index.vue](../../apps/admin/src/views/usage/index.vue)
- **复用**　SpPageHead、DateRangeShortcutsPicker、SpMetrics、SpPanel、SpStatusTag、SpMeter、SpState
- **结构**　把六档日期及自定义区间、授权供应商搜索和刷新合入页头。单行六指标、三段结算、结算单与请求流水依次排布。不加稿外的模型或状态过滤。
- **行为**　用 getUsageOverview、listUsageRequests 和原日期工具保持同一时间、平台及 vendor_id。监听 /usage?vendor_id，按授权校验本人直供和下级。取消日期不查，确认重置页码。金额底层按源精度，显示两位、提示四位。就绪数含冷却，禁止拿首屏单据计算总额。
- **约束**　onActivated 复核当前身份、路由和查询，切换身份清掉旧范围。模型、单号和错误列单行提示，结算和请求按不同的中文映射。
- **复核**　比对从供应商带参跳入、非法 ID、今日与昨日跨日、自定义反选和取消、零与缺值、估算标识、低于一分和流水翻页。不得把结算样例比例当成费率。

### A6 · 下级供应商

[vendors 预览](preview/vendors.html) · [说明](pages/vendors.notes.md) · [执行提示](adapt-prompts/A6-vendors.md) · B20–B22

- **文件**　[views/vendors/index.vue](../../apps/admin/src/views/vendors/index.vue)
- **复用**　SpPageHead、DateRangeShortcutsPicker、SpMetrics、SpFilterBar、SpChoices、SpStatusTag、SpSecretField、SpCopy、SpRowActions、SpBatchBar、SpDrawer、SpConfirm、SpState
- **结构**　五格指标含本人直供，日期与两类 CSV 导出归入页头。搜索与团队筛选即时生效。名称带 vendor_id 跳供给用量。新增、编辑展示层级权限卡和比例试算，批量弹窗先核名单。
- **行为**　按 listVendors 的 actor、self_direct 和实际管理权限处理。总代理可新增管理或子供应商，管理供应商仅新增子供应商。展示比例乘 100，提交除 100，保留未知值和原校验。createVendor、updateVendor、deleteVendor、batchUpdateVendorRate 与 downloadVendorCsv 保持各自载荷，逐项判断失败。
- **约束**　onActivated 刷新范围与列表，转只读即撤销选择和写弹窗。身份、团队和错误列单行提示，层级和启停为中文。密码只在必要时临时保留。
- **复核**　检查层级变化、无管理权、取消试算、名单展开、revision 冲突、比例缺失和部分失败。核对两种导出的时间及团队参数，测试只用虚构数据。子供应商不得因只读演示获得菜单。

### A7 · Supply Hub · 账号供应

[supplyhub-nevermore 预览](preview/supplyhub-nevermore.html) · [说明](pages/supplyhub-nevermore.notes.md) · [执行提示](adapt-prompts/A7-supplyhub-nevermore.md) · B23–B25

- **文件**　[views/supplyhub/nevermore.vue](../../apps/admin/src/views/supplyhub/nevermore.vue)
- **复用**　SpPageHead、SpConnection、SpNotice、SpMetrics、SpPanel、SpFilterBar、SpStatusTag、SpPaste、SpParsePreview、SpDrawer、SpConfirm、SpCopy、SpSecretField、SpState
- **结构**　与 A8 共用标题旁标签、连接详情、更新时间、刷新和断线条。五页签为概览与账号、批量导入、自助登录、RT 提取和交付单。指标只在概览，任务明细改抽屉。
- **行为**　仅授权管理员且开关开启时取 supplyHubApi.getNevermoreDashboard、getNevermoreOptions、listNevermoreAccounts，按 limit/offset 分页。复用 A3 的解析展示，去重和提交以预检契约为准。改输入即重置 precheckBatchJob，通过后 createBatchJob。保留 listBatchJobs、getBatchJobRows、停止、selfLogin 系列、RT 记录与交付单创建校验。
- **约束**　onActivated 更新状态、批次模板和当前页签，保留草稿，停用取消轮询。账号、任务错误、历史列脱敏单行提示，任务和自助登录中文显示。
- **复核**　验证切类型归零 offset、预检计数不一致、重复提交、任务停止、回调取消、RT 不入缓存及交付单校验。断线禁写且重连与顶栏同步，非管理员不请求。

### A8 · Supply Hub · API Key 渠道

[supplyhub-newapi 预览](preview/supplyhub-newapi.html) · [说明](pages/supplyhub-newapi.notes.md) · [执行提示](adapt-prompts/A8-supplyhub-newapi.md) · B26–B28

- **文件**　[views/supplyhub/newapi.vue](../../apps/admin/src/views/supplyhub/newapi.vue)
- **复用**　SpPageHead、SpConnection、SpNotice、SpMetrics、SpPanel、SpStatusTabs、SpStatusTag、SpInlineResult、SpConfirm、SpDrawer、SpSecretField、SpState
- **结构**　沿用 A7 供应页头，增加 24/72/168 小时选择和跨页签指标。渠道、站点、任务、API Key 资源四区，探测弹窗、测速行内反馈、启停开关、失败任务重试、新增资源抽屉。
- **行为**　仅授权管理员且功能开启才调 supplyHubApi.getNewApiDashboard(hours)。对 probeChannel、testSite 按行 id 隔离加载与回执。停用确认，启停失败回滚，retryTask 成功后重查。getNewApiOptions 随协议更新，createResource 提交 site_ids、模型和密钥等字段，仅 Azure 携带非空 azure_api_version。
- **约束**　onActivated 更新连接和当前窗口，旧请求不得覆盖新结果。任务、站点、错误列脱敏单行提示。协议显示产品名，启停与任务用中文。关闭或提交后清理密钥。
- **复核**　验证离线重连、开关取消、探测只收到回执、探测失败、测速并发、协议切换移除旧字段、模型粘贴去重和站点数缺失。非管理员无菜单、无请求。

### A9 · 常见问题

[faq 预览](preview/faq.html) · [说明](pages/faq.notes.md) · [执行提示](adapt-prompts/A9-faq.md) · 无新增接口

- **文件**　[views/faq/index.vue](../../apps/admin/src/views/faq/index.vue)
- **复用**　SpPageHead、SpStatusTabs、SpPanel、SpState
- **结构**　保留排查指南、上号指引、原因与评分。搜索与常用词并排，分类栏带计数，首条匹配展开，双栏解释、纵向步骤、空结果建议和评分合计随稿呈现。
- **行为**　只读 views/faq/data.ts 的 QUICK_SEARCH_TAGS、TROUBLESHOOTING_GUIDES、ONBOARDING_STEPS、INELIGIBLE_REASONS、PROXY_SCORE_RULES。在展示副本转换旧词，保留旧名和错误码检索。监听当前 UploaderFaq 的 route.query.q，数组取首个字符串并修剪，按文本节点高亮，禁止把用户输入拼进 v-html。
- **约束**　onActivated 复核路由、计数和更新时间，无需请求。表内长原因和错误单行提示，展开的正文允许换行。检查相关词、步骤和命中片段均为中文状态。
- **复核**　验证同路由换词、清空、无结果、分类计数、特殊字符、键盘展开以及旧枚举检索。跳转只传安全关键词，保留未覆盖 429 等事实，不新增未经核实的知识。

### A10 · 登录、个人中心与异常页

[login 预览](preview/login.html) · [profile 预览](preview/profile.html) · [fallback 预览](preview/fallback.html) · [说明](pages/auth.notes.md) · [执行提示](adapt-prompts/A10-auth-profile.md) · B29–B30

- **文件**　[layouts/auth.vue](../../apps/admin/src/layouts/auth.vue)、[views/_core/authentication/login.vue](../../apps/admin/src/views/_core/authentication/login.vue)、[views/_core/profile/index.vue](../../apps/admin/src/views/_core/profile/index.vue)、[views/_core/profile/base-setting.vue](../../apps/admin/src/views/_core/profile/base-setting.vue)、[views/_core/profile/password-setting.vue](../../apps/admin/src/views/_core/profile/password-setting.vue)、[views/_core/fallback/forbidden.vue](../../apps/admin/src/views/_core/fallback/forbidden.vue)、[views/_core/fallback/not-found.vue](../../apps/admin/src/views/_core/fallback/not-found.vue)、[views/_core/fallback/internal-error.vue](../../apps/admin/src/views/_core/fallback/internal-error.vue)、[views/_core/fallback/offline.vue](../../apps/admin/src/views/_core/fallback/offline.vue)
- **复用**　SpPanel、SpPageHead、SpSecretField、SpStatusTag、SpNotice、SpState
- **结构**　登录独立居中、表单内提示，不加注册入口。个人中心用 280px 身份卡和基本设置、修改密码两页签。共用整页错误组件呈现 403、404、500 和离线，离线独立无壳。
- **行为**　保留 authLogin、原有回跳和防重复提交，凭据失败保留账号清空密码。限流只用服务端依据。个人中心按 normalizeAvatarUrl 约束本地头像，保留密码必填、至少 6 位和两次一致校验，强度只提示。先核实 api/core/user.ts 三个读写入口，缺失按 B30 降级。异常页重试以实际请求结果为准。
- **约束**　个人中心 onActivated 刷新身份并保护未保存草稿，切回基本设置清密码。角色标签中文，错误脱敏，表格若有长列则单行提示，表单错误保留可读的完整说明。
- **复核**　检查登录聚焦、失败、加载和限流，个人中心三种供应商层级与管理员、头像回退、密码错误及返回焦点。核对四种错误页、返回首页与重试，匿名页面不得泄露受保护菜单。

## 6. 需后端支持汇总

按每份说明第 7 节的原始条目计 **30 项**，其中含契约核实及可选增强，未推定需要新增 30 个接口。一个编号可覆盖同一条目里的多个字段。09 常见问题、10 异常页无新增需求。以下只给接口建议，执行 A0–A99 时不改后端。

| 编号 | 来源 | 需求 | 建议的接口改动或核实项 | 暂无支持时前端行为 |
| --- | --- | --- | --- | --- |
| B01 | 01 大屏 | 管理员自然日和分组时段 | getDashboard 核实同日起止与北京时间，修正 normalizeAdminWindow，pool-sessions 支持时段并返回真实范围 | 提示时段不可用，实时快照标明采样时间 |
| B02 | 01 | 管理员累计消耗及账号定义 | 管理员聚合补 billingSummary，双方 accountSummary 区分暂停、需重新授权、可调度及其冷却子集 | 缺值为 —，未确认包含关系不减冷却 |
| B03 | 01 | 分段金额、今日 RPM | 返回各时间桶的金额、独立 RPM、粒度与时区 | 缺哪条隐藏哪条，禁止按请求量分摊账单 |
| B04 | 01 | 可选长窗分组和排行 | 两角色补 7/30 天分组及全模型聚合，标注实际窗口 | 分组和排行明确回落今日，其他区保持实选窗口 |
| B05 | 02 账号池 | 账号级冷却 | listAccounts 增加账号级冷却标识与截止时间 | 没有依据时隐藏倒计时，仅展示已知模型限制 |
| B06 | 02 | 分模型请求数 | 模型明细补请求数与统计窗口 | 显示 —，不复用整号总数 |
| B07 | 02 | 归档原因 | 归档写入与查询保留脱敏原因 | 读已有脱敏异常，缺失为 — |
| B08 | 02 | 在池、归档跨页排序 | 两个列表支持字段白名单、方向和 id 次序 | 隐藏未支持的排序，不暗示已全池排序 |
| B09 | 02 | 可选一次取全池计数 | 按身份和平台返回各状态总数与采样时间 | 分状态查询 total，见第 2 节 |
| B10 | 03 交付 | 逐项实时进度 | onboardBatch 返回任务 id 和进度查询或推送 | 只展示处理中和最终结果 |
| B11 | 03 | 逐条耗时和错误分类 | 结果项增加 duration_ms、error_code | 隐去耗时，只给确定错误指引 |
| B12 | 03 | 设备码到期 | deviceBegin/Poll 核实到期时间和过期状态 | 隐藏倒计时，依权威终态停止 |
| B13 | 04 代理 | 全范围状态和绑定数 | listProxies 返回未分页 summary，含 disabled、绑定账号数 | 缺项为 —，不用当前页或差值补齐 |
| B14 | 04 | 共享、已绑定节点删除权限 | 返回行级 can_delete 和原因，删除时校验归属、绑定和版本 | 未明确允许的行禁删并从批量排除 |
| B15 | 04 | 预检协议和混合批次一致性 | importProxies 支持 default_protocol 或预检凭据，定义 force=false 和逐项输入标识 | 不能保证一致就阻止该批次，提示修正并重检，禁止擅自强制导入 |
| B16 | 05 用量 | 账号、三段结算及单据同范围 | 补管理员概览，双方汇总和单据支持相同平台、时间、供应商及分页 | 缺项独立标注，首 25 条只作明细，禁止推算合计 |
| B17 | 05 | 自然日与关账 | 校验概览和流水同日查询，必要时修正窗口并返回真实关账状态 | 显示真实区间，禁止把 24 小时标成自然日或声称已关账 |
| B18 | 05 | 本人直供与授权范围 | 核对 actor、self_direct、vendor_id，服务端校验归属，按需增加本人范围 | 只列已授权且可查询的范围，拒绝未知 ID |
| B19 | 05 | 失败与空数据区分 | 透传管理员流水 404、概览部分失败的可用性标记 | 空值附数据可用性提示，不能据此宣称零消费 |
| B20 | 06 供应商 | 批量更新比例 | batchUpdateVendorRate 按 id、revision 读原记录，仅改比例，返回逐项结果 | 未确认可保留字段前停用批改，复用单条编辑；部分失败逐行反馈 |
| B21 | 06 | 跨页排序及汇总 | listVendors 分页前按数值稳定排序，返回未过滤总数、启停数及范围 | 关闭不支持的排序，省略无依据的辅助计数 |
| B22 | 06 | 删除影响 | 明确账号、下级、历史去向，按需提供删除影响预查 | 不承诺级联规则，影响无法判定时阻止提交 |
| B23 | 07 账号供应 | 收益排序、类型分布 | listNevermoreAccounts 透传排序与空值顺序，仪表可补同期类型聚合 | 隐藏跨页排序，分类型取 total 并区分采样 |
| B24 | 07 | 逐行预检 | precheckBatchJob 补原行号、去重键、判定及跳过原因 | 本地解析与服务端计数分列，不一致暂停提交 |
| B25 | 07 | RT 历史及自助会话终态 | rtExtractorRecords 核实时间和时区，selfLoginStatus 明确终态 | 无时间省略列，状态不明允许查询且不报成功 |
| B26 | 08 API Key 渠道 | 探测和测速终值 | probeChannel/testSite 返回结果、毫秒和脱敏原因，或任务 id 及查询 | 回执只标已触发，不用浏览器耗时 |
| B27 | 08 | 跨会话最近结果 | 列表补最后结果和测量时刻或提供历史查询 | 按身份、渠道或站点 id 在本次会话内展示 |
| B28 | 08 | 资源站点数量 | 列表核实 site_ids，缺少时建议提供计数 | 优先用数组长度或已知计数，两者皆无则隐藏列 |
| B29 | 10 登录 | 连续失败限流 | 登录端实施限制，返回可判定错误与 Retry-After 等剩余时间 | 只展示脱敏错误，不造 60 秒封禁 |
| B30 | 10 个人中心 | 资料读写、改密与会话更新 | 核实并补 GET /api/user/info、PUT /api/user/profile、POST /api/user/password，校验旧密码并支持保存回读 | 使用 /api/auth/me 展示身份，desc 不当简介，缺写接口则只读，确认密码不发送 |

## 7. 实施顺序与回归风险

1. 先执行 [A0](adapt-prompts/A0-foundation.md)，验证主题、菜单、权限、连接、徽标及可复用组件。留一份实际导出接口与提交号供并行会话读取。
2. 从同一 A0 基线分发 A1–A10。独立目录或工作树分别跑门禁。共享样式、组件、路由和 API 映射若需调整，由 A0 统一接手，更新基线后再继续依赖部分。重点复测 A1→A2、A6→A5、A3/A7→A9、A7/A8→顶栏、个人中心→退出。缺少接口按 B 表降级，联调结果另列。
3. 集成后 A0 复查遗留类、别名和已保存偏好，再交 [A99](adapt-prompts/A99-regression.md)。保存同角色、同主题、同宽度、同状态的设计和实际对比，排除评审条，记录截图、差异、复现和阻断项。尤其检查 1280 横滚、吸附条、浮层、长金额、日期边界、切身份缓存、离开页后的定时器和敏感信息。
4. 本地调试按 AGENTS 使用 `pnpm run dev`，仅连接隔离测试环境，避免真实写操作。沿用 `api/request.ts` 的 `X-Account-Uploader-Request: 1` 和来源校验，不弱化穿透鉴权。错误、日志、提示和测试输出用 `formatSafeText` 或 `redactSensitiveText`，截图只用合成数据。逐会话执行以下门禁，PowerShell 5.1 可分三条按退出码顺序运行。

```sh
pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin
```

仅在门禁全过、差异已处置后按关注点拆分提交，格式 `<type>(<scope>): <简洁中文说明>`，标题不超过 108 字符。逐项审阅暂存区，排除环境文件、运行数据、日志、凭据和浏览器状态。未经授权不推送、不部署。静态稿、隔离模拟、真实接口、生产验证各自报告。
