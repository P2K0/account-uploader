import type { Router } from 'vue-router';

import { preferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';
import { startProgress, stopProgress } from '@vben/utils';

import { accessRoutes, coreRouteNames } from '#/router/routes';
import { useAuthStore } from '#/store';

import { generateAccess } from './access';

/**
 * 通用守卫配置
 */
function setupCommonGuard(router: Router) {
  const loadedPaths = new Set<string>();

  router.beforeEach((to) => {
    to.meta.loaded = loadedPaths.has(to.path);
    if (!to.meta.loaded && preferences.transition.progress) {
      void startProgress();
    }
    return true;
  });

  router.afterEach((to) => {
    loadedPaths.add(to.path);
    if (preferences.transition.progress) {
      void stopProgress();
    }
  });
}

/**
 * 权限访问守卫配置：校验独立登录会话并按管理员/供应商角色动态生成菜单
 */
function setupAccessGuard(router: Router) {
  router.beforeEach(async (to, from) => {
    const accessStore = useAccessStore();
    const userStore = useUserStore();
    const authStore = useAuthStore();

    const hasValidToken =
      Boolean(accessStore.accessToken) && accessStore.accessToken !== 'gateway-session';
    const isDevBypass =
      import.meta.env.DEV &&
      import.meta.env.VITE_DEV_BYPASS_AUTH !== 'false' &&
      !authStore.devBypassBlocked;

    if (coreRouteNames.includes(to.name)) {
      if (to.path === '/auth/login' && (hasValidToken || isDevBypass)) {
        return decodeURIComponent(
          (to.query?.redirect as string) || preferences.app.defaultHomePath,
        );
      }
      return true;
    }

    if (!hasValidToken) {
      if (isDevBypass) {
        accessStore.setAccessToken('dev-bypass');
      } else {
        accessStore.setAccessToken(null);
        accessStore.setIsAccessChecked(false);
        userStore.setUserInfo(null);
        return {
          path: '/auth/login',
          query: to.fullPath === preferences.app.defaultHomePath ? {} : { redirect: encodeURIComponent(to.fullPath) },
          replace: true,
        };
      }
    }

    if (accessStore.isAccessChecked) {
      return true;
    }

    let userInfo = userStore.userInfo;
    if (!userInfo || !userInfo.roles?.length) {
      try {
        userInfo = await authStore.fetchUserInfo();
      } catch {
        if (isDevBypass) {
          authStore.blockDevBypass();
        }
        accessStore.setAccessToken(null);
        accessStore.setIsAccessChecked(false);
        userStore.setUserInfo(null);
        return {
          path: '/auth/login',
          query: { redirect: encodeURIComponent(to.fullPath) },
          replace: true,
        };
      }
    }

    const userRoles = userInfo?.roles ?? [];

    const { accessibleMenus, accessibleRoutes } = await generateAccess({
      roles: userRoles,
      router,
      routes: accessRoutes,
    });

    accessStore.setAccessMenus(accessibleMenus);
    accessStore.setAccessRoutes(accessibleRoutes);
    accessStore.setIsAccessChecked(true);

    const rawRedirect = (from.query.redirect ??
      (to.path === preferences.app.defaultHomePath
        ? preferences.app.defaultHomePath
        : to.fullPath)) as string;
    const decodedRedirect = decodeURIComponent(rawRedirect);
    const safeRedirect = decodedRedirect.startsWith('/auth/')
      ? preferences.app.defaultHomePath
      : decodedRedirect;

    return {
      ...router.resolve(safeRedirect),
      replace: true,
    };
  });
}

export function createRouterGuard(router: Router) {
  setupCommonGuard(router);
  setupAccessGuard(router);
}
