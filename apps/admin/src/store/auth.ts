import type { UserInfo } from '@vben/types';

import type { RequestErrorOptions } from '#/api/request';

import { ref } from 'vue';
import { useRouter } from 'vue-router';

import { preferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';

import { defineStore } from 'pinia';

import { authApi } from '#/api/uploader';

export const useAuthStore = defineStore('auth', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const router = useRouter();
  const loginLoading = ref(false);
  // 401 失效或主动退出后阻断当前会话的 dev 免登录，防止跳回登录页时被守卫死循环踢回首页
  const devBypassBlocked = ref(false);

  function blockDevBypass() {
    devBypassBlocked.value = true;
  }

  /**
   * 账号密码登录上游网关并写入角色与会话 Token
   */
  async function authLogin(
    params: { password?: string; username?: string },
    options?: RequestErrorOptions,
  ) {
    loginLoading.value = true;
    try {
      const res = await authApi.login(
        { password: params.password || '', username: params.username || '' },
        options,
      );
      const userInfo: UserInfo = {
        avatar: res.user.avatar || preferences.app.defaultAvatar,
        canManageVendors: res.user.canManageVendors,
        desc: res.user.desc,
        vendorLevel: res.user.vendorLevel,
        homePath: preferences.app.defaultHomePath,
        realName: res.user.realName,
        roles: res.user.roles,
        token: res.accessToken,
        userId: res.user.userId,
        username: res.user.username,
      };
      accessStore.setAccessToken(res.accessToken);
      accessStore.setIsAccessChecked(false);
      devBypassBlocked.value = false;
      userStore.setUserInfo(userInfo);

      const redirectQuery = router.currentRoute.value.query.redirect;
      const redirectPath =
        typeof redirectQuery === 'string' && redirectQuery
          ? decodeURIComponent(redirectQuery)
          : preferences.app.defaultHomePath;
      await router.replace(redirectPath);
      return { userInfo };
    } finally {
      loginLoading.value = false;
    }
  }

  /**
   * 退出登录并销毁后端独立会话
   */
  async function logout(redirect = true) {
    try {
      await authApi.logout();
    } catch {
      // 忽略网络错误，确保本地会话态清理完成
    }
    devBypassBlocked.value = true;
    accessStore.setAccessToken(null);
    accessStore.setIsAccessChecked(false);
    userStore.setUserInfo(null);
    if (redirect) {
      await router.replace({ path: '/auth/login' });
    }
  }

  /**
   * 从后端拉取当前登录会话的角色与用户信息
   */
  async function fetchUserInfo(): Promise<UserInfo> {
    const user = await authApi.getMe();
    const userInfo: UserInfo = {
      avatar: user.avatar || preferences.app.defaultAvatar,
      canManageVendors: user.canManageVendors,
      desc: user.desc,
      vendorLevel: user.vendorLevel,
      homePath: preferences.app.defaultHomePath,
      realName: user.realName,
      roles: user.roles,
      token: accessStore.accessToken || '',
      userId: user.userId,
      username: user.username,
    };
    userStore.setUserInfo(userInfo);
    return userInfo;
  }

  function $reset() {
    loginLoading.value = false;
  }

  return {
    $reset,
    authLogin,
    blockDevBypass,
    devBypassBlocked,
    fetchUserInfo,
    loginLoading,
    logout,
  };
});
