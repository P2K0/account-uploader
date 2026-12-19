<script lang="ts" setup>
import type { Action, Choice } from '#/components/starpivot/types';

import { computed, nextTick, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { Plus, Search } from '@vben/icons';
import { useUserStore } from '@vben/stores';

import { useElementSize } from '@vueuse/core';
import {
  ElButton,
  ElDescriptions,
  ElDescriptionsItem,
  ElDialog,
  ElInput,
  ElMessage,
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
  formatAccountStatus,
  formatProviderLabel,
  formatProxyStatus,
  formatStatusMessage,
  uploaderApi,
} from '#/api/uploader';
import SpBatchBar from '#/components/starpivot/SpBatchBar.vue';
import SpColumns from '#/components/starpivot/SpColumns.vue';
import SpConfirm from '#/components/starpivot/SpConfirm.vue';
import SpDrawer from '#/components/starpivot/SpDrawer.vue';
import SpFilterBar from '#/components/starpivot/SpFilterBar.vue';
import SpMeter from '#/components/starpivot/SpMeter.vue';
import SpMetrics from '#/components/starpivot/SpMetrics.vue';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpRowActions from '#/components/starpivot/SpRowActions.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpStatusTabs from '#/components/starpivot/SpStatusTabs.vue';
import SpStatusTag from '#/components/starpivot/SpStatusTag.vue';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';
import { usePoolBadge } from '#/components/starpivot/usePoolBadge';

defineOptions({ name: 'UploaderAccounts' });

type Row = Record<string, any>;
const provider = 'antigravity';
const statuses = ['', 'ready', 'paused', 'needs_auth', 'banned', 'archived'];
const COLUMNS_STORAGE_KEY = 'uploader:accounts:visible-columns:v1';

const COLUMN_OPTIONS = [
  { key: 'platform', label: '平台 / 类型' },
  { key: 'quota', label: '实时配额 / 负载' },
  { key: 'groupProxy', label: '分组 / 代理' },
  { key: 'revenue', label: '今日 / 累计收益' },
  { key: 'error', label: '异常信息' },
  { key: 'updatedAt', label: '更新时间' },
] as const;

const defaults = ['quota', 'groupProxy', 'revenue', 'error'];
function loadSavedColumns(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(COLUMNS_STORAGE_KEY) || 'null');
    if (Array.isArray(saved)) {
      const valid = COLUMN_OPTIONS.filter(({ key }) => saved.includes(key)).map(({ key }) => key);
      if (valid.length || !saved.length) return valid;
    }
  } catch {
    /* 本地存储不可用时使用默认列 */
  }
  return [...defaults];
}
const visibleColumns = ref(loadSavedColumns());
watch(
  visibleColumns,
  (val) => {
    try {
      localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify(val));
    } catch {
      // 忽略本地存储写入异常
    }
  },
  { deep: true },
);

const APPEALED_STORAGE_KEY = 'sp_appealed_accounts_v1';
const appealedAccountIds = ref<string[]>(loadAppealedIds());

