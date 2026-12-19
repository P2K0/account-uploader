import type { InjectionKey, Ref } from 'vue';

import type { GatewayEntry } from './types';

import { inject, onUnmounted, provide, readonly, ref, watch } from 'vue';

import { ElMessage } from 'element-plus';

import {
  formatRoleLabel,
  formatStatusMessage,
  formatVendorLevel,
  supplyHubApi,
  uploaderApi,
} from '#/api/uploader';

function createGatewayStatus(
  identity: Readonly<Ref<string>>,
  includeHub: Readonly<Ref<boolean>>,
) {
  const entries = ref<GatewayEntry[]>([]);
  const checkedAt = ref('');
  const checking = ref(false);
  const reconnecting = ref(false);
  const visible = ref(false);
  let version = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const sources = () =>
    [
      { key: 'upstream', name: '上游网关', api: uploaderApi },
      ...(includeHub.value
        ? [{ key: 'supplyhub', name: 'Supply Hub', api: supplyHubApi } as const]
        : []),
    ] as const;

  async function check(id: number, verify: boolean) {
    const targets = sources();
    checking.value = true;
    const results = await Promise.allSettled(
      targets.map((target) => target.api.getStatus(verify, { silentError: true })),
    );
    if (id !== version) return;
    entries.value = targets.map(({ key, name }, index): GatewayEntry => {
      const result = results[index];
      if (result?.status !== 'fulfilled' || typeof result.value?.connected !== 'boolean') {
        return { key, name, state: 'unknown', error: '状态查询失败，请重试' };
      }
      const data = result.value;
      return {
        key,
        name,
        state: data.connected ? 'online' : 'offline',
        username: formatStatusMessage(data.username),
        role:
          'vendorLevel' in data && data.vendorLevel
            ? formatVendorLevel(data.vendorLevel)
            : formatRoleLabel(data.role ?? ''),
        error: formatStatusMessage(data.error),
        lastLoginAt: data.lastLoginAt,
      };
    });
    checkedAt.value = new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Shanghai',
    });
    checking.value = false;
  }

  async function refresh(verify = false) {
    if (!identity.value || checking.value || reconnecting.value) return;
    await check(version, verify);
  }

  async function reconnect() {
    if (reconnecting.value || !identity.value) return;
    const id = ++version;
    reconnecting.value = true;
    try {
      const results = await Promise.allSettled(
        sources().map((target) => target.api.reconnect({ silentError: true })),
      );
      if (id !== version) return;
      await check(id, true);
      if (id !== version) return;
      const failed = entries.value.filter((item, index) => {
        const result = results[index];
        return (
          item.state !== 'online' || result?.status !== 'fulfilled' || !result.value?.connected
        );
      });
      if (failed.length) {
        ElMessage.warning(
          `${failed.map((item) => item.name).join('、')} 重连未确认，请检查连接详情`,
        );
      } else {
        ElMessage.success('全部连接已恢复');
      }
    } finally {
      if (id === version) reconnecting.value = false;
    }
  }

  function reset() {
    version++;
    clearInterval(timer);
    visible.value = checking.value = reconnecting.value = false;
    checkedAt.value = '';
    entries.value = [];
  }
  watch(
    [identity, includeHub],
    () => {
      reset();
      if (!identity.value) return;
      entries.value = sources().map(({ key, name }) => ({ key, name, state: 'checking' }));
      void refresh();
      timer = setInterval(() => void refresh(), 60_000);
    },
    { immediate: true },
  );
  onUnmounted(reset);
  return {
    checkedAt: readonly(checkedAt),
    checking: readonly(checking),
    entries: readonly(entries),
    open: () => {
      visible.value = true;
    },
    reconnect,
    reconnecting: readonly(reconnecting),
    refresh,
    visible,
  };
}

const key: InjectionKey<ReturnType<typeof createGatewayStatus>> = Symbol('gatewayStatus');

/** 仅由布局传参创建。供应页无参获取同一份状态，open() 打开顶栏详情。 */
export function useGatewayStatus(
  identity?: Readonly<Ref<string>>,
  includeHub?: Readonly<Ref<boolean>>,
) {
  if (!identity || !includeHub) {
    const value = inject(key);
    if (!value) throw new Error('缺少连接状态上下文');
    return value;
  }
  const value = createGatewayStatus(identity, includeHub);
  provide(key, value);
  return value;
}
