<script setup lang="ts">
import type { Metric } from '#/components/starpivot/types';
import type { TimeRangePresetKey } from '#/utils/date-range';

import { computed, reactive, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { ChevronDown, Download, Plus, Search } from '@vben/icons';
import { useUserStore } from '@vben/stores';

import {
  ElButton,
  ElDialog,
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElOption,
  ElPagination,
  ElSelect,
  ElSkeletonItem,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTooltip,
} from 'element-plus';

import {
  formatStatus,
  formatStatusMessage,
  formatVendorLevel,
  uploaderApi,
  VENDOR_LEVEL_LABEL,
} from '#/api/uploader';
import DateRangeShortcutsPicker from '#/components/DateRangeShortcutsPicker.vue';
import SpBatchBar from '#/components/starpivot/SpBatchBar.vue';
import SpChoices from '#/components/starpivot/SpChoices.vue';
import SpConfirm from '#/components/starpivot/SpConfirm.vue';
import SpCopy from '#/components/starpivot/SpCopy.vue';
import SpFilterBar from '#/components/starpivot/SpFilterBar.vue';
import SpMetrics from '#/components/starpivot/SpMetrics.vue';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpRowActions from '#/components/starpivot/SpRowActions.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpStatusTag from '#/components/starpivot/SpStatusTag.vue';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';
import {
  buildTimeRangeParams,
  createPresetTimeRange,
  resolveTimeRangeLabel,
} from '#/utils/date-range';

defineOptions({ name: 'UploaderVendors' });

type Vendor = Record<string, any>;
type Dialog = 'batch' | 'create' | 'delete' | 'edit' | 'toggle';
const router = useRouter();
const userStore = useUserStore();
const presets: TimeRangePresetKey[] = [
  'today',
  'yesterday',
  '7d',
  '30d',
  'this_month',
  'last_month',
];
const query = reactive({
  page: 1,
  limit: 20,
  q: '',
  team_id: '',
  timeRange: createPresetTimeRange(),
});
const keyword = ref('');
const list = shallowRef<Vendor>();
const items = computed<Vendor[]>(() => list.value?.items ?? []);
const total = computed(() => Number(list.value?.total ?? 0));
const teams = computed(() =>
  ((list.value?.team_options ?? []) as Vendor[]).map((team: Vendor) => ({
    id: String(team.id ?? team.team_id),
    name: formatStatusMessage(team.name || team.team_name || team.id || team.team_id),
  })),
);
const filtered = computed(() => Boolean(query.q || query.team_id));
const complete = computed(
  () => query.page === 1 && list.value?.total != null && total.value === items.value.length,
);
const table = ref<{ clearSelection: () => void }>();
const selected = ref<Vendor[]>([]);
const dialog = ref<Dialog>();
const target = shallowRef<Vendor>();
const saving = ref(false);
const exporting = ref<'account-daily' | 'summary'>();
const failure = ref('');
const writeError = ref('');
const checked = ref(false);
const actorLevel = computed(() => list.value?.actor?.level);
const identity = computed(() =>
  JSON.stringify([
    userStore.userInfo?.userId,
    userStore.userInfo?.roles,
    userStore.userInfo?.vendorLevel,
    list.value?.role,
    list.value?.actor?.id,
    actorLevel.value,
  ]),
);
const canManage = computed(() => {
  const user = userStore.userInfo;
  if (user?.canManageVendors === false || list.value?.can_manage !== true) return false;
  if (list.value.role === 'admin') return user?.roles?.includes('admin') && !list.value.actor;
  return (
    list.value.role === 'vendor' &&
    ['agent', 'manager'].includes(actorLevel.value) &&
    user?.roles?.includes('vendor:' + actorLevel.value)
  );
});
const form = reactive({ username: '', name: '', password: '', level: 'standard', enabled: true });
const percent = ref('');
const expanded = ref(false);
const batch = shallowRef<Vendor[]>([]);
const results = ref<string[]>([]);
// B20 / B22：网关尚不能只改比例，也未提供删除影响预查。界面与提交入口都须拦截。
const batchRateSupported = false;
const deletionImpactKnown = false;

function clearSelection() {
  table.value?.clearSelection();
  selected.value = [];
}
function closeDialog() {
  dialog.value = undefined;
  form.password = '';
  writeError.value = '';
}
function resetAccess() {
  clearSelection();
  closeDialog();
  target.value = undefined;
  batch.value = [];
  results.value = [];
}
watch(identity, resetAccess);
watch(canManage, (allowed) => {
  if (!allowed) resetAccess();
});

function numeric(value: unknown) {
  if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value))) return null;
  return Number(value);
}
function accounts(row: Vendor) {
  const u = row.usage;
  return numeric(
    row.accounts_count ??
      u?.accounts_count ??
      (Number(u?.total_accounts) > 0
        ? u.total_accounts
        : (u?.subtree?.active_accounts ?? u?.active_accounts ?? u?.direct_accounts)),
  );
}
function requests({ usage: u }: Vendor) {
  return numeric(u?.requests ?? u?.subtree?.requests ?? u?.direct?.requests);
}
function revenue({ usage: u }: Vendor) {
  return numeric(
    u?.estimated_amount ??
      u?.subtree?.estimated_amount ??
      u?.direct?.estimated_amount ??
      u?.revenue ??
      u?.cost,
  );
}
function compareBy(value: (row: Vendor) => null | number) {
  return (a: Vendor, b: Vendor) => (value(a) ?? -1) - (value(b) ?? -1);
}
function count(value: unknown) {
  return numeric(value)?.toLocaleString('en-US') ?? '—';
}
function money(value: unknown) {
  const n = numeric(value);
  return n === null
    ? '—'
    : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
const shortNumber = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
function compact(value: unknown) {
  const n = numeric(value);
  return n === null ? '—' : shortNumber.format(n);
}
// 百分比只移动小数点，不经浮点乘除或舍入后回写。
function shiftRate(value: unknown, places: -2 | 2) {
  const text = String(value ?? '').trim();
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(text) || !Number.isFinite(Number(text))) return '';
  const [whole = '', fraction = ''] = text.split('.');
  const digits = '00' + whole + fraction + '00';
  const point = 2 + whole.length + places;
  const left = digits.slice(0, point).replace(/^0+/, '') || '0';
  const right = digits.slice(point).replace(/0+$/, '');
  return right ? left + '.' + right : left;
}
function rowRate(row: Vendor) {
  return row.settlement_rate ?? row.usage?.settlement_rate;
}
function rateLabel(row: Vendor) {
  const rate = shiftRate(rowRate(row), 2);
  return rate ? rate + '%' : '—';
}
const rate = computed(() => shiftRate(percent.value, -2));
const example = computed(() =>
  rate.value
    ? '原价 $100.00 结算为 ' + money(percent.value)
    : percent.value.trim()
      ? '请输入非负百分比'
      : '请填写结算比例',
);
const metrics = computed<Metric[]>(() => {
  const self = list.value?.self_direct;
    const t = list.value?.totals;
  const size = numeric(t?.active_accounts ?? t?.accounts_total);
  const volume = numeric(t?.requests);
  const amount = numeric(t?.estimated_amount ?? t?.revenue ?? t?.cost);
  const enabled = items.value.filter((r) => r.enabled === true).length;
  const showCounts = complete.value && items.value.every((r) => typeof r.enabled === 'boolean');
  return [
    {
      key: 'vendors',
      label: filtered.value ? '符合条件的供应商' : '供应商总数',
      value: count(list.value?.total),
      unit: '家',
      detail: showCounts ? '启用 ' + enabled + '　停用 ' + (total.value - enabled) : '',
    },
    {
      key: 'accounts',
      label: '名下账号总数',
      value: count(size),
      unit: '个',
      detail: filtered.value ? '用量与收益按全部可见范围统计' : '',
    },
    {
      key: 'requests',
      label: '周期请求数',
      value: compact(volume),
      detail:
        '每账号 ' + (size && volume !== null ? compact(Math.round(volume / size)) : '—') + ' 次',
    },
    {
      key: 'amount',
      label: '周期预估收益',
      value: money(amount),
      detail: '每千次请求 ' + (volume && amount !== null ? money((amount * 1000) / volume) : '—'),
    },
    {
      key: 'direct',
      label: '本人直供',
      value: count(self?.active_accounts ?? self?.accounts_total),
      unit: '个账号',
      detail:
        '请求 ' +
        compact(self?.requests) +
        ' · 预估 ' +
        money(self?.estimated_amount ?? self?.revenue),
    },
  ];
});
function metricTitle(item: Metric) {
  if (item.key === 'requests') return count(list.value?.totals?.requests);
  if (item.key === 'direct') {
    const self = list.value?.self_direct;
    return (
      '请求 ' + count(self?.requests) + ' · 预估 ' + money(self?.estimated_amount ?? self?.revenue)
    );
  }
  return String(item.value);
}

