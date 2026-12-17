import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AppLoggerService } from '../common/logger.service.js';
import { UpstreamError } from '../common/app-exception.filter.js';
import { repoRoot } from '../env.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  _retried?: boolean;
}

@Injectable()
export class SupplyHubService implements OnModuleInit, OnModuleDestroy {
  private readonly baseUrl: string;
  private readonly username: string;
  private readonly password: string;
  private readonly keepaliveIntervalMin: number;
  private readonly tokenStorePath: string;

  private token = '';
  private me: Record<string, any> | null = null;
  private lastLoginAt: string | null = null;
  private lastError: string | null = null;
  private loginPromise: Promise<Record<string, any>> | null = null;
  private keepaliveTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly logger: AppLoggerService) {
    this.baseUrl = (process.env.SUPPLYHUB_BASE_URL || 'https://apihub.nicoai.store').replace(/\/+$/, '');
    this.username = (process.env.SUPPLYHUB_USERNAME || '').trim();
    this.password = process.env.SUPPLYHUB_PASSWORD || '';
    this.keepaliveIntervalMin = Number(process.env.KEEPALIVE_INTERVAL_MIN ?? 30);
    const tokenPath = process.env.SUPPLYHUB_TOKEN_STORE_PATH ?? '.supplyhub-token.json';
    this.tokenStorePath = tokenPath ? path.resolve(repoRoot, tokenPath) : '';

    this.loadTokenFromDisk();
  }

  async onModuleInit() {
    if (!this.isConfigured()) {
      this.logger.warn('SUPPLYHUB_USERNAME / SUPPLYHUB_PASSWORD 尚未配置，跳过初始登录', 'SupplyHub');
      return;
    }
    try {
      await this.ensureAuthenticated();
    } catch (err) {
      this.logger.error(`初始化登录 Supply Hub 失败: ${(err as Error).message}`, undefined, 'SupplyHub');
    }
    this.startKeepalive();
  }

  onModuleDestroy() {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.username && this.password);
  }

  private loadTokenFromDisk() {
    if (!this.tokenStorePath) return;
    try {
      if (!fs.existsSync(this.tokenStorePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.tokenStorePath, 'utf8'));
      if (raw.baseUrl !== this.baseUrl || raw.username !== this.username) return;
      if (typeof raw.token === 'string' && raw.token.length > 0) {
        this.token = raw.token;
      }
      if (raw.lastLoginAt) {
        this.lastLoginAt = raw.lastLoginAt;
      }
    } catch {
      // 忽略损坏的缓存文件
    }
  }

  private saveTokenToDisk() {
    if (!this.tokenStorePath) return;
    try {
      const payload = {
        baseUrl: this.baseUrl,
        username: this.username,
        token: this.token,
        lastLoginAt: this.lastLoginAt,
      };
      fs.writeFileSync(this.tokenStorePath, JSON.stringify(payload, null, 2), 'utf8');
    } catch (err) {
      this.logger.warn(`持久化 Supply Hub Token 失败: ${(err as Error).message}`, 'SupplyHub');
    }
  }

  private clearToken() {
    this.token = '';
    this.me = null;
    this.saveTokenToDisk();
  }

  private buildHeaders(hasBody = false, extra: Record<string, string> = {}): Record<string, string> {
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
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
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
    if (!data) return `Supply Hub 返回 HTTP ${status}`;
    if (typeof data === 'string') return data;
    if (data.error?.message) return data.error.message;
    if (typeof data.error === 'string') return data.error;
    if (data.message) return data.message;
    if (data.detail) return typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
    if (data.raw) return data.raw.slice(0, 300);
    return `Supply Hub 返回 HTTP ${status}`;
  }

  private async rawFetch(
    apiPath: string,
    { method = 'GET', body, headers = {}, timeoutMs = 45000 }: RequestOptions = {},
  ) {
    const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
    const url = `${this.baseUrl}/api/v1${cleanPath}`;
    const hasBody = body !== undefined && body !== null;
    const res = await fetch(url, {
      method,
      headers: this.buildHeaders(hasBody, headers),
      body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await this.parseResponse(res);
    return { res, data };
  }

  async login(): Promise<Record<string, any>> {
    if (!this.isConfigured()) {
      const msg = '请先在 .env 中配置 SUPPLYHUB_USERNAME 和 SUPPLYHUB_PASSWORD';
      this.lastError = msg;
      throw new UpstreamError(msg, 503);
    }

    if (this.loginPromise) {
      return this.loginPromise;
    }

    this.loginPromise = (async () => {
      try {
        this.clearToken();
        const { res, data } = await this.rawFetch('/auth/login', {
          method: 'POST',
          body: {
            username: this.username,
            password: this.password,
          },
          timeoutMs: 20000,
        });

        if (!res.ok || !data?.token) {
          const msg = `Supply Hub 登录失败 (${res.status}): ${this.extractErrorMessage(data, res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, res.status === 401 ? 502 : res.status || 502, data);
        }

        this.token = data.token;
        const me = await this.rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (!me.res.ok) {
          const msg = `Supply Hub 校验 /api/v1/me 失败 (${me.res.status}): ${this.extractErrorMessage(me.data, me.res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, 502, me.data);
        }

        this.me = me.data || {};
        this.lastLoginAt = new Date().toISOString();
        this.lastError = null;
        this.saveTokenToDisk();
        this.logger.log(
          `已登录 "${this.username}" (角色: ${this.me?.user?.role || 'unknown'}, nevermore_bound: ${Boolean(this.me?.user?.nevermore_bound)})`,
          'SupplyHub',
        );
        return this.me;
      } finally {
        this.loginPromise = null;
      }
    })();

    return this.loginPromise;
  }

  async ensureAuthenticated(): Promise<Record<string, any>> {
    if (!this.isConfigured()) {
      throw new UpstreamError('请先在 .env 中配置 SUPPLYHUB_USERNAME 和 SUPPLYHUB_PASSWORD', 503);
    }

    if (this.token && this.me) {
      return this.me;
    }

    if (this.token && !this.me) {
      try {
        const { res, data } = await this.rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (res.ok && data) {
          this.me = data;
          this.lastError = null;
          this.logger.log(
            `已恢复缓存 Token "${this.username}" (角色: ${this.me?.user?.role || 'unknown'})`,
            'SupplyHub',
          );
          return this.me;
        }
      } catch {
        // 缓存 Token 失效则重新登录
      }
    }

    return this.login();
  }

  async request(apiPath: string, opts: RequestOptions = {}): Promise<any> {
    await this.ensureAuthenticated();

    let { res, data } = await this.rawFetch(apiPath, opts);

    if (res.status === 401 && !opts._retried) {
      this.logger.warn(`接口 ${apiPath} 返回 401，正在刷新 Token 并重试...`, 'SupplyHub');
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
          this.me = data || this.me;
          this.lastError = null;
        } else if (res.status === 401) {
          this.logger.log('保活检测到 Token 过期，正在重新登录...', 'SupplyHub');
          await this.login();
        }
      } catch (err) {
        this.lastError = (err as Error).message;
        this.logger.warn(`保活检查异常: ${(err as Error).message}`, 'SupplyHub');
      }
    }, intervalMs);
    this.keepaliveTimer.unref();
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

  async getStatus({ verify = false }: { verify?: boolean } = {}) {
    if (!this.isConfigured()) {
      return {
        configured: false,
        connected: false,
        baseUrl: this.baseUrl,
        username: '',
        role: null,
        nevermoreBound: false,
        nevermoreStaged: false,
        lastLoginAt: null,
        error: '请先在 .env 中填写 SUPPLYHUB_USERNAME 和 SUPPLYHUB_PASSWORD',
      };
    }

    if (verify || !this.me) {
      try {
        await this.ensureAuthenticated();
      } catch (err) {
        return {
          configured: true,
          connected: false,
          baseUrl: this.baseUrl,
          username: this.username,
          role: null,
          nevermoreBound: false,
          nevermoreStaged: false,
          lastLoginAt: this.lastLoginAt,
          error: (err as Error).message,
        };
      }
    }

    const user = this.me?.user || {};
    return {
      configured: true,
      connected: Boolean(this.token && this.me),
      baseUrl: this.baseUrl,
      username: user.username || this.username,
      name: user.name || '',
      role: user.role || 'supplier',
      nevermoreBound: Boolean(user.nevermore_bound),
      nevermoreStaged: Boolean(user.nevermore_staged),
      permissions: this.me?.permissions || [],
      lastLoginAt: this.lastLoginAt,
      error: this.lastError,
    };
  }

  async getNevermoreOptions({ refresh = false }: { refresh?: boolean } = {}) {
    await this.ensureAuthenticated();
    const [optsRes, proxiesRes] = await Promise.allSettled([
      this.request(`/nevermore/options${refresh ? '?refresh=1' : ''}`),
      this.request('/nevermore/proxies'),
    ]);

    const raw = optsRes.status === 'fulfilled' ? optsRes.value || {} : {};
    const proxiesRaw = proxiesRes.status === 'fulfilled' ? proxiesRes.value : null;

    const vendors = Array.isArray(raw.vendors?.items)
      ? raw.vendors.items
      : Array.isArray(raw.vendors)
        ? raw.vendors
        : [];
    const batches: Array<Record<string, any>> = [];
    const seenBatch = new Set();
    for (const v of vendors) {
      const list = [...(v.batches || []), ...(v.vendor_batches || [])];
      for (const b of list) {
        const id = b.id || b.batch_id;
        if (!id || seenBatch.has(id)) continue;
        seenBatch.add(id);
        batches.push({
          id,
          display_name: b.display_name || b.name || b.code || id,
          code: b.code || '',
          commercial_type: b.commercial_type || b.commercialType || '',
          status: b.status || '',
        });
      }
    }

    const templatesRaw = Array.isArray(raw.templates?.items)
      ? raw.templates.items
      : Array.isArray(raw.templates)
        ? raw.templates
        : [];
    const templates = templatesRaw.map((t: any) => ({
      template_key: t.template_key,
      revision: t.revision ?? 0,
      name: t.name || t.template_key,
      enabled: t.enabled !== false,
      client_type: t.client_type || t.clientType || '',
      kind: t.kind || '',
      credential_types: Array.isArray(t.credential_types) ? t.credential_types : [],
    }));

    const proxies = Array.isArray(proxiesRaw?.items)
      ? proxiesRaw.items
      : Array.isArray(proxiesRaw)
        ? proxiesRaw
        : [];

    return {
      batches,
      templates,
      proxies,
      vendors,
      raw,
    };
  }

  async getNevermoreDashboard() {
    await this.ensureAuthenticated();
    const tasks: Record<string, Promise<any>> = {
      status: this.request('/nevermore/status?warm=1'),
      dashboard: this.request('/nevermore/dashboard'),
      capacity: this.request('/nevermore/accounts/capacity'),
      metrics: this.request('/platforms/nevermore-metrics'),
    };
    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const data: Record<string, any> = {};
    keys.forEach((k, i) => {
      data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
    });
    return {
      observedAt: new Date().toISOString(),
      ...data,
    };
  }

  async listNevermoreAccounts({
    limit = 20,
    offset = 0,
    client_type = '',
    q = '',
    status = '',
    include_amounts = '1',
  }: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const qs = this.buildQuery({
      limit,
      offset,
      client_type,
      q,
      status,
      include_amounts,
    });
    const res = await this.request(`/nevermore/accounts${qs}`);
    const items = Array.isArray(res?.items) ? res.items : [];

    if (include_amounts === '1' && !res?.amounts_included && items.length) {
      const ids = items.map((a: any) => a.account_id || a.id).filter(Boolean).join(',');
      if (ids) {
        try {
          const amtRes = await this.request(
            `/nevermore/accounts-amounts?account_ids=${encodeURIComponent(ids)}`,
          );
          const amtMap = amtRes?.items || {};
          for (const item of items) {
            const key = item.account_id || item.id;
            if (key && amtMap[key]) {
              item.amounts = amtMap[key];
            }
          }
        } catch {
          // 非致命错误，忽略
        }
      }
    }

    return {
      total: Number(res?.total ?? items.length),
      limit: Number(limit) || 20,
      offset: Number(offset) || 0,
      items,
      amounts_queried_at: res?.amounts_queried_at || null,
    };
  }

  async precheckBatchJob({ accounts_text, client_type = 'antigravity' }: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    if (!accounts_text || !String(accounts_text).trim()) {
      throw new UpstreamError('批量账号内容不能为空', 400);
    }
    const text = String(accounts_text).trim();
    return this.request('/nevermore/batch-jobs/precheck', {
      method: 'POST',
      body: {
        accounts_text: text,
        accountsText: text,
        client_type,
      },
      timeoutMs: 30000,
    });
  }

  async createBatchJob(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    if (!input.batch_id) throw new UpstreamError('请选择供应批次 (batch_id)', 400);
    if (!input.client_template?.template_key) {
      throw new UpstreamError('请选择客户端模板 (client_template)', 400);
    }
    if (!input.accounts_text || !String(input.accounts_text).trim()) {
      throw new UpstreamError('批量账号内容不能为空', 400);
    }

    const body: Record<string, any> = {
      request_id: input.request_id || crypto.randomUUID(),
      batch_id: input.batch_id,
      client_template: {
        template_key: input.client_template.template_key,
        revision: Number(input.client_template.revision ?? 0),
      },
      concurrency: Math.max(1, Number(input.concurrency || 3)),
      clean_on_failure: input.clean_on_failure !== false,
      source_name: (input.source_name || `uploader-${Date.now()}`).trim(),
      accounts_text: String(input.accounts_text).trim(),
    };
    if (input.proxy_mode) body.proxy_mode = input.proxy_mode;
    if (input.proxy_country) body.proxy_country = input.proxy_country;

    return this.request('/nevermore/batch-jobs', {
      method: 'POST',
      body,
      timeoutMs: 60000,
    });
  }

  async listBatchJobs({ limit = 20, offset = 0 }: { limit?: number | string; offset?: number | string } = {}) {
    await this.ensureAuthenticated();
    return this.request(`/nevermore/batch-jobs${this.buildQuery({ limit, offset })}`);
  }

  async getBatchJobRows(jobId: string) {
    await this.ensureAuthenticated();
    if (!jobId) throw new UpstreamError('缺少批量任务 ID', 400);
    return this.request(`/nevermore/batch-jobs/${encodeURIComponent(jobId)}/rows`);
  }

  async stopBatchJob(jobId: string) {
    await this.ensureAuthenticated();
    if (!jobId) throw new UpstreamError('缺少批量任务 ID', 400);
    return this.request(`/nevermore/batch-jobs/${encodeURIComponent(jobId)}/stop`, {
      method: 'POST',
      body: {},
    });
  }

  async selfLoginStart(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    if (!input.batch_id) throw new UpstreamError('请选择供应批次 (batch_id)', 400);
    if (!input.client_template?.template_key) {
      throw new UpstreamError('请选择客户端模板 (client_template)', 400);
    }

    const body: Record<string, any> = {
      request_id: input.request_id || crypto.randomUUID(),
      account_serial: input.account_serial || `sl-${Date.now().toString().slice(-6)}`,
      client_template: {
        template_key: input.client_template.template_key,
        revision: Number(input.client_template.revision ?? 0),
      },
      batch_id: input.batch_id,
      account_identifier: (input.account_identifier || '').trim(),
      proxy_mode: input.proxy_mode || 'PLATFORM',
    };
    if (input.reference_ip) body.reference_ip = input.reference_ip.trim();
    if (input.proxy_id) body.proxy_id = input.proxy_id;
    if (input.random_proxy !== undefined) body.random_proxy = Boolean(input.random_proxy);
    if (input.proxy_url) body.proxy_url = input.proxy_url.trim();
    if (input.credential_type) body.credential_type = input.credential_type;
    if (input.antigravity_account?.refresh_token) {
      body.antigravity_account = {
        email: (input.antigravity_account.email || '').trim(),
        refresh_token: input.antigravity_account.refresh_token.trim(),
      };
    }

    return this.request('/nevermore/self-login/start', {
      method: 'POST',
      body,
      timeoutMs: 60000,
    });
  }

  async selfLoginAuthStart(deliveryId: string, { reauth = false }: { reauth?: boolean } = {}) {
    await this.ensureAuthenticated();
    if (!deliveryId) throw new UpstreamError('缺少 delivery_id', 400);
    return this.request(`/nevermore/self-login/${encodeURIComponent(deliveryId)}/auth-start`, {
      method: 'POST',
      body: { reauth: Boolean(reauth) },
      timeoutMs: 45000,
    });
  }

  async selfLoginCallback(deliveryId: string, { callback, reauth = false }: { callback?: string; reauth?: boolean } = {}) {
    await this.ensureAuthenticated();
    if (!deliveryId) throw new UpstreamError('缺少 delivery_id', 400);
    if (!callback || !String(callback).trim()) {
      throw new UpstreamError('请填写回调链接或授权码', 400);
    }
    return this.request(`/nevermore/self-login/${encodeURIComponent(deliveryId)}/callback`, {
      method: 'POST',
      body: {
        callback: String(callback).trim(),
        reauth: Boolean(reauth),
      },
      timeoutMs: 60000,
    });
  }

  async selfLoginStatus(deliveryId: string, { reauth = false }: { reauth?: boolean } = {}) {
    await this.ensureAuthenticated();
    if (!deliveryId) throw new UpstreamError('缺少 delivery_id', 400);
    return this.request(
      `/nevermore/self-login/${encodeURIComponent(deliveryId)}/status${reauth ? '?reauth=1' : ''}`,
    );
  }

  async selfLoginAbandon(deliveryId: string) {
    await this.ensureAuthenticated();
    if (!deliveryId) throw new UpstreamError('缺少 delivery_id', 400);
    return this.request(`/nevermore/self-login/${encodeURIComponent(deliveryId)}/abandon`, {
      method: 'POST',
      body: {},
    });
  }

  async listDeliveries({ limit = 20, offset = 0, q = '', state = '' }: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    return this.request(
      `/nevermore/deliveries${this.buildQuery({ limit, offset, q, state })}`,
    );
  }

  async createDelivery(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    if (!input.batch_id) throw new UpstreamError('请选择供应批次 (batch_id)', 400);
    if (!input.client_template?.template_key) {
      throw new UpstreamError('请选择客户端模板 (client_template)', 400);
    }
    if (!input.account_identifier || !String(input.account_identifier).trim()) {
      throw new UpstreamError('请填写账号标识（邮箱或用户名）', 400);
    }
    const m = input.materials || {};
    return this.request('/nevermore/deliveries', {
      method: 'POST',
      body: {
        client_template: {
          template_key: input.client_template.template_key,
          revision: Number(input.client_template.revision ?? 0),
        },
        batch_id: input.batch_id,
        account_identifier: String(input.account_identifier).trim(),
        materials: {
          password: (m.password || '').trim(),
          recovery_email: (m.recovery_email || '').trim(),
          two_factor: (m.two_factor || '').trim(),
          session_key: (m.session_key || '').trim(),
          proxy_material: (m.proxy_material || '').trim(),
          supplement: (m.supplement || '').trim(),
        },
        submit: input.submit !== false,
      },
      timeoutMs: 45000,
    });
  }

  async rtExtractorAuthUrl() {
    await this.ensureAuthenticated();
    return this.request('/rt-extractor/auth-url');
  }

  async rtExtractorExchange({ callback_url, redirect_uri }: { callback_url?: string; redirect_uri?: string } = {}) {
    await this.ensureAuthenticated();
    if (!callback_url || !String(callback_url).trim()) {
      throw new UpstreamError('请粘贴 Google 授权回调链接', 400);
    }
    const body: Record<string, string> = { callback_url: String(callback_url).trim() };
    if (redirect_uri) body.redirect_uri = String(redirect_uri).trim();
    return this.request('/rt-extractor/exchange', {
      method: 'POST',
      body,
      timeoutMs: 30000,
    });
  }

  async rtExtractorRecords() {
    await this.ensureAuthenticated();
    return this.request('/rt-extractor/records');
  }

  async getNewApiDashboard({ hours = 24 }: { hours?: number | string } = {}) {
    await this.ensureAuthenticated();
    const tasks: Record<string, Promise<any>> = {
      overview: this.request('/platforms/overview'),
      sites: this.request('/sites'),
      channels: this.request('/channels'),
      resources: this.request('/resources'),
      tasks: this.request('/tasks'),
      usage: this.request(`/usage${this.buildQuery({ hours })}`),
    };
    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const data: Record<string, any> = {};
    keys.forEach((k, i) => {
      data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
    });
    return {
      observedAt: new Date().toISOString(),
      hours: Number(hours) || 24,
      ...data,
    };
  }

  async getNewApiOptions(protocol = 'openai') {
    await this.ensureAuthenticated();
    return this.request(`/newapi-options${this.buildQuery({ protocol })}`);
  }

  async createResource(input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    const name = String(input.name || '').trim();
    const protocol = String(input.protocol || '').trim();
    const secret = String(input.secret || '').trim();
    const siteIds = Array.isArray(input.site_ids)
      ? input.site_ids.map((s) => String(s).trim()).filter(Boolean)
      : input.site_id
        ? [String(input.site_id).trim()]
        : [];
    const models = Array.isArray(input.models)
      ? input.models.map((m) => String(m).trim()).filter(Boolean)
      : typeof input.models === 'string'
        ? input.models
            .split(/[,，\r\n]+/)
            .map((m) => m.trim())
            .filter(Boolean)
        : [];

    if (!name) throw new UpstreamError('请填写资源名称', 400);
    if (!protocol) throw new UpstreamError('请选择协议类型', 400);
    if (!secret) throw new UpstreamError('请填写 API Key / Secret', 400);
    if (!siteIds.length) throw new UpstreamError('请至少选择一个目标站点', 400);
    if (!models.length) throw new UpstreamError('请至少填写一个支持的模型', 400);

    const body: Record<string, any> = {
      name,
      protocol,
      secret,
      models,
      channel_group: (input.channel_group || 'default').trim(),
      site_ids: siteIds,
    };
    if (input.preset_id) body.preset_id = String(input.preset_id).trim();
    if (input.note) body.note = String(input.note).trim();
    if (input.azure_api_version) body.azure_api_version = String(input.azure_api_version).trim();

    return this.request('/resources', {
      method: 'POST',
      body,
      timeoutMs: 45000,
    });
  }

  async probeChannel(channelId: string, input: Record<string, any> = {}) {
    await this.ensureAuthenticated();
    if (!channelId) throw new UpstreamError('缺少渠道 ID', 400);
    const hasCustom = input && (input.model || input.endpoint || input.stream !== undefined);
    return this.request(`/channels/${encodeURIComponent(channelId)}/probe`, {
      method: 'POST',
      body: hasCustom
        ? {
            stream: Boolean(input.stream),
            ...(input.model ? { model: String(input.model).trim() } : {}),
            ...(input.endpoint ? { endpoint: String(input.endpoint).trim() } : {}),
          }
        : undefined,
      timeoutMs: 45000,
    });
  }

  async enableChannel(channelId: string) {
    await this.ensureAuthenticated();
    if (!channelId) throw new UpstreamError('缺少渠道 ID', 400);
    return this.request(`/channels/${encodeURIComponent(channelId)}/enable`, {
      method: 'POST',
      body: {},
    });
  }

  async disableChannel(channelId: string) {
    await this.ensureAuthenticated();
    if (!channelId) throw new UpstreamError('缺少渠道 ID', 400);
    return this.request(`/channels/${encodeURIComponent(channelId)}/disable`, {
      method: 'POST',
      body: {},
    });
  }

  async retryTask(taskId: string) {
    await this.ensureAuthenticated();
    if (!taskId) throw new UpstreamError('缺少任务 ID', 400);
    return this.request(`/tasks/${encodeURIComponent(taskId)}/retry`, {
      method: 'POST',
      body: {},
    });
  }

  async testSite(siteId: string) {
    await this.ensureAuthenticated();
    if (!siteId) throw new UpstreamError('缺少站点 ID', 400);
    return this.request(`/sites/${encodeURIComponent(siteId)}/test`, {
      method: 'POST',
      body: {},
      timeoutMs: 30000,
    });
  }
}
