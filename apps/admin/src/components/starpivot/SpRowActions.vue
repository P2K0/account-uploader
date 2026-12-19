<script setup lang="ts">
import type { Action } from './types';

import { Ellipsis } from '@vben/icons';

import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus';

defineProps<{ primary?: Action; items: readonly Action[]; busy?: boolean }>();
defineEmits<{ command: [key: string] }>();

// 使用本地线稿，菜单传送到 body 或离线时仍可显示。
const icons: Record<string, string> = {
  archive: 'M2 3h20v5H2zM4 8v12h16V8m-10 4h4',
  delete: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  detail: 'M14 2H5v20h14V7zm0 0v5h5M14 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0m-1 2 3 3',
  edit: 'M4 16 17 3a3 3 0 0 1 4 4L8 20l-6 2zM15 5l4 4',
  probe: 'M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0',
  proxy: 'M9 2h6v6H9zM2 16h6v6H2zm14 0h6v6h-6zM5 16v-4h14v4m-7-4V8',
  resume: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M10 8l6 4-6 4z',
  stop: 'M4 4h16v16H4z',
  toggle: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6m10 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
};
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
            :class="{ 'is-danger': item.danger }"
            :disabled="busy || item.disabled"
            :divided="item.danger && i > 0"
          >
            <svg class="sp-ic" viewBox="0 0 24 24" aria-hidden="true">
              <path :d="icons[item.key] || 'M5 12h14m-6-6 6 6-6 6'" />
            </svg>
            {{ item.label }}
          </ElDropdownItem>
        </ElDropdownMenu>
      </template>
    </ElDropdown>
  </div>
</template>
