<script lang="ts" setup>
import { computed, onActivated, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';

import {
  ElAlert,
  ElButton,
  ElCheckbox,
  ElCheckboxGroup,
  ElDescriptions,
  ElDescriptionsItem,
  ElDialog,
  ElEmpty,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElPagination,
  ElPopover,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElSpace,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import {
  ACCOUNT_STATUS_TAG,
  formatAccountStatus,
  formatProviderLabel,
  formatProxyStatus,
  uploaderApi,
} from '#/api/uploader';

defineOptions({ name: 'UploaderAccounts' });

const COLUMNS_STORAGE_KEY = 'uploader:accounts:visible-columns:v1';

const COLUMN_OPTIONS = [
  { key: 'platform', label: '平台 / 类型' },
  { key: 'quota', label: '实时配额 & 负载' },
  { key: 'groupProxy', label: '分组 & 代理' },
  { key: 'revenue', label: '今日 / 累计收益' },
  { key: 'error', label: '异常信息' },
  { key: 'updatedAt', label: '更新时间' },
] as const;

type ColumnKey = (typeof COLUMN_OPTIONS)[number]['key'];
const DEFAULT_VISIBLE_COLUMNS: ColumnKey[] = COLUMN_OPTIONS.map((item) => item.key);

const STATUS_CAPSULES: Array<{
  label: string;
  tagType: 'danger' | 'info' | 'primary' | 'success' | 'warning';
  value: string;
}> = [
  { value: '', label: '全部', tagType: 'primary' },
  { value: 'ready', label: '可调度', tagType: 'success' },
  { value: 'paused', label: '已暂停', tagType: 'info' },
  { value: 'needs_auth', label: '认证异常', tagType: 'warning' },
  { value: 'banned', label: '已封禁', tagType: 'danger' },
];

interface NormalizedModelQuota {
  cooldownText: string;
  model: string;
  remainingText: string;
  rpmText: string;
  statusLabel: string;
  statusType: 'danger' | 'info' | 'success' | 'warning';
}

function loadSavedColumns(): ColumnKey[] {
  try {
    const raw = localStorage.getItem(COLUMNS_STORAGE_KEY);
    if (!raw) return [...DEFAULT_VISIBLE_COLUMNS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_VISIBLE_COLUMNS];
    const valid = new Set<string>(DEFAULT_VISIBLE_COLUMNS);
    const filtered = parsed.filter((item): item is ColumnKey => typeof item === 'string' && valid.has(item));
    return filtered.length ? filtered : [...DEFAULT_VISIBLE_COLUMNS];
  } catch {
    return [...DEFAULT_VISIBLE_COLUMNS];
  }
}

const viewMode = ref<'active' | 'archived'>('active');

const loading = ref(false);
const batchLoading = ref(false);
const items = ref<Array<Record<string, any>>>([]);
const total = ref(0);
const tableRef = ref<null | { clearSelection: () => void }>(null);
const selectedRows = ref<Array<Record<string, any>>>([]);
const visibleColumns = ref<ColumnKey[]>(loadSavedColumns());

// 已归档账号视图状态
const archivedLoading = ref(false);
const archivedItems = ref<Array<Record<string, any>>>([]);
const archivedTotal = ref(0);
const archivedSummary = ref<Record<string, any>>({});
const archivedQuery = reactive({
  page: 1,
  limit: 20,
});

// 更换代理弹窗状态
const proxyDialogVisible = ref(false);
const proxyOptionsLoading = ref(false);
const proxySaving = ref(false);
const proxyOptions = ref<Array<Record<string, any>>>([]);
const proxyTargetRow = ref<null | Record<string, any>>(null);
const selectedProxyId = ref('');

const statusCounts = reactive<Record<string, null | number>>({
  '': null,
  ready: null,
  paused: null,
  needs_auth: null,
  banned: null,
});

const route = useRoute();
const router = useRouter();

// AGY 工作台风格 5 列 KPI 概览指标
const kpiSummary = computed(() => {
  const totalCount = statusCounts[''] ?? total.value ?? 0;
  const readyCount = statusCounts.ready ?? 0;
  const needsAuthCount = statusCounts.needs_auth ?? 0;
  const bannedCount = statusCounts.banned ?? 0;
  const readyPct = totalCount > 0 ? Math.round((readyCount / totalCount) * 100) : 0;

  let pageTodayRevenue = 0;
  let pageTotalRevenue = 0;
  for (const item of items.value) {
    const todayVal = Number(item?.revenue?.today_revenue ?? item?.revenue?.today ?? 0);
    const totalVal = Number(item?.revenue?.total_revenue ?? item?.revenue?.total ?? 0);
    if (Number.isFinite(todayVal)) pageTodayRevenue += todayVal;
    if (Number.isFinite(totalVal)) pageTotalRevenue += totalVal;
  }

  return {
    totalCount,
    readyCount,
    readyPct,
    needsAuthCount,
    bannedCount,
    pageTodayRevenue,
    pageTotalRevenue,
  };
});

function getQuotaBarColor(pct: number): string {
  if (pct <= 25) return 'sp-bar-red';
  if (pct <= 60) return 'sp-bar-yellow';
  return 'sp-bar-green';
}

function goUploader() {
  void router.push('/uploader');
}

const query = reactive({
  page: 1,
  limit: 20,
  q: '',
  // MVP 固定只查询 Antigravity 平台
  provider: 'antigravity',
  account_type: '',
  status: '',
  group: '',
});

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

function markAppealed(id: unknown, appealed = true) {
  const key = String(id ?? '');
  if (!key) return;
  const next = new Set(appealedAccountIds.value);
  if (appealed) next.add(key);
  else next.delete(key);
  appealedAccountIds.value = [...next];
  try {
    localStorage.setItem(APPEALED_STORAGE_KEY, JSON.stringify(appealedAccountIds.value));
  } catch {
    // 忽略本地存储写入异常
  }
}

const appealDialogVisible = ref(false);
const appealTargetRow = ref<null | Record<string, any>>(null);
const appealNote = ref('');
const batchProxyTargets = ref<Array<Record<string, any>>>([]);

// 从路由 query 同步状态筛选（如从数据大屏点击“已封禁账号”跳转过来）
function syncStatusFromRoute() {
  const qStatus = route.query.status;
  if (typeof qStatus === 'string' && ['banned', 'needs_auth', 'paused', 'ready'].includes(qStatus)) {
    if (query.status !== qStatus) {
      query.status = qStatus;
      query.page = 1;
    }
    viewMode.value = 'active';
  }
}

const modelDetailVisible = ref(false);
const modelDetailRow = ref<null | Record<string, any>>(null);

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

function isColumnVisible(key: ColumnKey): boolean {
  return visibleColumns.value.includes(key);
}

function resetColumns() {
  visibleColumns.value = [...DEFAULT_VISIBLE_COLUMNS];
}

function getLoadPct(row: Record<string, any>): number {
  const active = Number(row.runtime?.active_requests ?? row.runtime?.in_flight ?? 0);
  const max = Number(row.concurrency ?? 0);
  if (!Number.isFinite(max) || max <= 0) return 0;
  return Math.min(100, Math.round((active / max) * 100));
}

function getQuotaLabel(row: Record<string, any>): string {
  const rt = row.runtime;
  if (!rt) return '暂无实时状态';
  if (typeof rt.remaining_pct === 'number') return `剩余配额 ${rt.remaining_pct}%`;
  if (rt.rpm !== undefined) return `RPM ${rt.rpm}`;
  return '运行正常';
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

function getTierLabel(row: Record<string, any>): string {
  const tier = row.subscription_tier ?? row.tier ?? row.plan ?? row.runtime?.subscription_tier ?? '';
  return String(tier || '').trim().toUpperCase();
}

function getStatusPillClass(status?: string): string {
  switch (String(status || '').toLowerCase()) {
    case 'ready': {
      return 'is-green';
    }
    case 'needs_auth': {
      return 'is-yellow';
    }
    case 'banned': {
      return 'is-red';
    }
    default: {
      return 'is-muted';
    }
  }
}

function getErrorText(row: Record<string, any>): string {
  return (
    row.last_error ||
    row.error_message ||
    row.error ||
    row.runtime?.last_error ||
    row.runtime?.error ||
    ''
  );
}

function formatAmountUsd(raw: unknown): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return '$0.00';
  if (num > 0 && num < 0.01) return `$${num.toFixed(4)}`;
  return `$${num.toFixed(2)}`;
}

function formatRevenueText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '--';
  if (typeof value === 'number' || typeof value === 'string') {
    const num = Number(value);
    return Number.isFinite(num) ? formatAmountUsd(num) : String(value);
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, any>;
    const vendorAmt = Number(obj.vendor_amount ?? 0);
    const billedAmt = Number(obj.billed_amount ?? 0);
    const estimatedAmt = Number(obj.estimated_amount ?? 0);
    const amount = vendorAmt > 0 ? vendorAmt : billedAmt > 0 ? billedAmt : estimatedAmt;
    const reqs = Number(obj.requests ?? 0);
    return Number.isFinite(reqs) ? `${formatAmountUsd(amount)} · ${reqs}次` : formatAmountUsd(amount);
  }
  return '--';
}

function formatTimeText(value?: null | string): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('zh-CN', { hour12: false });
}

