<script lang="ts" setup>
import type { TableInstance } from 'element-plus';

import type { Choice, Metric } from '#/components/starpivot/types';

import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue';

import { Page } from '@vben/common-ui';
import { Plus, Search } from '@vben/icons';
import { useUserStore } from '@vben/stores';

import {
  ElButton,
  ElInput,
  ElMessage,
  ElOption,
  ElPagination,
  ElSelect,
  ElSkeletonItem,
  ElStep,
  ElSteps,
  ElSwitch,
  ElTable,
  ElTableColumn,
} from 'element-plus';

import {
  formatProxySource,
  formatStatusMessage,
  statusTone,
  uploaderApi,
} from '#/api/uploader';
import SpBatchBar from '#/components/starpivot/SpBatchBar.vue';
import SpConfirm from '#/components/starpivot/SpConfirm.vue';
import SpDrawer from '#/components/starpivot/SpDrawer.vue';
import SpFilterBar from '#/components/starpivot/SpFilterBar.vue';
import SpInlineResult from '#/components/starpivot/SpInlineResult.vue';
import SpMetrics from '#/components/starpivot/SpMetrics.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPaste from '#/components/starpivot/SpPaste.vue';
import SpRowActions from '#/components/starpivot/SpRowActions.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpStatusTabs from '#/components/starpivot/SpStatusTabs.vue';
import SpStatusTag from '#/components/starpivot/SpStatusTag.vue';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';

defineOptions({ name: 'UploaderProxies' });

type RecordData = Record<string, unknown>;
type ProxyRow = ReturnType<typeof proxyRow>;
const protocols = ['socks5', 'http', 'https', 'socks5h'];
const query = reactive({
  limit: 20,
  order: 'desc',
  page: 1,
  protocol: '',
  q: '',
  sort: 'created_at',
  status: '',
});
const rows = shallowRef<ProxyRow[]>([]);
const selected = shallowRef<ProxyRow[]>([]);
const table = ref<TableInstance>();
const total = ref(0);
const summary = shallowRef<RecordData>({});
const loading = ref(false);
const stale = ref(false);
const updatedAt = ref<Date | null>(null);
const initial = computed(() => loading.value && !updatedAt.value);
const filtered = computed(
  () => !!(query.status || query.protocol || query.q.trim()),
);

function numberOf(value: unknown) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim()))
    return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
const tabs = computed<Choice[]>(() => {
  const s = summary.value;
  return [
    { key: '', label: '全部', count: numberOf(s.total) },
    { key: 'ready', label: '正常', count: numberOf(s.healthy ?? s.ready) },
    {
      key: 'error',
      label: '异常',
      count: numberOf(s.error ?? s.unhealthy),
      tone: 'bad',
    },
    { key: 'disabled', label: '已停用', count: numberOf(s.disabled) },
  ];
});
const metrics = computed<Metric[]>(() => [
  ...tabs.value.slice(0, 3).map(({ key, label, count }) => ({
    key,
    label: key ? label : '代理总数',
    value: count ?? null,
    unit: '个节点',
    tone: statusTone('proxy', key),
  })),
  {
    key: 'bound',
    label: '已绑定账号',
    value: numberOf(summary.value.bound_accounts),
    unit: '个账号',
  },
]);

