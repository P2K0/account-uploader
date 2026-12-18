<script lang="ts">
import type { StatusTone } from '#/api/uploader';

// 布局关闭页签缓存时路由会重新挂载。仅在当前登录对象存活期间保留视图与非密钥草稿。
const tabs = {
  channels: '渠道',
  sites: '聚合站点',
  tasks: '同步任务',
  resources: 'API Key 资源',
};
type Tab = keyof typeof tabs;
type Row = Record<string, unknown>;
interface Result {
  tone: StatusTone;
  message: string;
}
function blankResource() {
  return {
    name: '',
    protocol: 'openai',
    channel_group: 'default',
    note: '',
    site_ids: [] as string[],
    models: [] as string[],
    azure_api_version: '',
  };
}
const sessions = new WeakMap<
  object,
  {
    tab: Tab;
    filter: string;
    hours: number;
    draft: ReturnType<typeof blankResource>;
    probes: Map<string, Result>;
    speeds: Map<string, Result>;
  }
>();
</script>

<script lang="ts" setup>
import type { FormInstance } from 'element-plus';

import type { Choice } from '#/components/starpivot/types';

import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue';

import { Page } from '@vben/common-ui';
import { Plus, RotateCw } from '@vben/icons';
import { useUserStore } from '@vben/stores';

import {
  ElButton,
  ElCheckbox,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputTag,
  ElMessage,
  ElOption,
  ElSegmented,
  ElSelect,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTabPane,
  ElTabs,
} from 'element-plus';

import { formatStatusMessage, supplyHubApi } from '#/api/uploader';
import SpConfirm from '#/components/starpivot/SpConfirm.vue';
import SpDrawer from '#/components/starpivot/SpDrawer.vue';
import SpInlineResult from '#/components/starpivot/SpInlineResult.vue';
import SpMetrics from '#/components/starpivot/SpMetrics.vue';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpSecretField from '#/components/starpivot/SpSecretField.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpStatusTabs from '#/components/starpivot/SpStatusTabs.vue';
import SpStatusTag from '#/components/starpivot/SpStatusTag.vue';
import { useGatewayStatus } from '#/components/starpivot/useGatewayStatus';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';

defineOptions({ name: 'SupplyHubNewApi' });

const protocols: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
  azure: 'Azure OpenAI',
  deepseek: 'DeepSeek',
  aws: 'Amazon Bedrock',
  vertex: 'Vertex AI',
  ali: '阿里云百炼',
  volcengine: '火山引擎',
  minimax: 'MiniMax',
  mistral: 'Mistral AI',
  doubao: '豆包',
  custom: '自定义',
};
const windows = [
  { label: '近 24 小时', value: 24 },
  { label: '近 72 小时', value: 72 },
  { label: '近 7 天', value: 168 },
];
const user = useUserStore();
const saved = user.userInfo?.roles?.includes('admin') ? sessions.get(user.userInfo) : undefined;
const activeTab = ref<Tab>(saved?.tab ?? 'channels');
const filter = ref(saved?.filter ?? 'all');
const hours = ref(saved?.hours ?? 24);
const identity = computed(() => {
  const info = user.userInfo;
  return import.meta.env.VITE_ENABLE_SUPPLYHUB === 'true' && info?.roles?.includes('admin')
    ? JSON.stringify([info.userId, info.username])
    : '';
});
const gateway = useGatewayStatus();
const hub = computed(() => gateway.entries.value.find((entry) => entry.key === 'supplyhub'));
const online = computed(() => hub.value?.state === 'online');
const checking = computed(() => !hub.value || hub.value.state === 'checking');
const reconnecting = ref(false);
const loading = ref(false);
const failed = ref(false);
const updatedAt = ref<Date>();
const dashboard = shallowRef<ReturnType<typeof snapshot>>();
const active = ref(false);
const writable = computed(() =>
  Boolean(
    identity.value &&
    active.value &&
    online.value &&
    !reconnecting.value &&
    !gateway.reconnecting.value &&
    !failed.value,
  ),
);

