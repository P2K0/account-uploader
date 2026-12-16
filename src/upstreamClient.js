import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_ENDPOINTS = {
  claude: 'https://api.anthropic.com',
  codex: 'https://chatgpt.com/backend-api/codex',
  antigravity: 'https://daily-cloudcode-pa.googleapis.com',
};

export const VALID_PROVIDERS = new Set(['claude', 'codex', 'antigravity']);

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export class UpstreamError extends Error {
  constructor(message, status = 500, upstreamBody = null) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.upstreamBody = upstreamBody;
  }
}

export class UpstreamClient {
  constructor(config = {}) {
    this.baseUrl = (config.baseUrl || 'https://d1ogpuv0mrjjvp.cloudfront.net').replace(/\/+$/, '');
    this.username = (config.username || '').trim();
    this.password = config.password || '';
    this.defaultGroups = (config.defaultGroup || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    this.defaultProxyPoolId = (config.defaultProxyPoolId || '').trim();
    this.defaultConcurrency = config.defaultConcurrency ? Number(config.defaultConcurrency) : null;
    this.keepaliveIntervalMin = Number(config.keepaliveIntervalMin ?? 30);
    this.cookieStorePath = config.cookieStorePath
      ? path.resolve(process.cwd(), config.cookieStorePath)
      : '';

    this.cookies = new Map();
    this.meta = null;
    this.lastLoginAt = null;
    this.lastError = null;
    this._loginPromise = null;
    this._keepaliveTimer = null;

    this._loadCookiesFromDisk();
  }

  isConfigured() {
    return Boolean(this.baseUrl && this.username && this.password);
  }

  isVendor() {
    return this.meta?.role === 'vendor';
  }

  accountsPrefix() {
    return this.isVendor() ? '/vendor/accounts' : '/accounts';
  }

  vendorsPrefix() {
    return this.isVendor() ? '/vendor/vendors' : '/admin/vendors';
  }

  canManageVendors() {
    if (!this.meta) return false;
    if (!this.isVendor()) return true;
    const level = this.meta?.vendor?.level;
    return level === 'agent' || level === 'manager';
  }

  _loadCookiesFromDisk() {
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
      // Ignore corrupt cookie cache file; will re-login cleanly.
    }
  }