// 展示层仅保留主机和端口，丢弃用户信息、路径、查询串及 host:port:user:pass 后缀。
function endpoint(input: unknown) {
  const raw = String(input ?? '')
    .trim()
    .replace(/^(?:https?|socks5h?):\/\//i, '');
  const host = raw.slice(raw.lastIndexOf('@') + 1).split(/[/?#]/, 1)[0] ?? '';
  return /^(\[[\da-f:]+\]|[\w.-]+):\d{1,5}(?=:|$)/i.exec(host)?.[0] ?? '';
}
function safeText(input: unknown) {
  const text = formatStatusMessage(input).trim();
  if (
    /@|:\/\/|:\d+:[^\s:]+:|["{}]|(?:user(?:name)?|pass|auth)\s*[:=]/i.test(text)
  )
    return endpoint(text) || '已隐藏';
  return text.replaceAll(/[\r\n]+/g, ' ') || '—';
}
function latency(row: RecordData) {
  const raw = row.latency_ms ?? row.latency;
  if (
    row.timeout === true ||
    row.error_code === 'timeout' ||
    /^(?:timeout|timed out|超时)$/i.test(String(raw ?? row.error_code))
  )
    return { text: '超时', tone: 'bad' };
  const value = numberOf(raw);
  if (value === null) return { text: '—', tone: 'muted' };
  return {
    text: `${Math.round(value)} ms`,
    tone: value < 300 ? 'ok' : value > 800 ? 'bad' : 'warn',
  };
}
const beijing = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});
function displayTime(raw: unknown, relative = false) {
  const date = new Date(typeof raw === 'number' ? raw : String(raw ?? ''));
  if (!Number.isFinite(date.getTime())) return { label: '—', title: '' };
  const full = beijing.format(date);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  let label = full.slice(5, 10);
  if (relative && minutes >= 0) {
    label =
      minutes < 1
        ? '刚刚'
        : minutes < 60
          ? `${minutes} 分钟前`
          : minutes < 1440
            ? `${Math.floor(minutes / 60)} 小时前`
            : `${Math.floor(minutes / 1440)} 天前`;
  }
  return { label, title: `${full} 北京时间` };
}
function proxyRow(item: RecordData) {
  const protocol = String(item.protocol ?? '').toLowerCase();
  const address = String(
    item.masked_address || item.address || item.url || item.endpoint || '',
  );
  const source = String(item.source || item.origin || '')
    .trim()
    .toLowerCase();
  const id = String(item.id ?? '').trim();
  const error = item.last_error || item.error_message || item.error;
  return {
    id,
    revision: numberOf(item.revision ?? 0) ?? -1,
    name: safeText(item.name || item.label || id),
    protocol: protocols.includes(protocol)
      ? protocol.toUpperCase()
      : protocol
        ? '未知'
        : '—',
    status: String(item.status ?? ''),
    grade: safeText(item.quality_grade ?? item.grade),
    address: endpoint(address) || '—',
    masked: address.includes('@'),
    source: formatProxySource(source),
    accounts_count: numberOf(item.bound_accounts ?? item.accounts_count),
    latency: latency(item),
    checked: displayTime(
      item.last_checked_at || item.checked_at || item.updated_at,
      true,
    ),
    created_at: displayTime(item.created_at),
    error: error ? safeText(error) : '',
    canDelete:
      !!id && item.can_delete === true && ['local', 'self'].includes(source),
  };
}

let active = false;
let version = 0;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
const pending = ref(false);
const checking = ref(new Set<string>());
const feedback = ref(new Map<string, string>());
const deleting = ref(false);
const deleteOpen = ref(false);
const targets = shallowRef<ProxyRow[]>([]);
const searchInput = ref<InstanceType<typeof ElInput>>();
const batchBar = ref<InstanceType<typeof SpBatchBar>>();
let rowTrigger: HTMLButtonElement | null = null;
let keyboardMenu = false;

// 行菜单传送到页面根部，选择删除时焦点已离开原行。
function rememberRowTrigger(event: Event) {
  if (event.target instanceof Element) {
    rowTrigger = event.target.closest('button');
    keyboardMenu = event instanceof KeyboardEvent;
  }
}

// 部分键盘入口只聚焦菜单容器。仅在焦点仍停在本行菜单时补齐首项焦点。
function focusMenuItem(event: FocusEvent) {
  const menu = event.relatedTarget;
  if (
    !keyboardMenu ||
    !rowTrigger?.id ||
    !(menu instanceof HTMLElement) ||
    menu.getAttribute('aria-labelledby') !== rowTrigger.id
  ) {
    return;
  }
  requestAnimationFrame(() => {
    if (!active || document.activeElement !== menu) return;
    menu
      .querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
      ?.focus();
  });
}

function restoreDeleteFocus() {
  if (!active || deleteOpen.value || drawer.value) return;
  // 刷新列表时勾选会短暂清空，浮条可能已重建。
  const bar = batchBar.value?.$el;
  const trigger =
    rowTrigger ??
    (bar instanceof HTMLElement
      ? bar.querySelector<HTMLButtonElement>('button.el-button--danger')
      : null);
  rowTrigger = null;
  if (trigger?.isConnected && !trigger.disabled) {
    trigger.focus({ preventScroll: true });
  } else {
    searchInput.value?.focus();
  }
}

const locked = computed(
  () => loading.value || stale.value || pending.value || deleting.value,
);
const deletable = computed(() => selected.value.every((row) => row.canDelete));
const batchActions = computed(() => [
  { key: 'check', label: pending.value ? '质检中…' : '批量质检' },
  ...(deletable.value
    ? [{ key: 'delete', label: '批量删除', danger: true }]
    : []),
]);
const bound = computed(() =>
  targets.value.some((row) => row.accounts_count === null)
    ? '未知'
    : targets.value.reduce((sum, row) => sum + (row.accounts_count ?? 0), 0),
);
let session = 0;
let flight: undefined | { key: string; promise: Promise<void> };
function reload(afterWrite = false): Promise<void> {
  clearTimeout(searchTimer);
  if (!active) return Promise.resolve();
  const params = {
    ...query,
    protocol: query.protocol || undefined,
    status: query.status || undefined,
    q: query.q.trim() || undefined,
  };
  const key = JSON.stringify(params);
  if (!afterWrite && flight?.key === key) return flight.promise;
  const ticket = ++version;
  loading.value = true;
  const promise = fetchList();
  flight = { key, promise };
  return promise;
  async function fetchList() {
    try {
      const data = await uploaderApi.listProxies(params);
      if (ticket !== version) return;
      const list = Array.isArray(data) ? data : data?.items;
      if (!Array.isArray(list)) throw new TypeError('代理列表格式错误');
      const count = numberOf(data.total) ?? list.length;
      const last = Math.max(1, Math.ceil(count / query.limit));
      if (query.page > last) {
        query.page = last;
        return reload();
      }
      const ids = new Set(selected.value.map((row) => row.id));
      const nextRows = list.map(proxyRow);
      for (const row of nextRows) {
        if (
          feedback.value.has(row.id) &&
          !rows.value.some(
            (old) => old.id === row.id && old.revision === row.revision,
          )
        ) {
          feedback.value.delete(row.id);
        }
      }
      rows.value = nextRows;
      total.value = count;
      summary.value = data.summary ?? {};
      updatedAt.value = new Date();
      stale.value = false;
      await nextTick();
      if (ticket !== version) return;
      for (const row of rows.value)
        if (ids.has(row.id)) table.value?.toggleRowSelection(row, true);
    } catch {
      if (ticket === version) stale.value = true;
    } finally {
      if (ticket === version) {
        loading.value = false;
        flight = undefined;
      }
    }
  }
}
function search(debounce = false) {
  clearTimeout(searchTimer);
  query.page = 1;
  if (/@|:\d+:|:\/\/|[{}]/.test(query.q)) query.q = endpoint(query.q);
  table.value?.clearSelection();
  feedback.value.clear();
  if (debounce && query.q.trim()) {
    ++version;
    flight = undefined;
    loading.value = true;
    searchTimer = setTimeout(() => void reload(), 260);
  } else void reload();
}
function reset() {
  Object.assign(query, { q: '', protocol: '', status: '' });
  search();
}
function sort({ prop, order }: { prop: null | string; order: null | string }) {
  query.sort = order && prop ? prop : 'created_at';
  query.order = order === 'ascending' ? 'asc' : 'desc';
  if (!order) table.value?.sort('created_at', 'descending');
  search();
}
function pageChange(page: number, size: number) {
  table.value?.clearSelection();
  feedback.value.clear();
  query.page = size === query.limit ? page : 1;
  query.limit = size;
  void reload();
}

function validRow(row: ProxyRow) {
  return !!row.id && Number.isSafeInteger(row.revision) && row.revision >= 0;
}
async function check(batch: ProxyRow[]) {
  if (locked.value || !batch.length || !batch.every(validRow)) return;
  const token = session;
  const snapshot = rows.value;
  let abnormal = 0;
  let completed = 0;
  let cursor = 0;
  let failed = 0;
  pending.value = true;
  async function worker() {
    while (token === session && cursor < batch.length) {
      const row = batch[cursor++]!;
      checking.value.add(row.id);
      feedback.value.delete(row.id);
      let message = '';
      try {
        const result = await uploaderApi.checkProxy(row.id, {
          quality: true,
          revision: row.revision,
        });
        completed++;
        if (
          result?.available === false ||
          result?.ok === false ||
          statusTone('proxy', result?.status) === 'bad'
        )
          abnormal++;
      } catch (error) {
        failed++;
        message = /timeout|timed out|超时/i.test(String(error))
          ? '请求超时'
          : '检测失败';
      } finally {
        if (token === session) {
          checking.value.delete(row.id);
          if (message && rows.value === snapshot)
            feedback.value.set(row.id, message);
        }
      }
    }
  }
  try {
    await Promise.all(
      Array.from({ length: Math.min(5, batch.length) }, worker),
    );
    if (token !== session) return;
    const text = `检测完成 ${completed} 个${abnormal ? `，其中异常 ${abnormal} 个` : ''}${failed ? `，请求失败 ${failed} 个` : ''}`;
    if (failed || abnormal) ElMessage.warning(text);
    else ElMessage.success(text);
    await reload(true);
  } finally {
    if (token === session) pending.value = false;
  }
}
function command(action: string, batch: ProxyRow[]) {
  if (locked.value || !batch.length) return;
  if (action === 'check') void check([...batch]);
  if (
    action === 'delete' &&
    batch.every((row) => row.canDelete && validRow(row))
  ) {
    targets.value = [...batch];
    deleteOpen.value = true;
  }
}
async function remove() {
  if (deleting.value || !deleteOpen.value) return;
  if (
    locked.value ||
    !targets.value.length ||
    !targets.value.every((target) =>
      rows.value.some(
        (row) =>
          row.canDelete &&
          row.id === target.id &&
          row.revision === target.revision &&
          row.accounts_count === target.accounts_count,
      ),
    )
  ) {
    deleteOpen.value = false;
    ElMessage.warning('节点信息已变更，请刷新后重新确认');
    return;
  }
  const token = session;
  deleting.value = true;
  try {
    const result = await uploaderApi.batchDeleteProxies(
      targets.value.map(({ id, revision }) => ({ id, revision })),
    );
    if (token !== session) return;
    const count = numberOf(
      result?.deleted ?? result?.succeeded ?? result?.count,
    );
    if (result?.failed || (count !== null && count !== targets.value.length))
      ElMessage.warning('部分节点未删除，请核对刷新后的列表');
    else
      ElMessage.success(
        count === null
          ? '已提交删除请求，请核对列表'
          : `已删除 ${count} 个代理节点`,
      );
  } catch {
    if (token === session)
      ElMessage.warning('删除未确认，请核对最新列表后重试');
  } finally {
    if (token === session) {
      deleteOpen.value = false;
      deleting.value = false;
      await reload(true);
    }
  }
}
const drawer = ref(false);
const clearing = ref(false);
const step = ref(0);
const draft = ref('');
const protocol = ref('socks5');
const force = ref(false);
const onlyBad = ref(false);
const reading = ref(false);
const inspecting = ref(false);
const importing = ref(false);
const busy = computed(
  () => reading.value || inspecting.value || importing.value,
);
const lines = computed(() =>
  draft.value
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean),
);
const accept = '.txt,.json,.jsonl';
// 复用 SpPaste 的本地文件入口，在组件派发首个文件前保存完整选择。
const vMultiple = {
  mounted(root: HTMLElement) {
    const input = root.querySelector('input[type=file]');
    if (input instanceof HTMLInputElement) input.multiple = true;
  },
};
let picked: File[] = [];
function captureFiles(event: Event) {
  const files =
    event instanceof DragEvent
      ? event.dataTransfer?.files
      : event.target instanceof HTMLInputElement
        ? event.target.files
        : null;
  picked = Array.from(files ?? []);
}
function appendSelection(file: File) {
  const files = picked[0] === file ? picked : [file];
  picked = [];
  void appendFiles(files);
}

function inspectRow(row: RecordData) {
  const flag = [row.available, row.ok, row.reachable, row.healthy].find(
    (v) => typeof v === 'boolean',
  );
  const address = String(
    row.masked_address || row.address || row.url || row.raw || row.input || '',
  );
  const error = row.error_message || row.error || row.reason;
  return {
    address: endpoint(address) || '—',
    protocol: String(
      row.protocol || /^([\w]+):\/\//.exec(address)?.[1] || '',
    ).toLowerCase(),
    exit: safeText(row.exit_ip || row.egress_ip || row.exit),
    latency: latency(row),
    score: safeText(row.score ?? row.grade),
    available: flag ?? statusTone('proxy', row.status) === 'ok',
    error: error ? safeText(error) : '',
  };
}
const results = shallowRef<ReturnType<typeof inspectRow>[]>([]);
const unavailable = computed(() =>
  results.value.filter((row) => !row.available),
);
const good = computed(() => results.value.length - unavailable.value.length);
const visibleResults = computed(() =>
  onlyBad.value ? unavailable.value : results.value,
);
let draftVersion = 0;
let inspectedVersion = -1;
function invalidate() {
  draftVersion++;
  inspectedVersion = -1;
  results.value = [];
  force.value = false;
  onlyBad.value = false;
  step.value = 0;
}
watch([draft, protocol], invalidate, { flush: 'sync' });
// 正式接口不接收默认协议和行标识。只提交原文整批，不猜测跳过规则或重写输入。
const mismatch = computed(() => {
  if (!results.value.length || results.value.length !== lines.value.length)
    return '预检数量与输入不符，请核对后重新预检。';
  if (
    lines.value.some(
      (line) => !/^(?:https?|socks5h?):\/\//i.test(line) || !endpoint(line),
    )
  )
    return '正式导入不传默认协议，请为每行补全协议、主机和端口后重新预检。';
  if (
    lines.value.some((line, i) => {
      const row = results.value[i]!;
      return (
        endpoint(line) !== row.address ||
        (row.protocol && !line.toLowerCase().startsWith(row.protocol + '://'))
      );
    })
  )
    return '无法逐行核对地址或协议，请修正后重新预检。';
  return '';
});
const blocked = computed(() => {
  if (mismatch.value) return mismatch.value;
  if (unavailable.value.length && !force.value)
    return '无法保证自动跳过不可用节点。请移除后重新预检，或明确选择整批导入。';
  return '';
});
async function appendFiles(files: File[]) {
  if (!files.length || busy.value) return;
  if (files.some((file) => !/\.(?:txt|jsonl?)$/i.test(file.name))) {
    ElMessage.warning('仅支持 .txt、.json 和 .jsonl 文件');
    return;
  }
  const token = session;
  reading.value = true;
  try {
    const texts = await Promise.all(files.map((file) => file.text()));
    if (token === session)
      draft.value = [draft.value, ...texts]
        .map((text) => text.trim())
        .filter(Boolean)
        .join('\n');
  } catch {
    if (token === session) ElMessage.error('读取失败，请检查文件后重试');
  } finally {
    if (token === session) reading.value = false;
  }
}
async function inspect() {
  if (busy.value || !lines.value.length) return;
  invalidate();
  const ticket = draftVersion;
  inspecting.value = true;
  try {
    const data = await uploaderApi.inspectProxies({
      text: draft.value.trim(),
      default_protocol: protocol.value,
    });
    if (ticket !== draftVersion) return;
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.items)
        ? data.items
        : data?.results;
    if (!Array.isArray(list) || !list.length) {
      ElMessage.warning('预检未返回节点，请核对输入');
      return;
    }
    results.value = list.map(inspectRow);
    inspectedVersion = ticket;
    step.value = 1;
  } catch {
    if (ticket === draftVersion) ElMessage.error('预检失败，请核对输入后重试');
  } finally {
    if (ticket === draftVersion) inspecting.value = false;
  }
}
function closeImport() {
  drawer.value = false;
  clearing.value = false;
  draft.value = '';
  protocol.value = 'socks5';
  invalidate();
}
async function submit() {
  if (
    busy.value ||
    !drawer.value ||
    step.value !== 2 ||
    blocked.value ||
    inspectedVersion !== draftVersion
  )
    return;
  const token = session;
  importing.value = true;
  inspectedVersion = -1;
  try {
    const data = await uploaderApi.importProxies({
      text: draft.value.trim(),
      commit: true,
      force: force.value,
    });
    if (token !== session) return;
    const count = numberOf(data?.imported ?? data?.succeeded ?? data?.count);
    if (count === null || count !== results.value.length || data?.failed) {
      ElMessage.warning(
        count === null
          ? '未返回导入数量，请核对列表'
          : `实际导入 ${count} 个，请核对列表后重新预检`,
      );
      invalidate();
    } else {
      ElMessage.success(`成功导入 ${count} 个代理节点`);
      closeImport();
    }
  } catch {
    if (token === session) {
      invalidate();
      ElMessage.warning('导入结果未确认，请核对列表后重新预检');
    }
  } finally {
    if (token === session) {
      importing.value = false;
      query.page = 1;
      table.value?.clearSelection();
      await reload(true);
    }
  }
}

