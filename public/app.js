const PROVIDER_MODES = {
  codex: [
    { id: 'direct', label: 'Token / JSON 导入' },
    { id: 'batch', label: '批量导入' },
    { id: 'oauth', label: 'OAuth 网页授权' },
    { id: 'device', label: 'Device 设备码' },
  ],
  antigravity: [
    { id: 'direct', label: 'Refresh Token 导入' },
    { id: 'batch', label: '批量导入' },
    { id: 'oauth', label: 'OAuth 网页授权' },
  ],
  claude: [
    { id: 'claude_container_oauth', label: '容器 OAuth 授权 (Bridge)' },
    { id: 'claude_container_rt', label: '容器导入 RT (Bridge)' },
    { id: 'direct', label: 'Direct Token 导入' },
    { id: 'batch', label: '批量导入 (Direct)' },
  ],
};

const DIRECT_METHODS = {
  codex: [
    { value: 'auth_json', label: 'auth_json (完整认证 JSON)' },
    { value: 'refresh_token', label: 'refresh_token' },
    { value: 'mobile_refresh_token', label: 'mobile_refresh_token' },
    { value: 'manual_token', label: 'manual_token' },
  ],
  antigravity: [{ value: 'refresh_token', label: 'refresh_token' }],
  claude: [
    { value: 'setup_token', label: 'setup_token' },
    { value: 'session_key', label: 'session_key' },
    { value: 'refresh_token', label: 'refresh_token' },
  ],
};

const state = {
  view: 'uploader',
  provider: 'codex',
  mode: 'direct',
  status: null,
  options: null,
  oauthFlow: null,
  deviceFlow: null,
  deviceTimer: null,
  claudeContainerFlow: null,
  dashLoaded: false,
  dashAutoTimer: null,
  dashReqSeq: 0,
  accReqSeq: 0,
  accPage: 1,
  accTotal: 0,
  accItems: [],
  vendorReqSeq: 0,
  vendorPage: 1,
  vendorTotal: 0,
  vendorItems: [],
  vendorActor: null,
  vendorRole: null,
  vendorCanManage: false,
  vendorCurrency: 'USD',
  vendorEditing: null,
  vendorSaving: false,
};

const $ = (id) => document.getElementById(id);

async function apiFetch(url, opts = {}) {
  const headers = new Headers(opts.headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  headers.set('X-Account-Uploader-Request', '1');
  const res = await fetch(url, {
    ...opts,
    headers,
  });
  const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `请求失败 (HTTP ${res.status})`);
  }
  return json.data;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n) {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v)) return '0';
  if (Math.abs(v) >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e4) return `${(v / 1e3).toFixed(1)}K`;
  return Math.round(v).toLocaleString();
}

function fmtMoney(amount, currency = 'USD') {
  const v = Number(amount ?? 0);
  const symbol = String(currency).toUpperCase() === 'CNY' || String(currency).toUpperCase() === 'RMB' ? '¥' : '$';
  if (!Number.isFinite(v)) return `${symbol}0.00`;
  return `${symbol}${v.toFixed(v >= 100 ? 2 : 4).replace(/\.?0+$/, (m) => (m.length > 2 ? m.slice(0, 3) : m))}`;
}

function fmtMoneyFixed(amount, currency = 'USD') {
  const v = Number(amount ?? 0);
  const symbol = String(currency).toUpperCase() === 'CNY' || String(currency).toUpperCase() === 'RMB' ? '¥' : '$';
  if (!Number.isFinite(v)) return `${symbol}0.00`;
  return `${symbol}${v.toFixed(2)}`;
}

/* ==================== Navigation ==================== */

function switchView(view) {
  state.view = view;
  document
    .querySelectorAll('#mainNav .nav-pill')
    .forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $('viewUploader').classList.toggle('hidden', view !== 'uploader');
  $('viewDashboard').classList.toggle('hidden', view !== 'dashboard');
  $('viewVendors').classList.toggle('hidden', view !== 'vendors');
  $('viewSupplyHub').classList.toggle('hidden', view !== 'supplyhub');

  if (view === 'dashboard') {
    refreshDashboardAll();
  } else if (view === 'vendors') {
    refreshVendorsList();
  } else if (view === 'supplyhub' && typeof window.onSupplyHubTabOpen === 'function') {
    window.onSupplyHubTabOpen();
  }
}

$('mainNav').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-view]');
  if (!btn) return;
  switchView(btn.dataset.view);
});

/* ==================== Status & Options ==================== */

function renderStatus(status) {
  state.status = status;
  state.vendorCanManage = Boolean(status?.canManageVendors);
  const bar = $('statusBar');
  const text = $('statusText');
  const warn = $('configWarn');

  bar.classList.remove('ok', 'warn', 'err');
  warn.classList.add('hidden');

  if (!status.configured) {
    bar.classList.add('warn');
    text.textContent = '未配置上级账号';
    warn.textContent =
      '请先打开项目根目录下的 .env 文件，填好 UPSTREAM_USERNAME 和 UPSTREAM_PASSWORD 后重启服务。';
    warn.classList.remove('hidden');
    return;
  }

  if (status.connected) {
    bar.classList.add('ok');
    const levelText = status.vendorLevel ? `/${vendorLevelLabel(status.vendorLevel)}` : '';
    text.textContent = `已连接上级 (${status.username} · ${status.role || 'admin'}${levelText})`;
  } else {
    bar.classList.add('err');
    text.textContent = `上级未连接: ${status.error || '未知错误'}`;
    warn.textContent = `连接上级失败：${status.error || '请检查 .env 中的账号密码和网络'}`;
    warn.classList.remove('hidden');
  }
}

async function refreshStatus(verify = false) {
  try {
    const status = await apiFetch(`/api/status${verify ? '?verify=1' : ''}`);
    renderStatus(status);
    if (status.connected) {
      await loadOptions();
      if (state.view === 'dashboard') {
        refreshDashboardAll();
      } else if (state.view === 'vendors') {
        refreshVendorsList();
      }
    }
  } catch (err) {
    renderStatus({ configured: true, connected: false, error: err.message });
  }
}

async function loadOptions() {
  try {
    const opts = await apiFetch('/api/options');
    state.options = opts;
    if (opts.defaults?.groups?.length && !$('accountGroups').value) {
      $('accountGroups').value = opts.defaults.groups.join(',');
    }
    if (opts.defaults?.proxy_pool_id && !$('proxyPoolId').value) {
      $('proxyPoolId').value = opts.defaults.proxy_pool_id;
    }
    populateProviderOptions();
  } catch {
    // Non-fatal; manual entry still works.
  }
}

