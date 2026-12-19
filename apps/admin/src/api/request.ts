import type { RequestClientOptions } from '@vben/request';

import { useAppConfig } from '@vben/hooks';
import { errorMessageResponseInterceptor, RequestClient } from '@vben/request';
import { useAccessStore, useUserStore } from '@vben/stores';

import { ElMessage } from 'element-plus';

import { router } from '#/router';
import { useAuthStore } from '#/store';

export interface RequestErrorOptions {
  /** 错误由调用方展示或降级，仍拒绝请求并处理会话失效。 */
  silentError?: boolean;
}

declare module '@vben/request' {
  interface AxiosRequestConfig extends RequestErrorOptions {}
}

export function formatSafeText(input: unknown, fallback = ''): string {
  if (input === undefined || input === null) return fallback;
  let text = typeof input === 'string' ? input : String(input);
  if (!text) return fallback;
  if (/\b(?:UPSTREAM|SUPPLYHUB)_(?:USERNAME|PASSWORD)\b/.test(text)) {
    return '上游连接尚未配置，请联系管理员。';
  }
  text = text.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 [REDACTED]');
  text = text.replace(
    /("(?:password|token|secret|refresh_token|access_token|session_key|cookie|api_key)"\s*:\s*)"[^"]*"/gi,
    '$1"[REDACTED]"',
  );
  return text || fallback;
}

/** 列表加载失败只展示可操作的中文说明，不回显请求库或上游的原始错误。 */
export function formatLoadError(error: unknown, fallback = '数据加载失败'): string {
  const cause = error as null | {
    code?: string;
    message?: string;
    response?: { data?: { error?: string; message?: string }; status?: number };
  };
  const data = cause?.response?.data;
  const message = formatSafeText(data?.error || data?.message || cause?.message);
  const status = cause?.response?.status ?? Number(message.match(/status code (\d{3})/i)?.[1]);
  if (message.includes('上游连接尚未配置')) return '上游连接尚未配置，请联系管理员配置后重试。';
  if (status === 401) return '登录已失效，请重新登录。';
  if (status === 403) return '没有查看权限，请联系管理员确认权限后重试。';
  if (status === 429) return '请求过于频繁，请稍后重试。';
  if (status === 408 || status === 504 || cause?.code === 'ECONNABORTED' || /timeout|超时/i.test(message)) {
    return '请求超时，请稍后重试。';
  }
  if (status >= 500 && status < 600) return `服务暂时不可用（${status}），请稍后重试。`;
  if (cause?.code === 'ERR_NETWORK' || /network error|failed to fetch/i.test(message)) {
    return '无法连接服务器，请检查网络后重试。';
  }
  return `${fallback}，请稍后重试。`;
}

const { apiURL } = useAppConfig(import.meta.env, import.meta.env.PROD);
const resolvedApiURL = apiURL || '/api';
// 穿透入口的 Basic Auth 由浏览器保留在 Authorization。
const sessionHeader = import.meta.env.VITE_UPLOADER_TUNNEL === 'true'
  ? 'X-Account-Uploader-Session'
  : 'Authorization';

function createRequestClient(baseURL: string, options?: RequestClientOptions) {
  const client = new RequestClient({
    ...options,
    baseURL,
  });

  // 所有接口请求统一附带防 CSRF 自定义来源标记头与登录 Bearer Token
  client.addRequestInterceptor({
    fulfilled: async (config) => {
      config.headers['X-Account-Uploader-Request'] = '1';
      const accessStore = useAccessStore();
      if (accessStore.accessToken && accessStore.accessToken !== 'gateway-session') {
        config.headers[sessionHeader] = `Bearer ${accessStore.accessToken}`;
      }
      return config;
    },
  });

  // 兼容后端 { ok: true, data } 统一响应格式
  client.addResponseInterceptor({
    fulfilled: (response) => {
      const body = response.data as Record<string, any>;
      if (body && typeof body === 'object' && 'ok' in body) {
        if (body.ok === false) {
          const msg = formatSafeText(body.error || body.message, '请求失败');
          // 业务错误也沿用请求选项，不把含鉴权头和表单的完整配置附到错误上。
          return Promise.reject(Object.assign(new Error(msg), {
            silentError: response.config.silentError,
          }));
        }
        return body.data;
      }
      return response.data;
    },
  });

  const visibleErrors = new Set<string>();

  client.addResponseInterceptor(
    errorMessageResponseInterceptor((msg: string, error) => {
      const status = error?.response?.status;
      if (status === 401) {
        const accessStore = useAccessStore();
        const userStore = useUserStore();
        const authStore = useAuthStore();
        const currentPath = router.currentRoute.value.path;
        // 同步阻断 dev 免登录，防止跳往登录页时被路由守卫踢回首页造成死循环
        authStore.blockDevBypass();
        if (accessStore.accessToken) {
          accessStore.setAccessToken(null);
          accessStore.setIsAccessChecked(false);
          userStore.setUserInfo(null);
        }
        if (currentPath !== '/auth/login') {
          void router.replace({
            path: '/auth/login',
            query: { redirect: encodeURIComponent(router.currentRoute.value.fullPath) },
          });
        }
      }
      if (error?.config?.silentError || error?.silentError) return;

      const responseData = error?.response?.data ?? {};
      const errorMessage = formatSafeText(responseData?.error ?? responseData?.message, '');
      const isListRead = error?.config?.method === 'get' &&
        ['/accounts', '/accounts/archived', '/usage/overview', '/usage/requests', '/vendors'].includes(error.config.url);
      const message = isListRead
        ? formatLoadError(error)
        : (errorMessage || formatSafeText(msg)).trim() || '请求失败';
      if (visibleErrors.has(message)) return;
      visibleErrors.add(message);
      ElMessage.error({
        message,
        duration: 3000,
        onClose: () => visibleErrors.delete(message),
      });
    }),
  );

  return client;
}

export const requestClient = createRequestClient(resolvedApiURL, {
  responseReturn: 'body',
});

export const baseRequestClient = requestClient;
