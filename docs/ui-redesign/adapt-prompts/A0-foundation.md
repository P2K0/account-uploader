# 星枢 B 仪表台 · A0 全局基础、壳层和公共组件

你在 account-uploader-new 先完成 Vue 适配的公共部分，再交给 A1–A10。保留现有页面的过渡兼容性。

## 先读这些

全程使用中文。先读仓库 `AGENTS.md`，核对当前分支、HEAD、已有修改和任务依赖，保留他人工作。阅读 `docs/ui-redesign/DESIGN.md`、`docs/ui-redesign/HANDOFF.md`、`docs/ui-redesign/REVIEW.md`、`docs/ui-redesign/shared/README.md`。用 `docs/ui-redesign/index.html` 定位预览与状态，用 `docs/ui-redesign/shots/` 对照截图。以当前源码核实行为和 API，设计稿的日期、数字、角色开关只供评审。

- 组件源稿 `docs/ui-redesign/components.html`，预览 `docs/ui-redesign/preview/components.html`，说明 `docs/ui-redesign/shared/README.md` 第 2、5、6、9 节。
- 壳层源稿 `docs/ui-redesign/shared/shell.html`，预览 `docs/ui-redesign/preview/shell.html`，行为见 `docs/ui-redesign/shared/README.md` 第 3 节和 `docs/ui-redesign/DESIGN.md` 第 4 节。
- 01 `docs/ui-redesign/pages/dashboard.html` 和 `docs/ui-redesign/preview/dashboard.html`，说明 `docs/ui-redesign/pages/dashboard.notes.md`。
- 02 `docs/ui-redesign/pages/accounts.html` 和 `docs/ui-redesign/preview/accounts.html`，说明 `docs/ui-redesign/pages/accounts.notes.md`。
- 03 `docs/ui-redesign/pages/uploader.html` 和 `docs/ui-redesign/preview/uploader.html`，说明 `docs/ui-redesign/pages/uploader.notes.md`。
- 04 `docs/ui-redesign/pages/proxies.html` 和 `docs/ui-redesign/preview/proxies.html`，说明 `docs/ui-redesign/pages/proxies.notes.md`。
- 05 `docs/ui-redesign/pages/usage.html` 和 `docs/ui-redesign/preview/usage.html`，说明 `docs/ui-redesign/pages/usage.notes.md`。
- 06 `docs/ui-redesign/pages/vendors.html` 和 `docs/ui-redesign/preview/vendors.html`，说明 `docs/ui-redesign/pages/vendors.notes.md`。
- 07 `docs/ui-redesign/pages/supplyhub-nevermore.html` 和 `docs/ui-redesign/preview/supplyhub-nevermore.html`，说明 `docs/ui-redesign/pages/supplyhub-nevermore.notes.md`。
- 08 `docs/ui-redesign/pages/supplyhub-newapi.html` 和 `docs/ui-redesign/preview/supplyhub-newapi.html`，说明 `docs/ui-redesign/pages/supplyhub-newapi.notes.md`。
- 09 `docs/ui-redesign/pages/faq.html` 和 `docs/ui-redesign/preview/faq.html`，说明 `docs/ui-redesign/pages/faq.notes.md`。
- 10 `docs/ui-redesign/pages/login.html` 和 `docs/ui-redesign/preview/login.html`、`docs/ui-redesign/pages/profile.html` 和 `docs/ui-redesign/preview/profile.html`、`docs/ui-redesign/pages/fallback.html` 和 `docs/ui-redesign/preview/fallback.html`，说明 `docs/ui-redesign/pages/auth.notes.md`。

## 文件边界

只修改下列前端文件，按需新增 HANDOFF 第 3 节明列的组件和配套文件。

