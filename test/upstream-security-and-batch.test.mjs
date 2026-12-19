import assert from 'node:assert/strict';
import test from 'node:test';
import { redactSensitiveText } from '../apps/server/dist/common/redact.js';
import { UpstreamError } from '../apps/server/dist/common/app-exception.filter.js';
import { UpstreamService } from '../apps/server/dist/upstream/upstream.service.js';
import { AccountsController } from '../apps/server/dist/upstream/accounts.controller.js';
import { ProxiesController } from '../apps/server/dist/upstream/proxies.controller.js';
import { VendorsController } from '../apps/server/dist/upstream/vendors.controller.js';
import { OnboardController } from '../apps/server/dist/upstream/onboard.controller.js';
import { AuthService } from '../apps/server/dist/auth/auth.service.js';
import { authSessionStorage } from '../apps/server/dist/auth/auth-context.js';

function createSilentLogger() {
  return {
    log() {},
    warn() {},
    error() {},
    debug() {},
    audit() {},
  };
}

test('redactSensitiveText 脱敏默认上游域名、自定义 UPSTREAM_BASE_URL 与品牌词', () => {
  const prevUrl = process.env.UPSTREAM_BASE_URL;
  process.env.UPSTREAM_BASE_URL = 'https://custom-gateway.example.net/v1/';
  try {
    const input = [
      'fetch https://d1ogpuv0mrjjvp.cloudfront.net/api/login failed',
      'mirror d1ogpuv0mrjjvp.cloudfront.net and foo.cloudfront.net',
      'custom https://custom-gateway.example.net/v1/accounts error',
      'brand Sub-Club / SUB-CLUB gateway',
    ].join(' | ');
    const out = redactSensitiveText(input);

    assert.equal(out.includes('d1ogpuv0mrjjvp'), false);
    assert.equal(out.includes('cloudfront.net'), false);
    assert.equal(out.includes('custom-gateway.example.net'), false);
    assert.equal(/sub-club/i.test(out), false);
    assert.match(out, /\[UPSTREAM\]/);
  } finally {
    if (prevUrl === undefined) {
      delete process.env.UPSTREAM_BASE_URL;
    } else {
      process.env.UPSTREAM_BASE_URL = prevUrl;
    }
  }
});

test('UpstreamService.getStatus 不暴露 baseUrl 且返回脱敏后的错误信息', async () => {
  const prevUser = process.env.UPSTREAM_USERNAME;
  const prevPass = process.env.UPSTREAM_PASSWORD;
  process.env.UPSTREAM_USERNAME = '';
  process.env.UPSTREAM_PASSWORD = '';
  try {
    const service = new UpstreamService(createSilentLogger());
    const status = await service.getStatus();
    assert.equal(status.configured, false);
    assert.equal(status.upstreamLabel, '上游网关');
    assert.equal('baseUrl' in status, false);
    assert.equal(JSON.stringify(status).includes('cloudfront.net'), false);
  } finally {
    if (prevUser === undefined) delete process.env.UPSTREAM_USERNAME;
    else process.env.UPSTREAM_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.UPSTREAM_PASSWORD;
    else process.env.UPSTREAM_PASSWORD = prevPass;
  }
});

