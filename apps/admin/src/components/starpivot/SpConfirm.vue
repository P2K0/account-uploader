<script setup lang="ts">
import { ref } from 'vue';

import { CircleAlert } from '@vben/icons';

import { ElButton, ElDialog } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';
const props = defineProps<{
  title: string;
  description: string;
  danger?: boolean;
  busy?: boolean;
  names?: readonly string[];
}>();
const emit = defineEmits<{ confirm: []; cancel: []; closed: [] }>();
const model = defineModel<boolean>({ required: true });
const cancelButton = ref<InstanceType<typeof ElButton>>();
function cancel() {
  if (props.busy) return;
  model.value = false;
  emit('cancel');
}
</script>

<template>
  <ElDialog
    v-model="model"
    :title="title"
    :width="danger ? '420px' : '520px'"
    top="min(96px, 12vh)"
    append-to-body
    class="sp-dialog"
    :class="{ 'sp-confirm': danger }"
    destroy-on-close
    :show-close="!busy && !danger"
    :close-on-click-modal="!busy && !danger"
    :close-on-press-escape="!busy"
    :before-close="cancel"
    @opened="cancelButton?.$el.focus()"
    @closed="$emit('closed')"
  >
    <template v-if="danger" #header="{ titleId }">
      <span class="sp-confirm__icon" aria-hidden="true"><CircleAlert :size="18" /></span>
      <h2 :id="titleId" class="sp-confirm__title">{{ title }}</h2>
    </template>
    <p class="sp-confirm__text">{{ formatStatusMessage(description) }}</p>
    <ul v-if="names?.length" class="sp-name-list">
      <li v-for="(name, index) in names" :key="index">{{ formatStatusMessage(name) }}</li>
    </ul>
    <slot />
    <div v-if="$slots.summary" class="sp-confirm-summary"><slot name="summary" /></div>
    <template #footer>
      <slot name="footer">
        <ElButton ref="cancelButton" :disabled="busy" @click="cancel">取消</ElButton>
        <ElButton :type="danger ? 'danger' : 'primary'" :loading="busy" @click="$emit('confirm')">
          {{ title }}
        </ElButton>
      </slot>
    </template>
  </ElDialog>
</template>