function safe(value: unknown) {
  return formatStatusMessage(value)
    .replaceAll(/[\r\n]+/g, ' ')
    .trim();
}
function product(value: unknown) {
  const key = String(value ?? '')
    .trim()
    .toLowerCase();
  return Object.hasOwn(protocols, key) ? protocols[key] : key ? '其他协议' : '—';
}
function address(value: unknown) {
  try {
    const url = new URL(String(value));
    if (!['http:', 'https:'].includes(url.protocol)) return '—';
    return safe(url.origin + (url.pathname === '/' ? '' : url.pathname));
  } catch {
    return '—';
  }
}
function numeric(value: unknown) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function integer(n: null | number) {
  return n?.toLocaleString('en-US') ?? '—';
}
function compact(n: null | number) {
  if (n === null) return '—';
  const unit = n >= 1e9 ? 1e9 : n >= 1e6 ? 1e6 : n >= 1e3 ? 1e3 : 1;
  return unit === 1
    ? integer(n)
    : Number((n / unit).toFixed(1)) + (unit === 1e9 ? 'B' : unit === 1e6 ? 'M' : 'K');
}
function date(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return;
  const at = new Date(value);
  if (Number.isFinite(at.getTime())) return at;
}
function relative(at?: Date) {
  if (!at) return '—';
  const minutes = Math.floor((Date.now() - at.getTime()) / 60_000);
  if (minutes < 0) return '—';
  if (minutes >= 1440) return Math.floor(minutes / 1440) + ' 天前';
  if (minutes >= 60) return Math.floor(minutes / 60) + ' 小时前';
  return minutes ? minutes + ' 分钟前' : '刚刚';
}
function list<T>(data: unknown, map: (item: Row) => T) {
  const page = data as { items?: unknown; total?: unknown };
  const items = Array.isArray(data) ? data : page?.items;
  if (!Array.isArray(items) || items.some((item) => !item || typeof item !== 'object')) return;
  const rows = items.map(map);
  const total = Math.max(rows.length, numeric(page.total) ?? 0);
  return { rows, total, partial: total > rows.length };
}
function named(row: Row) {
  const id = String(row.id ?? '').trim();
  return { id, name: safe(row.name) || safe(id) || '—' };
}
function snapshot(data: Row, windowHours: number) {
  return {
    hours: windowHours,
    requests: numeric((data.usage as null | Row)?.requests),
    overview: numeric((data.overview as null | Row)?.requests),
    sites: list(data.sites, (row) => ({
      ...named(row),
      address: address(row.base_url),
      rpm: numeric(row.rpm),
      tpm: numeric(row.tpm),
    })),
    channels: list(data.channels, (row) => ({
      ...named(row),
      protocol: product(row.protocol),
      enabled: typeof row.enabled === 'boolean' ? row.enabled : null,
    })),
    tasks: list(data.tasks, (row) => {
      const status = String(row.status ?? '');
      const group = ['pending', 'running'].includes(status)
        ? 'active'
        : ['completed', 'succeeded'].includes(status)
          ? 'done'
          : status === 'failed'
            ? 'failed'
            : 'other';
      return {
        id: String(row.id ?? ''),
        label: safe(row.id) || '—',
        status,
        group,
        error: safe(row.error),
      };
    }),
    resources: list(data.resources, (row) => ({
      name: safe(row.name) || '—',
      protocol: product(row.protocol),
      protocolKey: safe(row.protocol),
      group: safe(row.channel_group) || 'default',
      count: Array.isArray(row.site_ids) ? row.site_ids.length : numeric(row.site_count),
      updated: date(row.updated_at),
    })),
  };
}
type Channel = NonNullable<ReturnType<typeof snapshot>['channels']>['rows'][number];
const incomplete = computed(() => {
  const data = dashboard.value;
  return Boolean(
    data &&
    (!data.channels || !data.sites || !data.tasks || !data.resources || data.requests === null),
  );
});
const current = computed(() => dashboard.value?.[activeTab.value]);
const tasks = computed(() => dashboard.value?.tasks?.rows ?? []);
const taskFilters = computed<Choice[]>(() =>
  Object.entries({
    all: '全部',
    active: '执行中',
    failed: '失败',
    done: '已完成',
  }).map(([key, label]) => {
    const count =
      key === 'all' ? tasks.value.length : tasks.value.filter((task) => task.group === key).length;
    return {
      key,
      label,
      count,
      tone: key === 'failed' && count ? 'bad' : undefined,
    };
  }),
);
const failures = computed(
  () => taskFilters.value.find((item) => item.key === 'failed')?.count ?? 0,
);
const filteredTasks = computed(() =>
  tasks.value.filter((task) => filter.value === 'all' || task.group === filter.value),
);
const showSiteCount = computed(() =>
  dashboard.value?.resources?.rows.some((row) => row.count !== null),
);
const metrics = computed(() => {
  const data = dashboard.value;
  const requests = data?.hours === hours.value ? data.requests : null;
  const overview = data?.hours === hours.value ? data.overview : null;
  const amount = requests ?? overview ?? null;
  const label = windows.find((option) => option.value === hours.value)?.label;
  return [
    { key: 'sites', label: '聚合站点数', value: data?.sites?.total ?? null },
    {
      key: 'channels',
      label: 'API 渠道数',
      value: data?.channels?.total ?? null,
    },
    {
      key: 'resources',
      label: 'API 资源数',
      value: data?.resources?.total ?? null,
    },
    {
      key: 'usage',
      label: '周期请求数',
      value: compact(amount),
      description: integer(amount),
      detail:
        requests !== null
          ? label + '累计'
          : overview !== null
            ? '总览值 · 周期未确认'
            : '周期数据不可用',
    },
  ];
});
function sum(key: 'rpm' | 'tpm') {
  const sites = dashboard.value?.sites;
  if (!sites || sites.partial || sites.rows.some((row) => row[key] === null)) return null;
  return sites.rows.reduce((n, row) => n + (row[key] ?? 0), 0);
}
const throughput = computed(() => ({ rpm: sum('rpm'), tpm: sum('tpm') }));
const counts = computed(() => {
  const { channels, resources } = dashboard.value ?? {};
  return {
    enabled: channels?.rows.filter((row) => row.enabled === true).length,
    disabled: channels?.rows.filter((row) => row.enabled === false).length,
    unknown: channels?.rows.filter((row) => row.enabled === null).length,
    protocols: new Set(resources?.rows.map((row) => row.protocolKey).filter(Boolean)).size,
    groups: new Set(resources?.rows.map((row) => row.group)).size,
  };
});