function syncStatusCounts(res: Record<string, any>, count: number) {
  const summary = res?.status_counts || res?.counts || res?.summary;
  if (summary && typeof summary === 'object') {
    const keys = ['ready', 'paused', 'needs_auth', 'banned'] as const;
    let sum = 0;
    let hasAll = true;
    for (const k of keys) {
      if (typeof summary[k] === 'number') {
        statusCounts[k] = summary[k];
        sum += summary[k];
      } else {
        hasAll = false;
      }
    }
    if (typeof summary.total === 'number' || typeof summary.all === 'number') {
      statusCounts[''] = Number(summary.total ?? summary.all);
    } else if (hasAll) {
      statusCounts[''] = sum;
    }
    return;
  }

  // 若后端未返回全量状态分布，仅更新当前无附加条件下的精确总数
  const hasExtraFilter = Boolean(query.q.trim() || query.group.trim());
  if (!hasExtraFilter) {
    statusCounts[query.status] = count;
  }
}

async function loadAccounts() {
  loading.value = true;
  try {
    const res = await uploaderApi.listAccounts({
      page: query.page,
      limit: query.limit,
      q: query.q.trim(),
      provider: query.provider,
      account_type: query.account_type,
      status: query.status,
      group: query.group.trim(),
    });
    items.value = res?.items || [];
    total.value = Number(res?.total ?? 0);
    syncStatusCounts(res || {}, total.value);
  } finally {
    loading.value = false;
  }
}

function selectStatusCapsule(statusValue: string) {
  query.status = statusValue;
  query.page = 1;
  void loadAccounts();
}

function handleSelectionChange(rows: Array<Record<string, any>>) {
  selectedRows.value = rows;
}

function clearSelection() {
  tableRef.value?.clearSelection();
  selectedRows.value = [];
}

