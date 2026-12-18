# 星枢 B 仪表台 · 共享层使用说明（shared/）

> 版本 v1 · 2026-12-18 · 00 号会话产出。只有 00 号和 99 号会话可以修改 `shared/` 下的文件。
> 设计依据：`docs/ui-redesign/DESIGN.md`。组件全貌：`docs/ui-redesign/components.html`（预览版 `preview/components.html`）。

| 文件 | 作用 |
| --- | --- |
| `starpivot-b.css` | 设计变量（浅色 `:root` / 深色 `html.dark`）、基础样式、壳层、DESIGN 第 5 节全部组件 |
| `starpivot-b.js` | lucide 图标雪碧图、主题切换、评审工具条、侧栏与顶栏渲染、data 属性驱动的轻交互、状态口径与小图工具 |
| `shell.html` | 空白页面模板（评审工具条 + 侧栏 + 顶栏 + 只有页头的内容区） |
| `bundle.mjs` | 把页面引用的共享 CSS / JS 内联，生成 `preview/<同名>.html` 自包含预览 |
| `shoot.py` | playwright 截图（1440 宽整页），附带横向溢出检查 |

---

## 1. 怎么开始一个新页面

1. 复制模板：`cp docs/ui-redesign/shared/shell.html docs/ui-redesign/pages/<page>.html`（文件名见 DESIGN 第 7 节）。模板里的 `../shared/` 路径在 `pages/` 下原样可用。
2. 改 `<title>`，把 `.sp-app` 上的 `data-nav` 改成本页菜单 key（见下表）。面包屑会自动生成；不在菜单里的页面（个人中心、异常页）用 `data-crumb="账户 / 个人中心"` 指定，最后一段加粗。
3. 改页头：标题、一行说明、右侧操作（顺序：更新时间 → 页面级筛选 → 刷新 → 主按钮，主按钮最多一个）。
4. 在 `<main class="sp-content">` 里放内容；抽屉和对话框放在 `.sp-app` 的最后。
5. 改页面末尾的 `SP.review({...})`：标题、角色、状态和 `onChange`（见第 3 节）。
6. 侧栏和顶栏由 JS 按角色渲染，**不要手写**。需要改壳层状态（例如上游离线、徽标数量）用 `SP.shell.set()`。
7. 页面自己的补充样式写在页面 `<style>` 里，类名用 `pg-` 前缀，颜色只引用 `--sp-*`。
8. **宽屏也要看。** 真实产品的内容区随窗口撑满（侧栏固定 224px），设计稿要在 1440、1280 之外再用"1920"和"自适应"画布看一眼。常见问题和处理：指标条格子过宽 → 可接受，但别让主数字和辅助信息左右离得太远；表格最后一列被拉得很长 → 给弹性列设合理宽度，或让操作列紧跟内容；表单、粘贴区、说明文字过宽 → 在页面里给它们设 `max-width`（表单 760–960px 为宜）；两栏布局 → 左栏固定宽、右栏弹性，不要两栏都按比例拉伸。整个内容区**不要**设统一最大宽度（运营台需要用满宽屏看表格）。处理方式写进 notes.md 第 3 节。

| 菜单 key（`data-nav`） | 菜单 | 分组 | 可见角色 |
| --- | --- | --- | --- |
| `dashboard` | 数据大屏 | 监控 | 全部 |
| `usage` | 供给用量 | 监控 | 全部 |
| `uploader` | 交付 | 运营 | 全部 |
| `accounts` | 账号池（红色徽标 = 需重新授权 + 已封禁，默认 11） | 运营 | 全部 |
| `proxies` | 代理管理 | 运营 | 全部 |
| `vendors` | 下级供应商 | 管理 | admin / agent / manager |
| `supplyhub-nevermore` | Supply Hub › 账号供应 | 管理 | 仅 admin（且开启 Supply Hub） |
| `supplyhub-newapi` | Supply Hub › API Key 渠道 | 管理 | 仅 admin（且开启 Supply Hub） |
| `faq` | 常见问题 | 帮助 | 全部 |

侧栏链接指向 `<key>.html`（在 `pages/`、`preview/` 下互相跳转），用户菜单"个人中心"指向 `profile.html`。

---

## 2. 类名清单与用法片段

约定：类名一律 `sp-` 前缀；修饰 `--xxx`；状态 `is-xxx`。基础类 `.num`（等宽数字）和 `.mono`（等宽 12px）不带前缀。

**演示用强制状态**：`is-hover`、`is-focus`、`is-pressed` 分别等价于 `:hover`、`:focus-visible`、`:active`，禁用用原生 `disabled` 或 `is-disabled`。它们只用于在设计稿里"定格"状态，适配阶段不用实现。

### 2.1 基础

| 类 | 说明 |
| --- | --- |
| `.num` / `.mono` | 数字栈 + tabular-nums / 等宽 12px（ID、Token、地址、模型名） |
| `.sp-ic` + `--xs/--sm/--lg/--xl/--2xl/--spin` | 图标 16px（12/14/18/20/24），描边 1.75 |
| `.sp-text-fg / -fg2 / -muted / -accent / -ok / -warn / -bad`、`.sp-strong`、`.sp-truncate` | 文本工具类；ok/warn/bad 用加深的 `*-text` 色（见第 7 节） |
| `.sp-c-m1 … m7 / -accent / -accent-2 / -ok / -warn / -bad / -muted / -line` | 设置 `--c`，给色块、条形、堆叠条、走势线、刻度尺段上色 |
| `.sp-row`（`--wrap` `--between`）、`.sp-stack-v`、`.sp-grid-2/-3/-7-5/-side`、`.sp-divider`（`--v`）、`.sp-kbd`、`.sp-code` | 布局小工具 |

```html
<svg class="sp-ic"><use href="#i-search"/></svg>          <!-- 或 JS：SP.icon('search', 'sp-ic--sm') -->
<span class="num">708,330</span>  <span class="mono">1//0e••••••Xk2Q</span>
```

### 2.2 壳层（JS 渲染，页面不写）

`.sp-app`（`data-nav` / `data-crumb`）› `.sp-side` + `.sp-main` › `.sp-topbar` + `.sp-content`。
侧栏：`.sp-side__brand/__logo/__name/__sub`、`.sp-nav-group`、`.sp-nav-item`（`is-active`、`has-active-child`、`is-open`、`--sub`）、`.sp-nav-sub`、`.sp-badge`、`.sp-side__foot`。
顶栏：`.sp-crumb`、`.sp-topbar__right`、`.sp-pill`（`__muted` `__caret`）、`.sp-dot`（`--warn/--bad/--idle/--sm`）、`.sp-conn`（`__item/__row/__name/__kv`）、`.sp-user`（`__name/__role`）、`.sp-avatar`（`--lg`）、`.sp-user-card`。

### 2.3 页头 / 面板

```html
<div class="sp-page-head">
  <div class="sp-page-head__main"><h1 class="sp-page-title">账号池</h1><p class="sp-page-desc">哪些号需要我处理</p></div>
  <div class="sp-page-head__actions"><span class="sp-updated">16:42 更新</span> … <button class="sp-btn sp-btn--primary">录入账号</button></div>
</div>
<div class="sp-panel">
  <div class="sp-panel__head"><span class="sp-panel__title">授权分组</span><span class="sp-panel__meta">3 个分组</span></div>
  <div class="sp-panel__body">…</div>          <!-- 或直接放表格；底部 .sp-panel__foot -->
</div>
```

`.sp-panel__head` 高 41px（含下边线），可放 `.sp-panel__tools`；`.sp-panel--flush` 去掉 body 内边距；`.sp-section-title` 面板外的小节标题。

### 2.4 按钮

