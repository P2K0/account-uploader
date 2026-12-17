import { Body, Controller, Get, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';

/**
 * 从 Authorization 请求头提取 Bearer Token
 */
export function extractBearerToken(authorization?: string): string | null {
  if (!authorization) return null;
  const match = /^Bearer\s+([A-Za-z0-9._~+/-]+={0,2})$/i.exec(authorization.trim());
  return match ? match[1] : null;
}

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() body: { username?: string; password?: string }) {
    const data = await this.authService.login(body?.username || '', body?.password || '');
    return { ok: true, data };
  }

  @Get('me')
  async me(@Headers('authorization') authorization?: string) {
    const token = extractBearerToken(authorization);
    const session =
      this.authService.getSession(token) ??
      (this.authService.isDevBypassEnabled() ? this.authService.getDevBypassSession() : null);
    if (!session) {
      throw new UnauthorizedException('未登录或会话已过期，请重新登录');
    }
    return { ok: true, data: this.authService.toPublicUser(session) };
  }

  @Post('logout')
  async logout(@Headers('authorization') authorization?: string) {
    const token = extractBearerToken(authorization);
    this.authService.logout(token);
    return { ok: true, data: { loggedOut: true } };
  }
}
