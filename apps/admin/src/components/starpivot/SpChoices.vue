<script setup lang="ts">
import type { Choice } from './types';
defineProps<{ items: readonly Choice[]; disabled?: boolean }>();
const emit = defineEmits<{ change: [key: string] }>();
const model = defineModel<string>({ required: true });
function choose(key: string) {
  if (model.value === key) return;
  model.value = key;
  emit('change', key);
}
</script>

<template>
  <div class="sp-choice-cards" role="group">
    <button
      v-for="item in items"
      :key="item.key"
      type="button"
      class="sp-choice-card"
      :disabled="disabled || item.disabled"
      :aria-pressed="model === item.key"
      @click="choose(item.key)"
    >
      <span>{{ item.label }}</span>
      <small v-if="item.description || $slots.description">
        <slot name="description" :item="item">{{ item.description }}</slot>
      </small>
    </button>
  </div>
</template>
