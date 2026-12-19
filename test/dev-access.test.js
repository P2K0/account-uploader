import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer as createHttpServer, request as httpRequest } from 'node:http';
import { createServer } from 'node:net';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const project = fileURLToPath(new URL('../', import.meta.url));
const tunnelPassword = 'local-test-fixture_G6Y8ySErK5A5jwZx';

async function startServer(t, args = [], env = {}) {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close((error) => error ? reject(error) : resolve()));

  const server = spawn(process.execPath, ['apps/server/dist/main.js', ...args], {
    cwd: project,
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: 'nonexistent-test-env',
      PORT: String(port),
      DEV_PORT: String(port),
      UPLOADER_TUNNEL_ENABLED: '1',
      UPLOADER_TUNNEL_PASSWORD: tunnelPassword,
      UPSTREAM_USERNAME: '',
      UPSTREAM_PASSWORD: '',
      COOKIE_STORE_PATH: '',
      SUPPLYHUB_USERNAME: '',
      SUPPLYHUB_PASSWORD: '',
      SUPPLYHUB_TOKEN_STORE_PATH: '',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(server, 'close');
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await closed;
  });

  let startup = '';
  server.stdout.on('data', (chunk) => { startup += chunk; });
  server.stderr.on('data', (chunk) => { startup += chunk; });
  const deadline = Date.now() + 5000;
  while (!startup.includes(`:${port}`) && server.exitCode === null && Date.now() < deadline) {
    await setTimeout(25);
  }
  assert.match(startup, /Account uploader listening/, startup);

  return (path, headers = {}, body) => new Promise((resolve, reject) => {
    const request = httpRequest(`http://127.0.0.1:${port}${path}`, {
      headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.timeout(5000),
    }, (response) => {
      let content = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { content += chunk; });
      response.on('error', reject);
      response.on('end', () => resolve({
        content,
        headers: response.headers,
        statusCode: response.statusCode,
      }));
    });
    request.on('error', reject);
    request.end(body && JSON.stringify(body));
  });
}

test('dev permits the local homepage and API without login in a tunnel-configured workspace', async (t) => {
  const request = await startServer(t, ['--dev']);

  const homepage = await request('/');
  assert.equal(homepage.statusCode, 200);
  assert.equal(homepage.headers['www-authenticate'], undefined);
  assert.equal((await request('/api/status', { 'X-Account-Uploader-Request': '1' })).statusCode, 200);
});

test('dev still requires the browser request marker for API calls', async (t) => {
  const request = await startServer(t, ['--dev']);

  assert.equal((await request('/api/status')).statusCode, 403);
});

test('dev refuses a request addressed to a non-local hostname', async (t) => {
  const request = await startServer(t, ['--dev']);

  assert.equal((await request('/', { Host: 'example.org' })).statusCode, 403);
});

test('the tunnel instance requires login and a request marker for the API', async (t) => {
  const request = await startServer(t);
  const authorization = `Basic ${Buffer.from(`uploader:${tunnelPassword}`).toString('base64')}`;

  const homepage = await request('/');
  assert.equal(homepage.statusCode, 401);
  assert.match(homepage.headers['www-authenticate'], /^Basic realm="Account Uploader"/);
  assert.equal((await request('/api/status')).statusCode, 401);
  assert.equal((await request('/api/status', { authorization })).statusCode, 403);
  assert.equal((await request('/api/status', { authorization, 'X-Account-Uploader-Request': '1' })).statusCode, 200);
});

test('an application-only tunnel serves the login page over HTTPS and protects business APIs', async (t) => {
  const request = await startServer(t, [], {
    UPLOADER_TUNNEL_AUTH: 'app',
    UPLOADER_TUNNEL_PASSWORD: '',
  });
  const https = { 'X-Forwarded-Proto': 'https' };
  const marked = { ...https, 'X-Account-Uploader-Request': '1' };
  assert.equal((await request('/')).statusCode, 403);
  const homepage = await request('/', https);
  assert.equal(homepage.statusCode, 200);
  assert.equal(homepage.headers['www-authenticate'], undefined);
  assert.equal((await request('/api/auth/login', https, {})).statusCode, 403);
  assert.equal((await request('/api/auth/login', marked, {})).statusCode, 401);
  for (const path of ['/api/auth/me', '/api/status?verify=1', '/api/dashboard', '/api/vendors']) {
    const response = await request(path, marked);
    assert.equal(response.statusCode, 401, path);
    assert.equal(response.headers['www-authenticate'], undefined, path);
  }
});

test('the tunnel accepts Basic and application session authentication on the same request', async (t) => {
  const upstream = createHttpServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/admin-login') {
      res.setHeader('Set-Cookie', 'sid=fixture; Path=/; HttpOnly');
    }
    res.end(JSON.stringify({ role: 'vendor', vendor: { level: 'manager' } }));
  }).listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  t.after(() => new Promise((resolve) => upstream.close(resolve)));

  const request = await startServer(t, [], {
    UPSTREAM_BASE_URL: `http://127.0.0.1:${upstream.address().port}`,
  });
  const headers = {
    authorization: `Basic ${Buffer.from(`uploader:${tunnelPassword}`).toString('base64')}`,
    'X-Account-Uploader-Request': '1',
  };
  const login = await request('/api/auth/login', headers, {
    username: 'fixture-vendor',
    password: 'fixture-password',
  });
  assert.equal(login.statusCode, 201);
  const { accessToken } = JSON.parse(login.content).data;
  const session = { 'X-Account-Uploader-Session': `Bearer ${accessToken}` };
  assert.equal((await request('/api/auth/me', headers)).statusCode, 401);
  assert.equal((await request('/api/auth/me', { ...headers, ...session })).statusCode, 200);
  assert.equal((await request('/api/auth/me', { ...session, 'X-Account-Uploader-Request': '1' })).statusCode, 401);
  await request('/api/auth/logout', { ...headers, ...session }, {});
  assert.equal((await request('/api/auth/me', { ...headers, ...session })).statusCode, 401);
});
