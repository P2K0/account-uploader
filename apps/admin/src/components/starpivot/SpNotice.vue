<script setup lang="ts">
import type { StatusTone } from '#/api/uploader';

import { ElAlert, ElButton } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';
defineProps<{ tone: StatusTone; title?: string; closable?: boolean; retryable?: boolean }>();
defineEmits<{ close: []; retry: [] }>();
const types = {
  accent: 'info',
  bad: 'error',
  neutral: 'info',
  ok: 'success',
  warn: 'warning',
} as const;
</script>

<template>
  <ElAlert
    class="sp-alert"
    :class="`sp-alert--${tone}`"
    :title="formatStatusMessage(title)"
    :type="types[tone]"
    show-icon
    :closable="closable"
    @close="$emit('close')"
  >
    <slot />
    <slot name="actions">
      <ElButton v-if="retryable" link type="primary" @click="$emit('retry')">重试</ElButton>
    </slot>
  </ElAlert>
</template>
