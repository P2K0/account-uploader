<script lang="ts" setup>
import { RouterView } from 'vue-router';
</script>

<template>
  <div class="orbital-auth-root relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4 py-8">
    <!-- 背景星轨与深空光晕装饰 -->
    <div class="orbital-glow orbital-glow-1" aria-hidden="true"></div>
    <div class="orbital-glow orbital-glow-2" aria-hidden="true"></div>
    <div class="orbital-grid" aria-hidden="true"></div>

    <main class="relative z-10 w-full max-w-[420px]">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.orbital-auth-root {
  background-color: var(--sp-bg);
  color: var(--sp-t1);
}

.orbital-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to right, var(--sp-border-subtle) 1px, transparent 1px),
    linear-gradient(to bottom, var(--sp-border-subtle) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse at center, black 30%, transparent 78%);
}

.orbital-glow {
  position: absolute;
  border-radius: 9999px;
  filter: blur(96px);
  pointer-events: none;
}

.orbital-glow-1 {
  top: -120px;
  left: 50%;
  width: 520px;
  height: 340px;
  background: color-mix(in srgb, var(--sp-accent) 12%, transparent);
  transform: translateX(-50%);
}

.orbital-glow-2 {
  right: -80px;
  bottom: -100px;
  width: 360px;
  height: 360px;
  background: color-mix(in srgb, var(--sp-indigo) 10%, transparent);
}
</style>
