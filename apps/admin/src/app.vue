<script lang="ts" setup>
import { useElementPlusDesignTokens } from '@vben/hooks';

import { ElConfigProvider } from 'element-plus';

import { elementLocale } from '#/locales';

defineOptions({ name: 'App' });

useElementPlusDesignTokens();
</script>

<template>
  <!-- 显式锚定 Element Plus 动态 z-index 起点，使弹窗/抽屉高于顶栏(200)与顶栏浮层(800)，且内部 Select/Popover 自动递增在弹窗之上 -->
  <ElConfigProvider :locale="elementLocale" :z-index="2000">
    <RouterView />
  </ElConfigProvider>
</template>
