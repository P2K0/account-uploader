<script lang="ts" setup>
import { computed, onActivated, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';

import {
  ElButton,
  ElCard,
  ElCol,
  ElInput,
  ElOption,
  ElPagination,
  ElRow,
  ElSelect,
  ElSpace,
  ElStatistic,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { formatProviderLabel, formatRequestStatus, uploaderApi } from '#/api/uploader';

defineOptions({ name: 'UploaderUsage' });

const route = useRoute();

const loading = ref(false);
const overviewData = ref<Record<string, any>>({});
const requestItems = ref<Array<Record<string, any>>>([]);
const total = ref(0);

const query = reactive({
  limit: 20,
  page: 1,
  provider: '',
  vendor_id: '',
  window: 'today',
});

// 兼容多种后端字段命名，优先读取 metrics 与 costMetrics 真实结构
const kpi = computed(() => {
  const d = overviewData.value || {};
  const metrics = d.metrics || {};
  const costMetrics = d.costMetrics || d.cost_metrics || {};
  const primaryCost =
    Array.isArray(costMetrics.costs) && costMetrics.costs.length > 0 ? costMetrics.costs[0] || {} : {};

  const acc = d.accounts || d.account_summary || {};
  const req = d.requests || d.request_summary || {};
  const tok = d.tokens || d.token_summary || {};
  const cache = d.cache || d.cache_summary || {};
  const billing = d.billing || d.settlement || d.cost || {};

  const readyAccounts = Number(acc.ready ?? metrics.ready_accounts ?? d.ready_accounts ?? 0);
  const totalAccounts = Number(acc.total ?? metrics.total_accounts ?? d.total_accounts ?? 0);

  const successRequests = Number(metrics.succeeded ?? req.success ?? req.succeeded ?? d.success_requests ?? 0);
  const failedRequests = Number(metrics.failed ?? req.failed ?? req.error ?? d.failed_requests ?? 0);
  const totalRequests = Number(
    metrics.logical_requests ?? metrics.attempts ?? req.total ?? d.total_requests ?? successRequests + failedRequests,
  );

  const inputTokens = Number(metrics.input_tokens ?? tok.input ?? tok.prompt_tokens ?? d.input_tokens ?? 0);
  const outputTokens = Number(metrics.output_tokens ?? tok.output ?? tok.completion_tokens ?? d.output_tokens ?? 0);
  const totalTokens = Number(tok.total ?? d.total_tokens ?? inputTokens + outputTokens);

  const cacheRead = Number(metrics.cache_read_tokens ?? cache.read ?? cache.cache_read_tokens ?? d.cache_read_tokens ?? 0);
  const cacheWrite = Number(
    metrics.cache_write_tokens ?? cache.write ?? cache.cache_write_tokens ?? d.cache_write_tokens ?? 0,
  );
  const rawHitRate = cache.hit_rate ?? metrics.cache_hit_rate ?? d.cache_hit_rate;
  const cacheHitRate =
    rawHitRate !== undefined && rawHitRate !== null
      ? Number(rawHitRate)
      : inputTokens + cacheRead > 0
        ? (cacheRead / (inputTokens + cacheRead)) * 100
        : 0;

  const originalAmount = Number(
    primaryCost.estimated ?? primaryCost.original ?? billing.original_amount ?? billing.original_cost ?? d.original_amount ?? 0,
  );
  const settlementAmount = Number(
    primaryCost.vendor ??
      primaryCost.settlement ??
      billing.settlement_amount ??
      billing.settled_cost ??
      d.settlement_amount ??
      primaryCost.estimated ??
      0,
  );
  const pendingSettlement = Number(billing.pending ?? billing.pending_amount ?? costMetrics.pending ?? d.pending_settlement ?? 0);
  const settlingAmount = Number(billing.settling ?? billing.processing_amount ?? costMetrics.settling ?? d.settling_amount ?? 0);
  const paidAmount = Number(billing.paid ?? billing.paid_amount ?? costMetrics.paid ?? d.paid_amount ?? 0);

  return {
    cacheHitRate: Number.isFinite(cacheHitRate) ? cacheHitRate : 0,
    cacheRead,
    cacheWrite,
    failedRequests,
    inputTokens,
    originalAmount,
    outputTokens,
    paidAmount,
    pendingSettlement,
    readyAccounts,
    settlementAmount,
    settlingAmount,
    successRequests,
    totalAccounts,
    totalRequests,
    totalTokens,
  };
});

function formatTokenCount(value: unknown): string {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toLocaleString() : '0';
}

function formatMoney(value: unknown, precision = 4): string {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? `$${num.toFixed(precision)}` : '$0.0000';
}

function formatDuration(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return '-';
  return num >= 1000 ? `${(num / 1000).toFixed(2)}s` : `${Math.round(num)}ms`;
}

function formatTime(value: unknown): string {
  if (!value) return '-';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

function getStatusTagType(status?: string): 'danger' | 'info' | 'success' | 'warning' {
  const key = String(status || '').toLowerCase();
  if (['ok', 'succeeded', 'success'].includes(key)) return 'success';
  if (['error', 'fail', 'failed', 'timeout'].includes(key)) return 'danger';
  if (['pending', 'running'].includes(key)) return 'warning';
  return 'info';
}

// 从路由参数同步 vendor_id
function syncRouteQuery() {
  const qVendor = route.query.vendor_id;
  if (typeof qVendor === 'string' && qVendor !== query.vendor_id) {
    query.vendor_id = qVendor;
    query.page = 1;
  }
}

async function loadData() {
  loading.value = true;
  try {
    const baseParams = {
      provider: query.provider || undefined,
      vendor_id: query.vendor_id.trim() || undefined,
      window: query.window,
    };
    const [overviewRes, reqRes] = await Promise.all([
      uploaderApi.getUsageOverview(baseParams),
      uploaderApi.listUsageRequests({
        ...baseParams,
        limit: query.limit,
        page: query.page,
      }),
    ]);
    overviewData.value = overviewRes || {};
    requestItems.value = Array.isArray(reqRes?.items) ? reqRes.items : [];
    total.value = Number(reqRes?.total ?? requestItems.value.length ?? 0);
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  query.page = 1;
  void loadData();
}

watch(
  () => route.query.vendor_id,
  () => {
    syncRouteQuery();
    void loadData();
  },
);

onMounted(() => {
  syncRouteQuery();
  void loadData();
});

onActivated(() => {
  syncRouteQuery();
  void loadData();
});
</script>

<template>
  <Page description="查看各平台、供应商维度的账号供给用量、缓存命中、原价与结算明细" title="供给用量">
    <!-- 顶部筛选栏 -->
    <ElCard class="mb-4" shadow="never">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <ElSpace wrap>
          <ElSelect v-model="query.window" style="width: 140px" @change="handleSearch">
            <ElOption label="今天" value="today" />
            <ElOption label="昨天" value="yesterday" />
            <ElOption label="近 1 小时" value="1h" />
            <ElOption label="近 6 小时" value="6h" />
            <ElOption label="近 7 天" value="7d" />
            <ElOption label="近 30 天" value="30d" />
          </ElSelect>
          <ElSelect v-model="query.provider" clearable placeholder="全部平台" style="width: 150px" @change="handleSearch">
            <ElOption label="全部平台" value="" />
            <ElOption label="Antigravity" value="antigravity" />
            <ElOption label="Codex" value="codex" />
            <ElOption label="Claude" value="claude" />
          </ElSelect>
          <ElInput
            v-model="query.vendor_id"
            clearable
            placeholder="供应商 ID（可选）"
            style="width: 220px"
            @clear="handleSearch"
            @keyup.enter="handleSearch"
          />
          <ElButton :loading="loading" type="primary" @click="handleSearch">查询</ElButton>
        </ElSpace>
      </div>
    </ElCard>

    <!-- 6 维 KPI 卡片 -->
    <ElRow :gutter="16" class="items-stretch">
      <ElCol :lg="8" :md="12" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="kpi.readyAccounts" title="供给账号就绪数" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">账号总数：{{ kpi.totalAccounts }}</div>
        </ElCard>
      </ElCol>
      <ElCol :lg="8" :md="12" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="kpi.totalRequests" title="请求记录总数" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">
            成功：{{ kpi.successRequests.toLocaleString() }} / 失败：{{ kpi.failedRequests.toLocaleString() }}
          </div>
        </ElCard>
      </ElCol>
      <ElCol :lg="8" :md="12" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="kpi.totalTokens" title="Token 总用量" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">
            输入：{{ kpi.inputTokens.toLocaleString() }} / 输出：{{ kpi.outputTokens.toLocaleString() }}
          </div>
        </ElCard>
      </ElCol>
      <ElCol :lg="8" :md="12" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :precision="2" :value="kpi.cacheHitRate" suffix="%" title="缓存命中率" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">
            读取：{{ kpi.cacheRead.toLocaleString() }} / 写入：{{ kpi.cacheWrite.toLocaleString() }}
          </div>
        </ElCard>
      </ElCol>
      <ElCol :lg="8" :md="12" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :precision="4" :value="kpi.originalAmount" prefix="$" title="原价金额" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">按上游标准费率折算</div>
        </ElCard>
      </ElCol>
      <ElCol :lg="8" :md="12" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :precision="4" :value="kpi.settlementAmount" prefix="$" title="结算金额" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">按供应商结算比例计价</div>
        </ElCard>
      </ElCol>
    </ElRow>

    <!-- 结算状态汇总条 -->
    <ElCard class="mb-4" shadow="never">
      <div class="flex flex-wrap items-center gap-4 text-sm">
        <span class="font-medium">结算状态汇总：</span>
        <ElTag type="warning">待结算：{{ formatMoney(kpi.pendingSettlement) }}</ElTag>
        <ElTag type="primary">结算中：{{ formatMoney(kpi.settlingAmount) }}</ElTag>
        <ElTag type="success">已打款：{{ formatMoney(kpi.paidAmount) }}</ElTag>
      </div>
    </ElCard>

    <!-- 请求级流水表 -->
    <ElCard shadow="never">
      <template #header>
        <div class="flex items-center justify-between">
          <span class="font-medium">请求级用量流水</span>
          <ElTag size="small" type="info">共 {{ total }} 条</ElTag>
        </div>
      </template>

      <ElTable v-loading="loading" :data="requestItems" border class="w-full" empty-text="暂无请求用量流水" size="small">
        <ElTableColumn label="请求时间" min-width="165" show-overflow-tooltip>
          <template #default="{ row }">
            {{ formatTime(row.created_at || row.timestamp || row.time) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="账号" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.account_name || row.account_email || row.account_id || '-' }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="供应商 / 归属" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.vendor_name || row.owner_name || row.vendor_id || '-' }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="平台 / 模型" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">
            <span>{{ formatProviderLabel(row.provider) }}</span>
            <span v-if="row.model" class="ml-1 text-xs opacity-70">/ {{ row.model }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90">
          <template #default="{ row }">
            <ElTag :type="getStatusTagType(row.status)" size="small">
              {{ formatRequestStatus(row.status) }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="输入 / 输出 / 缓存 Token" min-width="210" show-overflow-tooltip>
          <template #default="{ row }">
            {{ formatTokenCount(row.input_tokens) }} / {{ formatTokenCount(row.output_tokens) }} /
            {{ formatTokenCount(row.cache_read_tokens ?? row.cache_tokens) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="耗时" width="95">
          <template #default="{ row }">
            {{ formatDuration(row.duration_ms ?? row.latency_ms) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="原价" width="110">
          <template #default="{ row }">
            {{ formatMoney(row.estimated_cost ?? row.original_cost ?? row.original_amount) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="结算价" width="110">
          <template #default="{ row }">
            {{ formatMoney(row.vendor_cost ?? row.settlement_cost ?? row.settlement_amount ?? row.cost) }}
          </template>
        </ElTableColumn>
      </ElTable>

      <div class="mt-4 flex justify-end">
        <ElPagination
          v-model:current-page="query.page"
          v-model:page-size="query.limit"
          :page-sizes="[20, 50, 100]"
          :total="total"
          background
          layout="total, sizes, prev, pager, next"
          @current-change="loadData"
          @size-change="
            query.page = 1;
            loadData();
          "
        />
      </div>
    </ElCard>
  </Page>
</template>