async function runBatchAction(
  actionLabel: string,
  executor: (ids: Array<number | string>) => Promise<Record<string, any>>,
) {
  const ids = selectedRows.value
    .map((row) => row.id)
    .filter((id): id is number | string => id !== undefined && id !== null && id !== '');
  if (!ids.length) {
    ElMessage.warning('请先勾选需要操作的账号');
    return;
  }

  batchLoading.value = true;
  try {
    const res = await executor(ids);
    const failed = Number(res?.failed ?? 0);
    const succeeded = Number(res?.succeeded ?? ids.length - failed);
    if (failed > 0) {
      const firstErr =
        res?.errors?.[0]?.error ||
        res?.results?.find((item: Record<string, any>) => item?.ok === false)?.error ||
        '部分账号执行失败';
      ElMessage.warning(`${actionLabel}完成：成功 ${succeeded} 个，失败 ${failed} 个（${firstErr}）`);
    } else {
      ElMessage.success(`${actionLabel}成功（共 ${succeeded} 个账号）`);
    }
    clearSelection();
    await loadAccounts();
  } catch (err) {
    const msg = err instanceof Error ? err.message : `${actionLabel}失败`;
    if (msg) {
      ElMessage.error(`${actionLabel}失败：${msg}`);
    }
  } finally {
    batchLoading.value = false;
  }
}

async function handleBatchStatus(status: 'paused' | 'ready') {
  const label = status === 'ready' ? '批量恢复调度' : '批量暂停调度';
  await runBatchAction(label, (ids) => uploaderApi.batchUpdateAccountStatus({ ids, status }));
}

async function runControlledFrontendBatch<T>(
  list: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<{ errors: Array<{ error: string }>; failed: number; succeeded: number }> {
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
        errors.push({ error: err instanceof Error ? err.message : '执行失败' });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, () => next()));
  return { errors, failed, succeeded };
}

async function handleBatchRefreshAuth() {
  await runBatchAction('批量刷新认证', (ids) => uploaderApi.batchRefreshAccountAuth({ ids }));
}

async function handleBatchProbeQuota() {
  await runBatchAction('批量探测配额', (ids) =>
    runControlledFrontendBatch(ids, 5, async (id) => {
      await uploaderApi.probeAccountQuota(String(id));
    }),
  );
}

function formatAmount(value: unknown): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '$0.0000';
  return `$${num.toFixed(4)}`;
}

