<script lang="ts">
import type { TaskResult } from '#/components/starpivot/types';

import { reactive, ref, shallowRef } from 'vue';

type Mode = 'device' | 'oauth' | 'paste';
interface Entry {
  line: number;
  name: string;
  token: string;
  proxy?: string;
  error?: string;
}
interface Flow {
  id: string;
  mode: 'device' | 'oauth';
  url: URL;
  userCode: string;
}
interface Result extends TaskResult {
  cause?: keyof typeof causes;
}

// 指引和路由查询只用本地白名单，绝不把上游报错传给 FAQ。
const causes = {
  proxy: {
    label: '代理连接异常',
    keyword: 'ETIMEDOUT',
    category: '网络与代理',
    match:
      /代理(?:连接|请求)?超时|代理拒绝连接|没有空闲代理|\b(?:ETIMEDOUT|ECONNREFUSED|proxy_unreachable)\b/i,
  },
  credential: {
    label: '凭据已失效',
    keyword: 'invalid_grant',
    category: '凭据与导入',
    match: /凭据(?:已)?失效|\b(?:invalid_grant|token_expired|credentials_invalid)\b/i,
  },
};

// 当前布局可能关闭 KeepAlive。仅在同一个登录会话内复用未结束的工作，
// 不将凭据写入持久化的 store、路由或浏览器存储。退出时用户对象失效。
function createDraft() {
  return {
    form: reactive({
      name: '',
      prefix: '',
      proxy: '',
      pool: '',
      activate: true,
      concurrency: undefined as number | undefined,
    }),
    mode: ref<Mode>('paste'),
    expanded: ref(false),
    poolEdited: ref(false),
    concurrencyEdited: ref(false),
    raw: ref(''),
    reading: ref(false),
    notice: ref(''),
    running: ref(false),
    failures: shallowRef<Entry[]>([]),
    results: shallowRef<Result[]>([]),
    authResult: shallowRef<Result>(),
    flow: shallowRef<Flow>(),
    code: ref(''),
    starting: ref(false),
    checking: ref(false),
    expired: ref(false),
  };
}
const drafts = new WeakMap<object, ReturnType<typeof createDraft>>();
</script>

<script setup lang="ts">
import type { ParseFilter, ParseRow } from '#/components/starpivot/types';

