<script lang="ts">
const tabs = {
  overview: '概览与账号',
  batch: '批量导入',
  login: '自助登录',
  rt: 'RT 提取',
  manual: '手动交付单',
};
type Tab = keyof typeof tabs;

interface Target {
  batch_id: string;
  template_key: string;
}

// 默认布局会卸载路由。只按当前登录对象保留白名单字段，不保存粘贴原文、授权链接或凭据。
const drafts = new WeakMap<
  object,
  {
    tab: Tab;
    query: { client_type: string; q: string; status: string; page: number; limit: number };
    batch: Target & {
      proxy_mode: string;
      proxy_country: string;
      concurrency: number;
      source_name: string;
      clean_on_failure: boolean;
    };
    login: Target & { account_identifier: string; proxy_mode: string };
    delivery: Target & { account_identifier: string; recovery_email: string; supplement: string };
    sessionId: string;
    loginStep: number;
  }
>();
</script>

<script lang="ts" setup>
import type { Metric, ParseFilter, ParseRow } from '#/components/starpivot/types';

import { computed, reactive, ref, watch } from 'vue';

import { Page } from '@vben/common-ui';
import { RotateCw, Search } from '@vben/icons';
import { useUserStore } from '@vben/stores';

import { createReusableTemplate } from '@vueuse/core';
import {
  ElButton,
  ElCheckbox,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElOption,
  ElPagination,
  ElProgress,
  ElSelect,
  ElSkeletonItem,
  ElStep,
  ElSteps,
  ElTable,
  ElTableColumn,
  ElTabPane,
  ElTabs,
} from 'element-plus';

import { supplyHubApi as api, formatStatus, formatStatusMessage } from '#/api/uploader';
import SpConfirm from '#/components/starpivot/SpConfirm.vue';
import SpCopy from '#/components/starpivot/SpCopy.vue';
import SpDrawer from '#/components/starpivot/SpDrawer.vue';
import SpFilterBar from '#/components/starpivot/SpFilterBar.vue';
import SpMetrics from '#/components/starpivot/SpMetrics.vue';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpParsePreview from '#/components/starpivot/SpParsePreview.vue';
import SpPaste from '#/components/starpivot/SpPaste.vue';
import SpRowActions from '#/components/starpivot/SpRowActions.vue';
import SpSecretField from '#/components/starpivot/SpSecretField.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpStatusTag from '#/components/starpivot/SpStatusTag.vue';
import { useGatewayStatus } from '#/components/starpivot/useGatewayStatus';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';

defineOptions({ name: 'SupplyHubNevermore' });

interface Job {
  id: string;
  source_name: string;
  status: string;
  succeeded: number;
  total: number;
}
interface Options {
  batches: { id: string; display_name: string }[];
  templates: { template_key: string; name: string; revision?: number }[];
}
type Row = Record<string, any>;

const tab = ref<Tab>('overview');
const users = useUserStore();
const identity = computed(() => {
  const user = users.userInfo;
  return import.meta.env.VITE_ENABLE_SUPPLYHUB === 'true' && user?.roles?.includes('admin')
    ? JSON.stringify([user.userId, user.username])
    : '';
});
const gateway = useGatewayStatus();
const hub = computed(() => gateway.entries.value.find((item) => item.key === 'supplyhub'));
const online = computed(() => hub.value?.state === 'online');
const offline = computed(() => ['offline', 'unknown'].includes(hub.value?.state ?? ''));
const active = ref(false);
const busy = ref(false);
const reconnecting = ref(false);
async function reconnect() {
  if (
    !identity.value ||
    !active.value ||
    reconnecting.value ||
    gateway.reconnecting.value ||
    gateway.checking.value
  )
    return;
  const owner = identity.value;
  reconnecting.value = true;
  try {
    await api.reconnect();
  } catch {
    // 由请求客户端提示错误，以重新查询的连接状态为准。
  } finally {
    if (owner === identity.value) await gateway.refresh(true);
    reconnecting.value = false;
  }
}
const blocked = computed(
  () =>
    !identity.value ||
    !active.value ||
    !online.value ||
    reconnecting.value ||
    gateway.reconnecting.value ||
    busy.value,
);
const [DefineTarget, TargetFields] = createReusableTemplate<{
  form: Target;
  locked?: boolean;
}>();
const options = ref<Options>({ batches: [], templates: [] });
const target = (): Target => ({ batch_id: '', template_key: '' });
const batch = reactive({
  ...target(),
  proxy_mode: 'SUPPLIER',
  proxy_country: 'US',
  concurrency: 3,
  source_name: '',
  clean_on_failure: true,
  accounts_text: '',
});
const login = reactive({
  ...target(),
  account_identifier: '',
  proxy_mode: 'PLATFORM',
  proxy_url: '',
  ag_rt: '',
});
const materials = () => ({
  password: '',
  recovery_email: '',
  two_factor: '',
  session_key: '',
  proxy_material: '',
  supplement: '',
});
const delivery = reactive({
  ...target(),
  account_identifier: '',
  ...materials(),
});
const invalidAccount = ref(false);
const sessionId = ref('');
const loginUrl = ref('');
const loginCallback = ref('');
const loginStatus = ref('');
const loginStep = ref(0);
const rtUrl = ref('');
const rtCallback = ref('');
const rtResult = ref('');
const history = ref<{ email: string; available: boolean }[]>([]);
const deliveries = ref<Row[]>([]);
const jobs = ref<Job[]>([]);
const selected = ref<Job>();
const drawer = ref(false);
const rows = ref<Row[]>([]);
const rowsLoading = ref(false);
const rowsFailed = ref(false);
const confirmOpen = ref(false);
const action = ref<'abandon' | 'clear' | 'stop'>('clear');
const maskKey = ref(0);

function safe(value: unknown) {
  return (
    formatStatusMessage(value)
      .replace(
        /\b(?:session_key|proxy_url|two_factor|callback|code|rt)\s*[:=]\s*[^\r\n]+/gi,
        '[已隐藏]',
      )
      .replace(/[\r\n]+/g, ' ') || '—'
  );
}
const products = [
  { value: 'antigravity', label: 'Antigravity' },
  { value: 'ccmax_20x', label: 'Claude Code（20x）' },
];
const statuses = ['ready', 'cooling', 'paused', 'needs_auth', 'banned', 'archived'];
const initialQuery = () => ({
  client_type: 'antigravity',
  q: '',
  status: '',
  page: 1,
  limit: 20,
});
const query = reactive(initialQuery());
if (identity.value && users.userInfo) {
  const saved = drafts.get(users.userInfo);
  if (saved) {
    tab.value = saved.tab;
    Object.assign(query, saved.query);
    Object.assign(batch, saved.batch);
    Object.assign(login, saved.login);
    Object.assign(delivery, saved.delivery);
    sessionId.value = saved.sessionId;
    loginStep.value = saved.loginStep;
    drafts.delete(users.userInfo);
  }
}
const accounts = ref<Row[]>([]);
const total = ref<number>();
// 页头时间可能来自其他页签，账号快照只以当前列表成功返回为准。
const accountSnapshotAt = ref('');
// 断线只筛选已经读到的这一页，不把结果数当成全局总数。
const visibleAccounts = computed(() => {
  if (!offline.value) return accounts.value;
  const term = query.q.trim().toLowerCase();
  return accounts.value.filter(
    (row) =>
      row.client_type === query.client_type &&
      (!query.status || query.status === row.status) &&
      [row.account_identifier, row.id].some((field) =>
        String(field ?? '')
          .toLowerCase()
          .includes(term),
      ),
  );
});
const dashboard = ref<Row>({});
const samples = ref<string[]>([]);
const metrics = computed<Metric[]>(() => {
  const { capacity, dashboard: summary, metrics: info } = dashboard.value;
  return [
    {
      key: 'available',
      label: '可用容量',
      value: capacity?.available ?? summary?.available ?? null,
      detail: '可继续接收的账号数',
      unit: '个',
    },
    {
      key: 'total',
      label: '账号总数',
      value: capacity?.total ?? null,
      detail: samples.value.length ? '分项采样 · ' + samples.value.join(' · ') : '暂无分项数据',
      unit: '个',
    },
    {
      key: 'active',
      label: '近 24 小时活跃账号',
      value: info?.active_accounts ?? null,
      detail: '活跃占比口径待确认',
      unit: '个',
    },
  ];
});
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});
function money(value: null | number | string | undefined) {
  if (value == null || !String(value).trim() || !Number.isFinite(Number(value))) return '—';
  return usd.format(value as number);
}

