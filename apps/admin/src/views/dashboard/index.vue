<script setup lang="ts">
import type { PropType } from 'vue';

import type { EchartsUIType } from '@vben/plugins/echarts';

import type { Metric, Segment } from '#/components/starpivot/types';

import {
  computed,
  defineComponent,
  h,
  nextTick,
  onActivated,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { ArrowUpToLine } from '@vben/icons';
import { EchartsUI, useEcharts } from '@vben/plugins/echarts';
import { usePreferences } from '@vben/preferences';
import { useUserStore } from '@vben/stores';

import { useElementSize } from '@vueuse/core';
import {
  ElButton,
  ElSegmented,
  ElSkeleton,
  ElSkeletonItem,
  ElTable,
  ElTableColumn,
  ElTooltip,
} from 'element-plus';

import {
  formatAccountStatus,
  formatStatusMessage,
  uploaderApi,
} from '#/api/uploader';
import SpMeter from '#/components/starpivot/SpMeter.vue';
import SpMetrics from '#/components/starpivot/SpMetrics.vue';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpState from '#/components/starpivot/SpState.vue';
import { useGatewayStatus } from '#/components/starpivot/useGatewayStatus';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';

defineOptions({ name: 'UploaderDashboard' });

type Data = Record<string, unknown>;
type Amount = null | number;
type Option = Parameters<ReturnType<typeof useEcharts>['renderEcharts']>[0];

const periods = {
  '1h': '近 1 小时',
  '6h': '近 6 小时',
  today: '今日',
  yesterday: '昨日',
  '7d': '近 7 天',
  '30d': '近 30 天',
};
type Period = keyof typeof periods;
const choices = Object.entries(periods).map(([value, label]) => ({
  label,
  value,
}));
const period = ref<Period>('today');
const label = computed(() => periods[period.value]);
const longWindow = computed(() => ['7d', '30d'].includes(period.value));
const provider = 'antigravity';
const dashboard = ref<HTMLElement>();
const { width } = useElementSize(dashboard);
const mixWidth = computed(() =>
  Math.min(362, Math.max(168, Math.floor(width.value) - 800)),
);
const router = useRouter();
const userStore = useUserStore();
const user = computed(() => userStore.userInfo);
const admin = computed(() => user.value?.roles?.includes('admin'));
const role = computed(() =>
  admin.value ? 'admin' : user.value?.roles?.includes('vendor') ? 'vendor' : '',
);
const perspective = computed(() =>
  admin.value ? '管理员全局视角' : role.value ? '供应商账号视角' : '未知视角',
);
const scope = computed(() =>
  JSON.stringify([
    user.value?.userId,
    user.value?.username,
    user.value?.roles,
    user.value?.vendorLevel,
    user.value?.canManageVendors,
  ]),
);
const gateway = useGatewayStatus();
const offline = computed(
  () =>
    gateway.entries.value.find((entry) => entry.key === 'upstream')?.state ===
    'offline',
);
const snapshot = shallowRef<Data>();
const failed = ref(false);
const stale = computed(() => offline.value || failed.value);
const sampling = ref(false);
const hasLoaded = ref(false);
let active = false;
let version = 0;

function record(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Data)
    : {};
}
function rows(value: unknown) {
  return Array.isArray(value) ? value.map(record) : [];
}
function number(value: unknown): Amount {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim()))
    return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function sum(values: Amount[]) {
  return values.length && values.every((n) => n !== null)
    ? values.reduce((a, b) => a + b, 0)
    : null;
}
function count(n: Amount) {
  return n?.toLocaleString('en-US') ?? '—';
}
function money(n: Amount) {
  return n === null
    ? '—'
    : n.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
}
function compact(n: Amount, threshold = 1e6) {
  if (n === null || n < threshold) return count(n);
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(n);
}
function timeAt(raw: unknown) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return NaN;
  const n = number(raw);
  return n === null
    ? Date.parse(String(raw))
    : new Date(n < 1e12 ? n * 1000 : n).getTime();
}
function beijing(at: number) {
  return new Date(at + 8 * 3600_000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
}
const observed = computed(() => timeAt(snapshot.value?.observedAt));
const stamp = computed(() =>
  Number.isFinite(observed.value) ? beijing(observed.value).slice(-5) : '',
);

// 只保留当前身份和窗口的一份快照。切窗可抢先发起请求，旧响应不能回填。
async function sample() {
  if (!active || sampling.value || offline.value || !user.value) return;
  const id = ++version;
  sampling.value = true;
  try {
    const result = await uploaderApi.getDashboard({
      provider,
      window: period.value,
    });
    if (id !== version) return;
    const blocks = admin.value
      ? [result.poolSessions, result.analytics, result.costMetrics]
      : [
          result.poolOverview,
          result.metrics,
          result.accountSummary,
          result.costMetrics,
          result.billingSummary,
        ];
    if (
      !role.value ||
      result.role !== role.value ||
      (result.provider && result.provider !== provider)
    ) {
      snapshot.value = undefined;
      failed.value = true;
    } else if (
      blocks.some((block) =>
        Array.isArray(block)
          ? block.length > 0
          : Object.keys(record(block)).length > 0,
      )
    ) {
      snapshot.value = result;
      hasLoaded.value = true;
      failed.value = false;
    } else {
      failed.value = true;
    }
  } catch {
    if (id === version) failed.value = true;
  } finally {
    if (id === version) sampling.value = false;
  }
}
function invalidate() {
  version++;
  sampling.value = false;
}
usePageRefresh(
  () => {
    active = true;
    return sample();
  },
  () => {
    active = false;
    invalidate();
  },
);
watch(
  [scope, period],
  ([current], [previous]) => {
    if (current !== previous) hasLoaded.value = false;
    invalidate();
    snapshot.value = undefined;
    failed.value = false;
    void sample();
  },
  { flush: 'sync' },
);
watch(offline, (down) => {
  if (down) {
    invalidate();
    failed.value = true;
  } else {
    void sample();
  }
});
async function reconnect() {
  if (offline.value) await gateway.reconnect();
  else await sample();
}
function accounts(status: 'banned' | 'needs_auth') {
  void router.push({ name: 'UploaderAccounts', query: { status } });
}

const data = computed(() => snapshot.value ?? {});
const metrics = computed(() =>
  record(admin.value ? data.value.analytics : data.value.metrics),
);
const summary = computed(() =>
  record(admin.value ? metrics.value.accounts : data.value.accountSummary),
);
const poolData = computed(() =>
  admin.value ? data.value.poolSessions : data.value.poolOverview,
);
const pool = computed(() => record(poolData.value));
const rawGroups = computed(() =>
  rows(pool.value.groups ?? pool.value.items ?? poolData.value),
);
const authorized = computed(() =>
  rawGroups.value.filter(
    (g) => !g.provider || String(g.provider).toLowerCase() === provider,
  ),
);
// 管理员的今日和昨日目前都返回 24h，且 pool-sessions 没有时段参数。
const sameWindow = computed(
  () =>
    data.value.window === period.value &&
    (metrics.value.window == null || metrics.value.window === period.value),
);
const costWindow = computed(() => {
  const actual = record(data.value.costMetrics).window;
  return (
    data.value.window === period.value &&
    (actual == null || actual === period.value)
  );
});
const groupPeriod = computed(() => {
  const expected = longWindow.value ? 'today' : period.value;
  const actual =
    pool.value.window ?? (!admin.value && sameWindow.value ? expected : null);
  return actual === expected ? periods[expected] : '';
});
const unavailable = computed(
  () => '时段数据不可用' + (stamp.value ? '，实时采样 ' + stamp.value : ''),
);
const groupMeta = computed(() => {
  if (!groupPeriod.value) return unavailable.value;
  if (longWindow.value)
    return '号池不支持' + label.value + '，分组与排行显示今日数据';
  return groups.value.length + ' 个分组，按' + groupPeriod.value + '消耗排序';
});

function loadPct(value: Amount, max: Amount) {
  return value === null || !max ? null : (value / max) * 100;
}
function level(pct: number) {
  return pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok';
}
function percent(pct: number) {
  return (
    ((pct < 90 && pct >= 89.5) || (pct < 70 && pct >= 69.5)
      ? Math.floor(pct)
      : Math.round(pct)) + '%'
  );
}
function runtime(row: Data) {
  const inFlight = number(row.in_flight ?? row.active);
  const capacity = number(
    row.total_concurrency ?? row.concurrency ?? row.max_concurrency,
  );
  const cooling = number(row.cooling_accounts ?? row.cooldown ?? row.cooling);
  const ready = number(row.ready_accounts ?? row.ready);
  // 仅在上游显式确认 ready 含冷却时扣除，优先使用独立在线数。
  let online = number(row.online_accounts ?? row.available);
  if (online === null && ready !== null) {
    if (row.ready_includes_cooling === true) {
      if (cooling !== null && ready >= cooling) online = ready - cooling;
    } else if (row.ready_includes_cooling === false || cooling === 0)
      online = ready;
  }
  return {
    inFlight,
    capacity,
    cooling,
    online,
    ready,
    rpm: number(row.rpm),
    tpm: number(row.tpm),
  };
}
function perAccount(rpm: Amount, online: Amount) {
  return rpm !== null && online ? (rpm / online).toFixed(1) : '—';
}
const modelColors = [
  'gemini-3-pro-preview',
  'claude-sonnet-4-5',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'claude-opus-4-1',
  'gemini-3-flash',
  'claude-haiku-4-5',
];
function color(name: string) {
  const i = modelColors.indexOf(name);
  return (
    'm' +
    (1 + (i < 0 ? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 7 : i))
  );
}
function modelRows(row: Data) {
  return rows(row.top_models ?? row.models)
    .map((item) => {
      const name = formatStatusMessage(item.model ?? item.name).trim();
      return {
        name,
        color: color(name),
        amount: number(item.estimated_amount ?? item.cost),
        requests: number(item.requests ?? item.count),
        tokens: number(item.total_tokens ?? item.tokens),
      };
    })
    .filter((item) => item.name)
    .sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1));
}
const groups = computed(() =>
  authorized.value
    .map((row, i) => {
      const live = runtime(row);
      const amount = groupPeriod.value
        ? number(row.estimated_amount ?? row.cost)
        : null;
      const requests = groupPeriod.value
        ? number(row.requests ?? row.attempts)
        : null;
      const models = groupPeriod.value ? modelRows(row) : [];
      const modelAmount = sum(models.map((m) => m.amount));
      const partial =
        !!row.top_models ||
        modelAmount === null ||
        amount === null ||
        Math.abs(modelAmount - amount) > 1e-8 ||
        sum(models.map((m) => m.requests)) !== requests;
      const mix = models
        .filter((m) => m.amount && amount && m.amount <= amount)
        .map((m) => ({
          ...m,
          share: (m.amount! / amount!) * 100,
        }));
      return {
        ...live,
        amount,
        requests,
        models,
        partial,
        mix,
        name: formatStatusMessage(row.group ?? row.name) || '未命名分组',
        color: 'm' + (1 + (i % 7)),
        load: loadPct(live.inFlight, live.capacity),
      };
    })
    .sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1)),
);