// 连接检查由布局合并。切换窗口和写入回读可以抢先于旧快照完成。
let revision = 0;
let pendingHours: number | undefined;
async function load(force = false) {
  if (!active.value || !identity.value || !online.value) return;
  const windowHours = hours.value;
  if (!force && pendingHours === windowHours) return;
  pendingHours = windowHours;
  const id = ++revision;
  loading.value = true;
  try {
    const data = await supplyHubApi.getNewApiDashboard(windowHours);
    if (id !== revision) return;
    const next = snapshot(data, windowHours);
    if (!next.sites && !next.tasks && !next.channels && !next.resources && next.requests === null) {
      failed.value = true;
      return;
    }
    dashboard.value = next;
    failed.value = false;
    if (!incomplete.value) {
      updatedAt.value = date(data.observedAt) ?? new Date();
    }
  } catch {
    if (id === revision) failed.value = true;
  } finally {
    if (id === revision) {
      pendingHours = undefined;
      loading.value = false;
    }
  }
}
function invalidate() {
  revision++;
  pendingHours = undefined;
  loading.value = false;
}
async function refresh() {
  if (!active.value || !identity.value) return;
  await gateway.refresh(true);
  await load();
}
async function reconnect() {
  if (!active.value || !identity.value || reconnecting.value || gateway.reconnecting.value) return;
  const owner = identity.value;
  reconnecting.value = true;
  try {
    await supplyHubApi.reconnect();
  } catch {
    // 请求客户端已提示错误，仍需以连接复查为准。
  } finally {
    if (owner === identity.value) {
      await gateway.refresh(true);
      reconnecting.value = false;
    }
  }
}
watch(online, (connected) => {
  if (connected) void load();
  else invalidate();
});
watch(hours, () => void load());

const probes = reactive(saved?.probes ?? new Map<string, Result>());
const speeds = reactive(saved?.speeds ?? new Map<string, Result>());
const busy = reactive(new Set<string>());
const probeOpen = ref(false);
const probe = reactive({
  id: '',
  name: '',
  model: '',
  endpoint: '',
  stream: false,
});
const probeResult = computed(() => probes.get(probe.id));
const stopOpen = ref(false);
const stopping = ref<Channel>();
const channelTable = ref<{ $el: HTMLElement }>();
async function restoreSwitchFocus() {
  const index = dashboard.value?.channels?.rows.findIndex((row) => row.id === stopping.value?.id);
  stopping.value = undefined;
  await nextTick();
  if (active.value && index !== undefined && index >= 0) {
    channelTable.value?.$el
      .querySelectorAll('.el-table__row')
      [index]?.querySelector<HTMLElement>('[role="switch"]')
      ?.focus();
  }
}
function openProbe(row: Channel) {
  Object.assign(probe, {
    id: row.id,
    name: row.name + ' · ' + row.protocol,
    model: '',
    endpoint: '',
    stream: false,
  });
  probeOpen.value = true;
}
// 仅使用明确的测量字段。受理回执（包括 success=true）不能证明探测成功。
function measurement(data: null | Row, site: boolean): Result {
  const ms = numeric(data?.latency_ms);
  if (data?.success === false || data?.status === 'failed' || data?.error) {
    const reason = safe(data?.error || data?.message);
    return { tone: 'bad', message: reason ? '失败 · ' + reason : '失败' };
  }
  if (ms !== null) return { tone: 'ok', message: (site ? '' : '成功 · ') + ms + 'ms' };
  return { tone: 'neutral', message: '已触发' };
}
async function measure(id: string, site = false) {
  const key = (site ? 'site:' : 'probe:') + id;
  if (!id || busy.has(key) || !writable.value) return;
  const results = site ? speeds : probes;
  const owner = identity.value;
  busy.add(key);
  results.delete(id);
  try {
    const data = site
      ? await supplyHubApi.testSite(id)
      : await supplyHubApi.probeChannel(id, {
          endpoint: probe.endpoint.trim() || undefined,
          model: probe.model.trim() || undefined,
          stream: probe.stream,
        });
    if (owner === identity.value) results.set(id, measurement(data, site));
  } catch {
    if (owner === identity.value) results.set(id, { tone: 'bad', message: '请求失败，请重试' });
  } finally {
    if (owner === identity.value) busy.delete(key);
  }
}
async function mutate(key: string, request: () => Promise<unknown>, message: string) {
  if (!writable.value || busy.has(key)) return;
  const owner = identity.value;
  busy.add(key);
  try {
    await request();
    if (owner !== identity.value) return;
    if (key.startsWith('switch:')) stopOpen.value = false;
    ElMessage.success(message);
    await load(true);
  } catch {
    // 开关始终绑定服务端快照，请求失败时保留原状态。
  } finally {
    if (owner === identity.value) busy.delete(key);
  }
}
function toggle(row: Channel) {
  if (row.enabled) {
    stopping.value = row;
    stopOpen.value = true;
  } else if (row.enabled === false) {
    void mutate('switch:' + row.id, () => supplyHubApi.enableChannel(row.id), '渠道已启用');
  }
  return false;
}
function disable() {
  const id = stopping.value?.id;
  if (id && dashboard.value?.channels?.rows.some((row) => row.id === id && row.enabled)) {
    void mutate('switch:' + id, () => supplyHubApi.disableChannel(id), '渠道已停用');
  } else stopOpen.value = false;
}
function retry(id: string) {
  if (id && tasks.value.some((task) => task.id === id && task.status === 'failed')) {
    void mutate('retry:' + id, () => supplyHubApi.retryTask(id), '已触发重试');
  }
}

