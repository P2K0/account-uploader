<script setup lang="ts">
import { CircleAlert, Inbox } from '@vben/icons';

import { ElButton, ElEmpty, ElSkeleton } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';
defineProps<{
  mode: 'empty' | 'error' | 'loading' | 'offline' | 'ok' | 'warn';
  title?: string;
  detail?: string;
  code?: number | string;
  compact?: boolean;
  page?: boolean;
}>();
defineEmits<{ retry: [] }>();
const labels = {
  empty: '暂无数据',
  error: '加载失败',
  loading: '正在加载…',
  offline: '网络离线',
  ok: '已完成',
  warn: '请注意',
};
</script>

<template>
  <ElSkeleton
    v-if="mode === 'loading'"
    class="sp-skel"
    animated
    :rows="compact ? 1 : 4"
    aria-label="正在加载"
  />
  <ElEmpty
    v-else
    class="sp-empty"
    :class="[`sp-empty--${mode}`, { 'sp-empty--page': page, 'sp-empty--compact': compact }]"
  >
    <template #image>
      <slot name="icon">
        <span v-if="page && code" class="sp-empty__http">{{ formatStatusMessage(code) }}</span>
        <Inbox v-else-if="mode === 'empty'" />
        <CircleAlert v-else />
      </slot>
    </template>
    <template #description>
      <div class="sp-empty__title">{{ title || labels[mode] }}</div>
      <div v-if="detail" class="sp-empty__desc">{{ formatStatusMessage(detail) }}</div>
      <div v-if="code && !page" class="sp-empty__code">{{ formatStatusMessage(code) }}</div>
    </template>
    <slot />
    <slot name="actions">
      <ElButton v-if="mode === 'error' || mode === 'offline'" @click="$emit('retry')">
        重试
      </ElButton>
    </slot>
  </ElEmpty>
</template>
