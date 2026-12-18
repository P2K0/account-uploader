# 星枢 UI 重设计 · 99 收口与适配交接

你在 account-uploader-new 项目（星枢管理后台）里做前端设计的收尾工作。这一阶段仍然只处理设计稿和文档，不修改 `apps/` 下的任何代码。在你之前，00 号会话做了共享层，01 到 10 号会话并行做了各个页面。它们是互相独立的会话，难免出现不一致。你的任务有四个：把这些设计统一起来；把各页面重复造的组件沉淀到共享层；做一个总览页；为接下来的 Vue 适配阶段写好交接文档和分会话提示词。

这一步做完之后，用户就会开始改代码，所以交接文档要具体到"下一个人照着做就不会出错"。

## 先读这些

1. `docs/ui-redesign/DESIGN.md`：全文。
2. `docs/ui-redesign/shared/README.md`、`shared/starpivot-b.css`、`components.html`。
3. `docs/ui-redesign/pages/` 下所有的 `.html` 和 `.notes.md`，以及 `docs/ui-redesign/shots/` 下的所有截图。截图要逐张看。
4. `AGENTS.md`：适配阶段必须遵守的提交规范、验证门禁和前端约束。
5. `apps/admin/src/styles/starpivot.css`、`apps/admin/src/layouts/basic.vue`、`apps/admin/src/router/routes/modules/uploader.ts`、`apps/admin/src/preferences.ts`、`apps/admin/src/api/uploader.ts`：交接文档要落实到这些具体文件。

## 第一步：盘点

逐项检查下面的文件是否齐全，缺了什么列出来告诉我。缺少的页面不要替那个会话补做。

| 编号 | 页面源文件 | 说明文件 |
| --- | --- | --- |
| 01 | `pages/dashboard.html` | `pages/dashboard.notes.md` |
| 02 | `pages/accounts.html` | `pages/accounts.notes.md` |
| 03 | `pages/uploader.html` | `pages/uploader.notes.md` |
| 04 | `pages/proxies.html` | `pages/proxies.notes.md` |
| 05 | `pages/usage.html` | `pages/usage.notes.md` |
| 06 | `pages/vendors.html` | `pages/vendors.notes.md` |
| 07 | `pages/supplyhub-nevermore.html` | `pages/supplyhub-nevermore.notes.md` |
| 08 | `pages/supplyhub-newapi.html` | `pages/supplyhub-newapi.notes.md` |
| 09 | `pages/faq.html` | `pages/faq.notes.md` |
| 10 | `pages/login.html`、`pages/profile.html`、`pages/fallback.html` | `pages/auth.notes.md` |

每个页面还应该有对应的 `preview/*.html` 和截图。

## 第二步：一致性审查

写一份 `docs/ui-redesign/REVIEW.md`，用一张表列出每个问题：页面、问题、严重程度、处理方式。要检查的方面：

1. 壳层：侧栏、顶栏、面包屑在各页是否完全一致；角色和菜单可见性是否符合 DESIGN.md 第 4 节。
2. 页头：结构是否一致，是否每页最多一个主按钮，更新时间放的位置是否一致。
3. 指标条、状态切换栏、筛选栏、表格、批量操作条、抽屉、对话框的用法是否一致。
4. 状态文案是否全部符合 DESIGN.md 第 3.4 节；用 grep 找出界面上残留的英文枚举。
5. 硬编码颜色：用 grep 找出 `pages/*.html` 里变量定义块以外的十六进制颜色和 rgb 颜色。
6. 07 和 08 两个 Supply Hub 页面的页头和框架是否一致。
7. 03 交付页和 07 Nevermore 批量导入，粘贴区和解析预览的体验是否一致。
8. 示例数据：各页之间是否对得上 DESIGN.md 第 7 节的数据。

## 第三步：沉淀与修正

1. 汇总各页面说明第 5 节里新增的 `pg-` 组件。凡是两个及以上页面都用到、或者明显具有通用性的，沉淀到共享层：改名为 `sp-` 前缀，补进 `starpivot-b.css`、`components.html` 和 `README.md`，然后把各页面改为使用共享版本。
2. 修正第二步发现的严重和中等问题，直接改相应的页面文件。轻微问题记录在 REVIEW.md 里即可。
3. 改完后对所有页面重新运行 bundle（`--all`）并重新截图，和修改之前的截图对比，确认没有改坏。对比的结论写进 REVIEW.md。