const templateFor = (form: Target) =>
  options.value.templates.find((t) => t.template_key === form.template_key);
function validTarget(form: Target) {
  return options.value.batches.some((b) => b.id === form.batch_id) && !!templateFor(form);
}
function destination(form: Target) {
  return {
    batch_id: form.batch_id,
    client_template: {
      template_key: form.template_key,
      revision: templateFor(form)?.revision ?? 0,
    },
  };
}
const optionsBusy = ref(false);
let generation = 0;
let pageRequest = 0;
let detailRequest = 0;
let optionVersion = 0;
let optionsRequest: Promise<void> | undefined;
function loadOptions(force = false) {
  if (optionsRequest) return optionsRequest;
  const version = ++optionVersion;
  optionsBusy.value = true;
  optionsRequest = api
    .getNevermoreOptions(force)
    .then((data) => {
      if (version !== optionVersion) return;
      options.value = {
        batches: data.batches ?? [],
        templates: data.templates ?? [],
      };
      for (const form of [batch, login, delivery]) {
        if (!form.batch_id) form.batch_id = options.value.batches[0]?.id ?? '';
        if (!form.template_key) form.template_key = options.value.templates[0]?.template_key ?? '';
      }
    })
    .finally(() => {
      if (version === optionVersion) {
        optionsBusy.value = false;
        optionsRequest = undefined;
      }
    });
  return optionsRequest;
}
async function reloadOptions() {
  if (blocked.value || optionsBusy.value) return;
  try {
    await loadOptions(true);
  } catch {
    ElMessage.error('批次与模板刷新失败');
  }
}

function getRecords(data: Row) {
  return (Array.isArray(data) ? data : (data.items ?? [])) as Row[];
}
const pending = ref(false);
const stale = ref(false);
const updated = ref<Date>();
const skeleton = computed(
  () => (loading.value || pending.value) && !updated.value && total.value == null,
);
async function loadPage(scope: 'all' | 'list' | 'tab' = 'tab', withOptions = false) {
  if (!identity.value || !active.value || !online.value) return;
  const request = ++pageRequest;
  const tasks: Promise<void>[] = [];
  const include = (key: Tab) => scope === 'all' || tab.value === key;
  pending.value = true;
  if (withOptions) tasks.push(loadOptions(scope === 'all'));
  if (include('overview')) {
    const { client_type, page, limit, q, status } = query;
    const list = api.listNevermoreAccounts({
      client_type,
      limit,
      offset: (page - 1) * limit,
      q: q.trim(),
      status,
    });
    tasks.push(
      list.then((data) => {
        if (request !== pageRequest) return;
        if (!Array.isArray(data.items)) throw new TypeError('账号列表数据缺失');
        accounts.value = data.items;
        total.value = Number(data.total ?? accounts.value.length);
        accountSnapshotAt.value = new Date().toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Shanghai',
        });
      }),
    );
    if (scope !== 'list') {
      tasks.push(
        api.getNevermoreDashboard().then((data) => {
          if (request !== pageRequest) return;
          dashboard.value = data;
          if (metrics.value.some((item) => item.value == null)) throw new Error('部分指标缺失');
        }),
      );
      const reads = products.map((p) =>
        p.value === client_type && !q.trim() && !status
          ? list
          : api.listNevermoreAccounts(
              { client_type: p.value, limit: 1, offset: 0 },
              { silentError: true },
            ),
      );
      tasks.push(
        Promise.allSettled(reads).then((results) => {
          if (request !== pageRequest) return;
          samples.value = results.map(
            (result, i) =>
              products[i]!.label +
              ' ' +
              (result.status === 'fulfilled' ? (result.value.total ?? '—') : '—'),
          );
          if (results.some((r) => r.status === 'rejected')) throw new Error('分项采样失败');
        }),
      );
    }
  }
  if (include('batch'))
    tasks.push(
      api.listBatchJobs({ limit: 15, offset: 0 }).then((data) => {
        if (request !== pageRequest) return;
        jobs.value = data.items ?? [];
        if (drawer.value)
          selected.value = jobs.value.find((j) => j.id === selected.value?.id) ?? selected.value;
      }),
    );
  if (include('manual'))
    tasks.push(
      api.listDeliveries({ limit: 20, offset: 0 }).then((data) => {
        if (request === pageRequest) deliveries.value = data.items ?? [];
      }),
    );
  if (include('rt'))
    tasks.push(
      api.rtExtractorRecords().then((data) => {
        if (request === pageRequest)
          history.value = getRecords(data).map((item) => ({
            email: safe(item.email),
            available: !!item.refresh_token,
          }));
      }),
    );
  if (include('login') && sessionId.value && !busy.value) tasks.push(checkSession());
  if (drawer.value) tasks.push(loadDetails());
  const results = await Promise.allSettled(tasks);
  if (request !== pageRequest) return;
  pending.value = false;
  if ((drawer.value && rowsFailed.value) || results.some((r) => r.status === 'rejected'))
    stale.value = true;
  else if (scope !== 'list' && tasks.length && online.value) {
    updated.value = new Date();
    stale.value = false;
  }
}
function search() {
  if (!active.value || skeleton.value) return;
  query.page = 1;
  void loadPage('list');
}
function closeSensitive() {
  maskKey.value++;
  drawer.value = confirmOpen.value = false;
  loginCallback.value = rtCallback.value = '';
}
function saveDraft() {
  if (!identity.value || !users.userInfo) return;
  const {
    batch_id,
    template_key,
    proxy_mode,
    proxy_country,
    concurrency,
    source_name,
    clean_on_failure,
  } = batch;
  drafts.set(users.userInfo, {
    tab: tab.value,
    query: { ...query },
    batch: {
      batch_id,
      template_key,
      proxy_mode,
      proxy_country,
      concurrency,
      source_name,
      clean_on_failure,
    },
    login: {
      batch_id: login.batch_id,
      template_key: login.template_key,
      account_identifier: login.account_identifier,
      proxy_mode: login.proxy_mode,
    },
    delivery: {
      batch_id: delivery.batch_id,
      template_key: delivery.template_key,
      account_identifier: delivery.account_identifier,
      recovery_email: delivery.recovery_email,
      supplement: delivery.supplement,
    },
    sessionId: sessionId.value,
    loginStep: loginStep.value,
  });
}
function stopPage() {
  active.value = false;
  optionVersion++;
  pageRequest++;
  detailRequest++;
  optionsRequest = undefined;
  optionsBusy.value = pending.value = false;
  closeSensitive();
  login.ag_rt = '';
  batch.accounts_text = '';
  resetCheck();
}
let fullRefresh = false;
const { loading, refresh } = usePageRefresh(
  async (signal) => {
    active.value = true;
    const all = fullRefresh;
    fullRefresh = false;
    if (!identity.value) return;
    await gateway.refresh(true);
    if (!signal.aborted) await loadPage(all ? 'all' : 'tab', true);
  },
  () => {
    saveDraft();
    stopPage();
  },
);
function refreshAll() {
  if (loading.value || !identity.value) return;
  fullRefresh = true;
  void refresh();
}
watch(online, (connected) => {
  if (!connected) resetCheck();
  if (!active.value) return;
  if (!connected) {
    pageRequest++;
    pending.value = false;
    confirmOpen.value = false;
    stale.value = true;
  } else if (!loading.value) void loadPage('tab', true);
});
watch(tab, () => {
  maskKey.value++;
  void loadPage('tab');
});
watch(identity, () => {
  generation++;
  const wasActive = active.value;
  stopPage();
  Object.assign(batch, target(), {
    accounts_text: '',
    source_name: '',
    proxy_country: 'US',
    proxy_mode: 'SUPPLIER',
    concurrency: 3,
    clean_on_failure: true,
  });
  resetLogin();
  Object.assign(login, target());
  Object.assign(delivery, target(), materials(), { account_identifier: '' });
  Object.assign(query, initialQuery());
  options.value = { batches: [], templates: [] };
  accounts.value = deliveries.value = history.value = rows.value = [];
  jobs.value = [];
  selected.value = undefined;
  dashboard.value = {};
  samples.value = [];
  total.value = updated.value = undefined;
  accountSnapshotAt.value = '';
  rtUrl.value = rtResult.value = '';
  invalidAccount.value = stale.value = false;
  active.value = wasActive;
  tab.value = 'overview';
});

