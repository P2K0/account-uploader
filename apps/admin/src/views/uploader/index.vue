<script lang="ts" setup>
import { computed, onActivated, onMounted, onUnmounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElCol,
  ElCollapse,
  ElCollapseItem,
  ElDescriptions,
  ElDescriptionsItem,
  ElDivider,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElLink,
  ElMessage,
  ElOption,
  ElRadioButton,
  ElRadioGroup,
  ElRow,
  ElSelect,
  ElSpace,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { uploaderApi } from '#/api/uploader';

defineOptions({ name: 'UploaderWorkbench' });

type ModeKey = 'batch' | 'device' | 'direct' | 'oauth';

interface ModeOption {
  key: ModeKey;
  label: string;
}

// 当前锁定聚焦 Antigravity 平台
const PROVIDER_ANTIGRAVITY = 'antigravity' as const;

const ANTIGRAVITY_MODES: ModeOption[] = [
  { key: 'direct', label: '直连单条上号' },
  { key: 'batch', label: '批量上号' },
  { key: 'oauth', label: 'OAuth 授权上号' },
  { key: 'device', label: '设备码流' },
];

const DIRECT_METHODS: Array<{ label: string; value: string }> = [
  { value: 'refresh_token', label: 'Refresh Token (refresh_token)' },
];

const provider = ref<'antigravity'>(PROVIDER_ANTIGRAVITY);
const mode = ref<ModeKey>('direct');
const optionsData = ref<Record<string, any>>({});

const form = reactive({
  name: '',
  groups: '',
  concurrency: undefined as number | undefined,
  proxy: '',
  proxy_pool_id: '',
  policy_template_id: '',
  disguise_bundle_id: '',
  activate: true,
  directMethod: 'refresh_token',
  directToken: '',
  batchMethod: 'refresh_token',
  batchText: '',
});

const submitting = ref(false);
const resultAlert = ref<null | { message: string; type: 'error' | 'success' }>(null);
const batchResults = ref<Array<Record<string, any>>>([]);

const oauthFlow = ref<null | Record<string, any>>(null);
const oauthCode = ref('');

const deviceFlow = ref<null | Record<string, any>>(null);
const deviceStatusText = ref('等待授权中...');
let devicePollTimer: null | ReturnType<typeof setInterval> = null;

const parsedBatchItems = computed(() => {
  const raw = form.batchText.trim();
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const sepMatch = line.match(/^([^|\s]+(?:\s[^|\s]+)*?)(?:\s*\|\s*|\s*----\s*)(.+)$/);
      if (sepMatch) {
        return { name: sepMatch[1]?.trim() || '', token: sepMatch[2]?.trim() || '' };
      }
      return { name: '', token: line };
    });
});

const groupSuggestions = computed<string[]>(() => {
  const byProvider = optionsData.value?.groups_by_provider?.[provider.value];
  if (Array.isArray(byProvider) && byProvider.length) return byProvider;
  return Array.isArray(optionsData.value?.groups) ? optionsData.value.groups : [];
});

const proxyPoolOptions = computed<Array<{ id: string; label: string }>>(() => {
  const rawList = Array.isArray(optionsData.value?.proxies) ? optionsData.value.proxies : [];
  return rawList
    .map((item: any) => {
      if (typeof item === 'string') {
        return { id: item, label: item };
      }
      const id = String(item?.id ?? item?.proxy_pool_id ?? item?.code ?? item?.value ?? '').trim();
      if (!id) return null;
      const name = String(item?.name ?? item?.label ?? '').trim();
      return {
        id,
        label: name && name !== id ? `${name} (${id})` : id,
      };
    })
    .filter((item): item is { id: string; label: string } => Boolean(item));
});

const policyTemplateOptions = computed<Array<{ id: string; label: string }>>(() => {
  const rawList = Array.isArray(optionsData.value?.policy_templates)
    ? optionsData.value.policy_templates
    : Array.isArray(optionsData.value?.policyTemplates)
      ? optionsData.value.policyTemplates
      : [];
  return rawList
    .map((item: any) => {
      if (typeof item === 'string') {
        return { id: item, label: item };
      }
      const id = String(item?.id ?? item?.template_id ?? item?.value ?? '').trim();
      if (!id) return null;
      const name = String(item?.name ?? item?.label ?? '').trim();
      return {
        id,
        label: name && name !== id ? `${name} (${id})` : id,
      };
    })
    .filter((item): item is { id: string; label: string } => Boolean(item));
});

