<script setup lang="ts">
import type { Choice } from './types';

import { ElButton, ElCheckbox, ElCheckboxGroup, ElPopover } from 'element-plus';

const props = defineProps<{ options: readonly Choice[]; requiredKeys?: readonly string[] }>();
defineEmits<{ reset: [] }>();
const model = defineModel<string[]>({ required: true });
function checked(keys: unknown[]) {
  return [...new Set([...(props.requiredKeys ?? []), ...keys.map(String)])];
}
</script>

<template>
  <ElPopover trigger="click" placement="bottom-end" :width="260" popper-class="sp-columns">
    <template #reference>
      <slot name="trigger"><ElButton>列设置</ElButton></slot>
    </template>
    <ElCheckboxGroup
      :model-value="checked(model)"
      class="sp-columns__items"
      @update:model-value="model = checked($event)"
    >
      <ElCheckbox
        v-for="item in options"
        :key="item.key"
        :disabled="item.disabled || requiredKeys?.includes(item.key)"
        :value="item.key"
      >
        {{ item.label }}
      </ElCheckbox>
    </ElCheckboxGroup>
    <ElButton link type="primary" @click="$emit('reset')">恢复默认</ElButton>
  </ElPopover>
</template>
