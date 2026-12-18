<script setup lang="ts">
import type { GatewayEntry } from './types';

import { computed, ref } from 'vue';

import { ChevronDown, RotateCw } from '@vben/icons';

import { ElButton, ElPopover } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';

import SpStatusTag from './SpStatusTag.vue';

const props = defineProps<{
  entries: readonly GatewayEntry[];
  checkedAt?: string;
  checking: boolean;
  reconnecting: boolean;
  compact?: boolean;
}>();
defineEmits<{ open: []; reconnect: [] }>();
const visible = defineModel<boolean>('visible', { default: false });
const trigger = ref<HTMLButtonElement>();
function close() {
  visible.value = false;
  trigger.value?.focus();
}
const online = computed(() => props.entries.filter((x) => x.state === 'online').length);
const summary = computed(() => {
  const count = props.entries.length;
  if (!count || props.entries.some((x) => x.state === 'checking')) return ['检查中', 'idle'];
  if (props.entries.some((x) => x.state === 'unknown')) return ['连接未确认', 'warn'];
  if (online.value === count) return ['连接正常', 'ok'];
  return online.value ? ['部分离线', 'warn'] : ['全部离线', 'bad'];
});
function time(value?: null | string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}
</script>
<template>
  <ElPopover
    v-model:visible="visible"
    trigger="click"
    placement="bottom-end"
    :width="340"
    popper-class="sp-connection-pop"
    :show-arrow="false"
    @after-enter="$emit('open')"
  >
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="sp-pill"
        :aria-expanded="visible"
        :aria-label="summary[0]"
        @keydown.esc.stop.prevent="close"
      >
        <slot name="trigger">
          <span class="sp-dot" :class="`sp-dot--${summary[1]}`"></span>
          <span v-if="!compact" class="sp-pill__caption">{{ summary[0] }}</span>
          <span class="sp-pill__muted">{{ online }}/{{ entries.length }}</span>
          <ChevronDown class="sp-pill__caret" />
        </slot>
      </button>
    </template>
    <div class="sp-conn" role="dialog" aria-label="连接状态" @keydown.esc.stop.prevent="close">
      <div class="sp-conn__head">
        <strong class="sp-conn__name">连接状态</strong>
        <span>每 60 秒自动检测</span>
      </div>
      <section v-for="entry in entries" :key="entry.key" class="sp-conn__item">
        <div class="sp-conn__row">
          <span
            class="sp-dot sp-dot--sm"
            :class="{
              'sp-dot--bad': entry.state === 'offline',
              'sp-dot--idle': entry.state === 'checking',
              'sp-dot--warn': entry.state === 'unknown',
            }"
          ></span>
          <span class="sp-conn__name">{{ entry.name }}</span>
          <SpStatusTag kind="conn" :value="entry.state" />
        </div>
        <dl class="sp-conn__kv">
          <dt>登录账号</dt>
          <dd>{{ entry.username || '—' }}</dd>
          <dt>角色</dt>
          <dd>{{ entry.role || '—' }}</dd>
          <dt>最近登录</dt>
          <dd>{{ time(entry.lastLoginAt) }}</dd>
          <template v-if="entry.error">
            <dt>错误原因</dt>
            <dd class="is-error">{{ formatStatusMessage(entry.error) }}</dd>
          </template>
        </dl>
      </section>
      <div class="sp-conn__foot">
        <slot name="footer">
          <span aria-live="polite">
            {{ checking ? '检查中…' : checkedAt ? `${checkedAt} 已检测` : '' }}
          </span>
          <ElButton
            size="small"
            :type="online === entries.length ? 'default' : 'primary'"
            :loading="reconnecting"
            :disabled="checking"
            @click="$emit('reconnect')"
          >
            <RotateCw v-if="!reconnecting" class="mr-1" :size="13" />
            {{ reconnecting ? '重连中…' : '全部重连' }}
          </ElButton>
        </slot>
      </div>
    </div>
  </ElPopover>
</template>