let timer: number | undefined;
let version = 0;
function scope() {
  return {
    provider: 'antigravity',
    team_id: query.team_id || undefined,
    ...buildTimeRangeParams(query.timeRange),
  };
}
// usePageRefresh 合并首次挂载、切回和全局刷新。查询中途变更时只应用最后一组参数。
async function load(signal: AbortSignal) {
  while (!signal.aborted) {
    const current = version;
    try {
      const response = await uploaderApi.listVendors({
        ...scope(),
        team_id: query.team_id,
        page: query.page,
        limit: query.limit,
        q: query.q,
      });
      if (signal.aborted || current !== version) continue;
      if (!Array.isArray(response?.items)) throw new Error('供应商列表响应不完整');
      if (query.page > 1 && response.total <= (query.page - 1) * query.limit) {
        query.page = Math.max(1, Math.ceil(response.total / query.limit));
        continue;
      }
      if (selected.value.length) {
        const previous = new Set(selected.value.map((r) => r.id));
        const currentRows = response.items.filter((r: Vendor) => previous.has(r.id));
        if (currentRows.length === previous.size) selected.value = currentRows;
        else clearSelection();
      }
      list.value = response;
      failure.value = '';
      checked.value = true;
      return;
    } catch (error) {
      if (signal.aborted || current !== version) continue;
      const message = formatStatusMessage(error instanceof Error ? error.message : '');
      failure.value = /timeout/i.test(message)
        ? '请求超时，请稍后重试'
        : message || '供应商列表加载失败，请稍后重试';
      checked.value = false;
      clearSelection();
      form.password = '';
      throw error;
    }
  }
}
const { loading, updatedAt, refresh } = usePageRefresh(load, () => {
  window.clearTimeout(timer);
  checked.value = false;
  clearSelection();
  form.password = '';
  if (dialog.value !== 'edit' && dialog.value !== 'create') closeDialog();
  if (query.q !== keyword.value.trim()) query.page = 1;
  query.q = keyword.value.trim();
});
const initial = computed(() => !list.value && !failure.value);
function reload() {
  version++;
  void refresh().catch(() => {});
}
function filter() {
  window.clearTimeout(timer);
  query.q = keyword.value.trim();
  query.page = 1;
  clearSelection();
  reload();
}
function search() {
  window.clearTimeout(timer);
  clearSelection();
  timer = window.setTimeout(filter, 300);
}
function resetFilter() {
  keyword.value = '';
  query.team_id = '';
  filter();
}
function changePage(page: number, limit: number) {
  if (limit !== query.limit) page = 1;
  query.limit = limit;
  query.page = page;
  clearSelection();
  reload();
}
async function exportCsv(type: 'account-daily' | 'summary') {
  if (exporting.value || !checked.value) return;
  exporting.value = type;
  try {
    await uploaderApi.downloadVendorCsv(type, scope());
    ElMessage.success(type === 'summary' ? '已导出汇总 CSV' : '已导出账号日明细 CSV');
  } catch (error) {
    ElMessage.error(
      formatStatusMessage(error instanceof Error ? error.message : '') || '导出失败，请稍后重试',
    );
  } finally {
    exporting.value = undefined;
  }
}

