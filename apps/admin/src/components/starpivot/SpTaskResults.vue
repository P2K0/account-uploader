<script setup lang="ts">
import type { TaskResult } from './types';

import { computed } from 'vue';

import { ElButton, ElProgress, ElTooltip } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';

import SpStatusTag from './SpStatusTag.vue';
const props = defineProps<{
  items: readonly TaskResult[];
  pending?: boolean;
  progress?: number;
}>();
defineEmits<{ retry: [ids: string[]]; inspect: [id: string] }>();
const failed = computed(() =>
  props.items.filter((item) => item.status === 'failed').map((item) => item.id),
);
</script>

<template>
  <section class="sp-results">
    <div class="sp-results__head">
      <strong>任务结果</strong>
      <span class="sp-results__meta" aria-live="polite">
        {{ pending ? '处理中' : `共 ${items.length} 项` }}
      </span>
      <span v-if="failed.length" class="sp-results__stat is-bad">
        失败
        <b>{{ failed.length }}</b>
      </span>
      <div class="sp-results__actions">
        <slot name="actions">
          <ElButton
            v-if="failed.length"
            :disabled="pending"
            size="small"
            @click="$emit('retry', failed)"
          >
            重试失败项
          </ElButton>
        </slot>
      </div>
    </div>
    <ElProgress
      v-if="progress != null"
      class="sp-results__progress"
      :percentage="Math.min(100, Math.max(progress, 0))"
    />
    <div class="sp-results__list">
      <div v-for="item in items" :key="item.id" class="sp-result">
        <ElTooltip :content="formatStatusMessage(item.name)">
          <span class="sp-result__name">{{ formatStatusMessage(item.name) }}</span>
        </ElTooltip>
        <SpStatusTag kind="job" :value="item.status" />
        <span class="sp-result__time">
          {{ item.durationMs == null ? '' : `${item.durationMs} ms` }}
        </span>
        <ElTooltip :content="formatStatusMessage(item.message)" :disabled="!item.message">
          <span class="sp-result__msg">{{ formatStatusMessage(item.message) }}</span>
        </ElTooltip>
        <slot name="rowActions" :item="item">
          <ElButton link type="primary" @click="$emit('inspect', item.id)">查看</ElButton>
        </slot>
      </div>
    </div>
  </section>
</template>
