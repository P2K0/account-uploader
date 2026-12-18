<script setup lang="ts">
import type { Action } from './types';

import { Ellipsis } from '@vben/icons';

import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus';
defineProps<{ primary?: Action; items: readonly Action[]; busy?: boolean }>();
defineEmits<{ command: [key: string] }>();
</script>

<template>
  <div class="sp-row-actions">
    <slot name="primary">
      <ElButton
        v-if="primary"
        :disabled="busy || primary.disabled"
        link
        type="primary"
        @click="$emit('command', primary.key)"
      >
        {{ primary.label }}
      </ElButton>
    </slot>
    <ElDropdown
      v-if="items.length"
      :disabled="busy"
      placement="bottom-end"
      trigger="click"
      popper-class="sp-menu--row"
      @command="$emit('command', $event)"
    >
      <slot name="trigger">
        <ElButton link :disabled="busy" aria-label="更多操作"><Ellipsis :size="16" /></ElButton>
      </slot>
      <template #dropdown>
        <ElDropdownMenu>
          <ElDropdownItem
            v-for="(item, i) in items"
            :key="item.key"
            :command="item.key"
            :disabled="busy || item.disabled"
            :divided="item.danger && i > 0"
          >
            <span :class="{ 'sp-danger': item.danger }">{{ item.label }}</span>
          </ElDropdownItem>
        </ElDropdownMenu>
      </template>
    </ElDropdown>
  </div>
</template>