const editing = computed(() => dialog.value === 'edit');
const editorOpen = computed(() => editing.value || dialog.value === 'create');
const levels = computed(() =>
  [
    {
      key: 'agent',
      description: '可新增管理供应商和子供应商，查看下级用量。',
      disabled: actorLevel.value === 'manager' || (!editing.value && actorLevel.value === 'agent'),
    },
    {
      key: 'manager',
      description: '可新增子供应商，查看下级用量。',
      disabled: !editing.value && actorLevel.value === 'manager',
    },
    { key: 'standard', description: '可交付账号、查看用量，不能管理下级。', disabled: false },
  ].map((item) => ({ ...item, label: formatVendorLevel(item.key) })),
);
function nameOf(row: Vendor) {
  return formatStatusMessage(row.name || row.username) || '—';
}
function identityText(row: Vendor) {
  return nameOf(row) + ' · ' + (formatStatusMessage(row.username) || '—');
}
function openEditor(row?: Vendor) {
  if (!canManage.value || saving.value || !checked.value) return;
  if (!row || dialog.value === 'batch') rowTrigger = undefined;
  target.value = row;
  writeError.value = '';
  Object.assign(form, {
    username: row?.username ?? '',
    name: row?.name ?? '',
    password: '',
    level: row ? row.level : 'standard',
    enabled: row ? row.enabled : true,
  });
  percent.value = row ? shiftRate(rowRate(row), 2) : '0';
  dialog.value = row ? 'edit' : 'create';
}
function openBatch() {
  if (!canManage.value || !checked.value || !selected.value.length || saving.value) return;
  rowTrigger = undefined;
  batch.value = [...selected.value];
  expanded.value = false;
  results.value = [];
  percent.value = shiftRate(rowRate(batch.value[0]!), 2);
  dialog.value = 'batch';
}
function viewUsage(row: Vendor) {
  void router.push({ path: '/usage', query: { vendor_id: String(row.id) } });
}
function rowActions(row: Vendor) {
  if (!canManage.value) return [];
  const unknown = typeof row.enabled !== 'boolean' || !Object.hasOwn(VENDOR_LEVEL_LABEL, row.level);
  return [
    { key: 'edit', label: '编辑', disabled: unknown },
    {
      key: 'toggle',
      label: typeof row.enabled === 'boolean' ? (row.enabled ? '停用' : '启用') : '状态未知',
      disabled: unknown || !shiftRate(rowRate(row), 2),
    },
    { key: 'delete', label: '删除', danger: true },
  ];
}
const confirmCancel = ref<InstanceType<typeof ElButton>>();
const editorName = ref<InstanceType<typeof ElInput>>();
const editorLogin = ref<InstanceType<typeof ElInput>>();
let rowTrigger: HTMLElement | undefined;
function rememberTrigger(event: FocusEvent) {
  if (event.target instanceof HTMLElement) rowTrigger = event.target;
}
function restoreFocus() {
  rowTrigger?.focus({ preventScroll: true });
  rowTrigger = undefined;
}
function focusEditor() {
  if (editing.value) editorName.value?.focus();
  else if (dialog.value === 'create') editorLogin.value?.focus();
}
function command(key: string, row: Vendor) {
  if (key === 'usage') return viewUsage(row);
  if (!checked.value || !canManage.value || saving.value) return;
  if (key === 'edit') return openEditor(row);
  if (key === 'toggle' || key === 'delete') {
    target.value = row;
    dialog.value = key;
  }
}
function randomPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  form.password = Array.from(
    crypto.getRandomValues(new Uint32Array(14)),
    (n) => chars[n % chars.length],
  ).join('');
}
async function copyPassword() {
  if (!form.password) return;
  try {
    await navigator.clipboard.writeText(form.password);
    ElMessage.success('密码已复制到剪贴板');
  } catch {
    ElMessage.error('复制失败，请检查剪贴板权限');
  }
}
function validate() {
  if (
    !form.username.trim() ||
    (!editing.value && !/^[\da-z][\w.@+-]{2,63}$/i.test(form.username.trim()))
  )
    return '登录名需为 3–64 位，以字母或数字开头，仅支持字母、数字及 _ . @ + -';
  if (!form.name.trim() || form.name.trim().length > 80) return '请填写不超过 80 个字符的显示名称';
  if ((!editing.value || form.password) && (form.password.length < 6 || form.password.length > 72))
    return '请填写 6–72 位密码';
  if (!levels.value.some((l) => l.key === form.level && !l.disabled))
    return '请选择可用的供应商层级';
  if (!rate.value) return example.value;
  return '';
}

