<script lang="ts" setup>
import type { EchartsUIType } from '@vben/plugins/echarts';

import { computed, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { EchartsUI, useEcharts } from '@vben/plugins/echarts';
import { preferences } from '@vben/preferences';

import { ElCard, ElCol, ElEmpty, ElRow, ElTag } from 'element-plus';

import { formatProviderLabel, uploaderApi } from '#/api/uploader';
import DateRangeShortcutsPicker from '#/components/DateRangeShortcutsPicker.vue';
import {
  buildTimeRangeParams,
  createPresetTimeRange,
  resolveTimeRangeLabel,
  type TimeRangeFilterValue,
  type TimeRangePresetKey,
} from '#/utils/date-range';

defineOptions({ name: 'UploaderDashboard' });

const router = useRouter();

// 号池大盘与消耗时段支持的快捷预设
const poolWindowPresets: TimeRangePresetKey[] = ['1h', '6h', 'today', 'yesterday'];
const consumeWindowPresets: TimeRangePresetKey[] = ['today', 'yesterday', '1h', '6h', '7d', '30d'];

// 固定默认只查询 Antigravity 平台
const DEFAULT_PROVIDER = 'antigravity';

// 模型侧重调色板（对齐星枢语义色系，兼顾暗黑/浅色对比度）
const MODEL_PALETTE = [
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#818cf8',
  '#f87171',
  '#de7d5c',
  '#2dd4bf',
];

function resolveCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

const poolWindowFilter = ref<TimeRangeFilterValue>(createPresetTimeRange('today'));
const consumeWindowFilter = ref<TimeRangeFilterValue>(createPresetTimeRange('today'));
const loading = ref(false);

const poolDashData = ref<Record<string, any>>({});
const consumeDashData = ref<Record<string, any>>({});
const expandedGroupMap = reactive<Record<string, boolean>>({});
let isPageActive = true;

const trendChartRef = ref<EchartsUIType>();
const modelChartRef = ref<EchartsUIType>();
const { renderEcharts: renderTrendChart, resize: resizeTrendChart } = useEcharts(trendChartRef);
const { renderEcharts: renderModelChart, resize: resizeModelChart } = useEcharts(modelChartRef);

interface NormalizedModelItem {
  color: string;
  estimated_amount: number;
  model: string;
  pct: number;
  requests: number;
  total_tokens: number;
}

interface NormalizedPoolGroup {
  concurrencyPct: number;
  coolingAccounts: number;
  estimatedAmount: number;
  inFlight: number;
  key: string;
  models: NormalizedModelItem[];
  name: string;
  provider: string;
  readyAccounts: number;
  requests: number;
  rpm: number;
  succeeded: number;
  totalConcurrency: number;
  totalTokens: number;
  tpm: number;
}

// 紧凑格式化大数字（B / M / K）
function formatCompactNumber(val: unknown, precision = 2): string {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num === 0) return '0';
  const abs = Math.abs(num);
  if (abs >= 1e9) return `${(num / 1e9).toFixed(precision)}B`;
  if (abs >= 1e6) return `${(num / 1e6).toFixed(precision === 2 ? 1 : precision)}M`;
  if (abs >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
  return Math.round(num).toLocaleString();
}

function formatDollar(val: unknown, precision = 2): string {
  const num = Number(val ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `$${safe.toLocaleString('en-US', {
    maximumFractionDigits: precision,
    minimumFractionDigits: precision,
  })}`;
}

function calcLoadPct(inFlight: number, maxConcurrency: number): number {
  if (!Number.isFinite(maxConcurrency) || maxConcurrency <= 0) return 0;
  return Math.min(100, Math.round((inFlight / maxConcurrency) * 100));
}

function getLoadBadgeClass(pct: number): string {
  if (pct >= 90) return 'sp-status-pill is-red';
  if (pct >= 70) return 'sp-status-pill is-yellow';
  return 'sp-status-pill is-green';
}

function normalizeGroupModels(rawModels: any[], groupAmount: number, groupRequests: number): NormalizedModelItem[] {
  if (!Array.isArray(rawModels) || rawModels.length === 0) return [];
  const parsed = rawModels
    .map((item) => {
      const model = String(item?.model || item?.name || '').trim();
      const requests = Number(item?.requests ?? item?.count ?? 0);
      const totalTokens = Number(item?.total_tokens ?? item?.tokens ?? 0);
      const estimatedAmount = Number(item?.estimated_amount ?? item?.cost ?? 0);
      const explicitPct = item?.percentage ?? item?.share_pct ?? item?.ratio_pct;
      return {
        estimated_amount: Number.isFinite(estimatedAmount) ? estimatedAmount : 0,
        explicitPct: explicitPct !== undefined && explicitPct !== null ? Number(explicitPct) : null,
        model,
        requests: Number.isFinite(requests) ? requests : 0,
        total_tokens: Number.isFinite(totalTokens) ? totalTokens : 0,
      };
    })
    .filter((item) => item.model);

  // 按金额优先、其次按请求数降序排列
  parsed.sort((a, b) => {
    if (b.estimated_amount !== a.estimated_amount) return b.estimated_amount - a.estimated_amount;
    return b.requests - a.requests;
  });

  const totalModelAmount = parsed.reduce((sum, item) => sum + item.estimated_amount, 0) || groupAmount;
  const totalModelReqs = parsed.reduce((sum, item) => sum + item.requests, 0) || groupRequests;

  return parsed.map((item, idx) => {
    let pct = 0;
    if (item.explicitPct !== null && Number.isFinite(item.explicitPct)) {
      pct = item.explicitPct <= 1 && item.explicitPct > 0 ? item.explicitPct * 100 : item.explicitPct;
    } else if (totalModelAmount > 0) {
      pct = (item.estimated_amount / totalModelAmount) * 100;
    } else if (totalModelReqs > 0) {
      pct = (item.requests / totalModelReqs) * 100;
    }
    return {
      color: MODEL_PALETTE[idx % MODEL_PALETTE.length]!,
      estimated_amount: item.estimated_amount,
      model: item.model,
      pct: Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0,
      requests: item.requests,
      total_tokens: item.total_tokens,
    };
  });
}

// 规范化各授权分组数据
const poolGroups = computed<NormalizedPoolGroup[]>(() => {
  const d = poolDashData.value;
  const rawGroups =
    d.poolOverview?.groups ||
    d.poolOverview?.items ||
    d.poolSessions?.groups ||
    d.poolSessions?.items ||
    (Array.isArray(d.poolSessions) ? d.poolSessions : []);
  if (!Array.isArray(rawGroups)) return [];

  const filtered = rawGroups.filter((row) => {
    const p = String(row?.provider || '').toLowerCase();
    return !p || p === DEFAULT_PROVIDER;
  });

  return filtered.map((row, index) => {
    const name = String(row.group || row.name || formatProviderLabel(row.provider) || `分组 ${index + 1}`);
    const provider = String(row.provider || '').trim();
    const requests = Number(row.requests ?? row.attempts ?? 0);
    const succeeded = Number(row.succeeded ?? row.success ?? 0);
    const totalTokens = Number(row.total_tokens ?? row.tokens ?? 0);
    const estimatedAmount = Number(row.estimated_amount ?? row.cost ?? 0);
    const rpm = Number(row.rpm ?? 0);
    const tpm = Number(row.tpm ?? 0);
    const inFlight = Number(row.in_flight ?? row.active ?? 0);
    const totalConcurrency = Number(row.total_concurrency ?? row.concurrency ?? row.max_concurrency ?? 0);
    const readyAccounts = Number(row.ready_accounts ?? row.ready ?? row.available ?? 0);
    const coolingAccounts = Number(row.cooling_accounts ?? row.cooldown ?? row.cooling ?? 0);

    return {
      concurrencyPct: calcLoadPct(inFlight, totalConcurrency),
      coolingAccounts,
      estimatedAmount,
      inFlight,
      key: `${name}-${provider}-${index}`,
      models: normalizeGroupModels(row.top_models || row.models || [], estimatedAmount, requests),
      name,
      provider,
      readyAccounts,
      requests,
      rpm,
      succeeded,
      totalConcurrency,
      totalTokens,
      tpm,
    };
  });
});

// 号池大盘顶层汇总（优先读取后端聚合字段，缺失时自动由分组累加）
const poolSummary = computed(() => {
  const overview = poolDashData.value.poolOverview || poolDashData.value.poolSessions || {};
  const sumGroups = poolGroups.value;

  const estimatedAmount =
    overview.estimated_amount ??
    overview.total_estimated_amount ??
    overview.cost ??
    sumGroups.reduce((sum, g) => sum + g.estimatedAmount, 0);
  const totalTokens =
    overview.total_tokens ??
    sumGroups.reduce((sum, g) => sum + g.totalTokens, 0);
  const requests =
    overview.requests ??
    overview.total_requests ??
    sumGroups.reduce((sum, g) => sum + g.requests, 0);
  const succeeded =
    overview.succeeded ??
    sumGroups.reduce((sum, g) => sum + g.succeeded, 0);

  const rawSuccessRate = overview.success_rate;
  const metrics = poolDashData.value.metrics || {};
  const fallbackSuccessRate =
    Number(metrics.attempts ?? 0) > 0
      ? (Number(metrics.succeeded ?? 0) / Number(metrics.attempts)) * 100
      : 0;
  const successRate =
    rawSuccessRate !== undefined && rawSuccessRate !== null
      ? Number(rawSuccessRate) <= 1 && Number(rawSuccessRate) > 0
        ? Number(rawSuccessRate) * 100
        : Number(rawSuccessRate)
      : requests > 0 && succeeded > 0
        ? (succeeded / requests) * 100
        : fallbackSuccessRate;

  const rpm = overview.rpm ?? sumGroups.reduce((sum, g) => sum + g.rpm, 0);
  const tpm = overview.tpm ?? sumGroups.reduce((sum, g) => sum + g.tpm, 0);
  const inFlight = overview.in_flight ?? sumGroups.reduce((sum, g) => sum + g.inFlight, 0);
  const totalConcurrency =
    overview.total_concurrency ??
    overview.concurrency ??
    sumGroups.reduce((sum, g) => sum + g.totalConcurrency, 0);
  const readyAccounts =
    overview.ready_accounts ??
    overview.online_accounts ??
    sumGroups.reduce((sum, g) => sum + g.readyAccounts, 0);
  const coolingAccounts =
    overview.cooling_accounts ??
    sumGroups.reduce((sum, g) => sum + g.coolingAccounts, 0);

  return {
    concurrencyPct: calcLoadPct(Number(inFlight), Number(totalConcurrency)),
    coolingAccounts: Number(coolingAccounts),
    estimatedAmount: Number(estimatedAmount),
    inFlight: Number(inFlight),
    readyAccounts: Number(readyAccounts),
    requests: Number(requests),
    rpm: Number(rpm),
    successRate: Number.isFinite(successRate) ? successRate : 0,
    totalConcurrency: Number(totalConcurrency),
    totalTokens: Number(totalTokens),
    tpm: Number(tpm),
  };
});

// 下半部分：个人 / 团队消耗与账号状态汇总
const consumeSummary = computed(() => {
  const d = consumeDashData.value;
  const accSum = d.accountSummary || d.analytics?.accounts || {};
  const metrics = d.metrics || d.analytics || {};
  const cost = d.costMetrics || {};
  const billing = d.billingSummary || {};

  const totalAcc = Number(accSum.total ?? accSum.total_accounts ?? 0);
  const readyAcc = Number(accSum.ready ?? accSum.available ?? 0);
  const coolingAcc = Number(accSum.cooling ?? accSum.cooldown ?? 0);
  const bannedAcc = Number(accSum.banned ?? accSum.disabled ?? 0);
  const pausedOrErrorAcc = Math.max(
    0,
    Number(
      accSum.paused !== undefined || accSum.needs_auth !== undefined || accSum.error !== undefined
        ? Number(accSum.paused ?? 0) + Number(accSum.needs_auth ?? 0) + Number(accSum.error ?? 0)
        : totalAcc - readyAcc - coolingAcc - bannedAcc,
    ),
  );

  const periodAmount = Number(
    cost.costs?.[0]?.estimated ??
      cost.total_cost ??
      cost.estimated_revenue ??
      billing.today_revenue ??
      0,
  );
  const totalAmount = Number(
    billing.total_revenue ?? billing.total_estimated ?? billing.total_amount ?? billing.lifetime_revenue ?? 0,
  );

  const inputTokens = Number(metrics.input_tokens ?? metrics.prompt_tokens ?? 0);
  const outputTokens = Number(metrics.output_tokens ?? metrics.completion_tokens ?? 0);
  const cacheRead = Number(metrics.cache_read_tokens ?? metrics.cache_read ?? 0);
  const cacheWrite = Number(metrics.cache_write_tokens ?? metrics.cache_write ?? 0);
  const periodTokens =
    metrics.total_tokens !== undefined && metrics.total_tokens !== null
      ? Number(metrics.total_tokens)
      : inputTokens + outputTokens + cacheRead + cacheWrite;
  const lifetimeTokens = Number(billing.total_tokens ?? billing.lifetime_tokens ?? 0);

  const rawHitRate = metrics.cache_hit_rate;
  const cacheHitRate =
    rawHitRate !== undefined && rawHitRate !== null
      ? Number(rawHitRate)
      : inputTokens + cacheRead > 0
        ? (cacheRead / (inputTokens + cacheRead)) * 100
        : 0;

  return {
    bannedAcc,
    cacheHitRate: Number.isFinite(cacheHitRate) ? cacheHitRate : 0,
    cacheRead,
    coolingAcc,
    inputTokens,
    lifetimeTokens,
    outputTokens,
    pausedOrErrorAcc,
    periodAmount: Number.isFinite(periodAmount) ? periodAmount : 0,
    periodTokens: Number.isFinite(periodTokens) ? periodTokens : 0,
    readyAcc,
    totalAcc,
    totalAmount: Number.isFinite(totalAmount) ? totalAmount : 0,
  };
});

const consumeWindowLabel = computed(() => resolveTimeRangeLabel(consumeWindowFilter.value));

const trendBuckets = computed<Array<Record<string, any>>>(() => {
  const d = consumeDashData.value;
  const raw = d.metrics?.buckets || d.analytics?.buckets || [];
  return Array.isArray(raw) ? raw : [];
});

const topModels = computed(() => {
  const map = new Map<string, { estimated_amount: number; model: string; requests: number; total_tokens: number }>();

  for (const group of poolGroups.value) {
    for (const item of group.models) {
      const existing = map.get(item.model) || {
        estimated_amount: 0,
        model: item.model,
        requests: 0,
        total_tokens: 0,
      };
      existing.requests += item.requests;
      existing.total_tokens += item.total_tokens;
      existing.estimated_amount += item.estimated_amount;
      map.set(item.model, existing);
    }
  }

  return [...map.values()].sort((a, b) => b.requests - a.requests).slice(0, 8);
});

function isGroupExpanded(key: string): boolean {
  return Boolean(expandedGroupMap[key]);
}

function toggleGroupModels(key: string) {
  expandedGroupMap[key] = !expandedGroupMap[key];
}

function visibleModelsForGroup(group: NormalizedPoolGroup): NormalizedModelItem[] {
  if (isGroupExpanded(group.key)) return group.models;
  return group.models.slice(0, 4);
}

function goToBannedAccounts() {
  void router.push({ path: '/accounts', query: { status: 'banned' } });
}

function formatBeijingHHmm(rawAt: unknown): string {
  if (rawAt === undefined || rawAt === null || rawAt === '') return '-';
  let date: Date;
  if (typeof rawAt === 'number' || /^\d+$/.test(String(rawAt))) {
    const num = Number(rawAt);
    date = new Date(num < 1e12 ? num * 1000 : num);
  } else {
    date = new Date(String(rawAt));
  }
  if (Number.isNaN(date.getTime())) return String(rawAt);
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    timeZone: 'Asia/Shanghai',
  }).format(date);
}