| 类 | 用途 |
| --- | --- |
| `.sp-btn` | 默认描边按钮（32px，12px/500，图标 14px） |
| `--primary` | 主按钮，每处最多一个 |
| `--danger` | 实心危险，只用在确认框里 |
| `--danger-plain` | 描边危险，用在批量操作条最右侧 |
| `--ghost` | 无框（取消、次要） |
| `--sm` | 紧凑 28px；`--icon` 方形图标按钮 |
| `is-loading` | 加载态（前置转圈，自动隐藏第一个图标） |
| `.sp-btn__caret` / `.sp-btn__count` | 下拉箭头 / 按钮内计数 |
| `.sp-btn-group` | 拆分按钮（主按钮 + 下拉） |
| `.sp-icon-btn`（`--bordered` `--sm` `--md`） | 无框图标按钮（"⋯"、关闭、主题切换） |
| `.sp-link`（`--muted` `--danger`） | 文字按钮（行主操作、"取消选择"） |

### 2.5 指标条

```html
<div class="sp-metrics sp-metrics--lg sp-metrics--first-wide">   <!-- 大屏 30px；列表页去掉 --lg 即 22px -->
  <div class="sp-metric">
    <div class="sp-metric__head"><span class="sp-metric__label">在途并发 / 容量</span><span class="sp-tag sp-tag--ok num">负载 69%</span></div>
    <div class="sp-metric__value">412<small>/ 600</small></div>
    <div id="gauge"></div>                       <!-- SP.svg.gauge(...) -->
  </div>
  <div class="sp-metric">
    <span class="sp-metric__label">今日请求</span><div class="sp-metric__value">708,330</div>
    <span class="sp-metric__sub">成功率 <b>98.54%</b></span><div id="spark"></div>   <!-- SP.svg.spark(...) -->
  </div>
</div>
```

格子数量不限，自动等分；`--first-wide` 第一格 1.35 倍。可点击格子用 `<button class="sp-metric">` / `<a class="sp-metric">`。数值语义色 `.sp-metric__value.is-ok/-warn/-bad/-accent`；堆叠条直接放 `.sp-stack`。

### 2.6 状态切换栏 / 页签 / 分段

```html
<div class="sp-status-tabs" role="tablist">
  <button class="sp-status-tab is-active">全部<span class="sp-status-tab__count">352</span></button>
  <button class="sp-status-tab sp-status-tab--warn">需重新授权<span class="sp-status-tab__count">4</span></button>
  <button class="sp-status-tab sp-status-tab--bad">已封禁<span class="sp-status-tab__count">7</span></button>
  <span class="sp-status-tabs__sep"></span>
  <button class="sp-status-tab">已归档<span class="sp-status-tab__count">58</span></button>
  <span class="sp-status-tabs__extra">…</span>
</div>
<div class="sp-tabs" data-sp-tabs="nm"><button class="sp-tab is-active" data-tab="overview">概览与账号</button>…</div>
<section data-sp-pane="nm:overview">…</section>
<div class="sp-seg"><button>近 1 小时</button><button class="is-active">今日</button></div>   <!-- --sm 紧凑；.sp-seg__count -->
```

状态切换栏放在表格面板顶部（面板第一个子元素），下面接筛选栏。

### 2.7 筛选栏 / 表单控件

```html
<div class="sp-filterbar">
  <label class="sp-search"><svg class="sp-ic"><use href="#i-search"/></svg><input class="sp-input" placeholder="搜索邮箱 / 备注 / 代理 IP"></label>
  <div class="sp-dropdown" data-sp-select>
    <button class="sp-select" data-sp-toggle><span class="sp-select__prefix">分组</span><span class="sp-select__value">全部</span><svg class="sp-ic sp-select__caret"><use href="#i-chevron-down"/></svg></button>
    <div class="sp-pop sp-menu sp-pop--start"><button class="sp-menu__item is-checked"><span class="sp-menu__text">全部</span><svg class="sp-ic sp-menu__check"><use href="#i-check"/></svg></button>…</div>
  </div>
  <span class="sp-chip">绑定代理：未绑定<button class="sp-chip__close"><svg class="sp-ic"><use href="#i-x"/></svg></button></span>
  <div class="sp-filterbar__right"><span class="sp-filterbar__count">共 <b>352</b> 条</span>…</div>
</div>

<label class="sp-field is-error">
  <span class="sp-field__label is-required">备注名 <small>选填说明</small></span>
  <input class="sp-input">
  <span class="sp-field__error"><svg class="sp-ic"><use href="#i-circle-alert"/></svg>请输入有效邮箱</span>   <!-- 或 .sp-field__help -->
</label>
```

| 类 | 说明 |
| --- | --- |
| `.sp-form`（`--cols-2/-3`）、`.sp-form__full`、`.sp-form__actions` | 表单栅格 |
| `.sp-field`（`is-error`、`--inline`）+ `__label`（`is-required`）/ `__help` / `__error` | 字段：标签在上 12px |
| `.sp-input`（`--sm`、`.mono`、`.num` 右对齐、`readonly`、`is-error`） | 输入框 32px |
| `.sp-search`（`--lg`）+ `.sp-search__clear` | 搜索框，默认 240px |
| `.sp-select`（`--sm` `--block` `--multi` `is-placeholder` `is-error`）+ `__prefix/__value/__caret` | 下拉触发器，配合 `.sp-dropdown` + `.sp-menu` |
| `.sp-dropdown--block` | 让下拉和选项列表占满宽度 |
| `.sp-chip`（`--more`）+ `__close` | 多选值、已选筛选条件 |
| `.sp-textarea` | 文本域 |
| `.sp-number`（`is-error` `is-disabled`） | 数字输入：`<button>−</button><input type="number"><button>+</button>` |
| `.sp-input-group` + `__addon` | 前后缀 |
| `.sp-check` / `.sp-radio`（`__box`，`is-checked` `is-indeterminate` `is-error` `--bare`） | 复选 / 单选：`<label class="sp-check"><input type="checkbox"><span class="sp-check__box"></span>文字</label>` |
| `.sp-switch`（`__track`） | 开关：`<label class="sp-switch"><input type="checkbox" role="switch"><span class="sp-switch__track"></span>文字</label>` |
| `.sp-choice-row` | 一排复选 / 单选 |
| `.sp-disclosure`（`__title/__summary/__body`） | 折叠摘要（`<details>`），把可选设置收成一行 |

### 2.8 数据表格 / 行操作 / 批量操作条 / 分页

```html
<div class="sp-table-wrap">                        <!-- 宽表格加 --scroll，在面板内横向滚动 -->
  <table class="sp-table" id="acc-table">
    <colgroup>…固定列宽…</colgroup>
    <thead><tr>
      <th class="is-check"><label class="sp-check sp-check--bare"><input type="checkbox" data-sp-check-all><span class="sp-check__box"></span></label></th>
      <th>账号</th>
      <th class="is-num" aria-sort="descending"><button class="sp-th-sort">今日请求<svg class="sp-ic"><use href="#i-arrow-down"/></svg></button></th>
      <th class="is-actions">操作</th>
    </tr></thead>
    <tbody><tr>
      <td class="is-check"><label class="sp-check sp-check--bare"><input type="checkbox" data-sp-check><span class="sp-check__box"></span></label></td>
      <td><div class="sp-cell"><span class="sp-cell__main mono">ag-pro-044@example.com</span><span class="sp-cell__sub">华南-批次 12</span></div></td>
      <td class="is-num">3,905</td>
      <td><span class="sp-cell-trunc is-error" title="完整错误信息">完整错误信息</span></td>
      <td class="is-actions"><div class="sp-row-actions">
        <button class="sp-link">暂停</button>
        <div class="sp-dropdown"><button class="sp-icon-btn" data-sp-toggle aria-label="更多操作"><svg class="sp-ic"><use href="#i-more-horizontal"/></svg></button>
          <div class="sp-pop sp-menu">…<div class="sp-menu__sep"></div><button class="sp-menu__item sp-menu__item--danger">…删除</button></div></div>
      </div></td>
    </tr></tbody>
  </table>
</div>
<!-- 表格面板之后： -->
<div class="sp-batchbar-dock" data-sp-batch="acc-table" hidden>
  <div class="sp-batchbar">
    <span class="sp-batchbar__count">已选 <b data-sp-batch-count>0</b> 项</span>
    <button class="sp-link sp-link--muted" data-sp-batch-clear>取消选择</button>
    <span class="sp-batchbar__sep"></span> …中性按钮（sp-btn--sm）…
    <span class="sp-batchbar__sep"></span><button class="sp-btn sp-btn--sm sp-btn--danger-plain">删除</button>
  </div>
</div>
```

