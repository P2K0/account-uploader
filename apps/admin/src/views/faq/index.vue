<script lang="ts" setup>
import { computed, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  ElAlert,
  ElCard,
  ElInput,
  ElRadioButton,
  ElRadioGroup,
  ElTable,
  ElTableColumn,
  ElTabPane,
  ElTabs,
  ElTag,
} from 'element-plus';

import {
  INELIGIBLE_REASONS,
  ONBOARDING_STEPS,
  PROXY_SCORE_RULES,
  QUICK_SEARCH_TAGS,
  TROUBLESHOOTING_GUIDES,
} from './data';

defineOptions({ name: 'UploaderFaq' });

const activeTab = ref('troubleshoot');
const troubleshootKeyword = ref('');
const selectedCategory = ref('全部');

const categories = computed(() => [
  '全部',
  ...Array.from(new Set(TROUBLESHOOTING_GUIDES.map((item) => item.category))),
]);

const filteredGuides = computed(() => {
  const kw = troubleshootKeyword.value.trim().toLowerCase();
  return TROUBLESHOOTING_GUIDES.filter((item) => {
    if (selectedCategory.value !== '全部' && item.category !== selectedCategory.value) {
      return false;
    }
    if (!kw) return true;
    const haystack = [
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
    return haystack.includes(kw);
  });
});

// 点击快捷标签或卡片关键字时快速填充/取消过滤关键字
function toggleKeyword(tag: string) {
  troubleshootKeyword.value = troubleshootKeyword.value.trim() === tag ? '' : tag;
}
</script>

<template>
  <Page
    description="围绕星枢自助上号流程，整理代理配置、OAuth 授权、凭据导入、账号资质与风控及常见报错排查方案。"
    title="常见问题与排查指南 (FAQ)"
  >
    <ElTabs v-model="activeTab">
      <ElTabPane label="报错排查指南" name="troubleshoot">
        <ElCard class="mb-4" shadow="never">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <ElInput
                v-model="troubleshootKeyword"
                clearable
                placeholder="输入报错原文或关键字，如：代理、redirect_uri、banned、invalid_grant"
                style="width: 400px; max-width: 100%"
              />
              <ElRadioGroup v-model="selectedCategory">
                <ElRadioButton v-for="cat in categories" :key="cat" :value="cat">
                  {{ cat }}
                </ElRadioButton>
              </ElRadioGroup>
            </div>
            <span class="text-sm text-[var(--el-text-color-secondary)]">
              共匹配 {{ filteredGuides.length }} 条排查建议
            </span>
          </div>

          <div class="mt-4 flex flex-wrap items-center gap-2">
            <span class="text-sm text-[var(--el-text-color-secondary)]">常用关键字：</span>
            <ElTag
              v-for="tag in QUICK_SEARCH_TAGS"
              :key="tag"
              :effect="troubleshootKeyword.trim() === tag ? 'dark' : 'plain'"
              class="cursor-pointer select-none"
              @click="toggleKeyword(tag)"
            >
              {{ tag }}
            </ElTag>
          </div>
        </ElCard>

        <div v-if="filteredGuides.length" class="space-y-4">
          <ElCard v-for="guide in filteredGuides" :key="guide.title" shadow="never">
            <template #header>
              <div class="flex items-center justify-between gap-3">
                <span class="text-base font-medium">{{ guide.title }}</span>
                <ElTag type="info">{{ guide.category }}</ElTag>
              </div>
            </template>

            <div class="space-y-3 text-sm leading-relaxed">
              <div class="font-medium text-[var(--el-color-primary)]">
                {{ guide.summary }}
              </div>

              <div>
                <div class="mb-1 font-medium">常见报错 / 现象</div>
                <ul class="list-disc space-y-1 pl-5 text-[var(--el-text-color-regular)]">
                  <li v-for="symptom in guide.symptoms" :key="symptom">{{ symptom }}</li>
                </ul>
              </div>

              <div class="text-[var(--el-text-color-regular)]">
                <span class="font-medium text-[var(--el-text-color-primary)]">原因说明：</span>
                {{ guide.reason }}
              </div>

              <div>
                <div class="mb-1 font-medium">处理步骤</div>
                <ol class="list-decimal space-y-1 pl-5">
                  <li v-for="step in guide.solutions" :key="step">{{ step }}</li>
                </ol>
              </div>

              <div v-if="guide.tip" class="text-[var(--el-text-color-secondary)]">
                <span class="font-medium">补充提示：</span>{{ guide.tip }}
              </div>

              <div class="flex flex-wrap gap-2 pt-1">
                <ElTag
                  v-for="kw in guide.keywords"
                  :key="kw"
                  class="cursor-pointer select-none"
                  effect="plain"
                  type="warning"
                  @click="toggleKeyword(kw)"
                >
                  {{ kw }}
                </ElTag>
              </div>
            </div>
          </ElCard>
        </div>

        <ElAlert
          v-else
          :closable="false"
          show-icon
          title="未找到匹配的报错指南，请尝试更换关键字或切换分类。"
          type="info"
        />
      </ElTabPane>

      <ElTabPane label="上号操作指引" name="onboarding">
        <div class="space-y-4">
          <ElCard v-for="item in ONBOARDING_STEPS" :key="item.step" shadow="never">
            <template #header>
              <div class="flex items-center gap-3">
                <ElTag type="primary">步骤 {{ item.step }}</ElTag>
                <span class="text-base font-medium">{{ item.title }}</span>
              </div>
            </template>

            <div class="space-y-2.5 text-sm leading-relaxed">
              <div class="text-[var(--el-text-color-secondary)]">{{ item.summary }}</div>
              <ul class="list-disc space-y-1.5 pl-5">
                <li v-for="tip in item.tips" :key="tip">{{ tip }}</li>
              </ul>
            </div>
          </ElCard>
        </div>
      </ElTabPane>

      <ElTabPane label="原因代码与代理规范" name="reference">
        <div class="space-y-4">
          <ElCard shadow="never">
            <template #header>
              <span class="text-base font-medium">账号无权使用常见英文原因对照表</span>
            </template>
            <ElTable :data="INELIGIBLE_REASONS" border style="width: 100%">
              <ElTableColumn label="英文原因代码" min-width="180" prop="code" show-overflow-tooltip />
              <ElTableColumn label="含义说明" min-width="220" prop="meaning" show-overflow-tooltip />
              <ElTableColumn label="处理建议" min-width="280" prop="action" show-overflow-tooltip />
            </ElTable>
          </ElCard>

          <ElCard shadow="never">
            <template #header>
              <span class="text-base font-medium">代理质量评估维度参考（满分 100）</span>
            </template>
            <ElTable :data="PROXY_SCORE_RULES" border style="width: 100%">
              <ElTableColumn label="评估维度" min-width="120" prop="dimension" />
              <ElTableColumn label="满分" prop="maxScore" width="100" />
              <ElTableColumn label="评分说明" min-width="320" prop="detail" show-overflow-tooltip />
            </ElTable>
          </ElCard>
        </div>
      </ElTabPane>
    </ElTabs>
  </Page>
</template>