function loadAppealedIds(): string[] {
  try {
    const raw = localStorage.getItem(APPEALED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function isAppealed(id: unknown): boolean {
  return appealedAccountIds.value.includes(String(id ?? ''));
}

const route = useRoute();
const router = useRouter();
const badge = usePoolBadge();
const users = useUserStore();
const scope = computed(() => {
  const user = users.userInfo;
  return user && user.roles?.some((role) => role === 'admin' || role === 'vendor')
    ? JSON.stringify([user.userId, user.username, user.roles, user.vendorLevel])
    : '';
});
const active = ref(false);
const status = ref('');
const archived = computed(() => status.value === 'archived');
const counts = ref<Record<string, null | number>>({});
const tabs = computed<Choice[]>(() =>
  statuses.map((key) => ({
    key,
    label: key ? formatAccountStatus(key) : '全部',
    count: counts.value[key],
    tone: key === 'needs_auth' ? 'warn' : key === 'banned' ? 'bad' : undefined,
    disabled: saving.value,
  })),
);
const readyRatio = computed(() => {
  const all = counts.value[''];
  const ready = counts.value.ready;
  return all && ready != null ? ((ready / all) * 100).toFixed(1) + '%' : '—';
});

const filter = reactive({ q: '', account_type: '', group: '' });
const search = ref('');
const groupInput = ref('');
const groups = ref<string[]>([]);
const groupError = ref('');
const groupLoading = ref(false);
const page = ref(1);
const limit = ref(20);
const total = ref(0);
const updatedAt = ref<Date | null>(null);
const loading = ref(false);
const error = ref('');
const items = ref<Row[]>([]);
const summary = ref<Row>({});
const table = ref<{ clearSelection: () => void }>();
const selection = ref<Row[]>([]);
const saving = ref(false);
const busy = computed(() => saving.value || loading.value || !!error.value);
const drawer = ref(false);
const detailId = ref('');
const detail = computed(() => items.value.find((row) => String(row.id) === detailId.value));
const dialog = ref('');
const targets = ref<Row[]>([]);
const batch = ref(false);
const proxyId = ref('');
const proxySelect = ref<InstanceType<typeof ElSelect>>();
const proxyLoading = ref(false);
const proxyError = ref('');
const proxies = ref(new Map<string, Row>());
const notes = new Map<string, string>();
const appealNote = ref('');
const marked = ref(false);
const target = computed(() => targets.value[0]);
const frame = ref<HTMLElement>();
const { width } = useElementSize(computed(() => (active.value ? frame.value : undefined)));
// 默认列合计 996px，宽屏优先把增量分给异常、分组和代理。
const extra = computed(() =>
  Math.max(
    0,
    width.value -
      996 -
      (visibleColumns.value.includes('platform') ? 108 : 0) -
      (visibleColumns.value.includes('updatedAt') ? 115 : 0),
  ),
);
function columnWidth(base: number, share: number) {
  return base + Math.floor(extra.value * share);
}

function clearSelection() {
  table.value?.clearSelection();
  selection.value = [];
}
function clearFilters() {
  search.value = groupInput.value = filter.q = filter.group = filter.account_type = '';
}
function syncStatusFromRoute() {
  const raw = route.query.status;
  return setStatus(typeof raw === 'string' && statuses.includes(raw) ? raw : '');
}
function setStatus(next: string) {
  if (next === status.value) return false;
  status.value = next;
  if (archived.value) clearFilters();
  page.value = 1;
  return true;
}
function selectStatus(key: string) {
  // Vben 以完整路由为缓存键。页内切档保留搜索草稿及已提交的筛选。
  if (setStatus(key)) void loadList();
}
function applySearch() {
  filter.q = search.value.trim();
  if (!groups.value.length) filter.group = groupInput.value.trim();
  changePage(1);
}
function resetFilters() {
  clearFilters();
  if (status.value) selectStatus('');
  else changePage(1);
}
function changePage(value: number, size = limit.value) {
  page.value = size === limit.value ? value : 1;
  limit.value = size;
  void loadList();
}

function safe(value: unknown) {
  return formatStatusMessage(value).replace(/[^\s/@:]+:[^\s/@]+@/g, '[已隐藏]@');
}
function address(raw: unknown) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  try {
    const url = new URL(text.includes('://') ? text : 'http://' + text);
    return url.host
      ? (text.includes('://') ? url.protocol + '//' : '') +
          (text.includes('@') ? '••••@' : '') +
          url.host
      : '';
  } catch {
    return '';
  }
}
function proxyInfo(row: Row) {
  const id = String(row.proxy_pool_id || row.proxy_id || row.proxy?.id || row.proxy || '');
  const node = proxies.value.get(id);
  if (node) return node;
  const endpoint = address(
    row.proxy?.masked_address || row.proxy?.address || (id.includes(':') ? id : ''),
  );
  return {
    name: row.proxy?.name
      ? safe(row.proxy.name)
      : endpoint || (id && !/[:@]/.test(id) ? safe(id) : '默认代理'),
    address: '',
  };
}
function proxyText(row: Row) {
  const node = proxyInfo(row);
  return [node.name, node.address].filter(Boolean).join(' · ');
}

// 同因故障由主列表优先报告。打开换代理时，代理提示随控件移入弹窗。
const auxiliaryErrors = computed(() => {
  if (archived.value) return [];
  const reasons = new Set([groupError.value, proxyError.value]);
  reasons.delete('');
  if (dialog.value === 'proxy') reasons.delete(proxyError.value);
  return [...reasons].map((reason) => {
    const group = reason === groupError.value;
    const proxy = reason === proxyError.value;
    const controls = [group && '分组筛选', proxy && '代理选择'].filter(Boolean).join('、');
    return { reason, group, proxy, controls };
  });
});
const listError = computed(() => {
  const shared = auxiliaryErrors.value.find((item) => item.reason === error.value);
  return shared ? `账号列表、${shared.controls}加载失败。${error.value}` : error.value;
});
const separateErrors = computed(() =>
  auxiliaryErrors.value.filter((item) => item.reason !== error.value),
);

let groupVersion = 0;
let listVersion = 0;
let countVersion = 0;
let proxyVersion = 0;
async function loadProxies() {
  const version = ++proxyVersion;
  proxyLoading.value = true;
  const nodes = new Map<string, Row>();
  try {
    for (let n = 1; ; n++) {
      const result = await uploaderApi.listProxies({ page: n, limit: 100 }, { silentError: true });
      if (version !== proxyVersion) return;
      const list: Row[] = Array.isArray(result) ? result : (result.items ?? []);
      const previous = nodes.size;
      for (const node of list) {
        if (node.id == null) continue;
        const id = String(node.id);
        const host = address(node.masked_address || node.address || node.url || node.endpoint);
        const name = safe(node.name || node.label || id);
        nodes.set(id, {
          id,
          revision: node.revision,
          name,
          address: host,
          status: node.status,
          label: [formatProxyStatus(node.status), name, host].filter(Boolean).join(' · '),
        });
      }
      if (nodes.size === previous || !(nodes.size < result.total)) break;
    }
    proxies.value = nodes;
    proxyError.value = '';
  } catch (cause) {
    if (version === proxyVersion) proxyError.value = formatLoadError(cause);
  } finally {
    if (version === proxyVersion) proxyLoading.value = false;
  }
}
async function retryProxySelection() {
  await loadProxies();
  await nextTick();
  if (active.value && dialog.value === 'proxy' && !proxyError.value) proxySelect.value?.focus();
}
async function loadGroups() {
  const version = ++groupVersion;
  groupLoading.value = true;
  try {
    const data = await uploaderApi.getOptions({ silentError: true });
    if (version !== groupVersion) return;
    const names = (list: unknown): string[] =>
      Array.isArray(list)
        ? list.filter((g): g is string => typeof g === 'string' && !!g.trim() && safe(g) === g)
        : [];
    const scoped = names(data.groups_by_provider?.[provider]);
    groups.value = scoped.length ? scoped : names(data.groups);
    groupError.value = '';
  } catch (cause) {
    if (version === groupVersion) groupError.value = formatLoadError(cause);
  } finally {
    if (version === groupVersion) groupLoading.value = false;
  }
}
async function loadCounts() {
  const version = ++countVersion;
  const options = { silentError: true };
  await Promise.all(
    statuses.map(async (key) => {
      let value = null;
      try {
        const result =
          key === 'archived'
            ? await uploaderApi.listArchivedAccounts({ page: 1, limit: 1 }, options)
            : await uploaderApi.listAccounts(
                { provider, status: key, page: 1, limit: 1, include_runtime: '0', include_revenue: '0' },
                options,
              );
        if (Number.isSafeInteger(result.total) && result.total >= 0) value = result.total;
      } catch {
        /* 计数不可用时不拿命中数代替 */
      }
      if (version === countVersion) counts.value[key] = value;
    }),
  );
}

async function loadList(reset = true) {
  if (!scope.value || !active.value) return;
  const version = ++listVersion;
  clearSelection();
  if (reset) {
    // 新筛选没有可沿用的快照，不显示上一组条件的成功时间。
    updatedAt.value = null;
    items.value = [];
    summary.value = {};
    total.value = 0;
    drawer.value = false;
    dialog.value = '';
  }
  error.value = '';
  loading.value = true;
  try {
    const params = { page: page.value, limit: limit.value };
    // 由列表内的错误态或快照提示提供重试入口。
    const options = { silentError: true };
    const result = archived.value
      ? await uploaderApi.listArchivedAccounts(params, options)
      : await uploaderApi.listAccounts(
          { ...params, ...filter, provider, status: status.value },
          options,
        );
    if (version !== listVersion) return;
    if (!Array.isArray(result?.items) || !Number.isSafeInteger(result.total) || result.total < 0)
      throw new Error('账号列表响应不完整');
    const last = Math.max(1, Math.ceil(result.total / limit.value));
    if (page.value > last) {
      page.value = last;
      return await loadList();
    }
    items.value = result.items;
    total.value = result.total;
    summary.value = result.summary ?? result.billing_summary ?? {};
    if (!detail.value) drawer.value = false;
    updatedAt.value = new Date();
  } catch (e) {
    if (version === listVersion)
      error.value = formatLoadError(e);
  } finally {
    if (version === listVersion) loading.value = false;
  }
}
function refreshPage(reset = false) {
  if (!scope.value || !active.value) return;
  return Promise.all([
    loadList(reset),
    loadCounts(),
    loadGroups(),
    loadProxies(),
    badge.refresh(),
  ]);
}
function stop() {
  active.value = false;
  groupVersion++;
  listVersion++;
  countVersion++;
  proxyVersion++;
  loading.value = proxyLoading.value = groupLoading.value = false;
  clearSelection();
}
usePageRefresh(async () => {
  const changed = !active.value && syncStatusFromRoute();
  active.value = true;
  if (!saving.value) await refreshPage(changed);
}, stop);

watch(
  scope,
  () => {
    const wasActive = active.value;
    stop();
    active.value = wasActive;
    counts.value = {};
    items.value = [];
    groups.value = [];
    groupError.value = proxyError.value = '';
    targets.value = [];
    proxies.value.clear();
    notes.clear();
    clearFilters();
    page.value = 1;
    updatedAt.value = null;
    total.value = 0;
    summary.value = {};
    error.value = appealNote.value = proxyId.value = detailId.value = dialog.value = '';
    drawer.value = false;
    void refreshPage(true);
  },
  { flush: 'sync' },
);
watch(
  () => route.query.status,
  () => {
    if (active.value && route.path === '/accounts' && syncStatusFromRoute()) void loadList();
  },
);

function numeric(value: unknown): null | number {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}
function amount(value: unknown) {
  const num = numeric(value);
  return num == null
    ? '—'
    : '$' +
        num.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
}
function precise(value: unknown, archive = false) {
  const num = numeric(value);
  if (num == null) return '—';
  if (!archive && (num === 0 || Math.abs(num) >= 0.01)) return amount(num);
  return (
    '$' +
    num.toLocaleString('en-US', {
      minimumFractionDigits: 4,
      maximumFractionDigits: 20,
    })
  );
}
function revenue(row: Row, period: 'today' | 'total') {
  const raw = row.revenue?.[period + '_revenue'] ?? row.revenue?.[period];
  const vendor = numeric(raw?.vendor_amount);
  const billed = numeric(raw?.billed_amount);
  const value =
    vendor != null && vendor > 0
      ? vendor
      : billed != null && billed > 0
        ? billed
        : numeric(raw?.estimated_amount ?? raw);
  const requests = numeric(raw?.requests);
  return {
    value,
    tip:
      precise(value) + (requests == null ? '' : ' · ' + requests.toLocaleString('en-US') + ' 次'),
  };
}
function revenueTip(row: Row) {
  return '今日 ' + revenue(row, 'today').tip + '，累计 ' + revenue(row, 'total').tip;
}
function requests(row: Row) {
  return numeric(row.requests ?? row.total_requests ?? row.usage?.requests);
}
function cost(row: Row) {
  return numeric(row.estimated_amount ?? row.total_estimated_amount ?? row.usage?.estimated_amount);
}
function compact(value: null | number) {
  return value == null
    ? '—'
    : value.toLocaleString('en-US', {
        notation: 'compact',
        maximumFractionDigits: 1,
      });
}
function sum(read: (row: Row) => null | number) {
  const values = items.value.map(read).filter((n) => n != null);
  return values.length ? values.reduce((n, v) => n + v, 0) : null;
}
const metrics = computed(() => {
  if (archived.value) {
    const hits = requests(summary.value);
    const spent = cost(summary.value) ?? numeric(summary.value.total_amount);
    const count = hits ?? sum(requests);
    const value = spent ?? sum(cost);
    return [
      { label: '归档账号', value: updatedAt.value ? total.value : '—' },
      {
        label: hits == null ? '本页请求' : '累计请求',
        value: compact(count) + ' 次',
        tip: count?.toLocaleString('en-US'),
      },
      {
        label: spent == null ? '本页历史消耗' : '历史消耗',
        value: amount(value),
        tip: precise(value, true),
      },
    ];
  }
  const today = sum((row) => revenue(row, 'today').value);
  const lifetime = sum((row) => revenue(row, 'total').value);
  return [
    { label: '可调度占比', value: readyRatio.value },
    { label: '本页今日跑量', value: amount(today), tip: precise(today) },
    { label: '本页累计收益', value: amount(lifetime), tip: precise(lifetime) },
  ];
});

function accountName(row: Row) {
  return safe(row.name || row.email || row.id);
}
function accountTip(row: Row) {
  return [accountName(row), safe(row.email), 'ID ' + safe(row.id)].filter(Boolean).join(' · ');
}
function groupText(row: Row) {
  return Array.isArray(row.groups) ? row.groups.map(safe).join('、') || '—' : '—';
}
function typeText(row: Row) {
  return row.account_type === 'bridge'
    ? '容器'
    : row.account_type === 'direct'
      ? '直连'
      : row.account_type
        ? '未知'
        : '—';
}
function tier(row: Row) {
  return safe(
    row.subscription_tier ?? row.tier ?? row.plan ?? row.runtime?.subscription_tier,
  ).trim();
}
function reason(row: Row) {
  return safe(
    row.last_error ||
      row.error_message ||
      row.error ||
      row.runtime?.last_error ||
      row.runtime?.error,
  );
}
function helpQuery(row: Row) {
  const text = reason(row);
  return /429/.test(text)
    ? '429'
    : /invalid_grant/i.test(text) || row.status === 'needs_auth'
      ? 'invalid_grant'
      : row.status === 'banned'
        ? '封禁'
        : undefined;
}
function dateText(value: unknown, short = false) {
  if (!value) return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '—';
  const text = date.toLocaleString('sv-SE', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
  });
  return short ? text.slice(5, 16) : text;
}
function getWindowPct(row: Record<string, any>, windowKey: '5h' | '7d'): null | number {
  const rt = row.runtime || {};
  const windows = row.quota_windows || rt.quota_windows || rt.windows || {};
  const target =
    windowKey === '5h'
      ? (windows['5h'] ?? windows.five_hour ?? rt.five_hour_pct ?? rt.quota_5h_pct)
      : (windows['7d'] ?? windows.weekly ?? windows.seven_day ?? rt.weekly_pct ?? rt.quota_7d_pct);
  if (typeof target === 'number' && Number.isFinite(target)) {
    return Math.max(0, Math.min(100, Math.round(target)));
  }
  if (target && typeof target === 'object') {
    const pct = target.remaining_pct ?? target.remaining_percent ?? target.pct;
    if (typeof pct === 'number' && Number.isFinite(pct)) {
      return Math.max(0, Math.min(100, Math.round(pct)));
    }
  }
  return null;
}

function quotaTone(value: number) {
  return value <= 25 ? 'sp-c-bad' : value <= 60 ? 'sp-c-warn' : 'sp-c-ok';
}
function load(row: Row) {
  const value = numeric(row.runtime?.active_requests ?? row.runtime?.in_flight);
  const max = numeric(row.concurrency);
  return {
    value,
    max,
    text:
      value != null && value >= 0 && max != null && max > 0
        ? Math.min(100, Math.round((value / max) * 100)) + '%'
        : '—',
  };
}
function windows(row: Row) {
  return [
    { label: '5 小时', value: getWindowPct(row, '5h') },
    { label: '周限', value: getWindowPct(row, '7d') },
  ].filter((item) => item.value != null);
}
function overview(row: Row) {
  const pct = numeric(row.runtime?.remaining_pct);
  const rpm = numeric(row.runtime?.rpm);
  return pct != null
    ? '剩余配额 ' + pct + '%'
    : rpm != null
      ? 'RPM ' + rpm
      : row.runtime
        ? ''
        : '暂无实时状态';
}
function quotaTip(row: Row) {
  const { value, max } = load(row);
  const fields = windows(row).map((w) => w.label + '剩余 ' + w.value + '%');
  return [
    '在途 ' + (value ?? '—') + ' / 并发 ' + (max ?? '—'),
    ...(fields.length ? fields : [overview(row)]),
  ]
    .filter(Boolean)
    .join('　');
}
function cooldown(row: Row) {
  const until = row.cooldown_until ?? row.runtime?.cooldown_until;
  if (
    !until ||
    !(
      row.cooling === true ||
      row.in_cooldown === true ||
      row.runtime?.cooling === true ||
      row.runtime?.in_cooldown === true
    )
  )
    return '';
  const minutes = Math.ceil(
    (Date.parse(until) - (updatedAt.value?.getTime() ?? Date.now())) / 60000,
  );
  return minutes > 0 ? '冷却中 · ' + minutes + ' 分钟后恢复' : '';
}

function normalizeModelEntry(name: string, raw: Row) {
  const remaining = numeric(raw.remaining ?? raw.quota_remaining);
  const limitValue = numeric(raw.limit ?? raw.quota_limit);
  const percent =
    numeric(raw.remaining_pct ?? raw.remaining_percent ?? raw.quota_pct) ??
    (remaining != null && limitValue != null && limitValue > 0
      ? Math.round((remaining / limitValue) * 100)
      : null);
  const until = raw.cooldown_until || raw.retry_after_at || raw.cooldown_at;
  const seconds = numeric(raw.cooldown_seconds) ?? 0;
  const cooling =
    raw.cooling ||
    raw.in_cooldown ||
    raw.cooldown ||
    seconds > 0 ||
    (until && Date.parse(until) > Date.now());
  const exhausted = raw.exhausted || raw.is_exhausted || percent === 0 || remaining === 0;
  const disabled = raw.available === false || raw.disabled === true;
  const rate = [
    numeric(raw.rpm) == null ? '' : numeric(raw.rpm) + ' RPM',
    numeric(raw.tpm) == null ? '' : numeric(raw.tpm) + ' TPM',
  ];
  const time = until ? dateText(until) : raw.reset_at ? dateText(raw.reset_at) : '';
  return {
    name: safe(name),
    rate: rate.filter(Boolean).join(' · ') || '—',
    percent,
    remainingText: percent != null ? percent + '%' : (remaining ?? '—'),
    label: exhausted ? '配额耗尽' : cooling ? '冷却中' : disabled ? '不可用' : '可用',
    tone: exhausted ? 'bad' : cooling ? 'accent' : disabled ? 'neutral' : 'ok',
    time,
    when: until
      ? time.slice(11, 16) + ' 恢复'
      : seconds > 0
        ? seconds + ' 秒'
        : raw.reset_at
          ? time.slice(11, 16) + ' 重置'
          : safe(raw.cooldown_reason) || '—',
  };
}

const normalizedModelRows = computed(() => {
  const row = detail.value;
  if (!row) return [];

  const source =
    row.model_quotas ||
    row.models ||
    row.runtime?.model_quotas ||
    row.runtime?.models ||
    row.quota?.models ||
    row.extra?.models;

  if (!source) return [];

  if (Array.isArray(source)) {
    return source
      .filter((item) => item && typeof item === 'object')
      .map((item: Record<string, any>, idx: number) =>
        normalizeModelEntry(String(item.model || item.name || item.id || `模型-${idx + 1}`), item),
      );
  }

  if (typeof source === 'object') {
    return Object.entries(source as Record<string, any>).map(([key, value]) =>
      normalizeModelEntry(
        key,
        value && typeof value === 'object' ? (value as Record<string, any>) : { remaining: value },
      ),
    );
  }

  return [];
});

const primary: Record<string, Action> = {
  ready: { key: 'pause', label: '暂停' },
  paused: { key: 'resume', label: '启用' },
  needs_auth: { key: 'auth', label: '重新授权' },
  banned: { key: 'appeal', label: '申诉' },
};
const batchActions: Action[] = [
  { key: 'resume', label: '恢复调度' },
  { key: 'pause', label: '暂停调度' },
  { key: 'auth', label: '重新授权' },
  { key: 'probe', label: '测配额' },
  { key: 'proxy', label: '换代理' },
  { key: 'archive', label: '归档' },
  { key: 'delete', label: '删除', danger: true },
];
function menu(row: Row, inside = false): Action[] {
  const banned = row.status === 'banned';
  return [
    { key: 'probe', label: '测配额' },
    { key: 'proxy', label: '换代理' },
    { key: 'detail', label: '查看明细', disabled: inside },
    ...(banned ? [{ key: 'resume', label: '启用' }] : []),
    { key: 'archive', label: banned ? '归档（建议）' : '归档' },
    { key: 'delete', label: '删除', danger: true },
  ];
}
const confirms: Record<string, { label: string; description: string }> = {
  delete: {
    label: '删除',
    description: '删除后无法恢复。若只想释放号池容量并保留历史计费记录，请改用归档。',
  },
  archive: {
    label: '归档',
    description: '账号将移入只读的已归档列表，不再占用号池容量，历史计费记录仍保留。',
  },
  pause: {
    label: '暂停调度',
    description: '暂停后，这些账号将不再接收新请求。需要时可重新启用。',
  },
};
const confirmation = computed(() => confirms[dialog.value]);
const cancelButton = ref<InstanceType<typeof ElButton>>();
let drawerTrigger: HTMLElement | null = null;
let dialogTrigger: HTMLElement | null = null;
let menuTrigger: HTMLElement | undefined;
function rememberMenu(event: Event) {
  const el = (event.target as HTMLElement).closest<HTMLElement>('button');
  menuTrigger = el?.closest('.el-dropdown') ? el : undefined;
}
function returnFocus(element: HTMLElement | null) {
  if (active.value && element?.isConnected) element.focus({ preventScroll: true });
}
function proxyEscape(event: KeyboardEvent) {
  if ((event.target as HTMLElement).getAttribute('aria-expanded') !== 'false') return;
  event.stopPropagation();
  if (!saving.value) dialog.value = '';
}
function openDetails(row: Row, trigger?: HTMLElement) {
  if (archived.value || busy.value) return;
  drawerTrigger = trigger ?? (document.activeElement as HTMLElement);
  detailId.value = String(row.id);
  drawer.value = true;
}
function rowClick(row: Row, column: null | Row, event: MouseEvent) {
  if (!column || column.type === 'selection' || column.label === '操作') return;
  openDetails(
    row,
    (event.target as HTMLElement).closest('tr')?.querySelector('.account-name') as HTMLElement,
  );
}
function command(key: string, row?: Row) {
  if (busy.value || archived.value || !active.value || !scope.value) return;
  const list = row ? [row] : [...selection.value];
  if (
    !list.length ||
    list.some((item) => !items.value.includes(item) || item.id == null || item.id === '')
  )
    return;
  // 菜单项传送到 body 并在选择后隐藏，焦点应回到打开它的按钮。
  const fromMenu = row && (key === 'detail' || key === 'archive' || key === 'delete' ||
    (key === 'proxy' && !document.activeElement?.closest('.details')));
  const trigger = (fromMenu && menuTrigger) || (document.activeElement as HTMLElement);
  menuTrigger = undefined;
  if (key === 'detail' && row) {
    openDetails(row, trigger);
    return;
  }
  targets.value = list;
  batch.value = !row;
  dialogTrigger = trigger;
  if (key === 'proxy') {
    proxyId.value = '';
    if (!proxyLoading.value && !proxyError.value) void loadProxies();
  } else if (key === 'appeal' && row) {
    marked.value = isAppealed(row.id);
    appealNote.value = notes.get(String(row.id)) ?? '';
  } else if (!confirms[key]) {
    void execute(key);
    return;
  }
  dialog.value = key;
}
function buildGoogleAppealUrl(email?: string, mode: 'authuser' | 'login' = 'login'): string {
  const formUrl = 'https://support.google.com/accounts/contact/suspended';
  if (!email) return formUrl;
  if (mode === 'authuser') {
    return `${formUrl}?authuser=${encodeURIComponent(email)}`;
  }
  return `https://accounts.google.com/AccountChooser?Email=${encodeURIComponent(email)}&continue=${encodeURIComponent(formUrl)}`;
}

const appealEmail = computed(() => safe(target.value?.email || target.value?.name));
const appealLink = computed(() => buildGoogleAppealUrl(appealEmail.value));
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success('已复制到剪贴板');
  } catch {
    ElMessage.warning('无法访问剪贴板，请手动复制');
  }
}
function saveAppeal() {
  if (dialog.value !== 'appeal' || !target.value || !active.value || archived.value) return;
  const id = String(target.value.id);
  const next = new Set(loadAppealedIds());
  if (marked.value) next.add(id);
  else next.delete(id);
  try {
    localStorage.setItem(APPEALED_STORAGE_KEY, JSON.stringify([...next]));
    appealedAccountIds.value = [...next];
    notes.set(id, appealNote.value);
    dialog.value = '';
    ElMessage.success('申诉记录已更新');
  } catch {
    ElMessage.error('本地存储不可用，未保存申诉记录');
  }
}

