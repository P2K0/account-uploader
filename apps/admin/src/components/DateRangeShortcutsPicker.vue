<script lang="ts" setup>
import type { TimeRangeFilterValue, TimeRangePresetKey } from '#/utils/date-range';

import { computed, onDeactivated, ref, watch } from 'vue';

import { ChevronDown } from '@vben/icons';

import { ElButton, ElDatePickerPanel, ElPopover } from 'element-plus';

import {
  createPresetTimeRange,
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
    width: 'auto',
  },
);
const emit = defineEmits<{
  change: [value: TimeRangeFilterValue];
  'update:modelValue': [value: TimeRangeFilterValue];
}>();

const opened = ref(false);
const trigger = ref<HTMLButtonElement>();
const draft = ref<Date[]>([]);
const selecting = ref(false);
const labels: Record<TimeRangePresetKey, string> = {
  '1h': '近 1 小时',
  '6h': '近 6 小时',
  '7d': '近 7 天',
  '30d': '近 30 天',
  last_month: '上月',
  this_month: '本月',
  today: '今日',
  yesterday: '昨日',
};
const currentLabel = computed(() =>
  props.modelValue.window === 'custom' ? resolveTimeRangeLabel(props.modelValue) : '自定义',
);
function future(day: Date) {
  return formatDateYmd(day) > formatDateYmd(new Date());
}
function resetDraft() {
  selecting.value = false;
  const { window: key, start_date: start, end_date: end } = props.modelValue;
  if (key === 'custom' && start && end) {
    draft.value = [new Date(`${start}T00:00:00`), new Date(`${end}T00:00:00`)];
  } else {
    draft.value = TIME_RANGE_PRESET_META[key as TimeRangePresetKey]?.getRange() ?? [];
  }
}
function calendarChange(range: [Date, Date | null]) {
  selecting.value = !range[1];
}
function close() {
  opened.value = false;
  trigger.value?.focus();
}
function choose(value: TimeRangeFilterValue) {
  opened.value = false;
  const current = props.modelValue;
  if (
    value.window === current.window &&
    value.start_date === current.start_date &&
    value.end_date === current.end_date
  )
    return;
  emit('update:modelValue', value);
  emit('change', value);
}
const ordered = computed(() =>
  draft.value
    .filter((day) => day instanceof Date && Number.isFinite(day.getTime()) && !future(day))
    .map(formatDateYmd)
    .sort(),
);
function apply() {
  const [start, end] = ordered.value;
  if (selecting.value || !start || !end) return;
  choose({ window: 'custom', start_date: start, end_date: end, label: `${start} 至 ${end}` });
  close();
}
watch(
  () => props.modelValue,
  () => {
    opened.value = false;
  },
  { deep: true },
);
onDeactivated(() => {
  opened.value = false;
});
</script>

<template>
  <div
    class="sp-date-range sp-seg"
    :class="{ 'sp-seg--sm': size === 'small' }"
    :style="{ width }"
    role="group"
    aria-label="统计时段"
  >
    <button
      v-for="key in presets"
      :key="key"
      type="button"
      :aria-pressed="key === modelValue.window"
      @click="choose(createPresetTimeRange(key))"
    >
      {{ labels[key] }}
    </button>
    <ElPopover
      v-model:visible="opened"
      trigger="click"
      placement="bottom-end"
      :width="648"
      :show-arrow="false"
      popper-class="sp-calendar"
      @before-enter="resetDraft"
    >
      <template #reference>
        <button
          ref="trigger"
          type="button"
          :aria-pressed="modelValue.window === 'custom'"
          :aria-expanded="opened"
          @keydown.esc="close"
        >
          {{ currentLabel }}
          <ChevronDown :size="12" />
        </button>
      </template>
      <div v-if="opened" @keydown.esc="close">
        <ElDatePickerPanel
          v-model="draft"
          type="daterange"
          :disabled-date="future"
          @calendar-change="calendarChange"
        />
        <div class="sp-calendar__actions">
          <span>{{ selecting ? '请选择结束日期' : ordered.join(' 至 ') }}</span>
          <ElButton size="small" @click="close">取消</ElButton>
          <ElButton
            size="small"
            type="primary"
            :disabled="selecting || ordered.length !== 2"
            @click="apply"
          >
            应用
          </ElButton>
        </div>
      </div>
    </ElPopover>
  </div>
</template>
