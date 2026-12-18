# 星枢 UI 重设计 · 08 Supply Hub · API Key 渠道（NewAPI）

你在 account-uploader-new 项目（星枢管理后台）里做前端设计。这一阶段只做 HTML 设计稿，不修改项目代码。视觉方向已经定为 B 仪表台，默认浅色。这个页面只有平台管理员能看到，用于对接 NewAPI 聚合站点：管理 API 渠道、查看各站点的实时吞吐、处理同步任务，以及提交新的 API Key 资源。

需求已经确定，不需要先问我问题。真正无法判断的地方，选一个合理的默认，写进说明文档第 9 节"待确认"。

## 先读这些

1. `docs/ui-redesign/DESIGN.md`：全文，第 2、3.4、5、7、8 节必须遵守。
2. `docs/ui-redesign/shared/README.md` 和 `docs/ui-redesign/components.html`。
3. `docs/ui-redesign/dashboard-b-light.png`：整体风格参照。
4. `apps/admin/src/views/supplyhub/newapi.vue`：时间窗（24 / 72 / 168 小时）、4 个 KPI、4 个页签的字段和操作，探测对话框（模型、端点、流式）、`PROTOCOL_OPTIONS`、`TASK_STATUS_LABEL`，以及探测、测速、重试、提交之后结果是怎么反馈给用户的。
5. `apps/admin/src/api/uploader.ts`：`supplyHubApi` 里 NewAPI 相关的接口。

## 前置检查

如果 `docs/ui-redesign/shared/starpivot-b.css` 或 `shared/README.md` 不存在，说明 00 号会话还没跑完。这时停下来告诉我，不要自己造共享层。

## 现状问题

1. 页面没有标题，时间窗是一个下拉框，按钮文字是"刷新大屏"，用词不准确。
2. 探测和测速的结果只通过消息提示一闪而过，表格里看不到。
3. "新增 & 已提交资源"页签把一个很长的表单和资源列表上下堆在一起。
4. 协议在界面上直接显示 openai、anthropic 这类原始值。

## 设计要求

**页头。** 面包屑是"管理 / Supply Hub / API Key 渠道"，标题是"API Key 渠道"，旁边一个小标签"NewAPI"。右侧依次是：Supply Hub 连接状态胶囊、更新时间、时间窗分段选择（近 24 小时、近 72 小时、近 7 天）、刷新按钮。

**指标条（中号，4 格）。** 聚合站点数、API 渠道数、API 资源数、周期请求数。如果现有数据够算，"API 渠道数"这一格的辅助行显示启用数和停用数。

**页签（4 个）。** 渠道、聚合站点、同步任务、API Key 资源。每个页签标题带计数；"同步任务"有失败任务时，计数用 bad 色。

**渠道。**

1. 表格列：渠道名称、协议、状态、最近探测结果。
2. 协议显示为产品名，例如 OpenAI、Anthropic、Gemini、Azure OpenAI。在说明里列出完整的映射表。
3. 状态列用一个开关直接启用或停用。停用前要确认。
4. 最近探测结果显示"成功 · 820ms"或"失败 · 原因"。现有接口如果不保存这个结果，就只在本次会话内显示，并在说明里注明。
5. 行主操作是"探测"，点击后打开一个小浮层或 420px 的对话框，填写测试模型、测试端点、是否流式，结果直接显示在浮层里。

**聚合站点。**

1. 表格列：站点名称、地址（等宽字体，单行截断）、实时 RPM、实时 TPM（拆成两列，右对齐）。
2. 行主操作是"测速"，测速中显示加载状态，完成后在行内显示延迟。

**同步任务。**

1. 状态切换栏：全部、执行中、失败、已完成。
2. 表格列：任务 ID（等宽字体）、状态标签、错误信息（单行截断，带 tooltip）。
3. 只有失败的任务才显示"重试"。

**API Key 资源。**

1. 面板头右侧放主按钮"新增资源"，点击后打开右侧抽屉。
2. 表格列：资源名称、协议、渠道分组、目标站点数（如果有这个字段）、更新时间（显示相对时间，tooltip 显示绝对时间）。

**新增资源抽屉（560px）。** 分三组：

1. 基本信息：资源名称（必填）、协议（下拉，显示产品名；选 Azure 时出现 API Version 字段）、渠道分组（默认 default）、备注。
2. 目标站点：多选，至少选一个。
3. 凭据与模型：API Key 用密码框；支持的模型用标签输入，可以粘贴逗号或换行分隔的列表，自动拆成标签。

底部固定放"取消"和"提交资源"两个按钮。

## 评审工具条要覆盖的状态

页面只有管理员能访问，不需要角色切换。

页面状态：

1. 渠道默认。
2. 探测浮层，显示成功结果。
3. 探测浮层，显示失败结果。
4. 聚合站点，测速中。
5. 同步任务，有失败。
6. API Key 资源列表。
7. 新增资源抽屉，选择了 Azure。
8. 新增资源抽屉，校验出错。
9. Supply Hub 未连接：页头出现 bad 提醒条并带"重连"按钮，所有写操作禁用。
10. 空状态：还没有渠道。

## 产出

1. `docs/ui-redesign/pages/supplyhub-newapi.html`：在 `shared/shell.html` 基础上做，侧栏展开 Supply Hub 并选中"API Key 渠道"。
2. `docs/ui-redesign/pages/supplyhub-newapi.notes.md`：按 DESIGN.md 第 7 节的 9 节模板写，第 6 节写现有功能去向对照表。
3. `docs/ui-redesign/preview/supplyhub-newapi.html`：用 bundle.mjs 生成。
4. 截图：`shots/supplyhub-newapi-default-light.png`、`supplyhub-newapi-default-dark.png`，其余每个状态各一张浅色截图。截完逐张查看。

## 验收标准

1. 现有 4 个页签里的每个字段和操作都有去处。
2. 界面上不出现协议和任务状态的原始英文值。
3. API Key 不以明文出现在截图里。
4. 1280 宽度下不出现页面级横向滚动。

## 不要做

1. 不改 `apps/`、`packages/`、后端、根目录配置，不改 `shared/` 和其他页面的文件，不做 git 提交。
2. 页头和整体框架与 07 号会话（Nevermore）保持一致，两者都以共享层和 DESIGN.md 为准，不要另起一套页头样式。

## 完成后

用 present_files 展示 `preview/supplyhub-newapi.html` 和默认状态的两张截图。然后用几句话汇报主要变化、需要后端支持的地方、待确认问题（不超过 5 条）。
