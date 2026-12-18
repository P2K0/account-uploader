<script setup lang="ts">
import { RouterView } from 'vue-router';

import { MoonStar, Sun } from '@vben/icons';
import { updatePreferences, usePreferences } from '@vben/preferences';

import { ElButton } from 'element-plus';

const { isDark } = usePreferences();
const year = new Date().getFullYear();
</script>

<template>
  <main class="auth-page">
    <svg class="grid-lines" aria-hidden="true" width="100%" height="100%">
      <pattern id="ticks" width="48" height="48" patternUnits="userSpaceOnUse" x="24" y="24">
        <path d="M24 0V48M0 24H48" stroke="currentColor" opacity=".17" />
        <path d="M24 21V27M21 24H27" stroke="currentColor" opacity=".5" />
      </pattern>
      <rect width="100%" height="100%" fill="url(#ticks)" />
    </svg>
    <ElButton
      class="theme"
      :aria-label="isDark ? '切换为浅色' : '切换为深色'"
      @click="updatePreferences({ theme: { mode: isDark ? 'light' : 'dark' } })"
    >
      <component :is="isDark ? Sun : MoonStar" :size="16" />
    </ElButton>
    <div class="auth-content"><RouterView /></div>
    <footer>© {{ year }} 星枢</footer>
  </main>
</template>

<style scoped>
.auth-page {
  position: relative;
  display: grid;
  min-height: 100dvh;
  padding: 64px 16px;
  place-items: center;
  grid-template-columns: minmax(0, 1fr);
  color: var(--sp-fg);
  background: var(--sp-bg);
  font: 13px/1.5 var(--sp-font);
}
.grid-lines {
  position: absolute;
  inset: 0;
  pointer-events: none;
  color: var(--sp-line-strong);
}
.theme {
  position: absolute;
  top: 20px;
  right: 24px;
  width: 32px;
  padding: 0;
}
.auth-content {
  position: relative;
  width: min(408px, 100%);
}
footer {
  position: absolute;
  bottom: 20px;
  font-size: 12px;
  color: var(--sp-muted);
}
</style>
