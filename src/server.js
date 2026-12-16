import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { UpstreamClient, UpstreamError } from './upstreamClient.js';
import { SupplyHubClient } from './supplyHubClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../public');

const isDev = process.argv.includes('--dev', 2);
const PORT = isDev ? Number(process.env.DEV_PORT || 3001) : Number(process.env.PORT || 3000);
const tunnelPassword = process.env.UPLOADER_TUNNEL_PASSWORD || '';
const tunnelEnabled = !isDev && (process.env.UPLOADER_TUNNEL_ENABLED === '1' || Boolean(tunnelPassword));
const HOST = isDev || tunnelEnabled ? '127.0.0.1' : undefined;

if (tunnelEnabled && !/^[A-Za-z0-9_-]{32,}$/.test(tunnelPassword)) {
  throw new Error('UPLOADER_TUNNEL_PASSWORD must be a randomly generated base64url password of at least 32 characters.');
}

const upstream = new UpstreamClient({
  baseUrl: process.env.UPSTREAM_BASE_URL || 'https://d1ogpuv0mrjjvp.cloudfront.net',
  username: process.env.UPSTREAM_USERNAME || '',
  password: process.env.UPSTREAM_PASSWORD || '',
  defaultGroup: process.env.DEFAULT_GROUP || '',
  defaultProxyPoolId: process.env.DEFAULT_PROXY_POOL_ID || '',
  defaultConcurrency: process.env.DEFAULT_CONCURRENCY || '',
  keepaliveIntervalMin: process.env.KEEPALIVE_INTERVAL_MIN ?? 30,
  cookieStorePath: process.env.COOKIE_STORE_PATH ?? '.session-cookie.json',
});

const supplyHub = new SupplyHubClient({
  baseUrl: process.env.SUPPLYHUB_BASE_URL || 'https://apihub.nicoai.store',
  username: process.env.SUPPLYHUB_USERNAME || '',
  password: process.env.SUPPLYHUB_PASSWORD || '',
  keepaliveIntervalMin: process.env.KEEPALIVE_INTERVAL_MIN ?? 30,
  tokenStorePath: process.env.SUPPLYHUB_TOKEN_STORE_PATH ?? '.supplyhub-token.json',
});

const app = express();

if (isDev) {
  app.use((req, res, next) => {
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.get('Host') || '')) {
      return res.sendStatus(403);
    }
    res.set('Content-Security-Policy', "frame-ancestors 'none'");
    return next();
  });
}

if (tunnelEnabled) {
  const expected = createHash('sha256').update(`uploader:${tunnelPassword}`).digest();

  app.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('Content-Security-Policy', "frame-ancestors 'none'");

    if (req.get('X-Forwarded-Proto') === 'http') {
      return res.sendStatus(403);
    }

    const credentials = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(req.get('Authorization') || '');
    if (credentials) {
      const received = createHash('sha256').update(Buffer.from(credentials[1], 'base64')).digest();
      if (timingSafeEqual(received, expected)) {
        return next();
      }
    }

    return res.set('WWW-Authenticate', 'Basic realm="Account Uploader", charset="UTF-8"').sendStatus(401);
  });
}

if (isDev || tunnelEnabled) {
  // A browser cannot attach this header to a cross-origin request without CORS approval.
  app.use('/api', (req, res, next) => {
    if (req.get('X-Account-Uploader-Request') !== '1') {
      return res.status(403).json({ ok: false, error: '缺少请求来源标记' });
    }
    return next();
  });
}

app.use(express.json({ limit: '10mb' }));
app.use(express.static(publicDir));

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get(
  '/api/status',
  asyncRoute(async (req, res) => {
    const verify = req.query.verify === '1' || req.query.verify === 'true';
    const status = await upstream.getStatus({ verify });
    res.json({ ok: true, data: status });
  }),
);

app.post(
  '/api/reconnect',
  asyncRoute(async (_req, res) => {
    await upstream.login();
    const status = await upstream.getStatus();
    res.json({ ok: true, data: status });
  }),
);

app.get(
  '/api/options',
  asyncRoute(async (_req, res) => {
    const options = await upstream.getOptions();
    res.json({ ok: true, data: options });
  }),
);

