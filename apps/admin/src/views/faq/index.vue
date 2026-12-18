<script lang="ts" setup>
import {
  computed,
  h,
  nextTick,
  onActivated,
  onDeactivated,
  ref,
  watch,
} from 'vue';
import { RouterLink, useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';
import { ChevronDown, ChevronRight, Search, X } from '@vben/icons';

import { useResizeObserver } from '@vueuse/core';
import {
  ElButton,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElInput,
  ElTable,
  ElTableColumn,
} from 'element-plus';

import { formatSafeText } from '#/api/request';
import { formatAccountStatus, formatStatusMessage } from '#/api/uploader';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpStatusTabs from '#/components/starpivot/SpStatusTabs.vue';

import {
  INELIGIBLE_REASONS,
  ONBOARDING_STEPS,
  PROXY_SCORE_RULES,
  QUICK_SEARCH_TAGS,
  TROUBLESHOOTING_GUIDES,
} from './data';

defineOptions({ name: 'UploaderFaq' });

const tabs = [
  { key: 'search', label: '报错排查' },
  { key: 'onboarding', label: '上号指引' },
  { key: 'reference', label: '原因代码与代理规范' },
];
const destinations = [
  { name: 'UploaderProxies', label: '去代理管理' },
  { name: 'UploaderWorkbench', label: '去交付页' },
  { name: 'UploaderWorkbench', label: '去交付页' },
  { name: 'UploaderAccounts', label: '去账号池' },
];

function displayText(text: string) {
  return text
    .replaceAll('自助上号', '交付')
    .replaceAll('账号管理', '账号池')
    .replaceAll('报错排查指南', '报错排查')
    .replaceAll(/认证异常|needs_auth/gi, formatAccountStatus('needs_auth'))
    .replaceAll(/\bbanned\b/gi, formatAccountStatus('banned'));
}

// 原文也加入索引，保留旧名称的部分匹配。渲染只使用转换后的副本。
const guides = TROUBLESHOOTING_GUIDES.map((source) => {
  const guide = {
    category: displayText(source.category),
    title: displayText(source.title),
    summary: displayText(source.summary),
    symptoms: source.symptoms.map((text) =>
      displayText(formatStatusMessage(text)),
    ),
    reason: displayText(source.reason),
    solutions: source.solutions.map(displayText),
    tip: displayText(formatSafeText(source.tip)),
    keywords: source.keywords.map(displayText),
  };
  const index = (item: typeof source) =>
    [
      item.category,
      item.title,
      item.summary,
      item.reason,
      item.tip ?? '',
      ...item.symptoms,
      ...item.keywords,
      ...item.solutions,
    ]
      .join(' ')
      .toLowerCase();
  return { ...guide, original: index(source), searchable: index(guide) };
});
const categories = ['全部', ...new Set(guides.map((guide) => guide.category))];
const priority = ['invalid_grant', '代理', '封禁'];
const tags = [
  ...priority.filter((tag) => QUICK_SEARCH_TAGS.includes(tag)),
  ...QUICK_SEARCH_TAGS.filter((tag) => !priority.includes(tag)),
].map(displayText);
const words = [
  ...new Set([...tags, ...guides.flatMap((guide) => guide.keywords)]),
];

const reasons = INELIGIBLE_REASONS.map(({ code, meaning, action }) => ({
  code: formatStatusMessage(code),
  meaning: displayText(formatStatusMessage(meaning)),
  action: displayText(formatStatusMessage(action)),
}));
const scores = PROXY_SCORE_RULES.map((rule) => ({
  ...rule,
  detail: formatStatusMessage(rule.detail),
}));
function scoreSummary() {
  return [
    '合计满分',
    String(scores.reduce((sum, rule) => sum + rule.maxScore, 0)),
    '',
  ];
}

const activeTab = ref('search');
const input = ref<InstanceType<typeof ElInput>>();
const query = ref('');
const category = ref('全部');
const raw = computed(() => query.value.trim().toLowerCase());
const keyword = computed(() => displayText(raw.value));
const matches = computed(() =>
  guides.filter(
    (guide) =>
      guide.searchable.includes(keyword.value) ||
      guide.original.includes(raw.value),
  ),
);
function inCategory(key: string) {
  return key === '全部'
    ? matches.value
    : matches.value.filter((guide) => guide.category === key);
}
const counts = computed(() =>
  categories.map((key) => ({ key, label: key, count: inCategory(key).length })),
);
const results = computed(() => inCategory(category.value));

const route = useRoute();
const updatedAt = ref(new Date());
const active = ref(true);
const page = ref<HTMLElement>();
const panelWidth = ref(0);
const capacity = computed(() => {
  // 去掉面板边框和筛选行两侧的留白。
  const width = panelWidth.value - 30;
  if (width >= 1490) return tags.length;
  return width >= 1100 ? 5 : 3;
});
useResizeObserver(
  () => (active.value ? page.value : null),
  ([entry]) => {
    const width = entry?.contentRect.width;
    if (width) panelWidth.value = width;
  },
);

// 同一个关键词再次从其他页跳入，也应恢复到首条命中。
const routeVersion = ref(0);
function syncRoute() {
  if (!active.value || route.name !== 'UploaderFaq') return;
  const q = route.query.q;
  const value = Array.isArray(q)
    ? q.find((item) => typeof item === 'string')
    : q;
  activeTab.value = 'search';
  category.value = '全部';
  query.value = value?.trim() ?? '';
  routeVersion.value++;
  updatedAt.value = new Date();
}
watch(() => route.query.q, syncRoute, { immediate: true });
onActivated(() => {
  active.value = true;
  syncRoute();
});
onDeactivated(() => {
  active.value = false;
});

function selectWord(word: string, reset = false) {
  if (reset) category.value = '全部';
  query.value = !reset && keyword.value === word.toLowerCase() ? '' : word;
  void nextTick(() => input.value?.focus());
}

const Highlight = ({ text }: { text: string }) => {
  const needle = keyword.value;
  if (!needle) return text;
  const lower = text.toLowerCase();
  const parts = [];
  let start = 0;
  for (
    let pos = lower.indexOf(needle);
    pos !== -1;
    pos = lower.indexOf(needle, start)
  ) {
    parts.push(
      text.slice(start, pos),
      h('mark', text.slice(pos, pos + needle.length)),
    );
    start = pos + needle.length;
  }
  return [...parts, text.slice(start)];
};

const suggestions = computed(() => {
  // 用相邻字符对的重合度排序，相同分数按常用词和原文顺序推荐。
  function score(word: string) {
    const value = word.toLowerCase();
    if (value === keyword.value) return 2;
    let hits = 0;
    for (let i = 1; i < value.length; i++) {
      if (keyword.value.includes(value.slice(i - 1, i + 1))) hits++;
    }
    return hits / (value.length + keyword.value.length);
  }
  const ranked = words
    .map((word) => ({ word, weight: score(word) }))
    .sort((a, b) => b.weight - a.weight);
  const count = (ranked[2]?.weight ?? 0) < (ranked[1]?.weight ?? 0) / 2 ? 2 : 3;
  return ranked.slice(0, count);
});
</script>

<template>
  <Page>
    <div ref="page" class="sp-workbench-page pg-faq">
      <SpPageHead
        title="常见问题"
        description="按报错原文查找原因和处理步骤，或查看上号流程与代理要求。"
        :updated-at="updatedAt"
      >
        <template #actions>
          <RouterLink class="pg-link" :to="{ name: 'UploaderWorkbench' }">去交付 →</RouterLink>
        </template>
      </SpPageHead>
      <div class="sp-tabs" role="group" aria-label="常见问题">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="sp-tab"
          :class="{ 'is-active': activeTab === tab.key }"
          :aria-pressed="activeTab === tab.key"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>
      <SpPanel v-show="activeTab === 'search'" flush aria-label="报错排查">
        <div class="pg-search">
          <ElInput
            ref="input"
            v-model="query"
            aria-label="搜索报错"
            autocomplete="off"
            :spellcheck="false"
            placeholder="粘贴报错原文，或输入关键字，如 invalid_grant、代理、封禁"
            @keydown.esc="selectWord('')"
          >
            <template #prefix><Search :size="16" /></template>
            <template #suffix>
              <button
                v-if="query"
                type="button"
                aria-label="清空搜索"
                @click="selectWord('')"
              >
                <X :size="14" />
              </button>
            </template>
          </ElInput>
        </div>
        <div class="pg-filters">
          <SpStatusTabs
            v-model="category"
            class="pg-categories"
            aria-label="排查分类"
            :items="counts"
          />
          <div class="sp-keywords flex items-center">
            常用：
            <button
              v-for="tag in tags.slice(0, capacity)"
              :key="tag"
              type="button"
              class="sp-chip sp-keyword"
              :aria-pressed="keyword === tag.toLowerCase()"
              @click="selectWord(tag)"
            >
              {{ tag }}
            </button>
            <ElDropdown
              v-if="capacity < tags.length && active && activeTab === 'search'"
              placement="bottom-end"
              trigger="click"
              @command="(tag: string) => selectWord(tag)"
            >
              <button class="pg-link pg-more" type="button">
                更多<ChevronDown :size="14" />
              </button>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem
                    v-for="tag in tags.slice(capacity)"
                    :key="tag"
                    :command="tag"
                  >
                    {{ tag }}
                  </ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </div>
        </div>

        <!-- 仅在筛选条件或路由变化时重建原生折叠组，切换页签保留多条展开。 -->
        <div v-if="results.length" :key="`${routeVersion}:${category}:${raw}`">
          <details
            v-for="(guide, index) in results"
            :key="guide.title"
            class="sp-disclosure--row"
            :open="!!keyword && index === 0"
          >
            <summary>
              <ChevronRight class="sp-ic" :size="16" />
              <span class="sp-disclosure__title"><Highlight :text="guide.title" /></span>
              <span class="sp-tag sp-tag--neutral sp-tag--nodot justify-self-start">
                <span><Highlight :text="guide.category" /></span>
              </span>
              <span class="sp-disclosure__summary"><Highlight :text="guide.summary" /></span>
            </summary>
            <div class="sp-answer">
              <dl>
                <dt>常见报错和现象</dt>
                <dd>
                  <ul>
                    <li v-for="text in guide.symptoms" :key="text">
                      <Highlight :text="text" />
                    </li>
                  </ul>
                </dd>
                <dt>原因说明</dt>
                <dd><Highlight :text="guide.reason" /></dd>
                <dt>处理步骤</dt>
                <dd>
                  <ol>
                    <li v-for="text in guide.solutions" :key="text">
                      <Highlight :text="text" />
                    </li>
                  </ol>
                </dd>
                <template v-if="guide.tip">
                  <dt>补充提示</dt>
                  <dd><Highlight :text="guide.tip" /></dd>
                </template>
                <dt>相关关键字</dt>
                <dd class="sp-answer__terms">
                  <button
                    v-for="word in guide.keywords"
                    :key="word"
                    type="button"
                    class="sp-chip sp-keyword"
                    :aria-pressed="keyword === word.toLowerCase()"
                    @click="selectWord(word)"
                  >
                    <span><Highlight :text="word" /></span>
                  </button>
                </dd>
              </dl>
            </div>
          </details>
        </div>
        <SpState
          v-else
          class="pg-empty"
          mode="empty"
          title="没有找到匹配的排查建议"
        >
          <template #icon>
            <span class="sp-empty__icon"><Search /></span>
          </template>
          <div class="sp-empty__actions flex-wrap items-center justify-center">
            试试搜索
            <button
              v-for="{ word } in suggestions"
              :key="word"
              type="button"
              class="sp-chip sp-keyword"
              @click="selectWord(word, true)"
            >
              {{ word }}
            </button>
          </div>
          <div class="sp-empty__desc">
            还是解决不了？把脱敏后的报错原文发给管理员
          </div>
          <ElButton size="small" @click="selectWord('', true)">
            清除筛选
          </ElButton>
        </SpState>
      </SpPanel>

      <SpPanel v-show="activeTab === 'onboarding'" flush aria-label="上号指引">
        <ol class="sp-guide">
          <li
            v-for="(step, index) in ONBOARDING_STEPS"
            :key="step.step"
            class="sp-guide__step"
          >
            <span class="sp-step__index">{{ step.step }}</span>
            <div>
              <div class="flex flex-wrap items-center justify-between">
                <h2>{{ displayText(step.title) }}</h2>
                <RouterLink
                  v-if="destinations[index]"
                  class="pg-link"
                  :to="{ name: destinations[index].name }"
                >
                  {{ destinations[index].label }} →
                </RouterLink>
              </div>
              <p>{{ displayText(step.summary) }}</p>
              <ul>
                <li v-for="tip in step.tips" :key="tip">
                  {{ displayText(formatSafeText(tip)) }}
                </li>
              </ul>
            </div>
          </li>
        </ol>
      </SpPanel>

      <div v-if="activeTab === 'reference'" class="sp-stack-v">
        <SpPanel title="不可上号原因" flush>
          <ElTable :data="reasons" aria-label="不可上号原因">
            <ElTableColumn
              label="原因代码"
              width="210"
              prop="code"
              show-overflow-tooltip
              class-name="pg-code"
            />
            <ElTableColumn
              label="含义"
              :width="Math.max(260, Math.round((panelWidth - 2) * 0.29))"
              prop="meaning"
              show-overflow-tooltip
            />
            <ElTableColumn
              label="处理建议"
              min-width="460"
              prop="action"
              show-overflow-tooltip
            />
          </ElTable>
        </SpPanel>
        <SpPanel title="代理评分规则" flush>
          <ElTable
            :data="scores"
            aria-label="代理评分规则"
            show-summary
            :summary-method="scoreSummary"
          >
            <ElTableColumn
              label="评分维度"
              width="160"
              prop="dimension"
              show-overflow-tooltip
            />
            <ElTableColumn
              label="满分"
              width="100"
              prop="maxScore"
              align="right"
            />
            <ElTableColumn
              label="说明"
              min-width="320"
              prop="detail"
              show-overflow-tooltip
            />
          </ElTable>
        </SpPanel>
      </div>
    </div>
  </Page>
</template>

<style scoped>
.pg-faq {
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
}
.pg-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  color: var(--sp-accent);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.pg-link:hover {
  color: var(--sp-accent-hover);
  text-decoration: underline;
}
.pg-more {
  color: var(--sp-fg-2);
}
.pg-search {
  padding: 14px 14px 2px;
}
.pg-search .el-input {
  --el-input-height: 40px;
  font-size: 14px;
}
.pg-search button {
  padding: 4px;
  color: var(--sp-muted);
}
.pg-search button:focus-visible,
.pg-link:focus-visible,
summary:focus-visible {
  outline: var(--sp-focus-outline);
  outline-offset: -2px;
}
.pg-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  padding: 0 14px;
  border-bottom: 1px solid var(--sp-line);
}
.pg-categories {
  flex-wrap: wrap;
  gap: 14px;
  padding: 0;
  border: 0;
}
.pg-categories :deep(button) {
  gap: 5px;
  padding: 0;
  font-size: 12px;
}
.pg-empty {
  min-height: 300px;
}
.pg-empty :deep(.el-empty__bottom) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin-top: 0;
}
.pg-empty :deep(.sp-empty__icon svg) {
  width: 20px;
  height: 20px;
  fill: none;
}
summary {
  align-items: center;
  cursor: pointer;
}
summary:hover {
  background: var(--sp-hover);
}
summary .sp-ic,
.sp-disclosure__summary {
  color: var(--sp-muted);
}
.sp-disclosure__summary {
  font-size: 12px;
}
details[open] .sp-ic {
  transform: rotate(90deg);
}
.sp-answer {
  border-top: 1px solid var(--sp-line);
}
.sp-step__index {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 1px solid var(--sp-line-strong);
  border-radius: var(--sp-r-round);
  font: 600 12px var(--sp-font-num);
}
.pg-faq :deep(td.pg-code) {
  font-family: var(--sp-font-mono);
}
.pg-faq :deep(.el-table) {
  border-radius: 0 0 var(--sp-r-panel) var(--sp-r-panel);
}
.pg-faq :deep(th.el-table__cell) {
  height: 35px;
}
.pg-faq :deep(.el-table__footer td) {
  background: var(--sp-surface-2);
  font-weight: 600;
}
@container (max-width: 935px) {
  .sp-keywords {
    flex-wrap: wrap;
    padding: 4px 0 10px;
  }
  .sp-disclosure--row > summary {
    grid-template-columns: 16px 1fr auto;
  }
  .sp-disclosure__summary {
    grid-column: 2 / -1;
  }
}
</style>
