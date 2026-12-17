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
      <div class="orbital-logo-box mb-3 flex h-12 w-12 items-center justify-center rounded-xl">
        <img :src="APP_LOGO" alt="星枢" class="h-7 w-7 object-contain" />
      </div>
      <h1 class="text-2xl font-semibold tracking-wide text-foreground">星枢</h1>
      <p class="mt-1 text-xs text-muted-foreground">全平台聚合供给与号池管理中台</p>

      <div class="orbital-role-pill mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px]">
        <span class="orbital-role-dot h-1.5 w-1.5 rounded-full"></span>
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
    <div class="mt-5 flex items-center justify-center gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground">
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
  background: var(--sp-surface);
  border: 1px solid var(--sp-border-strong);
  box-shadow: var(--sp-pop-shadow);
}

.orbital-logo-box {
  background: var(--sp-surface-2);
  border: 1px solid var(--sp-border-strong);
  box-shadow: var(--sp-edge);
}

.orbital-role-pill {
  color: var(--sp-accent);
  background: color-mix(in srgb, var(--sp-accent) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--sp-accent) 26%, transparent);
}

.orbital-role-dot {
  background-color: var(--sp-accent);
}

.orbital-form :deep(.el-form-item__label) {
  padding-bottom: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--sp-t2);
}

.orbital-submit-btn {
  height: 40px;
  font-weight: 600;
  letter-spacing: 0.03em;
}
</style>
