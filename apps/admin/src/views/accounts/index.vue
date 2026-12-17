<script lang="ts" setup>
import { computed, onActivated, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';

import {
  ElAlert,
  ElButton,
  ElCard,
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
  ElProgress,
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

const query = reactive({
  page: 1,
  limit: 20,
  q: '',
  provider: '',
  status: '',
  group: '',
});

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
  const hasExtraFilter = Boolean(query.q.trim() || query.provider || query.group.trim());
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

async function handleBatchRefreshAuth() {
  await runBatchAction('批量刷新认证', (ids) => uploaderApi.batchRefreshAccountAuth({ ids }));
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

async function submitAssignProxy() {
  const target = proxyTargetRow.value;
  if (!target?.id) return;
  if (!selectedProxyId.value) {
    ElMessage.warning('请选择需要绑定的代理节点');
    return;
  }
  const chosenProxy = proxyOptions.value.find((item) => String(item.id) === selectedProxyId.value);
  proxySaving.value = true;
  try {
    await uploaderApi.assignAccountProxy(String(target.id), {
      proxy_id: selectedProxyId.value,
      proxy_revision: chosenProxy?.revision,
      revision: target.revision ?? 0,
    });
    ElMessage.success('账号代理已更换');
    proxyDialogVisible.value = false;
    await loadAccounts();
  } finally {
    proxySaving.value = false;
  }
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
  <Page description="多维筛选管理已入库账号，支持批量调度、归档、代理绑定、自定义列与模型配额查看" title="账号列表">
    <ElCard shadow="never">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <ElRadioGroup v-model="viewMode" size="small" @change="handleViewModeChange">
          <ElRadioButton value="active">活跃账号</ElRadioButton>
          <ElRadioButton value="archived">已归档账号</ElRadioButton>
        </ElRadioGroup>
        <ElTag v-if="viewMode === 'archived'" size="small" type="info">
          共 {{ archivedTotal }} 个已归档账号
        </ElTag>
      </div>

      <template v-if="viewMode === 'active'">
      <!-- 状态计数胶囊快捷筛选 -->
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="item in STATUS_CAPSULES"
            :key="item.value || 'all'"
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
            :class="[
              query.status === item.value
                ? 'border-blue-500 bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-gray-200 bg-transparent text-gray-600 hover:border-blue-300 hover:text-blue-500 dark:border-gray-700 dark:text-gray-300',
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
              size="small"
            >
              {{ statusCounts[item.value] }}
            </ElTag>
          </button>
        </div>

        <ElSpace>
          <ElPopover placement="bottom-end" trigger="click" :width="220">
            <template #reference>
              <ElButton size="small">显示列 ({{ visibleColumns.length }}/{{ COLUMN_OPTIONS.length }})</ElButton>
            </template>
            <div class="mb-2 flex items-center justify-between text-xs text-gray-500">
              <span>自定义展示列</span>
              <ElButton link size="small" type="primary" @click="resetColumns">恢复默认</ElButton>
            </div>
            <ElCheckboxGroup v-model="visibleColumns" class="flex flex-col gap-1.5">
              <ElCheckbox v-for="col in COLUMN_OPTIONS" :key="col.key" :value="col.key">
                {{ col.label }}
              </ElCheckbox>
            </ElCheckboxGroup>
          </ElPopover>
          <ElTag size="small" type="info">共 {{ total }} 个账号</ElTag>
        </ElSpace>
      </div>

      <!-- 多维筛选条件 -->
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <ElSpace wrap>
          <ElInput
            v-model="query.q"
            clearable
            placeholder="搜索名称 / 邮箱 / ID"
            style="width: 220px"
            @keyup.enter="
              query.page = 1;
              loadAccounts();
            "
          />
          <ElSelect v-model="query.provider" clearable placeholder="全部平台" style="width: 140px">
            <ElOption label="全部平台" value="" />
            <ElOption label="Antigravity" value="antigravity" />
            <ElOption label="Codex" value="codex" />
            <ElOption label="Claude" value="claude" />
          </ElSelect>
          <ElSelect v-model="query.status" clearable placeholder="全部状态" style="width: 140px">
            <ElOption label="全部状态" value="" />
            <ElOption label="可调度" value="ready" />
            <ElOption label="已暂停" value="paused" />
            <ElOption label="认证异常" value="needs_auth" />
            <ElOption label="已封禁" value="banned" />
          </ElSelect>
          <ElInput v-model="query.group" clearable placeholder="分组名" style="width: 140px" />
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
        </ElSpace>
      </div>

      <!-- 多选批量操作栏 -->
      <div
        v-if="selectedRows.length > 0"
        class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-3 py-2 dark:border-blue-900 dark:bg-blue-950/30"
      >
        <span class="text-xs font-medium text-blue-700 dark:text-blue-300">
          已选择 {{ selectedRows.length }} 个账号
        </span>
        <ElSpace wrap>
          <ElButton
            :loading="batchLoading"
            size="small"
            type="success"
            @click="handleBatchStatus('ready')"
          >
            批量恢复调度
          </ElButton>
          <ElButton
            :loading="batchLoading"
            size="small"
            type="warning"
            @click="handleBatchStatus('paused')"
          >
            批量暂停调度
          </ElButton>
          <ElButton
            :loading="batchLoading"
            size="small"
            type="primary"
            @click="handleBatchRefreshAuth"
          >
            批量刷新认证
          </ElButton>
          <ElButton
            :loading="batchLoading"
            size="small"
            type="info"
            @click="handleBatchArchive"
          >
            批量归档
          </ElButton>
          <ElButton
            :loading="batchLoading"
            size="small"
            type="danger"
            @click="handleBatchDelete"
          >
            批量删除
          </ElButton>
          <ElButton size="small" @click="clearSelection">取消选择</ElButton>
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
        size="small"
        @selection-change="handleSelectionChange"
      >
        <ElTableColumn type="selection" width="46" />
        <ElTableColumn label="账号" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="truncate font-medium">{{ row.name || row.email || row.id }}</div>
            <div class="truncate text-xs opacity-65">{{ row.email || row.id }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn v-if="isColumnVisible('platform')" label="平台 / 类型" width="130">
          <template #default="{ row }">
            <div>{{ formatProviderLabel(row.provider) }}</div>
            <ElTag class="mt-1" size="small" type="info">
              {{ row.account_type === 'bridge' ? '容器' : '直连' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag :type="ACCOUNT_STATUS_TAG[row.status] || 'info'" size="small">
              {{ formatAccountStatus(row.status) }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn v-if="isColumnVisible('quota')" label="实时配额 &amp; 负载" min-width="190">
          <template #default="{ row }">
            <ElProgress :percentage="getLoadPct(row)" :stroke-width="6" />
            <div class="mt-1 truncate text-xs opacity-70">
              {{ getQuotaLabel(row) }} · 并发 {{ row.concurrency ?? '-' }}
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
        <ElTableColumn v-if="isColumnVisible('revenue')" label="今日 / 累计收益" width="150">
          <template #default="{ row }">
            <div>今日：{{ row.revenue?.today_revenue ?? row.revenue?.today ?? '--' }}</div>
            <div class="text-xs opacity-65">累计：{{ row.revenue?.total_revenue ?? row.revenue?.total ?? '--' }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn
          v-if="isColumnVisible('error')"
          label="异常信息"
          min-width="180"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span v-if="getErrorText(row)" class="block truncate text-xs text-red-500">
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
        <ElTableColumn fixed="right" label="快捷操作" width="350">
          <template #default="{ row }">
            <ElButton link size="small" type="primary" @click="toggleStatus(row)">
              {{ row.status === 'ready' ? '暂停' : '启用' }}
            </ElButton>
            <ElButton link size="small" type="primary" @click="refreshAuth(row)">刷新认证</ElButton>
            <ElButton link size="small" type="primary" @click="probeQuota(row)">测配额</ElButton>
            <ElButton link size="small" type="primary" @click="openAssignProxyDialog(row)">更换代理</ElButton>
            <ElButton link size="small" type="primary" @click="openModelDetail(row)">模型详情</ElButton>
            <ElButton link size="small" type="danger" @click="deleteAccount(row)">删除</ElButton>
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
          size="small"
        >
          <ElTableColumn label="账号名称 / 邮箱" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">
              <div class="truncate font-medium">{{ row.name || row.email || row.id }}</div>
              <div class="truncate text-xs opacity-65">{{ row.email || row.id }}</div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="平台" width="130">
            <template #default="{ row }">
              <ElTag size="small" type="info">{{ formatProviderLabel(row.provider) }}</ElTag>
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
    </ElCard>

    <ElDialog
      v-model="proxyDialogVisible"
      :title="`更换代理 - ${proxyTargetRow?.name || proxyTargetRow?.email || proxyTargetRow?.id || ''}`"
      destroy-on-close
      width="500px"
    >
      <ElForm label-width="90px">
        <ElFormItem label="目标账号">
          <span class="text-sm font-medium">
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
      <ElDescriptions v-if="modelDetailRow" :column="3" border class="mb-4" size="small">
        <ElDescriptionsItem label="平台">
          {{ formatProviderLabel(modelDetailRow.provider) }}
        </ElDescriptionsItem>
        <ElDescriptionsItem label="当前状态">
          <ElTag :type="ACCOUNT_STATUS_TAG[modelDetailRow.status] || 'info'" size="small">
            {{ formatAccountStatus(modelDetailRow.status) }}
          </ElTag>
        </ElDescriptionsItem>
        <ElDescriptionsItem label="配额概览">
          {{ getQuotaLabel(modelDetailRow) }}
        </ElDescriptionsItem>
      </ElDescriptions>

      <ElTable v-if="normalizedModelRows.length" :data="normalizedModelRows" border class="w-full" size="small">
        <ElTableColumn label="模型名称" min-width="180" prop="model" show-overflow-tooltip />
        <ElTableColumn label="可用状态" width="100">
          <template #default="{ row }">
            <ElTag :type="row.statusType" size="small">{{ row.statusLabel }}</ElTag>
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
  </Page>
</template>