function maskProxyAddress(raw?: string): string {
  const text = String(raw || '').trim();
  if (!text) return '-';
  return text.replace(/(https?:\/\/|socks5h?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1***:***@');
}

const archivedSummaryDisplay = computed(() => {
  const s = archivedSummary.value || {};
  const list = archivedItems.value || [];
  const totalCount = Number(s.total ?? s.archived_count ?? archivedTotal.value ?? list.length ?? 0);
  const requestsCount = Number(
    s.requests ??
      s.total_requests ??
      list.reduce((sum, row) => sum + Number(row.requests ?? row.total_requests ?? row.usage?.requests ?? 0), 0),
  );
  const estimatedAmount = Number(
    s.estimated_amount ??
      s.total_estimated_amount ??
      s.total_amount ??
      list.reduce(
        (sum, row) => sum + Number(row.estimated_amount ?? row.total_estimated_amount ?? row.usage?.estimated_amount ?? 0),
        0,
      ),
  );
  return {
    estimatedAmount,
    requestsCount,
    totalCount,
  };
});

async function loadArchivedAccounts() {
  archivedLoading.value = true;
  try {
    const res = await uploaderApi.listArchivedAccounts({
      page: archivedQuery.page,
      limit: archivedQuery.limit,
    });
    archivedItems.value = Array.isArray(res?.items) ? res.items : [];
    archivedTotal.value = Number(res?.total ?? archivedItems.value.length ?? 0);
    archivedSummary.value = res?.summary || res?.billing_summary || {};
  } finally {
    archivedLoading.value = false;
  }
}

function handleViewModeChange(mode: boolean | number | string | undefined) {
  if (mode === 'archived') {
    archivedQuery.page = 1;
    void loadArchivedAccounts();
  } else {
    void loadAccounts();
  }
}

async function handleBatchArchive() {
  if (!selectedRows.value.length) return;
  try {
    await ElMessageBox.confirm(
      `确认批量归档已选中的 ${selectedRows.value.length} 个账号？归档后账号将移入已归档列表，历史计费数据仍保留。`,
      '批量归档确认',
      { type: 'warning' },
    );
  } catch {
    return;
  }
  await runBatchAction('批量归档', () =>
    uploaderApi.bulkArchiveAccounts(
      selectedRows.value.map((row) => ({
        id: String(row.id),
        revision: row.revision ?? 0,
      })),
    ),
  );
}

async function openAssignProxyDialog(row: Record<string, any>) {
  batchProxyTargets.value = [];
  proxyTargetRow.value = row;
  selectedProxyId.value = String(row.proxy_id || row.proxy_pool_id || '');
  proxyDialogVisible.value = true;
  proxyOptionsLoading.value = true;
  try {
    const res = await uploaderApi.listProxies({ page: 1, limit: 100 });
    proxyOptions.value = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
  } finally {
    proxyOptionsLoading.value = false;
  }
}

async function openBatchAssignProxyDialog() {
  if (!selectedRows.value.length) return;
  proxyTargetRow.value = null;
  batchProxyTargets.value = [...selectedRows.value];
  selectedProxyId.value = '';
  proxyDialogVisible.value = true;
  proxyOptionsLoading.value = true;
  try {
    const res = await uploaderApi.listProxies({ page: 1, limit: 100 });
    proxyOptions.value = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : [];
  } finally {
    proxyOptionsLoading.value = false;
  }
}

async function submitAssignProxy() {
  if (!selectedProxyId.value) {
    ElMessage.warning('请选择需要绑定的代理节点');
    return;
  }
  const chosenProxy = proxyOptions.value.find((item) => String(item.id) === selectedProxyId.value);
  const targets = batchProxyTargets.value.length
    ? batchProxyTargets.value
    : proxyTargetRow.value?.id
      ? [proxyTargetRow.value]
      : [];
  if (!targets.length) return;

  proxySaving.value = true;
  try {
    if (targets.length === 1) {
      const target = targets[0]!;
      await uploaderApi.assignAccountProxy(String(target.id), {
        proxy_id: selectedProxyId.value,
        proxy_revision: chosenProxy?.revision,
        revision: target.revision ?? 0,
      });
      ElMessage.success('账号代理已更换');
    } else {
      const summary = await runControlledFrontendBatch(targets, 5, async (target) => {
        await uploaderApi.assignAccountProxy(String(target.id), {
          proxy_id: selectedProxyId.value,
          proxy_revision: chosenProxy?.revision,
          revision: target.revision ?? 0,
        });
      });
      if (summary.failed > 0) {
        ElMessage.warning(`批量换代理完成：成功 ${summary.succeeded}，失败 ${summary.failed}`);
      } else {
        ElMessage.success(`已为 ${summary.succeeded} 个账号更换代理`);
      }
      clearSelection();
    }
    proxyDialogVisible.value = false;
    await loadAccounts();
  } finally {
    proxySaving.value = false;
  }
}

function openAppealDialog(row: Record<string, any>) {
  appealTargetRow.value = row;
  appealNote.value = '';
  appealDialogVisible.value = true;
}

function copyAppealText(text?: string) {
  if (!text) return;
  void navigator.clipboard.writeText(text);
  ElMessage.success('已复制到剪贴板');
}

function openAppealForm(row: null | Record<string, any>) {
  if (!row) return;
  markAppealed(row.id, true);
  window.open(buildGoogleAppealUrl(row.email || row.name, 'login'), '_blank', 'noopener,noreferrer');
}

function buildGoogleAppealUrl(email?: string, mode: 'authuser' | 'login' = 'login'): string {
  const formUrl = 'https://support.google.com/accounts/contact/suspended';
  if (!email) return formUrl;
  if (mode === 'authuser') {
    return `${formUrl}?authuser=${encodeURIComponent(email)}`;
  }
  return `https://accounts.google.com/AccountChooser?Email=${encodeURIComponent(email)}&continue=${encodeURIComponent(formUrl)}`;
}

async function handleBatchDelete() {
  if (!selectedRows.value.length) return;
  try {
    await ElMessageBox.confirm(
      `确认批量删除已选中的 ${selectedRows.value.length} 个账号？删除后不可恢复。`,
      '批量删除确认',
      { type: 'warning' },
    );
  } catch {
    return;
  }
  await runBatchAction('批量删除', (ids) => uploaderApi.batchDeleteAccounts({ ids }));
}

async function toggleStatus(row: Record<string, any>) {
  const nextStatus = row.status === 'ready' ? 'paused' : 'ready';
  await uploaderApi.patchAccountStatus(row.id, {
    status: nextStatus,
    revision: row.revision ?? 0,
  });
  ElMessage.success(`账号状态已切换为：${formatAccountStatus(nextStatus)}`);
  await loadAccounts();
}

async function refreshAuth(row: Record<string, any>) {
  await uploaderApi.refreshAccountAuth(row.id, { revision: row.revision ?? 0 });
  ElMessage.success('认证已刷新');
  await loadAccounts();
}

async function probeQuota(row: Record<string, any>) {
  await uploaderApi.probeAccountQuota(row.id);
  ElMessage.success('配额探测已触发');
  await loadAccounts();
}

async function deleteAccount(row: Record<string, any>) {
  try {
    await ElMessageBox.confirm(`确认删除账号「${row.name || row.email || row.id}」？`, '删除确认', {
      type: 'warning',
    });
  } catch {
    return;
  }
  await uploaderApi.deleteAccount(row.id, { revision: row.revision ?? 0 });
  ElMessage.success('账号已删除');
  await loadAccounts();
}

function openModelDetail(row: Record<string, any>) {
  modelDetailRow.value = row;
  modelDetailVisible.value = true;
}

function normalizeModelEntry(modelName: string, raw: Record<string, any>): NormalizedModelQuota {
  const cooldownUntil = raw.cooldown_until || raw.reset_at || raw.retry_after_at || raw.cooldown_at;
  const remainingPct = raw.remaining_pct ?? raw.remaining_percent ?? raw.quota_pct;
  const remainingNum = raw.remaining ?? raw.quota_remaining;
  const limitNum = raw.limit ?? raw.quota_limit;
  const exhausted = Boolean(raw.exhausted || raw.is_exhausted || remainingPct === 0 || remainingNum === 0);
  const cooling = Boolean(raw.cooling || raw.in_cooldown || raw.cooldown || cooldownUntil);

  let statusLabel = '可用';
  let statusType: NormalizedModelQuota['statusType'] = 'success';
  if (exhausted) {
    statusLabel = '配额耗尽';
    statusType = 'danger';
  } else if (cooling) {
    statusLabel = '冷却中';
    statusType = 'warning';
  } else if (raw.available === false || raw.disabled === true) {
    statusLabel = '不可用';
    statusType = 'info';
  }

  let remainingText = '-';
  if (typeof remainingPct === 'number') {
    remainingText = `${remainingPct}%`;
  } else if (remainingNum !== undefined && limitNum !== undefined) {
    remainingText = `${remainingNum} / ${limitNum}`;
  } else if (remainingNum !== undefined) {
    remainingText = String(remainingNum);
  }

  let cooldownText = '无冷却';
  if (cooldownUntil) {
    cooldownText = formatTimeText(String(cooldownUntil));
  } else if (typeof raw.cooldown_seconds === 'number' && raw.cooldown_seconds > 0) {
    cooldownText = `${raw.cooldown_seconds} 秒`;
  } else if (raw.cooldown_reason) {
    cooldownText = String(raw.cooldown_reason);
  }

  const rpmParts: string[] = [];
  if (raw.rpm !== undefined) rpmParts.push(`RPM ${raw.rpm}`);
  if (raw.tpm !== undefined) rpmParts.push(`TPM ${raw.tpm}`);

  return {
    model: modelName,
    statusLabel,
    statusType,
    remainingText,
    cooldownText,
    rpmText: rpmParts.join(' / ') || '-',
  };
}

const normalizedModelRows = computed<NormalizedModelQuota[]>(() => {
  const row = modelDetailRow.value;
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

onMounted(() => {
  syncStatusFromRoute();
  void loadAccounts();
});

onActivated(() => {
  syncStatusFromRoute();
  if (viewMode.value === 'archived') {
    void loadArchivedAccounts();
  } else {
    void loadAccounts();
  }
});
</script>

<template>
  <Page>
    <div class="sp-workbench-page">
      <!-- AGY 风格 Page Header -->
      <div class="sp-page-header">
        <div>
          <h1 class="sp-page-title">账号池</h1>
          <p class="sp-page-subtitle">在池账号的状态、实时配额与每日跑量；需要时可重新授权或更换代理。</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ElButton @click="goUploader">批量上号</ElButton>
          <ElButton type="primary" @click="goUploader">录入账号</ElButton>
        </div>
      </div>

      <!-- 5 列联动 KPI 概览卡片 -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div
          :class="{ 'is-active': viewMode === 'active' && query.status === '' }"
          class="sp-kpi-card is-clickable"
          @click="
            viewMode = 'active';
            selectStatusCapsule('');
          "
        >
          <div class="text-xs text-muted-foreground">在池总账号</div>
          <div class="mt-2 flex items-baseline gap-1">
            <span class="font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
              {{ kpiSummary.totalCount }}
            </span>
            <span class="text-xs text-muted-foreground">个</span>
          </div>
          <div class="mt-1.5 text-xs text-muted-foreground">当前平台全部有效在池</div>
        </div>

        <div
          :class="{ 'is-active': viewMode === 'active' && query.status === 'ready' }"
          class="sp-kpi-card is-clickable"
          @click="
            viewMode = 'active';
            selectStatusCapsule('ready');
          "
        >
          <div class="text-xs text-muted-foreground">正常在跑</div>
          <div class="mt-2 flex items-baseline gap-1">
            <span class="sp-text-green font-mono-tabular text-2xl font-semibold tracking-tight">
              {{ kpiSummary.readyCount }}
            </span>
            <span class="text-xs text-muted-foreground">个</span>
          </div>
          <div class="mt-1.5 text-xs tabular-nums text-muted-foreground">
            占在池 {{ kpiSummary.readyPct }}%
          </div>
        </div>

        <div
          :class="{ 'is-active': viewMode === 'active' && (query.status === 'needs_auth' || query.status === 'banned') }"
          class="sp-kpi-card is-clickable"
          @click="
            viewMode = 'active';
            selectStatusCapsule(kpiSummary.needsAuthCount > 0 ? 'needs_auth' : 'banned');
          "
        >
          <div class="text-xs text-muted-foreground">需重授权 / 已封禁</div>
          <div class="mt-2 flex items-baseline gap-1 font-mono-tabular text-2xl font-semibold tracking-tight">
            <span class="sp-text-yellow">{{ kpiSummary.needsAuthCount }}</span>
            <span class="text-muted-foreground/50">/</span>
            <span class="sp-text-red">{{ kpiSummary.bannedCount }}</span>
          </div>
          <div class="mt-1.5 text-xs text-muted-foreground">点击快速筛选异常账号</div>
        </div>

        <div class="sp-kpi-card">
          <div class="text-xs text-muted-foreground">今日跑量（本页）</div>
          <div class="mt-2 font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
            ${{ kpiSummary.pageTodayRevenue.toFixed(2) }}
          </div>
          <div class="mt-1.5 text-xs text-muted-foreground">实时收益汇总</div>
        </div>

        <div class="sp-kpi-card">
          <div class="text-xs text-muted-foreground">累计收益（本页）</div>
          <div class="mt-2 font-mono-tabular text-2xl font-semibold tracking-tight text-foreground">
            ${{ kpiSummary.pageTotalRevenue.toFixed(2) }}
          </div>
          <div class="mt-1.5 text-xs text-muted-foreground">当前列表账号累计</div>
        </div>
      </div>

      <!-- 分段子标签：在池账号 / 已归档账号 -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <ElRadioGroup v-model="viewMode" @change="handleViewModeChange">
          <ElRadioButton value="active">在池账号</ElRadioButton>
          <ElRadioButton value="archived">已归档账号（只读）</ElRadioButton>
        </ElRadioGroup>
        <span v-if="viewMode === 'archived'" class="font-mono-tabular text-xs text-muted-foreground">
          共 {{ archivedTotal }} 个已归档账号
        </span>
      </div>

      <template v-if="viewMode === 'active'">
      <!-- 状态计数胶囊快捷筛选 -->
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="item in STATUS_CAPSULES"
            :key="item.value || 'all'"
            class="sp-filter-pill inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
            :class="[
              query.status === item.value
                ? 'is-active'
                : 'border-border bg-transparent text-muted-foreground hover:border-foreground/30 hover:text-foreground',
            ]"
            type="button"
            @click="selectStatusCapsule(item.value)"
          >
            <span>{{ item.label }}</span>
            <ElTag
              v-if="statusCounts[item.value] !== null && statusCounts[item.value] !== undefined"
              :type="item.tagType"
              effect="plain"
              round
            >
              {{ statusCounts[item.value] }}
            </ElTag>
          </button>
        </div>

        <ElSpace>
          <ElPopover placement="bottom-end" trigger="click" :width="220">
            <template #reference>
              <ElButton>显示列 ({{ visibleColumns.length }}/{{ COLUMN_OPTIONS.length }})</ElButton>
            </template>
            <div class="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>自定义展示列</span>
              <ElButton link type="primary" @click="resetColumns">恢复默认</ElButton>
            </div>
            <ElCheckboxGroup v-model="visibleColumns" class="flex flex-col gap-1.5">
              <ElCheckbox v-for="col in COLUMN_OPTIONS" :key="col.key" :value="col.key">
                {{ col.label }}
              </ElCheckbox>
            </ElCheckboxGroup>
          </ElPopover>
          <ElTag type="info">共 {{ total }} 个账号</ElTag>
        </ElSpace>
      </div>

      <!-- 多维筛选条件 -->
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <ElSpace wrap>
          <ElInput
            v-model="query.q"
            clearable
            placeholder="搜索名称 / 邮箱 / ID"
            style="width: 200px"
            @keyup.enter="
              query.page = 1;
              loadAccounts();
            "
          />
          <ElSelect v-model="query.account_type" clearable placeholder="全部类型" style="width: 120px" @change="query.page = 1; loadAccounts()">
            <ElOption label="全部类型" value="" />
            <ElOption label="直连 (Direct)" value="direct" />
            <ElOption label="容器 (Bridge)" value="bridge" />
          </ElSelect>
          <ElSelect v-model="query.status" clearable placeholder="全部状态" style="width: 130px">
            <ElOption label="全部状态" value="" />
            <ElOption label="可调度" value="ready" />
            <ElOption label="已暂停" value="paused" />
            <ElOption label="认证异常" value="needs_auth" />
            <ElOption label="已封禁" value="banned" />
          </ElSelect>
          <ElInput v-model="query.group" clearable placeholder="分组名" style="width: 130px" />
          <ElButton
            :loading="loading"
            type="primary"
            @click="
              query.page = 1;
              loadAccounts();
            "
          >
            查询
          </ElButton>
          <ElButton
            v-if="(statusCounts.banned ?? 0) > 0 && query.status !== 'banned'"
            plain
            type="danger"
            @click="selectStatusCapsule('banned')"
          >
            待清理封禁账号 ({{ statusCounts.banned }})
          </ElButton>
        </ElSpace>
      </div>

      <!-- 多选批量操作栏 -->
      <div
        v-if="selectedRows.length > 0"
        class="sp-selection-bar mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2"
      >
        <span class="text-xs font-medium">
          已选择 {{ selectedRows.length }} 个账号
        </span>
        <ElSpace wrap>
          <ElButton
            :loading="batchLoading"
            type="success"
            @click="handleBatchStatus('ready')"
          >
            批量恢复调度
          </ElButton>
          <ElButton
            :loading="batchLoading"
            type="warning"
            @click="handleBatchStatus('paused')"
          >
            批量暂停调度
          </ElButton>
          <ElButton
            :loading="batchLoading"
            type="primary"
            @click="handleBatchRefreshAuth"
          >
            批量刷新认证
          </ElButton>
          <ElButton
            :loading="batchLoading"
            type="primary"
            @click="handleBatchProbeQuota"
          >
            批量测配额
          </ElButton>
          <ElButton
            :loading="batchLoading"
            @click="openBatchAssignProxyDialog"
          >
            批量换代理
          </ElButton>
          <ElButton
            :loading="batchLoading"
            type="info"
            @click="handleBatchArchive"
          >
            批量归档
          </ElButton>
          <ElButton
            :loading="batchLoading"
            type="danger"
            @click="handleBatchDelete"
          >
            批量删除
          </ElButton>
          <ElButton @click="clearSelection">取消选择</ElButton>
        </ElSpace>
      </div>

      <ElTable
        ref="tableRef"
        v-loading="loading"
        :data="items"
        border
        class="w-full"
        empty-text="暂无账号数据"
        row-key="id"
        @selection-change="handleSelectionChange"
      >
        <ElTableColumn type="selection" width="46" />
        <ElTableColumn label="账号" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="flex items-center gap-1.5">
              <span class="font-mono-tabular truncate text-[13px] font-medium text-foreground">
                {{ row.name || row.email || row.id }}
              </span>
              <span
                v-if="getTierLabel(row)"
                class="sp-badge-indigo rounded-full px-1.5 py-0.5 text-[10px] font-medium"
              >
                {{ getTierLabel(row) }}
              </span>
            </div>
            <div class="font-mono-tabular mt-0.5 truncate text-[11px] text-muted-foreground">
              {{ row.email || row.id }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn v-if="isColumnVisible('platform')" label="平台 / 类型" width="130">
          <template #default="{ row }">
            <div>{{ formatProviderLabel(row.provider) }}</div>
            <ElTag class="mt-1" type="info">
              {{ row.account_type === 'bridge' ? '容器' : '直连' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="120">
          <template #default="{ row }">
            <div class="flex flex-col items-start gap-1">
              <span :class="getStatusPillClass(row.status)" class="sp-status-pill">
                {{ formatAccountStatus(row.status) }}
              </span>
              <ElTag v-if="row.status === 'banned' && isAppealed(row.id)" type="info">
                已申诉
              </ElTag>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn v-if="isColumnVisible('quota')" label="实时配额 &amp; 负载" min-width="220">
          <template #default="{ row }">
            <div class="flex flex-col gap-1.5 py-0.5">
              <div class="flex items-center gap-2">
                <span class="w-7 text-[11px] text-muted-foreground">负载</span>
                <div class="sp-mini-bar flex-1">
                  <div
                    :style="{ width: `${getLoadPct(row)}%` }"
                    class="sp-mini-bar__fill sp-bar-accent"
                  ></div>
                </div>
                <span class="font-mono-tabular w-9 text-right text-[11px] text-muted-foreground">
                  {{ getLoadPct(row) }}%
                </span>
              </div>
              <div v-if="getWindowPct(row, '5h') !== null" class="flex items-center gap-2">
                <span class="w-7 text-[11px] text-muted-foreground">5h</span>
                <div class="sp-mini-bar flex-1">
                  <div
                    :class="getQuotaBarColor(getWindowPct(row, '5h') ?? 0)"
                    :style="{ width: `${getWindowPct(row, '5h') ?? 0}%` }"
                    class="sp-mini-bar__fill"
                  ></div>
                </div>
                <span class="font-mono-tabular w-9 text-right text-[11px] text-muted-foreground">
                  {{ getWindowPct(row, '5h') }}%
                </span>
              </div>
              <div v-if="getWindowPct(row, '7d') !== null" class="flex items-center gap-2">
                <span class="w-7 text-[11px] text-muted-foreground">周限</span>
                <div class="sp-mini-bar flex-1">
                  <div
                    :class="getQuotaBarColor(getWindowPct(row, '7d') ?? 0)"
                    :style="{ width: `${getWindowPct(row, '7d') ?? 0}%` }"
                    class="sp-mini-bar__fill"
                  ></div>
                </div>
                <span class="font-mono-tabular w-9 text-right text-[11px] text-muted-foreground">
                  {{ getWindowPct(row, '7d') }}%
                </span>
              </div>
              <div class="font-mono-tabular truncate text-[11px] text-muted-foreground">
                {{ getQuotaLabel(row) }} · 并发 {{ row.concurrency ?? '-' }}
              </div>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn
          v-if="isColumnVisible('groupProxy')"
          label="分组 &amp; 代理"
          min-width="160"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <div class="truncate">分组：{{ Array.isArray(row.groups) ? row.groups.join(', ') || '-' : '-' }}</div>
            <div class="truncate text-xs opacity-65">代理：{{ row.proxy_pool_id || row.proxy || '默认' }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn v-if="isColumnVisible('revenue')" label="今日 / 累计收益" min-width="175" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="truncate tabular-nums">
              今日：{{ formatRevenueText(row.revenue?.today_revenue ?? row.revenue?.today) }}
            </div>
            <div class="truncate text-xs opacity-65 tabular-nums">
              累计：{{ formatRevenueText(row.revenue?.total_revenue ?? row.revenue?.total) }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn
          v-if="isColumnVisible('error')"
          label="异常信息"
          min-width="180"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span v-if="getErrorText(row)" class="sp-text-red block truncate text-xs">
              {{ getErrorText(row) }}
            </span>
            <span v-else class="text-xs opacity-50">-</span>
          </template>
        </ElTableColumn>
        <ElTableColumn
          v-if="isColumnVisible('updatedAt')"
          label="更新时间"
          min-width="160"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span class="block truncate text-xs opacity-75">
              {{ formatTimeText(row.updated_at || row.created_at) }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn fixed="right" label="操作" width="320">
          <template #default="{ row }">
            <div class="flex flex-wrap items-center gap-1.5">
              <ElButton
                v-if="row.status === 'needs_auth'"
                type="primary"
                @click="refreshAuth(row)"
              >
                重授权
              </ElButton>
              <ElButton
                v-else
                type="primary"
                @click="toggleStatus(row)"
              >
                {{ row.status === 'ready' ? '暂停' : '启用' }}
              </ElButton>
              <ElButton @click="probeQuota(row)">测配额</ElButton>
              <ElButton @click="openAssignProxyDialog(row)">换代理</ElButton>
              <ElButton link @click="openModelDetail(row)">明细</ElButton>
              <ElButton v-if="row.status === 'banned'" link type="warning" @click="openAppealDialog(row)">
                申诉
              </ElButton>
              <ElButton link type="danger" @click="deleteAccount(row)">删除</ElButton>
            </div>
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
          @current-change="loadAccounts"
          @size-change="
            query.page = 1;
            loadAccounts();
          "
        />
      </div>
      </template>

      <!-- 已归档账号视图 -->
      <template v-else>
        <ElAlert
          :closable="false"
          class="mb-4"
          show-icon
          type="info"
        >
          <template #title>
            历史计费汇总：共 {{ archivedSummaryDisplay.totalCount }} 个已归档账号 · 累计请求
            {{ archivedSummaryDisplay.requestsCount }} 次 · 历史消耗金额
            {{ formatAmount(archivedSummaryDisplay.estimatedAmount) }}
          </template>
        </ElAlert>

        <ElTable
          v-loading="archivedLoading"
          :data="archivedItems"
          border
          class="w-full"
          empty-text="暂无已归档账号"
          row-key="id"
        >
          <ElTableColumn label="账号名称 / 邮箱" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">
              <div class="truncate font-medium">{{ row.name || row.email || row.id }}</div>
              <div class="truncate text-xs opacity-65">{{ row.email || row.id }}</div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="平台" width="130">
            <template #default="{ row }">
              <ElTag type="info">{{ formatProviderLabel(row.provider) }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="归档时间" min-width="170" show-overflow-tooltip>
            <template #default="{ row }">
              {{ formatTimeText(row.archived_at || row.deleted_at || row.updated_at) }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="请求数" width="130">
            <template #default="{ row }">
              {{ row.requests ?? row.total_requests ?? row.usage?.requests ?? 0 }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="历史消耗金额" width="150">
            <template #default="{ row }">
              {{ formatAmount(row.estimated_amount ?? row.total_estimated_amount ?? row.usage?.estimated_amount) }}
            </template>
          </ElTableColumn>
        </ElTable>

        <div class="mt-4 flex justify-end">
          <ElPagination
            v-model:current-page="archivedQuery.page"
            v-model:page-size="archivedQuery.limit"
            :page-sizes="[20, 50, 100]"
            :total="archivedTotal"
            background
            layout="total, sizes, prev, pager, next"
            @current-change="loadArchivedAccounts"
            @size-change="
              archivedQuery.page = 1;
              loadArchivedAccounts();
            "
          />
        </div>
      </template>
    </div>

    <ElDialog
      v-model="proxyDialogVisible"
      :title="
        batchProxyTargets.length > 0
          ? `批量更换代理（已选 ${batchProxyTargets.length} 个账号）`
          : `更换代理 - ${proxyTargetRow?.name || proxyTargetRow?.email || proxyTargetRow?.id || ''}`
      "
      destroy-on-close
      width="500px"
    >
      <ElForm label-width="90px">
        <ElFormItem label="目标账号">
          <span v-if="batchProxyTargets.length > 0" class="text-sm font-medium">
            共 {{ batchProxyTargets.length }} 个选中账号
          </span>
          <span v-else class="text-sm font-medium">
            {{ proxyTargetRow?.name || proxyTargetRow?.email || proxyTargetRow?.id || '-' }}
          </span>
        </ElFormItem>
        <ElFormItem label="选择代理">
          <ElSelect
            v-model="selectedProxyId"
            :loading="proxyOptionsLoading"
            filterable
            placeholder="请选择可用代理节点"
            style="width: 100%"
          >
            <ElOption
              v-for="item in proxyOptions"
              :key="item.id"
              :label="`${item.name || item.label || item.id}（${formatProxyStatus(item.status)} · ${maskProxyAddress(item.masked_address || item.address || item.url || item.endpoint)}）`"
              :value="String(item.id)"
            />
          </ElSelect>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="proxyDialogVisible = false">取消</ElButton>
        <ElButton :loading="proxySaving" type="primary" @click="submitAssignProxy">确认更换</ElButton>
      </template>
    </ElDialog>

    <ElDialog
      v-model="modelDetailVisible"
      :title="`模型配额与冷却明细 - ${modelDetailRow?.name || modelDetailRow?.email || modelDetailRow?.id || ''}`"
      destroy-on-close
      width="720px"
    >
      <ElDescriptions v-if="modelDetailRow" :column="3" border class="mb-4">
        <ElDescriptionsItem label="平台">
          {{ formatProviderLabel(modelDetailRow.provider) }}
        </ElDescriptionsItem>
        <ElDescriptionsItem label="当前状态">
          <ElTag :type="ACCOUNT_STATUS_TAG[modelDetailRow.status] || 'info'">
            {{ formatAccountStatus(modelDetailRow.status) }}
          </ElTag>
        </ElDescriptionsItem>
        <ElDescriptionsItem label="配额概览">
          {{ getQuotaLabel(modelDetailRow) }}
        </ElDescriptionsItem>
      </ElDescriptions>

      <ElTable v-if="normalizedModelRows.length" :data="normalizedModelRows" border class="w-full">
        <ElTableColumn label="模型名称" min-width="180" prop="model" show-overflow-tooltip />
        <ElTableColumn label="可用状态" width="100">
          <template #default="{ row }">
            <ElTag :type="row.statusType">{{ row.statusLabel }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="剩余配额" prop="remainingText" width="120" />
        <ElTableColumn label="速率指标" prop="rpmText" show-overflow-tooltip width="140" />
        <ElTableColumn label="冷却 / 重置时间" min-width="160" prop="cooldownText" show-overflow-tooltip />
      </ElTable>

      <ElEmpty
        v-else
        description="暂无模型配额或冷却明细，可点击列表中的“测配额”触发探测"
      />
    </ElDialog>

    <!-- 解封申诉辅助弹窗 -->
    <ElDialog
      v-model="appealDialogVisible"
      :title="`解封申诉辅助 - ${appealTargetRow?.email || appealTargetRow?.name || appealTargetRow?.id || ''}`"
      destroy-on-close
      width="560px"
    >
      <ElDescriptions v-if="appealTargetRow" :column="2" border class="mb-4">
        <ElDescriptionsItem label="账号邮箱">
          <div class="flex items-center gap-2">
            <span>{{ appealTargetRow.email || appealTargetRow.name || '-' }}</span>
            <ElButton
              v-if="appealTargetRow.email || appealTargetRow.name"
              link
              type="primary"
              @click="copyAppealText(appealTargetRow.email || appealTargetRow.name)"
            >
              复制
            </ElButton>
          </div>
        </ElDescriptionsItem>
        <ElDescriptionsItem label="当前申诉状态">
          <ElTag :type="isAppealed(appealTargetRow.id) ? 'success' : 'warning'">
            {{ isAppealed(appealTargetRow.id) ? '已登记申诉' : '未申诉' }}
          </ElTag>
        </ElDescriptionsItem>
        <ElDescriptionsItem :span="2" label="异常原因">
          <span class="sp-text-red text-xs">{{ getErrorText(appealTargetRow) || '账号已被封禁 / 停用' }}</span>
        </ElDescriptionsItem>
      </ElDescriptions>

      <ElAlert
        :closable="false"
        class="mb-4"
        show-icon
        title="若使用指纹浏览器，建议复制下方带号链接在对应环境打开；常规浏览器可直接用切号链接打开 Google 官方申诉表单。"
        type="info"
      />

      <ElForm label-position="top">
        <ElFormItem label="申诉备注（本地记录，可选）">
          <ElInput v-model="appealNote" :rows="2" maxlength="200" placeholder="记录申诉提交时间或原因" show-word-limit type="textarea" />
        </ElFormItem>
      </ElForm>

      <template #footer>
        <div class="flex flex-wrap justify-between gap-2">
          <ElSpace>
            <ElButton
              @click="copyAppealText(buildGoogleAppealUrl(appealTargetRow?.email || appealTargetRow?.name, 'login'))"
            >
              复制带号申诉链接
            </ElButton>
            <ElButton
              @click="
                markAppealed(appealTargetRow?.id, !isAppealed(appealTargetRow?.id));
              "
            >
              {{ isAppealed(appealTargetRow?.id) ? '取消已申诉标记' : '仅登记已申诉' }}
            </ElButton>
          </ElSpace>
          <ElButton type="primary" @click="openAppealForm(appealTargetRow)">
            携带账号前往申诉表单
          </ElButton>
        </div>
      </template>
    </ElDialog>
  </Page>
</template>
