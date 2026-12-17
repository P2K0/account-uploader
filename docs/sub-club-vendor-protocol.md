# sub-club 上游供应商接口协议文档（全量读写协议 · CDP 实测与脚本提取）

> 本文档通过 Chrome DevTools 协议实测抓包 + 前端客户端定义全量提取并脱敏整理，覆盖 **读取、筛选、导出及全部写操作（创建/编辑/启停/归档/批量操作/代理检测导入/授权流）**，用于对齐 `account-uploader`（星枢中台）后端网关与上游接口。  
> **安全约束**：禁止在文档、日志或前端界面中暴露真实账号凭据、Cookie、Session ID 或代理账密；上游 `#vendorSecurity`（`/api/vendor/sessions`、`/api/vendor/password`）仅作协议留存，**严禁对聚合平台下游开放**。

---

## 一、当前抓包身份信息（管理供应商）

通过 `GET /api/me` 实测返回身份：

- `role`: `"vendor"`
- `vendor.level`: `"manager"`（管理供应商）
- `vendor.groups`: `["反重力蒸馏"]`
- `vendor.settlement_rate`: `"0"`

> 待补充：后续切换为普通供应商 / 子供应商（`level: "standard"`）或总代理（`level: "agent"`）后，将在本文档「八、不同供应商角色权限与接口差异对比」中补充差异对照。

---

## 二、核心协议总览

> 注：前端调用以 `/vendor/...` 传入通用 `apiFetch`（实际请求路径统一带 `/api` 前缀，即 `/api/vendor/...`）。

### A. 身份与基础配置
| Method | Path | 说明 | Body / Query |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/me` | 当前登录用户、供应商层级与系统开关 | — |
| `GET` | `/api/vendor/options` | 可用分组、模型与按平台分组映射 | — |
| `GET` | `/api/vendor/policy-templates` | 可用策略模板列表 | — |

### B. 供给账号与号池大盘（读 + 写）
| Method | Path | 说明 | Body / Query |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/vendor/account-summary` | 账号各状态计数汇总 | `?provider=` |
| `GET` | `/api/vendor/pool-overview` | 授权分组号池大盘与 `top_models` | `?window=1h\|6h\|today\|yesterday` 或 `?date=YYYY-MM-DD` |
| `GET` | `/api/vendor/accounts` | 分页查询活跃供给账号 | `?page=&limit=&q=&provider=&status=&group=&account_type=&include_runtime=1` |
| `GET` | `/api/vendor/accounts/:id` | 获取单账号详情 | — |
| `GET` | `/api/vendor/account-runtime-status` | 按 ID 批量获取实时配额与模型桶 | `?ids=acct_1,acct_2` |
| `GET` | `/api/vendor/account-revenue` | 获取各账号今日/累计收益 | `?provider=&account_type=&group=` |
| `GET` | `/api/vendor/archived-accounts` | 分页查询已归档账号及历史计费汇总 | `?page=&limit=` |
| `GET` | `/api/vendor/archived-accounts/:id` | 已归档账号详情与近期流水 | `?recent_page=1&recent_limit=25` |
| `POST` | `/api/vendor/accounts` | 创建账号（底层保存） | JSON 配置体 |
| `PUT` | `/api/vendor/accounts/:id` | 更新账号配置 | JSON 配置体（含 `revision`） |
| `PATCH` | `/api/vendor/accounts/:id` | 修改账号调度状态（暂停/恢复） | `{ "revision": number, "status": "ready" \| "paused" }` |
| `DELETE` | `/api/vendor/accounts/:id` | 删除账号 | `{ "revision": number }` |
| `POST` | `/api/vendor/accounts/bulk-archive` | 批量归档账号 | `{ "items": [{ "id": string, "revision": number }] }` |
| `PUT` | `/api/vendor/accounts/:id/proxy` | 更换/绑定账号代理 | `{ "revision": number, "proxy_id": string, "proxy_revision": number }` |
| `POST` | `/api/vendor/accounts/:id/probe-quota` | 探测账号实时配额 | — |
| `POST` | `/api/vendor/accounts/:id/auth/refresh` | 刷新账号 OAuth 授权 | `{ "revision": number }` |
| `POST` | `/api/vendor/accounts/:id/auth/import` | 导入账号授权凭据 | `{ "revision", "kind", "token", "account_uuid", "resume_policy", "client_id" }` |
| `PUT` | `/api/vendor/accounts/:id/credential` | 轮换账号凭据 | `{ "revision": number, "token": string }` |

