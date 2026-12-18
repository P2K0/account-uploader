# 星枢 UI 重设计 · 07 Supply Hub · 账号供应（Nevermore）

你在 account-uploader-new 项目（星枢管理后台）里做前端设计。这一阶段只做 HTML 设计稿，不修改项目代码。视觉方向已经定为 B 仪表台，默认浅色。这个页面只有平台管理员能看到，用于对接 Nevermore 账号供应：查看容量和账号，批量导入，自助登录，提取 Refresh Token，以及提交手动交付单。

需求已经确定，不需要先问我问题。真正无法判断的地方，选一个合理的默认，写进说明文档第 9 节"待确认"。

## 先读这些

1. `docs/ui-redesign/DESIGN.md`：全文，第 2、3.4、5、7、8 节必须遵守。
2. `docs/ui-redesign/shared/README.md` 和 `docs/ui-redesign/components.html`：重点看步骤条、粘贴区、解析预览、任务结果列表、复制字段、抽屉这几个组件。
3. `docs/ui-redesign/dashboard-b-light.png`：整体风格参照。
4. `apps/admin/src/views/supplyhub/nevermore.vue`：4 个页签的全部字段和操作，以及 `JOB_STATUS_LABEL`、`JOB_STATUS_TAG`、`formatClientType`。
5. `apps/admin/src/api/uploader.ts`：`supplyHubApi` 里 Nevermore 相关的接口。
6. `apps/admin/src/layouts/basic.vue`：Supply Hub 连接状态从哪里来。

## 前置检查

如果 `docs/ui-redesign/shared/starpivot-b.css` 或 `shared/README.md` 不存在，说明 00 号会话还没跑完。这时停下来告诉我，不要自己造共享层。

## 现状问题

1. 页面没有标题和说明，一进来就是两个刷新按钮。
2. "状态过滤"是一个让用户自己输入英文状态的文本框。
3. 批量导入、自助登录、RT 提取、手动交付单都把长表单平铺在页签里，步骤只靠按钮文字里的"1. 2. 3."表示。
4. "自助登录"和"RT 提取"是两件不同的事，却挤在同一个页签里左右并排。
5. 任务明细表直接追加在任务列表下面，看不出它属于哪一个任务。

## 设计要求

**页头。** 面包屑是"管理 / Supply Hub / 账号供应"，标题是"账号供应"，旁边一个小标签"Nevermore"。右侧依次是：Supply Hub 的连接状态（小胶囊，例如"已连接 · admin@nevermore"）、更新时间、刷新按钮。"刷新批次与模板"降级为表单里批次和模板下拉框旁边的一个小刷新图标。

**页签（5 个）。** 概览与账号、批量导入、自助登录、RT 提取、手动交付单。

**概览与账号。**

1. 中号指标条，3 格：可用容量、账号总数、近 24 小时活跃账号。
2. 账号表格：账号标识（等宽字体）、类型（中文或产品名，例如 Antigravity、Claude Code（20x））、状态标签、本次收益、累计收益。收益拆成两列，右对齐。
3. 筛选栏：搜索框，加一个状态下拉，选项来自 `JOB_STATUS_LABEL`，替代原来的文本框。

**批量导入。** 与交付页（03 号会话）用同一套粘贴区和解析预览组件，体验保持一致。

1. 配置区：供应批次、客户端模板、并发数、代理模式、代理国家、任务来源名、失败时自动清理。常用的放在上面，不常用的折叠成一行摘要。
2. 粘贴区：支持 JSON 数组，或者每行 `email|refresh_token`、`email|refresh_token|proxy_url`。
3. 用步骤条串起"预检 → 提交"：预检结果显示在解析预览里，例如"可导入 46 条"。
4. 下方是任务列表：任务 ID（等宽字体）、来源名、状态、进度条（例如 32 / 50）。行主操作是"查看明细"，打开右侧抽屉；"⋯"菜单里放"停止"（bad 色，需要确认）。
5. 任务明细抽屉：顶部是任务信息和汇总，下面逐行列出行号、账号、状态和错误信息（单行截断，带 tooltip）。

**自助登录。** 左边是表单，右边是步骤条：

1. 创建会话：填写批次、模板、账号标识、代理模式和自定义代理、可选的 Antigravity RT。
2. 打开授权链接：交付单 ID 和授权链接都用复制字段展示，带"打开"按钮。
3. 粘贴回调链接，然后提交。
4. 查看状态：带"刷新状态"按钮。

任何一步都可以"放弃会话"，放弃需要确认。

**RT 提取。** 步骤条共三步：

1. 获取 Google 授权链接。
2. 粘贴回调链接。
3. 换取 Refresh Token，成功后显示邮箱。

下方是历史记录表格：邮箱、提取时间（如果接口有这个字段）、"复制 RT"。Refresh Token 本身永远不明文显示。

**手动交付单。** 表单分三组：

1. 投放目标：批次、模板。
2. 账号凭据：账号标识（必填）、登录密码、辅助邮箱、2FA 密钥、Session Key。敏感字段用密码框，带显示 / 隐藏切换。
3. 补充信息：代理材料、补充说明。

下方是交付单列表：交付单 ID（等宽字体）、账号标识、状态。

## 评审工具条要覆盖的状态

页面只有管理员能访问，不需要角色切换。

页面状态：

1. 概览默认。
2. 批量导入，已预检。
3. 任务明细抽屉打开。
4. 自助登录第 2 步。
5. RT 提取成功。
6. 手动交付单表单校验出错（必填项为空）。
7. Supply Hub 未连接：页头出现 bad 提醒条并带"重连"按钮，所有写操作禁用。
8. 加载中。

## 产出

1. `docs/ui-redesign/pages/supplyhub-nevermore.html`：在 `shared/shell.html` 基础上做，侧栏展开 Supply Hub 并选中"账号供应"。
2. `docs/ui-redesign/pages/supplyhub-nevermore.notes.md`：按 DESIGN.md 第 7 节的 9 节模板写，第 6 节写现有功能去向对照表。
3. `docs/ui-redesign/preview/supplyhub-nevermore.html`：用 bundle.mjs 生成。
4. 截图：`shots/supplyhub-nevermore-default-light.png`、`supplyhub-nevermore-default-dark.png`，其余每个状态各一张浅色截图。截完逐张查看。

## 验收标准

1. 现有 4 个页签里的每个字段和每个操作都有去处。
2. 所有状态都显示中文，不出现 running、pending 这类原始值。
3. 任何 Token、密码、2FA 密钥都不会以明文出现在截图里。
4. 1280 宽度下表单和表格不挤压变形。

## 不要做

1. 不改 `apps/`、`packages/`、后端、根目录配置，不改 `shared/` 和其他页面的文件，不做 git 提交。
2. 粘贴区、步骤条、抽屉等组件以共享层为准，不另做一套。

## 完成后

用 present_files 展示 `preview/supplyhub-nevermore.html` 和默认状态的两张截图。然后用几句话汇报主要变化、需要后端支持的地方、待确认问题（不超过 5 条）。
