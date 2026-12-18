<script setup lang="ts">
import type { StatusKind } from '#/api/uploader';

import { ElTag } from 'element-plus';

import { formatStatus, statusTone } from '#/api/uploader';

withDefaults(
  defineProps<{ kind: StatusKind; value: unknown; dot?: boolean; outline?: boolean }>(),
  { dot: true },
);
</script>
<template>
  <ElTag
    class="sp-tag"
    size="small"
    :class="[
      `sp-tag--${statusTone(kind, value)}`,
      { 'sp-tag--outline': outline || kind === 'tier', 'sp-tag--nodot': !dot || $slots.icon },
    ]"
    :disable-transitions="true"
  >
    <slot name="icon" />
    {{ formatStatus(kind, value) }}
  </ElTag>
</template>
