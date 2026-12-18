# 星枢 UI 重设计 · 00 共享层（设计变量、壳层、组件库）

你在 account-uploader-new 项目（星枢管理后台）里做前端设计。这一阶段只做 HTML 设计稿，不修改项目代码。视觉方向已经定为 B 仪表台，默认浅色主题。这是第一个会话，后面 10 个页面会话会并行运行，它们都只依赖你产出的共享层。所以你的任务是把共享层做扎实、写清楚，让它们照着用就不会走样。页面内容不归你做。

需求已经确定，不需要先问我问题。真正无法判断的地方，选一个合理的默认，写进 `shared/README.md` 最后的"待确认"里。

## 先读这些

1. `docs/ui-redesign/DESIGN.md`：全文都要读，第 3、4、5、7、8 节是你的直接输入。
2. `docs/ui-redesign/dashboard-directions.html`：已定稿的 B 方向就在这里，看 `.app[data-dir="b"]` 相关的规则和壳层结构；打开时用 `#b-light`、`#b-dark`。另外看截图 `dashboard-b-light.png`、`dashboard-b-dark.png`。你做出来的共享层，渲染效果要和这两张图一致。
3. `apps/admin/src/layouts/basic.vue`：顶栏现有的上游网关、Supply Hub 状态、重连和定时刷新的逻辑和文案，包括 `REFRESH_PRESETS`。
4. `apps/admin/src/router/routes/modules/uploader.ts`：菜单、图标和各菜单的可见角色。
5. `apps/admin/src/styles/starpivot.css`：现有的 `--sp-*` 变量，以及对 Element Plus 做了哪些覆盖。你要输出一张新旧变量对照表。
6. `AGENTS.md`：前端展示约束。

## 要产出的文件

全部放在 `docs/ui-redesign/` 下。

**`shared/starpivot-b.css`**

1. 设计变量：按 DESIGN.md 第 3.1 节实现为 `--sp-*`，浅色写在 `:root`，深色写在 `html.dark`。另外补充浮层阴影、底部浮条阴影、遮罩、焦点环、圆角、间距这几组变量。
2. 基础样式：重置、字体栈、`.num`、`.mono`、图标尺寸。
3. 壳层：侧栏（分组、子菜单、选中态、计数徽标）、顶栏（面包屑、连接状态胶囊和展开浮层、自动刷新胶囊和下拉、主题切换按钮、用户区和下拉菜单）、内容区、页头。
4. DESIGN.md 第 5 节列出的全部组件，每个都要有 hover、focus-visible、active、disabled 状态；表单控件还要有错误态，按钮还要有加载态。
5. 类名统一用 `sp-` 前缀；修饰用 `--xxx`（例如 `sp-btn--primary`）；状态用 `is-xxx`（与 Element Plus 和 Vben 的习惯一致）。
6. 颜色只能写在变量定义块里，其他地方一律引用变量。

**`shared/starpivot-b.js`**（不依赖任何外部库）

1. 注入 lucide 图标雪碧图，symbol 的 id 用 `i-<lucide 名>`。图形建议在沙箱里 `npm i lucide-static` 后取原始 SVG，保证和项目里 Iconify 的 `lucide:*` 一致。至少要覆盖：路由用到的图标、壳层用到的图标，以及各页面常用的那些，例如搜索、筛选、更多、关闭、勾选、复制、外链、加号、删除、暂停、播放、重新授权、刷新、下载、上传、文件、列设置、太阳、月亮、退出、用户、显示/隐藏、信息、成功、失败、警告、加载、链接、钥匙、服务器、仪表、归档。
2. 主题切换：在 `html` 上切换 `dark` 类，默认浅色。
3. 评审工具条：提供一个简单的接口，让页面声明自己有哪些角色和状态，例如 `SP.review({ roles, states, onChange })`。工具条负责同步 URL hash，格式请你定，建议 `#<light|dark>/<角色>/<状态>`；按 D 键切换深浅；用和大屏对比稿一样的方式把 1440 宽的画布等比缩放到窗口宽度。
4. 轻量交互：下拉菜单、页签、抽屉和对话框的开关，通过 data 属性驱动，方便页面直接演示。
5. 不要使用 localStorage，状态只放在 URL hash 里。

