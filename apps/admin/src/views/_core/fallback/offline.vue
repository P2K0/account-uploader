<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { preferences } from '@vben/preferences';

import { ElButton } from 'element-plus';

import { authApi } from '#/api/uploader';
import SpState from '#/components/starpivot/SpState.vue';

const router = useRouter();
const loading = ref(false);
const detail = ref('请检查网络设置，恢复连接后重试。');
let disposed = false;
onUnmounted(() => { disposed = true; });

async function retry() {
  if (loading.value) return;
  loading.value = true;
  try {
    const user = await authApi.getMe();
    if (disposed) return;
    if (!user?.userId || !user.username) {
      detail.value = '无法确认当前身份，请稍后重试。';
      return;
    }
    await router.replace(preferences.app.defaultHomePath);
  } catch {
    detail.value = '仍无法连接到服务，请检查网络后重试。';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <SpState page mode="offline" class="offline sp-empty--warn" title="网络连接已断开" :detail="detail" aria-live="polite">
    <template #icon>
      <div class="sp-empty__icon" aria-hidden="true">
        <svg class="sp-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
          <path d="M12 20h.01M8.5 16.429a5 5 0 0 1 7 0M5 12.859a10 10 0 0 1 5.17-2.69m8.83 2.69a10 10 0 0 0-2.007-1.523M2 8.82a15 15 0 0 1 4.177-2.643M22 8.82a15 15 0 0 0-11.288-3.764M2 2l20 20" />
        </svg>
      </div>
    </template>
    <template #actions>
      <ElButton type="primary" :loading="loading" @click="retry">
        {{ loading ? '正在连接…' : '重新连接' }}
      </ElButton>
    </template>
  </SpState>
</template>

<style scoped>
.offline {
  min-height: 100dvh;
  padding-block: 24px;
  background: var(--sp-bg);
}
.offline .sp-ic {
  color: inherit;
  fill: none;
}
.offline :deep(.el-empty__description) {
  display: grid;
  gap: 6px;
  margin-top: 0;
}
.offline :deep(.el-empty__bottom) {
  margin-top: 8px;
}
</style>
