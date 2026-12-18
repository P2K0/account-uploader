<script setup lang="ts">
import { ElButton, ElForm } from 'element-plus';
defineProps<{ total?: number; busy?: boolean }>();
defineEmits<{ reset: [] }>();
</script>

<template>
  <ElForm class="sp-filterbar" :disabled="busy" @submit.prevent>
    <slot />
    <slot name="chips" />
    <div class="sp-filterbar__right">
      <span v-if="total != null" class="sp-filterbar__count">
        共
        <b>{{ total }}</b>
        条
      </span>
      <slot name="right">
        <ElButton link :disabled="busy" @click="$emit('reset')">重置</ElButton>
      </slot>
    </div>
  </ElForm>
</template>
