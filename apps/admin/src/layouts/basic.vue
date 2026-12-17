<script lang="ts" setup>
import type { SupplyHubStatus, UpstreamStatus } from '#/api/uploader';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import { useWatermark } from '@vben/hooks';
import { BasicLayout, LockScreen, UserDropdown } from '@vben/layouts';
import { preferences } from '@vben/preferences';
import { useUserStore } from '@vben/stores';

import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu, ElMessage, ElTooltip } from 'element-plus';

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
const REFRESH_PRESETS = [
  { label: '未开启', seconds: 0 },
  { label: '30分钟', seconds: 1800 },
  { label: '1小时', seconds: 3600 },
  { label: '2小时', seconds: 7200 },
  { label: '4小时', seconds: 14_400 },
];

const reconnecting = ref(false);
const activeRefreshSeconds = ref(0);
const remainingSeconds = ref(0);
let statusTimer: null | ReturnType<typeof setInterval> = null;
let autoRefreshTimer: null | ReturnType<typeof setInterval> = null;

// 格式化倒计时显示（mm:ss 或 hh:mm:ss）
const countdownText = computed(() => {
  const total = Math.max(0, remainingSeconds.value);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
});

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

// 派发全局定时刷新事件，供当前激活业务页面同步刷新数据
function triggerGlobalRefresh() {
  window.dispatchEvent(new CustomEvent('uploader:refresh'));
  void fetchGatewayStatuses(false);
  if (activeRefreshSeconds.value > 0) {
    remainingSeconds.value = activeRefreshSeconds.value;
  }
}

function startCountdownTimer(seconds: number) {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
  activeRefreshSeconds.value = seconds;
  remainingSeconds.value = seconds;
  if (seconds <= 0) return;

  autoRefreshTimer = setInterval(() => {
    if (remainingSeconds.value <= 1) {
      triggerGlobalRefresh();
    } else {
      remainingSeconds.value -= 1;
    }
  }, 1000);
}

// 处理定时刷新下拉菜单指令
function handleRefreshCommand(command: number | string) {
  if (command === 'refresh_now') {
    triggerGlobalRefresh();
    return;
  }
  const seconds = Number(command);
  if (Number.isFinite(seconds) && seconds >= 0) {
    startCountdownTimer(seconds);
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
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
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

        <ElDropdown
          placement="bottom-end"
          trigger="click"
          @command="handleRefreshCommand"
        >
          <span class="sp-gateway-pill is-clickable" title="点击选择定时刷新间隔">
            <span
              class="sp-status-dot"
              :class="activeRefreshSeconds > 0 ? 'is-online' : 'is-idle'"
            ></span>
            <span>定时刷新</span>
            <span class="sp-countdown opacity-60">
              {{ activeRefreshSeconds > 0 ? countdownText : '未开启' }}
            </span>
            <svg
              aria-hidden="true"
              class="h-3 w-3 opacity-50"
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>

          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem
                v-for="item in REFRESH_PRESETS"
                :key="item.seconds"
                :command="item.seconds"
              >
                <span
                  class="flex w-full items-center justify-between gap-4"
                  :class="
                    activeRefreshSeconds === item.seconds ? 'font-medium text-primary' : ''
                  "
                >
                  <span>{{ item.label }}</span>
                  <span v-if="activeRefreshSeconds === item.seconds" class="text-xs">✓</span>
                </span>
              </ElDropdownItem>
              <ElDropdownItem command="refresh_now" divided>
                立即刷新一次
              </ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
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