function populateProviderOptions() {
  const opts = state.options;
  if (!opts) return;

  const groups =
    opts.groups_by_provider?.[state.provider]?.length
      ? opts.groups_by_provider[state.provider]
      : opts.groups || [];
  $('groupSuggestions').innerHTML = groups
    .map((g) => `<option value="${escapeHtml(g)}"></option>`)
    .join('');

  const policySel = $('policyTemplateId');
  const prevPolicy = policySel.value;
  const policies = (opts.policy_templates || []).filter(
    (t) => !t.provider || t.provider === state.provider,
  );
  policySel.innerHTML =
    '<option value="">默认 / 不指定</option>' +
    policies
      .map(
        (t) =>
          `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name || t.id)}${
            t.is_default ? ' (默认)' : ''
          }</option>`,
      )
      .join('');
  policySel.value = prevPolicy;

  const disguiseSel = $('disguiseBundleId');
  const prevDisguise = disguiseSel.value;
  const bundles = (opts.disguise_bundles || []).filter(
    (b) => !b.provider || b.provider === state.provider,
  );
  disguiseSel.innerHTML =
    '<option value="">默认 / 不指定</option>' +
    bundles
      .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name || b.slug || b.id)}</option>`)
      .join('');
  disguiseSel.value = prevDisguise;

  const containerSel = $('containerTemplateId');
  const prevContainer = containerSel.value;
  const containers = opts.container_templates || [];
  containerSel.innerHTML =
    '<option value="">默认 / 不指定</option>' +
    containers
      .map(
        (c) =>
          `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name || c.id)}${
            c.is_default ? ' (默认)' : ''
          }</option>`,
      )
      .join('');
  containerSel.value = prevContainer;
}

/* ==================== Uploader UI ==================== */

function showResult({ type = 'ok', title, summary = '', data = null, batch = null }) {
  const card = $('resultCard');
  const box = $('resultContent');
  card.classList.remove('hidden');

  let html = `<div class="alert ${type}"><strong>${escapeHtml(title)}</strong>${
    summary ? `<div style="margin-top:4px;">${escapeHtml(summary)}</div>` : ''
  }</div>`;

  if (batch && Array.isArray(batch.results)) {
    html += `
      <div class="table-scroll">
        <table class="result-table">
          <thead>
            <tr>
              <th>#</th>
              <th>名称</th>
              <th>状态</th>
              <th>账号 ID / 错误信息</th>
            </tr>
          </thead>
          <tbody>
            ${batch.results
              .map(
                (r) => `
              <tr>
                <td>${r.index}</td>
                <td>${escapeHtml(r.name || '-')}</td>
                <td><span class="badge ${r.ok ? 'ok' : 'err'}">${r.ok ? '成功' : '失败'}</span></td>
                <td>${escapeHtml(r.ok ? r.account?.id || '已导入' : r.error || '失败')}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (data) {
    html += `<pre class="pre-json">${escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
  }

  box.innerHTML = html;
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function getBasePayload() {
  const isBridge =
    state.provider === 'claude' &&
    (state.mode === 'claude_container_oauth' || state.mode === 'claude_container_rt');

  return {
    provider: state.provider,
    name: $('accountName').value.trim(),
    groups: $('accountGroups').value.trim(),
    account_type: isBridge ? 'bridge' : 'direct',
    concurrency: $('concurrency').value ? Number($('concurrency').value) : undefined,
    proxy: $('proxyUrl').value.trim(),
    proxy_pool_id: $('proxyPoolId').value.trim(),
    policy_template_id: $('policyTemplateId').value,
    disguise_bundle_id: $('disguiseBundleId').value,
    container_template_id: $('containerTemplateId').value,
    activate: $('activateFlag').checked,
  };
}

function renderModeTabs() {
  const modes = PROVIDER_MODES[state.provider];
  if (!modes.some((m) => m.id === state.mode)) {
    state.mode = modes[0].id;
  }

  $('modeTabs').innerHTML = modes
    .map(
      (m) =>
        `<button class="subtab-btn ${m.id === state.mode ? 'active' : ''}" type="button" data-mode="${
          m.id
        }">${escapeHtml(m.label)}</button>`,
    )
    .join('');

  const methods = DIRECT_METHODS[state.provider] || [];
  const optionsHtml = methods
    .map((m) => `<option value="${m.value}">${escapeHtml(m.label)}</option>`)
    .join('');
  $('directMethod').innerHTML = optionsHtml;
  $('batchMethod').innerHTML = optionsHtml;

  updateModePanels();
  populateProviderOptions();
}

function updateModePanels() {
  const map = {
    direct: 'panelDirect',
    batch: 'panelBatch',
    oauth: 'panelOauth',
    device: 'panelDevice',
    claude_container_oauth: 'panelClaudeContainerOauth',
    claude_container_rt: 'panelClaudeContainerRt',
  };

  Object.entries(map).forEach(([mode, panelId]) => {
    $(panelId).classList.toggle('hidden', state.mode !== mode);
  });

  const isBridge =
    state.provider === 'claude' &&
    (state.mode === 'claude_container_oauth' || state.mode === 'claude_container_rt');
  $('policyTemplateWrap').classList.toggle('hidden', isBridge);
  $('disguiseBundleWrap').classList.toggle('hidden', isBridge);
  $('containerTemplateWrap').classList.toggle('hidden', !isBridge);

  updateUuidVisibility();
  updateBatchCount();
}

function updateUuidVisibility() {
  const show = state.provider === 'claude' && $('directMethod').value === 'setup_token';
  $('accountUuidWrap').classList.toggle('hidden', !show);
}

function parseBatchInput(rawText, method) {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (method === 'auth_json' && trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) {
        return arr
          .map((item, idx) => {
            if (typeof item === 'string') return { name: '', token: item };
            if (item && typeof item === 'object') {
              if (typeof item.token === 'string') {
                return { name: item.name || '', token: item.token };
              }
              return { name: item.name || `json-${idx + 1}`, token: JSON.stringify(item) };
            }
            return null;
          })
          .filter((x) => x && x.token);
      }
    } catch {
      // Fallback to line-by-line parsing below.
    }
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      if (method === 'auth_json' && line.startsWith('{')) {
        return { name: '', token: line };
      }
      for (const sep of ['----', '|', '\t']) {
        const idx = line.indexOf(sep);
        if (idx > 0) {
          return {
            name: line.slice(0, idx).trim(),
            token: line.slice(idx + sep.length).trim(),
          };
        }
      }
      return { name: '', token: line };
    })
    .filter((item) => item.token);
}

function updateBatchCount() {
  const items = parseBatchInput($('batchText').value, $('batchMethod').value);
  $('batchCountHint').textContent = `当前已识别 ${items.length} 条记录`;
}

function stopDevicePolling() {
  if (state.deviceTimer) {
    clearTimeout(state.deviceTimer);
    state.deviceTimer = null;
  }
}

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const old = btn.textContent;
    btn.textContent = '已复制';
    setTimeout(() => {
      btn.textContent = old;
    }, 1200);
  } catch {
    alert('复制失败，请手动复制');
  }
}

/* ==================== Dashboard & Account List ==================== */

function showAccAlert(type, text) {
  const el = $('accActionAlert');
  if (!text) {
    el.classList.add('hidden');
    return;
  }
  el.className = `alert ${type}`;
  el.textContent = text;
}

function renderDashboardKPIs(dash) {
  const isVendor = dash.role === 'vendor';

  // 1. Account summary
  if (isVendor) {
    const s = dash.accountSummary || {};
    const total = s.total ?? dash.poolOverview?.totals?.ready_accounts ?? 0;
    $('kpiAccountsTotal').textContent = fmtNum(total);
    $('kpiAccountsSub').innerHTML = `
      <span class="kpi-chip"><span class="badge ok">正常 ${s.ready ?? 0}</span></span>
      <span class="kpi-chip"><span class="badge warn">冷却 ${s.cooldown ?? 0}</span></span>
      <span class="kpi-chip"><span class="badge warn">需认证 ${s.needs_auth ?? 0}</span></span>
      <span class="kpi-chip"><span class="badge muted">暂停 ${s.paused ?? 0}</span></span>
      <span class="kpi-chip"><span class="badge err">封禁 ${s.banned ?? 0}</span></span>
      ${s.archived !== undefined ? `<span class="kpi-chip">归档 ${s.archived}</span>` : ''}
    `;
  } else {
    const p = dash.poolSessions || {};
    $('kpiAccountsTotal').textContent = fmtNum(p.total_accounts ?? 0);
    $('kpiAccountsSub').innerHTML = `
      <span class="kpi-chip"><span class="badge ok">正常 ${p.ready_accounts ?? 0}</span></span>
      <span class="kpi-chip"><span class="badge warn">冷却 ${p.cooling_accounts ?? 0}</span></span>
      <span class="kpi-chip"><span class="badge err">封禁 ${p.banned_accounts ?? 0}</span></span>
      <span class="kpi-chip">活跃会话 ${p.active_sessions ?? 0}</span>
    `;
  }

  // 2. Realtime throughput (filter pool groups when provider is selected)
  const rawPoolGroups = dash.poolOverview?.groups || [];
  const filteredPoolGroups = dash.provider
    ? rawPoolGroups.filter((g) => g.provider === dash.provider)
    : rawPoolGroups;

  if (isVendor) {
    const t = dash.provider
      ? filteredPoolGroups.reduce(
          (acc, g) => ({
            rpm: acc.rpm + Number(g.rpm || 0),
            tpm: acc.tpm + Number(g.tpm || 0),
            in_flight: acc.in_flight + Number(g.in_flight || 0),
            total_concurrency: acc.total_concurrency + Number(g.total_concurrency || 0),
          }),
          { rpm: 0, tpm: 0, in_flight: 0, total_concurrency: 0 },
        )
      : dash.poolOverview?.totals || {};
    $('kpiThroughput').textContent = `${fmtNum(t.rpm ?? 0)} RPM`;
    $('kpiThroughputSub').innerHTML = `
      <span>TPM: <strong>${fmtNum(t.tpm ?? 0)}</strong></span>
      <span>进行中: <strong>${fmtNum(t.in_flight ?? 0)} / ${fmtNum(t.total_concurrency ?? 0)}</strong></span>
    `;
  } else {
    const p = dash.poolSessions || {};
    const rt = p.throughput || dash.analytics?.realtime || {};
    $('kpiThroughput').textContent = `${fmtNum(rt.rpm ?? 0)} RPM`;
    $('kpiThroughputSub').innerHTML = `
      <span>TPM: <strong>${fmtNum(rt.tpm ?? 0)}</strong></span>
      <span>进行中: <strong>${fmtNum(p.in_flight ?? 0)} / ${fmtNum(p.total_concurrency ?? 0)}</strong></span>
    `;
  }

  // 3. Period requests & tokens (never fall back to unrelated pool totals when metrics returned)
  const m = isVendor ? dash.metrics || {} : dash.analytics || {};
  const attempts = Number(m.attempts ?? m.logical_requests ?? 0);
  const succeeded = Number(m.succeeded ?? 0);
  const failed = Number(m.failed ?? Math.max(0, attempts - succeeded));
  const rate = attempts > 0 ? ((succeeded / attempts) * 100).toFixed(1) : '0.0';
  const totalTokens =
    Number(m.input_tokens ?? 0) +
    Number(m.output_tokens ?? 0) +
    Number(m.cache_read_tokens ?? 0) +
    Number(m.cache_write_tokens ?? 0);

  $('kpiRequests').textContent = fmtNum(attempts);
  $('kpiRequestsSub').innerHTML = `
    <span>成功 <strong>${fmtNum(succeeded)}</strong> (${rate}%)</span>
    <span>失败 <strong>${fmtNum(failed)}</strong></span>
    <span>Token <strong>${fmtNum(totalTokens)}</strong></span>
  `;

  // 4. Revenue & billing
  const costs = dash.costMetrics?.costs || [];
  const primaryCost = costs[0] || {};
  const billing = dash.billingSummary || null;
  const currency = billing?.currency || primaryCost.currency || dash.poolOverview?.currency || 'USD';

  if (isVendor) {
    const periodAmount = Number(primaryCost.vendor ?? primaryCost.estimated ?? 0);
    $('kpiRevenue').textContent = fmtMoneyFixed(periodAmount, currency);
    if (billing) {
      $('kpiRevenueSub').innerHTML = `
        <span>未结算 <strong>${fmtMoneyFixed(billing.unsettled_amount, currency)}</strong></span>
        <span>待打款 <strong>${fmtMoneyFixed(billing.pending_amount, currency)}</strong></span>
        <span>已打款 <strong>${fmtMoneyFixed(billing.paid_amount, currency)}</strong></span>
      `;
    } else {
      $('kpiRevenueSub').innerHTML = `
        <span>预估 <strong>${fmtMoneyFixed(primaryCost.estimated ?? 0, currency)}</strong></span>
        <span>计费请求 <strong>${fmtNum(primaryCost.vendor_requests ?? primaryCost.estimated_requests ?? 0)}</strong></span>
      `;
    }
  } else {
    const charged = dash.analytics?.charged_cost_usd ?? primaryCost.billed ?? 0;
    const est = dash.analytics?.estimated_cost_usd ?? primaryCost.estimated ?? 0;
    $('kpiRevenue').textContent = fmtMoneyFixed(charged, currency);
    $('kpiRevenueSub').innerHTML = `
      <span>预估成本 <strong>${fmtMoneyFixed(est, currency)}</strong></span>
      <span>渠道成本 <strong>${fmtMoneyFixed(primaryCost.vendor ?? 0, currency)}</strong></span>
    `;
  }

  // Pool / Group breakdown table
  const poolCard = $('poolOverviewCard');
  const poolBody = $('poolOverviewBody');
  const groups = filteredPoolGroups;
  const adminProviders = dash.analytics?.providers || [];

  if (isVendor && groups.length) {
    poolCard.classList.remove('hidden');
    $('poolOverviewMeta').textContent = `共 ${groups.length} 个分组池`;
    poolBody.innerHTML = groups
      .map(
        (g) => `
      <tr>
        <td class="nowrap">
          <strong>${escapeHtml(g.group || 'default')}</strong>
          <span class="badge blue" style="margin-left:6px;">${escapeHtml(g.provider || '-')}</span>
        </td>
        <td class="nowrap">
          <span class="badge ok">${g.ready_accounts ?? 0}</span> /
          <span class="badge warn">${g.cooling_accounts ?? 0}</span>
        </td>
        <td class="nowrap">${fmtNum(g.rpm)} / ${fmtNum(g.tpm)}</td>
        <td class="nowrap">${fmtNum(g.in_flight ?? 0)} / ${fmtNum(g.total_concurrency ?? 0)}</td>
        <td class="nowrap">${fmtNum(g.requests)}</td>
        <td class="nowrap">${fmtNum(g.total_tokens)}</td>
        <td class="nowrap">${fmtMoneyFixed(g.estimated_amount, g.currency || currency)}</td>
      </tr>`,
      )
      .join('');
  } else if (!isVendor && adminProviders.length) {
    poolCard.classList.remove('hidden');
    $('poolOverviewMeta').textContent = `共 ${adminProviders.length} 个平台`;
    poolBody.innerHTML = adminProviders
      .map(
        (p) => `
      <tr>
        <td><strong>${escapeHtml(p.provider || '-')}</strong></td>
        <td>-</td>
        <td>-</td>
        <td>-</td>
        <td>${fmtNum(p.requests)}</td>
        <td>${fmtNum(p.total_tokens)}</td>
        <td>${fmtMoneyFixed(p.charged_cost, 'USD')}</td>
      </tr>`,
      )
      .join('');
  } else {
    poolCard.classList.add('hidden');
  }
}