## 第四步：总览页

新建 `docs/ui-redesign/index.html`，要求是自包含的单文件。内容包括：

1. 顶部：项目名、方向（B 仪表台）、更新时间，以及浅色 / 深色切换。
2. 一组卡片，每张对应一个页面：截图缩略图、页面名、覆盖了哪些状态、指向 `preview/*.html` 的链接、指向说明文件的链接。
3. 一个入口指向组件总览 `preview/components.html`。

## 第五步：适配交接文档

新建 `docs/ui-redesign/HANDOFF.md`，内容包括：

1. **全局改造**
   - 新的 `--sp-*` 变量如何替换 `apps/admin/src/styles/starpivot.css`，包括新旧变量对照表和废弃项。
   - 需要覆盖哪些 Element Plus 的 `--el-*` 变量。
   - 默认主题改为浅色需要改 `preferences.ts` 里的哪一项。
   - 字体方案（如果 DESIGN.md 第 10 节还没有结论，列出两种方案供用户选择）。
2. **壳层改造**
   - 侧栏分组：查清 Vben 的菜单如何支持分组标题，比如是用父级路由还是 meta 字段，给出具体做法。
   - 账号池的计数徽标从哪里取数。
   - 顶栏连接状态的合并：`layouts/basic.vue` 里需要改哪些部分。
   - 主题切换按钮。
3. **公共 Vue 组件清单**：列出 `apps/admin/src/components/` 下需要新建哪些组件。每个组件写明名称、props、事件、插槽，对应设计稿里的哪个类，基于哪个 Element Plus 组件实现。
4. **状态口径统一**：`api/uploader.ts` 里各个状态映射需要怎样修改，以及各页面里散落的状态映射清单。
5. **逐页改造清单**：每页写明要改的 Vue 文件、用到哪些公共组件、结构变化、交互变化、需要注意的 AGENTS.md 约束（`onActivated` 刷新、表格长文本截断加 tooltip、中文状态标签）。
6. **需后端支持汇总**：把所有页面说明里"需后端支持"的条目汇总成一张表，写明来源页面、需求、建议的接口改动、不做的话前端怎么降级。
7. **实施顺序和风险**。

## 第六步：适配阶段的分会话提示词

在 `docs/ui-redesign/adapt-prompts/` 下，仿照 `docs/ui-redesign/prompts/` 的写法，为适配阶段拆分会话，并给每个会话写一份提示词。建议的拆分：

| 编号 | 内容 | 依赖 |
| --- | --- | --- |
| A0 | 全局变量、Element Plus 覆盖、壳层、公共组件、状态口径 | 必须最先完成 |
| A1 到 A10 | 每个页面一个会话 | A0；可以并行，但同时修改同一个公共文件的会话要错开 |
| A99 | 全量回归：浅色和深色、各角色、1280 和 1440 宽度、与设计稿逐页对比 | 全部完成后 |

每份提示词必须写明以下内容：

1. 只改哪些文件，不改哪些文件。
2. 对应的设计稿和说明文件路径。
3. AGENTS.md 规定的验证门禁：`pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin`。
4. 提交规范：按关注点拆分提交，提交信息格式为 `<type>(<scope>): <简洁中文说明>`；不得提交 `.env`、`state/`、日志和凭据。
5. 完成标准：页面与设计稿的截图对比，以及门禁全部通过。

另外写一份 `adapt-prompts/README.md`，说明分发顺序。

## 收尾

1. 更新 DESIGN.md：第 0 节的状态改为"设计完成，待适配"；第 10 节已经有结论的待确认事项，标注结论。
2. 询问用户是否提交 git。如果用户同意，按 AGENTS.md 的规范提交一次：`docs(repo): 新增星枢 UI 重设计设计稿与适配交接文档`。提交前确认没有带上 `state/`、日志或任何凭据。

## 不要做

1. 不改 `apps/`、`packages/`、后端和根目录配置。
2. 不替缺失的页面补做设计，只报告缺失。
3. 不重新设计已经确定的视觉方向。

## 完成后

用 present_files 展示 `index.html`、`REVIEW.md`、`HANDOFF.md` 和 `adapt-prompts/README.md`。然后用几句话汇报：发现并修正了哪些主要问题、沉淀了哪些组件、需要后端支持的条目数，以及适配阶段的分发顺序。