### C. 上号与重登录授权流（Antigravity / OAuth / 设备流 / 容器流）
| Method | Path | 说明 | Body |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/vendor/accounts/onboard` | 直连单条/批量上号 | 上号参数体（含 `provider`, `refresh_token`, `groups`, `proxy_id` 等） |
| `POST` | `/api/vendor/accounts/onboard/oauth/begin` | 发起 OAuth 上号授权 | 上号基础配置 |
| `POST` | `/api/vendor/accounts/onboard/oauth/:flowId/complete` | 提交回调完成 OAuth 上号 | `{ "code" / "callback_url", ... }` |
| `DELETE` | `/api/vendor/accounts/onboard/oauth/:flowId` | 取消 OAuth 上号（不留空壳） | — |
| `POST` | `/api/vendor/accounts/onboard/device/begin` | 发起设备码上号授权 | 上号基础配置 |
| `POST` | `/api/vendor/accounts/onboard/device/:flowId/poll` | 轮询设备码上号结果 | `{ ... }` |
| `DELETE` | `/api/vendor/accounts/onboard/device/:flowId` | 取消设备码上号 | — |
| `POST` | `/api/vendor/accounts/:id/login` | 已有账号发起 OAuth 重登录 | `{ "revision": number, "resume_policy": boolean }` |
| `GET` | `/api/vendor/accounts/:id/login/:flowId` | 查询重登录状态 | — |
| `POST` | `/api/vendor/accounts/:id/login/:flowId` | 提交回调完成重登录 | `{ "code": string }` |
| `DELETE` | `/api/vendor/accounts/:id/login/:flowId` | 取消重登录 | — |
| `POST` | `/api/vendor/accounts/:id/device-login` | 已有账号发起设备流重登录 | `{ "revision": number }` |
| `POST` | `/api/vendor/accounts/:id/device-login/:flowId/poll` | 轮询设备流重登录 | — |
| `DELETE` | `/api/vendor/accounts/:id/device-login/:flowId` | 取消设备流重登录 | — |
| `POST` | `/api/vendor/accounts/:id/container-login/begin` | 容器登录发起（非 MVP） | — |
| `POST` | `/api/vendor/accounts/:id/container-login/submit` | 容器登录提交（非 MVP） | `{ "flow_id", "code", "activate" }` |
| `POST` | `/api/vendor/accounts/:id/container-login/import-rt` | 容器导入 RT（非 MVP） | `{ "refresh_token", "activate", "scopes"? }` |
| `DELETE` | `/api/vendor/accounts/:id/container-login/:flowId` | 取消容器登录（非 MVP） | — |
| `GET` | `/api/vendor/accounts/:id/container-auth-state` | 容器认证状态（非 MVP） | — |

### D. 代理管理（读 + 写）
| Method | Path | 说明 | Body / Query |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/vendor/proxies` | 简单代理列表 | `?protocol=` |
| `GET` | `/api/vendor/proxies/search` | 分页搜索代理池 | `?q=&protocol=&status=&grade=&sort=created_at&order=desc&page=1&limit=25` |
| `POST` | `/api/vendor/proxies/inspect` | 预检代理文本连通性与评分 | `{ "text": string, "default_protocol": "socks5", "saved_proxies"?: Array }` |
| `POST` | `/api/vendor/proxies/import` | 批量导入代理 | `{ "text": string, "commit": boolean, "force"?: boolean }` |
| `POST` | `/api/vendor/proxies` | 新增单条代理 | 代理配置体 |
| `PUT` | `/api/vendor/proxies/:id` | 编辑单条代理 | 代理配置体 |
| `DELETE` | `/api/vendor/proxies/:id` | 删除单条代理 | `{ "revision": number }` |
| `POST` | `/api/vendor/proxies/:id/check` | 单条代理质量检查 | `{ "revision": number, "quality": boolean }` |
| `POST` | `/api/vendor/proxies/export` | 导出选中代理 | `{ "items": [{ "id", "revision" }] }` |
| `POST` | `/api/vendor/proxies/batch-delete` | 批量删除代理 | `{ "items": [{ "id", "revision" }] }` |
| `POST` | `/api/vendor/proxies/batch-assign` | 批量给账号分配代理 | `{ "items": [{ "id", "revision" }], "proxy_id": string, "proxy_revision": number }` |
| `GET` | `/api/vendor/proxies/:id/accounts` | 查看代理绑定的账号 | `?page=1&q=` |
| `GET` | `/api/vendor/proxies/:id/events` | 查看代理检查事件日志 | `?page=1&limit=25` |

