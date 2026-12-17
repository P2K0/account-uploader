<script lang="ts" setup>
import type { TimeRangeFilterValue, TimeRangePresetKey } from '#/utils/date-range';

import { computed, ref, watch } from 'vue';

import { ElDatePicker } from 'element-plus';

import {
  formatDateYmd,
  resolveTimeRangeLabel,
  TIME_RANGE_PRESET_META,
} from '#/utils/date-range';

const props = withDefaults(
  defineProps<{
    modelValue: TimeRangeFilterValue;
    presets?: TimeRangePresetKey[];
    size?: 'default' | 'large' | 'small';
    width?: string;
  }>(),
  {
    presets: () => ['today', 'yesterday', '1h', '6h', '7d', '30d'],
    size: 'default',
    width: '260px',
  },
);

const emit = defineEmits<{
  change: [value: TimeRangeFilterValue];
  'update:modelValue': [value: TimeRangeFilterValue];
}>();

const innerRange = ref<[Date, Date]>(resolveDateRangeFromValue(props.modelValue));
let pendingPresetKey: null | TimeRangePresetKey = null;

function resolveDateRangeFromValue(val: TimeRangeFilterValue): [Date, Date] {
  if (val.window === 'custom' && val.start_date && val.end_date) {
    const start = new Date(`${val.start_date}T00:00:00`);
    const end = new Date(`${val.end_date}T23:59:59`);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      return [start, end];
    }
  }
  const meta = TIME_RANGE_PRESET_META[val.window as TimeRangePresetKey];
  return meta ? meta.getRange() : TIME_RANGE_PRESET_META.today.getRange();
}

watch(
  () => props.modelValue,
  (val) => {
    innerRange.value = resolveDateRangeFromValue(val);
  },
  { deep: true },
);

const shortcuts = computed(() =>
  props.presets.map((key) => {
    const meta = TIME_RANGE_PRESET_META[key];
    return {
      text: meta.label,
      value: () => {
        pendingPresetKey = key;
        return meta.getRange();
      },
    };
  }),
);

const activeLabel = computed(() => resolveTimeRangeLabel(props.modelValue));

function handleChange(dates: [Date, Date] | null) {
  if (!dates || dates.length < 2) return;

  if (pendingPresetKey) {
    const key = pendingPresetKey;
    pendingPresetKey = null;
    const nextVal: TimeRangeFilterValue = {
      window: key,
      label: TIME_RANGE_PRESET_META[key].label,
    };
    emit('update:modelValue', nextVal);
    emit('change', nextVal);
    return;
  }

  const startStr = formatDateYmd(dates[0]);
  const endStr = formatDateYmd(dates[1]);
  const nextVal: TimeRangeFilterValue = {
    window: 'custom',
    start_date: startStr,
    end_date: endStr,
    label: `${startStr} ~ ${endStr}`,
  };
  emit('update:modelValue', nextVal);
  emit('change', nextVal);
}
</script>

<template>
  <div class="inline-flex items-center gap-2">
    <span
      v-if="modelValue.window !== 'custom'"
      class="inline-flex h-8 shrink-0 items-center rounded-md border border-border bg-muted/40 px-3 text-sm font-medium text-foreground"
    >
      {{ activeLabel }}
    </span>
    <ElDatePicker
      v-model="innerRange"
      :clearable="false"
      :shortcuts="shortcuts"
      :size="size"
      :style="{ width }"
      end-placeholder="结束日期"
      range-separator="~"
      start-placeholder="开始日期"
      type="daterange"
      unlink-panels
      @change="handleChange"
    />
  </div>
</template>