interface TroubleshootGuideItem {
  category: string;
  keywords: string[];
  solutions: string[];
  symptoms: string;
  title: string;
}

const TROUBLESHOOTING_GUIDES: TroubleshootGuideItem[] = [
  {
    category: '网络与代理',
    title: '代理不通 / 超时 / 动态 IP 导致授权失败',
    keywords: ['ECONNREFUSED', 'ETIMEDOUT', 'proxy', '代理', '动态 IP', '407', 'tunnel'],
    symptoms: '请求上游超时、连接被拒绝、代理认证 407，或 OAuth 途中因出口 IP 频繁切换触发风控验证。',
    solutions: [
      '确认独立代理格式为 http://user:pass@host:port 或 socks5://user:pass@host:port，且账号密码无多余空格。',
      '优先在「代理池 ID」下拉框选择已验证可用的静态/粘性代理池；避免在 OAuth 登录过程中使用秒切动态 IP。',
      '若使用自定义代理池 ID，请先核对上游代理池是否已启用且配额未耗尽。',
    ],
  },
  {
    category: 'OAuth 回调',
    title: '回调地址错误 / State 失效 / 授权码过期',
    keywords: ['redirect_uri', 'invalid_state', 'state', 'callback', '回调', 'code', 'localhost'],
    symptoms: '提交回调链接时报 invalid_state、redirect_uri_mismatch，或提示授权流程不存在 / 已过期。',
    solutions: [
      '浏览器完成登录后会跳转到 http://localhost.../callback?code=...&state=...，请完整复制地址栏 URL（不要只截断一部分）。',
      '不要重复刷新或跨窗口复用同一个授权链接；若超时或失败，请点击「取消当前授权」后重新生成链接。',
    ],
  },
  {
    category: '账号风控',
    title: '免费号受限 / 账号封禁 / 地区不可用',
    keywords: ['banned', 'suspended', 'free', '封禁', '免费号', 'region', '403', 'disabled'],
    symptoms: '入库后状态直接变为「已封禁」，或报错提示账号无订阅权限、地区受限、账号已被停用。',
    solutions: [
      '核实账号本身是否具备 Antigravity 有效订阅权限，部分渠道策略模板不支持免费账号。',
      '检查代理出口地区是否在平台支持范围内，避免使用高风险共享机房 IP 批量上号。',
      '已封禁账号请勿反复刷新认证，建议先在目标平台官网确认账号状态后再决定是否删除。',
    ],
  },
  {
    category: '凭据与认证',
    title: '凭证失效 / Refresh Token 过期或格式错误',
    keywords: ['invalid_grant', 'token_expired', 'needs_auth', 'refresh_token', '凭证', '401'],
    symptoms: '导入或刷新认证时提示 invalid_grant、token_expired，或账号状态变为「认证异常」。',
    solutions: [
      '确认粘贴的 Refresh Token 勿混入多余换行或前缀空格。',
      '批量导入使用「名称|Token」或「名称----Token」格式时，确保每行一条且分隔符两侧无错位。',
      'Refresh Token 一旦在原客户端被吊销或单次消费，需通过 OAuth 授权或设备码重新获取最新凭据。',
    ],
  },
  {
    category: '策略与权限',
    title: '策略模板不匹配 / 并发或分组权限不足',
    keywords: ['policy', 'template', 'group', 'concurrency', '策略模板', '分组', '权限'],
    symptoms: '提交时提示策略模板无效、目标分组无权写入或并发参数超出供应商限制。',
    solutions: [
      '优先从「策略模板」下拉列表中选择当前账号可见的模板，不确定时可留空使用默认配置。',
      '确认「分组」名称属于当前供应商允许管理的分组范围，多个分组请使用英文逗号分隔。',
    ],
  },
];

const troubleshootKeyword = ref('');
const activeGuideCollapse = ref<string[]>([]);

