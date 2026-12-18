<script setup lang="ts">
import type { Segment } from './types';

import { computed } from 'vue';

import { ElTooltip } from 'element-plus';
const props = defineProps<{
  value?: null | number;
  max?: null | number;
  segments?: readonly Segment[];
  legend?: boolean;
}>();
const percent = computed(() => {
  const { value, max } = props;
  return value != null &&
    max != null &&
    Number.isFinite(value) &&
    Number.isFinite(max) &&
    value >= 0 &&
    max > 0
    ? (value / max) * 100
    : null;
});
const total = computed(
  () => props.segments?.reduce((sum, s) => sum + Math.max(0, s.value), 0) ?? 0,
);
</script>

<template>
  <div class="sp-mix">
    <slot name="label" />
    <template v-if="segments?.length && total > 0">
      <span class="sp-stack">
        <ElTooltip
          v-for="part in segments"
          :key="part.key"
          :content="`${part.label} ${part.value}`"
        >
          <i
            :class="`sp-c-${part.color}`"
            :style="{ width: `${(Math.max(0, part.value) / total) * 100}%` }"
          ></i>
        </ElTooltip>
      </span>
      <div v-if="legend" class="sp-mix__legend">
        <span v-for="part in segments" :key="part.key">
          <i class="sp-sw" :class="`sp-c-${part.color}`"></i>
          {{ part.label }} {{ part.value }}
        </span>
      </div>
    </template>
    <span
      v-else-if="percent != null"
      class="sp-bar"
      role="meter"
      aria-label="负载"
      :aria-valuenow="Math.min(100, percent)"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <i
        :class="percent < 70 ? 'sp-c-ok' : percent < 90 ? 'sp-c-warn' : 'sp-c-bad'"
        :style="{ width: `${Math.min(percent, 100)}%` }"
      ></i>
    </span>
    <span v-else>—</span>
    <slot name="detail" />
  </div>
</template>
