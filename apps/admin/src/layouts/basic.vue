<script lang="ts" setup>
import type { SupplyHubStatus, UpstreamStatus } from '#/api/uploader';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import { useWatermark } from '@vben/hooks';
import { BasicLayout, LockScreen, UserDropdown } from '@vben/layouts';
import { preferences } from '@vben/preferences';
import { useUserStore } from '@vben/stores';

import { ElButton, ElMessage, ElTooltip } from 'element-plus';

import { formatRoleLabel, supplyHubApi, uploaderApi } from '#/api/uploader';
import { normalizeAvatarUrl } from '#/preferences';
import { useAuthStore } from '#/store';

const userStore = useUserStore();
const authStore = useAuthStore();
const { destroyWatermark, updateWatermark } = useWatermark();

const roleTagText = computed(() => {
  const roles = userStore.userInfo?.roles || [];
  if (roles.includes('admin')) return '管理员';
  if (roles.includes('vendor:agent')) return '总代理';
  if (roles.includes('vendor:manager')) return '管理商';
  return '供应商';
});

async function handleLogout() {
  await authStore.logout(true);
}

const enableSupplyHub = import.meta.env.VITE_ENABLE_SUPPLYHUB === 'true';
const isAdmin = computed(() => (userStore.userInfo?.roles || []).includes('admin'));
const canShowSupplyHub = computed(() => enableSupplyHub && isAdmin.value);
const upstreamStatus = ref<null | UpstreamStatus>(null);
const supplyHubStatus = ref<null | SupplyHubStatus>(null);
const reconnecting = ref(false);
let statusTimer: null | ReturnType<typeof setInterval> = null;

const statusHeaderSlot = computed(() => {
  let idx = 100;
  for (const key of preferences.widget.order) {
    if (key === 'preferences') break;
    if (
      key === 'globalSearch' &&
      preferences.widget.globalSearch &&
      preferences.widget.globalSearchButtonPosition === 'header'
    ) {
      idx += 1;
    }
  }
  return `header-right-${idx - 0.5}`;
});

const avatar = computed(() =>
  normalizeAvatarUrl(userStore.userInfo?.avatar || preferences.app.defaultAvatar),
);

async function fetchGatewayStatuses(verify = false) {
  const [uRes, sRes] = await Promise.allSettled([
    uploaderApi.getStatus(verify),
    canShowSupplyHub.value ? supplyHubApi.getStatus(verify) : Promise.resolve(null),
  ]);
  if (uRes.status === 'fulfilled') upstreamStatus.value = uRes.value;
  if (sRes.status === 'fulfilled' && sRes.value) supplyHubStatus.value = sRes.value;
}

async function handleReconnectAll() {
  reconnecting.value = true;
  try {
    const [uRes, sRes] = await Promise.allSettled([
      uploaderApi.reconnect(),
      canShowSupplyHub.value ? supplyHubApi.reconnect() : Promise.resolve(null),
    ]);
    if (uRes.status === 'fulfilled') upstreamStatus.value = uRes.value;
    if (sRes.status === 'fulfilled' && sRes.value) supplyHubStatus.value = sRes.value;
    ElMessage.success('上游网关连接状态已刷新');
  } finally {
    reconnecting.value = false;
  }
}

watch(
  () => preferences.app.watermark,
  async (enable) => {
    if (enable) {
      await updateWatermark({
        content: userStore.userInfo?.username || '星枢',
      });
    } else {
      destroyWatermark();
    }
  },
  { immediate: true },
);

onMounted(() => {
  void fetchGatewayStatuses(false);
  statusTimer = setInterval(() => {
    void fetchGatewayStatuses(false);
  }, 60_000);
});

onUnmounted(() => {
  if (statusTimer) {
    clearInterval(statusTimer);
    statusTimer = null;
  }
});
</script>

<template>
  <BasicLayout @clear-preferences-and-logout="handleLogout">
    <template #[statusHeaderSlot]>
      <div class="mr-2 flex items-center gap-2">
        <ElTooltip
          :content="
            upstreamStatus?.connected
              ? `上游网关已连接：${upstreamStatus.username}（${formatRoleLabel(upstreamStatus.role || '')}）`
              : upstreamStatus?.error || '上游网关未连接'
          "
          placement="bottom"
        >
          <span class="sp-gateway-pill">
            <span
              class="sp-status-dot"
              :class="upstreamStatus?.connected ? 'is-online' : 'is-offline'"
            ></span>
            <span>上游网关</span>
            <span class="opacity-60">{{ upstreamStatus?.connected ? '在线' : '离线' }}</span>
          </span>
        </ElTooltip>

        <ElTooltip
          v-if="canShowSupplyHub"
          :content="
            supplyHubStatus?.connected
              ? `Supply Hub 已连接：${supplyHubStatus.username}`
              : supplyHubStatus?.error || 'Supply Hub 未连接'
          "
          placement="bottom"
        >
          <span class="sp-gateway-pill">
            <span
              class="sp-status-dot"
              :class="supplyHubStatus?.connected ? 'is-online' : 'is-idle'"
            ></span>
            <span>Supply Hub</span>
            <span class="opacity-60">{{ supplyHubStatus?.connected ? '在线' : '离线' }}</span>
          </span>
        </ElTooltip>

        <ElButton
          :loading="reconnecting"
          class="!h-7 !rounded-full !px-3 !text-xs"
          size="small"
          @click="handleReconnectAll"
        >
          重连
        </ElButton>
      </div>
    </template>

    <template #user-dropdown>
      <UserDropdown
        :avatar="avatar"
        :menus="[]"
        :text="userStore.userInfo?.realName || userStore.userInfo?.username || '操作员'"
        :description="userStore.userInfo?.desc || '星枢'"
        :tag-text="roleTagText"
        @logout="handleLogout"
      />
    </template>

    <template #lock-screen>
      <LockScreen :avatar="avatar" @to-login="() => {}" />
    </template>
  </BasicLayout>
</template>