| 类 | 说明 |
| --- | --- |
| `.sp-table`（`--compact` 34px / `--comfy` 52px） | 行高 40，表头 surface-2，单元格默认单行截断 |
| `th/td` 修饰 `.is-num`（右对齐 + 数字栈）、`.is-check`、`.is-actions`、`.is-center`、`.is-strong`、`td.is-wrap` | 列类型 |
| `tr.is-selected / is-muted / is-hover / is-focus` | 勾选、归档等弱化、定格悬停、键盘焦点行 |
| `.sp-cell`（`__main` `__sub`）、`.sp-cell-inline`、`.sp-cell-trunc`（`is-error`）、`.sp-muted-num` | 单元格内容 |
| `.sp-th-sort` + `th[aria-sort]` | 表头排序（点击循环：无 → 升 → 降） |
| `.sp-row-actions` | 行主操作 + "⋯" |
| `.sp-table__empty` | 表内空状态行（`<tr class="sp-table__empty"><td colspan="9"><div class="sp-empty">…`） |
| `.sp-batchbar-dock` / `.sp-batchbar`（`__count/__sep/__hint`） | 勾选后底部浮起（sticky，跟随表格所在区域） |
| `.sp-pagination`（`__total/__jump`）、`.sp-page-btn`（`is-active`）、`.sp-page-ellipsis` | 分页，放在 `.sp-panel__foot` 右侧 |

注意：`.sp-table-wrap--scroll` 会裁切超出的"⋯"菜单，只在列确实放不下时使用。

### 2.9 下拉菜单 / 浮层

| 类 | 说明 |
| --- | --- |
| `.sp-dropdown`（`is-open`）+ `[data-sp-toggle]` | 定位容器 + 触发器 |
| `.sp-pop`（`--start` 左对齐、`--up` 向上、`is-static` 静态展示） | 浮层面板；`__head/__title/__meta/__body/__foot` |
| `.sp-menu` + `__item`（`is-checked`、`--danger`、`disabled`）/ `__text` / `__hint` / `__check` / `__label` / `__sep` | 菜单 |
| `.sp-tooltip`（`is-static` `is-below`） | tooltip；交互用 `data-sp-tip="文字"` |
| `.sp-overlay`（`--drawer`、`is-static`）+ `hidden` | 遮罩层，放在 `.sp-app` 末尾 |
| `.sp-dialog`（`--sm` 420 / 默认 520 / `--lg` 640）+ `__head/__titles/__title/__desc/__body/__foot/__foot-left` | 对话框 |
| `.sp-drawer`（`--wide` 720，默认 560）+ 同名 `__head/__body/__foot` | 抽屉 |
| `.sp-confirm`（加在 `.sp-dialog.sp-dialog--sm` 上）+ `__icon`（`--warn`）/ `__title` / `__text` / `__list` | 危险确认 |
| `.sp-kv`（`--2col`）、`.sp-section`（`__title`） | 详情键值、抽屉分节 |

```html
<button class="sp-btn" data-sp-open="drawer-detail">查看详情</button>
<div class="sp-overlay sp-overlay--drawer" id="drawer-detail" hidden>
  <section class="sp-drawer" role="dialog" aria-modal="true">
    <div class="sp-drawer__head"><div class="sp-drawer__titles"><div class="sp-drawer__title">标题</div><div class="sp-drawer__desc">说明</div></div>
      <button class="sp-icon-btn" data-sp-close aria-label="关闭"><svg class="sp-ic"><use href="#i-x"/></svg></button></div>
    <div class="sp-drawer__body">…</div>
    <div class="sp-drawer__foot"><button class="sp-btn" data-sp-close>取消</button><button class="sp-btn sp-btn--primary">保存</button></div>
  </section>
</div>
```

浮层打开时 `.sp-app` 会被截成"一屏"高（`--sp-screen-h`），遮罩和抽屉按一屏呈现，截图也是一屏。

### 2.10 提醒条 / 步骤条 / 粘贴区 / 解析预览 / 任务结果 / 复制字段

| 类 | 说明 |
| --- | --- |
| `.sp-alert`（默认 warn，`--bad` `--info` `--ok` `--plain` `--sm`）+ `__body` / `__actions` / `__close` | 左图标、中正文（`<strong>` 加粗标题）、右操作 |
| `.sp-steps`（`--sm`）› `.sp-step.is-done/.is-active/.is-todo/.is-error` › `__index` + `__text`（`__title` `__desc`）；可回看用 `.sp-step__hit` 按钮包住；`.sp-step-body` 当前步骤内容 | 步骤条 |
| `.sp-paste`（`is-focus` `is-dragover` `is-error` `is-disabled`）› `__head`（`__label` `__count` 内 `.is-ok/.is-warn/.is-bad`）/ `__input` / `__foot`（`__foot-right`）/ `__drop` | 粘贴区，拖入文件会追加到文本框 |
| `.sp-parse` › `__head`（`__title` + `.sp-seg--sm`）/ `__body`（里面放 `.sp-table--compact`，行 `tr.is-invalid/.is-dup`，列 `.is-line`）/ `__reason` / `__foot` | 解析预览 |
| `.sp-results` › `__head`（`__stat.is-ok/.is-bad/.is-run`、`__meta`、`__actions`）/ `__progress` / `__list` › `.sp-result.is-ok/.is-bad/.is-run/.is-wait`（`__name/__meta/__time/__msg`） | 任务结果列表 |
| `.sp-copy`（`--lg` 设备码、`--block` 多行、`is-copied`）› `__value` + `__btn[data-sp-copy]` | 复制字段，点击后显示"已复制" 1.6 秒 |

### 2.11 状态标签与小图 / 空状态 / 消息

| 类 | 说明 |
| --- | --- |
| `.sp-tag`（`--ok/--warn/--bad/--accent/--neutral/--outline/--nodot`） | 状态标签 11px/500、3px 圆角、前置圆点；层级用 `--outline` |
| `.sp-badge`（`--neutral/--accent/--solid/--dot`） | 计数徽标 |
| `.sp-bar`（`--md` 6px、`--lg` 8px）› `<i style="width:76%" class="sp-c-warn">`；`.sp-load`（`__val`） | 负载条（阈值用 `SP.level(p)`） |
| `.sp-stack`（`--sm`）› 多个 `<i class="sp-c-m1" style="width:41%">` | 堆叠条 |
| `.sp-sw`（`--round`）、`.sp-legend`（`__line`） | 色块、图例 |
| `.sp-spark` / `.sp-gauge` | 由 `SP.svg.spark()` / `SP.svg.gauge()` 生成 |
| `.sp-rank` › `__row`（`__name/__track/__val`） | 排行条 |
| `.sp-empty`（`--error/--warn/--ok/--compact/--page`）› `__icon/__title/__desc/__code/__actions` | 空状态 / 错误态 / 异常页 |
| `.sp-skel`（`--title/--value/--value-lg/--text/--circle/--block`）、`.sp-skel-stack`、`.sp-skel-row`、`.sp-loading-veil` | 骨架屏 |
| `.sp-toast`（`--success/--warn/--error`，`is-static`）、`.sp-toast-stack` | 消息提示（用 `SP.toast()`） |