test('AccountsController 批量操作汇总成功与脱敏后的单条失败且不中断整批', async () => {
  const service = new UpstreamService(createSilentLogger());
  service.ensureAuthenticated = async () => ({ role: 'admin' });
  service.patchAccountStatus = async (id, { status, revision }) => {
    if (id === 'bad') {
      throw new Error('upstream https://d1ogpuv0mrjjvp.cloudfront.net/api/accounts/bad failed for sub-club');
    }
    return { id, status, revision: Number(revision ?? 0) };
  };
  service.refreshAccountAuth = async (id, { revision }) => {
    if (id === 'fail-refresh') throw new Error('refresh timeout');
    return { id, refreshed: true, revision: Number(revision ?? 0) };
  };
  service.deleteAccount = async (id) => {
    if (id === 'locked') throw new Error('locked');
    return { id, deleted: true };
  };

  const controller = new AccountsController(service);

  const statusRes = await controller.batchPatchStatus({
    status: 'paused',
    items: [
      { id: 'acc-1', revision: 3 },
      { id: 'bad', revision: 1 },
      { id: '' },
    ],
  });
  assert.equal(statusRes.ok, true);
  assert.equal(statusRes.data.total, 3);
  assert.equal(statusRes.data.succeeded, 1);
  assert.equal(statusRes.data.failed, 2);
  assert.deepEqual(statusRes.data.results[0], {
    id: 'acc-1',
    ok: true,
    data: { id: 'acc-1', status: 'paused', revision: 3 },
  });
  assert.equal(statusRes.data.results[1].ok, false);
  assert.equal(statusRes.data.results[1].error.includes('cloudfront.net'), false);
  assert.equal(/sub-club/i.test(statusRes.data.results[1].error), false);
  assert.equal(statusRes.data.results[2].ok, false);

  const refreshRes = await controller.batchRefreshAuth({
    items: [{ id: 'acc-1', revision: 2 }, { id: 'fail-refresh' }],
  });
  assert.equal(refreshRes.data.succeeded, 1);
  assert.equal(refreshRes.data.failed, 1);

  const deleteRes = await controller.batchDelete({
    items: [{ id: 'acc-1' }, { id: 'locked' }],
  });
  assert.equal(deleteRes.data.succeeded, 1);
  assert.equal(deleteRes.data.failed, 1);
});

test('UpstreamService.listProxies 优先走 search、404 降级并脱敏代理凭据', async () => {
  const service = new UpstreamService(createSilentLogger());
  service.ensureAuthenticated = async () => ({ role: 'admin' });
  const calledPaths = [];
  service.request = async (apiPath) => {
    calledPaths.push(apiPath);
    if (apiPath.startsWith('/proxies/search?')) {
      throw new UpstreamError('Not Found', 404);
    }
    assert.match(apiPath, /^\/proxies\?/);
    return {
      items: [
        {
          id: 'px-1',
          name: 'US-East',
          url: 'http://alice:super-secret-pass@10.0.0.1:8080',
          socks_url: 'socks5://bob:s3cr3t@10.0.0.2:1080',
          password: 'plain-password-123',
          status: 'healthy',
        },
      ],
      total: 1,
    };
  };

  const res = await service.listProxies({ q: 'US', status: 'healthy', page: 2, limit: 15 });
  assert.equal(calledPaths.length, 2);
  assert.match(calledPaths[0], /^\/proxies\/search\?/);
  assert.match(calledPaths[1], /^\/proxies\?/);
  assert.equal(res.total, 1);
  assert.equal(res.page, 2);
  assert.equal(res.limit, 15);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].id, 'px-1');
  assert.equal(res.items[0].status, 'healthy');
  assert.equal(res.items[0].url, 'http://[REDACTED]:[REDACTED]@10.0.0.1:8080');
  assert.equal(res.items[0].socks_url, 'socks5://[REDACTED]:[REDACTED]@10.0.0.2:1080');
  assert.equal(res.items[0].password, '[REDACTED]');
  assert.equal(JSON.stringify(res).includes('super-secret-pass'), false);
  assert.equal(JSON.stringify(res).includes('plain-password-123'), false);
});

