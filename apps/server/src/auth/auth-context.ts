import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * 单个登录用户的独立上游会话上下文
 */
export interface AuthSession {
  token: string;
  username: string;
  role: 'admin' | 'vendor';
  vendorLevel: string | null;
  canManageVendors: boolean;
  meta: Record<string, any>;
  cookies: Map<string, string>;
  lastLoginAt: string;
  lastActiveAt: number;
  invalidated?: boolean;
}

export const authSessionStorage = new AsyncLocalStorage<AuthSession>();

/**
 * 获取当前请求绑定的多用户会话（若存在）
 */
export function getCurrentAuthSession(): AuthSession | undefined {
  return authSessionStorage.getStore();
}
