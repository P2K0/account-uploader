import './env.js';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { AppModule } from './app.module.js';
import { AppLoggerService } from './common/logger.service.js';
import { isApplicationOnlyTunnel, repoRoot } from './env.js';

const adminDistDir = resolve(repoRoot, 'apps/admin/dist');
const legacyPublicDir = resolve(repoRoot, 'public');

export async function createNestApp() {
  const isDev = process.argv.includes('--dev', 2);
  const tunnelPassword = process.env.UPLOADER_TUNNEL_PASSWORD || '';
  const tunnelEnabled = !isDev && (process.env.UPLOADER_TUNNEL_ENABLED === '1' || Boolean(tunnelPassword));
  const applicationOnlyTunnel = isApplicationOnlyTunnel();

  if (tunnelEnabled && !applicationOnlyTunnel && !/^[A-Za-z0-9_-]{32,}$/.test(tunnelPassword)) {
    throw new Error(
      'UPLOADER_TUNNEL_PASSWORD must be a randomly generated base64url password of at least 32 characters.',
    );
  }

  const app = await NestFactory.create(AppModule, { bufferLogs: true, bodyParser: false });
  app.enableShutdownHooks();
  const logger = app.get(AppLoggerService);
  app.useLogger(logger);

  const expressApp = app.getHttpAdapter().getInstance();

  if (isDev) {
    expressApp.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.get('Host') || '')) {
        return res.sendStatus(403);
      }
      res.set('Content-Security-Policy', "frame-ancestors 'none'");
      return next();
    });
  }

  if (tunnelEnabled) {
    const expected = applicationOnlyTunnel
      ? null
      : createHash('sha256').update(`uploader:${tunnelPassword}`).digest();
    expressApp.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      res.set('Cache-Control', 'private, no-store');
      res.set('Content-Security-Policy', "frame-ancestors 'none'");

      const proto = req.get('X-Forwarded-Proto');
      if (expected === null) {
        return proto === 'https' ? next() : res.sendStatus(403);
      }
      if (proto === 'http') {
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
    // 浏览器跨源请求在未获 CORS 许可时无法附带该自定义头，用于防止 CSRF
    expressApp.use('/api', (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.get('X-Account-Uploader-Request') !== '1') {
        return res.status(403).json({ ok: false, error: '缺少请求来源标记' });
      }
      return next();
    });
  }

  expressApp.use(express.json({ limit: '10mb' }));
  expressApp.use(express.urlencoded({ extended: true, limit: '10mb' }));

  const disableStaticAdmin = process.env.DISABLE_STATIC_ADMIN === '1';
  if (disableStaticAdmin) {
    expressApp.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        return next();
      }
      return res.status(404).json({
        ok: false,
        error: 'Static admin disabled in dev mode; please access Vite dev server (pnpm run dev:admin)',
      });
    });
  } else {
    const publicDir = existsSync(join(adminDistDir, 'index.html')) ? adminDistDir : legacyPublicDir;
    expressApp.use(express.static(publicDir, { index: 'index.html' }));
    expressApp.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        return next();
      }
      if (extname(req.path)) {
        return res.status(404).json({ ok: false, error: 'Not Found' });
      }
      return res.sendFile(join(publicDir, 'index.html'));
    });
  }

  await app.init();
  return { app, isDev, tunnelEnabled };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) {
  const { app, isDev, tunnelEnabled } = await createNestApp();
  const logger = app.get(AppLoggerService);
  const port = isDev ? Number(process.env.DEV_PORT || 3001) : Number(process.env.PORT || 3000);
  const host = isDev || tunnelEnabled ? '127.0.0.1' : process.env.HOST || '0.0.0.0';
  await app.listen(port, host);
  logger.log(`Account uploader listening on http://${host}:${port} (日志目录: ${logger.getLogDir()})`, 'Bootstrap');
}