test('VendorsController / UpstreamService.batchUpdateVendorRate 受控并发并脱敏单条错误', async () => {
  const service = new UpstreamService(createSilentLogger());
  service.ensureAuthenticated = async () => ({ role: 'admin' });
  service.updateVendor = async (id, payload) => {
    if (id === 'v-bad') {
      throw new Error('PUT https://d1ogpuv0mrjjvp.cloudfront.net/api/vendors/v-bad failed for sub-club');
    }
    return { id, settlement_rate: payload.settlement_rate, username: payload.username };
  };

  const controller = new VendorsController(service);
  const res = await controller.batchUpdateRate({
    settlement_rate: '0.85',
    items: [
      { id: 'v-1', username: 'vendor1', name: '供应商1', revision: 2 },
      { id: 'v-bad', username: 'vendor2', name: '供应商2', revision: 1 },
      { id: '' },
    ],
  });

  assert.equal(res.ok, true);
  assert.equal(res.data.total, 3);
  assert.equal(res.data.succeeded, 1);
  assert.equal(res.data.failed, 2);
  assert.deepEqual(res.data.results[0], {
    id: 'v-1',
    ok: true,
    data: { id: 'v-1', settlement_rate: '0.85', username: 'vendor1' },
  });
  assert.equal(res.data.results[1].ok, false);
  assert.equal(res.data.results[1].error.includes('cloudfront.net'), false);
  assert.equal(/sub-club/i.test(res.data.results[1].error), false);
  assert.equal(res.data.results[2].ok, false);

  await assert.rejects(
    () => service.batchUpdateVendorRate({ items: [{ id: 'v-1' }], settlement_rate: '' }),
    (err) => err.status === 400,
  );
});

test('AccountsController 归档列表、批量归档与更换代理协议对接正确', async () => {
  const service = new UpstreamService(createSilentLogger());
  service.ensureAuthenticated = async () => {
    service.meta = { role: 'admin' };
    return service.meta;
  };

  service.request = async (apiPath, opts = {}) => {
    if (apiPath.startsWith('/archived-accounts?')) {
      throw new UpstreamError('Not Found', 404);
    }
    if (apiPath === '/accounts/bulk-archive') {
      assert.equal(opts.method, 'POST');
      return { archived: opts.body.items.length };
    }
    if (apiPath === '/accounts/acc-1/proxy') {
      assert.equal(opts.method, 'PUT');
      assert.deepEqual(opts.body, { revision: 3, proxy_id: 'px-9', proxy_revision: 2 });
      return { id: 'acc-1', proxy_id: 'px-9', revision: 4 };
    }
    throw new Error(`unexpected path: ${apiPath}`);
  };

  const controller = new AccountsController(service);

  const archivedEmpty = await controller.listArchivedAccounts({ page: '2', limit: '10' });
  assert.deepEqual(archivedEmpty, {
    ok: true,
    data: { items: [], summary: null, total: 0, page: 2, limit: 10 },
  });

  // 切换为 vendor 身份验证 /vendor/archived-accounts 与 /vendor/accounts/*
  service.meta = { role: 'vendor' };
  service.ensureAuthenticated = async () => service.meta;
  service.request = async (apiPath, opts = {}) => {
    if (apiPath.startsWith('/vendor/archived-accounts?')) {
      return {
        items: [
          { id: 'arch-1' },
          {
            account: {
              id: 'arch-2',
              name: 'Archived Two',
              email: 'arch2@example.com',
              provider: 'antigravity',
              archived_at: '2026-12-17T10:00:00Z',
            },
            billing: {
              requests: 42,
              estimated_amount: '12.5000',
            },
          },
        ],
        summary: { total_cost: 12.5 },
        total: 2,
        page: 1,
        limit: 20,
      };
    }
    if (apiPath === '/vendor/accounts/bulk-archive') {
      assert.equal(opts.method, 'POST');
      return { archived: opts.body.items.length };
    }
    if (apiPath === '/vendor/accounts/acc-2/proxy') {
      assert.equal(opts.method, 'PUT');
      return { id: 'acc-2', proxy_id: 'px-1' };
    }
    throw new Error(`unexpected vendor path: ${apiPath}`);
  };

  const archivedVendor = await controller.listArchivedAccounts({});
  assert.equal(archivedVendor.ok, true);
  assert.equal(archivedVendor.data.items.length, 2);
  assert.equal(archivedVendor.data.items[0].id, 'arch-1');
  assert.equal(archivedVendor.data.items[1].id, 'arch-2');
  assert.equal(archivedVendor.data.items[1].email, 'arch2@example.com');
  assert.equal(archivedVendor.data.items[1].provider, 'antigravity');
  assert.equal(archivedVendor.data.items[1].requests, 42);
  assert.equal(archivedVendor.data.items[1].estimated_amount, '12.5000');
  assert.deepEqual(archivedVendor.data.summary, { total_cost: 12.5 });

  const bulkArchiveRes = await controller.batchArchive({
    items: [{ id: 'acc-2', revision: 5 }],
  });
  assert.deepEqual(bulkArchiveRes, { ok: true, data: { archived: 1 } });

  const assignRes = await controller.assignProxy('acc-2', {
    revision: 5,
    proxy_id: 'px-1',
    proxy_revision: 1,
  });
  assert.deepEqual(assignRes, { ok: true, data: { id: 'acc-2', proxy_id: 'px-1' } });
});

