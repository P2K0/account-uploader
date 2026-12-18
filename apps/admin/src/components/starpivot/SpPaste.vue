<script setup lang="ts">
import { ref } from 'vue';

import { ElButton, ElInput } from 'element-plus';
const props = defineProps<{ count: number; disabled?: boolean; accept?: string }>();
const emit = defineEmits<{ append: [file: File]; clearRequest: [] }>();
const model = defineModel<string>({ required: true });
const picker = ref<HTMLInputElement>();
const dragging = ref(false);
function append(list?: FileList | null) {
  dragging.value = false;
  if (!props.disabled && list?.[0]) emit('append', list[0]);
  if (picker.value) picker.value.value = '';
}
</script>

<template>
  <div
    class="sp-paste"
    :class="{ 'is-disabled': disabled, 'is-dragover': dragging }"
    @dragover.prevent="dragging = !disabled"
    @dragleave.self="dragging = false"
    @drop.prevent="append($event.dataTransfer?.files)"
  >
    <div class="sp-paste__head">
      <span class="sp-paste__label">粘贴凭据</span>
      <span class="sp-paste__count" aria-live="polite">共 {{ count }} 行</span>
    </div>
    <ElInput
      v-model="model"
      :disabled="disabled"
      type="textarea"
      class="sp-paste__input"
      :rows="7"
      resize="none"
      placeholder="每行一条，可拖入文件"
      aria-label="粘贴凭据"
      autocomplete="off"
      :spellcheck="false"
    />
    <div class="sp-paste__foot">
      <slot name="help" />
      <div class="sp-paste__foot-right">
        <slot name="actions" />
        <input
          ref="picker"
          type="file"
          hidden
          :accept="accept"
          :disabled="disabled"
          @change="append(picker?.files)"
        />
        <ElButton link :disabled="disabled" @click="picker?.click()">选择文件</ElButton>
        <ElButton link :disabled="disabled || !model" @click="$emit('clearRequest')">
          清空
        </ElButton>
      </div>
    </div>
    <div class="sp-paste__drop">松开后追加文件</div>
  </div>
</template>