function renderStatusBadge(acc) {
  const st = acc.status || 'unknown';
  let cls = 'muted';
  let label = st;
  if (st === 'ready') {
    cls = 'ok';
    label = '正常';
  } else if (st === 'paused') {
    cls = 'muted';
    label = '已暂停';
  } else if (st === 'needs_auth') {
    cls = 'warn';
    label = '需认证';
  } else if (st === 'banned') {
    cls = 'err';
    label = '已封禁';
  }

  let extra = '';
  const errMsg = acc.auth?.last_error || acc.runtime?.antigravity?.last_error || '';
  if (acc.runtime?.antigravity?.tos_violation) {
    extra += `<div class="acc-error">TOS 违规</div>`;
  } else if (acc.runtime?.antigravity?.validation_required) {
    extra += `<div class="acc-error">需 Google 验证</div>`;
  } else if (errMsg) {
    extra += `<div class="acc-error">${escapeHtml(errMsg)}</div>`;
  }
  if (acc.vendor_blocked) {
    extra += `<div class="acc-error">渠道已禁用</div>`;
  }

  return `<span class="badge ${cls}">${escapeHtml(label)}</span>${extra}`;
}

function renderQuotaBar(label, percent) {
  const p = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const cls = p >= 95 ? 'full' : p >= 75 ? 'high' : '';
  return `
    <div class="quota-bar-wrap">
      <div class="quota-bar-label"><span>${escapeHtml(label)}</span><span>${p}%</span></div>
      <div class="quota-bar"><div class="quota-bar-fill ${cls}" style="width:${p}%"></div></div>
    </div>
  `;
}

function renderRuntimeCell(acc) {
  const rt = acc.runtime;
  if (!rt) return '<span class="acc-meta">暂无实时数据</span>';

  const parts = [];
  if (rt.usage?.five_hour?.known) {
    parts.push(renderQuotaBar('5h 用量', rt.usage.five_hour.percent));
  }
  if (rt.usage?.seven_day?.known) {
    parts.push(renderQuotaBar('7d 用量', rt.usage.seven_day.percent));
  }

  // Antigravity remaining fraction buckets
  const agBuckets = rt.antigravity?.buckets || rt.antigravity?.model_quotas || [];
  if (agBuckets.length) {
    const minRem = Math.min(...agBuckets.map((b) => Number(b.remaining_fraction ?? 1)));
    const usedPct = (1 - Math.max(0, Math.min(1, minRem))) * 100;
    parts.push(renderQuotaBar('最高占用', usedPct));
  }

  const rpm = rt.throughput?.rpm;
  const activeSess = rt.sessions?.active;
  const maxSess = rt.sessions?.max;
  const metaLine = [];
  if (rpm !== undefined) metaLine.push(`RPM ${fmtNum(rpm)}`);
  if (activeSess !== undefined) metaLine.push(`会话 ${activeSess}${maxSess ? `/${maxSess}` : ''}`);
  if (rt.codex?.plan_type) metaLine.push(rt.codex.plan_type);
  if (rt.antigravity?.tier) metaLine.push(rt.antigravity.tier);

  if (metaLine.length) {
    parts.push(`<div class="acc-meta" style="margin-top:4px;">${escapeHtml(metaLine.join(' · '))}</div>`);
  }

  return parts.length ? parts.join('') : '<span class="acc-meta">空闲</span>';
}

function renderRevenueCell(acc) {
  const rev = acc.revenue;
  if (!rev) return '<span class="acc-meta">-</span>';
  const cur = rev.currency || 'USD';
  const todayAmt = rev.today?.vendor_amount ?? rev.today?.estimated_amount ?? 0;
  const todayReq = rev.today?.requests ?? 0;
  const totalAmt = rev.total?.vendor_amount ?? rev.total?.estimated_amount ?? 0;
  const totalReq = rev.total?.requests ?? 0;

  return `
    <div class="nowrap">今: <strong>${fmtMoney(todayAmt, cur)}</strong> <span class="acc-meta">(${fmtNum(todayReq)}次)</span></div>
    <div class="acc-meta nowrap">累: ${fmtMoney(totalAmt, cur)} (${fmtNum(totalReq)}次)</div>
  `;
}