**`shared/shell.html`**：空白页面模板，包括评审工具条、侧栏、顶栏，以及只有页头的空内容区。用 `data-nav="accounts"` 这样的属性指定当前选中的菜单。按角色显示或隐藏菜单：管理员看到全部；总代理和管理供应商看不到 Supply Hub；子供应商还看不到下级供应商。页面会话会复制这个文件作为起点。

**`shared/bundle.mjs`**：Node 脚本，不依赖第三方包。用法是 `node docs/ui-redesign/shared/bundle.mjs <页面源文件>`，也支持 `--all`。它把页面里引用的共享 CSS 和 JS 内联进去，输出到 `docs/ui-redesign/preview/<同名>.html`，得到一个自包含文件，可以在 Claude 的预览面板里打开，也可以直接双击打开。`pages/` 下的页面引用 `../shared/`，根目录的 `components.html` 引用 `shared/`，两种都要能处理。

**`shared/shoot.py`**：截图脚本，基于 playwright。输入页面路径、若干个 hash 和输出文件名，用 1440 宽截整页，保存到 `docs/ui-redesign/shots/`。沙箱环境的安装步骤见 DESIGN.md 第 7 节"截图"，你要先实际跑通，再把命令写进 README，让后面的会话能直接复制使用。

**`components.html`**：组件总览页，使用评审工具条切换深浅。按 DESIGN.md 第 5 节的顺序逐个展示组件及其所有状态。另外必须包含以下内容：

1. 壳层：连接状态浮层展开（正常 2/2、部分离线、全部离线三种）、自动刷新下拉展开、用户菜单展开。
2. 表格：带勾选、"⋯"菜单展开、长文本截断加 tooltip、数字右对齐、表头排序的示例，以及勾选后出现的底部批量操作条。
3. 浮层：对话框三档宽度、右侧抽屉、危险确认框。
4. 步骤条四种状态；粘贴区加解析预览；任务结果列表。
5. DESIGN.md 第 3.4 节所有状态口径对应的状态标签。
6. 空状态、加载骨架、错误态、三种消息提示。

**`shared/README.md`**，包含以下内容：

1. 怎么开始一个新页面（复制 shell.html）。
2. 全部类名清单和用法片段。
3. JS 接口和 hash 格式。
4. bundle 和截图的命令。
5. 新旧 `--sp-*` 变量对照表：旧变量对应哪个新变量，哪些旧变量废弃。
6. 每个组件对应哪个 Element Plus 组件，以及需要覆盖哪些 `--el-*` 变量。这一部分是给适配阶段用的。
7. 待确认。

**截图**：`shots/components-light.png`、`shots/components-dark.png`、`shots/shell-light.png`、`shots/shell-dark.png`。

## 验收标准

1. 用 shell.html 做一个和大屏 B 稿相同的壳层和指标条，和 `dashboard-b-light.png`、`dashboard-b-dark.png` 放在一起比较，颜色、字号、间距、圆角都要一致。比较结果写进 README。
2. 用 `grep` 检查，变量定义块以外没有硬编码的颜色值。
3. 正文文字和 muted 文字在 surface 和 bg 上的对比度都达到 WCAG AA。实际算一下，把结果写进 README。
4. 所有可交互元素都有可见的 focus-visible 样式。
5. 在 1280 宽度下，壳层和组件页没有页面级横向滚动。
6. bundle 生成的预览文件不引用任何外部资源（不加载远程字体，不加载 CDN）。
7. 所有截图你都逐张看过。

## 不要做

1. 不改 `apps/`、`packages/`、后端和根目录配置，不做 git 提交。
2. 不设计任何具体页面的内容区，那是 01 到 10 号会话的工作。
3. 不引入新的视觉方向，不改 DESIGN.md 里已经定下的变量值。如果确实发现某个值有问题（比如对比度不够），可以改，但要在 README 里写明改了什么、为什么改。

## 完成后

用 present_files 展示 `preview/components.html`、`shared/README.md` 和 4 张截图。然后用几句话告诉我：共享层包含什么，和大屏 B 稿比对的结果，以及待确认问题（不超过 5 条）。最后提醒我：现在可以并行分发 01 到 10 号会话了。
