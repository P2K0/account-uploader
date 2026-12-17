import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { get } from 'node:http';
import { createServer } from 'node:net';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const project = fileURLToPath(new URL('../', import.meta.url));
const tunnelPassword = 'local-test-fixture_G6Y8ySErK5A5jwZx';

async function startServer(t, args = []) {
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

  return (path, headers = {}) => new Promise((resolve, reject) => {
    const request = get(`http://127.0.0.1:${port}${path}`, { headers, signal: AbortSignal.timeout(5000) }, (response) => {
      response.resume();
      resolve(response);
    });
    request.on('error', reject);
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
