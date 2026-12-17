<script lang="ts" setup>
import { computed, onActivated, onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElCol,
  ElDescriptions,
  ElDescriptionsItem,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElLink,
  ElMessage,
  ElOption,
  ElPagination,
  ElRow,
  ElSelect,
  ElSpace,
  ElStatistic,
  ElTable,
  ElTableColumn,
  ElTabPane,
  ElTabs,
  ElTag,
} from 'element-plus';

import { supplyHubApi } from '#/api/uploader';

defineOptions({ name: 'SupplyHubNevermore' });

const JOB_STATUS_LABEL: Record<string, string> = {
  completed: '已完成',
  failed: '失败',
  pending: '等待中',
  running: '执行中',
  stopped: '已停止',
  succeeded: '成功',
};

const JOB_STATUS_TAG: Record<string, 'danger' | 'info' | 'success' | 'warning'> = {
  completed: 'success',
  failed: 'danger',
  pending: 'info',
  running: 'warning',
  stopped: 'info',
  succeeded: 'success',
};

function formatJobStatus(status?: string): string {
  const key = String(status || '').toLowerCase();
  return JOB_STATUS_LABEL[key] || status || '-';
}

function formatClientType(type?: string): string {
  if (type === 'antigravity') return 'Antigravity';
  if (type === 'ccmax_20x') return 'Claude Code (20x)';
  return type || '-';
}

const activeTab = ref('overview');
const loading = ref(false);
const optionsData = ref<Record<string, any>>({});
const dashboardData = ref<Record<string, any>>({});
const accounts = ref<Array<Record<string, any>>>([]);
const accountsTotal = ref(0);
const accountsQuery = reactive({
  client_type: '',
  limit: 20,
  offset: 0,
  page: 1,
  q: '',
  status: '',
});

const batchJobs = ref<Array<Record<string, any>>>([]);
const selectedJobRows = ref<Array<Record<string, any>>>([]);
const deliveries = ref<Array<Record<string, any>>>([]);
const rtRecords = ref<Array<Record<string, any>>>([]);

const batchForm = reactive({
  batch_id: '',
  template_key: '',
  proxy_mode: 'SUPPLIER',
  proxy_country: 'US',
  concurrency: 3,
  source_name: '',
  clean_on_failure: true,
  accounts_text: '',
});
const precheckResult = ref<null | Record<string, any>>(null);

const parsedBatchCount = computed(() => {
  const raw = batchForm.accounts_text.trim();
  if (!raw) return 0;
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.length;
    } catch {
      // 回退按行统计
    }
  }
  return raw.split(/\r?\n/).filter((l) => l.trim()).length;
});

const selfLoginForm = reactive({
  batch_id: '',
  template_key: '',
  account_identifier: '',
  proxy_mode: 'PLATFORM',
  proxy_url: '',
  ag_rt: '',
});
const selfLoginSession = ref<null | Record<string, any>>(null);
const selfLoginCallback = ref('');

const rtAuthUrl = ref('');
const rtCallbackUrl = ref('');
const rtExchangeRes = ref<null | Record<string, any>>(null);

const deliveryForm = reactive({
  batch_id: '',
  template_key: '',
  account_identifier: '',
  password: '',
  recovery_email: '',
  two_factor: '',
  session_key: '',
  proxy_material: '',
  supplement: '',
});

const kpi = computed(() => ({
  active: Number(dashboardData.value.metrics?.active_accounts ?? 0),
  available: Number(dashboardData.value.capacity?.available ?? dashboardData.value.dashboard?.available ?? 0),
  total: Number(dashboardData.value.capacity?.total ?? accountsTotal.value),
}));

async function loadAccounts() {
  const res = await supplyHubApi.listNevermoreAccounts({
    client_type: accountsQuery.client_type,
    limit: accountsQuery.limit,
    offset: (accountsQuery.page - 1) * accountsQuery.limit,
    q: accountsQuery.q.trim(),
    status: accountsQuery.status.trim(),
  });
  accounts.value = res?.items || [];
  accountsTotal.value = Number(res?.total ?? accounts.value.length);
}