async function submitBatch() {
  const data = await uploaderApi.batchUpdateVendorRate({
    items: batch.value.map(({ id, revision }) => ({ id, revision: revision ?? 0 })),
    settlement_rate: rate.value,
  });
  const failures: string[] = [];
  for (const row of batch.value) {
    const result = data?.results?.find((r: Vendor) => r.id === row.id);
    if (result?.ok !== true)
      failures.push(nameOf(row) + ' · ' + (formatStatusMessage(result?.error) || '结果未确认'));
  }
  results.value = failures;
  if (failures.length || data.failed !== 0 || data.succeeded !== batch.value.length) {
    writeError.value = '部分结果失败或未确认，请核对名单和最新数据。';
    return false;
  }
  return true;
}
async function save() {
  const kind = dialog.value;
  if (!kind || !checked.value || !canManage.value || saving.value || loading.value) return;
  if (kind === 'delete' && !deletionImpactKnown) return;
  if (kind === 'batch' && (!batchRateSupported || !rate.value || results.value.length)) return;
  writeError.value = editorOpen.value ? validate() : '';
  if (writeError.value) return;
  const row = target.value;
  const owner = identity.value;
  saving.value = true;
  try {
    const original = {
      revision: row?.revision ?? 0,
      groups: row?.groups ?? [],
      parent_id: row?.parent_id ?? row?.usage?.parent_id ?? '',
    };
    if (kind === 'batch') {
      if (!(await submitBatch())) return;
    } else if (kind === 'create') {
      await uploaderApi.createVendor({
        ...form,
        username: form.username.trim(),
        name: form.name.trim(),
        revision: 0,
        groups: '',
        settlement_rate: rate.value,
      });
    } else if (row?.id) {
      if (kind === 'delete') {
        await uploaderApi.deleteVendor(row.id, { revision: original.revision });
      } else if (kind === 'toggle') {
        if (!shiftRate(rowRate(row), 2)) return;
        await uploaderApi.updateVendor(row.id, {
          ...original,
          name: row.name,
          username: row.username,
          level: row.level,
          enabled: !row.enabled,
          settlement_rate: rowRate(row),
        });
      } else {
        await uploaderApi.updateVendor(row.id, {
          ...original,
          ...form,
          name: form.name.trim(),
          username: form.username.trim(),
          settlement_rate: rate.value,
        });
      }
    } else return;
    if (owner !== identity.value) return;
    closeDialog();
    clearSelection();
    ElMessage.success(
      {
        create: '供应商已创建',
        edit: '供应商已更新',
        delete: '供应商已删除',
        toggle: row?.enabled ? '供应商已停用' : '供应商已启用',
        batch: '结算比例已更新',
      }[kind],
    );
  } catch (error) {
    if (owner !== identity.value) return;
    const message = formatStatusMessage(
      error instanceof Error ? error.message : (error as Vendor)?.error,
    );
    writeError.value = /revision|冲突|版本|409/i.test(message)
      ? '记录版本冲突，请取消后重新打开，核对最新数据。'
      : message || '提交失败，请核对最新数据。';
  } finally {
    saving.value = false;
    reload();
  }
}
const confirmAction = computed(() =>
  dialog.value === 'delete' ? '删除' : target.value?.enabled ? '停用' : '启用',
);
</script>

