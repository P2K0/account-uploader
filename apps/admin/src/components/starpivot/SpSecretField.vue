<script setup lang="ts">
import { ElInput } from 'element-plus';
defineOptions({ inheritAttrs: false });
defineProps<{ disabled?: boolean; strength?: number; autocomplete?: string }>();
defineEmits<{ blur: [event: FocusEvent] }>();
const model = defineModel<string>({ required: true });
</script>

<template>
  <div class="sp-secret">
    <div class="sp-field-pair">
      <ElInput
        v-model="model"
        v-bind="$attrs"
        :disabled="disabled"
        type="password"
        show-password
        :autocomplete="autocomplete || 'off'"
        @blur="$emit('blur', $event)"
      />
      <slot name="suffix" />
    </div>
    <span
      v-if="strength != null"
      class="sp-strength"
      :class="strength < 2 ? 'sp-c-bad' : strength < 3 ? 'sp-c-warn' : 'sp-c-ok'"
      role="meter"
      aria-label="密码强度"
      aria-valuemin="0"
      aria-valuemax="3"
      :aria-valuenow="strength"
    >
      <i v-for="i in 3" :key="i" :class="{ 'is-active': i <= strength }"></i>
    </span>
    <slot name="help" />
  </div>
</template>
