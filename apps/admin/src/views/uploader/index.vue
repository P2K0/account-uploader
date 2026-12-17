<script lang="ts" setup>
import { computed, onActivated, onMounted, onUnmounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';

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
  ElRow,
  ElSelect,
  ElSpace,
  ElTable,
  ElTableColumn,
  ElTabPane,
  ElTabs,
  ElTag,
} from 'element-plus';

import { uploaderApi } from '#/api/uploader';

defineOptions({ name: 'UploaderWorkbench' });

const router = useRouter();

type ModeKey = 'batch' | 'device' | 'direct' | 'oauth';

interface ModeOption {
  key: ModeKey;
  label: string;
}

// MVP 固定只交付 Antigravity 平台
const PROVIDER = 'antigravity';

const availableModes: ModeOption[] = [
  { key: 'direct', label: '直连单条上号' },
  { key: 'batch', label: '批量上号' },
  { key: 'oauth', label: 'OAuth 授权上号' },
  { key: 'device', label: '设备码流' },
];

const availableDirectMethods = [{ value: 'refresh_token', label: 'Refresh Token (refresh_token)' }];

const mode = ref<ModeKey>('direct');
const optionsData = ref<Record<string, any>>({});

const form = reactive({
  name: '',
  concurrency: undefined as number | undefined,
  proxy: '',
  proxy_pool_id: '',
  activate: true,
  directMethod: 'refresh_token',
  directToken: '',
  batchMethod: 'refresh_token',
  batchText: '',
});

const submitting = ref(false);
const resultAlert = ref<null | { message: string; type: 'error' | 'success' }>(null);
const batchResults = ref<Array<Record<string, any>>>([]);
const batchFileInput = ref<HTMLInputElement | null>(null);

const oauthFlow = ref<null | Record<string, any>>(null);
const oauthCode = ref('');
const oauthAuthorizeUrl = computed(
  () => oauthFlow.value?.authorize_url || oauthFlow.value?.auth_url || oauthFlow.value?.url || '',
);

const deviceFlow = ref<null | Record<string, any>>(null);
const deviceStatusText = ref('等待授权中...');
let devicePollTimer: null | ReturnType<typeof setInterval> = null;

interface ParsedBatchItem {
  name: string;
  proxy?: string;
  rawLine: string;
  token: string;
}

function normalizeJsonBatchEntry(entry: Record<string, any>): null | ParsedBatchItem {
  const token = String(
    entry?.refresh_token ?? entry?.refreshToken ?? entry?.token ?? entry?.setup_token ?? '',
  ).trim();
  if (!token) return null;
  const name = String(entry?.name ?? entry?.email ?? entry?.account ?? '').trim();
  const proxy = String(entry?.proxy ?? entry?.proxy_url ?? '').trim();
  return {
    name,
    proxy: proxy || undefined,
    rawLine: name ? `${name}|${token}` : token,
    token,
  };
}

const parsedBatchItems = computed<ParsedBatchItem[]>(() => {
  const raw = form.batchText.trim();
  if (!raw) return [];

  // 支持整段 JSON 数组导入
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return arr
          .map((item) => (item && typeof item === 'object' ? normalizeJsonBatchEntry(item) : null))
          .filter((item): item is ParsedBatchItem => Boolean(item));
      }
    } catch {
      // 回退到按行解析
    }
  }

  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.startsWith('{') && line.endsWith('}')) {
        try {
          const obj = JSON.parse(line);
          const normalized = obj && typeof obj === 'object' ? normalizeJsonBatchEntry(obj) : null;
          if (normalized) return normalized;
        } catch {
          // 回退到文本分隔解析
        }
      }
      const sepMatch = line.match(/^([^|\s]+(?:\s[^|\s]+)*?)(?:\s*\|\s*|\s*----\s*)(.+)$/);
      if (sepMatch) {
        return {
          name: sepMatch[1]?.trim() || '',
          rawLine: line,
          token: sepMatch[2]?.trim() || '',
        };
      }
      return { name: '', rawLine: line, token: line };
    });
});

