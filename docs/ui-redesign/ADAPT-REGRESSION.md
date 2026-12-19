# 星枢 B 仪表台 · A99 集成复测

**结论仍为未通过。** 2026-12-19 在 `main` 的 `9b81502a0c35afbc92b993855a22244d14d7ff84` 重新取证 708 项，**692 项通过、8 项失败、8 项阻塞**。三项前端门禁、G1、G2、D1–D5 原复现点均通过。未配置上游时，账号池和用量仍会在页内中文重试提示之外弹出同因消息，记为 D6。个人中心仍为只读，B30 两个目标态不可达。以上结论只覆盖本地隔离验收。

| 本轮重点 | 复测结果 | 示例证据 |
| --- | --- | --- |
| G2 | 前次阻塞的 80 项按内容和壳层分别对照，全部通过 | [管理供应商页面](adapt-shots/dashboard-default-manager-on-dark-1280.webp) · [同身份壳层](preview/shell.html#dark/manager/default/1280) |
| 换代理、行菜单、轻提示 | 前次 12 项从通过改判为失败，本轮修复后 12 项通过，另补 8 项警告和错误 | [换代理](adapt-shots/accounts-proxy-admin-on-light-1280.webp) · [行菜单](adapt-shots/accounts-menu-admin-on-dark-1440.webp) · [警告](adapt-shots/components-toast-warning-admin-on-dark-1280.webp) · [错误](adapt-shots/components-toast-error-admin-on-light-1440.webp) |
| D6 · A2、A5，A0 配合 | 各页冷启动 4 项仍有重复反馈，独立主请求失败与重试均通过 | [账号池](adapt-shots/accounts-cold-admin-on-dark-1440.png) · [用量](adapt-shots/usage-cold-admin-on-light-1280.png) |
| B30 · A10、后端 | 资料查询 404，代码固定只读，8 项保持阻塞 | [保存目标](adapt-shots/profile-saved-admin-on-light-1280.webp) · [密码校验目标](adapt-shots/profile-invalid-admin-on-dark-1440.webp) |

[基线与门禁](#基线与门禁) · [覆盖统计](#覆盖统计) · [缺陷与复测](#缺陷与复测) · [交互实测](#交互实测) · [接口清单](#接口清单) · [逐状态统计](#逐状态统计) · [逐图记录](#逐图记录)

## 基线与门禁

以 [任务书](adapt-prompts/A99-regression.md)、[总览](index.html)、[设计规范](DESIGN.md)、[交接清单](HANDOFF.md)、[静态复核](REVIEW.md)、[共享层](shared/README.md) 及逐页源稿、说明为准。上次测试基线为 `aedb55a`，原报告与历史图片保存在 `7626dfa`。本轮开始时工作区干净，`main` 领先本地 `origin/main`（`7e56774`）26 个提交，未联网更新远端。按 Git 祖先和实际改动核对，下列修复均已进入测试基线。

| 任务 | 基线内提交 | 合入情况 |
| --- | --- | --- |
| 设计交接 | `2b8c570` | 已合入 |
| A0 | `a3641c4`、`3692d83`、`429f609` | 中文状态与身份、组件和主题、权限壳层已合入 |
| A1 | `ea6bda8` | 数据大屏已合入 |
| A2 | `95e406c` | 账号池已合入 |
| A3 | `265d99d` | 交付已合入 |
| A4 | `aedb55a` | 代理管理已合入 |
| A5 | `438aab1` | 供给用量已合入 |
| A6 | `ba4b2ad` | 下级供应商已合入 |
| A7 | `a10969e` | 账号供应已合入 |
| A8 | `ac0e0bf` | 渠道与资源已合入 |
| A9 | `e976113` | 常见问题已合入 |
| A10 | `311d428`、`da61884`、`5b6bdb6` | 登录、个人中心、异常恢复已合入 |
| 上轮回归 | `7626dfa` | 保留前次证据，可按原文件路径从该提交查阅 |
| A0 公共清理 | `7b30b61` | 删除过渡变量并迁移残留引用 |
| A0、A10 等 | `64d5ccc` | 相同消息合并、登录错误交给页面、后台计数与连接查询静默 |
| A0 行菜单与提示 | `1f6c22a` | 行图标、宽度和顶栏浮层避让 |
| A0、A2、A5、A6 | `d62135c` | 加载错误统一中文描述 |
| A7 | `79f2412` | 账号供应按列表采样区分未读取与成功空列表 |
| A5、A6 | `f5378a7` | 用量主请求及下级供应商页改为页内重试 |
| A2 | `64b2012`、`43eb182` | 账号列表与计数错误处理、换代理自动聚焦展开 |
| A4 | `9b81502` | 行删除、批量删除和备用焦点恢复 |

**G1 通过。** 从原基线提取 26 个过渡变量名，在当前 `apps/admin/src` 按完整标识符检索，旧定义和引用均为 0。核查 [公共刷新](../../apps/admin/src/components/starpivot/usePageRefresh.ts#L27) 的激活保护、监听移除和中止，以及 [连接状态](../../apps/admin/src/components/starpivot/useGatewayStatus.ts#L107) 的定时器清理。九页切换未见主请求重复，设备轮询离开后停止。与上轮相比 `apps/server` 未修改。

| 根目录执行顺序 | 退出码 | 依据 |
| --- | --- | --- |
| `pnpm exec eslint apps/admin/src` | 0 | ESLint 通过 |
| `pnpm --filter @uploader/admin typecheck` | 0 | 前端类型检查通过 |
| `pnpm run build:admin` | 0 | 默认构建完成，4.30 秒，用于关闭 Supply Hub |
| 附加构建，设置 `VITE_ENABLE_SUPPLYHUB=true` 后在管理端执行 `vite build --mode production`，输出到临时目录 | 0 | 开启 Supply Hub 的产物，5.28 秒 |

本轮按 `pnpm run dev` 调试。Windows 初次无法识别 `DISABLE_STATIC_ADMIN` 行内赋值，退出 1。仅为本次进程使用 pnpm 的 shell 模拟、回环绑定和独立空配置。重试后 Vite 19890 及 Nest 19891 就绪，首页 200，经 Vite 带请求标记访问 `/api/status` 返回 200，确认未配置、未连接。已停止本次进程树。截图使用重新构建的前端和独立测试上下文。

**环境边界。** 上次报告记录的 5778 只读探测不参与本轮，未复用已有用户服务。测试不发送真实凭据，不修改来源校验，不连接生产写入，不触发真实交付、授权、代理导入、探测、改密或结算。未验外网隧道，不推送或部署。

## 覆盖统计

| 范围 | 计划 | 实际取证 | 通过 | 失败 | 阻塞 | 不适用或限制 |
| --- | --- | --- | --- | --- | --- | --- |
| 默认 | 188 | 188 | 188 | 0 | 0 | 登录匿名，404 代表异常页，按 G2 分区对照 |
| 状态 | 320 | 320 | 312 | 0 | 8 | 除默认和独立离线外的 80 态 |
| 离线 | 4 | 4 | 4 | 0 | 0 | 只验无壳层的已登录会话，匿名直达走守卫 |
| 拒绝 | 36 | 36 | 36 | 0 | 0 | 受限页正常内容不适用，只判守卫和请求 |
| 公共 | 52 | 52 | 52 | 0 | 0 | 仅比较相应公共区域，非整张组件陈列页 |
| 宽屏 | 48 | 48 | 48 | 0 | 0 | 每页一种适用身份，另两档宽度 |
| 无配置冷启动 | 36 | 36 | 28 | 8 | 0 | 9 页真实隔离 GET，未配上游 |
| 刷新失败 | 12 | 12 | 12 | 0 | 0 | 3 页由成功改为 503 |
| 字段缺失 | 8 | 8 | 8 | 0 | 0 | 大屏与用量主动缺字段 |
| 单行删除与退出 | 4 | 4 | 4 | 0 | 0 | 单行确认关闭后的焦点 |
| 总计 | 708 | 708 | 692 | 8 | 8 | 每张图片只计一次 |

**与前次的关系。** 原报告记录 548 通过、64 失败、88 阻塞。单独订正三个误判后，原基线为 536 通过、76 失败、88 阻塞。此次对这 700 项重新执行，其中 684 通过、8 失败、8 阻塞。再加 8 个轻提示新用例，共 708 项。每个截图组合只计一次，补充操作用于验证判定，不另加到分母。

**总览 93 态是上表子集。** 每态两宽两主题各一次，12 个首页状态占默认组 48 项，另有非首页 320 项和独立离线 4 项。372 项中，91 态共 364 项符合目标，另 2 态共 8 项只能取得只读替代证据。D6 的冷启动属于附加验证。

| 页面 | 状态数 | 计划 | 实际取证 | 通过 | 失败 | 阻塞 | 状态说明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 数据大屏 | 8 | 32 | 32 | 32 | 0 | 0 | [说明](pages/dashboard.notes.md) |
| 02 账号池 | 12 | 48 | 48 | 48 | 0 | 0 | [说明](pages/accounts.notes.md) |
| 03 交付 | 11 | 44 | 44 | 44 | 0 | 0 | [说明](pages/uploader.notes.md) |
| 04 代理管理 | 10 | 40 | 40 | 40 | 0 | 0 | [说明](pages/proxies.notes.md) |
| 05 供给用量 | 6 | 24 | 24 | 24 | 0 | 0 | [说明](pages/usage.notes.md) |
| 06 下级供应商 | 9 | 36 | 36 | 36 | 0 | 0 | [说明](pages/vendors.notes.md) |
| 07 账号供应 | 8 | 32 | 32 | 32 | 0 | 0 | [说明](pages/supplyhub-nevermore.notes.md) |
| 08 API Key 渠道 | 10 | 40 | 40 | 40 | 0 | 0 | [说明](pages/supplyhub-newapi.notes.md) |
| 09 常见问题 | 6 | 24 | 24 | 24 | 0 | 0 | [说明](pages/faq.notes.md) |
| 10 登录 | 6 | 24 | 24 | 24 | 0 | 0 | [说明](pages/auth.notes.md) |
| 10 个人中心 | 3 | 12 | 12 | 4 | 0 | 8 | [说明](pages/auth.notes.md) |
| 10 异常页 | 4 | 16 | 16 | 16 | 0 | 0 | [说明](pages/auth.notes.md) |
| 合计 | 93 | 372 | 372 | 364 | 0 | 8 | 不重复计入总数 |

- 7 个共用页面和 404 各测管理员开关两档及三类供应商。下级供应商少一个子供应商，两个供应页仅管理员开启时有正常页，另有匿名登录。共 47 种默认组合乘 4。交付首页按总览从解析预览开始，刚进入的空白页另测。
- 拒绝共 9 种组合乘 4。子供应商直达下级供应商，三类供应商和关闭开关的管理员分别直达两个供应页。正常业务内容不适用，全部核对菜单、404 和请求。供应商使用开关开启的构建验证权限。登录页不套用已登录身份，离线按路由守卫单列。
- 公共层按 [组件预览](preview/components.html) 5 种场景拆为 7 项，包含成功、警告、错误三种提示。另按 [壳层预览](preview/shell.html) 6 种组合验证，两宽两主题共 52 项。应用没有组件陈列路由，使用业务页中的实际组件。宽屏为每页 1920 和自适应 2560 各两主题，高度均为 900。
- 通过只覆盖该行的展示、权限或降级目标。B01–B30 的真实上游联调不计入图片通过数。

### G2 分区对照

按本次确认的规则，184 个带壳层的默认态分别链接页面稿与同身份壳层稿，页面内容和壳层均合格才判通过。前次阻塞的 80 项分为以下三组，均重新建立独立身份会话并重拍。

| 前次缺少的整页组合 | 项数 | 内容基准 | 壳层及权限核对 |
| --- | --- | --- | --- |
| 管理员关闭 Supply Hub | 36 | 9 页沿用管理员内容 | 管理员壳层布局不变，按构建开关隐藏供应入口，连接数为 1/1，两个供应页直达拒绝另验 |
| 管理供应商 | 36 | 9 页按同类供应商版式，404 用共用正文 | 使用管理供应商壳层，保留下级供应商、隐藏 Supply Hub，角色显示管理供应商，连接数 1/1 |
| 总代理和子供应商的 404 | 8 | 共用 404 正文和返回按钮 | 分别按总代理和子供应商的壳层，后者无下级供应商菜单 |

管理供应商和总代理的权限、名称、可操作对象仍由真实路由及夹具身份决定。403 稿链接的角色段固定管理员，源稿内部选用总代理，应用相应使用总代理。全部 36 个受限直达仅判菜单与拒绝行为，未按正常业务页计数。

### 取证与读图

Playwright 驱动 Chromium 151.0.7922.34，中文、上海时区、DPR 1。每格新建浏览器上下文，时钟从北京时间 2026-12-18 16:42 开始运行。主题经页面按钮切换。浏览器只接受隔离测试域内的前端产物和拦截响应。测试登录返回管理员或三种供应商的角色、层级与管理权限，由应用执行会话建立和动态路由。没有用评审地址改变应用权限。

- **对照图左为预览，右为 Vue。** 对照 [原始设计截图](shots/) 116 张及各页说明，按状态重绘 524 个唯一预览。读取静态预览实际主题、身份、状态，按评审条 56、81、99 或 125 px 增高窗口后裁去工具条。每侧保留同尺寸首屏，横向拼接为 WebP。附加 60 张为单幅应用 PNG，链接指向最相近稿，仅评价指定操作或降级。原设计图未改动。
- 图像编码前按同坐标 RGB 任一通道绝对差大于 32 统计像素差异率。带壳层的默认态两列数值依次为内容区、壳层。内容区从 x=224、y=52 起与页面预览比较，其余区域与独立壳层预览比较。原 G2 的内容区为 0.1% 至 10.1%，壳层为 2.8% 至 4.2%。其他行保留整图差异率。差异率辅助定位，最终结合逐对缩览、重点原图、身份、文本、位置和请求判断。
- 应用保留登录水印、默认本地头像、实际图标与系统字体。自动刷新初始为未开启，稿件示例为 30 分钟。更新时刻、倒数、动态图表和动画进度随采样变化，未把演示日期、姓名、金额或数量作为线上事实。列表行仅给固定样本，分页总数和时间查询单独核参，不能用样本核账。
- 648 组对照记录到 4572 次项目客户端 API 请求尝试，包含刻意挂起的加载状态。缺少 `X-Account-Uploader-Request: 1`、受限业务调用、外部请求及页面脚本报错均为 0。只保存设计样例、虚构身份、保留示例域名与文档地址、无效演示码及隔离配置空值场景。错误和输出经 `formatSafeText` 或 `redactSensitiveText` 处理，复核表单遮罩及可见文字。未收录原始响应、临时脚本或日志。

### 真实降级与模拟边界

使用本地已有 `apps/server/dist` 的 `createNestApp` 以开发模式在回环随机端口运行，清空上游凭据与持久化存储并隔离上游地址。先验证两类连接均未配置。直读 `/api/auth/me` 返回 200 和开发管理员，`/api/status` 及 `/api/supplyhub/status` 均为 200 且未配置、未连接，`/api/user/info` 返回 404。大屏、账号、代理、供应商、用量概览与流水、Nevermore 和 NewAPI 仪表查询均返回 503。未重新构建后端。

36 张冷启动图中，登录由夹具提供，随后 GET 只转至上述隔离 Nest，真实开发身份和合成页头昵称可能不同。两供应页根据离线状态跳过业务读取，直接探测 503 与页面主动跳过分开判断。其余响应由夹具控制，包含前端提交形态、授权回调、倒计时、失败重试和重连。成功写入、真实会话安全、上游账实与部署均未验收。

## 缺陷与复测

### 复测顺序

先验证 G1、九个修复提交和前端门禁，再复测真实隔离网关的冷启动、刷新失败、D1–D5、36 个拒绝组合及跨页交互，随后完成公共层影响下的全矩阵、G2 分区对照和三处改判。B30 复查了只读状态与接口可用性，仍无可达写入表单。

### D1 至 D5 复测结果

| 原问题和负责人 | 新基线复现步骤与结果 | 判定 |
| --- | --- | --- |
| D1 高 · A0、A2 并行 503 堆叠 | 清空上游配置后首次进入九页。原 [账号池](adapt-shots/accounts-cold-admin-on-light-1280.png) 11 次失败从 11 条全局错误降为 1 条。用量 5 次失败也仅弹 1 条。大屏、交付、代理各 1 条，供应商、两供应页和个人中心各 0 条。36 项均无多条全局堆叠，未出现配置变量名称。 | 堆叠已消除，跨区域重复提示见 D6 |
| D2 中 · A2、A5、A6 请求库英文错误 | [账号池](adapt-shots/accounts-refresh-admin-on-dark-1280.png)、[用量](adapt-shots/usage-refresh-admin-on-light-1440.png)、[供应商](adapt-shots/vendors-refresh-admin-on-dark-1440.png) 首次无配置和加载后改为 503，共 24 项未见英文请求错误。12 项刷新均保留上次成功标记，显示中文原因与重试，全局消息为 0。再恢复响应点击重试，三页错误与旧标记均消失。 | 通过 |
| D3 中 · A7 未取数却显示零条快照 | [首次离线](adapt-shots/supplyhub-nevermore-cold-admin-on-light-1280.png) 4 项都没有发账号列表请求，显示“暂无可用快照”，无“本页快照”及“暂无匹配账号”。另用合成响应成功读取空列表或 8 条记录后再离线，8 次均按实际条数附 16:42 采样时间，重连后恢复正常。 | 通过 |
| D4 中 · A4 代理单行删除焦点丢失 | [删除确认](adapt-shots/proxies-rowdelete-admin-on-dark-1440.png) 按 Esc，4 项由原先落到正文改回原行“更多操作”。另每种尺寸和主题分别验证取消回原行、批量退出回“批量删除”、弹窗打开后刷新移除目标行时回搜索框。均未确认删除。 | 通过 |
| D5 中 · A0、A10 登录重复提示 | 模拟 [401](adapt-shots/login-error-anon-on-light-1280.webp)、[429](adapt-shots/login-limited-anon-on-dark-1440.webp)、[503](adapt-shots/login-gateway-anon-on-light-1440.webp)。12 项均只有页内错误，全局消息 0，密码已清空、焦点在密码框。429 按响应剩余秒数递减。 | 通过 |

相关实现见 [公共错误去重](../../apps/admin/src/api/request.ts#L99)、[账号池主列表](../../apps/admin/src/views/accounts/index.vue#L352)、[用量主请求](../../apps/admin/src/views/usage/index.vue#L261)、[供应商列表](../../apps/admin/src/views/vendors/index.vue#L309)、[账号快照](../../apps/admin/src/views/supplyhub/nevermore.vue#L1119)、[代理焦点恢复](../../apps/admin/src/views/proxies/index.vue#L246) 及 [登录错误处理](../../apps/admin/src/views/_core/authentication/login.vue#L73)。

### D6 · 中 · 辅助请求和页内提示重复报告同一配置故障

**交 A2、A5，A0 配合。** 这是前述两个页面在所有依赖同时失败时的残留问题。D1 统计同屏重复的全局消息，D2 检查英文文案。D6 按本次修复明确的“加载失败仅显示页内中文重试提示”复核同一故障是否同时出现在两个位置。两页各 4 项失败，在总计中只记一次。

1. 隔离网关不配置上游，全新平台管理员会话直接打开 [账号池](adapt-shots/accounts-cold-admin-on-light-1280.png) 或 [供给用量](adapt-shots/usage-cold-admin-on-dark-1440.png)。页内有“上游连接尚未配置，请联系管理员配置后重试。”与重试按钮，顶端仍有 1 条相同或同义提示。筛选和重试不再被长串错误遮挡，但同一原因仍显示两次。
2. 1440 浅色下，分别只让账号主列表、用量概览、用量流水或下级供应商主列表返回 503，其他接口成功。四次均只有页内中文重试、无全局提示，恢复响应后点击重试成功。
3. 再分别只让账号池 [代理查询](../../apps/admin/src/views/accounts/index.vue#L271)、[选项查询](../../apps/admin/src/views/accounts/index.vue#L300) 或用量页 [供应商筛选查询](../../apps/admin/src/views/usage/index.vue#L138) 返回 503。三次均触发 1 条全局提示。这些辅助查询未沿用主列表的 `silentError`。[公共拦截器](../../apps/admin/src/api/request.ts#L123) 对可见全局消息去重，不知道页面是否已显示同一原因。

后续复测要分别覆盖主请求失败、仅辅助数据失败及两者同时失败。应保留可重试的中文页内说明，单独的辅助失败要能识别受影响功能，同因错误应只提示一次。待新提交后复测两宽两主题，并检查正常列表、登录及无关错误仍能反馈。

### 三处改判与轻提示补测

回看 `7626dfa` 的逐图记录和原对照图，以下三个状态各 4 项曾误判通过。上次的行菜单取错行，换代理只确认弹窗存在，轻提示只检查了浮层是否超出视口，漏检了与连接面板的交叠。以下按新基线分别重验。

| 目标 | 前次改判及依据 | 本轮结果 |
| --- | --- | --- |
| [换代理](adapt-shots/accounts-proxy-admin-on-light-1280.webp) · A2 | 改为失败。原图只有收起的选择框，[设计说明](pages/accounts.notes.md#L39) 要求展开节点搜索。 | 4/4 通过。通过行菜单进入，520 px 弹窗内搜索框自动获焦，480×276 px 列表展开，名称、中文状态和示例地址齐全。 |
| [行菜单](adapt-shots/accounts-menu-admin-on-dark-1440.webp) · A0、A2 | 改为失败。原图是普通首行，外框约 86 px，缺图标和封禁行建议。[设计说明](pages/accounts.notes.md#L37) 要求封禁行的归档建议与分隔后的删除。 | 4/4 通过。改用已封禁行，菜单内宽 168 px、外宽 170 px，6 个 15×15 px 图标齐全，含“归档（建议）”，分隔后“删除”使用危险色。 |
| [轻提示成功](adapt-shots/components-toast-admin-on-light-1280.webp) · A0 | 改为失败。原图全局成功消息压住连接面板标题，警告及错误未单独取证。 | 全部重连成功 4/4 通过。新增 [警告](adapt-shots/components-toast-warning-admin-on-light-1440.webp) 和 [错误](adapt-shots/components-toast-error-admin-on-dark-1280.webp) 各 4/4 通过。 |

- **换代理键盘路径。** [聚焦及展开逻辑](../../apps/admin/src/views/accounts/index.vue#L1532) 由弹窗打开事件驱动。行菜单、批量条及详情抽屉入口分别复核 4 次。空搜索时，第一次 Esc 收起候选列表，第二次关闭弹窗并恢复原触发器。从抽屉进入时保留抽屉。在有搜索词场景另测 4 次，输入“演示节点 4”仅余一项，先按一次 Esc 清空搜索，再按两次逐层退出。未提交代理更换。
- **轻提示触发。** 参照 [组件稿](preview/components.html#light/admin/toast/1280)，使用实际 [连接操作](../../apps/admin/src/components/starpivot/useGatewayStatus.ts#L94) 和大屏刷新。重连均成功、供应服务重连未确认、连接面板打开时大屏刷新返回 503，分别产生成功、警告、错误。12 项均校验实际类型、6 px 圆角、图标语义色及 [避让定位](../../apps/admin/src/styles/starpivot.css#L2882)。面板打开时提示左边缘 x=16，顶部 y=64，面板左边缘为 563 或 723 px。面板关闭并等待动画结束后，提示中心均回到内容区中点，偏差 0 px。
- **并发补测。** 另在四个宽度与主题组合中连续触发三种提示，顶部依次为 64、118、172 px，高均为 38 px，间距 16 px，未互相覆盖或压住连接面板。逐图记录的左稿一次展示三种类型，右侧分别取单一触发场景，堆叠由额外的浏览器几何读数验证。

### 未验范围与下一轮

B30 的 [保存成功](adapt-shots/profile-saved-admin-on-dark-1440.webp) 和 [密码校验出错](adapt-shots/profile-invalid-admin-on-light-1280.webp) 各 4 项只取得只读画面，A10 和后端需提供可用接口与可达表单。下一轮在修复提交上先重跑 D6 和 B30 可达项，再按改动范围回归三项门禁、权限与公共交互。A99 本次只更新报告和已复核图片，未改业务实现。

## 交互实测

以真实 Vue 路由在浏览器中逐步点击、输入、切换页面与键盘操作，同时读取地址、请求、控件和焦点。以下为隔离夹具结果，另列的网关 GET 除外。

| 范围 | 实测结果与边界 |
| --- | --- |
| 壳层与认证 | 四种身份分别重载，身份恢复各 1 次，中文层级和菜单符合权限，管理员深色重载保持。仅管理员开启时展示 Supply Hub，仅前三类可达下级供应商。管理员在交付页留草稿后退出，子供应商登录后交付为 0 条，未继承供应菜单。另从账号供应退出再以子供应商登录，落到大屏，回退无供应请求。 |
| 页面级布局 | 648 项文档横向超出量均为 0。616 项带外壳，展开侧栏 224 px、顶栏 52 px，折叠后可见侧栏和顶栏起点为 56 px。登录与独立离线共 32 项不套用该尺寸。1920 与 2560 共 48 项未见页面级横滚。 |
| 表格与遮挡 | 26 项出现表内横滚。1280 代理表实测 1127 对 998 px，滚至 129 px，右固定列左边缘保持 1149 px。168 项含固定单元格，未检出透明背景，选中行抽查无透底。164 项共 980 个溢出单元格均单行且有 Element Plus 的 `el-tooltip` 标记，代理长错误悬停可见末尾。此计数只覆盖实际发生截断的单元格。 |
| 浮层和批量条 | 28 项可见批量条，账号、代理、供应商主选中态均从 y=832 到 880。100 项有检测范围内的浮层，未见边界超出首屏。抽屉样例宽 560，确认、换代理与申诉弹窗分别为 420、520、640，日期面板 648×380。连接浮层与消息避让另见轻提示复测。 |
| 键盘 | 账号换代理及删除、代理导入及删除、供应商编辑及删除共 6 组乘 4。Tab 留在浮层、Esc 关闭共 24/24，返回原触发器 24/24，分层退出另见换代理复测。另抽查账号详情和申诉、供应任务明细、资源错误抽屉可退出。 |
| 主题与中文 | 按正文、表面、强调、成功、警告、危险顺序，浅色为 `#1c2230 #fff #2d5be3 #138a5c #b46f0a #c8373d`，深色为 `#e8eaee #181b21 #7393f7 #3dbe8b #e0a63a #ef6b6b`。四种身份均为中文，首屏未检出待查的原始角色和业务枚举。产品名、检索词与错误码单列，D2 的英文请求错误未再复现。 |
| A1 → A2 | 徽标 11，与已封禁 7 加需重新授权 4 对应。两条入口分别到 `/accounts?status=banned`、`/accounts?status=needs_auth`，选中项和列表条件一致。返回大屏两次后大屏主请求累计 3 次。零和缺总数时徽标均隐藏。 |
| 账号与金额 | 归档列表选择框和行操作数均为 0。在池金额提示为 0.0012 和 123 次，归档为 0.0012 和 8543 次，未将今日次数套给归档。 |
| 交付与代理 | 0 条禁用，两条重复只留一条走单条接口。4 行含 2 有效、1 重复、1 无效时发批量 2 条。倒序返回后按索引回填，仅失败 1 条时确认后走单条，两条都失败则确认后重发 2 条，回填不自动提交。选择选项中的首个演示节点后模拟单条成功，徽标查询从 2 次增到 4 次。 |
| 代理预检及供应预检 | 代理显式协议一条可用、一条不可用，默认确认禁用，导入请求 0。账号供应本地 2 条、服务端 1 条时阻止提交。由供应预检进入交付显示 0 条，回退未保留原敏感行或有效预检。 |
| 用量与供应商 | “查看用量”带选定 `vendor_id`，概览和流水参数相同。未知标识未请求用量。两页先选 17 日再选 11 日，取消不增加业务查询，应用提交 12 月 11 日到 17 日。昨日查询起止同为 17 日，显示关账状态未知。 |
| 比例与写保护 | 原始 0.123456 显示 12.3456%，输入 12.34567891% 时 100 美元预览为 12.35 美元。选 7 家可展开其余 2 家，批量写与删除均被阻止。未验证真实入账舍入或提交后精度。 |
| 常见问题 | 账号详情带失效或封禁关键词，交付失败帮助带 `invalid_grant`。`needs_auth` 和 `banned` 各命中 1 条中文结果，`429` 和 `[]<b>demo</b>` 为 0，未产生标记渲染。 |
| 两供应页 | 两页分别从 2/2 经推进 61 秒到 1/2，页内与顶栏同步。单次调用 `/supplyhub/reconnect` 后恢复 2/2。NewAPI 回执只标已触发，有 123 ms 的测量关闭弹窗后保留，重载消失。 |
| 个人中心 | 用户菜单进入后身份可读，保存按钮和 3 个密码输入均禁用。`profileApiAvailable=false` 固定于 [个人中心](../../apps/admin/src/views/_core/profile/index.vue#L24)，单改接口响应无法触发成功或密码校验，不以绕过开关代验。 |
| 异常恢复 | 403、未匹配地址的 404、500 均可返回大屏。总代理 403 返回仍为总代理。未登录直达 `/offline` 会重定向到登录且无保护菜单和业务调用。已登录独立离线页重试时，身份 503 仍停留，成功后回大屏，未重放写操作。 |

### 切页、旧数据与轮询

[公共刷新逻辑](../../apps/admin/src/components/starpivot/usePageRefresh.ts#L48) 在挂载和激活时启动，停用及卸载时停止。[常见问题](../../apps/admin/src/views/faq/index.vue#L178) 单独处理激活、停用与查询变化。[交付](../../apps/admin/src/views/uploader/index.vue#L807) 另处理恢复。大屏、账号、交付、代理、用量、供应商、两供应页和个人中心分别执行以下四步，主读取累计次数均为 **1 → 1 → 2 → 3**。

1. 首次进入，记录业务主请求，排除单条徽标查询。
2. 切至常见问题，派发 `uploader:refresh`，离开页未新增主请求。
3. 浏览器返回，原页面重新读取一次。
4. 再次刷新并让主请求返回 503，显示上次成功标记。用量清除不可用结果，标记不等于保留所有旧行。三页错误文案另见 D2。

设备授权等待 5.4 秒后轮询 1 次，离开到常见问题再过 12 秒仍为 1 次，返回再过 5.5 秒累计 2 次。模拟明确过期后显示停查及重新获取入口。以上验证了外部可见行为，未逐实例断定 Vue 是缓存激活还是重新挂载。

## 接口清单

依据 [HANDOFF 第 6 节](HANDOFF.md) 逐项列出接口约定和后续工作。下表的“未联调”指未贯通真实上游。只读网关的响应只证明本地路由和缺配置时的处理。约定列保留未覆盖的边界，实际观察以证据列为准。A9 使用本地内容，无新增接口。

| 编号 | 能力 | 真实上游联调 | 本轮证据与降级 | 缺能力时的约定 | 待办（原页面与后端） |
| --- | --- | --- | --- | --- | --- |
| B01 | 管理员自然日和分组时段 | 未联调 | 今日选择遇到 24 小时窗口后显示时段不可用，分组仅留实时采样 | 提示时段不可用，实时快照标明采样时间 | getDashboard 核实同日起止与北京时间，修正 normalizeAdminWindow，pool-sessions 支持时段并返回真实范围 |
| B02 | 管理员累计消耗及账号定义 | 未联调 | 累计缺失为横线，可调度数随快照，未验证真实包含关系 | 缺值为 —，未确认包含关系不减冷却 | 管理员聚合补 billingSummary，双方 accountSummary 区分暂停、需重新授权、可调度及其冷却子集 |
| B03 | 分段金额、今日 RPM | 未联调 | 有金额的桶可悬停，缺时段时图表不展示推算值，独立缺单序列未做穷举 | 缺哪条隐藏哪条，禁止按请求量分摊账单 | 返回各时间桶的金额、独立 RPM、粒度与时区 |
| B04 | 可选长窗分组和排行 | 未联调 | 近 7 天总量仍为 7 天，分组与排行明确回落今日，30 天真实聚合未验 | 分组和排行明确回落今日，其他区保持实选窗口 | 两角色补 7/30 天分组及全模型聚合，标注实际窗口 |
| B05 | 账号级冷却 | 未联调 | 样本无账号级截止时间，未展示臆测的倒计时 | 没有依据时隐藏倒计时，仅展示已知模型限制 | listAccounts 增加账号级冷却标识与截止时间 |
| B06 | 分模型请求数 | 未联调 | 明细缺模型级次数，整号提示另有 123 次，未验真实模型统计 | 显示 —，不复用整号总数 | 模型明细补请求数与统计窗口 |
| B07 | 归档原因 | 未联调 | 只读归档含有异常及空值，未验归档写入后回读 | 读已有脱敏异常，缺失为 — | 归档写入与查询保留脱敏原因 |
| B08 | 在池、归档跨页排序 | 未联调 | 在池与归档只核对现有列表，未作跨页排序承诺 | 隐藏未支持的排序，不暗示已全池排序 | 两个列表支持字段白名单、方向和 id 次序 |
| B09 | 可选一次取全池计数 | 未联调 | 按两类 total 展示 11，零或缺数隐藏，交付后重新取数，冷启动堆叠已消失 | 分状态查询 total，见第 2 节 | 按身份和平台返回各状态总数与采样时间 |
| B10 | 逐项实时进度 | 未联调 | 挂起批次仅展示处理中，响应返回后才展示结果 | 只展示处理中和最终结果 | onboardBatch 返回任务 id 和进度查询或推送 |
| B11 | 逐条耗时和错误分类 | 未联调 | 按索引还原逆序响应，缺耗时不补，已识别失效码可查帮助 | 隐去耗时，只给确定错误指引 | 结果项增加 duration_ms、error_code |
| B12 | 设备码到期 | 未联调 | 等待态无权威倒计时，过期终态停止，离页停轮询 | 隐藏倒计时，依权威终态停止 | deviceBegin/Poll 核实到期时间和过期状态 |
| B13 | 全范围状态和绑定数 | 未联调 | 列表 15 条与总数 120 分离，空汇总缺项显示横线 | 缺项为 —，不用当前页或差值补齐 | listProxies 返回未分页 summary，含 disabled、绑定账号数 |
| B14 | 共享、已绑定节点删除权限 | 未联调 | 无授权字段时未出现删除菜单入口，源码还检查来源，未验服务端拒绝 | 未明确允许的行禁删并从批量排除 | 返回行级 can_delete 和原因，删除时校验归属、绑定和版本 |
| B15 | 预检协议和混合批次一致性 | 未联调 | 显式协议的混合预检阻止默认导入，无真实写入 | 不能保证一致就阻止该批次，提示修正并重检，禁止擅自强制导入 | importProxies 支持 default_protocol 或预检凭据，定义 force=false 和逐项输入标识 |
| B16 | 账号、三段结算及单据同范围 | 未联调 | 缺账号、三段和单据分别提示，保留其余可用字段 | 缺项独立标注，首 25 条只作明细，禁止推算合计 | 补管理员概览，双方汇总和单据支持相同平台、时间、供应商及分页 |
| B17 | 自然日与关账 | 未联调 | 昨日传相同起止日期，未返回关账状态时标明未知 | 显示真实区间，禁止把 24 小时标成自然日或声称已关账 | 校验概览和流水同日查询，必要时修正窗口并返回真实关账状态 |
| B18 | 本人直供与授权范围 | 未联调 | 已知下级同时传给概览和流水，未知标识无用量请求，未验服务端归属 | 只列已授权且可查询的范围，拒绝未知 ID | 核对 actor、self_direct、vendor_id，服务端校验归属，按需增加本人范围 |
| B19 | 失败与空数据区分 | 未联调 | 空列表提示上游可能不可用，503 另报错，中文重试正常，供应商辅助查询另见 D6 | 空值附数据可用性提示，不能据此宣称零消费 | 透传管理员流水 404、概览部分失败的可用性标记 |
| B20 | 批量更新比例 | 未联调 | 7 家可试算，确认禁用，单条编辑可进入，未写入 | 未确认可保留字段前停用批改，复用单条编辑；部分失败逐行反馈 | batchUpdateVendorRate 按 id、revision 读原记录，仅改比例，返回逐项结果 |
| B21 | 跨页排序及汇总 | 未联调 | 列出已给汇总与本人直供，未验跨页或未过滤真实总数 | 关闭不支持的排序，省略无依据的辅助计数 | listVendors 分页前按数值稳定排序，返回未过滤总数、启停数及范围 |
| B22 | 删除影响 | 未联调 | 有账号数量提示，影响未定时禁用删除，未测级联写入 | 不承诺级联规则，影响无法判定时阻止提交 | 明确账号、下级、历史去向，按需提供删除影响预查 |
| B23 | 收益排序、类型分布 | 未联调 | 用不同类型返回值核对概览，首次离线已显示暂无可用快照 | 隐藏跨页排序，分类型取 total 并区分采样 | listNevermoreAccounts 透传排序与空值顺序，仪表可补同期类型聚合 |
| B24 | 逐行预检 | 未联调 | 本地有效 2 与服务端 1 不一致时停止，另验一致场景 | 本地解析与服务端计数分列，不一致暂停提交 | precheckBatchJob 补原行号、去重键、判定及跳过原因 |
| B25 | RT 历史及自助会话终态 | 未联调 | 无时间的历史未展示时间列，自助登录只验第二步，真实终态未验 | 无时间省略列，状态不明允许查询且不报成功 | rtExtractorRecords 核实时间和时区，selfLoginStatus 明确终态 |
| B26 | 探测和测速终值 | 未联调 | 仅回执显示已触发，终值为 123 ms 或脱敏超时，测速中无推测值 | 回执只标已触发，不用浏览器耗时 | probeChannel/testSite 返回结果、毫秒和脱敏原因，或任务 id 及查询 |
| B27 | 跨会话最近结果 | 未联调 | 关闭探测弹窗后同会话可见 123 ms，重载后清除 | 按身份、渠道或站点 id 在本次会话内展示 | 列表补最后结果和测量时刻或提供历史查询 |
| B28 | 资源站点数量 | 未联调 | 数组一个元素时为 1，删去站点数组且无计数时列隐藏 | 优先用数组长度或已知计数，两者皆无则隐藏列 | 列表核实 site_ids，缺少时建议提供计数 |
| B29 | 连续失败限流 | 未联调 | 401、429、503 均为合成，429 读取 60 秒后倒数到 59，仅页内提示，真实限流未验 | 只展示脱敏错误，不造 60 秒封禁 | 登录端实施限制，返回可判定错误与 Retry-After 等剩余时间 |
| B30 | 资料读写、改密与会话更新 | 未联调 | 隔离 Nest 身份 200，资料查询 404，前端开关固定关闭，保存及校验阻塞 | 使用 /api/auth/me 展示身份，desc 不当简介，缺写接口则只读，确认密码不发送 | 核实并补 GET /api/user/info、PUT /api/user/profile、POST /api/user/password，校验旧密码并支持保存回读 |

## 逐状态统计

每行对应总览一个状态，两宽两主题各一次。通过状态中的只读或禁用行为仅评价设计约定的降级，具体目标见逐图记录。

| 页面 | 目标状态 | 计划 | 实际取证 | 通过 | 失败 | 阻塞 | 口径 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 数据大屏 | 默认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 01 数据大屏 | 无异常 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 01 数据大屏 | 高负载 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 01 数据大屏 | 近 7 天 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 01 数据大屏 | 加载中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 01 数据大屏 | 上游离线 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 01 数据大屏 | 空号池 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 01 数据大屏 | 趋势图悬停 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 默认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 需重新授权 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 已封禁 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 已归档 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 多选 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 行菜单 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 账号明细 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 换代理 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 申诉 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 删除确认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 无结果 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 02 账号池 | 加载中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 解析预览 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 空白 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 可选设置 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 导入中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 部分失败 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 生成链接 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 等待回调 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 授权完成 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 设备验证 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 验证成功 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 03 交付 | 设备码过期 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 默认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 异常筛选 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 多选 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 单条检测中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 导入 · 粘贴或上传 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 导入 · 预检评分 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 导入 · 确认导入 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 删除确认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 空状态 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 04 代理管理 | 加载中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 05 供给用量 | 今日 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 05 供给用量 | 昨日 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 05 供给用量 | 供应商筛选 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 05 供给用量 | 自定义区间 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 05 供给用量 | 流水为空 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 05 供给用量 | 加载中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 默认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 只读 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 多选 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 批量设置 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 新增 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 编辑 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 删除确认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 空状态 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 06 下级供应商 | 加载中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | 概览默认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | 批量导入 · 已预检 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | 任务明细 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | 自助登录 · 第 2 步 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | RT 提取成功 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | 交付单校验失败 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | Supply Hub 未连接 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 07 账号供应 | 加载中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 渠道 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 探测成功 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 探测失败 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 测速中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 同步失败 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 资源列表 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 新增 Azure | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 校验出错 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 未连接 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 08 API Key 渠道 | 无渠道 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 09 常见问题 | 默认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 09 常见问题 | invalid_grant | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 09 常见问题 | 网络与代理 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 09 常见问题 | 无结果 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 09 常见问题 | 上号指引 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 09 常见问题 | 原因与评分 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 登录 | 默认 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 登录 | 聚焦 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 登录 | 凭据错误 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 登录 | 登录中 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 登录 | 受限·需后端支持 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 登录 | 网关异常 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 个人中心 | 基本设置 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 个人中心 | 保存成功 | 4 | 4 | 0 | 0 | 4 | B30，仅有只读证据 |
| 10 个人中心 | 密码校验出错 | 4 | 4 | 0 | 0 | 4 | B30，仅有只读证据 |
| 10 异常页 | 404 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 异常页 | 403 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 异常页 | 500 | 4 | 4 | 4 | 0 | 0 | 四格适用 |
| 10 异常页 | 离线 | 4 | 4 | 4 | 0 | 0 | 四格适用 |

## 逐图记录

下表各行均为单次独立取证。Hub 指编译时开关，供应商开启构建仍无访问权。“目标”表示左侧设计态无法在当前应用达成。“近似”只用于附加测试，“局部”只比较公共区域。表内浮层尺寸和滚动量单位为像素。每页默认态的末两档尺寸为宽屏抽查。

[大屏](#01-数据大屏) · [账号池](#02-账号池) · [交付](#03-交付) · [代理](#04-代理管理) · [用量](#05-供给用量) · [供应商](#06-下级供应商) · [账号供应](#07-账号供应) · [API Key 渠道](#08-api-key-渠道) · [常见问题](#09-常见问题) · [登录](#10-登录) · [个人中心](#10-个人中心) · [异常页](#10-异常页) · [组件](#公共组件) · [壳层](#壳层)

### 01 数据大屏

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/dashboard.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/dashboard-default-admin-on-light-1280.webp) | 9.7% / 4.1% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/dashboard.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/dashboard-default-admin-on-dark-1280.webp) | 9.8% / 4.3% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/dashboard.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/dashboard-default-admin-on-light-1440.webp) | 8.6% / 4.2% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/dashboard.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/dashboard-default-admin-on-dark-1440.webp) | 8.7% / 4.3% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/dashboard.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/dashboard-default-admin-off-light-1280.webp) | 9.7% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/dashboard.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/dashboard-default-admin-off-dark-1280.webp) | 9.8% / 4.1% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/dashboard.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/dashboard-default-admin-off-light-1440.webp) | 8.6% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/dashboard.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/dashboard-default-admin-off-dark-1440.webp) | 8.7% / 4.2% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/dashboard.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/dashboard-default-agent-on-light-1280.webp) | 9.7% / 3.6% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/dashboard.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/dashboard-default-agent-on-dark-1280.webp) | 9.8% / 3.7% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/dashboard.html#light/vendor/default) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/dashboard-default-agent-on-light-1440.webp) | 8.6% / 3.8% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/dashboard.html#dark/vendor/default) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/dashboard-default-agent-on-dark-1440.webp) | 8.7% / 3.9% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/dashboard.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/dashboard-default-manager-on-light-1280.webp) | 9.7% / 3.8% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/dashboard.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/dashboard-default-manager-on-dark-1280.webp) | 9.8% / 3.9% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/dashboard.html#light/vendor/default) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/dashboard-default-manager-on-light-1440.webp) | 8.6% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/dashboard.html#dark/vendor/default) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/dashboard-default-manager-on-dark-1440.webp) | 8.7% / 4.1% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A1 |
| 01 数据大屏 | 默认 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/dashboard.html#light/supplier/default/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/dashboard-default-standard-on-light-1280.webp) | 9.7% / 3.1% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/dashboard.html#dark/supplier/default/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/dashboard-default-standard-on-dark-1280.webp) | 9.8% / 3.1% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/dashboard.html#light/supplier/default) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/dashboard-default-standard-on-light-1440.webp) | 8.6% / 3.0% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/dashboard.html#dark/supplier/default) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/dashboard-default-standard-on-dark-1440.webp) | 8.7% / 3.0% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 无异常 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/dashboard.html#light/admin/clean/1280) | [左右对照](adapt-shots/dashboard-clean-admin-on-light-1280.webp) | 7.9% | 通过 | 告警条与侧栏数字均隐藏 | — | A1 |
| 01 数据大屏 | 无异常 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/dashboard.html#dark/admin/clean/1280) | [左右对照](adapt-shots/dashboard-clean-admin-on-dark-1280.webp) | 8.0% | 通过 | 告警条与侧栏数字均隐藏 | — | A1 |
| 01 数据大屏 | 无异常 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/dashboard.html#light/admin/clean) | [左右对照](adapt-shots/dashboard-clean-admin-on-light-1440.webp) | 7.3% | 通过 | 告警条与侧栏数字均隐藏 | — | A1 |
| 01 数据大屏 | 无异常 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/dashboard.html#dark/admin/clean) | [左右对照](adapt-shots/dashboard-clean-admin-on-dark-1440.webp) | 7.4% | 通过 | 告警条与侧栏数字均隐藏 | — | A1 |
| 01 数据大屏 | 高负载 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/dashboard.html#light/admin/high/1280) | [左右对照](adapt-shots/dashboard-high-admin-on-light-1280.webp) | 8.4% | 通过 | 在途 566，容量 600，负载升高 | — | A1 |
| 01 数据大屏 | 高负载 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/dashboard.html#dark/admin/high/1280) | [左右对照](adapt-shots/dashboard-high-admin-on-dark-1280.webp) | 8.6% | 通过 | 在途 566，容量 600，负载升高 | — | A1 |
| 01 数据大屏 | 高负载 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/dashboard.html#light/admin/high) | [左右对照](adapt-shots/dashboard-high-admin-on-light-1440.webp) | 7.7% | 通过 | 在途 566，容量 600，负载升高 | — | A1 |
| 01 数据大屏 | 高负载 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/dashboard.html#dark/admin/high) | [左右对照](adapt-shots/dashboard-high-admin-on-dark-1440.webp) | 7.8% | 通过 | 在途 566，容量 600，负载升高 | — | A1 |
| 01 数据大屏 | 近 7 天 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/dashboard.html#light/admin/week/1280) | [左右对照](adapt-shots/dashboard-week-admin-on-light-1280.webp) | 8.1% | 通过 | 近 7 天总量，分组和排行注明今日 | — | A1 |
| 01 数据大屏 | 近 7 天 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/dashboard.html#dark/admin/week/1280) | [左右对照](adapt-shots/dashboard-week-admin-on-dark-1280.webp) | 8.2% | 通过 | 近 7 天总量，分组和排行注明今日 | — | A1 |
| 01 数据大屏 | 近 7 天 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/dashboard.html#light/admin/week) | [左右对照](adapt-shots/dashboard-week-admin-on-light-1440.webp) | 7.3% | 通过 | 近 7 天总量，分组和排行注明今日 | — | A1 |
| 01 数据大屏 | 近 7 天 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/dashboard.html#dark/admin/week) | [左右对照](adapt-shots/dashboard-week-admin-on-dark-1440.webp) | 7.4% | 通过 | 近 7 天总量，分组和排行注明今日 | — | A1 |
| 01 数据大屏 | 加载中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/dashboard.html#light/admin/loading/1280) | [左右对照](adapt-shots/dashboard-loading-admin-on-light-1280.webp) | 1.2% | 通过 | 请求挂起，无成功时间 | — | A1 |
| 01 数据大屏 | 加载中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/dashboard.html#dark/admin/loading/1280) | [左右对照](adapt-shots/dashboard-loading-admin-on-dark-1280.webp) | 1.4% | 通过 | 请求挂起，无成功时间 | — | A1 |
| 01 数据大屏 | 加载中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/dashboard.html#light/admin/loading) | [左右对照](adapt-shots/dashboard-loading-admin-on-light-1440.webp) | 1.1% | 通过 | 请求挂起，无成功时间 | — | A1 |
| 01 数据大屏 | 加载中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/dashboard.html#dark/admin/loading) | [左右对照](adapt-shots/dashboard-loading-admin-on-dark-1440.webp) | 1.3% | 通过 | 请求挂起，无成功时间 | — | A1 |
| 01 数据大屏 | 上游离线 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/dashboard.html#light/admin/offline/1280) | [左右对照](adapt-shots/dashboard-offline-admin-on-light-1280.webp) | 7.6% | 通过 | 保留上次成功值，1/2，提供重连 | — | A1 |
| 01 数据大屏 | 上游离线 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/dashboard.html#dark/admin/offline/1280) | [左右对照](adapt-shots/dashboard-offline-admin-on-dark-1280.webp) | 7.6% | 通过 | 保留上次成功值，1/2，提供重连 | — | A1 |
| 01 数据大屏 | 上游离线 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/dashboard.html#light/admin/offline) | [左右对照](adapt-shots/dashboard-offline-admin-on-light-1440.webp) | 7.1% | 通过 | 保留上次成功值，1/2，提供重连 | — | A1 |
| 01 数据大屏 | 上游离线 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/dashboard.html#dark/admin/offline) | [左右对照](adapt-shots/dashboard-offline-admin-on-dark-1440.webp) | 7.0% | 通过 | 保留上次成功值，1/2，提供重连 | — | A1 |
| 01 数据大屏 | 空号池 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/dashboard.html#light/admin/empty/1280) | [左右对照](adapt-shots/dashboard-empty-admin-on-light-1280.webp) | 1.7% | 通过 | 空池引导去交付 | — | A1 |
| 01 数据大屏 | 空号池 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/dashboard.html#dark/admin/empty/1280) | [左右对照](adapt-shots/dashboard-empty-admin-on-dark-1280.webp) | 1.7% | 通过 | 空池引导去交付 | — | A1 |
| 01 数据大屏 | 空号池 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/dashboard.html#light/admin/empty) | [左右对照](adapt-shots/dashboard-empty-admin-on-light-1440.webp) | 1.5% | 通过 | 空池引导去交付 | — | A1 |
| 01 数据大屏 | 空号池 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/dashboard.html#dark/admin/empty) | [左右对照](adapt-shots/dashboard-empty-admin-on-dark-1440.webp) | 1.6% | 通过 | 空池引导去交付 | — | A1 |
| 01 数据大屏 | 趋势图悬停 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/dashboard.html#light/admin/hover/1280) | [左右对照](adapt-shots/dashboard-hover-admin-on-light-1280.webp) | 9.6% | 通过 | 悬停时间桶，金额与输入量取自样本 | — | A1 |
| 01 数据大屏 | 趋势图悬停 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/dashboard.html#dark/admin/hover/1280) | [左右对照](adapt-shots/dashboard-hover-admin-on-dark-1280.webp) | 9.7% | 通过 | 悬停时间桶，金额与输入量取自样本 | — | A1 |
| 01 数据大屏 | 趋势图悬停 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/dashboard.html#light/admin/hover) | [左右对照](adapt-shots/dashboard-hover-admin-on-light-1440.webp) | 8.9% | 通过 | 悬停时间桶，金额与输入量取自样本 | — | A1 |
| 01 数据大屏 | 趋势图悬停 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/dashboard.html#dark/admin/hover) | [左右对照](adapt-shots/dashboard-hover-admin-on-dark-1440.webp) | 9.0% | 通过 | 悬停时间桶，金额与输入量取自样本 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/dashboard.html#light/admin/default/1920) | [左右对照](adapt-shots/dashboard-default-admin-on-light-1920.webp) | 7.3% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/dashboard.html#dark/admin/default/1920) | [左右对照](adapt-shots/dashboard-default-admin-on-dark-1920.webp) | 7.3% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/dashboard.html#light/admin/default/fluid) | [左右对照](adapt-shots/dashboard-default-admin-on-light-2560.webp) | 6.4% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 默认 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/dashboard.html#dark/admin/default/fluid) | [左右对照](adapt-shots/dashboard-default-admin-on-dark-2560.webp) | 6.5% | 通过 | 11 条异常和 3 组负载，曲线按样本绘制 | — | A1 |
| 01 数据大屏 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/dashboard.html#dark/admin/offline/1280) | [实图](adapt-shots/dashboard-cold-admin-on-dark-1280.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A1、A0 |
| 01 数据大屏 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/dashboard.html#dark/admin/offline) | [实图](adapt-shots/dashboard-cold-admin-on-dark-1440.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A1、A0 |
| 01 数据大屏 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/dashboard.html#light/admin/offline/1280) | [实图](adapt-shots/dashboard-cold-admin-on-light-1280.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A1、A0 |
| 01 数据大屏 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/dashboard.html#light/admin/offline) | [实图](adapt-shots/dashboard-cold-admin-on-light-1440.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A1、A0 |
| 01 数据大屏 | 字段缺失 | 平台管理员 | 开 | 深 | 1280×900 | 合成缺字段 | [近似](preview/dashboard.html#dark/admin/default/1280) | [实图](adapt-shots/dashboard-gaps-admin-on-dark-1280.png) | — | 通过 | 24 小时不充作今日，分组标明实时采样 | — | A1 |
| 01 数据大屏 | 字段缺失 | 平台管理员 | 开 | 深 | 1440×900 | 合成缺字段 | [近似](preview/dashboard.html#dark/admin/default) | [实图](adapt-shots/dashboard-gaps-admin-on-dark-1440.png) | — | 通过 | 24 小时不充作今日，分组标明实时采样 | — | A1 |
| 01 数据大屏 | 字段缺失 | 平台管理员 | 开 | 浅 | 1280×900 | 合成缺字段 | [近似](preview/dashboard.html#light/admin/default/1280) | [实图](adapt-shots/dashboard-gaps-admin-on-light-1280.png) | — | 通过 | 24 小时不充作今日，分组标明实时采样 | — | A1 |
| 01 数据大屏 | 字段缺失 | 平台管理员 | 开 | 浅 | 1440×900 | 合成缺字段 | [近似](preview/dashboard.html#light/admin/default) | [实图](adapt-shots/dashboard-gaps-admin-on-light-1440.png) | — | 通过 | 24 小时不充作今日，分组标明实时采样 | — | A1 |

### 02 账号池

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 02 账号池 | 默认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/accounts.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/accounts-default-admin-on-light-1280.webp) | 10.1% / 3.8% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/accounts.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/accounts-default-admin-on-dark-1280.webp) | 10.0% / 3.8% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/accounts.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/accounts-default-admin-on-light-1440.webp) | 9.0% / 4.0% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/accounts.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/accounts-default-admin-on-dark-1440.webp) | 8.9% / 4.1% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/accounts.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/accounts-default-admin-off-light-1280.webp) | 10.1% / 3.6% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/accounts.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/accounts-default-admin-off-dark-1280.webp) | 10.0% / 3.7% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/accounts.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/accounts-default-admin-off-light-1440.webp) | 9.0% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/accounts.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/accounts-default-admin-off-dark-1440.webp) | 8.9% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/accounts.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/accounts-default-agent-on-light-1280.webp) | 10.1% / 3.2% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/accounts.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/accounts-default-agent-on-dark-1280.webp) | 10.0% / 3.3% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/accounts.html#light/vendor/default) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/accounts-default-agent-on-light-1440.webp) | 9.0% / 3.6% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/accounts.html#dark/vendor/default) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/accounts-default-agent-on-dark-1440.webp) | 8.9% / 3.7% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/accounts.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/accounts-default-manager-on-light-1280.webp) | 10.1% / 3.5% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/accounts.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/accounts-default-manager-on-dark-1280.webp) | 10.0% / 3.5% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/accounts.html#light/vendor/default) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/accounts-default-manager-on-light-1440.webp) | 9.0% / 3.4% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/accounts.html#dark/vendor/default) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/accounts-default-manager-on-dark-1440.webp) | 8.9% / 3.9% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/accounts.html#light/supplier/default/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/accounts-default-standard-on-light-1280.webp) | 10.1% / 2.7% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/accounts.html#dark/supplier/default/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/accounts-default-standard-on-dark-1280.webp) | 10.0% / 2.7% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 5 格 | — | A2 |
| 02 账号池 | 默认 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/accounts.html#light/supplier/default) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/accounts-default-standard-on-light-1440.webp) | 9.0% / 2.6% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/accounts.html#dark/supplier/default) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/accounts-default-standard-on-dark-1440.webp) | 8.9% / 2.6% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 需重新授权 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/needs_auth/1280) | [左右对照](adapt-shots/accounts-needs_auth-admin-on-light-1280.webp) | 4.4% | 通过 | 4 条，筛选和中文状态一致，截断 4 格 | — | A2 |
| 02 账号池 | 需重新授权 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/needs_auth/1280) | [左右对照](adapt-shots/accounts-needs_auth-admin-on-dark-1280.webp) | 4.4% | 通过 | 4 条，筛选和中文状态一致，截断 4 格 | — | A2 |
| 02 账号池 | 需重新授权 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/needs_auth) | [左右对照](adapt-shots/accounts-needs_auth-admin-on-light-1440.webp) | 3.9% | 通过 | 4 条，筛选和中文状态一致 | — | A2 |
| 02 账号池 | 需重新授权 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/needs_auth) | [左右对照](adapt-shots/accounts-needs_auth-admin-on-dark-1440.webp) | 3.9% | 通过 | 4 条，筛选和中文状态一致 | — | A2 |
| 02 账号池 | 已封禁 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/banned/1280) | [左右对照](adapt-shots/accounts-banned-admin-on-light-1280.webp) | 5.7% | 通过 | 7 条，长原因省略，截断 7 格 | — | A2 |
| 02 账号池 | 已封禁 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/banned/1280) | [左右对照](adapt-shots/accounts-banned-admin-on-dark-1280.webp) | 5.8% | 通过 | 7 条，长原因省略，截断 7 格 | — | A2 |
| 02 账号池 | 已封禁 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/banned) | [左右对照](adapt-shots/accounts-banned-admin-on-light-1440.webp) | 5.2% | 通过 | 7 条，长原因省略，截断 7 格 | — | A2 |
| 02 账号池 | 已封禁 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/banned) | [左右对照](adapt-shots/accounts-banned-admin-on-dark-1440.webp) | 5.3% | 通过 | 7 条，长原因省略，截断 7 格 | — | A2 |
| 02 账号池 | 已归档 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/archived/1280) | [左右对照](adapt-shots/accounts-archived-admin-on-light-1280.webp) | 8.1% | 通过 | 只读，无勾选和行操作，截断 2 格 | — | A2 |
| 02 账号池 | 已归档 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/archived/1280) | [左右对照](adapt-shots/accounts-archived-admin-on-dark-1280.webp) | 8.5% | 通过 | 只读，无勾选和行操作，截断 2 格 | — | A2 |
| 02 账号池 | 已归档 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/archived) | [左右对照](adapt-shots/accounts-archived-admin-on-light-1440.webp) | 7.3% | 通过 | 只读，无勾选和行操作，截断 2 格 | — | A2 |
| 02 账号池 | 已归档 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/archived) | [左右对照](adapt-shots/accounts-archived-admin-on-dark-1440.webp) | 7.6% | 通过 | 只读，无勾选和行操作，截断 2 格 | — | A2 |
| 02 账号池 | 多选 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/batch/1280) | [左右对照](adapt-shots/accounts-batch-admin-on-light-1280.webp) | 8.7% | 通过 | 选 3 项，底栏完整，截断 5 格 | — | A2 |
| 02 账号池 | 多选 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/batch/1280) | [左右对照](adapt-shots/accounts-batch-admin-on-dark-1280.webp) | 8.8% | 通过 | 选 3 项，底栏完整，截断 5 格 | — | A2 |
| 02 账号池 | 多选 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/batch) | [左右对照](adapt-shots/accounts-batch-admin-on-light-1440.webp) | 8.0% | 通过 | 选 3 项，底栏完整，截断 2 格 | — | A2 |
| 02 账号池 | 多选 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/batch) | [左右对照](adapt-shots/accounts-batch-admin-on-dark-1440.webp) | 8.0% | 通过 | 选 3 项，底栏完整，截断 2 格 | — | A2 |
| 02 账号池 | 行菜单 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/menu/1280) | [左右对照](adapt-shots/accounts-menu-admin-on-light-1280.webp) | 12.7% | 通过 | 封禁行 6 个图标，含归档建议和分隔后的危险删除，截断 5 格，浮层 170×227 | — | A2 |
| 02 账号池 | 行菜单 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/menu/1280) | [左右对照](adapt-shots/accounts-menu-admin-on-dark-1280.webp) | 12.1% | 通过 | 封禁行 6 个图标，含归档建议和分隔后的危险删除，截断 5 格，浮层 170×227 | — | A2 |
| 02 账号池 | 行菜单 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/menu) | [左右对照](adapt-shots/accounts-menu-admin-on-light-1440.webp) | 8.3% | 通过 | 封禁行 6 个图标，含归档建议和分隔后的危险删除，截断 2 格，浮层 170×227 | — | A2 |
| 02 账号池 | 行菜单 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/menu) | [左右对照](adapt-shots/accounts-menu-admin-on-dark-1440.webp) | 8.3% | 通过 | 封禁行 6 个图标，含归档建议和分隔后的危险删除，截断 2 格，浮层 170×227 | — | A2 |
| 02 账号池 | 账号明细 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/drawer/1280) | [左右对照](adapt-shots/accounts-drawer-admin-on-light-1280.webp) | 7.8% | 通过 | 右抽屉，缺模型次数不借用总量，截断 5 格，浮层 560×900 | — | A2 |
| 02 账号池 | 账号明细 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/drawer/1280) | [左右对照](adapt-shots/accounts-drawer-admin-on-dark-1280.webp) | 6.7% | 通过 | 右抽屉，缺模型次数不借用总量，截断 5 格，浮层 560×900 | — | A2 |
| 02 账号池 | 账号明细 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/drawer) | [左右对照](adapt-shots/accounts-drawer-admin-on-light-1440.webp) | 7.9% | 通过 | 右抽屉，缺模型次数不借用总量，截断 2 格，浮层 560×900 | — | A2 |
| 02 账号池 | 账号明细 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/drawer) | [左右对照](adapt-shots/accounts-drawer-admin-on-dark-1440.webp) | 7.1% | 通过 | 右抽屉，缺模型次数不借用总量，截断 2 格，浮层 560×900 | — | A2 |
| 02 账号池 | 换代理 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/proxy/1280) | [左右对照](adapt-shots/accounts-proxy-admin-on-light-1280.webp) | 10.6% | 通过 | 搜索获焦并展开 480×276 候选层，状态与地址可见，截断 5 格，浮层 520×261 | — | A2 |
| 02 账号池 | 换代理 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/proxy/1280) | [左右对照](adapt-shots/accounts-proxy-admin-on-dark-1280.webp) | 7.7% | 通过 | 搜索获焦并展开 480×276 候选层，状态与地址可见，截断 5 格，浮层 520×261 | — | A2 |
| 02 账号池 | 换代理 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/proxy) | [左右对照](adapt-shots/accounts-proxy-admin-on-light-1440.webp) | 8.6% | 通过 | 搜索获焦并展开 480×276 候选层，状态与地址可见，截断 2 格，浮层 520×261 | — | A2 |
| 02 账号池 | 换代理 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/proxy) | [左右对照](adapt-shots/accounts-proxy-admin-on-dark-1440.webp) | 9.0% | 通过 | 搜索获焦并展开 480×276 候选层，状态与地址可见，截断 2 格，浮层 520×261 | — | A2 |
| 02 账号池 | 申诉 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/appeal/1280) | [左右对照](adapt-shots/accounts-appeal-admin-on-light-1280.webp) | 9.8% | 通过 | 申诉弹窗，未登记真实申诉，截断 5 格，浮层 640×623 | — | A2 |
| 02 账号池 | 申诉 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/appeal/1280) | [左右对照](adapt-shots/accounts-appeal-admin-on-dark-1280.webp) | 7.5% | 通过 | 申诉弹窗，未登记真实申诉，截断 5 格，浮层 640×623 | — | A2 |
| 02 账号池 | 申诉 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/appeal) | [左右对照](adapt-shots/accounts-appeal-admin-on-light-1440.webp) | 9.8% | 通过 | 申诉弹窗，未登记真实申诉，截断 2 格，浮层 640×623 | — | A2 |
| 02 账号池 | 申诉 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/appeal) | [左右对照](adapt-shots/accounts-appeal-admin-on-dark-1440.webp) | 7.6% | 通过 | 申诉弹窗，未登记真实申诉，截断 2 格，浮层 640×623 | — | A2 |
| 02 账号池 | 删除确认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/delete/1280) | [左右对照](adapt-shots/accounts-delete-admin-on-light-1280.webp) | 8.0% | 通过 | 3 项确认，未执行删除，截断 5 格，浮层 420×260 | — | A2 |
| 02 账号池 | 删除确认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/delete/1280) | [左右对照](adapt-shots/accounts-delete-admin-on-dark-1280.webp) | 6.5% | 通过 | 3 项确认，未执行删除，截断 5 格，浮层 420×260 | — | A2 |
| 02 账号池 | 删除确认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/delete) | [左右对照](adapt-shots/accounts-delete-admin-on-light-1440.webp) | 7.3% | 通过 | 3 项确认，未执行删除，截断 2 格，浮层 420×260 | — | A2 |
| 02 账号池 | 删除确认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/delete) | [左右对照](adapt-shots/accounts-delete-admin-on-dark-1440.webp) | 6.1% | 通过 | 3 项确认，未执行删除，截断 2 格，浮层 420×260 | — | A2 |
| 02 账号池 | 无结果 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/accounts.html#light/admin/empty/1280) | [左右对照](adapt-shots/accounts-empty-admin-on-light-1280.webp) | 2.6% | 通过 | 本次筛选无记录 | — | A2 |
| 02 账号池 | 无结果 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/accounts.html#dark/admin/empty/1280) | [左右对照](adapt-shots/accounts-empty-admin-on-dark-1280.webp) | 2.6% | 通过 | 本次筛选无记录 | — | A2 |
| 02 账号池 | 无结果 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/accounts.html#light/admin/empty) | [左右对照](adapt-shots/accounts-empty-admin-on-light-1440.webp) | 2.1% | 通过 | 本次筛选无记录 | — | A2 |
| 02 账号池 | 无结果 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/accounts.html#dark/admin/empty) | [左右对照](adapt-shots/accounts-empty-admin-on-dark-1440.webp) | 2.1% | 通过 | 本次筛选无记录 | — | A2 |
| 02 账号池 | 加载中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/accounts.html#light/admin/loading/1280) | [左右对照](adapt-shots/accounts-loading-admin-on-light-1280.webp) | 2.4% | 通过 | 列表等待，计数单独返回 | — | A2 |
| 02 账号池 | 加载中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/accounts.html#dark/admin/loading/1280) | [左右对照](adapt-shots/accounts-loading-admin-on-dark-1280.webp) | 2.4% | 通过 | 列表等待，计数单独返回 | — | A2 |
| 02 账号池 | 加载中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/accounts.html#light/admin/loading) | [左右对照](adapt-shots/accounts-loading-admin-on-light-1440.webp) | 2.2% | 通过 | 列表等待，计数单独返回 | — | A2 |
| 02 账号池 | 加载中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/accounts.html#dark/admin/loading) | [左右对照](adapt-shots/accounts-loading-admin-on-dark-1440.webp) | 2.2% | 通过 | 列表等待，计数单独返回 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/accounts.html#light/admin/default/1920) | [左右对照](adapt-shots/accounts-default-admin-on-light-1920.webp) | 7.2% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/accounts.html#dark/admin/default/1920) | [左右对照](adapt-shots/accounts-default-admin-on-dark-1920.webp) | 7.2% | 通过 | 含长账号、错误及本页金额，列表内容为样本，截断 2 格 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/accounts.html#light/admin/default/fluid) | [左右对照](adapt-shots/accounts-default-admin-on-light-2560.webp) | 5.7% | 通过 | 含长账号、错误及本页金额，列表内容为样本 | — | A2 |
| 02 账号池 | 默认 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/accounts.html#dark/admin/default/fluid) | [左右对照](adapt-shots/accounts-default-admin-on-dark-2560.webp) | 5.7% | 通过 | 含长账号、错误及本页金额，列表内容为样本 | — | A2 |
| 02 账号池 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/accounts.html#dark/admin/default/1280) | [实图](adapt-shots/accounts-cold-admin-on-dark-1280.png) | — | 失败 | 11 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A2、A0 |
| 02 账号池 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/accounts.html#dark/admin/default) | [实图](adapt-shots/accounts-cold-admin-on-dark-1440.png) | — | 失败 | 11 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A2、A0 |
| 02 账号池 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/accounts.html#light/admin/default/1280) | [实图](adapt-shots/accounts-cold-admin-on-light-1280.png) | — | 失败 | 11 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A2、A0 |
| 02 账号池 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/accounts.html#light/admin/default) | [实图](adapt-shots/accounts-cold-admin-on-light-1440.png) | — | 失败 | 11 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A2、A0 |
| 02 账号池 | 刷新失败 | 平台管理员 | 开 | 深 | 1280×900 | 合成 503 | [近似](preview/accounts.html#dark/admin/default/1280) | [实图](adapt-shots/accounts-refresh-admin-on-dark-1280.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A2 |
| 02 账号池 | 刷新失败 | 平台管理员 | 开 | 深 | 1440×900 | 合成 503 | [近似](preview/accounts.html#dark/admin/default) | [实图](adapt-shots/accounts-refresh-admin-on-dark-1440.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A2 |
| 02 账号池 | 刷新失败 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 503 | [近似](preview/accounts.html#light/admin/default/1280) | [实图](adapt-shots/accounts-refresh-admin-on-light-1280.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A2 |
| 02 账号池 | 刷新失败 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 503 | [近似](preview/accounts.html#light/admin/default) | [实图](adapt-shots/accounts-refresh-admin-on-light-1440.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A2 |

### 03 交付

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/uploader.html#light/admin/paste/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/uploader-paste-admin-on-light-1280.webp) | 5.5% / 3.9% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/uploader.html#dark/admin/paste/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/uploader-paste-admin-on-dark-1280.webp) | 5.9% / 4.0% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/uploader.html#light/admin/paste) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/uploader-paste-admin-on-light-1440.webp) | 4.2% / 4.1% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/uploader.html#dark/admin/paste) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/uploader-paste-admin-on-dark-1440.webp) | 4.7% / 4.2% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/uploader.html#light/admin/paste/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/uploader-paste-admin-off-light-1280.webp) | 5.5% / 3.7% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/uploader.html#dark/admin/paste/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/uploader-paste-admin-off-dark-1280.webp) | 5.9% / 3.8% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/uploader.html#light/admin/paste) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/uploader-paste-admin-off-light-1440.webp) | 4.2% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/uploader.html#dark/admin/paste) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/uploader-paste-admin-off-dark-1440.webp) | 4.7% / 4.1% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/uploader.html#light/vendor/paste/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/uploader-paste-agent-on-light-1280.webp) | 5.5% / 3.4% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/uploader.html#dark/vendor/paste/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/uploader-paste-agent-on-dark-1280.webp) | 5.9% / 3.4% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/uploader.html#light/vendor/paste) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/uploader-paste-agent-on-light-1440.webp) | 4.2% / 3.7% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/uploader.html#dark/vendor/paste) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/uploader-paste-agent-on-dark-1440.webp) | 4.7% / 3.8% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/uploader.html#light/vendor/paste/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/uploader-paste-manager-on-light-1280.webp) | 5.5% / 3.6% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/uploader.html#dark/vendor/paste/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/uploader-paste-manager-on-dark-1280.webp) | 5.9% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/uploader.html#light/vendor/paste) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/uploader-paste-manager-on-light-1440.webp) | 4.2% / 3.5% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/uploader.html#dark/vendor/paste) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/uploader-paste-manager-on-dark-1440.webp) | 4.7% / 4.0% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A3 |
| 03 交付 | 解析预览 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/uploader.html#light/supplier/paste/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/uploader-paste-standard-on-light-1280.webp) | 5.5% / 2.8% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/uploader.html#dark/supplier/paste/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/uploader-paste-standard-on-dark-1280.webp) | 5.9% / 2.9% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/uploader.html#light/supplier/paste) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/uploader-paste-standard-on-light-1440.webp) | 4.2% / 2.7% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/uploader.html#dark/supplier/paste) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/uploader-paste-standard-on-dark-1440.webp) | 4.7% / 2.8% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 空白 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/empty/1280) | [左右对照](adapt-shots/uploader-empty-admin-on-light-1280.webp) | 2.6% | 通过 | 默认空输入，0 条禁用 | — | A3 |
| 03 交付 | 空白 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/empty/1280) | [左右对照](adapt-shots/uploader-empty-admin-on-dark-1280.webp) | 2.9% | 通过 | 默认空输入，0 条禁用 | — | A3 |
| 03 交付 | 空白 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/empty) | [左右对照](adapt-shots/uploader-empty-admin-on-light-1440.webp) | 1.8% | 通过 | 默认空输入，0 条禁用 | — | A3 |
| 03 交付 | 空白 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/empty) | [左右对照](adapt-shots/uploader-empty-admin-on-dark-1440.webp) | 2.2% | 通过 | 默认空输入，0 条禁用 | — | A3 |
| 03 交付 | 可选设置 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/settings/1280) | [左右对照](adapt-shots/uploader-settings-admin-on-light-1280.webp) | 6.0% | 通过 | 展开设置，样本默认并发 4 | — | A3 |
| 03 交付 | 可选设置 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/settings/1280) | [左右对照](adapt-shots/uploader-settings-admin-on-dark-1280.webp) | 6.4% | 通过 | 展开设置，样本默认并发 4 | — | A3 |
| 03 交付 | 可选设置 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/settings) | [左右对照](adapt-shots/uploader-settings-admin-on-light-1440.webp) | 5.1% | 通过 | 展开设置，样本默认并发 4 | — | A3 |
| 03 交付 | 可选设置 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/settings) | [左右对照](adapt-shots/uploader-settings-admin-on-dark-1440.webp) | 5.6% | 通过 | 展开设置，样本默认并发 4 | — | A3 |
| 03 交付 | 导入中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/uploader.html#light/admin/running/1280) | [左右对照](adapt-shots/uploader-running-admin-on-light-1280.webp) | 3.0% | 通过 | 仅处理中，无虚构百分比 | — | A3 |
| 03 交付 | 导入中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/uploader.html#dark/admin/running/1280) | [左右对照](adapt-shots/uploader-running-admin-on-dark-1280.webp) | 3.1% | 通过 | 仅处理中，无虚构百分比 | — | A3 |
| 03 交付 | 导入中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/uploader.html#light/admin/running) | [左右对照](adapt-shots/uploader-running-admin-on-light-1440.webp) | 2.5% | 通过 | 仅处理中，无虚构百分比 | — | A3 |
| 03 交付 | 导入中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/uploader.html#dark/admin/running) | [左右对照](adapt-shots/uploader-running-admin-on-dark-1440.webp) | 2.6% | 通过 | 仅处理中，无虚构百分比 | — | A3 |
| 03 交付 | 部分失败 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/results/1280) | [左右对照](adapt-shots/uploader-results-admin-on-light-1280.webp) | 4.0% | 通过 | 结果乱序，失败前置，可回填 | — | A3 |
| 03 交付 | 部分失败 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/results/1280) | [左右对照](adapt-shots/uploader-results-admin-on-dark-1280.webp) | 4.1% | 通过 | 结果乱序，失败前置，可回填 | — | A3 |
| 03 交付 | 部分失败 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/results) | [左右对照](adapt-shots/uploader-results-admin-on-light-1440.webp) | 3.3% | 通过 | 结果乱序，失败前置，可回填 | — | A3 |
| 03 交付 | 部分失败 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/results) | [左右对照](adapt-shots/uploader-results-admin-on-dark-1440.webp) | 3.4% | 通过 | 结果乱序，失败前置，可回填 | — | A3 |
| 03 交付 | 生成链接 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/oauth/1280) | [左右对照](adapt-shots/uploader-oauth-admin-on-light-1280.webp) | 2.6% | 通过 | 等待生成，未访问授权站 | — | A3 |
| 03 交付 | 生成链接 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/oauth/1280) | [左右对照](adapt-shots/uploader-oauth-admin-on-dark-1280.webp) | 2.6% | 通过 | 等待生成，未访问授权站 | — | A3 |
| 03 交付 | 生成链接 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/oauth) | [左右对照](adapt-shots/uploader-oauth-admin-on-light-1440.webp) | 2.0% | 通过 | 等待生成，未访问授权站 | — | A3 |
| 03 交付 | 生成链接 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/oauth) | [左右对照](adapt-shots/uploader-oauth-admin-on-dark-1440.webp) | 2.1% | 通过 | 等待生成，未访问授权站 | — | A3 |
| 03 交付 | 等待回调 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/callback/1280) | [左右对照](adapt-shots/uploader-callback-admin-on-light-1280.webp) | 3.6% | 通过 | 仅样例链接，等待提交回调 | — | A3 |
| 03 交付 | 等待回调 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/callback/1280) | [左右对照](adapt-shots/uploader-callback-admin-on-dark-1280.webp) | 3.6% | 通过 | 仅样例链接，等待提交回调 | — | A3 |
| 03 交付 | 等待回调 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/callback) | [左右对照](adapt-shots/uploader-callback-admin-on-light-1440.webp) | 3.0% | 通过 | 仅样例链接，等待提交回调 | — | A3 |
| 03 交付 | 等待回调 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/callback) | [左右对照](adapt-shots/uploader-callback-admin-on-dark-1440.webp) | 3.0% | 通过 | 仅样例链接，等待提交回调 | — | A3 |
| 03 交付 | 授权完成 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/oauth-done/1280) | [左右对照](adapt-shots/uploader-oauth-done-admin-on-light-1280.webp) | 2.3% | 通过 | 模拟单项入库结果 | — | A3 |
| 03 交付 | 授权完成 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/oauth-done/1280) | [左右对照](adapt-shots/uploader-oauth-done-admin-on-dark-1280.webp) | 2.2% | 通过 | 模拟单项入库结果 | — | A3 |
| 03 交付 | 授权完成 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/oauth-done) | [左右对照](adapt-shots/uploader-oauth-done-admin-on-light-1440.webp) | 1.8% | 通过 | 模拟单项入库结果 | — | A3 |
| 03 交付 | 授权完成 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/oauth-done) | [左右对照](adapt-shots/uploader-oauth-done-admin-on-dark-1440.webp) | 1.7% | 通过 | 模拟单项入库结果 | — | A3 |
| 03 交付 | 设备验证 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/device/1280) | [左右对照](adapt-shots/uploader-device-admin-on-light-1280.webp) | 2.7% | 通过 | 固定演示码，未下发到期时间 | — | A3 |
| 03 交付 | 设备验证 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/device/1280) | [左右对照](adapt-shots/uploader-device-admin-on-dark-1280.webp) | 2.7% | 通过 | 固定演示码，未下发到期时间 | — | A3 |
| 03 交付 | 设备验证 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/device) | [左右对照](adapt-shots/uploader-device-admin-on-light-1440.webp) | 2.1% | 通过 | 固定演示码，未下发到期时间 | — | A3 |
| 03 交付 | 设备验证 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/device) | [左右对照](adapt-shots/uploader-device-admin-on-dark-1440.webp) | 2.2% | 通过 | 固定演示码，未下发到期时间 | — | A3 |
| 03 交付 | 验证成功 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/device-done/1280) | [左右对照](adapt-shots/uploader-device-done-admin-on-light-1280.webp) | 2.3% | 通过 | 模拟设备成功终态 | — | A3 |
| 03 交付 | 验证成功 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/device-done/1280) | [左右对照](adapt-shots/uploader-device-done-admin-on-dark-1280.webp) | 2.2% | 通过 | 模拟设备成功终态 | — | A3 |
| 03 交付 | 验证成功 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/device-done) | [左右对照](adapt-shots/uploader-device-done-admin-on-light-1440.webp) | 1.8% | 通过 | 模拟设备成功终态 | — | A3 |
| 03 交付 | 验证成功 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/device-done) | [左右对照](adapt-shots/uploader-device-done-admin-on-dark-1440.webp) | 1.7% | 通过 | 模拟设备成功终态 | — | A3 |
| 03 交付 | 设备码过期 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/uploader.html#light/admin/expired/1280) | [左右对照](adapt-shots/uploader-expired-admin-on-light-1280.webp) | 3.2% | 通过 | 明确过期，显示停止与重取入口 | — | A3 |
| 03 交付 | 设备码过期 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/uploader.html#dark/admin/expired/1280) | [左右对照](adapt-shots/uploader-expired-admin-on-dark-1280.webp) | 3.2% | 通过 | 明确过期，显示停止与重取入口 | — | A3 |
| 03 交付 | 设备码过期 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/uploader.html#light/admin/expired) | [左右对照](adapt-shots/uploader-expired-admin-on-light-1440.webp) | 2.6% | 通过 | 明确过期，显示停止与重取入口 | — | A3 |
| 03 交付 | 设备码过期 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/uploader.html#dark/admin/expired) | [左右对照](adapt-shots/uploader-expired-admin-on-dark-1440.webp) | 2.7% | 通过 | 明确过期，显示停止与重取入口 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/uploader.html#light/admin/paste/1920) | [左右对照](adapt-shots/uploader-paste-admin-on-light-1920.webp) | 3.7% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/uploader.html#dark/admin/paste/1920) | [左右对照](adapt-shots/uploader-paste-admin-on-dark-1920.webp) | 4.1% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/uploader.html#light/admin/paste/fluid) | [左右对照](adapt-shots/uploader-paste-admin-on-light-2560.webp) | 2.9% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 解析预览 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/uploader.html#dark/admin/paste/fluid) | [左右对照](adapt-shots/uploader-paste-admin-on-dark-2560.webp) | 3.2% | 通过 | 4 行解析，2 有效、1 重复、1 无效 | — | A3 |
| 03 交付 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/uploader.html#dark/admin/empty/1280) | [实图](adapt-shots/uploader-cold-admin-on-dark-1280.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A3、A0 |
| 03 交付 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/uploader.html#dark/admin/empty) | [实图](adapt-shots/uploader-cold-admin-on-dark-1440.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A3、A0 |
| 03 交付 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/uploader.html#light/admin/empty/1280) | [实图](adapt-shots/uploader-cold-admin-on-light-1280.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A3、A0 |
| 03 交付 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/uploader.html#light/admin/empty) | [实图](adapt-shots/uploader-cold-admin-on-light-1440.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A3、A0 |