// 本地分组只作提示。保留原文提交，不能根据邮箱推断上游实际跳过了哪些行。
const filter = ref<ParseFilter>('all');
const parsed = computed(() => {
  const raw = batch.accounts_text.trim();
  let lines: unknown[] = raw ? batch.accounts_text.split(/\r?\n/) : [];
  if (raw.startsWith('[')) {
    try {
      const data = JSON.parse(raw);
      if (Array.isArray(data)) lines = data;
    } catch {
      lines = [null];
    }
  }
  const result: ParseRow[] = [];
  const seen = new Map<string, number>();
  const counts = { all: 0, valid: 0, duplicate: 0, invalid: 0 };
  lines.forEach((entry, index) => {
    if (typeof entry === 'string' && !entry.trim()) return;
    const item = entry as null | Row;
    const [address, token, proxy, ...extra] =
      typeof entry === 'string'
        ? entry.trim().split('|')
        : [item?.email, item?.refresh_token, item?.proxy_url];
    const email =
      typeof address === 'string' && /^[^@\s|]+@[^@\s|]+\.[^@\s|]+$/.test(address) ? address : '';
    const present = typeof token === 'string' && token.trim();
    const first = seen.get(email.toLowerCase());
    const error = !email ? '邮箱或格式有误' : !present ? '缺少 RT' : extra.length ? '列数有误' : '';
    const status = error ? 'invalid' : first ? 'duplicate' : 'valid';
    if (status === 'valid') seen.set(email.toLowerCase(), index + 1);
    counts[status]++;
    counts.all++;
    result.push({
      line: index + 1,
      identity: safe(email),
      credential: (present ? '••••••••' : '—') + (proxy ? ' / ••••' : ''),
      status,
      reason: error || (first ? '同第 ' + first + ' 行' : ''),
    });
  });
  return { rows: result, counts };
});
const maskedBatch = computed(() =>
  parsed.value.rows.map((row) => row.identity + '|' + row.credential).join('\n'),
);
const checked = ref<number>();
let edit = 0;
function resetCheck() {
  edit++;
  checked.value = undefined;
  filter.value = 'all';
}
watch([batch, () => templateFor(batch)?.revision], resetCheck, {
  flush: 'sync',
});
const matched = computed(
  () => checked.value != null && checked.value > 0 && checked.value === parsed.value.counts.valid,
);
function replaceInput(text: string) {
  if (busy.value || !active.value) return;
  resetCheck();
  if (!text && batch.accounts_text) return ask('clear');
  if (text.includes('••••'))
    return void ElMessage.warning('请重新粘贴完整内容，不能提交遮盖后的凭据');
  batch.accounts_text = text;
}
function paste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain');
  if (text) replaceInput(text);
}
async function appendFile(file: File) {
  const version = edit;
  try {
    const text = (await file.text()).trim();
    if (!active.value || version !== edit || busy.value || !text) return;
    const old = batch.accounts_text.trim();
    if (old && (text.startsWith('[') || old.startsWith('['))) {
      if (!text.startsWith('[') || !old.startsWith('['))
        return void ElMessage.warning('请使用相同格式追加文件');
      replaceInput(JSON.stringify([...JSON.parse(old), ...JSON.parse(text)]));
    } else replaceInput([old, text].filter(Boolean).join('\n'));
  } catch {
    ElMessage.error('文件读取失败，请检查文件格式');
  }
}
async function run(operation: () => Promise<void>) {
  if (blocked.value) return;
  busy.value = true;
  try {
    await operation();
  } catch {
    ElMessage.error('操作未确认，请刷新核对后再试');
  } finally {
    busy.value = false;
  }
}
function precheck() {
  if (!batch.accounts_text.trim()) return;
  void run(async () => {
    resetCheck();
    const version = edit;
    const data = await api.precheckBatchJob({
      accounts_text: batch.accounts_text,
      client_type: 'antigravity',
    });
    if (version !== edit || !active.value || !online.value) return;
    const count = Number(data.valid_count);
    if (!/^\d+$/.test(String(data.valid_count)) || !Number.isSafeInteger(count)) {
      ElMessage.warning('未收到有效预检计数，请重新预检');
    } else checked.value = count;
  });
}
function submitBatch() {
  if (!matched.value || !validTarget(batch) || optionsBusy.value) return;
  void run(async () => {
    const owner = generation;
    const submitted = batch.accounts_text;
    await api.createBatchJob({
      ...destination(batch),
      proxy_mode: batch.proxy_mode || undefined,
      proxy_country: batch.proxy_country.trim() || undefined,
      concurrency: batch.concurrency,
      source_name: batch.source_name.trim() || undefined,
      clean_on_failure: batch.clean_on_failure,
      accounts_text: batch.accounts_text,
    });
    if (owner !== generation) return;
    if (batch.accounts_text === submitted) batch.accounts_text = '';
    resetCheck();
    ElMessage.success('批量导入任务已创建');
    await loadPage('all');
  });
}