// 客户端预检：统计重复 Token 与空 Token
const batchPrecheck = computed(() => {
  const seenTokens = new Set<string>();
  let duplicateCount = 0;
  let invalidCount = 0;
  const deduped: ParsedBatchItem[] = [];

  for (const item of parsedBatchItems.value) {
    if (!item.token) {
      invalidCount += 1;
      continue;
    }
    if (seenTokens.has(item.token)) {
      duplicateCount += 1;
      continue;
    }
    seenTokens.add(item.token);
    deduped.push(item);
  }

  return {
    total: parsedBatchItems.value.length,
    valid: deduped.length,
    duplicateCount,
    invalidCount,
    dedupedItems: deduped,
  };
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

function buildBasePayload() {
  return {
    provider: PROVIDER,
    name: form.name.trim(),
    concurrency: form.concurrency,
    proxy: form.proxy.trim(),
    proxy_pool_id: form.proxy_pool_id.trim(),
    activate: form.activate,
  };
}

async function loadOptions() {
  try {
    const data = await uploaderApi.getOptions();
    optionsData.value = data || {};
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
    const payload: Record<string, any> = {
      ...buildBasePayload(),
      method: form.directMethod,
      token: form.directToken.trim(),
    };
    const account = await uploaderApi.onboardDirect(payload);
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
  if (!batchPrecheck.value.dedupedItems.length) {
    ElMessage.warning('请先粘贴或导入有效的批量凭据');
    return;
  }
  submitting.value = true;
  batchResults.value = [];
  resultAlert.value = null;
  try {
    const summary = await uploaderApi.onboardBatch({
      provider: PROVIDER,
      method: form.batchMethod,
      base: buildBasePayload(),
      items: batchPrecheck.value.dedupedItems.map(({ name, proxy, token }) => ({
        name,
        proxy,
        token,
      })),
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

function triggerBatchFileSelect() {
  batchFileInput.value?.click();
}

async function handleBatchFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files;
  if (!files?.length) return;
  const chunks: string[] = [];
  for (const file of Array.from(files)) {
    chunks.push(await file.text());
  }
  const merged = chunks.map((text) => text.trim()).filter(Boolean).join('\n');
  form.batchText = form.batchText.trim() ? `${form.batchText.trim()}\n${merged}` : merged;
  input.value = '';
  ElMessage.success(`已读取 ${files.length} 个文件`);
}

function refillFailedBatchItems() {
  const failedItems = batchResults.value.filter((row) => !row.ok);
  if (!failedItems.length) return;
  const lines = failedItems.map((row) => {
    const idx = Number(row.index) - 1;
    const sourceItem = batchPrecheck.value.dedupedItems[idx];
    if (sourceItem?.rawLine) return sourceItem.rawLine;
    return row.name || '';
  });
  form.batchText = lines.filter(Boolean).join('\n');
  ElMessage.info(`已回填 ${lines.filter(Boolean).length} 条失败记录到批量输入框`);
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
  <Page>
    <div class="sp-workbench-page">
      <div class="sp-page-header">
        <div>
          <h1 class="sp-page-title">交付与录入</h1>
          <p class="sp-page-subtitle">支持单号 OAuth 授权、本地 Token 导入与批量并发上号任务。</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ElButton @click="router.push('/faq')">常见问题 (FAQ)</ElButton>
        </div>
      </div>

      <ElCard class="mb-4" shadow="never">
        <ElTabs v-model="mode" class="mb-4">
          <ElTabPane
            v-for="item in availableModes"
            :key="item.key"
            :label="item.label"
            :name="item.key"
          />
        </ElTabs>

        <ElForm label-position="top">
        <ElRow :gutter="16">
          <ElCol :md="12" :xs="24">
            <ElFormItem label="账号备注名（可选）">
              <ElInput v-model="form.name" clearable placeholder="留空则由系统自动命名" />
            </ElFormItem>
          </ElCol>
          <ElCol :md="12" :xs="24">
            <ElFormItem label="并发数（留空用默认）">
              <ElInputNumber v-model="form.concurrency" :min="1" placeholder="默认" style="width: 100%" />
            </ElFormItem>
          </ElCol>
        </ElRow>

        <ElRow :gutter="16">
          <ElCol :md="12" :xs="24">
            <ElFormItem label="独立代理地址（可选）">
              <ElInput v-model="form.proxy" clearable placeholder="http://user:pass@host:port" />
            </ElFormItem>
          </ElCol>
          <ElCol :md="12" :xs="24">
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
        </ElRow>
        <div class="mb-5">
          <ElCheckbox v-model="form.activate">导入成功后立即启用账号（自动激活）</ElCheckbox>
        </div>

        <!-- 单条直连 -->
        <template v-if="mode === 'direct'">
          <ElFormItem label="导入方式">
            <ElSelect v-model="form.directMethod" style="width: 320px">
              <ElOption v-for="m in availableDirectMethods" :key="m.value" :label="m.label" :value="m.value" />
            </ElSelect>
          </ElFormItem>
          <ElFormItem :label="`凭据内容（${form.directMethod}）`">
            <ElInput
              v-model="form.directToken"
              :rows="5"
              :placeholder="`请粘贴 ${PROVIDER} ${form.directMethod} 凭据内容`"
              type="textarea"
            />
          </ElFormItem>
          <ElButton :loading="submitting" type="primary" @click="handleDirectSubmit">提交上号</ElButton>
        </template>

        <!-- 批量上号 -->
        <template v-else-if="mode === 'batch'">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <ElFormItem class="!mb-0" label="批量导入方式">
              <ElSelect v-model="form.batchMethod" style="width: 280px">
                <ElOption v-for="m in availableDirectMethods" :key="m.value" :label="m.label" :value="m.value" />
              </ElSelect>
            </ElFormItem>
            <div class="flex items-center gap-2">
              <input
                ref="batchFileInput"
                accept=".json,.jsonl,.txt"
                class="hidden"
                multiple
                type="file"
                @change="handleBatchFileChange"
              />
              <ElButton @click="triggerBatchFileSelect">导入 .json / .jsonl / .txt 文件</ElButton>
            </div>
          </div>
          <div v-if="batchPrecheck.total > 0" class="mb-3 flex flex-wrap items-center gap-2">
            <span class="sp-status-pill is-accent tabular-nums">已识别 {{ batchPrecheck.total }} 条</span>
            <span class="sp-status-pill is-green tabular-nums">可提交 {{ batchPrecheck.valid }} 条</span>
            <span v-if="batchPrecheck.duplicateCount > 0" class="sp-status-pill is-yellow tabular-nums">
              已自动去重 {{ batchPrecheck.duplicateCount }} 条重复 Token
            </span>
            <span v-if="batchPrecheck.invalidCount > 0" class="sp-status-pill is-red tabular-nums">
              空/无效 {{ batchPrecheck.invalidCount }} 条
            </span>
          </div>
          <ElFormItem label="批量列表（支持 JSON 数组、NDJSON、名称|Token、名称----Token 或纯 Token）">
            <ElInput
              v-model="form.batchText"
              :rows="8"
              placeholder="每行一条 Refresh Token，支持 名称|Token、名称----Token、NDJSON 或 JSON 数组"
              type="textarea"
            />
          </ElFormItem>
          <ElButton :loading="submitting" type="primary" @click="handleBatchSubmit">
            开始批量导入（{{ batchPrecheck.valid }} 条）
          </ElButton>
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
            <div v-if="oauthAuthorizeUrl" class="mb-4 flex flex-wrap items-center gap-2 break-all">
              <ElLink
                :href="oauthAuthorizeUrl"
                rel="noopener noreferrer"
                target="_blank"
                type="primary"
              >
                {{ oauthAuthorizeUrl }}
              </ElLink>
              <ElButton @click="copyText(oauthAuthorizeUrl)">复制链接</ElButton>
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
            <ElDescriptions :column="1" border>
              <ElDescriptionsItem label="设备码">
                <ElSpace>
                  <ElTag class="font-mono text-base font-bold" size="large" type="primary">
                    {{ deviceFlow.user_code || '----' }}
                  </ElTag>
                  <ElButton @click="copyText(deviceFlow.user_code)">复制设备码</ElButton>
                  <ElButton type="primary" @click="pollDeviceOnce">立即检查一次</ElButton>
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
          <ElSpace>
            <ElButton
              v-if="batchResults.some((item) => !item.ok)"
              type="warning"
              @click="refillFailedBatchItems"
            >
              回填失败项重试
            </ElButton>
            <ElButton @click="clearResult">清空</ElButton>
          </ElSpace>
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
      <ElTable v-if="batchResults.length" :data="batchResults" border>
        <ElTableColumn label="#" prop="index" width="60" />
        <ElTableColumn label="账号名称" prop="name" show-overflow-tooltip width="200" />
        <ElTableColumn label="结果" width="100">
          <template #default="{ row }">
            <ElTag :type="row.ok ? 'success' : 'danger'">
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
    </div>
  </Page>
</template>