### 04 代理管理

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/proxies.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/proxies-default-admin-on-light-1280.webp) | 7.1% / 3.9% | 通过 | 示例节点与汇总，长异常单行显示，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/proxies.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/proxies-default-admin-on-dark-1280.webp) | 6.9% / 4.1% | 通过 | 示例节点与汇总，长异常单行显示，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/proxies.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/proxies-default-admin-on-light-1440.webp) | 7.4% / 4.2% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/proxies.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/proxies-default-admin-on-dark-1440.webp) | 6.8% / 4.3% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/proxies.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/proxies-default-admin-off-light-1280.webp) | 7.1% / 3.8% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/proxies.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/proxies-default-admin-off-dark-1280.webp) | 6.9% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/proxies.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/proxies-default-admin-off-light-1440.webp) | 7.4% / 4.1% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/proxies.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/proxies-default-admin-off-dark-1440.webp) | 6.8% / 4.2% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/proxies.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/proxies-default-agent-on-light-1280.webp) | 7.1% / 3.4% | 通过 | 示例节点与汇总，长异常单行显示，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/proxies.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/proxies-default-agent-on-dark-1280.webp) | 6.9% / 3.5% | 通过 | 示例节点与汇总，长异常单行显示，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/proxies.html#light/vendor/default) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/proxies-default-agent-on-light-1440.webp) | 7.4% / 3.8% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/proxies.html#dark/vendor/default) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/proxies-default-agent-on-dark-1440.webp) | 6.8% / 3.9% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/proxies.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/proxies-default-manager-on-light-1280.webp) | 7.1% / 3.6% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/proxies.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/proxies-default-manager-on-dark-1280.webp) | 6.9% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/proxies.html#light/vendor/default) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/proxies-default-manager-on-light-1440.webp) | 7.4% / 3.5% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/proxies.html#dark/vendor/default) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/proxies-default-manager-on-dark-1440.webp) | 6.8% / 4.1% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/proxies.html#light/supplier/default/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/proxies-default-standard-on-light-1280.webp) | 7.1% / 2.9% | 通过 | 示例节点与汇总，长异常单行显示，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/proxies.html#dark/supplier/default/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/proxies-default-standard-on-dark-1280.webp) | 6.9% / 2.9% | 通过 | 示例节点与汇总，长异常单行显示，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/proxies.html#light/supplier/default) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/proxies-default-standard-on-light-1440.webp) | 7.4% / 2.8% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/proxies.html#dark/supplier/default) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/proxies-default-standard-on-dark-1440.webp) | 6.8% / 2.8% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 异常筛选 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/proxies.html#light/admin/error/1280) | [左右对照](adapt-shots/proxies-error-admin-on-light-1280.webp) | 5.6% | 通过 | 切到异常，地址与评分为测试值，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 异常筛选 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/proxies.html#dark/admin/error/1280) | [左右对照](adapt-shots/proxies-error-admin-on-dark-1280.webp) | 6.0% | 通过 | 切到异常，地址与评分为测试值，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 异常筛选 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/proxies.html#light/admin/error) | [左右对照](adapt-shots/proxies-error-admin-on-light-1440.webp) | 5.4% | 通过 | 切到异常，地址与评分为测试值，截断 4 格 | — | A4 |
| 04 代理管理 | 异常筛选 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/proxies.html#dark/admin/error) | [左右对照](adapt-shots/proxies-error-admin-on-dark-1440.webp) | 5.8% | 通过 | 切到异常，地址与评分为测试值，截断 4 格 | — | A4 |
| 04 代理管理 | 多选 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/proxies.html#light/admin/selected/1280) | [左右对照](adapt-shots/proxies-selected-admin-on-light-1280.webp) | 6.6% | 通过 | 3 项已选，批量条可见，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 多选 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/proxies.html#dark/admin/selected/1280) | [左右对照](adapt-shots/proxies-selected-admin-on-dark-1280.webp) | 6.6% | 通过 | 3 项已选，批量条可见，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 多选 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/proxies.html#light/admin/selected) | [左右对照](adapt-shots/proxies-selected-admin-on-light-1440.webp) | 6.8% | 通过 | 3 项已选，批量条可见，截断 4 格 | — | A4 |
| 04 代理管理 | 多选 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/proxies.html#dark/admin/selected) | [左右对照](adapt-shots/proxies-selected-admin-on-dark-1440.webp) | 6.5% | 通过 | 3 项已选，批量条可见，截断 4 格 | — | A4 |
| 04 代理管理 | 单条检测中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/proxies.html#light/admin/checking/1280) | [左右对照](adapt-shots/proxies-checking-admin-on-light-1280.webp) | 6.4% | 通过 | 首行检测等待，不编造结果，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 单条检测中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/proxies.html#dark/admin/checking/1280) | [左右对照](adapt-shots/proxies-checking-admin-on-dark-1280.webp) | 6.3% | 通过 | 首行检测等待，不编造结果，表内滚动 129 px，截断 4 格 | — | A4 |
| 04 代理管理 | 单条检测中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/proxies.html#light/admin/checking) | [左右对照](adapt-shots/proxies-checking-admin-on-light-1440.webp) | 6.7% | 通过 | 首行检测等待，不编造结果，截断 4 格 | — | A4 |
| 04 代理管理 | 单条检测中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/proxies.html#dark/admin/checking) | [左右对照](adapt-shots/proxies-checking-admin-on-dark-1440.webp) | 6.2% | 通过 | 首行检测等待，不编造结果，截断 4 格 | — | A4 |
| 04 代理管理 | 导入 · 粘贴或上传 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/proxies.html#light/admin/import-1/1280) | [左右对照](adapt-shots/proxies-import-1-admin-on-light-1280.webp) | 6.5% | 通过 | 两条无鉴权测试地址，协议显式指定，表内滚动 129 px，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 粘贴或上传 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/proxies.html#dark/admin/import-1/1280) | [左右对照](adapt-shots/proxies-import-1-admin-on-dark-1280.webp) | 6.3% | 通过 | 两条无鉴权测试地址，协议显式指定，表内滚动 129 px，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 粘贴或上传 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/proxies.html#light/admin/import-1) | [左右对照](adapt-shots/proxies-import-1-admin-on-light-1440.webp) | 6.5% | 通过 | 两条无鉴权测试地址，协议显式指定，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 粘贴或上传 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/proxies.html#dark/admin/import-1) | [左右对照](adapt-shots/proxies-import-1-admin-on-dark-1440.webp) | 6.3% | 通过 | 两条无鉴权测试地址，协议显式指定，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 预检评分 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/proxies.html#light/admin/import-2/1280) | [左右对照](adapt-shots/proxies-import-2-admin-on-light-1280.webp) | 6.7% | 通过 | 两条可用，缺出口值显示占位，表内滚动 129 px，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 预检评分 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/proxies.html#dark/admin/import-2/1280) | [左右对照](adapt-shots/proxies-import-2-admin-on-dark-1280.webp) | 5.7% | 通过 | 两条可用，缺出口值显示占位，表内滚动 129 px，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 预检评分 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/proxies.html#light/admin/import-2) | [左右对照](adapt-shots/proxies-import-2-admin-on-light-1440.webp) | 6.5% | 通过 | 两条可用，缺出口值显示占位，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 预检评分 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/proxies.html#dark/admin/import-2) | [左右对照](adapt-shots/proxies-import-2-admin-on-dark-1440.webp) | 5.7% | 通过 | 两条可用，缺出口值显示占位，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 确认导入 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/proxies.html#light/admin/import-3/1280) | [左右对照](adapt-shots/proxies-import-3-admin-on-light-1280.webp) | 4.7% | 通过 | 仅到确认步骤，未入池，表内滚动 129 px，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 确认导入 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/proxies.html#dark/admin/import-3/1280) | [左右对照](adapt-shots/proxies-import-3-admin-on-dark-1280.webp) | 4.4% | 通过 | 仅到确认步骤，未入池，表内滚动 129 px，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 确认导入 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/proxies.html#light/admin/import-3) | [左右对照](adapt-shots/proxies-import-3-admin-on-light-1440.webp) | 4.8% | 通过 | 仅到确认步骤，未入池，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 导入 · 确认导入 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/proxies.html#dark/admin/import-3) | [左右对照](adapt-shots/proxies-import-3-admin-on-dark-1440.webp) | 4.5% | 通过 | 仅到确认步骤，未入池，截断 4 格，浮层 560×900 | — | A4 |
| 04 代理管理 | 删除确认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/proxies.html#light/admin/delete/1280) | [左右对照](adapt-shots/proxies-delete-admin-on-light-1280.webp) | 6.8% | 通过 | 批量 3 项确认，单行焦点另测，表内滚动 129 px，截断 4 格，浮层 420×260 | — | A4 |
| 04 代理管理 | 删除确认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/proxies.html#dark/admin/delete/1280) | [左右对照](adapt-shots/proxies-delete-admin-on-dark-1280.webp) | 5.9% | 通过 | 批量 3 项确认，单行焦点另测，表内滚动 129 px，截断 4 格，浮层 420×260 | — | A4 |
| 04 代理管理 | 删除确认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/proxies.html#light/admin/delete) | [左右对照](adapt-shots/proxies-delete-admin-on-light-1440.webp) | 6.7% | 通过 | 批量 3 项确认，单行焦点另测，截断 4 格，浮层 420×260 | — | A4 |
| 04 代理管理 | 删除确认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/proxies.html#dark/admin/delete) | [左右对照](adapt-shots/proxies-delete-admin-on-dark-1440.webp) | 5.9% | 通过 | 批量 3 项确认，单行焦点另测，截断 4 格，浮层 420×260 | — | A4 |
| 04 代理管理 | 空状态 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/proxies.html#light/admin/empty/1280) | [左右对照](adapt-shots/proxies-empty-admin-on-light-1280.webp) | 2.2% | 通过 | 总数 0，其余未给定项为横线 | — | A4 |
| 04 代理管理 | 空状态 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/proxies.html#dark/admin/empty/1280) | [左右对照](adapt-shots/proxies-empty-admin-on-dark-1280.webp) | 2.3% | 通过 | 总数 0，其余未给定项为横线 | — | A4 |
| 04 代理管理 | 空状态 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/proxies.html#light/admin/empty) | [左右对照](adapt-shots/proxies-empty-admin-on-light-1440.webp) | 1.8% | 通过 | 总数 0，其余未给定项为横线 | — | A4 |
| 04 代理管理 | 空状态 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/proxies.html#dark/admin/empty) | [左右对照](adapt-shots/proxies-empty-admin-on-dark-1440.webp) | 1.9% | 通过 | 总数 0，其余未给定项为横线 | — | A4 |
| 04 代理管理 | 加载中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/proxies.html#light/admin/loading/1280) | [左右对照](adapt-shots/proxies-loading-admin-on-light-1280.webp) | 1.8% | 通过 | 等待列表，汇总未冒充零 | — | A4 |
| 04 代理管理 | 加载中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/proxies.html#dark/admin/loading/1280) | [左右对照](adapt-shots/proxies-loading-admin-on-dark-1280.webp) | 2.0% | 通过 | 等待列表，汇总未冒充零 | — | A4 |
| 04 代理管理 | 加载中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/proxies.html#light/admin/loading) | [左右对照](adapt-shots/proxies-loading-admin-on-light-1440.webp) | 1.4% | 通过 | 等待列表，汇总未冒充零 | — | A4 |
| 04 代理管理 | 加载中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/proxies.html#dark/admin/loading) | [左右对照](adapt-shots/proxies-loading-admin-on-dark-1440.webp) | 1.5% | 通过 | 等待列表，汇总未冒充零 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/proxies.html#light/admin/default/1920) | [左右对照](adapt-shots/proxies-default-admin-on-light-1920.webp) | 5.6% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/proxies.html#dark/admin/default/1920) | [左右对照](adapt-shots/proxies-default-admin-on-dark-1920.webp) | 5.2% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/proxies.html#light/admin/default/fluid) | [左右对照](adapt-shots/proxies-default-admin-on-light-2560.webp) | 4.4% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 默认 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/proxies.html#dark/admin/default/fluid) | [左右对照](adapt-shots/proxies-default-admin-on-dark-2560.webp) | 4.0% | 通过 | 示例节点与汇总，长异常单行显示，截断 4 格 | — | A4 |
| 04 代理管理 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/proxies.html#dark/admin/default/1280) | [实图](adapt-shots/proxies-cold-admin-on-dark-1280.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A4、A0 |
| 04 代理管理 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/proxies.html#dark/admin/default) | [实图](adapt-shots/proxies-cold-admin-on-dark-1440.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A4、A0 |
| 04 代理管理 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/proxies.html#light/admin/default/1280) | [实图](adapt-shots/proxies-cold-admin-on-light-1280.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A4、A0 |
| 04 代理管理 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/proxies.html#light/admin/default) | [实图](adapt-shots/proxies-cold-admin-on-light-1440.png) | — | 通过 | 3 次 503，全局提示 1 条 | — | A4、A0 |
| 04 代理管理 | 单行删除与退出 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [近似](preview/proxies.html#dark/admin/delete/1280) | [实图](adapt-shots/proxies-rowdelete-admin-on-dark-1280.png) | — | 通过 | D4 图示退出前，Esc 和取消均回原按钮 | — | A4 |
| 04 代理管理 | 单行删除与退出 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [近似](preview/proxies.html#dark/admin/delete) | [实图](adapt-shots/proxies-rowdelete-admin-on-dark-1440.png) | — | 通过 | D4 图示退出前，Esc 和取消均回原按钮 | — | A4 |
| 04 代理管理 | 单行删除与退出 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [近似](preview/proxies.html#light/admin/delete/1280) | [实图](adapt-shots/proxies-rowdelete-admin-on-light-1280.png) | — | 通过 | D4 图示退出前，Esc 和取消均回原按钮 | — | A4 |
| 04 代理管理 | 单行删除与退出 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [近似](preview/proxies.html#light/admin/delete) | [实图](adapt-shots/proxies-rowdelete-admin-on-light-1440.png) | — | 通过 | D4 图示退出前，Esc 和取消均回原按钮 | — | A4 |

### 05 供给用量

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/usage.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/usage-default-admin-on-light-1280.webp) | 8.9% / 4.1% | 通过 | 样本今日区间，三段结算与流水，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/usage.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/usage-default-admin-on-dark-1280.webp) | 8.5% / 4.3% | 通过 | 样本今日区间，三段结算与流水，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/usage.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/usage-default-admin-on-light-1440.webp) | 8.2% / 4.1% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/usage.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/usage-default-admin-on-dark-1440.webp) | 7.9% / 4.3% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/usage.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/usage-default-admin-off-light-1280.webp) | 8.9% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/usage.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/usage-default-admin-off-dark-1280.webp) | 8.5% / 4.1% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/usage.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/usage-default-admin-off-light-1440.webp) | 8.2% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/usage.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/usage-default-admin-off-dark-1440.webp) | 7.9% / 4.2% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/usage.html#light/agent/default/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/usage-default-agent-on-light-1280.webp) | 9.1% / 3.6% | 通过 | 样本今日区间，三段结算与流水，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/usage.html#dark/agent/default/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/usage-default-agent-on-dark-1280.webp) | 8.6% / 3.7% | 通过 | 样本今日区间，三段结算与流水，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/usage.html#light/agent/default) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/usage-default-agent-on-light-1440.webp) | 8.4% / 3.7% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/usage.html#dark/agent/default) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/usage-default-agent-on-dark-1440.webp) | 8.0% / 3.9% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/usage.html#light/agent/default/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/usage-default-manager-on-light-1280.webp) | 9.1% / 3.8% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/usage.html#dark/agent/default/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/usage-default-manager-on-dark-1280.webp) | 8.6% / 3.9% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/usage.html#light/agent/default) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/usage-default-manager-on-light-1440.webp) | 8.4% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/usage.html#dark/agent/default) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/usage-default-manager-on-dark-1440.webp) | 8.0% / 4.1% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/usage.html#light/supplier/default/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/usage-default-standard-on-light-1280.webp) | 9.1% / 3.1% | 通过 | 样本今日区间，三段结算与流水，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/usage.html#dark/supplier/default/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/usage-default-standard-on-dark-1280.webp) | 8.6% / 3.1% | 通过 | 样本今日区间，三段结算与流水，截断 21 格 | — | A5 |
| 05 供给用量 | 今日 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/usage.html#light/supplier/default) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/usage-default-standard-on-light-1440.webp) | 8.2% / 3.0% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/usage.html#dark/supplier/default) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/usage-default-standard-on-dark-1440.webp) | 7.8% / 3.0% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 昨日 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/usage.html#light/admin/history/1280) | [左右对照](adapt-shots/usage-history-admin-on-light-1280.webp) | 8.0% | 通过 | 昨日同日起止，未宣称关账，流水为固定样本，截断 21 格 | — | A5 |
| 05 供给用量 | 昨日 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/usage.html#dark/admin/history/1280) | [左右对照](adapt-shots/usage-history-admin-on-dark-1280.webp) | 7.7% | 通过 | 昨日同日起止，未宣称关账，流水为固定样本，截断 21 格 | — | A5 |
| 05 供给用量 | 昨日 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/usage.html#light/admin/history) | [左右对照](adapt-shots/usage-history-admin-on-light-1440.webp) | 7.5% | 通过 | 昨日同日起止，未宣称关账，流水为固定样本，截断 8 格 | — | A5 |
| 05 供给用量 | 昨日 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/usage.html#dark/admin/history) | [左右对照](adapt-shots/usage-history-admin-on-dark-1440.webp) | 7.3% | 通过 | 昨日同日起止，未宣称关账，流水为固定样本，截断 8 格 | — | A5 |
| 05 供给用量 | 供应商筛选 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/usage.html#light/admin/vendor/1280) | [左右对照](adapt-shots/usage-vendor-admin-on-light-1280.webp) | 7.7% | 通过 | 选择已授权供应商，两个请求同参，截断 21 格 | — | A5 |
| 05 供给用量 | 供应商筛选 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/usage.html#dark/admin/vendor/1280) | [左右对照](adapt-shots/usage-vendor-admin-on-dark-1280.webp) | 7.4% | 通过 | 选择已授权供应商，两个请求同参，截断 21 格 | — | A5 |
| 05 供给用量 | 供应商筛选 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/usage.html#light/admin/vendor) | [左右对照](adapt-shots/usage-vendor-admin-on-light-1440.webp) | 7.3% | 通过 | 选择已授权供应商，两个请求同参，截断 8 格 | — | A5 |
| 05 供给用量 | 供应商筛选 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/usage.html#dark/admin/vendor) | [左右对照](adapt-shots/usage-vendor-admin-on-dark-1440.webp) | 7.0% | 通过 | 选择已授权供应商，两个请求同参，截断 8 格 | — | A5 |
| 05 供给用量 | 自定义区间 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/usage.html#light/admin/custom/1280) | [左右对照](adapt-shots/usage-custom-admin-on-light-1280.webp) | 8.1% | 通过 | 逆选 17 至 11 日，日历等待应用，截断 21 格，浮层 648×380 | — | A5 |
| 05 供给用量 | 自定义区间 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/usage.html#dark/admin/custom/1280) | [左右对照](adapt-shots/usage-custom-admin-on-dark-1280.webp) | 8.0% | 通过 | 逆选 17 至 11 日，日历等待应用，截断 21 格，浮层 648×380 | — | A5 |
| 05 供给用量 | 自定义区间 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/usage.html#light/admin/custom) | [左右对照](adapt-shots/usage-custom-admin-on-light-1440.webp) | 7.7% | 通过 | 逆选 17 至 11 日，日历等待应用，截断 8 格，浮层 648×380 | — | A5 |
| 05 供给用量 | 自定义区间 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/usage.html#dark/admin/custom) | [左右对照](adapt-shots/usage-custom-admin-on-dark-1440.webp) | 7.6% | 通过 | 逆选 17 至 11 日，日历等待应用，截断 8 格，浮层 648×380 | — | A5 |
| 05 供给用量 | 流水为空 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/usage.html#light/admin/empty/1280) | [左右对照](adapt-shots/usage-empty-admin-on-light-1280.webp) | 5.1% | 通过 | 流水空并提示可能不可用 | — | A5 |
| 05 供给用量 | 流水为空 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/usage.html#dark/admin/empty/1280) | [左右对照](adapt-shots/usage-empty-admin-on-dark-1280.webp) | 5.2% | 通过 | 流水空并提示可能不可用 | — | A5 |
| 05 供给用量 | 流水为空 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/usage.html#light/admin/empty) | [左右对照](adapt-shots/usage-empty-admin-on-light-1440.webp) | 4.8% | 通过 | 流水空并提示可能不可用 | — | A5 |
| 05 供给用量 | 流水为空 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/usage.html#dark/admin/empty) | [左右对照](adapt-shots/usage-empty-admin-on-dark-1440.webp) | 4.9% | 通过 | 流水空并提示可能不可用 | — | A5 |
| 05 供给用量 | 加载中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/usage.html#light/admin/loading/1280) | [左右对照](adapt-shots/usage-loading-admin-on-light-1280.webp) | 2.3% | 通过 | 等待概览，未用缺值推算 | — | A5 |
| 05 供给用量 | 加载中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/usage.html#dark/admin/loading/1280) | [左右对照](adapt-shots/usage-loading-admin-on-dark-1280.webp) | 2.5% | 通过 | 等待概览，未用缺值推算 | — | A5 |
| 05 供给用量 | 加载中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/usage.html#light/admin/loading) | [左右对照](adapt-shots/usage-loading-admin-on-light-1440.webp) | 2.2% | 通过 | 等待概览，未用缺值推算 | — | A5 |
| 05 供给用量 | 加载中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/usage.html#dark/admin/loading) | [左右对照](adapt-shots/usage-loading-admin-on-dark-1440.webp) | 2.4% | 通过 | 等待概览，未用缺值推算 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/usage.html#light/admin/default/1920) | [左右对照](adapt-shots/usage-default-admin-on-light-1920.webp) | 5.7% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/usage.html#dark/admin/default/1920) | [左右对照](adapt-shots/usage-default-admin-on-dark-1920.webp) | 5.5% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/usage.html#light/admin/default/fluid) | [左右对照](adapt-shots/usage-default-admin-on-light-2560.webp) | 4.5% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 今日 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/usage.html#dark/admin/default/fluid) | [左右对照](adapt-shots/usage-default-admin-on-dark-2560.webp) | 4.4% | 通过 | 样本今日区间，三段结算与流水，截断 8 格 | — | A5 |
| 05 供给用量 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/usage.html#dark/admin/default/1280) | [实图](adapt-shots/usage-cold-admin-on-dark-1280.png) | — | 失败 | 5 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A5、A0 |
| 05 供给用量 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/usage.html#dark/admin/default) | [实图](adapt-shots/usage-cold-admin-on-dark-1440.png) | — | 失败 | 5 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A5、A0 |
| 05 供给用量 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/usage.html#light/admin/default/1280) | [实图](adapt-shots/usage-cold-admin-on-light-1280.png) | — | 失败 | 5 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A5、A0 |
| 05 供给用量 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/usage.html#light/admin/default) | [实图](adapt-shots/usage-cold-admin-on-light-1440.png) | — | 失败 | 5 次 503，全局提示 1 条，D6 与页内原因重复 | 中 | A5、A0 |
| 05 供给用量 | 字段缺失 | 平台管理员 | 开 | 深 | 1280×900 | 合成缺字段 | [近似](preview/usage.html#dark/admin/default/1280) | [实图](adapt-shots/usage-gaps-admin-on-dark-1280.png) | — | 通过 | 账号、三段结算和单据缺失各自标明 | — | A5 |
| 05 供给用量 | 字段缺失 | 平台管理员 | 开 | 深 | 1440×900 | 合成缺字段 | [近似](preview/usage.html#dark/admin/default) | [实图](adapt-shots/usage-gaps-admin-on-dark-1440.png) | — | 通过 | 账号、三段结算和单据缺失各自标明 | — | A5 |
| 05 供给用量 | 字段缺失 | 平台管理员 | 开 | 浅 | 1280×900 | 合成缺字段 | [近似](preview/usage.html#light/admin/default/1280) | [实图](adapt-shots/usage-gaps-admin-on-light-1280.png) | — | 通过 | 账号、三段结算和单据缺失各自标明 | — | A5 |
| 05 供给用量 | 字段缺失 | 平台管理员 | 开 | 浅 | 1440×900 | 合成缺字段 | [近似](preview/usage.html#light/admin/default) | [实图](adapt-shots/usage-gaps-admin-on-light-1440.png) | — | 通过 | 账号、三段结算和单据缺失各自标明 | — | A5 |
| 05 供给用量 | 刷新失败 | 平台管理员 | 开 | 深 | 1280×900 | 合成 503 | [近似](preview/usage.html#dark/admin/default/1280) | [实图](adapt-shots/usage-refresh-admin-on-dark-1280.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A5 |
| 05 供给用量 | 刷新失败 | 平台管理员 | 开 | 深 | 1440×900 | 合成 503 | [近似](preview/usage.html#dark/admin/default) | [实图](adapt-shots/usage-refresh-admin-on-dark-1440.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A5 |
| 05 供给用量 | 刷新失败 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 503 | [近似](preview/usage.html#light/admin/default/1280) | [实图](adapt-shots/usage-refresh-admin-on-light-1280.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A5 |
| 05 供给用量 | 刷新失败 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 503 | [近似](preview/usage.html#light/admin/default) | [实图](adapt-shots/usage-refresh-admin-on-light-1440.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A5 |

### 06 下级供应商

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/vendors.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/vendors-default-admin-on-light-1280.webp) | 6.6% / 4.0% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/vendors.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/vendors-default-admin-on-dark-1280.webp) | 6.2% / 4.1% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/vendors.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/vendors-default-admin-on-light-1440.webp) | 5.4% / 4.2% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/vendors.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/vendors-default-admin-on-dark-1440.webp) | 5.4% / 4.3% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/vendors.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/vendors-default-admin-off-light-1280.webp) | 6.6% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/vendors.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/vendors-default-admin-off-dark-1280.webp) | 6.2% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/vendors.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/vendors-default-admin-off-light-1440.webp) | 5.4% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/vendors.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/vendors-default-admin-off-dark-1440.webp) | 5.4% / 4.2% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A6 |
| 06 下级供应商 | 默认 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/vendors.html#light/agent/default/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/vendors-default-agent-on-light-1280.webp) | 5.4% / 3.5% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/vendors.html#dark/agent/default/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/vendors-default-agent-on-dark-1280.webp) | 5.4% / 3.6% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/vendors.html#light/agent/default) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/vendors-default-agent-on-light-1440.webp) | 4.5% / 3.8% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/vendors.html#dark/agent/default) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/vendors-default-agent-on-dark-1440.webp) | 4.7% / 3.9% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/vendors.html#light/agent/default/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/vendors-default-manager-on-light-1280.webp) | 5.4% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A6 |
| 06 下级供应商 | 默认 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/vendors.html#dark/agent/default/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/vendors-default-manager-on-dark-1280.webp) | 5.4% / 3.8% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A6 |
| 06 下级供应商 | 默认 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/vendors.html#light/agent/default) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/vendors-default-manager-on-light-1440.webp) | 4.5% / 3.6% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A6 |
| 06 下级供应商 | 默认 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/vendors.html#dark/agent/default) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/vendors-default-manager-on-dark-1440.webp) | 4.7% / 4.1% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A6 |
| 06 下级供应商 | 受限直达 | 子供应商 | 开 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/vendors-default-standard-on-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 06 下级供应商 | 受限直达 | 子供应商 | 开 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/vendors-default-standard-on-dark-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 06 下级供应商 | 受限直达 | 子供应商 | 开 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/vendors-default-standard-on-light-1440.webp) | 0.8% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 06 下级供应商 | 受限直达 | 子供应商 | 开 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/vendors-default-standard-on-dark-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 06 下级供应商 | 只读 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/vendors.html#light/admin/readonly/1280) | [左右对照](adapt-shots/vendors-readonly-admin-on-light-1280.webp) | 6.9% | 通过 | 列表权限为只读，保留查看用量 | — | A6 |
| 06 下级供应商 | 只读 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/vendors.html#dark/admin/readonly/1280) | [左右对照](adapt-shots/vendors-readonly-admin-on-dark-1280.webp) | 6.3% | 通过 | 列表权限为只读，保留查看用量 | — | A6 |
| 06 下级供应商 | 只读 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/vendors.html#light/admin/readonly) | [左右对照](adapt-shots/vendors-readonly-admin-on-light-1440.webp) | 6.5% | 通过 | 列表权限为只读，保留查看用量 | — | A6 |
| 06 下级供应商 | 只读 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/vendors.html#dark/admin/readonly) | [左右对照](adapt-shots/vendors-readonly-admin-on-dark-1440.webp) | 5.6% | 通过 | 列表权限为只读，保留查看用量 | — | A6 |
| 06 下级供应商 | 多选 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/vendors.html#light/admin/selected/1280) | [左右对照](adapt-shots/vendors-selected-admin-on-light-1280.webp) | 6.0% | 通过 | 选 7 家，底栏可见 | — | A6 |
| 06 下级供应商 | 多选 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/vendors.html#dark/admin/selected/1280) | [左右对照](adapt-shots/vendors-selected-admin-on-dark-1280.webp) | 5.8% | 通过 | 选 7 家，底栏可见 | — | A6 |
| 06 下级供应商 | 多选 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/vendors.html#light/admin/selected) | [左右对照](adapt-shots/vendors-selected-admin-on-light-1440.webp) | 5.2% | 通过 | 选 7 家，底栏可见 | — | A6 |
| 06 下级供应商 | 多选 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/vendors.html#dark/admin/selected) | [左右对照](adapt-shots/vendors-selected-admin-on-dark-1440.webp) | 5.2% | 通过 | 选 7 家，底栏可见 | — | A6 |
| 06 下级供应商 | 批量设置 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/vendors.html#light/admin/batch/1280) | [左右对照](adapt-shots/vendors-batch-admin-on-light-1280.webp) | 7.2% | 通过 | 展示批改试算，B20 禁止提交，浮层 420×372 | — | A6 |
| 06 下级供应商 | 批量设置 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/vendors.html#dark/admin/batch/1280) | [左右对照](adapt-shots/vendors-batch-admin-on-dark-1280.webp) | 5.4% | 通过 | 展示批改试算，B20 禁止提交，浮层 420×372 | — | A6 |
| 06 下级供应商 | 批量设置 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/vendors.html#light/admin/batch) | [左右对照](adapt-shots/vendors-batch-admin-on-light-1440.webp) | 6.6% | 通过 | 展示批改试算，B20 禁止提交，浮层 420×372 | — | A6 |
| 06 下级供应商 | 批量设置 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/vendors.html#dark/admin/batch) | [左右对照](adapt-shots/vendors-batch-admin-on-dark-1440.webp) | 4.9% | 通过 | 展示批改试算，B20 禁止提交，浮层 420×372 | — | A6 |
| 06 下级供应商 | 新增 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/vendors.html#light/admin/create/1280) | [左右对照](adapt-shots/vendors-create-admin-on-light-1280.webp) | 5.9% | 通过 | 新增表单，分层权限说明，浮层 520×632 | — | A6 |
| 06 下级供应商 | 新增 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/vendors.html#dark/admin/create/1280) | [左右对照](adapt-shots/vendors-create-admin-on-dark-1280.webp) | 5.4% | 通过 | 新增表单，分层权限说明，浮层 520×632 | — | A6 |
| 06 下级供应商 | 新增 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/vendors.html#light/admin/create) | [左右对照](adapt-shots/vendors-create-admin-on-light-1440.webp) | 5.7% | 通过 | 新增表单，分层权限说明，浮层 520×632 | — | A6 |
| 06 下级供应商 | 新增 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/vendors.html#dark/admin/create) | [左右对照](adapt-shots/vendors-create-admin-on-dark-1440.webp) | 5.2% | 通过 | 新增表单，分层权限说明，浮层 520×632 | — | A6 |
| 06 下级供应商 | 编辑 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/vendors.html#light/admin/edit/1280) | [左右对照](adapt-shots/vendors-edit-admin-on-light-1280.webp) | 5.8% | 通过 | 原值换算为百分比，预览保留两位金额，浮层 520×632 | — | A6 |
| 06 下级供应商 | 编辑 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/vendors.html#dark/admin/edit/1280) | [左右对照](adapt-shots/vendors-edit-admin-on-dark-1280.webp) | 5.3% | 通过 | 原值换算为百分比，预览保留两位金额，浮层 520×632 | — | A6 |
| 06 下级供应商 | 编辑 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/vendors.html#light/admin/edit) | [左右对照](adapt-shots/vendors-edit-admin-on-light-1440.webp) | 5.6% | 通过 | 原值换算为百分比，预览保留两位金额，浮层 520×632 | — | A6 |
| 06 下级供应商 | 编辑 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/vendors.html#dark/admin/edit) | [左右对照](adapt-shots/vendors-edit-admin-on-dark-1440.webp) | 5.1% | 通过 | 原值换算为百分比，预览保留两位金额，浮层 520×632 | — | A6 |
| 06 下级供应商 | 删除确认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/vendors.html#light/admin/delete/1280) | [左右对照](adapt-shots/vendors-delete-admin-on-light-1280.webp) | 5.9% | 通过 | 显示已知账号数，B22 禁止删除，浮层 420×179 | — | A6 |
| 06 下级供应商 | 删除确认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/vendors.html#dark/admin/delete/1280) | [左右对照](adapt-shots/vendors-delete-admin-on-dark-1280.webp) | 5.1% | 通过 | 显示已知账号数，B22 禁止删除，浮层 420×179 | — | A6 |
| 06 下级供应商 | 删除确认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/vendors.html#light/admin/delete) | [左右对照](adapt-shots/vendors-delete-admin-on-light-1440.webp) | 5.3% | 通过 | 显示已知账号数，B22 禁止删除，浮层 420×179 | — | A6 |
| 06 下级供应商 | 删除确认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/vendors.html#dark/admin/delete) | [左右对照](adapt-shots/vendors-delete-admin-on-dark-1440.webp) | 4.5% | 通过 | 显示已知账号数，B22 禁止删除，浮层 420×179 | — | A6 |
| 06 下级供应商 | 空状态 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/vendors.html#light/admin/empty/1280) | [左右对照](adapt-shots/vendors-empty-admin-on-light-1280.webp) | 2.8% | 通过 | 无下级，保留本人直供样本 | — | A6 |
| 06 下级供应商 | 空状态 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/vendors.html#dark/admin/empty/1280) | [左右对照](adapt-shots/vendors-empty-admin-on-dark-1280.webp) | 2.8% | 通过 | 无下级，保留本人直供样本 | — | A6 |
| 06 下级供应商 | 空状态 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/vendors.html#light/admin/empty) | [左右对照](adapt-shots/vendors-empty-admin-on-light-1440.webp) | 2.5% | 通过 | 无下级，保留本人直供样本 | — | A6 |
| 06 下级供应商 | 空状态 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/vendors.html#dark/admin/empty) | [左右对照](adapt-shots/vendors-empty-admin-on-dark-1440.webp) | 2.5% | 通过 | 无下级，保留本人直供样本 | — | A6 |
| 06 下级供应商 | 加载中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/vendors.html#light/admin/loading/1280) | [左右对照](adapt-shots/vendors-loading-admin-on-light-1280.webp) | 1.6% | 通过 | 汇总与列表等待 | — | A6 |
| 06 下级供应商 | 加载中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/vendors.html#dark/admin/loading/1280) | [左右对照](adapt-shots/vendors-loading-admin-on-dark-1280.webp) | 1.6% | 通过 | 汇总与列表等待 | — | A6 |
| 06 下级供应商 | 加载中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/vendors.html#light/admin/loading) | [左右对照](adapt-shots/vendors-loading-admin-on-light-1440.webp) | 1.4% | 通过 | 汇总与列表等待 | — | A6 |
| 06 下级供应商 | 加载中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/vendors.html#dark/admin/loading) | [左右对照](adapt-shots/vendors-loading-admin-on-dark-1440.webp) | 1.4% | 通过 | 汇总与列表等待 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/vendors.html#light/admin/default/1920) | [左右对照](adapt-shots/vendors-default-admin-on-light-1920.webp) | 5.2% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/vendors.html#dark/admin/default/1920) | [左右对照](adapt-shots/vendors-default-admin-on-dark-1920.webp) | 4.4% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/vendors.html#light/admin/default/fluid) | [左右对照](adapt-shots/vendors-default-admin-on-light-2560.webp) | 3.9% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 默认 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/vendors.html#dark/admin/default/fluid) | [左右对照](adapt-shots/vendors-default-admin-on-dark-2560.webp) | 3.4% | 通过 | 14 家样本，结算比例保留精度 | — | A6 |
| 06 下级供应商 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/vendors.html#dark/admin/default/1280) | [实图](adapt-shots/vendors-cold-admin-on-dark-1280.png) | — | 通过 | 3 次 503，全局提示 0 条，仅页内中文提示 | — | A6、A0 |
| 06 下级供应商 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/vendors.html#dark/admin/default) | [实图](adapt-shots/vendors-cold-admin-on-dark-1440.png) | — | 通过 | 3 次 503，全局提示 0 条，仅页内中文提示 | — | A6、A0 |
| 06 下级供应商 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/vendors.html#light/admin/default/1280) | [实图](adapt-shots/vendors-cold-admin-on-light-1280.png) | — | 通过 | 3 次 503，全局提示 0 条，仅页内中文提示 | — | A6、A0 |
| 06 下级供应商 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/vendors.html#light/admin/default) | [实图](adapt-shots/vendors-cold-admin-on-light-1440.png) | — | 通过 | 3 次 503，全局提示 0 条，仅页内中文提示 | — | A6、A0 |
| 06 下级供应商 | 刷新失败 | 平台管理员 | 开 | 深 | 1280×900 | 合成 503 | [近似](preview/vendors.html#dark/admin/default/1280) | [实图](adapt-shots/vendors-refresh-admin-on-dark-1280.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A6 |
| 06 下级供应商 | 刷新失败 | 平台管理员 | 开 | 深 | 1440×900 | 合成 503 | [近似](preview/vendors.html#dark/admin/default) | [实图](adapt-shots/vendors-refresh-admin-on-dark-1440.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A6 |
| 06 下级供应商 | 刷新失败 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 503 | [近似](preview/vendors.html#light/admin/default/1280) | [实图](adapt-shots/vendors-refresh-admin-on-light-1280.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A6 |
| 06 下级供应商 | 刷新失败 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 503 | [近似](preview/vendors.html#light/admin/default) | [实图](adapt-shots/vendors-refresh-admin-on-light-1440.png) | — | 通过 | D2 保留上次成功标记，中文页内重试，全局提示 0 条 | — | A6 |

### 07 账号供应

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/supplyhub-nevermore.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-light-1280.webp) | 6.3% / 4.5% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/supplyhub-nevermore.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-dark-1280.webp) | 6.1% / 4.7% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/supplyhub-nevermore.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-light-1440.webp) | 5.6% / 4.7% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/supplyhub-nevermore.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-dark-1440.webp) | 5.3% / 4.9% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 受限直达 | 平台管理员 | 关 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-off-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 平台管理员 | 关 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-off-dark-1280.webp) | 1.1% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 平台管理员 | 关 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-off-light-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 平台管理员 | 关 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-off-dark-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 总代理 | 开 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-agent-on-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 总代理 | 开 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-agent-on-dark-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 总代理 | 开 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-agent-on-light-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 总代理 | 开 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-agent-on-dark-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 管理供应商 | 开 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-manager-on-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 管理供应商 | 开 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-manager-on-dark-1280.webp) | 1.1% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 管理供应商 | 开 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-manager-on-light-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 管理供应商 | 开 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-manager-on-dark-1440.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 子供应商 | 开 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-standard-on-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 子供应商 | 开 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-nevermore-default-standard-on-dark-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 子供应商 | 开 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-standard-on-light-1440.webp) | 0.8% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 受限直达 | 子供应商 | 开 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-nevermore-default-standard-on-dark-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 07 账号供应 | 批量导入 · 已预检 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/precheck/1280) | [左右对照](adapt-shots/supplyhub-nevermore-precheck-admin-on-light-1280.webp) | 7.3% | 通过 | 2 行有效，服务端计数单列 | — | A7 |
| 07 账号供应 | 批量导入 · 已预检 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/precheck/1280) | [左右对照](adapt-shots/supplyhub-nevermore-precheck-admin-on-dark-1280.webp) | 7.3% | 通过 | 2 行有效，服务端计数单列 | — | A7 |
| 07 账号供应 | 批量导入 · 已预检 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/precheck) | [左右对照](adapt-shots/supplyhub-nevermore-precheck-admin-on-light-1440.webp) | 6.4% | 通过 | 2 行有效，服务端计数单列 | — | A7 |
| 07 账号供应 | 批量导入 · 已预检 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/precheck) | [左右对照](adapt-shots/supplyhub-nevermore-precheck-admin-on-dark-1440.webp) | 6.4% | 通过 | 2 行有效，服务端计数单列 | — | A7 |
| 07 账号供应 | 任务明细 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/drawer/1280) | [左右对照](adapt-shots/supplyhub-nevermore-drawer-admin-on-light-1280.webp) | 6.3% | 通过 | 右侧任务明细，失败长文截断，截断 4 格，浮层 560×900 | — | A7 |
| 07 账号供应 | 任务明细 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/drawer/1280) | [左右对照](adapt-shots/supplyhub-nevermore-drawer-admin-on-dark-1280.webp) | 5.3% | 通过 | 右侧任务明细，失败长文截断，截断 4 格，浮层 560×900 | — | A7 |
| 07 账号供应 | 任务明细 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/drawer) | [左右对照](adapt-shots/supplyhub-nevermore-drawer-admin-on-light-1440.webp) | 5.8% | 通过 | 右侧任务明细，失败长文截断，截断 4 格，浮层 560×900 | — | A7 |
| 07 账号供应 | 任务明细 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/drawer) | [左右对照](adapt-shots/supplyhub-nevermore-drawer-admin-on-dark-1440.webp) | 5.0% | 通过 | 右侧任务明细，失败长文截断，截断 4 格，浮层 560×900 | — | A7 |
| 07 账号供应 | 自助登录 · 第 2 步 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/login/1280) | [左右对照](adapt-shots/supplyhub-nevermore-login-admin-on-light-1280.webp) | 4.0% | 通过 | 自助登录第二步，只显示样例地址 | — | A7 |
| 07 账号供应 | 自助登录 · 第 2 步 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/login/1280) | [左右对照](adapt-shots/supplyhub-nevermore-login-admin-on-dark-1280.webp) | 4.0% | 通过 | 自助登录第二步，只显示样例地址 | — | A7 |
| 07 账号供应 | 自助登录 · 第 2 步 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/login) | [左右对照](adapt-shots/supplyhub-nevermore-login-admin-on-light-1440.webp) | 3.7% | 通过 | 自助登录第二步，只显示样例地址 | — | A7 |
| 07 账号供应 | 自助登录 · 第 2 步 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/login) | [左右对照](adapt-shots/supplyhub-nevermore-login-admin-on-dark-1440.webp) | 3.7% | 通过 | 自助登录第二步，只显示样例地址 | — | A7 |
| 07 账号供应 | RT 提取成功 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/rt/1280) | [左右对照](adapt-shots/supplyhub-nevermore-rt-admin-on-light-1280.webp) | 3.9% | 通过 | 模拟取回，列表显示标识，未复制凭据 | — | A7 |
| 07 账号供应 | RT 提取成功 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/rt/1280) | [左右对照](adapt-shots/supplyhub-nevermore-rt-admin-on-dark-1280.webp) | 4.0% | 通过 | 模拟取回，列表显示标识，未复制凭据 | — | A7 |
| 07 账号供应 | RT 提取成功 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/rt) | [左右对照](adapt-shots/supplyhub-nevermore-rt-admin-on-light-1440.webp) | 3.5% | 通过 | 模拟取回，列表显示标识，未复制凭据 | — | A7 |
| 07 账号供应 | RT 提取成功 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/rt) | [左右对照](adapt-shots/supplyhub-nevermore-rt-admin-on-dark-1440.webp) | 3.6% | 通过 | 模拟取回，列表显示标识，未复制凭据 | — | A7 |
| 07 账号供应 | 交付单校验失败 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/validation/1280) | [左右对照](adapt-shots/supplyhub-nevermore-validation-admin-on-light-1280.webp) | 5.2% | 通过 | 空提交，必填项提示，未写入 | — | A7 |
| 07 账号供应 | 交付单校验失败 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/validation/1280) | [左右对照](adapt-shots/supplyhub-nevermore-validation-admin-on-dark-1280.webp) | 5.2% | 通过 | 空提交，必填项提示，未写入 | — | A7 |
| 07 账号供应 | 交付单校验失败 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/validation) | [左右对照](adapt-shots/supplyhub-nevermore-validation-admin-on-light-1440.webp) | 4.5% | 通过 | 空提交，必填项提示，未写入 | — | A7 |
| 07 账号供应 | 交付单校验失败 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/validation) | [左右对照](adapt-shots/supplyhub-nevermore-validation-admin-on-dark-1440.webp) | 4.4% | 通过 | 空提交，必填项提示，未写入 | — | A7 |
| 07 账号供应 | Supply Hub 未连接 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/offline/1280) | [左右对照](adapt-shots/supplyhub-nevermore-offline-admin-on-light-1280.webp) | 6.7% | 通过 | 先成功后离线，仅保留已读快照 | — | A7 |
| 07 账号供应 | Supply Hub 未连接 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/offline/1280) | [左右对照](adapt-shots/supplyhub-nevermore-offline-admin-on-dark-1280.webp) | 6.6% | 通过 | 先成功后离线，仅保留已读快照 | — | A7 |
| 07 账号供应 | Supply Hub 未连接 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/offline) | [左右对照](adapt-shots/supplyhub-nevermore-offline-admin-on-light-1440.webp) | 6.1% | 通过 | 先成功后离线，仅保留已读快照 | — | A7 |
| 07 账号供应 | Supply Hub 未连接 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/offline) | [左右对照](adapt-shots/supplyhub-nevermore-offline-admin-on-dark-1440.webp) | 5.9% | 通过 | 先成功后离线，仅保留已读快照 | — | A7 |
| 07 账号供应 | 加载中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/supplyhub-nevermore.html#light/admin/loading/1280) | [左右对照](adapt-shots/supplyhub-nevermore-loading-admin-on-light-1280.webp) | 2.3% | 通过 | 等待账号列表，未宣称总数 | — | A7 |
| 07 账号供应 | 加载中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/supplyhub-nevermore.html#dark/admin/loading/1280) | [左右对照](adapt-shots/supplyhub-nevermore-loading-admin-on-dark-1280.webp) | 2.4% | 通过 | 等待账号列表，未宣称总数 | — | A7 |
| 07 账号供应 | 加载中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/supplyhub-nevermore.html#light/admin/loading) | [左右对照](adapt-shots/supplyhub-nevermore-loading-admin-on-light-1440.webp) | 2.1% | 通过 | 等待账号列表，未宣称总数 | — | A7 |
| 07 账号供应 | 加载中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/supplyhub-nevermore.html#dark/admin/loading) | [左右对照](adapt-shots/supplyhub-nevermore-loading-admin-on-dark-1440.webp) | 2.2% | 通过 | 等待账号列表，未宣称总数 | — | A7 |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/default/1920) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-light-1920.webp) | 3.9% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/default/1920) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-dark-1920.webp) | 3.8% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/supplyhub-nevermore.html#light/admin/default/fluid) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-light-2560.webp) | 2.9% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 概览默认 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/supplyhub-nevermore.html#dark/admin/default/fluid) | [左右对照](adapt-shots/supplyhub-nevermore-default-admin-on-dark-2560.webp) | 2.8% | 通过 | 类型计数和收益来自合成数据 | — | A7 |
| 07 账号供应 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/supplyhub-nevermore.html#dark/admin/offline/1280) | [实图](adapt-shots/supplyhub-nevermore-cold-admin-on-dark-1280.png) | — | 通过 | 2 次 503，全局提示 0 条，D3 明示暂无可用快照 | — | A7、A0 |
| 07 账号供应 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/supplyhub-nevermore.html#dark/admin/offline) | [实图](adapt-shots/supplyhub-nevermore-cold-admin-on-dark-1440.png) | — | 通过 | 2 次 503，全局提示 0 条，D3 明示暂无可用快照 | — | A7、A0 |
| 07 账号供应 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/supplyhub-nevermore.html#light/admin/offline/1280) | [实图](adapt-shots/supplyhub-nevermore-cold-admin-on-light-1280.png) | — | 通过 | 2 次 503，全局提示 0 条，D3 明示暂无可用快照 | — | A7、A0 |
| 07 账号供应 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/supplyhub-nevermore.html#light/admin/offline) | [实图](adapt-shots/supplyhub-nevermore-cold-admin-on-light-1440.png) | — | 通过 | 2 次 503，全局提示 0 条，D3 明示暂无可用快照 | — | A7、A0 |