import { computed, nextTick, onActivated, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import {
  Check,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  InspectionPanel,
  Link2,
  LockKeyhole,
  RotateCw,
  Settings,
} from '@vben/icons';
import { useUserStore } from '@vben/stores';

import {
  ElButton,
  ElCheckbox,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElOption,
  ElSelect,
  ElStep,
  ElSteps,
} from 'element-plus';

import { formatStatusMessage, uploaderApi } from '#/api/uploader';
import SpChoices from '#/components/starpivot/SpChoices.vue';
import SpConfirm from '#/components/starpivot/SpConfirm.vue';
import SpCopy from '#/components/starpivot/SpCopy.vue';
import SpNotice from '#/components/starpivot/SpNotice.vue';
import SpPageHead from '#/components/starpivot/SpPageHead.vue';
import SpPanel from '#/components/starpivot/SpPanel.vue';
import SpParsePreview from '#/components/starpivot/SpParsePreview.vue';
import SpPaste from '#/components/starpivot/SpPaste.vue';
import SpState from '#/components/starpivot/SpState.vue';
import SpTaskResults from '#/components/starpivot/SpTaskResults.vue';
import { usePageRefresh } from '#/components/starpivot/usePageRefresh';
import { usePoolBadge } from '#/components/starpivot/usePoolBadge';
import { TROUBLESHOOTING_GUIDES } from '#/views/faq/data';

defineOptions({ name: 'UploaderWorkbench' });

const router = useRouter();
const user = useUserStore();
const badge = usePoolBadge();
const modes = [
  {
    key: 'paste',
    label: '粘贴凭据',
    description: '已有一条或多条 Refresh Token',
    icon: InspectionPanel,
  },
  {
    key: 'oauth',
    label: 'OAuth 网页授权',
    description: '在浏览器登录并复制回调链接',
    icon: Link2,
  },
  {
    key: 'device',
    label: '设备码授权',
    description: '在另一台设备上登录并确认',
    icon: LockKeyhole,
  },
] as const;
const owner = user.userInfo;
const draft = (owner && drafts.get(owner)) || createDraft();
if (owner) drafts.set(owner, draft);
const {
  form,
  mode,
  expanded,
  poolEdited,
  concurrencyEdited,
  raw,
  reading,
  notice,
  running,
  failures,
  results,
  authResult,
  flow,
  code,
  starting,
  checking,
  expired,
} = draft;
function currentSession() {
  return owner && user.userInfo === owner && drafts.get(owner) === draft;
}
const paste = computed(() => mode.value === 'paste');
const oauth = computed(() => mode.value === 'oauth');
const dock = ref<HTMLElement>();
const pools = ref<{ id: string; label: string }[]>([]);
const optionsFailed = ref(false);
let active = false;

function field(value: unknown) {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function safe(value: unknown, secrets: string[] = []) {
  let text = field(value);
  for (const secret of secrets) {
    if (secret) text = text.replaceAll(secret, '[已隐藏]');
  }
  return formatStatusMessage(text)
    .replace(
      /(?:https?|socks[45]h?):\/\/\S+|\b(?:code|state|proxy|user_code|refreshToken|setup_token)\s*[:=]\s*\S+/gi,
      '[已隐藏]',
    )
    .replaceAll(/[\r\n]+/g, ' ');
}

async function loadOptions(signal: AbortSignal) {
  try {
    const data = await uploaderApi.getOptions();
    if (signal.aborted || !currentSession() || !data) throw new Error('选项不可用');
    pools.value = (Array.isArray(data.proxies) ? data.proxies : []).flatMap((item: any) => {
      const id = field(
        typeof item === 'string'
          ? item
          : (item?.id ?? item?.proxy_pool_id ?? item?.code ?? item?.value),
      );
      const name = safe(item?.name ?? item?.label);
      const label = safe(id);
      return id
        ? [
            {
              id,
              label: name && name !== label ? `${name} (${label})` : label,
            },
          ]
        : [];
    });
    if (!poolEdited.value) form.pool = field(data.defaults?.proxy_pool_id);
    if (!concurrencyEdited.value) {
      const concurrency = Number(data.defaults?.concurrency);
      form.concurrency =
        Number.isSafeInteger(concurrency) && concurrency > 0 ? concurrency : undefined;
    }
    optionsFailed.value = false;
  } catch {
    if (!signal.aborted && currentSession()) optionsFailed.value = true;
    throw new Error('获取选项失败');
  }
}

const editing = ref(false);
const editor = ref<HTMLElement>();
const filter = ref<ParseFilter>('all');
const single = computed(() => paste.value && parsed.value.valid.length === 1);

function basePayload() {
  return {
    provider: 'antigravity',
    name: (paste.value && !single.value ? form.prefix : form.name).trim(),
    concurrency: form.concurrency ?? undefined,
    proxy: form.proxy.trim(),
    proxy_pool_id: field(form.pool),
    activate: form.activate,
  };
}

function jsonEntry(item: unknown, line: number): Entry {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { line, name: '', token: '', error: '需要 JSON 对象' };
  }
  const obj = item as Record<string, unknown>;
  const token = obj.refresh_token ?? obj.refreshToken ?? obj.token ?? obj.setup_token;
  return {
    line,
    name: field(obj.name ?? obj.email ?? obj.account),
    token: typeof token === 'string' ? token.trim() : '',
    proxy: field(obj.proxy ?? obj.proxy_url) || undefined,
  };
}

function parseEntries(text: string): Entry[] {
  if (text.trimStart().startsWith('[')) {
    try {
      return JSON.parse(text).map((item: unknown, index: number) => jsonEntry(item, index + 1));
    } catch {
      return [{ line: 1, name: '', token: '', error: 'JSON 数组格式错误' }];
    }
  }
  const entries: Entry[] = [];
  for (const [index, value] of text.split(/\r?\n/).entries()) {
    const s = value.trim();
    if (!s) continue;
    const line = index + 1;
    if (s.startsWith('{') || s.startsWith('[')) {
      try {
        entries.push(jsonEntry(JSON.parse(s), line));
      } catch {
        entries.push({ line, name: '', token: '', error: 'JSON 格式错误' });
      }
      continue;
    }
    const pair = s.match(/^(.*?)(?:\||----)(.*)$/);
    const email = !pair && s.includes('@');
    entries.push({
      line,
      name: pair ? field(pair[1]) : email ? s : '',
      token: pair ? field(pair[2]) : email ? '' : s,
    });
  }
  return entries;
}

const parsed = computed(() => {
  const valid: Entry[] = [];
  const counts = { all: 0, valid: 0, invalid: 0, duplicate: 0 };
  const seen = new Map<string, number>();
  const rows = parseEntries(raw.value).map<ParseRow>(({ line, name, token, proxy, error }) => {
    const first = seen.get(token);
    const invalid =
      error || (!token ? '缺少 Refresh Token' : /[\s|@•]|:\/\//.test(token) ? '凭据格式错误' : '');
    const status = invalid ? 'invalid' : first ? 'duplicate' : 'valid';
    if (status === 'valid') {
      seen.set(token, line);
      valid.push({ line, name, token, proxy });
    }
    counts.all++;
    counts[status]++;
    return {
      line,
      identity: safe(name, [token, proxy || '']) || '自动命名',
      masked: token
        ? token.length > 12
          ? `${token.slice(0, 5)}••••••${token.slice(-4)}`
          : '••••••'
        : '—',
      status,
      reason: invalid || (first ? `与第 ${first} 行相同` : ''),
    };
  });
  return {
    valid,
    rows,
    counts,
    problem: rows.find((row) => row.status !== 'valid'),
  };
});

// 非编辑态只给粘贴组件传脱敏副本，提交与去重始终使用原始数据。
const displayText = computed(() => {
  if (editing.value || !raw.value.trim()) return raw.value;
  const lines: string[] = [];
  for (const row of parsed.value.rows) lines[row.line - 1] = `${row.identity} | ${row.masked}`;
  return lines.join('\n') || '[]';
});
function focusEditor(event: FocusEvent) {
  editing.value = event.target instanceof HTMLTextAreaElement;
}
function blurEditor() {
  editing.value = false;
  void nextTick(() => editor.value?.querySelector('textarea')?.scrollTo(0, 0));
}
function updateInput(text: string) {
  raw.value = text.replaceAll('\r\n', '\n');
  filter.value = 'all';
  notice.value = '';
}

function asLines(text: string) {
  if (!text.trimStart().startsWith('[')) return text;
  try {
    return JSON.parse(text)
      .map((item: unknown) =>
        JSON.stringify(item && typeof item === 'object' && !Array.isArray(item) ? item : {}),
      )
      .join('\n');
  } catch {
    throw new Error('JSON 数组格式错误');
  }
}

async function locate(line: number) {
  const input = editor.value?.querySelector('textarea');
  if (!input) return;
  if (
    raw.value.trimStart().startsWith('[') &&
    parsed.value.rows[0]?.reason !== 'JSON 数组格式错误'
  ) {
    raw.value = asLines(raw.value);
  }
  input.focus();
  await nextTick();
  const lines = raw.value.split('\n');
  const offset = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
  input.setSelectionRange(offset, offset + (lines[line - 1]?.length ?? 0));
  input.scrollTop = (line - 1) * Number.parseFloat(getComputedStyle(input).lineHeight);
}

// SpPaste 只发出首个文件。在原生事件的捕获阶段读完整列表，保留组件的拖放反馈和清空逻辑。
function enableMultiple(event: MouseEvent) {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.type === 'file') target.multiple = true;
}
function pickFiles(event: Event) {
  if (event.target instanceof HTMLInputElement) void appendFiles(event.target.files);
}
async function appendFiles(list?: FileList | null) {
  if (!list?.length || reading.value || running.value) return;
  const files = [...list];
  if (files.some((file) => !/\.(?:jsonl?|txt)$/i.test(file.name))) {
    notice.value = '请选择 .json、.jsonl 或 .txt 文件';
    return;
  }
  reading.value = true;
  try {
    const chunks = await Promise.all(files.map((file) => file.text()));
    if (!currentSession()) return;
    updateInput([raw.value, ...chunks].map(asLines).filter(Boolean).join('\n'));
  } catch {
    if (currentSession()) notice.value = '文件或 JSON 数组读取失败，未追加内容，请检查后重试';
  } finally {
    if (currentSession()) reading.value = false;
  }
}

const keys = Object.keys(causes) as (keyof typeof causes)[];
const help = ref<keyof typeof causes>();
const guide = computed(() => {
  const item = help.value && causes[help.value];
  return (
    item &&
    TROUBLESHOOTING_GUIDES.find(
      (g) => g.category === item.category && g.keywords.includes(item.keyword),
    )
  );
});
function openFaq() {
  const q = help.value && causes[help.value].keyword;
  help.value = undefined;
  void router.push({ name: 'UploaderFaq', query: q ? { q } : {} });
}
const resultFilter = ref('all');
const taskRows = computed(() =>
  paste.value ? results.value : authResult.value ? [authResult.value] : [],
);
const successCount = computed(() => taskRows.value.filter((row) => row.status === 'succeeded').length);
const resultFilters = computed(() =>
  [
    { key: 'all', label: '全部', count: results.value.length },
    ...keys.map((key) => ({
      key,
      label: causes[key].label,
      count: results.value.filter((row) => row.cause === key).length,
    })),
    {
      key: 'other',
      label: '其他失败',
      count: results.value.filter((row) => !row.cause && row.status === 'failed').length,
    },
    { key: 'succeeded', label: '成功', count: successCount.value },
  ].filter((item) => item.count),
);
const shown = computed(() =>
  taskRows.value.filter(
    (row) =>
      !paste.value ||
      resultFilter.value === 'all' ||
      resultFilter.value === (row.cause ?? (row.status === 'failed' ? 'other' : row.status)),
  ),
);

function success(
  account: Record<string, unknown> | undefined,
  fallback: string,
  secrets: string[],
  line?: number,
): Result {
  const id = safe(account?.id, secrets);
  const name = safe(account?.name || account?.email || fallback, secrets) || '自动命名';
  return {
    id: String(line ?? 0),
    name: line ? `第 ${line} 行 · ${name}` : name,
    status: 'succeeded',
    message: id ? `已入库 · ${id}` : '已入库',
  };
}

function errorText(error: unknown) {
  return field(error instanceof Error ? error.message : error);
}

async function submit() {
  if (running.value || reading.value || !parsed.value.valid.length || results.value.length) return;
  const base = basePayload();
  const sent = Object.freeze(parsed.value.valid.map((item) => Object.freeze({ ...item })));
  const method = 'refresh_token';
  const first = sent[0]!;
  running.value = true;
  expanded.value = false;
  notice.value = '';
  try {
    let response: Record<string, any>[];
    if (sent.length === 1) {
      try {
        const account = await uploaderApi.onboardDirect({
          ...base,
          method,
          name: base.name || first.name,
          token: first.token,
          proxy: first.proxy || base.proxy,
        });
        response = [{ index: 1, ok: true, account }];
      } catch (error) {
        response = [{ index: 1, ok: false, error: errorText(error) }];
      }
    } else {
      const summary = await uploaderApi.onboardBatch({
        provider: base.provider,
        method,
        base,
        items: sent.map(({ name, token, proxy }) => ({ name, token, proxy })),
      });
      response = summary.results;
    }
    if (!currentSession()) return;
    // 不假定服务端返回顺序。索引不完整时保留草稿，避免把未知结果当作可重试项。
    if (
      !Array.isArray(response) ||
      response.length !== sent.length ||
      new Set(response.map((item) => item.index)).size !== sent.length ||
      response.some(
        (item) =>
          !Number.isInteger(item.index) || !sent[item.index - 1] || typeof item.ok !== 'boolean',
      )
    ) {
      throw new Error('返回结果不完整');
    }
    const failed: Entry[] = [];
    const rows: Result[] = [];
    for (const result of [...response].sort((a, b) => a.index - b.index)) {
      const source = sent[result.index - 1]!;
      const name =
        sent.length === 1
          ? base.name || source.name
          : source.name || (base.name ? `${base.name}-${result.index}` : '');
      const secrets = [source.token, source.proxy || '', base.proxy];
      if (result.ok) {
        rows.push(success(result.account, name || result.name, secrets, source.line));
      } else {
        failed.push({ ...source, name });
        const message = safe(result.error, secrets) || '导入失败，请核对凭据和账号池';
        const cause = keys.find((key) => causes[key].match.test(message));
        rows.push({
          id: String(source.line),
          status: 'failed',
          cause,
          message,
          name: `第 ${source.line} 行 · ${safe(name || result.name, secrets) || '自动命名'}`,
        });
      }
    }
    failures.value = failed;
    results.value = rows.sort(
      (a, b) => Number(a.status === 'succeeded') - Number(b.status === 'succeeded'),
    );
    updateInput('');
    form.name = '';
    if (!failed.length) form.proxy = '';
    if (rows.length > failed.length) void badge.invalidate();
  } catch {
    if (currentSession())
      notice.value = '无法确认本次导入结果。已保留输入，请先核对账号池再决定是否重试。';
  } finally {
    if (currentSession()) running.value = false;
  }
}

function resetResults(refill: boolean) {
  if (paste.value) {
    const lines: string[] = [];
    if (refill) {
      for (const { line, name, proxy, token } of failures.value) {
        lines[line - 1] = JSON.stringify({ name, token, proxy });
      }
    } else {
      form.proxy = '';
    }
    updateInput(lines.join('\n'));
    results.value = [];
    failures.value = [];
    resultFilter.value = 'all';
    if (lines.length) notice.value = '已回填失败项，请核对备注、凭据和代理后再提交。';
  } else {
    authResult.value = undefined;
  }
}

const reviewUrl = ref(false);
const step = computed(() =>
  authResult.value
    ? 3
    : expired.value
      ? 1
      : !flow.value
        ? 0
        : oauth.value && code.value.trim()
          ? 2
          : 1,
);
const verifyLabel = computed(() => {
  const url = flow.value?.url;
  return url ? url.origin + url.pathname + (url.search ? '?…' : '') : '';
});
let pollTimer: ReturnType<typeof setInterval> | undefined;

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = undefined;
}
function resume() {
  active = true;
  if (flow.value?.mode === 'device' && !pollTimer) {
    pollTimer = setInterval(() => void checkFlow(), 5000);
  }
}
function resetFlow() {
  stopPolling();
  confirmOpen.value = false;
  flow.value = undefined;
  checking.value = false;
  expired.value = false;
  code.value = '';
  reviewUrl.value = false;
}
function cancelRemote(kind: Flow['mode'], id: string) {
  const request = kind === 'oauth' ? uploaderApi.oauthCancel(id) : uploaderApi.deviceCancel(id);
  void request.catch(() => {
    if (currentSession() && active) ElMessage.warning('本地授权已退出，服务端取消未确认');
  });
}

