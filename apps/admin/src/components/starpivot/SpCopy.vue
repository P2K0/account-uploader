<script setup lang="ts">
import { Copy } from '@vben/icons';

import { ElTooltip } from 'element-plus';
const props = defineProps<{ display: string; disabled?: boolean; large?: boolean }>();
const emit = defineEmits<{ copy: []; error: [] }>();
// 真实值和写入操作由父组件持有，避免把密钥放入 DOM 属性。
function requestCopy() {
  if (!props.display) {
    emit('error');
    return;
  }
  emit('copy');
}
</script>

<template>
  <div class="sp-copy" :class="{ 'sp-copy--lg': large }">
    <div class="sp-copy__value">
      <slot name="label" />
      <span>{{ display }}</span>
    </div>
    <ElTooltip content="复制">
      <button
        type="button"
        class="sp-copy__btn"
        aria-label="复制"
        :disabled="disabled"
        @click="requestCopy"
      >
        <Copy :size="14" />
      </button>
    </ElTooltip>
  </div>
</template>