---

## 3. JS 接口与 hash 格式

### 3.1 hash

```
#<light|dark>/<角色 id>/<状态 id>[/<画布>]
例：#light/admin/default   #dark/agent/empty   #light/admin/drawer   #light/admin/default/1280   #light/admin/default/fluid
```

画布四档：`1440`（默认，hash 里省略）、`1280`、`1920` 是固定宽画布——窗口比画布窄时整体等比缩小，比画布宽时居中、两侧留白（为了截图和比对稳定）；`fluid`（工具条上叫"自适应"）让画布直接撑满当前窗口、不缩放，最接近 Vue 落地后的真实效果，用来在大显示器上检查宽屏表现。

规则：主题、角色、状态三段总是写全；画布不是 1440 时才出现。解析是宽松的——按取值识别段（`light/dark`、数字、`fluid`、已声明的角色 id、已声明的状态 id），顺序不对或缺段都会回落到默认值。评审工具条右侧实时显示当前 hash。按 **D** 键切换深浅（输入框里不触发）。没有角色差异的页面，角色段固定是声明的第一个角色（默认 `admin`）。

### 3.2 `SP.review(config)`

```js
SP.review({
  title: '账号池',
  roles: [                                   // 省略 = 只有管理员，不显示角色切换
    { id: 'admin', label: '管理员' },
    { id: 'vendor', label: '供应商', as: 'agent' },   // as：壳层角色预设，决定菜单、用户区、连接数
  ],
  states: [                                  // 省略 = 只有"默认"
    { id: 'default', label: '默认' },
    { id: 'empty', label: '空' },
    { id: 'drawer', label: '详情抽屉' },
  ],
  onChange: function (ctx) {
    // ctx = { theme, role, state, width, roleDef, stateDef, shellRole, first }
    if (ctx.state === 'drawer') SP.open('drawer-detail');
    if (ctx.state === 'empty') SP.shell.set({ badge: { accounts: 0 } });
  },
});
```

每次切换（含首次加载）都会先复位：关闭浮层、收起下拉、清掉消息和 tooltip、壳层回到默认（角色取 `as`），然后调用 `onChange`，最后重绘壳层。所以 `onChange` 只需描述"这个状态和默认有什么不同"。

壳层角色预设 `SP.ROLES`：

| 预设 | 用户区 | 菜单 | 连接胶囊 |
| --- | --- | --- | --- |
| `admin` | majianwei · 平台管理员 | 全部 | 上游网关 + Supply Hub，2/2 |
| `agent` | 北辰数据 · 总代理 | 无 Supply Hub | 1/1 |
| `manager` | 星河数据工作室 · 管理供应商 | 无 Supply Hub | 1/1 |
| `supplier` | 南风科技 · 子供应商 | 无 Supply Hub、无下级供应商 | 1/1 |

不写 JS 也能按状态 / 角色显隐：`data-sp-show="empty loading"`、`data-sp-hide="empty"`、`data-sp-role="admin"`（角色 id 指页面声明的 id）。`<html>` 上同时有 `data-sp-state`、`data-sp-role`，页面 CSS 可以直接用 `html[data-sp-state="loading"] .pg-x {}`。

### 3.3 其他接口

| 接口 | 说明 |
| --- | --- |
| `SP.shell.set(patch)` | 壳层状态：`conn: 'ok' \| 'partial' \| 'down' \| { upstream, supplyhub }`（partial = Supply Hub 离线；上游离线用 `{ upstream: false }`）、`badge: { accounts: n }`（0 隐藏）、`refresh: 秒`（0 = 未开启）、`countdown: '28:14'`、`supplyhub: false`（关闭 Supply Hub）、`checkedAt`、`reconnecting` |
| `SP.shell.open('conn' \| 'refresh' \| 'user')` / `close()` | 截图时定格展开顶栏浮层 |
| `SP.shell.connHtml(opts)` / `refreshHtml` / `userHtml` / `sideHtml` / `topbarHtml` | 生成独立的壳层片段（组件页用） |
| `SP.open(id)` / `SP.close(id?)` | 打开 / 关闭抽屉或对话框（不传 id 关闭全部） |
| `SP.dropdown(elOrId, open?, { pin })` | 开关下拉；`pin: true` 截图定格（点外面不收起） |
| `SP.check(tableId, n 或 [行号])` | 勾选前 n 行或指定行，同步全选框和批量操作条 |
| `SP.toast(type, text, { duration })` | `success / warn / error`；`duration: 0` 常驻（截图用） |
| `SP.tip(el, text?, { pin })` | 在元素上方显示 tooltip（默认取 `title`） |
| `SP.theme.get() / set(mode) / toggle()` | 主题（在 `<html>` 上切 `.dark`，默认浅色） |
| `SP.setReview(patch)` / `SP.getReview()` / `SP.hash()` | 程序化切换评审状态 |
| `SP.icon(name, cls)` / `SP.iconNames()` / `SP.iconAliases()` | 图标 |
| `SP.fmt.int / usd / compact / pct` | `708,330` / `$1,842.37` / `1.62B`、`2.3M`、`708.3K` / `69%` |
| `SP.level(p)` | 负载阈值：`<70 ok`、`70–89 warn`、`≥90 bad` |
| `SP.STATUS` / `SP.label(kind, raw)` / `SP.tag(kind, raw)` | DESIGN 3.4 口径；`kind` = `account / proxy / request / settle / vendor / tier / role / conn` |
| `SP.svg.spark(values, { c, fill, slots, now, h })` | 走势线（`slots` = 横轴总格数，今日 17 个值 + `slots: 24`） |
| `SP.svg.gauge({ cap, segments: [{ v, c }], step, major, warnAt })` | 刻度尺，默认 90% 画红线 |
| `SP.ready(fn)` / `SP.fit()` | DOM 就绪回调 / 重新适配画布 |

### 3.4 data 属性交互

| 属性 | 行为 |
| --- | --- |
| `.sp-dropdown` 内 `[data-sp-toggle]` | 开关下拉；点外面或 Esc 收起；点 `.sp-menu__item` 后收起（加 `data-sp-keep` 不收） |
| `.sp-dropdown[data-sp-select]` | 点选项回填 `.sp-select__value` 并打勾 |
| `[data-sp-open="id"]` / `[data-sp-close]` | 打开 / 关闭浮层；点遮罩和 Esc 也会关闭（遮罩加 `data-sp-modal` 则点遮罩不关） |
| `.sp-tabs` / `.sp-status-tabs` / `.sp-seg` 的子按钮 | 单选高亮，派发 `sp:change` 事件；容器加 `data-sp-tabs="组"` 时切换 `[data-sp-pane="组:值"]`；加 `data-sp-static` 则不响应点击 |
| `input[data-sp-check-all]` / `input[data-sp-check]` / `[data-sp-batch="表格id"]` / `[data-sp-batch-count]` / `[data-sp-batch-clear]` | 表格勾选与批量操作条 |
| `.sp-th-sort` | 表头排序循环 |
| `[data-sp-copy]` | 复制字段（可在属性值里写要复制的文本） |
| `[data-sp-tip="文字"]` | 悬停 tooltip |
| `[data-sp-theme-toggle]` | 主题切换 |
| `[data-sp-toast="success"][data-text="…"]` / `[data-sp-demo-loading]` | 演示：点击弹消息 / 按钮加载 1.5 秒 |
| `.sp-number > button` | 数字输入 +/-（遵守 min / max / step） |

不使用 localStorage，所有状态只在 URL hash 里。

### 3.5 图标