test('ProxiesController 读写协议（inspect/import/check/batch-delete）与凭据脱敏', async () => {
  const service = new UpstreamService(createSilentLogger());
  service.meta = { role: 'vendor' };
  service.ensureAuthenticated = async () => service.meta;

  service.request = async (apiPath, opts = {}) => {
    if (apiPath.startsWith('/vendor/proxies/search?')) {
      return {
        items: [{ id: 'px-1', url: 'socks5://u:p@1.2.3.4:1080', grade: 'A' }],
        total: 1,
        page: 1,
        limit: 25,
      };
    }
    if (apiPath === '/vendor/proxies/inspect') {
      assert.equal(opts.method, 'POST');
      return {
        items: [{ url: 'http://user:secret@5.6.7.8:8080', ok: true, latency_ms: 42 }],
      };
    }
    if (apiPath === '/vendor/proxies/import') {
      assert.equal(opts.method, 'POST');
      return { imported: 1, items: [{ id: 'px-2', url: 'http://u2:p2@9.9.9.9:8080' }] };
    }
    if (apiPath === '/vendor/proxies/px-1/check') {
      assert.equal(opts.method, 'POST');
      assert.deepEqual(opts.body, { revision: 2, quality: true });
      return { id: 'px-1', grade: 'A', status: 'healthy' };
    }
    if (apiPath === '/vendor/proxies/batch-delete') {
      assert.equal(opts.method, 'POST');
      assert.deepEqual(opts.body, { items: [{ id: 'px-1', revision: 2 }] });
      return { deleted: 1 };
    }
    throw new Error(`unexpected proxy path: ${apiPath}`);
  };

  const controller = new ProxiesController(service);

  const listRes = await controller.listProxies({ grade: 'A' });
  assert.equal(listRes.ok, true);
  assert.equal(listRes.data.items[0].url, 'socks5://[REDACTED]:[REDACTED]@1.2.3.4:1080');

  const inspectRes = await controller.inspectProxies({ text: 'http://user:secret@5.6.7.8:8080' });
  assert.equal(inspectRes.ok, true);
  assert.equal(inspectRes.data.items[0].url, 'http://[REDACTED]:[REDACTED]@5.6.7.8:8080');
  assert.equal(JSON.stringify(inspectRes).includes('secret'), false);

  const importRes = await controller.importProxies({ text: 'http://u2:p2@9.9.9.9:8080', commit: true });
  assert.equal(importRes.ok, true);
  assert.equal(importRes.data.items[0].url, 'http://[REDACTED]:[REDACTED]@9.9.9.9:8080');

  const checkRes = await controller.checkProxy('px-1', { revision: 2, quality: true });
  assert.deepEqual(checkRes, { ok: true, data: { id: 'px-1', grade: 'A', status: 'healthy' } });

  const delRes = await controller.batchDeleteProxies({ items: [{ id: 'px-1', revision: 2 }] });
  assert.deepEqual(delRes, { ok: true, data: { deleted: 1 } });
});

