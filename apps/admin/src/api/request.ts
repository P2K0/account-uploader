import type { RequestClientOptions } from '@vben/request';

import { useAppConfig } from '@vben/hooks';
import { errorMessageResponseInterceptor, RequestClient } from '@vben/request';
import { useAccessStore, useUserStore } from '@vben/stores';

import { ElMessage } from 'element-plus';

import { router } from '#/router';
import { useAuthStore } from '#/store';

export function formatSafeText(input: unknown, fallback = ''): string {
  if (input === undefined || input === null) return fallback;
  let text = typeof input === 'string' ? input : String(input);
  if (!text) return fallback;
  text = text.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 [REDACTED]');
  text = text.replace(
    /("(?:password|token|secret|refresh_token|access_token|session_key|cookie|api_key)"\s*:\s*)"[^"]*"/gi,
    '$1"[REDACTED]"',
  );
  return text || fallback;
}

const { apiURL } = useAppConfig(import.meta.env, import.meta.env.PROD);
const resolvedApiURL = apiURL || '/api';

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
        config.headers.Authorization = `Bearer ${accessStore.accessToken}`;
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
          return Promise.reject(new Error(msg));
        }
        return body.data;
      }
      return response.data;
    },
  });

  let last401ToastAt = 0;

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
        const now = Date.now();
        if (now - last401ToastAt < 2000) {
          return;
        }
        last401ToastAt = now;
      }
      const responseData = error?.response?.data ?? {};
      const errorMessage = formatSafeText(responseData?.error ?? responseData?.message, '');
      ElMessage.error(errorMessage || formatSafeText(msg, '请求失败'));
    }),
  );

  return client;
}

export const requestClient = createRequestClient(resolvedApiURL, {
  responseReturn: 'body',
});

export const baseRequestClient = requestClient;
