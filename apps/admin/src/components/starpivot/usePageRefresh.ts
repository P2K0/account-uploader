import { onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue';

/** 回调应在写入页面前检查 signal.aborted。轮询等页面资源可在 stop 时一并清理。 */
export function usePageRefresh(
  load: (signal: AbortSignal) => Promise<void> | void,
  onStop?: () => void,
) {
  const loading = ref(false);
  const updatedAt = ref<Date | null>(null);
  let active = false;
  let current: AbortController | undefined;

  async function refresh() {
    if (!active || current) return;
    const request = new AbortController();
    current = request;
    loading.value = true;
    try {
      await load(request.signal);
      if (!request.signal.aborted) updatedAt.value = new Date();
    } finally {
      if (current === request) {
        current = undefined;
        loading.value = false;
      }
    }
  }
  function start() {
    if (active) return;
    active = true;
    window.addEventListener('uploader:refresh', trigger);
    trigger();
  }
  function trigger() {
    // 自动刷新失败保留旧时间，业务错误由请求客户端和调用方呈现。
    void refresh().catch(() => {});
  }
  function stop() {
    if (!active) return;
    active = false;
    window.removeEventListener('uploader:refresh', trigger);
    current?.abort();
    current = undefined;
    loading.value = false;
    onStop?.();
  }
  onMounted(start);
  onActivated(start);
  onDeactivated(stop);
  onUnmounted(stop);
  return { loading, refresh, updatedAt };
}