const live = computed(() => {
  const root = runtime(
    rawGroups.value.length === authorized.value.length ? pool.value : {},
  );
  function read(key: keyof typeof root) {
    return root[key] ?? sum(groups.value.map((g) => g[key]));
  }
  const acc = runtime(summary.value);
  const inFlight = read('inFlight');
  const capacity = read('capacity');
  const online = read('online') ?? acc.online;
  const cooling = read('cooling') ?? acc.cooling;
  const ready = acc.ready ?? read('ready');
  const total = number(summary.value.total ?? summary.value.total_accounts);
  const paused = number(summary.value.paused);
  const banned = number(summary.value.banned);
  const auth = number(summary.value.needs_auth);
  const error = number(summary.value.error);
  const load = loadPct(inFlight, capacity);
  return {
    inFlight,
    capacity,
    online,
    cooling,
    ready,
    total,
    paused,
    banned,
    auth,
    error,
    load,
    rpm: read('rpm'),
    tpm: read('tpm'),
  };
});
const high = computed(() => (live.value.load ?? 0) >= 90);
const empty = computed(
  () => live.value.total === 0 && !live.value.inFlight && !live.value.online,
);
const issues = computed(() => {
  const { banned, auth } = live.value;
  return [
    banned ? count(banned) + ' 个已封禁' : '',
    auth ? count(auth) + ' 个需重新授权' : '',
  ]
    .filter(Boolean)
    .join('，');
});
const accountParts = computed(() => {
  const { online, cooling, paused, banned, auth, error } = live.value;
  const parts: [string, Amount, Segment['color']][] = [
    ['ready', online, 'ok'],
    ['cooling', cooling, 'accent'],
    ['paused', paused, 'm4'],
    ['needs_auth', auth, 'warn'],
    ['banned', banned, 'bad'],
    ['error', error, 'm4'],
  ];
  return parts.map(([key, value, color]) => ({
    key,
    value,
    color,
    label: key === 'error' ? '其他异常' : formatAccountStatus(key),
  }));
});
const segments = computed(() => {
  const parts = accountParts.value.filter(
    (p) => p.key !== 'error' || p.value !== null,
  );
  return live.value.total && sum(parts.map((p) => p.value)) === live.value.total
    ? parts.filter((p): p is Segment => !!p.value)
    : [];
});
const ranking = computed(() => {
  const map = new Map<string, ReturnType<typeof modelRows>>();
  for (const g of groups.value) {
    for (const item of g.models) {
      const items = map.get(item.name) ?? [];
      items.push(item);
      map.set(item.name, items);
    }
  }
  return [...map.entries()]
    .map(([name, items]) => ({
      name,
      color: color(name),
      requests: sum(items.map((m) => m.requests)),
      amount: sum(items.map((m) => m.amount)),
      tokens: sum(items.map((m) => m.tokens)),
    }))
    .filter((m) => m.requests !== null)
    .sort((a, b) => b.requests! - a.requests!)
    .slice(0, 8);
});
const rankingMeta = computed(() => {
  if (!groupPeriod.value) return '时段数据不可用';
  const scopeLabel = longWindow.value ? '仅统计今日' : groupPeriod.value;
  return (
    scopeLabel +
    (groups.value.some((g) => g.partial) ? '，仅已返回模型' : '，按请求数')
  );
});

