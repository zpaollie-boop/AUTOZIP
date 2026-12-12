/**
 * ZIPAUTO v3 — Settings Studio Controller.
 * CRUD đầy đủ: Domain/Brand, Flows/URL/Path/Query/Steps, Input/Transform Rules, File Sheets/Output, Backup JSON.
 */
document.addEventListener('DOMContentLoaded', async () => {
  await ZIPAUTO_CONFIG.ready();

  let cfg = ZIPAUTO_CONFIG.getSnapshot();
  let selectedFlowId = cfg.moduleOrder[0] || null;
  let selectedDataModId = cfg.moduleOrder[0] || null;

  const $ = (id) => document.getElementById(id);
  const toastEl = $('toast');

  function toast(msg, ok = true) {
    toastEl.className = 'toast ' + (ok ? 'ok' : 'err');
    toastEl.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.textContent = ''; }, 3500);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---------- Tab Navigation ----------
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${btn.dataset.tab}`));
    });
  });

  // =========================================================================
  // TAB 1: BRAND & DOMAIN
  // =========================================================================
  function renderBrands() {
    const wrap = $('brands-container');
    wrap.innerHTML = '';
    for (const b of Object.values(cfg.brands)) {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <h3>
          <span>Brand: ${esc(b.label || b.id)} <small class="muted">(ID: ${esc(b.id)})</small></span>
          <button type="button" class="btn sm danger btn-del-brand" data-id="${esc(b.id)}">✕ Xóa</button>
        </h3>
        <div class="grid-4">
          <label class="field"><span>Mã ID</span><input class="input mono b-id" value="${esc(b.id)}" disabled /></label>
          <label class="field"><span>Tên hiển thị</span><input class="input b-label" value="${esc(b.label)}" /></label>
          <label class="field"><span>Select Code (Branch)</span><input class="input mono b-select" value="${esc(b.selectCode || '')}" placeholder="Để trống nếu mặc định" /></label>
          <label class="field"><span>Default Sheet ID</span><input class="input mono b-sheet" value="${esc(b.defaultSheetId || '')}" /></label>
        </div>
        <div class="grid-4">
          <label class="field" style="grid-column:span 2"><span>Report Domain (reportHost)</span><input class="input mono b-report" value="${esc(b.reportHost || '')}" placeholder="https://..." /></label>
          <label class="field" style="grid-column:span 2"><span>Admin Domain (adminHost)</span><input class="input mono b-admin" value="${esc(b.adminHost || '')}" placeholder="https://..." /></label>
        </div>
        <div class="grid-2">
          <label class="field"><span>Ticket Prefix (CPBackend)</span><input class="input mono b-prefix" value="${esc(b.ticketPrefix || '')}" /></label>
          <label class="field"><span>Plus Ticket Prefix</span><input class="input mono b-plus" value="${esc(b.plusTicketPrefix || '')}" /></label>
        </div>`;

      const bind = (sel, key) => card.querySelector(sel).addEventListener('input', (e) => {
        cfg.brands[b.id][key] = e.target.value.trim();
      });
      bind('.b-label', 'label');
      bind('.b-select', 'selectCode');
      bind('.b-sheet', 'defaultSheetId');
      bind('.b-report', 'reportHost');
      bind('.b-admin', 'adminHost');
      bind('.b-prefix', 'ticketPrefix');
      bind('.b-plus', 'plusTicketPrefix');

      card.querySelector('.btn-del-brand').addEventListener('click', () => {
        if (Object.keys(cfg.brands).length <= 1) return toast('Cần giữ lại ít nhất 1 Brand.', false);
        if (!confirm(`Xóa Brand "${b.label || b.id}"?`)) return;
        delete cfg.brands[b.id];
        renderBrands();
        renderSheets();
      });
      wrap.appendChild(card);
    }

    $('cpbackend-url').value = cfg.cpbackendTicketsUrl || '';
    $('custom-domains-text').value = (cfg.customDomains || []).join('\n');
  }

  $('cpbackend-url').addEventListener('input', (e) => { cfg.cpbackendTicketsUrl = e.target.value.trim(); });
  $('custom-domains-text').addEventListener('input', (e) => {
    cfg.customDomains = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean);
  });

  $('btn-add-brand').addEventListener('click', () => {
    const id = prompt('Nhập mã ID cho Brand mới (vd: 999 hoặc VN01):');
    if (!id || !id.trim()) return;
    const cleanId = id.trim();
    if (cfg.brands[cleanId]) return toast('Mã Brand đã tồn tại!', false);
    cfg.brands[cleanId] = {
      id: cleanId, label: `Brand ${cleanId}`, selectCode: '',
      ticketPrefix: '', plusTicketPrefix: '', defaultSheetId: '',
      reportHost: 'https://', adminHost: 'https://'
    };
    renderBrands();
    renderSheets();
    toast(`Đã thêm Brand ${cleanId}. Hãy điền domain và bấm Lưu.`);
  });

  $('btn-grant-domains').addEventListener('click', async () => {
    await ZIPAUTO_CONFIG.saveUserConfig(cfg);
    const origins = ZIPAUTO_CONFIG.getAllCustomMatchPatterns();
    if (!origins.length) return toast('Không có domain mở rộng nào cần cấp quyền.');
    chrome.permissions.request({ origins }, (granted) => {
      if (chrome.runtime.lastError) return toast('Lỗi cấp quyền: ' + chrome.runtime.lastError.message, false);
      if (!granted) return toast('Người dùng chưa chấp thuận quyền truy cập domain.', false);
      chrome.runtime.sendMessage({ action: 'SYNC_CUSTOM_DOMAINS' }, (res) => {
        toast(`Đã cấp quyền và kích hoạt ${(res && res.registered) || origins.length} domain mới!`);
      });
    });
  });

  // =========================================================================
  // TAB 2: FLOWS, URL, PATH, QUERY & STEPS
  // =========================================================================
  const STEP_TYPES = [
    { v: 'wait', l: 'Chờ (wait selector / ms)' },
    { v: 'click', l: 'Click phần tử (CSS selector)' },
    { v: 'fill_input', l: 'Điền ô input (CSS selector + giá trị)' },
    { v: 'select_brand', l: 'Chọn Brand tự động (Select2)' },
    { v: 'fill_date', l: 'Điền ngày tự động (dateRange)' },
    { v: 'submit', l: 'Bấm nút Submit / Tìm kiếm' },
    { v: 'pause_user', l: 'Tạm dừng chờ người dùng xác nhận' },
    { v: 'extract_table', l: 'Trích xuất bảng <table>' },
    { v: 'extract_selector', l: 'Trích xuất theo CSS selector' },
    { v: 'navigate', l: 'Điều hướng tới URL mới' }
  ];

  function renderFlowsList() {
    const list = $('flows-list');
    list.innerHTML = '';
    const q = ($('flow-filter').value || '').trim().toLowerCase();

    cfg.moduleOrder.forEach((id) => {
      const m = cfg.modules[id];
      if (!m) return;
      if (q && !`${m.code || ''} ${m.name || ''} ${m.path || ''} ${m.sheet || ''}`.toLowerCase().includes(q)) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `flow-item${id === selectedFlowId ? ' active' : ''}${m.disabled ? ' is-disabled' : ''}`;
      btn.innerHTML = `
        <span class="code">${esc(m.code || '—')}</span>
        <span class="title">${esc(m.name || id)}</span>
        <span class="pill">${m.builtin ? 'Core' : 'Custom'}</span>`;
      btn.addEventListener('click', () => {
        selectedFlowId = id;
        renderFlowsList();
        renderFlowEditor();
      });
      list.appendChild(btn);
    });
  }

  function renderFlowEditor() {
    const box = $('flow-editor');
    const m = selectedFlowId && cfg.modules[selectedFlowId];
    if (!m) {
      box.innerHTML = '<div class="empty-state">Chọn một Module/Flow bên trái để chỉnh sửa.</div>';
      return;
    }

    const idx = cfg.moduleOrder.indexOf(selectedFlowId);
    const queries = Array.isArray(m.query) ? m.query : [];
    const steps = Array.isArray(m.steps) ? m.steps : [];

    box.innerHTML = `
      <div class="card">
        <h3>
          <span>${esc(m.name)} <small class="muted">(${esc(selectedFlowId)})</small></span>
          <div class="btn-row">
            <button type="button" class="btn sm" id="f-up" ${idx <= 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn sm" id="f-down" ${idx >= cfg.moduleOrder.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn sm" id="f-dup">❐ Nhân bản</button>
            <button type="button" class="btn sm danger" id="f-del">✕ Xóa</button>
          </div>
        </h3>

        <div class="grid-3">
          <label class="field"><span>Mã hiển thị</span><input id="f-code" class="input mono" value="${esc(m.code || '')}" /></label>
          <label class="field"><span>Tên Module / Flow</span><input id="f-name" class="input" value="${esc(m.name || '')}" /></label>
          <label class="field"><span>Tab Sheet mặc định</span><input id="f-sheet" class="input mono" value="${esc(m.sheet || '')}" /></label>
        </div>

        <label class="field"><span>Mô tả ngắn</span><input id="f-desc" class="input" value="${esc(m.desc || '')}" /></label>

        <div class="btn-row">
          <label class="check-field"><input type="checkbox" id="f-single" ${m.singleDate ? 'checked' : ''} /> Chỉ hỗ trợ 1 ngày</label>
          <label class="check-field"><input type="checkbox" id="f-disabled" ${m.disabled ? 'checked' : ''} /> Tạm khóa (ẩn khỏi chạy)</label>
          ${m.builtin ? `<label class="check-field"><input type="checkbox" id="f-use-steps" ${m.useCustomSteps ? 'checked' : ''} /> Ghi đè bằng Custom Steps bên dưới</label>` : ''}
        </div>
      </div>

      <div class="card">
        <h3>Cấu hình URL, Path & Truy vấn (Query Params)</h3>
        <div class="grid-3">
          <label class="field">
            <span>Nguồn Host / Domain</span>
            <select id="f-host" class="input">
              <option value="report" ${m.host === 'report' ? 'selected' : ''}>Report Host (theo Brand)</option>
              <option value="admin" ${m.host === 'admin' ? 'selected' : ''}>Admin Host (theo Brand)</option>
              <option value="custom" ${m.host === 'custom' ? 'selected' : ''}>URL / Domain tùy chỉnh</option>
            </select>
          </label>
          <label class="field" style="grid-column:span 2">
            <span id="f-path-label">${m.host === 'custom' ? 'Full URL hoặc Domain + Path' : 'Path (bắt đầu bằng /)'}</span>
            <input id="f-path" class="input mono" value="${esc(m.host === 'custom' ? (m.customUrl || m.path || '') : (m.path || ''))}" placeholder="${m.host === 'custom' ? 'https://domain.com/path' : '/dashboard/nru'}" />
          </label>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span class="field" style="margin:0">Tham số truy vấn (hỗ trợ <code>{date_range}</code>, <code>{date_from}</code>, <code>{date_to}</code>, <code>{brand}</code>)</span>
            <button type="button" class="btn sm" id="f-add-query">+ Thêm tham số</button>
          </div>
          <div id="f-queries" class="stack-sm"></div>
        </div>
      </div>

      <div class="card">
        <h3>
          <span>Các bước chi tiết trong Flow (${steps.length} bước)</span>
          <div class="btn-row">
            ${m.builtin ? '<button type="button" class="btn sm" id="f-reset-steps" title="Khôi phục các bước mặc định của module">↺ Bước gốc</button>' : ''}
            <button type="button" class="btn sm primary" id="f-add-step">+ Thêm bước</button>
          </div>
        </h3>
        <p class="muted">Các biến hỗ trợ trong giá trị bước: <code>{date_range}</code>, <code>{date_from}</code>, <code>{date_to}</code>, <code>{brand}</code>, <code>{input_item}</code>. Mọi thay đổi bước trên module gốc sẽ tự bật chế độ chạy theo Custom Steps.</p>
        <div id="f-steps" class="stack-sm"></div>
      </div>`;

    // Bind basic fields
    $('f-code').addEventListener('input', (e) => { m.code = e.target.value.trim(); renderFlowsList(); });
    $('f-name').addEventListener('input', (e) => { m.name = e.target.value; renderFlowsList(); renderDataSelect(); renderOutputMapping(); });
    $('f-sheet').addEventListener('input', (e) => { m.sheet = e.target.value.trim(); renderOutputMapping(); });
    $('f-desc').addEventListener('input', (e) => { m.desc = e.target.value; });
    $('f-single').addEventListener('change', (e) => { m.singleDate = e.target.checked; });
    $('f-disabled').addEventListener('change', (e) => { m.disabled = e.target.checked; renderFlowsList(); });
    if ($('f-use-steps')) $('f-use-steps').addEventListener('change', (e) => { m.useCustomSteps = e.target.checked; });

    $('f-host').addEventListener('change', (e) => {
      m.host = e.target.value;
      renderFlowEditor();
    });
    $('f-path').addEventListener('input', (e) => {
      if (m.host === 'custom') m.customUrl = e.target.value.trim();
      else m.path = e.target.value.trim();
    });

    // Reorder / duplicate / delete
    $('f-up').addEventListener('click', () => {
      if (idx <= 0) return;
      [cfg.moduleOrder[idx - 1], cfg.moduleOrder[idx]] = [cfg.moduleOrder[idx], cfg.moduleOrder[idx - 1]];
      renderFlowsList(); renderFlowEditor();
    });
    $('f-down').addEventListener('click', () => {
      if (idx >= cfg.moduleOrder.length - 1) return;
      [cfg.moduleOrder[idx + 1], cfg.moduleOrder[idx]] = [cfg.moduleOrder[idx], cfg.moduleOrder[idx + 1]];
      renderFlowsList(); renderFlowEditor();
    });
    $('f-dup').addEventListener('click', () => {
      const newId = `Flow_${Date.now().toString(36)}`;
      const copy = JSON.parse(JSON.stringify(m));
      copy.builtin = false;
      copy.name = `${m.name} (Copy)`;
      copy.code = String(cfg.moduleOrder.length + 1).padStart(2, '0');
      cfg.modules[newId] = copy;
      cfg.moduleOrder.push(newId);
      selectedFlowId = newId;
      renderAll();
      toast('Đã nhân bản Flow thành công.');
    });
    $('f-del').addEventListener('click', () => {
      if (!confirm(`Xóa module/flow "${m.name}"?`)) return;
      delete cfg.modules[selectedFlowId];
      cfg.moduleOrder = cfg.moduleOrder.filter((x) => x !== selectedFlowId);
      selectedFlowId = cfg.moduleOrder[0] || null;
      renderAll();
    });

    // Render Query Params
    const qWrap = $('f-queries');
    queries.forEach((qStr, qi) => {
      const row = document.createElement('div');
      row.className = 'kv-row';
      row.innerHTML = `<input class="input mono q-inp" value="${esc(qStr)}" placeholder="key=value" /><button type="button" class="btn sm danger">✕</button>`;
      row.querySelector('.q-inp').addEventListener('input', (e) => { m.query[qi] = e.target.value.trim(); });
      row.querySelector('button').addEventListener('click', () => { m.query.splice(qi, 1); renderFlowEditor(); });
      qWrap.appendChild(row);
    });
    $('f-add-query').addEventListener('click', () => {
      if (!Array.isArray(m.query)) m.query = [];
      m.query.push('date_range={date_range}');
      renderFlowEditor();
    });

    // Render Steps
    const sWrap = $('f-steps');
    if (!steps.length) {
      sWrap.innerHTML = '<p class="muted">Chưa có bước tùy biến nào. Bấm "+ Thêm bước" để xây dựng luồng tự động.</p>';
    }
    steps.forEach((s, si) => {
      const card = document.createElement('div');
      card.className = 'step-card';
      const opts = STEP_TYPES.map((t) => `<option value="${t.v}" ${s.type === t.v ? 'selected' : ''}>${t.l}</option>`).join('');
      card.innerHTML = `
        <div class="step-head">
          <div style="display:flex;align-items:center;gap:8px;flex:1">
            <span class="step-num">#${si + 1}</span>
            <select class="input s-type" style="max-width:260px">${opts}</select>
            <input class="input s-note" value="${esc(s.note || '')}" placeholder="Ghi chú bước..." />
          </div>
          <div class="btn-row">
            <button type="button" class="btn sm s-up" ${si === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn sm s-down" ${si === steps.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn sm danger s-del">✕</button>
          </div>
        </div>
        <div class="grid-3">
          <label class="field"><span>CSS Selector (nếu có)</span><input class="input mono s-sel" value="${esc(s.selector || '')}" placeholder="#btnSubmit, table.result..." /></label>
          <label class="field"><span>Giá trị / URL / Thông báo</span><input class="input mono s-val" value="${esc(s.value || '')}" placeholder="{date_range}, {input_item}..." /></label>
          <label class="field"><span>Delay (ms) / Bỏ dòng đầu</span><input type="number" class="input mono s-ms" value="${esc(s.type === 'extract_table' ? (s.skipRows || 0) : (s.ms || 400))}" /></label>
        </div>`;

      const markCustomSteps = () => {
        if (m.builtin && !m.useCustomSteps) {
          m.useCustomSteps = true;
          const cb = $('f-use-steps');
          if (cb) cb.checked = true;
        }
      };

      card.querySelector('.s-type').addEventListener('change', (e) => { s.type = e.target.value; markCustomSteps(); renderFlowEditor(); });
      card.querySelector('.s-note').addEventListener('input', (e) => { s.note = e.target.value; markCustomSteps(); });
      card.querySelector('.s-sel').addEventListener('input', (e) => { s.selector = e.target.value.trim(); markCustomSteps(); });
      card.querySelector('.s-val').addEventListener('input', (e) => { s.value = e.target.value; markCustomSteps(); });
      card.querySelector('.s-ms').addEventListener('input', (e) => {
        const n = Number(e.target.value) || 0;
        if (s.type === 'extract_table') s.skipRows = n; else s.ms = n;
        markCustomSteps();
      });
      card.querySelector('.s-up').addEventListener('click', () => {
        if (!Array.isArray(m.steps) || si <= 0) return;
        [m.steps[si - 1], m.steps[si]] = [m.steps[si], m.steps[si - 1]];
        markCustomSteps(); renderFlowEditor();
      });
      card.querySelector('.s-down').addEventListener('click', () => {
        if (!Array.isArray(m.steps) || si >= m.steps.length - 1) return;
        [m.steps[si + 1], m.steps[si]] = [m.steps[si], m.steps[si + 1]];
        markCustomSteps(); renderFlowEditor();
      });
      card.querySelector('.s-del').addEventListener('click', () => {
        if (!Array.isArray(m.steps)) return;
        m.steps.splice(si, 1);
        markCustomSteps(); renderFlowEditor();
      });
      sWrap.appendChild(card);
    });

    if ($('f-reset-steps')) {
      $('f-reset-steps').addEventListener('click', () => {
        const defMod = ZIPAUTO_CONFIG.DEFAULTS.MODULES[selectedFlowId];
        m.steps = defMod && Array.isArray(defMod.steps) ? JSON.parse(JSON.stringify(defMod.steps)) : [];
        m.useCustomSteps = false;
        renderFlowEditor();
        toast('Đã khôi phục các bước mặc định của module.');
      });
    }

    $('f-add-step').addEventListener('click', () => {
      if (!Array.isArray(m.steps)) m.steps = [];
      m.steps.push({ type: 'wait', selector: 'table', ms: 500, note: 'Bước mới' });
      if (m.builtin) m.useCustomSteps = true;
      renderFlowEditor();
    });
  }

  $('flow-filter').addEventListener('input', renderFlowsList);
  $('btn-add-flow').addEventListener('click', () => {
    const newId = `CustomFlow_${Date.now().toString(36)}`;
    const code = String(cfg.moduleOrder.length + 1).padStart(2, '0');
    cfg.modules[newId] = {
      code, name: `Flow mới ${code}`, desc: 'Luồng cào dữ liệu tùy chỉnh',
      host: 'custom', customUrl: 'https://', path: '', query: [],
      step: 'FILL_FORM_AND_SCRAPE', sheet: `WH_Custom_${code}`, builtin: false,
      input: { source: 'date_range', items: [] },
      steps: [
        { type: 'wait', selector: 'table', ms: 800, note: 'Đợi bảng tải' },
        { type: 'pause_user', value: 'Kiểm tra dữ liệu rồi bấm Tiếp tục...', note: 'Xác nhận thủ công' },
        { type: 'extract_table', selector: '', skipRows: 0, note: 'Đọc bảng kết quả' }
      ],
      output: { type: 'google_sheets', sheetFileId: '', sheetName: `WH_Custom_${code}`, writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' }
    };
    cfg.moduleOrder.push(newId);
    selectedFlowId = newId;
    renderAll();
    toast('Đã tạo Flow mới! Hãy cấu hình URL, các bước và bấm Lưu.');
  });

  // =========================================================================
  // TAB 3: INPUT DATA & TRANSFORM RULES
  // =========================================================================
  function renderDataSelect() {
    const sel = $('data-module-select');
    sel.innerHTML = cfg.moduleOrder.map((id) => {
      const m = cfg.modules[id];
      return m ? `<option value="${esc(id)}" ${id === selectedDataModId ? 'selected' : ''}>[${esc(m.code || '—')}] ${esc(m.name)} (${esc(m.sheet || '')})</option>` : '';
    }).join('');
  }

  const parseNums = (str) => String(str || '').split(',').map((s) => s.trim()).filter((s) => s !== '' && !isNaN(Number(s))).map(Number);

  function renderDataEditor() {
    const wrap = $('data-editor');
    const m = selectedDataModId && cfg.modules[selectedDataModId];
    if (!m) { wrap.innerHTML = ''; return; }

    if (!m.input) m.input = { source: 'date_range', items: [] };
    const rule = cfg.transformRules[selectedDataModId] || {
      enabled: false, filterNoData: true, parseNumbers: true, prependDate: false,
      skipFirstRows: 0, skipLastRows: 0, dateCols: [], dateTimeCols: [], keepTextCols: [], selectCols: [],
      filterRules: [], replaceRules: []
    };

    const ensureRule = () => { cfg.transformRules[selectedDataModId] = rule; };

    wrap.innerHTML = `
      <div class="card">
        <h3>Nguồn Input Data cho "${esc(m.name)}"</h3>
        <div class="grid-2">
          <label class="field">
            <span>Kiểu dữ liệu đầu vào</span>
            <select id="d-input-src" class="input">
              <option value="date_range" ${m.input.source === 'date_range' ? 'selected' : ''}>Khoảng ngày từ Popup (date_range)</option>
              <option value="single_date" ${m.input.source === 'single_date' ? 'selected' : ''}>1 ngày đơn từ Popup (single_date)</option>
              <option value="uid_list" ${m.input.source === 'uid_list' ? 'selected' : ''}>Danh sách UID nhập ở Popup (lặp từng UID)</option>
              <option value="static_list" ${m.input.source === 'static_list' ? 'selected' : ''}>Danh sách cố định bên dưới (lặp {input_item})</option>
              <option value="none" ${m.input.source === 'none' ? 'selected' : ''}>Không cần Input</option>
            </select>
          </label>
          <label class="field">
            <span>Danh sách giá trị cố định (dùng khi chọn static_list, mỗi dòng 1 item)</span>
            <textarea id="d-input-items" class="input mono" rows="3" placeholder="item_1&#10;item_2">${esc((m.input.items || []).join('\n'))}</textarea>
          </label>
        </div>
      </div>

      <div class="card">
        <h3>
          <span>Quy tắc Xử lý Dữ liệu (Transform Engine)</span>
          <label class="check-field"><input type="checkbox" id="t-enabled" ${rule.enabled ? 'checked' : ''} /> Bật quy tắc tùy biến cho module này</label>
        </h3>

        <div class="btn-row">
          <label class="check-field"><input type="checkbox" id="t-nodata" ${rule.filterNoData !== false ? 'checked' : ''} /> Tự động lọc dòng rỗng / No data</label>
          <label class="check-field"><input type="checkbox" id="t-num" ${rule.parseNumbers !== false ? 'checked' : ''} /> Tự động ép kiểu số & %</label>
          <label class="check-field"><input type="checkbox" id="t-prepend" ${rule.prependDate ? 'checked' : ''} /> Chèn ngày (=DATE) vào đầu mỗi dòng</label>
        </div>

        <div class="grid-4">
          <label class="field"><span>Bỏ N dòng đầu</span><input type="number" id="t-skip-first" class="input mono" value="${esc(rule.skipFirstRows || 0)}" /></label>
          <label class="field"><span>Bỏ N dòng cuối</span><input type="number" id="t-skip-last" class="input mono" value="${esc(rule.skipLastRows || 0)}" /></label>
          <label class="field"><span>Cột ép =DATE() (index từ 0)</span><input id="t-date-cols" class="input mono" value="${esc((rule.dateCols || []).join(', '))}" placeholder="vd: 0, 2" /></label>
          <label class="field"><span>Cột ép =DATE+TIME()</span><input id="t-dt-cols" class="input mono" value="${esc((rule.dateTimeCols || []).join(', '))}" placeholder="vd: 1" /></label>
        </div>

        <div class="grid-2">
          <label class="field"><span>Cột giữ nguyên dạng Text (không ép số)</span><input id="t-text-cols" class="input mono" value="${esc((rule.keepTextCols || []).join(', '))}" placeholder="vd: 0, 3" /></label>
          <label class="field"><span>Chỉ giữ / sắp xếp lại cột (để trống = giữ tất cả)</span><input id="t-select-cols" class="input mono" value="${esc((rule.selectCols || []).join(', '))}" placeholder="vd: 0, 1, 4, 2" /></label>
        </div>

        <div class="grid-2">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="font-size:12.5px">Điều kiện lọc dòng</strong>
              <button type="button" class="btn sm" id="t-add-filter">+ Thêm lọc</button>
            </div>
            <div id="t-filters" class="stack-sm"></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="font-size:12.5px">Tìm & Thay thế chuỗi</strong>
              <button type="button" class="btn sm" id="t-add-replace">+ Thêm thay thế</button>
            </div>
            <div id="t-replaces" class="stack-sm"></div>
          </div>
        </div>
      </div>`;

    $('d-input-src').addEventListener('change', (e) => { m.input.source = e.target.value; });
    $('d-input-items').addEventListener('input', (e) => { m.input.items = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean); });

    $('t-enabled').addEventListener('change', (e) => { rule.enabled = e.target.checked; ensureRule(); });
    $('t-nodata').addEventListener('change', (e) => { rule.filterNoData = e.target.checked; ensureRule(); });
    $('t-num').addEventListener('change', (e) => { rule.parseNumbers = e.target.checked; ensureRule(); });
    $('t-prepend').addEventListener('change', (e) => { rule.prependDate = e.target.checked; ensureRule(); });
    $('t-skip-first').addEventListener('input', (e) => { rule.skipFirstRows = Number(e.target.value) || 0; ensureRule(); });
    $('t-skip-last').addEventListener('input', (e) => { rule.skipLastRows = Number(e.target.value) || 0; ensureRule(); });
    $('t-date-cols').addEventListener('input', (e) => { rule.dateCols = parseNums(e.target.value); ensureRule(); });
    $('t-dt-cols').addEventListener('input', (e) => { rule.dateTimeCols = parseNums(e.target.value); ensureRule(); });
    $('t-text-cols').addEventListener('input', (e) => { rule.keepTextCols = parseNums(e.target.value); ensureRule(); });
    $('t-select-cols').addEventListener('input', (e) => { rule.selectCols = parseNums(e.target.value); ensureRule(); });

    const fWrap = $('t-filters');
    (rule.filterRules || []).forEach((fr, fi) => {
      const r = document.createElement('div');
      r.style.cssText = 'display:grid;grid-template-columns:64px 115px 1fr auto;gap:6px';
      r.innerHTML = `
        <input type="number" class="input mono fr-col" value="${esc(fr.col)}" title="Cột (0..n)" />
        <select class="input fr-op">
          <option value="not_empty" ${fr.op === 'not_empty' ? 'selected' : ''}>Không rỗng</option>
          <option value="contains" ${fr.op === 'contains' ? 'selected' : ''}>Chứa</option>
          <option value="not_contains" ${fr.op === 'not_contains' ? 'selected' : ''}>Không chứa</option>
          <option value="equals" ${fr.op === 'equals' ? 'selected' : ''}>Bằng</option>
          <option value="not_equals" ${fr.op === 'not_equals' ? 'selected' : ''}>Khác</option>
        </select>
        <input class="input fr-val" value="${esc(fr.value || '')}" placeholder="Giá trị..." />
        <button type="button" class="btn sm danger">✕</button>`;
      r.querySelector('.fr-col').addEventListener('input', (e) => { fr.col = Number(e.target.value) || 0; ensureRule(); });
      r.querySelector('.fr-op').addEventListener('change', (e) => { fr.op = e.target.value; ensureRule(); });
      r.querySelector('.fr-val').addEventListener('input', (e) => { fr.value = e.target.value; ensureRule(); });
      r.querySelector('button').addEventListener('click', () => { rule.filterRules.splice(fi, 1); ensureRule(); renderDataEditor(); });
      fWrap.appendChild(r);
    });
    $('t-add-filter').addEventListener('click', () => {
      if (!Array.isArray(rule.filterRules)) rule.filterRules = [];
      rule.filterRules.push({ col: 0, op: 'not_empty', value: '' });
      ensureRule(); renderDataEditor();
    });

    const rWrap = $('t-replaces');
    (rule.replaceRules || []).forEach((rr, ri) => {
      const r = document.createElement('div');
      r.style.cssText = 'display:grid;grid-template-columns:64px 1fr 1fr auto;gap:6px';
      r.innerHTML = `
        <input type="number" class="input mono rr-col" value="${esc(rr.col)}" title="-1 = tất cả cột" />
        <input class="input mono rr-find" value="${esc(rr.find || '')}" placeholder="Tìm..." />
        <input class="input mono rr-rep" value="${esc(rr.replace || '')}" placeholder="Thay bằng..." />
        <button type="button" class="btn sm danger">✕</button>`;
      r.querySelector('.rr-col').addEventListener('input', (e) => { rr.col = Number(e.target.value); ensureRule(); });
      r.querySelector('.rr-find').addEventListener('input', (e) => { rr.find = e.target.value; ensureRule(); });
      r.querySelector('.rr-rep').addEventListener('input', (e) => { rr.replace = e.target.value; ensureRule(); });
      r.querySelector('button').addEventListener('click', () => { rule.replaceRules.splice(ri, 1); ensureRule(); renderDataEditor(); });
      rWrap.appendChild(r);
    });
    $('t-add-replace').addEventListener('click', () => {
      if (!Array.isArray(rule.replaceRules)) rule.replaceRules = [];
      rule.replaceRules.push({ col: -1, find: '', replace: '' });
      ensureRule(); renderDataEditor();
    });
  }

  $('data-module-select').addEventListener('change', (e) => {
    selectedDataModId = e.target.value;
    renderDataEditor();
  });

  // =========================================================================
  // TAB 4: OUTPUT & FILE SHEETS
  // =========================================================================
  function renderSheets() {
    const wrap = $('sheets-list');
    wrap.innerHTML = '';
    const brandOpts = (selected) => `<option value="">-- Dùng chung / Không gắn Brand --</option>` +
      Object.values(cfg.brands).map((b) => `<option value="${esc(b.id)}" ${selected === b.id ? 'selected' : ''}>${esc(b.label || b.id)}</option>`).join('');

    cfg.sheets.forEach((s, si) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:1.1fr 1.8fr 1fr auto;gap:8px;align-items:center';
      row.innerHTML = `
        <input class="input s-name" value="${esc(s.name)}" placeholder="Tên gợi nhớ file Sheet" />
        <input class="input mono s-sid" value="${esc(s.spreadsheetId)}" placeholder="Spreadsheet ID" />
        <select class="input s-brand">${brandOpts(s.brandId)}</select>
        <button type="button" class="btn sm danger">✕</button>`;
      row.querySelector('.s-name').addEventListener('input', (e) => { s.name = e.target.value; renderOutputMapping(); });
      row.querySelector('.s-sid').addEventListener('input', (e) => { s.spreadsheetId = e.target.value.trim(); });
      row.querySelector('.s-brand').addEventListener('change', (e) => { s.brandId = e.target.value; });
      row.querySelector('button').addEventListener('click', () => {
        if (!confirm(`Xóa file Sheet "${s.name}"?`)) return;
        cfg.sheets.splice(si, 1);
        renderSheets(); renderOutputMapping();
      });
      wrap.appendChild(row);
    });
  }

  $('btn-add-sheet').addEventListener('click', () => {
    cfg.sheets.push({ id: `sheet_${Date.now().toString(36)}`, name: 'File Sheet mới', spreadsheetId: '', brandId: '', desc: '' });
    renderSheets(); renderOutputMapping();
  });

  function renderOutputMapping() {
    const tbody = $('output-mapping-body');
    tbody.innerHTML = '';
    const sheetOpts = (selId) => `<option value="">Theo Brand mặc định</option>` +
      cfg.sheets.map((s) => `<option value="${esc(s.id)}" ${s.id === selId ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

    cfg.moduleOrder.forEach((id) => {
      const m = cfg.modules[id];
      if (!m) return;
      if (!m.output) m.output = { type: 'google_sheets', sheetFileId: '', sheetName: m.sheet || '', writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' };
      const out = m.output;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>[${esc(m.code || '—')}] ${esc(m.name)}</strong></td>
        <td>
          <select class="input o-type">
            <option value="google_sheets" ${out.type === 'google_sheets' ? 'selected' : ''}>Google Sheets</option>
            <option value="csv" ${out.type === 'csv' ? 'selected' : ''}>Tải file CSV</option>
            <option value="json" ${out.type === 'json' ? 'selected' : ''}>Tải file JSON</option>
            <option value="clipboard" ${out.type === 'clipboard' ? 'selected' : ''}>Copy Clipboard</option>
          </select>
        </td>
        <td><select class="input o-file">${sheetOpts(out.sheetFileId)}</select></td>
        <td><input class="input mono o-tab" value="${esc(out.sheetName || m.sheet || '')}" /></td>
        <td>
          <select class="input o-mode">
            <option value="APPEND" ${out.writeMode !== 'OVERWRITE' ? 'selected' : ''}>Ghi nối tiếp (APPEND)</option>
            <option value="OVERWRITE" ${out.writeMode === 'OVERWRITE' ? 'selected' : ''}>Ghi đè (OVERWRITE)</option>
          </select>
        </td>
        <td>
          <select class="input o-fmt">
            <option value="USER_ENTERED" ${out.valueInputOption !== 'RAW' ? 'selected' : ''}>Công thức (USER_ENTERED)</option>
            <option value="RAW" ${out.valueInputOption === 'RAW' ? 'selected' : ''}>Thô (RAW)</option>
          </select>
        </td>`;
      tr.querySelector('.o-type').addEventListener('change', (e) => { out.type = e.target.value; });
      tr.querySelector('.o-file').addEventListener('change', (e) => { out.sheetFileId = e.target.value; });
      tr.querySelector('.o-tab').addEventListener('input', (e) => { out.sheetName = e.target.value.trim(); m.sheet = out.sheetName; });
      tr.querySelector('.o-mode').addEventListener('change', (e) => { out.writeMode = e.target.value; });
      tr.querySelector('.o-fmt').addEventListener('change', (e) => { out.valueInputOption = e.target.value; });
      tbody.appendChild(tr);
    });
  }

  $('btn-test-oauth').addEventListener('click', () => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) toast('Lỗi OAuth: ' + chrome.runtime.lastError.message, false);
      else if (token) toast('Xác thực Google Sheets OAuth2 thành công!');
    });
  });

  // =========================================================================
  // TAB 5: BACKUP & GLOBAL SAVE
  // =========================================================================
  $('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `zipauto-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast('Đã tải xuống file sao lưu JSON.');
  });

  $('import-json-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || !parsed.brands || !parsed.modules) {
        throw new Error('File JSON không đúng định dạng cấu hình ZIPAUTO.');
      }
      await ZIPAUTO_CONFIG.saveUserConfig(parsed);
      cfg = ZIPAUTO_CONFIG.getSnapshot();
      selectedFlowId = cfg.moduleOrder[0] || null;
      selectedDataModId = cfg.moduleOrder[0] || null;
      renderAll();
      toast('Đã nhập và lưu cấu hình từ JSON thành công!');
    } catch (err) {
      toast('Lỗi nhập JSON: ' + err.message, false);
    } finally {
      e.target.value = '';
    }
  });

  $('btn-clear-pass').addEventListener('click', async () => {
    await chrome.storage.local.remove('CP_BACKEND_PASS');
    toast('Đã xóa mật khẩu CPBackend đã lưu.');
  });

  $('btn-reset-default').addEventListener('click', async () => {
    if (!confirm('Khôi phục toàn bộ Brands, Flows, Rules và Sheets về mặc định?')) return;
    cfg = await ZIPAUTO_CONFIG.resetUserConfig();
    selectedFlowId = cfg.moduleOrder[0] || null;
    selectedDataModId = cfg.moduleOrder[0] || null;
    renderAll();
    toast('Đã khôi phục cấu hình mặc định!');
  });

  $('btn-save-all').addEventListener('click', async () => {
    try {
      await ZIPAUTO_CONFIG.saveUserConfig(cfg);
      chrome.runtime.sendMessage({ action: 'SYNC_CUSTOM_DOMAINS' }, () => {});
      toast('✓ Đã lưu toàn bộ cấu hình thành công!');
    } catch (err) {
      toast('Lỗi lưu cấu hình: ' + err.message, false);
    }
  });

  function renderAll() {
    renderBrands();
    renderFlowsList();
    renderFlowEditor();
    renderDataSelect();
    renderDataEditor();
    renderSheets();
    renderOutputMapping();
  }

  renderAll();
});