async function renderCharts() {
  await nextTick();

  const accentColor = resolveCssVar('--sp-accent', '#38bdf8');
  const redColor = resolveCssVar('--sp-red', '#f87171');
  const greenColor = resolveCssVar('--sp-green', '#34d399');
  const textPrimary = resolveCssVar('--sp-t1', '#fafafa');
  const textMuted = resolveCssVar('--sp-t3', '#a1a1aa');
  const borderSubtle = resolveCssVar('--sp-border-subtle', 'rgba(255, 255, 255, 0.1)');
  const borderStrong = resolveCssVar('--sp-border-strong', 'rgba(255, 255, 255, 0.18)');
  const surfaceColor = resolveCssVar('--sp-surface', '#171717');

  const buckets = trendBuckets.value;
  if (buckets.length > 0 && trendChartRef.value) {
    await renderTrendChart({
      grid: { bottom: 28, containLabel: true, left: 12, right: 12, top: 36 },
      legend: { data: ['请求数', '失败数'], textStyle: { color: textMuted }, top: 0 },
      series: [
        {
          barMaxWidth: 28,
          data: buckets.map((b) => Number(b.attempts ?? b.requests ?? 0)),
          itemStyle: { borderRadius: [4, 4, 0, 0], color: accentColor },
          name: '请求数',
          type: 'bar',
        },
        {
          data: buckets.map((b) => Number(b.failed ?? 0)),
          itemStyle: { color: redColor },
          name: '失败数',
          smooth: true,
          type: 'line',
          yAxisIndex: 1,
        },
      ],
      tooltip: {
        backgroundColor: surfaceColor,
        borderColor: borderStrong,
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const idx = list[0]?.dataIndex ?? 0;
          const b = buckets[idx] || {};
          const timeLabel = formatBeijingHHmm(b.at);
          const attempts = Number(b.attempts ?? b.requests ?? 0).toLocaleString();
          const failed = Number(b.failed ?? 0).toLocaleString();
          const inputTk = Number(b.input_tokens ?? 0).toLocaleString();
          const cacheReadTk = Number(b.cache_read_tokens ?? 0).toLocaleString();
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${timeLabel} (北京时间)</div>`,
            `<div>请求数：<b>${attempts}</b></div>`,
            `<div>失败数：<b>${failed}</b></div>`,
            `<div>输入 Token：<b>${inputTk}</b></div>`,
            `<div>缓存读 Token：<b>${cacheReadTk}</b></div>`,
          ].join('');
        },
        textStyle: { color: textPrimary, fontSize: 12 },
        trigger: 'axis',
      },
      xAxis: {
        axisLabel: { color: textMuted },
        axisLine: { lineStyle: { color: borderSubtle } },
        axisTick: { alignWithLabel: true },
        data: buckets.map((b) => formatBeijingHHmm(b.at)),
        type: 'category',
      },
      yAxis: [
        {
          axisLabel: { color: textMuted },
          minInterval: 1,
          name: '请求数',
          nameTextStyle: { color: textMuted },
          splitLine: { lineStyle: { color: borderSubtle } },
          type: 'value',
        },
        {
          axisLabel: { color: textMuted },
          minInterval: 1,
          name: '失败数',
          nameTextStyle: { color: textMuted },
          splitLine: { show: false },
          type: 'value',
        },
      ],
    });
    resizeTrendChart();
  }

  const models = topModels.value;
  if (models.length > 0 && modelChartRef.value) {
    await renderModelChart({
      grid: { bottom: 16, containLabel: true, left: 12, right: 90, top: 16 },
      series: [
        {
          barMaxWidth: 22,
          data: models.map((m) => m.requests),
          itemStyle: { borderRadius: [0, 4, 4, 0], color: greenColor },
          label: {
            color: textMuted,
            formatter: (param: any) => {
              const item = models[param.dataIndex];
              if (!item) return '';
              return `${item.requests.toLocaleString()} (${formatDollar(item.estimated_amount)})`;
            },
            position: 'right',
            show: true,
          },
          name: '请求数',
          type: 'bar',
        },
      ],
      tooltip: {
        backgroundColor: surfaceColor,
        borderColor: borderStrong,
        textStyle: { color: textPrimary, fontSize: 12 },
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const idx = list[0]?.dataIndex ?? 0;
          const item = models[idx];
          if (!item) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${item.model}</div>`,
            `<div>请求数：<b>${item.requests.toLocaleString()}</b></div>`,
            `<div>总 Token：<b>${item.total_tokens.toLocaleString()}</b></div>`,
            `<div>预估金额：<b>${formatDollar(item.estimated_amount)}</b></div>`,
          ].join('');
        },
        trigger: 'axis',
      },
      xAxis: { minInterval: 1, type: 'value' },
      yAxis: {
        data: models.map((m) => m.model),
        inverse: true,
        type: 'category',
      },
    });
    resizeModelChart();
  }
}

