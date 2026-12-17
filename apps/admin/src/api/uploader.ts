import { requestClient } from '#/api/request';

export interface UpstreamStatus {
  canManageVendors?: boolean;
  configured: boolean;
  connected: boolean;
  error?: null | string;
  lastLoginAt?: null | string;
  role?: null | string;
  username?: string;
  vendorGroups?: string[];
  vendorId?: null | string;
  vendorLevel?: null | string;
  vendorName?: null | string;
}

export interface SupplyHubStatus {
  configured: boolean;
  connected: boolean;
  error?: null | string;
  lastLoginAt?: null | string;
  name?: string;
  nevermoreBound?: boolean;
  nevermoreStaged?: boolean;
  permissions?: string[];
  role?: null | string;
  username?: string;
}

export const PROVIDER_LABEL: Record<string, string> = {
  antigravity: 'Antigravity',
  claude: 'Claude',
  codex: 'Codex',
};

export const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  banned: '已封禁',
  needs_auth: '需认证',
  paused: '已暂停',
  ready: '正常',
};

export const ACCOUNT_STATUS_TAG: Record<string, 'danger' | 'info' | 'success' | 'warning'> = {
  banned: 'danger',
  needs_auth: 'warning',
  paused: 'info',
  ready: 'success',
};

export const VENDOR_LEVEL_LABEL: Record<string, string> = {
  agent: '总代理',
  manager: '管理供应商',
  standard: '子供应商',
};

export const ROLE_LABEL: Record<string, string> = {
  admin: '平台管理员',
  supplier: '供应商',
  vendor: '渠道供应商',
};

export function formatProviderLabel(provider?: string): string {
  const key = String(provider || '').toLowerCase();
  return PROVIDER_LABEL[key] || provider || '-';
}

export function formatAccountStatus(status?: string): string {
  const key = String(status || '').toLowerCase();
  return ACCOUNT_STATUS_LABEL[key] || status || '-';
}

export function formatVendorLevel(level?: string): string {
  const key = String(level || '').toLowerCase();
  return VENDOR_LEVEL_LABEL[key] || level || '子供应商';
}

export const PROXY_STATUS_LABEL: Record<string, string> = {
  active: '正常',
  disabled: '已停用',
  error: '异常',
  healthy: '正常',
  inactive: '已停用',
  normal: '正常',
  offline: '异常',
  paused: '已停用',
  ready: '正常',
  unhealthy: '异常',
};

export const PROXY_STATUS_TAG: Record<string, 'danger' | 'info' | 'success' | 'warning'> = {
  active: 'success',
  disabled: 'info',
  error: 'danger',
  healthy: 'success',
  inactive: 'info',
  normal: 'success',
  offline: 'danger',
  paused: 'info',
  ready: 'success',
  unhealthy: 'danger',
};

export const PROXY_SOURCE_LABEL: Record<string, string> = {
  local: '自建',
  parent: '上级共享',
  parent_shared: '上级共享',
  self: '自建',
  shared: '上级共享',
  system: '系统共享',
  system_shared: '系统共享',
  upstream: '上级共享',
};

export const REQUEST_STATUS_LABEL: Record<string, string> = {
  error: '失败',
  fail: '失败',
  failed: '失败',
  ok: '成功',
  pending: '处理中',
  running: '处理中',
  success: '成功',
  succeeded: '成功',
  timeout: '超时',
};

export function formatRoleLabel(role?: string): string {
  const key = String(role || '').toLowerCase();
  return ROLE_LABEL[key] || role || '-';
}

export function formatProxyStatus(status?: string): string {
  const key = String(status || '').toLowerCase();
  return PROXY_STATUS_LABEL[key] || '未知';
}

export function formatProxySource(source?: string): string {
  const key = String(source || '').toLowerCase();
  return PROXY_SOURCE_LABEL[key] || '自建';
}

export function formatRequestStatus(status?: string): string {
  const key = String(status || '').toLowerCase();
  return REQUEST_STATUS_LABEL[key] || '未知';
}