`<svg class="sp-ic"><use href="#i-<lucide 名>"/></svg>`，适配时对应 Iconify `lucide:<名>`。图形直接取自项目 `node_modules/.pnpm/@iconify+json@2.2.570/.../json/lucide.json`（没有用 lucide-static），与项目里的 `lucide:*` 完全一致。共 172 个图标 + 21 个旧名别名（如 `upload-cloud`→`cloud-upload`、`circle-help`→`circle-question-mark`、`trash-2`→`trash`、`more-horizontal`→`ellipsis`、`triangle-alert`/`alert-triangle`→`triangle-exclamation-point`）。完整清单见 `components.html` 第 23 节；用了未收录的名字，控制台会警告，请在页面说明第 5 节里列出，由 99 号会话补进雪碧图。

---

## 4. 打包与截图命令

在仓库根目录执行。

```bash
# 生成自包含预览 → docs/ui-redesign/preview/<同名>.html
node docs/ui-redesign/shared/bundle.mjs docs/ui-redesign/pages/accounts.html
node docs/ui-redesign/shared/bundle.mjs --all          # components.html + shared/shell.html + pages/*.html

# 首次在新沙箱：安装 playwright、chromium 和缺失系统库（已在本会话实际跑通，约 1~2 分钟）
python3 docs/ui-redesign/shared/shoot.py --setup

# 截图 → docs/ui-redesign/shots/；默认文件名 <页面>-<状态>-<主题>.png（角色不是 admin 时为 <页面>-<状态>-<角色>-<主题>.png）
python3 docs/ui-redesign/shared/shoot.py docs/ui-redesign/pages/accounts.html light/admin/default dark/admin/default light/admin/empty
python3 docs/ui-redesign/shared/shoot.py docs/ui-redesign/pages/accounts.html "light/vendor/default=accounts-vendor-light"   # 自定义文件名

# 1280 / 1920 宽检查（hash 自动补 /1280、/1920，文件名带 -1280、-1920；输出到临时目录即可）
python3 docs/ui-redesign/shared/shoot.py docs/ui-redesign/pages/accounts.html light/admin/default --width 1280 --out-dir /tmp/shots
python3 docs/ui-redesign/shared/shoot.py docs/ui-redesign/pages/accounts.html light/admin/default --width 1920 --out-dir /tmp/shots

# 自适应画布在超宽窗口下的效果（hash 写 /fluid，--width 是窗口宽；文件名带 -fluid2560）
python3 docs/ui-redesign/shared/shoot.py docs/ui-redesign/pages/accounts.html light/admin/default/fluid --width 2560 --out-dir /tmp/shots
```

`--setup` 做的事（等价手动命令，供排错）：

```bash
pip install playwright --break-system-packages && python3 -m playwright install chromium
R=$HOME/.cache/sp-shoot; mkdir -p $R/apt/lists/partial $R/apt/cache/archives/partial $R/debs $R/libroot; cd $R/debs
apt-get -o Dir::State::Lists=$R/apt/lists -o Dir::Cache=$R/apt/cache -o Debug::NoLocking=1 update
apt-get -o Dir::State::Lists=$R/apt/lists -o Dir::Cache=$R/apt/cache -o Debug::NoLocking=1 download libatk1.0-0 libatk-bridge2.0-0 libxdamage1 libatspi2.0-0
for f in *.deb; do dpkg -x $f $R/libroot; done
# shoot.py 运行时会自动把 $R/libroot/usr/lib/x86_64-linux-gnu 加进 LD_LIBRARY_PATH
```

说明：系统库放在 `~/.cache/sp-shoot/` 而不是 DESIGN 第 7 节写的 `/tmp/apt`，因为沙箱里 `/tmp/apt` 可能属于别的用户、没有写权限。每张截图都会打印横向溢出检查结果（页面级横向滚动 + 越出 `.sp-app` 右边界的元素）和页面脚本报错。截完必须逐张打开看。

---

## 5. 新旧 `--sp-*` 变量对照（给适配阶段）

旧变量在 `apps/admin/src/styles/starpivot.css`。"Vue 用量"是 `apps/admin/src/**/*.vue` 里直接 `var(--sp-*)` 的次数。

| 旧变量 | 新变量 | 说明 | Vue 用量 |
| --- | --- | --- | --- |
| `--sp-bg` | `--sp-bg` | #FAFAFA → #F2F3F5；深色 #0A0A0A → #121418 | 1 |
| `--sp-sidebar` | `--sp-side` | 白色侧栏；另有 `--sp-side-fg / -muted / -active / -line` | 0 |
| `--sp-well` | `--sp-surface-2` | 表头、面板头 | 0 |
| `--sp-surface` | `--sp-surface` | | 1 |
| `--sp-surface-2` | `--sp-surface-2` | 值变（#F4F4F5 → #F7F8FA） | 1 |
| `--sp-surface-elevated` | `--sp-surface` | 浮层不再单独一档，靠 `--sp-shadow-pop` | 0 |
| `--sp-surface-muted` | `--sp-track`（条形底轨）/ `--sp-press`（按下） | 按用途拆 | 0 |
| `--sp-border-subtle` | `--sp-line` | 半透明 → 实色 | 2 |
| `--sp-border-strong` | `--sp-line-strong` | 按钮、输入框描边 | 2 |
| `--sp-hover` | `--sp-hover` | 保留，值调整 | 0 |
| `--sp-table-row-hover` | `--sp-surface-2` | 仍是不透明色，fixed 列悬停不透底 | 0 |
| `--sp-edge` | **废弃** | B 方向没有内高光；login.vue 里的用法由 10 号设计决定 | 1 |
| `--sp-card-shadow` | **废弃** | 面板只有细线框，无阴影 | 0 |
| `--sp-pop-shadow` | `--sp-shadow-pop` | 另增 `--sp-shadow-float`（批量操作条）、`--sp-shadow-drawer` | 1 |
| `--sp-t1` / `--sp-t2` / `--sp-t3` | `--sp-fg` / `--sp-fg-2` / `--sp-muted` | | 1 / 1 / 0 |
| `--sp-t4` | `--sp-placeholder`（占位）/ `--sp-disabled-fg`（禁用） | 按用途拆 | 0 |
| `--sp-accent` | `--sp-accent` | sky #0284C7 → 蓝 #2D5BE3（深色 #7393F7） | 5 |
| `--sp-accent-contrast` | `--sp-on-accent` | | 0 |
| `--sp-green` / `--sp-yellow` / `--sp-red` | `--sp-ok` / `--sp-warn` / `--sp-bad` | 色块、条形用原色；小字号文字用 `--sp-ok-text / -warn-text / -bad-text` | 0 |
| `--sp-indigo` | **废弃** → 层级标签用 `.sp-tag--outline`；数据系列用 `--sp-m3` | auth.vue 1 处，归 10 号 | 1 |
| `--sp-cache` | **废弃** → 需要时用数据系列 `--sp-m*` | | 0 |
| `--sp-claude` | **废弃** → 模型颜色按 `--sp-m1…m7` 固定顺序 | | 0 |
| `--sp-fresh` | `--sp-track` | | 0 |
| `--sp-primary-btn-bg / -fg / -hover` | `--sp-accent` / `--sp-on-accent` / `--sp-accent-hover` | 主按钮从反白改为 accent 蓝 | 0 |
| `--sp-ease-out` | `--sp-ease` | 另有 `--sp-dur: .15s` | 0 |
| — | 新增 | `--sp-accent-2`、`--sp-accent-soft`、`--sp-track`、`--sp-m1…m7`、`--sp-*-soft / -line / -wash / -halo`、`--sp-mask`、`--sp-focus-outline / -ring`、`--sp-tip-bg/-fg`、圆角 `--sp-r-*`、间距 `--sp-s1…s8`、尺寸 `--sp-h-*`、字体 `--sp-font*`、字号 `--sp-fs-*` | — |

