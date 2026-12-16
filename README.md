# Account Uploader（账号上号器 & 数据大屏）

面向渠道/客户的轻量化自助上号器与数据监控面板，通过 HTTP + Cookie 协议自动对接上游 `sub-club` 工作台。

## 核心功能

- **协议登录与长连接保活**
  - 自动通过 `POST /api/admin-login` 登录并持久化 Session Cookie（`.session-cookie.json`）。
  - 内置并发登录锁、遇到 `401` 自动重登并透明重试请求、支持定时探活保活。
  - 根据 `GET /api/me` 自动识别 `vendor` / `admin` 角色并切换对应接口前缀。
- **全平台 & 全方式上号器**
  - **Codex**：`auth_json` / `refresh_token` / `mobile_refresh_token` / `manual_token` 单条与批量导入、OAuth 网页授权、Device Code 设备码自动轮询。
  - **Antigravity**：`refresh_token` 单条与批量导入、OAuth 网页授权。
  - **Claude**：容器 OAuth 授权（Bridge）、容器导入 RT（Bridge）、Direct Token（`setup_token` / `session_key` / `refresh_token`）单条与批量导入。
- **数据大屏 & 账号列表**
  - 账号总览 KPI、实时 RPM/TPM/并发负载、周期请求与 Token 统计、收益与结算汇总、分组/账号池概览（支持 30s 自动刷新）。
  - 账号列表多维筛选（关键词/平台/状态/分组）、分页、实时用量进度条，支持单账号启停、刷新认证、测配额与归档删除。
- **Supply Hub 独立分页（`apihub.nicoai.store`）**
  - Bearer JWT 自动登录与持久化（`.supplyhub-token.json`）、并发登录锁、401 自动重试与保活。
  - **账号供应（`Account / nevermore`）**：容量大屏与账号列表、批量导入任务（预检/提交/任务列表/逐行明细/停止）、自助登录 OAuth、内置 Google RT 提取器、手动交付单。
  - **API KEY 渠道（`newapi`）**：聚合站点大屏与测速、渠道列表（探测/启停）、同步任务与重试、新增 API Key 资源与已提交资源列表。
- **下级供应商管理**
  - 对接上游 `/api/vendor/vendors`（管理供应商/总代理）与 `/api/admin/vendors`（平台管理员），自动融合周期用量与名下账号统计。
  - 支持下级供应商的新增、编辑（名称、重置密码、层级、授权分组、启停状态）、快速启用/停用、删除，以及按关键词/团队/平台/时间窗口查询与分页。

## 快速启动

1. 安装依赖（Node.js 20+）：
   ```powershell
   npm install
   # 若 PowerShell 禁用脚本，可使用 npm.cmd install
   ```
2. 复制环境变量模板并填入你的上游账号密码：
   ```powershell
   Copy-Item .env.example .env
   ```
   编辑 `.env`：
   ```env
   PORT=3000
   UPSTREAM_BASE_URL=https://d1ogpuv0mrjjvp.cloudfront.net
   UPSTREAM_USERNAME=你的登录名
   UPSTREAM_PASSWORD=你的密码
   ```
3. 启动服务：
   ```powershell
   npm start
   # 或 node src/server.js
   ```
4. 浏览器打开 `http://localhost:3000` 即可使用。

## 目录结构

```text
.
├── src/
│   ├── server.js          # Express 服务端与 API 路由
│   └── upstreamClient.js  # 上游 HTTP+Cookie 协议客户端与会话保活
├── public/
│   ├── index.html         # 单页应用入口（上号器 + 数据大屏）
│   ├── app.js             # 前端交互逻辑
│   └── style.css          # 界面样式
├── .env.example           # 环境变量示例（不含敏感信息）
└── package.json
```