function stop() {
  active = false;
  rowTrigger = null;
  picked = [];
  version++;
  session++;
  clearTimeout(searchTimer);
  flight = undefined;
  loading.value = pending.value = deleting.value = false;
  reading.value = importing.value = inspecting.value = false;
  deleteOpen.value = drawer.value = clearing.value = false;
  targets.value = [];
  checking.value.clear();
  feedback.value.clear();
  invalidate();
}
// 同一身份切回保留草稿。发生身份切换时清除缓存数据和未提交的凭据。
const user = useUserStore();
watch(
  () =>
    JSON.stringify([
      user.userInfo?.userId,
      user.userInfo?.username,
      user.userInfo?.roles,
      user.userInfo?.vendorLevel,
    ]),
  () => {
    const wasActive = active;
    stop();
    closeImport();
    rows.value = [];
    selected.value = [];
    total.value = 0;
    summary.value = {};
    updatedAt.value = null;
    stale.value = false;
    active = wasActive;
    if (active && user.userInfo) reset();
  },
);
usePageRefresh(() => {
  active = true;
  return reload();
}, stop);
</script>

<template>
  <Page>
    <div class="sp-workbench-page proxies">
      <SpPageHead
        title="代理管理"
        description="查看节点状态、延迟和账号绑定情况，批量检测异常代理。"
        :loading="loading"
        :updated-at="updatedAt"
        :stale="stale"
        @refresh="reload()"
      >
        <template #actions>
          <ElButton type="primary" @click="drawer = true">
            <Plus :size="14" class="mr-1" />导入代理
          </ElButton>
        </template>
      </SpPageHead>
      <SpMetrics :items="metrics">
        <template #value="{ item }">
          <ElSkeletonItem v-if="initial" class="proxy-placeholder" variant="text" />
          <template v-else>
            {{ item.value ?? '—'
            }}<small v-if="item.value != null">{{ item.unit }}</small>
          </template>
        </template>
      </SpMetrics>
      <section aria-label="代理节点" class="sp-panel pool">
        <SpStatusTabs
          v-model="query.status"
          :items="
            tabs.map((item) =>
              item.count == null ? { ...item, label: `${item.label} —` } : item,
            )
          "
          @change="search()"
        />
        <SpFilterBar @reset="reset">
          <ElInput
            ref="searchInput"
            v-model="query.q"
            clearable
            aria-label="搜索名称或地址"
            placeholder="搜索名称 / 地址"
            :prefix-icon="Search"
            style="width: 240px"
            @input="search(true)"
            @keyup.enter="search()"
          />
          <ElSelect
            v-model="query.protocol"
            aria-label="协议筛选"
            placeholder="全部协议"
            clearable
            style="width: 138px"
            value-on-clear=""
            @change="search()"
          >
            <ElOption label="全部协议" value="" />
            <ElOption
              v-for="p in protocols"
              :key="p"
              :value="p"
              :label="p.toUpperCase()"
            />
          </ElSelect>
          <template #right>
            <span class="sp-filterbar__count">共 {{ updatedAt ? total : '—' }} 个节点</span>
          </template>
        </SpFilterBar>
        <SpState
          v-if="stale && !updatedAt && !initial"
          mode="error"
          title="代理列表加载失败"
          @retry="reload()"
        />
        <template v-else>
          <SpInlineResult
            v-if="stale"
            class="p-3"
            tone="bad"
            message="刷新失败，当前为上次成功加载的列表"
            @retry="reload()"
          />
          <ElTable
            ref="table"
            :data="rows"
            row-key="id"
            :aria-busy="loading"
            :default-sort="{
              prop: query.sort,
              order: query.order === 'asc' ? 'ascending' : 'descending',
            }"
            @sort-change="sort"
            @selection-change="selected = $event"
          >
            <ElTableColumn
              type="selection"
              :selectable="(row) => validRow(row as ProxyRow)"
              width="36"
            />
            <ElTableColumn
              prop="name"
              label="名称"
              min-width="114"
              sortable="custom"
              show-overflow-tooltip
              class-name="node-name"
            />
            <ElTableColumn
              prop="protocol"
              label="协议"
              min-width="78"
              sortable="custom"
            >
              <template #default="{ row }">
                <span class="sp-tag sp-tag--nodot">{{
                  row.protocol
                }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn
              prop="status"
              label="状态 / 等级"
              min-width="100"
              sortable="custom"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <SpStatusTag kind="proxy" :value="row.status" />
                <span class="sp-text-muted ml-1">{{ row.grade }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn
              label="脱敏地址"
              min-width="155"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <span
                  class="address"
                  :title="`${row.protocol.toLowerCase()}://${row.address}`"
                >
                  <span v-if="row.masked" class="proxy-mask">***:***@</span>{{ row.address }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn
              label="来源"
              prop="source"
              min-width="70"
              show-overflow-tooltip
            />
            <ElTableColumn
              label="绑定账号"
              prop="accounts_count"
              min-width="88"
              align="right"
              sortable="custom"
            >
              <template #default="{ row }">{{ row.accounts_count ?? '—' }}</template>
            </ElTableColumn>
            <ElTableColumn
              label="延迟"
              align="right"
              min-width="72"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <span :class="`sp-text-${row.latency.tone}`">{{
                  row.latency.text
                }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn
              label="最近检查"
              align="right"
              min-width="76"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <span class="sp-text-muted" :title="row.checked.title">{{
                  row.checked.label
                }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn
              label="创建时间"
              prop="created_at"
              align="right"
              min-width="88"
              sortable="custom"
              :sort-orders="['descending', 'ascending']"
            >
              <template #default="{ row }">
                <span class="sp-text-muted" :title="row.created_at.title">{{
                  row.created_at.label
                }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn
              v-if="rows.some((row) => row.error)"
              label="错误信息"
              prop="error"
              min-width="148"
              show-overflow-tooltip
            />
            <ElTableColumn label="操作" fixed="right" align="right" width="102">
              <template #default="{ row }">
                <ElButton v-if="checking.has(row.id)" link loading>
                  检测中
                </ElButton>
                <SpInlineResult
                  v-else-if="feedback.has(row.id)"
                  tone="bad"
                  :message="feedback.get(row.id)!"
                  @retry="check([row as ProxyRow])"
                />
                <SpRowActions
                  v-else
                  :busy="locked || !validRow(row as ProxyRow)"
                  :class="{ 'check-only': !row.canDelete }"
                  :primary="{ key: 'check', label: '检测' }"
                  :items="
                    row.canDelete
                      ? [{ key: 'delete', label: '删除', danger: true }]
                      : []
                  "
                  @keydown.capture="rememberRowTrigger"
                  @click.capture="rememberRowTrigger"
                  @focusout="focusMenuItem"
                  @command="command($event, [row as ProxyRow])"
                />
              </template>
            </ElTableColumn>
            <template #empty>
              <div v-if="initial" class="table-loading" role="status" aria-label="正在加载代理列表">
                <div v-for="i in 12" :key="i" class="loading-row">
                  <ElSkeletonItem
                    v-for="column in 11"
                    :key="column"
                    class="proxy-placeholder"
                    variant="text"
                  />
                </div>
              </div>
              <SpState
                v-else
                mode="empty"
                :title="filtered ? '没有符合筛选条件的节点' : '代理池暂无节点'"
              >
                <ElButton v-if="filtered" @click="reset">清空筛选</ElButton>
                <ElButton v-else @click="drawer = true">导入代理</ElButton>
              </SpState>
            </template>
          </ElTable>
          <footer v-if="total" class="sp-panel__foot">
            <ElPagination
              :current-page="query.page"
              :page-size="query.limit"
              :page-sizes="[20, 50, 100]"
              :total="total"
              size="small"
              layout="total, sizes, prev, pager, next"
              @current-change="pageChange($event, query.limit)"
              @size-change="pageChange(1, $event)"
            />
          </footer>
        </template>
      </section>
      <SpBatchBar
        ref="batchBar"
        :count="selected.length"
        :actions="batchActions"
        :pending="locked"
        @click.capture="rowTrigger = null"
        @clear="table?.clearSelection()"
        @command="command($event, selected)"
      >
        <template v-if="!deletable" #hint>
          含共享或未授权节点，无法批量删除
        </template>
      </SpBatchBar>
      <SpConfirm
        v-model="deleteOpen"
        danger
        :busy="deleting"
        :title="`删除 ${targets.length} 个代理节点`"
        :names="targets.map((row) => row.name)"
        :description="`删除后节点将从代理池移除，操作不可撤销。绑定账号数为 ${bound}，请先确认连接不会中断。`"
        @closed="restoreDeleteFocus"
        @confirm="remove"
      />

      <SpDrawer
        v-model="drawer"
        title="导入代理"
        :busy="busy"
        @cancel="closeImport"
      >
        <div class="sp-stack-v import-body">
          <ElSteps :active="step" finish-status="success" align-center>
            <ElStep title="粘贴或上传" /><ElStep title="预检评分" /><ElStep
              title="确认导入"
            />
          </ElSteps>
          <template v-if="step === 0">
            <span class="sp-text-muted">默认协议</span>
            <div class="flex items-center gap-3">
              <ElSelect
                v-model="protocol"
                aria-label="默认协议"
                :disabled="busy"
                style="width: 138px"
              >
                <ElOption
                  v-for="p in protocols"
                  :key="p"
                  :value="p"
                  :label="p.toUpperCase()"
                />
              </ElSelect>
              <span class="sp-text-muted">仅用于预检未指定协议的地址</span>
            </div>
            <SpPaste
              v-multiple
              v-model="draft"
              :disabled="busy"
              :count="lines.length"
              :accept="accept"
              :class="{ secret: /@|:\d+:|[{}]/.test(draft) }"
              @append="appendSelection"
              @change.capture="captureFiles"
              @drop.capture="captureFiles"
              @clear-request="clearing = true"
            >
              <template #help>支持多选或拖入 .txt / .json / .jsonl 文件</template>
              <template #actions>
                <ElButton
                  v-if="!draft"
                  link
                  :disabled="busy"
                  @click="draft = 'socks5://203.0.113.21:1080'"
                >
                  填入示例
                </ElButton>
              </template>
            </SpPaste>
            <p class="sp-text-muted">
              每行一条，文件内容追加到末尾。正式导入需在每行写明协议，例如
              socks5://203.0.113.21:1080。含凭据时隐藏输入内容。
            </p>
          </template>
          <template v-else-if="step === 1">
            <div class="flex items-center justify-between">
              <span>共 {{ results.length }} 个节点 ·
                <span class="sp-text-ok">可用 {{ good }}</span> ·
                <span class="sp-text-bad">不可用 {{ unavailable.length }}</span></span>
              <ElSwitch v-model="onlyBad" active-text="仅不可用" />
            </div>
            <ElTable
              class="sp-compact"
              :data="visibleResults"
              max-height="442"
              empty-text="没有不可用的节点"
            >
              <ElTableColumn
                label="脱敏地址"
                prop="address"
                min-width="140"
                show-overflow-tooltip
              />
              <ElTableColumn
                label="出口 IP"
                prop="exit"
                min-width="110"
                show-overflow-tooltip
              />
              <ElTableColumn
                label="延迟"
                min-width="76"
                align="right"
                show-overflow-tooltip
              >
                <template #default="{ row }">
                  <span :class="`sp-text-${row.latency.tone}`">{{
                    row.latency.text
                  }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn
                label="评分"
                prop="score"
                min-width="56"
                align="right"
                show-overflow-tooltip
              />
              <ElTableColumn label="可用性" min-width="78" align="center">
                <template #default="{ row }">
                  <span
                    class="sp-tag"
                    :class="row.available ? 'sp-tag--ok' : 'sp-tag--bad'"
                    >{{ row.available ? '可用' : '不可用' }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn
                v-if="results.some((row) => row.error)"
                label="错误信息"
                prop="error"
                min-width="120"
                show-overflow-tooltip
              />
            </ElTable>
          </template>
          <template v-else>
            <div class="sp-panel sp-confirm-summary">
              <div class="sp-panel__body sp-stack-v">
                <span class="sp-metric__label">本次将导入</span>
                <div class="sp-metric__value">
                  {{ blocked ? '—' : results.length }}<small>个节点</small>
                </div>
                <dl class="sp-kv">
                  <dt>预检总数</dt>
                  <dd>{{ results.length }} 个</dd>
                  <dt>可用</dt>
                  <dd class="sp-text-ok">{{ good }} 个</dd>
                  <dt>不可用</dt>
                  <dd class="sp-text-bad">{{ unavailable.length }} 个</dd>
                </dl>
              </div>
            </div>
            <template v-if="unavailable.length && !mismatch">
              <ElSwitch
                v-model="force"
                :disabled="busy"
                active-text="同时导入未通过预检的节点"
              />
              <p class="sp-text-warn">
                未通过预检的节点可能无法连接，绑定后账号请求可能超时或失败。
              </p>
            </template>
          </template>
          <p v-if="step && blocked" role="alert" class="sp-text-warn">
            {{ blocked }}
          </p>
        </div>
        <template #footer>
          <ElButton :disabled="busy" @click="closeImport">取消</ElButton>
          <ElButton
            v-if="step"
            :disabled="busy"
            @click="
              step--;
              force = false;
            "
          >
            上一步
          </ElButton>
          <ElButton
            v-if="step === 0"
            type="primary"
            :loading="inspecting"
            :disabled="!lines.length || reading"
            @click="inspect"
          >
            预检评分
          </ElButton>
          <ElButton v-else-if="step === 1" type="primary" @click="step = 2">
            下一步
          </ElButton>
          <ElButton
            v-else
            type="primary"
            :disabled="!!blocked"
            :loading="importing"
            @click="submit"
          >
            {{
              blocked ? '确认导入' : `确认导入 ${results.length} 个节点`
            }}
          </ElButton>
        </template>
      </SpDrawer>
      <SpConfirm
        v-model="clearing"
        danger
        title="清空代理列表"
        description="将清空本次粘贴和追加的内容，操作不可撤销。"
        @confirm="
          draft = '';
          clearing = false;
        "
      />
    </div>
  </Page>
</template>

<style scoped>
.proxies,
.pool {
  min-width: 0;
}
.pool {
  container-type: inline-size;
}
.pool :deep(.el-table),
.import-body :deep(.el-table) {
  font-size: var(--sp-fs-table);
  font-variant-numeric: tabular-nums;
}
.pool :deep(.cell),
.import-body :deep(.cell) {
  padding-inline: 6px;
  white-space: nowrap;
}
.pool :deep(th.el-table__cell) {
  height: 38px;
}
.pool :deep(.node-name .cell) {
  font-weight: 600;
}
.pool :deep(.el-checkbox) {
  height: 24px;
}
.pool :deep(.el-button.is-link) {
  font-size: var(--sp-fs-table);
}
.pool :deep(.caret-wrapper) {
  width: 16px;
}
.pool :deep(.sort-caret) {
  left: 3px;
}
.pool :deep(.sp-inline-result) {
  font-size: var(--sp-fs-aux);
  gap: 3px;
}
.check-only {
  margin-right: 24px;
}
.address {
  font-family: var(--sp-font-mono);
}
.pool :deep(.el-table__empty-text) {
  width: 100%;
}
.loading-row {
  display: grid;
  grid-template-columns: 36px 114fr 78fr 100fr 155fr 70fr 88fr 72fr 76fr 88fr 102px;
  align-items: center;
  height: var(--sp-h-row);
  border-bottom: 1px solid var(--sp-line);
}
.proxies :deep(.sp-metric__value:has(.proxy-placeholder)) {
  line-height: 24px;
}
.proxies .proxy-placeholder {
  display: inline-block;
  width: 76px;
  height: 20px;
  vertical-align: middle;
  background: var(--sp-skel);
}
.loading-row .proxy-placeholder {
  width: 72%;
  height: 12px;
  margin: auto;
}
.pool .sp-panel__foot {
  justify-content: flex-end;
  overflow: auto;
}
.import-body :deep(.el-step__title) {
  font-size: var(--sp-fs-body);
}
.import-body :deep(.sp-paste__input) {
  height: clamp(180px, 36vh, 420px);
}
.secret :deep(textarea) {
  -webkit-text-security: disc;
}
.sp-kv {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-gap);
}
@container (max-width:1080px) {
  .proxy-mask {
    display: none;
  }
}
</style>
