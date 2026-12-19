<script setup lang="ts">
import { nextTick, onUnmounted, ref } from 'vue';

import { LockKeyhole } from '@vben/icons';

import { ElButton, ElForm, ElFormItem, ElInput } from 'element-plus';

import { formatSafeText } from '#/api/request';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import { APP_LOGO } from '#/preferences';
import { useAuthStore } from '#/store';

defineOptions({ name: 'Login' });

const auth = useAuthStore();
const username = ref('');
const password = ref('');
const accountInput = ref<InstanceType<typeof ElInput>>();
const passwordInput = ref<InstanceType<typeof ElInput>>();
const error = ref('');
const field = ref<'both' | 'password' | 'username'>();
const gateway = ref(false);
const remaining = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;
let disposed = false;

onUnmounted(() => {
  disposed = true;
  clearInterval(timer);
});

function clearError() {
  error.value = '';
  field.value = undefined;
  gateway.value = false;
}

// 只接受 429 响应提供的秒数或 HTTP 日期，后台标签页恢复后按截止时间校正。
function waitForRetry(value: unknown) {
  const raw = String(value ?? '').trim();
  const until = /^\d+$/.test(raw)
    ? Date.now() + Number(raw) * 1000
    : raw.endsWith(' GMT') ? Date.parse(raw) : Number.NaN;
  if (!Number.isFinite(until) || until <= Date.now()) return false;
  function tick() {
    remaining.value = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    if (!remaining.value) clearInterval(timer);
  }
  timer = setInterval(tick, 1000);
  tick();
  return true;
}

async function handleSubmit() {
  if (auth.loginLoading || remaining.value) return;
  clearError();
  if (!username.value.trim()) {
    field.value = 'username';
    error.value = '请输入管理员或供应商账号';
    accountInput.value?.focus();
    return;
  }
  if (!password.value) {
    field.value = 'password';
    error.value = '请输入密码';
    passwordInput.value?.focus();
    return;
  }
  try {
    await auth.authLogin(
      { username: username.value.trim(), password: password.value },
      { silentError: true },
    );
  } catch (cause) {
    if (disposed) return;
    const response = (cause as { response?: { status: number; headers?: Record<string, string> } })?.response;
    const status = response?.status;
    password.value = '';
    if (status === 429) {
      if (!waitForRetry(response?.headers?.['retry-after'])) {
        error.value = '登录请求过于频繁，请稍后重试。';
      }
    } else if (status === 401 || status === 403) {
      field.value = 'both';
      error.value = '账号或密码错误，请重新输入。';
    } else if (
      status === 408 ||
      (status && status >= 500) ||
      (!status && cause instanceof Error && 'request' in cause)
    ) {
      gateway.value = true;
    } else {
      error.value = '登录失败，请检查输入或稍后重试。';
    }
    await nextTick();
    passwordInput.value?.focus();
  }
}
</script>

<template>
  <SpPanel class="login-card" flush aria-labelledby="brand">
    <SpNotice v-if="gateway" tone="warn" title="上游网关暂时不可用，请稍后重新登录。" />
    <header>
      <img :src="APP_LOGO" width="48" height="48" alt="" />
      <h1 id="brand" class="sp-page-title">星枢</h1>
      <p>全平台聚合供给与号池管理中台</p>
      <p class="hint">管理员和供应商使用同一入口，登录后自动进入对应视图</p>
    </header>
    <ElForm label-position="top" novalidate @submit.prevent="handleSubmit">
      <ElFormItem label="账号" :class="{ 'is-error': field === 'username' || field === 'both' }">
        <ElInput
          ref="accountInput"
          v-model="username"
          name="username"
          autocomplete="username"
          clearable
          required
          :disabled="auth.loginLoading"
          placeholder="请输入管理员或供应商账号"
          :aria-invalid="field === 'username' || field === 'both'"
          aria-describedby="login-error"
          @input="clearError"
        >
          <template #prefix>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <circle cx="12" cy="8" r="5" />
              <path d="M20 21a8 8 0 0 0-16 0" />
            </svg>
          </template>
        </ElInput>
        <span v-if="field === 'username'" id="login-error" class="feedback sp-text-bad" role="alert">{{ formatSafeText(error) }}</span>
      </ElFormItem>
      <ElFormItem label="密码" :class="{ 'is-error': field === 'password' || field === 'both' }">
        <ElInput
          :key="Number(auth.loginLoading)"
          ref="passwordInput"
          v-model="password"
          type="password"
          name="password"
          autocomplete="current-password"
          :prefix-icon="LockKeyhole"
          show-password
          required
          :disabled="auth.loginLoading"
          placeholder="请输入密码"
          :aria-invalid="field === 'password' || field === 'both'"
          aria-describedby="login-error"
          @input="clearError"
        />
        <span v-if="error && field !== 'username'" id="login-error" class="feedback sp-text-bad" role="alert">{{ formatSafeText(error) }}</span>
        <span v-if="remaining" class="feedback sp-text-warn" role="timer">
          登录请求过于频繁，请在 {{ remaining }} 秒后重试。
        </span>
      </ElFormItem>
      <ElButton
        native-type="submit"
        type="primary"
        :loading="auth.loginLoading"
        :disabled="!!remaining"
      >
        {{ auth.loginLoading ? '正在验证身份…' : '登录星枢' }}
      </ElButton>
    </ElForm>
  </SpPanel>
</template>

<style scoped>
.login-card {
  padding: 32px;
}
header {
  padding-bottom: 20px;
  text-align: center;
}
header img {
  margin: 0 auto 12px;
}
header p {
  margin-top: 6px;
  color: var(--sp-fg-2);
}
.hint {
  margin-top: 12px;
  font-size: 12px;
  color: var(--sp-muted);
}
.sp-alert {
  margin-bottom: 20px;
}
.el-form {
  display: grid;
  gap: 14px;
}
.el-form-item {
  margin: 0;
}
.is-error :deep(.el-input__wrapper.is-focus) {
  box-shadow: inset 0 0 0 1px var(--sp-bad), var(--sp-focus-ring-bad);
}
.el-form-item :deep(.el-form-item__label) {
  margin-bottom: 6px;
  font: 500 12px/1.4 var(--sp-font);
  color: var(--sp-fg-2);
}
.feedback {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.el-button {
  margin-top: 6px;
  font-size: 13px;
}
</style>