async function loadDetails() {
  const id = selected.value?.id;
  if (!id || !identity.value || !active.value) return;
  const request = ++detailRequest;
  rowsLoading.value = true;
  rowsFailed.value = false;
  try {
    const data = await api.getBatchJobRows(id);
    if (request === detailRequest && selected.value?.id === id)
      rows.value = data.items ?? data.rows ?? [];
  } catch {
    if (request === detailRequest) {
      rowsFailed.value = true;
      stale.value = true;
    }
  } finally {
    if (request === detailRequest) rowsLoading.value = false;
  }
}
function canStop(job: Job) {
  return ['pending', 'running'].includes(job.status);
}
function jobAction(key: string, job: Job) {
  selected.value = job;
  if (key === 'stop') return ask('stop');
  rows.value = [];
  drawer.value = true;
  void loadDetails();
}
const failedCount = computed(() => rows.value.filter((item) => item.status === 'failed').length);
const titles = { clear: '清空凭据', stop: '停止任务', abandon: '放弃会话' };
const description = computed(() => {
  if (action.value === 'clear')
    return '清空 ' + parsed.value.counts.all + ' 行内容及预检结果？此操作无法撤销。';
  if (action.value === 'abandon')
    return sessionId.value
      ? '放弃交付单 ' + safe(sessionId.value) + ' 的会话后，授权链接和回调将无法继续使用。'
      : '将清空尚未提交的会话设置。';
  const job = selected.value;
  return (
    '任务 ' +
    safe(job?.id) +
    ' 共 ' +
    job?.total +
    ' 条，已成功 ' +
    job?.succeeded +
    ' 条。停止后剩余账号将不再导入，已完成的结果保留。'
  );
});
function ask(kind: typeof action.value) {
  if (busy.value || (kind !== 'clear' && blocked.value)) return;
  action.value = kind;
  confirmOpen.value = true;
}
function confirmAction() {
  if (action.value === 'clear') {
    batch.accounts_text = '';
    confirmOpen.value = false;
    return;
  }
  void run(async () => {
    const version = generation;
    if (action.value === 'stop') {
      const job = jobs.value.find((item) => item.id === selected.value?.id);
      if (job && canStop(job)) {
        await api.stopBatchJob(job.id);
        if (generation !== version) return;
        ElMessage.info('已发送停止信号，实际状态以任务列表为准');
        await loadPage();
      }
    } else {
      const id = sessionId.value;
      if (id) {
        await api.selfLoginAbandon(id);
        if (generation !== version) return;
        loginCallback.value = loginUrl.value = '';
        loginStep.value = 3;
        await checkSession();
      }
      if (generation === version) resetLogin();
    }
    confirmOpen.value = false;
  });
}

function authAddress(raw: unknown, google = false) {
  try {
    const url = new URL(String(raw));
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (!google || url.origin === 'https://accounts.google.com') &&
      !/refresh_token|1\/\//i.test(decodeURIComponent(url.href))
    )
      return url.href;
  } catch {
    /* 不回显上游地址 */
  }
  ElMessage.warning('未取得安全的授权链接，请重试');
  return '';
}
function openAuth(url: string, google = false) {
  if (blocked.value || !authAddress(url, google)) return;
  window.open(url, '_blank', 'noopener,noreferrer');
  if (!google) loginStep.value = 2;
}
async function copy(value: string) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    ElMessage.success('已复制到剪贴板');
  } catch {
    ElMessage.error('复制失败，请检查剪贴板权限');
  }
}
function resetLogin() {
  sessionId.value = loginUrl.value = loginCallback.value = loginStatus.value = '';
  loginStep.value = 0;
  Object.assign(login, target(), {
    account_identifier: '',
    proxy_mode: 'PLATFORM',
    proxy_url: '',
    ag_rt: '',
  });
  login.batch_id = options.value.batches[0]?.id ?? '';
  login.template_key = options.value.templates[0]?.template_key ?? '';
  maskKey.value++;
}
async function authorize() {
  const id = sessionId.value;
  if (!id || !active.value || !online.value || !identity.value) return;
  const data = await api.selfLoginAuthStart(id);
  if (id === sessionId.value) loginUrl.value = authAddress(data.auth_url);
}
function editDirectRt(value: string) {
  if (!busy.value && !sessionId.value && !value.includes('••••')) login.ag_rt = value.trim();
}
function pasteDirectRt(event: ClipboardEvent) {
  editDirectRt(event.clipboardData?.getData('text/plain') ?? '');
}
function startLogin() {
  if (!validTarget(login) || sessionId.value || optionsBusy.value) return;
  const email = login.account_identifier.trim();
  if (!email) return void ElMessage.warning('请填写账号标识');
  void run(async () => {
    const version = generation;
    const data = await api.selfLoginStart({
      ...destination(login),
      account_identifier: login.account_identifier,
      proxy_mode: login.proxy_mode,
      proxy_url: login.proxy_mode === 'SUPPLIER' ? login.proxy_url.trim() || undefined : undefined,
      antigravity_account: login.ag_rt.trim()
        ? { email, refresh_token: login.ag_rt.trim() }
        : undefined,
    });
    if (version !== generation) return;
    login.proxy_url = login.ag_rt = '';
    sessionId.value = String(data.delivery_id || data.id || '');
    if (!sessionId.value) return void ElMessage.warning('未返回交付单 ID，请核对交付单列表');
    loginStep.value = 1;
    await authorize();
  });
}
async function checkSession() {
  const id = sessionId.value;
  if (!id || !active.value || !identity.value || !online.value) return;
  const data = await api.selfLoginStatus(id);
  if (id !== sessionId.value) return;
  const label = formatStatus('job', data.status ?? data.state);
  loginStatus.value = ['—', '未知'].includes(label)
    ? '状态未确认，请稍后刷新'
    : '服务端状态 · ' + label;
}
function sendCallback() {
  const id = sessionId.value;
  if (!id || !loginCallback.value.trim() || loginStep.value !== 2) return;
  void run(async () => {
    await api.selfLoginCallback(id, { callback: loginCallback.value.trim() });
    if (id !== sessionId.value) return;
    loginCallback.value = loginUrl.value = loginStatus.value = '';
    loginStep.value = 3;
    await checkSession();
  });
}
function getRtUrl() {
  void run(async () => {
    const version = generation;
    const data = await api.rtExtractorAuthUrl();
    if (version === generation) rtUrl.value = authAddress(data.auth_url || data.url, true);
  });
}
function exchange() {
  if (!rtCallback.value.trim() || !rtUrl.value) return;
  void run(async () => {
    const version = generation;
    const data = await api.rtExtractorExchange({
      callback_url: rtCallback.value.trim(),
    });
    if (version !== generation) return;
    rtCallback.value = rtUrl.value = '';
    rtResult.value = data.email ? safe(data.email) + ' 已保存至历史记录。' : '已保存至历史记录。';
    await loadPage();
  });
}
function copyRt(index: number) {
  void run(async () => {
    const item = history.value[index];
    const data = getRecords(await api.rtExtractorRecords())[index];
    if (
      !active.value ||
      tab.value !== 'rt' ||
      !item ||
      history.value[index] !== item ||
      !data?.refresh_token ||
      safe(data.email) !== item.email
    )
      return void ElMessage.warning('记录已变化，请刷新后再复制');
    await copy(data.refresh_token);
  });
}
function submitDelivery() {
  invalidAccount.value = !delivery.account_identifier.trim();
  if (invalidAccount.value || !validTarget(delivery) || optionsBusy.value) return;
  void run(async () => {
    const version = generation;
    const { account_identifier, batch_id, template_key, ...fields } = delivery;
    await api.createDelivery({
      ...destination({ batch_id, template_key }),
      account_identifier,
      materials: fields,
    });
    if (version !== generation) return;
    Object.assign(delivery, materials(), { account_identifier: '' });
    maskKey.value++;
    ElMessage.success('手动交付单已提交');
    await loadPage('all');
  });
}
</script>

