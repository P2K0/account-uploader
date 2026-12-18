<script setup lang="ts">
import { RotateCw } from '@vben/icons';

import { ElButton } from 'element-plus';
defineProps<{
  title: string;
  description?: string;
  updatedAt?: Date | null | string;
  loading?: boolean;
  stale?: boolean;
  onRefresh?: () => void;
}>();
defineEmits<{ refresh: [] }>();
function timestamp(value: Date | string) {
  return value instanceof Date
    ? value.toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Shanghai',
      })
    : value;
}
</script>

<template>
  <header class="sp-page-head">
    <div class="sp-page-head__main">
      <div class="flex items-center gap-2">
        <h1 class="sp-page-title">{{ title }}</h1>
        <slot name="titleExtra" />
      </div>
      <p v-if="description" class="sp-page-desc">{{ description }}</p>
    </div>
    <div class="sp-page-head__actions">
      <slot name="beforeTime" />
      <span
        v-if="loading || updatedAt"
        class="sp-updated"
        :class="{ 'sp-stale': stale }"
        aria-live="polite"
      >
        {{
          loading && !updatedAt
            ? '正在加载…'
            : updatedAt
              ? `${(stale ? '上次成功 ' : '') + timestamp(updatedAt)} 更新`
              : ''
        }}
      </span>
      <slot name="filters" />
      <ElButton v-if="onRefresh" :loading="loading" @click="$emit('refresh')">
        <RotateCw v-if="!loading" :size="14" class="mr-1" />
        刷新
      </ElButton>
      <slot name="actions" />
    </div>
  </header>
</template>