async function runControlledFrontendBatch<T>(
  list: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<{
  errors: Array<{ error: string }>;
  failed: number;
  succeeded: number;
}> {
  let index = 0;
  let succeeded = 0;
  let failed = 0;
  const errors: Array<{ error: string }> = [];

  async function next() {
    while (index < list.length) {
      const current = list[index++];
      if (current === undefined) continue;
      try {
        await worker(current);
        succeeded += 1;
      } catch (err) {
        failed += 1;
        errors.push({
          error: err instanceof Error ? safe(err.message) : '执行失败',
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, () => next()));
  return { errors, failed, succeeded };
}

async function write(key: string, list: Row[], identity: string): Promise<Row> {
  const versioned = list.map((row) => ({
    id: String(row.id),
    revision: row.revision ?? 0,
  }));
  const { id, revision } = versioned[0]!;
  // 原客户端声明 ids，Nest 批量处理器另从 items 读取逐项版本。
  const payload = { ids: list.map((row) => row.id), items: versioned };
  switch (key) {
    case 'pause':
    case 'resume': {
      const next = key === 'pause' ? 'paused' : 'ready';
      if (batch.value)
        return uploaderApi.batchUpdateAccountStatus({
          ...payload,
          status: next,
        });
      await uploaderApi.patchAccountStatus(id, { status: next, revision });
      break;
    }
    case 'auth': {
      if (batch.value) return uploaderApi.batchRefreshAccountAuth(payload);
      await uploaderApi.refreshAccountAuth(id, { revision });
      break;
    }
    case 'archive': {
      return uploaderApi.bulkArchiveAccounts(versioned);
    }
    case 'delete': {
      if (batch.value) return uploaderApi.batchDeleteAccounts(payload);
      await uploaderApi.deleteAccount(id, { revision });
      break;
    }
    case 'probe':
    case 'proxy': {
      const node = proxies.value.get(proxyId.value);
      if (key === 'proxy' && !node) throw new Error('请重新选择代理节点');
      return runControlledFrontendBatch(versioned, 5, async (item) => {
        if (scope.value !== identity) throw new Error('身份已切换，已跳过');
        if (key === 'probe') await uploaderApi.probeAccountQuota(item.id);
        else if (node)
          await uploaderApi.assignAccountProxy(item.id, {
            proxy_id: node.id,
            proxy_revision: node.revision,
            revision: item.revision,
          });
      });
    }
    default:
      throw new Error('未知操作');
  }
  return { succeeded: 1, failed: 0 };
}
async function execute(key: string) {
  const list = [...targets.value];
  const identity = scope.value;
  if (!identity || !list.length || busy.value || archived.value || !active.value) return;
  saving.value = true;
  const label = batchActions.find((a) => a.key === key)?.label ?? '操作';
  try {
    const result = await write(key, list, identity);
    if (scope.value !== identity) return;
    const failures: Row[] =
      result?.results?.filter((r: Row) => r.ok === false) ?? result?.errors ?? [];
    const failed = numeric(result?.failed) ?? failures.length;
    const succeeded = numeric(result?.succeeded) ?? list.length - failed;
    const message = safe(failures[0]?.error);
    if (failed)
      ElMessage.warning(
        label +
          '完成，成功 ' +
          succeeded +
          ' 个，失败 ' +
          failed +
          ' 个' +
          (message ? '（' + message + '）' : ''),
      );
    else ElMessage.success(label + '成功，共 ' + succeeded + ' 个账号');
  } catch (e) {
    if (scope.value === identity)
      ElMessage.error(label + '失败，' + (e instanceof Error ? safe(e.message) : '请核对最新状态'));
  } finally {
    if (scope.value === identity) {
      dialog.value = '';
      clearSelection();
      // 冲突和部分失败同样回读，不能以本地推测替代服务端状态。
      void badge.invalidate();
      await refreshPage();
    }
    saving.value = false;
  }
}
</script>

<template>
  <Page>
    <div class="sp-workbench-page accounts">
      <SpPageHead
        title="账号池"
        :loading="loading"
        :updated-at="loading && !items.length ? null : updatedAt"
        :stale="!!error"
      >
        <template #titleExtra>
          <p class="sp-page-desc">查看账号状态、实时配额与收益，处理授权异常和封禁账号。</p>
          <div class="summary">
            <ElSkeletonItem v-if="loading && !items.length" variant="text" style="width: 280px" />
            <template v-else v-for="(metric, i) in metrics" :key="metric.label">
              <span v-if="i === 1 && !archived" class="sp-filterbar__sep"></span>
              <span :title="metric.tip">
                {{ metric.label }}
                <b>{{ metric.value }}</b>
              </span>
            </template>
          </div>
        </template>
        <template v-if="!archived" #actions>
          <ElButton type="primary" @click="router.push('/uploader')">
            <Plus :size="14" class="mr-1" />
            录入账号
          </ElButton>
        </template>
      </SpPageHead>
      <SpPanel flush aria-label="账号列表">
        <SpStatusTabs
          :model-value="status"
          :items="tabs"
          archive-key="archived"
          @change="selectStatus"
        />
        <div v-if="archived" class="archive-note">
          <SpNotice
            tone="accent"
            title="已归档账号不占用号池容量，只读。历史计费数据仍保留。"
            :closable="false"
          />
        </div>
        <SpFilterBar v-else :busy="saving" :total="updatedAt ? total : undefined">
          <ElInput
            v-model="search"
            style="width: 240px"
            aria-label="搜索名称 / 邮箱 / ID"
            clearable
            placeholder="搜索名称 / 邮箱 / ID"
            @keyup.enter="applySearch"
            @clear="applySearch"
          >
            <template #prefix><Search :size="14" /></template>
          </ElInput>
          <ElSelect
            v-model="filter.account_type"
            aria-label="类型"
            style="width: 120px"
            placeholder="全部"
            @change="changePage(1)"
          >
            <template #prefix>类型</template>
            <ElOption label="全部" value="" />
            <ElOption label="直连" value="direct" />
            <ElOption label="容器" value="bridge" />
          </ElSelect>
          <ElSelect
            v-if="groups.length"
            v-model="filter.group"
            aria-label="分组"
            style="width: 120px"
            placeholder="全部"
            @change="changePage(1)"
          >
            <template #prefix>分组</template>
            <ElOption label="全部" value="" />
            <ElOption v-for="group in groups" :key="group" :label="group" :value="group" />
          </ElSelect>
          <ElInput
            v-else
            v-model="groupInput"
            aria-label="分组"
            clearable
            placeholder="分组名"
            style="width: 120px"
            @keyup.enter="applySearch"
            @clear="applySearch"
          />
          <ElButton @click="applySearch">查询</ElButton>
          <template #right>
            <SpColumns
              v-model="visibleColumns"
              :options="COLUMN_OPTIONS"
              @reset="visibleColumns = [...defaults]"
            >
              <template #trigger>
                <ElButton>
                  <span class="columns-icon"></span>
                  显示列
                  <span class="muted ml-1">{{ visibleColumns.length }}/6</span>
                </ElButton>
              </template>
            </SpColumns>
          </template>
        </SpFilterBar>
        <SpNotice
          v-for="issue in separateErrors"
          :key="issue.reason"
          tone="warn"
          :title="`${issue.controls}加载失败。${issue.reason}`"
          :closable="false"
        >
          <template #actions>
            <ElButton v-if="issue.group" link type="primary" :loading="groupLoading" @click="loadGroups">
              重试分组筛选
            </ElButton>
            <ElButton v-if="issue.proxy" link type="primary" :loading="proxyLoading" @click="loadProxies">
              重试代理选择
            </ElButton>
          </template>
        </SpNotice>
        <SpNotice
          v-if="error && items.length"
          tone="warn"
          :title="listError"
          retryable
          :closable="false"
          @retry="refreshPage()"
        />
        <div ref="frame" class="table-frame">
          <ElTable
            :key="archived ? 'history' : 'pool'"
            ref="table"
            :data="items"
            row-key="id"
            :class="{ pool: !archived }"
            :aria-busy="loading"
            @selection-change="selection = $event"
            @row-click="rowClick"
          >
            <ElTableColumn
              v-if="!archived"
              type="selection"
              width="40"
              align="center"
              :selectable="() => !busy"
            />
            <ElTableColumn
              label="账号"
              :min-width="archived ? 250 : columnWidth(182, 0.15)"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <div :title="accountTip(row)">
                  <div class="identity">
                    <b v-if="archived" class="line">{{ accountName(row) }}</b>
                    <button
                      v-else
                      type="button"
                      class="account-name line"
                      @click.stop="openDetails(row, $event.currentTarget as HTMLElement)"
                    >
                      {{ accountName(row) }}
                    </button>
                    <span v-if="archived || tier(row)" class="sp-tag sp-tag--outline">
                      {{ archived ? formatProviderLabel(row.provider) : tier(row) }}
                    </span>
                  </div>
                  <span class="line muted">{{ safe(row.email || row.id) }}</span>
                </div>
              </template>
            </ElTableColumn>
            <template v-if="!archived">
              <ElTableColumn
                v-if="visibleColumns.includes('platform')"
                label="平台 / 类型"
                min-width="108"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  {{ formatProviderLabel(row.provider) }}
                  <span class="line muted">{{ typeText(row) }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="状态" :min-width="columnWidth(152, 0.07)" show-overflow-tooltip>
                <template #default="{ row }">
                  <SpStatusTag kind="account" :value="row.status" />
                  <span v-if="isAppealed(row.id)" class="sp-tag sp-tag--outline ml-1">已申诉</span>
                  <span v-if="cooldown(row)" class="line cooling">{{ cooldown(row) }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="visibleColumns.includes('quota')"
                label="实时配额 / 负载"
                :min-width="columnWidth(150, 0.14)"
                align="right"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  <div :title="quotaTip(row)">
                    <span v-if="!windows(row).length" class="line muted">{{ overview(row) }}</span>
                    <div v-if="windows(row).length || row.runtime" class="sp-meter-list">
                      <template v-for="w in windows(row)" :key="w.label">
                        <small>{{ w.label }}</small>
                        <span class="sp-bar">
                          <i :class="quotaTone(w.value!)" :style="{ width: `${w.value}%` }"></i>
                        </span>
                        <span>{{ w.value }}%</span>
                      </template>
                      <small>负载</small>
                      <SpMeter :value="load(row).value" :max="load(row).max" />
                      <span>{{ load(row).text }}</span>
                    </div>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="visibleColumns.includes('groupProxy')"
                label="分组 / 代理"
                :min-width="columnWidth(126, 0.17)"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  <div :title="`${groupText(row)} · ${proxyText(row)}`">
                    <span class="line">
                      <i
                        v-if="row.groups?.length"
                        class="sp-sw mr-1"
                        :class="`sp-c-m${(Math.max(0, groups.indexOf(row.groups[0])) % 7) + 1}`"
                      ></i>
                      {{ groupText(row) }}
                    </span>
                    <span class="line muted">
                      {{ proxyInfo(row).name }}
                      <span v-if="proxyInfo(row).address" class="address">
                        · {{ proxyInfo(row).address.split('@').pop() }}
                      </span>
                    </span>
                  </div>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="visibleColumns.includes('revenue')"
                label="今日 / 累计收益"
                :min-width="columnWidth(116, 0.12)"
                align="right"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  <ElTooltip :content="revenueTip(row)">
                    <div class="money">
                      <b class="line">{{ amount(revenue(row, 'today').value) }}</b>
                      <span class="line muted">{{ amount(revenue(row, 'total').value) }}</span>
                    </div>
                  </ElTooltip>
                </template>
              </ElTableColumn>
            </template>
            <ElTableColumn
              v-if="archived || visibleColumns.includes('error')"
              :label="archived ? '异常原因' : '异常信息'"
              :min-width="archived ? 320 : columnWidth(112, 0.35)"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <span
                  :class="
                    archived || !reason(row)
                      ? 'muted'
                      : row.status === 'needs_auth'
                        ? 'warn'
                        : row.status === 'banned'
                          ? 'sp-danger'
                          : ''
                  "
                >
                  {{ reason(row) || '—' }}
                </span>
              </template>
            </ElTableColumn>
            <template v-if="archived">
              <ElTableColumn
                label="历史消耗金额"
                min-width="180"
                align="right"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  <ElTooltip
                    :content="`${precise(cost(row), true)} · ${requests(row) ?? '—'} 次请求`"
                  >
                    <div class="money">
                      {{ amount(cost(row)) }}
                      <span class="line muted">{{ compact(requests(row)) }} 次请求</span>
                    </div>
                  </ElTooltip>
                </template>
              </ElTableColumn>
              <ElTableColumn label="归档时间" min-width="184" align="right" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ dateText(row.archived_at || row.deleted_at || row.updated_at) }}
                </template>
              </ElTableColumn>
            </template>
            <template v-else>
              <ElTableColumn
                v-if="visibleColumns.includes('updatedAt')"
                label="更新时间"
                min-width="115"
                align="right"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  <span :title="dateText(row.updated_at || row.created_at)">
                    {{ dateText(row.updated_at || row.created_at, true) }}
                  </span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="操作" fixed="right" align="right" width="118">
                <template #default="{ row }">
                  <div @click.stop>
                    <SpRowActions
                      @focusin="rememberMenu"
                      @click.capture="rememberMenu"
                      :primary="primary[row.status]"
                      :class="{ reauth: row.status === 'needs_auth' }"
                      :busy="busy"
                      :items="menu(row)"
                      @command="command($event, row)"
                    />
                  </div>
                </template>
              </ElTableColumn>
            </template>
            <template #empty>
              <div v-if="loading" class="loading-rows">
                <div v-for="i in 10" :key="i">
                  <ElSkeletonItem v-for="j in 6" :key="j" variant="text" />
                </div>
              </div>
              <SpState v-else-if="error" mode="error" :detail="listError" @retry="refreshPage()" />
              <SpState
                v-else
                mode="empty"
                :title="archived ? '暂无归档账号' : '没有符合条件的账号'"
              >
                <ElButton
                  v-if="!archived && (status || filter.q || filter.group || filter.account_type)"
                  @click="resetFilters"
                >
                  清除筛选
                </ElButton>
              </SpState>
            </template>
          </ElTable>
        </div>
        <template v-if="total" #footer>
          <ElPagination
            class="ml-auto"
            size="small"
            :disabled="busy"
            :current-page="page"
            :page-size="limit"
            :page-sizes="[20, 50, 100]"
            :total="total"
            layout="total, sizes, prev, pager, next"
            @current-change="changePage"
            @size-change="changePage(1, $event)"
          />
        </template>
      </SpPanel>
      <SpBatchBar
        v-if="!archived"
        :count="selection.length"
        :actions="batchActions"
        :pending="busy"
        @command="command($event)"
        @clear="clearSelection"
      />
    </div>

    <template v-if="active && !archived">
      <SpDrawer
        v-if="detail"
        v-model="drawer"
        title="账号明细"
        :busy="saving"
        @closed="returnFocus(drawerTrigger)"
      >
        <template #header>
          <div class="detail-title">
            <div class="identity">
              <h2 class="line" :title="accountName(detail)">
                {{ accountName(detail) }}
              </h2>
              <SpStatusTag kind="account" :value="detail.status" />
              <span v-if="isAppealed(detail.id)" class="sp-tag sp-tag--outline">已申诉</span>
            </div>
            <span class="muted line" :title="accountTip(detail)">
              {{ safe(detail.email) }} · ID {{ safe(detail.id) }}
            </span>
          </div>
          <SpRowActions
            @focusin="rememberMenu"
            @click.capture="rememberMenu"
            :primary="primary[detail.status]"
            :items="menu(detail, true)"
            :busy="busy"
            @command="command($event, detail)"
          />
        </template>
        <div class="details">
          <section>
            <h3>基本信息</h3>
            <ElDescriptions :column="2" size="small">
              <ElDescriptionsItem label="平台 / 类型">
                {{ formatProviderLabel(detail.provider) }} ·
                {{ typeText(detail) }}
              </ElDescriptionsItem>
              <ElDescriptionsItem label="分组">
                {{ groupText(detail) }}
              </ElDescriptionsItem>
              <ElDescriptionsItem label="代理" :span="2">
                {{ proxyText(detail) }}
                <ElButton link type="primary" :disabled="busy" @click="command('proxy', detail)">
                  更换
                </ElButton>
              </ElDescriptionsItem>
              <ElDescriptionsItem label="创建时间">
                {{ dateText(detail.created_at) }}
              </ElDescriptionsItem>
              <ElDescriptionsItem label="更新时间">
                {{ dateText(detail.updated_at || detail.created_at) }}
              </ElDescriptionsItem>
            </ElDescriptions>
          </section>
          <section>
            <h3>
              实时配额
              <small class="muted">{{ quotaTip(detail) }}</small>
            </h3>
            <ElTable v-if="normalizedModelRows.length" :data="normalizedModelRows" class="models">
              <ElTableColumn label="模型 / 速率" min-width="162" show-overflow-tooltip>
                <template #default="{ row }">
                  <span class="line" :title="row.name">{{ row.name }}</span>
                  <span class="line muted" :title="row.rate">{{ row.rate }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="剩余配额" align="right" width="90" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.remainingText }}
                  <span v-if="row.percent != null" class="sp-bar">
                    <i :class="quotaTone(row.percent)" :style="{ width: `${row.percent}%` }"></i>
                  </span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="可用状态" width="92" show-overflow-tooltip>
                <template #default="{ row }">
                  <span class="sp-tag" :class="`sp-tag--${row.tone}`">{{ row.label }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="冷却 / 重置" width="110" align="right" show-overflow-tooltip>
                <template #default="{ row }">
                  <span :title="row.time">{{ row.when }}</span>
                  <span class="line muted">— 次</span>
                </template>
              </ElTableColumn>
            </ElTable>
            <SpState v-else mode="empty" title="暂无模型配额明细" compact>
              <ElButton :disabled="busy" @click="command('probe', detail)">测配额</ElButton>
            </SpState>
          </section>
          <section>
            <h3>收益</h3>
            <SpMetrics
              :items="[
                {
                  key: 'today',
                  label: '今日收益',
                  value: amount(revenue(detail, 'today').value),
                },
                {
                  key: 'total',
                  label: '累计收益',
                  value: amount(revenue(detail, 'total').value),
                },
              ]"
              :title="revenueTip(detail)"
            />
          </section>
          <section>
            <h3>
              最近异常
              <ElButton v-if="reason(detail)" link type="primary" @click="copy(reason(detail))">
                复制
              </ElButton>
            </h3>
            <p>{{ reason(detail) || '暂无异常记录' }}</p>
            <ElButton
              v-if="reason(detail)"
              link
              type="primary"
              @click="router.push({ path: '/faq', query: { q: helpQuery(detail) } })"
            >
              在常见问题里查找 ↗
            </ElButton>
          </section>
        </div>
        <template #footer>
          <ElButton :disabled="saving" @click="drawer = false">关闭</ElButton>
        </template>
      </SpDrawer>
      <SpConfirm
        :model-value="!!confirmation"
        :title="`${confirmation?.label ?? ''} ${targets.length} 个账号？`"
        :description="confirmation?.description ?? ''"
        :names="targets.slice(0, 3).map((r) => safe(r.email) || accountName(r))"
        danger
        :busy="saving"
        @opened="cancelButton?.$el.focus()"
        @cancel="dialog = ''"
        @closed="returnFocus(dialogTrigger)"
      >
        <template #footer>
          <ElButton ref="cancelButton" :disabled="saving" @click="dialog = ''">取消</ElButton>
          <ElButton
            :type="dialog === 'delete' ? 'danger' : 'primary'"
            :loading="saving"
            :disabled="busy"
            @click="execute(dialog)"
          >
            确认{{ confirmation?.label }}
          </ElButton>
        </template>
      </SpConfirm>
      <ElDialog
        :model-value="dialog === 'proxy'"
        :title="batch ? '批量更换代理' : '更换代理'"
        width="520px"
        class="sp-dialog"
        top="min(96px,12vh)"
        append-to-body
        destroy-on-close
        :show-close="!saving"
        :close-on-click-modal="!saving"
        :close-on-press-escape="!saving"
        @opened="proxySelect?.focus()"
        @close="dialog = ''"
        @closed="returnFocus(dialogTrigger)"
      >
        <div class="proxy-body" @keydown.esc.capture="proxyEscape">
          <p v-if="batch">已选 {{ targets.length }} 个账号，将统一使用所选代理节点。</p>
          <template v-else-if="target">
            <p>{{ accountTip(target) }}</p>
            <p>当前代理 {{ proxyText(target) }}</p>
          </template>
          <label>选择代理</label>
          <SpNotice
            v-if="proxyError"
            tone="warn"
            :title="proxyError === error ? '代理选择加载失败，请重试。' : `代理选择加载失败。${proxyError}`"
            :closable="false"
          >
            <template #actions>
              <ElButton link type="primary" :loading="proxyLoading" @click="retryProxySelection">
                重试代理选择
              </ElButton>
            </template>
          </SpNotice>
          <ElSelect
            ref="proxySelect"
            v-model="proxyId"
            automatic-dropdown
            filterable
            aria-label="选择代理"
            placeholder="搜索节点名称或地址"
            :loading="proxyLoading"
            :disabled="saving || !!proxyError"
          >
            <ElOption
              v-for="node in proxies.values()"
              :key="node.id"
              :value="node.id"
              :label="node.label"
            >
              <SpStatusTag kind="proxy" :value="node.status" />
              {{ node.name }}
              <span class="muted">{{ node.address }}</span>
            </ElOption>
          </ElSelect>
        </div>
        <template #footer>
          <ElButton :disabled="saving" @click="dialog = ''">取消</ElButton>
          <ElButton
            type="primary"
            :loading="saving"
            :disabled="
              busy ||
              proxyLoading ||
              !!proxyError ||
              !proxies.has(proxyId) ||
              (!batch && proxyId === String(target?.proxy_pool_id ?? target?.proxy_id))
            "
            @click="execute('proxy')"
          >
            确认更换
          </ElButton>
        </template>
      </ElDialog>
      <ElDialog
        :model-value="dialog === 'appeal'"
        title="解封申诉辅助"
        width="640px"
        class="sp-dialog"
        top="min(72px,8vh)"
        append-to-body
        destroy-on-close
        @close="dialog = ''"
        @closed="returnFocus(dialogTrigger)"
      >
        <div v-if="target" class="appeal">
          <p>{{ accountName(target) }} · {{ formatAccountStatus(target.status) }}</p>
          <SpNotice tone="warn" :title="reason(target) || '暂无异常记录'" :closable="false" />
          <section>
            <h3>复制信息</h3>
            <div class="copy-line">
              <span class="line">{{ appealEmail }}</span>
              <ElButton link type="primary" @click="copy(appealEmail)">复制邮箱</ElButton>
            </div>
            <div class="copy-line">
              <span class="line" :title="appealLink">{{ appealLink }}</span>
              <ElButton link type="primary" @click="copy(appealLink)">复制带号链接</ElButton>
            </div>
          </section>
          <section>
            <h3>打开申诉表单</h3>
            <p class="muted">
              使用独立浏览器环境时，请在该账号对应的环境粘贴带号链接。也可以在新标签页打开表单，确认邮箱后再提交。
            </p>
            <ElButton tag="a" :href="appealLink" target="_blank" rel="noopener noreferrer">
              打开 Google 申诉表单 ↗
            </ElButton>
          </section>
          <section>
            <h3>记录申诉状态</h3>
            <div>
              当前状态
              <span class="sp-tag" :class="marked ? 'sp-tag--ok' : 'sp-tag--warn'">
                {{ marked ? '已登记申诉' : '未申诉' }}
              </span>
              <ElButton link type="primary" @click="marked = !marked">
                {{ marked ? '取消已申诉标记' : '仅登记已申诉' }}
              </ElButton>
            </div>
            <label>本地备注（选填，仅本次会话可见）</label>
            <ElInput
              v-model="appealNote"
              aria-label="本地备注"
              type="textarea"
              :rows="2"
              maxlength="200"
              show-word-limit
              placeholder="记录提交时间、原因或跟进事项"
            />
          </section>
        </div>
        <template #footer>
          <span class="muted float-left">仅保存本地记录，不会提交申诉。</span>
          <ElButton @click="dialog = ''">取消</ElButton>
          <ElButton type="primary" @click="saveAppeal">保存记录</ElButton>
        </template>
      </ElDialog>
    </template>
  </Page>
</template>

<style scoped>
.accounts {
  min-width: 0;
  font-size: 13px;
  color: var(--sp-fg);
}
.accounts :deep(.sp-page-head__main > div) {
  display: block;
}
.summary,
.identity,
.copy-line,
.details h3 {
  display: flex;
  align-items: center;
  gap: 6px;
}
.summary {
  margin-top: 6px;
  gap: 12px;
  flex-wrap: wrap;
  min-height: 20px;
}
.summary,
.muted,
.details small {
  font-size: 12px;
  color: var(--sp-muted);
  font-weight: 400;
}
.summary b,
.money,
.sp-meter-list {
  font-variant-numeric: tabular-nums;
  font-family: var(--sp-font-num);
}
.summary b {
  color: var(--sp-fg-2);
  font-weight: 600;
}
.columns-icon {
  height: 12px;
  width: 14px;
  display: inline-block;
  border: 1px solid;
  border-radius: 2px;
  margin-right: 6px;
}
.columns-icon::before {
  content: '';
  display: block;
  border-inline: 1px solid;
  margin: auto;
  width: 5px;
  height: 100%;
}
.archive-note {
  padding: 10px 14px;
}
.table-frame {
  container-type: inline-size;
}
.address {
  display: none;
}
@container (min-width:1580px) {
  .address {
    display: inline;
  }
}
.accounts :deep(.el-table td.el-table__cell) {
  height: 52px;
}
.accounts :deep(.el-table th.el-table__cell) {
  height: 38px;
}
.accounts :deep(.el-table .cell),
.details :deep(.el-table .cell) {
  line-height: 18px;
  padding-inline: 10px;
  word-break: normal;
}
.accounts :deep(.pool tbody tr) {
  cursor: pointer;
}
.accounts :deep(.el-table .el-table-column--selection .cell) {
  padding: 0;
}
.accounts :deep(.sp-row-actions .el-button),
.details :deep(.el-button) {
  font-size: 12px;
}
.accounts :deep(.sp-row-actions .el-dropdown .el-button) {
  width: 24px;
  height: 24px;
}
.accounts :deep(.reauth > .el-button),
.warn {
  color: var(--sp-warn-text);
}
.line {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.account-name,
.identity b {
  font-size: 13px;
  color: var(--sp-fg);
  font-weight: 600;
  cursor: pointer;
}
.identity b {
  cursor: default;
}
.identity .sp-tag {
  flex-shrink: 0;
  max-width: 45%;
  overflow: hidden;
}
.account-name:hover,
.cooling {
  color: var(--sp-accent);
}
.cooling {
  font-size: 11px;
}
.money b {
  font-size: 13px;
}
.accounts :deep(.el-table__empty-text) {
  width: 100%;
  line-height: 1.5;
}
.accounts :deep(.el-empty__image svg) {
  fill: none;
}
.loading-rows :deep(.el-skeleton__item),
.summary :deep(.el-skeleton__item) {
  display: block;
  height: 10px;
  background: var(--sp-track);
  border-radius: 3px;
}
.loading-rows > div {
  display: grid;
  align-items: center;
  grid-template-columns: 2fr 1fr 1fr 1fr 1fr 2fr;
  gap: 36px;
  padding: 0 24px;
  height: 52px;
  border-bottom: 1px solid var(--sp-line);
}
.detail-title {
  flex: 1;
  min-width: 0;
}
.detail-title h2 {
  font-size: 15px;
  font-weight: 600;
}
.details,
.appeal,
.proxy-body {
  font-size: 13px;
  color: var(--sp-fg);
  overflow-wrap: anywhere;
  line-height: 1.6;
}
.details section + section,
.appeal section + section {
  border-top: 1px solid var(--sp-line);
  padding-top: 16px;
  margin-top: 16px;
}
.details h3,
.appeal h3 {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 10px;
  gap: 12px;
}
.details :deep(.el-descriptions__label) {
  color: var(--sp-muted);
}
.details :deep(.el-descriptions__cell) {
  font-size: 12px;
  padding-bottom: 6px;
}
.details :deep(.sp-metrics) {
  border: 1px solid var(--sp-line);
  border-radius: var(--sp-r-panel);
}
.details p {
  font-size: 12px;
  white-space: pre-wrap;
}
.details .models :deep(td:first-child) {
  font-family: var(--sp-font-mono);
}
.details .models :deep(.cell) {
  padding-inline: 8px;
}
.appeal,
.proxy-body,
.appeal section {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}
.appeal {
  counter-reset: step;
}
.appeal section {
  counter-increment: step;
  padding-left: 32px;
}
.appeal h3 {
  margin: 0 0 0 -32px;
}
.appeal h3::before {
  content: counter(step);
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--sp-accent);
  color: var(--sp-on-accent);
  margin-right: 8px;
}
.appeal section + section {
  margin-top: 4px;
  padding-top: 12px;
}
.copy-line {
  border: 1px solid var(--sp-line);
  border-radius: 4px;
  justify-content: space-between;
  padding: 5px 10px;
  font-size: 12px;
}
.appeal a {
  align-self: flex-start;
}
</style>
