import type { RequestErrorOptions } from '#/api/request';

import { formatSafeText, requestClient } from '#/api/request';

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

/** 表格、浮层和行内诊断只使用可展示的错误摘要。 */
export function formatStatusMessage(input: unknown): string {
  return formatSafeText(input)
    .replace(/((?:https?|socks[45]h?):\/\/)[^/\s@]+@/gi, '$1[已隐藏]@')
    .replace(
      /\b(?:password|secret|api[_-]?key|token|refresh_token|access_token|cookie|authorization)\s*[:=]\s*[^\r\n]+/gi,
      '[已隐藏]',
    )
    .replace(/(?:1\/\/|sk-)[\w.-]{6,}/g, '[已隐藏]');
}

export type StatusTone = 'accent' | 'bad' | 'neutral' | 'ok' | 'warn';
type StatusMap = Record<string, [label: string, tone: StatusTone]>;

// 相同原值在不同域可能含义不同，例如账号、代理的 ready 以及请求、任务的 pending。
const statuses = {
  account: {
    archived: ['已归档', 'neutral'],
    banned: ['已封禁', 'bad'],
    cooling: ['冷却中', 'accent'],
    needs_auth: ['需重新授权', 'warn'],
    paused: ['已暂停', 'neutral'],
    ready: ['可调度', 'ok'],
  },
  conn: {
    checking: ['检查中', 'neutral'],
    offline: ['离线', 'bad'],
    online: ['在线', 'ok'],
    unknown: ['未确认', 'warn'],
  },
  job: {
    completed: ['已完成', 'ok'],
    failed: ['失败', 'bad'],
    pending: ['等待中', 'neutral'],
    running: ['执行中', 'accent'],
    stopped: ['已停止', 'neutral'],
    succeeded: ['成功', 'ok'],
  },
  proxy: {
    active: ['正常', 'ok'],
    disabled: ['已停用', 'neutral'],
    error: ['异常', 'bad'],
    healthy: ['正常', 'ok'],
    inactive: ['已停用', 'neutral'],
    normal: ['正常', 'ok'],
    offline: ['异常', 'bad'],
    paused: ['已停用', 'neutral'],
    ready: ['正常', 'ok'],
    unhealthy: ['异常', 'bad'],
  },
  request: {
    error: ['失败', 'bad'],
    fail: ['失败', 'bad'],
    failed: ['失败', 'bad'],
    ok: ['成功', 'ok'],
    pending: ['处理中', 'accent'],
    running: ['处理中', 'accent'],
    succeeded: ['成功', 'ok'],
    success: ['成功', 'ok'],
    timeout: ['超时', 'warn'],
  },
  role: {
    admin: ['平台管理员', 'neutral'],
    supplier: ['供应商', 'neutral'],
    vendor: ['渠道供应商', 'neutral'],
  },
  settle: {
    paid: ['已打款', 'ok'],
    pending: ['待结算', 'warn'],
    settling: ['结算中', 'accent'],
    void: ['已作废', 'neutral'],
  },
  source: {
    local: ['自建', 'neutral'],
    parent: ['上级共享', 'neutral'],
    parent_shared: ['上级共享', 'neutral'],
    self: ['自建', 'neutral'],
    shared: ['上级共享', 'neutral'],
    system: ['系统共享', 'neutral'],
    system_shared: ['系统共享', 'neutral'],
    upstream: ['上级共享', 'neutral'],
  },
  tier: {
    agent: ['总代理', 'neutral'],
    manager: ['管理供应商', 'neutral'],
    standard: ['子供应商', 'neutral'],
  },
  vendor: {
    false: ['停用', 'neutral'],
    true: ['启用', 'ok'],
  },
} satisfies Record<string, StatusMap>;

export type StatusKind = keyof typeof statuses;

function lookupStatus(kind: StatusKind, raw: unknown): [string, StatusTone] {
  const key = String(raw ?? '')
    .trim()
    .toLowerCase();
  const map: StatusMap = statuses[kind];
  return Object.hasOwn(map, key) ? map[key]! : [key ? '未知' : '—', 'neutral'];
}

export function formatStatus(kind: StatusKind, raw: unknown) {
  return lookupStatus(kind, raw)[0];
}

export function statusTone(kind: StatusKind, raw: unknown) {
  return lookupStatus(kind, raw)[1];
}