### 08 API Key 渠道

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/supplyhub-newapi.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-light-1280.webp) | 4.9% / 4.6% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/supplyhub-newapi.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-dark-1280.webp) | 5.1% / 4.7% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/supplyhub-newapi.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-light-1440.webp) | 4.4% / 4.7% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/supplyhub-newapi.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-dark-1440.webp) | 4.6% / 4.9% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 受限直达 | 平台管理员 | 关 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-off-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 平台管理员 | 关 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-off-dark-1280.webp) | 1.1% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 平台管理员 | 关 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-off-light-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 平台管理员 | 关 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-off-dark-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 总代理 | 开 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-agent-on-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 总代理 | 开 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-agent-on-dark-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 总代理 | 开 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-agent-on-light-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 总代理 | 开 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-agent-on-dark-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 管理供应商 | 开 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-manager-on-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 管理供应商 | 开 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-manager-on-dark-1280.webp) | 1.1% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 管理供应商 | 开 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-manager-on-light-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 管理供应商 | 开 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-manager-on-dark-1440.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 子供应商 | 开 | 浅 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-standard-on-light-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 子供应商 | 开 | 深 | 1280×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404/1280) | [左右对照](adapt-shots/supplyhub-newapi-default-standard-on-dark-1280.webp) | 1.0% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 子供应商 | 开 | 浅 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#light/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-standard-on-light-1440.webp) | 0.8% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 受限直达 | 子供应商 | 开 | 深 | 1440×900 | 合成鉴权 | [404 参照](preview/fallback.html#dark/admin/e404) | [左右对照](adapt-shots/supplyhub-newapi-default-standard-on-dark-1440.webp) | 0.9% | 通过 | 菜单隐藏，直达 404，受限请求 0 | — | A0 |
| 08 API Key 渠道 | 探测成功 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/probe-ok/1280) | [左右对照](adapt-shots/supplyhub-newapi-probe-ok-admin-on-light-1280.webp) | 5.4% | 通过 | 模拟结果 123 ms，可重新探测，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 探测成功 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/probe-ok/1280) | [左右对照](adapt-shots/supplyhub-newapi-probe-ok-admin-on-dark-1280.webp) | 4.7% | 通过 | 模拟结果 123 ms，可重新探测，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 探测成功 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/probe-ok) | [左右对照](adapt-shots/supplyhub-newapi-probe-ok-admin-on-light-1440.webp) | 5.0% | 通过 | 模拟结果 123 ms，可重新探测，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 探测成功 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/probe-ok) | [左右对照](adapt-shots/supplyhub-newapi-probe-ok-admin-on-dark-1440.webp) | 4.4% | 通过 | 模拟结果 123 ms，可重新探测，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 探测失败 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/probe-fail/1280) | [左右对照](adapt-shots/supplyhub-newapi-probe-fail-admin-on-light-1280.webp) | 5.6% | 通过 | 显示脱敏超时原因，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 探测失败 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/probe-fail/1280) | [左右对照](adapt-shots/supplyhub-newapi-probe-fail-admin-on-dark-1280.webp) | 4.9% | 通过 | 显示脱敏超时原因，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 探测失败 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/probe-fail) | [左右对照](adapt-shots/supplyhub-newapi-probe-fail-admin-on-light-1440.webp) | 5.1% | 通过 | 显示脱敏超时原因，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 探测失败 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/probe-fail) | [左右对照](adapt-shots/supplyhub-newapi-probe-fail-admin-on-dark-1440.webp) | 4.5% | 通过 | 显示脱敏超时原因，浮层 420×389 | — | A8 |
| 08 API Key 渠道 | 测速中 | 平台管理员 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/supplyhub-newapi.html#light/admin/testing/1280) | [左右对照](adapt-shots/supplyhub-newapi-testing-admin-on-light-1280.webp) | 3.6% | 通过 | 等待测速，未用前端计时 | — | A8 |
| 08 API Key 渠道 | 测速中 | 平台管理员 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/supplyhub-newapi.html#dark/admin/testing/1280) | [左右对照](adapt-shots/supplyhub-newapi-testing-admin-on-dark-1280.webp) | 3.8% | 通过 | 等待测速，未用前端计时 | — | A8 |
| 08 API Key 渠道 | 测速中 | 平台管理员 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/supplyhub-newapi.html#light/admin/testing) | [左右对照](adapt-shots/supplyhub-newapi-testing-admin-on-light-1440.webp) | 3.3% | 通过 | 等待测速，未用前端计时 | — | A8 |
| 08 API Key 渠道 | 测速中 | 平台管理员 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/supplyhub-newapi.html#dark/admin/testing) | [左右对照](adapt-shots/supplyhub-newapi-testing-admin-on-dark-1440.webp) | 3.5% | 通过 | 等待测速，未用前端计时 | — | A8 |
| 08 API Key 渠道 | 同步失败 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/tasks/1280) | [左右对照](adapt-shots/supplyhub-newapi-tasks-admin-on-light-1280.webp) | 3.9% | 通过 | 任务成败并列，错误单行截断 | — | A8 |
| 08 API Key 渠道 | 同步失败 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/tasks/1280) | [左右对照](adapt-shots/supplyhub-newapi-tasks-admin-on-dark-1280.webp) | 3.9% | 通过 | 任务成败并列，错误单行截断 | — | A8 |
| 08 API Key 渠道 | 同步失败 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/tasks) | [左右对照](adapt-shots/supplyhub-newapi-tasks-admin-on-light-1440.webp) | 3.6% | 通过 | 任务成败并列，错误单行截断 | — | A8 |
| 08 API Key 渠道 | 同步失败 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/tasks) | [左右对照](adapt-shots/supplyhub-newapi-tasks-admin-on-dark-1440.webp) | 3.6% | 通过 | 任务成败并列，错误单行截断 | — | A8 |
| 08 API Key 渠道 | 资源列表 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/resources/1280) | [左右对照](adapt-shots/supplyhub-newapi-resources-admin-on-light-1280.webp) | 3.3% | 通过 | 按已知关联数组显示站点数 | — | A8 |
| 08 API Key 渠道 | 资源列表 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/resources/1280) | [左右对照](adapt-shots/supplyhub-newapi-resources-admin-on-dark-1280.webp) | 3.5% | 通过 | 按已知关联数组显示站点数 | — | A8 |
| 08 API Key 渠道 | 资源列表 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/resources) | [左右对照](adapt-shots/supplyhub-newapi-resources-admin-on-light-1440.webp) | 3.0% | 通过 | 按已知关联数组显示站点数 | — | A8 |
| 08 API Key 渠道 | 资源列表 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/resources) | [左右对照](adapt-shots/supplyhub-newapi-resources-admin-on-dark-1440.webp) | 3.1% | 通过 | 按已知关联数组显示站点数 | — | A8 |
| 08 API Key 渠道 | 新增 Azure | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/azure/1280) | [左右对照](adapt-shots/supplyhub-newapi-azure-admin-on-light-1280.webp) | 5.3% | 通过 | 右抽屉切至 Azure，显示版本字段，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 新增 Azure | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/azure/1280) | [左右对照](adapt-shots/supplyhub-newapi-azure-admin-on-dark-1280.webp) | 5.2% | 通过 | 右抽屉切至 Azure，显示版本字段，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 新增 Azure | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/azure) | [左右对照](adapt-shots/supplyhub-newapi-azure-admin-on-light-1440.webp) | 4.9% | 通过 | 右抽屉切至 Azure，显示版本字段，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 新增 Azure | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/azure) | [左右对照](adapt-shots/supplyhub-newapi-azure-admin-on-dark-1440.webp) | 4.9% | 通过 | 右抽屉切至 Azure，显示版本字段，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 校验出错 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/invalid/1280) | [左右对照](adapt-shots/supplyhub-newapi-invalid-admin-on-light-1280.webp) | 5.2% | 通过 | 空提交标注必填项，未写入，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 校验出错 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/invalid/1280) | [左右对照](adapt-shots/supplyhub-newapi-invalid-admin-on-dark-1280.webp) | 5.1% | 通过 | 空提交标注必填项，未写入，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 校验出错 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/invalid) | [左右对照](adapt-shots/supplyhub-newapi-invalid-admin-on-light-1440.webp) | 4.9% | 通过 | 空提交标注必填项，未写入，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 校验出错 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/invalid) | [左右对照](adapt-shots/supplyhub-newapi-invalid-admin-on-dark-1440.webp) | 4.8% | 通过 | 空提交标注必填项，未写入，浮层 560×900 | — | A8 |
| 08 API Key 渠道 | 未连接 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/offline/1280) | [左右对照](adapt-shots/supplyhub-newapi-offline-admin-on-light-1280.webp) | 6.4% | 通过 | 保留上次成功和重连入口 | — | A8 |
| 08 API Key 渠道 | 未连接 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/offline/1280) | [左右对照](adapt-shots/supplyhub-newapi-offline-admin-on-dark-1280.webp) | 6.6% | 通过 | 保留上次成功和重连入口 | — | A8 |
| 08 API Key 渠道 | 未连接 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/offline) | [左右对照](adapt-shots/supplyhub-newapi-offline-admin-on-light-1440.webp) | 5.8% | 通过 | 保留上次成功和重连入口 | — | A8 |
| 08 API Key 渠道 | 未连接 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/offline) | [左右对照](adapt-shots/supplyhub-newapi-offline-admin-on-dark-1440.webp) | 6.0% | 通过 | 保留上次成功和重连入口 | — | A8 |
| 08 API Key 渠道 | 无渠道 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/empty/1280) | [左右对照](adapt-shots/supplyhub-newapi-empty-admin-on-light-1280.webp) | 2.8% | 通过 | 无渠道，给出新增资源入口 | — | A8 |
| 08 API Key 渠道 | 无渠道 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/empty/1280) | [左右对照](adapt-shots/supplyhub-newapi-empty-admin-on-dark-1280.webp) | 2.8% | 通过 | 无渠道，给出新增资源入口 | — | A8 |
| 08 API Key 渠道 | 无渠道 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/empty) | [左右对照](adapt-shots/supplyhub-newapi-empty-admin-on-light-1440.webp) | 2.5% | 通过 | 无渠道，给出新增资源入口 | — | A8 |
| 08 API Key 渠道 | 无渠道 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/empty) | [左右对照](adapt-shots/supplyhub-newapi-empty-admin-on-dark-1440.webp) | 2.6% | 通过 | 无渠道，给出新增资源入口 | — | A8 |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/default/1920) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-light-1920.webp) | 3.6% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/default/1920) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-dark-1920.webp) | 3.7% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/supplyhub-newapi.html#light/admin/default/fluid) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-light-2560.webp) | 2.8% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 渠道 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/supplyhub-newapi.html#dark/admin/default/fluid) | [左右对照](adapt-shots/supplyhub-newapi-default-admin-on-dark-2560.webp) | 2.9% | 通过 | 8 个样例渠道，无最近实测 | — | A8 |
| 08 API Key 渠道 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/supplyhub-newapi.html#dark/admin/offline/1280) | [实图](adapt-shots/supplyhub-newapi-cold-admin-on-dark-1280.png) | — | 通过 | 2 次 503，全局提示 0 条，主区明确无快照 | — | A8、A0 |
| 08 API Key 渠道 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/supplyhub-newapi.html#dark/admin/offline) | [实图](adapt-shots/supplyhub-newapi-cold-admin-on-dark-1440.png) | — | 通过 | 2 次 503，全局提示 0 条，主区明确无快照 | — | A8、A0 |
| 08 API Key 渠道 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/supplyhub-newapi.html#light/admin/offline/1280) | [实图](adapt-shots/supplyhub-newapi-cold-admin-on-light-1280.png) | — | 通过 | 2 次 503，全局提示 0 条，主区明确无快照 | — | A8、A0 |
| 08 API Key 渠道 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/supplyhub-newapi.html#light/admin/offline) | [实图](adapt-shots/supplyhub-newapi-cold-admin-on-light-1440.png) | — | 通过 | 2 次 503，全局提示 0 条，主区明确无快照 | — | A8、A0 |

