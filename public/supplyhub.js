/* ==================== Supply Hub Frontend Module ==================== */
/* Shares apiFetch, escapeHtml, fmtNum, fmtMoney, fmtMoneyFixed, renderQuotaBar, copyText, $ from /app.js */

(() => {
  const sh = {
    initialized: false,
    connected: false,
    board: 'nevermore',
    nvTab: 'dashboard',
    naTab: 'dashboard',
    nvOptions: null,
    nvOffset: 0,
    nvTotal: 0,
    nvReqSeq: 0,
    naData: null,
    selfLoginId: null,
    selfLoginAuthUrl: '',
  };

  function showShAlert(type, msg) {
    const el = $('shGlobalAlert');
    if (!msg) {
      el.classList.add('hidden');
      return;
    }
    el.className = `alert ${type}`;
    el.textContent = msg;
  }

  function fmtTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString();
  }

  /* ---------- Status & Connection ---------- */

  function renderShStatus(status) {
    const bar = $('shStatusBar');
    const text = $('shStatusText');
    const warn = $('shConfigWarn');

    bar.classList.remove('ok', 'warn', 'err');
    warn.classList.add('hidden');

    if (!status.configured) {
      sh.connected = false;
      bar.classList.add('warn');
      text.textContent = '未配置 Supply Hub 账号';
      warn.textContent =
        '请在 .env 中填入 SUPPLYHUB_USERNAME 和 SUPPLYHUB_PASSWORD，保存后重启服务（或点击重连）。';
      warn.classList.remove('hidden');
      return;
    }

    if (status.connected) {
      sh.connected = true;
      bar.classList.add('ok');
      const bindLabel = status.nevermoreBound ? 'nevermore已绑定' : 'nevermore未绑定';
      text.textContent = `已连接 (${status.username} · ${status.role || 'supplier'} · ${bindLabel})`;
    } else {
      sh.connected = false;
      bar.classList.add('err');
      text.textContent = `未连接: ${status.error || '未知错误'}`;
      warn.textContent = `连接 Supply Hub 失败：${status.error || '请检查 .env 中的账号密码'}`;
      warn.classList.remove('hidden');
    }
  }

  async function refreshShStatus(verify = false) {
    try {
      const status = await apiFetch(`/api/supplyhub/status${verify ? '?verify=1' : ''}`);
      renderShStatus(status);
      return status;
    } catch (err) {
      renderShStatus({ configured: true, connected: false, error: err.message });
      return null;
    }
  }

  /* ---------- Board & Sub-Tab Switching ---------- */

  function switchBoard(board) {
    sh.board = board;
    document
      .querySelectorAll('#shBoardTabs .tab-btn')
      .forEach((b) => b.classList.toggle('active', b.dataset.shBoard === board));
    $('shBoardNevermore').classList.toggle('hidden', board !== 'nevermore');
    $('shBoardNewApi').classList.toggle('hidden', board !== 'newapi');

    if (sh.connected) {
      if (board === 'nevermore') loadCurrentNvTab();
      if (board === 'newapi') loadNewApiAll();
    }
  }

  function switchNvTab(tab) {
    sh.nvTab = tab;
    document
      .querySelectorAll('#shNvSubTabs .subtab-btn')
      .forEach((b) => b.classList.toggle('active', b.dataset.nvTab === tab));
    $('shNvPanelDashboard').classList.toggle('hidden', tab !== 'dashboard');
    $('shNvPanelBatch').classList.toggle('hidden', tab !== 'batch');
    $('shNvPanelSelfLogin').classList.toggle('hidden', tab !== 'selflogin');
    $('shNvPanelDeliveries').classList.toggle('hidden', tab !== 'deliveries');

    if (sh.connected) loadCurrentNvTab();
  }

  function switchNaTab(tab) {
    sh.naTab = tab;
    document
      .querySelectorAll('#shNaSubTabs .subtab-btn')
      .forEach((b) => b.classList.toggle('active', b.dataset.naTab === tab));
    $('shNaPanelDashboard').classList.toggle('hidden', tab !== 'dashboard');
    $('shNaPanelSubmit').classList.toggle('hidden', tab !== 'submit');

    if (sh.connected) {
      if (!sh.naData) loadNewApiAll();
      if (tab === 'submit') loadNewApiGroupSuggestions();
    }
  }

  /* ==================== Nevermore (Account) Board ==================== */

  function populateNvSelectors(opts) {
    sh.nvOptions = opts;
    const batches = opts?.batches || [];
    const templates = (opts?.templates || []).filter((t) => t.enabled !== false);

    const batchHtml = batches.length
      ? batches
          .map(
            (b) =>
              `<option value="${escapeHtml(b.id)}">${escapeHtml(b.display_name)}${
                b.commercial_type ? ` (${escapeHtml(b.commercial_type)})` : ''
              }</option>`,
          )
          .join('')
      : '<option value="">暂无可用批次</option>';

    const tplHtml = templates.length
      ? templates
          .map(
            (t) =>
              `<option value="${escapeHtml(t.template_key)}" data-rev="${t.revision ?? 0}" data-client-type="${escapeHtml(
                t.client_type || '',
              )}">${escapeHtml(t.name)} [${escapeHtml(t.client_type || t.kind || '-')}]</option>`,
          )
          .join('')
      : '<option value="">暂无可用模板</option>';

    ['shBatchId', 'shSlBatchId', 'shDelBatchId'].forEach((id) => {
      const sel = $(id);
      const prev = sel.value;
      sel.innerHTML = batchHtml;
      if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
    });

    ['shBatchTemplate', 'shSlTemplate', 'shDelTemplate'].forEach((id) => {
      const sel = $(id);
      const prev = sel.value;
      sel.innerHTML = tplHtml;
      if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
    });
  }

  function getSelectedTemplate(selectId) {
    const sel = $(selectId);
    const opt = sel.options[sel.selectedIndex];
    if (!opt || !opt.value) return null;
    return {
      template_key: opt.value,
      revision: Number(opt.dataset.rev || 0),
      client_type: opt.dataset.clientType || 'antigravity',
    };
  }

  async function loadNevermoreOptions(refresh = false) {
    try {
      const opts = await apiFetch(`/api/supplyhub/nevermore/options${refresh ? '?refresh=1' : ''}`);
      populateNvSelectors(opts);
    } catch (err) {
      showShAlert('warn', `加载 Nevermore 批次与模板失败：${err.message}`);
    }
  }

  function renderNvDashboard(dash) {
    const cap = dash.dashboard?.capacity || {};
    const capExtra = dash.capacity || {};
    const eff = cap.effective_full_quota_accounts || capExtra.effective_full_quota_accounts || {};
    const metrics = dash.metrics || {};

    $('shNvKpiAccounts').textContent = fmtNum(capExtra.total_accounts ?? cap.available_accounts ?? 0);
    $('shNvKpiAccountsSub').innerHTML = `
      <span>满配额总计 <strong>${fmtNum(eff.total ?? (Number(eff.fable || 0) + Number(eff.non_fable || 0)))}</strong></span>
      <span>非Fable <strong>${fmtNum(eff.non_fable ?? 0)}</strong></span>
    `;

    $('shNvKpiRpm').textContent = cap.current_rpm_display || `${fmtNum(cap.current_rpm ?? 0)} RPM`;
    $('shNvKpiRpmSub').innerHTML = `
      <span>可用 <strong>${fmtNum(cap.available_accounts ?? 0)}</strong></span>
      <span>冷却 <strong>${fmtNum(cap.cooling ?? 0)}</strong></span>
    `;

    $('shNvKpiSingle').textContent =
      cap.single_full_concurrency_display || fmtNum(cap.single_full_concurrency ?? 0);
    $('shNvKpiSingleSub').innerHTML = `
      <span>单号 RPM <strong>${escapeHtml(cap.single_full_rpm_display || fmtNum(cap.single_full_rpm ?? 0))}</strong></span>
    `;

    $('shNvKpiToday').textContent = fmtNum(metrics.today_requests ?? 0);
    $('shNvKpiTodaySub').innerHTML = `
      <span>今日 Token <strong>${fmtNum(metrics.today_tokens ?? 0)}</strong></span>
      ${metrics.usage_day ? `<span>统计日 ${escapeHtml(metrics.usage_day)}</span>` : ''}
    `;
  }

  function renderNvAccounts(res) {
    const items = res.items || [];
    sh.nvTotal = Number(res.total ?? items.length);
    const limit = Number($('shNvAccLimit').value || 20);
    const curPage = Math.floor(sh.nvOffset / limit) + 1;
    const totalPages = Math.max(1, Math.ceil(sh.nvTotal / limit));

    $('shNvAccMeta').textContent = `共 ${sh.nvTotal} 个账号`;
    $('shNvPageInfo').textContent = `第 ${curPage} / ${totalPages} 页（共 ${sh.nvTotal} 条）`;
    $('shNvPrevBtn').disabled = sh.nvOffset <= 0;
    $('shNvNextBtn').disabled = sh.nvOffset + limit >= sh.nvTotal;

    const tbody = $('shNvAccBody');
    if (!items.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">当前条件下暂无账号</td></tr>';
      return;
    }

    tbody.innerHTML = items
      .map((a) => {
        const type = a.client_type || a.clientType || '-';
        const statusText = a.status_label || a.statusLabel || a.status || '-';
        let badgeCls = 'muted';
        const stLower = String(a.status || '').toLowerCase();
        if (stLower.includes('ready') || stLower.includes('active') || stLower.includes('normal')) badgeCls = 'ok';
        else if (stLower.includes('ban') || stLower.includes('fail') || stLower.includes('error')) badgeCls = 'err';
        else if (stLower.includes('cool') || stLower.includes('limit') || stLower.includes('auth')) badgeCls = 'warn';

        const amt = a.amounts || {};
        const p5h = amt.current5hPercent ?? amt.gemini5hPercent ?? amt.external5hPercent;
        const p7d = amt.currentWeekPercent ?? amt.geminiWeekPercent ?? amt.externalWeekPercent;
        const load = a.load || {};
        const usageParts = [];
        if (p5h !== undefined && p5h !== null) usageParts.push(renderQuotaBar('5h 用量', p5h));
        if (p7d !== undefined && p7d !== null) usageParts.push(renderQuotaBar('7d 用量', p7d));
        if (load.rpm !== undefined || load.concurrency !== undefined) {
          usageParts.push(
            `<div class="acc-meta nowrap" style="margin-top:4px;">RPM ${fmtNum(load.rpm ?? 0)} · 并发 ${load.concurrency ?? 0}/${load.maxConcurrency ?? a.max_concurrency ?? '-'}</div>`,
          );
        }

        return `
        <tr>
          <td>
            <div class="acc-name">${escapeHtml(a.display_name || a.email || a.account_id || a.id)}</div>
            ${a.email && a.display_name ? `<div class="acc-meta">${escapeHtml(a.email)}</div>` : ''}
            <div class="acc-meta">ID: ${escapeHtml(String(a.account_id || a.id || '').slice(0, 14))}</div>
          </td>
          <td class="nowrap">
            <span class="badge blue">${escapeHtml(type)}</span>
            ${a.batch ? `<div class="acc-meta" style="margin-top:3px;">${escapeHtml(typeof a.batch === 'string' ? a.batch : a.batch.name || a.batch.code || a.batch.id || '')}</div>` : ''}
          </td>
          <td class="nowrap">
            <span class="badge ${badgeCls}">${escapeHtml(statusText)}</span>
            ${a.scheduling_status ? `<div class="acc-meta" style="margin-top:3px;">${escapeHtml(a.scheduling_status)}</div>` : ''}
          </td>
          <td>${usageParts.length ? usageParts.join('') : '<span class="acc-meta">暂无用量</span>'}</td>
          <td class="nowrap">
            <div>本期: <strong>${fmtMoney(amt.recordedCost ?? 0, 'USD')}</strong></div>
            <div class="acc-meta">累计: ${fmtMoney(amt.lifetimeRecordedCost ?? 0, 'USD')}</div>
          </td>
          <td class="nowrap"><span class="acc-meta">${escapeHtml(fmtTime(a.created_at || a.createdAt))}</span></td>
        </tr>`;
      })
      .join('');
  }

  async function loadNvDashboardAndAccounts() {
    const seq = ++sh.nvReqSeq;
    const limit = Number($('shNvAccLimit').value || 20);
    const qs = new URLSearchParams({
      limit: String(limit),
      offset: String(sh.nvOffset),
      include_amounts: '1',
    });
    const q = $('shNvAccSearch').value.trim();
    const ct = $('shNvAccType').value;
    const st = $('shNvAccStatus').value.trim();
    if (q) qs.set('q', q);
    if (ct) qs.set('client_type', ct);
    if (st) qs.set('status', st);

    try {
      const [dash, accs] = await Promise.all([
        apiFetch('/api/supplyhub/nevermore/dashboard'),
        apiFetch(`/api/supplyhub/nevermore/accounts?${qs.toString()}`),
      ]);
      if (seq !== sh.nvReqSeq) return;
      renderNvDashboard(dash);
      renderNvAccounts(accs);
    } catch (err) {
      showShAlert('err', `加载 Nevermore 数据失败：${err.message}`);
    }
  }

  /* ---------- Nevermore Batch Jobs ---------- */

  function parseNevermoreBatchAccounts(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) return { items: [], jsonText: '' };

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return { items: parsed, jsonText: JSON.stringify(parsed) };
        }
      } catch {
        // Fallback to line parsing
      }
    }

    const items = [];
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const parts = line.includes('----')
        ? line.split('----')
        : line.includes('|')
          ? line.split('|')
          : line.includes('\t')
            ? line.split('\t')
            : [line];
      const cleaned = parts.map((p) => p.trim());
      if (cleaned.length >= 2) {
        const obj = { email: cleaned[0], refresh_token: cleaned[1] };
        if (cleaned[2]) obj.proxy_url = cleaned[2];
        items.push(obj);
      } else {
        items.push({ email: '', refresh_token: cleaned[0] });
      }
    }
    return { items, jsonText: JSON.stringify(items) };
  }

  function updateShBatchCount() {
    const { items } = parseNevermoreBatchAccounts($('shBatchAccountsText').value);
    $('shBatchCountHint').textContent = `当前已解析 ${items.length} 条账号`;
  }

  async function loadBatchJobs() {
    try {
      const res = await apiFetch('/api/supplyhub/nevermore/batch-jobs?limit=20&offset=0');
      const items = res?.items || [];
      const tbody = $('shBatchJobsBody');
      if (!items.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">暂无批量任务</td></tr>';
        return;
      }
      tbody.innerHTML = items
        .map((j) => {
          const st = j.state || j.status || '-';
          const isRunning = /run|pend|queue|proc/i.test(st);
          return `
          <tr>
            <td>
              <div class="acc-name">${escapeHtml(j.source_name || j.name || j.title || j.id)}</div>
              <div class="acc-meta">ID: ${escapeHtml(String(j.id).slice(0, 14))}</div>
            </td>
            <td class="nowrap">
              <span class="badge blue">${escapeHtml(j.client_type || '-')}</span>
              <div class="acc-meta" style="margin-top:3px;">${escapeHtml(j.batch_name || j.batchName || j.batch_id || j.batchId || '-')}</div>
            </td>
            <td class="nowrap"><span class="badge ${isRunning ? 'warn' : /fail|err|stop/i.test(st) ? 'err' : 'ok'}">${escapeHtml(st)}</span></td>
            <td class="nowrap">${j.total ?? '-'} / <strong style="color:#047857">${j.completed ?? 0}</strong> / <strong style="color:#b91c1c">${j.failed ?? 0}</strong></td>
            <td class="nowrap"><span class="acc-meta">${escapeHtml(fmtTime(j.created_at || j.createdAt))}</span></td>
            <td class="nowrap">
              <button class="btn btn-secondary btn-xs" type="button" data-sh-job-rows="${escapeHtml(j.id)}" data-sh-job-name="${escapeHtml(j.source_name || j.name || j.id)}">查看明细</button>
              ${isRunning ? `<button class="btn btn-danger btn-xs" type="button" data-sh-job-stop="${escapeHtml(j.id)}">停止</button>` : ''}
            </td>
          </tr>`;
        })
        .join('');
    } catch (err) {
      showShAlert('err', `加载批量任务列表失败：${err.message}`);
    }
  }

  /* ---------- Nevermore Deliveries & RT Extractor ---------- */

  async function loadDeliveries() {
    try {
      const res = await apiFetch('/api/supplyhub/nevermore/deliveries?limit=20&offset=0');
      const items = res?.items || [];
      const tbody = $('shDelListBody');
      if (!items.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-state">暂无交付单</td></tr>';
        return;
      }
      tbody.innerHTML = items
        .map(
          (d) => `
        <tr>
          <td class="acc-name">${escapeHtml(d.account_identifier || d.id)}</td>
          <td class="nowrap">
            <span class="badge blue">${escapeHtml(d.client_type || '-')}</span>
            <div class="acc-meta">${escapeHtml(d.batch_name || d.batch_code || d.batch_id || '-')}</div>
          </td>
          <td class="nowrap"><span class="badge muted">${escapeHtml(d.state_label || d.stateLabel || d.status_label || d.state || d.status || '-')}</span></td>
          <td><span class="acc-meta">${escapeHtml(d.message || d.error || d.reason || '-')}</span></td>
          <td class="nowrap"><span class="acc-meta">${escapeHtml(fmtTime(d.created_at || d.createdAt))}</span></td>
        </tr>`,
        )
        .join('');
    } catch (err) {
      showShAlert('err', `加载交付单列表失败：${err.message}`);
    }
  }

  async function loadRtRecords() {
    try {
      const res = await apiFetch('/api/supplyhub/rt-extractor/records');
      const items = Array.isArray(res) ? res : res?.items || [];
      if (!items.length) {
        $('shRtRecordsWrap').innerHTML = '<div class="hint">暂无历史提取记录</div>';
        return;
      }
      $('shRtRecordsWrap').innerHTML = `<pre class="pre-json">${escapeHtml(
        JSON.stringify(items.slice(0, 10), null, 2),
      )}</pre>`;
    } catch (err) {
      $('shRtRecordsWrap').innerHTML = `<div class="hint">读取记录失败：${escapeHtml(err.message)}</div>`;
    }
  }

  async function loadCurrentNvTab() {
    if (!sh.nvOptions) {
      await loadNevermoreOptions(false);
    }
    if (sh.nvTab === 'dashboard') {
      await loadNvDashboardAndAccounts();
    } else if (sh.nvTab === 'batch') {
      await loadBatchJobs();
    } else if (sh.nvTab === 'deliveries') {
      await loadDeliveries();
    } else if (sh.nvTab === 'selflogin') {
      await loadRtRecords();
    }
  }

  /* ==================== API KEY (newapi) Board ==================== */

  function renderNewApiAll(data) {
    sh.naData = data;
    const cards = data.overview?.cards || [];
    const sites = data.sites?.items || [];
    const channels = data.channels?.items || [];
    const resources = data.resources?.items || [];
    const tasks = data.tasks?.items || [];
    const usageItems = data.usage?.items || [];

    const totalReq = usageItems.reduce((s, u) => s + Number(u.requests || 0), 0);
    const totalTokens = usageItems.reduce((s, u) => s + Number(u.tokens || 0), 0);
    const totalAmount = usageItems.reduce((s, u) => s + Number(u.amount || 0), 0);
    const totalErr = usageItems.reduce((s, u) => s + Number(u.errors || 0), 0);
    const currency = usageItems[0]?.currency || 'USD';

    const siteList = cards.length ? cards : sites;
    $('shNaKpiSites').textContent = fmtNum(siteList.length);
    $('shNaKpiSitesSub').innerHTML = `<span>已配置站点 <strong>${sites.length}</strong> · 概览卡片 <strong>${cards.length}</strong></span>`;

    const enabledCh = channels.filter((c) => c.remote_status === 1 || String(c.remote_status).toLowerCase() === 'enabled').length;
    $('shNaKpiChannels').textContent = fmtNum(channels.length);
    $('shNaKpiChannelsSub').innerHTML = `<span>已启用 <strong>${enabledCh}</strong> · 总数 <strong>${channels.length}</strong></span>`;

    $('shNaKpiResources').textContent = fmtNum(resources.length);
    const monthFee = resources.reduce((s, r) => s + Number(r.fee?.amount_month || 0), 0);
    $('shNaKpiResourcesSub').innerHTML = `<span>本月预估费用 <strong>${fmtMoneyFixed(monthFee, resources[0]?.fee?.currency || currency)}</strong></span>`;

    $('shNaKpiUsage').textContent = fmtNum(totalReq);
    $('shNaKpiUsageSub').innerHTML = `
      <span>Token <strong>${fmtNum(totalTokens)}</strong></span>
      <span>消耗 <strong>${fmtMoneyFixed(totalAmount, currency)}</strong></span>
      <span>错误 <strong>${fmtNum(totalErr)}</strong></span>
    `;

    // Populate site selector in Submit API Key form
    const siteSel = $('shResSiteId');
    const prevSite = siteSel.value;
    const selectableSites = sites.length ? sites : cards;
    siteSel.innerHTML = selectableSites.length
      ? selectableSites
          .map(
            (s) =>
              `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name || s.short_name || s.id)} (${escapeHtml(
                s.short_name || s.id,
              )})</option>`,
          )
          .join('')
      : '<option value="">暂无可用站点</option>';
    if (prevSite && [...siteSel.options].some((o) => o.value === prevSite)) {
      siteSel.value = prevSite;
    }

    // Sites overview table
    $('shNaSitesMeta').textContent = `共 ${siteList.length} 个站点`;
    $('shNaSitesBody').innerHTML = siteList.length
      ? siteList
          .map((s) => {
            const protos = Array.isArray(s.protocols) ? s.protocols.join(', ') : '';
            const rpm = s.metrics?.rpm;
            const tpm = s.metrics?.tpm;
            const req24 = s.usage24h?.requests;
            const canApply = s.eligibility?.can_apply;
            return `
            <tr>
              <td>
                <div class="acc-name">${escapeHtml(s.name || s.short_name || s.id)}</div>
                <div class="acc-meta">${escapeHtml(s.short_name || '')} ${s.base_url ? `· ${escapeHtml(s.base_url)}` : ''}</div>
              </td>
              <td>
                <span class="badge muted">${escapeHtml(s.edition || s.version_label || '-')}</span>
                ${protos ? `<div class="acc-meta" style="margin-top:3px;">${escapeHtml(protos)}</div>` : ''}
              </td>
              <td class="nowrap">${rpm !== undefined ? `${fmtNum(rpm)} / ${fmtNum(tpm ?? 0)}` : '-'}</td>
              <td class="nowrap">${req24 !== undefined ? fmtNum(req24) : '-'}</td>
              <td>
                ${canApply !== undefined ? `<span class="badge ${canApply ? 'ok' : 'warn'}">${canApply ? '可供应' : '受限'}</span>` : ''}
                ${s.billing?.label ? `<div class="acc-meta" style="margin-top:3px;">${escapeHtml(s.billing.label)}</div>` : ''}
              </td>
              <td class="nowrap">
                <button class="btn btn-secondary btn-xs" type="button" data-sh-site-test="${escapeHtml(s.id)}">测速</button>
              </td>
            </tr>`;
          })
          .join('')
      : '<tr><td colspan="6" class="empty-state">暂无站点数据</td></tr>';

    // Channels table
    $('shNaChannelsMeta').textContent = `共 ${channels.length} 个渠道`;
    $('shNaChannelsBody').innerHTML = channels.length
      ? channels
          .map((c) => {
            const cur = c.usage_currency || c.fee?.currency || 'USD';
            return `
            <tr>
              <td>
                <div class="acc-name">${escapeHtml(c.remote_name || c.resource_name || c.id)}</div>
                <div class="acc-meta">资源: ${escapeHtml(c.resource_name || '-')} · 远端ID: ${escapeHtml(c.remote_channel_id ?? '-')}</div>
              </td>
              <td class="nowrap">
                <span class="badge blue">${escapeHtml(c.site_short || c.site_name || c.site_id || '-')}</span>
                <div class="acc-meta" style="margin-top:3px;">v${c.active_version ?? '-'} / 目标 v${c.desired_version ?? '-'}</div>
              </td>
              <td class="nowrap">
                <span class="badge muted">审:${escapeHtml(c.review_status || '-')}</span>
                <span class="badge ${String(c.sync_status).includes('sync') || c.sync_status === 'ok' ? 'ok' : 'warn'}">同:${escapeHtml(c.sync_status || '-')}</span>
                <span class="badge muted">远:${escapeHtml(c.remote_status ?? '-')}</span>
              </td>
              <td class="nowrap">
                <div>已用: <strong>${fmtMoney(c.used_amount ?? 0, cur)}</strong></div>
                <div class="acc-meta">本月: ${fmtMoney(c.fee?.amount_month ?? 0, cur)}</div>
              </td>
              <td>
                <div class="actions-cell">
                  <button class="btn btn-secondary btn-xs" type="button" data-sh-ch-action="probe" data-id="${escapeHtml(c.id)}">探测</button>
                  <button class="btn btn-secondary btn-xs" type="button" data-sh-ch-action="enable" data-id="${escapeHtml(c.id)}">启用</button>
                  <button class="btn btn-danger btn-xs" type="button" data-sh-ch-action="disable" data-id="${escapeHtml(c.id)}">禁用</button>
                </div>
              </td>
            </tr>`;
          })
          .join('')
      : '<tr><td colspan="5" class="empty-state">暂无渠道</td></tr>';

    // Tasks table
    $('shNaTasksMeta').textContent = `最近 ${tasks.length} 条任务`;
    $('shNaTasksBody').innerHTML = tasks.length
      ? tasks
          .slice(0, 20)
          .map(
            (t) => `
          <tr>
            <td class="nowrap"><strong>${escapeHtml(t.operation || '-')}</strong> <span class="acc-meta">v${t.version ?? '-'}</span></td>
            <td class="nowrap">${escapeHtml(t.channel_name || '-')} <span class="badge blue">${escapeHtml(t.site_short || '-')}</span></td>
            <td class="nowrap">
              <span class="badge ${/fail|err/i.test(t.status || '') ? 'err' : /ok|done|succ/i.test(t.status || '') ? 'ok' : 'warn'}">${escapeHtml(t.status || '-')}</span>
              <span class="acc-meta">(${t.attempts ?? 0}次)</span>
            </td>
            <td><span class="acc-meta">${escapeHtml(t.error_message || t.error_code || '-')}</span></td>
            <td class="nowrap">
              ${t.retryable ? `<button class="btn btn-secondary btn-xs" type="button" data-sh-task-retry="${escapeHtml(t.id)}">重试</button>` : '-'}
            </td>
          </tr>`,
          )
          .join('')
      : '<tr><td colspan="5" class="empty-state">暂无同步任务</td></tr>';

    // Resources table (in Submit tab)
    $('shNaResMeta').textContent = `共 ${resources.length} 个资源`;
    $('shNaResBody').innerHTML = resources.length
      ? resources
          .map((r) => {
            const latest = Array.isArray(r.versions) && r.versions.length ? r.versions[0] : {};
            const bound = Array.isArray(r.binding_sites)
              ? r.binding_sites.map((b) => b.short_name || b.site_name || b.site_id).join(', ')
              : '-';
            const cur = r.fee?.currency || 'USD';
            return `
            <tr>
              <td>
                <div class="acc-name">${escapeHtml(r.name || r.id)}</div>
                <div class="acc-meta">${escapeHtml(r.status || '')}</div>
              </td>
              <td class="nowrap">
                <span class="badge blue">${escapeHtml(latest.protocol || '-')}</span>
                <div class="acc-meta">${escapeHtml(latest.channel_group || 'default')}</div>
              </td>
              <td>
                <div>v${r.latest_version ?? '-'}</div>
                <div class="acc-meta">${escapeHtml(bound)}</div>
              </td>
              <td class="nowrap">
                <div>本月: <strong>${fmtMoney(r.fee?.amount_month ?? 0, cur)}</strong></div>
                <div class="acc-meta">累计: ${fmtMoney(r.fee?.amount_total ?? 0, cur)}</div>
              </td>
              <td class="nowrap"><span class="acc-meta">${escapeHtml(fmtTime(r.updated_at || r.created_at))}</span></td>
            </tr>`;
          })
          .join('')
      : '<tr><td colspan="5" class="empty-state">暂无资源</td></tr>';

    $('shNaUpdatedAt').textContent = `最近更新：${new Date().toLocaleTimeString()}`;
  }

  async function loadNewApiAll() {
    const hours = $('shNaHours').value || '24';
    try {
      const data = await apiFetch(`/api/supplyhub/newapi/dashboard?hours=${encodeURIComponent(hours)}`);
      renderNewApiAll(data);
    } catch (err) {
      showShAlert('err', `加载 API KEY 渠道数据失败：${err.message}`);
    }
  }

  async function loadNewApiGroupSuggestions() {
    const protocol = $('shResProtocol').value || 'openai';
    $('shResAzureWrap').classList.toggle('hidden', protocol !== 'azure');
    if (!sh.connected) return;
    try {
      const res = await apiFetch(`/api/supplyhub/newapi/options?protocol=${encodeURIComponent(protocol)}`);
      const groups = res?.groups || [];
      $('shResGroupSuggestions').innerHTML = groups
        .map((g) => `<option value="${escapeHtml(g)}"></option>`)
        .join('');
    } catch {
      // Non-fatal
    }
  }

  /* ==================== Event Bindings ==================== */

  $('shBoardTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sh-board]');
    if (!btn) return;
    showShAlert('', '');
    switchBoard(btn.dataset.shBoard);
  });

  $('shNvSubTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-nv-tab]');
    if (!btn) return;
    showShAlert('', '');
    switchNvTab(btn.dataset.nvTab);
  });

  $('shNaSubTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-na-tab]');
    if (!btn) return;
    showShAlert('', '');
    switchNaTab(btn.dataset.naTab);
  });

  $('shReconnectBtn').addEventListener('click', async () => {
    const btn = $('shReconnectBtn');
    btn.disabled = true;
    btn.textContent = '重连中...';
    showShAlert('', '');
    try {
      const status = await apiFetch('/api/supplyhub/reconnect', { method: 'POST' });
      renderShStatus(status);
      if (status.connected) {
        await loadNevermoreOptions(true);
        if (sh.board === 'nevermore') await loadCurrentNvTab();
        else await loadNewApiAll();
      }
    } catch (err) {
      renderShStatus({ configured: true, connected: false, error: err.message });
    } finally {
      btn.disabled = false;
      btn.textContent = '重连 Supply Hub';
    }
  });

  $('shRefreshAllBtn').addEventListener('click', async () => {
    showShAlert('', '');
    const st = await refreshShStatus(true);
    if (st?.connected) {
      if (sh.board === 'nevermore') await loadCurrentNvTab();
      else await loadNewApiAll();
    }
  });

  // Nevermore account filters & paging
  $('shNvAccQueryBtn').addEventListener('click', () => {
    sh.nvOffset = 0;
    loadNvDashboardAndAccounts();
  });
  $('shNvAccSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      sh.nvOffset = 0;
      loadNvDashboardAndAccounts();
    }
  });
  $('shNvAccType').addEventListener('change', () => {
    sh.nvOffset = 0;
    loadNvDashboardAndAccounts();
  });
  $('shNvAccLimit').addEventListener('change', () => {
    sh.nvOffset = 0;
    loadNvDashboardAndAccounts();
  });
  $('shNvPrevBtn').addEventListener('click', () => {
    const limit = Number($('shNvAccLimit').value || 20);
    sh.nvOffset = Math.max(0, sh.nvOffset - limit);
    loadNvDashboardAndAccounts();
  });
  $('shNvNextBtn').addEventListener('click', () => {
    const limit = Number($('shNvAccLimit').value || 20);
    sh.nvOffset += limit;
    loadNvDashboardAndAccounts();
  });

  // Nevermore batch jobs
  $('shNvReloadOptsBtn').addEventListener('click', () => loadNevermoreOptions(true));
  $('shBatchAccountsText').addEventListener('input', updateShBatchCount);
  $('shBatchJobsRefreshBtn').addEventListener('click', loadBatchJobs);

  $('shBatchPrecheckBtn').addEventListener('click', async () => {
    const { items, jsonText } = parseNevermoreBatchAccounts($('shBatchAccountsText').value);
    if (!items.length) {
      showShAlert('err', '请先粘贴批量账号列表');
      return;
    }
    const tpl = getSelectedTemplate('shBatchTemplate');
    const btn = $('shBatchPrecheckBtn');
    btn.disabled = true;
    btn.textContent = '预检中...';
    try {
      const res = await apiFetch('/api/supplyhub/nevermore/batch-jobs/precheck', {
        method: 'POST',
        body: JSON.stringify({
          accounts_text: jsonText,
          client_type: tpl?.client_type || 'antigravity',
        }),
      });
      const box = $('shBatchResultBox');
      box.classList.remove('hidden');
      box.innerHTML = `<div class="alert ok"><strong>预检完成</strong></div><pre class="pre-json">${escapeHtml(
        JSON.stringify(res, null, 2),
      )}</pre>`;
    } catch (err) {
      showShAlert('err', `预检失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '1. 预检 (Precheck)';
    }
  });

  $('shBatchSubmitBtn').addEventListener('click', async () => {
    const { items, jsonText } = parseNevermoreBatchAccounts($('shBatchAccountsText').value);
    const batch_id = $('shBatchId').value;
    const tpl = getSelectedTemplate('shBatchTemplate');
    if (!batch_id || !tpl) {
      showShAlert('err', '请先选择供应批次和客户端模板');
      return;
    }
    if (!items.length) {
      showShAlert('err', '批量账号列表不能为空');
      return;
    }
    const btn = $('shBatchSubmitBtn');
    btn.disabled = true;
    btn.textContent = '提交中...';
    showShAlert('', '');
    try {
      const res = await apiFetch('/api/supplyhub/nevermore/batch-jobs', {
        method: 'POST',
        body: JSON.stringify({
          batch_id,
          client_template: { template_key: tpl.template_key, revision: tpl.revision },
          concurrency: Number($('shBatchConcurrency').value || 3),
          clean_on_failure: $('shBatchCleanFail').checked,
          source_name: $('shBatchSourceName').value.trim(),
          accounts_text: jsonText,
          proxy_mode: $('shBatchProxyMode').value || undefined,
          proxy_country: $('shBatchProxyCountry').value.trim() || undefined,
        }),
      });
      const box = $('shBatchResultBox');
      box.classList.remove('hidden');
      box.innerHTML = `<div class="alert ok"><strong>批量导入任务已创建</strong></div><pre class="pre-json">${escapeHtml(
        JSON.stringify(res, null, 2),
      )}</pre>`;
      await loadBatchJobs();
    } catch (err) {
      showShAlert('err', `提交批量任务失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '2. 提交批量导入任务';
    }
  });

  $('shBatchJobsBody').addEventListener('click', async (e) => {
    const rowsBtn = e.target.closest('[data-sh-job-rows]');
    if (rowsBtn) {
      const id = rowsBtn.dataset.shJobRows;
      const name = rowsBtn.dataset.shJobName;
      try {
        const res = await apiFetch(`/api/supplyhub/nevermore/batch-jobs/${encodeURIComponent(id)}/rows`);
        const rows = res?.items || [];
        $('shBatchRowsTitle').textContent = `任务明细：${name}（共 ${rows.length} 行）`;
        $('shBatchRowsBody').innerHTML = rows.length
          ? rows
              .map(
                (r, idx) => `
              <tr>
                <td>${r.row ?? idx + 1}</td>
                <td>${escapeHtml(r.account_identifier || r.account || r.email || '-')}</td>
                <td class="nowrap"><span class="badge ${/fail|err/i.test(r.state || r.status || '') ? 'err' : 'ok'}">${escapeHtml(r.state || r.status || '-')}</span></td>
                <td><span class="acc-meta">${escapeHtml(r.message || r.error_message || r.error || r.reason || r.failure_reason || r.detail || '-')}</span></td>
              </tr>`,
              )
              .join('')
          : '<tr><td colspan="4" class="empty-state">暂无明细行</td></tr>';
        $('shBatchRowsWrap').classList.remove('hidden');
      } catch (err) {
        showShAlert('err', `获取任务明细失败：${err.message}`);
      }
      return;
    }

    const stopBtn = e.target.closest('[data-sh-job-stop]');
    if (stopBtn) {
      const id = stopBtn.dataset.shJobStop;
      try {
        await apiFetch(`/api/supplyhub/nevermore/batch-jobs/${encodeURIComponent(id)}/stop`, {
          method: 'POST',
        });
        showShAlert('ok', '已发送停止指令');
        await loadBatchJobs();
      } catch (err) {
        showShAlert('err', `停止任务失败：${err.message}`);
      }
    }
  });

  $('shBatchRowsCloseBtn').addEventListener('click', () => {
    $('shBatchRowsWrap').classList.add('hidden');
  });

  // Self-Login OAuth
  $('shSlStartBtn').addEventListener('click', async () => {
    const batch_id = $('shSlBatchId').value;
    const tpl = getSelectedTemplate('shSlTemplate');
    if (!batch_id || !tpl) {
      showShAlert('err', '请先选择供应批次与客户端模板');
      return;
    }
    const btn = $('shSlStartBtn');
    btn.disabled = true;
    btn.textContent = '启动中...';
    showShAlert('', '');
    try {
      const email = $('shSlIdentifier').value.trim();
      const agRt = $('shSlAgRt').value.trim();
      const payload = {
        batch_id,
        client_template: { template_key: tpl.template_key, revision: tpl.revision },
        account_identifier: email,
        proxy_mode: $('shSlProxyMode').value,
        proxy_url: $('shSlProxyUrl').value.trim() || undefined,
      };
      if (agRt) {
        payload.antigravity_account = { email, refresh_token: agRt };
      }
      const res = await apiFetch('/api/supplyhub/nevermore/self-login/start', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      sh.selfLoginId = res.delivery_id || res.id;
      $('shSlDeliveryId').textContent = sh.selfLoginId || '-';
      $('shSlStateText').textContent = res.state || '已创建，待授权';
      $('shSlFlowBox').classList.remove('hidden');
      $('shSlAbandonBtn').classList.remove('hidden');
      $('shSlAuthUrlWrap').classList.add('hidden');
      showShAlert('ok', `自助登录会话已创建 (delivery_id: ${sh.selfLoginId})`);
    } catch (err) {
      showShAlert('err', `启动自助登录失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '1. 创建自助登录会话 (Start)';
    }
  });

  $('shSlAuthStartBtn').addEventListener('click', async () => {
    if (!sh.selfLoginId) return;
    const btn = $('shSlAuthStartBtn');
    btn.disabled = true;
    btn.textContent = '获取中...';
    try {
      const res = await apiFetch(
        `/api/supplyhub/nevermore/self-login/${encodeURIComponent(sh.selfLoginId)}/auth-start`,
        { method: 'POST', body: JSON.stringify({ reauth: false }) },
      );
      sh.selfLoginAuthUrl = res.authorization_url || '';
      $('shSlAuthUrl').href = sh.selfLoginAuthUrl || '#';
      $('shSlAuthUrl').textContent = sh.selfLoginAuthUrl || '(未返回授权链接)';
      $('shSlAuthUrlWrap').classList.remove('hidden');
    } catch (err) {
      showShAlert('err', `获取授权链接失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '2. 获取 OAuth 授权链接';
    }
  });

  $('shSlCopyUrlBtn').addEventListener('click', () => {
    if (sh.selfLoginAuthUrl) copyText(sh.selfLoginAuthUrl, $('shSlCopyUrlBtn'));
  });

  $('shSlCallbackBtn').addEventListener('click', async () => {
    if (!sh.selfLoginId) return;
    const cb = $('shSlCallbackInput').value.trim();
    if (!cb) {
      showShAlert('err', '请粘贴回调链接或授权码');
      return;
    }
    const btn = $('shSlCallbackBtn');
    btn.disabled = true;
    btn.textContent = '提交中...';
    try {
      const res = await apiFetch(
        `/api/supplyhub/nevermore/self-login/${encodeURIComponent(sh.selfLoginId)}/callback`,
        { method: 'POST', body: JSON.stringify({ callback: cb, reauth: false }) },
      );
      $('shSlStateText').textContent = res.completed ? '已完成' : '已提交回调';
      showShAlert('ok', res.completed ? '自助登录已完成！' : '回调已提交，可点击“查询当前状态”确认结果');
    } catch (err) {
      showShAlert('err', `提交回调失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '提交回调完成登录';
    }
  });

  $('shSlStatusBtn').addEventListener('click', async () => {
    if (!sh.selfLoginId) return;
    try {
      const res = await apiFetch(
        `/api/supplyhub/nevermore/self-login/${encodeURIComponent(sh.selfLoginId)}/status`,
      );
      const label = res.label || res.state || res.self_login_state || '未知';
      $('shSlStateText').textContent = `${label}${res.reason ? ` (${res.reason})` : ''}`;
      showShAlert('ok', `当前状态：${label}${res.email ? ` · ${res.email}` : ''}`);
    } catch (err) {
      showShAlert('err', `查询状态失败：${err.message}`);
    }
  });

  $('shSlAbandonBtn').addEventListener('click', async () => {
    if (!sh.selfLoginId) return;
    try {
      await apiFetch(
        `/api/supplyhub/nevermore/self-login/${encodeURIComponent(sh.selfLoginId)}/abandon`,
        { method: 'POST' },
      );
    } catch {
      // ignore
    }
    sh.selfLoginId = null;
    $('shSlFlowBox').classList.add('hidden');
    $('shSlAbandonBtn').classList.add('hidden');
  });

  // Google RT Extractor
  $('shRtAuthUrlBtn').addEventListener('click', async () => {
    try {
      const res = await apiFetch('/api/supplyhub/rt-extractor/auth-url');
      const url = res.auth_url || res.authorize_url || res.url || '';
      $('shRtAuthUrl').href = url || '#';
      $('shRtAuthUrl').textContent = url || JSON.stringify(res);
      $('shRtBox').classList.remove('hidden');
    } catch (err) {
      showShAlert('err', `获取 Google 授权链接失败：${err.message}`);
    }
  });

  $('shRtExchangeBtn').addEventListener('click', async () => {
    const callback_url = $('shRtCallbackInput').value.trim();
    if (!callback_url) {
      showShAlert('err', '请粘贴回调链接');
      return;
    }
    try {
      const res = await apiFetch('/api/supplyhub/rt-extractor/exchange', {
        method: 'POST',
        body: JSON.stringify({ callback_url }),
      });
      $('shRtExchangeResult').innerHTML = `<pre class="pre-json">${escapeHtml(
        JSON.stringify(res, null, 2),
      )}</pre>`;
      await loadRtRecords();
    } catch (err) {
      showShAlert('err', `换取 RT 失败：${err.message}`);
    }
  });

  $('shRtRecordsBtn').addEventListener('click', loadRtRecords);

  // Deliveries
  $('shDelSubmitBtn').addEventListener('click', async () => {
    const batch_id = $('shDelBatchId').value;
    const tpl = getSelectedTemplate('shDelTemplate');
    const account_identifier = $('shDelIdentifier').value.trim();
    if (!batch_id || !tpl || !account_identifier) {
      showShAlert('err', '请填写供应批次、模板和账号标识');
      return;
    }
    const btn = $('shDelSubmitBtn');
    btn.disabled = true;
    btn.textContent = '提交中...';
    showShAlert('', '');
    try {
      await apiFetch('/api/supplyhub/nevermore/deliveries', {
        method: 'POST',
        body: JSON.stringify({
          batch_id,
          client_template: { template_key: tpl.template_key, revision: tpl.revision },
          account_identifier,
          materials: {
            password: $('shDelPassword').value.trim(),
            recovery_email: $('shDelRecovery').value.trim(),
            two_factor: $('shDelTwoFa').value.trim(),
            session_key: $('shDelSessionKey').value.trim(),
            proxy_material: $('shDelProxyMat').value.trim(),
            supplement: $('shDelSupplement').value.trim(),
          },
          submit: true,
        }),
      });
      $('shDelIdentifier').value = '';
      $('shDelPassword').value = '';
      showShAlert('ok', '交付单提交成功！');
      await loadDeliveries();
    } catch (err) {
      showShAlert('err', `提交交付单失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '提交交付单';
    }
  });

  $('shDelRefreshBtn').addEventListener('click', loadDeliveries);

  // API KEY (newapi) events
  $('shNaRefreshBtn').addEventListener('click', loadNewApiAll);
  $('shNaHours').addEventListener('change', loadNewApiAll);
  $('shResProtocol').addEventListener('change', loadNewApiGroupSuggestions);

  $('shNaSitesBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-sh-site-test]');
    if (!btn) return;
    const id = btn.dataset.shSiteTest;
    btn.disabled = true;
    btn.textContent = '测速中...';
    try {
      const res = await apiFetch(`/api/supplyhub/newapi/sites/${encodeURIComponent(id)}/test`, {
        method: 'POST',
      });
      showShAlert(
        res.ok !== false ? 'ok' : 'warn',
        `站点测速：${res.message || (res.ok ? '连通正常' : '失败')}${res.latency_ms ? ` (${res.latency_ms}ms)` : ''}`,
      );
    } catch (err) {
      showShAlert('err', `站点测速失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '测速';
    }
  });

  $('shNaChannelsBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-sh-ch-action]');
    if (!btn) return;
    const { shChAction: action, id } = btn.dataset;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = '处理中...';
    try {
      const res = await apiFetch(
        `/api/supplyhub/newapi/channels/${encodeURIComponent(id)}/${action}`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      if (action === 'probe') {
        showShAlert(
          res.ok !== false ? 'ok' : 'warn',
          `渠道探测${res.ok !== false ? '成功' : '失败'}：${res.message || '-'}${res.latency_ms ? ` (${res.latency_ms}ms)` : ''}`,
        );
      } else {
        showShAlert('ok', `已提交渠道 ${action === 'enable' ? '启用' : '禁用'} 指令`);
        await loadNewApiAll();
      }
    } catch (err) {
      showShAlert('err', `渠道操作失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  $('shNaTasksBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-sh-task-retry]');
    if (!btn) return;
    const id = btn.dataset.shTaskRetry;
    btn.disabled = true;
    try {
      await apiFetch(`/api/supplyhub/newapi/tasks/${encodeURIComponent(id)}/retry`, {
        method: 'POST',
      });
      showShAlert('ok', '任务已提交重试');
      await loadNewApiAll();
    } catch (err) {
      showShAlert('err', `重试失败：${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  $('shResSubmitBtn').addEventListener('click', async () => {
    const btn = $('shResSubmitBtn');
    btn.disabled = true;
    btn.textContent = '提交中...';
    showShAlert('', '');
    try {
      const res = await apiFetch('/api/supplyhub/newapi/resources', {
        method: 'POST',
        body: JSON.stringify({
          name: $('shResName').value.trim(),
          protocol: $('shResProtocol').value,
          channel_group: $('shResGroup').value.trim() || 'default',
          site_ids: [$('shResSiteId').value].filter(Boolean),
          secret: $('shResSecret').value.trim(),
          models: $('shResModels').value.trim(),
          azure_api_version: $('shResAzureVer').value.trim() || undefined,
          note: $('shResNote').value.trim() || undefined,
        }),
      });
      $('shResSecret').value = '';
      showShAlert('ok', `API Key 资源提交成功！${res?.channels?.length ? `已生成 ${res.channels.length} 个渠道` : ''}`);
      await loadNewApiAll();
    } catch (err) {
      showShAlert('err', `提交资源失败：${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '提交 API Key 资源';
    }
  });

  /* ---------- Entry Hook Called by app.js ---------- */

  window.onSupplyHubTabOpen = async () => {
    const status = await refreshShStatus(!sh.initialized);
    sh.initialized = true;
    if (status?.connected) {
      if (sh.board === 'nevermore') {
        await loadCurrentNvTab();
      } else {
        await loadNewApiAll();
      }
    }
  };
})();
