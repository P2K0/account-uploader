<script setup lang="ts">
defineProps<{ title?: string; meta?: string; flush?: boolean }>();
</script>

<template>
  <section class="sp-panel" :class="{ 'sp-panel--flush': flush }">
    <div v-if="title || meta || $slots.tools" class="sp-panel__head">
      <div class="sp-panel__head-main">
        <h2 v-if="title" class="sp-panel__title">{{ title }}</h2>
        <span v-if="meta" class="sp-panel__meta">{{ meta }}</span>
      </div>
      <div class="sp-panel__tools"><slot name="tools" /></div>
    </div>
    <div class="sp-panel__body"><slot /></div>
    <footer v-if="$slots.footer" class="sp-panel__foot"><slot name="footer" /></footer>
  </section>
</template>