function trustedUrl(value: unknown, kind: Flow['mode']) {
  try {
    const url = new URL(field(value));
    if (url.username || url.password) return;
    if (url.origin === 'https://accounts.google.com' && url.protocol === 'https:') return url;
    if (
      kind === 'device' &&
      url.protocol === 'https:' &&
      url.origin === 'https://www.google.com' &&
      url.pathname === '/device'
    )
      return url;
  } catch {
    // 无效地址不提供跳转和复制。
  }
}

async function begin() {
  const kind = mode.value;
  if (kind === 'paste' || starting.value || flow.value) return;
  starting.value = true;
  notice.value = '';
  expanded.value = false;
  try {
    const data =
      kind === 'oauth'
        ? await uploaderApi.oauthBegin(basePayload())
        : await uploaderApi.deviceBegin(basePayload());
    if (!currentSession()) return;
    const id = field(data?.flow_id || data?.id);
    const url = trustedUrl(
      kind === 'oauth'
        ? data?.authorize_url || data?.auth_url || data?.url
        : data?.verification_uri_complete || data?.verification_uri,
      kind,
    );
    const userCode = field(data?.user_code);
    if (!url || !id || (kind === 'device' && !userCode)) {
      if (id) cancelRemote(kind, id);
      notice.value = '授权信息不完整或链接来源不受信任，请重新获取。';
      return;
    }
    expired.value = false;
    flow.value = { mode: kind, id, url, userCode };
  } catch {
    if (currentSession()) notice.value = '暂时无法发起授权，请检查连接后重试。';
  } finally {
    if (currentSession()) starting.value = false;
  }
}

