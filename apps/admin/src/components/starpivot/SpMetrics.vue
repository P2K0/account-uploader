<script setup lang="ts">
import type { Metric } from './types';
defineProps<{ items: readonly Metric[]; large?: boolean; firstWide?: boolean }>();
defineEmits<{ select: [key: string] }>();
</script>

<template>
  <div
    class="sp-metrics"
    :class="{ 'sp-metrics--lg': large, 'sp-metrics--first-wide': firstWide }"
  >
    <component
      :is="item.clickable ? 'button' : 'div'"
      v-for="item in items"
      :key="item.key"
      :type="item.clickable ? 'button' : undefined"
      :disabled="item.clickable && item.disabled"
      class="sp-metric"
      @click="item.clickable && !item.disabled && $emit('select', item.key)"
    >
      <div class="sp-metric__head">
        <span class="sp-metric__label">{{ item.label }}</span>
      </div>
      <div class="sp-metric__value" :class="item.tone && `is-${item.tone}`">
        <slot name="value" :item="item">
          {{ item.value ?? '—' }}
          <small v-if="item.unit">{{ item.unit }}</small>
        </slot>
      </div>
      <div v-if="item.detail || $slots.detail" class="sp-metric__sub">
        <slot name="detail" :item="item">{{ item.detail }}</slot>
      </div>
      <slot name="chart" :item="item" />
    </component>
  </div>
</template>
