<script setup lang="ts">
import type { ParseFilter, ParseRow } from './types';

import { computed } from 'vue';

import { ElTable, ElTableColumn } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';

const props = defineProps<{
  rows: readonly ParseRow[];
  counts: Record<ParseFilter, number>;
  title?: string;
  showRaw?: boolean;
}>();
defineEmits<{ selectLine: [line: number] }>();
const filter = defineModel<ParseFilter>({ required: true });
const labels = { all: '全部', valid: '有效', duplicate: '重复', invalid: '无效' };
function rowClass({ row }: { row: ParseRow }) {
  if (row.status === 'duplicate') return 'is-dup';
  return row.status === 'invalid' ? 'is-invalid' : '';
}
const rowsShown = computed(() =>
  props.rows
    .filter((item) => filter.value === 'all' || item.status === filter.value)
    .map((item) => ({
      ...item,
      identity: props.showRaw ? item.identity : formatStatusMessage(item.identity),
      credential: props.showRaw ? item.credential : formatStatusMessage(item.credential),
      reason: formatStatusMessage(item.reason),
    })),
);
</script>

<template>
  <section v-if="counts.all > 0" class="sp-parse">
    <div class="sp-parse__head">
      <h3 class="sp-parse__title">{{ title || '解析预览' }}</h3>
      <div class="sp-seg sp-seg--sm" aria-label="解析结果筛选">
        <button
          v-for="(label, key) in labels"
          :key="key"
          type="button"
          :aria-pressed="key === filter"
          @click="filter = key"
        >
          {{ label }} {{ counts[key] }}
        </button>
      </div>
    </div>
    <ElTable
      class="sp-compact"
      :data="rowsShown"
      row-key="line"
      :row-class-name="rowClass"
      :max-height="300"
      empty-text="暂无匹配行"
    >
      <ElTableColumn label="行号" width="62" align="right">
        <template #default="{ row }">
          <button type="button" @click="$emit('selectLine', row.line)">
            {{ row.line }}
          </button>
        </template>
      </ElTableColumn>
      <ElTableColumn label="名称 / 标识" prop="identity" min-width="130" show-overflow-tooltip>
        <template #default="{ row }">
          <slot name="identity" :row="row">{{ row.identity }}</slot>
        </template>
      </ElTableColumn>
      <ElTableColumn
        :label="showRaw ? '凭据' : '脱敏凭据'"
        prop="credential"
        min-width="108"
        show-overflow-tooltip
      />
      <ElTableColumn label="解析结果" min-width="136" show-overflow-tooltip>
        <template #default="{ row }">
          <span
            :class="
              row.status === 'valid'
                ? 'sp-text-ok'
                : row.status === 'duplicate'
                  ? 'sp-text-warn'
                  : 'sp-text-bad'
            "
          >
            {{ labels[row.status as ParseRow['status']] }}
          </span>
          <span class="sp-parse__reason">
            <slot name="reason" :row="row">{{ row.reason }}</slot>
          </span>
        </template>
      </ElTableColumn>
    </ElTable>
    <div v-if="$slots.footer" class="sp-parse__foot"><slot name="footer" /></div>
  </section>
</template>