const resource = reactive({ ...(saved?.draft ?? blankResource()), secret: '' });
const form = ref<FormInstance>();
const drawer = ref(false);
const saving = ref(false);
const optionsLoading = ref(false);
const optionsError = ref(false);
const protocolSites = ref<ReturnType<typeof named>[]>();
const targets = computed(() =>
  (protocolSites.value ?? dashboard.value?.sites?.rows ?? []).filter((site) => site.id),
);
let optionRevision = 0;
watch(
  () => resource.protocol,
  () => {
    resource.azure_api_version = '';
  },
);
watch([drawer, () => resource.protocol, writable], async ([open, protocol, allowed]) => {
  const id = ++optionRevision;
  protocolSites.value = undefined;
  optionsError.value = false;
  optionsLoading.value = false;
  if (!open) {
    resource.secret = '';
    return;
  }
  if (!allowed) return;
  optionsLoading.value = true;
  try {
    const options = await supplyHubApi.getNewApiOptions(protocol);
    if (id !== optionRevision) return;
    protocolSites.value = list(options?.sites, named)?.rows;
    resource.site_ids = resource.site_ids.filter((key) =>
      targets.value.some((site) => site.id === key),
    );
  } catch {
    if (id === optionRevision) optionsError.value = true;
  } finally {
    if (id === optionRevision) optionsLoading.value = false;
  }
});
function setModels(values?: string[]) {
  resource.models = [...new Set(values?.map((value) => value.trim()).filter(Boolean))];
}
async function submit() {
  if (!form.value || saving.value || !writable.value || optionsLoading.value) return;
  if (!(await form.value.validate().catch(() => false))) {
    await nextTick();
    form.value?.$el.querySelector('.is-error input')?.focus();
    return;
  }
  if (!writable.value || saving.value || optionsLoading.value || !drawer.value) return;
  if (resource.site_ids.some((key) => !targets.value.some((site) => site.id === key))) {
    ElMessage.warning('目标站点已变更，请重新选择');
    return;
  }
  const owner = identity.value;
  saving.value = true;
  const version = resource.azure_api_version.trim();
  const payload = {
    name: resource.name.trim(),
    protocol: resource.protocol,
    channel_group: resource.channel_group.trim() || 'default',
    note: resource.note.trim(),
    site_ids: [...resource.site_ids],
    secret: resource.secret.trim(),
    models: [...resource.models],
    ...(resource.protocol === 'azure' && version ? { azure_api_version: version } : {}),
  };
  resource.secret = '';
  try {
    await supplyHubApi.createResource(payload);
    if (owner !== identity.value) return;
    drawer.value = false;
    Object.assign(resource, blankResource());
    activeTab.value = 'resources';
    ElMessage.success('API Key 资源已提交');
    await load(true);
  } catch {
    // 保留非敏感草稿，凭据需重新输入。
  } finally {
    if (owner === identity.value) saving.value = false;
  }
}
function closeOverlays() {
  drawer.value = probeOpen.value = stopOpen.value = false;
  resource.secret = '';
  optionRevision++;
}
watch(identity, () => {
  invalidate();
  closeOverlays();
  Object.assign(resource, blankResource());
  dashboard.value = updatedAt.value = stopping.value = undefined;
  saving.value = failed.value = reconnecting.value = false;
  probes.clear();
  speeds.clear();
  busy.clear();
  filter.value = 'all';
  activeTab.value = 'channels';
  hours.value = 24;
});
usePageRefresh(
  async () => {
    active.value = true;
    await refresh();
  },
  () => {
    if (identity.value && user.userInfo) {
      const { name, protocol, channel_group, note, azure_api_version, site_ids, models } = resource;
      sessions.set(user.userInfo, {
        tab: activeTab.value,
        hours: hours.value,
        filter: filter.value,
        probes,
        speeds,
        draft: { name, protocol, channel_group, note, azure_api_version, site_ids, models },
      });
    }
    active.value = false;
    invalidate();
    closeOverlays();
  },
);
</script>