function renderAccountsTable(res) {
  state.accItems = res.items || [];
  state.accTotal = Number(res.total ?? state.accItems.length);
  const limit = Number($('accLimitFilter').value || 20);
  const totalPages = Math.max(1, Math.ceil(state.accTotal / limit));

  $('accTotalMeta').textContent = `共 ${state.accTotal} 个账号`;
  $('accPageInfo').textContent = `第 ${state.accPage} / ${totalPages} 页（共 ${state.accTotal} 条）`;
  $('accPrevBtn').disabled = state.accPage <= 1;
  $('accNextBtn').disabled = state.accPage >= totalPages;

  const tbody = $('accTableBody');
  if (!state.accItems.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">当前筛选条件下没有账号</td></tr>';
    return;
  }

  tbody.innerHTML = state.accItems
    .map((acc) => {
      const email = acc.email || acc.auth?.email || '';
      const groups = Array.isArray(acc.groups) && acc.groups.length
        ? acc.groups.map((g) => `<span class="badge muted">${escapeHtml(g)}</span>`).join(' ')
        : '<span class="acc-meta">无分组</span>';
      const proxyInfo = [acc.proxy_name, acc.proxy_country, acc.proxy_exit_ip]
        .filter(Boolean)
        .join(' · ');
      const toggleTarget = acc.status === 'ready' ? 'paused' : 'ready';
      const toggleLabel = acc.status === 'ready' ? '暂停' : '启用';

      return `
      <tr data-acc-id="${escapeHtml(acc.id)}">
        <td>
          <div class="acc-name">${escapeHtml(acc.name || acc.id)}</div>
          ${email ? `<div class="acc-meta">${escapeHtml(email)}</div>` : ''}
          <div class="acc-meta">ID: ${escapeHtml(String(acc.id).slice(0, 12))}</div>
        </td>
        <td class="nowrap">
          <span class="badge blue">${escapeHtml(acc.provider || '-')}</span>
          <div class="acc-meta nowrap" style="margin-top:3px;">${escapeHtml(acc.account_type || '-')}/${escapeHtml(acc.isolation || '-')} · 并发${acc.concurrency ?? '-'}</div>
        </td>
        <td>${renderStatusBadge(acc)}</td>
        <td>${renderRuntimeCell(acc)}</td>
        <td>
          <div>${groups}</div>
          <div class="acc-meta" style="margin-top:4px;">${proxyInfo ? escapeHtml(proxyInfo) : '直连/默认代理'}</div>
        </td>
        <td>${renderRevenueCell(acc)}</td>
        <td>
          <div class="actions-cell">
            <button class="btn btn-secondary btn-xs" type="button" data-action="toggle" data-id="${escapeHtml(acc.id)}" data-rev="${acc.revision ?? 0}" data-next="${toggleTarget}">${toggleLabel}</button>
            <button class="btn btn-secondary btn-xs" type="button" data-action="refresh" data-id="${escapeHtml(acc.id)}" data-rev="${acc.revision ?? 0}">刷新Token</button>
            <button class="btn btn-secondary btn-xs" type="button" data-action="probe" data-id="${escapeHtml(acc.id)}">测配额</button>
            <button class="btn btn-danger btn-xs" type="button" data-action="delete" data-id="${escapeHtml(acc.id)}" data-rev="${acc.revision ?? 0}" data-name="${escapeHtml(acc.name || acc.id)}">删除</button>
          </div>
        </td>
      </tr>`;
    })
    .join('');
}

async function fetchDashboardSummary() {
  const seq = ++state.dashReqSeq;
  const windowVal = $('dashWindow').value;
  const providerVal = $('dashProvider').value;
  const qs = new URLSearchParams({ window: windowVal });
  if (providerVal) qs.set('provider', providerVal);

  const dash = await apiFetch(`/api/dashboard?${qs.toString()}`);
  if (seq !== state.dashReqSeq) return;
  renderDashboardKPIs(dash);
  $('dashUpdatedAt').textContent = `最近更新：${new Date().toLocaleTimeString()}`;
}

async function fetchAccountsList() {
  const seq = ++state.accReqSeq;
  const qs = new URLSearchParams({
    page: String(state.accPage),
    limit: $('accLimitFilter').value || '20',
    include_runtime: '1',
    include_revenue: '1',
  });
  const q = $('accSearch').value.trim();
  const provider = $('accProviderFilter').value;
  const status = $('accStatusFilter').value;
  const group = $('accGroupFilter').value.trim();
  if (q) qs.set('q', q);
  if (provider) qs.set('provider', provider);
  if (status) qs.set('status', status);
  if (group) qs.set('group', group);

  const res = await apiFetch(`/api/accounts?${qs.toString()}`);
  if (seq !== state.accReqSeq) return;
  renderAccountsTable(res);
}

async function refreshDashboardAll() {
  const btn = $('dashRefreshBtn');
  btn.disabled = true;
  btn.textContent = '刷新中...';
  try {
    await Promise.all([fetchDashboardSummary(), fetchAccountsList()]);
    state.dashLoaded = true;
  } catch (err) {
    showAccAlert('err', `加载大屏/账号列表失败：${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = '刷新数据';
  }
}

$('dashRefreshBtn').addEventListener('click', () => {
  showAccAlert('', '');
  refreshDashboardAll();
});

$('dashWindow').addEventListener('change', () => {
  fetchDashboardSummary().catch((err) => showAccAlert('err', err.message));
});

$('dashProvider').addEventListener('change', () => {
  $('accProviderFilter').value = $('dashProvider').value;
  state.accPage = 1;
  refreshDashboardAll();
});

$('dashAutoRefresh').addEventListener('change', () => {
  if (state.dashAutoTimer) {
    clearInterval(state.dashAutoTimer);
    state.dashAutoTimer = null;
  }
  if ($('dashAutoRefresh').checked) {
    state.dashAutoTimer = setInterval(() => {
      if (state.view === 'dashboard') {
        refreshDashboardAll();
      }
    }, 30000);
  }
});

$('accQueryBtn').addEventListener('click', () => {
  state.accPage = 1;
  showAccAlert('', '');
  fetchAccountsList().catch((err) => showAccAlert('err', err.message));
});

$('accSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    state.accPage = 1;
    fetchAccountsList().catch((err) => showAccAlert('err', err.message));
  }
});

$('accProviderFilter').addEventListener('change', () => {
  state.accPage = 1;
  fetchAccountsList().catch((err) => showAccAlert('err', err.message));
});

$('accStatusFilter').addEventListener('change', () => {
  state.accPage = 1;
  fetchAccountsList().catch((err) => showAccAlert('err', err.message));
});

$('accLimitFilter').addEventListener('change', () => {
  state.accPage = 1;
  fetchAccountsList().catch((err) => showAccAlert('err', err.message));
});

$('accPrevBtn').addEventListener('click', () => {
  if (state.accPage > 1) {
    state.accPage--;
    fetchAccountsList().catch((err) => showAccAlert('err', err.message));
  }
});

$('accNextBtn').addEventListener('click', () => {
  state.accPage++;
  fetchAccountsList().catch((err) => showAccAlert('err', err.message));
});

// Quick row actions
$('accTableBody').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id, rev, next, name } = btn.dataset;
  if (!id) return;

  if (action === 'delete') {
    if (!confirm(`确认要删除 / 归档账号「${name || id}」吗？`)) return;
  }

  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '处理中...';
  showAccAlert('', '');

  try {
    if (action === 'toggle') {
      await apiFetch(`/api/accounts/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next, revision: Number(rev || 0) }),
      });
      showAccAlert('ok', `账号状态已切换为 ${next}`);
    } else if (action === 'refresh') {
      await apiFetch(`/api/accounts/${encodeURIComponent(id)}/refresh-auth`, {
        method: 'POST',
        body: JSON.stringify({ revision: Number(rev || 0) }),
      });
      showAccAlert('ok', `账号 ${id.slice(0, 12)} 认证刷新成功`);
    } else if (action === 'probe') {
      const probe = await apiFetch(`/api/accounts/${encodeURIComponent(id)}/probe-quota`, {
        method: 'POST',
      });
      const ok = probe?.ok !== false;
      showAccAlert(
        ok ? 'ok' : 'warn',
        `配额探测${ok ? '成功' : '异常'}：${probe?.message || probe?.status || '已完成'}${
          probe?.latency_ms ? ` (${probe.latency_ms}ms)` : ''
        }`,
      );
    } else if (action === 'delete') {
      await apiFetch(`/api/accounts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: JSON.stringify({ revision: Number(rev || 0) }),
      });
      showAccAlert('ok', `账号 ${name || id} 已删除/归档`);
    }
    await refreshDashboardAll();
  } catch (err) {
    showAccAlert('err', `操作失败：${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
});

/* ==================== Uploader Event Wiring ==================== */

$('providerTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-provider]');
  if (!btn) return;
  state.provider = btn.dataset.provider;
  document
    .querySelectorAll('#providerTabs .tab-btn')
    .forEach((b) => b.classList.toggle('active', b === btn));
  stopDevicePolling();
  renderModeTabs();
});

$('modeTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-mode]');
  if (!btn) return;
  state.mode = btn.dataset.mode;
  document
    .querySelectorAll('#modeTabs .subtab-btn')
    .forEach((b) => b.classList.toggle('active', b === btn));
  stopDevicePolling();
  updateModePanels();
});

$('directMethod').addEventListener('change', updateUuidVisibility);
$('batchText').addEventListener('input', updateBatchCount);
$('batchMethod').addEventListener('change', updateBatchCount);

$('clearResultBtn').addEventListener('click', () => {
  $('resultCard').classList.add('hidden');
});

