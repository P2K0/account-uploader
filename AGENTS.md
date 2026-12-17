# AGENTS.md — account-uploader 项目开发与协作规范

始终使用中文回复。

## 1. 项目概览与目录结构

本项目为 **星枢（账号上号与 Supply Hub 中台）**（pnpm Monorepo）：

- **组织命名空间（Scope）**：`@uploader`（核心业务包统一为 `@uploader/admin`、`@uploader/server`）。
- **作者署名（Author）**：`majianwei`。
- `apps/admin`：管理后台前端（Vue 3 + TypeScript + Element Plus + Vben Admin）
- `apps/server`：NestJS 后端 API 网关（sub-club 协议登录保活、全平台自助上号、下级供应商、Supply Hub 账号供应与 NewAPI 渠道、隧道 Basic Auth 与防 CSRF 来源校验）
- `test/`：单元测试与安全接入集成测试（`node --test ./test/*.test.js ./test/*.test.mjs`）

## 2. Git 自动提交与规范（强制）

- **按关注点拆分提交**：前端、后端、构建配置、文档等不同关注点应拆分为独立、粒度清晰的提交。
- **提交信息严格遵循 Commitlint 中文规范**（对齐 `internal/lint-configs/commitlint-config/index.mjs`）：`<type>(<scope>): <简洁中文说明>`
  - Header 总长度不超过 `108` 字符，`type` 与 `subject` 不可为空，描述统一使用简洁中文。
  - 常用 `type`：`feat`、`fix`、`style`、`refactor`、`perf`、`test`、`build`、`chore`、`docs`、`ci`、`revert`。
  - 常用 `scope`：`admin`、`server`、`repo`、`auth`、`uploader`、`dashboard`、`accounts`、`vendors`、`supplyhub`、`e2e`。
- **提交作者与安全边界**：
  - 提交前禁止将 `.env`、`state/` 运行数据、`.session-cookie.json`、`.supplyhub-token.json`、日志或真实账号凭据纳入提交。

## 3. 验证门禁（提交前必跑）

根据改动范围执行对应验证，无证据不得宣称完成：

- 前端改动：`pnpm exec eslint apps/admin/src && pnpm --filter @uploader/admin typecheck && pnpm run build:admin`
- 后端改动：`pnpm --filter @uploader/server typecheck && pnpm run build:server && pnpm test`
- 本地开发调试：`pnpm run dev`（同时启动 `dev:admin` 与 `dev:server` 热更新预览）。

## 4. 核心工程约束

- **敏感信息脱敏**：所有日志、报错与审计输出必须经过 `redactSensitiveText` / `formatSafeText` 脱敏，禁止泄露密码、Token、Cookie 或代理凭据。
- **防 CSRF 与穿透保护**：开发模式与穿透模式下，所有 `/api` 请求必须附带 `X-Account-Uploader-Request: 1` 请求头；穿透模式强制校验 `UPLOADER_TUNNEL_PASSWORD`（32 位以上 base64url）。
- **前端展示与交互规范**：
  - 所有用户可见的状态、角色必须展示中文标签，禁止把 `ready`、`paused`、`needs_auth`、`banned`、`agent`、`manager`、`standard` 等原始英文枚举直接暴露在界面上。
  - KeepAlive 缓存的列表/表单页必须实现 `onActivated`，确保切回页面时自动刷新最新数据。
  - 表格中的长文本与错误信息列必须开启 `show-overflow-tooltip` 与单行截断。