async function loadOptionsAndDash(refreshOpts = false) {
  loading.value = true;
  try {
    const [optsRes, dashRes, accRes, jobRes, delRes, rtRes] = await Promise.allSettled([
      supplyHubApi.getNevermoreOptions(refreshOpts),
      supplyHubApi.getNevermoreDashboard(),
      supplyHubApi.listNevermoreAccounts({
        client_type: accountsQuery.client_type,
        limit: accountsQuery.limit,
        offset: (accountsQuery.page - 1) * accountsQuery.limit,
        q: accountsQuery.q.trim(),
        status: accountsQuery.status.trim(),
      }),
      supplyHubApi.listBatchJobs({ limit: 15, offset: 0 }),
      supplyHubApi.listDeliveries({ limit: 20, offset: 0 }),
      supplyHubApi.rtExtractorRecords(),
    ]);
    if (optsRes.status === 'fulfilled') {
      optionsData.value = optsRes.value || {};
      const firstBatch = optionsData.value?.batches?.[0]?.id || '';
      const firstTpl = optionsData.value?.templates?.[0]?.template_key || '';
      if (!batchForm.batch_id) batchForm.batch_id = firstBatch;
      if (!batchForm.template_key) batchForm.template_key = firstTpl;
      if (!selfLoginForm.batch_id) selfLoginForm.batch_id = firstBatch;
      if (!selfLoginForm.template_key) selfLoginForm.template_key = firstTpl;
      if (!deliveryForm.batch_id) deliveryForm.batch_id = firstBatch;
      if (!deliveryForm.template_key) deliveryForm.template_key = firstTpl;
    }
    if (dashRes.status === 'fulfilled') dashboardData.value = dashRes.value || {};
    if (accRes.status === 'fulfilled') {
      accounts.value = accRes.value?.items || [];
      accountsTotal.value = Number(accRes.value?.total ?? accounts.value.length);
    }
    if (jobRes.status === 'fulfilled') batchJobs.value = jobRes.value?.items || [];
    if (delRes.status === 'fulfilled') deliveries.value = delRes.value?.items || [];
    if (rtRes.status === 'fulfilled') {
      const val = rtRes.value;
      rtRecords.value = Array.isArray(val?.items) ? val.items : Array.isArray(val) ? val : [];
    }
  } finally {
    loading.value = false;
  }
}

function getTemplateObj(templateKey: string) {
  const tpl = (optionsData.value?.templates || []).find((t: any) => t.template_key === templateKey);
  return {
    template_key: templateKey,
    revision: tpl?.revision ?? 0,
  };
}

async function handlePrecheck() {
  if (!batchForm.accounts_text.trim()) {
    ElMessage.warning('请填写批量账号内容');
    return;
  }
  precheckResult.value = await supplyHubApi.precheckBatchJob({
    accounts_text: batchForm.accounts_text,
    client_type: 'antigravity',
  });
  ElMessage.success('预检完成');
}

async function handleCreateBatchJob() {
  await supplyHubApi.createBatchJob({
    batch_id: batchForm.batch_id,
    client_template: getTemplateObj(batchForm.template_key),
    proxy_mode: batchForm.proxy_mode || undefined,
    proxy_country: batchForm.proxy_country.trim() || undefined,
    concurrency: batchForm.concurrency,
    source_name: batchForm.source_name.trim() || undefined,
    clean_on_failure: batchForm.clean_on_failure,
    accounts_text: batchForm.accounts_text,
  });
  ElMessage.success('批量导入任务已创建');
  batchForm.accounts_text = '';
  await loadOptionsAndDash();
}

async function viewJobRows(jobId: string) {
  const res = await supplyHubApi.getBatchJobRows(jobId);
  selectedJobRows.value = res?.items || res?.rows || [];
}

async function stopJob(jobId: string) {
  await supplyHubApi.stopBatchJob(jobId);
  ElMessage.success('已发送停止信号');
  await loadOptionsAndDash();
}

async function handleSelfLoginStart() {
  const payload: Record<string, any> = {
    batch_id: selfLoginForm.batch_id,
    client_template: getTemplateObj(selfLoginForm.template_key),
    account_identifier: selfLoginForm.account_identifier,
    proxy_mode: selfLoginForm.proxy_mode,
    proxy_url: selfLoginForm.proxy_url.trim() || undefined,
  };
  if (selfLoginForm.ag_rt.trim()) {
    payload.antigravity_account = {
      email: selfLoginForm.account_identifier.trim(),
      refresh_token: selfLoginForm.ag_rt.trim(),
    };
  }
  selfLoginSession.value = await supplyHubApi.selfLoginStart(payload);
  const id = selfLoginSession.value?.delivery_id || selfLoginSession.value?.id;
  if (id) {
    const authRes = await supplyHubApi.selfLoginAuthStart(id);
    selfLoginSession.value = { ...selfLoginSession.value, ...authRes };
  }
}

