import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { authSessionStorage } from './auth-context.js';
import { extractBearerToken } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { isApplicationOnlyTunnel } from '../env.js';

// 无需登录即可访问的公开接口路径（相对于 /api 或完整路径）
const PUBLIC_API_PATHS = new Set(['/api/auth/login', '/api/auth/logout']);

@Injectable()
export class AuthMiddleware implements NestMiddleware {
  constructor(private readonly authService: AuthService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const fullPath = (req.originalUrl || req.url || '').split('?')[0];
    const token = extractBearerToken(
      req.get('authorization'),
      req.get('x-account-uploader-session'),
    );
    const session = this.authService.getSession(token);

    if (PUBLIC_API_PATHS.has(fullPath) || (fullPath === '/api/status' && !isApplicationOnlyTunnel())) {
      if (session) {
        return authSessionStorage.run(session, () => next());
      }
      return next();
    }

    const activeSession =
      session ?? (this.authService.isDevBypassEnabled() ? this.authService.getDevBypassSession() : null);

    if (!activeSession) {
      return res.status(401).json({
        ok: false,
        error: '未登录或会话已过期，请重新登录',
      });
    }

    // Supply Hub 属于管理员专属中台能力，禁止供应商越权访问
    if (fullPath.startsWith('/api/supplyhub/') && activeSession.role !== 'admin') {
      return res.status(403).json({
        ok: false,
        error: '仅管理员可访问 Supply Hub 接口',
      });
    }

    return authSessionStorage.run(activeSession, () => next());
  }
}
