<script setup lang="ts">
import type { NavGroup } from './types';

import { ref, watch } from 'vue';
import { RouterLink } from 'vue-router';

import { ChevronDown, ChevronsLeft, ChevronsRight, IconifyIcon } from '@vben/icons';

import { ElTooltip } from 'element-plus';

import { APP_LOGO } from '#/preferences';

const props = defineProps<{
  groups: NavGroup[];
  activePath: string;
  badge?: null | number;
  collapsed?: boolean;
}>();
defineEmits<{ navigate: [path: string]; collapse: [] }>();

const expanded = ref('');
watch(
  () => props.activePath,
  (path) => {
    expanded.value = path.startsWith('/supplyhub/') ? '/supplyhub' : '';
  },
  { immediate: true },
);
</script>
<template>
  <nav class="sp-side" aria-label="主导航">
    <div class="sp-side__brand">
      <slot name="brand">
        <img class="sp-side__logo" :src="APP_LOGO" alt="" />
        <div v-if="!collapsed">
          <div class="sp-side__name">星枢</div>
          <div class="sp-side__sub">号池运营台</div>
        </div>
      </slot>
      <ElTooltip :content="collapsed ? '展开侧栏' : '折叠侧栏'">
        <button
          type="button"
          class="sp-collapse"
          :aria-label="collapsed ? '展开侧栏' : '折叠侧栏'"
          @click="$emit('collapse')"
        >
          <ChevronsRight v-if="collapsed" :size="16" />
          <ChevronsLeft v-else :size="16" />
        </button>
      </ElTooltip>
    </div>
    <div class="sp-side__scroll">
      <section v-for="group in groups" :key="group.title">
        <h2 v-if="!collapsed" class="sp-nav-group">{{ group.title }}</h2>
        <template v-for="item in group.items" :key="item.path">
          <button
            v-if="item.children?.length"
            class="sp-nav-item"
            :class="{
              'is-open': expanded === item.path,
              'has-active-child': activePath.startsWith(`${item.path}/`),
            }"
            type="button"
            :aria-expanded="expanded === item.path"
            @click="expanded = expanded === item.path ? '' : item.path"
          >
            <IconifyIcon
              v-if="typeof item.icon === 'string'"
              :icon="item.icon"
              class="sp-ic"
              aria-hidden="true"
            />
            <span class="sp-nav-item__label">{{ item.name }}</span>
            <ChevronDown class="sp-nav-item__caret" />
          </button>
          <RouterLink
            v-else
            :to="item.path"
            class="sp-nav-item"
            active-class="is-active"
            @click="$emit('navigate', item.path)"
          >
            <IconifyIcon
              v-if="typeof item.icon === 'string'"
              :icon="item.icon"
              class="sp-ic"
              aria-hidden="true"
            />
            <span class="sp-nav-item__label">{{ item.name }}</span>
            <span
              v-if="item.path === '/accounts' && badge && badge > 0"
              class="sp-badge"
              :aria-label="`${badge} 个账号需要处理`"
            >
              {{ badge }}
            </span>
          </RouterLink>
          <div v-if="item.children?.length && expanded === item.path" class="sp-nav-sub is-open">
            <RouterLink
              v-for="sub in item.children"
              :key="sub.path"
              :to="sub.path"
              active-class="is-active"
              class="sp-nav-item sp-nav-item--sub"
              @click="$emit('navigate', sub.path)"
            >
              <IconifyIcon
                v-if="typeof sub.icon === 'string'"
                :icon="sub.icon"
                class="sp-ic"
                aria-hidden="true"
              />
              <span class="sp-nav-item__label">{{ sub.name }}</span>
            </RouterLink>
          </div>
        </template>
      </section>
    </div>
    <div v-if="!collapsed" class="sp-side__foot">
      <slot name="foot">sub-club 上游 · Antigravity</slot>
    </div>
  </nav>
</template>