const totals = computed(() => {
  const cost = record(data.value.costMetrics);
  const billing = record(data.value.billingSummary);
  const m = sameWindow.value ? metrics.value : {};
  const requests = number(m.attempts ?? m.requests);
  const succeeded = number(m.succeeded);
  const success =
    requests && succeeded !== null && succeeded <= requests
      ? ((succeeded / requests) * 100).toFixed(2) + '%'
      : '—';
  const amount = costWindow.value
    ? number(
        rows(cost.costs)[0]?.estimated ??
          cost.total_cost ??
          cost.estimated_revenue ??
          (period.value === 'today' ? billing.today_revenue : null),
      )
    : null;
  return {
    requests,
    success,
    amount,
    lifetime: number(
      billing.total_revenue ??
        billing.total_estimated ??
        billing.total_amount ??
        billing.lifetime_revenue,
    ),
  };
});
const cards = computed<Metric[]>(() => {
  const { inFlight, capacity, rpm, online, total, ready } = live.value;
  return [
    {
      key: 'load',
      label: '实时在途并发 / 容量',
      value: compact(inFlight),
      unit: '/ ' + compact(capacity),
    },
    { key: 'rpm', label: '实时吞吐', value: compact(rpm), unit: 'RPM' },
    {
      key: 'requests',
      label: label.value + '请求',
      value: compact(totals.value.requests),
    },
    {
      key: 'amount',
      label: label.value + '消耗',
      value: money(totals.value.amount),
    },
    {
      key: 'accounts',
      label:
        online === null && ready !== null ? '可调度账号（汇总）' : '可调度账号',
      value: compact(online ?? ready),
      unit: '/ ' + compact(total),
    },
  ];
});
const hints = computed<Record<string, string>>(() => ({
  load:
    '实时在途 ' +
    count(live.value.inFlight) +
    ' / 容量 ' +
    count(live.value.capacity),
  rpm: count(live.value.rpm) + ' RPM，' + count(live.value.tpm) + ' TPM',
  requests: label.value + '请求 ' + count(totals.value.requests) + ' 次',
  amount:
    label.value +
    '消耗 ' +
    money(totals.value.amount) +
    '，累计 ' +
    money(totals.value.lifetime),
  accounts: [
    '可调度汇总 ' + count(live.value.ready),
    '即时可用 ' + count(live.value.online),
    ...accountParts.value.slice(1).map((p) => p.label + ' ' + count(p.value)),
  ].join('，'),
}));
const gauge = computed(() => {
  const { capacity, inFlight, load } = live.value;
  if (!capacity || load === null) return [];
  if (!high.value && sum(groups.value.map((g) => g.inFlight)) === inFlight) {
    return groups.value.map((g) => ({
      width: (g.inFlight! / capacity) * 100,
      color: g.color,
      title: g.name + ' ' + count(g.inFlight),
    }));
  }
  return [
    { width: Math.min(load, 100), color: level(load), title: hints.value.load },
  ];
});

