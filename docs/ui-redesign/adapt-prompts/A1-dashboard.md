# 星枢 B 仪表台 · A1 数据大屏

你在 account-uploader-new 负责本页 Vue 适配。A0 已合入才开始修改。先核对公共组件实际导出与 A0 交接，入口为 `/dashboard`。

## 先读这些

全程使用中文。先读仓库 `AGENTS.md`，核对当前分支、HEAD、已有修改和任务依赖，保留他人工作。阅读 `docs/ui-redesign/DESIGN.md`、`docs/ui-redesign/HANDOFF.md`、`docs/ui-redesign/REVIEW.md`、`docs/ui-redesign/shared/README.md`。用 `docs/ui-redesign/index.html` 定位预览与状态，用 `docs/ui-redesign/shots/` 对照截图。以当前源码核实行为和 API，设计稿的日期、数字、角色开关只供评审。

- 源稿 `docs/ui-redesign/pages/dashboard.html`，预览 `docs/ui-redesign/preview/dashboard.html`。
- 说明 `docs/ui-redesign/pages/dashboard.notes.md`。逐项核对第 6–9 节的现有功能、字段、降级和待确认项。

## 文件边界

只允许修改以下文件，直接阅读其引用的现有类型、请求方法和权限逻辑。

- `apps/admin/src/views/dashboard/index.vue`

## 通用约束

- 使用 A0 的 `apps/admin/src/components/starpivot/`、`apps/admin/src/styles/starpivot.css`、`apps/admin/src/api/uploader.ts` 和现有 Vue 3、TypeScript、Element Plus。业务专用样式限本页，颜色只取共享变量。禁止复制评审条、静态壳层、模拟计时、固定画布和示例 API 数据。
- 列表和表单若启用 KeepAlive，必须实现 `onActivated` 刷新并合并重复请求，停用时清理监听和轮询。保留编辑草稿，刷新成功才更新页头时间。每个页头最多一个主按钮，中文展示角色、状态与未知值。表格长文本及错误列必须单行截断并开启 `show-overflow-tooltip`，提示内容同样脱敏。
- 不改上述白名单以外的文件，包括共享组件、API、全局样式、路由、布局公共部分、其他页面、`apps/server/`、`packages/`、根配置、依赖和设计稿。发现公共契约缺口交 A0 处理，先完成其余独立工作，不另建平行实现。

## 本次任务

1. **结构**　整合号池和消耗为同一个六档时段控件，角色范围放副标题。大号指标条下放授权分组表、双轴趋势和按请求数降序的模型排行，保留在途、容量和实时标记。
2. **组件**　优先复用 SpPageHead、SpNotice、SpMetrics、SpMeter、SpPanel、SpState。具体契约见 HANDOFF 第 3 节。
3. **数据与交互**　沿用 uploaderApi.getDashboard 和 @vben/plugins/echarts。分别处理管理员和供应商响应，区分即时可用 318 与含冷却的 339。只有确认包含关系才做减法。长窗分组回落要标清范围。需重新授权、已封禁分别跳 UploaderAccounts 的 status 查询。
4. **切回与展示**　onActivated 刷新快照和图表尺寸，避免重复监听 uploader:refresh。切主题重绘，停用暂停计时。分组、模型及错误列单行提示，状态用统一中文。
5. **数据不足**　缺口按 HANDOFF 第 6 节 B01–B04 降级。不改后端，不变更业务算法、金额精度、权限及写入协议。

## 逐项复核

- dashboard　默认（`default`）、无异常（`clean`）、高负载（`high`）、近 7 天（`week`）、加载中（`loading`）、上游离线（`offline`）、空号池（`empty`）、趋势图悬停（`hover`）。

核对两条跳转、90% 阈值、实时和历史口径、悬停时金额与轴单位、无异常隐藏提醒、离线旧快照时间。数据缺失时别绘制虚构趋势。覆盖适用角色，按预览工具条选择状态，真实应用用独立测试会话和等价操作复现。接口未支持的成功态只在隔离模拟下比较，同时验证实际降级。

## 验收、门禁与提交

- 本地调试按 `pnpm run dev`，使用隔离测试环境或合成响应，禁止连接生产做写入、触发真实交付或发送凭据。保留项目请求客户端、`X-Account-Uploader-Request: 1` 和隧道来源校验。日志、提示、错误和审计输出经过 `formatSafeText` 或 `redactSensitiveText`。不降低权限、不引入新依赖。
- 在真实 Vue 路由以 1280 和 1440 宽度分别截浅色、深色，逐张与同角色、同状态设计稿对比。排除评审工具条，记录首屏、横向滚动、浮层定位、键盘焦点及长文本差异，抽查 1920 和更宽布局。使用临时目录保存只含合成数据的对照图，汇报截图位置。模拟、真实接口、缺失能力分别列明，不把模拟成功当作实测。
- 从仓库根目录完整执行以下三项门禁，逐项报告退出结果。旧版 PowerShell 可依次执行三条，前一条成功再继续。

```sh
pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin
```

完成标准为与设计稿的截图对比通过、交互与约束逐项验证且门禁全部通过。未通过则修复本范围问题并重验，范围外问题列明文件、复现和影响。按关注点拆分提交，格式 `<type>(<scope>): <简洁中文说明>`，标题不超过 108 字符。只暂存授权文件，逐项检查暂存差异，不得提交 `.env`、`state/`、日志、凭据、`.session-cookie.json`、`.supplyhub-token.json` 或真实账号信息。不得推送或部署。交付改动文件、验证结果、差异及限制、提交号。