async function handleSelfLoginCheckStatus() {
  const id = selfLoginSession.value?.delivery_id || selfLoginSession.value?.id;
  if (!id) return;
  const res = await supplyHubApi.selfLoginStatus(id);
  selfLoginSession.value = { ...selfLoginSession.value, ...res };
  ElMessage.success('状态已刷新');
}

async function handleSelfLoginAbandon() {
  const id = selfLoginSession.value?.delivery_id || selfLoginSession.value?.id;
  if (id) {
    await supplyHubApi.selfLoginAbandon(id);
  }
  selfLoginSession.value = null;
  selfLoginCallback.value = '';
  ElMessage.info('已放弃当前自助登录会话');
}

async function handleSelfLoginCallback() {
  const id = selfLoginSession.value?.delivery_id || selfLoginSession.value?.id;
  if (!id || !selfLoginCallback.value.trim()) return;
  const res = await supplyHubApi.selfLoginCallback(id, { callback: selfLoginCallback.value.trim() });
  selfLoginSession.value = { ...selfLoginSession.value, ...res };
  ElMessage.success('回调已提交');
}

async function handleRtAuthUrl() {
  const res = await supplyHubApi.rtExtractorAuthUrl();
  rtAuthUrl.value = res?.auth_url || res?.url || '';
}

async function handleRtExchange() {
  rtExchangeRes.value = await supplyHubApi.rtExtractorExchange({ callback_url: rtCallbackUrl.value.trim() });
  ElMessage.success('RT 提取成功');
  const rec = await supplyHubApi.rtExtractorRecords();
  rtRecords.value = Array.isArray(rec?.items) ? rec.items : Array.isArray(rec) ? rec : [];
}

async function handleCreateDelivery() {
  await supplyHubApi.createDelivery({
    batch_id: deliveryForm.batch_id,
    client_template: getTemplateObj(deliveryForm.template_key),
    account_identifier: deliveryForm.account_identifier,
    materials: {
      password: deliveryForm.password,
      recovery_email: deliveryForm.recovery_email,
      two_factor: deliveryForm.two_factor,
      session_key: deliveryForm.session_key,
      proxy_material: deliveryForm.proxy_material,
      supplement: deliveryForm.supplement,
    },
  });
  ElMessage.success('手动交付单已提交');
  await loadOptionsAndDash();
}

function copyText(text?: string) {
  if (!text) return;
  void navigator.clipboard.writeText(text);
  ElMessage.success('已复制到剪贴板');
}

onMounted(() => {
  void loadOptionsAndDash();
});

onActivated(() => {
  void loadOptionsAndDash();
});
</script>

