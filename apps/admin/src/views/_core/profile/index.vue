<script setup lang="ts">
import type { AuthUserInfo } from '#/api/uploader';

import { computed, ref, shallowRef } from 'vue';

import { useAccessStore, useUserStore } from '@vben/stores';

import { ElAvatar, ElMessage, ElTabPane, ElTabs, ElTooltip } from 'element-plus';

import { getUserInfoApi, updateProfileApi } from '#/api';
import { authApi, formatRoleLabel, formatStatusMessage, formatVendorLevel } from '#/api/uploader';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpStatusTag from '#/components/starpivot/SpStatusTag.vue';
import { useGatewayStatus } from '#/components/starpivot/useGatewayStatus';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';
import { APP_LOGO, DEFAULT_AVATAR, normalizeAvatarUrl } from '#/preferences';

import BaseSetting from './base-setting.vue';
import PasswordSetting from './password-setting.vue';

// B30：Nest 尚未实现 /user/info、/user/profile、/user/password，联调通过前只读。
const profileApiAvailable = false;
const access = useAccessStore();
const users = useUserStore();
const { entries } = useGatewayStatus();
const tab = ref('basic');
const identity = shallowRef<AuthUserInfo>();
const draft = ref({ avatar: DEFAULT_AVATAR, introduction: '', realName: '' });
const dirty = ref(false);
const saving = ref(false);
const stale = ref(false);
const failedAvatar = ref('');
const username = computed(() => formatStatusMessage(identity.value?.username));
const name = computed(() => formatStatusMessage(identity.value?.realName) || username.value);
const avatar = computed(() => {
  const path = normalizeAvatarUrl(draft.value.avatar);
  if (path === failedAvatar.value) return DEFAULT_AVATAR;
  return path === APP_LOGO || /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(path)
    ? path
    : DEFAULT_AVATAR;
});
const loginTime = computed(() => {
  const user = identity.value;
  const entry = entries.value.find((item) => item.key === 'upstream');
  // /status 也可能返回服务账号。免登录、身份不一致或状态未确认时不展示。
  if (!user || !access.accessToken || access.accessToken === 'dev-bypass' ||
      entry?.state !== 'online' || !entry.lastLoginAt || entry.username !== user.username ||
      entry.role !== (user.vendorLevel ? formatVendorLevel(user.vendorLevel) : formatRoleLabel(user.role))) return '';
  const date = new Date(entry.lastLoginAt);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' })
    : '';
});

const { loading, updatedAt, refresh } = usePageRefresh(async (signal) => {
  try {
    const user = await authApi.getMe();
    if (signal.aborted) return;
    const info = profileApiAvailable ? await getUserInfoApi() : undefined;
    if (signal.aborted) return;
    if (!user?.username || !user.userId) throw new Error('身份信息不完整');
    if (identity.value?.userId !== user.userId || identity.value.username !== user.username) {
      dirty.value = false;
      tab.value = 'basic';
    }
    identity.value = user;
    if (!dirty.value) {
      draft.value = {
        avatar: info?.avatar || user.avatar || DEFAULT_AVATAR,
        introduction: info?.introduction ?? '',
        realName: info?.realName ?? user.realName,
      };
    }
    stale.value = false;
  } catch {
    if (!signal.aborted) stale.value = true;
    throw new Error('身份信息刷新失败');
  }
}, () => {
  tab.value = 'basic';
});

function retry() {
  void refresh().catch(() => {
    // 失败保留上次时间，继续显示页内重试入口。
  });
}