<template>
  <Page>
    <div class="sp-workbench-page vendors">
      <SpPageHead
        title="下级供应商"
        :description="
          canManage
            ? '管理下级团队，核对周期用量与预估收益'
            : '查看下级团队的账号、周期用量与预估收益'
        "
        :loading="loading"
        :updated-at="updatedAt"
        :stale="!!failure"
      >
        <template #filters>
          <div :inert="initial">
            <DateRangeShortcutsPicker
              v-model="query.timeRange"
              :presets="presets"
              @change="filter"
            />
          </div>
        </template>
        <template #actions>
          <ElDropdown
            trigger="click"
            placement="bottom-end"
            :disabled="!checked || !!exporting"
            @command="exportCsv"
          >
            <ElButton :disabled="!checked" :loading="!!exporting">
              <Download v-if="!exporting" :size="14" class="mr-1" />
              导出
              <ChevronDown :size="13" class="ml-1" />
            </ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem command="summary">导出汇总 CSV</ElDropdownItem>
                <ElDropdownItem command="account-daily">导出账号日明细 CSV</ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
          <ElButton v-if="canManage && checked" type="primary" @click="openEditor()">
            <Plus :size="14" class="mr-1" />
            新增下级供应商
          </ElButton>
        </template>
      </SpPageHead>
      <SpNotice v-if="failure" tone="bad" :title="failure" retryable @retry="reload" />
      <SpNotice
        v-else-if="checked && !canManage"
        tone="accent"
        title="当前账号仅可查看数据，不能新增或修改下级供应商"
      />
      <SpMetrics :items="metrics" aria-label="供应商概览">
        <template #value="{ item }">
          <ElSkeletonItem v-if="initial" variant="text" style="width: 86px" />
          <span v-else class="truncate-line" :title="metricTitle(item)">
            {{ item.value }}
            <small v-if="item.unit">{{ item.unit }}</small>
          </span>
        </template>
        <template #detail="{ item }">
          <ElSkeletonItem v-if="initial" variant="text" />
          <span v-else :title="item.key === 'direct' ? metricTitle(item) : item.detail">
            {{ item.detail }}
          </span>
        </template>
      </SpMetrics>
      <SpPanel flush>
        <SpFilterBar :busy="initial">
          <ElInput
            v-model="keyword"
            :prefix-icon="Search"
            clearable
            placeholder="搜索名称 / 登录名"
            style="width: 240px"
            @input="search"
            @clear="filter"
            @keydown.enter.prevent="filter"
          />
          <ElSelect
            v-if="teams.length || query.team_id"
            v-model="query.team_id"
            clearable
            placeholder="全部团队"
            value-on-clear=""
            style="width: 166px"
            @change="filter"
          >
            <ElOption label="全部团队" value="" />
            <ElOption
              v-for="team in teams"
              :key="team.id"
              :label="team.name"
              :value="team.id"
              :title="team.name"
            />
          </ElSelect>
          <span v-if="query.timeRange.window === 'custom'" class="sp-chip">
            {{ resolveTimeRangeLabel(query.timeRange) }}
            <button
              type="button"
              class="sp-chip__close"
              aria-label="清除时间区间"
              @click="
                query.timeRange = createPresetTimeRange();
                filter();
              "
            >
              ×
            </button>
          </span>
          <template #right>
            <span class="sp-filterbar__count">
              {{ loading ? '正在加载…' : `共 ${ count(list?.total) } 家` }}
            </span>
          </template>
        </SpFilterBar>
        <ElTable
          :key="complete ? 'complete' : 'paged'"
          ref="table"
          row-key="id"
          :default-sort="complete ? { prop: 'usage.requests', order: 'descending' } : undefined"
          :data="items"
          :aria-busy="loading"
          @selection-change="selected = $event"
        >
          <ElTableColumn
            v-if="canManage && checked"
            type="selection"
            width="40"
            align="center"
            reserve-selection
          />
          <ElTableColumn
            label="供应商"
            min-width="166"
            show-overflow-tooltip
            :tooltip-formatter="({ row }: { row: Vendor }) => identityText(row)"
          >
            <template #default="{ row }">
              <button
                class="vendor-name truncate-line"
                type="button"
                :title="nameOf(row)"
                @click="viewUsage(row)"
              >
                {{ nameOf(row) }}
              </button>
              <span class="username truncate-line" :title="formatStatusMessage(row.username)">
                {{ formatStatusMessage(row.username) || '—' }}
              </span>
            </template>
          </ElTableColumn>
          <ElTableColumn
            v-if="items.some((r) => r.team_name)"
            label="团队"
            show-overflow-tooltip
            min-width="110"
          >
            <template #default="{ row }">{{ formatStatusMessage(row.team_name) || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="层级" min-width="106">
            <template #default="{ row }">
              <SpStatusTag kind="tier" :value="row.level" :dot="false" />
            </template>
          </ElTableColumn>
          <ElTableColumn label="状态" min-width="82">
            <template #default="{ row }">
              <SpStatusTag kind="vendor" :value="row.enabled" />
            </template>
          </ElTableColumn>
          <ElTableColumn
            label="名下账号"
            prop="accounts_count"
            align="right"
            min-width="98"
            show-overflow-tooltip
            :sortable="complete"
            :sort-method="compareBy(accounts)"
          >
            <template #default="{ row }">{{ count(accounts(row)) }}</template>
          </ElTableColumn>
          <ElTableColumn
            label="周期请求"
            prop="usage.requests"
            align="right"
            min-width="106"
            show-overflow-tooltip
            :sortable="complete"
            :sort-method="compareBy(requests)"
          >
            <template #default="{ row }">
              <ElTooltip :content="count(requests(row))">
                <span>{{ compact(requests(row)) }}</span>
              </ElTooltip>
            </template>
          </ElTableColumn>
          <ElTableColumn
            label="预估收益"
            prop="usage.estimated_amount"
            align="right"
            min-width="120"
            show-overflow-tooltip
            :sortable="complete"
            :sort-method="compareBy(revenue)"
          >
            <template #default="{ row }">
              <strong>{{ money(revenue(row)) }}</strong>
            </template>
          </ElTableColumn>
          <ElTableColumn label="结算比例" align="right" min-width="88" show-overflow-tooltip>
            <template #default="{ row }">{{ rateLabel(row) }}</template>
          </ElTableColumn>
          <ElTableColumn
            v-if="items.some((r) => r.error)"
            label="错误信息"
            show-overflow-tooltip
            min-width="120"
          >
            <template #default="{ row }">{{ formatStatusMessage(row.error) || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn
            label="操作"
            fixed="right"
            align="right"
            :width="canManage && checked ? 128 : 94"
          >
            <template #default="{ row }">
              <SpRowActions
                :primary="{ key: 'usage', label: '查看用量' }"
                :items="checked ? rowActions(row) : []"
                :busy="saving"
                @focusin="rememberTrigger"
                @command="command($event, row)"
              />
            </template>
          </ElTableColumn>
          <template #empty>
            <div v-if="initial" class="skeleton">
              <div v-for="n in 9" :key="n">
                <ElSkeletonItem v-for="i in 8" :key="i" variant="text" />
              </div>
            </div>
            <SpState v-else-if="failure" mode="error" @retry="reload" />
            <SpState
              v-else
              mode="empty"
              :title="filtered ? '没有符合条件的供应商' : '还没有下级供应商'"
              :detail="
                filtered
                  ? '请尝试其他名称、登录名或团队。'
                  : canManage
                    ? '新增第一家供应商，为其设置层级和结算比例。'
                    : '下级供应商的用量和收益将在这里显示。'
              "
            >
              <ElButton v-if="filtered" @click="resetFilter">清除筛选</ElButton>
              <ElButton v-else-if="canManage && checked" type="primary" @click="openEditor()">
                新增下级供应商
              </ElButton>
            </SpState>
          </template>
        </ElTable>
        <template v-if="total" #footer>
          <ElPagination
            :current-page="query.page"
            :page-size="query.limit"
            :page-sizes="[20, 50, 100]"
            :total="total"
            layout="total, sizes, prev, pager, next"
            @current-change="changePage($event, query.limit)"
            @size-change="changePage(1, $event)"
          />
        </template>
      </SpPanel>
      <SpBatchBar
        v-if="canManage && checked"
        :count="selected.length"
        :actions="[{ key: 'rate', label: '批量设置结算比例' }]"
        :pending="saving || loading"
        @clear="clearSelection"
        @command="openBatch"
      />

      <ElDialog
        v-if="canManage && checked"
        :model-value="editorOpen || dialog === 'batch'"
        :title="editorOpen ? (editing ? '编辑供应商' : '新增下级供应商') : '批量设置结算比例'"
        :width="editorOpen ? '520px' : '420px'"
        top="min(96px, 12vh)"
        class="sp-dialog"
        append-to-body
        destroy-on-close
        :show-close="!saving"
        :close-on-click-modal="false"
        :close-on-press-escape="!saving"
        @opened="focusEditor"
        @closed="restoreFocus"
        @update:model-value="!$event && closeDialog()"
      >
        <ElForm
          class="vendor-dialog"
          label-position="top"
          :disabled="saving"
          autocomplete="off"
          @submit.prevent="save"
        >
          <template v-if="editorOpen">
            <section>
              <h3>账号</h3>
              <div class="pair">
                <ElFormItem label="登录名" :required="!editing">
                  <ElInput
                    ref="editorLogin"
                    v-model="form.username"
                    :disabled="editing"
                    maxlength="64"
                    placeholder="3–64 位，字母或数字开头"
                  />
                </ElFormItem>
                <ElFormItem label="显示名称" required>
                  <ElInput
                    ref="editorName"
                    v-model="form.name"
                    maxlength="80"
                    placeholder="供应商名称"
                  />
                </ElFormItem>
              </div>
              <ElFormItem :label="editing ? '重置密码' : '登录密码'" :required="!editing">
                <div class="password">
                  <!-- SpSecretField 固定允许查看明文，本页密码始终遮罩。 -->
                  <ElInput
                    v-model="form.password"
                    type="password"
                    autocomplete="new-password"
                    maxlength="72"
                    :placeholder="editing ? '留空不修改' : '6–72 位密码'"
                  />
                  <ElButton @click="randomPassword">随机生成</ElButton>
                  <SpCopy
                    display="复制"
                    :disabled="!form.password || saving"
                    @copy="copyPassword"
                  />
                </div>
              </ElFormItem>
            </section>
            <section>
              <h3>
                权限
                <small>选择供应商层级</small>
              </h3>
              <SpChoices
                v-model="form.level"
                :items="levels"
                :disabled="saving"
                aria-label="供应商层级"
              />
            </section>
          </template>
          <section v-else>
            <h3>已选 {{ batch.length }} 家供应商</h3>
            <div class="names">
              <button
                v-for="row in batch.slice(0, expanded ? batch.length : 5)"
                :key="row.id"
                type="button"
                class="truncate-line"
                :title="identityText(row)"
                :disabled="saving || rowActions(row)[0]?.disabled"
                @click="openEditor(row)"
              >
                {{ nameOf(row) }}
              </button>
              <ElButton v-if="batch.length > 5" link type="primary" @click="expanded = !expanded">
                {{ expanded ? '收起名单' : `展开其余 ${ batch.length - 5 } 家` }}
              </ElButton>
            </div>
          </section>
          <section>
            <h3 v-if="editorOpen">结算</h3>
            <div class="pair">
              <ElFormItem class="sp-rate-field" label="结算比例" required>
                <ElInput v-model="percent" inputmode="decimal" placeholder="请输入比例">
                  <template #append>%</template>
                </ElInput>
              </ElFormItem>
              <ElFormItem v-if="editorOpen" label="启用状态">
                <ElSwitch v-model="form.enabled" aria-label="启用状态" class="mr-2" />
                {{ formatStatus('vendor', form.enabled) }}
              </ElFormItem>
            </div>
            <p aria-live="polite" :class="{ 'sp-danger': !rate }">{{ example }}</p>
          </section>
          <p v-if="dialog === 'batch' && !batchRateSupported">
            批量修改暂不可用，无法保证保留原有设置。点击名称可单独编辑。
          </p>
          <p v-if="writeError" role="alert" class="sp-danger">{{ writeError }}</p>
          <div
            v-for="(message, index) in results"
            v-show="dialog === 'batch'"
            :key="index"
            class="truncate-line sp-danger"
            :title="message"
          >
            {{ message }}
          </div>
        </ElForm>
        <template #footer>
          <ElButton :disabled="saving" @click="closeDialog">取消</ElButton>
          <ElButton
            type="primary"
            :loading="saving"
            :disabled="
              loading || !rate || (!editorOpen && (!batchRateSupported || !!results.length))
            "
            @click="save"
          >
            {{ editorOpen ? (editing ? '保存修改' : '新增供应商') : '确认设置' }}
          </ElButton>
        </template>
      </ElDialog>

      <SpConfirm
        v-if="canManage && checked && target"
        danger
        :model-value="dialog === 'toggle' || dialog === 'delete'"
        :title="`${confirmAction } 1 家供应商？`"
        :description="identityText(target)"
        :busy="saving"
        @opened="confirmCancel?.$el.focus()"
        @closed="restoreFocus"
        @cancel="closeDialog"
      >
        <p class="sp-confirm__text">
          {{
            dialog === 'delete'
              ? `名下账号数为 ${count(accounts(target))}。账号归属、调度、下级关系及历史用量的处理规则尚未确认，暂不能删除。`
              : `将把这家供应商的状态从“${formatStatus('vendor', target.enabled)}”改为“${confirmAction}”。`
          }}
        </p>
        <p v-if="writeError" role="alert" class="sp-danger">{{ writeError }}</p>
        <template #footer>
          <ElButton ref="confirmCancel" :disabled="saving" @click="closeDialog">取消</ElButton>
          <ElButton
            :type="dialog === 'delete' ? 'danger' : 'primary'"
            :loading="saving"
            :disabled="loading || (dialog === 'delete' && !deletionImpactKnown)"
            @click="save"
          >
            {{ confirmAction }}供应商
          </ElButton>
        </template>
      </SpConfirm>
    </div>
  </Page>
