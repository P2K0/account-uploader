<script setup lang="ts">
import HttpError from './not-found.vue';
</script>

<template>
  <HttpError :code="403" title="无权访问" detail="当前账号没有访问此页面的权限。">
    <rect width="18" height="11" x="3" y="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </HttpError>
</template>
