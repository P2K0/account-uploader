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
  background: radial-gradient(circle at 50% 0%, #111c38 0%, #070b16 55%, #04060d 100%);
  color: #e6edf7;
}

.orbital-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to right, rgb(148 163 184 / 5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(148 163 184 / 5%) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse at center, black 35%, transparent 80%);
}

.orbital-glow {
  position: absolute;
  border-radius: 9999px;
  filter: blur(90px);
  pointer-events: none;
}

.orbital-glow-1 {
  top: -120px;
  left: 50%;
  width: 540px;
  height: 360px;
  background: rgb(56 189 248 / 18%);
  transform: translateX(-50%);
}

.orbital-glow-2 {
  right: -80px;
  bottom: -100px;
  width: 380px;
  height: 380px;
  background: rgb(99 102 241 / 16%);
}
</style>
