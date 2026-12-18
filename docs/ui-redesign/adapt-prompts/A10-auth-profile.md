# 星枢 B 仪表台 · A10 登录、个人中心与异常页

你在 account-uploader-new 负责本页 Vue 适配。A0 已合入才开始修改。先核对公共组件实际导出与 A0 交接，覆盖登录、个人中心、403、404、500 和离线。

## 先读这些

全程使用中文。先读仓库 `AGENTS.md`，核对当前分支、HEAD、已有修改和任务依赖，保留他人工作。阅读 `docs/ui-redesign/DESIGN.md`、`docs/ui-redesign/HANDOFF.md`、`docs/ui-redesign/REVIEW.md`、`docs/ui-redesign/shared/README.md`。用 `docs/ui-redesign/index.html` 定位预览与状态，用 `docs/ui-redesign/shots/` 对照截图。以当前源码核实行为和 API，设计稿的日期、数字、角色开关只供评审。

- 源稿 `docs/ui-redesign/pages/login.html`，预览 `docs/ui-redesign/preview/login.html`。
- 源稿 `docs/ui-redesign/pages/profile.html`，预览 `docs/ui-redesign/preview/profile.html`。
- 源稿 `docs/ui-redesign/pages/fallback.html`，预览 `docs/ui-redesign/preview/fallback.html`。
- 说明 `docs/ui-redesign/pages/auth.notes.md`。逐项核对第 6–9 节的现有功能、字段、降级和待确认项。

## 文件边界

只允许修改以下文件，直接阅读其引用的现有类型、请求方法和权限逻辑。

- `apps/admin/src/layouts/auth.vue`
- `apps/admin/src/views/_core/authentication/login.vue`
- `apps/admin/src/views/_core/profile/index.vue`
- `apps/admin/src/views/_core/profile/base-setting.vue`
- `apps/admin/src/views/_core/profile/password-setting.vue`
- `apps/admin/src/views/_core/fallback/forbidden.vue`
- `apps/admin/src/views/_core/fallback/not-found.vue`
- `apps/admin/src/views/_core/fallback/internal-error.vue`
- `apps/admin/src/views/_core/fallback/offline.vue`

## 通用约束

- 使用 A0 的 `apps/admin/src/components/starpivot/`、`apps/admin/src/styles/starpivot.css`、`apps/admin/src/api/uploader.ts` 和现有 Vue 3、TypeScript、Element Plus。业务专用样式限本页，颜色只取共享变量。禁止复制评审条、静态壳层、模拟计时、固定画布和示例 API 数据。
- 列表和表单若启用 KeepAlive，必须实现 `onActivated` 刷新并合并重复请求，停用时清理监听和轮询。保留编辑草稿，刷新成功才更新页头时间。每个页头最多一个主按钮，中文展示角色、状态与未知值。表格长文本及错误列必须单行截断并开启 `show-overflow-tooltip`，提示内容同样脱敏。
- 不改上述白名单以外的文件，包括共享组件、API、全局样式、路由、布局公共部分、其他页面、`apps/server/`、`packages/`、根配置、依赖和设计稿。发现公共契约缺口交 A0 处理，先完成其余独立工作，不另建平行实现。

## 本次任务

1. **结构**　登录独立居中、表单内提示，不加注册入口。个人中心用 280px 身份卡和基本设置、修改密码两页签。共用整页错误组件呈现 403、404、500 和离线，离线独立无壳。
2. **组件**　优先复用 SpPanel、SpPageHead、SpSecretField、SpStatusTag、SpNotice、SpState。具体契约见 HANDOFF 第 3 节。
3. **数据与交互**　保留 authLogin、原有回跳和防重复提交，凭据失败保留账号清空密码。限流只用服务端依据。个人中心按 normalizeAvatarUrl 约束本地头像，保留密码必填、至少 6 位和两次一致校验，强度只提示。先核实 api/core/user.ts 三个读写入口，缺失按 B30 降级。异常页重试以实际请求结果为准。
4. **切回与展示**　个人中心 onActivated 刷新身份并保护未保存草稿，切回基本设置清密码。角色标签中文，错误脱敏，表格若有长列则单行提示，表单错误保留可读的完整说明。
5. **数据不足**　缺口按 HANDOFF 第 6 节 B29–B30 降级。A0 负责路由和用户菜单。不要改 coming-soon、通知和安全示例页，也不要用本地成功提示代替真实保存。不改后端，不变更业务算法、金额精度、权限及写入协议。

## 逐项复核

- login　默认（`default`）、聚焦（`focus`）、凭据错误（`error`）、登录中（`loading`）、受限·需后端支持（`limited`）、网关异常（`gateway`）。
- profile　基本设置（`default`）、保存成功（`saved`）、密码校验出错（`invalid`）。
- fallback　404（`e404`）、403（`e403`）、500（`e500`）、离线（`offline`）。

检查登录聚焦、失败、加载和限流，个人中心三种供应商层级与管理员、头像回退、密码错误及返回焦点。核对四种错误页、返回首页与重试，匿名页面不得泄露受保护菜单。覆盖适用角色，按预览工具条选择状态，真实应用用独立测试会话和等价操作复现。接口未支持的成功态只在隔离模拟下比较，同时验证实际降级。

## 验收、门禁与提交

- 本地调试按 `pnpm run dev`，使用隔离测试环境或合成响应，禁止连接生产做写入、触发真实交付或发送凭据。保留项目请求客户端、`X-Account-Uploader-Request: 1` 和隧道来源校验。日志、提示、错误和审计输出经过 `formatSafeText` 或 `redactSensitiveText`。不降低权限、不引入新依赖。
- 在真实 Vue 路由以 1280 和 1440 宽度分别截浅色、深色，逐张与同角色、同状态设计稿对比。排除评审工具条，记录首屏、横向滚动、浮层定位、键盘焦点及长文本差异，抽查 1920 和更宽布局。使用临时目录保存只含合成数据的对照图，汇报截图位置。模拟、真实接口、缺失能力分别列明，不把模拟成功当作实测。
- 从仓库根目录完整执行以下三项门禁，逐项报告退出结果。旧版 PowerShell 可依次执行三条，前一条成功再继续。

```sh
pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin
```

完成标准为与设计稿的截图对比通过、交互与约束逐项验证且门禁全部通过。未通过则修复本范围问题并重验，范围外问题列明文件、复现和影响。按关注点拆分提交，格式 `<type>(<scope>): <简洁中文说明>`，标题不超过 108 字符。只暂存授权文件，逐项检查暂存差异，不得提交 `.env`、`state/`、日志、凭据、`.session-cookie.json`、`.supplyhub-token.json` 或真实账号信息。不得推送或部署。交付改动文件、验证结果、差异及限制、提交号。
