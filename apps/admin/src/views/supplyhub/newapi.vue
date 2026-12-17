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
  ElOption,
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

defineOptions({ name: 'SupplyHubNewApi' });

const PROTOCOL_OPTIONS = [
  'openai',
  'anthropic',
  'gemini',
  'azure',
  'deepseek',
  'aws',
  'vertex',
  'ali',
  'volcengine',
  'minimax',
  'mistral',
  'doubao',
  'custom',
];

const TASK_STATUS_LABEL: Record<string, string> = {
  completed: '已完成',
  failed: '失败',
  pending: '等待中',
  running: '执行中',
  succeeded: '成功',
};

const activeTab = ref('channels');
const loading = ref(false);
const hours = ref(24);
const dash = ref<Record<string, any>>({});

const resourceForm = reactive({
  name: '',
  protocol: 'openai',
  secret: '',
  site_ids: [] as string[],
  models: '',
  channel_group: 'default',
  azure_api_version: '',
  note: '',
});

const probeDialogVisible = ref(false);
const probing = ref(false);
const probeForm = reactive({
  channelId: '',
  channelName: '',
  model: '',
  endpoint: '',
  stream: false,
});

const siteList = computed<Array<Record<string, any>>>(() =>
  Array.isArray(dash.value.sites?.items)
    ? dash.value.sites.items
    : Array.isArray(dash.value.sites)
      ? dash.value.sites
      : [],
);

const channelList = computed<Array<Record<string, any>>>(() =>
  Array.isArray(dash.value.channels?.items)
    ? dash.value.channels.items
    : Array.isArray(dash.value.channels)
      ? dash.value.channels
      : [],
);

const resourceList = computed<Array<Record<string, any>>>(() =>
  Array.isArray(dash.value.resources?.items)
    ? dash.value.resources.items
    : Array.isArray(dash.value.resources)
      ? dash.value.resources
      : [],
);

const taskList = computed<Array<Record<string, any>>>(() =>
  Array.isArray(dash.value.tasks?.items)
    ? dash.value.tasks.items
    : Array.isArray(dash.value.tasks)
      ? dash.value.tasks
      : [],
);

const kpi = computed(() => ({
  channels: channelList.value.length,
  requests: Number(dash.value.usage?.requests ?? dash.value.overview?.requests ?? 0),
  resources: resourceList.value.length,
  sites: siteList.value.length,
}));

async function loadNewApi() {
  loading.value = true;
  try {
    dash.value = await supplyHubApi.getNewApiDashboard(hours.value);
  } finally {
    loading.value = false;
  }
}

function openProbeDialog(row: Record<string, any>) {
  probeForm.channelId = row.id;
  probeForm.channelName = row.name || row.id;
  probeForm.model = '';
  probeForm.endpoint = '';
  probeForm.stream = false;
  probeDialogVisible.value = true;
}

async function submitProbe() {
  probing.value = true;
  try {
    await supplyHubApi.probeChannel(probeForm.channelId, {
      endpoint: probeForm.endpoint.trim() || undefined,
      model: probeForm.model.trim() || undefined,
      stream: probeForm.stream,
    });
    ElMessage.success('渠道探测完成');
    probeDialogVisible.value = false;
    await loadNewApi();
  } finally {
    probing.value = false;
  }
}

async function toggleChannel(row: Record<string, any>) {
  if (row.enabled) {
    await supplyHubApi.disableChannel(row.id);
    ElMessage.success('渠道已停用');
  } else {
    await supplyHubApi.enableChannel(row.id);
    ElMessage.success('渠道已启用');
  }
  await loadNewApi();
}

async function testSite(id: string) {
  await supplyHubApi.testSite(id);
  ElMessage.success('站点测速已触发');
  await loadNewApi();
}

async function retryTask(id: string) {
  await supplyHubApi.retryTask(id);
  ElMessage.success('已触发重试');
  await loadNewApi();
}

async function createResource() {
  await supplyHubApi.createResource(resourceForm);
  ElMessage.success('API Key 资源已提交');
  resourceForm.secret = '';
  await loadNewApi();
}

onMounted(() => {
  void loadNewApi();
});

onActivated(() => {
  void loadNewApi();
});
</script>