async function loadDashboard() {
  loading.value = true;
  try {
    const poolTimeParams = buildTimeRangeParams(poolWindowFilter.value);
    const consumeTimeParams = buildTimeRangeParams(consumeWindowFilter.value);
    const isSameWindow =
      poolTimeParams.window === consumeTimeParams.window &&
      poolTimeParams.start_date === consumeTimeParams.start_date &&
      poolTimeParams.end_date === consumeTimeParams.end_date;

    // 窗口一致时复用单次请求，不一致时并发请求各自窗口数据
    if (isSameWindow) {
      const res = await uploaderApi.getDashboard({
        provider: DEFAULT_PROVIDER,
        ...poolTimeParams,
      });
      poolDashData.value = res;
      consumeDashData.value = res;
    } else {
      const [poolRes, consumeRes] = await Promise.all([
        uploaderApi.getDashboard({
          provider: DEFAULT_PROVIDER,
          ...poolTimeParams,
        }),
        uploaderApi.getDashboard({
          provider: DEFAULT_PROVIDER,
          ...consumeTimeParams,
        }),
      ]);
      poolDashData.value = poolRes;
      consumeDashData.value = consumeRes;
    }
  } finally {
    loading.value = false;
  }
}

function handlePoolWindowChange() {
  void loadDashboard();
}

