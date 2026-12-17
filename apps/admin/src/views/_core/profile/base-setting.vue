<script setup lang="ts">
import type { VbenFormSchema } from '#/adapter/form';

import { computed, onMounted, ref } from 'vue';

import { ProfileBaseSetting } from '@vben/common-ui';
import { useUserStore } from '@vben/stores';

import { ElMessage } from 'element-plus';

import { getUserInfoApi, updateProfileApi } from '#/api';
import { normalizeAvatarUrl } from '#/preferences';

const profileBaseSettingRef = ref();
const userStore = useUserStore();

const formSchema = computed((): VbenFormSchema[] => {
  return [
    {
      component: 'Input',
      fieldName: 'realName',
      label: '姓名 / 昵称',
    },
    {
      component: 'Input',
      componentProps: {
        disabled: true,
      },
      fieldName: 'username',
      label: '用户名',
    },
    {
      component: 'Input',
      componentProps: {
        placeholder: '默认本地头像 /avatar.png',
      },
      fieldName: 'avatar',
      label: '头像地址',
    },
    {
      component: 'Textarea',
      fieldName: 'introduction',
      label: '个人简介',
    },
  ];
});

async function handleSubmit(values: Record<string, any>) {
  const safeAvatar = normalizeAvatarUrl(values.avatar);
  const updated = await updateProfileApi({
    avatar: safeAvatar,
    introduction: values.introduction,
    realName: values.realName,
  });
  userStore.setUserInfo({
    ...updated,
    avatar: normalizeAvatarUrl(updated.avatar),
  });
  ElMessage.success('个人资料已保存');
}

onMounted(async () => {
  const data = await getUserInfoApi();
  profileBaseSettingRef.value?.getFormApi()?.setValues({
    ...data,
    avatar: normalizeAvatarUrl(data.avatar),
  });
});
</script>
<template>
  <ProfileBaseSetting
    ref="profileBaseSettingRef"
    :form-schema="formSchema"
    @submit="handleSubmit"
  />
</template>