// 不把缺桶补为零。仅在实际返回的整点序列上预留自然日的空白时段。
function bucket(b: Data) {
  return {
    at: timeAt(b.at),
    requests: number(b.attempts ?? b.requests),
    failed: number(b.failed),
    input: number(b.input_tokens),
    cache: number(b.cache_read_tokens),
    amount: number(b.estimated_amount ?? b.estimated ?? b.total_cost),
    rpm: number(b.rpm),
  };
}
function sortedBuckets(raw: unknown) {
  return rows(raw)
    .map(bucket)
    .filter(
      (b) =>
        Number.isFinite(b.at) &&
        (!Number.isFinite(observed.value) || b.at <= observed.value),
    )
    .sort((a, b) => a.at - b.at);
}
const hour = 3600_000;
const day = 24 * hour;
function hourly(list: ReturnType<typeof sortedBuckets>, at: number) {
  if (!list.length || !Number.isFinite(at)) return list;
  const start = Math.floor((at + 8 * hour) / day) * day - 8 * hour;
  if (
    !list.every((b) => b.at >= start && b.at < start + day && b.at % hour === 0)
  )
    return list;
  const index = new Map(list.map((b) => [b.at, b]));
  return Array.from(
    { length: 24 },
    (_, i) => index.get(start + i * hour) ?? bucket({ at: start + i * hour }),
  );
}
const timeline = computed(() => {
  const list = sameWindow.value ? sortedBuckets(metrics.value.buckets) : [];
  const amounts = new Map(
    sortedBuckets(
      costWindow.value ? record(data.value.costMetrics).buckets : null,
    ).map((b) => [b.at, b.amount]),
  );
  for (const b of list) b.amount ??= amounts.get(b.at) ?? null;
  const calendar = ['today', 'yesterday'].includes(period.value);
  const points = calendar
    ? hourly(list, observed.value - (period.value === 'yesterday' ? day : 0))
    : list;
  const step = points.length > 1 ? points[1]!.at - points[0]!.at : 0;
  const uniform =
    step > 0 && points.every((b, i) => b.at === points[0]!.at + i * step);
  const grain = !uniform
    ? '按采样点'
    : step === day
      ? '按天'
      : step === hour
        ? '按小时'
        : '每 ' + count(step / 60_000) + ' 分钟';
  const labels = points.map((b) =>
    beijing(b.at).slice(step >= day ? 5 : 11, step >= day ? 10 : 16),
  );
  const current = uniform
    ? points.findIndex(
        (b) => b.at <= observed.value && observed.value < b.at + step,
      )
    : -1;
  const hasTrend = points.some((b) => b.requests !== null || b.failed !== null);
  return { points, grain, labels, current, hasTrend, uniform };
});
function cumulative(key: 'amount' | 'requests') {
  const { points, uniform } = timeline.value;
  let value = 0;
  const values: Amount[] = [];
  if (!uniform) return values;
  for (const b of points) {
    if (b.at > observed.value) values.push(null);
    else if (b[key] === null) return [];
    else values.push((value += b[key]));
  }
  return values;
}
const sparks = computed<Record<string, Amount[]>>(() => {
  const today = hourly(
    sortedBuckets(pool.value.today_rpm_buckets),
    observed.value,
  );
  const rpm =
    today.length === 24
      ? today.map((b) =>
          b.at > observed.value
            ? null
            : observed.value < b.at + hour
              ? live.value.rpm
              : b.rpm,
        )
      : [];
  return {
    requests: cumulative('requests'),
    amount: cumulative('amount'),
    rpm,
  };
});

