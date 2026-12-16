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

## 本机开发

运行 `npm run dev` 后打开 `http://127.0.0.1:3001/`。开发实例只监听本机回环地址，浏览器访问无需网站登录。脚本直接调用开发 API 时需发送 `X-Account-Uploader-Request: 1` 请求头。可用 `.env` 中的 `DEV_PORT` 调整开发端口。运行 `npm test` 可验证开发免登录和穿透入口的认证行为。

## Windows 内网穿透

使用本机已有的 `cloudflared.exe` 建立 Cloudflare Quick Tunnel。项目监听 `127.0.0.1`，公网入口通过 HTTPS，浏览器使用用户名 `uploader` 和 `.env` 中的 `UPLOADER_TUNNEL_PASSWORD` 登录。此前在本机单独启动的实例需要先退出，给穿透实例腾出 `3000` 端口。

1. 在项目目录运行 `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`，将生成值写入 `.env` 的 `UPLOADER_TUNNEL_PASSWORD`。
2. 用 PowerShell 运行 `./Start-AccountUploaderTunnel.ps1 -CloudflaredPath 'C:\path\to\cloudflared.exe'`。若 `cloudflared.exe` 已在 `PATH`，可省略路径参数。
3. 从 `tunnel.stderr.log` 查看本次的 `https://...trycloudflare.com` 地址。Quick Tunnel 每次重建都会获得新网址。

如果已注册本机的 `Account Uploader - Cloudflare Tunnel` 计划任务，可在任务计划程序中启动。运行 `./Start-AccountUploaderTunnel.ps1 -Stop` 会关闭上号器和隧道。使用程序直接调用受保护的 `/api` 时，还需发送 `X-Account-Uploader-Request: 1` 请求头。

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
