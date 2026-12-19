<script lang="ts">
import type { TimeRangeFilterValue } from '#/utils/date-range';

// Vben 按完整路由创建页面实例。仅在本页切换供应商时交接日期和分页大小。
let transfer:
  | undefined
  | {
      path: string;
      identity: string;
      range: TimeRangeFilterValue;
      limit: number;
    };
</script>

<script lang="ts" setup>
import type { Metric, Segment } from '#/components/starpivot/types';

import { computed, h, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { getTabKey, useUserStore } from '@vben/stores';

import {
  ElButton,
  ElOption,
  ElPagination,
  ElSelect,
  ElSkeletonItem,
  ElTable,
  ElTableColumn,
  ElTooltip,
} from 'element-plus';

import { formatLoadError } from '#/api/request';
import {
  formatProviderLabel,
  formatStatus,
  formatStatusMessage,
  uploaderApi,
} from '#/api/uploader';
import DateRangeShortcutsPicker from '#/components/DateRangeShortcutsPicker.vue';
import SpMeter from '#/components/starpivot/SpMeter.vue';
import SpMetrics from '#/components/starpivot/SpMetrics.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpStatusTag from '#/components/starpivot/SpStatusTag.vue';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';
import {
  buildTimeRangeParams,
  createPresetTimeRange,
  resolveTimeRangeLabel,
} from '#/utils/date-range';

defineOptions({ name: 'UploaderUsage' });

type Row = Record<string, any>;
type Amount = null | number;
type Vendor = { label: string; value: string };
const provider = 'antigravity';
// 三个读取接口均由本页提供错误说明与重试入口。
const errorOptions = { silentError: true };
const route = useRoute();
const router = useRouter();
const pageKey = getTabKey(router.currentRoute.value);
const users = useUserStore();
const identity = computed(() => {
  const u = users.userInfo;
  return u
    ? JSON.stringify([
        u.userId,
        u.username,
        u.roles,
        u.vendorLevel,
        u.canManageVendors,
      ])
    : '';
});
const admin = computed(() => users.userInfo?.roles?.includes('admin'));
const canSelect = computed(() => {
  const u = users.userInfo;
  return (
    admin.value ||
    (u?.roles?.includes('vendor') &&
      u.canManageVendors === true &&
      ['agent', 'manager'].includes(String(u.vendorLevel)))
  );
});
const scopeLabel = computed(() => (admin.value ? '全部供应商' : '本人及下级'));
const vendors = ref<Vendor[]>([]);
const selected = computed(() =>
  vendors.value.find((v) => v.value === route.query.vendor_id),
);
const vendorWarning = ref('');
const range = ref(createPresetTimeRange());
const page = ref(1);
const limit = ref(20);
const overviewData = ref<Row>({});
const requests = ref<Row[]>([]);
const total = ref<Amount>(null);
const error = ref('');
const denied = ref(false);
const partial = ref(false);
const observedAt = ref<Date | null>(null);
const realtime = ref(true);
const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
});

function timeParams() {
  const key = range.value.window;
  const now = Date.now();
  const today = dayFormat.format(now);
  realtime.value =
    key === 'custom'
      ? Boolean(
          range.value.start_date &&
          range.value.start_date <= today &&
          range.value.end_date &&
          range.value.end_date >= today,
        )
      : key !== 'yesterday';
  // 管理员的 today 和 yesterday 均会被网关映射为 24h，改传同日起止。
  if (admin.value && (key === 'today' || key === 'yesterday')) {
    const day = key === 'today' ? today : dayFormat.format(now - 86_400_000);
    return buildTimeRangeParams({
      window: 'custom',
      start_date: day,
      end_date: day,
    });
  }
  return buildTimeRangeParams(range.value);
}

