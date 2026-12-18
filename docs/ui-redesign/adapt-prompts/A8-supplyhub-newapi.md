# 星枢 B 仪表台 · A8 Supply Hub · API Key 渠道

你在 account-uploader-new 负责本页 Vue 适配。A0 已合入才开始修改。先核对公共组件实际导出与 A0 交接，入口为 `/supplyhub/newapi`。

## 先读这些

全程使用中文。先读仓库 `AGENTS.md`，核对当前分支、HEAD、已有修改和任务依赖，保留他人工作。阅读 `docs/ui-redesign/DESIGN.md`、`docs/ui-redesign/HANDOFF.md`、`docs/ui-redesign/REVIEW.md`、`docs/ui-redesign/shared/README.md`。用 `docs/ui-redesign/index.html` 定位预览与状态，用 `docs/ui-redesign/shots/` 对照截图。以当前源码核实行为和 API，设计稿的日期、数字、角色开关只供评审。

- 源稿 `docs/ui-redesign/pages/supplyhub-newapi.html`，预览 `docs/ui-redesign/preview/supplyhub-newapi.html`。
- 说明 `docs/ui-redesign/pages/supplyhub-newapi.notes.md`。逐项核对第 6–9 节的现有功能、字段、降级和待确认项。

## 文件边界

只允许修改以下文件，直接阅读其引用的现有类型、请求方法和权限逻辑。

- `apps/admin/src/views/supplyhub/newapi.vue`

## 通用约束

- 使用 A0 的 `apps/admin/src/components/starpivot/`、`apps/admin/src/styles/starpivot.css`、`apps/admin/src/api/uploader.ts` 和现有 Vue 3、TypeScript、Element Plus。业务专用样式限本页，颜色只取共享变量。禁止复制评审条、静态壳层、模拟计时、固定画布和示例 API 数据。
- 列表和表单若启用 KeepAlive，必须实现 `onActivated` 刷新并合并重复请求，停用时清理监听和轮询。保留编辑草稿，刷新成功才更新页头时间。每个页头最多一个主按钮，中文展示角色、状态与未知值。表格长文本及错误列必须单行截断并开启 `show-overflow-tooltip`，提示内容同样脱敏。
- 不改上述白名单以外的文件，包括共享组件、API、全局样式、路由、布局公共部分、其他页面、`apps/server/`、`packages/`、根配置、依赖和设计稿。发现公共契约缺口交 A0 处理，先完成其余独立工作，不另建平行实现。

## 本次任务

1. **结构**　沿用 A7 供应页头，增加 24/72/168 小时选择和跨页签指标。渠道、站点、任务、API Key 资源四区，探测弹窗、测速行内反馈、启停开关、失败任务重试、新增资源抽屉。
2. **组件**　优先复用 SpPageHead、SpConnection、SpNotice、SpMetrics、SpPanel、SpStatusTabs、SpStatusTag、SpInlineResult、SpConfirm、SpDrawer、SpSecretField、SpState。具体契约见 HANDOFF 第 3 节。
3. **数据与交互**　仅授权管理员且功能开启才调 supplyHubApi.getNewApiDashboard(hours)。对 probeChannel、testSite 按行 id 隔离加载与回执。停用确认，启停失败回滚，retryTask 成功后重查。getNewApiOptions 随协议更新，createResource 提交 site_ids、模型和密钥等字段，仅 Azure 携带非空 azure_api_version。
4. **切回与展示**　onActivated 更新连接和当前窗口，旧请求不得覆盖新结果。任务、站点、错误列脱敏单行提示。协议显示产品名，启停与任务用中文。关闭或提交后清理密钥。
5. **数据不足**　缺口按 HANDOFF 第 6 节 B26–B28 降级。对照另一张 Supply Hub 预览，标题、连接、页签和离线条保持一致，另一页只读。不改后端，不变更业务算法、金额精度、权限及写入协议。

## 逐项复核

- supplyhub-newapi　渠道（`default`）、探测成功（`probe-ok`）、探测失败（`probe-fail`）、测速中（`testing`）、同步失败（`tasks`）、资源列表（`resources`）、新增 Azure（`azure`）、校验出错（`invalid`）、未连接（`offline`）、无渠道（`empty`）。

验证离线重连、开关取消、探测只收到回执、探测失败、测速并发、协议切换移除旧字段、模型粘贴去重和站点数缺失。非管理员无菜单、无请求。覆盖适用角色，按预览工具条选择状态，真实应用用独立测试会话和等价操作复现。接口未支持的成功态只在隔离模拟下比较，同时验证实际降级。

## 验收、门禁与提交

- 本地调试按 `pnpm run dev`，使用隔离测试环境或合成响应，禁止连接生产做写入、触发真实交付或发送凭据。保留项目请求客户端、`X-Account-Uploader-Request: 1` 和隧道来源校验。日志、提示、错误和审计输出经过 `formatSafeText` 或 `redactSensitiveText`。不降低权限、不引入新依赖。
- 在真实 Vue 路由以 1280 和 1440 宽度分别截浅色、深色，逐张与同角色、同状态设计稿对比。排除评审工具条，记录首屏、横向滚动、浮层定位、键盘焦点及长文本差异，抽查 1920 和更宽布局。使用临时目录保存只含合成数据的对照图，汇报截图位置。模拟、真实接口、缺失能力分别列明，不把模拟成功当作实测。
- 从仓库根目录完整执行以下三项门禁，逐项报告退出结果。旧版 PowerShell 可依次执行三条，前一条成功再继续。

```sh
pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin
```

完成标准为与设计稿的截图对比通过、交互与约束逐项验证且门禁全部通过。未通过则修复本范围问题并重验，范围外问题列明文件、复现和影响。按关注点拆分提交，格式 `<type>(<scope>): <简洁中文说明>`，标题不超过 108 字符。只暂存授权文件，逐项检查暂存差异，不得提交 `.env`、`state/`、日志、凭据、`.session-cookie.json`、`.supplyhub-token.json` 或真实账号信息。不得推送或部署。交付改动文件、验证结果、差异及限制、提交号。