export const uploaderApi = {
  // 上游聚合服务基础状态与大屏
  getStatus: (verify = false) =>
    requestClient.get<UpstreamStatus>('/status', { params: verify ? { verify: '1' } : undefined }),
  reconnect: () => requestClient.post<UpstreamStatus>('/reconnect'),
  getOptions: () => requestClient.get<Record<string, any>>('/options'),
  getDashboard: (params?: { end_date?: string; provider?: string; start_date?: string; window?: string }) =>
    requestClient.get<Record<string, any>>('/dashboard', { params }),

  // 上号流程
  onboardDirect: (data: Record<string, any>) => requestClient.post<Record<string, any>>('/onboard/direct', data),
  onboardBatch: (data: Record<string, any>) => requestClient.post<Record<string, any>>('/onboard/batch', data),
  oauthBegin: (data: Record<string, any>) => requestClient.post<Record<string, any>>('/onboard/oauth/begin', data),
  oauthComplete: (id: string, data: Record<string, any>) =>
    requestClient.post<Record<string, any>>(`/onboard/oauth/${encodeURIComponent(id)}/complete`, data),
  oauthCancel: (id: string) => requestClient.delete(`/onboard/oauth/${encodeURIComponent(id)}`),
  deviceBegin: (data: Record<string, any>) => requestClient.post<Record<string, any>>('/onboard/device/begin', data),
  devicePoll: (id: string, data: Record<string, any>) =>
    requestClient.post<Record<string, any>>(`/onboard/device/${encodeURIComponent(id)}/poll`, data),
  deviceCancel: (id: string) => requestClient.delete(`/onboard/device/${encodeURIComponent(id)}`),
  claudeContainerBegin: (data: Record<string, any>) =>
    requestClient.post<Record<string, any>>('/onboard/claude-container/begin', data),
  claudeContainerSubmit: (accountId: string, data: { activate?: boolean; code: string; flow_id: string }) =>
    requestClient.post<Record<string, any>>(
      `/onboard/claude-container/${encodeURIComponent(accountId)}/submit`,
      data,
    ),
  claudeContainerImportRt: (data: Record<string, any>) =>
    requestClient.post<Record<string, any>>('/onboard/claude-container/import-rt', data),
  claudeContainerCancel: (accountId: string, flowId: string) =>
    requestClient.delete(
      `/onboard/claude-container/${encodeURIComponent(accountId)}/${encodeURIComponent(flowId)}`,
    ),

  // 账号列表与操作
  listAccounts: (params: Record<string, any>) => requestClient.get<Record<string, any>>('/accounts', { params }),
  listArchivedAccounts: (params?: { limit?: number; page?: number }) =>
    requestClient.get<Record<string, any>>('/accounts/archived', { params }),
  patchAccountStatus: (id: string, data: { revision?: number; status: string }) =>
    requestClient.request(`/accounts/${encodeURIComponent(id)}/status`, {
      data,
      method: 'PATCH',
    }),
  refreshAccountAuth: (id: string, data?: { revision?: number }) =>
    requestClient.post(`/accounts/${encodeURIComponent(id)}/refresh-auth`, data || {}),
  probeAccountQuota: (id: string) => requestClient.post(`/accounts/${encodeURIComponent(id)}/probe-quota`, {}),
  assignAccountProxy: (
    id: string,
    payload: { proxy_id: string; proxy_revision?: number; revision?: number },
  ) => requestClient.put<Record<string, any>>(`/accounts/${encodeURIComponent(id)}/proxy`, payload),
  deleteAccount: (id: string, data?: { revision?: number }) =>
    requestClient.delete(`/accounts/${encodeURIComponent(id)}`, { data: data || {} }),
  batchUpdateAccountStatus: (data: { ids: Array<number | string>; status: string }) =>
    requestClient.post<Record<string, any>>('/accounts/batch/status', data),
  batchRefreshAccountAuth: (data: { ids: Array<number | string> }) =>
    requestClient.post<Record<string, any>>('/accounts/batch/refresh-auth', data),
  bulkArchiveAccounts: (items: Array<{ id: string; revision?: number }>) =>
    requestClient.post<Record<string, any>>('/accounts/batch/archive', { items }),
  batchDeleteAccounts: (data: { ids: Array<number | string> }) =>
    requestClient.post<Record<string, any>>('/accounts/batch/delete', data),

  // 下级供应商
  listVendors: (params: Record<string, any>) => requestClient.get<Record<string, any>>('/vendors', { params }),
  createVendor: (data: Record<string, any>) => requestClient.post('/vendors', data),
  updateVendor: (id: string, data: Record<string, any>) =>
    requestClient.put(`/vendors/${encodeURIComponent(id)}`, data),
  deleteVendor: (id: string, data?: { revision?: number }) =>
    requestClient.delete(`/vendors/${encodeURIComponent(id)}`, { data: data || {} }),
  batchUpdateVendorRate: (payload: { items: Array<Record<string, unknown>>; settlement_rate: number | string }) =>
    requestClient.post<Record<string, any>>('/vendors/batch-rate', payload),
  downloadVendorCsv: async (type: 'account-daily' | 'summary', params?: Record<string, any>) => {
    const path = type === 'account-daily' ? '/vendors/export-account-daily' : '/vendors/export-summary';
    const blob = await requestClient.get<Blob>(path, {
      params,
      responseType: 'blob',
    });
    if (blob instanceof Blob && blob.type.includes('application/json')) {
      const text = await blob.text();
      let errMsg = '导出失败';
      try {
        const parsed = JSON.parse(text);
        errMsg = parsed?.error || parsed?.message || errMsg;
      } catch {
        // 忽略 JSON 解析异常
      }
      throw new Error(errMsg);
    }
    const finalBlob =
      blob instanceof Blob
        ? blob
        : new Blob([typeof blob === 'string' ? blob : String(blob ?? '')], {
            type: 'text/csv;charset=utf-8;',
          });
    const url = URL.createObjectURL(finalBlob);
    const link = document.createElement('a');
    const dateSuffix = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download =
      type === 'account-daily' ? `vendor-account-daily-${dateSuffix}.csv` : `vendor-summary-${dateSuffix}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  // 供给用量与代理管理
  getUsageOverview: (params?: {
    end_date?: string;
    provider?: string;
    start_date?: string;
    vendor_id?: string;
    window?: string;
  }) => requestClient.get<Record<string, any>>('/usage/overview', { params }),
  listUsageRequests: (params?: {
    end_date?: string;
    limit?: number;
    page?: number;
    provider?: string;
    start_date?: string;
    vendor_id?: string;
    window?: string;
  }) => requestClient.get<Record<string, any>>('/usage/requests', { params }),
  listProxies: (params?: {
    grade?: string;
    limit?: number;
    order?: string;
    page?: number;
    protocol?: string;
    q?: string;
    sort?: string;
    status?: string;
  }) => requestClient.get<Record<string, any>>('/proxies', { params }),
  inspectProxies: (payload: { default_protocol?: string; text: string }) =>
    requestClient.post<Record<string, any>>('/proxies/inspect', payload),
  importProxies: (payload: { commit: boolean; force?: boolean; text: string }) =>
    requestClient.post<Record<string, any>>('/proxies/import', payload),
  checkProxy: (id: string, payload: { quality?: boolean; revision?: number }) =>
    requestClient.post<Record<string, any>>(`/proxies/${encodeURIComponent(id)}/check`, payload),
  batchDeleteProxies: (items: Array<{ id: string; revision?: number }>) =>
    requestClient.post<Record<string, any>>('/proxies/batch-delete', { items }),
};

export const supplyHubApi = {
  getStatus: (verify = false) =>
    requestClient.get<SupplyHubStatus>('/supplyhub/status', {
      params: verify ? { verify: '1' } : undefined,
    }),
  reconnect: () => requestClient.post<SupplyHubStatus>('/supplyhub/reconnect'),

  // Account (nevermore)
  getNevermoreOptions: (refresh = false) =>
    requestClient.get<Record<string, any>>('/supplyhub/nevermore/options', {
      params: refresh ? { refresh: '1' } : undefined,
    }),
  getNevermoreDashboard: () => requestClient.get<Record<string, any>>('/supplyhub/nevermore/dashboard'),
  listNevermoreAccounts: (params: Record<string, any>) =>
    requestClient.get<Record<string, any>>('/supplyhub/nevermore/accounts', { params }),
  precheckBatchJob: (data: Record<string, any>) =>
    requestClient.post<Record<string, any>>('/supplyhub/nevermore/batch-jobs/precheck', data),
  createBatchJob: (data: Record<string, any>) =>
    requestClient.post<Record<string, any>>('/supplyhub/nevermore/batch-jobs', data),
  listBatchJobs: (params?: { limit?: number; offset?: number }) =>
    requestClient.get<Record<string, any>>('/supplyhub/nevermore/batch-jobs', { params }),
  getBatchJobRows: (id: string) =>
    requestClient.get<Record<string, any>>(`/supplyhub/nevermore/batch-jobs/${encodeURIComponent(id)}/rows`),
  stopBatchJob: (id: string) =>
    requestClient.post<Record<string, any>>(`/supplyhub/nevermore/batch-jobs/${encodeURIComponent(id)}/stop`, {}),
  selfLoginStart: (data: Record<string, any>) =>
    requestClient.post<Record<string, any>>('/supplyhub/nevermore/self-login/start', data),
  selfLoginAuthStart: (id: string, data?: { reauth?: boolean }) =>
    requestClient.post<Record<string, any>>(
      `/supplyhub/nevermore/self-login/${encodeURIComponent(id)}/auth-start`,
      data || {},
    ),
  selfLoginCallback: (id: string, data: { callback: string; reauth?: boolean }) =>
    requestClient.post<Record<string, any>>(
      `/supplyhub/nevermore/self-login/${encodeURIComponent(id)}/callback`,
      data,
    ),
  selfLoginStatus: (id: string, reauth = false) =>
    requestClient.get<Record<string, any>>(
      `/supplyhub/nevermore/self-login/${encodeURIComponent(id)}/status`,
      { params: reauth ? { reauth: '1' } : undefined },
    ),
  selfLoginAbandon: (id: string) =>
    requestClient.post<Record<string, any>>(
      `/supplyhub/nevermore/self-login/${encodeURIComponent(id)}/abandon`,
      {},
    ),
  listDeliveries: (params: Record<string, any>) =>
    requestClient.get<Record<string, any>>('/supplyhub/nevermore/deliveries', { params }),
  createDelivery: (data: Record<string, any>) =>
    requestClient.post<Record<string, any>>('/supplyhub/nevermore/deliveries', data),
  rtExtractorAuthUrl: () => requestClient.get<Record<string, any>>('/supplyhub/rt-extractor/auth-url'),
  rtExtractorExchange: (data: { callback_url: string; redirect_uri?: string }) =>
    requestClient.post<Record<string, any>>('/supplyhub/rt-extractor/exchange', data),
  rtExtractorRecords: () => requestClient.get<Record<string, any>>('/supplyhub/rt-extractor/records'),

  // API KEY (newapi)
  getNewApiDashboard: (hours = 24) =>
    requestClient.get<Record<string, any>>('/supplyhub/newapi/dashboard', { params: { hours } }),
  getNewApiOptions: (protocol = 'openai') =>
    requestClient.get<Record<string, any>>('/supplyhub/newapi/options', { params: { protocol } }),
  createResource: (data: Record<string, any>) =>
    requestClient.post<Record<string, any>>('/supplyhub/newapi/resources', data),
  probeChannel: (id: string, data?: Record<string, any>) =>
    requestClient.post<Record<string, any>>(
      `/supplyhub/newapi/channels/${encodeURIComponent(id)}/probe`,
      data || {},
    ),
  enableChannel: (id: string) =>
    requestClient.post<Record<string, any>>(
      `/supplyhub/newapi/channels/${encodeURIComponent(id)}/enable`,
      {},
    ),
  disableChannel: (id: string) =>
    requestClient.post<Record<string, any>>(
      `/supplyhub/newapi/channels/${encodeURIComponent(id)}/disable`,
      {},
    ),
  retryTask: (id: string) =>
    requestClient.post<Record<string, any>>(`/supplyhub/newapi/tasks/${encodeURIComponent(id)}/retry`, {}),
  testSite: (id: string) =>
    requestClient.post<Record<string, any>>(`/supplyhub/newapi/sites/${encodeURIComponent(id)}/test`, {}),
};

export interface LoginParams {
  password: string;
  username: string;
}

export interface AuthUserInfo {
  avatar: string;
  canManageVendors: boolean;
  desc: string;
  realName: string;
  role: 'admin' | 'vendor';
  roles: string[];
  userId: string;
  username: string;
  vendorLevel: null | string;
}

export interface LoginResult {
  accessToken: string;
  user: AuthUserInfo;
}

export const authApi = {
  getMe: () => requestClient.get<AuthUserInfo>('/auth/me'),
  login: (data: LoginParams) => requestClient.post<LoginResult>('/auth/login', data),
  logout: () => requestClient.post<{ loggedOut: boolean }>('/auth/logout', {}),
};