<template>
  <Page>
    <div v-if="identity" class="sp-workbench-page newapi">
      <SpPageHead
        title="API Key 渠道"
        description="检查渠道可用性与站点吞吐，处理同步任务和 API Key 资源。"
        :updated-at="updatedAt"
        :stale="failed || incomplete || !online"
        :loading="loading || checking"
        @refresh="refresh"
      >
        <template #titleExtra>
          <span class="sp-tag sp-tag--outline">NewAPI</span>
        </template>
        <template #beforeTime>
          <button
            type="button"
            class="sp-pill"
            aria-label="查看 Supply Hub 连接状态"
            @click.stop="gateway.open"
          >
            <span
              class="sp-dot"
              :class="{
                'sp-dot--idle': checking,
                'sp-dot--bad': !checking && !online,
              }"
            ></span>
            <span class="sp-text-ellipsis">
              {{
                checking
                  ? '检查中'
                  : online
                    ? hub?.username
                      ? `已连接 · ${hub.username}`
                      : '已连接'
                    : 'Supply Hub 未连接'
              }}
            </span>
          </button>
        </template>
        <template #filters>
          <ElSegmented v-model="hours" :options="windows" :disabled="!online" aria-label="时间窗" />
        </template>
      </SpPageHead>
      <SpNotice v-if="!checking && !online" tone="bad" class="disconnected">
        <strong>Supply Hub {{ hub?.state === 'unknown' ? '连接未确认' : '未连接' }}</strong>
        &emsp;
        {{
          dashboard ? '当前显示上次更新的数据，重连后可恢复操作。' : '请重连后获取渠道与用量数据。'
        }}
        <template #actions>
          <ElButton
            size="small"
            :loading="reconnecting || gateway.reconnecting.value"
            :disabled="gateway.checking.value"
            @click="reconnect"
          >
            <RotateCw :size="13" class="mr-1" />
            重连
          </ElButton>
        </template>
      </SpNotice>
      <SpNotice
        v-else-if="failed && dashboard"
        title="刷新失败，当前显示上次更新的数据，请刷新后再操作。"
        tone="warn"
        retryable
        @retry="refresh"
      />
      <SpNotice
        v-else-if="incomplete"
        title="部分数据不可用，请刷新重试。"
        tone="warn"
        retryable
        @retry="refresh"
      />
      <SpMetrics :items="metrics">
        <template #value="{ item }">
          <span :title="item.description">{{ item.value ?? '—' }}</span>
        </template>
        <template #detail="{ item }">
          <template v-if="item.key === 'usage'">{{ item.detail }}</template>
          <template v-else-if="item.value === null">
            {{ loading || checking ? '正在加载…' : '数据不可用' }}
          </template>
          <template v-else-if="dashboard?.[item.key as Tab]?.partial">仅显示当前页明细</template>
          <template v-else-if="item.key === 'sites'">
            实时
            <b>{{ integer(throughput.rpm) }}</b>
            RPM ·
            <b :title="integer(throughput.tpm)">{{ compact(throughput.tpm) }}</b>
            TPM
          </template>
          <template v-else-if="item.key === 'channels'">
            启用
            <b class="sp-text-ok">{{ counts.enabled }}</b>
            &emsp;停用
            <b>{{ counts.disabled }}</b>
            <span v-if="counts.unknown">&emsp;未知 {{ counts.unknown }}</span>
          </template>
          <template v-else>
            <b>{{ counts.protocols }}</b>
            种协议 ·
            <b>{{ counts.groups }}</b>
            个渠道分组
          </template>
        </template>
      </SpMetrics>
      <SpPanel flush>
        <div class="sp-tabs sp-tabs--panel tab-bar">
          <ElTabs v-model="activeTab" aria-label="渠道管理">
            <ElTabPane v-for="(label, key) in tabs" :key="key" :name="key">
              <template #label>
                {{ label }}
                <span
                  class="sp-tab__count"
                  :class="{ 'sp-text-bad': key === 'tasks' && failures }"
                  :title="key === 'tasks' && failures ? `${failures} 条失败` : undefined"
                >
                  {{ dashboard?.[key]?.total ?? '—' }}
                </span>
              </template>
            </ElTabPane>
          </ElTabs>
          <div class="sp-status-tabs__extra">
            <ElButton
              v-if="activeTab === 'resources'"
              type="primary"
              size="small"
              :disabled="!writable"
              @click="drawer = true"
            >
              <Plus :size="14" class="mr-1" />
              新增资源
            </ElButton>
            <template v-else-if="activeTab === 'tasks'">
              执行中含等待任务，已完成含成功任务
            </template>
            <template v-else>
              仅显示本次会话的{{ activeTab === 'channels' ? '探测' : '测速' }}结果
            </template>
          </div>
        </div>
        <SpState v-if="!dashboard && (checking || loading)" mode="loading" />
        <SpState v-else-if="!dashboard && !online" mode="offline" title="暂无可用快照">
          <template #actions><span></span></template>
        </SpState>
        <SpState
          v-else-if="!current"
          mode="error"
          :title="`${tabs[activeTab]}加载失败`"
          @retry="refresh"
        />
        <template v-else>
          <SpNotice
            v-if="current.partial"
            tone="neutral"
            :title="`本页显示 ${current.rows.length} 条，共 ${
              current.total
            } 条。筛选和统计仅针对本页。`"
          />
          <ElTable
            v-if="activeTab === 'channels'"
            ref="channelTable"
            :data="dashboard?.channels?.rows"
            aria-label="渠道"
          >
            <ElTableColumn
              label="渠道名称"
              prop="name"
              min-width="228"
              show-overflow-tooltip
              class-name="strong"
            />
            <ElTableColumn label="协议" prop="protocol" min-width="174" show-overflow-tooltip />
            <ElTableColumn label="状态" min-width="146">
              <template #default="{ row }">
                <span v-if="row.enabled === null">未知</span>
                <template v-else>
                  <ElSwitch
                    size="small"
                    :model-value="row.enabled"
                    :aria-label="`启用${row.name}`"
                    :disabled="!row.id || !writable"
                    :loading="busy.has(`switch:${row.id}`)"
                    :before-change="() => toggle(row as Channel)"
                  />
                  {{ row.enabled ? '启用' : '停用' }}
                </template>
              </template>
            </ElTableColumn>
            <ElTableColumn label="最近探测结果" min-width="276" show-overflow-tooltip>
              <template #default="{ row }">
                <SpInlineResult v-if="probes.has(row.id)" v-bind="probes.get(row.id)!">
                  <template #actions><span></span></template>
                </SpInlineResult>
                <span v-else class="sp-text-muted">
                  {{ busy.has(`probe:${row.id}`) ? '探测中' : '尚未探测' }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="88" align="right">
              <template #default="{ row }">
                <ElButton
                  link
                  type="primary"
                  :loading="busy.has(`probe:${row.id}`)"
                  :disabled="!writable || !row.id"
                  @click="openProbe(row as Channel)"
                >
                  探测
                </ElButton>
              </template>
            </ElTableColumn>
            <template #empty>
              <SpState
                mode="empty"
                title="还没有渠道"
                detail="先提交 API Key 资源，再到同步任务查看处理进度。"
              >
                <ElButton type="primary" :disabled="!writable" @click="drawer = true">
                  <Plus :size="14" class="mr-1" />
                  新增资源
                </ElButton>
              </SpState>
            </template>
          </ElTable>
          <ElTable
            v-else-if="activeTab === 'sites'"
            :data="dashboard?.sites?.rows"
            aria-label="聚合站点"
          >
            <ElTableColumn
              label="站点名称"
              prop="name"
              min-width="168"
              show-overflow-tooltip
              class-name="strong"
            />
            <ElTableColumn
              label="地址"
              prop="address"
              min-width="335"
              show-overflow-tooltip
              class-name="mono"
            />
            <ElTableColumn label="实时 RPM" min-width="110" align="right" show-overflow-tooltip>
              <template #default="{ row }">
                {{ integer(row.rpm) }}
              </template>
            </ElTableColumn>
            <ElTableColumn label="实时 TPM" min-width="110" align="right" show-overflow-tooltip>
              <template #default="{ row }">
                <span :title="integer(row.tpm)">{{ compact(row.tpm) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="测速延迟" min-width="120" align="right" show-overflow-tooltip>
              <template #default="{ row }">
                <span :class="{ 'sp-text-bad': speeds.get(row.id)?.tone === 'bad' }">
                  {{ speeds.get(row.id)?.message ?? '—' }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="92" align="right">
              <template #default="{ row }">
                <ElButton
                  link
                  type="primary"
                  :loading="busy.has(`site:${row.id}`)"
                  :disabled="!writable || !row.id"
                  @click="measure(row.id, true)"
                >
                  {{ busy.has(`site:${row.id}`) ? '测速中' : '测速' }}
                </ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
          <template v-else-if="activeTab === 'tasks'">
            <SpStatusTabs v-model="filter" :items="taskFilters" />
            <ElTable
              :data="filteredTasks"
              aria-label="同步任务"
              empty-text="没有符合条件的同步任务"
            >
              <ElTableColumn
                label="任务 ID"
                prop="label"
                min-width="220"
                show-overflow-tooltip
                class-name="mono"
              />
              <ElTableColumn label="状态" min-width="128">
                <template #default="{ row }">
                  <SpStatusTag kind="job" :value="row.status" />
                </template>
              </ElTableColumn>
              <ElTableColumn label="错误信息" min-width="476" show-overflow-tooltip>
                <template #default="{ row }">
                  <span :class="{ 'sp-text-bad': row.error }">{{ row.error || '—' }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="操作" width="88" align="right">
                <template #default="{ row }">
                  <ElButton
                    v-if="row.status === 'failed'"
                    link
                    type="primary"
                    :disabled="!writable || !row.id"
                    :loading="busy.has(`retry:${row.id}`)"
                    @click="retry(row.id)"
                  >
                    重试
                  </ElButton>
                </template>
              </ElTableColumn>
            </ElTable>
          </template>
          <ElTable
            v-else
            :data="dashboard?.resources?.rows"
            aria-label="API Key 资源"
            empty-text="还没有提交资源"
          >
            <ElTableColumn
              label="资源名称"
              prop="name"
              min-width="234"
              show-overflow-tooltip
              class-name="strong"
            />
            <ElTableColumn label="协议" prop="protocol" min-width="180" show-overflow-tooltip />
            <ElTableColumn
              label="渠道分组"
              prop="group"
              min-width="207"
              show-overflow-tooltip
              class-name="mono"
            />
            <ElTableColumn v-if="showSiteCount" label="目标站点数" min-width="135" align="right">
              <template #default="{ row }">
                {{ row.count ?? '—' }}
              </template>
            </ElTableColumn>
            <ElTableColumn label="更新时间" min-width="144" align="right" show-overflow-tooltip>
              <template #default="{ row }">
                <time
                  :title="`${row.updated?.toLocaleString('zh-CN', {
                    timeZone: 'Asia/Shanghai',
                    hour12: false,
                  })} 北京时间`"
                  v-if="row.updated"
                >
                  {{ relative(row.updated) }}
                </time>
                <span v-else>—</span>
              </template>
            </ElTableColumn>
          </ElTable>
        </template>
      </SpPanel>
      <SpConfirm
        v-model="stopOpen"
        danger
        title="确认停用"
        :description="`停用 1 个渠道？${stopping?.name} 将不再接收新请求，可随时重新启用。`"
        :busy="busy.has(`switch:${stopping?.id}`)"
        @confirm="disable"
        @closed="restoreSwitchFocus"
      />
      <ElDialog
        v-model="probeOpen"
        title="探测渠道"
        width="420px"
        top="min(96px,12vh)"
        append-to-body
        destroy-on-close
        class="sp-dialog"
      >
        <template #header="{ titleId }">
          <h2 :id="titleId" class="el-dialog__title">探测渠道</h2>
          <p class="caption sp-text-ellipsis" :title="probe.name">
            {{ probe.name }}
          </p>
        </template>
        <ElForm
          label-position="top"
          class="probe-form"
          :disabled="busy.has(`probe:${probe.id}`)"
          @submit.prevent
        >
          <ElFormItem label="测试模型">
            <ElInput v-model="probe.model" placeholder="留空使用默认模型" />
          </ElFormItem>
          <ElFormItem label="测试端点">
            <ElInput v-model="probe.endpoint" placeholder="留空使用默认端点" />
          </ElFormItem>
          <ElCheckbox v-model="probe.stream">启用流式探测</ElCheckbox>
          <SpNotice
            v-if="probeResult"
            :tone="probeResult.tone"
            :title="`探测${probeResult.message}`"
            role="status"
          />
        </ElForm>
        <template #footer>
          <ElButton @click="probeOpen = false">
            {{ probeResult ? '关闭' : '取消' }}
          </ElButton>
          <ElButton
            type="primary"
            :disabled="!writable"
            :loading="busy.has(`probe:${probe.id}`)"
            @click="measure(probe.id)"
          >
            {{ probeResult ? '重新探测' : '开始探测' }}
          </ElButton>
        </template>
      </ElDialog>
      <SpDrawer v-model="drawer" title="新增资源" :busy="saving">
        <template #header>
          <div>
            <h2 class="el-drawer__title">新增资源</h2>
            <p class="caption">提交 API Key 和模型列表，供所选聚合站点同步。</p>
          </div>
        </template>
        <ElForm
          ref="form"
          :model="resource"
          label-position="top"
          :disabled="saving"
          class="resource-form"
          scroll-to-error
          @submit.prevent
        >
          <section>
            <h3>基本信息</h3>
            <ElFormItem
              label="资源名称"
              prop="name"
              :rules="{
                required: true,
                whitespace: true,
                message: '请输入资源名称',
                trigger: 'blur',
              }"
            >
              <ElInput v-model="resource.name" placeholder="例如 华东推理主池" />
            </ElFormItem>
            <div class="pair">
              <ElFormItem
                label="协议"
                prop="protocol"
                :rules="{ required: true, message: '请选择协议' }"
              >
                <ElSelect v-model="resource.protocol">
                  <ElOption
                    v-for="(label, key) in protocols"
                    :key="key"
                    :label="label"
                    :value="key"
                  />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="渠道分组">
                <ElInput v-model="resource.channel_group" />
              </ElFormItem>
            </div>
            <ElFormItem v-if="resource.protocol === 'azure'" label="Azure API Version">
              <ElInput v-model="resource.azure_api_version" placeholder="例如 2024-02-01" />
            </ElFormItem>
            <ElFormItem label="备注（选填）">
              <ElInput v-model="resource.note" placeholder="说明用途或归属" />
            </ElFormItem>
          </section>
          <section>
            <h3>目标站点</h3>
            <ElFormItem
              label="聚合站点（至少选择一个，可多选）"
              prop="site_ids"
              :rules="{
                type: 'array',
                required: true,
                min: 1,
                message: '请至少选择一个目标站点',
                trigger: 'change',
              }"
            >
              <ElSelect
                v-model="resource.site_ids"
                multiple
                :disabled="optionsLoading"
                :loading="optionsLoading"
                placeholder="选择目标站点"
              >
                <ElOption
                  v-for="site in targets"
                  :key="site.id"
                  :label="site.name"
                  :value="site.id"
                />
              </ElSelect>
            </ElFormItem>
            <SpNotice
              v-if="optionsError"
              tone="warn"
              title="协议选项加载失败，当前仅提供已有站点列表。"
            />
          </section>
          <section>
            <h3>凭据与模型</h3>
            <ElFormItem
              label="API Key / Secret"
              prop="secret"
              :rules="{
                required: true,
                whitespace: true,
                message: '请输入 API Key 或 Secret',
                trigger: 'blur',
              }"
            >
              <SpSecretField
                v-model="resource.secret"
                :disabled="saving"
                autocomplete="new-password"
                placeholder="输入 API Key 或 Secret"
              />
            </ElFormItem>
            <ElFormItem
              label="支持的模型"
              prop="models"
              :rules="{
                type: 'array',
                required: true,
                min: 1,
                message: '请至少添加一个模型',
                trigger: 'change',
              }"
            >
              <ElInputTag
                :model-value="resource.models"
                class="sp-tag-input"
                :delimiter="/[,，\r\n]+/"
                placeholder="输入模型名"
                @update:model-value="setModels"
              />
            </ElFormItem>
            <p class="caption">按回车添加，也可粘贴用逗号或换行分隔的多个模型名。</p>
          </section>
          <SpNotice v-if="!online" tone="bad" title="Supply Hub 未连接，请重连后提交。" />
        </ElForm>
        <template #footer>
          <ElButton :disabled="saving" @click="drawer = false">取消</ElButton>
          <ElButton
            type="primary"
            :loading="saving"
            :disabled="!writable || optionsLoading"
            @click="submit"
          >
            提交资源
          </ElButton>
        </template>
      </SpDrawer>
    </div>
  </Page>
</template>

<style scoped>
.newapi {
  min-width: 0;
  font-variant-numeric: tabular-nums;
}
.newapi .sp-pill {
  max-width: 170px;
}
.newapi :deep(.el-segmented) {
  --el-segmented-bg-color: var(--sp-surface-2);
  --el-segmented-item-selected-color: var(--sp-fg);
  --el-segmented-item-selected-bg-color: var(--sp-surface);
  border: 1px solid var(--sp-line);
  font-size: 12px;
}
.newapi :deep(.el-segmented__item-selected) {
  box-shadow: 0 0 0 1px var(--sp-line-strong);
}
.newapi :deep(.el-segmented__item) {
  padding-inline: 12px;
}
.disconnected :deep(.el-alert__content) {
  flex: 1;
}
.disconnected :deep(.el-alert__description) {
  display: flex;
  align-items: center;
  font-size: 13px;
}
.disconnected :deep(.el-button) {
  margin-left: auto;
}
.tab-bar {
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0 12px;
}
.tab-bar .el-tabs {
  min-width: 0;
  max-width: 100%;
}
.tab-bar :deep(.el-tabs__header) {
  margin: 0;
}
.tab-bar :deep(.el-tabs__nav-wrap::after) {
  display: none;
}
.tab-bar :deep(.el-tabs__item) {
  gap: 6px;
  font-size: 13px;
  padding-inline: 11px;
}
.newapi :deep(.el-table) {
  font-size: 13px;
}
.newapi :deep(.el-table th) {
  font-size: 12px;
}
.newapi :deep(.el-table .strong) {
  font-weight: 500;
}
.newapi :deep(.el-table .mono) {
  font: 12px var(--sp-font-mono);
}
.newapi :deep(.el-table .el-switch) {
  margin-right: 6px;
  height: 28px;
  --el-switch-on-color: var(--sp-accent);
}
.newapi :deep(.sp-inline-result) {
  max-width: 100%;
}
.caption {
  font-size: 12px;
  color: var(--sp-muted);
  margin-top: 4px;
}
.probe-form :deep(.el-alert) {
  margin-top: 12px;
  overflow-wrap: anywhere;
}
.resource-form h3 {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}
.resource-form section + section {
  border-top: 1px solid var(--sp-line);
  padding-top: 16px;
  margin-top: 18px;
}
.resource-form .pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.resource-form :deep(.sp-secret),
.resource-form .sp-tag-input {
  width: 100%;
}
.resource-form :deep(.el-form-item),
.probe-form :deep(.el-form-item) {
  margin-bottom: 14px;
}
.resource-form :deep(.el-form-item.is-error) {
  margin-bottom: 22px;
}
.resource-form :deep(.el-form-item__label),
.probe-form :deep(.el-form-item__label) {
  font-size: 12px;
  line-height: 18px;
  margin-bottom: 5px;
}
.resource-form :deep(.el-tag) {
  max-width: 100%;
}
.newapi :deep(.el-table .strong .cell) {
  font-weight: 600;
}
.tab-bar :deep(.el-tabs__item) {
  color: var(--sp-fg-2);
}
.tab-bar :deep(.el-tabs__item:hover),
.tab-bar :deep(.el-tabs__item.is-active) {
  color: var(--sp-fg);
}
.tab-bar :deep(.el-tabs__item.is-active) {
  font-weight: 600;
}
.tab-bar :deep(.el-tabs__active-bar + .el-tabs__item) {
  padding-left: 2px;
}
.tab-bar :deep(.el-tabs__item:last-of-type) {
  padding-right: 2px;
}
.newapi :deep(.el-table__inner-wrapper::before) {
  display: none;
}
.newapi :deep(.el-table__body tr:last-child td) {
  border-bottom: none;
}
.newapi :deep(.el-table__empty-text .sp-empty) {
  line-height: 1.5;
}
.newapi :deep(.el-table__empty-text .sp-empty__desc) {
  margin-top: 4px;
}
</style>
