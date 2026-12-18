<script setup lang="ts">
import HttpError from './not-found.vue';
</script>

<template>
  <HttpError :code="500" title="服务器内部错误" detail="服务器暂时无法处理请求，请稍后再试。">
    <path d="M6 10H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14H4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2h-2M6 6h.01M6 18h.01" />
    <path d="m13 6-4 6h6l-4 6" />
  </HttpError>
</template>
