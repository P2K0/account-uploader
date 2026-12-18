<script setup lang="ts">
import { ref, watch } from 'vue';

import { ElButton, ElDrawer } from 'element-plus';

import SpConfirm from './SpConfirm.vue';

const props = defineProps<{ title: string; wide?: boolean; busy?: boolean; dirty?: boolean }>();
const emit = defineEmits<{ cancel: []; confirm: []; closed: [] }>();
const model = defineModel<boolean>({ required: true });
const confirming = ref(false);
watch(model, () => {
  confirming.value = false;
});

function cancel() {
  if (props.busy) return;
  if (props.dirty) {
    confirming.value = true;
    return;
  }
  discard();
}

function discard() {
  if (props.busy) return;
  confirming.value = false;
  emit('cancel');
  model.value = false;
}
</script>

<template>
  <ElDrawer
    v-model="model"
    :title="title"
    class="sp-drawer"
    :size="wide ? 720 : 560"
    append-to-body
    destroy-on-close
    :before-close="cancel"
    :show-close="!busy"
    :close-on-press-escape="!busy && !confirming"
    :close-on-click-modal="!busy"
    @closed="$emit('closed')"
  >
    <template v-if="$slots.header" #header><slot name="header" /></template>
    <slot />
    <SpConfirm
      v-model="confirming"
      :busy="busy"
      title="放弃更改"
      description="有尚未保存的更改，确定放弃吗？"
      danger
      @confirm="discard"
    />
    <template #footer>
      <slot name="footer">
        <ElButton :disabled="busy" @click="cancel">取消</ElButton>
        <ElButton type="primary" :loading="busy" @click="$emit('confirm')">保存</ElButton>
      </slot>
    </template>
  </ElDrawer>
</template>