<template>
  <Page>
    <DefineTarget v-slot="{ form, locked }">
      <ElFormItem label="供应批次">
        <div class="sp-field-pair w-full">
          <ElSelect v-model="form.batch_id" :disabled="locked || optionsBusy" aria-label="供应批次">
            <ElOption
              v-for="b in options.batches"
              :key="b.id"
              :value="b.id"
              :label="safe(b.display_name)"
            />
          </ElSelect>
          <ElButton
            :disabled="blocked || locked"
            :loading="optionsBusy"
            aria-label="刷新批次与模板"
            @click="reloadOptions"
          >
            <RotateCw v-if="!optionsBusy" :size="14" />
          </ElButton>
        </div>
      </ElFormItem>
      <ElFormItem label="客户端模板">
        <div class="sp-field-pair w-full">
          <ElSelect
            v-model="form.template_key"
            :disabled="locked || optionsBusy"
            aria-label="客户端模板"
          >
            <ElOption
              v-for="t in options.templates"
              :key="t.template_key"
              :value="t.template_key"
              :label="`${safe(t.name)} · v${t.revision ?? 0}`"
            />
          </ElSelect>
          <ElButton
            :disabled="blocked || locked"
            :loading="optionsBusy"
            aria-label="刷新批次与模板"
            @click="reloadOptions"
          >
            <RotateCw v-if="!optionsBusy" :size="14" />
          </ElButton>
        </div>
      </ElFormItem>
    </DefineTarget>
    <main v-if="identity" class="sp-workbench-page nm">
      <SpPageHead
        title="账号供应"
        description="查看供应容量和账号收益，管理导入任务与交付单。"
        :updated-at="updated"
        :stale="stale || offline"
        :loading="loading || pending"
        @refresh="refreshAll"
      >
        <template #titleExtra>
          <span class="sp-tag sp-tag--outline">Nevermore</span>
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
                'sp-dot--bad': offline,
                'sp-dot--idle': !hub || hub.state === 'checking',
              }"
            ></span>
            <span class="sp-text-ellipsis">
              {{
                online
                  ? `已连接 · ${safe(hub?.username)}`
                  : `Supply Hub ${offline ? '未连接' : '检查中'}`
              }}
            </span>
          </button>
        </template>
      </SpPageHead>
      <SpNotice v-if="offline" tone="bad" class="disconnected">
        <strong>Supply Hub {{ hub?.state === 'unknown' ? '连接未确认' : '未连接' }}</strong>
        &emsp; {{ updated ? '当前显示上次更新的数据，' : '' }}重连后可恢复操作。
        <template #actions>
          <ElButton
            size="small"
            :disabled="gateway.checking.value"
            :loading="reconnecting || gateway.reconnecting.value"
            @click="reconnect"
          >
            <RotateCw :size="13" class="mr-1" />
            重连
          </ElButton>
        </template>
      </SpNotice>
      <SpNotice
        v-else-if="stale && !pending"
        tone="warn"
        title="部分数据未更新，请刷新重试"
        retryable
        @retry="refreshAll"
      />
      <ElTabs v-model="tab" class="nm-tabs" aria-label="账号供应">
        <ElTabPane v-for="(label, key) in tabs" :key="key" :label="label" :name="key" />
      </ElTabs>

      <template v-if="tab === 'overview'">
        <SpMetrics :items="metrics">
          <template #value="{ item }">
            <ElSkeletonItem v-if="skeleton" style="width: 72px" />
            <template v-else>
              {{ item.value ?? '—' }}
              <small v-if="item.value != null">个</small>
            </template>
          </template>
          <template #detail="{ item }">
            <ElSkeletonItem v-if="skeleton" style="width: 108px" />
            <template v-else>{{ item.detail }}</template>
          </template>
        </SpMetrics>
        <SpPanel flush>
          <SpFilterBar :total="offline ? undefined : total" :busy="skeleton">
            <ElInput
              v-model="query.q"
              clearable
              placeholder="搜索邮箱 / 账号 ID"
              :prefix-icon="Search"
              style="width: 230px"
              @clear="search"
              @keyup.enter="search"
            />
            <ElSelect
              v-model="query.status"
              :empty-values="[null, undefined]"
              placeholder="全部"
              style="width: 155px"
              aria-label="状态"
              @change="search"
            >
              <template #prefix>状态</template>
              <ElOption label="全部" value="" />
              <ElOption
                v-for="key in statuses"
                :key="key"
                :label="formatStatus('account', key)"
                :value="key"
              />
            </ElSelect>
            <ElSelect
              v-model="query.client_type"
              style="width: 220px"
              aria-label="类型"
              @change="search"
            >
              <template #prefix>类型</template>
              <ElOption v-for="p in products" :key="p.value" v-bind="p" />
            </ElSelect>
            <ElButton type="primary" @click="search">查询</ElButton>
            <template #right>
              <span>
                <ElSkeletonItem v-if="skeleton" style="width: 62px" />
                <template v-else-if="offline && accountSnapshotAt">
                  本页快照 · {{ visibleAccounts.length }} 条 · {{ accountSnapshotAt }} 采样
                </template>
              </span>
            </template>
          </SpFilterBar>
          <ElTable
            :data="skeleton ? Array.from({ length: 12 }, () => ({})) : visibleAccounts"
            class="nm-accounts"
          >
            <ElTableColumn label="账号标识" min-width="250" show-overflow-tooltip>
              <template #default="{ row }">
                <ElSkeletonItem v-if="skeleton" />
                <span v-else class="mono">{{ safe(row.account_identifier) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="类型" min-width="168" show-overflow-tooltip>
              <template #default="{ row }">
                <ElSkeletonItem v-if="skeleton" />
                <template v-else>
                  {{ products.find((p) => p.value === row.client_type)?.label ?? '未知类型' }}
                </template>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" min-width="118">
              <template #default="{ row }">
                <ElSkeletonItem v-if="skeleton" />
                <SpStatusTag
                  v-else
                  :kind="statuses.includes(row.status) ? 'account' : 'job'"
                  :value="row.status"
                />
              </template>
            </ElTableColumn>
            <ElTableColumn
              v-for="(label, key) in { current: '本次收益', total: '累计收益' }"
              :key="key"
              :label="label"
              align="right"
              min-width="130"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <ElSkeletonItem v-if="skeleton" />
                <span v-else class="mono">{{ money(row.amounts?.[key]) }}</span>
              </template>
            </ElTableColumn>
            <template #empty>
              <SpState
                mode="empty"
                :title="accountSnapshotAt ? '暂无匹配账号' : '暂无可用快照'"
                compact
              />
            </template>
          </ElTable>
          <template v-if="skeleton || accountSnapshotAt" #footer>
            <ElSkeletonItem v-if="skeleton" style="width: 240px" />
            <ElPagination
              :disabled="offline"
              v-else
              v-model:current-page="query.page"
              v-model:page-size="query.limit"
              :page-sizes="[20, 50, 100]"
              :total="total ?? 0"
              layout="total, sizes, prev, pager, next"
              size="small"
              @change="loadPage('list')"
            />
          </template>
        </SpPanel>
      </template>

      <template v-else-if="tab === 'batch'">
        <SpPanel title="新建导入任务">
          <template #tools>Antigravity</template>
          <ElForm label-position="top" class="sp-stack-v" :disabled="busy" @submit.prevent>
            <div class="config">
              <TargetFields :form="batch" />
              <ElFormItem label="并发数">
                <ElInputNumber v-model="batch.concurrency" :min="1" :precision="0" />
              </ElFormItem>
            </div>
            <details>
              <summary>
                更多设置&emsp;
                <span>
                  {{
                    batch.proxy_mode === 'SUPPLIER'
                      ? '供应商自带代理'
                      : batch.proxy_mode
                        ? '平台代理'
                        : '不指定（按国家）'
                  }}
                  · {{ safe(batch.proxy_country) }} ·
                  {{ batch.source_name ? safe(batch.source_name) : '自动命名' }}
                  ·
                  {{ batch.clean_on_failure ? '失败时自动清理' : '保留失败记录' }}
                </span>
              </summary>
              <div class="grid-fields extra">
                <ElFormItem label="代理模式">
                  <ElSelect v-model="batch.proxy_mode">
                    <ElOption label="供应商自带代理" value="SUPPLIER" />
                    <ElOption label="平台代理" value="PLATFORM" />
                    <ElOption label="不指定（按国家）" value="" />
                  </ElSelect>
                </ElFormItem>
                <ElFormItem label="代理国家">
                  <ElInput v-model="batch.proxy_country" />
                </ElFormItem>
                <ElFormItem label="任务来源名">
                  <ElInput v-model="batch.source_name" placeholder="自动命名" />
                </ElFormItem>
                <ElCheckbox v-model="batch.clean_on_failure">失败时自动清理</ElCheckbox>
              </div>
            </details>
            <div class="paste-grid">
              <SpPaste
                :model-value="maskedBatch"
                :count="parsed.counts.all"
                :disabled="busy"
                accept=".txt,.json"
                @paste.capture.prevent="paste"
                @update:model-value="replaceInput"
                @append="appendFile"
                @clear-request="ask('clear')"
              >
                <template #help>粘贴替换，文件追加（TXT / JSON）</template>
              </SpPaste>
              <SpParsePreview
                v-if="parsed.counts.all"
                v-model="filter"
                :rows="parsed.rows"
                :counts="parsed.counts"
                title="本地解析"
              >
                <template #footer>
                  <span :class="matched ? 'sp-text-ok' : checked == null ? '' : 'sp-text-bad'">
                    服务端预检 · {{ checked == null ? '待预检' : `有效 ${checked} 条` }}
                  </span>
                  <span v-if="checked != null && !matched">计数不一致或无有效行，请核对</span>
                  <span v-else>按原文提交，去重以上游为准</span>
                </template>
              </SpParsePreview>
              <SpState
                v-else
                mode="empty"
                title="粘贴后显示本地解析"
                detail="支持 JSON 数组，或每行 email | refresh_token | proxy_url（代理可选）"
                compact
              />
            </div>
            <div class="actions">
              <ElSteps :active="matched ? 1 : 0" finish-status="success" class="batch-steps">
                <ElStep title="预检" />
                <ElStep title="提交" />
              </ElSteps>
              <ElButton :disabled="blocked || !parsed.counts.all" @click="precheck">
                {{ checked == null ? '预检' : '重新预检' }}
              </ElButton>
              <ElButton
                type="primary"
                :disabled="blocked || !matched || !validTarget(batch) || optionsBusy"
                @click="submitBatch"
              >
                提交批量任务{{ matched ? `（${checked}）` : '' }}
              </ElButton>
            </div>
          </ElForm>
        </SpPanel>
        <SpPanel title="导入任务" flush>
          <template #tools>进度按成功数 / 总数显示</template>
          <ElTable :data="jobs">
            <ElTableColumn label="任务 ID" min-width="170" show-overflow-tooltip>
              <template #default="{ row }">
                <span class="mono">{{ safe(row.id) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="来源名" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">
                {{ safe(row.source_name) }}
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" min-width="100">
              <template #default="{ row }">
                <SpStatusTag kind="job" :value="row.status" />
              </template>
            </ElTableColumn>
            <ElTableColumn label="进度" align="right" min-width="210">
              <template #default="{ row }">
                <div class="progress">
                  <ElProgress
                    :percentage="
                      row.total ? Math.max(0, Math.min(100, (row.succeeded / row.total) * 100)) : 0
                    "
                    :show-text="false"
                    :color="
                      row.status === 'completed'
                        ? 'var(--sp-ok)'
                        : row.status === 'running'
                          ? 'var(--sp-accent)'
                          : 'var(--sp-muted)'
                    "
                  />
                  {{ row.succeeded ?? '—' }} / {{ row.total ?? '—' }}
                </div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" align="right" width="146">
              <template #default="{ row }">
                <SpRowActions
                  :primary="{ key: 'view', label: '查看明细' }"
                  :items="
                    canStop(row as Job)
                      ? [
                          {
                            key: 'stop',
                            label: '停止任务',
                            danger: true,
                            disabled: blocked,
                          },
                        ]
                      : []
                  "
                  @command="jobAction($event, row as Job)"
                />
              </template>
            </ElTableColumn>
          </ElTable>
        </SpPanel>
      </template>

      <div v-else-if="tab === 'login'" class="login-grid">
        <SpPanel title="会话设置">
          <ElForm
            :key="maskKey"
            label-position="top"
            class="sp-stack-v"
            :disabled="busy || !!sessionId"
            @submit.prevent="startLogin"
          >
            <TargetFields :form="login" :locked="!!sessionId" />
            <ElFormItem label="账号标识">
              <ElInput v-model="login.account_identifier" placeholder="邮箱或标识" />
            </ElFormItem>
            <div class="grid-fields">
              <ElFormItem label="代理模式">
                <ElSelect v-model="login.proxy_mode">
                  <ElOption label="平台代理" value="PLATFORM" />
                  <ElOption label="自定义代理" value="SUPPLIER" />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="自定义代理 URL">
                <SpSecretField
                  v-model="login.proxy_url"
                  placeholder="可选"
                  :disabled="login.proxy_mode !== 'SUPPLIER' || !!sessionId || busy"
                />
              </ElFormItem>
            </div>
            <ElFormItem label="Antigravity RT 直传（可选）">
              <ElInput
                :model-value="login.ag_rt ? '••••••••' : ''"
                @paste.capture.prevent="pasteDirectRt"
                @update:model-value="editDirectRt"
                type="password"
                autocomplete="off"
                placeholder="粘贴 Refresh Token"
              />
            </ElFormItem>
            <ElButton
              v-if="!sessionId"
              native-type="submit"
              type="primary"
              :disabled="blocked || !validTarget(login) || optionsBusy"
            >
              创建会话
            </ElButton>
          </ElForm>
        </SpPanel>
        <SpPanel title="自助登录">
          <template #tools>
            <ElButton link type="danger" :disabled="blocked" @click="ask('abandon')">
              放弃会话
            </ElButton>
          </template>
          <div class="flow sp-stack-v">
            <ElSteps :active="loginStep" finish-status="success">
              <ElStep
                v-for="label in ['创建会话', '打开授权链接', '提交回调', '查看状态']"
                :key="label"
                :title="label"
              />
            </ElSteps>
            <SpState v-if="!sessionId" mode="empty" title="请先在左侧创建会话" compact />
            <template v-else>
              <div>
                交付单 ID
                <SpCopy :display="safe(sessionId)" @copy="copy(sessionId)" />
              </div>
              <div v-if="loginUrl">
                授权链接
                <div class="sp-field-pair">
                  <SpCopy
                    :display="safe(loginUrl.split(/[?#]/)[0])"
                    :disabled="blocked"
                    @copy="copy(loginUrl)"
                  />
                  <ElButton :disabled="blocked" @click="openAuth(loginUrl)">打开</ElButton>
                </div>
              </div>
              <template v-if="loginStep === 1">
                <SpNotice
                  tone="accent"
                  title="使用左侧账号完成授权，复制浏览器地址栏中的完整回调链接。"
                />
                <div class="actions">
                  <ElButton v-if="!loginUrl" :disabled="blocked" @click="run(authorize)">
                    重新获取授权链接
                  </ElButton>
                  <ElButton type="primary" :disabled="blocked" @click="loginStep = 2">
                    已授权，粘贴回调
                  </ElButton>
                </div>
              </template>
              <template v-if="loginStep === 2">
                <ElInput
                  v-model="loginCallback"
                  :disabled="busy"
                  type="password"
                  autocomplete="off"
                  placeholder="粘贴完整回调链接"
                />
                <div class="actions">
                  <ElButton
                    :disabled="busy"
                    @click="
                      loginCallback = '';
                      loginStep = 1;
                    "
                  >
                    上一步
                  </ElButton>
                  <ElButton
                    type="primary"
                    :disabled="blocked || !loginCallback.trim()"
                    @click="sendCallback"
                  >
                    提交回调
                  </ElButton>
                </div>
              </template>
              <div class="actions">
                <span aria-live="polite">{{ loginStatus }}</span>
                <ElButton :disabled="blocked" @click="run(checkSession)">刷新状态</ElButton>
              </div>
            </template>
          </div>
        </SpPanel>
      </div>

      <template v-else-if="tab === 'rt'">
        <SpPanel title="Google 授权">
          <template #tools>Refresh Token 仅支持复制</template>
          <div class="flow sp-stack-v">
            <ElSteps
              :active="rtResult ? 3 : rtCallback.trim() ? 2 : rtUrl ? 1 : 0"
              finish-status="success"
            >
              <ElStep title="获取 Google 授权链接" />
              <ElStep title="粘贴回调链接" />
              <ElStep title="换取 Refresh Token" />
            </ElSteps>
            <SpNotice v-if="rtResult" tone="ok" class="disconnected">
              <strong>提取成功</strong>
              &emsp;
              {{ rtResult }}
              <template #actions>
                <ElButton size="small" :disabled="blocked" @click="rtResult = ''">
                  继续提取
                </ElButton>
              </template>
            </SpNotice>
            <ElButton v-else-if="!rtUrl" type="primary" :disabled="blocked" @click="getRtUrl">
              获取 Google 授权链接
            </ElButton>
            <template v-else>
              <div class="sp-field-pair">
                <SpCopy
                  :display="safe(rtUrl.split(/[?#]/)[0])"
                  :disabled="blocked"
                  @copy="copy(rtUrl)"
                />
                <ElButton :disabled="blocked" @click="openAuth(rtUrl, true)">打开</ElButton>
              </div>
              <ElInput
                v-model="rtCallback"
                type="password"
                autocomplete="off"
                placeholder="粘贴 Google 授权回调链接"
                :disabled="busy"
              />
              <div class="actions">
                <ElButton :disabled="busy" @click="rtCallback = rtUrl = ''">取消</ElButton>
                <ElButton
                  type="primary"
                  :disabled="blocked || !rtCallback.trim()"
                  @click="exchange"
                >
                  换取 RT
                </ElButton>
              </div>
            </template>
          </div>
        </SpPanel>
        <SpPanel title="历史记录" :meta="`共 ${history.length} 条`" flush>
          <ElTable :data="history">
            <ElTableColumn label="邮箱" prop="email" show-overflow-tooltip class-name="mono" />
            <ElTableColumn label="操作" width="120" align="right">
              <template #default="{ row, $index }">
                <ElButton
                  link
                  type="primary"
                  :disabled="blocked || !row.available"
                  @click="copyRt($index)"
                >
                  复制 RT
                </ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
        </SpPanel>
      </template>
      <template v-else>
        <SpPanel title="新建交付单">
          <template #tools>带 * 的为必填项</template>
          <ElForm
            :key="maskKey"
            class="manual"
            label-position="top"
            :disabled="busy"
            @submit.prevent="submitDelivery"
          >
            <section>
              <h3>投放目标</h3>
              <div class="grid-fields"><TargetFields :form="delivery" /></div>
            </section>
            <section>
              <h3>账号凭据</h3>
              <div class="grid-fields credentials">
                <ElFormItem
                  label="账号标识"
                  required
                  :error="invalidAccount ? '请输入邮箱或用户名' : ''"
                >
                  <ElInput
                    v-model="delivery.account_identifier"
                    placeholder="邮箱或用户名"
                    @input="invalidAccount = false"
                  />
                </ElFormItem>
                <ElFormItem label="登录密码">
                  <SpSecretField v-model="delivery.password" autocomplete="new-password" />
                </ElFormItem>
                <ElFormItem label="辅助邮箱">
                  <ElInput v-model="delivery.recovery_email" />
                </ElFormItem>
                <ElFormItem label="2FA 密钥">
                  <SpSecretField v-model="delivery.two_factor" />
                </ElFormItem>
                <ElFormItem label="Session Key">
                  <SpSecretField v-model="delivery.session_key" />
                </ElFormItem>
              </div>
            </section>
            <section>
              <h3>补充信息</h3>
              <div class="grid-fields">
                <ElFormItem label="代理材料">
                  <SpSecretField v-model="delivery.proxy_material" placeholder="选填" />
                </ElFormItem>
                <ElFormItem label="补充说明">
                  <ElInput v-model="delivery.supplement" placeholder="选填，请勿填写账号凭据" />
                </ElFormItem>
              </div>
            </section>
            <div class="actions">
              <ElButton
                native-type="submit"
                type="primary"
                :disabled="blocked || !validTarget(delivery) || optionsBusy"
              >
                提交交付单
              </ElButton>
            </div>
          </ElForm>
        </SpPanel>
        <SpPanel title="交付单列表" :meta="`共 ${deliveries.length} 条`" flush>
          <ElTable :data="deliveries">
            <ElTableColumn label="交付单 ID" show-overflow-tooltip>
              <template #default="{ row }">
                <span class="mono">{{ safe(row.id) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="账号标识" show-overflow-tooltip>
              <template #default="{ row }">
                <span class="mono">{{ safe(row.account_identifier) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态">
              <template #default="{ row }">
                <SpStatusTag kind="job" :value="row.state" />
              </template>
            </ElTableColumn>
          </ElTable>
        </SpPanel>
      </template>
      <SpDrawer v-model="drawer" title="任务明细">
        <div v-if="selected" class="sp-stack-v">
          <div class="break-all">
            {{ safe(selected.id) }} · {{ safe(selected.source_name) }}
            <SpStatusTag kind="job" :value="selected.status" />
          </div>
          <SpState v-if="rowsLoading" mode="loading" />
          <SpState v-else-if="rowsFailed" mode="error" @retry="loadDetails" />
          <template v-else>
            <div>
              成功 {{ selected.succeeded }}
              <template v-if="rows.length === selected.total">
                &emsp;失败 {{ failedCount }}&emsp;未完成
                {{ Math.max(0, selected.total - selected.succeeded - failedCount) }}
              </template>
              &emsp;共 {{ selected.total }} 条
            </div>
            <ElTable :data="rows" max-height="calc(100vh - 230px)">
              <ElTableColumn label="行号" prop="row_index" width="60" />
              <ElTableColumn label="账号" min-width="170" show-overflow-tooltip>
                <template #default="{ row }">
                  <span class="mono">{{ safe(row.account_identifier) }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="状态" width="90">
                <template #default="{ row }">
                  <SpStatusTag kind="job" :value="row.status" />
                </template>
              </ElTableColumn>
              <ElTableColumn label="错误信息" min-width="150" show-overflow-tooltip>
                <template #default="{ row }">
                  <span :class="{ 'sp-text-bad': row.error }">{{ safe(row.error) }}</span>
                </template>
              </ElTableColumn>
            </ElTable>
          </template>
        </div>
        <template #footer>
          <ElButton @click="drawer = false">关闭</ElButton>
        </template>
      </SpDrawer>
      <SpConfirm
        v-model="confirmOpen"
        :title="titles[action]"
        :description="description"
        danger
        :busy="busy"
        @confirm="confirmAction"
      />
    </main>
  </Page>
</template>

<style scoped>
.nm {
  min-width: 0;
  font-size: var(--sp-fs-body);
  color: var(--sp-fg);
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
.nm .sp-pill {
  max-width: 170px;
}
.nm :deep(.el-skeleton__item) {
  display: inline-block;
  height: 10px;
  width: 65%;
  border-radius: var(--sp-r-tag);
  background: var(--sp-line);
}
.nm :deep(.el-table__cell.is-right .el-skeleton__item) {
  width: 48%;
}
.nm-tabs {
  background: var(--sp-surface);
  border: 1px solid var(--sp-line);
  border-radius: var(--sp-r-panel);
  padding: 0 14px;
}
.nm-tabs :deep(.el-tabs__header) {
  margin: 0;
}
.nm-tabs :deep(.el-tabs__nav-wrap::after) {
  display: none;
}
.nm-tabs :deep(.el-tabs__item) {
  padding-inline: 10px;
  font-size: var(--sp-fs-body);
}
.nm-tabs :deep(.el-tabs__item:first-child) {
  padding-left: 0;
}
.mono,
.progress {
  font-family: var(--sp-font-mono);
  font-variant-numeric: tabular-nums;
}
.nm :deep(.el-form-item) {
  margin: 0;
  min-width: 0;
}
.nm :deep(.el-form-item__label) {
  font-size: var(--sp-fs-aux);
  margin-bottom: 6px;
  line-height: 18px;
  color: var(--sp-fg);
}
.nm :deep(.el-input-number),
.nm :deep(.sp-secret) {
  width: 100%;
}
.config,
.grid-fields,
.paste-grid,
.login-grid,
.manual section {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.config {
  grid-template-columns: 1fr 1fr 128px;
  max-width: 960px;
}
.extra {
  grid-template-columns: repeat(4, 1fr);
  align-items: end;
  margin-top: 10px;
}
details {
  border: 1px solid var(--sp-line);
  border-radius: var(--sp-r-ctl);
  padding: 9px 12px;
}
summary {
  cursor: pointer;
  overflow-wrap: anywhere;
}
summary span,
.nm :deep(.sp-panel__tools) {
  font-size: var(--sp-fs-aux);
  color: var(--sp-muted);
}
.paste-grid {
  max-width: 1520px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr);
  gap: 12px;
}
.paste-grid :deep(.sp-paste__input) {
  min-height: 140px;
  resize: none;
}
.paste-grid :deep(.sp-parse .el-scrollbar__wrap) {
  max-height: 160px !important;
}
.paste-grid :deep(.el-table td.el-table__cell) {
  height: 32px;
  padding-block: 2px;
}
.actions,
.progress {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}
.actions .el-button + .el-button {
  margin-left: 0;
}
.batch-steps {
  flex: 1;
  max-width: 420px;
  margin-right: auto;
}
.progress {
  max-width: 224px;
  margin-left: auto;
  flex-wrap: nowrap;
}
.progress .el-progress {
  flex: 1;
}
.login-grid {
  grid-template-columns: 412px minmax(0, 1fr);
  max-width: 1300px;
  gap: 12px;
}
.flow {
  max-width: 960px;
  padding: 8px 6px;
}
.flow .el-steps {
  margin-bottom: 12px;
}
.nm :deep(.el-step) {
  display: flex;
  align-items: center;
  gap: 6px;
}
.nm :deep(.el-step__head) {
  width: auto;
}
.nm :deep(.el-step__line) {
  display: none;
}
.nm :deep(.el-step:not(:last-child)::after) {
  content: '';
  height: 1px;
  background: var(--sp-line);
  flex: 1;
  margin-right: 8px;
}
.nm :deep(.el-step__title) {
  font-size: var(--sp-fs-aux);
  line-height: 20px;
  white-space: nowrap;
}
.nm :deep(.el-step__title.is-process),
.nm :deep(.el-step__head.is-process) {
  color: var(--sp-accent);
  border-color: var(--sp-accent);
}
.flow :deep(.sp-copy) {
  margin-top: 4px;
  width: 100%;
}
.manual {
  max-width: 1040px;
}
.manual section {
  grid-template-columns: 90px minmax(0, 1fr);
  padding: 16px 0;
}
.manual section + section {
  border-top: 1px solid var(--sp-line);
}
.manual h3 {
  font-weight: 600;
}
.credentials {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  row-gap: 22px;
}
@media (max-width: 1120px) {
  .login-grid,
  .paste-grid,
  .manual section {
    grid-template-columns: minmax(0, 1fr);
  }
  .config,
  .grid-fields {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  }
  .nm :deep(.el-steps) {
    flex-wrap: wrap;
    gap: 8px;
  }
}
</style>
