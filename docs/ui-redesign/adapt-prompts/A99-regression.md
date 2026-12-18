# 星枢 B 仪表台 · A99 全量回归

你在 account-uploader-new 负责集成验收。核对 A0、A1–A10 的提交和公共兼容清理均已合入，记录当前基线与未合入项。缺项不能标为通过。

## 文件边界

只允许新建或更新 `docs/ui-redesign/ADAPT-REGRESSION.md` 与 `docs/ui-redesign/adapt-shots/` 下经过脱敏复核的对照图。保留 `shots/` 原始设计基线。不改设计源稿、预览、共享层、任务文件、`apps/`、`packages/`、后端、依赖和根配置。只记录并分派缺陷给对应负责人，修复后在新提交上重测。

## 逐页基准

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

## 验收矩阵

1. 在隔离环境运行集成后的 Vue 应用，每个有效组合使用独立会话。以浅色、深色 × 1280×900、1440×900 × 平台管理员、总代理、管理供应商、子供应商逐页比对默认态。管理员测 Supply Hub 开/关，其他身份核实菜单隐藏和直接访问拒绝，不能发起受限业务请求。下级供应商仅前三类可见，匿名登录和离线单列。用身份恢复或测试夹具实际驱动角色，不通过改评审 hash 代替鉴权。
2. 依总览 12 张页面卡的 93 个状态逐项核对。各状态至少选适用身份，按两宽两主题取证。没有真实接口的状态在隔离模拟下对比，并另验真实降级。另检组件和壳层。记录每项计划数、实际数、通过、失败、阻塞和不适用理由。不要用一张默认态代表全页。
3. 逐图比对同状态预览与 Vue，固定浏览器、时区、DPR 和测试数据。评审条和动态时刻单列。实测首屏页面不横滚、表格容器横滚、固定列不透底、单行长文本和错误列 show-overflow-tooltip、批量条可见、抽屉/确认框 Esc 与焦点恢复、颜色及中文状态角色。宽屏抽查 1920 与自适应。
4. 手动核对大屏两条异常跳转和徽标、交付 0/1/多条及重试、代理混合预检、供应商到用量带参、结算精度、FAQ 安全关键字、两供应页连接同步、个人中心和异常恢复。检查切身份清缓存、KeepAlive onActivated、路由参数变化、轮询停用、刷新失败旧数据标记。B01–B30 分别写清是否已联调、降级与待办。
5. 报告逐行记录页面、状态、身份、开关、主题、尺寸、数据来源、设计链接、实际截图、差异、严重度和负责人。文件名用页面、状态、身份别名、主题和宽度，禁止真实 ID。回归图存 adapt-shots，临时未脱敏材料不得纳入仓库。给出缺陷复现、结论依据与复测结果，阻塞时明确哪些范围未验。报告按文档关注点提交，示例 `docs(repo): 记录星枢界面适配回归结果`。

## 验收、门禁与提交

- 本地调试按 `pnpm run dev`，使用隔离测试环境或合成响应，禁止连接生产做写入、触发真实交付或发送凭据。保留项目请求客户端、`X-Account-Uploader-Request: 1` 和隧道来源校验。日志、提示、错误和审计输出经过 `formatSafeText` 或 `redactSensitiveText`。不降低权限、不引入新依赖。
- 在真实 Vue 路由以 1280 和 1440 宽度分别截浅色、深色，逐张与同角色、同状态设计稿对比。排除评审工具条，记录首屏、横向滚动、浮层定位、键盘焦点及长文本差异，抽查 1920 和更宽布局。将复核过的合成数据截图存入指定目录并从报告相对链接。模拟、真实接口、缺失能力分别列明，不把模拟成功当作实测。
- 从仓库根目录完整执行以下三项门禁，逐项报告退出结果。旧版 PowerShell 可依次执行三条，前一条成功再继续。

```sh
pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin
```

完成标准为与设计稿的截图对比通过、交互与约束逐项验证且门禁全部通过。未通过则如实记录并交原会话修复，列明文件、复现和影响。按关注点拆分提交，格式 `<type>(<scope>): <简洁中文说明>`，标题不超过 108 字符。只暂存授权文件，逐项检查暂存差异，不得提交 `.env`、`state/`、日志、凭据、`.session-cookie.json`、`.supplyhub-token.json` 或真实账号信息。不得推送或部署。交付改动文件、验证结果、差异及限制、提交号。