const filteredGuides = computed(() => {
  const kw = troubleshootKeyword.value.trim().toLowerCase();
  if (!kw) return TROUBLESHOOTING_GUIDES;
  return TROUBLESHOOTING_GUIDES.filter((item) => {
    const haystack = [
      item.category,
      item.title,
      item.symptoms,
      ...item.keywords,
      ...item.solutions,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(kw);
  });
});

function buildBasePayload() {
  return {
    provider: provider.value,
    name: form.name.trim(),
    groups: form.groups.trim(),
    concurrency: form.concurrency,
    proxy: form.proxy.trim(),
    proxy_pool_id: form.proxy_pool_id.trim(),
    policy_template_id: form.policy_template_id,
    disguise_bundle_id: form.disguise_bundle_id,
    activate: form.activate,
  };
}

async function loadOptions() {
  try {
    const data = await uploaderApi.getOptions();
    optionsData.value = data || {};
    if (!form.groups && Array.isArray(data?.defaults?.groups) && data.defaults.groups.length) {
      form.groups = data.defaults.groups.join(',');
    }
    if (!form.proxy_pool_id && data?.defaults?.proxy_pool_id) {
      form.proxy_pool_id = data.defaults.proxy_pool_id;
    }
  } catch {
    // 忽略初始选项获取失败
  }
}

async function handleDirectSubmit() {
  if (!form.directToken.trim()) {
    ElMessage.warning('请填写 Refresh Token 凭据内容');
    return;
  }
  submitting.value = true;
  batchResults.value = [];
  resultAlert.value = null;
  try {
    const account = await uploaderApi.onboardDirect({
      ...buildBasePayload(),
      method: form.directMethod,
      token: form.directToken.trim(),
    });
    resultAlert.value = {
      type: 'success',
      message: `上号成功：${account?.name || account?.email || account?.id || '已入库'}`,
    };
    form.directToken = '';
    ElMessage.success('上号成功');
  } catch (err) {
    resultAlert.value = { type: 'error', message: (err as Error).message };
  } finally {
    submitting.value = false;
  }
}

async function handleBatchSubmit() {
  if (!parsedBatchItems.value.length) {
    ElMessage.warning('请先粘贴批量凭据列表');
    return;
  }
  submitting.value = true;
  batchResults.value = [];
  resultAlert.value = null;
  try {
    const summary = await uploaderApi.onboardBatch({
      provider: provider.value,
      method: form.batchMethod,
      base: buildBasePayload(),
      items: parsedBatchItems.value,
    });
    batchResults.value = summary?.results || [];
    resultAlert.value = {
      type: summary?.failed ? 'error' : 'success',
      message: `批量导入完成：总计 ${summary?.total ?? 0} 条，成功 ${summary?.succeeded ?? 0} 条，失败 ${summary?.failed ?? 0} 条`,
    };
  } catch (err) {
    resultAlert.value = { type: 'error', message: (err as Error).message };
  } finally {
    submitting.value = false;
  }
}

async function handleOAuthBegin() {
  submitting.value = true;
  resultAlert.value = null;
  try {
    oauthFlow.value = await uploaderApi.oauthBegin(buildBasePayload());
    oauthCode.value = '';
  } catch (err) {
    resultAlert.value = { type: 'error', message: (err as Error).message };
  } finally {
    submitting.value = false;
  }
}

async function handleOAuthComplete() {
  const flowId = oauthFlow.value?.flow_id || oauthFlow.value?.id;
  if (!flowId || !oauthCode.value.trim()) {
    ElMessage.warning('请填写回调链接或授权码');
    return;
  }
  submitting.value = true;
  try {
    const account = await uploaderApi.oauthComplete(flowId, {
      ...buildBasePayload(),
      code: oauthCode.value.trim(),
    });
    resultAlert.value = {
      type: 'success',
      message: `OAuth 上号成功：${account?.name || account?.email || account?.id || '已入库'}`,
    };
    oauthFlow.value = null;
    oauthCode.value = '';
  } catch (err) {
    resultAlert.value = { type: 'error', message: (err as Error).message };
  } finally {
    submitting.value = false;
  }
}

async function handleOAuthCancel() {
  const flowId = oauthFlow.value?.flow_id || oauthFlow.value?.id;
  if (flowId) {
    await uploaderApi.oauthCancel(flowId).catch(() => {});
  }
  oauthFlow.value = null;
  oauthCode.value = '';
}

function stopDevicePolling() {
  if (devicePollTimer) {
    clearInterval(devicePollTimer);
    devicePollTimer = null;
  }
}

async function pollDeviceOnce() {
  const flowId = deviceFlow.value?.flow_id || deviceFlow.value?.id;
  if (!flowId) return;
  try {
    const res = await uploaderApi.devicePoll(flowId, buildBasePayload());
    if (res?.status === 'completed' || res?.account) {
      stopDevicePolling();
      resultAlert.value = {
        type: 'success',
        message: `设备码上号成功：${res?.account?.name || res?.account?.id || '已入库'}`,
      };
      deviceFlow.value = null;
      deviceStatusText.value = '已完成授权';
    } else {
      deviceStatusText.value = `轮询中（${new Date().toLocaleTimeString()}）：等待用户完成授权...`;
    }
  } catch (err) {
    deviceStatusText.value = `轮询异常：${(err as Error).message}`;
  }
}

async function handleDeviceBegin() {
  submitting.value = true;
  stopDevicePolling();
  try {
    deviceFlow.value = await uploaderApi.deviceBegin(buildBasePayload());
    deviceStatusText.value = '等待授权中，系统每 5 秒自动检查...';
    devicePollTimer = setInterval(() => {
      void pollDeviceOnce();
    }, 5000);
  } catch (err) {
    resultAlert.value = { type: 'error', message: (err as Error).message };
  } finally {
    submitting.value = false;
  }
}

async function handleDeviceCancel() {
  stopDevicePolling();
  const flowId = deviceFlow.value?.flow_id || deviceFlow.value?.id;
  if (flowId) {
    await uploaderApi.deviceCancel(flowId).catch(() => {});
  }
  deviceFlow.value = null;
}

function copyText(text?: string) {
  if (!text) return;
  void navigator.clipboard.writeText(text);
  ElMessage.success('已复制到剪贴板');
}

function clearResult() {
  resultAlert.value = null;
  batchResults.value = [];
}

onMounted(() => {
  void loadOptions();
});

onActivated(() => {
  void loadOptions();
});

onUnmounted(() => {
  stopDevicePolling();
});
</script>

<template>
  <Page
    description="聚焦 Antigravity 平台，支持直连单条、批量导入、OAuth 授权与设备码流上号"
    title="Antigravity 上号工作台"
  >
    <ElCard class="mb-4" shadow="never">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <ElTag effect="dark" type="primary">Antigravity</ElTag>
          <span class="text-xs opacity-70">已锁定当前平台为 Antigravity</span>
        </div>

        <ElRadioGroup v-model="mode" size="small">
          <ElRadioButton v-for="item in ANTIGRAVITY_MODES" :key="item.key" :value="item.key">
            {{ item.label }}
          </ElRadioButton>
        </ElRadioGroup>
      </div>

      <ElForm label-position="top">
        <ElRow :gutter="16">
          <ElCol :md="12" :xs="24">
            <ElFormItem label="账号备注名（可选）">
              <ElInput v-model="form.name" clearable placeholder="留空则由系统自动命名" />
            </ElFormItem>
          </ElCol>
          <ElCol :md="12" :xs="24">
            <ElFormItem label="分组（可选，逗号分隔）">
              <ElSelect
                v-model="form.groups"
                allow-create
                clearable
                filterable
                placeholder="例如 default"
                style="width: 100%"
              >
                <ElOption v-for="g in groupSuggestions" :key="g" :label="g" :value="g" />
              </ElSelect>
            </ElFormItem>
          </ElCol>
        </ElRow>

        <ElCollapse class="mb-4">
          <ElCollapseItem name="advanced" title="高级选项（代理 / 模板 / 并发 / 启用状态）">
            <ElRow :gutter="16">
              <ElCol :md="8" :xs="24">
                <ElFormItem label="并发数（留空用默认）">
                  <ElInputNumber v-model="form.concurrency" :min="1" placeholder="默认" style="width: 100%" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="独立代理地址（可选）">
                  <ElInput v-model="form.proxy" clearable placeholder="http://user:pass@host:port" />
                </ElFormItem>
              </ElCol>
              <ElCol :md="8" :xs="24">
                <ElFormItem label="代理池 ID（可选）">
                  <ElSelect
                    v-model="form.proxy_pool_id"
                    allow-create
                    clearable
                    default-first-option
                    filterable
                    placeholder="选择代理池或输入自定义 ID（留空用默认）"
                    style="width: 100%"
                  >
                    <ElOption
                      v-for="p in proxyPoolOptions"
                      :key="p.id"
                      :label="p.label"
                      :value="p.id"
                    />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="12" :xs="24">
                <ElFormItem label="策略模板（Direct）">
                  <ElSelect
                    v-model="form.policy_template_id"
                    allow-create
                    clearable
                    default-first-option
                    filterable
                    placeholder="选择策略模板或输入自定义 ID（留空用默认）"
                    style="width: 100%"
                  >
                    <ElOption
                      v-for="t in policyTemplateOptions"
                      :key="t.id"
                      :label="t.label"
                      :value="t.id"
                    />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
              <ElCol :md="12" :xs="24">
                <ElFormItem label="伪装包（Direct / Admin）">
                  <ElSelect v-model="form.disguise_bundle_id" clearable placeholder="默认 / 不指定" style="width: 100%">
                    <ElOption
                      v-for="b in optionsData.disguise_bundles || []"
                      :key="b.id"
                      :label="b.name || b.id"
                      :value="b.id"
                    />
                  </ElSelect>
                </ElFormItem>
              </ElCol>
            </ElRow>
            <ElCheckbox v-model="form.activate">导入成功后立即启用账号（自动激活）</ElCheckbox>
          </ElCollapseItem>
        </ElCollapse>

        <ElDivider />

        <!-- 单条直连 -->
        <template v-if="mode === 'direct'">
          <ElFormItem label="导入方式">
            <ElSelect v-model="form.directMethod" style="width: 320px">
              <ElOption v-for="m in DIRECT_METHODS" :key="m.value" :label="m.label" :value="m.value" />
            </ElSelect>
          </ElFormItem>
          <ElFormItem label="凭据内容（Refresh Token）">
            <ElInput
              v-model="form.directToken"
              :rows="5"
              placeholder="请粘贴 Antigravity Refresh Token 内容"
              type="textarea"
            />
          </ElFormItem>
          <ElButton :loading="submitting" type="primary" @click="handleDirectSubmit">提交上号</ElButton>
        </template>

        <!-- 批量上号 -->
        <template v-else-if="mode === 'batch'">
          <ElFormItem label="批量导入方式">
            <ElSelect v-model="form.batchMethod" style="width: 320px">
              <ElOption v-for="m in DIRECT_METHODS" :key="m.value" :label="m.label" :value="m.value" />
            </ElSelect>
          </ElFormItem>
          <ElFormItem :label="`批量列表（每行一条，已识别 ${parsedBatchItems.length} 条记录）`">
            <ElInput
              v-model="form.batchText"
              :rows="8"
              placeholder="每行一条 Refresh Token，或使用 名称|Token、名称----Token 格式"
              type="textarea"
            />
          </ElFormItem>
          <ElButton :loading="submitting" type="primary" @click="handleBatchSubmit">开始批量导入</ElButton>
        </template>

        <!-- OAuth 网页授权 -->
        <template v-else-if="mode === 'oauth'">
          <ElSpace class="mb-4">
            <ElButton :loading="submitting" type="primary" @click="handleOAuthBegin">
              1. 生成 Antigravity OAuth 授权链接
            </ElButton>
            <ElButton v-if="oauthFlow" type="danger" @click="handleOAuthCancel">取消当前授权</ElButton>
          </ElSpace>

          <ElCard v-if="oauthFlow" shadow="never">
            <ElAlert
              :closable="false"
              class="mb-4"
              show-icon
              title="请打开下方授权链接完成登录，并将浏览器最终跳转的回调链接或授权码粘贴到下方："
              type="info"
            />
            <div class="mb-4 flex flex-wrap items-center gap-2 break-all">
              <ElLink
                :href="oauthFlow.auth_url || oauthFlow.url"
                rel="noopener noreferrer"
                target="_blank"
                type="primary"
              >
                {{ oauthFlow.auth_url || oauthFlow.url }}
              </ElLink>
              <ElButton size="small" @click="copyText(oauthFlow.auth_url || oauthFlow.url)">复制链接</ElButton>
            </div>
            <ElFormItem label="2. 回调链接或授权码 (code)">
              <ElInput v-model="oauthCode" placeholder="粘贴 http://localhost.../callback?code=... 或直接粘贴 code" />
            </ElFormItem>
            <ElButton :loading="submitting" type="primary" @click="handleOAuthComplete">3. 提交完成上号</ElButton>
          </ElCard>
        </template>

        <!-- Device Code 设备码流 -->
        <template v-else-if="mode === 'device'">
          <ElSpace class="mb-4">
            <ElButton :loading="submitting" type="primary" @click="handleDeviceBegin">1. 获取设备码</ElButton>
            <ElButton v-if="deviceFlow" type="danger" @click="handleDeviceCancel">取消等待</ElButton>
          </ElSpace>

          <ElCard v-if="deviceFlow" shadow="never">
            <ElDescriptions :column="1" border size="small">
              <ElDescriptionsItem label="设备码">
                <ElSpace>
                  <ElTag class="font-mono text-base font-bold" size="large" type="primary">
                    {{ deviceFlow.user_code || '----' }}
                  </ElTag>
                  <ElButton size="small" @click="copyText(deviceFlow.user_code)">复制设备码</ElButton>
                  <ElButton size="small" type="primary" @click="pollDeviceOnce">立即检查一次</ElButton>
                </ElSpace>
              </ElDescriptionsItem>
              <ElDescriptionsItem label="验证链接">
                <ElLink
                  :href="deviceFlow.verification_uri_complete || deviceFlow.verification_uri"
                  rel="noopener noreferrer"
                  target="_blank"
                  type="primary"
                >
                  {{ deviceFlow.verification_uri_complete || deviceFlow.verification_uri }}
                </ElLink>
              </ElDescriptionsItem>
              <ElDescriptionsItem label="轮询状态">
                {{ deviceStatusText }}
              </ElDescriptionsItem>
            </ElDescriptions>
          </ElCard>
        </template>
      </ElForm>
    </ElCard>

    <ElCard v-if="resultAlert || batchResults.length" class="mb-4" shadow="never">
      <template #header>
        <div class="flex items-center justify-between">
          <span class="font-medium">执行结果</span>
          <ElButton size="small" @click="clearResult">清空</ElButton>
        </div>
      </template>
      <ElAlert
        v-if="resultAlert"
        :closable="false"
        :title="resultAlert.message"
        :type="resultAlert.type"
        class="mb-4"
        show-icon
      />
      <ElTable v-if="batchResults.length" :data="batchResults" border size="small">
        <ElTableColumn label="#" prop="index" width="60" />
        <ElTableColumn label="账号名称" prop="name" show-overflow-tooltip width="200" />
        <ElTableColumn label="结果" width="100">
          <template #default="{ row }">
            <ElTag :type="row.ok ? 'success' : 'danger'" size="small">
              {{ row.ok ? '成功' : '失败' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="详情 / 错误信息" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.ok ? row.account?.id || '已入库' : row.error || '未知错误' }}
          </template>
        </ElTableColumn>
      </ElTable>
    </ElCard>

    <!-- 常见上号报错与处理指南 -->
    <ElCard shadow="never">
      <ElCollapse v-model="activeGuideCollapse">
        <ElCollapseItem name="troubleshoot" title="常见上号报错与处理指南（代理 / 回调 / 封禁 / 凭证自助排查）">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <ElInput
              v-model="troubleshootKeyword"
              clearable
              placeholder="输入报错关键字过滤，如：代理、redirect_uri、banned、invalid_grant"
              style="max-width: 420px"
            />
            <span class="text-xs opacity-65">共匹配 {{ filteredGuides.length }} 条排查建议</span>
          </div>

          <ElRow v-if="filteredGuides.length" :gutter="16">
            <ElCol
              v-for="guide in filteredGuides"
              :key="guide.title"
              :md="12"
              :xs="24"
              class="mb-4 flex"
            >
              <ElCard body-style="padding: 12px 14px" class="w-full" shadow="never">
                <div class="mb-1.5 flex items-center justify-between gap-2">
                  <span class="text-sm font-medium">{{ guide.title }}</span>
                  <ElTag size="small" type="info">{{ guide.category }}</ElTag>
                </div>
                <div class="mb-2 text-xs opacity-75">常见现象：{{ guide.symptoms }}</div>
                <ul class="list-disc space-y-1 pl-4 text-xs leading-relaxed">
                  <li v-for="step in guide.solutions" :key="step">{{ step }}</li>
                </ul>
                <div class="mt-2 flex flex-wrap gap-1">
                  <ElTag
                    v-for="kw in guide.keywords"
                    :key="kw"
                    effect="plain"
                    size="small"
                    type="warning"
                  >
                    {{ kw }}
                  </ElTag>
                </div>
              </ElCard>
            </ElCol>
          </ElRow>
          <ElAlert
            v-else
            :closable="false"
            show-icon
            title="未找到匹配的报错指南，请尝试更换关键字或清空过滤条件。"
            type="info"
          />
        </ElCollapseItem>
      </ElCollapse>
    </ElCard>
  </Page>
</template>