async function checkFlow() {
  const current = flow.value;
  if (!active || !current || checking.value || (current.mode === 'oauth' && !code.value.trim()))
    return;
  checking.value = true;
  notice.value = '';
  const base = basePayload();
  try {
    const data =
      current.mode === 'oauth'
        ? await uploaderApi.oauthComplete(current.id, {
            ...base,
            code: code.value.trim(),
          })
        : await uploaderApi.devicePoll(current.id, base);
    if (!currentSession() || flow.value !== current) return;
    if (current.mode === 'device' && !data?.account && data?.status !== 'completed') {
      if (['expired', 'expired_token'].includes(data?.status) || data?.error === 'expired_token') {
        resetFlow();
        expired.value = true;
      } else if (
        ['access_denied', 'canceled', 'cancelled', 'denied', 'failed'].includes(data?.status)
      ) {
        resetFlow();
        notice.value = '设备授权已终止，请重新获取设备码。';
      }
      return;
    }
    authResult.value = success(current.mode === 'oauth' ? data : data.account, base.name, [
      code.value,
      current.userCode,
      current.id,
      base.proxy,
    ]);
    resetFlow();
    form.proxy = '';
    form.name = '';
    expanded.value = false;
    void badge.invalidate();
  } catch (error) {
    if (!currentSession() || flow.value !== current) return;
    if (current.mode === 'device' && /\bexpired_token\b|设备码已过期/i.test(errorText(error))) {
      resetFlow();
      expired.value = true;
    } else {
      notice.value =
        current.mode === 'device'
          ? '本次检查失败，将继续自动检查。'
          : '提交授权失败，请核对回调或重新授权。';
    }
  } finally {
    if (flow.value === current) checking.value = false;
  }
}

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    ElMessage.success('已复制到剪贴板');
  } catch {
    ElMessage.warning('复制失败，请检查剪贴板权限');
  }
}

const confirmOpen = ref(false);
const confirmation = shallowRef({
  title: '',
  description: '',
  action: () => {},
});
function ask(title: string, description: string, action: () => void) {
  confirmation.value = { title, description, action };
  confirmOpen.value = true;
}
function changeMode(key: string) {
  const target = modes.find((item) => item.key === key)?.key;
  if (!target || running.value || starting.value || reading.value) return;
  const current = flow.value;
  const change = () => {
    resetFlow();
    authResult.value = undefined;
    mode.value = target;
    expanded.value = false;
    notice.value = '';
  };
  if (!current) return change();
  ask('取消当前授权', '将停止当前授权并清除本次授权信息，继续操作需要重新发起。', () => {
    if (current !== flow.value) return;
    change();
    cancelRemote(current.mode, current.id);
  });
}

async function toggleSettings() {
  expanded.value = !expanded.value;
  await nextTick();
  if (expanded.value) dock.value?.scrollIntoView({ block: 'nearest' });
}