</template>

<style scoped>
.vendors {
  --el-skeleton-color: var(--sp-skel);
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
}
/* 短列表也让浮条贴近内容区底部，扣除顶栏和页面上下内边距。 */
.vendors:has(> .sp-batchbar-dock) {
  min-height: calc(100dvh - 52px - 24px - 40px);
}
.vendors :deep(.sp-batchbar-dock) {
  margin-top: auto;
}
.vendors :deep(.sp-seg > button) {
  padding-inline: 10px;
}
.vendors :deep(.sp-metrics) {
  grid-template-columns: 0.91fr 1fr 1fr 1.12fr 1.24fr;
}
.vendors :deep(.sp-panel__foot) {
  justify-content: flex-end;
}
.vendors :deep(.el-table) {
  --sp-h-row: 46px;
}
.vendors :deep(.el-table th.el-table__cell) {
  height: 38px;
}
.vendors :deep(.el-table .cell) {
  padding-inline: 10px;
}
.vendors :deep(.el-table__empty-text) {
  width: 100%;
  line-height: 1.5;
}
.vendors :deep(.sp-date-range button[aria-expanded]) {
  max-width: 100px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
@container (width < 1120px) {
  .vendors :deep(.sp-seg > button) {
    padding-inline: 7px;
  }
  .vendors :deep(.sp-metric) {
    padding-inline: 12px;
  }
}
.truncate-line {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vendor-name,
.username {
  line-height: 17px;
}
.vendor-name {
  font-weight: 600;
  text-align: left;
  color: var(--sp-fg);
}
.vendor-name:hover,
.vendor-name:focus-visible {
  color: var(--sp-accent);
  text-decoration: underline;
}
.username {
  font: 11px/16px var(--sp-font-mono);
  color: var(--sp-muted);
}
.skeleton > div {
  display: grid;
  grid-template-columns: 2fr repeat(7, 1fr);
  gap: 6%;
  align-items: center;
  padding: 0 16px;
  height: 46px;
  border-bottom: 1px solid var(--sp-line);
}
.vendor-dialog section + section {
  border-top: 1px solid var(--sp-line);
  padding-top: 14px;
  margin-top: 12px;
}
.vendor-dialog h3 {
  display: flex;
  justify-content: space-between;
  font-weight: 600;
  font-size: 13px;
  color: var(--sp-fg);
  margin-bottom: 10px;
}
.vendor-dialog p,
.vendor-dialog small {
  font-size: 12px;
  font-weight: 400;
  color: var(--sp-muted);
  overflow-wrap: anywhere;
}
.vendor-dialog p {
  margin-top: 8px;
}
.vendor-dialog .sp-danger {
  color: var(--sp-bad);
}
.vendor-dialog :deep(.el-form-item) {
  margin-bottom: 0;
}
.vendor-dialog :deep(.el-form-item__label) {
  font-size: 12px;
  margin-bottom: 4px;
}
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.pair + .el-form-item {
  margin-top: 10px;
}
.password {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
}
.password :deep(.sp-copy) {
  flex-shrink: 0;
}
.vendor-dialog :deep(.sp-choice-card) {
  width: 100%;
  grid-template-columns: 16px 84px 1fr;
  padding: 8px 12px;
  font-size: 13px;
  min-height: 40px;
}
.vendor-dialog :deep(.sp-choice-card::before) {
  content: '';
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid var(--sp-line-strong);
}
.vendor-dialog :deep(.sp-choice-card[aria-pressed='true']::before) {
  border: 5px solid var(--sp-accent);
}
.sp-rate-field :deep(input) {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.sp-rate-field :deep(.el-input-group__append) {
  padding-inline: 10px;
}
.names {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding: 10px 12px;
  background: var(--sp-surface-2);
  font-size: 12px;
  border-radius: var(--sp-r-ctl);
  max-height: 180px;
  overflow: auto;
}
.names button:enabled:hover {
  color: var(--sp-accent);
  text-decoration: underline;
}
</style>