- `apps/admin/src/styles/starpivot.css`、`apps/admin/src/preferences.ts`、`apps/admin/src/layouts/basic.vue`。
- `apps/admin/src/router/routes/modules/uploader.ts` 及仅限错误页接入所需的 `apps/admin/src/router/routes/core.ts`、`apps/admin/src/router/access.ts`。
- `apps/admin/src/api/uploader.ts` 仅改展示映射与关联类型，`apps/admin/src/store/auth.ts` 仅补已有身份信息的保存和恢复。
- `apps/admin/src/components/DateRangeShortcutsPicker.vue`，以及 `apps/admin/src/components/starpivot/` 下第 3 节列出的 Sp 组件、`types.ts`、`useGatewayStatus.ts`、`usePoolBadge.ts`、`usePageRefresh.ts`。

其他文件只读。不得改业务页面、认证协议、路由守卫、后端、`packages/`、根配置、依赖和设计稿。不要加公开的演示路由，公共组件可用隔离的临时挂载页做对比。

## 本次任务

1. 依 HANDOFF 第 1 节换变量，覆盖 Element Plus 和 Vben 两套主题。浅色为新用户默认，保留显式偏好。字体未选用系统栈。确认新旧页面并存时不丢样式，记录过渡别名。
2. 读 generate-menus.ts、basic/layout.vue 和实际侧栏 DOM，按第 2 节做分组标题，复用过滤后的菜单和实际动态路由。侧栏 224、顶栏 52、页边距 24/28/40。核实授权隐藏、折叠、移动回退、个人中心、面包屑、锁屏、退出和异常入口。不得扩大业务路由权限。
3. 合并连接与重连、刷新倒计时、单个主题切换和用户区。处理部分失败、重连反馈、身份切换。账号池徽标取两类全池 total 之和，缺数与零都隐藏，不用当前页条数。
4. 按第 3 节完成公共组件和日期选择器的接口，按第 4 节集中状态、角色的中文标签与语义色。保留原 API 导出兼容，未知值不回显。为 KeepAlive 页面提供 onActivated 刷新和停用清理。表格长文本及错误列单行截断加 show-overflow-tooltip。
5. 提供组件实际用法、接口变动、截图与 A0 提交号给下游。等 A1–A10 集成后再复查公共文件中的旧别名和重复监听，仍被使用的兼容项予以保留。公共文件修订单独验证和提交。

## 专项复核

管理员分别测 Supply Hub 开关开和关，另测总代理、管理供应商、子供应商。核对菜单、刷新后身份、1/1、2/2、部分离线和全部离线，实测旧偏好与全新偏好。用 preview/components.html 对比表格、日历、四档解析、底部浮条、抽屉、对话框、危险确认及消息。用 preview/shell.html 对比四角色、折叠与面包屑，检查键盘顺序和双重焦点。

## 验收、门禁与提交

- 本地调试按 `pnpm run dev`，使用隔离测试环境或合成响应，禁止连接生产做写入、触发真实交付或发送凭据。保留项目请求客户端、`X-Account-Uploader-Request: 1` 和隧道来源校验。日志、提示、错误和审计输出经过 `formatSafeText` 或 `redactSensitiveText`。不降低权限、不引入新依赖。
- 在真实 Vue 路由以 1280 和 1440 宽度分别截浅色、深色，逐张与同角色、同状态设计稿对比。排除评审工具条，记录首屏、横向滚动、浮层定位、键盘焦点及长文本差异，抽查 1920 和更宽布局。使用临时目录保存只含合成数据的对照图，汇报截图位置。模拟、真实接口、缺失能力分别列明，不把模拟成功当作实测。
- 从仓库根目录完整执行以下三项门禁，逐项报告退出结果。旧版 PowerShell 可依次执行三条，前一条成功再继续。

```sh
pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin
```

完成标准为与设计稿的截图对比通过、交互与约束逐项验证且门禁全部通过。未通过则修复本范围问题并重验，范围外问题列明文件、复现和影响。按关注点拆分提交，格式 `<type>(<scope>): <简洁中文说明>`，标题不超过 108 字符。只暂存授权文件，逐项检查暂存差异，不得提交 `.env`、`state/`、日志、凭据、`.session-cookie.json`、`.supplyhub-token.json` 或真实账号信息。不得推送或部署。交付改动文件、验证结果、差异及限制、提交号。