function css(name: string) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue('--sp-' + name)
    .trim();
}
function sparkMarker(key: string) {
  const values = sparks.value[key];
  if (
    !values ||
    values.length < 2 ||
    (key !== 'rpm' && timeline.value.current < 0)
  )
    return;
  const index =
    key === 'rpm'
      ? values.findLastIndex((n) => n !== null)
      : timeline.value.current;
  return index >= 0
    ? { left: (index / (values.length - 1)) * 100 + '%' }
    : undefined;
}
function sparkOption(key: string): Option {
  const values = sparks.value[key] ?? [];
  const accent = css(key === 'amount' ? 'accent-2' : 'accent');
  return {
    animation: false,
    grid: { left: 0, right: 0, top: 2, bottom: 0 },
    xAxis: {
      type: 'category',
      show: false,
      boundaryGap: false,
      data: values.map((_, i) => i),
    },
    yAxis: { type: 'value', show: false },
    series: [
      {
        type: 'line',
        data: values,
        symbol: 'none',
        lineStyle: { width: 1.5, color: accent },
        areaStyle:
          key === 'requests' ? undefined : { color: accent, opacity: 0.12 },
      },
    ],
  };
}
function trendOption(): Option {
  const { points, labels, current } = timeline.value;
  const muted = css('muted');
  const bad = css('bad');
  const accent = css('accent');
  const peak = points.reduce(
    (best, b, i) => ((b.failed ?? 0) > (points[best]?.failed ?? 0) ? i : best),
    -1,
  );
  return {
    animation: false,
    grid: { left: 42, right: 42, top: 17, bottom: 26 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: {
        type: 'shadow',
        shadowStyle: { color: css('accent-soft') },
      },
      backgroundColor: css('surface'),
      borderColor: css('line-strong'),
      textStyle: { color: css('fg'), fontSize: 12 },
      formatter(params) {
        const b =
          points[(Array.isArray(params) ? params[0] : params)?.dataIndex ?? -1];
        if (!b || (b.requests === null && b.failed === null)) return '';
        return [
          beijing(b.at) + ' 北京时间',
          '请求数　' + count(b.requests),
          '失败数　' + count(b.failed),
          '输入 Token　' + count(b.input),
          '缓存读 Token　' + count(b.cache),
          ...(b.amount === null ? [] : ['消耗　' + money(b.amount)]),
        ].join('<br>');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: css('line') } },
      axisTick: { show: false },
      axisLabel: {
        color: muted,
        fontSize: 10,
        interval: Math.max(0, Math.ceil(points.length / 8) - 1),
      },
    },
    yAxis: [0, 1].map((side) => ({
      type: 'value' as const,
      min: 0,
      minInterval: 1,
      splitNumber: 4,
      axisLabel: {
        color: muted,
        fontSize: 10,
        formatter: (n: number) => compact(n, 1000),
      },
      splitLine: {
        show: !side,
        lineStyle: { color: css('line'), type: 'dashed' as const },
      },
    })),
    series: [
      {
        name: '请求数',
        type: 'bar',
        barWidth: '62%',
        barMaxWidth: 28,
        itemStyle: { color: accent, borderRadius: [1, 1, 0, 0] },
        data: points.map((b, i) =>
          i === current && b.requests !== null
            ? { value: b.requests, itemStyle: { opacity: 0.45 } }
            : b.requests,
        ),
      },
      {
        name: '失败数',
        type: 'line',
        yAxisIndex: 1,
        smooth: false,
        symbol: 'circle',
        symbolSize: 0,
        lineStyle: { color: bad, width: 1.6 },
        itemStyle: { color: bad },
        data: points.map((b, i) =>
          i === peak && b.failed !== null
            ? {
                value: b.failed,
                symbolSize: 7,
                label: {
                  show: true,
                  color: bad,
                  position: 'top' as const,
                  fontSize: 10,
                  formatter: count(b.failed) + ' 失败',
                },
              }
            : b.failed,
        ),
      },
    ],
  };
}
function rankingOption(): Option {
  const models = ranking.value;
  return {
    animation: false,
    grid: { left: 0, top: 0, right: 0, bottom: 0 },
    xAxis: { type: 'value', show: false, max: models[0]?.requests || 1 },
    yAxis: {
      type: 'category',
      show: false,
      inverse: true,
      data: models.map((m) => m.name),
    },
    series: [
      {
        type: 'bar',
        barWidth: 14,
        showBackground: true,
        backgroundStyle: { color: css('track'), borderRadius: 4 },
        itemStyle: { borderRadius: 4 },
        data: models.map((m) => ({
          value: m.requests!,
          itemStyle: { color: css(m.color) },
        })),
      },
    ],
  };
}
// 每个图表独立挂载，骨架、空态切换时一并释放观察器和实例。
const DashboardChart = defineComponent({
  props: {
    option: { type: Function as PropType<() => Option>, required: true },
  },
  setup(props) {
    const target = ref<EchartsUIType>();
    const { isDark } = usePreferences();
    const { renderEcharts, resize, isActive } = useEcharts(target);
    async function draw() {
      await nextTick();
      if (!isActive.value || !target.value) return;
      await renderEcharts(props.option());
      resize();
    }
    watch([snapshot, isDark], draw, { flush: 'post' });
    onMounted(draw);
    onActivated(draw);
    return () => h(EchartsUI, { ref: target, height: '100%' });
  },
});
</script>