test('VendorsController 导出 CSV 设置正确响应头并脱敏敏感信息', async () => {
  const service = new UpstreamService(createSilentLogger());
  service.meta = { role: 'vendor' };
  service.ensureAuthenticated = async () => service.meta;

  service.request = async (apiPath) => {
    if (apiPath.startsWith('/vendor/vendors/export-summary?')) {
      return { raw: 'vendor_id,note\nv-1,sub-club https://d1ogpuv0mrjjvp.cloudfront.net/api\n' };
    }
    if (apiPath.startsWith('/vendor/vendors/export-account-daily?')) {
      return { raw: 'date,account_id,requests\n2026-12-16,acc-1,100\n' };
    }
    throw new Error(`unexpected export path: ${apiPath}`);
  };

  const controller = new VendorsController(service);
  const createMockRes = () => {
    const headers = {};
    let body = null;
    return {
      headers,
      get body() {
        return body;
      },
      setHeader(k, v) {
        headers[k] = v;
      },
      send(v) {
        body = v;
      },
    };
  };

  const summaryRes = createMockRes();
  await controller.exportSummary({ window: '7d', provider: 'codex' }, summaryRes);
  assert.equal(summaryRes.headers['Content-Type'], 'text/csv; charset=utf-8');
  assert.equal(summaryRes.headers['Content-Disposition'], 'attachment; filename="vendor-summary.csv"');
  assert.equal(summaryRes.body.includes('cloudfront.net'), false);
  assert.equal(/sub-club/i.test(summaryRes.body), false);

  const dailyRes = createMockRes();
  await controller.exportAccountDaily({ window: 'today' }, dailyRes);
  assert.equal(dailyRes.headers['Content-Type'], 'text/csv; charset=utf-8');
  assert.equal(dailyRes.headers['Content-Disposition'], 'attachment; filename="vendor-account-daily.csv"');
  assert.equal(dailyRes.body, 'date,account_id,requests\n2026-12-16,acc-1,100\n');
});

test('AuthService 与 UpstreamService 支持管理员与供应商多会话隔离', async () => {
  const upstream = new UpstreamService(createSilentLogger());
  upstream.authenticateCredentials = async (username) => {
    if (username === 'admin_user') {
      return {
        meta: { role: 'admin' },
        cookies: new Map([['sid', 'cookie-admin']]),
        role: 'admin',
        vendorLevel: null,
        canManageVendors: true,
      };
    }
    return {
      meta: { role: 'vendor', vendor: { id: 'v-99', name: '华东供应商', level: 'standard', groups: ['g1'] } },
      cookies: new Map([['sid', 'cookie-vendor']]),
      role: 'vendor',
      vendorLevel: 'standard',
      canManageVendors: false,
    };
  };

  const authService = new AuthService(upstream, createSilentLogger());
  const adminLogin = await authService.login('admin_user', 'pass1');
  const vendorLogin = await authService.login('vendor_user', 'pass2');

  assert.notEqual(adminLogin.accessToken, vendorLogin.accessToken);
  assert.deepEqual(adminLogin.user.roles, ['admin']);
  assert.equal(adminLogin.user.canManageVendors, true);
  assert.deepEqual(vendorLogin.user.roles, ['vendor', 'vendor:standard']);
  assert.equal(vendorLogin.user.canManageVendors, false);
  assert.equal(vendorLogin.user.realName, '华东供应商');

  const adminSession = authService.getSession(adminLogin.accessToken);
  const vendorSession = authService.getSession(vendorLogin.accessToken);
  assert.ok(adminSession && vendorSession);

  await authSessionStorage.run(adminSession, async () => {
    assert.equal(upstream.isVendor(), false);
    assert.equal(upstream.accountsPrefix(), '/accounts');
    assert.equal(upstream.vendorsPrefix(), '/admin/vendors');
    assert.equal(upstream.canManageVendors(), true);
    const status = await upstream.getStatus();
    assert.equal(status.username, 'admin_user');
    assert.equal(status.role, 'admin');
  });

  await authSessionStorage.run(vendorSession, async () => {
    assert.equal(upstream.isVendor(), true);
    assert.equal(upstream.accountsPrefix(), '/vendor/accounts');
    assert.equal(upstream.vendorsPrefix(), '/vendor/vendors');
    assert.equal(upstream.canManageVendors(), false);
    const status = await upstream.getStatus();
    assert.equal(status.username, 'vendor_user');
    assert.equal(status.role, 'vendor');
    assert.equal(status.vendorLevel, 'standard');
  });

  authService.logout(vendorLogin.accessToken);
  assert.equal(authService.getSession(vendorLogin.accessToken), null);
  assert.ok(authService.getSession(adminLogin.accessToken));
});

