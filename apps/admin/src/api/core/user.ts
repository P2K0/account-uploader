import type { UserInfo } from '@vben/types';

import { requestClient } from '#/api/request';

/**
 * 获取用户信息
 */
export async function getUserInfoApi() {
  return requestClient.get<UserInfo>('/user/info');
}

/**
 * 更新个人资料
 */
export async function updateProfileApi(data: {
  avatar?: string;
  introduction?: string;
  realName?: string;
}) {
  return requestClient.put<UserInfo>('/user/profile', data);
}

/**
 * 修改密码
 */
export async function changePasswordApi(data: {
  newPassword: string;
  oldPassword: string;
}) {
  return requestClient.post<{ accessToken: string }>('/user/password', data);
}
