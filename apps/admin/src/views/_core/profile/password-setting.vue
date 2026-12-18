<script setup lang="ts">
import { computed, reactive, ref } from 'vue';

import { useAccessStore } from '@vben/stores';

import { ElButton, ElForm, ElFormItem, ElMessage } from 'element-plus';

import { changePasswordApi } from '#/api';
import { formatSafeText } from '#/api/request';
import SpSecretField from '#/components/starpivot/SpSecretField.vue';

const props = defineProps<{ readonly: boolean }>();
const access = useAccessStore();
const saving = ref(false);
const form = reactive({ oldPassword: '', newPassword: '', confirmPassword: '' });
const touched = reactive({ oldPassword: false, newPassword: false, confirmPassword: false });
const fields = [
  { key: 'oldPassword', label: '旧密码', placeholder: '请输入旧密码' },
  { key: 'newPassword', label: '新密码', placeholder: '请输入新密码' },
  { key: 'confirmPassword', label: '确认密码', placeholder: '请再次输入新密码' },
] as const;
const strength = computed(() => {
  const value = form.newPassword;
  if (!value) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((pattern) => pattern.test(value)).length;
  if (value.length < 6 || kinds < 2) return 1;
  return value.length >= 10 && kinds >= 3 ? 3 : 2;
});

function validation(key: keyof typeof form) {
  if (props.readonly || !touched[key]) return '';
  if (!form[key]) return fields.find((field) => field.key === key)?.placeholder;
  if (key === 'newPassword' && form.newPassword.length < 6) return '新密码长度不能少于 6 位';
  if (key === 'confirmPassword' && form.confirmPassword !== form.newPassword) return '两次输入的密码不一致';
  return '';
}

async function submit() {
  if (saving.value || props.readonly) return;
  for (const { key } of fields) touched[key] = true;
  const invalid = fields.find(({ key }) => validation(key));
  if (invalid) {
    document.getElementById(invalid.key)?.focus();
    return;
  }
  const token = access.accessToken;
  saving.value = true;
  try {
    const result = await changePasswordApi({ oldPassword: form.oldPassword, newPassword: form.newPassword });
    if (token !== access.accessToken) return;
    if (result?.accessToken) access.setAccessToken(result.accessToken);
    for (const { key } of fields) {
      touched[key] = false;
      form[key] = '';
    }
    ElMessage.success('密码修改成功');
  } catch {
    // 请求客户端统一提示，保留输入供修正。
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <ElForm label-position="top" novalidate @submit.prevent="submit">
    <ElFormItem v-for="{ key, label, placeholder } in fields" :key="key" :label="label" :for="key" required :class="{ 'is-error': !!validation(key) }">
      <SpSecretField
        :id="key"
        v-model="form[key]"
        :disabled="readonly || saving"
        :autocomplete="key === 'oldPassword' ? 'current-password' : 'new-password'"
        :strength="key === 'newPassword' ? strength : undefined"
        :placeholder="placeholder"
        :aria-invalid="!!validation(key)"
        :aria-describedby="`${key}-help`"
        required
        @blur="touched[key] = true"
      >
        <template #help>
          <div :id="`${key}-help`">
            <div v-if="key === 'newPassword'" class="rule sp-text-muted">
              <span :class="['', 'sp-text-bad', 'sp-text-warn', 'sp-text-ok'][strength]" aria-live="polite">
                {{ ['密码强度待评估', '强度弱', '强度中等', '强度高'][strength] }}
              </span>
              · 至少 6 位
            </div>
            <div v-if="validation(key)" class="sp-text-bad" role="alert">{{ formatSafeText(validation(key)) }}</div>
          </div>
        </template>
      </SpSecretField>
    </ElFormItem>
    <ElButton native-type="submit" type="primary" :disabled="readonly" :loading="saving">修改密码</ElButton>
  </ElForm>
</template>

<style scoped>
.el-form {
  display: grid;
  max-width: 440px;
  gap: 14px;
}
.sp-secret {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  width: 100%;
  font-size: 12px;
  line-height: 1.5;
}
.sp-secret :deep(.sp-field-pair) {
  grid-column: 1 / -1;
  grid-template-columns: minmax(0, 1fr);
}
.is-error :deep(.el-input__wrapper.is-focus) {
  box-shadow: inset 0 0 0 1px var(--sp-bad), var(--sp-focus-ring-bad);
}
.sp-secret > div:empty {
  display: none;
}
.sp-secret > div:not(:has(.rule)) {
  grid-column: 1 / -1;
}
</style>
