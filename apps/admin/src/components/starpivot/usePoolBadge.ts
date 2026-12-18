import type { InjectionKey, Ref } from 'vue';

import { inject, onUnmounted, provide, readonly, ref, watch } from 'vue';

import { uploaderApi } from '#/api/uploader';

function createPoolBadge(identity: Readonly<Ref<string>>, provider: string) {
  const count = ref<null | number>(null);
  let pending: Promise<void> | undefined;
  let version = 0;

  function reset() {
    version++;
    pending = undefined;
    count.value = null;
  }

  async function load(id: number) {
    try {
      const totals = await Promise.all(
        ['needs_auth', 'banned'].map(async (status) => {
          const { total } = await uploaderApi.listAccounts({
            include_revenue: '0',
            include_runtime: '0',
            limit: 1,
            page: 1,
            provider,
            status,
          });
          if (!Number.isSafeInteger(total) || total < 0) return null;
          return total as number;
        }),
      );
      if (version !== id) return;
      const [auth, banned] = totals;
      count.value = auth == null || banned == null ? null : auth + banned;
    } catch {
      if (version === id) count.value = null;
    } finally {
      if (version === id) pending = undefined;
    }
  }

  function refresh() {
    if (!identity.value) return Promise.resolve();
    return (pending ??= load(version));
  }
  function invalidate() {
    reset();
    return refresh();
  }

  watch(identity, invalidate, { immediate: true, flush: 'sync' });
  onUnmounted(reset);
  return { count: readonly(count), invalidate, refresh };
}

const key: InjectionKey<ReturnType<typeof createPoolBadge>> = Symbol('poolBadge');

/** 布局传身份创建实例，账号池和交付页无参注入，写入成功后调用 invalidate。 */
export function usePoolBadge(identity?: Readonly<Ref<string>>, provider = 'antigravity') {
  if (!identity) {
    const value = inject(key);
    if (!value) throw new Error('缺少账号池计数上下文');
    return value;
  }
  const value = createPoolBadge(identity, provider);
  provide(key, value);
  return value;
}