### E. 供给用量与结算
| Method | Path | 说明 | Query |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/vendor/metrics` | 周期请求、成功/失败、Token 构成与 10 分钟级 `buckets` | `?window=1h\|6h\|today\|yesterday\|7d\|30d&provider=` |
| `GET` | `/api/vendor/cost-metrics` | 周期估算/计费金额与缓存写统计 | `?window=...&provider=` |
| `GET` | `/api/vendor/requests` | 分页请求级用量流水明细 | `?window=...&provider=&vendor_id=&page=1&limit=25` |
| `GET` | `/api/vendor/billing-summary` | 当前供应商结算比例、未结算/结算中/已打款汇总 | — |
| `GET` | `/api/vendor/settlements` | 分页获取结算打款记录 | `?page=1&limit=25` |

### F. 供应商管理（读 + 写 + 导出）
| Method | Path | 说明 | Body / Query |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/vendor/vendors` | 分页获取下级供应商列表 | `?page=1&limit=25&q=` |
| `GET` | `/api/vendor/vendors/usage-summary` | 团队及下级用量汇总（含 `totals` / `self_direct` / `subtree` / `direct`） | `?window=...&provider=&team_id=` |
| `GET` | `/api/vendor/vendors/export-summary` | 服务端导出汇总 CSV（`vendor-summary.csv`） | 同 `usage-summary` |
| `GET` | `/api/vendor/vendors/export-account-daily` | 服务端导出账号日明细 CSV（`vendor-account-daily.csv`） | 同 `usage-summary` |
| `POST` | `/api/vendor/vendors` | 新增下级供应商 | `{ username, name, password, level, parent_id, groups, settlement_rate, enabled, revision }` |
| `PUT` | `/api/vendor/vendors/:id` | 编辑下级供应商 | 同上（`password` 留空不修改） |
| `DELETE` | `/api/vendor/vendors/:id` | 删除下级供应商 | `{ "revision": number }` |

### G. 登录与安全（仅作协议留存，严禁对下游开放）
| Method | Path | 说明 | Body / Query |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/vendor/sessions` | 获取活跃登录会话列表 | `?page=1&limit=25` |
| `DELETE` | `/api/vendor/sessions/:id` | 撤销指定登录会话 | — |
| `PUT` | `/api/vendor/password` | 修改当前上游账号密码（会撤销所有会话） | `{ "previous": string, "password": string }` |

---

## 三、核心响应 Schema 实测记录

### 1. `/api/vendor/account-summary`
```json
{
  "total": "number",
  "ready": "number",
  "paused": "number",
  "needs_auth": "number",
  "cooldown": "number",
  "archived": "number",
  "banned": "number",
  "alerts": "number"
}
```

### 2. `/api/vendor/pool-overview`
- `groups[]`: `{ group, provider, requests, succeeded, total_tokens, estimated_amount, currency, rpm, tpm, in_flight, total_concurrency, total_accounts, ready_accounts, cooling_accounts, top_models: [{ model, requests, total_tokens, estimated_amount }] }`

### 3. `/api/vendor/metrics` & `/api/vendor/cost-metrics`
- `metrics`: `{ from, until, attempts, logical_requests, active_accounts, failed, succeeded, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, first_byte_ms, duration_ms, buckets: [{ at, attempts, failed, input_tokens, cache_read_tokens }] }`
- `cost-metrics`: `{ cache_write_tokens, cache_observed_requests, costs: [{ currency, estimated, billed, vendor, charged, estimated_requests, billed_requests, vendor_requests, charged_requests }] }`

### 4. `/api/vendor/requests`
- `items[]`: `{ id, created_at, account_id, account_name, account_type, provider, model, status, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, duration_ms, estimated_cost, vendor_cost, vendor_id }`

### 5. `/api/vendor/vendors/usage-summary`
- `totals` / `self_direct`: `{ requests, succeeded_requests, active_accounts, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, estimated_amount, vendor_amount }`
- `items[]`: `{ vendor_id, name, username, level, parent_id, parent_name, settlement_rate, hierarchy_path, member_count, currency, total_accounts, direct_accounts, new_accounts, direct_new_accounts, subtree, direct, subtree_by_provider, direct_by_provider }`

---

## 四、不同供应商角色权限与接口差异对比（待补充）

- [ ] 切换为普通供应商 / 子供应商（`vendor.level = "standard"`）后重新抓包补充
- [ ] 记录 403 权限边界、可用菜单与返回字段差异