async function loadVendors(valid: () => boolean) {
  const options = new Map<string, Vendor>();
  if (!canSelect.value) return [];
  for (let index = 1; valid(); index++) {
    const res = await uploaderApi.listVendors(
      {
        provider,
        page: index,
        limit: 200,
        include_usage: admin.value ? '0' : '1',
      },
      errorOptions,
    );
    if (!valid()) return [];
    if (
      res.role !== (admin.value ? 'admin' : 'vendor') ||
      res.can_manage !== true ||
      !Array.isArray(res.items) ||
      Number(res.page) !== index
    )
      throw new Error('无法确认供应商范围');
    const previous = options.size;
    const actor = String(res.actor?.id ?? '');
    if (!admin.value && (!actor || actor !== String(users.userInfo?.userId))) {
      throw new Error('供应商身份与当前会话不一致');
    }
    // self_direct 通常只有统计值。仅接受列表中同时有明确直供归属的本人 ID。
    for (const item of res.items) {
      const id = String(item?.id ?? '').trim();
      if (
        !id ||
        (id === actor && id !== String(res.self_direct?.vendor_id ?? ''))
      )
        continue;
      const name = safe(item.name || item.username || id);
      const username =
        item.username && item.username !== item.name ? safe(item.username) : '';
      const label =
        username && username !== name ? `${name} (${username})` : name;
      options.set(id, {
        label: id === actor ? `本人直供 · ${label}` : label,
        value: id,
      });
    }
    if (index * Number(res.limit) >= Number(res.total) || !res.items.length)
      break;
    if (index > 1 && options.size === previous)
      throw new Error('供应商分页异常');
  }
  return [...options.values()];
}

function changeVendor(value?: string) {
  const target = {
    path: route.path,
    query: { ...route.query, vendor_id: value || undefined },
    hash: route.hash,
  };
  transfer = {
    path: router.resolve(target).fullPath,
    identity: identity.value,
    range: range.value,
    limit: limit.value,
  };
  void router.replace(target);
}

function resetData() {
  overviewData.value = {};
  requests.value = [];
  total.value = null;
}

let revision = 0;
let previousVendor = route.query.vendor_id;
const { loading, refresh } = usePageRefresh(async (signal) => {
  // 激活、手动和全局刷新共用入口。查询在途时只追赶最后一次变化。
  while (
    !signal.aborted &&
    route.path === '/usage' &&
    pageKey === getTabKey(router.currentRoute.value) &&
    identity.value
  ) {
    if (!admin.value && !users.userInfo?.roles?.includes('vendor')) {
      denied.value = true;
      resetData();
      return;
    }
    const id = revision;
    const valid = () =>
      !signal.aborted &&
      id === revision &&
      pageKey === getTabKey(router.currentRoute.value);
    if (
      transfer?.path === route.fullPath &&
      transfer.identity === identity.value
    ) {
      range.value = transfer.range;
      limit.value = transfer.limit;
      page.value = 1;
    }
    transfer = undefined;
    const raw = route.query.vendor_id;
    if (raw !== previousVendor) {
      page.value = 1;
      previousVendor = raw;
      observedAt.value = null;
    }
    error.value = '';
    denied.value = false;
    vendorWarning.value = '';
    try {
      const options = await loadVendors(valid).catch((cause) => {
        if (valid()) vendorWarning.value = formatLoadError(cause);
        return [];
      });
      if (!valid()) continue;
      vendors.value = options;
      if (raw !== undefined && !selected.value) {
        denied.value = true;
        resetData();
        observedAt.value = null;
        return;
      }
      const params = {
        provider,
        vendor_id: selected.value?.value,
        ...timeParams(),
      };
      const [overview, list] = await Promise.all([
        uploaderApi.getUsageOverview(params, errorOptions),
        uploaderApi.listUsageRequests(
          { ...params, limit: limit.value, page: page.value },
          errorOptions,
        ),
      ]);
      if (!valid()) continue;
      if (
        !overview ||
        !Array.isArray(list?.items) ||
        overview.role !== (admin.value ? 'admin' : 'vendor') ||
        (overview.vendor_id ?? '') !== (params.vendor_id ?? '') ||
        overview.provider !== provider ||
        (params.start_date
          ? overview.start_date !== params.start_date ||
            overview.end_date !== params.end_date
          : overview.window !== params.window)
      )
        throw new Error('返回数据与查询范围不符');
      overviewData.value = overview;
      requests.value = list.items;
      total.value = numberOf(list.total);
      const time = new Date(overview.observedAt);
      partial.value = [
        overview.accountSummary,
        overview.analytics,
        overview.billingSummary,
        overview.costMetrics,
        overview.metrics,
        overview.settlements,
      ].includes(null);
      if (
        !partial.value &&
        !vendorWarning.value &&
        overview.observedAt &&
        Number.isFinite(time.getTime())
      ) {
        observedAt.value = time;
      }
    } catch (cause) {
      if (!valid()) continue;
      resetData();
      error.value = formatLoadError(cause);
    }
    return;
  }
});