async function save() {
  if (!profileApiAvailable || saving.value || loading.value || stale.value) return;
  saving.value = true;
  const current = users.userInfo;
  try {
    const updated = await updateProfileApi({ ...draft.value, avatar: avatar.value });
    if (!current || users.userInfo !== current || updated?.username !== current.username) return;
    users.setUserInfo({
      ...current,
      realName: updated.realName,
      avatar: normalizeAvatarUrl(updated.avatar),
    });
    dirty.value = false;
    await refresh();
    ElMessage.success('个人资料已保存');
  } catch {
    // 请求客户端统一提示，保留草稿。
    dirty.value = true;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="profile-page">
    <SpPageHead
      title="个人中心"
      :description="profileApiAvailable ? '查看当前账号的身份和权限，更新个人资料或修改登录密码。' : '查看当前账号的身份和权限。当前服务暂不支持编辑资料或修改密码。'"
      :loading="loading"
      :stale="stale"
      :updated-at="updatedAt"
    />
    <SpNotice v-if="stale" tone="warn" title="身份信息刷新失败，请重试。" retryable @retry="retry" />
    <div v-if="identity" class="profile-layout">
      <SpPanel flush aria-label="当前身份">
        <header class="identity">
          <ElAvatar :key="avatar" :size="64" :src="avatar" alt="当前头像" @error="failedAvatar = avatar" />
          <ElTooltip :content="name" placement="top">
            <span class="name sp-text-ellipsis" tabindex="0">{{ name }}</span>
          </ElTooltip>
          <div class="role">
            {{ formatRoleLabel(identity.role) }}
            <SpStatusTag v-if="identity.vendorLevel" kind="tier" :value="identity.vendorLevel" :dot="false" />
          </div>
        </header>
        <dl>
          <div>
            <dt>用户名</dt>
            <ElTooltip :content="username" placement="top">
              <dd class="account sp-text-ellipsis" tabindex="0">{{ username }}</dd>
            </ElTooltip>
          </div>
          <div>
            <dt>下级供应商</dt>
            <dd>{{ identity.canManageVendors == null ? '未知' : identity.canManageVendors ? '可管理' : '不可管理' }}</dd>
          </div>
          <div v-if="loginTime">
            <dt>本次登录</dt><dd class="tabular-nums">{{ loginTime }}</dd>
          </div>
        </dl>
      </SpPanel>
      <SpPanel flush aria-label="账号设置">
        <ElTabs v-model="tab" class="sp-tabs--panel">
          <ElTabPane label="基本设置" name="basic">
            <BaseSetting
              v-model="draft"
              :username="username"
              :readonly="!profileApiAvailable"
              :fallback="!!draft.avatar.trim() && draft.avatar.trim() !== avatar"
              :saving="saving"
              :disabled="loading || stale"
              @update:model-value="dirty = true"
              @save="save"
            />
          </ElTabPane>
          <ElTabPane label="修改密码" name="password">
            <PasswordSetting v-if="tab === 'password'" :readonly="!profileApiAvailable" />
          </ElTabPane>
        </ElTabs>
      </SpPanel>
    </div>
  </div>
</template>

<style scoped>
.profile-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sp-gap);
}
.profile-layout {
  --sp-tabs-inset: 20px;
  display: grid;
  grid-template-columns: 280px minmax(0, 800px);
  align-items: start;
  gap: var(--sp-gap);
}
.identity {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: 8px;
  padding: 24px 14px 20px;
}
.el-avatar {
  border: 1px solid var(--sp-line);
}
.name {
  max-width: min(240px, 100%);
  font-size: 16px;
  font-weight: 600;
}
.role, dl div {
  display: flex;
  align-items: center;
  gap: 8px;
}
.role {
  color: var(--sp-fg-2);
}
dl {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  margin: 0 14px;
  padding: 14px 0;
  border-top: 1px solid var(--sp-line);
}
dl div {
  justify-content: space-between;
  gap: 12px;
}
dt {
  flex: none;
  color: var(--sp-muted);
  font-size: 12px;
}
.account {
  font: 12px var(--sp-font-mono);
}
.sp-tabs--panel :deep(.el-tabs__header) {
  margin: 0 -20px;
  padding-inline: 20px;
  border-bottom: 1px solid var(--sp-line);
}
.sp-tabs--panel :deep(.el-tabs__nav-wrap::after) {
  display: none;
}
.sp-tabs--panel :deep(.el-tabs__item) {
  font-size: 13px;
  padding-inline: 12px;
}
.sp-tabs--panel :deep(.el-tabs__item:first-child) {
  padding-left: 0;
}
.sp-tabs--panel :deep(.el-tabs__item.is-active) {
  font-weight: 600;
}
.sp-tabs--panel :deep(.el-tab-pane) {
  padding-block: 20px;
}
.sp-tabs--panel :deep(.el-form-item) {
  margin: 0;
  min-width: 0;
}
.sp-tabs--panel :deep(.el-form-item__label) {
  margin-bottom: 6px;
  color: var(--sp-fg-2);
  font: 500 12px/1.4 var(--sp-font);
}
.sp-tabs--panel :deep(.el-button) {
  justify-self: start;
  margin-top: 4px;
  padding-inline: 12px;
}
@media (max-width: 980px) {
  .profile-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
