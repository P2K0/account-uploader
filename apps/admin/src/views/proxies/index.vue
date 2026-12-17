<script lang="ts" setup>
import { computed, onActivated, onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  ElButton,
  ElCard,
  ElCheckbox,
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
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import {
  formatProxySource,
  formatProxyStatus,
  uploaderApi,
} from '#/api/uploader';

defineOptions({ name: 'UploaderProxies' });

const loading = ref(false);
const batchDeleting = ref(false);
const batchChecking = ref(false);
const checkingId = ref('');
const proxyFileInput = ref<HTMLInputElement | null>(null);
const items = ref<Array<Record<string, any>>>([]);
const total = ref(0);
const selectedRows = ref<Array<Record<string, any>>>([]);
const summaryData = ref<Record<string, any>>({});

const query = reactive({
  limit: 20,
  order: 'desc',
  page: 1,
  protocol: '',
  q: '',
  sort: 'created_at',
  status: '',
});

// 导入代理弹窗状态
const importDialogVisible = ref(false);
const inspectLoading = ref(false);
const importLoading = ref(false);
const inspectResults = ref<Array<Record<string, any>>>([]);
const importForm = reactive({
  default_protocol: 'socks5',
  force: false,
  text: '',
});

const summary = computed(() => {
  const s = summaryData.value || {};
  const list = items.value || [];

  const totalCount = Number(s.total ?? list.length ?? 0);
  const healthyCount = Number(
    s.healthy ??
      s.ready ??
      list.filter((item) => ['active', 'healthy', 'normal', 'ready'].includes(String(item.status || '').toLowerCase()))
        .length,
  );
  const errorCount = Number(
    s.error ??
      s.unhealthy ??
      list.filter((item) => ['error', 'offline', 'unhealthy'].includes(String(item.status || '').toLowerCase())).length,
  );
  const boundAccounts = Number(
    s.bound_accounts ??
      list.reduce((acc, item) => acc + Number(item.bound_accounts ?? item.accounts_count ?? 0), 0),
  );

  return {
    boundAccounts,
    errorCount,
    healthyCount,
    totalCount,
  };
});

function getStatusPillClass(status?: string): string {
  const key = String(status || '').toLowerCase();
  if (['active', 'healthy', 'normal', 'ready'].includes(key)) return 'is-green';
  if (['error', 'offline', 'unhealthy'].includes(key)) return 'is-red';
  return 'is-muted';
}

function toggleSortOrder() {
  query.order = query.order === 'desc' ? 'asc' : 'desc';
  handleSearch();
}

function triggerProxyFileSelect() {
  proxyFileInput.value?.click();
}

async function handleProxyFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files;
  if (!files?.length) return;
  const texts: string[] = [];
  for (const file of Array.from(files)) {
    texts.push((await file.text()).trim());
  }
  const merged = texts.filter(Boolean).join('\n');
  importForm.text = importForm.text.trim() ? `${importForm.text.trim()}\n${merged}` : merged;
  input.value = '';
  ElMessage.success(`已读取 ${files.length} 个代理文件`);
}