// 等主请求结束后再展示辅助故障，避免先闪出筛选错误再重复报错。
const filterFailure = computed(() =>
  !loading.value && !denied.value && vendorWarning.value !== error.value
    ? vendorWarning.value
    : '',
);

function reload() {
  revision++;
  void refresh();
}
watch(identity, () => {
  resetData();
  vendors.value = [];
  observedAt.value = null;
  error.value = '';
  denied.value = false;
  range.value = createPresetTimeRange();
  limit.value = 20;
  page.value = 1;
  revision++;
  transfer = undefined;
  if (
    route.path !== '/usage' ||
    pageKey !== getTabKey(router.currentRoute.value)
  )
    return;
  if (route.query.vendor_id !== undefined) changeVendor();
  else void refresh();
});
watch(
  () => route.query.vendor_id,
  () => {
    if (
      route.path === '/usage' &&
      pageKey === getTabKey(router.currentRoute.value)
    )
      reload();
  },
);

function changeRange(value: TimeRangeFilterValue) {
  range.value = value;
  page.value = 1;
  observedAt.value = null;
  reload();
}

function numberOf(value: unknown): Amount {
  const raw = unwrapAmountValue(value);
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim()))
    return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function sum(a: Amount, b: Amount) {
  return a === null || b === null ? null : a + b;
}

// 兼容多种后端字段命名，优先读取 metrics / analytics / costMetrics / billingSummary 真实结构
const kpi = computed(() => {
  const d = overviewData.value || {};
  const metrics = d.metrics || d.analytics || {};
  const costMetrics = d.costMetrics || d.cost_metrics || {};
  const primaryCost =
    Array.isArray(costMetrics.costs) && costMetrics.costs.length > 0
      ? costMetrics.costs[0] || {}
      : {};

  const acc = d.accountSummary || d.accounts || d.account_summary || {};
  const req = d.requests || d.request_summary || {};
  const tok = d.tokens || d.token_summary || {};
  const cache = d.cache || d.cache_summary || {};
  const billing = d.billingSummary || d.billing || d.settlement || d.cost || {};

  const readyAccounts = numberOf(
    acc.ready ?? metrics.ready_accounts ?? d.ready_accounts,
  );
  const totalAccounts = numberOf(
    acc.total ?? metrics.total_accounts ?? d.total_accounts,
  );

  const successRequests = numberOf(
    metrics.succeeded ?? req.success ?? req.succeeded ?? d.success_requests,
  );
  const failedRequests = numberOf(
    metrics.failed ?? req.failed ?? req.error ?? d.failed_requests,
  );
  const totalRequests = numberOf(
    metrics.logical_requests ??
      metrics.attempts ??
      req.total ??
      d.total_requests ??
      sum(successRequests, failedRequests),
  );

  const inputTokens = numberOf(
    metrics.input_tokens ?? tok.input ?? tok.prompt_tokens ?? d.input_tokens,
  );
  const outputTokens = numberOf(
    metrics.output_tokens ??
      tok.output ??
      tok.completion_tokens ??
      d.output_tokens,
  );
  const totalTokens = numberOf(
    tok.total ?? d.total_tokens ?? sum(inputTokens, outputTokens),
  );

  const cacheRead = numberOf(
    metrics.cache_read_tokens ??
      cache.read ??
      cache.cache_read_tokens ??
      d.cache_read_tokens,
  );
  const cacheWrite = numberOf(
    metrics.cache_write_tokens ??
      cache.write ??
      cache.cache_write_tokens ??
      d.cache_write_tokens,
  );
  const rawHitRate =
    cache.hit_rate ?? metrics.cache_hit_rate ?? d.cache_hit_rate;
  const denominator = sum(inputTokens, cacheRead);
  const cacheHitRate =
    denominator === 0
      ? null
      : (numberOf(rawHitRate) ??
        (denominator && denominator > 0 && cacheRead !== null
          ? (cacheRead / denominator) * 100
          : null));

  const originalAmount = numberOf(
    primaryCost.estimated ??
      primaryCost.estimated_amount ??
      primaryCost.original ??
      metrics.estimated_cost_usd ??
      metrics.estimated_amount ??
      billing.original_amount ??
      billing.original_cost ??
      billing.estimated_amount ??
      d.original_amount,
  );
  const settlementAmount = numberOf(
    primaryCost.vendor ??
      primaryCost.vendor_amount ??
      primaryCost.settlement ??
      primaryCost.billed ??
      metrics.charged_cost_usd ??
      billing.settlement_amount ??
      billing.settled_cost ??
      billing.vendor_amount ??
      d.settlement_amount,
  );
  const hasUnsettled =
    billing.unsettled_amount !== undefined && billing.unsettled_amount !== null;
  const pendingSettlement = numberOf(
    (hasUnsettled ? billing.unsettled_amount : undefined) ??
      billing.pending ??
      billing.pending_amount ??
      costMetrics.pending ??
      d.pending_settlement,
  );
  const settlingAmount = numberOf(
    billing.settling ??
      billing.processing_amount ??
      (hasUnsettled ? billing.pending_amount : undefined) ??
      costMetrics.settling ??
      d.settling_amount,
  );
  const paidAmount = numberOf(
    billing.paid ?? billing.paid_amount ?? costMetrics.paid ?? d.paid_amount,
  );

  return {
    cacheHitRate,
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

// 兼容标量金额与上游 { currency, amount } 金额对象
function unwrapAmountValue(raw: unknown): unknown {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    return unwrapAmountValue(
      obj.amount ?? obj.value ?? obj.usd ?? obj.estimated_amount,
    );
  }
  return raw;
}

// 从请求流水记录（含嵌套 billing/cost 对象）按候选字段顺序提取首个有效标量金额
function pickRowAmount(row: Record<string, any>, keys: string[]): unknown {
  const nestedBilling =
    row.billing && typeof row.billing === 'object' ? row.billing : null;
  const nestedCost = row.cost && typeof row.cost === 'object' ? row.cost : null;
  const sources = [row, nestedBilling, nestedCost];
  for (const key of keys) {
    for (const src of sources) {
      if (!src) continue;
      const val = unwrapAmountValue(src[key]);
      if (val !== undefined) return val;
    }
  }
  return undefined;
}

function getRowOriginalCost(row: Record<string, any>): unknown {
  return pickRowAmount(row, [
    'estimated_cost',
    'estimated_amount',
    'estimated_cost_usd',
    'original_cost',
    'original_amount',
    'billed_amount',
  ]);
}

function safe(value: unknown) {
  return formatStatusMessage(value).trim() || '—';
}

const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'medium',
});
function stamp(value: unknown, short = false) {
  if (!value) return '—';
  const date = new Date(String(value));
  if (!Number.isFinite(date.getTime())) return '—';
  return clock.format(date).slice(short ? 5 : 0);
}

