<script setup lang="ts">
import type { StatusTone } from '#/api/uploader';

import { CircleAlert, CircleCheckBig, Info } from '@vben/icons';

import { ElButton, ElTooltip } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';
defineProps<{ tone: StatusTone; message: string; measuredAt?: string }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <div class="sp-inline-result" :class="`sp-text-${tone}`">
    <component
      :is="tone === 'ok' ? CircleCheckBig : tone === 'bad' ? CircleAlert : Info"
      class="sp-ic"
      :size="14"
    />
    <ElTooltip :content="formatStatusMessage(message)">
      <span class="sp-text-ellipsis">{{ formatStatusMessage(message) }}</span>
    </ElTooltip>
    <small v-if="measuredAt">{{ measuredAt }}</small>
    <slot name="actions">
      <ElButton v-if="tone === 'bad'" link type="primary" @click="$emit('retry')">重试</ElButton>
    </slot>
  </div>
</template>
