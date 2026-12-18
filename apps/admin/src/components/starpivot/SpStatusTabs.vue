<script setup lang="ts">
import type { Choice } from './types';

defineProps<{ items: readonly Choice[]; archiveKey?: string }>();
const emit = defineEmits<{ change: [key: string] }>();
const model = defineModel<string>({ required: true });
function select(key: string) {
  if (model.value === key) return;
  model.value = key;
  emit('change', key);
}
</script>

<template>
  <div class="sp-status-tabs" role="group" aria-label="状态筛选">
    <template v-for="item in items" :key="item.key">
      <span v-if="item.key === archiveKey" class="sp-status-tabs__sep"></span>
      <button
        type="button"
        class="sp-status-tab"
        :class="[item.tone && `sp-status-tab--${item.tone}`, { 'is-active': item.key === model }]"
        :aria-pressed="item.key === model"
        :disabled="item.disabled"
        @click="select(item.key)"
      >
        {{ item.label }}
        <span v-if="item.count != null" class="sp-status-tab__count">{{ item.count }}</span>
      </button>
    </template>
    <div v-if="$slots.extra" class="sp-status-tabs__extra"><slot name="extra" /></div>
  </div>
</template>