function pause() {
  active = false;
  stopPolling();
  confirmOpen.value = false;
  help.value = undefined;
  editing.value = false;
}
function purge() {
  if (owner) drafts.delete(owner);
  confirmation.value = { title: '', description: '', action: () => {} };
  resultFilter.value = 'all';
  expanded.value = false;
  resetFlow();
  updateInput('');
  Object.assign(form, {
    name: '',
    prefix: '',
    proxy: '',
    pool: '',
    activate: true,
    concurrency: undefined,
  });
  poolEdited.value = concurrencyEdited.value = false;
  running.value = reading.value = starting.value = false;
  failures.value = [];
  results.value = [];
  authResult.value = undefined;
  pools.value = [];
  mode.value = 'paste';
  confirmOpen.value = false;
  help.value = undefined;
}

const { loading, refresh, updatedAt } = usePageRefresh(loadOptions, pause);
onMounted(resume);
onActivated(resume);
// 请求跨路由完成时，只有当前挂载且活跃的实例能启动或续接轮询。
watch(flow, () => {
  stopPolling();
  if (active) resume();
});
watch(() => user.userInfo, purge, { flush: 'sync' });
</script>

<template>
  <Page>
    <div class="sp-workbench-page delivery">
      <SpPageHead
        title="交付"
        description="粘贴凭据或完成授权，将 Antigravity 账号导入账号池。"
        :updated-at="updatedAt"
        :loading="loading"
        :stale="optionsFailed"
      >
        <template #actions>
          <ElButton link type="primary" @click="openFaq">
            <CircleHelp :size="14" />
            常见问题
          </ElButton>
        </template>
      </SpPageHead>
      <SpNotice
        v-if="optionsFailed"
        tone="warn"
        title="未能更新代理选项，请核对当前设置。"
        retryable
        @retry="refresh().catch(() => {})"
      />
      <div class="work">
        <SpPanel title="导入方式">
          <SpChoices
            :model-value="mode"
            :items="modes"
            :disabled="running || reading || starting"
            aria-label="导入方式"
            @change="changeMode"
          >
            <template #description="{ item }">
              <component
                :is="modes.find((m) => m.key === item.key)?.icon"
                :size="17"
                class="method-icon"
              />
              <Check v-if="item.key === mode" :size="15" class="selected" />
              {{ item.description }}
            </template>
          </SpChoices>
        </SpPanel>
        <div
          class="area sp-stack-v"
          :class="{
            expanded,
            'has-paste': paste && !running && !results.length,
          }"
        >
          <SpNotice
            v-if="notice"
            :tone="notice.startsWith('已回填') ? 'accent' : 'warn'"
            :title="notice"
            closable
            @close="notice = ''"
          />
          <template v-if="paste && !running && !results.length">
            <div ref="editor" class="entry" :class="{ blank: !parsed.counts.all }">
              <SpPaste
                :model-value="displayText"
                :count="parsed.counts.all"
                :disabled="reading"
                accept=".json,.jsonl,.txt"
                @update:model-value="updateInput"
                @focusin="focusEditor"
                @focusout="blurEditor"
                @click.capture="enableMultiple"
                @change.capture="pickFiles"
                @drop.capture="appendFiles($event.dataTransfer?.files)"
                @clear-request="
                  ask('清空输入', `将移除当前 ${parsed.counts.all} 行凭据，清空后无法恢复。`, () =>
                    updateInput(''),
                  )
                "
              >
                <template #help>
                  {{ reading ? '正在读取文件…' : '拖入 .json、.jsonl、.txt 文件，可多选' }}
                </template>
              </SpPaste>
              <SpPanel title="支持格式">
                <div class="formats">
                  <span class="sp-text-muted">文本 · 每行一条</span>
                  <span>
                    名称
                    <code>|</code>
                    Token
                  </span>
                  <span>
                    名称
                    <code>----</code>
                    Token
                  </span>
                  <span>纯 Token</span>
                  <hr />
                  <span>JSON 数组</span>
                  <span>NDJSON · 每行一个对象</span>
                </div>
              </SpPanel>
            </div>
            <SpParsePreview
              v-model="filter"
              :rows="parsed.rows"
              :counts="parsed.counts"
              @select-line="locate"
            >
              <template #footer>
                <span>
                  {{
                    parsed.counts.valid
                      ? `仅导入 ${parsed.counts.valid} 条有效凭据`
                      : '暂无有效凭据，请检查格式'
                  }}{{ parsed.problem ? '，自动跳过重复和无效行' : '' }}。
                </span>
                <ElButton
                  v-if="parsed.problem"
                  link
                  type="primary"
                  @click="locate(parsed.problem.line)"
                >
                  定位首个问题行
                </ElButton>
              </template>
            </SpParsePreview>
            <label v-if="single" class="single">
              备注名（选填）
              <ElInput
                v-model="form.name"
                clearable
                :placeholder="parsed.rows.find((row) => row.status === 'valid')?.identity"
              />
            </label>
          </template>
          <SpPanel v-else-if="!paste" :title="oauth ? 'OAuth 网页授权' : '设备码授权'">
            <template #tools>
              <ElButton v-if="authResult" link type="primary" @click="resetResults(false)">
                继续授权
              </ElButton>
              <ElButton v-else link :disabled="starting" @click="changeMode('paste')">
                {{ oauth ? '取消当前授权' : flow ? '取消等待' : '返回' }}
              </ElButton>
            </template>
            <div class="auth">
              <ElSteps
                :active="step"
                finish-status="success"
                :process-status="expired ? 'error' : 'process'"
              >
                <ElStep
                  :title="oauth ? '生成授权链接' : '获取设备码'"
                  :description="step ? (oauth ? '已生成' : '已获取') : '准备开始'"
                />
                <ElStep
                  :title="oauth ? '在浏览器登录' : '在验证页输入设备码'"
                  :description="
                    expired
                      ? '设备码已过期'
                      : step > 1
                        ? oauth
                          ? '已登录'
                          : '已验证'
                        : !step
                          ? '待操作'
                          : oauth
                            ? '等待登录'
                            : '等待验证'
                  "
                />
                <ElStep
                  :title="oauth ? '提交回调' : '完成授权'"
                  :description="
                    authResult ? '已入库' : oauth ? '回调链接或授权码' : '自动写入账号池'
                  "
                />
              </ElSteps>
              <div v-if="!authResult" class="step-body sp-stack-v">
                <SpNotice
                  v-if="expired"
                  tone="bad"
                  title="设备码已过期。自动检查已停止，请获取新设备码并重新验证。"
                >
                  <template #actions>
                    <ElButton type="primary" :loading="starting" @click="begin">
                      重新获取设备码
                    </ElButton>
                  </template>
                </SpNotice>
                <template v-else-if="!flow">
                  <b v-if="oauth">为当前账号生成专属授权链接</b>
                  <p class="sp-text-muted">
                    {{
                      oauth
                        ? '每次授权仅用于一个账号。登录后，复制浏览器地址栏中的完整回调链接并返回这里。'
                        : '获取一次性设备码后，在另一台设备的浏览器中打开验证页。'
                    }}
                  </p>
                  <div>
                    <ElButton type="primary" :loading="starting" @click="begin">
                      {{ oauth ? '生成授权链接' : '获取设备码' }}
                    </ElButton>
                  </div>
                </template>
                <template v-else-if="oauth">
                  <div v-if="step === 2 && !reviewUrl" class="line">
                    已填写回调信息
                    <ElButton link type="primary" @click="reviewUrl = true">回看授权链接</ElButton>
                  </div>
                  <template v-else>
                    <span>授权链接</span>
                    <div class="line">
                      <SpCopy :display="verifyLabel" @copy="copy(flow.url.href)" />
                      <a :href="flow.url.href" target="_blank" rel="noopener noreferrer">
                        打开
                        <ExternalLink :size="14" />
                      </a>
                    </div>
                    <p class="sp-text-muted">
                      请在浏览器中登录，确认授权后复制地址栏中的完整链接。
                    </p>
                  </template>
                  <label>
                    回调链接或授权码
                    <ElInput
                      v-model="code"
                      type="password"
                      :disabled="checking"
                      autocomplete="off"
                      placeholder="粘贴完整回调链接，或单独粘贴授权码"
                      @input="reviewUrl = false"
                      @keyup.enter="checkFlow"
                    />
                  </label>
                  <div>
                    <ElButton
                      type="primary"
                      :loading="checking"
                      :disabled="!code.trim()"
                      @click="checkFlow"
                    >
                      提交授权
                    </ElButton>
                  </div>
                </template>
                <template v-else>
                  <div class="device">
                    <div>
                      设备码
                      <SpCopy large :display="flow.userCode" @copy="copy(flow.userCode)" />
                    </div>
                    <div>
                      在验证页输入左侧设备码
                      <br />
                      <a :href="flow.url.href" target="_blank" rel="noopener noreferrer">
                        {{ verifyLabel }}
                        <ExternalLink :size="14" />
                      </a>
                    </div>
                  </div>
                  <hr />
                  <div class="line">
                    <span>等待验证 每 5 秒检查一次</span>
                    <ElButton :loading="checking" @click="checkFlow">
                      <RotateCw v-if="!checking" :size="14" />
                      立即检查一次
                    </ElButton>
                  </div>
                </template>
              </div>
            </div>
          </SpPanel>

          <div v-if="running || taskRows.length" class="task">
            <SpTaskResults :items="shown" :pending="running">
              <template #actions>
                <template v-if="!running">
                  <span v-if="!paste || resultFilter === 'all' || resultFilter === 'succeeded'" class="sp-results__stat is-ok">
                    成功
                    <b>{{ successCount }}</b>
                  </span>
                  <ElButton
                    v-if="paste && failures.length"
                    size="small"
                    type="primary"
                    @click="resetResults(true)"
                  >
                    重试失败项
                  </ElButton>
                  <ElButton size="small" @click="router.push({ name: 'UploaderAccounts' })">
                    去账号池查看
                  </ElButton>
                </template>
              </template>
              <template #rowActions="{ item }">
                <ElButton
                  v-if="(item as Result).cause"
                  link
                  type="primary"
                  @click="help = (item as Result).cause"
                >
                  查看解决办法
                </ElButton>
                <span v-else aria-hidden="true"></span>
              </template>
            </SpTaskResults>
            <div v-if="paste && failures.length" class="filters">
              <div class="sp-seg sp-seg--sm" aria-label="按结果筛选">
                <button
                  v-for="tab in resultFilters"
                  :key="tab.key"
                  type="button"
                  :aria-pressed="resultFilter === tab.key"
                  @click="resultFilter = tab.key"
                >
                  {{ tab.label }} {{ tab.count }}
                </button>
              </div>
            </div>
            <SpState v-if="running" mode="loading" compact />
            <div class="sp-panel__foot">
              <span>
                {{
                  running
                    ? '正在导入，请保持页面打开。'
                    : paste && failures.length
                      ? '失败项排在前面。重试时只回填失败项，确认后再提交。'
                      : '本次导入已完成。'
                }}
              </span>
              <div v-if="!running" class="line">
                <ElButton
                  v-if="paste"
                  link
                  type="primary"
                  @click="
                    failures.length
                      ? ask(
                          '继续导入',
                          `将丢弃 ${failures.length} 条待重试记录，开始新的导入。`,
                          () => resetResults(false),
                        )
                      : resetResults(false)
                  "
                >
                  继续导入
                </ElButton>
                <ElButton
                  link
                  @click="
                    ask(
                      '清空结果',
                      `将清空本次 ${taskRows.length} 条结果，已入库账号不受影响。${paste && failures.length ? '失败项将保留在输入框中。' : ''}`,
                      () => resetResults(true),
                    )
                  "
                >
                  清空
                </ElButton>
              </div>
            </div>
          </div>

          <section v-else ref="dock" class="sp-panel" :class="{ 'sp-settings-dock': paste }">
            <div class="sp-panel__foot">
              <div class="line summary">
                <Settings :size="15" />
                <span>
                  代理：{{
                    form.proxy.trim() ? '独立代理' : form.pool ? '指定代理池' : '默认代理池'
                  }}
                  · 并发：{{ form.concurrency ?? '默认' }} ·
                  {{ form.activate ? '导入后自动启用' : '导入后不自动启用' }}
                </span>
                <ElButton
                  link
                  type="primary"
                  aria-controls="delivery-settings"
                  :aria-expanded="expanded"
                  @click="toggleSettings"
                >
                  {{ expanded ? '收起' : '修改' }}
                  <ChevronDown :size="14" />
                </ElButton>
              </div>
              <ElButton
                v-if="paste"
                type="primary"
                :disabled="reading || !parsed.counts.valid"
                @click="submit"
              >
                导入 {{ parsed.counts.valid }} 条
              </ElButton>
            </div>
            <div
              v-if="expanded"
              id="delivery-settings"
              class="sp-panel__body sp-settings-dock__body"
            >
              <ElForm
                label-position="top"
                class="settings"
                :disabled="checking || starting"
                @submit.prevent
              >
                <ElFormItem v-if="!single" :label="paste ? '备注名前缀' : '备注名'">
                  <ElInput
                    v-if="paste"
                    v-model="form.prefix"
                    placeholder="仅用于未命名行，自动加序号"
                  />
                  <ElInput v-else v-model="form.name" placeholder="留空自动命名" />
                </ElFormItem>
                <ElFormItem label="账号并发数（至少 1，留空用默认值）">
                  <ElInputNumber
                    v-model="form.concurrency"
                    :min="1"
                    placeholder="默认"
                    @update:model-value="concurrencyEdited = true"
                  />
                </ElFormItem>
                <ElFormItem label="代理池 ID">
                  <ElSelect
                    v-model="form.pool"
                    allow-create
                    filterable
                    default-first-option
                    clearable
                    value-on-clear=""
                    placeholder="选择代理池或输入自定义 ID"
                    @update:model-value="poolEdited = true"
                  >
                    <ElOption
                      v-for="pool in pools"
                      :key="pool.id"
                      :value="pool.id"
                      :label="pool.label"
                    />
                  </ElSelect>
                </ElFormItem>
                <ElFormItem label="独立代理地址（优先使用每行指定的代理）">
                  <ElInput
                    v-model="form.proxy"
                    type="password"
                    autocomplete="off"
                    placeholder="可选，输入完整代理地址"
                  />
                </ElFormItem>
                <ElCheckbox v-model="form.activate">导入成功后自动启用账号</ElCheckbox>
              </ElForm>
            </div>
          </section>
        </div>
      </div>
      <SpConfirm
        v-model="confirmOpen"
        danger
        @closed="confirmation.action = () => {}"
        :title="confirmation.title"
        :description="confirmation.description"
        @confirm="
          confirmOpen = false;
          confirmation.action();
        "
      />
      <ElDialog
        v-if="guide"
        :model-value="true"
        :title="guide.title"
        width="min(520px, 90vw)"
        append-to-body
        class="sp-dialog"
        @close="help = undefined"
      >
        <p>{{ guide.summary }}</p>
        <ol class="help-list">
          <li v-for="solution in guide.solutions" :key="solution">
            {{ solution.replaceAll('认证异常', '需重新授权') }}
          </li>
        </ol>
        <template #footer>
          <ElButton @click="help = undefined">关闭</ElButton>
          <ElButton type="primary" @click="openFaq">查看常见问题</ElButton>
        </template>
      </ElDialog>
    </div>
  </Page>
