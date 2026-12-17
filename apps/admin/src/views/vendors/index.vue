<script lang="ts" setup>
import { computed, onActivated, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';

import {
  ElAlert,
  ElButton,
  ElCard,
  ElCol,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElPagination,
  ElRow,
  ElSelect,
  ElSpace,
  ElStatistic,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { formatVendorLevel, uploaderApi } from '#/api/uploader';
import DateRangeShortcutsPicker from '#/components/DateRangeShortcutsPicker.vue';
import {
  buildTimeRangeParams,
  createPresetTimeRange,
  type TimeRangeFilterValue,
  type TimeRangePresetKey,
} from '#/utils/date-range';

defineOptions({ name: 'UploaderVendors' });

const router = useRouter();

const loading = ref(false);
const exportingSummary = ref(false);
const exportingDaily = ref(false);
const canManage = ref(true);
const items = ref<Array<Record<string, any>>>([]);
const selectedRows = ref<Array<Record<string, any>>>([]);
const teamOptions = ref<Array<Record<string, any>>>([]);
const total = ref(0);
const totals = ref<null | Record<string, any>>(null);
const selfDirect = ref<null | Record<string, any>>(null);

function generateRandomPassword(length = 14): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function fillRandomPassword() {
  vendorForm.password = generateRandomPassword();
}

function copyVendorPassword() {
  if (!vendorForm.password) return;
  void navigator.clipboard.writeText(vendorForm.password);
  ElMessage.success('密码已复制到剪贴板');
}

const batchRateDialogVisible = ref(false);
const batchRateSaving = ref(false);
const batchRateValue = ref('0.8');

const vendorWindowPresets: TimeRangePresetKey[] = [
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
  timeRange: createPresetTimeRange('today') as TimeRangeFilterValue,
  // 默认只查询 Antigravity 平台
  provider: 'antigravity',
});

const dialogVisible = ref(false);
const isEdit = ref(false);
const saving = ref(false);
const vendorForm = reactive({
  id: '',
  revision: 0,
  username: '',
  name: '',
  password: '',
  level: 'standard',
  groups: '',
  settlement_rate: '0',
  enabled: true,
});

// 兼容顶层与 subtree/direct 嵌套结构的供应商用量字段提取
function getVendorAccountsCount(row: Record<string, any>): null | number {
  const raw =
    row.accounts_count ??
    row.usage?.accounts_count ??
    (Number(row.usage?.total_accounts ?? 0) > 0
      ? Number(row.usage?.total_accounts)
      : (row.usage?.subtree?.active_accounts ?? row.usage?.active_accounts ?? row.usage?.direct_accounts));
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function getVendorRequests(row: Record<string, any>): number {
  const raw = row.usage?.requests ?? row.usage?.subtree?.requests ?? row.usage?.direct?.requests ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

function getVendorRevenue(row: Record<string, any>): null | number {
  const raw =
    row.usage?.estimated_amount ??
    row.usage?.subtree?.estimated_amount ??
    row.usage?.direct?.estimated_amount ??
    row.usage?.revenue ??
    row.usage?.cost;
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function formatRevenue(value: null | number): string {
  if (value === null) return '--';
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}

const kpi = computed(() => {
  const t = totals.value || {};
  const fallbackAccounts = items.value.reduce((sum, row) => sum + (getVendorAccountsCount(row) ?? 0), 0);
  const rawAccounts = Number(t.active_accounts ?? t.accounts_total ?? 0);
  return {
    accounts: rawAccounts > 0 ? rawAccounts : fallbackAccounts,
    requests: Number(t.requests ?? 0),
    revenue: Number(t.estimated_amount ?? t.revenue ?? t.cost ?? 0),
    totalVendors: Number(total.value ?? 0),
  };
});

async function loadVendors() {
  loading.value = true;
  try {
    const res = await uploaderApi.listVendors({
      page: query.page,
      limit: query.limit,
      q: query.q.trim(),
      team_id: query.team_id,
      ...buildTimeRangeParams(query.timeRange),
      provider: query.provider,
    });
    items.value = res?.items || [];
    total.value = Number(res?.total ?? 0);
    selfDirect.value = res?.self_direct ?? null;
    totals.value = res?.totals || null;
    teamOptions.value = Array.isArray(res?.team_options) ? res.team_options : [];
    canManage.value = res?.can_manage !== false;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  isEdit.value = false;
  Object.assign(vendorForm, {
    id: '',
    revision: 0,
    username: '',
    name: '',
    password: '',
    level: 'standard',
    groups: '',
    settlement_rate: '0',
    enabled: true,
  });
  dialogVisible.value = true;
}

function openEdit(row: Record<string, any>) {
  isEdit.value = true;
  Object.assign(vendorForm, {
    id: row.id,
    revision: row.revision ?? 0,
    username: row.username || '',
    name: row.name || '',
    password: '',
    level: row.level || 'standard',
    groups: Array.isArray(row.groups) ? row.groups.join(', ') : '',
    settlement_rate: String(row.settlement_rate ?? '0'),
    enabled: row.enabled !== false,
  });
  dialogVisible.value = true;
}

async function saveVendor() {
  saving.value = true;
  try {
    const payload = {
      revision: vendorForm.revision,
      username: vendorForm.username.trim(),
      name: vendorForm.name.trim(),
      password: vendorForm.password,
      level: vendorForm.level,
      groups: vendorForm.groups,
      settlement_rate: vendorForm.settlement_rate,
      enabled: vendorForm.enabled,
    };
    if (isEdit.value && vendorForm.id) {
      await uploaderApi.updateVendor(vendorForm.id, payload);
      ElMessage.success('供应商已更新');
    } else {
      await uploaderApi.createVendor(payload);
      ElMessage.success('供应商已创建');
    }
    dialogVisible.value = false;
    await loadVendors();
  } finally {
    saving.value = false;
  }
}

async function toggleEnabled(row: Record<string, any>) {
  await uploaderApi.updateVendor(row.id, {
    revision: row.revision ?? 0,
    username: row.username,
    name: row.name,
    level: row.level || 'standard',
    groups: row.groups || [],
    settlement_rate: row.settlement_rate ?? '0',
    enabled: !row.enabled,
  });
  ElMessage.success(row.enabled ? '供应商已停用' : '供应商已启用');
  await loadVendors();
}

async function removeVendor(row: Record<string, any>) {
  await ElMessageBox.confirm(`确认删除下级供应商「${row.name || row.username}」？`, '删除确认', {
    type: 'warning',
  });
  await uploaderApi.deleteVendor(row.id, { revision: row.revision ?? 0 });
  ElMessage.success('供应商已删除');
  await loadVendors();
}

function handleSelectionChange(rows: Array<Record<string, any>>) {
  selectedRows.value = rows;
}

function openBatchRateDialog() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先勾选需要设置结算比例的供应商');
    return;
  }
  batchRateValue.value = String(selectedRows.value[0]?.settlement_rate ?? '0.8');
  batchRateDialogVisible.value = true;
}

async function submitBatchRate() {
  const rateText = String(batchRateValue.value ?? '').trim();
  const rateNum = Number(rateText);
  if (!rateText || !Number.isFinite(rateNum) || rateNum < 0) {
    ElMessage.warning('请输入合法的结算比例');
    return;
  }
  batchRateSaving.value = true;
  try {
    await uploaderApi.batchUpdateVendorRate({
      items: selectedRows.value.map((row) => ({
        id: row.id,
        revision: row.revision ?? 0,
      })),
      settlement_rate: rateText,
    });
    ElMessage.success(`已批量更新 ${selectedRows.value.length} 个供应商的结算比例`);
    batchRateDialogVisible.value = false;
    await loadVendors();
  } finally {
    batchRateSaving.value = false;
  }
}

function viewVendorUsage(row: Record<string, any>) {
  void router.push({ path: '/usage', query: { vendor_id: String(row.id || '') } });
}

async function handleExportCsv(type: 'account-daily' | 'summary') {
  const stateRef = type === 'account-daily' ? exportingDaily : exportingSummary;
  stateRef.value = true;
  try {
    await uploaderApi.downloadVendorCsv(type, {
      provider: query.provider || undefined,
      team_id: query.team_id || undefined,
      ...buildTimeRangeParams(query.timeRange),
    });
    ElMessage.success(type === 'account-daily' ? '已导出账号日明细 CSV' : '已导出汇总 CSV');
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    ElMessage.error(msg ? `导出失败：${msg}` : '导出失败，请稍后重试');
  } finally {
    stateRef.value = false;
  }
}

onMounted(() => {
  void loadVendors();
});

onActivated(() => {
  void loadVendors();
});
</script>

<template>
  <Page>
    <div class="sp-workbench-page">
      <div class="sp-page-header">
        <div>
          <h1 class="sp-page-title">下级供应商</h1>
          <p class="sp-page-subtitle">分级管理下级团队、配额分成与周期收益汇总。</p>
        </div>
      </div>

      <ElAlert
      v-if="!canManage"
      :closable="false"
      class="mb-4"
      show-icon
      title="当前账号为子供应商，仅可查看数据，无权新增或修改下级供应商。"
      type="warning"
    />

    <ElRow :gutter="16" class="items-stretch">
      <ElCol :lg="6" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="kpi.totalVendors" title="供应商总数" />
        </ElCard>
      </ElCol>
      <ElCol :lg="6" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="kpi.accounts" title="名下账号总数" />
        </ElCard>
      </ElCol>
      <ElCol :lg="6" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="kpi.requests" title="周期请求数" />
        </ElCard>
      </ElCol>
      <ElCol :lg="6" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :precision="2" :value="kpi.revenue" prefix="$" title="周期预估收益" />
        </ElCard>
      </ElCol>
    </ElRow>

    <ElCard v-if="selfDirect" class="mb-4" shadow="never">
      <div class="flex flex-wrap items-center gap-4 text-xs">
        <span class="font-semibold text-foreground">本人直供统计：</span>
        <span class="sp-status-pill is-accent tabular-nums">
          直供账号 {{ Number(selfDirect.active_accounts ?? selfDirect.accounts_total ?? 0).toLocaleString() }}
        </span>
        <span class="tabular-nums text-muted-foreground">
          请求数 {{ Number(selfDirect.requests ?? 0).toLocaleString() }}
        </span>
        <span class="tabular-nums text-muted-foreground">
          预估金额 {{ formatRevenue(Number(selfDirect.estimated_amount ?? selfDirect.revenue ?? 0)) }}
        </span>
      </div>
    </ElCard>

    <ElCard shadow="never">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ElSpace wrap>
          <ElInput v-model="query.q" clearable placeholder="搜索名称 / 登录名" style="width: 200px" />
          <ElSelect v-if="teamOptions.length" v-model="query.team_id" clearable placeholder="全部团队" style="width: 150px">
            <ElOption label="全部团队" value="" />
            <ElOption
              v-for="t in teamOptions"
              :key="t.id || t.team_id"
              :label="t.name || t.team_name || t.id"
              :value="t.id || t.team_id"
            />
          </ElSelect>
          <DateRangeShortcutsPicker
            v-model="query.timeRange"
            :presets="vendorWindowPresets"
            @change="loadVendors"
          />
          <ElButton :loading="loading" type="primary" @click="loadVendors">查询</ElButton>
        </ElSpace>

        <ElSpace wrap>
          <ElButton :loading="exportingSummary" @click="handleExportCsv('summary')">导出汇总 CSV</ElButton>
          <ElButton :loading="exportingDaily" @click="handleExportCsv('account-daily')">导出账号日 CSV</ElButton>
          <ElButton
            v-if="canManage"
            :disabled="!selectedRows.length"
            @click="openBatchRateDialog"
          >
            批量设置结算比例
          </ElButton>
          <ElButton v-if="canManage" type="primary" @click="openCreate">+ 新增下级供应商</ElButton>
        </ElSpace>
      </div>

      <ElTable v-loading="loading" :data="items" border class="w-full" empty-text="暂无下级供应商数据" @selection-change="handleSelectionChange">
        <ElTableColumn type="selection" width="46" />
        <ElTableColumn label="名称 / 登录名" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="font-medium">{{ row.name }}</div>
            <div class="text-xs opacity-65">{{ row.username }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="层级" width="120">
          <template #default="{ row }">
            <ElTag>{{ formatVendorLevel(row.level) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90">
          <template #default="{ row }">
            <ElTag :type="row.enabled !== false ? 'success' : 'info'">
              {{ row.enabled !== false ? '启用' : '停用' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="名下账号" width="100">
          <template #default="{ row }">
            {{ getVendorAccountsCount(row) ?? '-' }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="周期用量 &amp; 预估" min-width="180">
          <template #default="{ row }">
            <div>请求：{{ getVendorRequests(row).toLocaleString() }}</div>
            <div class="text-xs opacity-65">收益：{{ formatRevenue(getVendorRevenue(row)) }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn fixed="right" label="操作" width="240">
          <template #default="{ row }">
            <ElButton link type="primary" @click="viewVendorUsage(row)">查看用量</ElButton>
            <template v-if="canManage">
              <ElButton link type="primary" @click="openEdit(row)">编辑</ElButton>
              <ElButton link type="primary" @click="toggleEnabled(row)">
                {{ row.enabled !== false ? '停用' : '启用' }}
              </ElButton>
              <ElButton link type="danger" @click="removeVendor(row)">删除</ElButton>
            </template>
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
          @current-change="loadVendors"
          @size-change="
            query.page = 1;
            loadVendors();
          "
        />
      </div>
    </ElCard>

    <ElDialog v-model="dialogVisible" :title="isEdit ? '编辑供应商' : '新增下级供应商'" width="520px">
      <ElForm label-width="100px">
        <ElFormItem label="登录名">
          <ElInput v-model="vendorForm.username" :disabled="isEdit" placeholder="3-64 位字母数字" />
        </ElFormItem>
        <ElFormItem label="显示名称">
          <ElInput v-model="vendorForm.name" placeholder="供应商名称" />
        </ElFormItem>
        <ElFormItem :label="isEdit ? '重置密码' : '登录密码'">
          <div class="flex w-full items-center gap-2">
            <ElInput
              v-model="vendorForm.password"
              :placeholder="isEdit ? '留空保持不变' : '6-72 位密码'"
              show-password
              type="password"
            />
            <ElButton @click="fillRandomPassword">随机生成</ElButton>
            <ElButton v-if="vendorForm.password" @click="copyVendorPassword">复制</ElButton>
          </div>
        </ElFormItem>
        <ElFormItem label="层级">
          <ElSelect v-model="vendorForm.level" style="width: 100%">
            <ElOption label="子供应商" value="standard" />
            <ElOption label="管理供应商" value="manager" />
            <ElOption label="总代理" value="agent" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="结算比例">
          <ElInput v-model="vendorForm.settlement_rate" placeholder="例如 0.8" />
        </ElFormItem>
        <ElFormItem label="启用状态">
          <ElSwitch v-model="vendorForm.enabled" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="dialogVisible = false">取消</ElButton>
        <ElButton :loading="saving" type="primary" @click="saveVendor">保存</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="batchRateDialogVisible" title="批量设置结算比例" width="420px">
      <ElForm label-width="100px">
        <ElFormItem label="已选供应商">
          <span>{{ selectedRows.length }} 个</span>
        </ElFormItem>
        <ElFormItem label="结算比例">
          <ElInput v-model="batchRateValue" placeholder="例如 0.8" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="batchRateDialogVisible = false">取消</ElButton>
        <ElButton :loading="batchRateSaving" type="primary" @click="submitBatchRate">确认设置</ElButton>
      </template>
    </ElDialog>
    </div>
  </Page>
</template>
