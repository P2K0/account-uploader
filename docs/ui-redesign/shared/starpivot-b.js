/* =====================================================================
 * 星枢 StarPivot · B 仪表台 · 共享脚本 v1（2026-12-18，00 号会话产出）
 *
 * 不依赖任何外部库；不使用 localStorage，所有评审状态只放在 URL hash。
 * 页面 <head> 里引入：<script src="../shared/starpivot-b.js"></script>
 * 页面末尾调用：SP.review({ title, roles, states, onChange })
 *
 * 提供：
 *   SP.icon(name)            lucide 图标雪碧图（symbol id = i-<lucide 名>，图形取自项目 @iconify/json 的 lucide 集）
 *   SP.theme                 主题切换（<html> 上切 .dark，默认浅色）
 *   SP.review(config)        评审工具条：主题 / 角色 / 状态 / 画布宽度，同步 hash，D 键切深浅，1440 画布等比缩放
 *   SP.shell                 侧栏 + 顶栏渲染（按角色显示菜单、连接状态、自动刷新、用户菜单）
 *   SP.open / SP.close       抽屉、对话框开关；SP.dropdown 下拉；SP.toast 消息；SP.tip 提示
 *   SP.fmt / SP.level / SP.tag / SP.svg   数字格式、负载阈值、状态口径标签、走势线与刻度尺
 * 只有 00 号和 99 号会话可以修改本文件。
 * ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
   * 0. 图标数据（由 00 号会话从 node_modules/@iconify/json/json/lucide.json 生成）
   * ------------------------------------------------------------------ */
  var ICONS = {
    "activity":"<path d=\"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2\"/>",
    "archive":"<rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\"/><path d=\"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8m-10 4h4\"/>",
    "archive-arrow-up":"<path d=\"M12 13v8m8-13v11a2 2 0 0 1-2 2h-2M4 8v11a2 2 0 0 0 2 2h2m1-5l3-3l3 3\"/><rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\"/>",
    "arrow-down":"<path d=\"M12 5v14m7-7l-7 7l-7-7\"/>",
    "arrow-down-right":"<path d=\"m7 7l10 10m0-10v10H7\"/>",
    "arrow-left":"<path d=\"m12 19l-7-7l7-7m7 7H5\"/>",
    "arrow-right":"<path d=\"M5 12h14m-7-7l7 7l-7 7\"/>",
    "arrow-up":"<path d=\"m5 12l7-7l7 7m-7 7V5\"/>",
    "arrow-up-right":"<path d=\"M7 7h10v10M7 17L17 7\"/>",
    "badge-check":"<path d=\"M3.85 8.62a4 4 0 0 1 4.78-4.77a4 4 0 0 1 6.74 0a4 4 0 0 1 4.78 4.78a4 4 0 0 1 0 6.74a4 4 0 0 1-4.77 4.78a4 4 0 0 1-6.75 0a4 4 0 0 1-4.78-4.77a4 4 0 0 1 0-6.76\"/><path d=\"m16 9l-5.5 5.5L8 12\"/>",
    "badge-exclamation-point":"<path d=\"M3.85 8.62a4 4 0 0 1 4.78-4.77a4 4 0 0 1 6.74 0a4 4 0 0 1 4.78 4.78a4 4 0 0 1 0 6.74a4 4 0 0 1-4.77 4.78a4 4 0 0 1-6.75 0a4 4 0 0 1-4.78-4.77a4 4 0 0 1 0-6.76M12 8v4m0 4h.01\"/>",
    "ban":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M4.929 4.929L19.07 19.071\"/>",
    "bar-chart-3":"<path d=\"M3 3v18h18m-3-4V9m-5 8V5M8 17v-3\"/>",
    "book-open":"<path d=\"M12 5v16m8.001-2A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2a5 5 0 0 1 4-2z\"/>",
    "boxes":"<path d=\"M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3zM7 16.5l-4.74-2.85M7 16.5l5-3m-5 3v5.17m5-8.17V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5zm5 3l-5-3m5 3l4.74-2.85M17 16.5v5.17\"/><path d=\"M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3l5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0zM12 8L7.26 5.15M12 8l4.74-2.85M12 13.5V8\"/>",
    "building-complex":"<path d=\"M10 12h4m-4-4h4m0 13v-3a2 2 0 0 0-4 0v3\"/><path d=\"M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2\"/><path d=\"M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16\"/>",
    "calendar":"<path d=\"M8 2v3m8-3v3\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M3 9h18\"/>",
    "chart-column":"<path d=\"M3 3v16a2 2 0 0 0 2 2h16m-3-4V9m-5 8V5M8 17v-3\"/>",
    "chart-line":"<path d=\"M3 3v16a2 2 0 0 0 2 2h16\"/><path d=\"m19 9l-5 5l-4-4l-3 3\"/>",
    "chart-pie":"<path d=\"M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z\"/><path d=\"M21.21 15.89A10 10 0 1 1 8 2.83\"/>",
    "check":"<path d=\"M20 6L9 17l-5-5\"/>",
    "check-check":"<path d=\"M18 6L7 17l-5-5m20-2l-7.5 7.5L13 16\"/>",
    "chevron-down":"<path d=\"m6 9l6 6l6-6\"/>",
    "chevron-left":"<path d=\"m15 18l-6-6l6-6\"/>",
    "chevron-right":"<path d=\"m9 18l6-6l-6-6\"/>",
    "chevron-up":"<path d=\"m18 15l-6-6l-6 6\"/>",
    "chevrons-left":"<path d=\"m11 17l-5-5l5-5m7 10l-5-5l5-5\"/>",
    "chevrons-right":"<path d=\"m6 17l5-5l-5-5m7 10l5-5l-5-5\"/>",
    "chevrons-up-down":"<path d=\"m7 15l5 5l5-5M7 9l5-5l5 5\"/>",
    "circle":"<circle cx=\"12\" cy=\"12\" r=\"10\"/>",
    "circle-check":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m16 9l-5.5 5.5L8 12\"/>",
    "circle-dot":"<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"10\"/>",
    "circle-exclamation-point":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 8v4m0 4h.01\"/>",
    "circle-gauge":"<path d=\"M15.6 2.7a10 10 0 1 0 5.7 5.7\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><path d=\"M13.4 10.6L19 5\"/>",
    "circle-minus":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M8 12h8\"/>",
    "circle-pause":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M10 15V9m4 6V9\"/>",
    "circle-play":"<path d=\"M9 9.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997A1 1 0 0 1 9 14.996z\"/><circle cx=\"12\" cy=\"12\" r=\"10\"/>",
    "circle-question-mark":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5m0 4h.01\"/>",
    "circle-slash":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 15l6-6\"/>",
    "circle-x":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m15 9l-6 6m0-6l6 6\"/>",
    "clipboard":"<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/>",
    "clipboard-check":"<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/><path d=\"m9 14l2 2l4-4\"/>",
    "clipboard-list":"<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2m4 7h4m-4 5h4m-8-5h.01M8 16h.01\"/>",
    "clipboard-paste":"<path d=\"M12 14h8M16 4h2a2 2 0 0 1 2 2v2.37M17 17l3-3l-3-3\"/><path d=\"M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-.37\"/><rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\"/>",
    "clock":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/>",
    "cloud-off":"<path d=\"M10.94 5.274A7 7 0 0 1 15.71 10h1.79a4.5 4.5 0 0 1 4.222 6.057m-2.926 2.753A4.5 4.5 0 0 1 17.5 19H9A7 7 0 0 1 5.79 5.78M2 2l20 20\"/>",
    "cloud-upload":"<path d=\"M12 13v8m-7-4.25A7 7 0 1 1 15.71 9h1.79a4.5 4.5 0 0 1 1.5 8.742\"/><path d=\"m9 16l3-3l3 3\"/>",
    "coins":"<path d=\"M13.744 17.736a6 6 0 1 1-7.48-7.48M15 6h1v4\"/><path d=\"m6.134 14.768l.866-.5l2 3.464\"/><circle cx=\"16\" cy=\"8\" r=\"6\"/>",
    "columns-3":"<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18m6-18v18\"/>",
    "copy":"<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>",
    "cpu":"<path d=\"M12 20v2m0-20v2m5 16v2m0-20v2M2 12h2m-2 5h2M2 7h2m16 5h2m-2 5h2M20 7h2M7 20v2M7 2v2\"/><rect width=\"16\" height=\"16\" x=\"4\" y=\"4\" rx=\"2\"/><rect width=\"8\" height=\"8\" x=\"8\" y=\"8\" rx=\"1\"/>",
    "database":"<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5v14a9 3 0 0 0 18 0V5\"/><path d=\"M3 12a9 3 0 0 0 18 0\"/>",
    "dollar-sign":"<path d=\"M12 3v18m5-16H9.5a1 1 0 0 0 0 7h5a1 1 0 0 1 0 7H6\"/>",
    "download":"<path d=\"M12 15V3m9 12v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"m7 10l5 5l5-5\"/>",
    "ellipsis":"<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>",
    "ellipsis-vertical":"<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"5\" r=\"1\"/><circle cx=\"12\" cy=\"19\" r=\"1\"/>",
    "external-link":"<path d=\"M15 3h6v6m-11 5L21 3m-3 10v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/>",
    "eye":"<path d=\"M2.062 12.348a1 1 0 0 1 0-.696a10.75 10.75 0 0 1 19.876 0a1 1 0 0 1 0 .696a10.75 10.75 0 0 1-19.876 0\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
    "eye-off":"<path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575a1 1 0 0 1 0 .696a10.8 10.8 0 0 1-1.444 2.49m-6.41-.679a3 3 0 0 1-4.242-4.242\"/><path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151a1 1 0 0 1 0-.696a10.75 10.75 0 0 1 4.446-5.143M2 2l20 20\"/>",
    "file":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/>",
    "file-down":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5m-8 10v-6m-3 3l3 3l3-3\"/>",
    "file-json":"<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4m-10 4a1 1 0 0 0-1 1v1a1 1 0 0 1-1 1a1 1 0 0 1 1 1v1a1 1 0 0 0 1 1m4 0a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1a1 1 0 0 1-1-1v-1a1 1 0 0 0-1-1\"/>",
    "file-search":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><circle cx=\"11.5\" cy=\"14.5\" r=\"2.5\"/><path d=\"M13.3 16.3L15 18\"/>",
    "file-text":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5M10 9H8m8 4H8m8 4H8\"/>",
    "file-up":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5m-8 4v6m3-3l-3-3l-3 3\"/>",
    "files":"<path d=\"M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8\"/><path d=\"M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706zM5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1\"/>",
    "filter":"<path d=\"M22 3H2l8 9.46V19l4 2v-8.54z\"/>",
    "filter-x":"<path d=\"M13.013 3H2l8 9.46V19l4 2v-8.54l.9-1.055M22 3l-5 5m0-5l5 5\"/>",
    "flag":"<path d=\"M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528\"/>",
    "folder-open":"<path d=\"m6 14l1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\"/>",
    "funnel":"<path d=\"M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z\"/>",
    "gauge":"<path d=\"m12 14l4-4M3.34 19a10 10 0 1 1 17.32 0\"/>",
    "git-branch":"<path d=\"M15 6a9 9 0 0 0-9 9V3\"/><circle cx=\"18\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/>",
    "globe":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 2a14.5 14.5 0 0 0 0 20a14.5 14.5 0 0 0 0-20M2 12h20\"/>",
    "grip-vertical":"<circle cx=\"9\" cy=\"12\" r=\"1\"/><circle cx=\"9\" cy=\"5\" r=\"1\"/><circle cx=\"9\" cy=\"19\" r=\"1\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><circle cx=\"15\" cy=\"5\" r=\"1\"/><circle cx=\"15\" cy=\"19\" r=\"1\"/>",
    "hash":"<path d=\"M4 9h16M4 15h16M10 3L8 21m8-18l-2 18\"/>",
    "hourglass":"<path d=\"M5 22h14M5 2h14m-2 20v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2\"/>",
    "house":"<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>",
    "inbox":"<path d=\"M22 12h-6l-2 3h-4l-2-3H2\"/><path d=\"M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11\"/>",
    "info":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 16v-4m0-4h.01\"/>",
    "key":"<path d=\"m2 21l9.6-9.6m-4.1 4.1l2.3 2.3a1 1 0 0 1 0 1.4l-2.1 2.1a1 1 0 0 1-1.4 0L4 19\"/><circle cx=\"15.5\" cy=\"7.5\" r=\"5.5\"/>",
    "key-round":"<path d=\"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z\"/><circle cx=\"16.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/>",
    "key-square":"<path d=\"M12.4 2.7a2.5 2.5 0 0 1 3.4 0l5.5 5.5a2.5 2.5 0 0 1 0 3.4l-3.7 3.7a2.5 2.5 0 0 1-3.4 0L8.7 9.8a2.5 2.5 0 0 1 0-3.4zM14 7l3 3m-7.6.6l-6.814 6.814A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814\"/>",
    "layers":"<path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\"/><path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\"/><path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\"/>",
    "layout-dashboard":"<rect width=\"7\" height=\"9\" x=\"3\" y=\"3\" rx=\"1\"/><rect width=\"7\" height=\"5\" x=\"14\" y=\"3\" rx=\"1\"/><rect width=\"7\" height=\"9\" x=\"14\" y=\"12\" rx=\"1\"/><rect width=\"7\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"/>",
    "life-buoy":"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m4.93 4.93l4.24 4.24m5.66 0l4.24-4.24m-4.24 9.9l4.24 4.24m-9.9-4.24l-4.24 4.24\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/>",
    "lightbulb":"<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5c1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5c.7.7 1.3 1.5 1.5 2.5m0 4h6m-5 4h4\"/>",
    "link":"<path d=\"m11 6l1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13m-5 5l-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11m3 4l6-6\"/>",
    "link-horizontal":"<path d=\"M9 17H7A5 5 0 0 1 7 7h2m6 0h2a5 5 0 1 1 0 10h-2m-7-5h8\"/>",
    "list":"<path d=\"M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13\"/>",
    "list-checks":"<path d=\"M13 5h8m-8 7h8m-8 7h8M3 17l2 2l4-4M3 7l2 2l4-4\"/>",
    "list-filter":"<path d=\"M2 5h20M6 12h12m-9 7h6\"/>",
    "list-ordered":"<path d=\"M11 5h10m-10 7h10m-10 7h10M4 4h1v5M4 9h2m.5 11H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02\"/>",
    "loader":"<path d=\"M12 2v4m4.2 1.8l2.9-2.9M18 12h4m-5.8 4.2l2.9 2.9M12 18v4m-7.1-2.9l2.9-2.9M2 12h4M4.9 4.9l2.9 2.9\"/>",
    "loader-circle":"<path d=\"M21 12a9 9 0 1 1-6.219-8.56\"/>",
    "lock":"<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\"/>",
    "lock-open":"<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\"/><path d=\"M7 11V7a5 5 0 0 1 9.9-1\"/>",
    "log-in":"<path d=\"m10 17l5-5l-5-5m5 5H3m12-9h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4\"/>",
    "log-out":"<path d=\"m16 17l5-5l-5-5m5 5H9m0 9H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"/>",
    "mail":"<path d=\"m22 7l-8.991 5.727a2 2 0 0 1-2.009 0L2 7\"/><rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\"/>",
    "maximize-2":"<path d=\"M15 3h6v6m0-6l-7 7M3 21l7-7m-1 7H3v-6\"/>",
    "message-square":"<path d=\"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z\"/>",
    "message-square-exclamation-point":"<path d=\"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2zm-10-2h.01M12 7v4\"/>",
    "minimize-2":"<path d=\"m14 10l7-7m-1 7h-6V4M3 21l7-7m-6 0h6v6\"/>",
    "minus":"<path d=\"M5 12h14\"/>",
    "monitor":"<rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\"/><path d=\"M8 21h8m-4-4v4\"/>",
    "moon":"<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\"/>",
    "network":"<rect width=\"6\" height=\"6\" x=\"16\" y=\"16\" rx=\"1\"/><rect width=\"6\" height=\"6\" x=\"2\" y=\"16\" rx=\"1\"/><rect width=\"6\" height=\"6\" x=\"9\" y=\"2\" rx=\"1\"/><path d=\"M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3m-7-4V8\"/>",
    "octagon-x":"<path d=\"m15 9l-6 6m-6.414 1.726A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2h6.624a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586zM9 9l6 6\"/>",
    "package":"<path d=\"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73zm1 .27V12\"/><path d=\"M3.29 7L12 12l8.71-5M7.5 4.27l9 5.15\"/>",
    "panel-right":"<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M15 3v18\"/>",
    "pause":"<rect width=\"5\" height=\"18\" x=\"14\" y=\"3\" rx=\"1\"/><rect width=\"5\" height=\"18\" x=\"5\" y=\"3\" rx=\"1\"/>",
    "pencil":"<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4\"/>",
    "play":"<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\"/>",
    "plug":"<path d=\"M12 22v-5m3-9V2m2 6a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1zM9 8V2\"/>",
    "plug-zap":"<path d=\"M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6l-2.3 2.3a2.4 2.4 0 0 0 0 3.4ZM2 22l3-3m2.5-5.5L10 11m.5 5.5L13 14m5-11l-4 4h6l-4 4\"/>",
    "plus":"<path d=\"M5 12h14m-7-7v14\"/>",
    "power":"<path d=\"M12 2v10m6.4-5.4a9 9 0 1 1-12.77.04\"/>",
    "qr-code":"<rect width=\"5\" height=\"5\" x=\"3\" y=\"3\" rx=\"1\"/><rect width=\"5\" height=\"5\" x=\"16\" y=\"3\" rx=\"1\"/><rect width=\"5\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"/><path d=\"M21 16h-3a2 2 0 0 0-2 2v3m5 0v.01M12 7v3a2 2 0 0 1-2 2H7m-4 0h.01M12 3h.01M12 16v.01M16 12h1m4 0v.01M12 21v-1\"/>",
    "radio":"<path d=\"M16.247 7.761a6 6 0 0 1 0 8.478m2.828-11.306a10 10 0 0 1 0 14.134m-14.15 0a10 10 0 0 1 0-14.134m2.828 11.306a6 6 0 0 1 0-8.478\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>",
    "receipt":"<path d=\"M12 17V7m4 1h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8\"/><path d=\"M4 3a1 1 0 0 1 1-1a1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1a1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2a1 1 0 0 1-1-1z\"/>",
    "refresh-ccw":"<path d=\"M21 12a9 9 0 0 0-9-9a9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5m-5 4a9 9 0 0 0 9 9a9.75 9.75 0 0 0 6.74-2.74L21 16\"/><path d=\"M16 16h5v5\"/>",
    "refresh-cw":"<path d=\"M3 12a9 9 0 0 1 9-9a9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5m5 4a9 9 0 0 1-9 9a9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>",
    "rotate-ccw":"<path d=\"M3 12a9 9 0 1 0 9-9a9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/>",
    "rotate-ccw-clock":"<path d=\"M3 12a9 9 0 1 0 9-9a9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5m4-1v5l4 2\"/>",
    "rotate-ccw-key":"<path d=\"M12 7v6m0-4h2M3 12a9 9 0 1 0 9-9a9.74 9.74 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/><circle cx=\"12\" cy=\"15\" r=\"2\"/>",
    "rotate-cw":"<path d=\"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/>",
    "scan-search":"<path d=\"M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"m16 16l-1.9-1.9\"/>",
    "search":"<path d=\"m21 21l-4.34-4.34\"/><circle cx=\"11\" cy=\"11\" r=\"8\"/>",
    "send":"<path d=\"M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04zM20.7 3.3L9.34 14.66\"/>",
    "server":"<rect width=\"20\" height=\"8\" x=\"2\" y=\"2\" rx=\"2\" ry=\"2\"/><rect width=\"20\" height=\"8\" x=\"2\" y=\"14\" rx=\"2\" ry=\"2\"/><path d=\"M6 6h.01M6 18h.01\"/>",
    "server-crash":"<path d=\"M6 10H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14H4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2h-2M6 6h.01M6 18h.01\"/><path d=\"m13 6l-4 6h6l-4 6\"/>",
    "settings":"<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0a2.34 2.34 0 0 0 3.319 1.915a2.34 2.34 0 0 1 2.33 4.033a2.34 2.34 0 0 0 0 3.831a2.34 2.34 0 0 1-2.33 4.033a2.34 2.34 0 0 0-3.319 1.915a2.34 2.34 0 0 1-4.659 0a2.34 2.34 0 0 0-3.32-1.915a2.34 2.34 0 0 1-2.33-4.033a2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
    "settings-2":"<path d=\"M14 17H5M19 7h-9\"/><circle cx=\"17\" cy=\"17\" r=\"3\"/><circle cx=\"7\" cy=\"7\" r=\"3\"/>",
    "shield":"<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/>",
    "shield-check":"<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/><path d=\"m9 12l2 2l4-4\"/>",
    "shield-exclamation-point":"<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1zm-8-5v4m0 4h.01\"/>",
    "signal":"<path d=\"M2 20h.01M7 20v-4m5 4v-8m5 8V8m5-4v16\"/>",
    "sliders-horizontal":"<path d=\"M10 5H3m9 14H3M14 3v4m2 10v4m5-9h-9m9 7h-5m5-14h-7m-6 5v4m0-2H3\"/>",
    "smartphone":"<rect width=\"12\" height=\"20\" x=\"6\" y=\"2\" rx=\"2\" ry=\"2\"/><path d=\"M12 18h.01\"/>",
    "square":"<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/>",
    "square-check":"<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"m16 9l-5.5 5.5L8 12\"/>",
    "square-minus":"<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M8 12h8\"/>",
    "square-pen":"<path d=\"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\"/><path d=\"M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z\"/>",
    "store":"<path d=\"M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5m8.774-10.69a1.12 1.12 0 0 0-1.549 0a2.5 2.5 0 0 1-3.451 0a1.12 1.12 0 0 0-1.548 0a2.5 2.5 0 0 1-3.452 0a1.12 1.12 0 0 0-1.549 0a2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244\"/><path d=\"M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05\"/>",
    "sun":"<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41\"/>",
    "table-2":"<path d=\"M3 9h18M9 3v18\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/>",
    "tag":"<path d=\"M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/>",
    "tags":"<path d=\"M13.172 2a2 2 0 0 1 1.414.586l6.71 6.71a2.4 2.4 0 0 1 0 3.408l-4.592 4.592a2.4 2.4 0 0 1-3.408 0l-6.71-6.71A2 2 0 0 1 6 9.172V3a1 1 0 0 1 1-1zM2 7v6.172a2 2 0 0 0 .586 1.414l6.71 6.71a2.4 2.4 0 0 0 3.191.193\"/><circle cx=\"10.5\" cy=\"6.5\" r=\".5\" fill=\"currentColor\"/>",
    "terminal":"<path d=\"M12 19h8M4 17l6-6l-6-6\"/>",
    "timer":"<path d=\"M10 2h4m-2 12l3-3\"/><circle cx=\"12\" cy=\"14\" r=\"8\"/>",
    "trash":"<path d=\"M10 11v6m4-6v6m5-11v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/>",
    "trending-down":"<path d=\"M16 17h6v-6\"/><path d=\"m22 17l-8.5-8.5l-5 5L2 7\"/>",
    "trending-up":"<path d=\"M16 7h6v6\"/><path d=\"m22 7l-8.5 8.5l-5-5L2 17\"/>",
    "triangle-exclamation-point":"<path d=\"m21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4m0 4h.01\"/>",
    "type":"<path d=\"M12 4v16M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2M9 20h6\"/>",
    "undo-2":"<path d=\"M9 14L4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11\"/>",
    "unlink":"<path d=\"m18.84 12.25l1.72-1.71h-.02a5.004 5.004 0 0 0-.12-7.07a5.006 5.006 0 0 0-6.95 0l-1.72 1.71m-6.58 6.57l-1.71 1.71a5.004 5.004 0 0 0 .12 7.07a5.006 5.006 0 0 0 6.95 0l1.71-1.71M8 2v3M2 8h3m11 11v3m3-6h3\"/>",
    "unplug":"<path d=\"m19 5l3-3M2 22l3-3m1.3 1.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6l-2.3 2.3a2.4 2.4 0 0 0 0 3.4Zm1.2-6.8L10 11m.5 5.5L13 14m-1-8l6 6l2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z\"/>",
    "upload":"<path d=\"M12 3v12m5-7l-5-5l-5 5m14 7v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/>",
    "user":"<path d=\"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2\"/><circle cx=\"12\" cy=\"7\" r=\"4\"/>",
    "user-check":"<path d=\"m16 11l2 2l4-4m-6 12v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/>",
    "user-cog":"<path d=\"M10 15H6a4 4 0 0 0-4 4v2m12.305-4.47l.923-.382m0-2.296l-.923-.383m2.547-1.241l-.383-.923m.383 6.467l-.383.924m2.679-6.468l.383-.923m-.001 7.391l-.382-.924m1.624-3.92l.924-.383m-.924 2.679l.924.383\"/><circle cx=\"18\" cy=\"15\" r=\"3\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/>",
    "user-plus":"<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M19 8v6m3-3h-6\"/>",
    "user-round":"<circle cx=\"12\" cy=\"8\" r=\"5\"/><path d=\"M20 21a8 8 0 0 0-16 0\"/>",
    "user-x":"<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"m17 8l5 5m0-5l-5 5\"/>",
    "users":"<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/>",
    "wallet":"<path d=\"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\"/><path d=\"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4\"/>",
    "wifi-off":"<path d=\"M12 20h.01M8.5 16.429a5 5 0 0 1 7 0M5 12.859a10 10 0 0 1 5.17-2.69m8.83 2.69a10 10 0 0 0-2.007-1.523M2 8.82a15 15 0 0 1 4.177-2.643M22 8.82a15 15 0 0 0-11.288-3.764M2 2l20 20\"/>",
    "workflow":"<rect width=\"8\" height=\"8\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M7 11v4a2 2 0 0 0 2 2h4\"/><rect width=\"8\" height=\"8\" x=\"13\" y=\"13\" rx=\"2\"/>",
    "x":"<path d=\"M18 6L6 18M6 6l12 12\"/>",
    "zap":"<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\"/>"
  };
  var ICON_ALIASES = {
    "alert-triangle":"triangle-exclamation-point",
    "archive-restore":"archive-arrow-up",
    "badge-alert":"badge-exclamation-point",
    "building-2":"building-complex",
    "check-circle-2":"circle-check",
    "circle-alert":"circle-exclamation-point",
    "circle-help":"circle-question-mark",
    "help-circle":"circle-question-mark",
    "history":"rotate-ccw-clock",
    "link-2":"link-horizontal",
    "loader-2":"loader-circle",
    "message-square-warning":"message-square-exclamation-point",
    "minus-square":"square-minus",
    "more-horizontal":"ellipsis",
    "more-vertical":"ellipsis-vertical",
    "shield-alert":"shield-exclamation-point",
    "trash-2":"trash",
    "triangle-alert":"triangle-exclamation-point",
    "unlock":"lock-open",
    "upload-cloud":"cloud-upload",
    "x-circle":"circle-x"
  };

  var SP = (window.SP = window.SP || {});
  SP.version = '1.0.0';

  /* ------------------------------------------------------------------
   * 1. 小工具
   * ------------------------------------------------------------------ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function assign(t) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i];
      if (s) for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k];
    }
    return t;
  }
  var readyQueue = [];
  var isReady = false;
  function onReady(fn) { if (isReady) fn(); else readyQueue.push(fn); }
  SP.ready = onReady;
  SP.esc = esc;

  function getApp() { return $('.sp-app'); }
  /* 相对 .sp-app 的坐标（已抵消画布缩放） */
  function localRect(el) {
    var app = getApp();
    var ar = app.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    var k = app.offsetWidth ? ar.width / app.offsetWidth : 1;
    return { left: (r.left - ar.left) / k, top: (r.top - ar.top) / k, width: r.width / k, height: r.height / k };
  }

  /* ------------------------------------------------------------------
   * 2. 图标
   * ------------------------------------------------------------------ */
  function injectSprite() {
    if (document.getElementById('sp-sprite')) return;
    var parts = [];
    Object.keys(ICONS).forEach(function (n) {
      parts.push('<symbol id="i-' + n + '" viewBox="0 0 24 24">' + ICONS[n] + '</symbol>');
    });
    Object.keys(ICON_ALIASES).forEach(function (n) {
      parts.push('<symbol id="i-' + n + '" viewBox="0 0 24 24"><use href="#i-' + ICON_ALIASES[n] + '"/></symbol>');
    });
    var holder = document.createElement('div');
    holder.innerHTML = '<svg id="sp-sprite" xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">' + parts.join('') + '</svg>';
    document.body.insertBefore(holder.firstChild, document.body.firstChild);
  }
  /** SP.icon('search', 'sp-ic--sm') → '<svg class="sp-ic sp-ic--sm"><use href="#i-search"/></svg>' */
  SP.icon = function (name, cls) {
    if (!ICONS[name] && !ICON_ALIASES[name] && window.console) console.warn('[SP] 未收录的图标：' + name);
    return '<svg class="sp-ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  };
  SP.iconNames = function () { return Object.keys(ICONS).concat(Object.keys(ICON_ALIASES)).sort(); };
  SP.iconAliases = function () { return assign({}, ICON_ALIASES); };

  /* ------------------------------------------------------------------
   * 3. 数字格式、负载阈值、状态口径
   * ------------------------------------------------------------------ */
  SP.fmt = {
    int: function (n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); },
    usd: function (n) { return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
    /** 大数缩写：1.62B / 2.3M / 708.3K */
    compact: function (n, d) {
      n = Number(n) || 0; d = d == null ? 1 : d;
      var a = Math.abs(n);
      if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
      if (a >= 1e6) return (n / 1e6).toFixed(d) + 'M';
      if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K';
      return String(Math.round(n));
    },
    pct: function (a, b, d) { if (!b) return '0%'; return ((a / b) * 100).toFixed(d || 0) + '%'; },
  };
  /** 负载阈值：<70 ok，70–89 warn，≥90 bad（DESIGN 3.4） */
  SP.level = function (p) { return p >= 90 ? 'bad' : p >= 70 ? 'warn' : 'ok'; };

  /* DESIGN 3.4 状态口径：[中文标签, 语义] */
  SP.STATUS = {
    account: { ready: ['可调度', 'ok'], paused: ['已暂停', 'neutral'], needs_auth: ['需重新授权', 'warn'], banned: ['已封禁', 'bad'], cooling: ['冷却中', 'accent'], archived: ['已归档', 'neutral'] },
    proxy: {
      ready: ['正常', 'ok'], active: ['正常', 'ok'], healthy: ['正常', 'ok'], normal: ['正常', 'ok'],
      error: ['异常', 'bad'], offline: ['异常', 'bad'], unhealthy: ['异常', 'bad'],
      disabled: ['已停用', 'neutral'], inactive: ['已停用', 'neutral'], paused: ['已停用', 'neutral'],
    },
    request: {
      success: ['成功', 'ok'], ok: ['成功', 'ok'], succeeded: ['成功', 'ok'],
      failed: ['失败', 'bad'], error: ['失败', 'bad'], fail: ['失败', 'bad'],
      timeout: ['超时', 'warn'], pending: ['处理中', 'accent'], running: ['处理中', 'accent'],
    },
    settle: { pending: ['待结算', 'warn'], settling: ['结算中', 'accent'], paid: ['已打款', 'ok'], void: ['已作废', 'neutral'] },
    vendor: { 'true': ['启用', 'ok'], 'false': ['停用', 'neutral'] },
    tier: { agent: ['总代理', 'outline'], manager: ['管理供应商', 'outline'], standard: ['子供应商', 'outline'] },
    role: { admin: ['平台管理员', 'none'], vendor: ['渠道供应商', 'none'], supplier: ['供应商', 'none'] },
    conn: { online: ['在线', 'ok'], offline: ['离线', 'bad'] },
  };
  SP.label = function (kind, raw) {
    var m = SP.STATUS[kind] && SP.STATUS[kind][String(raw)];
    return m ? m[0] : (raw == null || raw === '' ? '—' : '未知');
  };
  /** SP.tag('account', 'needs_auth') → <span class="sp-tag sp-tag--warn">需重新授权</span> */
  SP.tag = function (kind, raw, extra) {
    var m = SP.STATUS[kind] && SP.STATUS[kind][String(raw)];
    var label = SP.label(kind, raw), tone = m ? m[1] : 'neutral';
    if (tone === 'none') return esc(label);
    return '<span class="sp-tag sp-tag--' + tone + (extra ? ' ' + extra : '') + '">' + esc(label) + '</span>';
  };

  /* ------------------------------------------------------------------
   * 4. SVG 小图：走势线 / 刻度尺（颜色一律走 CSS 变量，切主题无需重绘）
   * ------------------------------------------------------------------ */
  SP.svg = {
    /**
     * 走势线：SP.svg.spark([..], { c: 'accent', fill: true, slots: 24, now: true, h: 30 })
     * slots：横轴总格数（例如今日 24 小时只到 16 点，就传 17 个值 + slots 24）
     */
    spark: function (values, o) {
      o = assign({ c: 'accent', fill: false, slots: values.length, now: true, w: 200, h: 30, cls: '' }, o);
      var w = o.w, h = o.h, n = values.length;
      var max = Math.max.apply(null, values.concat([1e-9]));
      var pts = values.map(function (v, i) { return [(i / Math.max(1, o.slots - 1)) * w, h - 3 - (v / max) * (h - 6)]; });
      var line = pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      var last = pts[n - 1] || [0, h];
      var s = '<svg class="sp-spark sp-c-' + o.c + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">';
      if (o.fill) s += '<polygon class="s-area" points="0,' + h + ' ' + line + ' ' + last[0].toFixed(1) + ',' + h + '"/>';
      s += '<polyline class="s-line" points="' + line + '"/>';
      if (o.now && o.slots > n) s += '<line class="s-now" x1="' + last[0].toFixed(1) + '" y1="0" x2="' + last[0].toFixed(1) + '" y2="' + h + '"/>';
      return s + '</svg>';
    },
    /**
     * 刻度尺（B 稿"在途并发 / 容量"）：
     * SP.svg.gauge({ cap: 600, segments: [{ v: 228, c: 'accent' }, { v: 152, c: 'accent-2' }, { v: 32, c: 'm3' }], step: 50, major: 100, warnAt: 0.9 })
     */
    gauge: function (o) {
      o = assign({ cap: 100, segments: [], step: 10, major: 20, warnAt: 0.9, w: 300, label: '' }, o);
      var x0 = 4, x1 = o.w - 4;
      var sc = function (v) { return x0 + (v / o.cap) * (x1 - x0); };
      var s = '<svg class="sp-gauge sp-metric__chart" viewBox="0 0 ' + o.w + ' 40" role="img" aria-label="' + esc(o.label || '刻度尺') + '">';
      s += '<rect class="g-track" x="' + x0 + '" y="6" width="' + (x1 - x0) + '" height="8" rx="1"/>';
      var acc = 0;
      o.segments.forEach(function (g) {
        var wd = Math.max(0, sc(g.v) - x0 - 1);
        s += '<rect class="g-seg sp-c-' + (g.c || 'accent') + '" x="' + sc(acc).toFixed(1) + '" y="6" width="' + wd.toFixed(1) + '" height="8"/>';
        acc += g.v;
      });
      for (var v = 0; v <= o.cap + 1e-9; v += o.step) {
        var x = sc(v), major = Math.abs(v % o.major) < 1e-9;
        s += '<line class="g-tick" x1="' + x.toFixed(1) + '" y1="17" x2="' + x.toFixed(1) + '" y2="' + (major ? 23 : 20) + '"/>';
        if (major) s += '<text class="g-label" x="' + x.toFixed(1) + '" y="37" text-anchor="' + (v === 0 ? 'start' : Math.abs(v - o.cap) < 1e-9 ? 'end' : 'middle') + '">' + v + '</text>';
      }
      if (o.warnAt) { var wx = sc(o.cap * o.warnAt).toFixed(1); s += '<line class="g-warn" x1="' + wx + '" y1="2" x2="' + wx + '" y2="16"/>'; }
      return s + '</svg>';
    },
  };

  /* ------------------------------------------------------------------
   * 5. 主题
   * ------------------------------------------------------------------ */
  SP.theme = {
    get: function () { return document.documentElement.classList.contains('dark') ? 'dark' : 'light'; },
    set: function (mode) {
      document.documentElement.classList.toggle('dark', mode === 'dark');
      if (isReady) { renderThemeButton(); }
      if (review.inited && review.state.theme !== mode) { review.state.theme = mode; syncReview(false); }
    },
    toggle: function () { SP.theme.set(SP.theme.get() === 'dark' ? 'light' : 'dark'); },
  };
  /* 尽早应用 hash 里的主题，避免闪白 */
  (function () {
    var seg = (location.hash || '').replace(/^#/, '').split('/');
    if (seg.indexOf('dark') >= 0) document.documentElement.classList.add('dark');
  })();

  /* ------------------------------------------------------------------
   * 6. 壳层：菜单、角色、连接状态、自动刷新、用户
   * ------------------------------------------------------------------ */
  /* 菜单（DESIGN 第 4 节；图标与 apps/admin/src/router/routes/modules/uploader.ts 一致） */
  SP.NAV = [
    { group: '监控', items: [
      { key: 'dashboard', title: '数据大屏', icon: 'bar-chart-3' },
      { key: 'usage', title: '供给用量', icon: 'activity' },
    ] },
    { group: '运营', items: [
      { key: 'uploader', title: '交付', icon: 'upload-cloud' },
      { key: 'accounts', title: '账号池', icon: 'users', badge: 'accounts' },
      { key: 'proxies', title: '代理管理', icon: 'globe' },
    ] },
    { group: '管理', items: [
      { key: 'vendors', title: '下级供应商', icon: 'network', roles: ['admin', 'agent', 'manager'] },
      { key: 'supplyhub', title: 'Supply Hub', icon: 'layers', roles: ['admin'], supplyhub: true, children: [
        { key: 'supplyhub-nevermore', title: '账号供应', icon: 'database' },
        { key: 'supplyhub-newapi', title: 'API Key 渠道', icon: 'key-round' },
      ] },
    ] },
    { group: '帮助', items: [
      { key: 'faq', title: '常见问题', icon: 'circle-help' },
    ] },
  ];

  /* 壳层角色预设（示例数据与 DESIGN 第 7 节一致） */
  SP.ROLES = {
    admin: { label: '平台管理员', name: 'majianwei', avatar: '马', account: 'majianwei', upstreamRole: '平台管理员',
      supplyhub: { account: 'ops@example.com', role: '管理员' } },
    agent: { label: '总代理', name: '北辰数据', avatar: '北', account: 'beichen', upstreamRole: '渠道供应商' },
    manager: { label: '管理供应商', name: '星河数据工作室', avatar: '星', account: 'xinghe', upstreamRole: '渠道供应商' },
    supplier: { label: '子供应商', name: '南风科技', avatar: '南', account: 'nanfeng', upstreamRole: '渠道供应商' },
  };

  /* 自动刷新（与 apps/admin/src/layouts/basic.vue 的 REFRESH_PRESETS 一致） */
  SP.REFRESH_PRESETS = [
    { label: '未开启', seconds: 0 },
    { label: '30 分钟', seconds: 1800 },
    { label: '1 小时', seconds: 3600 },
    { label: '2 小时', seconds: 7200 },
    { label: '4 小时', seconds: 14400 },
  ];

  SP.poolRoles = [
    { id: 'admin', label: '管理员' }, { id: 'vendor', label: '总代理', as: 'agent' },
    { id: 'supplier', label: '子供应商' }
  ];
  var SHELL_DEFAULT = {
    role: 'admin',          // admin | agent | manager | supplier
    conn: 'ok',             // 'ok' | 'partial'（Supply Hub 离线）| 'down' | { upstream: bool, supplyhub: bool }
    badge: { accounts: 11 },// 账号池徽标 = 需重新授权 4 + 已封禁 7；0 隐藏
    refresh: 1800,          // 自动刷新间隔（秒），0 = 未开启
    countdown: '28:14',     // 倒计时（设计稿里是静态值）
    supplyhub: true,        // 是否开启 Supply Hub（VITE_ENABLE_SUPPLYHUB）
    checkedAt: '16:42',     // 连接状态最近检测时间
    open: null,             // 'conn' | 'refresh' | 'user'：强制展开的顶栏浮层（用于截图）
    reconnecting: false,    // 连接浮层"全部重连"加载态
  };
  var shell = assign({}, SHELL_DEFAULT, { badge: assign({}, SHELL_DEFAULT.badge) });

  function navCtx() {
    var app = getApp();
    return { nav: app ? app.getAttribute('data-nav') || '' : '', crumb: app ? app.getAttribute('data-crumb') || '' : '' };
  }
  function findNav(key) {
    for (var g = 0; g < SP.NAV.length; g++) {
      var grp = SP.NAV[g];
      for (var i = 0; i < grp.items.length; i++) {
        var it = grp.items[i];
        if (it.key === key) return { group: grp.group, item: it };
        if (it.children) for (var c = 0; c < it.children.length; c++) if (it.children[c].key === key) return { group: grp.group, item: it.children[c], parent: it };
      }
    }
    return null;
  }
  function navVisible(it, st) {
    if (it.roles && it.roles.indexOf(st.role) < 0) return false;
    if (it.supplyhub && !st.supplyhub) return false;
    return true;
  }
  // 仅为相邻设计稿生成评审参数，业务查询保留在 ? 后。
  function reviewLink(key, role, state) {
    const r = role === 'agent' && key !== 'usage' && key !== 'vendors' ? 'vendor' : role;
    return hashOf({theme: SP.theme.get(), role: r, state: state || (key === 'uploader' ? 'paste' : 'default'), width: review.state.width});
  }
  function pageHref(key) {
    var p = location.pathname.replace(/\\/g, '/');
    var inSub = /\/(pages|preview)\/[^/]*$/.test(p);
    return (inSub ? '' : 'pages/') + key + '.html';
  }

  var LOGO = '<svg class="sp-side__logo" viewBox="0 0 64 64" aria-hidden="true">' +
    '<rect class="l-bg" width="64" height="64" rx="16"/>' +
    '<ellipse class="l-a" cx="32" cy="32" rx="22" ry="10" transform="rotate(-28 32 32)"/>' +
    '<ellipse class="l-b" cx="32" cy="32" rx="22" ry="10" transform="rotate(32 32 32)"/>' +
    '<circle class="l-core" cx="32" cy="32" r="7.5"/><circle class="l-hole" cx="32" cy="32" r="3"/>' +
    '<circle class="l-core" cx="49" cy="22" r="3"/><circle class="l-node-b" cx="15" cy="42" r="2.5"/></svg>';
  SP.LOGO = LOGO;

  /** 侧栏 HTML（st 缺省用当前壳层状态） */
  function renderSide(st) {
    st = assign({}, shell, navCtx(), st || {});
    var h = '<div class="sp-side__brand">' + LOGO + '<div><div class="sp-side__name">星枢</div><div class="sp-side__sub">号池运营台</div></div></div>';
    SP.NAV.forEach(function (grp) {
      var items = grp.items.filter(function (it) { return navVisible(it, st); });
      if (!items.length) return;
      h += '<div class="sp-nav-group">' + esc(grp.group) + '</div>';
      items.forEach(function (it) {
        if (it.children) {
          var activeChild = it.children.some(function (c) { return c.key === st.nav; });
          var open = activeChild || st.navOpen === it.key;
          h += '<button type="button" class="sp-nav-item' + (activeChild ? ' has-active-child' : '') + (open ? ' is-open' : '') + '" data-sp-nav-toggle="' + it.key + '" aria-expanded="' + open + '">' +
            SP.icon(it.icon) + '<span class="sp-nav-item__label">' + esc(it.title) + '</span>' + SP.icon('chevron-down', 'sp-nav-item__caret') + '</button>';
          h += '<div class="sp-nav-sub' + (open ? ' is-open' : '') + '" data-sp-nav-sub="' + it.key + '">';
          it.children.forEach(function (c) {
            var act = c.key === st.nav;
            h += '<a class="sp-nav-item sp-nav-item--sub' + (act ? ' is-active' : '') + '" href="' + pageHref(c.key) + reviewLink(c.key, st.role) + '"' + (act ? ' aria-current="page"' : '') + '>' +
              SP.icon(c.icon) + '<span class="sp-nav-item__label">' + esc(c.title) + '</span></a>';
          });
          h += '</div>';
        } else {
          var act2 = it.key === st.nav;
          var bc = it.badge ? (st.badge || {})[it.badge] : 0;
          h += '<a class="sp-nav-item' + (act2 ? ' is-active' : '') + '" href="' + pageHref(it.key) + reviewLink(it.key, st.role) + '"' + (act2 ? ' aria-current="page"' : '') + '>' +
            SP.icon(it.icon) + '<span class="sp-nav-item__label">' + esc(it.title) + '</span>' +
            (bc ? '<span class="sp-badge" title="需重新授权 + 已封禁">' + bc + '</span>' : '') + '</a>';
        }
      });
    });
    h += '<div class="sp-side__foot">sub-club 上游 · Antigravity</div>';
    return h;
  }

  function connList(st) {
    var role = SP.ROLES[st.role] || SP.ROLES.admin;
    var c = st.conn, up = true, sh = true;
    if (c === 'partial') sh = false;
    else if (c === 'down') { up = false; sh = false; }
    else if (c && typeof c === 'object') { up = c.upstream !== false; sh = c.supplyhub !== false; }
    var list = [{
      key: 'upstream', name: '上游网关', online: up, account: role.account, role: role.upstreamRole, lastLogin: '2026-12-18 09:12',
      error: '登录态已失效（401），请检查上游账号或重新登录',
    }];
    if (st.role === 'admin' && st.supplyhub) {
      list.push({
        key: 'supplyhub', name: 'Supply Hub', online: sh, account: role.supplyhub.account, role: role.supplyhub.role, lastLogin: '2026-12-18 09:13',
        error: '连接超时：Supply Hub 网关 10 秒无响应',
      });
    }
    return list;
  }
  /** 连接状态胶囊 + 浮层 HTML */
  function renderConn(st) {
    st = assign({}, shell, st || {});
    var list = connList(st);
    var on = list.filter(function (x) { return x.online; }).length, n = list.length;
    var tone = on === n ? '' : on === 0 ? ' sp-dot--bad' : ' sp-dot--warn';
    var text = on === n ? '连接正常' : on === 0 ? '全部离线' : '部分离线';
    var open = st.open === 'conn';
    var h = '<div class="sp-dropdown' + (open ? ' is-open is-pinned' : '') + '" data-sp-shell="conn">' +
      '<button type="button" class="sp-pill" data-sp-toggle aria-haspopup="dialog" aria-expanded="' + open + '"><span class="sp-dot' + tone + '"></span>' + text +
      '<span class="sp-pill__muted num">' + on + '/' + n + '</span>' + SP.icon('chevron-down', 'sp-pill__caret') + '</button>' +
      '<div class="sp-pop sp-conn" role="dialog" aria-label="连接状态">' +
      '<div class="sp-pop__head"><span class="sp-pop__title">连接状态</span><span class="sp-pop__meta">每 60 秒自动检测</span></div>';
    list.forEach(function (x) {
      h += '<div class="sp-conn__item"><div class="sp-conn__row"><span class="sp-dot sp-dot--sm' + (x.online ? '' : ' sp-dot--bad') + '"></span><span class="sp-conn__name">' + esc(x.name) + '</span>' +
        SP.tag('conn', x.online ? 'online' : 'offline') + '</div><dl class="sp-conn__kv">' +
        '<dt>登录账号</dt><dd class="mono">' + esc(x.account) + '</dd>' +
        '<dt>角色</dt><dd>' + esc(x.role) + '</dd>' +
        '<dt>最近登录</dt><dd class="num">' + esc(x.lastLogin) + '</dd>' +
        (x.online ? '' : '<dt>错误原因</dt><dd class="is-error">' + esc(x.error) + '</dd>') +
        '</dl></div>';
    });
    h += '<div class="sp-pop__foot"><span class="num">' + esc(st.checkedAt) + ' 已检测</span>' +
      '<button type="button" class="sp-btn sp-btn--sm' + (on === n ? '' : ' sp-btn--primary') + (st.reconnecting ? ' is-loading' : '') + '" data-sp-reconnect>' + SP.icon('refresh-cw') + (st.reconnecting ? '重连中…' : '全部重连') + '</button></div>';
    return h + '</div></div>';
  }
  function fmtRefresh(sec) {
    var p = SP.REFRESH_PRESETS.filter(function (x) { return x.seconds === sec; })[0];
    return p ? p.label : Math.round(sec / 60) + ' 分钟';
  }
  function renderRefresh(st) {
    st = assign({}, shell, st || {});
    var open = st.open === 'refresh';
    var h = '<div class="sp-dropdown' + (open ? ' is-open is-pinned' : '') + '" data-sp-shell="refresh">' +
      '<button type="button" class="sp-pill" data-sp-toggle aria-haspopup="menu" aria-expanded="' + open + '" title="选择自动刷新间隔">' + SP.icon('clock', 'sp-ic--clock') +
      (st.refresh > 0 ? '自动刷新 ' + fmtRefresh(st.refresh) + '<span class="sp-pill__muted num">' + esc(st.countdown) + '</span>' : '自动刷新<span class="sp-pill__muted">未开启</span>') +
      SP.icon('chevron-down', 'sp-pill__caret') + '</button>' +
      '<div class="sp-pop sp-menu" role="menu" style="min-width:184px"><div class="sp-menu__label">自动刷新间隔</div>';
    SP.REFRESH_PRESETS.forEach(function (p) {
      var on = p.seconds === st.refresh;
      h += '<button type="button" role="menuitemradio" aria-checked="' + on + '" class="sp-menu__item' + (on ? ' is-checked' : '') + '" data-sp-refresh="' + p.seconds + '"><span class="sp-menu__text">' + p.label + '</span>' + (on ? SP.icon('check', 'sp-menu__check') : '') + '</button>';
    });
    h += '<div class="sp-menu__sep"></div><button type="button" role="menuitem" class="sp-menu__item" data-sp-refresh-now>' + SP.icon('refresh-cw') + '<span class="sp-menu__text">立即刷新一次</span></button></div></div>';
    return h;
  }
  function renderThemeBtnHtml() {
    var dark = SP.theme.get() === 'dark';
    var t = dark ? '切换为浅色' : '切换为深色';
    return '<button type="button" class="sp-icon-btn sp-icon-btn--bordered" data-sp-theme-toggle title="' + t + '" aria-label="' + t + '">' + SP.icon(dark ? 'sun' : 'moon') + '</button>';
  }
  function renderThemeButton() { $$('[data-sp-theme-toggle]').forEach(function (b) { b.outerHTML = renderThemeBtnHtml(); }); }
  function renderUser(st) {
    st = assign({}, shell, st || {});
    var r = SP.ROLES[st.role] || SP.ROLES.admin;
    var open = st.open === 'user';
    return '<div class="sp-dropdown' + (open ? ' is-open is-pinned' : '') + '" data-sp-shell="user">' +
      '<button type="button" class="sp-user" data-sp-toggle aria-haspopup="menu" aria-expanded="' + open + '"><span class="sp-avatar">' + esc(r.avatar) + '</span><span><span class="sp-user__name">' + esc(r.name) + '</span><span class="sp-user__role">' + esc(r.label) + '</span></span></button>' +
      '<div class="sp-pop sp-menu" role="menu" style="min-width:232px;padding:0">' +
      '<div class="sp-user-card"><span class="sp-avatar sp-avatar--lg">' + esc(r.avatar) + '</span><div style="min-width:0"><div class="sp-user-card__name">' + esc(r.name) + '</div><div class="sp-user-card__meta">' + esc(r.label) + ' · <span class="mono">' + esc(r.account) + '</span></div></div></div>' +
      '<div style="padding:4px"><a role="menuitem" class="sp-menu__item" href="' + pageHref('profile') + reviewLink('profile', st.role) + '">' + SP.icon('user') + '<span class="sp-menu__text">个人中心</span></a>' +
      '<div class="sp-menu__sep"></div>' +
      '<button type="button" role="menuitem" class="sp-menu__item">' + SP.icon('log-out') + '<span class="sp-menu__text">退出登录</span></button></div></div></div>';
  }
  function crumbHtml(st) {
    var c = navCtx();
    if (c.crumb) {
      var parts = c.crumb.split('/').map(function (s) { return s.trim(); });
      var last = parts.pop();
      return '<span class="sp-crumb">' + parts.map(function (p) { return esc(p) + ' / '; }).join('') + '<b>' + esc(last) + '</b></span>';
    }
    var f = findNav(c.nav);
    if (!f) return '<span class="sp-crumb"><b>星枢</b></span>';
    return '<span class="sp-crumb">' + esc(f.group) + ' / ' + (f.parent ? esc(f.parent.title) + ' / ' : '') + '<b>' + esc(f.item.title) + '</b></span>';
  }
  /** 顶栏 HTML */
  function renderTopbar(st) {
    return crumbHtml(st) + '<div class="sp-topbar__right">' + renderConn(st) + renderRefresh(st) + renderThemeBtnHtml() + renderUser(st) + '</div>';
  }

  function renderShell() {
    var side = $('.sp-app > .sp-side'), top = $('.sp-app .sp-topbar');
    if (side) side.innerHTML = renderSide();
    if (top) top.innerHTML = renderTopbar();
  }

  SP.shell = {
    /** 合并壳层状态并重绘，例如 SP.shell.set({ conn: 'down', badge: { accounts: 0 } }) */
    set: function (patch) {
      patch = patch || {};
      if (patch.badge) patch = assign({}, patch, { badge: assign({}, shell.badge, patch.badge) });
      assign(shell, patch);
      if (isReady) renderShell();
    },
    get: function () { return assign({}, shell); },
    reset: function () { shell = assign({}, SHELL_DEFAULT, { badge: assign({}, SHELL_DEFAULT.badge) }); },
    /** 强制展开顶栏浮层：'conn' | 'refresh' | 'user'（截图用） */
    open: function (which) { SP.shell.set({ open: which }); },
    close: function () { SP.shell.set({ open: null }); },
    /** 纯函数：给组件页等处生成独立的壳层片段 */
    sideHtml: renderSide,
    topbarHtml: renderTopbar,
    connHtml: renderConn,
    refreshHtml: renderRefresh,
    userHtml: renderUser,
    connList: connList,
  };

  /* ------------------------------------------------------------------
   * 7. 浮层：下拉（.sp-dropdown）、抽屉 / 对话框（.sp-overlay）、tooltip、消息
   * ------------------------------------------------------------------ */
  function closeDropdowns(except, force) {
    $$('.sp-dropdown.is-open').forEach(function (d) {
      if (d === except) return;
      if (d.classList.contains('is-pinned') && !force) return;
      d.classList.remove('is-open', 'is-pinned');
      var t = d.querySelector('[data-sp-toggle]');
      if (t) t.setAttribute('aria-expanded', 'false');
      var k = d.getAttribute('data-sp-shell');
      if (k && shell.open === k) shell.open = null;
    });
  }
  /** SP.dropdown(elOrId, open?, { pin }) */
  SP.dropdown = function (el, open, opt) {
    if (typeof el === 'string') el = document.getElementById(el) || $(el);
    if (!el) return;
    if (!el.classList.contains('sp-dropdown')) el = el.closest('.sp-dropdown');
    var willOpen = open == null ? !el.classList.contains('is-open') : !!open;
    var pin = !!(opt && opt.pin);
    // 交互打开会收起其他所有下拉；以 pin 方式（截图定格）打开时保留其他已定格的下拉
    if (willOpen) closeDropdowns(el, !pin);
    el.classList.toggle('is-open', willOpen);
    el.classList.toggle('is-pinned', willOpen && pin);
    var t = el.querySelector('[data-sp-toggle]');
    if (t) t.setAttribute('aria-expanded', String(willOpen));
  };

  function openOverlays() { return $$('.sp-app .sp-overlay:not(.is-static)').filter(function (o) { return !o.hidden; }); }
  /** 打开抽屉 / 对话框：SP.open('drawer-account') */
  SP.open = function (id) {
    var el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) { if (window.console) console.warn('[SP] 找不到浮层 #' + id); return; }
    closeDropdowns(null, true);
    el.hidden = false;
    var app = getApp();
    if (app && !el.classList.contains('is-static')) { app.classList.add('has-overlay'); window.scrollTo(0, 0); }
  };
  /** 关闭：不传参数则关闭全部 */
  SP.close = function (id) {
    var list = id ? [typeof id === 'string' ? document.getElementById(id) : id] : openOverlays();
    list.forEach(function (el) { if (el) el.hidden = true; });
    var app = getApp();
    if (app && !openOverlays().length) app.classList.remove('has-overlay');
  };

  /** 消息提示：SP.toast('success' | 'warn' | 'error', '文案', { duration: 0 = 常驻 }) */
  SP.toast = function (type, text, opt) {
    var app = getApp(); if (!app) return;
    opt = assign({ duration: 2600 }, opt);
    var stack = $('.sp-toast-stack', app);
    if (!stack) { stack = document.createElement('div'); stack.className = 'sp-toast-stack'; stack.setAttribute('role', 'status'); app.appendChild(stack); }
    var ic = { success: 'circle-check', warn: 'triangle-alert', error: 'circle-x' }[type] || 'info';
    var t = document.createElement('div');
    t.className = 'sp-toast sp-toast--' + (type || 'success');
    t.innerHTML = SP.icon(ic) + '<span>' + esc(text) + '</span>';
    stack.appendChild(t);
    if (opt.duration > 0) setTimeout(function () { t.remove(); }, opt.duration);
    return t;
  };
  SP.clearToasts = function () { $$('.sp-toast-stack').forEach(function (s) { s.innerHTML = ''; }); };

  /** tooltip：SP.tip(el, '全文', { pin: true }) 固定显示；悬停 [data-sp-tip] 自动显示 */
  var hoverTip = null;
  SP.tip = function (el, text, opt) {
    var app = getApp(); if (!app || !el) return null;
    var t = document.createElement('div');
    t.className = 'sp-tooltip';
    t.textContent = text == null ? (el.getAttribute('data-sp-tip') || el.getAttribute('title') || el.textContent) : text;
    app.appendChild(t);
    var r = localRect(el);
    var left = Math.max(8, Math.min(r.left, app.offsetWidth - t.offsetWidth - 8));
    var top = r.top - t.offsetHeight - 8;
    if (top < 8) { top = r.top + r.height + 8; t.classList.add('is-below'); }
    t.style.left = left + 'px'; t.style.top = top + 'px';
    t.style.setProperty('--sp-tip-x', Math.max(8, Math.min(r.left - left + 12, t.offsetWidth - 18)) + 'px');
    if (opt && opt.pin) t.classList.add('is-pinned');
    return t;
  };
  SP.clearTips = function () { $$('.sp-app > .sp-tooltip').forEach(function (t) { t.remove(); }); };

  /* ------------------------------------------------------------------
   * 8. 评审工具条
   *    hash 格式：#<light|dark>/<角色 id>/<状态 id>[/<画布>]
   *    画布：1440（默认，省略）| 1280 | 1920 | fluid（自适应：撑满窗口，不缩放）
   *    例：#light/admin/default、#dark/agent/empty、#light/admin/default/1280、#light/admin/default/fluid
   *    解析宽松：段的顺序无所谓，按取值识别；缺省段用默认值。
   * ------------------------------------------------------------------ */
  var review = { inited: false, cfg: null, state: { theme: 'light', role: 'admin', state: 'default', width: 1440 } };
  var WIDTHS = [1440, 1280, 1920, 'fluid'];
  var WIDTH_LABEL = { 1440: '1440', 1280: '1280', 1920: '1920', fluid: '自适应' };

  function normList(list, fallback) {
    if (!list || !list.length) return fallback;
    return list.map(function (x) {
      if (typeof x === 'string') return { id: x, label: x };
      if (Array.isArray(x)) return { id: x[0], label: x[1] || x[0] };
      return x;
    });
  }
  function parseHash() {
    var cfg = review.cfg;
    var out = { theme: 'light', role: cfg.roles[0].id, state: cfg.states[0].id, width: 1440 };
    var seg = (location.hash || '').replace(/^#/, '').split('/').filter(Boolean).map(decodeURIComponent);
    seg.forEach(function (s) {
      if (s === 'light' || s === 'dark') out.theme = s;
      else if (/^\d{3,4}$/.test(s)) out.width = parseInt(s, 10);
      else if (s === 'fluid') out.width = 'fluid';
      else if (cfg.roles.some(function (r) { return r.id === s; })) out.role = s;
      else if (cfg.states.some(function (r) { return r.id === s; })) out.state = s;
    });
    return out;
  }
  function hashOf(st) { return '#' + [st.theme, st.role, st.state].join('/') + (st.width !== 1440 ? '/' + st.width : ''); }
  SP.hash = function () { return hashOf(review.state); };

  function rsegHtml(key, label, items, cur) {
    return '<span class="sp-review__group"><span class="sp-review__label">' + label + '</span><div class="sp-rseg" data-rv="' + key + '">' +
      items.map(function (it) { return '<button type="button" data-v="' + esc(it.id) + '" aria-pressed="' + (String(it.id) === String(cur)) + '">' + esc(it.label) + '</button>'; }).join('') +
      '</div></span>';
  }
  function renderReviewBar() {
    var bar = $('.sp-review');
    if (!bar) { bar = document.createElement('div'); bar.className = 'sp-review'; document.body.insertBefore(bar, document.body.firstChild.nextSibling); }
    bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '设计稿评审工具条');
    var c = review.cfg, s = review.state;
    var h = '<span class="sp-review__title">星枢 · ' + esc(c.title) + '</span>';
    h += rsegHtml('theme', '主题', [{ id: 'light', label: '浅色' }, { id: 'dark', label: '深色' }], s.theme);
    if (c.roles.length > 1) h += rsegHtml('role', '角色', c.roles, s.role);
    if (c.states.length > 1) h += rsegHtml('state', '状态', c.states, s.state);
    h += rsegHtml('width', '画布', WIDTHS.map(function (w) { return { id: w, label: WIDTH_LABEL[w] }; }), s.width);
    h += '<span class="sp-review__hint">D 切换深浅 · <code>' + esc(hashOf(s)) + '</code></span>';
    bar.innerHTML = h;
  }
  function ensureStage() {
    var app = getApp(); if (!app) return;
    var stage = app.closest('.sp-stage');
    if (!stage) {
      stage = document.createElement('div'); stage.className = 'sp-stage';
      app.parentNode.insertBefore(stage, app); stage.appendChild(app);
    }
    if (!stage.parentElement.classList.contains('sp-viewport')) {
      var vp = document.createElement('div'); vp.className = 'sp-viewport';
      stage.parentNode.insertBefore(vp, stage); vp.appendChild(stage);
    }
  }
  /** 把画布等比缩放到窗口宽度（与大屏对比稿相同的做法：CSS zoom） */
  function fit() {
    var stage = $('.sp-stage'), vp = $('.sp-viewport');
    if (!stage) return;
    var w = review.state.width || 1440;
    var cw = document.documentElement.clientWidth;
    var fluid = w === 'fluid';
    // 固定画布：窗口窄于画布时等比缩小，宽于画布时居中留白；自适应：画布 = 窗口宽，不缩放
    stage.style.setProperty('--sp-canvas-w', (fluid ? cw : w) + 'px');
    var scale = fluid ? 1 : Math.min(1, cw / w);
    stage.style.zoom = scale < 1 ? String(scale) : '';
    if (vp) vp.classList.toggle('is-scaled', scale < 1);
    var bar = $('.sp-review');
    var bh = bar ? bar.offsetHeight : 0;
    var screenH = Math.max(640, Math.round((window.innerHeight - bh) / scale));
    document.documentElement.style.setProperty('--sp-screen-h', screenH + 'px');
  }
  SP.fit = fit;

  // 两个月的日期选择器。数值是日期在 UTC 零点的序号，避免浏览器时区改变日历。
  SP.dateRange = function (panel, today, onApply) {
    const day = 86400000, icon = SP.icon;
    const iso = t => new Date(t).toISOString().slice(0, 10);
    const monthStart = t => Date.parse(iso(t).slice(0, 7) + '-01');
    const dropdown = panel.closest('.sp-dropdown');
    let draft, month;
    function renderCalendar() {
      const [from,to]=draft;
      const showMonth = offset=>{
        const t=new Date(month);
        const start=Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+offset,1);
        const count=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+offset+1,0)).getUTCDate();
        const title=iso(start).slice(0,7).replace('-',' 年 ')+' 月';
        const first=(new Date(start).getUTCDay()+6)%7;
        const nav=(step,arrow,label)=>`<button class="sp-icon-btn" data-month="${step}" aria-label="${label}" ${step>0&&month>=monthStart(today)?'disabled':''}>${icon(arrow)}</button>`;
        return `<div class="sp-calendar__month">
          <div class="sp-row sp-row--between">
            ${offset===-1?nav(-1,'chevron-left','上个月'):'<span></span>'}
            <b class="num">${title}</b>
            ${offset===0?nav(1,'chevron-right','下个月'):'<span></span>'}
          </div>
          <div class="sp-calendar__days num">${Array.from('一二三四五六日',x=>`<span>${x}</span>`).join('')}${'<span></span>'.repeat(first)}
            ${Array.from({length:count},(_,i)=>{
              const n=start+i*day;
              return `<button class="${n===from||n===to?'sp-calendar__end':n>from&&n<to?'sp-calendar__in':''}" data-day="${n}"
                aria-label="${iso(n)}" aria-pressed="${n===from||n===to}" ${n===today?'aria-current="date"':''} ${n>today?'disabled':''}>${i+1}</button>`;
            }).join('')}
          </div></div>`;
      };
      panel.innerHTML=`<div class="sp-pop__head"><span class="sp-pop__title">自定义时间区间</span><span class="sp-pop__meta">北京时间</span></div>
        <div class="sp-calendar__months">${showMonth(-1)}${showMonth(0)}</div>
        <div class="sp-pop__foot"><span class="num">${iso(from)}　至　${to==null?'请选择结束日期':iso(to)}</span>
          <div class="sp-row"><button class="sp-btn sp-btn--sm" data-range-cancel>取消</button>
            <button class="sp-btn sp-btn--sm sp-btn--primary" data-range-apply ${to==null?'disabled':''}>应用</button></div>
        </div>`;
    }

    panel.addEventListener('click', event => {
      event.stopPropagation();
      const btn = event.target.closest('button');
      if (!btn || btn.disabled) return;
      const data = btn.dataset;
      if (data.month) {
        const t = new Date(month);
        month = Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + Number(data.month), 1);
        renderCalendar();
        panel.querySelector('[data-month="'+data.month+'"]:enabled, [aria-current]')?.focus({preventScroll:true});
      } else if (data.day) {
        const t = Number(data.day);
        draft = draft.length === 2 ? [t] : [draft[0], t].sort((a,b) => a-b);
        renderCalendar();
        panel.querySelector('[data-day="'+t+'"]').focus({preventScroll:true});
      } else {
        SP.dropdown(dropdown, false);
        if ('rangeApply' in data && draft.length === 2) onApply(draft.slice());
        dropdown.querySelector('[data-period="custom"]')?.focus({preventScroll:true});
      }
    });
    return function open(range) {
      draft = range.slice();
      month = monthStart(draft[1]);
      renderCalendar();
      SP.dropdown(dropdown, true);
    };
  };

  SP.parseHead = function (counts, active, keys, hint) {
    const buttons = ['全部','有效','重复','无效'].map((label,i) => {
      const selected = keys[i] === active;
      return '<button type="button" class="' + (selected ? 'is-active' : '') +
        '" aria-pressed="' + selected + '" data-value="' + esc(keys[i]) + '">' +
        label + ' <span class="sp-seg__count">' + esc(counts[i]) + '</span></button>';
    });
    return '<div class="sp-parse__head"><h2 class="sp-parse__title">解析预览</h2>' +
      (hint ? '<span class="sp-panel__meta">' + esc(hint) + '</span>' : '') +
      '<div class="sp-seg sp-seg--sm" role="group" aria-label="解析结果筛选" data-seg="filter">' +
      buttons.join('') + '</div></div>';
  };

  SP.hubConnection = function (button, online) {
    button.innerHTML = '<span class="sp-dot' + (online ? '' : ' sp-dot--bad') + '"></span>' +
      (online ? '已连接 · ' + esc(SP.ROLES.admin.supplyhub.account) : 'Supply Hub 未连接');
    button.onclick = function () { SP.shell.open('conn'); };
  };

  function refreshLinks() {
    $$('.sp-app a[data-review-link]').forEach(function (a) {
      const key = a.pathname.split('/').pop().replace(/\.html$/, '');
      a.setAttribute('href', a.getAttribute('href').split('#')[0] + reviewLink(key, shell.role, a.dataset.reviewLink));
    });
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('a[data-review-link]')) refreshLinks();
  }, true);
  function applyVisibility() {
    var s = review.state;
    $$('[data-sp-show]').forEach(function (el) { el.hidden = el.getAttribute('data-sp-show').split(/\s+/).indexOf(s.state) < 0; });
    $$('[data-sp-hide]').forEach(function (el) { el.hidden = el.getAttribute('data-sp-hide').split(/\s+/).indexOf(s.state) >= 0; });
    $$('[data-sp-role]').forEach(function (el) { el.hidden = el.getAttribute('data-sp-role').split(/\s+/).indexOf(s.role) < 0; });
  }

  function syncReview(first) {
    var s = review.state, c = review.cfg;
    document.documentElement.classList.toggle('dark', s.theme === 'dark');
    document.documentElement.setAttribute('data-sp-state', s.state);
    document.documentElement.setAttribute('data-sp-role', s.role);
    var h = hashOf(s);
    if (location.hash !== h) history.replaceState(null, '', h);
    renderReviewBar();
    // 每次切换都从干净的状态开始：关浮层、收下拉、清消息、壳层回到默认
    SP.close(); closeDropdowns(null, true); SP.clearToasts(); SP.clearTips();
    var roleDef = c.roles.filter(function (r) { return r.id === s.role; })[0] || c.roles[0];
    var stateDef = c.states.filter(function (r) { return r.id === s.state; })[0] || c.states[0];
    var shellRole = roleDef.as || (SP.ROLES[roleDef.id] ? roleDef.id : 'admin');
    SP.shell.reset();
    shell.role = shellRole;
    applyVisibility();
    fit();
    if (typeof c.onChange === 'function') {
      try {
        c.onChange({ theme: s.theme, role: s.role, state: s.state, width: s.width, roleDef: roleDef, stateDef: stateDef, shellRole: shellRole, first: !!first });
      } catch (e) { if (window.console) console.error('[SP] onChange 出错', e); }
    }
    renderShell();
    // 主体内部的详情弹窗和任务列表可能在同步之后才创建。
    refreshLinks();
    fit();
  }

  /**
   * SP.review({
   *   title: '账号池',
   *   roles:  [{ id: 'admin', label: '管理员' }, { id: 'vendor', label: '供应商', as: 'agent' }],   // as = 壳层角色预设
   *   states: [{ id: 'default', label: '默认' }, { id: 'empty', label: '空' }],
   *   onChange: function (ctx) { ... ctx.theme / ctx.role / ctx.state / ctx.shellRole ... },
   * })
   */
  SP.review = function (cfg) {
    review.cfg = cfg || {};
    if (review.inited) { initReview(); }
  };
  function initReview() {
    var c = review.cfg || {};
    c.title = c.title || document.title.replace(/^星枢\s*[·|-]\s*/, '') || '设计稿';
    c.roles = normList(c.roles, [{ id: 'admin', label: '管理员' }]);
    c.states = normList(c.states, [{ id: 'default', label: '默认' }]);
    review.cfg = c;
    review.state = parseHash();
    review.inited = true;
    syncReview(true);
  }
  SP.setReview = function (patch) { assign(review.state, patch); syncReview(false); };
  SP.getReview = function () { return assign({}, review.state); };

  /* ------------------------------------------------------------------
   * 9. data 属性驱动的轻交互（事件委托）
   * ------------------------------------------------------------------ */
  function updateBatch(table) {
    if (!table) return;
    var boxes = $$('tbody input[data-sp-check]', table);
    var n = boxes.filter(function (b) { return b.checked; }).length;
    boxes.forEach(function (b) { var tr = b.closest('tr'); if (tr) tr.classList.toggle('is-selected', b.checked); });
    var all = $('thead input[data-sp-check-all]', table);
    if (all) { all.checked = n > 0 && n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; }
    if (table.id) {
      $$('[data-sp-batch="' + table.id + '"]').forEach(function (dock) {
        dock.hidden = n === 0;
        $$('[data-sp-batch-count]', dock).forEach(function (el) { el.textContent = n; });
      });
    }
  }
  SP.updateBatch = function (tableOrId) { updateBatch(typeof tableOrId === 'string' ? document.getElementById(tableOrId) : tableOrId); };
  /** 演示用：勾选表格前 n 行（或指定行号数组） */
  SP.check = function (tableId, rows) {
    var table = document.getElementById(tableId); if (!table) return;
    var boxes = $$('tbody input[data-sp-check]', table);
    boxes.forEach(function (b, i) { b.checked = Array.isArray(rows) ? rows.indexOf(i) >= 0 : i < rows; });
    updateBatch(table);
  };

  function isTyping(el) {
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!(t instanceof Element)) return;

      // 评审工具条
      var rb = t.closest('.sp-rseg button');
      if (rb) {
        var key = rb.parentElement.getAttribute('data-rv'), v = rb.getAttribute('data-v');
        if (key === 'width') v = v === 'fluid' ? 'fluid' : parseInt(v, 10);
        review.state[key] = v;
        syncReview(false);
        return;
      }
      // 主题切换按钮
      if (t.closest('[data-sp-theme-toggle]')) { SP.theme.toggle(); return; }

      // 下拉开关
      var tg = t.closest('[data-sp-toggle]');
      if (tg && !tg.disabled) {
        var dd = tg.closest('.sp-dropdown');
        if (dd) { SP.dropdown(dd); e.preventDefault(); return; }
      }
      // 下拉选择：.sp-dropdown[data-sp-select] 里点选项，回填触发器
      var mi = t.closest('.sp-menu__item');
      if (mi && !mi.disabled && !mi.classList.contains('is-disabled')) {
        var sel = mi.closest('.sp-dropdown[data-sp-select]');
        if (sel) {
          $$('.sp-menu__item', sel).forEach(function (x) {
            x.classList.remove('is-checked'); x.setAttribute('aria-checked', 'false');
            var ck = x.querySelector('.sp-menu__check'); if (ck) ck.remove();
          });
          mi.classList.add('is-checked'); mi.setAttribute('aria-checked', 'true');
          mi.insertAdjacentHTML('beforeend', SP.icon('check', 'sp-menu__check'));
          var val = sel.querySelector('.sp-select__value');
          if (val) { val.textContent = (mi.querySelector('.sp-menu__text') || mi).textContent; }
          var trig = sel.querySelector('.sp-select'); if (trig) trig.classList.remove('is-placeholder');
        }
        // 自动刷新选项
        if (mi.hasAttribute('data-sp-refresh')) { SP.shell.set({ refresh: parseInt(mi.getAttribute('data-sp-refresh'), 10), open: null }); }
        if (mi.hasAttribute('data-sp-refresh-now')) { SP.toast('success', '已刷新当前页面数据'); }
        if (!mi.hasAttribute('data-sp-keep')) { var d2 = mi.closest('.sp-dropdown'); if (d2) { d2.classList.remove('is-pinned'); SP.dropdown(d2, false); } }
      }
      // 全部重连（演示加载态）
      if (t.closest('[data-sp-reconnect]')) {
        SP.shell.set({ reconnecting: true, open: 'conn' });
        setTimeout(function () { SP.shell.set({ reconnecting: false, conn: 'ok', open: 'conn' }); SP.toast('success', '上游网关连接状态已刷新'); }, 900);
        return;
      }
      // 点外面关闭下拉
      if (!t.closest('.sp-dropdown')) closeDropdowns(null, false);

      // 侧栏 Supply Hub 展开
      var nt = t.closest('[data-sp-nav-toggle]');
      if (nt) {
        var key2 = nt.getAttribute('data-sp-nav-toggle');
        var sub = $('[data-sp-nav-sub="' + key2 + '"]');
        var willOpen = !nt.classList.contains('is-open');
        nt.classList.toggle('is-open', willOpen); nt.setAttribute('aria-expanded', String(willOpen));
        if (sub) sub.classList.toggle('is-open', willOpen);
        shell.navOpen = willOpen ? key2 : null;
        return;
      }

      // 浮层开关
      var op = t.closest('[data-sp-open]');
      if (op) { SP.open(op.getAttribute('data-sp-open')); e.preventDefault(); return; }
      var cl = t.closest('[data-sp-close]');
      if (cl) { var ov = cl.closest('.sp-overlay'); if (ov && !ov.classList.contains('is-static')) SP.close(ov); return; }
      if (t.classList.contains('sp-overlay') && !t.classList.contains('is-static') && !t.hasAttribute('data-sp-modal')) { SP.close(t); return; }

      // 页签 / 状态切换栏 / 分段选择：单选高亮；容器带 data-sp-tabs="组名" 时切换 [data-sp-pane="组名:值"]
      var tab = t.closest('.sp-tabs > .sp-tab, .sp-status-tabs > .sp-status-tab, .sp-seg > button');
      if (tab && !tab.disabled && !tab.classList.contains('is-disabled')) {
        var box = tab.parentElement;
        if (!box.hasAttribute('data-sp-static')) {
          $$(':scope > *', box).forEach(function (x) { x.classList.remove('is-active'); if (x.hasAttribute('aria-pressed')) x.setAttribute('aria-pressed', 'false'); if (x.getAttribute('role') === 'tab') x.setAttribute('aria-selected', 'false'); });
          tab.classList.add('is-active');
          if (tab.hasAttribute('aria-pressed')) tab.setAttribute('aria-pressed', 'true');
          if (tab.getAttribute('role') === 'tab') tab.setAttribute('aria-selected', 'true');
          var grp = box.getAttribute('data-sp-tabs');
          if (grp) {
            var v2 = tab.getAttribute('data-tab');
            $$('[data-sp-pane^="' + grp + ':"]').forEach(function (p) { p.hidden = p.getAttribute('data-sp-pane') !== grp + ':' + v2; });
          }
          box.dispatchEvent(new CustomEvent('sp:change', { bubbles: true, detail: { value: tab.getAttribute('data-tab') || tab.getAttribute('data-value') || tab.textContent.trim() } }));
        }
      }

      // 表头排序：none → 升序 → 降序
      var so = t.closest('.sp-th-sort');
      if (so) {
        var th = so.closest('th');
        var cur = th.getAttribute('aria-sort');
        var next = cur === 'ascending' ? 'descending' : cur === 'descending' ? 'none' : 'ascending';
        $$('th[aria-sort]', th.parentElement).forEach(function (x) { if (x !== th) { x.setAttribute('aria-sort', 'none'); var i0 = x.querySelector('.sp-th-sort use'); if (i0) i0.setAttribute('href', '#i-chevrons-up-down'); } });
        th.setAttribute('aria-sort', next);
        var u = so.querySelector('use');
        if (u) u.setAttribute('href', next === 'ascending' ? '#i-arrow-up' : next === 'descending' ? '#i-arrow-down' : '#i-chevrons-up-down');
      }

      // 批量操作条：取消选择
      var bc = t.closest('[data-sp-batch-clear]');
      if (bc) {
        var dock = bc.closest('[data-sp-batch]');
        var tbl = dock && document.getElementById(dock.getAttribute('data-sp-batch'));
        if (tbl) { $$('input[data-sp-check], input[data-sp-check-all]', tbl).forEach(function (b) { b.checked = false; b.indeterminate = false; }); updateBatch(tbl); }
      }

      // 复制字段
      var cp = t.closest('[data-sp-copy]');
      if (cp) {
        var wrap = cp.closest('.sp-copy');
        var text = cp.getAttribute('data-sp-copy') || (wrap && (wrap.querySelector('.sp-copy__value') || wrap).textContent.trim()) || '';
        try { if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {}); } catch (err) { /* 预览环境可能无剪贴板权限 */ }
        if (!cp.hasAttribute('data-label')) cp.setAttribute('data-label', cp.innerHTML);
        cp.innerHTML = SP.icon('check') + '已复制';
        if (wrap) wrap.classList.add('is-copied');
        clearTimeout(cp._spTimer);
        cp._spTimer = setTimeout(function () { cp.innerHTML = cp.getAttribute('data-label'); if (wrap) wrap.classList.remove('is-copied'); }, 1600);
      }

      // 演示：加载态按钮
      var ld = t.closest('[data-sp-demo-loading]');
      if (ld) { ld.classList.add('is-loading'); setTimeout(function () { ld.classList.remove('is-loading'); }, 1500); }
      // 演示：点击弹消息
      var ts = t.closest('[data-sp-toast]');
      if (ts) SP.toast(ts.getAttribute('data-sp-toast'), ts.getAttribute('data-text') || '操作成功');
    });

    // 表格勾选
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!(t instanceof Element)) return;
      if (t.matches('input[data-sp-check-all]')) {
        var table = t.closest('table');
        $$('tbody input[data-sp-check]', table).forEach(function (b) { if (!b.disabled) b.checked = t.checked; });
        updateBatch(table);
      } else if (t.matches('input[data-sp-check]')) {
        updateBatch(t.closest('table'));
      }
    });

    // 数字输入 +/-
    document.addEventListener('click', function (e) {
      var b = e.target instanceof Element && e.target.closest('.sp-number > button');
      if (!b) return;
      var inp = b.parentElement.querySelector('input');
      if (!inp || inp.disabled) return;
      var step = parseFloat(inp.step) || 1, v = parseFloat(inp.value) || 0;
      var nv = b === b.parentElement.firstElementChild ? v - step : v + step;
      if (inp.min !== '' && nv < parseFloat(inp.min)) nv = parseFloat(inp.min);
      if (inp.max !== '' && nv > parseFloat(inp.max)) nv = parseFloat(inp.max);
      inp.value = nv;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // 粘贴区拖入
    var dragDepth = new WeakMap();
    document.addEventListener('dragenter', function (e) {
      var p = e.target instanceof Element && e.target.closest('.sp-paste'); if (!p || p.classList.contains('is-disabled')) return;
      e.preventDefault(); dragDepth.set(p, (dragDepth.get(p) || 0) + 1); p.classList.add('is-dragover');
    });
    document.addEventListener('dragover', function (e) { if (e.target instanceof Element && e.target.closest('.sp-paste')) e.preventDefault(); });
    document.addEventListener('dragleave', function (e) {
      var p = e.target instanceof Element && e.target.closest('.sp-paste'); if (!p) return;
      var d = (dragDepth.get(p) || 1) - 1; dragDepth.set(p, d); if (d <= 0) p.classList.remove('is-dragover');
    });
    document.addEventListener('drop', function (e) {
      var p = e.target instanceof Element && e.target.closest('.sp-paste'); if (!p) return;
      e.preventDefault(); dragDepth.set(p, 0); p.classList.remove('is-dragover');
      var ta = p.querySelector('textarea'); if (!ta || !e.dataTransfer) return;
      Array.prototype.forEach.call(e.dataTransfer.files || [], function (f) {
        var rd = new FileReader();
        rd.onload = function () { ta.value = (ta.value ? ta.value.replace(/\s*$/, '\n') : '') + String(rd.result || ''); ta.dispatchEvent(new Event('input', { bubbles: true })); };
        rd.readAsText(f);
      });
    });

    // 悬停 tooltip：[data-sp-tip]
    document.addEventListener('mouseover', function (e) {
      var el = e.target instanceof Element && e.target.closest('[data-sp-tip]');
      if (!el || (hoverTip && hoverTip._for === el)) return;
      if (hoverTip) hoverTip.remove();
      hoverTip = SP.tip(el); if (hoverTip) hoverTip._for = el;
    });
    document.addEventListener('mouseout', function (e) {
      var el = e.target instanceof Element && e.target.closest('[data-sp-tip]');
      if (el && hoverTip && hoverTip._for === el && !(e.relatedTarget instanceof Element && el.contains(e.relatedTarget))) { hoverTip.remove(); hoverTip = null; }
    });

    // 键盘：Esc 关闭；D 切换深浅
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if ($('.sp-dropdown.is-open')) closeDropdowns(null, true);
        else SP.close();
        return;
      }
      if ((e.key === 'd' || e.key === 'D') && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(document.activeElement)) {
        SP.theme.toggle();
      }
    });

    window.addEventListener('resize', fit);
    window.addEventListener('hashchange', function () {
      if (!review.inited) return;
      var next = parseHash(), s = review.state;
      if (next.theme !== s.theme || next.role !== s.role || next.state !== s.state || next.width !== s.width) { review.state = next; syncReview(false); }
    });
  }

  /* ------------------------------------------------------------------
   * 10. 启动
   * ------------------------------------------------------------------ */
  function boot() {
    injectSprite();
    ensureStage();
    bindEvents();
    isReady = true;
    initReview();
    readyQueue.splice(0).forEach(function (fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } });
    // 字体加载后再适配一次（滚动条 / 换行可能改变高度）
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