</template>

<style scoped>
.delivery {
  color: var(--sp-fg);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
}
.work,
.entry,
.settings,
.device {
  display: grid;
  align-items: start;
  gap: var(--sp-gap);
  grid-template-columns: 280px minmax(0, 1fr);
}
.work :deep(.sp-choice-cards) {
  flex-direction: column;
}
.work :deep(.sp-choice-card) {
  position: relative;
  padding: 12px 12px 12px 41px;
  font-weight: 600;
}
.work :deep(.sp-choice-card small) {
  font-weight: 400;
}
.method-icon,
.selected {
  position: absolute;
  top: 13px;
  left: 12px;
}
.selected {
  right: 12px;
  left: auto;
}
.area {
  container-type: inline-size;
}
.has-paste {
  min-height: calc(100dvh - 178px);
}
.entry {
  grid-template-columns: minmax(0, 1fr) clamp(190px, 23%, 320px);
  align-items: stretch;
}
.entry :deep(.sp-paste__input) {
  height: 158px;
  min-height: 0;
  overflow: hidden;
}
.entry :deep(.el-textarea__inner) {
  min-height: 0 !important;
  line-height: 1.75;
  font-size: 12px;
  white-space: pre;
}
.blank :deep(.sp-paste__input) {
  height: 250px;
}
.formats {
  display: grid;
  gap: 9px;
  font-size: 12px;
  color: var(--sp-fg-2);
}
hr {
  border-color: var(--sp-line);
}
code {
  background: var(--sp-surface-2);
  padding: 0 4px;
}
.delivery :deep(.el-button.is-link) {
  font-size: 12px;
}
.delivery :deep(.el-button > span) {
  gap: 5px;
}
.delivery :deep(.sp-paste__foot-right .el-button:first-of-type) {
  color: var(--sp-accent);
}
.delivery :deep(.sp-parse .el-table .cell) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 22px;
}
.delivery :deep(.sp-parse .el-table__cell) {
  padding-block: 5px;
}
.delivery :deep(.sp-parse .el-scrollbar__wrap) {
  max-height: clamp(100px, calc(100dvh - 575px), 238px) !important;
}
.expanded :deep(.sp-parse .el-scrollbar__wrap) {
  max-height: 90px !important;
}
.expanded :deep(.sp-paste__input) {
  height: 112px;
}
.expanded .formats {
  gap: 5px;
}
.delivery :deep(.sp-choice-card[aria-pressed='true'] svg) {
  color: var(--sp-accent);
}
.delivery :deep(.sp-parse__title::after) {
  content: '仅检查格式和重复项';
  font-size: 12px;
  font-weight: 400;
  color: var(--sp-muted);
  margin-left: 10px;
}
.delivery :deep(.sp-parse .cell > span:first-child:is(.sp-text-ok, .sp-text-warn, .sp-text-bad)) {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: var(--sp-r-ctl);
  background: color-mix(in srgb, currentColor 12%, transparent);
}
.delivery
  :deep(.sp-parse .cell > span:first-child:is(.sp-text-ok, .sp-text-warn, .sp-text-bad)::before) {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  background: currentColor;
  border-radius: 50%;
  margin: 0 4px 2px 0;
}
.delivery :deep(.sp-parse .cell button:focus-visible) {
  outline: var(--sp-focus-outline);
}
.auth :deep(.el-step) {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  min-width: 0;
}
.auth :deep(.el-step__head) {
  width: 24px;
  flex: none;
  position: static;
}
.auth :deep(.el-step__main) {
  position: relative;
  background: var(--sp-surface);
  margin-left: -9px;
  padding-inline: 9px 12px;
}
.auth :deep(.el-step__description) {
  padding-right: 0;
}
.auth :deep(.el-step__line) {
  right: 12px;
  left: 22px;
  height: 1px;
  top: 12px;
  background: var(--sp-line-strong);
}
.single {
  max-width: 460px;
  display: grid;
  gap: 5px;
}
.line,
.auth a {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
}
.summary span {
  word-spacing: 4px;
}
.summary {
  justify-content: flex-start;
  flex-wrap: wrap;
  font-size: 12px;
}
.settings {
  max-width: 960px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
}
.settings :deep(.el-form-item) {
  margin: 0;
}
.settings :deep(.el-form-item__label) {
  font-size: 12px;
  margin-bottom: 4px;
}
.settings :deep(.el-input-number) {
  width: 100%;
}
.auth {
  max-width: 960px;
  padding: 10px 6px 8px;
}
.auth :deep(.el-step__title) {
  font-size: 13px;
  line-height: 24px;
  white-space: nowrap;
}
.auth :deep(.el-step__description) {
  font-size: 12px;
  line-height: 18px;
  color: var(--sp-muted);
}
.auth :deep(.el-step__head.is-process) {
  color: var(--sp-accent);
  border-color: var(--sp-accent);
}
.auth :deep(.is-process .el-step__icon) {
  background: var(--sp-accent);
  color: var(--sp-surface);
}
.auth :deep(.el-step__icon) {
  font-size: 12px;
  border-width: 1px;
}
.auth :deep(.sp-copy) {
  flex: 1;
}
.auth :deep(.el-input) {
  margin-top: 6px;
}
.step-body {
  border-top: 1px dashed var(--sp-line);
  padding-top: 20px;
  margin-top: 22px;
}
.auth a {
  display: inline-flex;
  gap: 5px;
  color: var(--sp-accent);
  overflow-wrap: anywhere;
}
.device {
  grid-template-columns: 260px minmax(0, 1fr);
  align-items: center;
  gap: 20px;
}
.device :deep(.sp-copy) {
  height: 56px;
  margin-top: 6px;
}
.device :deep(.sp-copy__value) {
  font-size: 22px;
  justify-content: center;
}
.task {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--sp-surface);
  border: 1px solid var(--sp-line);
  border-radius: var(--sp-r-panel);
}
.task :deep(.sp-results) {
  display: contents;
}
.task :deep(.sp-results__head),
.task :deep(.sp-results__actions) {
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.task :deep(.sp-results__list) {
  order: 2;
  max-height: clamp(180px, calc(100dvh - 330px), 640px);
}
.task :deep(.sp-result) {
  grid-template-columns: minmax(120px, 460px) auto minmax(100px, 480px) 90px;
  font-size: 12px;
}
.task :deep(.sp-result__time) {
  display: none;
}
.task :deep(.sp-result__msg) {
  white-space: nowrap;
}
.task :deep(.sp-result:has(.sp-tag--bad) .sp-result__msg) {
  color: var(--sp-bad-text);
}
.task :deep(.sp-skel) {
  padding: 20px;
}
.task .sp-panel__foot {
  order: 3;
  flex-wrap: wrap;
}
.filters {
  padding: 8px 14px;
}
.help-list {
  list-style: decimal;
  padding-left: 20px;
  margin-top: 10px;
}
.help-list li + li {
  margin-top: 8px;
}
@container (min-width: 1260px) {
  .entry {
    grid-template-columns: 960px minmax(0, 360px);
  }
}
@container (max-width: 640px) {
  .entry,
  .settings,
  .device {
    grid-template-columns: minmax(0, 1fr);
  }
  .auth :deep(.el-step) {
    flex-direction: column;
    gap: 2px;
  }
  .auth :deep(.el-step__title) {
    white-space: normal;
  }
  .delivery :deep(.sp-parse__title::after) {
    display: none;
  }
  .formats {
    display: flex;
    flex-wrap: wrap;
  }
  .task :deep(.sp-result) {
    grid-template-columns: minmax(80px, 1fr) auto;
  }
  .work .sp-panel__foot {
    flex-wrap: wrap;
  }
}
@media (max-width: 1100px) {
  .work {
    grid-template-columns: minmax(0, 1fr);
  }
  .work :deep(.sp-choice-cards) {
    flex-direction: row;
  }
  .work :deep(.sp-choice-card) {
    flex: 1 1 190px;
  }
  .has-paste {
    min-height: 0;
  }
}
</style>
