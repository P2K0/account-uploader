<script setup lang="ts">
import type { Action } from './types';

import { ElButton } from 'element-plus';
defineProps<{ count: number; actions: readonly Action[]; pending?: boolean }>();
defineEmits<{ clear: []; command: [key: string] }>();
</script>

<template>
  <div v-if="count > 0" class="sp-batchbar-dock">
    <div class="sp-batchbar" role="group" aria-label="批量操作">
      <span class="sp-batchbar__count" aria-live="polite">
        已选
        <b>{{ count }}</b>
        项
      </span>
      <ElButton size="small" link :disabled="pending" @click="$emit('clear')">取消选择</ElButton>
      <span v-if="$slots.hint" class="sp-batchbar__hint"><slot name="hint" /></span>
      <slot />
      <template
        v-for="(item, i) in [...actions].sort((a, b) => Number(!!a.danger) - Number(!!b.danger))"
        :key="item.key"
      >
        <span v-if="!i || item.danger" class="sp-batchbar__sep"></span>
        <ElButton
          :disabled="pending || item.disabled"
          :plain="item.danger"
          :type="item.danger ? 'danger' : 'default'"
          size="small"
          @click="$emit('command', item.key)"
        >
          {{ item.label }}
        </ElButton>
      </template>
    </div>
  </div>
</template>
