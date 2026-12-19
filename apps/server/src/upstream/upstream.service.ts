import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import fs from 'node:fs';
import path from 'node:path';
import { AppLoggerService } from '../common/logger.service.js';
import { UpstreamError } from '../common/app-exception.filter.js';
import { redactSensitiveText } from '../common/redact.js';
import { repoRoot } from '../env.js';
import { type AuthSession, getCurrentAuthSession } from '../auth/auth-context.js';

export const DEFAULT_ENDPOINTS: Record<string, string> = {
  claude: 'https://api.anthropic.com',
  codex: 'https://chatgpt.com/backend-api/codex',
  antigravity: 'https://daily-cloudcode-pa.googleapis.com',
};

export const VALID_PROVIDERS = new Set(['claude', 'codex', 'antigravity']);

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  cookieJar?: Map<string, string>;
  _retried?: boolean;
}

@Injectable()
export class UpstreamService implements OnModuleInit, OnModuleDestroy {
  private readonly baseUrl: string;
  private readonly username: string;
  private readonly password: string;
  private readonly defaultGroups: string[];
  private readonly defaultProxyPoolId: string;
  private readonly defaultConcurrency: number | null;
  private readonly keepaliveIntervalMin: number;
  private readonly cookieStorePath: string;

  private readonly cookies = new Map<string, string>();
  private meta: Record<string, any> | null = null;
  private lastLoginAt: string | null = null;
  private lastError: string | null = null;
  private loginPromise: Promise<Record<string, any>> | null = null;
  private keepaliveTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly logger: AppLoggerService) {
    this.baseUrl = (process.env.UPSTREAM_BASE_URL || 'https://d1ogpuv0mrjjvp.cloudfront.net').replace(/\/+$/, '');
    this.username = (process.env.UPSTREAM_USERNAME || '').trim();
    this.password = process.env.UPSTREAM_PASSWORD || '';
    this.defaultGroups = (process.env.DEFAULT_GROUP || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    this.defaultProxyPoolId = (process.env.DEFAULT_PROXY_POOL_ID || '').trim();
    this.defaultConcurrency = process.env.DEFAULT_CONCURRENCY ? Number(process.env.DEFAULT_CONCURRENCY) : null;
    this.keepaliveIntervalMin = Number(process.env.KEEPALIVE_INTERVAL_MIN ?? 30);
    const cookiePath = process.env.COOKIE_STORE_PATH ?? '.session-cookie.json';
    this.cookieStorePath = cookiePath ? path.resolve(repoRoot, cookiePath) : '';

    this.loadCookiesFromDisk();
  }

  async onModuleInit() {
    if (!this.isConfigured()) {
      this.logger.warn('UPSTREAM_USERNAME / UPSTREAM_PASSWORD 尚未配置，跳过初始登录', 'Upstream');
      return;
    }
    try {
      await this.ensureAuthenticated();
    } catch (err) {
      this.logger.error(`初始化登录上游网关失败: ${(err as Error).message}`, undefined, 'Upstream');
    }
    this.startKeepalive();
  }

  onModuleDestroy() {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }

  private activeSession(): AuthSession | undefined {
    const session = getCurrentAuthSession();
    // 开发免登录会话不携带独立上游 Cookie，回退复用服务端全局上游会话
    if (!session || session.token === 'dev-bypass') {
      return undefined;
    }
    return session;
  }

  private getActiveCookies(): Map<string, string> {
    return this.activeSession()?.cookies ?? this.cookies;
  }

  private getActiveMeta(): Record<string, any> | null {
    return this.activeSession()?.meta ?? this.meta;
  }

  getConfiguredAccountRole() {
    return this.getAccountRole(this.meta);
  }

  private getAccountRole(meta: Record<string, any> | null) {
    const role: 'admin' | 'vendor' = meta?.role === 'vendor' ? 'vendor' : 'admin';
    const vendorLevel: string | null = role === 'vendor' ? meta?.vendor?.level || null : null;
    const canManageVendors =
      role === 'admin' || vendorLevel === 'agent' || vendorLevel === 'manager';
    return { role, vendorLevel, canManageVendors };
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.username && this.password);
  }

  isVendor(): boolean {
    return this.getActiveMeta()?.role === 'vendor';
  }

  accountsPrefix(): string {
    return this.isVendor() ? '/vendor/accounts' : '/accounts';
  }

  vendorsPrefix(): string {
    return this.isVendor() ? '/vendor/vendors' : '/admin/vendors';
  }

  proxiesPrefix(): string {
    return this.isVendor() ? '/vendor/proxies' : '/proxies';
  }

  canManageVendors(): boolean {
    const meta = this.getActiveMeta();
    if (!meta) return false;
    if (!this.isVendor()) return true;
    const level = meta?.vendor?.level;
    return level === 'agent' || level === 'manager';
  }

  private loadCookiesFromDisk() {
    if (!this.cookieStorePath) return;
    try {
      if (!fs.existsSync(this.cookieStorePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.cookieStorePath, 'utf8'));
      if (raw.baseUrl !== this.baseUrl || raw.username !== this.username) return;
      if (raw.cookies && typeof raw.cookies === 'object') {
        for (const [k, v] of Object.entries(raw.cookies)) {
          if (typeof v === 'string' && v.length > 0) {
            this.cookies.set(k, v);
          }
        }
      }
      if (raw.lastLoginAt) {
        this.lastLoginAt = raw.lastLoginAt;
      }
    } catch {
      // 忽略损坏的 Cookie 缓存文件，重新登录即可
    }
  }

  private saveCookiesToDisk() {
    if (!this.cookieStorePath) return;
    try {
      const payload = {
        baseUrl: this.baseUrl,
        username: this.username,
        cookies: Object.fromEntries(this.cookies.entries()),
        lastLoginAt: this.lastLoginAt,
      };
      fs.writeFileSync(this.cookieStorePath, JSON.stringify(payload, null, 2), 'utf8');
    } catch (err) {
      this.logger.warn(`持久化 Cookie 文件失败: ${(err as Error).message}`, 'Upstream');
    }
  }

  private clearCookies() {
    this.cookies.clear();
    this.meta = null;
    this.saveCookiesToDisk();
  }

  private applySetCookies(cookieJar: Map<string, string>, res: Response): boolean {
    const setCookies =
      typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    if (!setCookies.length) return false;

    let changed = false;
    for (const header of setCookies) {
      const parts = header.split(';').map((p) => p.trim());
      if (!parts.length) continue;
      const eqIdx = parts[0].indexOf('=');
      if (eqIdx <= 0) continue;
      const name = parts[0].slice(0, eqIdx).trim();
      const value = parts[0].slice(eqIdx + 1).trim();

      const lowerAttrs = parts.slice(1).map((p) => p.toLowerCase());
      const isExpired =
        value === '' ||
        lowerAttrs.some((a) => a === 'max-age=0' || a.startsWith('max-age=-'));

      if (isExpired) {
        if (cookieJar.delete(name)) changed = true;
      } else {
        if (cookieJar.get(name) !== value) {
          cookieJar.set(name, value);
          changed = true;
        }
      }
    }
    return changed;
  }

  private updateCookiesFromResponse(res: Response): boolean {
    const session = this.activeSession();
    const jar = session ? session.cookies : this.cookies;
    const changed = this.applySetCookies(jar, res);
    if (changed && !session) {
      this.saveCookiesToDisk();
    }
    return changed;
  }

  private cookieHeader(cookieJar: Map<string, string> = this.getActiveCookies()): string {
    if (!cookieJar.size) return '';
    return Array.from(cookieJar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  private buildHeaders(
    hasBody = false,
    extra: Record<string, string> = {},
    cookieJar?: Map<string, string>,
  ): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': USER_AGENT,
      Origin: this.baseUrl,
      Referer: `${this.baseUrl}/`,
      ...extra,
    };
    if (hasBody && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const cookie = this.cookieHeader(cookieJar);
    if (cookie) {
      headers.Cookie = cookie;
    }
    return headers;
  }

  private async parseResponse(res: Response): Promise<any> {
    const text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  }

  private extractErrorMessage(data: any, status: number): string {
    if (!data) return `上级接口返回 HTTP ${status}`;
    if (typeof data === 'string') return data;
    const errType = String(data.error?.type || '').trim();
    if (errType === 'device_auth_unsupported') {
      return '当前平台暂不支持设备码授权，请改用 OAuth 授权上号或 Refresh Token 导入';
    }
    if (errType === 'vendor_forbidden') {
      return '操作超出当前供应商已分配的权限或分组范围（请检查所选分组是否在分配范围内）';
    }
    if (data.error?.message) return data.error.message;
    if (typeof data.error === 'string') return data.error;
    if (data.message) return data.message;
    if (data.raw) return data.raw.slice(0, 300);
    return `上级接口返回 HTTP ${status}`;
  }

  private async rawFetch(
    apiPath: string,
    { method = 'GET', body, headers = {}, timeoutMs = 45000, cookieJar }: RequestOptions = {},
  ) {
    const url = `${this.baseUrl}/api${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
    const hasBody = body !== undefined && body !== null;
    const upperMethod = String(method || 'GET').toUpperCase();
    const maxAttempts = upperMethod === 'GET' ? 3 : 1;
    const activeJar = cookieJar ?? this.getActiveCookies();

    let res: Response | undefined;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        res = await fetch(url, {
          method: upperMethod,
          headers: this.buildHeaders(hasBody, headers, activeJar),
          body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        });
        lastErr = null;
        break;
      } catch (err: any) {
        lastErr = err;
        const code = err?.cause?.code || err?.code || '';
        const isTransient =
          code === 'ECONNRESET' ||
          code === 'UND_ERR_SOCKET' ||
          code === 'EPIPE' ||
          err?.message === 'fetch failed';
        if (!isTransient || attempt >= maxAttempts) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 250 * attempt));
      }
    }
    if (lastErr || !res) throw lastErr;

    if (cookieJar) {
      this.applySetCookies(cookieJar, res);
    } else {
      this.updateCookiesFromResponse(res);
    }
    const data = await this.parseResponse(res);
    return { res, data };
  }

  /**
   * 校验指定上游账号密码并获取独立 Cookie 与 /me 角色信息（不修改全局单机状态）
   */
  async authenticateCredentials(username: string, password: string) {
    if (!this.baseUrl) {
      throw new UpstreamError('未配置 UPSTREAM_BASE_URL', 503);
    }

    const cookies = new Map<string, string>();
    const { res, data } = await this.rawFetch('/admin-login', {
      method: 'POST',
      body: { username, password },
      timeoutMs: 20000,
      cookieJar: cookies,
    });

    if (!res.ok) {
      const msg = `登录失败 (${res.status}): ${this.extractErrorMessage(data, res.status)}`;
      throw new UpstreamError(msg, res.status === 401 ? 401 : res.status, data);
    }

    const me = await this.rawFetch('/me', {
      method: 'GET',
      timeoutMs: 15000,
      cookieJar: cookies,
    });
    if (!me.res.ok) {
      const msg = `校验账号信息失败 (${me.res.status}): ${this.extractErrorMessage(me.data, me.res.status)}`;
      throw new UpstreamError(msg, me.res.status === 401 ? 401 : 502, me.data);
    }

    const meta = me.data || { role: 'admin' };
    return {
      meta,
      cookies,
      ...this.getAccountRole(meta),
    };
  }

  async login(): Promise<Record<string, any>> {
    if (!this.isConfigured()) {
      const msg = '请先在 .env 中配置 UPSTREAM_USERNAME 和 UPSTREAM_PASSWORD';
      this.lastError = msg;
      throw new UpstreamError(msg, 503);
    }

    if (this.loginPromise) {
      return this.loginPromise;
    }

    this.loginPromise = (async () => {
      try {
        this.clearCookies();
        const { res, data } = await this.rawFetch('/admin-login', {
          method: 'POST',
          body: {
            username: this.username,
            password: this.password,
          },
          timeoutMs: 20000,
        });

        if (!res.ok) {
          const msg = `上级登录失败 (${res.status}): ${this.extractErrorMessage(data, res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, res.status === 401 ? 502 : res.status, data);
        }

        const me = await this.rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (!me.res.ok) {
          const msg = `登录成功但校验 /api/me 失败 (${me.res.status}): ${this.extractErrorMessage(me.data, me.res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, 502, me.data);
        }

        this.meta = me.data || { role: 'admin' };
        this.lastLoginAt = new Date().toISOString();
        this.lastError = null;
        this.saveCookiesToDisk();
        this.logger.log(`已登录 "${this.username}" (角色: ${this.meta?.role || 'admin'})`, 'Upstream');
        return this.meta;
      } finally {
        this.loginPromise = null;
      }
    })();

    return this.loginPromise;
  }

  async ensureAuthenticated(): Promise<Record<string, any>> {
    const session = this.activeSession();
    if (session) {
      if (session.invalidated || session.cookies.size === 0 || !session.meta) {
        throw new UpstreamError('登录会话已过期，请重新登录', 401);
      }
      return session.meta;
    }

    if (!this.isConfigured()) {
      throw new UpstreamError('请先在 .env 中配置 UPSTREAM_USERNAME 和 UPSTREAM_PASSWORD', 503);
    }

    if (this.cookies.size > 0 && this.meta) {
      return this.meta;
    }

    if (this.cookies.size > 0 && !this.meta) {
      try {
        const { res, data } = await this.rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (res.ok && data) {
          this.meta = data;
          this.lastError = null;
          this.logger.log(`已恢复缓存会话 "${this.username}" (角色: ${this.meta?.role || 'admin'})`, 'Upstream');
          return this.meta;
        }
      } catch {
        // 缓存失效则走完整登录流程
      }
    }

    return this.login();
  }

  async request(apiPath: string, opts: RequestOptions = {}): Promise<any> {
    const session = this.activeSession();
    await this.ensureAuthenticated();

    let { res, data } = await this.rawFetch(apiPath, opts);

    if (res.status === 401 && !opts._retried) {
      if (session) {
        session.invalidated = true;
        session.cookies.clear();
        throw new UpstreamError('上游登录会话已过期，请重新登录', 401);
      }
      this.logger.warn(`接口 ${apiPath} 返回 401，正在刷新会话并重试...`, 'Upstream');
      await this.login();
      ({ res, data } = await this.rawFetch(apiPath, { ...opts, _retried: true }));
    }

    if (!res.ok) {
      throw new UpstreamError(this.extractErrorMessage(data, res.status), res.status, data);
    }

    return data;
  }

  startKeepalive() {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
    if (!this.isConfigured() || !Number.isFinite(this.keepaliveIntervalMin) || this.keepaliveIntervalMin <= 0) {
      return;
    }
    const intervalMs = Math.max(1, this.keepaliveIntervalMin) * 60 * 1000;
    this.keepaliveTimer = setInterval(async () => {
      try {
        const { res, data } = await this.rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (res.ok) {
          this.meta = data || this.meta;
          this.lastError = null;
        } else if (res.status === 401) {
          this.logger.log('保活检测到会话过期，正在重新登录...', 'Upstream');
          await this.login();
        }
      } catch (err) {
        this.lastError = (err as Error).message;
        this.logger.warn(`保活检查异常: ${(err as Error).message}`, 'Upstream');
      }
    }, intervalMs);
    this.keepaliveTimer.unref();
  }

  async getStatus({ verify = false }: { verify?: boolean } = {}) {
    const session = this.activeSession();
    if (session) {
      return {
        configured: true,
        connected: Boolean(!session.invalidated && session.meta && session.cookies.size > 0),
        upstreamLabel: '上游网关',
        username: session.username,
        role: session.role,
        vendorId: session.meta?.vendor?.id || null,
        vendorName: session.meta?.vendor?.name || null,
        vendorLevel: session.vendorLevel,
        vendorGroups: Array.isArray(session.meta?.vendor?.groups) ? session.meta.vendor.groups : [],
        canManageVendors: session.canManageVendors,
        lastLoginAt: session.lastLoginAt,
        error: null,
      };
    }

    if (!this.isConfigured()) {
      return {
        configured: false,
        connected: false,
        upstreamLabel: '上游网关',
        username: '',
        role: null,
        lastLoginAt: null,
        error: '请先在 .env 中填写 UPSTREAM_USERNAME 和 UPSTREAM_PASSWORD',
      };
    }

    if (verify || !this.meta) {
      try {
        await this.ensureAuthenticated();
      } catch (err) {
        return {
          configured: true,
          connected: false,
          upstreamLabel: '上游网关',
          username: this.username,
          role: null,
          lastLoginAt: this.lastLoginAt,
          error: redactSensitiveText((err as Error).message),
        };
      }
    }

    return {
      configured: true,
      connected: Boolean(this.meta && this.cookies.size > 0),
      upstreamLabel: '上游网关',
      username: this.username,
      role: this.meta?.role || 'admin',
      vendorId: this.meta?.vendor?.id || null,
      vendorName: this.meta?.vendor?.name || null,
      vendorLevel: this.meta?.vendor?.level || null,
      vendorGroups: Array.isArray(this.meta?.vendor?.groups) ? this.meta.vendor.groups : [],
      canManageVendors: this.canManageVendors(),
      lastLoginAt: this.lastLoginAt,
      error: this.lastError ? redactSensitiveText(this.lastError) : null,
    };
  }

  async getOptions() {
    await this.ensureAuthenticated();
    const vendor = this.isVendor();

    const tasks: Record<string, Promise<any>> = vendor
      ? {
          options: this.request('/vendor/options'),
          policyTemplates: this.request('/vendor/policy-templates'),
          proxies: this.request('/vendor/proxies'),
        }
      : {
          options: this.request('/admin/options'),
          policyTemplates: this.request('/policy-templates'),
          containerTemplates: this.request('/container-templates'),
          disguiseBundles: this.request('/disguise/bundles'),
          proxies: this.request('/proxies?page=1&limit=100'),
        };

    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const out: Record<string, any> = {};
    keys.forEach((key, idx) => {
      out[key] = settled[idx].status === 'fulfilled' ? settled[idx].value : null;
    });

    return {
      role: this.getActiveMeta()?.role || 'admin',
      defaults: {
        groups: this.defaultGroups,
        proxy_pool_id: this.defaultProxyPoolId,
        concurrency: this.defaultConcurrency,
      },
      groups: out.options?.groups || [],
      groups_by_provider: out.options?.groups_by_provider || {
        claude: [],
        codex: [],
        antigravity: [],
      },
      policy_templates: Array.isArray(out.policyTemplates)
        ? out.policyTemplates
        : out.policyTemplates?.items || [],
      container_templates: Array.isArray(out.containerTemplates)
        ? out.containerTemplates
        : out.containerTemplates?.items || [],
      disguise_bundles: Array.isArray(out.disguiseBundles)
        ? out.disguiseBundles
        : out.disguiseBundles?.items || [],
      proxies: Array.isArray(out.proxies) ? out.proxies : out.proxies?.items || [],
    };
  }

  private getDefaultGroupsForActiveActor(): string[] {
    if (this.isVendor()) {
      const meta = this.getActiveMeta();
      const vendorGroups = Array.isArray(meta?.vendor?.groups)
        ? meta.vendor.groups
        : Array.isArray(meta?.groups)
          ? meta.groups
          : [];
      const cleaned = vendorGroups.map((g: unknown) => String(g || '').trim()).filter(Boolean);
      if (cleaned.length) return cleaned;
    }
    return [...this.defaultGroups];
  }

  private normalizeGroups(groups: unknown): string[] {
    if (Array.isArray(groups)) {
      const cleaned = groups.map((g) => String(g).trim()).filter(Boolean);
      return cleaned.length ? cleaned : this.getDefaultGroupsForActiveActor();
    }
    if (typeof groups === 'string') {
      const cleaned = groups
        .split(/[,，\n]/)
        .map((g) => g.trim())
        .filter(Boolean);
      return cleaned.length ? cleaned : this.getDefaultGroupsForActiveActor();
    }
    return this.getDefaultGroupsForActiveActor();
  }

  buildBasePayload(input: Record<string, any> = {}, { forceAccountType }: { forceAccountType?: string } = {}) {
    const provider = String(input.provider || '').trim().toLowerCase();
    if (!VALID_PROVIDERS.has(provider)) {
      throw new UpstreamError(`不支持的平台: ${provider || '(空)'}`, 400);
    }

    const accountType =
      forceAccountType ||
      (input.account_type === 'bridge' || input.account_type === 'direct'
        ? input.account_type
        : provider === 'claude'
          ? 'bridge'
          : 'direct');

    const isolation = accountType === 'bridge' ? 'container' : 'process';
    const fallbackConcurrency = this.defaultConcurrency || (provider === 'claude' ? 3 : 8);
    const parsedConcurrency = Number(input.concurrency);
    const concurrency =
      Number.isFinite(parsedConcurrency) && parsedConcurrency > 0
        ? Math.floor(parsedConcurrency)
        : fallbackConcurrency;

    return {
      provider,
      name: typeof input.name === 'string' ? input.name.trim() : '',
      groups: this.normalizeGroups(input.groups),
      account_type: accountType,
      isolation,
      endpoint:
        typeof input.endpoint === 'string' && input.endpoint.trim()
          ? input.endpoint.trim()
          : DEFAULT_ENDPOINTS[provider],
      proxy: typeof input.proxy === 'string' ? input.proxy.trim() : '',
      proxy_pool_id:
        typeof input.proxy_pool_id === 'string'
          ? input.proxy_pool_id.trim()
          : this.defaultProxyPoolId,
      concurrency,
      disguise_bundle_id:
        accountType === 'direct' && typeof input.disguise_bundle_id === 'string'
          ? input.disguise_bundle_id.trim()
          : '',
      policy_template_id:
        accountType === 'direct' && typeof input.policy_template_id === 'string'
          ? input.policy_template_id.trim()
          : '',
      container_template_id:
        !this.isVendor() &&
        accountType === 'bridge' &&
        typeof input.container_template_id === 'string'
          ? input.container_template_id.trim()
          : '',
      activate: input.activate !== undefined ? Boolean(input.activate) : true,
    };
  }

  async onboardDirect(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const method = String(input.method || '').trim();
    const token = typeof input.token === 'string' ? input.token.trim() : '';
    if (!method) throw new UpstreamError('缺少导入方式 (method)', 400);
    if (!token) throw new UpstreamError('缺少凭据内容 (token)', 400);

    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    const payload: Record<string, any> = {
      ...base,
      method,
      token,
    };
    if (method === 'setup_token' && typeof input.account_uuid === 'string' && input.account_uuid.trim()) {
      payload.account_uuid = input.account_uuid.trim();
    }

    return this.request(`${this.accountsPrefix()}/onboard`, {
      method: 'POST',
      body: payload,
      timeoutMs: 60000,
    });
  }

  async onboardBatch(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const items = Array.isArray(input.items) ? input.items : [];
    if (!items.length) {
      throw new UpstreamError('批量列表不能为空', 400);
    }

    const results: Array<Record<string, any>> = new Array(items.length);
    let succeeded = 0;
    let failed = 0;
    let cursor = 0;
    const concurrency = Math.min(4, items.length);

    // 受控并发执行批量上号，并支持行级 proxy 覆盖默认代理
    const worker = async () => {
      while (cursor < items.length) {
        const index = cursor++;
        const item = items[index] || {};
        const itemName = (item.name || '').trim();
        const itemToken = typeof item.token === 'string' ? item.token.trim() : '';
        if (!itemToken) {
          failed++;
          results[index] = {
            index: index + 1,
            name: itemName,
            ok: false,
            error: '凭据为空',
          };
          continue;
        }

        const rowProxy = typeof item.proxy === 'string' ? item.proxy.trim() : '';
        try {
          const account = await this.onboardDirect({
            ...input.base,
            provider: input.provider,
            method: input.method,
            name: itemName || (input.base?.name ? `${input.base.name}-${index + 1}` : ''),
            proxy: rowProxy || input.base?.proxy || '',
            token: itemToken,
            account_uuid: item.account_uuid || input.base?.account_uuid || '',
          });
          succeeded++;
          results[index] = {
            index: index + 1,
            name: account?.name || itemName || `#${index + 1}`,
            ok: true,
            account,
          };
        } catch (err) {
          failed++;
          results[index] = {
            index: index + 1,
            name: itemName || `#${index + 1}`,
            ok: false,
            error: (err as Error).message,
          };
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    return {
      total: items.length,
      succeeded,
      failed,
      results,
    };
  }

  async oauthBegin(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    return this.request(`${this.accountsPrefix()}/onboard/oauth/begin`, {
      method: 'POST',
      body: base,
      timeoutMs: 30000,
    });
  }

  async oauthComplete(flowId: string, input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const code = typeof input.code === 'string' ? input.code.trim() : '';
    if (!flowId) throw new UpstreamError('缺少 OAuth 流程 ID', 400);
    if (!code) throw new UpstreamError('请填写授权回调链接或授权码 (code)', 400);
    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    return this.request(`${this.accountsPrefix()}/onboard/oauth/${encodeURIComponent(flowId)}/complete`, {
      method: 'POST',
      body: { ...base, code },
      timeoutMs: 60000,
    });
  }

  async oauthCancel(flowId: string) {
    await this.ensureAuthenticated();
    if (!flowId) return { ok: true };
    return this.request(`${this.accountsPrefix()}/onboard/oauth/${encodeURIComponent(flowId)}`, {
      method: 'DELETE',
      timeoutMs: 15000,
    });
  }

  async deviceBegin(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    return this.request(`${this.accountsPrefix()}/onboard/device/begin`, {
      method: 'POST',
      body: base,
      timeoutMs: 30000,
    });
  }

  async devicePoll(flowId: string, input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    if (!flowId) throw new UpstreamError('缺少设备码流程 ID', 400);
    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    return this.request(`${this.accountsPrefix()}/onboard/device/${encodeURIComponent(flowId)}/poll`, {
      method: 'POST',
      body: base,
      timeoutMs: 30000,
    });
  }

  async deviceCancel(flowId: string) {
    await this.ensureAuthenticated();
    if (!flowId) return { ok: true };
    return this.request(`${this.accountsPrefix()}/onboard/device/${encodeURIComponent(flowId)}`, {
      method: 'DELETE',
      timeoutMs: 15000,
    });
  }

  private async createClaudeContainerAccount(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const base = this.buildBasePayload({ ...input, provider: 'claude' }, { forceAccountType: 'bridge' });
    const name = base.name || `Claude-${Date.now().toString().slice(-6)}`;

    if (this.isVendor()) {
      return this.request('/vendor/accounts', {
        method: 'POST',
        body: {
          revision: 0,
          provider: 'claude',
          name,
          groups: base.groups,
          account_type: 'bridge',
          isolation: 'container',
          concurrency: base.concurrency,
        },
        timeoutMs: 45000,
      });
    }

    return this.request('/accounts', {
      method: 'POST',
      body: {
        provider: 'claude',
        name,
        groups: base.groups,
        account_type: 'bridge',
        isolation: 'container',
        endpoint: base.endpoint,
        concurrency: base.concurrency,
        status: 'paused',
        proxy: base.proxy,
        proxy_pool_id: base.proxy_pool_id,
        container_template_id: base.container_template_id,
      },
      timeoutMs: 45000,
    });
  }

  async claudeContainerBegin(input: Record<string, any> = {}) {
    const account = await this.createClaudeContainerAccount(input);
    const loginFlow = await this.request(
      `${this.accountsPrefix()}/${encodeURIComponent(account.id)}/container-login/begin`,
      {
        method: 'POST',
        body: {},
        timeoutMs: 60000,
      },
    );
    return {
      account,
      ...loginFlow,
    };
  }

  async claudeContainerSubmit(
    accountId: string,
    { flow_id, code, activate = true }: { flow_id?: string; code?: string; activate?: boolean } = {},
  ) {
    await this.ensureAuthenticated();
    if (!accountId) throw new UpstreamError('缺少账号 ID', 400);
    if (!flow_id) throw new UpstreamError('缺少容器登录 flow_id', 400);
    if (!code || !String(code).trim()) throw new UpstreamError('请填写授权回调链接或授权码', 400);
    return this.request(
      `${this.accountsPrefix()}/${encodeURIComponent(accountId)}/container-login/submit`,
      {
        method: 'POST',
        body: {
          flow_id,
          code: String(code).trim(),
          activate: Boolean(activate),
        },
        timeoutMs: 60000,
      },
    );
  }

  async claudeContainerImportRt(input: Record<string, any> = {}) {
    const refreshToken = typeof input.refresh_token === 'string' ? input.refresh_token.trim() : '';
    if (!refreshToken) throw new UpstreamError('缺少 Refresh Token', 400);
    const account = await this.createClaudeContainerAccount(input);
    const body: Record<string, any> = {
      refresh_token: refreshToken,
      activate: input.activate !== undefined ? Boolean(input.activate) : true,
    };
    if (Array.isArray(input.scopes) && input.scopes.length) {
      body.scopes = input.scopes;
    } else if (typeof input.scopes === 'string' && input.scopes.trim()) {
      body.scopes = input.scopes
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    const res = await this.request(
      `${this.accountsPrefix()}/${encodeURIComponent(account.id)}/container-login/import-rt`,
      {
        method: 'POST',
        body,
        timeoutMs: 60000,
      },
    );
    return {
      account: res?.account || account,
      result: res,
    };
  }

  async claudeContainerCancel(accountId: string, flowId: string) {
    await this.ensureAuthenticated();
    if (!accountId || !flowId) return { ok: true };
    return this.request(
      `${this.accountsPrefix()}/${encodeURIComponent(accountId)}/container-login/${encodeURIComponent(flowId)}`,
      {
        method: 'DELETE',
        timeoutMs: 15000,
      },
    );
  }

  private buildQuery(params: Record<string, unknown> = {}): string {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        qs.set(k, String(v).trim());
      }
    }
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  /**
   * 构造时间筛选参数：优先透传自定义起止日期（start_date / end_date），否则使用预设 window
   */
  private buildTimeRangeQuery({
    window = '',
    start_date = '',
    end_date = '',
    fallbackWindow = 'today',
  }: {
    window?: string;
    start_date?: string;
    end_date?: string;
    fallbackWindow?: string;
  } = {}): Record<string, string> {
    const startDate = String(start_date || '').trim();
    const endDate = String(end_date || '').trim();
    if (startDate && endDate) {
      return { start_date: startDate, end_date: endDate };
    }
    return { window: String(window || fallbackWindow || 'today') };
  }

  async getDashboard({
    window = 'today',
    provider = '',
    start_date = '',
    end_date = '',
  }: { window?: string; provider?: string; start_date?: string; end_date?: string } = {}) {
    await this.ensureAuthenticated();
    const vendor = this.isVendor();
    const hasCustomRange = Boolean(String(start_date || '').trim() && String(end_date || '').trim());

    if (vendor) {
      const poolTimeQuery = hasCustomRange
        ? this.buildTimeRangeQuery({ start_date, end_date })
        : { window: ['1h', '6h', 'today', 'yesterday'].includes(window) ? window : 'today' };
      const metricTimeQuery = this.buildTimeRangeQuery({ window, start_date, end_date, fallbackWindow: 'today' });
      const tasks: Record<string, Promise<any>> = {
        accountSummary: this.request(`/vendor/account-summary${this.buildQuery({ provider })}`),
        poolOverview: this.request(`/vendor/pool-overview${this.buildQuery(poolTimeQuery)}`),
        metrics: this.request(`/vendor/metrics${this.buildQuery({ ...metricTimeQuery, provider })}`),
        costMetrics: this.request(
          `/vendor/cost-metrics${this.buildQuery({ ...metricTimeQuery, provider })}`,
        ),
        billingSummary: this.request('/vendor/billing-summary'),
      };
      const keys = Object.keys(tasks);
      const settled = await Promise.allSettled(Object.values(tasks));
      const data: Record<string, any> = {};
      keys.forEach((k, i) => {
        data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
      });
      return {
        role: 'vendor',
        window: hasCustomRange ? 'custom' : metricTimeQuery.window,
        start_date: start_date || undefined,
        end_date: end_date || undefined,
        provider,
        observedAt: new Date().toISOString(),
        ...data,
      };
    }

    const adminWindow = this.normalizeAdminWindow(window || 'today');
    const adminTimeQuery = hasCustomRange
      ? this.buildTimeRangeQuery({ start_date, end_date })
      : { window: adminWindow };
    const tasks: Record<string, Promise<any>> = {
      poolSessions: this.request(`/pool-sessions${this.buildQuery({ provider })}`),
      analytics: this.request(`/analytics${this.buildQuery({ ...adminTimeQuery, provider })}`),
      costMetrics: this.request(`/cost-metrics${this.buildQuery({ ...adminTimeQuery, provider })}`),
    };
    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const data: Record<string, any> = {};
    keys.forEach((k, i) => {
      data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
    });
    return {
      role: 'admin',
      window: hasCustomRange ? 'custom' : adminWindow,
      start_date: start_date || undefined,
      end_date: end_date || undefined,
      provider,
      observedAt: new Date().toISOString(),
      ...data,
    };
  }

  async listAccounts({
    page = 1,
    limit = 20,
    q = '',
    provider = '',
    status = '',
    group = '',
    account_type = '',
    include_runtime = '1',
    include_revenue = '1',
  }: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const vendor = this.isVendor();
    const qs = this.buildQuery({
      page,
      limit,
      q,
      provider,
      status,
      group,
      account_type,
      include_runtime,
    });

    const accountsReq = this.request(`${this.accountsPrefix()}${qs}`);
    const revenueReq =
      include_revenue === '1'
        ? this.request(
            vendor
              ? `/vendor/account-revenue${this.buildQuery({ provider, account_type, group })}`
              : `/account-revenue${this.buildQuery({ provider })}`,
          ).catch(() => null)
        : Promise.resolve(null);

    const [accountsRes, revenueRes] = await Promise.all([accountsReq, revenueReq]);

    const items = Array.isArray(accountsRes?.items)
      ? accountsRes.items
      : Array.isArray(accountsRes)
        ? accountsRes
        : [];
    const total = Number(accountsRes?.total ?? items.length);
    let runtimeStatuses = accountsRes?.runtime_statuses || {};

    if (include_runtime === '1' && items.length && Object.keys(runtimeStatuses).length === 0) {
      const ids = items.map((a: any) => a.id).filter(Boolean).join(',');
      if (ids) {
        try {
          runtimeStatuses =
            (await this.request(
              `${vendor ? '/vendor/account-runtime-status' : '/account-runtime-status'}?ids=${encodeURIComponent(ids)}`,
            )) || {};
        } catch {
          runtimeStatuses = {};
        }
      }
    }

    const revenueMap: Record<string, any> = {};
    const revList = Array.isArray(revenueRes)
      ? revenueRes
      : Array.isArray(revenueRes?.items)
        ? revenueRes.items
        : [];
    for (const row of revList) {
      if (row?.account_id) {
        revenueMap[row.account_id] = row;
      }
    }

    return {
      role: this.getActiveMeta()?.role || 'admin',
      page: Number(page) || 1,
      limit: Number(limit) || 20,
      total,
      items: items.map((acc: any) => ({
        ...acc,
        runtime: runtimeStatuses[acc.id] || null,
        revenue: revenueMap[acc.id] || null,
      })),
    };
  }

  async patchAccountStatus(id: string, { status, revision }: { status?: string; revision?: number } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    if (!status) throw new UpstreamError('缺少目标状态 (status)', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status, revision: Number(revision ?? 0) },
      timeoutMs: 20000,
    });
  }

  async refreshAccountAuth(id: string, { revision }: { revision?: number } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}/auth/refresh`, {
      method: 'POST',
      body: { revision: Number(revision ?? 0) },
      timeoutMs: 45000,
    });
  }

  async probeAccountQuota(id: string) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}/probe-quota`, {
      method: 'POST',
      body: {},
      timeoutMs: 45000,
    });
  }

  async deleteAccount(id: string, { revision }: { revision?: number } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: { revision: Number(revision ?? 0) },
      timeoutMs: 20000,
    });
  }

  /**
   * 通用受控并发批处理执行器：单条失败不中断整批，错误信息统一脱敏
   */
  private async runControlledBatch<Item extends Record<string, any>, T>(
    items: Item[] | undefined,
    opts: { emptyMessage: string; missingIdMessage: string; actionLabel: string },
    executor: (item: Item, id: string) => Promise<T>,
  ) {
    await this.ensureAuthenticated();
    if (!Array.isArray(items) || items.length === 0) {
      throw new UpstreamError(opts.emptyMessage, 400);
    }

    const CONCURRENCY = 5;
    const results: Array<{ id: string; ok: boolean; data?: T; error?: string }> = new Array(items.length);
    let cursor = 0;

    const worker = async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        const item = items[idx] || ({} as Item);
        const id = String(item?.id || '').trim();
        if (!id) {
          results[idx] = { id: '', ok: false, error: opts.missingIdMessage };
          continue;
        }
        try {
          const data = await executor(item, id);
          results[idx] = { id, ok: true, data };
        } catch (err) {
          const rawMsg = err instanceof Error ? err.message : String(err || `${opts.actionLabel}失败`);
          results[idx] = {
            id,
            ok: false,
            error: redactSensitiveText(rawMsg) || `${opts.actionLabel}失败`,
          };
        }
      }
    };

    const workerCount = Math.min(CONCURRENCY, items.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    const succeeded = results.filter((r) => r.ok).length;
    return {
      total: items.length,
      succeeded,
      failed: items.length - succeeded,
      results,
    };
  }

  /**
   * 账号批量操作共享执行器：受控并发逐条调用上游并汇总成功/失败明细，单条失败不中断整批
   */
  private async runAccountBatch<T>(
    items: Array<{ id: string; revision?: number }> | undefined,
    actionLabel: string,
    executor: (item: { id: string; revision?: number }) => Promise<T>,
  ) {
    return this.runControlledBatch(
      items,
      {
        emptyMessage: '缺少批量操作账号列表 (items)',
        missingIdMessage: '缺少账号 ID',
        actionLabel,
      },
      (item, id) => executor({ id, revision: item?.revision }),
    );
  }

  async batchPatchAccountStatus({
    items,
    status,
  }: {
    items?: Array<{ id: string; revision?: number }>;
    status?: string;
  } = {}) {
    if (status !== 'ready' && status !== 'paused') {
      throw new UpstreamError("目标状态仅支持 'ready' 或 'paused'", 400);
    }
    return this.runAccountBatch(items, '更新账号状态', (item) =>
      this.patchAccountStatus(item.id, { status, revision: item.revision }),
    );
  }

  async batchRefreshAccountAuth({ items }: { items?: Array<{ id: string; revision?: number }> } = {}) {
    return this.runAccountBatch(items, '刷新账号授权', (item) =>
      this.refreshAccountAuth(item.id, { revision: item.revision }),
    );
  }

  async batchDeleteAccounts({ items }: { items?: Array<{ id: string; revision?: number }> } = {}) {
    return this.runAccountBatch(items, '删除账号', (item) =>
      this.deleteAccount(item.id, { revision: item.revision }),
    );
  }

  /**
   * 分页查询已归档账号及历史计费汇总：非 vendor 遇到 404 时平滑降级为空列表
   */
  async listArchivedAccounts({
    page = 1,
    limit = 20,
  }: { page?: number | string; limit?: number | string } = {}) {
    await this.ensureAuthenticated();
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const vendor = this.isVendor();
    const qs = this.buildQuery({ page: safePage, limit: safeLimit });
    const apiPath = vendor ? `/vendor/archived-accounts${qs}` : `/archived-accounts${qs}`;

    try {
      const res = await this.request(apiPath);
      const rawItems = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      // 上游已归档接口每条记录可能返回 { account, billing } 嵌套结构，归一化拍平以兼容前端表格展示
      const items = rawItems.map((item: any) => {
        if (!item || typeof item !== 'object') return item;
        const account = item.account && typeof item.account === 'object' ? item.account : null;
        const billing = item.billing && typeof item.billing === 'object' ? item.billing : null;
        if (!account && !billing) return item;
        return {
          ...item,
          ...(account || {}),
          ...(billing ? { billing } : {}),
          requests: item.requests ?? billing?.requests ?? 0,
          succeeded: item.succeeded ?? billing?.succeeded ?? 0,
          failed: item.failed ?? billing?.failed ?? 0,
          estimated_amount: item.estimated_amount ?? billing?.estimated_amount ?? 0,
          billed_amount: item.billed_amount ?? billing?.billed_amount ?? 0,
          vendor_amount: item.vendor_amount ?? billing?.vendor_amount ?? 0,
        };
      });
      const total = Number(res?.total ?? items.length);
      return {
        items,
        summary: res?.summary ?? null,
        total,
        page: Number(res?.page ?? safePage) || safePage,
        limit: Number(res?.limit ?? safeLimit) || safeLimit,
      };
    } catch (err) {
      if (!vendor && err instanceof UpstreamError && err.status === 404) {
        return {
          items: [],
          summary: null,
          total: 0,
          page: safePage,
          limit: safeLimit,
        };
      }
      throw err;
    }
  }

  /**
   * 批量归档账号：直接透传上游 bulk-archive 协议
   */
  async bulkArchiveAccounts(
    input: { items?: Array<{ id: string; revision?: number }> } | Array<{ id: string; revision?: number }> = {},
  ) {
    await this.ensureAuthenticated();
    const list = Array.isArray(input) ? input : input?.items;
    if (!Array.isArray(list) || list.length === 0) {
      throw new UpstreamError('缺少批量归档账号列表 (items)', 400);
    }
    const items = list
      .map((item) => ({
        id: String(item?.id || '').trim(),
        revision: Number(item?.revision ?? 0),
      }))
      .filter((item) => item.id);
    if (items.length === 0) {
      throw new UpstreamError('缺少有效账号 ID', 400);
    }
    return this.request(`${this.accountsPrefix()}/bulk-archive`, {
      method: 'POST',
      body: { items },
      timeoutMs: 30000,
    });
  }

  /**
   * 更换/绑定单账号代理节点
   */
  async assignAccountProxy(
    id: string,
    { revision, proxy_id, proxy_revision }: { revision?: number; proxy_id?: string; proxy_revision?: number } = {},
  ) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    const proxyId = String(proxy_id ?? '').trim();
    if (!proxyId) throw new UpstreamError('缺少代理 ID (proxy_id)', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}/proxy`, {
      method: 'PUT',
      body: {
        revision: Number(revision ?? 0),
        proxy_id: proxyId,
        proxy_revision: Number(proxy_revision ?? 0),
      },
      timeoutMs: 20000,
    });
  }

  private normalizeVendorGroups(groups: unknown): string[] {
    if (Array.isArray(groups)) {
      return [...new Set(groups.map((g) => String(g).trim()).filter(Boolean))];
    }
    if (typeof groups === 'string') {
      return [
        ...new Set(
          groups
            .split(/[,，\n]/)
            .map((g) => g.trim())
            .filter(Boolean),
        ),
      ];
    }
    return [];
  }

  private buildVendorPayload(input: Record<string, any> = {}, { isUpdate = false }: { isUpdate?: boolean } = {}) {
    const username = String(input.username || '').trim();
    const name = String(input.name || '').trim();
    const password = typeof input.password === 'string' ? input.password : '';

    if (!isUpdate) {
      if (!username) throw new UpstreamError('请填写登录名 (username)', 400);
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.@+-]{2,63}$/.test(username)) {
        throw new UpstreamError(
          '登录名格式不正确：需为 3–64 位，以字母或数字开头，仅支持字母、数字及 _ . @ + -',
          400,
        );
      }
      if (!password || password.length < 6 || password.length > 72) {
        throw new UpstreamError('新增供应商必须设置 6–72 位登录密码', 400);
      }
    } else {
      if (!username) throw new UpstreamError('缺少供应商登录名 (username)', 400);
      if (password && (password.length < 6 || password.length > 72)) {
        throw new UpstreamError('密码长度需为 6–72 位（留空则保持原密码不变）', 400);
      }
    }

    if (!name || name.length > 80) {
      throw new UpstreamError('供应商名称不能为空且不能超过 80 个字符', 400);
    }

    const vendorActor = this.isVendor() ? this.getActiveMeta()?.vendor || null : null;
    const validLevels = new Set(['agent', 'manager', 'standard']);
    let level = String(input.level || '').trim().toLowerCase();
    if (!validLevels.has(level)) {
      level = 'standard';
    }

    let parentId = typeof input.parent_id === 'string' ? input.parent_id.trim() : '';
    let settlementRate =
      input.settlement_rate !== undefined && input.settlement_rate !== null && String(input.settlement_rate).trim() !== ''
        ? String(input.settlement_rate).trim()
        : '0';

    if (vendorActor) {
      if (vendorActor.level === 'standard') {
        throw new UpstreamError('当前供应商为子供应商，无权管理下级供应商', 403);
      }
      if (!isUpdate) {
        parentId = vendorActor.id;
        if (vendorActor.level === 'manager') {
          level = 'standard';
        } else if (level === 'agent') {
          level = 'manager';
        }
      } else {
        parentId = parentId || vendorActor.id;
        if (vendorActor.level === 'manager' && level === 'agent') {
          level = 'standard';
        }
      }
      settlementRate =
        input.settlement_rate !== undefined && input.settlement_rate !== null && String(input.settlement_rate).trim() !== ''
          ? String(input.settlement_rate).trim()
          : '0';
    } else if (level === 'agent') {
      parentId = '';
    }

    return {
      revision: Number(input.revision ?? 0),
      username,
      name,
      password,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : true,
      level,
      parent_id: parentId,
      groups: this.normalizeVendorGroups(input.groups),
      settlement_rate: settlementRate,
    };
  }

  async listVendors({
    page = 1,
    limit = 20,
    q = '',
    team_id = '',
    window = 'today',
    start_date = '',
    end_date = '',
    provider = '',
    include_usage = '1',
  }: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const prefix = this.vendorsPrefix();
    const listQs = this.buildQuery({ page, limit, q, team_id });
    const timeQuery = this.buildTimeRangeQuery({ window, start_date, end_date, fallbackWindow: 'today' });
    const usageQs = this.buildQuery({ ...timeQuery, provider });

    const listReq = this.request(`${prefix}${listQs}`);
    const usageReq =
      include_usage === '1'
        ? this.request(`${prefix}/usage-summary${usageQs}`).catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.warn(
              `获取供应商用量汇总失败 (${prefix}/usage-summary): ${redactSensitiveText(msg)}`,
              'Upstream',
            );
            return null;
          })
        : Promise.resolve(null);

    const [listRes, usageRes] = await Promise.all([listReq, usageReq]);

    const items = Array.isArray(listRes?.items)
      ? listRes.items
      : Array.isArray(listRes)
        ? listRes
        : [];
    const total = Number(listRes?.total ?? items.length);

    const usageMap: Record<string, any> = {};
    for (const row of usageRes?.items || []) {
      if (row?.vendor_id) {
        usageMap[row.vendor_id] = this.normalizeVendorUsage(row);
      }
    }

    return {
      role: this.getActiveMeta()?.role || 'admin',
      can_manage: this.canManageVendors(),
      actor: this.isVendor() ? this.getActiveMeta()?.vendor || null : null,
      page: Number(listRes?.page ?? page) || 1,
      limit: Number(listRes?.limit ?? limit) || 20,
      total,
      currency: usageRes?.currency || 'USD',
      usage_window: window || 'today',
      totals: usageRes?.totals || null,
      self_direct: usageRes?.self_direct || null,
      team_options: Array.isArray(usageRes?.team_options) ? usageRes.team_options : [],
      items: items.map((v: any) => {
        const usage = usageMap[v.id] || null;
        return {
          ...v,
          accounts_count: v.accounts_count ?? usage?.accounts_count ?? null,
          usage,
        };
      }),
    };
  }

  /**
   * 归一化供应商用量汇总项：兼容上游将指标嵌套在 subtree / direct 下的结构
   */
  private normalizeVendorUsage(row: Record<string, any>) {
    const summary = row?.subtree || row?.direct || {};
    const totalAccounts = Number(row?.total_accounts ?? 0);
    const activeAccounts = Number(row?.active_accounts ?? summary?.active_accounts ?? 0);
    const directAccounts = Number(row?.direct_accounts ?? 0);
    const accountsCount =
      row?.accounts_count ??
      (totalAccounts > 0 ? totalAccounts : activeAccounts > 0 ? activeAccounts : directAccounts);

    return {
      ...row,
      accounts_count: accountsCount,
      active_accounts: activeAccounts,
      requests: Number(row?.requests ?? summary?.requests ?? 0),
      succeeded_requests: Number(row?.succeeded_requests ?? summary?.succeeded_requests ?? 0),
      input_tokens: Number(row?.input_tokens ?? summary?.input_tokens ?? 0),
      output_tokens: Number(row?.output_tokens ?? summary?.output_tokens ?? 0),
      cache_read_tokens: Number(row?.cache_read_tokens ?? summary?.cache_read_tokens ?? 0),
      cache_write_tokens: Number(row?.cache_write_tokens ?? summary?.cache_write_tokens ?? 0),
      estimated_amount: row?.estimated_amount ?? summary?.estimated_amount ?? null,
      vendor_amount: row?.vendor_amount ?? summary?.vendor_amount ?? null,
    };
  }

  async createVendor(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const payload = this.buildVendorPayload(input, { isUpdate: false });
    return this.request(this.vendorsPrefix(), {
      method: 'POST',
      body: payload,
      timeoutMs: 25000,
    });
  }

  async updateVendor(id: string, input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少供应商 ID', 400);
    const payload = this.buildVendorPayload(input, { isUpdate: true });
    return this.request(`${this.vendorsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
      timeoutMs: 25000,
    });
  }

  async deleteVendor(id: string, { revision }: { revision?: number } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少供应商 ID', 400);
    return this.request(`${this.vendorsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: { revision: Number(revision ?? 0) },
      timeoutMs: 25000,
    });
  }

  /**
   * 批量更新供应商结算比例：受控并发逐条调用 updateVendor，单条失败不中断整批
   */
  async batchUpdateVendorRate({
    items,
    settlement_rate,
  }: {
    items?: Array<Record<string, unknown>>;
    settlement_rate?: string | number;
  } = {}) {
    const rateStr =
      settlement_rate !== undefined && settlement_rate !== null ? String(settlement_rate).trim() : '';
    if (!rateStr) {
      throw new UpstreamError('缺少结算比例 (settlement_rate)', 400);
    }

    return this.runControlledBatch(
      items,
      {
        emptyMessage: '缺少批量操作供应商列表 (items)',
        missingIdMessage: '缺少供应商 ID',
        actionLabel: '更新结算比例',
      },
      (item, id) =>
        this.updateVendor(id, {
          ...item,
          settlement_rate: rateStr,
        }),
    );
  }

  /**
   * 导出供应商用量或账号日明细 CSV，并对内容做敏感信息脱敏
   */
  async exportVendorCsv(
    type: 'summary' | 'account-daily',
    query: { window?: string; start_date?: string; end_date?: string; provider?: string; team_id?: string } = {},
  ): Promise<{ filename: string; content: string }> {
    await this.ensureAuthenticated();
    const endpoint = type === 'account-daily' ? 'export-account-daily' : 'export-summary';
    const filename = type === 'account-daily' ? 'vendor-account-daily.csv' : 'vendor-summary.csv';
    const timeQuery = this.buildTimeRangeQuery({
      window: query.window,
      start_date: query.start_date,
      end_date: query.end_date,
      fallbackWindow: 'today',
    });
    const qs = this.buildQuery({
      ...timeQuery,
      provider: query.provider || '',
      team_id: query.team_id || '',
    });
    const data = await this.request(`${this.vendorsPrefix()}/${endpoint}${qs}`, {
      headers: { Accept: 'text/csv, text/plain, */*' },
      timeoutMs: 45000,
    });
    const rawText =
      typeof data === 'string'
        ? data
        : typeof data?.raw === 'string'
          ? data.raw
          : data == null
            ? ''
            : String(data);
    return {
      filename,
      content: redactSensitiveText(rawText),
    };
  }

  private normalizeAdminWindow(window: string): string {
    if (window === 'today') return '24h';
    return ['1h', '6h', '24h', '7d', '30d', '90d', 'all'].includes(window) ? window : '24h';
  }

  /**
   * 供给用量总览：vendor 并发聚合多路账单/指标接口，非 vendor 复用 analytics 与 cost-metrics
   */
  async getUsageOverview({
    window = 'today',
    start_date = '',
    end_date = '',
    provider = '',
    vendor_id = '',
  }: { window?: string; start_date?: string; end_date?: string; provider?: string; vendor_id?: string } = {}) {
    await this.ensureAuthenticated();
    const vendor = this.isVendor();
    const hasCustomRange = Boolean(String(start_date || '').trim() && String(end_date || '').trim());

    if (vendor) {
      const metricTimeQuery = this.buildTimeRangeQuery({ window, start_date, end_date, fallbackWindow: 'today' });
      const tasks: Record<string, Promise<any>> = {
        accountSummary: this.request(`/vendor/account-summary${this.buildQuery({ provider, vendor_id })}`),
        metrics: this.request(`/vendor/metrics${this.buildQuery({ ...metricTimeQuery, provider, vendor_id })}`),
        costMetrics: this.request(
          `/vendor/cost-metrics${this.buildQuery({ ...metricTimeQuery, provider, vendor_id })}`,
        ),
        billingSummary: this.request(`/vendor/billing-summary${this.buildQuery({ vendor_id })}`),
        settlements: this.request(
          `/vendor/settlements${this.buildQuery({ page: 1, limit: 25, vendor_id })}`,
        ),
      };
      const keys = Object.keys(tasks);
      const settled = await Promise.allSettled(Object.values(tasks));
      const data: Record<string, any> = {};
      keys.forEach((k, i) => {
        data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
      });
      return {
        role: 'vendor',
        window: hasCustomRange ? 'custom' : metricTimeQuery.window,
        start_date: start_date || undefined,
        end_date: end_date || undefined,
        provider,
        vendor_id,
        observedAt: new Date().toISOString(),
        ...data,
      };
    }

    const adminWindow = this.normalizeAdminWindow(window || 'today');
    const adminTimeQuery = hasCustomRange
      ? this.buildTimeRangeQuery({ start_date, end_date })
      : { window: adminWindow };
    const tasks: Record<string, Promise<any>> = {
      analytics: this.request(`/analytics${this.buildQuery({ ...adminTimeQuery, provider, vendor_id })}`),
      costMetrics: this.request(`/cost-metrics${this.buildQuery({ ...adminTimeQuery, provider, vendor_id })}`),
    };
    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const data: Record<string, any> = {};
    keys.forEach((k, i) => {
      data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
    });
    return {
      role: 'admin',
      window: hasCustomRange ? 'custom' : adminWindow,
      start_date: start_date || undefined,
      end_date: end_date || undefined,
      provider,
      vendor_id,
      observedAt: new Date().toISOString(),
      ...data,
    };
  }

  /**
   * 供给请求明细列表：非 vendor 遇到上游 404 时平滑降级为空列表
   */
  async listUsageRequests({
    window = 'today',
    start_date = '',
    end_date = '',
    provider = '',
    vendor_id = '',
    page = 1,
    limit = 25,
  }: {
    window?: string;
    start_date?: string;
    end_date?: string;
    provider?: string;
    vendor_id?: string;
    page?: number | string;
    limit?: number | string;
  } = {}) {
    await this.ensureAuthenticated();
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const vendor = this.isVendor();
    const hasCustomRange = Boolean(String(start_date || '').trim() && String(end_date || '').trim());
    const effectiveWindow = vendor ? window || 'today' : this.normalizeAdminWindow(window || 'today');
    const timeQuery = hasCustomRange
      ? this.buildTimeRangeQuery({ start_date, end_date })
      : { window: effectiveWindow };
    const qs = this.buildQuery({
      ...timeQuery,
      provider,
      vendor_id,
      page: safePage,
      limit: safeLimit,
    });
    const apiPath = vendor ? `/vendor/requests${qs}` : `/requests${qs}`;

    try {
      const res = await this.request(apiPath);
      const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      const total = Number(res?.total ?? items.length);
      return {
        items,
        total,
        page: Number(res?.page ?? safePage) || safePage,
        limit: Number(res?.limit ?? safeLimit) || safeLimit,
      };
    } catch (err) {
      if (!vendor && err instanceof UpstreamError && err.status === 404) {
        return {
          items: [],
          total: 0,
          page: safePage,
          limit: safeLimit,
        };
      }
      throw err;
    }
  }

  /**
   * 递归脱敏代理条目中的 URL 凭据与敏感字段，防止明文用户名/密码泄露
   */
  private sanitizeProxyValue(value: unknown, depth = 0): unknown {
    if (depth > 5) return '[TRUNCATED]';
    if (typeof value === 'string') {
      return redactSensitiveText(value);
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.sanitizeProxyValue(item, depth + 1));
    }
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) {
        if (/^(?:password|pass|secret|token|auth|credential|credentials)$/i.test(k) && v !== null && v !== undefined && String(v) !== '') {
          out[k] = '[REDACTED]';
        } else {
          out[k] = this.sanitizeProxyValue(v, depth + 1);
        }
      }
      return out;
    }
    return value;
  }

  /**
   * 代理节点列表：优先走分页搜索接口，遇到 404 时降级到基础列表，并脱敏代理 URL 中的凭据
   */
  async listProxies({
    q = '',
    protocol = '',
    status = '',
    grade = '',
    sort = 'created_at',
    order = 'desc',
    page = 1,
    limit = 25,
  }: {
    q?: string;
    protocol?: string;
    status?: string;
    grade?: string;
    sort?: string;
    order?: string;
    page?: number | string;
    limit?: number | string;
  } = {}) {
    await this.ensureAuthenticated();
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const prefix = this.proxiesPrefix();
    const searchQs = this.buildQuery({
      q,
      protocol,
      status,
      grade,
      sort,
      order,
      page: safePage,
      limit: safeLimit,
    });

    let res: any;
    try {
      res = await this.request(`${prefix}/search${searchQs}`);
    } catch (err) {
      if (err instanceof UpstreamError && err.status === 404) {
        const fallbackQs = this.buildQuery({
          page: safePage,
          limit: safeLimit,
          q,
          protocol,
          status,
        });
        res = await this.request(`${prefix}${fallbackQs}`);
      } else {
        throw err;
      }
    }

    const rawItems = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
    const items = rawItems.map((item: unknown) => this.sanitizeProxyValue(item));
    const total = Number(res?.total ?? items.length);
    return {
      items,
      total,
      page: Number(res?.page ?? safePage) || safePage,
      limit: Number(res?.limit ?? safeLimit) || safeLimit,
    };
  }

  /**
   * 预检代理文本连通性与评分，返回结果同样做凭据脱敏
   */
  async inspectProxies(body: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const text = String(body?.text ?? '').trim();
    if (!text) {
      throw new UpstreamError('缺少待检测代理文本 (text)', 400);
    }
    const payload: Record<string, unknown> = {
      text,
      default_protocol: String(body?.default_protocol || 'socks5').trim() || 'socks5',
    };
    if (Array.isArray(body?.saved_proxies)) {
      payload.saved_proxies = body.saved_proxies;
    }
    const res = await this.request(`${this.proxiesPrefix()}/inspect`, {
      method: 'POST',
      body: payload,
      timeoutMs: 60000,
    });
    return this.sanitizeProxyValue(res);
  }

  /**
   * 批量导入代理节点，返回结果做凭据脱敏
   */
  async importProxies(body: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const text = String(body?.text ?? '').trim();
    if (!text) {
      throw new UpstreamError('缺少待导入代理文本 (text)', 400);
    }
    const payload: Record<string, unknown> = {
      text,
      commit: body?.commit !== undefined ? Boolean(body.commit) : true,
    };
    if (body?.force !== undefined) {
      payload.force = Boolean(body.force);
    }
    const res = await this.request(`${this.proxiesPrefix()}/import`, {
      method: 'POST',
      body: payload,
      timeoutMs: 60000,
    });
    return this.sanitizeProxyValue(res);
  }

  /**
   * 单条代理质量检查
   */
  async checkProxy(id: string, body: { revision?: number; quality?: boolean } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少代理 ID', 400);
    const res = await this.request(`${this.proxiesPrefix()}/${encodeURIComponent(id)}/check`, {
      method: 'POST',
      body: {
        revision: Number(body?.revision ?? 0),
        quality: body?.quality !== undefined ? Boolean(body.quality) : true,
      },
      timeoutMs: 45000,
    });
    return this.sanitizeProxyValue(res);
  }

  /**
   * 批量删除代理节点
   */
  async batchDeleteProxies(
    input: { items?: Array<{ id: string; revision?: number }> } | Array<{ id: string; revision?: number }> = {},
  ) {
    await this.ensureAuthenticated();
    const list = Array.isArray(input) ? input : input?.items;
    if (!Array.isArray(list) || list.length === 0) {
      throw new UpstreamError('缺少批量删除代理列表 (items)', 400);
    }
    const items = list
      .map((item) => ({
        id: String(item?.id || '').trim(),
        revision: Number(item?.revision ?? 0),
      }))
      .filter((item) => item.id);
    if (items.length === 0) {
      throw new UpstreamError('缺少有效代理 ID', 400);
    }
    return this.request(`${this.proxiesPrefix()}/batch-delete`, {
      method: 'POST',
      body: { items },
      timeoutMs: 30000,
    });
  }
}
