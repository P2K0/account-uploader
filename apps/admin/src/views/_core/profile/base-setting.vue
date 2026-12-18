<script setup lang="ts">
import { ElButton, ElForm, ElFormItem, ElInput } from 'element-plus';

import { formatStatusMessage } from '#/api/uploader';
import { DEFAULT_AVATAR } from '#/preferences';

defineProps<{
  username: string;
  readonly: boolean;
  saving: boolean;
  disabled: boolean;
  fallback: boolean;
}>();
defineEmits<{ save: [] }>();
const draft = defineModel<{ avatar: string; introduction: string; realName: string }>({ required: true });
</script>

<template>
  <ElForm label-position="top" :disabled="saving" @submit.prevent="$emit('save')">
    <ElFormItem label="姓名 / 昵称">
      <ElInput
        :model-value="readonly ? formatStatusMessage(draft.realName) : draft.realName"
        :readonly="readonly"
        placeholder="请输入姓名或昵称"
        @update:model-value="draft = { ...draft, realName: $event }"
      />
    </ElFormItem>
    <ElFormItem label="用户名">
      <ElInput :model-value="username" disabled />
    </ElFormItem>
    <ElFormItem class="full" label="头像地址">
      <ElInput
        class="avatar"
        :model-value="readonly && fallback ? DEFAULT_AVATAR : draft.avatar"
        :readonly="readonly"
        :placeholder="DEFAULT_AVATAR"
        aria-describedby="avatar-hint"
        @update:model-value="draft = { ...draft, avatar: $event }"
      />
      <span id="avatar-hint" class="sp-text-muted" aria-live="polite">
        {{ fallback ? '无法使用此图片，已显示默认头像。' : readonly ? '仅使用本地头像。' : '输入本地图片路径后，左侧实时预览。留空使用默认头像。' }}
      </span>
    </ElFormItem>
    <ElFormItem class="full" label="个人简介">
      <ElInput
        type="textarea"
        :rows="4"
        :model-value="draft.introduction"
        :readonly="readonly"
        :placeholder="readonly ? '暂无简介数据' : '简单介绍一下自己'"
        @update:model-value="draft = { ...draft, introduction: $event }"
      />
    </ElFormItem>
    <ElButton native-type="submit" type="primary" :disabled="readonly || disabled" :loading="saving">
      保存资料
    </ElButton>
  </ElForm>
</template>

<style scoped>
.el-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 16px;
}
.full {
  grid-column: 1 / -1;
}
.full :deep(textarea) {
  min-height: 100px;
  padding-block: 10px;
}
.avatar :deep(input) {
  font: 12px var(--sp-font-mono);
}
#avatar-hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
}
@media (max-width: 600px) {
  .el-form {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
