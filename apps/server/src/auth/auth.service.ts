import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AppLoggerService } from '../common/logger.service.js';
import { UpstreamService } from '../upstream/upstream.service.js';
import type { AuthSession } from './auth-context.js';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface PublicUserInfo {
  userId: string;
  username: string;
  realName: string;
  role: 'admin' | 'vendor';
  vendorLevel: string | null;
  roles: string[];
  canManageVendors: boolean;
  desc: string;
  avatar: string;
}

@Injectable()
export class AuthService {
  private readonly sessions = new Map<string, AuthSession>();
  private readonly devBypassSession: AuthSession = {
    token: 'dev-bypass',
    username: 'dev-admin',
    role: 'admin',
    vendorLevel: null,
    canManageVendors: true,
    meta: {},
    cookies: new Map<string, string>(),
    lastLoginAt: new Date().toISOString(),
    lastActiveAt: Date.now(),
  };

  constructor(
    private readonly upstream: UpstreamService,
    private readonly logger: AppLoggerService,
  ) {}

  /**
   * --dev 本地开发模式下默认不启用登录，除非显式设置 DEV_BYPASS_AUTH=0 / false
   */
  isDevBypassEnabled(): boolean {
    const isDev = process.argv.includes('--dev', 2);
    if (!isDev) return false;
    const raw = (process.env.DEV_BYPASS_AUTH ?? '').trim().toLowerCase();
    return raw !== '0' && raw !== 'false';
  }

  /**
   * 开发免登录默认沿用全局上游账号角色，可通过 DEV_BYPASS_ROLE 覆盖。
   */
  getDevBypassSession(): AuthSession {
    const overrideRole = process.env.DEV_BYPASS_ROLE?.trim().toLowerCase();
    const isVendorOverride = overrideRole === 'vendor' || overrideRole?.startsWith('vendor:');
    const upstreamRole = this.upstream.getConfiguredAccountRole();
    const role = overrideRole ? (isVendorOverride ? 'vendor' : 'admin') : upstreamRole.role;
    const vendorLevel = overrideRole
      ? isVendorOverride ? overrideRole.split(':')[1] || 'standard' : null
      : upstreamRole.vendorLevel;

    const session: AuthSession = {
      ...this.devBypassSession,
      username: role === 'vendor' ? `dev-vendor-${vendorLevel || 'standard'}` : 'dev-admin',
      role,
      vendorLevel,
      canManageVendors:
        role === 'admin' || vendorLevel === 'agent' || vendorLevel === 'manager',
      lastActiveAt: Date.now(),
    };
    return session;
  }

  /**
   * 清理过期或已失效的内存会话
   */
  private pruneExpiredSessions(now = Date.now()) {
    for (const [token, session] of this.sessions.entries()) {
      if (session.invalidated || now - session.lastActiveAt > SESSION_TTL_MS) {
        this.sessions.delete(token);
      }
    }
  }

  /**
   * 将会话转换为前端可安全消费的用户信息
   */
  toPublicUser(session: AuthSession): PublicUserInfo {
    const isVendor = session.role === 'vendor';
    const roles: string[] = isVendor
      ? ['vendor', ...(session.vendorLevel ? [`vendor:${session.vendorLevel}`] : [])]
      : ['admin'];

    let desc = '星枢平台管理员';
    if (isVendor) {
      if (session.vendorLevel === 'agent') desc = '星枢代理供应商';
      else if (session.vendorLevel === 'manager') desc = '星枢管理供应商';
      else desc = '星枢供应商';
    }

    const vendorName = session.meta?.vendor?.name;
    const realName =
      typeof vendorName === 'string' && vendorName.trim() ? vendorName.trim() : session.username;

    return {
      userId: session.meta?.vendor?.id ? String(session.meta.vendor.id) : session.username,
      username: session.username,
      realName,
      role: session.role,
      vendorLevel: session.vendorLevel,
      roles,
      canManageVendors: session.canManageVendors,
      desc,
      avatar: '/avatar.png',
    };
  }

  /**
   * 使用上游账号密码登录并创建独立隔离会话
   */
  async login(username: string, password: string) {
    const cleanUser = String(username || '').trim();
    const rawPass = String(password || '');
    if (!cleanUser || !rawPass) {
      throw new UnauthorizedException('请输入用户名和密码');
    }

    this.pruneExpiredSessions();

    const auth = await this.upstream.authenticateCredentials(cleanUser, rawPass);
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();

    const session: AuthSession = {
      token,
      username: cleanUser,
      role: auth.role,
      vendorLevel: auth.vendorLevel,
      canManageVendors: auth.canManageVendors,
      meta: auth.meta,
      cookies: auth.cookies,
      lastLoginAt: new Date(now).toISOString(),
      lastActiveAt: now,
    };

    this.sessions.set(token, session);
    this.logger.log(
      `用户 "${cleanUser}" 登录成功 (角色: ${session.role}${session.vendorLevel ? `:${session.vendorLevel}` : ''})`,
      'Auth',
    );

    return {
      accessToken: token,
      user: this.toPublicUser(session),
    };
  }

  /**
   * 根据 Bearer Token 获取有效会话
   */
  getSession(token: string | null | undefined): AuthSession | null {
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session) return null;
    const now = Date.now();
    if (session.invalidated || now - session.lastActiveAt > SESSION_TTL_MS) {
      this.sessions.delete(token);
      return null;
    }
    session.lastActiveAt = now;
    return session;
  }

  /**
   * 注销并清理指定会话
   */
  logout(token: string | null | undefined) {
    if (!token) return;
    const session = this.sessions.get(token);
    if (session) {
      session.invalidated = true;
      session.cookies.clear();
      this.sessions.delete(token);
      this.logger.log(`用户 "${session.username}" 已退出登录`, 'Auth');
    }
  }
}