旧类名的去向：`sp-kpi-card` → `.sp-metrics/.sp-metric` 或状态切换栏；`sp-status-pill.is-green/yellow/red/accent/muted` → `.sp-tag--ok/warn/bad/accent/neutral`；`sp-gateway-pill` + `sp-status-dot` → 顶栏 `.sp-pill` + `.sp-dot`；`sp-mini-bar` → `.sp-bar`；`sp-selection-bar` → `.sp-batchbar`；`sp-filter-pill` → `.sp-status-tab`；`sp-badge-red` → `.sp-badge` / `.sp-tag--bad`；`sp-badge-indigo` → `.sp-tag--outline`；`sp-text-green/yellow/red` → `.sp-text-ok/warn/bad`；`sp-bar-green/…` → `.sp-c-ok` 等；`sp-page-header/-title/-subtitle` → `.sp-page-head/.sp-page-title/.sp-page-desc`（标题 24px → 20px）；`sp-workbench-page` → `.sp-content`。

---

## 6. 组件 → Element Plus 对照与 `--el-*` 覆盖（给适配阶段）

### 6.1 全局 token（写在新 starpivot.css 的 `:root` / `html.dark`，值一律引用 `--sp-*`）

| `--el-*` | 取值 |
| --- | --- |
| `--el-color-primary` / `-dark-2` | `--sp-accent` / `--sp-accent-hover`；`-light-3/5/7/8/9` 用 `color-mix(accent, surface)` 依次 70/50/30/20/8% |
| `--el-color-success / warning / danger / info` | `--sp-ok / --sp-warn / --sp-bad / --sp-muted`；`-light-9` 用对应 `--sp-*-soft` |
| `--el-bg-color` / `-page` / `-overlay` | `--sp-surface` / `--sp-bg` / `--sp-surface` |
| `--el-fill-color` / `-light` / `-lighter` / `-blank` / `-dark` | `--sp-surface-2` ×3 / `--sp-surface` / `--sp-track` |
| `--el-border-color` / `-light` / `-lighter` / `-hover` | `--sp-line-strong` / `--sp-line` / `--sp-line` / `--sp-muted` |
| `--el-text-color-primary / regular / secondary / placeholder / disabled` | `--sp-fg / --sp-fg-2 / --sp-muted / --sp-placeholder / --sp-disabled-fg` |
| `--el-border-radius-base` / `-small` | 4px / 3px |
| `--el-component-size` / `-small` | 32px / 28px（EP 默认 small 是 24，要改） |
| `--el-font-size-base` / `--el-font-family` | 13px / `--sp-font` |
| `--el-box-shadow-light` / `--el-overlay-color-lighter` | `--sp-shadow-pop` / `--sp-mask` |
| Vben HSL token（`--primary`、`--background` 等） | 需换算成 HSL 写死在同一变量块（Vben 要求 HSL 三元组），值与 `--sp-*` 对齐 |

### 6.2 组件

| 共享组件 | Element Plus / Vben | 需要覆盖的要点 |
| --- | --- | --- |
| 壳层·侧栏 | Vben `BasicLayout` 侧栏 | `preferences.sidebar.width = 224`；白底 + 右细线；菜单项 34px / 4px 圆角 / 选中 side-active 底 + accent 字；Vben 菜单没有分组标题，需用不可点击的一级路由做分组或自定义侧栏插槽；账号池徽标可用路由 `meta.badge` + `badgeVariants` |
| 壳层·顶栏 | `BasicLayout` header 插槽 + `ElPopover`（连接状态，click，width 340，bottom-end）+ `ElDropdown`（自动刷新、用户菜单） | 高 52、白底；胶囊 28px / 4px 圆角；主题切换用 Vben 主题按钮或自绘；默认主题浅色（`preferences.theme.mode = 'light'`） |
| 按钮 | `ElButton` | `--el-button-font-weight: 500`、字号 12；描边 `--sp-line-strong`、悬停边 `--sp-muted`；primary 实心 accent；danger-plain = `type="danger" plain`；ghost = `text`；文字按钮 = `link type="primary"`；加载 = `loading` |
| 面板 | 普通 `div`（或 `ElCard shadow="never"`） | `--el-card-border-radius: 6px`、`--el-card-padding: 12px 14px`、头部 surface-2 + 下细线 |
| 指标条 | 自定义 `SpMetricStrip / SpMetric` | 替代 `ElStatistic + ElCard`；走势线用 `@vben/plugins/echarts`（line + areaStyle，隐藏坐标轴，`symbol: 'none'`）；刻度尺可用自绘 SVG 或 ECharts 横向堆叠 bar + markLine |
| 状态切换栏 | 自定义 `SpStatusTabs`（或 `ElTabs` 自定义 label） | 42px、下划线 2px accent、计数 12px；同时驱动筛选 |
| 页签 | `ElTabs` | `--el-tabs-header-height: 40px`；active-bar 2px accent；item 13px、间距 22px；去掉 nav-wrap 底线改为 `--sp-line` |
| 分段选择 | `ElSegmented` / `ElRadioGroup` + `ElRadioButton` | `--el-segmented-bg-color: surface-2`、`--el-segmented-item-selected-bg-color: surface`、`--el-segmented-item-selected-color: fg`、选中项 1px line-strong 描边；外框 4px 圆角、内项 2px |
| 筛选栏 | `ElInput`（`prefix-icon` + `clearable`，width 240）+ `ElSelect`（`#prefix` 插槽放"分组"） | 输入框 32px、描边 line-strong、聚焦 accent 边 + 2px 外环 |
| 数据表格 | `ElTable` | `--el-table-header-bg-color: surface-2`、`--el-table-header-text-color: muted`、`--el-table-row-hover-bg-color: surface-2`、`--el-table-border-color: line`、`--el-table-current-row-bg-color: accent-soft`；行高 40（cell padding 0 12）、表头 12px/500；长文本列 `show-overflow-tooltip`；`sortable="custom"` 替代排序下拉；数字列 `align="right"` + `class-name` 等宽数字；选择列 40 |
| 行操作菜单 | `ElDropdown trigger="click" placement="bottom-end"` | 菜单项 32px / 13px、`--el-dropdown-menuItem-hover-fill: var(--sp-hover)`、`--el-dropdown-menuItem-hover-color: fg`；危险项 `divided` + 自定义类（bad 文字） |
| 批量操作条 | 自定义 `SpBatchBar` | sticky / fixed 在内容区底部居中，`--sp-shadow-float` |
| 分页 | `ElPagination small background layout="total, sizes, prev, pager, next, jumper"` | 按钮 28px / 12px；`is-active` 改为 accent-soft 底 + accent 字 + accent-line 边（不要实心蓝） |
| 抽屉 | `ElDrawer size="560"`（宽版 720） | `--el-drawer-padding-primary: 20px`；头部 15px/600 + 下细线；底部按钮区上细线；遮罩 `--sp-mask` |
| 对话框 | `ElDialog width="420/520/640"` | `--el-dialog-border-radius: 6px`、`--el-dialog-padding-primary: 20px`；头 15px/600 + 下细线；`top="96px"` |
| 危险确认 | `ElMessageBox.confirm` | `type: 'warning'`、`confirmButtonClass: 'el-button--danger'`、`customClass: 'sp-confirm'`；标题写动作和数量，正文写后果 |
| 提醒条 | 自定义 `SpAlert`（`ElAlert` 没有右侧操作区） | 描边 38%、底 9% 混 surface |
| 步骤条 | 自定义 `SpSteps`（`ElSteps simple` 无法表达失败 + 描述） | 24px 圆标；完成 ok-soft、进行中 accent 实心 + 外环、失败 bad-soft |
| 粘贴区 / 解析预览 / 任务结果 | 自定义；`ElInput type="textarea"` + 拖放（或 `ElUpload drag`）；预览用 `ElTable size="small"` | 凭据一律脱敏展示 |
| 表单控件 | `ElForm label-position="top"`、`ElInputNumber`、`ElSwitch`、`ElCheckbox`、`ElRadio` | `--el-form-label-font-size: 12px`；`ElSwitch` 宽 30 高 16、`--el-switch-on-color: accent`、`--el-switch-off-color: line-strong`；复选框 14px、选中 accent（旧版是反白，要改） |
| 复制字段 | 自定义（`@vueuse/core useClipboard`） | 等宽 12px、surface-2 底、复制后 1.6 秒"已复制" |
| 状态标签 | 自定义 `SpStatusTag`（或 `ElTag effect="light" size="small"` + 圆点） | 11px/500、3px 圆角、14% 浅底、文字用 `*-text`；文案和语义色统一从一个映射表取（对应 `SP.STATUS`），替换 `api/uploader.ts` 里分散的 `*_LABEL / *_TAG` |
| 计数徽标 / 负载条 / 堆叠条 / 色块 / 排行条 | 自定义（或 `ElProgress`） | 阈值 70 / 90；条形 2px / 1px 圆角 |
| 空状态 / 骨架 / 错误态 | `ElEmpty`（自定义插槽）/ `ElSkeleton animated` | 不用全屏转圈；局部刷新用 `.sp-loading-veil` 式半透明覆盖 |
| 消息提示 | `ElMessage` | 6px 圆角、`*-wash` 底 + `*-line` 边、图标语义色、文字 fg |
| Tooltip | `ElTooltip`（`popper-class`） | 底 `--sp-tip-bg`、12px、最宽 320 |

