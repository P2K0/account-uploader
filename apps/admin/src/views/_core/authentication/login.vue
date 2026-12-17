<script lang="ts" setup>
import type { FormInstance, FormRules } from 'element-plus';

import { reactive, ref } from 'vue';

import { ElButton, ElForm, ElFormItem, ElInput, ElMessage } from 'element-plus';

import { APP_LOGO } from '#/preferences';
import { useAuthStore } from '#/store';

defineOptions({ name: 'Login' });

const authStore = useAuthStore();
const formRef = ref<FormInstance>();

const form = reactive({
  password: '',
  username: '',
});

const rules: FormRules = {
  username: [{ message: '请输入管理员或供应商账号', required: true, trigger: 'blur' }],
  password: [{ message: '请输入登录密码', required: true, trigger: 'blur' }],
};

async function handleSubmit() {
  if (!formRef.value) return;
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;
  try {
    await authStore.authLogin({
      password: form.password,
      username: form.username.trim(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '登录失败，请检查账号或密码';
    ElMessage.error(msg);
  }
}
</script>

<template>
  <section class="orbital-card rounded-2xl p-8 backdrop-blur-xl">
    <!-- 品牌标识区 -->
    <div class="mb-6 flex flex-col items-center text-center">
      <div class="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/10 shadow-lg shadow-sky-950/40">
        <img :src="APP_LOGO" alt="星枢" class="h-7 w-7 object-contain" />
      </div>
      <h1 class="text-2xl font-semibold tracking-wide text-slate-50">星枢</h1>
      <p class="mt-1 text-xs text-slate-400">全平台聚合供给与号池管理中台</p>

      <div class="mt-4 inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-1 text-[11px] text-sky-300">
        <span class="h-1.5 w-1.5 rounded-full bg-sky-400"></span>
        <span>支持管理员 / 供应商账号登录 · 自动匹配角色视图</span>
      </div>
    </div>

    <!-- 登录表单 -->
    <ElForm
      ref="formRef"
      :model="form"
      :rules="rules"
      class="orbital-form"
      label-position="top"
      size="large"
      @submit.prevent="handleSubmit"
    >
      <ElFormItem label="账号" prop="username">
        <ElInput
          v-model="form.username"
          autocomplete="username"
          clearable
          placeholder="请输入管理员或供应商用户名"
          @keyup.enter="handleSubmit"
        />
      </ElFormItem>

      <ElFormItem label="密码" prop="password">
        <ElInput
          v-model="form.password"
          autocomplete="current-password"
          placeholder="请输入密码"
          show-password
          type="password"
          @keyup.enter="handleSubmit"
        />
      </ElFormItem>

      <ElFormItem class="mb-2 mt-6">
        <ElButton
          :loading="authStore.loginLoading"
          class="orbital-submit-btn w-full"
          native-type="submit"
          type="primary"
        >
          {{ authStore.loginLoading ? '正在验证身份...' : '登录星枢' }}
        </ElButton>
      </ElFormItem>
    </ElForm>

    <!-- 底部安全说明 -->
    <div class="mt-5 flex items-center justify-center gap-2 border-t border-slate-700/40 pt-4 text-[11px] text-slate-500">
      <span>独立会话隔离</span>
      <span>·</span>
      <span>角色权限自适应</span>
      <span>·</span>
      <span>防 CSRF 保护</span>
    </div>
  </section>
</template>

<style scoped>
.orbital-card {
  background: rgb(15 23 42 / 72%);
  border: 1px solid rgb(148 163 184 / 16%);
  box-shadow:
    0 24px 64px -12px rgb(2 6 23 / 75%),
    inset 0 1px 0 0 rgb(255 255 255 / 6%);
}

.orbital-form :deep(.el-form-item__label) {
  padding-bottom: 6px;
  font-size: 12px;
  font-weight: 500;
  color: #cbd5e1;
}

.orbital-form :deep(.el-input__wrapper) {
  background-color: rgb(15 23 42 / 85%);
  border: 1px solid rgb(148 163 184 / 20%);
  border-radius: 10px;
  box-shadow: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.orbital-form :deep(.el-input__wrapper:hover) {
  border-color: rgb(56 189 248 / 45%);
}

.orbital-form :deep(.el-input__wrapper.is-focus) {
  border-color: #38bdf8;
  box-shadow: 0 0 0 3px rgb(56 189 248 / 15%);
}

.orbital-form :deep(.el-input__inner) {
  color: #f1f5f9;
}

.orbital-form :deep(.el-input__inner::placeholder) {
  color: #64748b;
}

.orbital-submit-btn {
  height: 42px;
  font-weight: 600;
  letter-spacing: 0.04em;
  background: linear-gradient(135deg, #0ea5e9 0%, #3b82f6 100%);
  border: none;
  border-radius: 10px;
  box-shadow: 0 8px 24px -6px rgb(14 165 233 / 45%);
}

.orbital-submit-btn:hover {
  background: linear-gradient(135deg, #38bdf8 0%, #60a5fa 100%);
}
</style>