<template>
  <Page description="Supply Hub API Key 渠道 (NewAPI)：站点测速、渠道探测与资源同步" title="API Key 渠道">
    <ElRow :gutter="16" class="mb-4">
      <ElCol :lg="6" :sm="12" :xs="24" class="mb-3 lg:mb-0">
        <ElCard shadow="never">
          <ElStatistic :value="kpi.sites" title="聚合站点数" />
        </ElCard>
      </ElCol>
      <ElCol :lg="6" :sm="12" :xs="24" class="mb-3 lg:mb-0">
        <ElCard shadow="never">
          <ElStatistic :value="kpi.channels" title="API 渠道数" />
        </ElCard>
      </ElCol>
      <ElCol :lg="6" :sm="12" :xs="24" class="mb-3 lg:mb-0">
        <ElCard shadow="never">
          <ElStatistic :value="kpi.resources" title="API 资源数" />
        </ElCard>
      </ElCol>
      <ElCol :lg="6" :sm="12" :xs="24">
        <ElCard shadow="never">
          <ElStatistic :value="kpi.requests" title="周期请求数" />
        </ElCard>
      </ElCol>
    </ElRow>

    <ElCard shadow="never">
      <div class="mb-4 flex items-center justify-between">
        <ElSpace>
          <ElSelect v-model="hours" style="width: 140px" @change="loadNewApi">
            <ElOption :value="24" label="近 24 小时" />
            <ElOption :value="72" label="近 72 小时" />
            <ElOption :value="168" label="近 7 天" />
          </ElSelect>
          <ElButton :loading="loading" type="primary" @click="loadNewApi">刷新大屏</ElButton>
        </ElSpace>
      </div>

      <ElTabs v-model="activeTab">
        <ElTabPane label="渠道列表" name="channels">
          <ElTable :data="channelList" border size="small">
            <ElTableColumn label="渠道名称" prop="name" show-overflow-tooltip min-width="160" />
            <ElTableColumn label="协议" prop="protocol" width="110" />
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag :type="row.enabled ? 'success' : 'info'" size="small">
                  {{ row.enabled ? '启用' : '停用' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="200">
              <template #default="{ row }">
                <ElButton link size="small" type="primary" @click="openProbeDialog(row)">探测</ElButton>
                <ElButton link size="small" type="primary" @click="toggleChannel(row)">
                  {{ row.enabled ? '停用' : '启用' }}
                </ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
        </ElTabPane>

        <ElTabPane label="聚合站点" name="sites">
          <ElTable :data="siteList" border size="small">
            <ElTableColumn label="站点名称" prop="name" show-overflow-tooltip min-width="160" />
            <ElTableColumn label="地址" prop="base_url" show-overflow-tooltip min-width="220" />
            <ElTableColumn label="实时 RPM / TPM" width="150">
              <template #default="{ row }">{{ row.rpm ?? 0 }} / {{ row.tpm ?? 0 }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="120">
              <template #default="{ row }">
                <ElButton link size="small" type="primary" @click="testSite(row.id)">测速</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
        </ElTabPane>

        <ElTabPane label="同步任务" name="tasks">
          <ElTable :data="taskList" border size="small">
            <ElTableColumn label="任务 ID" prop="id" show-overflow-tooltip width="180" />
            <ElTableColumn label="状态" width="120">
              <template #default="{ row }">
                <ElTag size="small">{{ TASK_STATUS_LABEL[row.status] || row.status || '-' }}</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="错误信息" prop="error" show-overflow-tooltip />
            <ElTableColumn label="操作" width="100">
              <template #default="{ row }">
                <ElButton link size="small" type="primary" @click="retryTask(row.id)">重试</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
        </ElTabPane>

        <ElTabPane label="新增 & 已提交资源" name="create">
          <ElForm class="mb-6" label-position="top">
            <ElRow :gutter="16">
              <ElCol :md="12" :xs="24">
                <ElFormItem label="资源名称（必填）">
                  <ElInput v-model="resourceForm.name" placeholder="例如 OpenAI-Key-01" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="12" :xs="24">
                <ElFormItem label="协议类型">
                  <ElSelect v-model="resourceForm.protocol" style="width: 100%">
                    <ElOption v-for="p in PROTOCOL_OPTIONS" :key="p" :label="p" :value="p" />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="12" :xs="24">
                <ElFormItem label="目标站点（必填）">
                  <ElSelect v-model="resourceForm.site_ids" multiple placeholder="选择目标站点" style="width: 100%">
                    <ElOption v-for="s in siteList" :key="s.id" :label="s.name" :value="s.id" />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="12" :xs="24">
                <ElFormItem label="渠道分组">
                  <ElInput v-model="resourceForm.channel_group" />
                </ElFormItem>
              </ElCol>
              <ElCol v-if="resourceForm.protocol === 'azure'" :md="12" :xs="24">
                <ElFormItem label="Azure API Version">
                  <ElInput v-model="resourceForm.azure_api_version" placeholder="例如 2024-02-01" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="12" :xs="24">
                <ElFormItem label="备注（可选）">
                  <ElInput v-model="resourceForm.note" placeholder="备注信息" />
                </ElFormItem>
              </ElCol>
            </ElRow>
            <ElFormItem label="API Key / Secret（必填）">
              <ElInput v-model="resourceForm.secret" show-password type="password" />
            </ElFormItem>
            <ElFormItem label="支持模型（逗号或换行分隔，必填）">
              <ElInput v-model="resourceForm.models" :rows="3" placeholder="gpt-4o, gpt-4o-mini" type="textarea" />
            </ElFormItem>
            <ElButton type="primary" @click="createResource">提交 API Key 资源</ElButton>
          </ElForm>

          <ElTable :data="resourceList" border size="small">
            <ElTableColumn label="资源名称" prop="name" show-overflow-tooltip min-width="160" />
            <ElTableColumn label="协议 / 分组" width="150">
              <template #default="{ row }">{{ row.protocol || '-' }} / {{ row.channel_group || 'default' }}</template>
            </ElTableColumn>
            <ElTableColumn label="更新时间" prop="updated_at" show-overflow-tooltip width="180" />
          </ElTable>
        </ElTabPane>
      </ElTabs>
    </ElCard>

    <ElDialog v-model="probeDialogVisible" :title="`探测渠道：${probeForm.channelName}`" width="460px">
      <ElForm label-width="100px">
        <ElFormItem label="测试模型">
          <ElInput v-model="probeForm.model" placeholder="留空使用默认模型" />
        </ElFormItem>
        <ElFormItem label="测试端点">
          <ElInput v-model="probeForm.endpoint" placeholder="留空使用默认端点" />
        </ElFormItem>
        <ElFormItem label="流式模式">
          <ElCheckbox v-model="probeForm.stream">启用 Stream 探测</ElCheckbox>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="probeDialogVisible = false">取消</ElButton>
        <ElButton :loading="probing" type="primary" @click="submitProbe">开始探测</ElButton>
      </template>
    </ElDialog>
  </Page>
</template>