<template>
  <Page>
    <div
      ref="dashboard"
      class="sp-workbench-page dashboard"
      :aria-busy="sampling"
    >
      <SpPageHead
        title="数据大屏"
        :description="`Antigravity 已授权分组的实时负载、吞吐与消耗，${perspective}`"
        :updated-at="stamp"
        :loading="sampling"
        :stale="stale"
        v-on="offline ? {} : { refresh: sample }"
      >
        <template #filters>
          <ElSegmented
            v-model="period"
            aria-label="时间窗"
            :options="choices"
            :disabled="
              offline || empty || (sampling && !snapshot && !hasLoaded)
            "
          />
        </template>
        <template v-if="offline" #actions>
          <ElButton disabled>刷新</ElButton>
        </template>
      </SpPageHead>
      <SpNotice
        v-if="stale"
        tone="bad"
        :title="offline ? '上游离线' : '数据刷新失败'"
      >
        <span>{{
          snapshot
            ? stamp
              ? `数据停在 ${stamp}`
              : '正在显示上次快照'
            : '暂时无法获取数据'
        }}</span>
        <template #actions>
          <ElButton
            size="small"
            :loading="gateway.reconnecting.value || sampling"
            @click="reconnect"
          >
            {{ offline ? '重新连接' : '重试' }}
          </ElButton>
        </template>
      </SpNotice>
      <SpNotice
        v-else-if="!empty && (high || issues)"
        :tone="high ? 'bad' : 'warn'"
        :title="
          high
            ? '号池接近满载'
            : live.auth === null || live.banned === null
              ? '账号需要处理'
              : `${count(live.auth + live.banned)} 个账号需要处理`
        "
      >
        <span>
          <template v-if="high">实时负载已达 {{ percent(live.load!) }}。{{
              issues ? '另有' : ''
            }}</template>
          {{ issues }}{{ issues ? '。' : ''
          }}<template v-if="!high && live.banned">封禁账号归档后不再占用号池容量。</template>
        </span>
        <template #actions>
          <ElButton v-if="live.banned" size="small" @click="accounts('banned')">
            查看封禁账号
          </ElButton>
          <ElButton
            v-if="live.auth"
            size="small"
            @click="accounts('needs_auth')"
          >
            去重新授权
          </ElButton>
        </template>
      </SpNotice>

      <ElSkeleton v-if="!snapshot && !stale" animated>
        <template #template>
          <div class="sp-stack-v">
            <div class="sp-metrics sp-metrics--first-wide">
              <div v-for="i in 5" :key="i" class="sp-metric placeholder">
                <ElSkeletonItem variant="h3" /><ElSkeletonItem
                  variant="rect"
                /><ElSkeletonItem /><ElSkeletonItem variant="rect" />
              </div>
            </div>
            <SpPanel flush class="placeholder-panel">
              <template #tools><ElSkeletonItem variant="h3" /></template>
              <div v-for="i in 4" :key="i" class="placeholder-row">
                <ElSkeletonItem v-for="n in 8" :key="n" />
              </div>
            </SpPanel>
            <div class="charts">
              <SpPanel v-for="i in 2" :key="i" class="placeholder-panel">
                <template #tools><ElSkeletonItem variant="h3" /></template>
                <ElSkeletonItem v-for="n in 2" :key="n" variant="rect" />
              </SpPanel>
            </div>
          </div>
        </template>
      </ElSkeleton>
      <SpPanel v-else-if="!snapshot">
        <SpState :mode="offline ? 'offline' : 'error'" title="暂无可用快照">
          <template #actions><span></span></template>
        </SpState>
      </SpPanel>
      <SpPanel v-else-if="empty" flush :class="{ 'sp-stale': stale }">
        <SpState
          mode="empty"
          title="号池里还没有账号"
          detail="先去交付页导入账号，导入成功后就能在这里查看负载和消耗。"
        >
          <ElButton
            type="primary"
            :disabled="stale"
            @click="router.push({ name: 'UploaderWorkbench' })"
          >
            <ArrowUpToLine :size="14" class="mr-1" />去交付
          </ElButton>
        </SpState>
      </SpPanel>
      <div v-else class="sp-stack-v" :class="{ 'sp-stale': stale }">
        <SpMetrics :items="cards" large first-wide>
          <template #value="{ item }">
            <span
              v-if="item.key === 'load' && live.load !== null"
              class="sp-tag num load-tag"
              :class="`sp-tag--${level(live.load)}`"
              >负载 {{ percent(live.load) }}</span>
            <ElTooltip
              :trigger="['hover', 'focus']"
              :content="hints[item.key]"
              placement="top"
            >
              <span tabindex="0" class="metric-value">{{ item.value
                }}<small v-if="item.unit">{{ item.unit }}</small></span>
            </ElTooltip>
          </template>
          <template #detail="{ item }">
            <template v-if="item.key === 'rpm'">
              <b>{{ compact(live.tpm, 1000) }}</b> TPM，每号
              <b>{{ perAccount(live.rpm, live.online) }}</b> RPM
            </template>
            <template v-if="item.key === 'requests'">
              {{ sameWindow ? `成功率 ${totals.success}` : '时段数据不可用' }}
            </template>
            <template v-if="item.key === 'amount'">
              累计 <b>{{ money(totals.lifetime) }}</b>
            </template>
          </template>
          <template #chart="{ item }">
            <div v-if="item.key === 'load' && gauge.length" class="gauge">
              <div class="sp-stack">
                <i
                  v-for="(part, i) in gauge"
                  :key="i"
                  :class="`sp-c-${part.color}`"
                  :style="{ width: `${part.width}%` }"
                  :title="part.title"
                ></i>
              </div>
              <div class="ticks">
                <span v-for="i in live.capacity! % 6 === 0 ? 7 : 3" :key="i">{{
                  compact(
                    ((i - 1) * live.capacity!) /
                      (live.capacity! % 6 === 0 ? 6 : 2),
                    1000,
                  )
                }}</span>
              </div>
            </div>
            <template v-else-if="item.key === 'accounts'">
              <SpMeter v-if="segments.length" :segments="segments" />
              <div
                v-else-if="live.online === null && live.ready !== null"
                class="muted"
              >
                即时可用数未确认
              </div>
              <div class="accounts muted">
                <span>冷却中 <b>{{ count(live.cooling) }}</b></span><span>已暂停 <b>{{ count(live.paused) }}</b></span><span>已封禁
                  <b class="sp-text-bad">{{ count(live.banned) }}</b></span>
              </div>
            </template>
            <div
              v-else-if="
                (sparks[item.key]?.filter((v) => v !== null).length ?? 0) > 1
              "
              class="sp-metric__chart"
            >
              <DashboardChart :option="() => sparkOption(item.key)" />
              <i
                v-if="sparkMarker(item.key)"
                :style="sparkMarker(item.key)"
                class="spark-marker"
              ></i>
            </div>
          </template>
        </SpMetrics>

        <SpPanel title="授权分组" flush>
          <template #tools>
            <span class="muted">{{ groupMeta }}</span>
          </template>
          <ElTable
            v-if="groups.length"
            :data="groups"
            aria-label="授权分组"
            :tooltip-options="{ placement: 'top-start' }"
            show-overflow-tooltip
          >
            <ElTableColumn label="分组" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">
                <ElTooltip
                  trigger="focus"
                  placement="top-start"
                  :content="row.name"
                  :popper-style="{
                    maxWidth: '320px',
                    overflowWrap: 'anywhere',
                  }"
                >
                  <strong class="group-name" tabindex="0">
                    <i class="sp-sw" :class="`sp-c-${row.color}`"></i>{{ row.name }}
                  </strong>
                </ElTooltip>
              </template>
            </ElTableColumn>
            <ElTableColumn label="在线 / 冷却中" min-width="94" align="right">
              <template #default="{ row }">
                {{ count(row.online) }} /
                <small>{{ count(row.cooling) }}</small>
              </template>
            </ElTableColumn>
            <ElTableColumn label="实时在途 / 容量" min-width="192">
              <template #default="{ row }">
                <div class="load">
                  <span>{{ count(row.inFlight) }}
                    <small>/ {{ count(row.capacity) }}</small></span>
                  <SpMeter :value="row.inFlight" :max="row.capacity" />
                  <span
                    v-if="row.load !== null"
                    class="sp-tag num"
                    :class="`sp-tag--${level(row.load)}`"
                    >{{ percent(row.load) }}</span>
                </div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="实时 RPM" min-width="84" align="right">
              <template #default="{ row }">
                <b>{{ row.rpm?.toFixed(1) ?? '—' }}</b>
              </template>
            </ElTableColumn>
            <ElTableColumn label="每号 RPM" min-width="84" align="right">
              <template #default="{ row }">
                {{ perAccount(row.rpm, row.online) }}
              </template>
            </ElTableColumn>
            <ElTableColumn
              :label="`${groupPeriod}请求`"
              min-width="98"
              align="right"
            >
              <template #default="{ row }">
                {{ compact(row.requests) }}
              </template>
            </ElTableColumn>
            <ElTableColumn
              :label="`${groupPeriod}消耗`"
              min-width="104"
              align="right"
            >
              <template #default="{ row }">
                <b>{{ money(row.amount) }}</b>
              </template>
            </ElTableColumn>
            <ElTableColumn
              label="模型分布（按消耗）"
              :min-width="mixWidth"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <ElTooltip
                  :trigger="['hover', 'focus']"
                  v-if="row.mix.length"
                  placement="top"
                  :show-after="100"
                >
                  <template #content>
                    <div class="break-all max-w-xs">
                      <div v-for="m in row.mix" :key="m.name">
                        {{ m.name }} · {{ m.share.toFixed(1) }}% ·
                        {{ money(m.amount) }}
                      </div>
                      <div v-if="row.partial">仅展示已返回模型</div>
                    </div>
                  </template>
                  <div class="sp-mix" tabindex="0">
                    <div class="sp-stack">
                      <i
                        v-for="m in row.mix"
                        :key="m.name"
                        :class="`sp-c-${m.color}`"
                        :style="{ width: `${m.share}%` }"
                      ></i>
                    </div>
                    <div class="sp-mix__legend">
                      <span v-for="m in row.mix.slice(0, 4)" :key="m.name"><i class="sp-sw" :class="`sp-c-${m.color}`"></i><span>{{ m.name }}</span>{{ Math.round(m.share) }}%</span>
                    </div>
                  </div>
                </ElTooltip>
                <span v-else>—</span>
              </template>
            </ElTableColumn>
          </ElTable>
          <SpState v-else mode="empty" compact title="暂无授权分组数据" />
        </SpPanel>

        <div class="charts">
          <SpPanel title="请求与失败趋势">
            <template #tools>
              <div class="legend muted" v-if="timeline.hasTrend">
                <span><i class="sp-sw sp-c-accent"></i> 请求数</span>
                <span><i class="line"></i> 失败数</span>
                <span>{{ label }}，{{ timeline.grain }}，北京时间</span>
              </div>
            </template>
            <div v-if="timeline.hasTrend" class="trend">
              <DashboardChart :option="trendOption" />
              <span
                v-if="timeline.current >= 0"
                class="now"
                :style="{
                  left: `calc(42px + (100% - 84px) * ${(timeline.current + 0.5) / timeline.points.length})`,
                }"
                >{{ stamp }}</span>
            </div>
            <SpState
              v-else
              mode="empty"
              compact
              :title="sameWindow ? '暂无趋势数据' : '时段数据不可用'"
            />
          </SpPanel>
          <SpPanel title="模型请求排行" class="rank-panel">
            <template #tools>
              <span class="muted">{{ rankingMeta }}</span>
            </template>
            <div
              v-if="ranking.length"
              class="ranking"
              :style="{ height: `${ranking.length * 28}px` }"
            >
              <div class="bars"><DashboardChart :option="rankingOption" /></div>
              <ElTooltip
                v-for="m in ranking"
                :trigger="['hover', 'focus']"
                :popper-style="{ maxWidth: '360px', overflowWrap: 'anywhere' }"
                :key="m.name"
                :content="`${m.name} · ${count(m.requests)} 次 · ${money(m.amount)} · 总 Token ${count(m.tokens)}`"
              >
                <div class="rank" tabindex="0">
                  <span>{{ m.name }}</span><span><b>{{ compact(m.requests) }}</b>
                    {{ money(m.amount) }}</span>
                </div>
              </ElTooltip>
            </div>
            <SpState
              v-else
              mode="empty"
              compact
              :title="groupPeriod ? '暂无模型请求数据' : '时段数据不可用'"
            />
          </SpPanel>
        </div>
      </div>
    </div>
  </Page>