$('reconnectBtn').addEventListener('click', async () => {
  const btn = $('reconnectBtn');
  btn.disabled = true;
  btn.textContent = '重连中...';
  try {
    const status = await apiFetch('/api/reconnect', { method: 'POST' });
    renderStatus(status);
    if (status.connected) {
      await loadOptions();
      if (state.view === 'dashboard') await refreshDashboardAll();
      if (state.view === 'vendors') await refreshVendorsList();
    }
  } catch (err) {
    renderStatus({ configured: true, connected: false, error: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '重连';
  }
});

// 1. Direct Single Onboard
$('submitDirectBtn').addEventListener('click', async () => {
  const token = $('directToken').value.trim();
  if (!token) {
    showResult({ type: 'err', title: '请输入凭据内容' });
    return;
  }
  const btn = $('submitDirectBtn');
  btn.disabled = true;
  btn.textContent = '提交中...';
  try {
    const payload = {
      ...getBasePayload(),
      method: $('directMethod').value,
      token,
      account_uuid: $('accountUuid').value.trim(),
    };
    const account = await apiFetch('/api/onboard/direct', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    showResult({
      type: 'ok',
      title: '上号成功',
      summary: `账号 ID: ${account?.id || '-'} · 名称: ${account?.name || '-'} · 状态: ${account?.status || '-'}`,
      data: account,
    });
    $('directToken').value = '';
  } catch (err) {
    showResult({ type: 'err', title: '上号失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '提交上号';
  }
});

// 2. Direct Batch Onboard
$('submitBatchBtn').addEventListener('click', async () => {
  const method = $('batchMethod').value;
  const items = parseBatchInput($('batchText').value, method);
  if (!items.length) {
    showResult({ type: 'err', title: '批量列表为空，请先粘贴账号凭据' });
    return;
  }
  const btn = $('submitBatchBtn');
  btn.disabled = true;
  btn.textContent = `正在导入 (${items.length} 条)...`;
  try {
    const res = await apiFetch('/api/onboard/batch', {
      method: 'POST',
      body: JSON.stringify({
        provider: state.provider,
        method,
        base: getBasePayload(),
        items,
      }),
    });
    showResult({
      type: res.failed === 0 ? 'ok' : res.succeeded > 0 ? 'warn' : 'err',
      title: `批量导入完成：成功 ${res.succeeded} / ${res.total}，失败 ${res.failed}`,
      batch: res,
    });
  } catch (err) {
    showResult({ type: 'err', title: '批量导入失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '开始批量导入';
  }
});

// 3. OAuth Flow (Codex / Antigravity)
$('oauthBeginBtn').addEventListener('click', async () => {
  const btn = $('oauthBeginBtn');
  btn.disabled = true;
  btn.textContent = '生成中...';
  try {
    const flow = await apiFetch('/api/onboard/oauth/begin', {
      method: 'POST',
      body: JSON.stringify(getBasePayload()),
    });
    state.oauthFlow = flow;
    const url = flow.authorize_url || '';
    $('oauthUrlLink').href = url;
    $('oauthUrlLink').textContent = url || '(未返回授权链接)';
    $('oauthExpireText').textContent = flow.expires_at ? `过期时间: ${flow.expires_at}` : '';
    $('oauthCodeInput').value = '';
    $('oauthFlowBox').classList.remove('hidden');
    $('oauthCancelBtn').classList.remove('hidden');
  } catch (err) {
    showResult({ type: 'err', title: '发起 OAuth 授权失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '1. 生成 OAuth 授权链接';
  }
});

$('oauthCopyBtn').addEventListener('click', () => {
  if (state.oauthFlow?.authorize_url) {
    copyText(state.oauthFlow.authorize_url, $('oauthCopyBtn'));
  }
});

$('oauthCompleteBtn').addEventListener('click', async () => {
  if (!state.oauthFlow?.id) return;
  const code = $('oauthCodeInput').value.trim();
  if (!code) {
    showResult({ type: 'err', title: '请先粘贴回调链接或授权码 (code)' });
    return;
  }
  const btn = $('oauthCompleteBtn');
  btn.disabled = true;
  btn.textContent = '提交中...';
  try {
    const account = await apiFetch(
      `/api/onboard/oauth/${encodeURIComponent(state.oauthFlow.id)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify({ ...getBasePayload(), code }),
      },
    );
    state.oauthFlow = null;
    $('oauthFlowBox').classList.add('hidden');
    $('oauthCancelBtn').classList.add('hidden');
    showResult({
      type: 'ok',
      title: 'OAuth 上号成功',
      summary: `账号 ID: ${account?.id || '-'} · 名称: ${account?.name || '-'}`,
      data: account,
    });
  } catch (err) {
    showResult({ type: 'err', title: 'OAuth 完成失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '3. 提交完成上号';
  }
});

$('oauthCancelBtn').addEventListener('click', async () => {
  if (state.oauthFlow?.id) {
    try {
      await apiFetch(`/api/onboard/oauth/${encodeURIComponent(state.oauthFlow.id)}`, {
        method: 'DELETE',
      });
    } catch {
      // ignore cancel errors
    }
  }
  state.oauthFlow = null;
  $('oauthFlowBox').classList.add('hidden');
  $('oauthCancelBtn').classList.add('hidden');
});

// 4. Device Auth Flow (Codex)
async function pollDeviceOnce() {
  if (!state.deviceFlow?.id) return;
  $('devicePollStatus').textContent = '正在轮询授权状态...';
  try {
    const res = await apiFetch(
      `/api/onboard/device/${encodeURIComponent(state.deviceFlow.id)}/poll`,
      {
        method: 'POST',
        body: JSON.stringify(getBasePayload()),
      },
    );
    if (!res.pending && res.account) {
      stopDevicePolling();
      state.deviceFlow = null;
      $('deviceFlowBox').classList.add('hidden');
      $('deviceCancelBtn').classList.add('hidden');
      showResult({
        type: 'ok',
        title: '设备码授权上号成功',
        summary: `账号 ID: ${res.account?.id || '-'} · 名称: ${res.account?.name || '-'}`,
        data: res.account,
      });
      return;
    }
    const sec = Math.max(3, Number(state.deviceFlow.interval_seconds || 5));
    $('devicePollStatus').textContent = `尚未完成授权，${sec} 秒后自动重试...`;
    stopDevicePolling();
    state.deviceTimer = setTimeout(pollDeviceOnce, sec * 1000);
  } catch (err) {
    stopDevicePolling();
    $('devicePollStatus').textContent = `轮询异常：${err.message}`;
    showResult({ type: 'err', title: '设备码轮询失败', summary: err.message });
  }
}

$('deviceBeginBtn').addEventListener('click', async () => {
  const btn = $('deviceBeginBtn');
  btn.disabled = true;
  btn.textContent = '获取中...';
  stopDevicePolling();
  try {
    const flow = await apiFetch('/api/onboard/device/begin', {
      method: 'POST',
      body: JSON.stringify(getBasePayload()),
    });
    state.deviceFlow = flow;
    $('deviceUserCode').textContent = flow.user_code || '----';
    $('deviceUrlLink').href = flow.verification_url || '#';
    $('deviceUrlLink').textContent = flow.verification_url || '(未返回验证链接)';
    $('deviceFlowBox').classList.remove('hidden');
    $('deviceCancelBtn').classList.remove('hidden');
    const sec = Math.max(3, Number(flow.interval_seconds || 5));
    $('devicePollStatus').textContent = `请在网页输入设备码，${sec} 秒后开始自动检测...`;
    state.deviceTimer = setTimeout(pollDeviceOnce, sec * 1000);
  } catch (err) {
    showResult({ type: 'err', title: '获取设备码失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '1. 获取设备码';
  }
});

$('deviceCopyCodeBtn').addEventListener('click', () => {
  if (state.deviceFlow?.user_code) {
    copyText(state.deviceFlow.user_code, $('deviceCopyCodeBtn'));
  }
});

$('devicePollNowBtn').addEventListener('click', () => {
  stopDevicePolling();
  pollDeviceOnce();
});

$('deviceCancelBtn').addEventListener('click', async () => {
  stopDevicePolling();
  if (state.deviceFlow?.id) {
    try {
      await apiFetch(`/api/onboard/device/${encodeURIComponent(state.deviceFlow.id)}`, {
        method: 'DELETE',
      });
    } catch {
      // ignore
    }
  }
  state.deviceFlow = null;
  $('deviceFlowBox').classList.add('hidden');
  $('deviceCancelBtn').classList.add('hidden');
});

// 5. Claude Container OAuth
$('ccBeginBtn').addEventListener('click', async () => {
  const btn = $('ccBeginBtn');
  btn.disabled = true;
  btn.textContent = '创建容器中...';
  try {
    const res = await apiFetch('/api/onboard/claude-container/begin', {
      method: 'POST',
      body: JSON.stringify(getBasePayload()),
    });
    if (res.status === 'completed') {
      showResult({
        type: 'ok',
        title: 'Claude 容器账号已就绪',
        summary: `账号 ID: ${res.account?.id || '-'}`,
        data: res,
      });
      return;
    }
    state.claudeContainerFlow = res;
    $('ccAccountId').textContent = res.account?.id || '-';
    $('ccUrlLink').href = res.authorize_url || '#';
    $('ccUrlLink').textContent = res.authorize_url || '(未返回授权链接)';
    $('ccCodeInput').value = '';
    $('ccFlowBox').classList.remove('hidden');
    $('ccCancelBtn').classList.remove('hidden');
  } catch (err) {
    showResult({ type: 'err', title: '创建 Claude 容器登录失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '1. 创建容器并获取授权链接';
  }
});

$('ccCopyBtn').addEventListener('click', () => {
  if (state.claudeContainerFlow?.authorize_url) {
    copyText(state.claudeContainerFlow.authorize_url, $('ccCopyBtn'));
  }
});

$('ccSubmitBtn').addEventListener('click', async () => {
  const flow = state.claudeContainerFlow;
  if (!flow?.account?.id || !flow?.flow_id) return;
  const code = $('ccCodeInput').value.trim();
  if (!code) {
    showResult({ type: 'err', title: '请输入授权码或回调内容' });
    return;
  }
  const btn = $('ccSubmitBtn');
  btn.disabled = true;
  btn.textContent = '提交中...';
  try {
    const res = await apiFetch(
      `/api/onboard/claude-container/${encodeURIComponent(flow.account.id)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({
          flow_id: flow.flow_id,
          code,
          activate: $('activateFlag').checked,
        }),
      },
    );
    state.claudeContainerFlow = null;
    $('ccFlowBox').classList.add('hidden');
    $('ccCancelBtn').classList.add('hidden');
    showResult({
      type: 'ok',
      title: 'Claude 容器授权成功',
      summary: `账号 ID: ${res?.account?.id || flow.account.id}`,
      data: res,
    });
  } catch (err) {
    showResult({ type: 'err', title: '容器授权提交失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '3. 提交完成容器授权';
  }
});

$('ccCancelBtn').addEventListener('click', async () => {
  const flow = state.claudeContainerFlow;
  if (flow?.account?.id && flow?.flow_id) {
    try {
      await apiFetch(
        `/api/onboard/claude-container/${encodeURIComponent(flow.account.id)}/${encodeURIComponent(
          flow.flow_id,
        )}`,
        { method: 'DELETE' },
      );
    } catch {
      // ignore
    }
  }
  state.claudeContainerFlow = null;
  $('ccFlowBox').classList.add('hidden');
  $('ccCancelBtn').classList.add('hidden');
});

// 6. Claude Container Import RT
$('ccImportRtBtn').addEventListener('click', async () => {
  const refresh_token = $('ccRtInput').value.trim();
  if (!refresh_token) {
    showResult({ type: 'err', title: '请输入 Refresh Token' });
    return;
  }
  const btn = $('ccImportRtBtn');
  btn.disabled = true;
  btn.textContent = '导入中...';
  try {
    const res = await apiFetch('/api/onboard/claude-container/import-rt', {
      method: 'POST',
      body: JSON.stringify({
        ...getBasePayload(),
        refresh_token,
        scopes: $('ccScopesInput').value.trim(),
      }),
    });
    $('ccRtInput').value = '';
    showResult({
      type: 'ok',
      title: 'Claude 容器导入 RT 成功',
      summary: `账号 ID: ${res?.account?.id || '-'}`,
      data: res,
    });
  } catch (err) {
    showResult({ type: 'err', title: 'Claude 容器导入 RT 失败', summary: err.message });
  } finally {
    btn.disabled = false;
    btn.textContent = '创建容器并导入 RT';
  }
});

/* ==================== Sub-Vendor Management ==================== */

function vendorLevelLabel(level) {
  if (level === 'agent') return '总代理';
  if (level === 'manager') return '管理供应商';
  return '子供应商';
}

function vendorLevelBadge(level) {
  const cls = level === 'agent' ? 'blue' : level === 'manager' ? 'warn' : 'muted';
  return `<span class="badge ${cls}">${escapeHtml(vendorLevelLabel(level))}</span>`;
}

function vendorStatusBadge(v) {
  if (v.effective_enabled) {
    return '<span class="badge ok">正常</span>';
  }
  if (v.enabled) {
    return '<span class="badge warn">上级已停用</span>';
  }
  return '<span class="badge err">已停用</span>';
}

function showVendorAlert(type, text) {
  const el = $('vendorActionAlert');
  if (!text) {
    el.classList.add('hidden');
    return;
  }
  el.className = `alert ${type}`;
  el.textContent = text;
}

function showVendorModalError(text) {
  const el = $('vendorModalError');
  if (!text) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = text;
  el.classList.remove('hidden');
}

function renderVendorKPIs(res) {
  const items = res.items || [];
  const total = Number(res.total ?? items.length);
  const enabledCount = items.filter((v) => v.effective_enabled).length;
  const disabledCount = items.length - enabledCount;
  const currency = res.currency || 'USD';

  $('vKpiTotal').textContent = fmtNum(total);
  $('vKpiTotalSub').innerHTML = `
    <span class="kpi-chip"><span class="badge ok">本页启用 ${enabledCount}</span></span>
    <span class="kpi-chip"><span class="badge muted">本页停用 ${disabledCount}</span></span>
  `;

  let totalAccounts = 0;
  let activeAccounts = 0;
  let newAccounts = 0;
  let requests = 0;
  let succeeded = 0;
  let totalTokens = 0;
  let estAmount = 0;
  let vendorAmount = 0;

  if (res.totals) {
    const t = res.totals;
    requests = Number(t.requests ?? 0);
    succeeded = Number(t.succeeded_requests ?? 0);
    activeAccounts = Number(t.active_accounts ?? 0);
    totalTokens =
      Number(t.input_tokens ?? 0) +
      Number(t.output_tokens ?? 0) +
      Number(t.cache_read_tokens ?? 0) +
      Number(t.cache_write_tokens ?? 0);
    estAmount = Number(t.estimated_amount ?? 0);
    vendorAmount = Number(t.vendor_amount ?? 0);
  }

  // Account counts from usage items (avoid double counting self if subtree includes children)
  const selfUsage = state.vendorActor
    ? items.find((v) => v.id === state.vendorActor.id)?.usage
    : null;
  if (selfUsage) {
    totalAccounts = Number(selfUsage.total_accounts ?? 0);
    newAccounts = Number(selfUsage.new_accounts ?? 0);
    if (!res.totals && selfUsage.subtree) {
      requests = Number(selfUsage.subtree.requests ?? 0);
      succeeded = Number(selfUsage.subtree.succeeded_requests ?? 0);
      activeAccounts = Number(selfUsage.subtree.active_accounts ?? 0);
      estAmount = Number(selfUsage.subtree.estimated_amount ?? 0);
      vendorAmount = Number(selfUsage.subtree.vendor_amount ?? 0);
    }
  } else {
    for (const v of items) {
      totalAccounts += Number(v.usage?.direct_accounts ?? v.usage?.total_accounts ?? 0);
      newAccounts += Number(v.usage?.direct_new_accounts ?? v.usage?.new_accounts ?? 0);
    }
  }

  $('vKpiAccounts').textContent = fmtNum(totalAccounts);
  $('vKpiAccountsSub').innerHTML = `
    <span>周期活跃 <strong>${fmtNum(activeAccounts)}</strong></span>
    <span>周期新增 <strong>${fmtNum(newAccounts)}</strong></span>
  `;

  const rate = requests > 0 ? ((succeeded / requests) * 100).toFixed(1) : '0.0';
  $('vKpiRequests').textContent = fmtNum(requests);
  $('vKpiRequestsSub').innerHTML = `
    <span>成功 <strong>${fmtNum(succeeded)}</strong> (${rate}%)</span>
    <span>Token <strong>${fmtNum(totalTokens)}</strong></span>
  `;

  $('vKpiAmount').textContent = fmtMoneyFixed(estAmount, currency);
  $('vKpiAmountSub').innerHTML = `
    <span>渠道结算 <strong>${fmtMoneyFixed(vendorAmount, currency)}</strong></span>
    <span>统计窗口 <strong>${escapeHtml(res.usage_window || $('vendorWindow').value)}</strong></span>
  `;
}

function renderVendorsTable(res) {
  state.vendorItems = res.items || [];
  state.vendorTotal = Number(res.total ?? state.vendorItems.length);
  state.vendorActor = res.actor || null;
  state.vendorRole = res.role || 'admin';
  state.vendorCanManage = Boolean(res.can_manage);
  state.vendorCurrency = res.currency || 'USD';

  // Permission notice & Add button state
  const permWarn = $('vendorPermWarn');
  const addBtn = $('vendorAddBtn');
  if (!state.vendorCanManage) {
    permWarn.textContent = '当前账号为子供应商（standard），仅支持查看，无法新增或管理下级供应商。';
    permWarn.classList.remove('hidden');
    addBtn.disabled = true;
  } else {
    permWarn.classList.add('hidden');
    addBtn.disabled = false;
  }

  // Team filter options (if returned by upstream)
  const teamSel = $('vendorTeamFilter');
  const teamOpts = res.team_options || [];
  if (teamOpts.length) {
    const prevTeam = teamSel.value;
    teamSel.innerHTML =
      '<option value="">全部团队</option>' +
      teamOpts
        .map(
          (t) =>
            `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)} · ${escapeHtml(
              vendorLevelLabel(t.level),
            )} (${t.member_count ?? 0})</option>`,
        )
        .join('');
    teamSel.value = prevTeam;
    teamSel.classList.remove('hidden');
  } else {
    teamSel.classList.add('hidden');
  }

  renderVendorKPIs(res);

  const limit = Number($('vendorLimitFilter').value || 20);
  const totalPages = Math.max(1, Math.ceil(state.vendorTotal / limit));

  $('vendorTotalMeta').textContent = `共 ${state.vendorTotal} 个供应商`;
  $('vendorPageInfo').textContent = `第 ${state.vendorPage} / ${totalPages} 页（共 ${state.vendorTotal} 条）`;
  $('vendorPrevBtn').disabled = state.vendorPage <= 1;
  $('vendorNextBtn').disabled = state.vendorPage >= totalPages;

  const tbody = $('vendorTableBody');
  if (!state.vendorItems.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">当前条件下没有供应商记录</td></tr>';
    return;
  }

  const actor = state.vendorActor;
  const currency = state.vendorCurrency;

  tbody.innerHTML = state.vendorItems
    .map((v) => {
      const isSelf = Boolean(actor && v.id === actor.id);
      const canOperate = state.vendorCanManage && !isSelf;
      const groupsHtml =
        Array.isArray(v.groups) && v.groups.length
          ? v.groups.map((g) => `<span class="badge muted">${escapeHtml(g)}</span>`).join(' ')
          : '<span class="acc-meta">未授权分组</span>';

      const parentText = v.parent_name
        ? v.parent_name
        : v.parent_id
          ? v.parent_id.slice(0, 14)
          : '平台直属';

      const usage = v.usage;
      const accHtml = usage
        ? `<div class="nowrap"><strong>${fmtNum(usage.total_accounts ?? 0)}</strong> 个${
            usage.direct_accounts !== undefined && usage.direct_accounts !== usage.total_accounts
              ? ` <span class="acc-meta">(直属 ${fmtNum(usage.direct_accounts)})</span>`
              : ''
          }</div>
           <div class="acc-meta nowrap">活跃 ${fmtNum(usage.subtree?.active_accounts ?? 0)} · 新增 ${fmtNum(
             usage.new_accounts ?? 0,
           )}</div>`
        : '<span class="acc-meta">-</span>';

      const sub = usage?.subtree;
      const usageHtml = sub
        ? `<div class="nowrap"><strong>${fmtMoney(sub.estimated_amount ?? 0, usage.currency || currency)}</strong></div>
           <div class="acc-meta nowrap">${fmtNum(sub.requests ?? 0)} 次请求</div>`
        : '<span class="acc-meta">-</span>';

      const createdStr = v.created_at ? new Date(v.created_at).toLocaleDateString() : '';

      const actionsHtml = canOperate
        ? `<div class="actions-cell">
            <button class="btn btn-secondary btn-xs" type="button" data-vaction="edit" data-id="${escapeHtml(v.id)}">编辑</button>
            <button class="btn btn-secondary btn-xs" type="button" data-vaction="toggle" data-id="${escapeHtml(v.id)}">${
              v.enabled ? '停用' : '启用'
            }</button>
            <button class="btn btn-danger btn-xs" type="button" data-vaction="delete" data-id="${escapeHtml(v.id)}">删除</button>
          </div>`
        : `<span class="acc-meta">${isSelf ? '当前账号' : '-'}</span>`;

      return `
      <tr data-vendor-id="${escapeHtml(v.id)}">
        <td>
          <div class="acc-name">
            ${escapeHtml(v.name || v.username)}
            ${isSelf ? '<span class="badge blue" style="margin-left:6px;">本人</span>' : ''}
          </div>
          <div class="acc-meta">登录名: ${escapeHtml(v.username || '-')}</div>
          <div class="acc-meta">ID: ${escapeHtml(String(v.id).slice(0, 16))}${createdStr ? ` · ${escapeHtml(createdStr)}` : ''}</div>
        </td>
        <td class="nowrap">
          <div>${vendorLevelBadge(v.level)}</div>
          <div class="acc-meta" style="margin-top:4px;">上级: ${escapeHtml(parentText)}</div>
        </td>
        <td>${groupsHtml}</td>
        <td class="nowrap">${vendorStatusBadge(v)}</td>
        <td>${accHtml}</td>
        <td>${usageHtml}</td>
        <td>${actionsHtml}</td>
      </tr>`;
    })
    .join('');
}

async function refreshVendorsList() {
  const seq = ++state.vendorReqSeq;
  const btn = $('vendorRefreshBtn');
  btn.disabled = true;
  btn.textContent = '刷新中...';
  try {
    const qs = new URLSearchParams({
      page: String(state.vendorPage),
      limit: $('vendorLimitFilter').value || '20',
      window: $('vendorWindow').value || 'today',
      include_usage: '1',
    });
    const q = $('vendorSearch').value.trim();
    const teamId = $('vendorTeamFilter').value;
    const provider = $('vendorProvider').value;
    if (q) qs.set('q', q);
    if (teamId) qs.set('team_id', teamId);
    if (provider) qs.set('provider', provider);

    const res = await apiFetch(`/api/vendors?${qs.toString()}`);
    if (seq !== state.vendorReqSeq) return;
    renderVendorsTable(res);
    $('vendorUpdatedAt').textContent = `最近更新：${new Date().toLocaleTimeString()}`;
  } catch (err) {
    if (seq !== state.vendorReqSeq) return;
    showVendorAlert('err', `加载下级供应商失败：${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = '刷新列表';
  }
}

function populateVendorModalParent(levelValue) {
  const actor = state.vendorActor;
  const editing = state.vendorEditing;
  const parentSel = $('vfParent');

  const options = [{ value: '', label: '平台直属（无上级）' }];
  const nonStandard = state.vendorItems.filter(
    (v) => v.id !== editing?.id && v.level !== 'standard',
  );
  for (const v of nonStandard) {
    options.push({ value: v.id, label: `${v.name} · ${vendorLevelLabel(v.level)}` });
  }

  const targetParentId = actor ? editing?.parent_id ?? actor.id : levelValue === 'agent' ? '' : parentSel.value || editing?.parent_id || '';
  if (targetParentId && !options.some((o) => o.value === targetParentId)) {
    const matched =
      actor && actor.id === targetParentId
        ? actor
        : state.vendorItems.find((v) => v.id === targetParentId);
    options.push({
      value: targetParentId,
      label: matched
        ? `${matched.name} · ${vendorLevelLabel(matched.level)}`
        : editing?.parent_id === targetParentId && editing.parent_name
          ? editing.parent_name
          : targetParentId,
    });
  }

  parentSel.innerHTML = options
    .map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`)
    .join('');

  if (actor) {
    parentSel.value = editing?.parent_id ?? actor.id;
    parentSel.disabled = true;
    $('vfParentHint').textContent = '下级供应商默认归属在当前上级名下';
  } else if (levelValue === 'agent') {
    parentSel.value = '';
    parentSel.disabled = true;
    $('vfParentHint').textContent = '总代理不能设置上级供应商';
  } else {
    parentSel.value = editing?.parent_id || '';
    parentSel.disabled = false;
    $('vfParentHint').textContent = '可选择上级供应商，或留空设为平台直属';
  }
}

function renderVendorGroupPicker(selectedGroups) {
  const actor = state.vendorActor;
  const baseChoices = actor
    ? Array.isArray(actor.groups)
      ? actor.groups
      : state.status?.vendorGroups || []
    : state.options?.groups || [];

  const allChoices = [...new Set([...baseChoices, ...(selectedGroups || [])])].filter(Boolean);
  const selectedSet = new Set(selectedGroups || []);
  const box = $('vfGroupCheckboxes');

  if (!allChoices.length) {
    box.innerHTML = '<span class="hint" style="margin:0;">当前没有可分配的授权分组</span>';
    return;
  }

  box.innerHTML = allChoices
    .map(
      (g) => `
      <label class="group-chip">
        <input type="checkbox" name="vfGroup" value="${escapeHtml(g)}" ${selectedSet.has(g) ? 'checked' : ''} />
        <span>${escapeHtml(g)}</span>
      </label>`,
    )
    .join('');
}

function openVendorModal(editingVendor = null) {
  if (!state.vendorCanManage) {
    showVendorAlert('warn', '当前账号无权新增或编辑下级供应商');
    return;
  }
  state.vendorEditing = editingVendor ? structuredClone(editingVendor) : null;
  const editing = state.vendorEditing;
  const actor = state.vendorActor;

  showVendorModalError('');
  $('vendorModalTitle').textContent = editing ? `编辑供应商：${editing.name || editing.username}` : '新增下级供应商';
  $('vendorModalSaveBtn').textContent = editing ? '保存修改' : '确认创建';

  const usernameInput = $('vfUsername');
  usernameInput.value = editing?.username || '';
  usernameInput.readOnly = Boolean(editing);
  $('vfUsernameHint').textContent = editing
    ? '登录名创建后不可修改'
    : '3–64 位，字母或数字开头，支持 _ . @ + -（全局唯一且不可修改）';

  $('vfName').value = editing?.name || '';

  const pwdInput = $('vfPassword');
  pwdInput.value = '';
  pwdInput.required = !editing;
  $('vfPasswordReq').textContent = editing ? '' : '*';
  $('vfPasswordHint').textContent = editing
    ? '留空则保持原密码不变；如需重置密码请填写 6–72 位新密码'
    : '新增必填，长度为 6–72 位';

  // Level options per upstream hierarchy rules
  const canEditLevel =
    !actor || !editing || (actor.level === 'agent' && editing.parent_id === actor.id);
  const levelOpts = [];
  if (!actor) {
    levelOpts.push({ value: 'agent', label: '总代理 (agent)' });
  }
  if (
    !actor ||
    (actor.level === 'agent' && (!editing || editing.parent_id === actor.id)) ||
    editing?.level === 'manager'
  ) {
    levelOpts.push({ value: 'manager', label: '管理供应商 (manager)' });
  }
  levelOpts.push({ value: 'standard', label: '子供应商 (standard)' });

  const defaultLevel = editing?.level || (actor?.level === 'agent' ? 'manager' : 'standard');
  const levelSel = $('vfLevel');
  levelSel.innerHTML = levelOpts
    .map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`)
    .join('');
  levelSel.value = levelOpts.some((o) => o.value === defaultLevel) ? defaultLevel : levelOpts[levelOpts.length - 1].value;
  levelSel.disabled = !canEditLevel || levelOpts.length <= 1;

  populateVendorModalParent(levelSel.value);

  // Admin-only settlement rate & custom groups
  const isAdmin = !actor;
  $('vfSettlementRateWrap').classList.toggle('hidden', !isAdmin);
  $('vfSettlementRate').value = editing?.settlement_rate ?? '0';
  $('vfCustomGroupsWrap').classList.toggle('hidden', !isAdmin);
  $('vfCustomGroups').value = '';

  // Authorized groups
  const initialGroups = editing
    ? Array.isArray(editing.groups)
      ? editing.groups
      : []
    : actor && Array.isArray(actor.groups)
      ? actor.groups
      : [];
  renderVendorGroupPicker(initialGroups);

  $('vfEnabled').checked = editing ? Boolean(editing.enabled) : true;
  $('vendorModal').classList.remove('hidden');

  setTimeout(() => {
    (editing ? $('vfName') : $('vfUsername')).focus();
  }, 30);
}

function closeVendorModal() {
  if (state.vendorSaving) return;
  $('vendorModal').classList.add('hidden');
  state.vendorEditing = null;
  showVendorModalError('');
}

$('vfLevel').addEventListener('change', () => {
  populateVendorModalParent($('vfLevel').value);
});

$('vendorAddBtn').addEventListener('click', () => openVendorModal(null));
$('vendorModalCloseBtn').addEventListener('click', closeVendorModal);
$('vendorModalCancelBtn').addEventListener('click', closeVendorModal);
$('vendorModal').addEventListener('click', (e) => {
  if (e.target === $('vendorModal')) closeVendorModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('vendorModal').classList.contains('hidden')) {
    closeVendorModal();
  }
});

$('vendorForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.vendorSaving) return;

  const editing = state.vendorEditing;
  const actor = state.vendorActor;
  const username = $('vfUsername').value.trim();
  const name = $('vfName').value.trim();
  const password = $('vfPassword').value;
  const level = $('vfLevel').value;
  const parent_id = actor
    ? editing?.parent_id ?? actor.id
    : level === 'agent'
      ? ''
      : $('vfParent').value;
  const enabled = $('vfEnabled').checked;
  const settlement_rate = actor
    ? editing?.settlement_rate ?? '0'
    : $('vfSettlementRate').value.trim() || '0';

  const checkedGroups = Array.from(
    document.querySelectorAll('#vfGroupCheckboxes input[name="vfGroup"]:checked'),
  ).map((el) => el.value);
  const customGroups = !actor
    ? $('vfCustomGroups')
        .value.split(/[,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const groups = [...new Set([...checkedGroups, ...customGroups])];

  if (!editing && !/^[a-zA-Z0-9][a-zA-Z0-9_.@+-]{2,63}$/.test(username)) {
    showVendorModalError('登录名格式不正确：需为 3–64 位，以字母或数字开头，仅支持字母、数字及 _ . @ + -');
    return;
  }
  if (!name) {
    showVendorModalError('请填写供应商显示名称');
    return;
  }
  if (!editing && (password.length < 6 || password.length > 72)) {
    showVendorModalError('新增供应商必须填写 6–72 位登录密码');
    return;
  }
  if (editing && password && (password.length < 6 || password.length > 72)) {
    showVendorModalError('新密码长度需为 6–72 位（留空则保持原密码不变）');
    return;
  }

  state.vendorSaving = true;
  const saveBtn = $('vendorModalSaveBtn');
  const origLabel = saveBtn.textContent;
  saveBtn.disabled = true;
  saveBtn.textContent = '保存中...';
  showVendorModalError('');

  try {
    const payload = {
      revision: editing?.revision ?? 0,
      username,
      name,
      password,
      enabled,
      level,
      parent_id,
      groups,
      settlement_rate,
    };

    if (editing) {
      await apiFetch(`/api/vendors/${encodeURIComponent(editing.id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showVendorAlert('ok', `下级供应商「${name}」已更新`);
    } else {
      await apiFetch('/api/vendors', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showVendorAlert('ok', `下级供应商「${name} (${username})」已创建`);
    }

    state.vendorSaving = false;
    closeVendorModal();
    await refreshVendorsList();
  } catch (err) {
    showVendorModalError(err.message || '保存失败');
  } finally {
    state.vendorSaving = false;
    saveBtn.disabled = false;
    saveBtn.textContent = origLabel;
  }
});

// Vendor filter & pagination events
$('vendorRefreshBtn').addEventListener('click', () => {
  showVendorAlert('', '');
  refreshVendorsList();
});

$('vendorWindow').addEventListener('change', () => {
  refreshVendorsList();
});

$('vendorProvider').addEventListener('change', () => {
  refreshVendorsList();
});

$('vendorQueryBtn').addEventListener('click', () => {
  state.vendorPage = 1;
  showVendorAlert('', '');
  refreshVendorsList();
});

$('vendorSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    state.vendorPage = 1;
    refreshVendorsList();
  }
});

$('vendorTeamFilter').addEventListener('change', () => {
  state.vendorPage = 1;
  refreshVendorsList();
});

$('vendorLimitFilter').addEventListener('change', () => {
  state.vendorPage = 1;
  refreshVendorsList();
});

$('vendorPrevBtn').addEventListener('click', () => {
  if (state.vendorPage > 1) {
    state.vendorPage--;
    refreshVendorsList();
  }
});

$('vendorNextBtn').addEventListener('click', () => {
  state.vendorPage++;
  refreshVendorsList();
});

// Vendor table row actions (Edit / Toggle / Delete)
$('vendorTableBody').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-vaction]');
  if (!btn) return;
  const { vaction, id } = btn.dataset;
  const vendor = state.vendorItems.find((v) => v.id === id);
  if (!vendor) return;

  if (vaction === 'edit') {
    openVendorModal(vendor);
    return;
  }

  if (vaction === 'toggle') {
    const nextEnabled = !vendor.enabled;
    const msg = nextEnabled
      ? `确认启用供应商「${vendor.name} (${vendor.username})」？\n启用后该供应商及其名下账号将恢复正常供给与登录权限。`
      : `确认停用供应商「${vendor.name} (${vendor.username})」？\n停用后将撤销该供应商及其下级的登录会话，并阻止所属账号接受新请求。`;
    if (!confirm(msg)) return;

    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = '处理中...';
    showVendorAlert('', '');
    try {
      await apiFetch(`/api/vendors/${encodeURIComponent(vendor.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          revision: vendor.revision ?? 0,
          username: vendor.username,
          name: vendor.name,
          password: '',
          enabled: nextEnabled,
          level: vendor.level,
          parent_id: vendor.parent_id || '',
          groups: Array.isArray(vendor.groups) ? vendor.groups : [],
          settlement_rate: vendor.settlement_rate ?? '0',
        }),
      });
      showVendorAlert('ok', `供应商「${vendor.name}」已${nextEnabled ? '启用' : '停用'}`);
      await refreshVendorsList();
    } catch (err) {
      showVendorAlert('err', `操作失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
    return;
  }

  if (vaction === 'delete') {
    const msg = `确认删除下级供应商「${vendor.name} (${vendor.username})」吗？\n注意：若有下级供应商需先移交或删除下级；删除后所属账号归平台并暂停，登录名不可复用。`;
    if (!confirm(msg)) return;

    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = '删除中...';
    showVendorAlert('', '');
    try {
      await apiFetch(`/api/vendors/${encodeURIComponent(vendor.id)}`, {
        method: 'DELETE',
        body: JSON.stringify({ revision: vendor.revision ?? 0 }),
      });
      showVendorAlert('ok', `供应商「${vendor.name}」已删除`);
      await refreshVendorsList();
    } catch (err) {
      showVendorAlert('err', `删除失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }
});

/* ==================== Init ==================== */
renderModeTabs();
refreshStatus(true);