---

## 7. 验收记录

### 7.1 与已定稿大屏 B 稿比对

做法：用 `shell.html` 的壳层 + 共享组件重建 B 稿上半部（页头、提醒条、大号指标条、分组表首行），在 1440×1095 下截图，与 `dashboard-b-light.png` / `dashboard-b-dark.png` 逐像素对比，并用 playwright 读取两边 38 个元素共 133 项计算样式逐项比对。对比图：`shots/compare-b-light.png`、`shots/compare-b-dark.png`（上 B 稿，下共享层）。

结果：浅色 133 项里 122 项完全一致，深色 124 项一致；壳层、颜色、字号、字重、圆角、间距、指标条列宽全部一致。剩下的差异都有原因：

| 差异 | B 稿 | 共享层 | 原因 |
| --- | --- | --- | --- |
| 按钮 / 小按钮 / 分段高度 | 34 / 30 / 34px | 32 / 28 / 32px | B 稿 `.btn` 用了 `all: unset`，把 `box-sizing` 重置成 content-box，32px 高度外又加了 2px 边框；DESIGN 3.2 明确规定 32 / 28，按 DESIGN 实现 |
| 状态标签文字色（浅色） | #138A5C | #117850 | 新增 `--sp-ok-text` 等加深文字色，让 11px 标签在浅底上达到 AA（见 7.3）；色块、条形仍用原色 |
| 计数徽标 | 18% 底 + bad 字 | 14% 底 + bad-text 字 | 同上，为达到 AA |
| 面板头 | 40.5px | 41px | 取整；面板头里放 28px 按钮时也保持 41px |
| 指标条总高 | 145.5px | 144.5px | B 稿辅助行里 `<b class="num">` 在回退字体下撑高 1px 行框 |
| 侧栏菜单文字 | `opacity: .82` | `color-mix(side-fg 82%, side)` | 等效写法，渲染结果相同，且不会把徽标一起变淡 |
| 顶栏 | 无主题按钮；刷新胶囊无箭头；"管理员" | 有主题按钮；两个胶囊都有下拉箭头；"平台管理员" | DESIGN 第 4 节要求有主题切换、刷新可下拉；角色名按 3.4 口径（见待确认） |
| 表头"每号 RPM" | 文字溢出到相邻列 | 截断为"每号 R…" | 共享表头遵守单行截断；页面会话按内容定列宽即可 |

像素差异：内容区 6.7%、侧栏 2.2%，集中在文字抗锯齿的 1px 偏移和上表的刻意差异处。

### 7.2 硬编码颜色检查

```bash
awk '/变量定义块 BEGIN/{skip=1} /变量定义块 END/{skip=0; next} !skip' docs/ui-redesign/shared/starpivot-b.css \
  | grep -n -E -i '#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|color-mix\(|oklch\(|:\s*(white|black|red|green|blue|gray|grey)\b'
```

结果：无匹配。变量定义块是 `starpivot-b.css` 第 14–232 行（浅色、深色、派生三段）。`components.html`、`shell.html` 的样式和内联 style、`starpivot-b.js` 里也没有颜色字面量（JS 生成的 SVG 一律用 CSS 类 + `var(--sp-*)`，切主题无需重绘）。

### 7.3 对比度（WCAG 2.x，实际计算）

| 文字 / 背景 | 浅色 | 深色 | 结论 |
| --- | --- | --- | --- |
| fg / surface | 15.90 | 14.32 | AA ✓ |
| fg / bg | 14.32 | 15.31 | AA ✓ |
| muted / surface | 5.76 | 5.45 | AA ✓ |
| muted / bg | 5.19 | 5.83 | AA ✓ |
| muted / surface-2（表头、面板头） | 5.42 | 5.04 | AA ✓ |
| fg-2 / surface、bg | 9.91、8.92 | 10.16、10.86 | AA ✓ |
| 侧栏菜单文字 / side | 8.88 | 9.68 | AA ✓ |
| side-muted（分组标题）/ side | 4.76 | 5.23 | AA ✓ |
| 选中菜单 accent / side-active | 4.99 | 5.03 | AA ✓ |
| accent 链接 / surface | 5.65 | 5.95 | AA ✓ |
| 主按钮文字 / accent | 5.65 | 6.39 | AA ✓ |
| 危险按钮文字 / bad | 5.16 | 6.31 | AA ✓ |
| 状态标签（ok / warn / bad / 中性）/ 14% 浅底 | 4.60 / 4.66 / 4.63 / 4.77 | 5.76 / 6.20 / 4.76 / 5.02 | AA ✓（加深后） |
| 计数徽标 bad-text / 14% 浅底 | 4.63 | 4.76 | AA ✓（加深后） |
| placeholder / surface | 3.12 | 3.68 | 非正文，≥3 |

**改动说明**：正文和 muted 文字全部原值达标，没有改 DESIGN 的变量。但用 DESIGN 原色写 11px 状态标签时，浅色下 ok / warn / bad 在 14% 浅底上只有 3.66 / 3.41 / 4.19，深色中性标签 4.43，都不到 4.5。所以**新增**了四个文字专用变量 `--sp-ok-text`（浅 #117850）、`--sp-warn-text`（浅 #955C08）、`--sp-bad-text`（浅 #BC3439）、`--sp-neutral-text`（浅同 muted，深 #949BA9；深色 ok/warn/bad 文字等于原色），只用于标签、计数、错误文字等小字号文本；色块、条形、图标、图表仍用 `--sp-ok/warn/bad` 原值。计数徽标底色从 B 稿的 18% 改为 14%，原因相同。

### 7.4 focus-visible

用 playwright 在 `components.html`（浅、深）和 `shell.html` 上逐个按 Tab，比较每个焦点元素（及其 `::before`、相邻方框、父容器）聚焦前后的计算样式。组件页 374 个可聚焦元素，其中 22 个本来就是"聚焦"定格演示（带 `is-focus` 或处于展开状态，聚焦前后看起来一样），其余全部有可见焦点样式；壳层 29 个全部通过。按钮类是 2px accent 描边（危险按钮用 bad 色），输入类是 accent 边框 + 2px 外环，页签和状态切换栏是包住文字的 2px 圆角框，菜单项是内描边，复选 / 单选 / 开关在方框或轨道上描边。

### 7.5 1280 宽度与宽屏

