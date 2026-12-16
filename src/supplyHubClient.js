import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UpstreamError } from './upstreamClient.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export class SupplyHubClient {
  constructor(config = {}) {
    this.baseUrl = (config.baseUrl || 'https://apihub.nicoai.store').replace(/\/+$/, '');
    this.username = (config.username || '').trim();
    this.password = config.password || '';
    this.keepaliveIntervalMin = Number(config.keepaliveIntervalMin ?? 30);
    this.tokenStorePath = config.tokenStorePath
      ? path.resolve(process.cwd(), config.tokenStorePath)
      : '';

    this.token = '';
    this.me = null;
    this.lastLoginAt = null;
    this.lastError = null;
    this._loginPromise = null;
    this._keepaliveTimer = null;

    this._loadTokenFromDisk();
  }

  isConfigured() {
    return Boolean(this.baseUrl && this.username && this.password);
  }

  _loadTokenFromDisk() {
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
      // Ignore corrupt cache file.
    }
  }

  _saveTokenToDisk() {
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
      console.warn('[supplyhub] Failed to persist token file:', err.message);
    }
  }

  _clearToken() {
    this.token = '';
    this.me = null;
    this._saveTokenToDisk();
  }

  _buildHeaders(hasBody = false, extra = {}) {
    const headers = {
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

  async _parseResponse(res) {
    const text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  }

  _extractErrorMessage(data, status) {
    if (!data) return `Supply Hub 返回 HTTP ${status}`;
    if (typeof data === 'string') return data;
    if (data.error?.message) return data.error.message;
    if (typeof data.error === 'string') return data.error;
    if (data.message) return data.message;
    if (data.detail) return typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
    if (data.raw) return data.raw.slice(0, 300);
    return `Supply Hub 返回 HTTP ${status}`;
  }

  async _rawFetch(apiPath, { method = 'GET', body, headers = {}, timeoutMs = 45000 } = {}) {
    const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
    const url = `${this.baseUrl}/api/v1${cleanPath}`;
    const hasBody = body !== undefined && body !== null;
    const res = await fetch(url, {
      method,
      headers: this._buildHeaders(hasBody, headers),
      body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await this._parseResponse(res);
    return { res, data };
  }

  async login() {
    if (!this.isConfigured()) {
      const msg = '请先在 .env 中配置 SUPPLYHUB_USERNAME 和 SUPPLYHUB_PASSWORD';
      this.lastError = msg;
      throw new UpstreamError(msg, 503);
    }

    if (this._loginPromise) {
      return this._loginPromise;
    }

    this._loginPromise = (async () => {
      try {
        this._clearToken();
        const { res, data } = await this._rawFetch('/auth/login', {
          method: 'POST',
          body: {
            username: this.username,
            password: this.password,
          },
          timeoutMs: 20000,
        });

        if (!res.ok || !data?.token) {
          const msg = `Supply Hub 登录失败 (${res.status}): ${this._extractErrorMessage(data, res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, res.status === 401 ? 502 : res.status || 502, data);
        }

        this.token = data.token;
        const me = await this._rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (!me.res.ok) {
          const msg = `Supply Hub 校验 /api/v1/me 失败 (${me.res.status}): ${this._extractErrorMessage(me.data, me.res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, 502, me.data);
        }

        this.me = me.data || {};
        this.lastLoginAt = new Date().toISOString();
        this.lastError = null;
        this._saveTokenToDisk();
        console.log(
          `[supplyhub] Logged in as "${this.username}" (role: ${this.me?.user?.role || 'unknown'}, nevermore_bound: ${Boolean(this.me?.user?.nevermore_bound)})`,
        );
        return this.me;
      } finally {
        this._loginPromise = null;
      }
    })();

    return this._loginPromise;
  }

  async ensureAuthenticated() {
    if (!this.isConfigured()) {
      throw new UpstreamError('请先在 .env 中配置 SUPPLYHUB_USERNAME 和 SUPPLYHUB_PASSWORD', 503);
    }

    if (this.token && this.me) {
      return this.me;
    }

    if (this.token && !this.me) {
      try {
        const { res, data } = await this._rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (res.ok && data) {
          this.me = data;
          this.lastError = null;
          console.log(
            `[supplyhub] Restored cached token for "${this.username}" (role: ${this.me?.user?.role || 'unknown'})`,
          );
          return this.me;
        }
      } catch {
        // Fall through to full login.
      }
    }

    return this.login();
  }

  async request(apiPath, opts = {}) {
    await this.ensureAuthenticated();

    let { res, data } = await this._rawFetch(apiPath, opts);

    if (res.status === 401 && !opts._retried) {
      console.warn(`[supplyhub] Received 401 on ${apiPath}, refreshing token and retrying...`);
      await this.login();
      ({ res, data } = await this._rawFetch(apiPath, { ...opts, _retried: true }));
    }

    if (!res.ok) {
      throw new UpstreamError(this._extractErrorMessage(data, res.status), res.status, data);
    }

    return data;
  }

  startKeepalive() {
    if (this._keepaliveTimer) {
      clearInterval(this._keepaliveTimer);
      this._keepaliveTimer = null;
    }
    if (!this.isConfigured() || !Number.isFinite(this.keepaliveIntervalMin) || this.keepaliveIntervalMin <= 0) {
      return;
    }
    const intervalMs = Math.max(1, this.keepaliveIntervalMin) * 60 * 1000;
    this._keepaliveTimer = setInterval(async () => {
      try {
        const { res, data } = await this._rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (res.ok) {
          this.me = data || this.me;
          this.lastError = null;
        } else if (res.status === 401) {
          console.log('[supplyhub] Keepalive detected expired token, re-logging in...');
          await this.login();
        }
      } catch (err) {
        this.lastError = err.message;
        console.warn('[supplyhub] Keepalive error:', err.message);
      }
    }, intervalMs);
    this._keepaliveTimer.unref();
  }

  _buildQuery(params = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        qs.set(k, String(v).trim());
      }
    }
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  async getStatus({ verify = false } = {}) {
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
          error: err.message,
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

  /* ==================== Account (nevermore) Board ==================== */

  async getNevermoreOptions({ refresh = false } = {}) {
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
    const batches = [];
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
    const templates = templatesRaw.map((t) => ({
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
    const tasks = {
      status: this.request('/nevermore/status?warm=1'),
      dashboard: this.request('/nevermore/dashboard'),
      capacity: this.request('/nevermore/accounts/capacity'),
      metrics: this.request('/platforms/nevermore-metrics'),
    };
    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const data = {};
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
  } = {}) {
    await this.ensureAuthenticated();
    const qs = this._buildQuery({
      limit,
      offset,
      client_type,
      q,
      status,
      include_amounts,
    });
    const res = await this.request(`/nevermore/accounts${qs}`);
    const items = Array.isArray(res?.items) ? res.items : [];

    // If amounts weren't embedded and caller wants amounts, try companion endpoint
    if (include_amounts === '1' && !res?.amounts_included && items.length) {
      const ids = items.map((a) => a.account_id || a.id).filter(Boolean).join(',');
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
          // Non-fatal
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

  async precheckBatchJob({ accounts_text, client_type = 'antigravity' } = {}) {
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

  async createBatchJob(input = {}) {
    await this.ensureAuthenticated();
    if (!input.batch_id) throw new UpstreamError('请选择供应批次 (batch_id)', 400);
    if (!input.client_template?.template_key) {
      throw new UpstreamError('请选择客户端模板 (client_template)', 400);
    }
    if (!input.accounts_text || !String(input.accounts_text).trim()) {
      throw new UpstreamError('批量账号内容不能为空', 400);
    }

    const body = {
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

  async listBatchJobs({ limit = 20, offset = 0 } = {}) {
    await this.ensureAuthenticated();
    return this.request(`/nevermore/batch-jobs${this._buildQuery({ limit, offset })}`);
  }

  async getBatchJobRows(jobId) {
    await this.ensureAuthenticated();
    if (!jobId) throw new UpstreamError('缺少批量任务 ID', 400);
    return this.request(`/nevermore/batch-jobs/${encodeURIComponent(jobId)}/rows`);
  }

  async stopBatchJob(jobId) {
    await this.ensureAuthenticated();
    if (!jobId) throw new UpstreamError('缺少批量任务 ID', 400);
    return this.request(`/nevermore/batch-jobs/${encodeURIComponent(jobId)}/stop`, {
      method: 'POST',
      body: {},
    });
  }

  async selfLoginStart(input = {}) {
    await this.ensureAuthenticated();
    if (!input.batch_id) throw new UpstreamError('请选择供应批次 (batch_id)', 400);
    if (!input.client_template?.template_key) {
      throw new UpstreamError('请选择客户端模板 (client_template)', 400);
    }

    const body = {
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

  async selfLoginAuthStart(deliveryId, { reauth = false } = {}) {
    await this.ensureAuthenticated();
    if (!deliveryId) throw new UpstreamError('缺少 delivery_id', 400);
    return this.request(`/nevermore/self-login/${encodeURIComponent(deliveryId)}/auth-start`, {
      method: 'POST',
      body: { reauth: Boolean(reauth) },
      timeoutMs: 45000,
    });
  }

  async selfLoginCallback(deliveryId, { callback, reauth = false } = {}) {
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

  async selfLoginStatus(deliveryId, { reauth = false } = {}) {
    await this.ensureAuthenticated();
    if (!deliveryId) throw new UpstreamError('缺少 delivery_id', 400);
    return this.request(
      `/nevermore/self-login/${encodeURIComponent(deliveryId)}/status${reauth ? '?reauth=1' : ''}`,
    );
  }

  async selfLoginAbandon(deliveryId) {
    await this.ensureAuthenticated();
    if (!deliveryId) throw new UpstreamError('缺少 delivery_id', 400);
    return this.request(`/nevermore/self-login/${encodeURIComponent(deliveryId)}/abandon`, {
      method: 'POST',
      body: {},
    });
  }

  async listDeliveries({ limit = 20, offset = 0, q = '', state = '' } = {}) {
    await this.ensureAuthenticated();
    return this.request(
      `/nevermore/deliveries${this._buildQuery({ limit, offset, q, state })}`,
    );
  }

  async createDelivery(input = {}) {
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

  async rtExtractorExchange({ callback_url, redirect_uri } = {}) {
    await this.ensureAuthenticated();
    if (!callback_url || !String(callback_url).trim()) {
      throw new UpstreamError('请粘贴 Google 授权回调链接', 400);
    }
    const body = { callback_url: String(callback_url).trim() };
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

  /* ==================== API KEY (newapi) Board ==================== */

  async getNewApiDashboard({ hours = 24 } = {}) {
    await this.ensureAuthenticated();
    const tasks = {
      overview: this.request('/platforms/overview'),
      sites: this.request('/sites'),
      channels: this.request('/channels'),
      resources: this.request('/resources'),
      tasks: this.request('/tasks'),
      usage: this.request(`/usage${this._buildQuery({ hours })}`),
    };
    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const data = {};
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
    return this.request(`/newapi-options${this._buildQuery({ protocol })}`);
  }

  async createResource(input = {}) {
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

    const body = {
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

  async probeChannel(channelId, input = {}) {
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

  async enableChannel(channelId) {
    await this.ensureAuthenticated();
    if (!channelId) throw new UpstreamError('缺少渠道 ID', 400);
    return this.request(`/channels/${encodeURIComponent(channelId)}/enable`, {
      method: 'POST',
      body: {},
    });
  }

  async disableChannel(channelId) {
    await this.ensureAuthenticated();
    if (!channelId) throw new UpstreamError('缺少渠道 ID', 400);
    return this.request(`/channels/${encodeURIComponent(channelId)}/disable`, {
      method: 'POST',
      body: {},
    });
  }

  async retryTask(taskId) {
    await this.ensureAuthenticated();
    if (!taskId) throw new UpstreamError('缺少任务 ID', 400);
    return this.request(`/tasks/${encodeURIComponent(taskId)}/retry`, {
      method: 'POST',
      body: {},
    });
  }

  async testSite(siteId) {
    await this.ensureAuthenticated();
    if (!siteId) throw new UpstreamError('缺少站点 ID', 400);
    return this.request(`/sites/${encodeURIComponent(siteId)}/test`, {
      method: 'POST',
      body: {},
      timeoutMs: 30000,
    });
  }
}