function duration(ms: Amount) {
  if (ms === null || ms < 0) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`;
}

function count(value: Amount) {
  return value?.toLocaleString('en-US') ?? '—';
}
const money = (digits: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const dollars = money(2);
const precise = money(4);
const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const billions = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

function UsageNumber({ amount, kind }: { amount: unknown; kind: string }) {
  const value = numberOf(amount);
  if (value === null) return '—';
  const currency = kind === 'money';
  const tip = currency ? precise.format(value) : count(value);
  const text = currency
    ? dollars.format(value)
    : (value >= 1_000_000_000 ? billions : compact).format(value);
  return h(
    ElTooltip,
    { content: tip, disabled: tip === text },
    {
      default: () =>
        h('span', { tabindex: tip === text ? undefined : 0 }, text),
    },
  );
}

const metrics = computed<Metric[]>(() => {
  const m = kpi.value;
  return [
    {
      key: 'accounts',
      label: '供给账号就绪数',
      value: count(m.readyAccounts),
      detail: `账号总数 ${count(m.totalAccounts)}`,
    },
    {
      key: 'requests',
      label: '请求数',
      value: count(m.totalRequests),
      detail: `成功 ${count(m.successRequests)} 失败 ${count(m.failedRequests)}`,
    },
    { key: 'tokens', label: 'Token 总用量', value: m.totalTokens },
    {
      key: 'cache',
      label: '缓存命中率',
      value: m.cacheHitRate === null ? '—' : `${m.cacheHitRate.toFixed(2)}%`,
    },
    {
      key: 'original',
      label: '原价金额',
      value: m.originalAmount,
      detail: '按上游标准费率折算',
    },
    {
      key: 'settlement',
      label: '结算金额',
      value: m.settlementAmount,
      detail: '按供应商结算比例计价',
    },
  ];
});

const stages = computed(
  () =>
    [
      { key: 'pending', color: 'warn', value: kpi.value.pendingSettlement },
      { key: 'settling', color: 'accent', value: kpi.value.settlingAmount },
      { key: 'paid', color: 'ok', value: kpi.value.paidAmount },
    ] as const,
);
const segments = computed(() => {
  const parts: Segment[] = [];
  for (const { key, color, value } of stages.value) {
    if (value === null || value < 0) return [];
    if (value > 0)
      parts.push({ key, label: formatStatus('settle', key), color, value });
  }
  return parts;
});
const stageTotal = computed(() =>
  segments.value.reduce((all, part) => all + part.value, 0),
);
const bills = computed<null | Row[]>(() => {
  const raw = overviewData.value.settlements;
  const list = Array.isArray(raw) ? raw : raw?.items;
  return Array.isArray(list) ? list : null;
});
const settlementHint = computed(() => {
  if (loading.value) return '';
  const hints = [];
  if (!admin.value)
    hints.push('按供应商汇总，未按时间或平台筛选', '单据仅列前 25 条');
  if (stages.value.some((s) => s.value === null))
    hints.push('部分结算数据不可用');
  return hints.join(' · ');
});

const period = computed(() => {
  if (loading.value) return '';
  const data = overviewData.value;
  const metrics = data.metrics ?? data.analytics;
  if (metrics?.from && metrics?.until) {
    return `${stamp(metrics.from)} 至 ${stamp(metrics.until)} · `;
  }
  const { start_date: start, end_date: end } = data;
  if (start && end) return start === end ? `${start} · ` : `${start} 至 ${end} · `;
  return '';
});

const tokenColumns = [
  { key: 'input_tokens', label: '输入' },
  { key: 'output_tokens', label: '输出' },
  { key: 'cache_read_tokens', label: '缓存' },
];
const rows = computed(() =>
  requests.value.map((row) => ({
    time: stamp(row.created_at || row.timestamp || row.time, true),
    account: safe(row.account_name || row.account_email || row.account_id),
    vendor: safe(row.vendor_name || row.owner_name || row.vendor_id),
    platform: formatProviderLabel(String(row.provider || provider)),
    model: safe(row.model),
    status: row.status,
    input_tokens: row.input_tokens,
    output_tokens: row.output_tokens,
    cache_read_tokens: row.cache_read_tokens ?? row.cache_tokens,
    ms: numberOf(row.duration_ms ?? row.latency_ms),
    amount: getRowOriginalCost(row),
    error: safe(
      row.error_message ||
        row.error?.message ||
        row.error ||
        row.failure_reason,
    ),
  })),
);
const showError = computed(() => rows.value.some((row) => row.error !== '—'));
const missing = computed(() =>
  Object.values(kpi.value).some((value) => value === null),
);
</script>

<template>
  <Page>
    <div class="sp-workbench-page usage" :aria-busy="loading">
      <SpPageHead
        title="供给用量"
        description="核对供给账号、请求消耗与结算进度"
        :updated-at="observedAt"
        :loading="loading"
        :stale="!!error || !!vendorWarning || partial"
        @refresh="refresh"
      >
        <template #filters>
          <fieldset :disabled="loading">
            <DateRangeShortcutsPicker
              :model-value="range"
              @change="changeRange"
            />
          </fieldset>
          <ElSelect
            v-if="canSelect"
            class="vendor"
            :model-value="selected?.value"
            filterable
            clearable
            :disabled="loading || (!!vendorWarning && !filterFailure)"
            :placeholder="filterFailure ? '供应商筛选失败' : scopeLabel"
            aria-label="选择供应商"
            :fit-input-width="false"
            no-data-text="暂无可选供应商"
            @change="changeVendor"
          >
            <template #empty>
              <div v-if="filterFailure" class="vendor-failure">
                {{ filterFailure }}
                <ElButton link type="primary" @click="refresh">重试</ElButton>
              </div>
              <div v-else class="vendor-failure">未找到匹配的供应商</div>
            </template>
            <ElOption v-if="!vendorWarning" :label="scopeLabel" value="" />
            <ElOption
              v-for="v in vendors"
              :key="v.value"
              :value="v.value"
              :label="v.label"
            />
          </ElSelect>
          <ElButton
            v-if="filterFailure"
            link
            type="primary"
            aria-label="重试供应商筛选"
            @click="refresh"
          >
            重试
          </ElButton>
        </template>
      </SpPageHead>
      <div
        v-if="selected || range.window === 'custom'"
        class="filters"
      >
        <span v-if="selected" class="sp-chip">
          <span class="truncate" :title="selected.label">{{
            selected.label
          }}</span>
          <button
            class="sp-chip__close"
            :disabled="loading"
            aria-label="移除供应商"
            @click="changeVendor()"
          >
            ×
          </button>
        </span>
        <span v-if="range.window === 'custom'" class="sp-chip">
          {{ resolveTimeRangeLabel(range) }}
          <button
            class="sp-chip__close"
            :disabled="loading"
            aria-label="移除日期区间"
            @click="changeRange(createPresetTimeRange())"
          >
            ×
          </button>
        </span>
      </div>
      <SpState
        v-if="denied"
        :mode="vendorWarning ? 'error' : 'warn'"
        :title="vendorWarning ? '供应商筛选加载失败' : '无法查询该供应商'"
        :detail="vendorWarning || '该供应商不在当前可查询范围内，或暂时无法核实权限。'"
        @retry="refresh"
      >
        <ElButton @click="changeVendor()">清除供应商筛选</ElButton>
      </SpState>
      <SpState
        v-else-if="error"
        mode="error"
        :title="vendorWarning === error ? '用量和供应商筛选加载失败' : '用量加载失败'"
        :detail="error"
        @retry="refresh"
      />
      <template v-else>
        <SpMetrics :items="metrics">
          <template #value="{ item }">
            <ElSkeletonItem v-if="loading" variant="h1" />
            <UsageNumber
              v-else-if="item.key === 'tokens'"
              kind="tokens"
              :amount="item.value"
            />
            <UsageNumber
              v-else-if="['original', 'settlement'].includes(item.key)"
              kind="money"
              :amount="item.value"
            />
            <span v-else :title="String(item.value)">{{ item.value }}</span>
          </template>
          <template #detail="{ item }">
            <ElSkeletonItem v-if="loading" />
            <template v-else-if="item.key === 'tokens'">
              输入 <UsageNumber kind="tokens" :amount="kpi.inputTokens" /> 输出
              <UsageNumber kind="tokens" :amount="kpi.outputTokens" />
            </template>
            <template v-else-if="item.key === 'cache'">
              读取 <UsageNumber kind="tokens" :amount="kpi.cacheRead" /> 写入
              <UsageNumber kind="tokens" :amount="kpi.cacheWrite" />
            </template>
            <span v-else :title="item.detail">{{ item.detail }}</span>
          </template>
        </SpMetrics>
        <SpPanel title="结算" :meta="settlementHint" flush>
          <template #tools>
            <span v-if="loading" class="sp-panel__meta">正在加载…</span>
            <template v-else>
              <span v-if="missing" class="sp-panel__meta">— 表示数据不可用或无法计算</span>
              <span
                class="sp-tag"
                :class="realtime ? 'sp-tag--warn' : 'sp-tag--neutral'"
              >
                {{ realtime ? '含实时估算' : '历史用量 · 关账状态未知' }}
              </span>
            </template>
          </template>
          <div class="summary">
            <div class="stages">
              <template v-for="(stage, index) in stages" :key="stage.key">
                <span v-if="index" class="sp-text-muted" aria-hidden="true">→</span>
                <div class="stage">
                  <i class="sp-sw" :class="`sp-c-${stage.color}`"></i>
                  {{ formatStatus('settle', stage.key) }}
                  <ElSkeletonItem v-if="loading" />
                  <template v-else>
                    <b><UsageNumber kind="money" :amount="stage.value" /></b>
                    <small>{{
                      stageTotal && stage.value !== null
                        ? `${((100 * stage.value) / stageTotal).toFixed(1)}%`
                        : '—'
                    }}</small>
                  </template>
                </div>
              </template>
            </div>
            <ElSkeletonItem v-if="loading" />
            <SpMeter v-else-if="stageTotal" :segments="segments" />
            <div v-else class="sp-stack"></div>
          </div>
          <ElTable
            v-if="loading || bills?.length"
            :data="loading ? [] : (bills ?? [])"
            aria-label="结算单"
          >
            <ElTableColumn
              label="结算单号 / 周期"
              min-width="316"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <span class="font-mono-tabular">{{
                  safe(row.period || row.settlement_no || row.id)
                }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" min-width="200">
              <template #default="{ row }">
                <SpStatusTag kind="settle" :value="row.status" />
              </template>
            </ElTableColumn>
            <ElTableColumn label="金额" align="right" min-width="200">
              <template #default="{ row }">
                <UsageNumber
                  kind="money"
                  :amount="row.amount ?? row.settlement_amount"
              />
              </template>
            </ElTableColumn>
            <ElTableColumn
              label="创建时间"
              min-width="270"
              align="right"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                {{ stamp(row.created_at || row.settled_at) }}
              </template>
            </ElTableColumn>
            <template #empty>
              <div v-for="i in 2" :key="i" class="skeleton bills">
                <ElSkeletonItem v-for="n in 4" :key="n" />
              </div>
            </template>
          </ElTable>
          <div v-else class="blank">
            {{ bills ? '暂无结算单' : '结算单数据暂不可用' }}
          </div>
        </SpPanel>

        <SpPanel
          title="请求流水"
          :meta="
            loading || total === null || (!total && admin)
              ? ''
              : `共 ${count(total)} 条`
          "
          flush
        >
          <template #tools>
            <span class="sp-panel__meta">{{ period }}北京时间 · 缓存列为读取量</span>
          </template>
          <!-- 错误列按返回内容增减，重建列布局以免沿用十列表宽。 -->
          <ElTable
            :key="showError && !loading ? 'with-error' : 'normal'"
            :data="loading ? [] : rows"
            aria-label="请求流水"
          >
            <ElTableColumn
              prop="time"
              label="请求时间"
              min-width="115"
              show-overflow-tooltip
            />
            <ElTableColumn
              prop="account"
              label="账号"
              min-width="105"
              show-overflow-tooltip
            />
            <ElTableColumn
              prop="vendor"
              label="供应商"
              min-width="95"
              show-overflow-tooltip
            />
            <ElTableColumn
              label="模型"
              :min-width="showError ? 153 : 190"
              show-overflow-tooltip
              :tooltip-formatter="({ row }) => `${row.platform} / ${row.model}`"
            >
              <template #default="{ row }">
                <span class="platform"><span class="short">{{
                    row.platform === 'Antigravity' ? 'AG' : row.platform
                  }}</span><span class="full">{{ row.platform }}</span></span>
                <span class="font-mono-tabular">{{ row.model }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" min-width="76">
              <template #default="{ row }">
                <SpStatusTag kind="request" :value="row.status" />
              </template>
            </ElTableColumn>
            <ElTableColumn
              v-for="col in tokenColumns"
              :key="col.key"
              :label="col.label"
              min-width="61"
              align="right"
            >
              <template #default="{ row }">
                <UsageNumber kind="tokens" :amount="row[col.key]" />
              </template>
            </ElTableColumn>
            <ElTableColumn align="right" min-width="77">
              <template #header>
                <ElTooltip content="超过 5 秒标为慢请求">
                  <span>耗时</span>
                </ElTooltip>
              </template>
              <template #default="{ row }">
                <span :class="{ 'sp-text-warn': row.ms > 5000 }">{{
                  duration(row.ms)
                }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="原价" min-width="69" align="right">
              <template #default="{ row }">
                <UsageNumber kind="money" :amount="row.amount" />
              </template>
            </ElTableColumn>
            <ElTableColumn
              v-if="showError && !loading"
              prop="error"
              label="错误"
              min-width="70"
              show-overflow-tooltip
            />
            <template #empty>
              <template v-if="loading">
                <div v-for="i in 10" :key="i" class="skeleton">
                  <ElSkeletonItem v-for="n in 10" :key="n" />
                </div>
              </template>
              <SpState
                v-else
                mode="empty"
                title="该时间窗暂无请求流水"
                :detail="
                  admin
                    ? '上游明细不可用时也可能返回空列表，不能据此判断没有消费。'
                    : '可扩大时间范围，查看更早的请求。'
                "
              >
                <ElButton
                  size="small"
                  @click="changeRange(createPresetTimeRange('7d'))"
                >
                  查看近 7 天
                </ElButton>
              </SpState>
            </template>
          </ElTable>
          <template v-if="!loading && total" #footer>
            <ElPagination
              :current-page="page"
              :page-size="limit"
              :page-sizes="[20, 50, 100]"
              :total="total"
              layout="total, sizes, prev, pager, next"
              @update:current-page="
                page = $event;
                reload();
              "
              @update:page-size="
                limit = $event;
                page = 1;
                reload();
              "
            />
          </template>
        </SpPanel>
      </template>
    </div>
  </Page>
</template>

<style scoped>
.usage {
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
  font-size: var(--sp-fs-body);
}
fieldset {
  min-width: 0;
  max-width: 100%;
  padding: 0;
  border: 0;
}
.vendor {
  width: 142px;
}
.vendor-failure {
  max-width: 280px;
  padding: 10px 14px;
  color: var(--sp-muted);
}
.filters {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: -4px;
  font-size: 12px;
}
.sp-chip {
  max-width: 45%;
}
.usage :deep(.sp-panel__foot) {
  justify-content: flex-end;
}
.usage :deep(.sp-metrics) {
  grid-template-columns: 0.9fr 1.1fr repeat(4, minmax(0, 1fr));
}
.usage :deep(.sp-metric__value) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.usage :deep(.sp-metric__sub) {
  color: var(--sp-fg-2);
}
.usage :deep(.el-skeleton__item) {
  background: var(--sp-skel);
  width: 75%;
}
.summary {
  padding: 12px 14px 14px;
  border-bottom: 1px solid var(--sp-line);
}
.summary > .el-skeleton__item {
  width: 100%;
  height: 10px;
}
.stages {
  display: grid;
  grid-template-columns: 1fr auto 1fr auto 1fr;
  align-items: center;
  margin-bottom: 10px;
}
.stage {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  font-size: 12px;
  color: var(--sp-fg-2);
}
.stage b {
  font-weight: 600;
  font-size: 17px;
  color: var(--sp-fg);
}
.stage small,
.platform,
.blank {
  font-size: 12px;
  color: var(--sp-muted);
}
.stage .el-skeleton__item {
  width: 32%;
}
.blank {
  text-align: center;
  line-height: 40px;
}
.platform {
  font-size: 11px;
  margin-right: 6px;
}
.full {
  display: none;
}
.usage :deep(.el-table) {
  font-size: var(--sp-fs-table);
  border-radius: 0 0 var(--sp-r-panel) var(--sp-r-panel);
}
.usage :deep(.cell) {
  white-space: nowrap;
  text-overflow: ellipsis;
}
.usage :deep(.el-table__empty-text) {
  width: 100%;
  line-height: 1.5;
}
.skeleton {
  display: grid;
  align-items: center;
  grid-template-columns: 12fr 13fr 11fr 19fr 8fr repeat(5, 7fr);
  height: 40px;
  padding: 0 12px;
  border-top: 1px solid var(--sp-line);
}
.bills {
  grid-template-columns: 32fr 20fr 20fr 28fr;
}
@container (min-width: 1320px) {
  .short {
    display: none;
  }
  .full {
    display: inline;
  }
}
@container (max-width: 1190px) {
  .usage :deep(.sp-metric) {
    padding-inline: 8px;
  }
  .usage :deep(.sp-metrics) {
    grid-template-columns: 0.8fr 1.18fr 1.06fr 1.06fr 0.92fr 0.98fr;
  }
  .usage :deep(.cell) {
    padding-inline: 6px;
  }
  .usage :deep(.sp-date-range > button) {
    padding-inline: 7px;
  }
  .usage :deep(.sp-page-head__actions) {
    gap: 6px;
  }
}
@container (max-width: 920px) {
  .usage :deep(.sp-metrics) {
    grid-auto-flow: row;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .usage :deep(.sp-panel__head),
  .usage :deep(.sp-panel__head-main),
  .stage {
    flex-wrap: wrap;
  }
  .usage :deep(.sp-panel__meta) {
    white-space: normal;
  }
}
</style>