（2026-12-18 补充）评审工具条新增"1920"和"自适应"两档画布；`components.html` 在 1920、`shell.html` 在 1920 和自适应 2560 下检查过，无横向溢出，布局正常铺开。

`shoot.py --width 1280` 检查了 `components.html`（浅色）、`shell.html`（子供应商浅色、管理员全部离线深色）：无页面级横向滚动，无元素越出 `.sp-app` 右边界。也用注入超宽元素的方法确认过检查本身能发现溢出。评审工具条"画布"可切到 1280 现场查看。

### 7.6 预览文件自包含

`bundle.mjs` 会在内联后扫描外链标签、`@import`、`url(//…)` 和 `@font-face`，`preview/components.html`、`preview/shell.html` 均无警告（不加载远程字体、不走 CDN）。

### 7.7 截图

`shots/components-light.png`、`components-dark.png`（1440×约 14100 整页）、`shell-light.png`、`shell-dark.png`，以及对比图 `compare-b-light.png`、`compare-b-dark.png`，均已逐张查看；另外查看了组件页的抽屉、对话框、危险确认、消息提示四个状态和 1280 截图（未保存到 shots/）。查看中发现并修复的问题：指标条列宽算法与 B 稿不一致（改为 grid）、多个定格下拉互相关闭、640 对话框定格时被截断、页签焦点框压字、分段选择在栅格里被拉伸、粘贴区不随面板拉伸、`<b>` 默认色压过文字工具类。

---

## 8. 初稿记录（结论以 DESIGN 第 10 节为准）

1. **默认主题**：按 DESIGN 第 10 节第 1 条取浅色；`SP.theme` 默认浅色，hash 写 `dark` 即深色。
2. **控件高度**：按 DESIGN 取 32 / 28px，比 B 稿实际渲染矮 2px（B 稿的 34 / 30 是 `all: unset` 的副作用）。若希望和截图完全一致，只需把 `--sp-h-ctl` 改成 34px（小号 30px）。
3. **新增文字专用语义色**（`--sp-*-text`）和徽标底 18%→14%：为满足 AA 新增，没有改 DESIGN 原值。若不接受，标签文字退回原色，对比度会低于 4.5。
4. **用户区角色名**：管理员显示"平台管理员"（3.4 口径，B 稿写的是"管理员"）；供应商显示层级（总代理 / 管理供应商 / 子供应商），没有沿用 basic.vue 里的"管理商"。
5. **顶栏**：按 DESIGN 新增了主题切换按钮；自动刷新胶囊加了下拉箭头；"未开启"时显示"自动刷新 未开启"。
6. **示例供应商名**：管理供应商用"星河数据工作室"、子供应商用"南风科技"，06 号会话自拟下级供应商名单时请把这两个放进去，保持一致。
7. **Supply Hub 菜单**：默认折叠，只有当前页是它的子页时自动展开（B 稿是不可展开的单项）。
8. **截图库目录**：放在 `~/.cache/sp-shoot/`，没有用 DESIGN 第 7 节写的 `/tmp/apt`（权限冲突）。99 号会话收口时可顺手更新 DESIGN 第 7 节。
9. **状态口径**：`needs_auth` 沿用"需重新授权"（DESIGN 第 10 节第 4 条）；结算原始值按 `usage/index.vue` 用 `pending / settling / paid / void`。


## 9. 收口后的共享组合

[组件总览](../preview/components.html) 目录第 24 节展示组合，第 00–23 节保留基础状态。以下为 HTML 预览接口，Vue 实现契约见 [HANDOFF](../HANDOFF.md)。页面只保留业务数据、字段校验、专属图表和布局。切换设计后重新运行 `node docs/ui-redesign/shared/bundle.mjs --all`。总览页内嵌缩略图，重新截图后应同步刷新对应图片和状态链接。

| 来源 | 共享选择器 | 用法 |
| --- | --- | --- |
| 01 | `.sp-mix`、`.sp-mix__legend`、`.sp-stale` | 堆叠条配图例，窄列按容器宽度减少文字，段上保留提示。旧快照降强调并注明时间 |
| 02 | `.sp-columns`、`.sp-columns__items`、`.sp-menu--row`、`.sp-meter-list` | 列选择浮层、横滚表格的行菜单、名称/细条/数值三列。支持锚点时菜单挂到打开的按钮 |
| 02/03/04/06 | `.sp-viewport--sticky` | 加在最外层 .sp-viewport，批量条在面板后。宽表横滚限制在内部，避免外层 overflow 截断吸附 |
| 03/06 | `.sp-choice-cards`、`.sp-choice-card`、`.sp-radio-card` | 方式按钮用 aria-pressed，单选行依原生 checked 和 disabled 提供说明 |
| 03 | `.sp-settings-dock`、`__summary`、`__body`、`.sp-results--actions` | 摘要和提交放首行，可展开设置限高。结果行尾预留处理链接 |
| 03/07 | `.sp-paste`、`.sp-parse`、`SP.parseHead` | 计数用 aria-live，空文本隐藏预览，清空先确认。复用筛选标题，解析规则由业务传入 |
| 04/06 | `.sp-confirm-summary`、`.sp-confirm__text`、`.sp-name-list`、`.sp-rate-field` | 预检摘要右对齐，长名可折行，名单折叠和比例试算由页面控制 |
| 05/06 | `.sp-calendar`、`__months`、`__month`、`__days`、`__in`、`__end` | 双月区间，周一开始，选区草稿与已应用值分离，未来日期禁用 |
| 05/08 | `.sp-menu--scroll` | 选项纵向滚动，默认 272px，局部用 `--sp-menu-height` 覆盖 |
| 06/07/10 | `.sp-field-actions`、`.sp-field-pair`、`.sp-secret`、`.sp-strength` | 输入加按钮、弹性字段和定宽操作、密码显隐、三段强度提示。不要把真实值写入 title |
| 07/08/10 | `.sp-tabs--panel`、`SP.hubConnection` | 面板内页签默认内缩 14px，个人中心用 `--sp-tabs-inset` 调为 20px。两供应页的连接按钮打开同一顶栏详情 |
| 08 | `.sp-tag-input`、`.sp-inline-result` | 多选框内嵌标签和文本输入。行内诊断带图标和脱敏省略文本 |
| 09 | `.sp-keywords`、`.sp-keyword`、`.sp-disclosure--row`、`.sp-answer`、`.sp-answer__terms`、`.sp-guide`、`.sp-guide__step` | 宽度决定常用词数量，原生折叠行、两列答案及纵向阅读步骤。只对转义后的字段做高亮 |
| 10 | `.sp-empty__http` | 整页错误码，区别于紧凑提示 `.sp-empty__code` |

### 页面调用

- `const open = SP.dateRange(panel, today, onApply)`。panel 为 .sp-dropdown 下的 .sp-pop.sp-calendar，日期按 Date.UTC 的零点毫秒传入。每实例绑定一次，打开时传 `open([from,to])`，确认回调收到升序副本。取消、Esc、点击外部均不触发回调。
- `SP.parseHead([48,46,1,1], -1, [-1,0,1,2], '本地解析')` 返回已转义的标题 HTML。计数、键依次为全部、有效、重复、无效。监听分段的 `sp:change`，detail.value 是字符串，数值键按需转换。实际可提交数由页面决定。
- `SP.hubConnection(button, online)` 只生成示例连接信息和点击行为。离线需同步 `SP.shell.set({conn:'partial'})` 并禁用写操作。
- 01/02/03/04/09/个人中心共用 `SP.poolRoles`。其中 vendor 映射总代理，supplier 映射子供应商。05 使用 agent 表示总代理，vendor 在该页是筛选状态。页面内相对链接可加 `data-review-link="banned"`，空值走目标默认状态。链接保留主题、画布和支持的角色。四角色的独立菜单测试用 shell.html。未知状态回退未知，缺值显示横线。