test('listVendors normalizes nested subtree usage metrics from upstream usage-summary', async () => {
  const upstream = new UpstreamService(createSilentLogger());
  upstream.ensureAuthenticated = async () => true;
  upstream.request = async (apiPath) => {
    if (apiPath.startsWith('/admin/vendors/usage-summary')) {
      return {
        currency: 'USD',
        totals: {
          requests: 5360,
          active_accounts: 21,
          estimated_amount: '228.32258',
          vendor_amount: '0',
        },
        items: [
          {
            vendor_id: 'v_1',
            total_accounts: 0,
            direct_accounts: 0,
            subtree: {
              requests: 5360,
              succeeded_requests: 5245,
              active_accounts: 21,
              input_tokens: 16816760,
              output_tokens: 8851469,
              cache_read_tokens: 39889078,
              cache_write_tokens: 0,
              estimated_amount: '228.32258',
              vendor_amount: '0',
            },
          },
        ],
      };
    }
    return {
      total: 1,
      page: 1,
      limit: 20,
      items: [{ id: 'v_1', name: '子商一', username: 'sub1', enabled: true }],
    };
  };

  const res = await upstream.listVendors({ window: 'today', provider: 'antigravity' });
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].accounts_count, 21);
  assert.equal(res.items[0].usage.accounts_count, 21);
  assert.equal(res.items[0].usage.requests, 5360);
  assert.equal(res.items[0].usage.estimated_amount, '228.32258');
  assert.equal(res.items[0].usage.vendor_amount, '0');
  assert.equal(res.totals.requests, 5360);
});

test('UpstreamService 透传 start_date/end_date 并在无自定义日期时回退预设 window', async () => {
  const upstream = new UpstreamService(createSilentLogger());
  upstream.ensureAuthenticated = async () => true;
  upstream.isVendor = () => true;
  const requestedPaths = [];
  upstream.request = async (apiPath) => {
    requestedPaths.push(apiPath);
    return { items: [], total: 0 };
  };

  await upstream.getDashboard({
    provider: 'antigravity',
    start_date: '2026-12-01',
    end_date: '2026-12-10',
  });
  await upstream.getUsageOverview({
    provider: 'antigravity',
    window: '7d',
  });
  await upstream.listVendors({
    provider: 'antigravity',
    start_date: '2026-12-05',
    end_date: '2026-12-12',
  });

  assert.ok(requestedPaths.some((p) => p.includes('/vendor/pool-overview?start_date=2026-12-01&end_date=2026-12-10')));
  assert.ok(requestedPaths.some((p) => p.includes('/vendor/metrics?start_date=2026-12-01&end_date=2026-12-10')));
  assert.ok(requestedPaths.some((p) => p.includes('/vendor/metrics?window=7d&provider=antigravity')));
  assert.ok(requestedPaths.some((p) => p.includes('/vendor/vendors/usage-summary?start_date=2026-12-05&end_date=2026-12-12')));
});

test('开发免登录默认匹配全局上游角色和供应商权限，并允许显式覆盖', (t) => {
  const previousRole = process.env.DEV_BYPASS_ROLE;
  t.after(() => {
    if (previousRole === undefined) delete process.env.DEV_BYPASS_ROLE;
    else process.env.DEV_BYPASS_ROLE = previousRole;
  });
  delete process.env.DEV_BYPASS_ROLE;

  const logger = createSilentLogger();
  const upstream = new UpstreamService(logger);
  const auth = new AuthService(upstream, logger);
  upstream.meta = null;
  assert.equal(auth.getDevBypassSession().role, 'admin');

  for (const vendorLevel of ['standard', 'agent', 'manager']) {
    upstream.meta = { role: 'vendor', vendor: { level: vendorLevel } };
    const user = auth.toPublicUser(auth.getDevBypassSession());
    assert.deepEqual(user.roles, ['vendor', `vendor:${vendorLevel}`]);
    assert.equal(user.canManageVendors, vendorLevel !== 'standard');
  }

  process.env.DEV_BYPASS_ROLE = 'admin';
  assert.equal(auth.getDevBypassSession().role, 'admin');
  process.env.DEV_BYPASS_ROLE = 'vendor:standard';
  assert.equal(auth.getDevBypassSession().vendorLevel, 'standard');

  delete process.env.DEV_BYPASS_ROLE;
  upstream.meta = { role: 'admin' };
  assert.equal(auth.getDevBypassSession().role, 'admin');
});

