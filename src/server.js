import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UpstreamClient, UpstreamError } from './upstreamClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../public');

const PORT = Number(process.env.PORT || 3000);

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

const app = express();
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

app.use((err, _req, res, _next) => {
  const status = err instanceof UpstreamError && err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error(`[server] Error (${status}):`, err.message);
  res.status(status).json({
    ok: false,
    error: err.message || '服务端错误',
    details: err instanceof UpstreamError ? err.upstreamBody : undefined,
  });
});

app.listen(PORT, async () => {
  console.log(`[server] Account uploader listening on http://localhost:${PORT}`);
  if (!upstream.isConfigured()) {
    console.warn('[server] UPSTREAM_USERNAME / UPSTREAM_PASSWORD not configured in .env yet.');
    return;
  }
  try {
    await upstream.ensureAuthenticated();
    upstream.startKeepalive();
  } catch (err) {
    console.error('[server] Initial upstream login failed:', err.message);
    upstream.startKeepalive();
  }
});