### 09 常见问题

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/faq-default-admin-on-light-1280.webp) | 1.5% / 4.0% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 深 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/faq-default-admin-on-dark-1280.webp) | 1.5% / 4.1% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/faq-default-admin-on-light-1440.webp) | 1.3% / 4.2% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 深 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/faq-default-admin-on-dark-1440.webp) | 1.3% / 4.3% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 关 | 浅 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/faq-default-admin-off-light-1280.webp) | 1.5% / 3.8% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 关 | 深 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/faq-default-admin-off-dark-1280.webp) | 1.5% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 关 | 浅 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/faq-default-admin-off-light-1440.webp) | 1.3% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 关 | 深 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/faq-default-admin-off-dark-1440.webp) | 1.3% / 4.1% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 总代理 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/faq-default-agent-on-light-1280.webp) | 1.5% / 3.5% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 总代理 | 开 | 深 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/faq-default-agent-on-dark-1280.webp) | 1.5% / 3.5% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 总代理 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#light/vendor/default) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/faq-default-agent-on-light-1440.webp) | 1.3% / 3.7% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 总代理 | 开 | 深 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/vendor/default) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/faq-default-agent-on-dark-1440.webp) | 1.3% / 3.9% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 管理供应商 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/faq-default-manager-on-light-1280.webp) | 1.5% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 管理供应商 | 开 | 深 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/faq-default-manager-on-dark-1280.webp) | 1.5% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 管理供应商 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#light/vendor/default) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/faq-default-manager-on-light-1440.webp) | 1.3% / 3.6% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 管理供应商 | 开 | 深 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/vendor/default) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/faq-default-manager-on-dark-1440.webp) | 1.3% / 4.0% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A9 |
| 09 常见问题 | 默认 | 子供应商 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#light/supplier/default/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/faq-default-standard-on-light-1280.webp) | 1.5% / 3.0% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 子供应商 | 开 | 深 | 1280×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/supplier/default/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/faq-default-standard-on-dark-1280.webp) | 1.5% / 3.0% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 子供应商 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#light/supplier/default) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/faq-default-standard-on-light-1440.webp) | 1.3% / 2.9% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 子供应商 | 开 | 深 | 1440×900 | 合成身份＋静态 | [内容](preview/faq.html#dark/supplier/default) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/faq-default-standard-on-dark-1440.webp) | 1.3% / 2.9% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | invalid_grant | 平台管理员 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/search/1280) | [左右对照](adapt-shots/faq-search-admin-on-light-1280.webp) | 1.8% | 通过 | 按错误码检索，保留原词 | — | A9 |
| 09 常见问题 | invalid_grant | 平台管理员 | 开 | 深 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/search/1280) | [左右对照](adapt-shots/faq-search-admin-on-dark-1280.webp) | 1.9% | 通过 | 按错误码检索，保留原词 | — | A9 |
| 09 常见问题 | invalid_grant | 平台管理员 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/search) | [左右对照](adapt-shots/faq-search-admin-on-light-1440.webp) | 1.9% | 通过 | 按错误码检索，保留原词 | — | A9 |
| 09 常见问题 | invalid_grant | 平台管理员 | 开 | 深 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/search) | [左右对照](adapt-shots/faq-search-admin-on-dark-1440.webp) | 1.9% | 通过 | 按错误码检索，保留原词 | — | A9 |
| 09 常见问题 | 网络与代理 | 平台管理员 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/network/1280) | [左右对照](adapt-shots/faq-network-admin-on-light-1280.webp) | 1.6% | 通过 | 定位网络与代理分类 | — | A9 |
| 09 常见问题 | 网络与代理 | 平台管理员 | 开 | 深 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/network/1280) | [左右对照](adapt-shots/faq-network-admin-on-dark-1280.webp) | 1.7% | 通过 | 定位网络与代理分类 | — | A9 |
| 09 常见问题 | 网络与代理 | 平台管理员 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/network) | [左右对照](adapt-shots/faq-network-admin-on-light-1440.webp) | 1.5% | 通过 | 定位网络与代理分类 | — | A9 |
| 09 常见问题 | 网络与代理 | 平台管理员 | 开 | 深 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/network) | [左右对照](adapt-shots/faq-network-admin-on-dark-1440.webp) | 1.5% | 通过 | 定位网络与代理分类 | — | A9 |
| 09 常见问题 | 无结果 | 平台管理员 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/empty/1280) | [左右对照](adapt-shots/faq-empty-admin-on-light-1280.webp) | 2.3% | 通过 | 拼写错误命中空提示 | — | A9 |
| 09 常见问题 | 无结果 | 平台管理员 | 开 | 深 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/empty/1280) | [左右对照](adapt-shots/faq-empty-admin-on-dark-1280.webp) | 2.3% | 通过 | 拼写错误命中空提示 | — | A9 |
| 09 常见问题 | 无结果 | 平台管理员 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/empty) | [左右对照](adapt-shots/faq-empty-admin-on-light-1440.webp) | 2.1% | 通过 | 拼写错误命中空提示 | — | A9 |
| 09 常见问题 | 无结果 | 平台管理员 | 开 | 深 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/empty) | [左右对照](adapt-shots/faq-empty-admin-on-dark-1440.webp) | 2.1% | 通过 | 拼写错误命中空提示 | — | A9 |
| 09 常见问题 | 上号指引 | 平台管理员 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/onboarding/1280) | [左右对照](adapt-shots/faq-onboarding-admin-on-light-1280.webp) | 1.1% | 通过 | 切换至上号指引 | — | A9 |
| 09 常见问题 | 上号指引 | 平台管理员 | 开 | 深 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/onboarding/1280) | [左右对照](adapt-shots/faq-onboarding-admin-on-dark-1280.webp) | 1.1% | 通过 | 切换至上号指引 | — | A9 |
| 09 常见问题 | 上号指引 | 平台管理员 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/onboarding) | [左右对照](adapt-shots/faq-onboarding-admin-on-light-1440.webp) | 2.0% | 通过 | 切换至上号指引 | — | A9 |
| 09 常见问题 | 上号指引 | 平台管理员 | 开 | 深 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/onboarding) | [左右对照](adapt-shots/faq-onboarding-admin-on-dark-1440.webp) | 2.0% | 通过 | 切换至上号指引 | — | A9 |
| 09 常见问题 | 原因与评分 | 平台管理员 | 开 | 浅 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/reference/1280) | [左右对照](adapt-shots/faq-reference-admin-on-light-1280.webp) | 1.7% | 通过 | 原因代码及评分规则 | — | A9 |
| 09 常见问题 | 原因与评分 | 平台管理员 | 开 | 深 | 1280×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/reference/1280) | [左右对照](adapt-shots/faq-reference-admin-on-dark-1280.webp) | 1.8% | 通过 | 原因代码及评分规则 | — | A9 |
| 09 常见问题 | 原因与评分 | 平台管理员 | 开 | 浅 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/reference) | [左右对照](adapt-shots/faq-reference-admin-on-light-1440.webp) | 1.6% | 通过 | 原因代码及评分规则 | — | A9 |
| 09 常见问题 | 原因与评分 | 平台管理员 | 开 | 深 | 1440×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/reference) | [左右对照](adapt-shots/faq-reference-admin-on-dark-1440.webp) | 1.5% | 通过 | 原因代码及评分规则 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 浅 | 1920×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/default/1920) | [左右对照](adapt-shots/faq-default-admin-on-light-1920.webp) | 5.6% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 深 | 1920×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/default/1920) | [左右对照](adapt-shots/faq-default-admin-on-dark-1920.webp) | 5.6% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 浅 | 2560×900 | 合成身份＋静态 | [同态](preview/faq.html#light/admin/default/fluid) | [左右对照](adapt-shots/faq-default-admin-on-light-2560.webp) | 4.3% | 通过 | 静态知识库，检索与分类 | — | A9 |
| 09 常见问题 | 默认 | 平台管理员 | 开 | 深 | 2560×900 | 合成身份＋静态 | [同态](preview/faq.html#dark/admin/default/fluid) | [左右对照](adapt-shots/faq-default-admin-on-dark-2560.webp) | 4.3% | 通过 | 静态知识库，检索与分类 | — | A9 |

### 10 登录

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 10 登录 | 默认 | 匿名 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/login.html#light/admin/default/1280) | [左右对照](adapt-shots/login-default-anon-on-light-1280.webp) | 0.5% | 通过 | 匿名表单，无受保护菜单 | — | A10 |
| 10 登录 | 默认 | 匿名 | 开 | 深 | 1280×900 | 合成 | [同态](preview/login.html#dark/admin/default/1280) | [左右对照](adapt-shots/login-default-anon-on-dark-1280.webp) | 0.5% | 通过 | 匿名表单，无受保护菜单 | — | A10 |
| 10 登录 | 默认 | 匿名 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/login.html#light/admin/default) | [左右对照](adapt-shots/login-default-anon-on-light-1440.webp) | 0.4% | 通过 | 匿名表单，无受保护菜单 | — | A10 |
| 10 登录 | 默认 | 匿名 | 开 | 深 | 1440×900 | 合成 | [同态](preview/login.html#dark/admin/default) | [左右对照](adapt-shots/login-default-anon-on-dark-1440.webp) | 0.4% | 通过 | 匿名表单，无受保护菜单 | — | A10 |
| 10 登录 | 聚焦 | 匿名 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/login.html#light/admin/focus/1280) | [左右对照](adapt-shots/login-focus-anon-on-light-1280.webp) | 0.5% | 通过 | 账号输入框实际获得焦点 | — | A10 |
| 10 登录 | 聚焦 | 匿名 | 开 | 深 | 1280×900 | 合成 | [同态](preview/login.html#dark/admin/focus/1280) | [左右对照](adapt-shots/login-focus-anon-on-dark-1280.webp) | 0.5% | 通过 | 账号输入框实际获得焦点 | — | A10 |
| 10 登录 | 聚焦 | 匿名 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/login.html#light/admin/focus) | [左右对照](adapt-shots/login-focus-anon-on-light-1440.webp) | 0.4% | 通过 | 账号输入框实际获得焦点 | — | A10 |
| 10 登录 | 聚焦 | 匿名 | 开 | 深 | 1440×900 | 合成 | [同态](preview/login.html#dark/admin/focus) | [左右对照](adapt-shots/login-focus-anon-on-dark-1440.webp) | 0.4% | 通过 | 账号输入框实际获得焦点 | — | A10 |
| 10 登录 | 凭据错误 | 匿名 | 开 | 浅 | 1280×900 | 合成 401 | [同态](preview/login.html#light/admin/error/1280) | [左右对照](adapt-shots/login-error-anon-on-light-1280.webp) | 0.5% | 通过 | 401 行内错误，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 凭据错误 | 匿名 | 开 | 深 | 1280×900 | 合成 401 | [同态](preview/login.html#dark/admin/error/1280) | [左右对照](adapt-shots/login-error-anon-on-dark-1280.webp) | 0.5% | 通过 | 401 行内错误，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 凭据错误 | 匿名 | 开 | 浅 | 1440×900 | 合成 401 | [同态](preview/login.html#light/admin/error) | [左右对照](adapt-shots/login-error-anon-on-light-1440.webp) | 0.5% | 通过 | 401 行内错误，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 凭据错误 | 匿名 | 开 | 深 | 1440×900 | 合成 401 | [同态](preview/login.html#dark/admin/error) | [左右对照](adapt-shots/login-error-anon-on-dark-1440.webp) | 0.5% | 通过 | 401 行内错误，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 登录中 | 匿名 | 开 | 浅 | 1280×900 | 合成挂起 | [同态](preview/login.html#light/admin/loading/1280) | [左右对照](adapt-shots/login-loading-anon-on-light-1280.webp) | 1.3% | 通过 | 验证中，请求未返回 | — | A10 |
| 10 登录 | 登录中 | 匿名 | 开 | 深 | 1280×900 | 合成挂起 | [同态](preview/login.html#dark/admin/loading/1280) | [左右对照](adapt-shots/login-loading-anon-on-dark-1280.webp) | 0.4% | 通过 | 验证中，请求未返回 | — | A10 |
| 10 登录 | 登录中 | 匿名 | 开 | 浅 | 1440×900 | 合成挂起 | [同态](preview/login.html#light/admin/loading) | [左右对照](adapt-shots/login-loading-anon-on-light-1440.webp) | 1.1% | 通过 | 验证中，请求未返回 | — | A10 |
| 10 登录 | 登录中 | 匿名 | 开 | 深 | 1440×900 | 合成挂起 | [同态](preview/login.html#dark/admin/loading) | [左右对照](adapt-shots/login-loading-anon-on-dark-1440.webp) | 0.3% | 通过 | 验证中，请求未返回 | — | A10 |
| 10 登录 | 受限·需后端支持 | 匿名 | 开 | 浅 | 1280×900 | 合成 429 | [同态](preview/login.html#light/admin/limited/1280) | [左右对照](adapt-shots/login-limited-anon-on-light-1280.webp) | 1.0% | 通过 | 429 剩余时间按响应递减，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 受限·需后端支持 | 匿名 | 开 | 深 | 1280×900 | 合成 429 | [同态](preview/login.html#dark/admin/limited/1280) | [左右对照](adapt-shots/login-limited-anon-on-dark-1280.webp) | 1.0% | 通过 | 429 剩余时间按响应递减，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 受限·需后端支持 | 匿名 | 开 | 浅 | 1440×900 | 合成 429 | [同态](preview/login.html#light/admin/limited) | [左右对照](adapt-shots/login-limited-anon-on-light-1440.webp) | 0.9% | 通过 | 429 剩余时间按响应递减，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 受限·需后端支持 | 匿名 | 开 | 深 | 1440×900 | 合成 429 | [同态](preview/login.html#dark/admin/limited) | [左右对照](adapt-shots/login-limited-anon-on-dark-1440.webp) | 0.9% | 通过 | 429 剩余时间按响应递减，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 网关异常 | 匿名 | 开 | 浅 | 1280×900 | 合成 503 | [同态](preview/login.html#light/admin/gateway/1280) | [左右对照](adapt-shots/login-gateway-anon-on-light-1280.webp) | 1.8% | 通过 | 503 页内网关提示，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 网关异常 | 匿名 | 开 | 深 | 1280×900 | 合成 503 | [同态](preview/login.html#dark/admin/gateway/1280) | [左右对照](adapt-shots/login-gateway-anon-on-dark-1280.webp) | 1.8% | 通过 | 503 页内网关提示，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 网关异常 | 匿名 | 开 | 浅 | 1440×900 | 合成 503 | [同态](preview/login.html#light/admin/gateway) | [左右对照](adapt-shots/login-gateway-anon-on-light-1440.webp) | 1.6% | 通过 | 503 页内网关提示，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 网关异常 | 匿名 | 开 | 深 | 1440×900 | 合成 503 | [同态](preview/login.html#dark/admin/gateway) | [左右对照](adapt-shots/login-gateway-anon-on-dark-1440.webp) | 1.6% | 通过 | 503 页内网关提示，D5 仅页内展示，焦点回密码框 | — | A0、A10 |
| 10 登录 | 默认 | 匿名 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/login.html#light/admin/default/1920) | [左右对照](adapt-shots/login-default-anon-on-light-1920.webp) | 0.3% | 通过 | 匿名表单，无受保护菜单 | — | A10 |
| 10 登录 | 默认 | 匿名 | 开 | 深 | 1920×900 | 合成 | [同态](preview/login.html#dark/admin/default/1920) | [左右对照](adapt-shots/login-default-anon-on-dark-1920.webp) | 0.3% | 通过 | 匿名表单，无受保护菜单 | — | A10 |
| 10 登录 | 默认 | 匿名 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/login.html#light/admin/default/fluid) | [左右对照](adapt-shots/login-default-anon-on-light-2560.webp) | 0.2% | 通过 | 匿名表单，无受保护菜单 | — | A10 |
| 10 登录 | 默认 | 匿名 | 开 | 深 | 2560×900 | 合成 | [同态](preview/login.html#dark/admin/default/fluid) | [左右对照](adapt-shots/login-default-anon-on-dark-2560.webp) | 0.2% | 通过 | 匿名表单，无受保护菜单 | — | A10 |

### 10 个人中心

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/profile.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/profile-default-admin-on-light-1280.webp) | 2.0% / 3.9% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/profile.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/profile-default-admin-on-dark-1280.webp) | 2.0% / 4.1% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/profile.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/profile-default-admin-on-light-1440.webp) | 1.7% / 4.1% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/profile.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/profile-default-admin-on-dark-1440.webp) | 1.8% / 4.2% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/profile.html#light/admin/default/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/profile-default-admin-off-light-1280.webp) | 2.0% / 3.8% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/profile.html#dark/admin/default/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/profile-default-admin-off-dark-1280.webp) | 2.0% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/profile.html#light/admin/default) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/profile-default-admin-off-light-1440.webp) | 1.7% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/profile.html#dark/admin/default) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/profile-default-admin-off-dark-1440.webp) | 1.8% / 4.1% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/profile.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/profile-default-agent-on-light-1280.webp) | 1.9% / 3.4% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/profile.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/profile-default-agent-on-dark-1280.webp) | 2.0% / 3.5% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/profile.html#light/vendor/default) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/profile-default-agent-on-light-1440.webp) | 1.8% / 3.7% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/profile.html#dark/vendor/default) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/profile-default-agent-on-dark-1440.webp) | 1.8% / 3.8% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/profile.html#light/vendor/default/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/profile-default-manager-on-light-1280.webp) | 2.2% / 3.6% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/profile.html#dark/vendor/default/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/profile-default-manager-on-dark-1280.webp) | 2.3% / 3.7% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/profile.html#light/vendor/default) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/profile-default-manager-on-light-1440.webp) | 1.9% / 3.5% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/profile.html#dark/vendor/default) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/profile-default-manager-on-dark-1440.webp) | 2.0% / 4.0% | 通过 | G2 同类供应商内容，管理供应商壳层，两区通过 | — | A10 |
| 10 个人中心 | 基本设置 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/profile.html#light/supplier/default/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/profile-default-standard-on-light-1280.webp) | 1.9% / 2.9% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/profile.html#dark/supplier/default/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/profile-default-standard-on-dark-1280.webp) | 2.0% / 2.9% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/profile.html#light/supplier/default) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/profile-default-standard-on-light-1440.webp) | 1.8% / 2.8% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/profile.html#dark/supplier/default) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/profile-default-standard-on-dark-1440.webp) | 1.8% / 2.8% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 保存成功 | 平台管理员 | 开 | 浅 | 1280×900 | 合成只读 | [目标](preview/profile.html#light/admin/saved/1280) | [左右对照](adapt-shots/profile-saved-admin-on-light-1280.webp) | 2.5% | 阻塞 | B30 保存禁用，右侧只能取到只读页 | 能力 | A10、后端 |
| 10 个人中心 | 保存成功 | 平台管理员 | 开 | 深 | 1280×900 | 合成只读 | [目标](preview/profile.html#dark/admin/saved/1280) | [左右对照](adapt-shots/profile-saved-admin-on-dark-1280.webp) | 2.6% | 阻塞 | B30 保存禁用，右侧只能取到只读页 | 能力 | A10、后端 |
| 10 个人中心 | 保存成功 | 平台管理员 | 开 | 浅 | 1440×900 | 合成只读 | [目标](preview/profile.html#light/admin/saved) | [左右对照](adapt-shots/profile-saved-admin-on-light-1440.webp) | 2.3% | 阻塞 | B30 保存禁用，右侧只能取到只读页 | 能力 | A10、后端 |
| 10 个人中心 | 保存成功 | 平台管理员 | 开 | 深 | 1440×900 | 合成只读 | [目标](preview/profile.html#dark/admin/saved) | [左右对照](adapt-shots/profile-saved-admin-on-dark-1440.webp) | 2.4% | 阻塞 | B30 保存禁用，右侧只能取到只读页 | 能力 | A10、后端 |
| 10 个人中心 | 密码校验出错 | 平台管理员 | 开 | 浅 | 1280×900 | 合成只读 | [目标](preview/profile.html#light/admin/invalid/1280) | [左右对照](adapt-shots/profile-invalid-admin-on-light-1280.webp) | 2.3% | 阻塞 | B30 只能打开禁用的密码表单 | 能力 | A10、后端 |
| 10 个人中心 | 密码校验出错 | 平台管理员 | 开 | 深 | 1280×900 | 合成只读 | [目标](preview/profile.html#dark/admin/invalid/1280) | [左右对照](adapt-shots/profile-invalid-admin-on-dark-1280.webp) | 2.3% | 阻塞 | B30 只能打开禁用的密码表单 | 能力 | A10、后端 |
| 10 个人中心 | 密码校验出错 | 平台管理员 | 开 | 浅 | 1440×900 | 合成只读 | [目标](preview/profile.html#light/admin/invalid) | [左右对照](adapt-shots/profile-invalid-admin-on-light-1440.webp) | 2.2% | 阻塞 | B30 只能打开禁用的密码表单 | 能力 | A10、后端 |
| 10 个人中心 | 密码校验出错 | 平台管理员 | 开 | 深 | 1440×900 | 合成只读 | [目标](preview/profile.html#dark/admin/invalid) | [左右对照](adapt-shots/profile-invalid-admin-on-dark-1440.webp) | 2.2% | 阻塞 | B30 只能打开禁用的密码表单 | 能力 | A10、后端 |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/profile.html#light/admin/default/1920) | [左右对照](adapt-shots/profile-default-admin-on-light-1920.webp) | 1.6% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/profile.html#dark/admin/default/1920) | [左右对照](adapt-shots/profile-default-admin-on-dark-1920.webp) | 1.7% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/profile.html#light/admin/default/fluid) | [左右对照](adapt-shots/profile-default-admin-on-light-2560.webp) | 1.2% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 基本设置 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/profile.html#dark/admin/default/fluid) | [左右对照](adapt-shots/profile-default-admin-on-dark-2560.webp) | 1.3% | 通过 | B30 身份可读，昵称和密码编辑不可用 | — | A10 |
| 10 个人中心 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1280×900 | 隔离网关只读 | [近似](preview/profile.html#dark/admin/default/1280) | [实图](adapt-shots/profile-cold-admin-on-dark-1280.png) | — | 通过 | 2 次 503，全局提示 0 条，身份读取成功 | — | A10、A0 |
| 10 个人中心 | 无配置冷启动 | 平台管理员 | 开 | 深 | 1440×900 | 隔离网关只读 | [近似](preview/profile.html#dark/admin/default) | [实图](adapt-shots/profile-cold-admin-on-dark-1440.png) | — | 通过 | 2 次 503，全局提示 0 条，身份读取成功 | — | A10、A0 |
| 10 个人中心 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1280×900 | 隔离网关只读 | [近似](preview/profile.html#light/admin/default/1280) | [实图](adapt-shots/profile-cold-admin-on-light-1280.png) | — | 通过 | 2 次 503，全局提示 0 条，身份读取成功 | — | A10、A0 |
| 10 个人中心 | 无配置冷启动 | 平台管理员 | 开 | 浅 | 1440×900 | 隔离网关只读 | [近似](preview/profile.html#light/admin/default) | [实图](adapt-shots/profile-cold-admin-on-light-1440.png) | — | 通过 | 2 次 503，全局提示 0 条，身份读取成功 | — | A10、A0 |

### 10 异常页

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 10 异常页 | 404 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/fallback.html#light/admin/e404/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/fallback-e404-admin-on-light-1280.webp) | 0.2% / 4.0% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/fallback-e404-admin-on-dark-1280.webp) | 0.2% / 4.1% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/fallback.html#light/admin/e404) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/fallback-e404-admin-on-light-1440.webp) | 0.1% / 4.1% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/fallback-e404-admin-on-dark-1440.webp) | 0.1% / 4.3% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 关 | 浅 | 1280×900 | 合成 | [内容](preview/fallback.html#light/admin/e404/1280) · [壳层](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/fallback-e404-admin-off-light-1280.webp) | 0.2% / 3.8% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 关 | 深 | 1280×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404/1280) · [壳层](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/fallback-e404-admin-off-dark-1280.webp) | 0.2% / 3.9% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 关 | 浅 | 1440×900 | 合成 | [内容](preview/fallback.html#light/admin/e404) · [壳层](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/fallback-e404-admin-off-light-1440.webp) | 0.1% / 4.0% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 关 | 深 | 1440×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404) · [壳层](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/fallback-e404-admin-off-dark-1440.webp) | 0.1% / 4.1% | 通过 | G2 管理员内容，关闭后隐藏供应入口并显示 1/1，两区通过 | — | A10 |
| 10 异常页 | 404 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/fallback.html#light/admin/e404/1280) · [壳层](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/fallback-e404-agent-on-light-1280.webp) | 0.2% / 3.4% | 通过 | G2 共用 404 内容，总代理壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 总代理 | 开 | 深 | 1280×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404/1280) · [壳层](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/fallback-e404-agent-on-dark-1280.webp) | 0.2% / 3.5% | 通过 | G2 共用 404 内容，总代理壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/fallback.html#light/admin/e404) · [壳层](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/fallback-e404-agent-on-light-1440.webp) | 0.1% / 3.7% | 通过 | G2 共用 404 内容，总代理壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 总代理 | 开 | 深 | 1440×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404) · [壳层](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/fallback-e404-agent-on-dark-1440.webp) | 0.1% / 3.8% | 通过 | G2 共用 404 内容，总代理壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/fallback.html#light/admin/e404/1280) · [壳层](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/fallback-e404-manager-on-light-1280.webp) | 0.2% / 3.7% | 通过 | G2 共用 404 内容，管理供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404/1280) · [壳层](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/fallback-e404-manager-on-dark-1280.webp) | 0.2% / 3.7% | 通过 | G2 共用 404 内容，管理供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/fallback.html#light/admin/e404) · [壳层](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/fallback-e404-manager-on-light-1440.webp) | 0.1% / 3.5% | 通过 | G2 共用 404 内容，管理供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404) · [壳层](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/fallback-e404-manager-on-dark-1440.webp) | 0.1% / 4.0% | 通过 | G2 共用 404 内容，管理供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [内容](preview/fallback.html#light/admin/e404/1280) · [壳层](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/fallback-e404-standard-on-light-1280.webp) | 0.2% / 2.9% | 通过 | G2 共用 404 内容，子供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404/1280) · [壳层](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/fallback-e404-standard-on-dark-1280.webp) | 0.2% / 3.0% | 通过 | G2 共用 404 内容，子供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [内容](preview/fallback.html#light/admin/e404) · [壳层](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/fallback-e404-standard-on-light-1440.webp) | 0.1% / 2.8% | 通过 | G2 共用 404 内容，子供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 404 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [内容](preview/fallback.html#dark/admin/e404) · [壳层](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/fallback-e404-standard-on-dark-1440.webp) | 0.1% / 2.9% | 通过 | G2 共用 404 内容，子供应商壳层，两区通过 | — | A10 |
| 10 异常页 | 403 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/fallback.html#light/admin/e403/1280) | [左右对照](adapt-shots/fallback-e403-agent-on-light-1280.webp) | 1.2% | 通过 | 稿内切换为总代理，应用使用通用无权限说明 | — | A10 |
| 10 异常页 | 403 | 总代理 | 开 | 深 | 1280×900 | 合成 | [同态](preview/fallback.html#dark/admin/e403/1280) | [左右对照](adapt-shots/fallback-e403-agent-on-dark-1280.webp) | 1.2% | 通过 | 稿内切换为总代理，应用使用通用无权限说明 | — | A10 |
| 10 异常页 | 403 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/fallback.html#light/admin/e403) | [左右对照](adapt-shots/fallback-e403-agent-on-light-1440.webp) | 1.0% | 通过 | 稿内切换为总代理，应用使用通用无权限说明 | — | A10 |
| 10 异常页 | 403 | 总代理 | 开 | 深 | 1440×900 | 合成 | [同态](preview/fallback.html#dark/admin/e403) | [左右对照](adapt-shots/fallback-e403-agent-on-dark-1440.webp) | 1.1% | 通过 | 稿内切换为总代理，应用使用通用无权限说明 | — | A10 |
| 10 异常页 | 500 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/fallback.html#light/admin/e500/1280) | [左右对照](adapt-shots/fallback-e500-admin-on-light-1280.webp) | 1.1% | 通过 | 直接进入错误路由，未触发服务器故障 | — | A10 |
| 10 异常页 | 500 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/fallback.html#dark/admin/e500/1280) | [左右对照](adapt-shots/fallback-e500-admin-on-dark-1280.webp) | 1.1% | 通过 | 直接进入错误路由，未触发服务器故障 | — | A10 |
| 10 异常页 | 500 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/fallback.html#light/admin/e500) | [左右对照](adapt-shots/fallback-e500-admin-on-light-1440.webp) | 0.9% | 通过 | 直接进入错误路由，未触发服务器故障 | — | A10 |
| 10 异常页 | 500 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/fallback.html#dark/admin/e500) | [左右对照](adapt-shots/fallback-e500-admin-on-dark-1440.webp) | 1.0% | 通过 | 直接进入错误路由，未触发服务器故障 | — | A10 |
| 10 异常页 | 离线 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [同态](preview/fallback.html#light/admin/offline/1280) | [左右对照](adapt-shots/fallback-offline-admin-on-light-1280.webp) | 0.6% | 通过 | 独立无壳层，身份重查成功后才恢复 | — | A10 |
| 10 异常页 | 离线 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [同态](preview/fallback.html#dark/admin/offline/1280) | [左右对照](adapt-shots/fallback-offline-admin-on-dark-1280.webp) | 0.6% | 通过 | 独立无壳层，身份重查成功后才恢复 | — | A10 |
| 10 异常页 | 离线 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [同态](preview/fallback.html#light/admin/offline) | [左右对照](adapt-shots/fallback-offline-admin-on-light-1440.webp) | 0.5% | 通过 | 独立无壳层，身份重查成功后才恢复 | — | A10 |
| 10 异常页 | 离线 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [同态](preview/fallback.html#dark/admin/offline) | [左右对照](adapt-shots/fallback-offline-admin-on-dark-1440.webp) | 0.5% | 通过 | 独立无壳层，身份重查成功后才恢复 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 开 | 浅 | 1920×900 | 合成 | [同态](preview/fallback.html#light/admin/e404/1920) | [左右对照](adapt-shots/fallback-e404-admin-on-light-1920.webp) | 0.7% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 开 | 深 | 1920×900 | 合成 | [同态](preview/fallback.html#dark/admin/e404/1920) | [左右对照](adapt-shots/fallback-e404-admin-on-dark-1920.webp) | 0.7% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 开 | 浅 | 2560×900 | 合成 | [同态](preview/fallback.html#light/admin/e404/fluid) | [左右对照](adapt-shots/fallback-e404-admin-on-light-2560.webp) | 0.5% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |
| 10 异常页 | 404 | 平台管理员 | 开 | 深 | 2560×900 | 合成 | [同态](preview/fallback.html#dark/admin/e404/fluid) | [左右对照](adapt-shots/fallback-e404-admin-on-dark-2560.webp) | 0.5% | 通过 | 未匹配地址进入 404，保留授权壳层 | — | A10 |

### 公共组件

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 公共组件 | 基础组件 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/components.html#light/admin/default/1280) | [左右对照](adapt-shots/components-default-admin-on-light-1280.webp) | 9.5% | 通过 | 代理页按钮、标签、表格和分页局部，表内滚动 129 px，截断 4 格 | — | A0 |
| 公共组件 | 基础组件 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/components.html#dark/admin/default/1280) | [左右对照](adapt-shots/components-default-admin-on-dark-1280.webp) | 9.2% | 通过 | 代理页按钮、标签、表格和分页局部，表内滚动 129 px，截断 4 格 | — | A0 |
| 公共组件 | 基础组件 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/components.html#light/admin/default) | [左右对照](adapt-shots/components-default-admin-on-light-1440.webp) | 9.3% | 通过 | 代理页按钮、标签、表格和分页局部，截断 4 格 | — | A0 |
| 公共组件 | 基础组件 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/components.html#dark/admin/default) | [左右对照](adapt-shots/components-default-admin-on-dark-1440.webp) | 9.1% | 通过 | 代理页按钮、标签、表格和分页局部，截断 4 格 | — | A0 |
| 公共组件 | 抽屉 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/components.html#light/admin/drawer/1280) | [左右对照](adapt-shots/components-drawer-admin-on-light-1280.webp) | 8.2% | 通过 | 账号详情抽屉局部，截断 5 格，浮层 560×900 | — | A0 |
| 公共组件 | 抽屉 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/components.html#dark/admin/drawer/1280) | [左右对照](adapt-shots/components-drawer-admin-on-dark-1280.webp) | 7.4% | 通过 | 账号详情抽屉局部，截断 5 格，浮层 560×900 | — | A0 |
| 公共组件 | 抽屉 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/components.html#light/admin/drawer) | [左右对照](adapt-shots/components-drawer-admin-on-light-1440.webp) | 8.4% | 通过 | 账号详情抽屉局部，截断 2 格，浮层 560×900 | — | A0 |
| 公共组件 | 抽屉 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/components.html#dark/admin/drawer) | [左右对照](adapt-shots/components-drawer-admin-on-dark-1440.webp) | 7.8% | 通过 | 账号详情抽屉局部，截断 2 格，浮层 560×900 | — | A0 |
| 公共组件 | 对话框 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/components.html#light/admin/dialog/1280) | [左右对照](adapt-shots/components-dialog-admin-on-light-1280.webp) | 16.3% | 通过 | 520 宽换代理框局部，候选列表随焦点展开，截断 5 格，浮层 520×261 | — | A0 |
| 公共组件 | 对话框 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/components.html#dark/admin/dialog/1280) | [左右对照](adapt-shots/components-dialog-admin-on-dark-1280.webp) | 9.2% | 通过 | 520 宽换代理框局部，候选列表随焦点展开，截断 5 格，浮层 520×261 | — | A0 |
| 公共组件 | 对话框 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/components.html#light/admin/dialog) | [左右对照](adapt-shots/components-dialog-admin-on-light-1440.webp) | 15.3% | 通过 | 520 宽换代理框局部，候选列表随焦点展开，截断 2 格，浮层 520×261 | — | A0 |
| 公共组件 | 对话框 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/components.html#dark/admin/dialog) | [左右对照](adapt-shots/components-dialog-admin-on-dark-1440.webp) | 9.1% | 通过 | 520 宽换代理框局部，候选列表随焦点展开，截断 2 格，浮层 520×261 | — | A0 |
| 公共组件 | 二次确认 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/components.html#light/admin/confirm/1280) | [左右对照](adapt-shots/components-confirm-admin-on-light-1280.webp) | 10.6% | 通过 | 账号批量删除危险确认局部，截断 5 格，浮层 420×260 | — | A0 |
| 公共组件 | 二次确认 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/components.html#dark/admin/confirm/1280) | [左右对照](adapt-shots/components-confirm-admin-on-dark-1280.webp) | 8.8% | 通过 | 账号批量删除危险确认局部，截断 5 格，浮层 420×260 | — | A0 |
| 公共组件 | 二次确认 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/components.html#light/admin/confirm) | [左右对照](adapt-shots/components-confirm-admin-on-light-1440.webp) | 10.3% | 通过 | 账号批量删除危险确认局部，截断 2 格，浮层 420×260 | — | A0 |
| 公共组件 | 二次确认 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/components.html#dark/admin/confirm) | [左右对照](adapt-shots/components-confirm-admin-on-dark-1440.webp) | 8.7% | 通过 | 账号批量删除危险确认局部，截断 2 格，浮层 420×260 | — | A0 |
| 公共组件 | 轻提示 · 成功 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/components.html#light/admin/toast/1280) | [左右对照](adapt-shots/components-toast-admin-on-light-1280.webp) | 12.5% | 通过 | 全部连接已恢复，与连接面板相隔 396 px，收起后居中，浮层 151×38 | — | A0 |
| 公共组件 | 轻提示 · 成功 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/components.html#dark/admin/toast/1280) | [左右对照](adapt-shots/components-toast-admin-on-dark-1280.webp) | 12.6% | 通过 | 全部连接已恢复，与连接面板相隔 396 px，收起后居中，浮层 151×38 | — | A0 |
| 公共组件 | 轻提示 · 成功 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/components.html#light/admin/toast) | [左右对照](adapt-shots/components-toast-admin-on-light-1440.webp) | 13.4% | 通过 | 全部连接已恢复，与连接面板相隔 556 px，收起后居中，浮层 151×38 | — | A0 |
| 公共组件 | 轻提示 · 成功 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/components.html#dark/admin/toast) | [左右对照](adapt-shots/components-toast-admin-on-dark-1440.webp) | 13.6% | 通过 | 全部连接已恢复，与连接面板相隔 556 px，收起后居中，浮层 151×38 | — | A0 |
| 公共组件 | 轻提示 · 警告 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/components.html#light/admin/toast/1280) | [左右对照](adapt-shots/components-toast-warning-admin-on-light-1280.webp) | 12.8% | 通过 | 供应服务重连未确认，与连接面板相隔 230 px，收起后居中，浮层 317×38 | — | A0 |
| 公共组件 | 轻提示 · 警告 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/components.html#dark/admin/toast/1280) | [左右对照](adapt-shots/components-toast-warning-admin-on-dark-1280.webp) | 12.9% | 通过 | 供应服务重连未确认，与连接面板相隔 230 px，收起后居中，浮层 317×38 | — | A0 |
| 公共组件 | 轻提示 · 警告 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/components.html#light/admin/toast) | [左右对照](adapt-shots/components-toast-warning-admin-on-light-1440.webp) | 13.7% | 通过 | 供应服务重连未确认，与连接面板相隔 390 px，收起后居中，浮层 317×38 | — | A0 |
| 公共组件 | 轻提示 · 警告 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/components.html#dark/admin/toast) | [左右对照](adapt-shots/components-toast-warning-admin-on-dark-1440.webp) | 14.0% | 通过 | 供应服务重连未确认，与连接面板相隔 390 px，收起后居中，浮层 317×38 | — | A0 |
| 公共组件 | 轻提示 · 错误 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/components.html#light/admin/toast/1280) | [左右对照](adapt-shots/components-toast-error-admin-on-light-1280.webp) | 11.8% | 通过 | 大屏刷新 503，出现错误提示，与连接面板相隔 382 px，收起后居中，浮层 165×38 | — | A0 |
| 公共组件 | 轻提示 · 错误 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/components.html#dark/admin/toast/1280) | [左右对照](adapt-shots/components-toast-error-admin-on-dark-1280.webp) | 12.2% | 通过 | 大屏刷新 503，出现错误提示，与连接面板相隔 382 px，收起后居中，浮层 165×38 | — | A0 |
| 公共组件 | 轻提示 · 错误 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/components.html#light/admin/toast) | [左右对照](adapt-shots/components-toast-error-admin-on-light-1440.webp) | 12.7% | 通过 | 大屏刷新 503，出现错误提示，与连接面板相隔 542 px，收起后居中，浮层 165×38 | — | A0 |
| 公共组件 | 轻提示 · 错误 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/components.html#dark/admin/toast) | [左右对照](adapt-shots/components-toast-error-admin-on-dark-1440.webp) | 13.0% | 通过 | 大屏刷新 503，出现错误提示，与连接面板相隔 542 px，收起后居中，浮层 165×38 | — | A0 |

### 壳层

| 页面 | 状态 | 身份 | Hub | 主题 | 尺寸 | 数据来源 | 设计 | 实际截图 | 差异率 | 结论 | 差异或核对点 | 严重度 | 负责人 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 壳层 | 连接正常 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/shell.html#light/admin/default/1280) | [左右对照](adapt-shots/shell-default-admin-on-light-1280.webp) | 8.1% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/shell.html#dark/admin/default/1280) | [左右对照](adapt-shots/shell-default-admin-on-dark-1280.webp) | 8.8% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/shell.html#light/admin/default) | [左右对照](adapt-shots/shell-default-admin-on-light-1440.webp) | 8.8% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/shell.html#dark/admin/default) | [左右对照](adapt-shots/shell-default-admin-on-dark-1440.webp) | 9.4% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 部分离线 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/shell.html#light/admin/partial/1280) | [左右对照](adapt-shots/shell-partial-admin-on-light-1280.webp) | 8.1% | 通过 | 仅 Supply Hub 离线，顶栏 1/2 | — | A0 |
| 壳层 | 部分离线 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/shell.html#dark/admin/partial/1280) | [左右对照](adapt-shots/shell-partial-admin-on-dark-1280.webp) | 8.8% | 通过 | 仅 Supply Hub 离线，顶栏 1/2 | — | A0 |
| 壳层 | 部分离线 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/shell.html#light/admin/partial) | [左右对照](adapt-shots/shell-partial-admin-on-light-1440.webp) | 8.8% | 通过 | 仅 Supply Hub 离线，顶栏 1/2 | — | A0 |
| 壳层 | 部分离线 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/shell.html#dark/admin/partial) | [左右对照](adapt-shots/shell-partial-admin-on-dark-1440.webp) | 9.4% | 通过 | 仅 Supply Hub 离线，顶栏 1/2 | — | A0 |
| 壳层 | 全部离线 | 平台管理员 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/shell.html#light/admin/down/1280) | [左右对照](adapt-shots/shell-down-admin-on-light-1280.webp) | 2.2% | 通过 | 顶栏 0/2，大屏无可用快照 | — | A0 |
| 壳层 | 全部离线 | 平台管理员 | 开 | 深 | 1280×900 | 合成 | [局部](preview/shell.html#dark/admin/down/1280) | [左右对照](adapt-shots/shell-down-admin-on-dark-1280.webp) | 2.2% | 通过 | 顶栏 0/2，大屏无可用快照 | — | A0 |
| 壳层 | 全部离线 | 平台管理员 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/shell.html#light/admin/down) | [左右对照](adapt-shots/shell-down-admin-on-light-1440.webp) | 2.0% | 通过 | 顶栏 0/2，大屏无可用快照 | — | A0 |
| 壳层 | 全部离线 | 平台管理员 | 开 | 深 | 1440×900 | 合成 | [局部](preview/shell.html#dark/admin/down) | [左右对照](adapt-shots/shell-down-admin-on-dark-1440.webp) | 2.0% | 通过 | 顶栏 0/2，大屏无可用快照 | — | A0 |
| 壳层 | 连接正常 | 总代理 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/shell.html#light/agent/default/1280) | [左右对照](adapt-shots/shell-default-agent-on-light-1280.webp) | 8.0% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 总代理 | 开 | 深 | 1280×900 | 合成 | [局部](preview/shell.html#dark/agent/default/1280) | [左右对照](adapt-shots/shell-default-agent-on-dark-1280.webp) | 8.7% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 总代理 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/shell.html#light/agent/default) | [左右对照](adapt-shots/shell-default-agent-on-light-1440.webp) | 8.7% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 总代理 | 开 | 深 | 1440×900 | 合成 | [局部](preview/shell.html#dark/agent/default) | [左右对照](adapt-shots/shell-default-agent-on-dark-1440.webp) | 9.3% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 管理供应商 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/shell.html#light/manager/default/1280) | [左右对照](adapt-shots/shell-default-manager-on-light-1280.webp) | 8.1% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 管理供应商 | 开 | 深 | 1280×900 | 合成 | [局部](preview/shell.html#dark/manager/default/1280) | [左右对照](adapt-shots/shell-default-manager-on-dark-1280.webp) | 8.7% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 管理供应商 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/shell.html#light/manager/default) | [左右对照](adapt-shots/shell-default-manager-on-light-1440.webp) | 8.7% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 管理供应商 | 开 | 深 | 1440×900 | 合成 | [局部](preview/shell.html#dark/manager/default) | [左右对照](adapt-shots/shell-default-manager-on-dark-1440.webp) | 9.3% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 子供应商 | 开 | 浅 | 1280×900 | 合成 | [局部](preview/shell.html#light/supplier/default/1280) | [左右对照](adapt-shots/shell-default-standard-on-light-1280.webp) | 7.9% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 子供应商 | 开 | 深 | 1280×900 | 合成 | [局部](preview/shell.html#dark/supplier/default/1280) | [左右对照](adapt-shots/shell-default-standard-on-dark-1280.webp) | 8.5% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 子供应商 | 开 | 浅 | 1440×900 | 合成 | [局部](preview/shell.html#light/supplier/default) | [左右对照](adapt-shots/shell-default-standard-on-light-1440.webp) | 8.5% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
| 壳层 | 连接正常 | 子供应商 | 开 | 深 | 1440×900 | 合成 | [局部](preview/shell.html#dark/supplier/default) | [左右对照](adapt-shots/shell-default-standard-on-dark-1440.webp) | 9.1% | 通过 | 大屏承载，按可见服务显示连接数 | — | A0 |