test('UpstreamService 在 dev-bypass 会话下回退全局上游会话，不抛出 401', async () => {
  const upstream = new UpstreamService(createSilentLogger());
  upstream.cookies.set('sid', 'global-sid');
  upstream.meta = { role: 'vendor', vendor: { groups: ['反重力蒸馏'] } };

  const devBypassSession = {
    token: 'dev-bypass',
    username: 'dev-admin',
    role: 'admin',
    vendorLevel: null,
    canManageVendors: true,
    meta: {},
    cookies: new Map(),
    lastLoginAt: new Date().toISOString(),
    lastActiveAt: Date.now(),
  };

  const meta = await authSessionStorage.run(devBypassSession, () => upstream.ensureAuthenticated());
  assert.equal(meta.role, 'vendor');
  assert.equal(upstream.isVendor(), true);
});

test('OnboardController 与 UpstreamService.oauthBegin/Complete 在供应商未传分组时回退供应商分配分组', async () => {
  const upstream = new UpstreamService(createSilentLogger());
  upstream.ensureAuthenticated = async () => ({ role: 'vendor', vendor: { groups: ['反重力蒸馏'] } });
  upstream.meta = { role: 'vendor', vendor: { groups: ['反重力蒸馏'] } };

  const requests = [];
  upstream.request = async (apiPath, opts = {}) => {
    requests.push({ apiPath, method: opts.method, body: opts.body });
    if (apiPath.endsWith('/onboard/oauth/begin')) {
      return {
        id: 'onboard_123',
        authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth?state=abc',
        status: 'pending',
      };
    }
    if (apiPath.endsWith('/onboard/oauth/onboard_123/complete')) {
      return { id: 'acct_123', name: 'test@example.com' };
    }
    return { cancelled: true };
  };

  const controller = new OnboardController(upstream);
  const beginRes = await controller.oauthBegin({ provider: 'antigravity', groups: '' });
  assert.equal(beginRes.ok, true);
  assert.equal(beginRes.data.id, 'onboard_123');
  assert.equal(beginRes.data.authorize_url, 'https://accounts.google.com/o/oauth2/v2/auth?state=abc');
  assert.equal(requests[0].apiPath, '/vendor/accounts/onboard/oauth/begin');
  assert.deepEqual(requests[0].body.groups, ['反重力蒸馏']);

  const completeRes = await controller.oauthComplete('onboard_123', {
    provider: 'antigravity',
    groups: '',
    code: 'code_xyz',
  });
  assert.equal(completeRes.ok, true);
  assert.equal(requests[1].apiPath, '/vendor/accounts/onboard/oauth/onboard_123/complete');
  assert.deepEqual(requests[1].body.groups, ['反重力蒸馏']);
  assert.equal(requests[1].body.code, 'code_xyz');
});

test('UpstreamService.extractErrorMessage 对 device_auth_unsupported 与 vendor_forbidden 返回中文提示', () => {
  const upstream = new UpstreamService(createSilentLogger());
  const deviceMsg = upstream.extractErrorMessage(
    { error: { type: 'device_auth_unsupported', message: 'authorization provider did not complete the operation' } },
    400,
  );
  const scopeMsg = upstream.extractErrorMessage(
    { error: { type: 'vendor_forbidden', message: 'vendor operation exceeds assigned scope' } },
    403,
  );
  assert.ok(deviceMsg.includes('暂不支持设备码授权'));
  assert.ok(scopeMsg.includes('超出当前供应商已分配的权限或分组范围'));
});