</template>

<style scoped>
.dashboard {
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
}
.dashboard [tabindex='0']:focus-visible {
  outline: 2px solid var(--sp-accent);
  outline-offset: 1px;
}
.dashboard :deep(.el-segmented.is-disabled .el-segmented__item-selected) {
  background: var(--sp-surface-2);
}
.muted,
.legend {
  color: var(--sp-muted);
  font-size: 12px;
}
.dashboard :deep(.el-segmented) {
  --el-segmented-item-selected-bg-color: var(--sp-surface);
  --el-segmented-item-selected-color: var(--sp-fg);
  background: var(--sp-surface-2);
  border: 1px solid var(--sp-line);
  font-size: 12px;
}
.dashboard :deep(.el-segmented__item) {
  padding: 0 11px;
}
.dashboard :deep(.el-segmented__item-selected) {
  box-shadow: inset 0 0 0 1px var(--sp-line-strong);
}
.dashboard :deep(.el-alert__content),
.dashboard :deep(.el-alert__description) {
  display: flex;
  flex-direction: row;
  font-size: 13px;
  align-items: center;
  gap: 8px;
  flex: 1;
  margin: 0;
  padding: 0;
  flex-wrap: wrap;
}
.dashboard :deep(.el-alert__icon) {
  font-size: 16px;
  width: 16px;
}
.dashboard :deep(.el-alert__title) {
  font-weight: 600;
}
.dashboard :deep(.el-alert__description > span:first-child) {
  flex: 1;
}
.dashboard :deep(.el-alert__description .el-button) {
  margin: 0;
  flex: none;
}
.dashboard :deep(.sp-alert) {
  padding: 10px 14px;
  min-height: 50px;
}
.dashboard :deep(.sp-metric) {
  position: relative;
  min-height: 141px;
}
.dashboard :deep(.sp-metric__sub:empty) {
  display: none;
}
.dashboard :deep(.sp-metric__sub b),
.accounts b,
.rank b {
  color: var(--sp-fg);
  font-family: var(--sp-font-num);
}
.metric-value,
.rank span,
.sp-mix__legend span span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.load-tag {
  position: absolute;
  right: max(16px, 100% - 280px);
  top: 14px;
  letter-spacing: normal;
}
.accounts,
.ticks,
.legend,
.load,
.rank,
.sp-mix__legend > span {
  display: flex;
  align-items: center;
  gap: 6px;
}
.accounts,
.ticks,
.rank {
  justify-content: space-between;
}
.accounts {
  margin-top: 4px;
  max-width: 220px;
  gap: 2px;
  white-space: nowrap;
}
.gauge {
  position: relative;
  margin: 10px 4px 0;
  max-width: 330px;
}
.gauge .sp-stack {
  height: 7px;
}
.gauge::after {
  position: absolute;
  top: -4px;
  left: 90%;
  width: 1px;
  height: 15px;
  content: '';
  background: var(--sp-bad);
}
.ticks {
  margin-top: 3px;
  padding-top: 7px;
  color: var(--sp-muted);
  font: 10px var(--sp-font-num);
  background: repeating-linear-gradient(
      to right,
      var(--sp-muted) 0 1px,
      transparent 1px calc(100% / 12)
    )
    top / 100% 3px no-repeat;
}
.dashboard :deep(.el-table .cell) {
  line-height: 18px;
  padding: 0 10px;
  white-space: nowrap;
  font-family: var(--sp-font-num);
}
.dashboard :deep(.el-table td.el-table__cell) {
  height: 52px;
}
.dashboard :deep(.el-table__inner-wrapper::before) {
  display: none;
}
.dashboard :deep(.el-table) {
  border-radius: 0 0 var(--sp-r-panel) var(--sp-r-panel);
}
.dashboard :deep(.el-table small) {
  font-size: 11px;
  color: var(--sp-fg-2);
}
.sp-metric__chart {
  position: relative;
}
.spark-marker {
  position: absolute;
  inset-block: 0;
  border-left: 1px dashed var(--sp-line-strong);
  pointer-events: none;
}
.group-name {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  font: 600 13px var(--sp-font);
}
.group-name i {
  margin-right: 7px;
}
.load > span:first-child {
  min-width: 64px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.load .sp-mix {
  flex: 1;
}
.load :deep(.sp-bar) {
  height: 6px;
  border-radius: 1px;
}
.sp-mix__legend {
  line-height: 16px;
}
.sp-mix__legend > span {
  min-width: 0;
  gap: 4px;
}
.sp-mix__legend span span,
.rank span:first-child {
  font-family: var(--sp-font-mono);
}
@container (width < 650px) {
  .sp-mix__legend > span:nth-child(4) {
    display: none;
  }
}
@container (width < 470px) {
  .sp-mix__legend > span:nth-child(3) {
    display: none;
  }
}
@container (width < 310px) {
  .sp-mix__legend > span:nth-child(2) {
    display: none;
  }
}
.charts {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  gap: var(--sp-gap);
}
.legend {
  gap: 12px;
}
.line {
  display: inline-block;
  width: 12px;
  height: 2px;
  background: var(--sp-bad);
  vertical-align: middle;
}
.trend {
  aspect-ratio: 640/250;
  position: relative;
}
.now {
  position: absolute;
  inset-block: 17px 26px;
  border-left: 1px dashed var(--sp-muted);
  font: 10px var(--sp-font-num);
  padding-left: 3px;
  color: var(--sp-muted);
  pointer-events: none;
}
.ranking {
  --name: min(35%, 160px);
  --value: min(36%, 138px);
  position: relative;
  display: flex;
  flex-direction: column;
  font-size: 12px;
  margin-top: 4px;
}
.rank {
  flex: 1;
  z-index: 1;
  min-height: 0;
}
.rank span:first-child {
  max-width: calc(var(--name) - 6px);
}
.rank span:last-child {
  max-width: calc(var(--value) - 4px);
  color: var(--sp-fg-2);
  font-family: var(--sp-font-num);
}
.bars {
  position: absolute;
  inset: 0 var(--value) 0 var(--name);
}
.dashboard :deep(.el-empty__image) {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  background: var(--sp-surface-2);
  border: 1px solid var(--sp-line);
  border-radius: 50%;
}
.dashboard :deep(.el-empty__image svg) {
  fill: none;
  width: 20px;
  height: 20px;
}
.placeholder-panel :deep(.sp-panel__tools) {
  width: 40%;
}
.placeholder-panel :deep(.sp-panel__head) {
  justify-content: flex-start;
}
.placeholder-panel :deep(.el-skeleton__rect) {
  height: 120px;
}
.placeholder-row {
  display: grid;
  grid-template-columns: 13fr 8fr 18fr 6fr 7fr 9fr 10fr 24fr;
  gap: 24px;
  padding: 20px 12px;
}
.placeholder-row :deep(.el-skeleton__item) {
  height: 10px;
}
.placeholder {
  padding: 14px 16px 12px;
  justify-content: space-between;
  gap: 4px;
}
.placeholder :deep(.el-skeleton__h3) {
  width: 40%;
}
.placeholder :deep(.el-skeleton__rect) {
  width: 60%;
  height: 26px;
}
@container (width >= 1418px) {
  .charts {
    grid-template-columns: 820px minmax(0, 1fr);
  }
}
@container (width > 1160px) {
  .rank-panel,
  .rank-panel :deep(.sp-panel__body) {
    display: flex;
    flex-direction: column;
  }
  .rank-panel :deep(.sp-panel__body),
  .ranking {
    flex: 1;
  }
}
@container (width < 1060px) {
  .dashboard :deep(.sp-metrics--lg .sp-metric) {
    padding-inline: 10px;
  }
  .accounts {
    font-size: 11px;
  }
  .load-tag {
    right: 10px;
  }
  .rank {
    font-size: 11px;
  }
  .legend {
    gap: 6px;
  }
}
@container (width < 940px) {
  .charts {
    grid-template-columns: minmax(0, 1fr);
  }
  .dashboard :deep(.sp-metrics) {
    grid-auto-flow: row;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  }
}
</style>
