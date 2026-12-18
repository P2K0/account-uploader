<script setup lang="ts">
import { useRouter } from 'vue-router';

import { preferences } from '@vben/preferences';

import { ElButton } from 'element-plus';

import SpState from '#/components/starpivot/SpState.vue';

withDefaults(defineProps<{
  code?: 403 | 404 | 500;
  title?: string;
  detail?: string;
}>(), {
  code: 404,
  title: '页面未找到',
  detail: '链接可能已失效，或页面已被移至其他位置。',
});
const router = useRouter();

function home() {
  return router.replace(preferences.app.defaultHomePath);
}

function back() {
  if (router.options.history.state.back) router.back();
  else void home();
}
</script>

<template>
  <SpState
    page
    class="http-error"
    :mode="code === 403 ? 'warn' : code === 500 ? 'error' : 'empty'"
    :code="code"
    :title="title"
    :detail="detail"
  >
    <template #icon>
      <div class="sp-empty__icon" aria-hidden="true">
        <svg class="sp-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <slot>
            <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2zM14 2v6h6" />
            <circle cx="11.5" cy="14.5" r="2.5" />
            <path d="M13.3 16.3L15 18" />
          </slot>
        </svg>
      </div>
      <div class="sp-empty__http">{{ code }}</div>
    </template>
    <template #actions>
      <ElButton type="primary" @click="home">返回数据大屏</ElButton>
      <ElButton @click="back">返回上一页</ElButton>
    </template>
  </SpState>
</template>

<style scoped>
.http-error {
  min-height: calc(100dvh - 116px);
  padding-block: 24px;
}
.http-error :deep(.el-empty__image) {
  display: grid;
  justify-items: center;
  gap: 6px;
}
.http-error :deep(.el-empty__description) {
  display: grid;
  gap: 6px;
  margin-top: 0;
}
.http-error :deep(.el-empty__bottom) {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 8px;
}
.http-error .el-button {
  margin: 0;
  padding-inline: 12px;
}
.http-error .sp-ic {
  color: inherit;
  fill: none;
}
</style>