  _saveCookiesToDisk() {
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
      console.warn('[upstream] Failed to persist cookie file:', err.message);
    }
  }

  _clearCookies() {
    this.cookies.clear();
    this.meta = null;
    this._saveCookiesToDisk();
  }

  _updateCookiesFromResponse(res) {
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
        if (this.cookies.delete(name)) changed = true;
      } else {
        if (this.cookies.get(name) !== value) {
          this.cookies.set(name, value);
          changed = true;
        }
      }
    }
    if (changed) {
      this._saveCookiesToDisk();
    }
    return changed;
  }

  _cookieHeader() {
    if (!this.cookies.size) return '';
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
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
    const cookie = this._cookieHeader();
    if (cookie) {
      headers.Cookie = cookie;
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
    if (!data) return `上级接口返回 HTTP ${status}`;
    if (typeof data === 'string') return data;
    if (data.error?.message) return data.error.message;
    if (typeof data.error === 'string') return data.error;
    if (data.message) return data.message;
    if (data.raw) return data.raw.slice(0, 300);
    return `上级接口返回 HTTP ${status}`;
  }

  async _rawFetch(apiPath, { method = 'GET', body, headers = {}, timeoutMs = 45000 } = {}) {
    const url = `${this.baseUrl}/api${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
    const hasBody = body !== undefined && body !== null;
    const upperMethod = String(method || 'GET').toUpperCase();
    const maxAttempts = upperMethod === 'GET' ? 3 : 1;

    let res;
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        res = await fetch(url, {
          method: upperMethod,
          headers: this._buildHeaders(hasBody, headers),
          body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        });
        lastErr = null;
        break;
      } catch (err) {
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
    if (lastErr) throw lastErr;

    this._updateCookiesFromResponse(res);
    const data = await this._parseResponse(res);
    return { res, data };
  }

  async login() {
    if (!this.isConfigured()) {
      const msg = '请先在 .env 中配置 UPSTREAM_USERNAME 和 UPSTREAM_PASSWORD';
      this.lastError = msg;
      throw new UpstreamError(msg, 503);
    }

    if (this._loginPromise) {
      return this._loginPromise;
    }

    this._loginPromise = (async () => {
      try {
        this._clearCookies();
        const { res, data } = await this._rawFetch('/admin-login', {
          method: 'POST',
          body: {
            username: this.username,
            password: this.password,
          },
          timeoutMs: 20000,
        });

        if (!res.ok) {
          const msg = `上级登录失败 (${res.status}): ${this._extractErrorMessage(data, res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, res.status === 401 ? 502 : res.status, data);
        }

        const me = await this._rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (!me.res.ok) {
          const msg = `登录成功但校验 /api/me 失败 (${me.res.status}): ${this._extractErrorMessage(me.data, me.res.status)}`;
          this.lastError = msg;
          throw new UpstreamError(msg, 502, me.data);
        }

        this.meta = me.data || { role: 'admin' };
        this.lastLoginAt = new Date().toISOString();
        this.lastError = null;
        this._saveCookiesToDisk();
        console.log(
          `[upstream] Logged in as "${this.username}" (role: ${this.meta?.role || 'admin'})`,
        );
        return this.meta;
      } finally {
        this._loginPromise = null;
      }
    })();

    return this._loginPromise;
  }

  async ensureAuthenticated() {
    if (!this.isConfigured()) {
      throw new UpstreamError('请先在 .env 中配置 UPSTREAM_USERNAME 和 UPSTREAM_PASSWORD', 503);
    }

    if (this.cookies.size > 0 && this.meta) {
      return this.meta;
    }

    // If cookies were restored from disk, verify them with /api/me before logging in again.
    if (this.cookies.size > 0 && !this.meta) {
      try {
        const { res, data } = await this._rawFetch('/me', { method: 'GET', timeoutMs: 15000 });
        if (res.ok && data) {
          this.meta = data;
          this.lastError = null;
          console.log(
            `[upstream] Restored cached session for "${this.username}" (role: ${this.meta?.role || 'admin'})`,
          );
          return this.meta;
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
      console.warn(`[upstream] Received 401 on ${apiPath}, refreshing session and retrying...`);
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
          this.meta = data || this.meta;
          this.lastError = null;
        } else if (res.status === 401) {
          console.log('[upstream] Keepalive detected expired session, re-logging in...');
          await this.login();
        }
      } catch (err) {
        this.lastError = err.message;
        console.warn('[upstream] Keepalive error:', err.message);
      }
    }, intervalMs);
    this._keepaliveTimer.unref();
  }

  async getStatus({ verify = false } = {}) {
    if (!this.isConfigured()) {
      return {
        configured: false,
        connected: false,
        baseUrl: this.baseUrl,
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
          baseUrl: this.baseUrl,
          username: this.username,
          role: null,
          lastLoginAt: this.lastLoginAt,
          error: err.message,
        };
      }
    }

    return {
      configured: true,
      connected: Boolean(this.meta && this.cookies.size > 0),
      baseUrl: this.baseUrl,
      username: this.username,
      role: this.meta?.role || 'admin',
      vendorId: this.meta?.vendor?.id || null,
      vendorName: this.meta?.vendor?.name || null,
      vendorLevel: this.meta?.vendor?.level || null,
      vendorGroups: Array.isArray(this.meta?.vendor?.groups) ? this.meta.vendor.groups : [],
      canManageVendors: this.canManageVendors(),
      lastLoginAt: this.lastLoginAt,
      error: this.lastError,
    };
  }

  async getOptions() {
    await this.ensureAuthenticated();
    const vendor = this.isVendor();

    const tasks = vendor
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
    const out = {};
    keys.forEach((key, idx) => {
      out[key] = settled[idx].status === 'fulfilled' ? settled[idx].value : null;
    });

    return {
      role: this.meta?.role || 'admin',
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

  _normalizeGroups(groups) {
    if (Array.isArray(groups)) {
      const cleaned = groups.map((g) => String(g).trim()).filter(Boolean);
      return cleaned.length ? cleaned : [...this.defaultGroups];
    }
    if (typeof groups === 'string') {
      const cleaned = groups
        .split(/[,，\n]/)
        .map((g) => g.trim())
        .filter(Boolean);
      return cleaned.length ? cleaned : [...this.defaultGroups];
    }
    return [...this.defaultGroups];
  }

  buildBasePayload(input = {}, { forceAccountType } = {}) {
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
      groups: this._normalizeGroups(input.groups),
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

  async onboardDirect(input = {}) {
    await this.ensureAuthenticated();
    const method = String(input.method || '').trim();
    const token = typeof input.token === 'string' ? input.token.trim() : '';
    if (!method) throw new UpstreamError('缺少导入方式 (method)', 400);
    if (!token) throw new UpstreamError('缺少凭据内容 (token)', 400);

    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    const payload = {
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

  async onboardBatch(input = {}) {
    await this.ensureAuthenticated();
    const items = Array.isArray(input.items) ? input.items : [];
    if (!items.length) {
      throw new UpstreamError('批量列表不能为空', 400);
    }

    const results = [];
    let succeeded = 0;
    let failed = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i] || {};
      const itemName = (item.name || '').trim();
      const itemToken = typeof item.token === 'string' ? item.token.trim() : '';
      if (!itemToken) {
        failed++;
        results.push({
          index: i + 1,
          name: itemName,
          ok: false,
          error: '凭据为空',
        });
        continue;
      }

      try {
        const account = await this.onboardDirect({
          ...input.base,
          provider: input.provider,
          method: input.method,
          name: itemName || (input.base?.name ? `${input.base.name}-${i + 1}` : ''),
          token: itemToken,
          account_uuid: item.account_uuid || input.base?.account_uuid || '',
        });
        succeeded++;
        results.push({
          index: i + 1,
          name: account?.name || itemName || `#${i + 1}`,
          ok: true,
          account,
        });
      } catch (err) {
        failed++;
        results.push({
          index: i + 1,
          name: itemName || `#${i + 1}`,
          ok: false,
          error: err.message,
        });
      }
    }

    return {
      total: items.length,
      succeeded,
      failed,
      results,
    };
  }

  async oauthBegin(input = {}) {
    await this.ensureAuthenticated();
    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    return this.request(`${this.accountsPrefix()}/onboard/oauth/begin`, {
      method: 'POST',
      body: base,
      timeoutMs: 30000,
    });
  }

  async oauthComplete(flowId, input = {}) {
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

  async oauthCancel(flowId) {
    await this.ensureAuthenticated();
    if (!flowId) return { ok: true };
    return this.request(`${this.accountsPrefix()}/onboard/oauth/${encodeURIComponent(flowId)}`, {
      method: 'DELETE',
      timeoutMs: 15000,
    });
  }

  async deviceBegin(input = {}) {
    await this.ensureAuthenticated();
    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    return this.request(`${this.accountsPrefix()}/onboard/device/begin`, {
      method: 'POST',
      body: base,
      timeoutMs: 30000,
    });
  }

  async devicePoll(flowId, input = {}) {
    await this.ensureAuthenticated();
    if (!flowId) throw new UpstreamError('缺少设备码流程 ID', 400);
    const base = this.buildBasePayload(input, { forceAccountType: 'direct' });
    return this.request(`${this.accountsPrefix()}/onboard/device/${encodeURIComponent(flowId)}/poll`, {
      method: 'POST',
      body: base,
      timeoutMs: 30000,
    });
  }

  async deviceCancel(flowId) {
    await this.ensureAuthenticated();
    if (!flowId) return { ok: true };
    return this.request(`${this.accountsPrefix()}/onboard/device/${encodeURIComponent(flowId)}`, {
      method: 'DELETE',
      timeoutMs: 15000,
    });
  }

  async _createClaudeContainerAccount(input = {}) {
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

  async claudeContainerBegin(input = {}) {
    const account = await this._createClaudeContainerAccount(input);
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

  async claudeContainerSubmit(accountId, { flow_id, code, activate = true } = {}) {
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

  async claudeContainerImportRt(input = {}) {
    const refreshToken = typeof input.refresh_token === 'string' ? input.refresh_token.trim() : '';
    if (!refreshToken) throw new UpstreamError('缺少 Refresh Token', 400);
    const account = await this._createClaudeContainerAccount(input);
    const body = {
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

  async claudeContainerCancel(accountId, flowId) {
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

  async getDashboard({ window = 'today', provider = '' } = {}) {
    await this.ensureAuthenticated();
    const vendor = this.isVendor();

    if (vendor) {
      const poolWindow = ['1h', '6h', 'today', 'yesterday'].includes(window) ? window : 'today';
      const metricWindow = window || 'today';
      const tasks = {
        accountSummary: this.request(`/vendor/account-summary${this._buildQuery({ provider })}`),
        poolOverview: this.request(`/vendor/pool-overview${this._buildQuery({ window: poolWindow })}`),
        metrics: this.request(`/vendor/metrics${this._buildQuery({ window: metricWindow, provider })}`),
        costMetrics: this.request(
          `/vendor/cost-metrics${this._buildQuery({ window: metricWindow, provider })}`,
        ),
        billingSummary: this.request('/vendor/billing-summary'),
      };
      const keys = Object.keys(tasks);
      const settled = await Promise.allSettled(Object.values(tasks));
      const data = {};
      keys.forEach((k, i) => {
        data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
      });
      return {
        role: 'vendor',
        window: metricWindow,
        provider,
        observedAt: new Date().toISOString(),
        ...data,
      };
    }

    const adminWindow =
      window === 'today' ? '24h' : ['1h', '6h', '24h', '7d', '30d', '90d', 'all'].includes(window) ? window : '24h';
    const tasks = {
      poolSessions: this.request(`/pool-sessions${this._buildQuery({ provider })}`),
      analytics: this.request(`/analytics${this._buildQuery({ window: adminWindow, provider })}`),
      costMetrics: this.request(`/cost-metrics${this._buildQuery({ window: adminWindow, provider })}`),
    };
    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(Object.values(tasks));
    const data = {};
    keys.forEach((k, i) => {
      data[k] = settled[i].status === 'fulfilled' ? settled[i].value : null;
    });
    return {
      role: 'admin',
      window: adminWindow,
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
  } = {}) {
    await this.ensureAuthenticated();
    const vendor = this.isVendor();
    const qs = this._buildQuery({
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
              ? `/vendor/account-revenue${this._buildQuery({ provider, account_type, group })}`
              : `/account-revenue${this._buildQuery({ provider })}`,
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

    // Fallback: if runtime_statuses wasn't embedded and we have accounts, fetch batch runtime status
    if (include_runtime === '1' && items.length && Object.keys(runtimeStatuses).length === 0) {
      const ids = items.map((a) => a.id).filter(Boolean).join(',');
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

    const revenueMap = {};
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
      role: this.meta?.role || 'admin',
      page: Number(page) || 1,
      limit: Number(limit) || 20,
      total,
      items: items.map((acc) => ({
        ...acc,
        runtime: runtimeStatuses[acc.id] || null,
        revenue: revenueMap[acc.id] || null,
      })),
    };
  }

  async patchAccountStatus(id, { status, revision } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    if (!status) throw new UpstreamError('缺少目标状态 (status)', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status, revision: Number(revision ?? 0) },
      timeoutMs: 20000,
    });
  }

  async refreshAccountAuth(id, { revision } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}/auth/refresh`, {
      method: 'POST',
      body: { revision: Number(revision ?? 0) },
      timeoutMs: 45000,
    });
  }

  async probeAccountQuota(id) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}/probe-quota`, {
      method: 'POST',
      body: {},
      timeoutMs: 45000,
    });
  }

  async deleteAccount(id, { revision } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少账号 ID', 400);
    return this.request(`${this.accountsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: { revision: Number(revision ?? 0) },
      timeoutMs: 20000,
    });
  }

  _normalizeVendorGroups(groups) {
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

  _buildVendorPayload(input = {}, { isUpdate = false } = {}) {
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

    const vendorActor = this.isVendor() ? this.meta?.vendor || null : null;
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
      groups: this._normalizeVendorGroups(input.groups),
      settlement_rate: settlementRate,
    };
  }

  async listVendors({
    page = 1,
    limit = 20,
    q = '',
    team_id = '',
    window = 'today',
    provider = '',
    include_usage = '1',
  } = {}) {
    await this.ensureAuthenticated();
    const prefix = this.vendorsPrefix();
    const listQs = this._buildQuery({ page, limit, q, team_id });
    const usageQs = this._buildQuery({ window: window || 'today', provider });

    const listReq = this.request(`${prefix}${listQs}`);
    const usageReq =
      include_usage === '1'
        ? this.request(`${prefix}/usage-summary${usageQs}`).catch(() => null)
        : Promise.resolve(null);

    const [listRes, usageRes] = await Promise.all([listReq, usageReq]);

    const items = Array.isArray(listRes?.items)
      ? listRes.items
      : Array.isArray(listRes)
        ? listRes
        : [];
    const total = Number(listRes?.total ?? items.length);

    const usageMap = {};
    for (const row of usageRes?.items || []) {
      if (row?.vendor_id) {
        usageMap[row.vendor_id] = row;
      }
    }

    return {
      role: this.meta?.role || 'admin',
      can_manage: this.canManageVendors(),
      actor: this.isVendor() ? this.meta?.vendor || null : null,
      page: Number(listRes?.page ?? page) || 1,
      limit: Number(listRes?.limit ?? limit) || 20,
      total,
      currency: usageRes?.currency || 'USD',
      usage_window: window || 'today',
      totals: usageRes?.totals || null,
      self_direct: usageRes?.self_direct || null,
      team_options: Array.isArray(usageRes?.team_options) ? usageRes.team_options : [],
      items: items.map((v) => ({
        ...v,
        usage: usageMap[v.id] || null,
      })),
    };
  }

  async createVendor(input = {}) {
    await this.ensureAuthenticated();
    const payload = this._buildVendorPayload(input, { isUpdate: false });
    return this.request(this.vendorsPrefix(), {
      method: 'POST',
      body: payload,
      timeoutMs: 25000,
    });
  }

  async updateVendor(id, input = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少供应商 ID', 400);
    const payload = this._buildVendorPayload(input, { isUpdate: true });
    return this.request(`${this.vendorsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
      timeoutMs: 25000,
    });
  }

  async deleteVendor(id, { revision } = {}) {
    await this.ensureAuthenticated();
    if (!id) throw new UpstreamError('缺少供应商 ID', 400);
    return this.request(`${this.vendorsPrefix()}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: { revision: Number(revision ?? 0) },
      timeoutMs: 25000,
    });
  }
}