function handleConsumeWindowChange() {
  void loadDashboard();
}

const perAccountEfficiency = computed(() => {
  const ready = Math.max(0, Number(poolSummary.value.readyAccounts || 0));
  if (ready <= 0) return { rpm: '0.0', tpm: '0' };
  return {
    rpm: (Number(poolSummary.value.rpm || 0) / ready).toFixed(1),
    tpm: formatCompactNumber(Number(poolSummary.value.tpm || 0) / ready, 0),
  };
});

function handleGlobalRefresh() {
  if (isPageActive) {
    void loadDashboard();
  }
}

watch(
  [poolDashData, consumeDashData, () => preferences.theme.mode],
  () => {
    void renderCharts();
  },
  { deep: true },
);

onMounted(() => {
  isPageActive = true;
  window.addEventListener('uploader:refresh', handleGlobalRefresh);
  void loadDashboard();
  void renderCharts();
});

onActivated(() => {
  isPageActive = true;
  void loadDashboard();
});

onDeactivated(() => {
  isPageActive = false;
});

onUnmounted(() => {
  isPageActive = false;
  window.removeEventListener('uploader:refresh', handleGlobalRefresh);
});
</script>

<template>
  <Page>
    <div v-loading="loading" class="sp-workbench-page">
      <!-- AGY 风格 Page Header -->
      <div class="sp-page-header">
        <div>
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="sp-page-title">实时监控与大盘</h1>
            <span class="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs text-muted-foreground">
              {{ consumeDashData.role === 'admin' ? '管理员全局视角' : '供应商账号视角' }}
            </span>
          </div>
          <p class="sp-page-subtitle">
            仅聚合已授权分组的实时负载、吞吐速率与模型消耗侧重，不含其他供应商明细。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <DateRangeShortcutsPicker
            v-model="poolWindowFilter"
            :presets="poolWindowPresets"
            @change="handlePoolWindowChange"
          />
        </div>
      </div>

      <!-- 模块一：授权分组号池大盘（独立 KPI 网格 + 分组卡片） -->
      <div class="space-y-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="sp-kpi-card">
            <div class="text-xs text-muted-foreground">池子消耗金额</div>
            <div class="mt-2 font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
              {{ formatDollar(poolSummary.estimatedAmount) }}
            </div>
            <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
              {{ formatCompactNumber(poolSummary.totalTokens) }} tok
            </div>
          </div>

          <div class="sp-kpi-card">
            <div class="text-xs text-muted-foreground">池子请求数</div>
            <div class="mt-2 font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
              {{ poolSummary.requests.toLocaleString() }}
            </div>
            <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
              成功率 {{ poolSummary.successRate.toFixed(1) }}%
            </div>
          </div>

          <div class="sp-kpi-card">
            <div class="text-xs text-muted-foreground">实时吞吐</div>
            <div class="mt-2 flex items-baseline gap-1.5">
              <span class="font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
                {{ poolSummary.rpm.toLocaleString() }}
              </span>
              <span class="text-xs font-medium text-muted-foreground">RPM</span>
            </div>
            <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
              {{ formatCompactNumber(poolSummary.tpm, 1) }} TPM · 每号 {{ perAccountEfficiency.rpm }} RPM / {{ perAccountEfficiency.tpm }} TPM
            </div>
          </div>

          <div class="sp-kpi-card">
            <div class="text-xs text-muted-foreground">在途并发 / 容量</div>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <span class="font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
                {{ poolSummary.inFlight.toLocaleString() }}
              </span>
              <span class="font-mono-tabular text-sm text-muted-foreground">
                / {{ poolSummary.totalConcurrency > 0 ? poolSummary.totalConcurrency.toLocaleString() : '-' }}
              </span>
              <span
                :class="getLoadBadgeClass(poolSummary.concurrencyPct)"
                class="tabular-nums"
              >
                {{ poolSummary.concurrencyPct }}%
              </span>
            </div>
            <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
              在线 {{ poolSummary.readyAccounts.toLocaleString() }} · 冷却 {{ poolSummary.coolingAccounts.toLocaleString() }}
            </div>
          </div>
        </div>

        <!-- 各授权分组模型侧重 -->
        <div v-if="poolGroups.length > 0" class="mt-4 space-y-3">
          <template v-for="group in poolGroups" :key="group.key">
            <div
              v-if="group.models.length > 0"
              class="rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/40"
            >
              <!-- 分组摘要与模型侧重 -->
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-semibold text-foreground">{{ group.name }}</span>
                  <span class="sp-status-pill is-accent tabular-nums">
                    {{ group.rpm.toFixed(1) }} RPM
                  </span>
                  <span class="text-xs tabular-nums text-muted-foreground">
                    在线 {{ group.readyAccounts }} · 冷却 {{ group.coolingAccounts }}
                    <template v-if="group.readyAccounts > 0">
                      · 每号 {{ (group.rpm / group.readyAccounts).toFixed(1) }} RPM
                    </template>
                  </span>
                </div>
                <button
                  v-if="group.models.length > 4"
                  class="text-xs font-medium text-primary hover:underline"
                  type="button"
                  @click="toggleGroupModels(group.key)"
                >
                  {{ isGroupExpanded(group.key) ? '收起部分模型' : `展开全部 ${group.models.length} 个模型` }}
                </button>
              </div>

              <!-- 分段占比条 -->
              <div class="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  v-for="m in group.models"
                  :key="m.model"
                  :style="{
                    backgroundColor: m.color,
                    width: `${Math.max(m.pct, 0.6)}%`,
                  }"
                  :title="`${m.model}：${m.pct.toFixed(1)}% · ${m.requests.toLocaleString()} 笔 · ${formatDollar(m.estimated_amount)}`"
                  class="h-full border-r border-background/60 transition-all last:border-r-0"
                ></div>
              </div>

              <!-- 模型明细行 -->
              <div class="mt-2.5 space-y-1.5">
                <div
                  v-for="m in visibleModelsForGroup(group)"
                  :key="m.model"
                  class="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <span
                      :style="{ backgroundColor: m.color }"
                      class="inline-block h-2 w-2 shrink-0 rounded-full"
                    ></span>
                    <span :title="m.model" class="truncate font-mono text-foreground">{{ m.model }}</span>
                  </div>
                  <div class="flex shrink-0 items-center gap-2 tabular-nums">
                    <span class="font-medium text-foreground">{{ m.pct.toFixed(1) }}%</span>
                    <span class="text-muted-foreground">{{ m.requests.toLocaleString() }} 笔</span>
                    <span class="text-muted-foreground">· {{ formatCompactNumber(m.total_tokens) }} tok</span>
                    <span class="min-w-[68px] text-right font-semibold text-foreground">
                      {{ formatDollar(m.estimated_amount) }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>

        <div v-else class="rounded-xl border border-border bg-card py-8">
          <ElEmpty :image-size="64" description="暂无授权分组号池数据" />
        </div>
      </div>

      <!-- 模块二：个人 / 团队消耗与账号状态汇总 -->
      <div class="space-y-3 pt-2">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="text-sm font-semibold text-foreground">账户消耗与状态汇总</span>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm text-muted-foreground">消耗时段</span>
            <DateRangeShortcutsPicker
              v-model="consumeWindowFilter"
              :presets="consumeWindowPresets"
              @change="handleConsumeWindowChange"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="sp-kpi-card">
            <div class="text-xs text-muted-foreground">可调度账号</div>
            <div class="mt-2 flex items-baseline gap-1">
              <span class="font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
                {{ consumeSummary.readyAcc.toLocaleString() }}
              </span>
              <span class="font-mono-tabular text-sm text-muted-foreground">/ {{ consumeSummary.totalAcc.toLocaleString() }}</span>
            </div>
            <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
              冷却中 {{ consumeSummary.coolingAcc.toLocaleString() }} · 暂停/异常
              {{ consumeSummary.pausedOrErrorAcc.toLocaleString() }}
            </div>
          </div>

          <div class="sp-kpi-card">
            <div class="text-xs text-muted-foreground">{{ consumeWindowLabel }}金额</div>
            <div class="mt-2 font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
              {{ formatDollar(consumeSummary.periodAmount) }}
            </div>
            <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
              <template v-if="consumeSummary.totalAmount > 0">
                累计 {{ formatDollar(consumeSummary.totalAmount) }}
              </template>
              <template v-else>
                缓存命中率 {{ consumeSummary.cacheHitRate.toFixed(1) }}%
              </template>
            </div>
          </div>

          <div class="sp-kpi-card">
            <div class="text-xs text-muted-foreground">{{ consumeWindowLabel }} Token 用量</div>
            <div class="mt-2 font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
              {{ consumeSummary.periodTokens.toLocaleString() }}
            </div>
            <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
              <template v-if="consumeSummary.lifetimeTokens > 0">
                累计 {{ consumeSummary.lifetimeTokens.toLocaleString() }}
              </template>
              <template v-else>
                输入 {{ formatCompactNumber(consumeSummary.inputTokens) }} · 缓存读
                {{ formatCompactNumber(consumeSummary.cacheRead) }}
              </template>
            </div>
          </div>

          <div
            class="sp-kpi-card is-clickable"
            role="button"
            tabindex="0"
            @click="goToBannedAccounts"
            @keydown.enter="goToBannedAccounts"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs text-muted-foreground">已封禁账号</span>
              <span
                v-if="consumeSummary.bannedAcc > 0"
                class="sp-badge-red rounded-full px-2 py-0.5 text-[10px] font-medium"
              >
                待归档
              </span>
            </div>
            <div class="mt-2 font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
              {{ consumeSummary.bannedAcc.toLocaleString() }}
            </div>
            <div class="mt-1.5 text-xs text-muted-foreground">TOS 停用 · 组织禁用 · 点击筛选</div>
          </div>
        </div>
      </div>

    <!-- 模块三：时间桶趋势与模型分布图 -->
    <ElRow :gutter="16" class="mb-4 items-stretch">
      <ElCol :lg="12" :xs="24" class="mb-4 flex lg:mb-0">
        <ElCard class="flex h-full w-full flex-col" shadow="never">
          <template #header>
            <div class="flex items-center justify-between">
              <span class="font-medium">请求吞吐与异常趋势（{{ consumeWindowLabel }}）</span>
              <ElTag type="info">{{ trendBuckets.length }} 个时间桶</ElTag>
            </div>
          </template>
          <div class="relative h-[280px] w-full">
            <EchartsUI v-show="trendBuckets.length > 0" ref="trendChartRef" class="h-full w-full" />
            <div v-if="trendBuckets.length === 0" class="flex h-full items-center justify-center">
              <ElEmpty :image-size="64" description="暂无时间桶趋势数据" />
            </div>
          </div>
        </ElCard>
      </ElCol>

      <ElCol :lg="12" :xs="24" class="flex">
        <ElCard class="flex h-full w-full flex-col" shadow="never">
          <template #header>
            <div class="flex items-center justify-between">
              <span class="font-medium">模型请求排行 (Top 8)</span>
              <ElTag type="info">{{ topModels.length }} 个模型</ElTag>
            </div>
          </template>
          <div class="relative h-[280px] w-full">
            <EchartsUI v-show="topModels.length > 0" ref="modelChartRef" class="h-full w-full" />
            <div v-if="topModels.length === 0" class="flex h-full items-center justify-center">
              <ElEmpty :image-size="64" description="暂无模型分布数据" />
            </div>
          </div>
        </ElCard>
      </ElCol>
    </ElRow>
    </div>
  </Page>
</template>