app.get(
  '/api/dashboard',
  asyncRoute(async (req, res) => {
    const data = await upstream.getDashboard({
      window: req.query.window ? String(req.query.window) : 'today',
      provider: req.query.provider ? String(req.query.provider) : '',
    });
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/accounts',
  asyncRoute(async (req, res) => {
    const data = await upstream.listAccounts({
      page: req.query.page || 1,
      limit: req.query.limit || 20,
      q: req.query.q || '',
      provider: req.query.provider || '',
      status: req.query.status || '',
      group: req.query.group || '',
      account_type: req.query.account_type || '',
      include_runtime: req.query.include_runtime ?? '1',
      include_revenue: req.query.include_revenue ?? '1',
    });
    res.json({ ok: true, data });
  }),
);

app.patch(
  '/api/accounts/:id/status',
  asyncRoute(async (req, res) => {
    const data = await upstream.patchAccountStatus(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/accounts/:id/refresh-auth',
  asyncRoute(async (req, res) => {
    const data = await upstream.refreshAccountAuth(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/accounts/:id/probe-quota',
  asyncRoute(async (req, res) => {
    const data = await upstream.probeAccountQuota(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.delete(
  '/api/accounts/:id',
  asyncRoute(async (req, res) => {
    const data = await upstream.deleteAccount(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/vendors',
  asyncRoute(async (req, res) => {
    const data = await upstream.listVendors({
      page: req.query.page || 1,
      limit: req.query.limit || 20,
      q: req.query.q || '',
      team_id: req.query.team_id || '',
      window: req.query.window ? String(req.query.window) : 'today',
      provider: req.query.provider ? String(req.query.provider) : '',
      include_usage: req.query.include_usage ?? '1',
    });
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/vendors',
  asyncRoute(async (req, res) => {
    const data = await upstream.createVendor(req.body);
    res.json({ ok: true, data });
  }),
);

app.put(
  '/api/vendors/:id',
  asyncRoute(async (req, res) => {
    const data = await upstream.updateVendor(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.delete(
  '/api/vendors/:id',
  asyncRoute(async (req, res) => {
    const data = await upstream.deleteVendor(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/onboard/direct',
  asyncRoute(async (req, res) => {
    const account = await upstream.onboardDirect(req.body);
    res.json({ ok: true, data: account });
  }),
);

app.post(
  '/api/onboard/batch',
  asyncRoute(async (req, res) => {
    const summary = await upstream.onboardBatch(req.body);
    res.json({ ok: true, data: summary });
  }),
);

app.post(
  '/api/onboard/oauth/begin',
  asyncRoute(async (req, res) => {
    const data = await upstream.oauthBegin(req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/onboard/oauth/:id/complete',
  asyncRoute(async (req, res) => {
    const data = await upstream.oauthComplete(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.delete(
  '/api/onboard/oauth/:id',
  asyncRoute(async (req, res) => {
    const data = await upstream.oauthCancel(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/onboard/device/begin',
  asyncRoute(async (req, res) => {
    const data = await upstream.deviceBegin(req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/onboard/device/:id/poll',
  asyncRoute(async (req, res) => {
    const data = await upstream.devicePoll(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.delete(
  '/api/onboard/device/:id',
  asyncRoute(async (req, res) => {
    const data = await upstream.deviceCancel(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/onboard/claude-container/begin',
  asyncRoute(async (req, res) => {
    const data = await upstream.claudeContainerBegin(req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/onboard/claude-container/:accountId/submit',
  asyncRoute(async (req, res) => {
    const data = await upstream.claudeContainerSubmit(req.params.accountId, req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/onboard/claude-container/import-rt',
  asyncRoute(async (req, res) => {
    const data = await upstream.claudeContainerImportRt(req.body);
    res.json({ ok: true, data });
  }),
);

app.delete(
  '/api/onboard/claude-container/:accountId/:flowId',
  asyncRoute(async (req, res) => {
    const data = await upstream.claudeContainerCancel(req.params.accountId, req.params.flowId);
    res.json({ ok: true, data });
  }),
);

/* ==================== Supply Hub (apihub.nicoai.store) Routes ==================== */

app.get(
  '/api/supplyhub/status',
  asyncRoute(async (req, res) => {
    const verify = req.query.verify === '1' || req.query.verify === 'true';
    const data = await supplyHub.getStatus({ verify });
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/reconnect',
  asyncRoute(async (_req, res) => {
    await supplyHub.login();
    const data = await supplyHub.getStatus();
    res.json({ ok: true, data });
  }),
);

// Account (nevermore) board
app.get(
  '/api/supplyhub/nevermore/options',
  asyncRoute(async (req, res) => {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await supplyHub.getNevermoreOptions({ refresh });
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/nevermore/dashboard',
  asyncRoute(async (_req, res) => {
    const data = await supplyHub.getNevermoreDashboard();
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/nevermore/accounts',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.listNevermoreAccounts({
      limit: req.query.limit || 20,
      offset: req.query.offset || 0,
      client_type: req.query.client_type || '',
      q: req.query.q || '',
      status: req.query.status || '',
      include_amounts: req.query.include_amounts ?? '1',
    });
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/batch-jobs/precheck',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.precheckBatchJob(req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/batch-jobs',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.createBatchJob(req.body);
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/nevermore/batch-jobs',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.listBatchJobs({
      limit: req.query.limit || 20,
      offset: req.query.offset || 0,
    });
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/nevermore/batch-jobs/:id/rows',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.getBatchJobRows(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/batch-jobs/:id/stop',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.stopBatchJob(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/self-login/start',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.selfLoginStart(req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/self-login/:id/auth-start',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.selfLoginAuthStart(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/self-login/:id/callback',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.selfLoginCallback(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/nevermore/self-login/:id/status',
  asyncRoute(async (req, res) => {
    const reauth = req.query.reauth === '1' || req.query.reauth === 'true';
    const data = await supplyHub.selfLoginStatus(req.params.id, { reauth });
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/self-login/:id/abandon',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.selfLoginAbandon(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/nevermore/deliveries',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.listDeliveries({
      limit: req.query.limit || 20,
      offset: req.query.offset || 0,
      q: req.query.q || '',
      state: req.query.state || '',
    });
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/nevermore/deliveries',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.createDelivery(req.body);
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/rt-extractor/auth-url',
  asyncRoute(async (_req, res) => {
    const data = await supplyHub.rtExtractorAuthUrl();
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/rt-extractor/exchange',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.rtExtractorExchange(req.body);
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/rt-extractor/records',
  asyncRoute(async (_req, res) => {
    const data = await supplyHub.rtExtractorRecords();
    res.json({ ok: true, data });
  }),
);

// API KEY (newapi) board
app.get(
  '/api/supplyhub/newapi/dashboard',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.getNewApiDashboard({
      hours: req.query.hours || 24,
    });
    res.json({ ok: true, data });
  }),
);

app.get(
  '/api/supplyhub/newapi/options',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.getNewApiOptions(req.query.protocol || 'openai');
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/newapi/resources',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.createResource(req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/newapi/channels/:id/probe',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.probeChannel(req.params.id, req.body);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/newapi/channels/:id/enable',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.enableChannel(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/newapi/channels/:id/disable',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.disableChannel(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/newapi/tasks/:id/retry',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.retryTask(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.post(
  '/api/supplyhub/newapi/sites/:id/test',
  asyncRoute(async (req, res) => {
    const data = await supplyHub.testSite(req.params.id);
    res.json({ ok: true, data });
  }),
);

app.use((err, _req, res, _next) => {
  const status = err instanceof UpstreamError && err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error(`[server] Error (${status}):`, err.message);
  res.status(status).json({
    ok: false,
    error: err.message || '服务端错误',
    details: err instanceof UpstreamError ? err.upstreamBody : undefined,
  });
});

app.listen({ port: PORT, host: HOST }, async () => {
  console.log(`[server] Account uploader listening on http://${HOST || 'localhost'}:${PORT}`);

  if (!upstream.isConfigured()) {
    console.warn('[server] UPSTREAM_USERNAME / UPSTREAM_PASSWORD not configured in .env yet.');
  } else {
    try {
      await upstream.ensureAuthenticated();
    } catch (err) {
      console.error('[server] Initial sub-club login failed:', err.message);
    }
    upstream.startKeepalive();
  }

  if (!supplyHub.isConfigured()) {
    console.warn('[server] SUPPLYHUB_USERNAME / SUPPLYHUB_PASSWORD not configured in .env yet.');
  } else {
    try {
      await supplyHub.ensureAuthenticated();
    } catch (err) {
      console.error('[server] Initial Supply Hub login failed:', err.message);
    }
    supplyHub.startKeepalive();
  }
});