function labels(kind: StatusKind): Record<string, string> {
  return Object.fromEntries(Object.entries(statuses[kind]).map(([key, [label]]) => [key, label]));
}

// 旧页面仍使用 Element Plus 四色类型，主色态由新标签直接渲染。
function legacyTags(kind: 'account' | 'proxy') {
  const tags = {
    accent: 'info',
    bad: 'danger',
    neutral: 'info',
    ok: 'success',
    warn: 'warning',
  } as const;
  return Object.fromEntries(
    Object.entries(statuses[kind]).map(([key, [, tone]]) => [key, tags[tone]]),
  );
}

export const ACCOUNT_STATUS_LABEL = labels('account');
export const ACCOUNT_STATUS_TAG = legacyTags('account');
export const VENDOR_LEVEL_LABEL = labels('tier');
export const ROLE_LABEL = labels('role');
export const PROXY_STATUS_LABEL = labels('proxy');
export const PROXY_STATUS_TAG = legacyTags('proxy');
export const PROXY_SOURCE_LABEL = labels('source');
export const REQUEST_STATUS_LABEL = labels('request');

export function formatProviderLabel(provider?: string): string {
  const key = provider?.trim().toLowerCase() ?? '';
  return Object.hasOwn(PROVIDER_LABEL, key) ? PROVIDER_LABEL[key]! : key ? '其他平台' : '—';
}

export const formatAccountStatus = (status?: string) => formatStatus('account', status);
export const formatVendorLevel = (level?: string) => formatStatus('tier', level);
export const formatRoleLabel = (role?: string) => formatStatus('role', role);
export const formatProxyStatus = (status?: string) => formatStatus('proxy', status);
export const formatProxySource = (source?: string) => formatStatus('source', source);
export const formatRequestStatus = (status?: string) => formatStatus('request', status);

export const uploaderApi = {
  // 上游聚合服务基础状态与大屏
  getStatus: (verify = false, options?: RequestErrorOptions) =>
    requestClient.get<UpstreamStatus>('/status', {
      ...options,
      params: verify ? { verify: '1' } : undefined,
    }),
  reconnect: (options?: RequestErrorOptions) =>
    requestClient.post<UpstreamStatus>('/reconnect', undefined, options),
  getOptions: (options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/options', options),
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
  listAccounts: (params: Record<string, any>, options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/accounts', { ...options, params }),
  listArchivedAccounts: (params?: { limit?: number; page?: number }, options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/accounts/archived', { ...options, params }),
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
  listVendors: (params: Record<string, any>, options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/vendors', { ...options, params }),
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
  }, options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/usage/overview', { ...options, params }),
  listUsageRequests: (params?: {
    end_date?: string;
    limit?: number;
    page?: number;
    provider?: string;
    start_date?: string;
    vendor_id?: string;
    window?: string;
  }, options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/usage/requests', { ...options, params }),
  listProxies: (params?: {
    grade?: string;
    limit?: number;
    order?: string;
    page?: number;
    protocol?: string;
    q?: string;
    sort?: string;
    status?: string;
  }, options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/proxies', { ...options, params }),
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
  getStatus: (verify = false, options?: RequestErrorOptions) =>
    requestClient.get<SupplyHubStatus>('/supplyhub/status', {
      ...options,
      params: verify ? { verify: '1' } : undefined,
    }),
  reconnect: (options?: RequestErrorOptions) =>
    requestClient.post<SupplyHubStatus>('/supplyhub/reconnect', undefined, options),

  // Account (nevermore)
  getNevermoreOptions: (refresh = false) =>
    requestClient.get<Record<string, any>>('/supplyhub/nevermore/options', {
      params: refresh ? { refresh: '1' } : undefined,
    }),
  getNevermoreDashboard: () => requestClient.get<Record<string, any>>('/supplyhub/nevermore/dashboard'),
  listNevermoreAccounts: (params: Record<string, any>, options?: RequestErrorOptions) =>
    requestClient.get<Record<string, any>>('/supplyhub/nevermore/accounts', { ...options, params }),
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
  login: (data: LoginParams, options?: RequestErrorOptions) =>
    requestClient.post<LoginResult>('/auth/login', data, options),
  logout: () => requestClient.post<{ loggedOut: boolean }>('/auth/logout', {}),
};
