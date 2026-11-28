(() => {
  const API_PREFIX = '/v1';
  const STORAGE_LANG_KEY = 'aegis_workbench_lang';

  const I18N = {
    vi: {
      pageTitle: 'AegisLedger — Bảng Điều Khiển Kiểm Thử Sổ Cái Kép',
      subtitle: 'Sổ cái Kép · Khóa Bi quan ACID · Sandbox Chống Trùng Lặp',
      healthChecking: 'Đang kiểm tra...',
      healthConnected: (ms) => `Đã kết nối (${ms}ms)`,
      healthDisconnected: 'Mất kết nối',
      totalDebits: 'Tổng Nợ (Debits)',
      totalCredits: 'Tổng Có (Credits)',
      balanced: 'CÂN BẰNG (BALANCED)',
      imbalanced: 'LỆCH SỔ (IMBALANCED)',
      syncBtn: '↻ Đồng bộ',
      sec1Title: '1. Quản lý Tài khoản & Kiểm toán Cân đối',
      sec1Desc: 'Quản lý hệ thống tài khoản, kiểm tra số dư thực tế hoặc khởi tạo nhanh 4 tài khoản mẫu.',
      seedDemoBtn: '⚡ Khởi tạo 4 Tài khoản Mẫu (1-Click)',
      lblCode: 'Mã TK',
      lblAccName: 'Tên tài khoản',
      lblType: 'Loại',
      lblCurrency: 'Tiền tệ',
      lblInitial: 'Số dư đầu (đơn vị nhỏ nhất)',
      lblAllowNeg: 'Cho phép số dư âm',
      createAccBtn: '+ Tạo Tài khoản',
      thCode: 'Mã',
      thName: 'Tên tài khoản',
      thType: 'Loại',
      thCurrency: 'Tiền tệ',
      thBalance: 'Số dư',
      thMinor: 'Đơn vị nhỏ nhất',
      thStatus: 'Trạng thái / Ver',
      thActions: 'Thao tác',
      noAccounts: 'Chưa có tài khoản nào. Hãy bấm "Khởi tạo 4 Tài khoản Mẫu (1-Click)" để bắt đầu.',
      getBalanceBtn: 'GET số dư',
      sec2Title: '2. Trình Tạo Giao dịch Ghi sổ kép & 3. Bộ Test Idempotency',
      sec2Desc: 'Tạo bút toán nhiều chân, cố tình bắn dữ liệu lỗi và kiểm chứng chống trừ tiền lặp / xung đột payload.',
      presetsLbl: 'Mẫu nhanh:',
      preset2Leg: '⇄ Chuyển tiền thường (2 chân)',
      preset3Leg: '✂ Chuyển tiền tách phí sàn (3 chân)',
      faultLbl: 'Bắn dữ liệu lỗi:',
      faultUnbalanced: '⚠ Lệch Nợ/Có',
      faultNegative: '⚠ Số tiền âm',
      faultOverdraft: '⚠ Vượt quá số dư',
      faultCurrency: '⚠ Khác tiền tệ',
      lblTxDesc: 'Mô tả giao dịch',
      lblIdempKey: 'Header Idempotency-Key',
      newUuidBtn: 'Tạo UUID',
      addLegBtn: '+ Thêm dòng bút toán',
      postTxBtn: 'Ghi sổ Giao dịch →',
      legAmountPlaceholder: 'Số tiền (minor)',
      legMemoPlaceholder: 'Ghi chú bút toán',
      builderChip: (d, c) => `Nợ: ${d} | Có: ${c}`,
      idempBadge: 'Khu vực 3 · Kiểm thử Idempotency',
      idempEmptyHint: 'Gửi 1 giao dịch thành công để mở khóa 2 nút test Replay & Payload Conflict.',
      idempLastSummary: (key, txId) =>
        `Key gần nhất: <code class="mono">${escapeHtml(key)}</code> · TxID: <code class="mono">${escapeHtml(txId)}</code>`,
      replayBtn: '↻ Bắn lại đúng Key & Payload (Replay Test)',
      conflictBtn: '⚡ Bắn lại đúng Key nhưng ĐỔI số tiền (Conflict Test)',
      sec4Title: '4. Bộ Test Bắn Song Song (Chống Race Condition & Deadlock)',
      sec4Desc: 'Gửi đồng thời nhiều request qua Promise.all để kiểm chứng Pessimistic Lock & thứ tự khóa tài khoản.',
      lblSrcAcc: 'Tài khoản nguồn (Rút/Ghi Nợ)',
      lblDstAcc: 'Tài khoản đích (Nhận/Ghi Có)',
      lblConcAmt: 'Số tiền / Request (minor)',
      lblConcCount: 'Số Request song song',
      btnDoubleSpend: '🔥 Kịch bản 1: Tấn công Double-Spend (Rút tiền vượt số dư đồng thời)',
      btnDeadlock: '🔀 Kịch bản 2: Chuyển chéo A ↔ B Song Song (Chống Deadlock)',
      distinctAccountsAlert: 'Vui lòng chọn 2 tài khoản Nguồn và Đích khác nhau.',
      dsTitle: 'Kết quả Kịch bản 1: Tấn công Double-Spend',
      dsPass: (bal, minor) => `ĐẠT — Số dư cuối tài khoản nguồn là ${bal} (${minor} minor units). Tuyệt đối không âm & 0 lỗi 500!`,
      dsFail: 'THẤT BẠI — Phát hiện số dư âm hoặc lỗi hệ thống!',
      dlTitle: 'Kết quả Kịch bản 2: Chuyển chéo A ↔ B Song Song',
      dlPass: (sum) => `ĐẠT — 0 Deadlock, 0 lỗi 500! Bảo toàn dòng tiền: Tổng A + B = ${sum} trước và sau giao dịch.`,
      dlFail: 'THẤT BẠI — Sai lệch tổng tiền hoặc phát sinh lỗi server!',
      statTotalConc: 'Tổng bắn song song',
      statCreated: '201 Thành công',
      statInsuf: '422 Không đủ số dư',
      stat4xx: '4xx Bị chặn hợp lệ',
      statOther: 'Lỗi khác / 5xx',
      statDeadlocks: 'Deadlocks / 5xx',
      statSrcBefore: 'Nguồn trước',
      statSrcAfter: 'Nguồn sau',
      statSumBefore: 'Tổng (A+B) trước',
      statSumAfter: 'Tổng (A+B) sau',
      sec5Title: '5. Sổ cái Giao dịch & Kiểm thử Đảo Bút toán (Reversal)',
      sec5Desc: 'Xem nhật ký bút toán bất biến (append-only), tạo bút toán đảo ngược và test chặn Double Reversal.',
      refreshJournalBtn: '↻ Tải lại Sổ cái',
      noTxs: 'Chưa có giao dịch nào được ghi nhận.',
      btnReverse: '↩ Đảo giao dịch (Reverse)',
      btnReverseAgain: '⚡ Test Reverse lần 2 (Double Reversal)',
      btnReverseReversal: '⚡ Test Reverse bút toán đảo',
      thAccount: 'Tài khoản',
      thDirection: 'Chiều',
      thAmount: 'Số tiền',
      thMemo: 'Diễn giải',
      sec6Title: '6. Khung Soi HTTP & Audit Trực tiếp',
      sec6Desc: 'Theo dõi Headers, Request JSON, HTTP Status và Latency (ms) theo thời gian thực',
      clearBtn: 'Xóa log',
      inspectorEmpty: 'Thực hiện thao tác bất kỳ bên trái để soi request/response HTTP.',
      historyTitle: 'Lịch sử Request',
      reqHeaders: 'Request Headers',
      reqJson: 'Request JSON',
      resJson: 'Response JSON',
      noBody: '(không có body)',
      preset2Desc: 'Chuyển tiền P2P: User A -> User B ($100.00)',
      preset3Desc: 'Chuyển tiền kèm tách phí sàn 2% ($100.00)',
    },
    en: {
      pageTitle: 'AegisLedger — Double-Entry Financial Workbench',
      subtitle: 'Double-Entry Bookkeeping · ACID Pessimistic Locking · Idempotent Sandbox',
      healthChecking: 'Checking...',
      healthConnected: (ms) => `Connected (${ms}ms)`,
      healthDisconnected: 'Disconnected',
      totalDebits: 'Total Debits',
      totalCredits: 'Total Credits',
      balanced: 'BALANCED',
      imbalanced: 'IMBALANCED',
      syncBtn: '↻ Sync State',
      sec1Title: '1. Accounts & Trial Balance',
      sec1Desc: 'Manage Chart of Accounts, inspect balances, or seed a balanced 4-account fintech demo setup.',
      seedDemoBtn: '⚡ Seed Demo Accounts (1-Click)',
      lblCode: 'Code',
      lblAccName: 'Account Name',
      lblType: 'Type',
      lblCurrency: 'Currency',
      lblInitial: 'Initial (minor units)',
      lblAllowNeg: 'Allow Overdraft',
      createAccBtn: '+ Create Account',
      thCode: 'Code',
      thName: 'Name',
      thType: 'Type',
      thCurrency: 'Currency',
      thBalance: 'Balance',
      thMinor: 'Minor Units',
      thStatus: 'Status / Ver',
      thActions: 'Actions',
      noAccounts: 'No accounts yet. Click "Seed Demo Accounts (1-Click)" to start.',
      getBalanceBtn: 'GET balance',
      sec2Title: '2. Double-Entry Transaction Lab & 3. Idempotency Tester',
      sec2Desc: 'Build multi-leg transactions, trigger domain fault injections, and verify idempotency replay/conflict.',
      presetsLbl: 'Presets:',
      preset2Leg: '⇄ Standard Transfer (2-Leg)',
      preset3Leg: '✂ Fee-Split Transfer (3-Leg)',
      faultLbl: 'Fault Injection:',
      faultUnbalanced: '⚠ Unbalanced',
      faultNegative: '⚠ Negative Amount',
      faultOverdraft: '⚠ Overdraft',
      faultCurrency: '⚠ Currency Mismatch',
      lblTxDesc: 'Transaction Description',
      lblIdempKey: 'Idempotency-Key Header',
      newUuidBtn: 'New UUID',
      addLegBtn: '+ Add Entry Leg',
      postTxBtn: 'Post Transaction →',
      legAmountPlaceholder: 'Amount (minor)',
      legMemoPlaceholder: 'Leg memo (optional)',
      builderChip: (d, c) => `Debits: ${d} | Credits: ${c}`,
      idempBadge: 'Section 3 · Idempotency Lab',
      idempEmptyHint: 'Post a transaction above to unlock 1-click Replay & Payload Conflict tests.',
      idempLastSummary: (key, txId) =>
        `Last Key: <code class="mono">${escapeHtml(key)}</code> · TxID: <code class="mono">${escapeHtml(txId)}</code>`,
      replayBtn: '↻ Replay Same Key & Payload',
      conflictBtn: '⚡ Reuse Same Key with Mutated Amount (Conflict Test)',
      sec4Title: '4. Concurrency, Race-Condition & Deadlock Stress Tester',
      sec4Desc: 'Fire parallel requests via Promise.all to verify pessimistic row locks and canonical lock ordering.',
      lblSrcAcc: 'Source Account (Debit/Withdraw)',
      lblDstAcc: 'Destination Account (Credit/Receive)',
      lblConcAmt: 'Amount / Req (minor units)',
      lblConcCount: 'Concurrent Requests',
      btnDoubleSpend: '🔥 Scenario 1: Double-Spend Attack (N Withdrawals vs Balance)',
      btnDeadlock: '🔀 Scenario 2: Deadlock Cross-Transfer (A → B & B → A Parallel)',
      distinctAccountsAlert: 'Please select two distinct accounts (Source and Destination).',
      dsTitle: 'Scenario 1: Double-Spend Attack Results',
      dsPass: (bal, minor) => `PASSED — Final source balance is ${bal} (${minor} minor units). Zero negative balance & zero 500s!`,
      dsFail: 'FAILED — Negative balance or unexpected error occurred!',
      dlTitle: 'Scenario 2: Deadlock Cross-Transfer (A ↔ B) Results',
      dlPass: (sum) => `PASSED — 0 Deadlocks, 0 Server Errors! Conservation of money verified: A + B = ${sum} before & after.`,
      dlFail: 'FAILED — Conservation mismatch or server error detected!',
      statTotalConc: 'Total Concurrent',
      statCreated: '201 Created',
      statInsuf: '422 InsufficientFunds',
      stat4xx: '4xx Rejected',
      statOther: 'Other / 5xx',
      statDeadlocks: 'Deadlocks / 5xx',
      statSrcBefore: 'Source Before',
      statSrcAfter: 'Source After',
      statSumBefore: 'Sum (A+B) Before',
      statSumAfter: 'Sum (A+B) After',
      sec5Title: '5. Transaction Journal & Append-Only Reversal Lab',
      sec5Desc: 'Audit immutable journal lines, issue mirror reversals, and test Double Reversal protection.',
      refreshJournalBtn: '↻ Refresh Journal',
      noTxs: 'No transactions recorded yet.',
      btnReverse: '↩ Reverse Transaction',
      btnReverseAgain: '⚡ Test Double Reversal',
      btnReverseReversal: '⚡ Test Reverse a Reversal',
      thAccount: 'Account',
      thDirection: 'Direction',
      thAmount: 'Amount',
      thMemo: 'Memo',
      sec6Title: '6. Live HTTP & Audit Inspector',
      sec6Desc: 'Real-time request headers, payloads, status codes & latency',
      clearBtn: 'Clear',
      inspectorEmpty: 'Trigger any action on the left to inspect raw HTTP traffic.',
      historyTitle: 'Request History',
      reqHeaders: 'Request Headers',
      reqJson: 'Request JSON',
      resJson: 'Response JSON',
      noBody: '(no body)',
      preset2Desc: 'P2P Transfer: User A -> User B ($100.00)',
      preset3Desc: 'P2P Transfer with 2% Platform Fee Split',
    },
  };

  const state = {
    lang: localStorage.getItem(STORAGE_LANG_KEY) === 'en' ? 'en' : 'vi',
    accounts: [],
    transactions: [],
    logs: [],
    activeLogId: null,
    lastPostedTx: null,
    lastHealth: null,
    lastLedgerTotals: { totalDebits: '0', totalCredits: '0', isBalanced: true },
    lastConcResult: null,
  };

  function t(key, ...args) {
    const dict = I18N[state.lang] || I18N.vi;
    const val = dict[key];
    return typeof val === 'function' ? val(...args) : val ?? key;
  }

  // --- Utilities ---
  function uuid() {
    if (crypto && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMinorUnits(minorStr, currency = 'USD') {
    const decimals = currency === 'JPY' ? 0 : currency === 'BHD' || currency === 'KWD' ? 3 : 2;
    try {
      const val = BigInt(minorStr || '0');
      if (decimals === 0) return val.toString();
      const neg = val < 0n;
      const abs = neg ? -val : val;
      const div = 10n ** BigInt(decimals);
      const i = abs / div;
      const f = (abs % div).toString().padStart(decimals, '0');
      return `${neg ? '-' : ''}${i}.${f}`;
    } catch {
      return String(minorStr);
    }
  }

  function accountLabel(id) {
    const acc = state.accounts.find((a) => a.accountId === id);
    return acc ? `${acc.code} · ${acc.name}` : id;
  }

  // --- Language Switcher ---
  function applyLanguage() {
    document.documentElement.lang = state.lang;
    document.title = t('pageTitle');

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && typeof I18N[state.lang][key] === 'string') {
        el.textContent = I18N[state.lang][key];
      }
    });

    document.getElementById('btn-lang-vi').classList.toggle('active', state.lang === 'vi');
    document.getElementById('btn-lang-en').classList.toggle('active', state.lang === 'en');

    renderHealthStatus();
    renderLedgerTotals();
    renderAccountsTable();
    updateBuilderBalanceChip();
    updateIdempotencyPanel();
    renderJournal();
    renderInspector();
    if (state.lastConcResult) {
      renderConcurrencyResults(state.lastConcResult);
    }
  }

  function setLanguage(lang) {
    state.lang = lang === 'en' ? 'en' : 'vi';
    localStorage.setItem(STORAGE_LANG_KEY, state.lang);
    applyLanguage();
  }

  // --- Tracked HTTP Fetch + Live Inspector ---
  async function apiRequest(method, url, body = null, headers = {}, options = {}) {
    const reqHeaders = { ...headers };
    if (body !== null) {
      reqHeaders['Content-Type'] = 'application/json';
    }

    const start = performance.now();
    let status = 0;
    let resData = null;

    try {
      const res = await fetch(url, {
        method,
        headers: reqHeaders,
        body: body !== null ? JSON.stringify(body) : undefined,
      });
      status = res.status;
      const text = await res.text();
      try {
        resData = text ? JSON.parse(text) : null;
      } catch {
        resData = { raw: text };
      }
    } catch (err) {
      status = 0;
      resData = { error: { code: 'NETWORK_ERROR', message: err.message } };
    }

    const latencyMs = Math.round(performance.now() - start);

    if (!options.silentLog) {
      const entry = {
        id: uuid(),
        time: new Date().toLocaleTimeString(),
        method,
        url,
        headers: reqHeaders,
        requestBody: body,
        status,
        latencyMs,
        responseBody: resData,
      };
      state.logs.unshift(entry);
      if (state.logs.length > 60) state.logs.pop();
      state.activeLogId = entry.id;
      renderInspector();
    }

    return { status, data: resData, latencyMs };
  }

  function renderInspector() {
    const activeEl = document.getElementById('inspector-active');
    const historyEl = document.getElementById('inspector-history');
    const countEl = document.getElementById('log-count');

    countEl.textContent = String(state.logs.length);
    const active = state.logs.find((l) => l.id === state.activeLogId) || state.logs[0];

    if (!active) {
      activeEl.innerHTML = `<div class="empty-row">${escapeHtml(t('inspectorEmpty'))}</div>`;
      historyEl.innerHTML = '';
      return;
    }

    const cls = active.status >= 200 && active.status < 300 ? 'http-2xx' : active.status >= 400 && active.status < 500 ? 'http-4xx' : 'http-5xx';
    const headersPretty = JSON.stringify(active.headers, null, 2);
    const reqPretty = active.requestBody ? JSON.stringify(active.requestBody, null, 2) : t('noBody');
    const resPretty = JSON.stringify(active.responseBody, null, 2);

    activeEl.innerHTML = `
      <div class="http-meta">
        <span class="http-status ${cls}">${active.status || 'ERR'}</span>
        <strong class="mono">${escapeHtml(active.method)} ${escapeHtml(active.url)}</strong>
        <span class="metric-label">${active.latencyMs} ms</span>
      </div>
      <div class="block-label">${escapeHtml(t('reqHeaders'))}</div>
      <pre class="json-block">${escapeHtml(headersPretty)}</pre>
      <div class="block-label">${escapeHtml(t('reqJson'))}</div>
      <pre class="json-block">${escapeHtml(reqPretty)}</pre>
      <div class="block-label">${escapeHtml(t('resJson'))}</div>
      <pre class="json-block">${escapeHtml(resPretty)}</pre>
    `;

    historyEl.innerHTML = state.logs
      .map((l) => {
        const sCls = l.status >= 200 && l.status < 300 ? 'http-2xx' : l.status >= 400 && l.status < 500 ? 'http-4xx' : 'http-5xx';
        return `
          <div class="history-row ${l.id === active.id ? 'active' : ''}" data-log-id="${l.id}">
            <span class="mono"><strong>${escapeHtml(l.method)}</strong> ${escapeHtml(l.url)}</span>
            <span>
              <span class="http-status ${sCls}">${l.status}</span>
              <span class="metric-label">${l.latencyMs}ms</span>
            </span>
          </div>
        `;
      })
      .join('');

    historyEl.querySelectorAll('.history-row').forEach((row) => {
      row.addEventListener('click', () => {
        state.activeLogId = row.getAttribute('data-log-id');
        renderInspector();
      });
    });
  }

  // --- Data Sync ---
  function renderHealthStatus() {
    const dot = document.getElementById('health-dot');
    const txt = document.getElementById('health-status');
    if (!state.lastHealth) {
      dot.className = 'dot dot-warn';
      txt.textContent = t('healthChecking');
    } else if (state.lastHealth.healthy) {
      dot.className = 'dot dot-ok';
      txt.textContent = t('healthConnected', state.lastHealth.latencyMs);
    } else {
      dot.className = 'dot dot-err';
      txt.textContent = t('healthDisconnected');
    }
  }

  function renderLedgerTotals() {
    const p = state.lastLedgerTotals;
    document.getElementById('total-debits').textContent = `${formatMinorUnits(p.totalDebits)} (${p.totalDebits})`;
    document.getElementById('total-credits').textContent = `${formatMinorUnits(p.totalCredits)} (${p.totalCredits})`;
    const badge = document.getElementById('invariant-badge');
    badge.textContent = p.isBalanced ? t('balanced') : t('imbalanced');
    badge.className = `invariant-badge ${p.isBalanced ? 'balanced' : 'imbalanced'}`;
  }

  async function checkHealth(silent = true) {
    const res = await apiRequest('GET', '/health', null, {}, { silentLog: silent });
    if (res.status === 200 && res.data?.status === 'healthy') {
      state.lastHealth = { healthy: true, latencyMs: res.data.latencyMs ?? res.latencyMs };
    } else {
      state.lastHealth = { healthy: false, latencyMs: res.latencyMs };
    }
    renderHealthStatus();
  }

  async function refreshAccounts(silent = true) {
    const res = await apiRequest('GET', `${API_PREFIX}/accounts`, null, {}, { silentLog: silent });
    if (res.status === 200 && res.data?.success) {
      const payload = res.data.data;
      state.accounts = payload.accounts || [];
      state.lastLedgerTotals = {
        totalDebits: payload.totalDebits ?? '0',
        totalCredits: payload.totalCredits ?? '0',
        isBalanced: Boolean(payload.isBalanced),
      };
      renderLedgerTotals();
      renderAccountsTable();
      refreshAccountSelectors();
    }
  }

  async function refreshTransactions(silent = true) {
    const res = await apiRequest('GET', `${API_PREFIX}/transactions?limit=50`, null, {}, { silentLog: silent });
    if (res.status === 200 && res.data?.success) {
      state.transactions = res.data.data.transactions || [];
      renderJournal();
    }
  }

  async function syncAll(silent = true) {
    await Promise.all([checkHealth(silent), refreshAccounts(silent), refreshTransactions(silent)]);
  }

  // --- Section 1: Accounts ---
  function renderAccountsTable() {
    const tbody = document.getElementById('accounts-tbody');
    if (state.accounts.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="empty-row">${escapeHtml(t('noAccounts'))}</td></tr>`;
      return;
    }

    tbody.innerHTML = state.accounts
      .map(
        (acc) => `
        <tr>
          <td class="mono"><strong>${escapeHtml(acc.code)}</strong></td>
          <td>${escapeHtml(acc.name)}<div class="metric-label mono">${escapeHtml(acc.accountId)}</div></td>
          <td><span class="type-pill">${escapeHtml(acc.type)}</span></td>
          <td>${escapeHtml(acc.currency)}</td>
          <td class="num mono"><strong>${escapeHtml(acc.balanceFormatted)}</strong></td>
          <td class="num mono">${escapeHtml(acc.balanceMinorUnits)}</td>
          <td>${escapeHtml(acc.status)} · v${acc.version}</td>
          <td>
            <button type="button" class="btn btn-ghost btn-sm btn-get-bal" data-id="${escapeHtml(acc.accountId)}">${escapeHtml(t('getBalanceBtn'))}</button>
          </td>
        </tr>
      `
      )
      .join('');

    tbody.querySelectorAll('.btn-get-bal').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        await apiRequest('GET', `${API_PREFIX}/accounts/${id}/balance`);
      });
    });
  }

  function refreshAccountSelectors() {
    const srcSelect = document.getElementById('conc-source-acc');
    const dstSelect = document.getElementById('conc-dest-acc');
    const prevSrc = srcSelect.value;
    const prevDst = dstSelect.value;

    const optionsHtml = state.accounts
      .map((a) => `<option value="${escapeHtml(a.accountId)}">${escapeHtml(a.code)} · ${escapeHtml(a.name)} (${escapeHtml(a.balanceFormatted)} ${escapeHtml(a.currency)})</option>`)
      .join('');

    srcSelect.innerHTML = optionsHtml;
    dstSelect.innerHTML = optionsHtml;

    if (prevSrc && state.accounts.some((a) => a.accountId === prevSrc)) {
      srcSelect.value = prevSrc;
    } else {
      const userA = state.accounts.find((a) => a.code === 'USER-A-WALLET') || state.accounts[0];
      if (userA) srcSelect.value = userA.accountId;
    }

    if (prevDst && state.accounts.some((a) => a.accountId === prevDst)) {
      dstSelect.value = prevDst;
    } else {
      const userB = state.accounts.find((a) => a.code === 'USER-B-WALLET') || state.accounts[1] || state.accounts[0];
      if (userB) dstSelect.value = userB.accountId;
    }

    document.querySelectorAll('.entry-account').forEach((sel) => {
      const cur = sel.value;
      sel.innerHTML = state.accounts
        .map((a) => `<option value="${escapeHtml(a.accountId)}">${escapeHtml(a.code)} · ${escapeHtml(a.name)} (${escapeHtml(a.currency)})</option>`)
        .join('');
      if (cur && state.accounts.some((a) => a.accountId === cur)) {
        sel.value = cur;
      }
    });
  }

  async function seedDemoAccounts() {
    const demos = [
      { code: 'SYS-VAULT', name: 'System Treasury Vault', type: 'ASSET', currency: 'USD', initialBalance: '0', allowNegativeBalance: false },
      { code: 'USER-A-WALLET', name: 'Ví User A', type: 'LIABILITY', currency: 'USD', initialBalance: '0', allowNegativeBalance: false },
      { code: 'USER-B-WALLET', name: 'Ví User B', type: 'LIABILITY', currency: 'USD', initialBalance: '0', allowNegativeBalance: false },
      { code: 'FEE-REVENUE', name: 'Platform Fee Revenue', type: 'REVENUE', currency: 'USD', initialBalance: '0', allowNegativeBalance: false },
    ];

    await refreshAccounts(true);
    for (const acc of demos) {
      if (!state.accounts.some((a) => a.code === acc.code)) {
        await apiRequest('POST', `${API_PREFIX}/accounts`, acc);
      }
    }
    await refreshAccounts(true);

    const vault = state.accounts.find((a) => a.code === 'SYS-VAULT');
    const userA = state.accounts.find((a) => a.code === 'USER-A-WALLET');
    const userB = state.accounts.find((a) => a.code === 'USER-B-WALLET');

    if (vault && userA && userB && vault.balanceMinorUnits === '0' && userA.balanceMinorUnits === '0') {
      await apiRequest(
        'POST',
        `${API_PREFIX}/transactions`,
        {
          description: 'Initial Demo Liquidity Funding (User A $1,000 + User B $500)',
          entries: [
            { accountId: vault.accountId, direction: 'DEBIT', amount: '150000', currency: 'USD', description: 'System vault cash receipt' },
            { accountId: userA.accountId, direction: 'CREDIT', amount: '100000', currency: 'USD', description: 'User A opening deposit' },
            { accountId: userB.accountId, direction: 'CREDIT', amount: '50000', currency: 'USD', description: 'User B opening deposit' },
          ],
        },
        { 'Idempotency-Key': `seed-opening-${uuid()}` }
      );
    }

    await syncAll(true);
    loadPreset2Leg();
  }

  // --- Section 2: Double-Entry Transaction Builder ---
  function addEntryRow(data = {}) {
    const container = document.getElementById('entries-container');
    const row = document.createElement('div');
    row.className = 'entry-row';

    const accOptions = state.accounts
      .map((a) => `<option value="${escapeHtml(a.accountId)}">${escapeHtml(a.code)} · ${escapeHtml(a.name)} (${escapeHtml(a.currency)})</option>`)
      .join('');

    row.innerHTML = `
      <select class="entry-account">${accOptions}</select>
      <select class="entry-direction">
        <option value="DEBIT" ${data.direction === 'DEBIT' ? 'selected' : ''}>DEBIT</option>
        <option value="CREDIT" ${data.direction === 'CREDIT' ? 'selected' : ''}>CREDIT</option>
      </select>
      <input type="text" class="entry-amount mono" placeholder="${escapeHtml(t('legAmountPlaceholder'))}" value="${escapeHtml(data.amount ?? '10000')}" />
      <input type="text" class="entry-currency mono" value="${escapeHtml(data.currency ?? 'USD')}" maxlength="5" />
      <input type="text" class="entry-desc" placeholder="${escapeHtml(t('legMemoPlaceholder'))}" value="${escapeHtml(data.description ?? '')}" />
      <button type="button" class="btn btn-ghost btn-sm btn-remove-entry" title="Remove">✕</button>
    `;

    if (data.accountId) {
      row.querySelector('.entry-account').value = data.accountId;
    }

    row.querySelector('.btn-remove-entry').addEventListener('click', () => {
      if (container.children.length > 2) {
        row.remove();
        updateBuilderBalanceChip();
      }
    });

    row.querySelectorAll('input, select').forEach((el) => {
      el.addEventListener('input', updateBuilderBalanceChip);
      el.addEventListener('change', updateBuilderBalanceChip);
    });

    container.appendChild(row);
    updateBuilderBalanceChip();
  }

  function setEntries(entries, description) {
    const container = document.getElementById('entries-container');
    container.innerHTML = '';
    document.getElementById('tx-description').value = description;
    document.getElementById('tx-idempotency-key').value = uuid();
    entries.forEach((e) => addEntryRow(e));
  }

  function updateBuilderBalanceChip() {
    let debits = 0n;
    let credits = 0n;
    document.querySelectorAll('#entries-container .entry-row').forEach((row) => {
      const dir = row.querySelector('.entry-direction').value;
      const amtStr = row.querySelector('.entry-amount').value.trim();
      if (/^-?\d+$/.test(amtStr)) {
        const amt = BigInt(amtStr);
        if (dir === 'DEBIT') debits += amt;
        else credits += amt;
      }
    });
    const chip = document.getElementById('builder-balance-chip');
    chip.textContent = t('builderChip', debits, credits);
    chip.className = `live-balance-chip ${debits === credits && debits > 0n ? 'ok' : 'bad'}`;
  }

  function collectTxPayload() {
    const description = document.getElementById('tx-description').value.trim();
    const idempotencyKey = document.getElementById('tx-idempotency-key').value.trim();
    const entries = [];
    document.querySelectorAll('#entries-container .entry-row').forEach((row) => {
      const accountId = row.querySelector('.entry-account').value;
      const direction = row.querySelector('.entry-direction').value;
      const amount = row.querySelector('.entry-amount').value.trim();
      const currency = row.querySelector('.entry-currency').value.trim().toUpperCase();
      const legDesc = row.querySelector('.entry-desc').value.trim();
      entries.push({
        accountId,
        direction,
        amount,
        currency,
        ...(legDesc ? { description: legDesc } : {}),
      });
    });
    return { idempotencyKey, body: { description, entries } };
  }

  function loadPreset2Leg() {
    const userA = state.accounts.find((a) => a.code === 'USER-A-WALLET') || state.accounts[0];
    const userB = state.accounts.find((a) => a.code === 'USER-B-WALLET') || state.accounts[1] || state.accounts[0];
    if (!userA || !userB) return;
    setEntries(
      [
        { accountId: userA.accountId, direction: 'DEBIT', amount: '10000', currency: userA.currency, description: 'User A sends $100.00' },
        { accountId: userB.accountId, direction: 'CREDIT', amount: '10000', currency: userB.currency, description: 'User B receives $100.00' },
      ],
      t('preset2Desc')
    );
  }

  function loadPreset3Leg() {
    const userA = state.accounts.find((a) => a.code === 'USER-A-WALLET') || state.accounts[0];
    const userB = state.accounts.find((a) => a.code === 'USER-B-WALLET') || state.accounts[1];
    const fee = state.accounts.find((a) => a.code === 'FEE-REVENUE') || state.accounts[2] || userB;
    if (!userA || !userB || !fee) return;
    setEntries(
      [
        { accountId: userA.accountId, direction: 'DEBIT', amount: '10000', currency: 'USD', description: 'User A gross debit ($100.00)' },
        { accountId: userB.accountId, direction: 'CREDIT', amount: '9800', currency: 'USD', description: 'User B net credit ($98.00)' },
        { accountId: fee.accountId, direction: 'CREDIT', amount: '200', currency: 'USD', description: 'Platform 2% fee ($2.00)' },
      ],
      t('preset3Desc')
    );
  }

  async function fireFaultTest(kind) {
    if (state.accounts.length < 2) {
      await seedDemoAccounts();
    }
    const userA = state.accounts.find((a) => a.code === 'USER-A-WALLET') || state.accounts[0];
    const userB = state.accounts.find((a) => a.code === 'USER-B-WALLET') || state.accounts[1];

    let entries = [];
    let description = '';

    if (kind === 'unbalanced') {
      description = 'Fault Injection: Unbalanced Debits vs Credits';
      entries = [
        { accountId: userA.accountId, direction: 'DEBIT', amount: '10000', currency: 'USD' },
        { accountId: userB.accountId, direction: 'CREDIT', amount: '9000', currency: 'USD' },
      ];
    } else if (kind === 'negative') {
      description = 'Fault Injection: Negative Entry Amount';
      entries = [
        { accountId: userA.accountId, direction: 'DEBIT', amount: '-500', currency: 'USD' },
        { accountId: userB.accountId, direction: 'CREDIT', amount: '-500', currency: 'USD' },
      ];
    } else if (kind === 'overdraft') {
      description = 'Fault Injection: Overdraft Exceeding Balance';
      entries = [
        { accountId: userA.accountId, direction: 'DEBIT', amount: '999999999', currency: 'USD' },
        { accountId: userB.accountId, direction: 'CREDIT', amount: '999999999', currency: 'USD' },
      ];
    } else if (kind === 'currency') {
      description = 'Fault Injection: Currency Mismatch (EUR into USD Account)';
      entries = [
        { accountId: userA.accountId, direction: 'DEBIT', amount: '1000', currency: 'EUR' },
        { accountId: userB.accountId, direction: 'CREDIT', amount: '1000', currency: 'EUR' },
      ];
    }

    setEntries(entries, description);
    const key = document.getElementById('tx-idempotency-key').value;
    await apiRequest('POST', `${API_PREFIX}/transactions`, { description, entries }, { 'Idempotency-Key': key });
  }

  function updateIdempotencyPanel() {
    const sumEl = document.getElementById('idemp-last-summary');
    const replayBtn = document.getElementById('btn-idemp-replay');
    const conflictBtn = document.getElementById('btn-idemp-conflict');

    if (!state.lastPostedTx) {
      sumEl.textContent = t('idempEmptyHint');
      replayBtn.disabled = true;
      conflictBtn.disabled = true;
      return;
    }

    sumEl.innerHTML = t('idempLastSummary', state.lastPostedTx.idempotencyKey, state.lastPostedTx.responseData.transactionId);
    replayBtn.disabled = false;
    conflictBtn.disabled = false;
  }

  // --- Section 4: Concurrency Stress Tester ---
  async function runDoubleSpendAttack() {
    const srcId = document.getElementById('conc-source-acc').value;
    const dstId = document.getElementById('conc-dest-acc').value;
    const amount = document.getElementById('conc-amount').value.trim();
    const count = Math.max(2, Math.min(50, Number(document.getElementById('conc-count').value) || 10));

    if (!srcId || !dstId || srcId === dstId) {
      alert(t('distinctAccountsAlert'));
      return;
    }

    const srcBefore = state.accounts.find((a) => a.accountId === srcId);
    const srcDir = srcBefore && (srcBefore.type === 'ASSET' || srcBefore.type === 'EXPENSE') ? 'CREDIT' : 'DEBIT';
    const dstBefore = state.accounts.find((a) => a.accountId === dstId);
    const finalSrcDir = srcDir;
    const finalDstDir = finalSrcDir === 'DEBIT' ? 'CREDIT' : 'DEBIT';

    const requests = Array.from({ length: count }, (_, idx) =>
      apiRequest(
        'POST',
        `${API_PREFIX}/transactions`,
        {
          description: `Double-Spend Stress #${idx + 1}`,
          entries: [
            { accountId: srcId, direction: finalSrcDir, amount, currency: srcBefore?.currency || 'USD' },
            { accountId: dstId, direction: finalDstDir, amount, currency: dstBefore?.currency || 'USD' },
          ],
        },
        { 'Idempotency-Key': `stress-ds-${uuid()}` },
        { silentLog: idx > 0 }
      )
    );

    const results = await Promise.all(requests);
    await syncAll(true);

    const srcAfter = state.accounts.find((a) => a.accountId === srcId);
    const okCount = results.filter((r) => r.status === 201).length;
    const insufCount = results.filter((r) => r.data?.error?.code === 'INSUFFICIENT_FUNDS').length;
    const errOther = results.length - okCount - insufCount;
    const nonNegative = BigInt(srcAfter?.balanceMinorUnits ?? '0') >= 0n;

    state.lastConcResult = {
      kind: 'ds',
      passed: nonNegative && errOther === 0,
      count,
      okCount,
      insufCount,
      errOther,
      srcBeforeFmt: srcBefore?.balanceFormatted ?? '0',
      srcAfterFmt: srcAfter?.balanceFormatted ?? '0',
      srcAfterMinor: srcAfter?.balanceMinorUnits ?? '0',
      results,
    };
    renderConcurrencyResults(state.lastConcResult);
  }

  async function runDeadlockCrossTransfer() {
    const srcId = document.getElementById('conc-source-acc').value;
    const dstId = document.getElementById('conc-dest-acc').value;
    const amount = document.getElementById('conc-amount').value.trim();
    const count = Math.max(2, Math.min(50, Number(document.getElementById('conc-count').value) || 20));

    if (!srcId || !dstId || srcId === dstId) {
      alert(t('distinctAccountsAlert'));
      return;
    }

    const accA = state.accounts.find((a) => a.accountId === srcId);
    const accB = state.accounts.find((a) => a.accountId === dstId);
    const totalBefore = BigInt(accA.balanceMinorUnits) + BigInt(accB.balanceMinorUnits);

    const requests = Array.from({ length: count }, (_, idx) => {
      const aToB = idx % 2 === 0;
      const from = aToB ? accA : accB;
      const to = aToB ? accB : accA;
      const fromDir = from.type === 'ASSET' || from.type === 'EXPENSE' ? 'CREDIT' : 'DEBIT';
      const toDir = fromDir === 'DEBIT' ? 'CREDIT' : 'DEBIT';

      return apiRequest(
        'POST',
        `${API_PREFIX}/transactions`,
        {
          description: `Cross-Transfer ${aToB ? 'A->B' : 'B->A'} #${idx + 1}`,
          entries: [
            { accountId: from.accountId, direction: fromDir, amount, currency: from.currency },
            { accountId: to.accountId, direction: toDir, amount, currency: to.currency },
          ],
        },
        { 'Idempotency-Key': `stress-dl-${uuid()}` },
        { silentLog: idx > 0 }
      );
    });

    const results = await Promise.all(requests);
    await syncAll(true);

    const accAAfter = state.accounts.find((a) => a.accountId === srcId);
    const accBAfter = state.accounts.find((a) => a.accountId === dstId);
    const totalAfter = BigInt(accAAfter.balanceMinorUnits) + BigInt(accBAfter.balanceMinorUnits);
    const serverErrors = results.filter((r) => r.status >= 500 || r.status === 0).length;
    const conserved = totalBefore === totalAfter;

    state.lastConcResult = {
      kind: 'dl',
      passed: conserved && serverErrors === 0,
      count,
      okCount: results.filter((r) => r.status === 201).length,
      rejected4xx: results.filter((r) => r.status >= 400 && r.status < 500).length,
      serverErrors,
      sumBeforeFmt: formatMinorUnits(totalBefore.toString()),
      sumAfterFmt: formatMinorUnits(totalAfter.toString()),
      results,
    };
    renderConcurrencyResults(state.lastConcResult);
  }

  function renderConcurrencyResults(data) {
    const el = document.getElementById('conc-results');
    el.classList.remove('hidden');

    const isDs = data.kind === 'ds';
    const title = isDs ? t('dsTitle') : t('dlTitle');
    const verdictText = isDs
      ? data.passed
        ? t('dsPass', data.srcAfterFmt, data.srcAfterMinor)
        : t('dsFail')
      : data.passed
      ? t('dlPass', data.sumAfterFmt)
      : t('dlFail');

    const stats = isDs
      ? [
          { label: t('statTotalConc'), value: String(data.count) },
          { label: t('statCreated'), value: String(data.okCount) },
          { label: t('statInsuf'), value: String(data.insufCount) },
          { label: t('statOther'), value: String(data.errOther) },
          { label: t('statSrcBefore'), value: String(data.srcBeforeFmt) },
          { label: t('statSrcAfter'), value: String(data.srcAfterFmt) },
        ]
      : [
          { label: t('statTotalConc'), value: String(data.count) },
          { label: t('statCreated'), value: String(data.okCount) },
          { label: t('stat4xx'), value: String(data.rejected4xx) },
          { label: t('statDeadlocks'), value: String(data.serverErrors) },
          { label: t('statSumBefore'), value: String(data.sumBeforeFmt) },
          { label: t('statSumAfter'), value: String(data.sumAfterFmt) },
        ];

    el.innerHTML = `
      <div class="verdict-banner ${data.passed ? 'verdict-pass' : 'verdict-fail'}">
        <strong>${escapeHtml(title)}:</strong> ${escapeHtml(verdictText)}
      </div>
      <div class="conc-summary-grid">
        ${stats.map((s) => `<div class="conc-stat"><span>${escapeHtml(s.label)}</span><strong>${escapeHtml(s.value)}</strong></div>`).join('')}
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>#</th><th>HTTP Status</th><th>Code / Outcome</th><th class="num">Latency</th></tr></thead>
          <tbody>
            ${data.results
              .map((r, i) => {
                const outcome = r.status === 201 ? `POSTED (${r.data?.data?.transactionId?.slice(0, 8)}...)` : r.data?.error?.code || 'ERROR';
                return `<tr><td>#${i + 1}</td><td class="mono">${r.status}</td><td class="mono">${escapeHtml(outcome)}</td><td class="num mono">${r.latencyMs} ms</td></tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- Section 5: Journal & Reversal Lab ---
  function renderJournal() {
    const container = document.getElementById('journal-list');
    if (state.transactions.length === 0) {
      container.innerHTML = `<div class="empty-row">${escapeHtml(t('noTxs'))}</div>`;
      return;
    }

    container.innerHTML = state.transactions
      .map((tx) => {
        const isRev = tx.isReversed;
        const isReversalType = tx.type === 'REVERSAL';
        const revBtnLabel = isRev
          ? t('btnReverseAgain')
          : isReversalType
          ? t('btnReverseReversal')
          : t('btnReverse');
        const revBtnClass = isRev || isReversalType ? 'btn-warning' : 'btn-secondary';

        return `
          <div class="journal-item ${isRev ? 'is-reversed' : ''}">
            <div class="journal-top">
              <div>
                <strong>${escapeHtml(tx.description)}</strong>
                <div class="metric-label mono">
                  ID: ${escapeHtml(tx.transactionId)} · Key: ${escapeHtml(tx.idempotencyKey)}
                  ${tx.reversesTransactionId ? ` · Reverses: ${escapeHtml(tx.reversesTransactionId)}` : ''}
                </div>
              </div>
              <div class="journal-badges">
                <span class="status-pill status-${escapeHtml(tx.status)}">${escapeHtml(tx.status)}</span>
                ${isReversalType ? '<span class="status-pill status-REVERSAL">REVERSAL</span>' : ''}
                <button type="button" class="btn ${revBtnClass} btn-sm btn-reverse-tx" data-tx-id="${escapeHtml(tx.transactionId)}">
                  ${escapeHtml(revBtnLabel)}
                </button>
              </div>
            </div>
            <table class="journal-entries-table">
              <thead>
                <tr>
                  <th>${escapeHtml(t('thAccount'))}</th>
                  <th>${escapeHtml(t('thDirection'))}</th>
                  <th class="num">${escapeHtml(t('thAmount'))}</th>
                  <th>${escapeHtml(t('thCurrency'))}</th>
                  <th>${escapeHtml(t('thMemo'))}</th>
                </tr>
              </thead>
              <tbody>
                ${tx.entries
                  .map(
                    (e) => `
                    <tr>
                      <td class="mono">${escapeHtml(accountLabel(e.accountId))}</td>
                      <td class="dir-${escapeHtml(e.direction)}">${escapeHtml(e.direction)}</td>
                      <td class="num mono">${escapeHtml(formatMinorUnits(e.amount, e.currency))} (${escapeHtml(e.amount)})</td>
                      <td>${escapeHtml(e.currency)}</td>
                      <td>${escapeHtml(e.description || '—')}</td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('.btn-reverse-tx').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const txId = btn.getAttribute('data-tx-id');
        await apiRequest(
          'POST',
          `${API_PREFIX}/transactions/${txId}/reversal`,
          { reason: 'Workbench manual reversal / double-reversal verification' },
          { 'Idempotency-Key': `rev-${uuid()}` }
        );
        await syncAll(true);
      });
    });
  }

  // --- Event Bindings ---
  document.getElementById('btn-lang-vi').addEventListener('click', () => setLanguage('vi'));
  document.getElementById('btn-lang-en').addEventListener('click', () => setLanguage('en'));
  document.getElementById('btn-refresh-all').addEventListener('click', () => syncAll(false));
  document.getElementById('btn-refresh-txs').addEventListener('click', () => refreshTransactions(false));
  document.getElementById('btn-seed-demo').addEventListener('click', seedDemoAccounts);
  document.getElementById('btn-gen-idemp').addEventListener('click', () => {
    document.getElementById('tx-idempotency-key').value = uuid();
  });

  document.getElementById('form-create-account').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      code: document.getElementById('acc-code').value.trim(),
      name: document.getElementById('acc-name').value.trim(),
      type: document.getElementById('acc-type').value,
      currency: document.getElementById('acc-currency').value,
      initialBalance: document.getElementById('acc-initial').value.trim() || '0',
      allowNegativeBalance: document.getElementById('acc-allow-negative').checked,
    };
    const res = await apiRequest('POST', `${API_PREFIX}/accounts`, payload);
    if (res.status === 201) {
      document.getElementById('acc-code').value = '';
      document.getElementById('acc-name').value = '';
      await syncAll(true);
    }
  });

  document.getElementById('btn-add-entry').addEventListener('click', () => addEntryRow());
  document.getElementById('btn-preset-2leg').addEventListener('click', loadPreset2Leg);
  document.getElementById('btn-preset-3leg').addEventListener('click', loadPreset3Leg);
  document.getElementById('btn-fault-unbalanced').addEventListener('click', () => fireFaultTest('unbalanced'));
  document.getElementById('btn-fault-negative').addEventListener('click', () => fireFaultTest('negative'));
  document.getElementById('btn-fault-overdraft').addEventListener('click', () => fireFaultTest('overdraft'));
  document.getElementById('btn-fault-currency').addEventListener('click', () => fireFaultTest('currency'));

  document.getElementById('form-post-tx').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { idempotencyKey, body } = collectTxPayload();
    const res = await apiRequest('POST', `${API_PREFIX}/transactions`, body, { 'Idempotency-Key': idempotencyKey });
    if (res.status === 201 && res.data?.success) {
      state.lastPostedTx = {
        idempotencyKey,
        body,
        responseData: res.data.data,
      };
      updateIdempotencyPanel();
      await syncAll(true);
      document.getElementById('tx-idempotency-key').value = uuid();
    }
  });

  document.getElementById('btn-idemp-replay').addEventListener('click', async () => {
    if (!state.lastPostedTx) return;
    await apiRequest(
      'POST',
      `${API_PREFIX}/transactions`,
      state.lastPostedTx.body,
      { 'Idempotency-Key': state.lastPostedTx.idempotencyKey }
    );
    await syncAll(true);
  });

  document.getElementById('btn-idemp-conflict').addEventListener('click', async () => {
    if (!state.lastPostedTx) return;
    const mutatedBody = JSON.parse(JSON.stringify(state.lastPostedTx.body));
    mutatedBody.entries = mutatedBody.entries.map((entry) => ({
      ...entry,
      amount: (BigInt(entry.amount) + 100n).toString(),
    }));
    await apiRequest(
      'POST',
      `${API_PREFIX}/transactions`,
      mutatedBody,
      { 'Idempotency-Key': state.lastPostedTx.idempotencyKey }
    );
  });

  document.getElementById('btn-conc-doublespend').addEventListener('click', runDoubleSpendAttack);
  document.getElementById('btn-conc-deadlock').addEventListener('click', runDeadlockCrossTransfer);

  document.getElementById('btn-clear-logs').addEventListener('click', () => {
    state.logs = [];
    state.activeLogId = null;
    renderInspector();
  });

  // --- Init ---
  document.getElementById('tx-idempotency-key').value = uuid();
  applyLanguage();
  syncAll(true).then(() => {
    addEntryRow({ direction: 'DEBIT', amount: '10000' });
    addEntryRow({ direction: 'CREDIT', amount: '10000' });
    if (state.accounts.length >= 2) {
      loadPreset2Leg();
    }
  });
})();