<template>
  <Page description="Supply Hub 账号供应 (Nevermore)：容量监控、批量导入、自助登录与 RT 提取" title="账号供应">
    <ElCard shadow="never">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <ElButton size="small" @click="loadOptionsAndDash(true)">刷新批次与模板</ElButton>
        <ElButton :loading="loading" size="small" type="primary" @click="loadOptionsAndDash(false)">刷新全部数据</ElButton>
      </div>

      <ElTabs v-model="activeTab">
        <ElTabPane label="容量大屏与账号" name="overview">
          <ElRow :gutter="16" class="mb-4">
            <ElCol :md="8" :xs="24" class="mb-3 md:mb-0">
              <ElCard shadow="never">
                <ElStatistic :value="kpi.available" title="可用容量" />
              </ElCard>
            </ElCol>
            <ElCol :md="8" :xs="24" class="mb-3 md:mb-0">
              <ElCard shadow="never">
                <ElStatistic :value="kpi.total" title="账号总数" />
              </ElCard>
            </ElCol>
            <ElCol :md="8" :xs="24">
              <ElCard shadow="never">
                <ElStatistic :value="kpi.active" title="近 24h 活跃账号" />
              </ElCard>
            </ElCol>
          </ElRow>

          <ElSpace class="mb-3" wrap>
            <ElInput v-model="accountsQuery.q" clearable placeholder="搜索邮箱 / 账号 ID" style="width: 210px" />
            <ElSelect v-model="accountsQuery.client_type" clearable placeholder="全部类型" style="width: 170px">
              <ElOption label="全部类型" value="" />
              <ElOption label="Antigravity" value="antigravity" />
              <ElOption label="Claude Code (20x)" value="ccmax_20x" />
            </ElSelect>
            <ElInput v-model="accountsQuery.status" clearable placeholder="状态过滤" style="width: 130px" />
            <ElButton
              type="primary"
              @click="
                accountsQuery.page = 1;
                loadAccounts();
              "
            >
              查询
            </ElButton>
          </ElSpace>

          <ElTable :data="accounts" border size="small">
            <ElTableColumn label="账号标识" prop="account_identifier" show-overflow-tooltip min-width="190" />
            <ElTableColumn label="类型" width="150">
              <template #default="{ row }">{{ formatClientType(row.client_type) }}</template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="110">
              <template #default="{ row }">
                <ElTag :type="JOB_STATUS_TAG[row.status] || 'info'" size="small">
                  {{ formatJobStatus(row.status) }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="收益 (本次 / 累计)" width="170">
              <template #default="{ row }">
                {{ row.amounts?.current ?? '-' }} / {{ row.amounts?.total ?? '-' }}
              </template>
            </ElTableColumn>
          </ElTable>

          <div class="mt-4 flex justify-end">
            <ElPagination
              v-model:current-page="accountsQuery.page"
              v-model:page-size="accountsQuery.limit"
              :page-sizes="[20, 50, 100]"
              :total="accountsTotal"
              background
              layout="total, sizes, prev, pager, next"
              @current-change="loadAccounts"
              @size-change="
                accountsQuery.page = 1;
                loadAccounts();
              "
            />
          </div>
        </ElTabPane>

        <ElTabPane label="批量导入任务" name="batch">
          <ElForm label-position="top">
            <ElRow :gutter="16">
              <ElCol :md="8" :xs="24">
                <ElFormItem label="供应批次">
                  <ElSelect v-model="batchForm.batch_id" style="width: 100%">
                    <ElOption v-for="b in optionsData.batches || []" :key="b.id" :label="b.display_name" :value="b.id" />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="客户端模板">
                  <ElSelect v-model="batchForm.template_key" style="width: 100%">
                    <ElOption
                      v-for="t in optionsData.templates || []"
                      :key="t.template_key"
                      :label="t.name"
                      :value="t.template_key"
                    />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="并发数">
                  <ElInputNumber v-model="batchForm.concurrency" :min="1" style="width: 100%" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="代理模式">
                  <ElSelect v-model="batchForm.proxy_mode" style="width: 100%">
                    <ElOption label="供应商自带代理" value="SUPPLIER" />
                    <ElOption label="平台代理" value="PLATFORM" />
                    <ElOption label="不指定（按国家）" value="" />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="代理国家（可选）">
                  <ElInput v-model="batchForm.proxy_country" placeholder="例如 US" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="任务来源名（可选）">
                  <ElInput v-model="batchForm.source_name" placeholder="留空自动生成" />
                </ElFormItem>
              </ElCol>
            </ElRow>
            <ElFormItem :label="`批量账号列表（已解析 ${parsedBatchCount} 条）`">
              <ElInput
                v-model="batchForm.accounts_text"
                :rows="5"
                placeholder="支持 JSON 数组，或每行 email|refresh_token / email|refresh_token|proxy_url"
                type="textarea"
              />
            </ElFormItem>
            <div class="mb-3">
              <ElCheckbox v-model="batchForm.clean_on_failure">失败时自动清理</ElCheckbox>
            </div>
            <ElSpace class="mb-4">
              <ElButton @click="handlePrecheck">1. 预检</ElButton>
              <ElButton type="primary" @click="handleCreateBatchJob">2. 提交批量任务</ElButton>
            </ElSpace>
          </ElForm>

          <ElAlert
            v-if="precheckResult"
            :title="`预检完成：可导入 ${precheckResult.valid_count ?? parsedBatchCount} 条`"
            class="mb-4"
            show-icon
            type="info"
          />

          <ElTable :data="batchJobs" border size="small">
            <ElTableColumn label="任务 ID" prop="id" show-overflow-tooltip width="180" />
            <ElTableColumn label="来源名称" prop="source_name" show-overflow-tooltip />
            <ElTableColumn label="状态" width="110">
              <template #default="{ row }">
                <ElTag :type="JOB_STATUS_TAG[row.status] || 'info'" size="small">
                  {{ formatJobStatus(row.status) }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="进度" width="120">
              <template #default="{ row }">{{ row.succeeded ?? 0 }} / {{ row.total ?? 0 }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="160">
              <template #default="{ row }">
                <ElButton link size="small" type="primary" @click="viewJobRows(row.id)">查看明细</ElButton>
                <ElButton link size="small" type="danger" @click="stopJob(row.id)">停止</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>

          <ElTable v-if="selectedJobRows.length" :data="selectedJobRows" border class="mt-4" size="small">
            <ElTableColumn label="行号" prop="row_index" width="70" />
            <ElTableColumn label="账号" prop="account_identifier" show-overflow-tooltip />
            <ElTableColumn label="状态" width="100">
              <template #default="{ row }">
                <ElTag :type="JOB_STATUS_TAG[row.status] || 'info'" size="small">
                  {{ formatJobStatus(row.status) }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="错误信息" prop="error" show-overflow-tooltip />
          </ElTable>
        </ElTabPane>

        <ElTabPane label="自助登录 & RT 提取" name="self-login">
          <ElRow :gutter="16">
            <ElCol :md="12" :xs="24" class="mb-4 md:mb-0">
              <ElCard shadow="never">
                <template #header><span class="font-medium">自助登录 OAuth</span></template>
                <ElForm label-position="top">
                  <ElFormItem label="供应批次">
                    <ElSelect v-model="selfLoginForm.batch_id" style="width: 100%">
                      <ElOption v-for="b in optionsData.batches || []" :key="b.id" :label="b.display_name" :value="b.id" />
                    </ElSelect>
                  </ElFormItem>
                  <ElFormItem label="客户端模板">
                    <ElSelect v-model="selfLoginForm.template_key" style="width: 100%">
                      <ElOption
                        v-for="t in optionsData.templates || []"
                        :key="t.template_key"
                        :label="t.name"
                        :value="t.template_key"
                      />
                    </ElSelect>
                  </ElFormItem>
                  <ElFormItem label="账号标识">
                    <ElInput v-model="selfLoginForm.account_identifier" placeholder="邮箱或标识" />
                  </ElFormItem>
                  <ElRow :gutter="12">
                    <ElCol :span="12">
                      <ElFormItem label="代理模式">
                        <ElSelect v-model="selfLoginForm.proxy_mode" style="width: 100%">
                          <ElOption label="平台代理" value="PLATFORM" />
                          <ElOption label="自定义代理" value="SUPPLIER" />
                        </ElSelect>
                      </ElFormItem>
                    </ElCol>
                    <ElCol :span="12">
                      <ElFormItem label="自定义代理 URL">
                        <ElInput v-model="selfLoginForm.proxy_url" placeholder="可选" />
                      </ElFormItem>
                    </ElCol>
                  </ElRow>
                  <ElFormItem label="Antigravity RT 直传（可选）">
                    <ElInput v-model="selfLoginForm.ag_rt" placeholder="可选填写 Refresh Token" />
                  </ElFormItem>
                  <ElSpace>
                    <ElButton type="primary" @click="handleSelfLoginStart">1. 创建自助登录会话</ElButton>
                    <ElButton v-if="selfLoginSession" type="danger" @click="handleSelfLoginAbandon">放弃会话</ElButton>
                  </ElSpace>
                </ElForm>

                <ElCard v-if="selfLoginSession" class="mt-4" shadow="never">
                  <ElDescriptions :column="1" border class="mb-3" size="small">
                    <ElDescriptionsItem label="交付单 ID">
                      {{ selfLoginSession.delivery_id || selfLoginSession.id || '-' }}
                    </ElDescriptionsItem>
                    <ElDescriptionsItem v-if="selfLoginSession.auth_url" label="授权链接">
                      <ElSpace wrap>
                        <ElLink :href="selfLoginSession.auth_url" target="_blank" type="primary">
                          {{ selfLoginSession.auth_url }}
                        </ElLink>
                        <ElButton size="small" @click="copyText(selfLoginSession.auth_url)">复制</ElButton>
                      </ElSpace>
                    </ElDescriptionsItem>
                  </ElDescriptions>
                  <ElInput v-model="selfLoginCallback" class="mb-2" placeholder="粘贴回调链接" />
                  <ElSpace>
                    <ElButton size="small" type="primary" @click="handleSelfLoginCallback">提交回调</ElButton>
                    <ElButton size="small" @click="handleSelfLoginCheckStatus">刷新状态</ElButton>
                  </ElSpace>
                </ElCard>
              </ElCard>
            </ElCol>

            <ElCol :md="12" :xs="24">
              <ElCard shadow="never">
                <template #header><span class="font-medium">Google RT 提取器</span></template>
                <ElButton class="mb-3" type="primary" @click="handleRtAuthUrl">1. 获取 Google 授权链接</ElButton>
                <div v-if="rtAuthUrl" class="mb-3 break-all">
                  <ElLink :href="rtAuthUrl" target="_blank" type="primary">{{ rtAuthUrl }}</ElLink>
                </div>
                <ElInput v-model="rtCallbackUrl" class="mb-3" placeholder="2. 粘贴 Google 授权回调链接" />
                <ElButton class="mb-3" type="primary" @click="handleRtExchange">3. 换取 Refresh Token</ElButton>
                <ElAlert
                  v-if="rtExchangeRes"
                  :title="`提取成功：${rtExchangeRes.email || '已保存至历史记录'}`"
                  class="mb-3"
                  show-icon
                  type="success"
                />

                <ElTable :data="rtRecords" border size="small">
                  <ElTableColumn label="邮箱" prop="email" show-overflow-tooltip />
                  <ElTableColumn label="操作" width="90">
                    <template #default="{ row }">
                      <ElButton link size="small" type="primary" @click="copyText(row.refresh_token)">复制 RT</ElButton>
                    </template>
                  </ElTableColumn>
                </ElTable>
              </ElCard>
            </ElCol>
          </ElRow>
        </ElTabPane>

        <ElTabPane label="手动交付单" name="deliveries">
          <ElForm class="mb-4" label-position="top">
            <ElRow :gutter="16">
              <ElCol :md="8" :xs="24">
                <ElFormItem label="供应批次">
                  <ElSelect v-model="deliveryForm.batch_id" style="width: 100%">
                    <ElOption v-for="b in optionsData.batches || []" :key="b.id" :label="b.display_name" :value="b.id" />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="客户端模板">
                  <ElSelect v-model="deliveryForm.template_key" style="width: 100%">
                    <ElOption
                      v-for="t in optionsData.templates || []"
                      :key="t.template_key"
                      :label="t.name"
                      :value="t.template_key"
                    />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="账号标识（必填）">
                  <ElInput v-model="deliveryForm.account_identifier" placeholder="邮箱或用户名" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="登录密码">
                  <ElInput v-model="deliveryForm.password" show-password type="password" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="辅助邮箱">
                  <ElInput v-model="deliveryForm.recovery_email" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="2FA 密钥">
                  <ElInput v-model="deliveryForm.two_factor" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="Session Key">
                  <ElInput v-model="deliveryForm.session_key" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="代理材料">
                  <ElInput v-model="deliveryForm.proxy_material" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="补充说明">
                  <ElInput v-model="deliveryForm.supplement" />
                </ElFormItem>
              </ElCol>
            </ElRow>
            <ElButton type="primary" @click="handleCreateDelivery">提交交付单</ElButton>
          </ElForm>

          <ElTable :data="deliveries" border size="small">
            <ElTableColumn label="交付单 ID" prop="id" show-overflow-tooltip width="180" />
            <ElTableColumn label="账号标识" prop="account_identifier" show-overflow-tooltip />
            <ElTableColumn label="状态" width="120">
              <template #default="{ row }">
                <ElTag :type="JOB_STATUS_TAG[row.state] || 'info'" size="small">
                  {{ formatJobStatus(row.state) }}
                </ElTag>
              </template>
            </ElTableColumn>
          </ElTable>
        </ElTabPane>
      </ElTabs>
    </ElCard>
  </Page>
</template>