// 前端兜底脱敏代理地址中的用户名/密码凭据
function maskProxyAddress(raw?: string): string {
  const text = String(raw || '').trim();
  if (!text) return '-';
  return text.replace(/(https?:\/\/|socks5?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1***:***@');
}

function formatLatency(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return '-';
  return `${Math.round(num)} ms`;
}

function formatTime(value: unknown): string {
  if (!value) return '-';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

async function loadProxies() {
  loading.value = true;
  try {
    const res = await uploaderApi.listProxies({
      limit: query.limit,
      order: query.order,
      page: query.page,
      protocol: query.protocol || undefined,
      q: query.q.trim() || undefined,
      sort: query.sort || undefined,
      status: query.status || undefined,
    });
    if (Array.isArray(res)) {
      items.value = res;
      total.value = res.length;
      summaryData.value = {};
    } else {
      items.value = Array.isArray(res?.items) ? res.items : [];
      total.value = Number(res?.total ?? items.value.length ?? 0);
      summaryData.value = res?.summary || {};
    }
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  query.page = 1;
  void loadProxies();
}

function handleSelectionChange(rows: Array<Record<string, any>>) {
  selectedRows.value = rows;
}

async function handleCheckProxy(row: Record<string, any>) {
  if (!row?.id) return;
  checkingId.value = String(row.id);
  try {
    await uploaderApi.checkProxy(String(row.id), {
      quality: true,
      revision: row.revision ?? 0,
    });
    ElMessage.success('代理质量检测完成');
    await loadProxies();
  } finally {
    checkingId.value = '';
  }
}

async function handleBatchCheck() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先勾选需要检测的代理节点');
    return;
  }
  batchChecking.value = true;
  let succeeded = 0;
  let failed = 0;
  let cursor = 0;
  const targets = [...selectedRows.value];
  const concurrency = Math.min(5, targets.length);

  try {
    const worker = async () => {
      while (cursor < targets.length) {
        const row = targets[cursor++];
        if (!row?.id) continue;
        try {
          await uploaderApi.checkProxy(String(row.id), {
            quality: true,
            revision: row.revision ?? 0,
          });
          succeeded += 1;
        } catch {
          failed += 1;
        }
      }
    };
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    if (failed > 0) {
      ElMessage.warning(`批量质检完成：成功 ${succeeded} 个，失败 ${failed} 个`);
    } else {
      ElMessage.success(`已完成 ${succeeded} 个代理节点的质量检测`);
    }
    await loadProxies();
  } finally {
    batchChecking.value = false;
  }
}

async function handleBatchDelete() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先勾选需要删除的代理节点');
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确认批量删除已选中的 ${selectedRows.value.length} 个代理节点？`,
      '批量删除确认',
      { type: 'warning' },
    );
  } catch {
    return;
  }
  batchDeleting.value = true;
  try {
    await uploaderApi.batchDeleteProxies(
      selectedRows.value.map((row) => ({
        id: String(row.id),
        revision: row.revision ?? 0,
      })),
    );
    ElMessage.success(`已删除 ${selectedRows.value.length} 个代理节点`);
    selectedRows.value = [];
    await loadProxies();
  } finally {
    batchDeleting.value = false;
  }
}

function openImportDialog() {
  importForm.text = '';
  importForm.default_protocol = 'socks5';
  importForm.force = false;
  inspectResults.value = [];
  importDialogVisible.value = true;
}

function isInspectRowAvailable(row: Record<string, any>): boolean {
  if (typeof row.available === 'boolean') return row.available;
  if (typeof row.ok === 'boolean') return row.ok;
  if (typeof row.reachable === 'boolean') return row.reachable;
  if (typeof row.healthy === 'boolean') return row.healthy;
  const st = String(row.status || '').toLowerCase();
  return ['active', 'healthy', 'normal', 'ready'].includes(st);
}

async function handleInspectProxies() {
  const text = importForm.text.trim();
  if (!text) {
    ElMessage.warning('请先粘贴代理地址文本');
    return;
  }
  inspectLoading.value = true;
  try {
    const res = await uploaderApi.inspectProxies({
      default_protocol: importForm.default_protocol,
      text,
    });
    const list = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : Array.isArray(res?.results) ? res.results : [];
    inspectResults.value = list;
    ElMessage.success(`预检完成，共解析 ${list.length} 条代理`);
  } finally {
    inspectLoading.value = false;
  }
}

async function handleImportProxies() {
  const text = importForm.text.trim();
  if (!text) {
    ElMessage.warning('请先粘贴代理地址文本');
    return;
  }
  importLoading.value = true;
  try {
    const res = await uploaderApi.importProxies({
      commit: true,
      force: importForm.force,
      text,
    });
    const importedCount = Number(res?.imported ?? res?.succeeded ?? res?.count ?? 0);
    ElMessage.success(importedCount > 0 ? `成功导入 ${importedCount} 个代理节点` : '代理导入成功');
    importDialogVisible.value = false;
    query.page = 1;
    await loadProxies();
  } finally {
    importLoading.value = false;
  }
}

onMounted(() => {
  void loadProxies();
});

onActivated(() => {
  void loadProxies();
});
</script>

<template>
  <Page>
    <div class="sp-workbench-page">
      <div class="sp-page-header">
        <div>
          <h1 class="sp-page-title">代理管理</h1>
          <p class="sp-page-subtitle">管理上游代理节点健康度、延迟状态与账号绑定分布。</p>
        </div>
      </div>

      <!-- 顶部统计卡 -->
    <ElRow :gutter="16" class="items-stretch">
      <ElCol :lg="8" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="summary.totalCount" title="可用代理总数" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">已纳入代理池节点</div>
        </ElCard>
      </ElCol>
      <ElCol :lg="8" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="summary.healthyCount" title="正常节点数" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">异常节点数：{{ summary.errorCount }}</div>
        </ElCard>
      </ElCol>
      <ElCol :lg="8" :sm="12" :xs="24" class="mb-4 flex">
        <ElCard class="h-full w-full" shadow="never">
          <ElStatistic :value="summary.boundAccounts" title="已绑定账号数" />
          <div class="mt-2 min-h-[20px] truncate text-xs opacity-70">当前代理池累计绑定</div>
        </ElCard>
      </ElCol>
    </ElRow>

    <!-- 筛选与列表 -->
    <ElCard shadow="never">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ElSpace wrap>
          <ElInput
            v-model="query.q"
            clearable
            placeholder="搜索代理名称 / 地址"
            style="width: 220px"
            @clear="handleSearch"
            @keyup.enter="handleSearch"
          />
          <ElSelect v-model="query.protocol" clearable placeholder="全部协议" style="width: 130px" @change="handleSearch">
            <ElOption label="全部协议" value="" />
            <ElOption label="SOCKS5" value="socks5" />
            <ElOption label="HTTP" value="http" />
            <ElOption label="HTTPS" value="https" />
            <ElOption label="SOCKS5H" value="socks5h" />
          </ElSelect>
          <ElSelect v-model="query.status" clearable placeholder="全部状态" style="width: 120px" @change="handleSearch">
            <ElOption label="全部状态" value="" />
            <ElOption label="正常" value="ready" />
            <ElOption label="异常" value="error" />
            <ElOption label="停用" value="disabled" />
          </ElSelect>
          <ElSelect v-model="query.sort" placeholder="排序字段" style="width: 130px" @change="handleSearch">
            <ElOption label="创建时间" value="created_at" />
            <ElOption label="代理名称" value="name" />
            <ElOption label="协议" value="protocol" />
            <ElOption label="绑定账号" value="accounts_count" />
            <ElOption label="状态" value="status" />
          </ElSelect>
          <ElButton @click="toggleSortOrder">
            {{ query.order === 'desc' ? '降序 ↓' : '升序 ↑' }}
          </ElButton>
          <ElButton :loading="loading" type="primary" @click="handleSearch">查询</ElButton>
        </ElSpace>
        <ElSpace wrap>
          <ElTag type="info">共 {{ total }} 个节点</ElTag>
          <ElButton
            :disabled="!selectedRows.length"
            :loading="batchChecking"
            type="primary"
            @click="handleBatchCheck"
          >
            批量质检{{ selectedRows.length ? ` (${selectedRows.length})` : '' }}
          </ElButton>
          <ElButton
            :disabled="!selectedRows.length"
            :loading="batchDeleting"
            type="danger"
            @click="handleBatchDelete"
          >
            批量删除{{ selectedRows.length ? ` (${selectedRows.length})` : '' }}
          </ElButton>
          <ElButton type="primary" @click="openImportDialog">+ 导入代理</ElButton>
        </ElSpace>
      </div>

      <ElTable
        v-loading="loading"
        :data="items"
        border
        class="w-full"
        empty-text="暂无可用代理节点"
        row-key="id"
        @selection-change="handleSelectionChange"
      >
        <ElTableColumn type="selection" width="46" />
        <ElTableColumn label="代理名称" min-width="160" prop="name" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.name || row.label || row.id || '-' }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="协议" width="95">
          <template #default="{ row }">
            <ElTag type="info">{{ String(row.protocol || 'socks5').toUpperCase() }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="110">
          <template #default="{ row }">
            <div class="flex flex-col items-start gap-1">
              <span :class="getStatusPillClass(row.status)" class="sp-status-pill">
                {{ formatProxyStatus(row.status) }}
              </span>
              <ElTag v-if="row.quality_grade || row.grade" type="info">
                {{ row.quality_grade || row.grade }}
              </ElTag>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="绑定账号数" width="110">
          <template #default="{ row }">
            {{ row.bound_accounts ?? row.accounts_count ?? 0 }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="脱敏地址" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ maskProxyAddress(row.masked_address || row.address || row.url || row.endpoint) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="来源" width="115">
          <template #default="{ row }">
            <ElTag type="info">
              {{ formatProxySource(row.source || row.origin) }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="延迟" width="100">
          <template #default="{ row }">
            {{ formatLatency(row.latency_ms ?? row.latency) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="最近检查时间" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">
            {{ formatTime(row.last_checked_at || row.checked_at || row.updated_at) }}
          </template>
        </ElTableColumn>
        <ElTableColumn fixed="right" label="操作" width="100">
          <template #default="{ row }">
            <ElButton
              :loading="checkingId === String(row.id)"
              link
              type="primary"
              @click="handleCheckProxy(row)"
            >
              检测
            </ElButton>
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
          @current-change="loadProxies"
          @size-change="
            query.page = 1;
            loadProxies();
          "
        />
      </div>
    </ElCard>

    <ElDialog v-model="importDialogVisible" destroy-on-close title="批量导入代理" width="760px">
      <ElForm label-width="95px">
        <ElFormItem label="默认协议">
          <div class="flex flex-wrap items-center gap-3">
            <ElSelect v-model="importForm.default_protocol" style="width: 180px">
              <ElOption label="SOCKS5" value="socks5" />
              <ElOption label="HTTP" value="http" />
              <ElOption label="HTTPS" value="https" />
              <ElOption label="SOCKS5H" value="socks5h" />
            </ElSelect>
            <ElCheckbox v-model="importForm.force">强制导入未通过预检节点</ElCheckbox>
            <input
              ref="proxyFileInput"
              accept=".txt,.json,.jsonl"
              class="hidden"
              multiple
              type="file"
              @change="handleProxyFileChange"
            />
            <ElButton @click="triggerProxyFileSelect">导入 .txt / .json 文件</ElButton>
          </div>
        </ElFormItem>
        <ElFormItem label="代理列表">
          <ElInput
            v-model="importForm.text"
            :rows="6"
            placeholder="每行输入一条代理地址，例如：&#10;socks5://user:pass@1.2.3.4:1080&#10;1.2.3.4:8080"
            type="textarea"
          />
        </ElFormItem>
      </ElForm>

      <div v-if="inspectResults.length" class="mt-3">
        <div class="mb-2 text-xs font-medium opacity-75">预检评分结果（共 {{ inspectResults.length }} 条）</div>
        <ElTable :data="inspectResults" border class="w-full" max-height="240">
          <ElTableColumn label="脱敏地址" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              {{ maskProxyAddress(row.masked_address || row.address || row.url || row.raw || row.input) }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="出口 IP" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.exit_ip || row.egress_ip || row.exit || '-' }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="延迟" width="95">
            <template #default="{ row }">
              {{ formatLatency(row.latency_ms ?? row.latency) }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="评分 / 等级" width="110">
            <template #default="{ row }">
              {{ row.score ?? row.grade ?? '-' }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="可用性" width="95">
            <template #default="{ row }">
              <ElTag :type="isInspectRowAvailable(row) ? 'success' : 'danger'">
                {{ isInspectRowAvailable(row) ? '可用' : '不可用' }}
              </ElTag>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>

      <template #footer>
        <ElButton @click="importDialogVisible = false">取消</ElButton>
        <ElButton :loading="inspectLoading" @click="handleInspectProxies">预检评分</ElButton>
        <ElButton :loading="importLoading" type="primary" @click="handleImportProxies">确认导入</ElButton>
      </template>
    </ElDialog>
    </div>
  </Page>
</template>
