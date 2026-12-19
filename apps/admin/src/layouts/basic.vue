<script lang="ts" setup>
import type { NavGroup } from '#/components/starpivot/types';

import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { useWatermark } from '@vben/hooks';
import { ChevronDown, PanelLeft, RotateCw, UserRoundPen } from '@vben/icons';
import { BasicLayout, LockScreen, UserDropdown } from '@vben/layouts';
import { preferences, updatePreferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';

import { ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus';

import { formatRoleLabel, formatVendorLevel } from '#/api/uploader';
import SpConnection from '#/components/starpivot/SpConnection.vue';
import SpSidebar from '#/components/starpivot/SpSidebar.vue';
import { useGatewayStatus } from '#/components/starpivot/useGatewayStatus';
import { usePoolBadge } from '#/components/starpivot/usePoolBadge';
import { migrateWorkbenchLayout, normalizeAvatarUrl } from '#/preferences';
import { useAuthStore } from '#/store';

migrateWorkbenchLayout();
const route = useRoute();
const router = useRouter();
const access = useAccessStore();
const userStore = useUserStore();
const auth = useAuthStore();
const user = computed(() => userStore.userInfo);
const roles = computed(() => user.value?.roles ?? []);
const identity = computed(() =>
  user.value
    ? JSON.stringify([
        user.value.userId,
        user.value.username,
        roles.value,
        user.value.vendorLevel,
      ])
    : '',
);
const canShowSupplyHub = computed(
  () => import.meta.env.VITE_ENABLE_SUPPLYHUB === 'true' && roles.value.includes('admin'),
);
const roleText = computed(() => {
  if (roles.value.includes('admin')) return formatRoleLabel('admin');
  const level =
    user.value?.vendorLevel || roles.value.find((role) => role.startsWith('vendor:'))?.slice(7);
  return level ? formatVendorLevel(String(level)) : formatRoleLabel(roles.value[0]);
});
const username = computed(() => user.value?.realName || user.value?.username || '操作员');
const avatar = computed(() => normalizeAvatarUrl(user.value?.avatar));
const userMenus = [
  {
    handler: () => router.push({ name: 'UploaderProfile' }),
    icon: UserRoundPen,
    text: '个人中心',
  },
];
const badge = usePoolBadge(identity);
const { checkedAt, checking, entries, reconnect, reconnecting, refresh, visible } =
  useGatewayStatus(identity, canShowSupplyHub);

const sections = [
  { title: '监控', paths: ['/dashboard', '/usage'] },
  { title: '运营', paths: ['/uploader', '/accounts', '/proxies'] },
  { title: '管理', paths: ['/vendors', '/supplyhub'] },
  { title: '帮助', paths: ['/faq'] },
];
const groups = computed<NavGroup[]>(() =>
  sections
    .map(({ title, paths }) => ({
      title,
      items: access.accessMenus.filter((item) => paths.includes(item.path)),
    }))
    .filter((group) => group.items.length),
);
const trail = computed(() => {
  for (const group of groups.value) {
    for (const item of group.items) {
      if (route.path === item.path) return [group.title, item.name];
      const child = item.children?.find((c) => route.path === c.path);
      if (child) return [group.title, item.name, child.name];
    }
  }
  return [String(route.meta.title || '星枢')];
});

// Vben 未透出菜单插槽。沿用其布局及权限树，展开时才替换桌面侧栏内容。
const sidebar = shallowRef<HTMLElement | null>(null);
const useDesktop = computed(
  () =>
    !preferences.app.isMobile &&
    preferences.app.layout === 'sidebar-nav' &&
    preferences.sidebar.enable &&
    !preferences.sidebar.hidden &&
    !preferences.sidebar.collapsed,
);
const sidebarSelector = 'aside[data-layout-region="sidebar"]';
let sidebarObserver: MutationObserver | undefined;
function syncSidebar() {
  const target =
    useDesktop.value && CSS.supports('selector(:has(*))')
      ? document.querySelector<HTMLElement>(`${sidebarSelector}:has(> div.h-full)`)
      : null;
  sidebar.value = target;
  sidebarObserver?.disconnect();
  // 只监听布局外框，避免在业务表格更新时重查菜单。
  if (target?.parentElement) {
    sidebarObserver?.observe(target.parentElement, { childList: true });
    if (target.parentElement.parentElement)
      sidebarObserver?.observe(target.parentElement.parentElement, { childList: true });
  }
}
function syncHeader() {
  // Vben 图标按钮默认不参与 Tab 顺序。保留原切换行为，补全键盘入口。
  const theme = document.querySelector<HTMLButtonElement>('header .theme-toggle');
  if (theme) {
    theme.tabIndex = 0;
    theme.setAttribute('aria-label', '切换主题');
  }
  document
    .querySelector('.sp-user button[aria-haspopup]')
    ?.setAttribute('aria-label', `${username.value}，${roleText.value}，用户菜单`);
}
onMounted(() => {
  sidebarObserver = new MutationObserver(syncSidebar);
  syncSidebar();
  syncHeader();
});
watch(useDesktop, syncSidebar, { flush: 'post' });
watch(
  [
    username,
    roleText,
    () => preferences.theme.mode,
    () => preferences.widget.themeToggle,
    () => preferences.widget.themeToggleButtonPosition,
    () => preferences.app.isMobile,
  ],
  syncHeader,
  { flush: 'post' },
);
watch(
  () => preferences.sidebar.collapsed,
  async (collapsed) => {
    if (preferences.app.isMobile || preferences.app.layout !== 'sidebar-nav') return;
    const selector = collapsed
      ? '[data-layout-action="toggle-sidebar-collapse"]'
      : '.sp-collapse';
    await nextTick();
    document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  },
  { flush: 'post' },
);
function collapse() {
  updatePreferences({ sidebar: { collapsed: true } });
}

const REFRESH_PRESETS = [
  { label: '未开启', seconds: 0 },
  { label: '30 分钟', seconds: 1800 },
  { label: '1 小时', seconds: 3600 },
  { label: '2 小时', seconds: 7200 },
  { label: '4 小时', seconds: 14_400 },
];

const activeRefreshSeconds = ref(0);
const remainingSeconds = ref(0);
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

const preset = computed(() =>
  REFRESH_PRESETS.find((x) => x.seconds === activeRefreshSeconds.value),
);
// 派发全局定时刷新事件，供当前激活业务页面同步刷新数据
function triggerGlobalRefresh() {
  window.dispatchEvent(new CustomEvent('uploader:refresh'));
  void refresh();
  void badge.refresh();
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

const { destroyWatermark, updateWatermark } = useWatermark();
watch(
  [() => preferences.app.watermark, () => user.value?.username],
  ([enabled, name]) => {
    if (enabled && name) void updateWatermark({ content: name });
    else destroyWatermark();
  },
  { immediate: true },
);
watch(identity, () => startCountdownTimer(0));
function handleLogout() {
  return auth.logout(true);
}
onUnmounted(() => {
  sidebarObserver?.disconnect();
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  destroyWatermark();
});
</script>
<template>
  <BasicLayout @clear-preferences-and-logout="handleLogout" @logout="handleLogout">
    <template #extra>
      <Teleport v-if="sidebar" :to="sidebar">
        <SpSidebar
          :groups="groups"
          :active-path="route.path"
          :badge="badge.count.value"
          @collapse="collapse"
        />
      </Teleport>
    </template>
    <template #header-left-1>
      <button
        v-if="
          !preferences.app.isMobile &&
          preferences.sidebar.enable &&
          preferences.sidebar.hidden &&
          !preferences.widget.sidebarToggle
        "
        type="button"
        class="sp-collapse"
        aria-label="显示侧栏"
        @click="updatePreferences({ sidebar: { hidden: false } })"
      >
        <PanelLeft :size="16" />
      </button>
      <div
        v-if="!preferences.breadcrumb.enable && preferences.app.layout === 'sidebar-nav'"
        class="sp-crumb"
        aria-label="面包屑"
      >
        <span v-for="part in trail.slice(0, -1)" :key="part">{{ `${part} / ` }}</span>
        <b aria-current="page">{{ trail.at(-1) }}</b>
      </div>
    </template>
    <template #header-right-99>
      <div class="sp-topbar__right" :data-connection-open="visible">
        <SpConnection
          v-model:visible="visible"
          :entries="entries"
          :checked-at="checkedAt"
          :checking="checking"
          :reconnecting="reconnecting"
          @reconnect="reconnect"
        />
        <ElDropdown placement="bottom-end" trigger="click" @command="handleRefreshCommand">
          <button type="button" class="sp-pill" aria-label="自动刷新">
            <RotateCw :size="13" />
            <span class="sp-pill__caption">自动刷新 {{ preset?.label }}</span>
            <span v-if="activeRefreshSeconds" class="sp-pill__muted">{{ countdownText }}</span>
            <ChevronDown class="sp-pill__caret" />
          </button>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem
                v-for="item in REFRESH_PRESETS"
                :key="item.seconds"
                :command="item.seconds"
              >
                {{ item.label }} {{ activeRefreshSeconds === item.seconds ? '✓' : '' }}
              </ElDropdownItem>
              <ElDropdownItem command="refresh_now" divided>立即刷新一次</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
      </div>
    </template>
    <template #user-dropdown>
      <div class="sp-user">
        <UserDropdown
          :avatar="avatar"
          :avatar-dot="false"
          :menus="userMenus"
          :text="username"
          :description="roleText"
          @logout="handleLogout"
        />
        <div class="sp-user__info">
          <span class="sp-user__name">{{ username }}</span>
          <span class="sp-user__role">{{ roleText }}</span>
        </div>
        <ChevronDown :size="12" />
      </div>
    </template>
    <template #lock-screen>
      <LockScreen :avatar="avatar" @to-login="handleLogout" />
    </template>
  </BasicLayout>
</template>
