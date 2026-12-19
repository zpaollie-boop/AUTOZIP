/** ZIPAUTO CRM Scraper Pro v3 - Popup controller (đọc cấu hình động từ ZIPAUTO_CONFIG). */
const { toIsoDate } = ZIPAUTO_DATES;

const CUSTOM_FIELDS = [
  { id: 'register_date', col: 'B', label: 'Ngày đăng ký' },
  { id: 'game_id', col: 'C', label: 'ID Game' },
  { id: 'game_big_win', col: 'D', label: 'Game Big Win' },
  { id: 'deposit', col: 'E', label: 'Nạp' },
  { id: 'withdraw', col: 'F', label: 'Rút' },
  { id: 'turnover', col: 'G', label: 'Doanh Thu' },
  { id: 'winloss', col: 'H', label: 'Thắng Thua' },
  { id: 'ridecom', col: 'I', label: 'Ridecom' },
  { id: 'other_promotion', col: 'J', label: 'Khuyến Mãi Khác' }
];

const OPTIONS_KEY = 'ZIPAUTO_USER_OPTIONS';

document.addEventListener('DOMContentLoaded', async () => {
  await ZIPAUTO_CONFIG.ready();
  const { MODULES, MODULE_ORDER, BRANDS, BRAND_ORDER } = ZIPAUTO_CONFIG;

  const $ = (id) => document.getElementById(id);
  const el = {
    brandList: $('brand-list'), presetBtns: document.querySelectorAll('.preset-btn'),
    badge: $('date-range-badge'), customDates: $('custom-date-inputs'), from: $('date-from'), to: $('date-to'),
    singleWarn: $('single-date-warning'), modSearch: $('module-search'), modCount: $('mod-count-badge'),
    modList: $('modules-list'), setup: $('setup'),
    customBox: $('custom-data-box'), customDatesGroup: $('custom-dates-group'), customFieldsGroup: $('custom-fields-group'),
    pills: document.querySelectorAll('.range-pill'),
    fromToRow: $('from-to-inputs'), fromDt: $('custom-from-dt'), toDt: $('custom-to-dt'), fieldsGrid: $('custom-fields-grid'),
    uidText: $('custom-uid-text'), uidCount: $('uid-count-badge'), btnPaste: $('btn-paste-uids'),
    btnStart: $('btn-start'), banner: $('running-banner'), runTitle: $('running-title'), runSub: $('running-sub'),
    runBrand: $('running-brand'), btnPause: $('btn-pause'), bar: $('progress-bar-fill'), progText: $('progress-text'),
    log: $('log-box'), errBox: $('error-alert'), errMsg: $('error-message')
  };

  const getSelectableIds = () => MODULE_ORDER.filter((id) => MODULES[id] && !MODULES[id].disabled);
  const getSingleDateIds = () => getSelectableIds().filter((id) => MODULES[id].singleDate);

  const defaultFromTo = () => {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const t = new Date();
    return { from: `${toIsoDate(y)} 00:00`, to: `${toIsoDate(t)} 00:00` };
  };

  const firstBrandId = (BRAND_ORDER && BRAND_ORDER[0]) || Object.keys(BRANDS)[0] || '122';
  const ui = {
    brand: firstBrandId, preset: 'yesterday', search: '',
    modules: ['Module_NRU', 'Module_WL_Day'].filter((m) => MODULES[m] && !MODULES[m].disabled),
    customRanges: ['TODAY', 'YESTERDAY'], customFields: CUSTOM_FIELDS.map((f) => f.id)
  };
  let lastLog = '';
  let running = false;

  const toDisplayDate = (v) => { const p = (v || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : v || ''; };
  const uidList = () => el.uidText.value.split('\n').map((s) => s.trim()).filter(Boolean);
  const dateRangeStr = () => `${toDisplayDate(el.from.value)} - ${toDisplayDate(el.to.value)}`;

  function showError(msg) { el.errMsg.textContent = msg || ''; el.errBox.classList.toggle('hidden', !msg); }
  function log(type, msg) {
    const d = document.createElement('div');
    d.className = 'log-row ' + type;
    d.textContent = `[${new Date().toLocaleTimeString('vi-VN', { hour12: false })}] ${msg}`;
    el.log.appendChild(d); el.log.scrollTop = el.log.scrollHeight;
  }

  const snapshot = () => ({
    brand: ui.brand, datePreset: ui.preset, dateFrom: el.from.value, dateTo: el.to.value,
    selectedModules: ui.modules, customDateRanges: ui.customRanges, customFromDate: el.fromDt.value,
    customToDate: el.toDt.value, customFields: ui.customFields, customUidText: el.uidText.value
  });
  const save = () => chrome.storage.local.set({ [OPTIONS_KEY]: snapshot() });

  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const change = (fn) => () => { fn(); refresh(); save(); };

  function renderBrands() {
    el.brandList.innerHTML = '';
    const order = (Array.isArray(BRAND_ORDER) && BRAND_ORDER.length) ? BRAND_ORDER : Object.keys(BRANDS);
    for (const id of order) {
      const b = BRANDS[id];
      if (!b) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'brand-btn';
      btn.dataset.brand = b.id;
      btn.textContent = b.label || b.id;
      btn.title = `${b.label} (${b.reportHost || b.adminHost || ''})`;
      btn.addEventListener('click', change(() => { ui.brand = b.id; }));
      el.brandList.appendChild(btn);
    }
  }

  function makeRow(id, code, name, tagText, onToggle, locked) {
    const row = document.createElement('label');
    row.className = 'row'; row.dataset.id = id;
    row.innerHTML = '<input type="checkbox" /><span class="code"></span><span class="name"></span>';
    row.querySelector('.code').textContent = code || '—';
    row.querySelector('.name').textContent = name;
    if (tagText) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = tagText;
      row.appendChild(tag);
    }
    row.title = name;
    if (locked) {
      row.classList.add('locked');
      row.title = `${name} (đang tắt)`;
      row.querySelector('input').disabled = true;
      return row;
    }
    row.querySelector('input').addEventListener('change', change(onToggle));
    return row;
  }

  function renderModules() {
    el.modList.innerHTML = '';
    const q = (ui.search || '').trim().toLowerCase();
    MODULE_ORDER.forEach((id) => {
      const m = MODULES[id];
      if (!m) return;
      if (q) {
        const hay = `${m.code || ''} ${m.name || ''} ${m.sheet || ''} ${m.desc || ''}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      const outType = (m.output && m.output.type) || 'google_sheets';
      const tag = outType !== 'google_sheets' ? (outType === 'clipboard' ? 'CLIP' : outType.toUpperCase()) : (!m.builtin ? 'FLOW' : '');
      const row = makeRow(id, m.code, m.name, tag, () => { ui.modules = toggle(ui.modules, id); }, !!m.disabled);
      row.title = `${m.name} → ${m.sheet || 'Sheet1'}${m.desc ? '\n' + m.desc : ''}`;
      el.modList.appendChild(row);
    });
  }

  function apply(o) {
    if (!o) return;
    if (BRANDS[o.brand]) ui.brand = o.brand;
    if (o.datePreset) ui.preset = o.datePreset;
    if (o.dateFrom) el.from.value = o.dateFrom;
    if (o.dateTo) el.to.value = o.dateTo;
    if (Array.isArray(o.selectedModules)) ui.modules = o.selectedModules.filter((m) => MODULES[m] && !MODULES[m].disabled);
    if (Array.isArray(o.customDateRanges)) ui.customRanges = o.customDateRanges;
    if (Array.isArray(o.customFields)) ui.customFields = o.customFields;
    if (o.customFromDate) el.fromDt.value = o.customFromDate;
    if (o.customToDate) el.toDt.value = o.customToDate;
    if (typeof o.customUidText === 'string') el.uidText.value = o.customUidText;
    refresh();
  }

  function refresh() {
    el.brandList.querySelectorAll('.brand-btn').forEach((b) => {
      const on = b.dataset.brand === ui.brand;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
    });
    el.presetBtns.forEach((b) => {
      const on = b.dataset.preset === ui.preset;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
    });
    el.customDates.classList.toggle('hidden', ui.preset !== 'custom');
    el.badge.textContent = !el.from.value ? '' : el.from.value === el.to.value ? toDisplayDate(el.from.value) : dateRangeStr();

    const singleIds = getSingleDateIds();
    const multi = el.from.value !== el.to.value;
    const conflicting = ui.modules.filter((m) => singleIds.includes(m)).map((id) => MODULES[id].code || MODULES[id].name);
    el.singleWarn.textContent = `Module ${conflicting.join(', ')} chỉ hỗ trợ 1 ngày (Từ = Đến).`;
    el.singleWarn.classList.toggle('hidden', !(multi && conflicting.length));

    el.modCount.textContent = `(${ui.modules.length}/${getSelectableIds().length})`;
    el.modList.querySelectorAll('.row').forEach((r) => {
      r.querySelector('input').checked = ui.modules.includes(r.dataset.id);
      r.classList.toggle('needs-single', multi && singleIds.includes(r.dataset.id));
    });

    const hasMod13 = ui.modules.includes('Module_Custom_Data');
    const hasUidFlow = ui.modules.some((id) => MODULES[id] && MODULES[id].input && MODULES[id].input.source === 'uid_list');
    el.customBox.classList.toggle('hidden', !(hasMod13 || hasUidFlow));
    el.customDatesGroup.classList.toggle('hidden', !hasMod13);
    el.customFieldsGroup.classList.toggle('hidden', !hasMod13);

    el.pills.forEach((p) => { const on = ui.customRanges.includes(p.dataset.range); p.classList.toggle('active', on); p.setAttribute('aria-pressed', on); });
    el.fromToRow.classList.toggle('hidden', !ui.customRanges.includes('FROM_TO'));

    el.fieldsGrid.querySelectorAll('.row').forEach((r) => { r.querySelector('input').checked = ui.customFields.includes(r.dataset.id); });
    el.uidCount.textContent = uidList().length;

    if (!running) {
      el.btnStart.textContent = ui.modules.length ? `Chạy ${ui.modules.length} module` : 'Chọn dữ liệu để chạy';
      el.btnStart.disabled = !ui.modules.length;
    }
  }

  function applyPreset(preset) {
    ui.preset = preset;
    const today = new Date(); let from = new Date(), to = new Date();
    if (preset === 'yesterday') { from.setDate(today.getDate() - 1); to = new Date(from); }
    else if (preset === 'last_month') { from = new Date(today.getFullYear(), today.getMonth() - 1, 1); to = new Date(today.getFullYear(), today.getMonth(), 0); }
    if (preset !== 'custom' || !el.from.value) { el.from.value = toIsoDate(from); el.to.value = toIsoDate(to); }
  }

  renderBrands();
  renderModules();
  CUSTOM_FIELDS.forEach((f) => {
    el.fieldsGrid.appendChild(makeRow(f.id, f.col, f.label, '', () => { ui.customFields = toggle(ui.customFields, f.id); }));
  });

  el.modSearch.addEventListener('input', () => { ui.search = el.modSearch.value; renderModules(); refresh(); });
  el.presetBtns.forEach((b) => b.addEventListener('click', change(() => applyPreset(b.dataset.preset))));
  el.from.addEventListener('change', change(() => {}));
  el.to.addEventListener('change', change(() => {}));
  $('btn-select-all').addEventListener('click', change(() => { ui.modules = [...getSelectableIds()]; }));
  $('btn-clear-all').addEventListener('click', change(() => { ui.modules = []; }));
  el.pills.forEach((p) => p.addEventListener('click', change(() => {
    const next = toggle(ui.customRanges, p.dataset.range);
    if (next.length) ui.customRanges = next;
  })));
  el.fromDt.addEventListener('change', save);
  el.toDt.addEventListener('change', save);
  $('btn-select-all-fields').addEventListener('click', change(() => { ui.customFields = CUSTOM_FIELDS.map((f) => f.id); }));
  $('btn-clear-fields').addEventListener('click', change(() => { ui.customFields = []; }));
  el.uidText.addEventListener('input', change(() => {}));
  $('btn-clear-uids').addEventListener('click', change(() => { el.uidText.value = ''; }));
  el.btnPaste.addEventListener('click', async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) throw new Error('empty');
      el.uidText.value = text; refresh(); save(); showError(null);
      el.btnPaste.textContent = 'Đã dán'; setTimeout(() => { el.btnPaste.textContent = 'Dán clipboard'; }, 1500);
    } catch (_) {
      el.uidText.focus();
      showError('Không đọc được Clipboard. Hãy bấm vào ô UID và nhấn Ctrl+V.');
    }
  });

  el.btnStart.addEventListener('click', () => {
    showError(null);
    if (!ui.modules.length) return showError('Vui lòng chọn ít nhất 1 module để tiếp tục.');
    const singleIds = getSingleDateIds();
    if (el.from.value !== el.to.value && ui.modules.some((m) => singleIds.includes(m))) {
      return showError('Một số module đã chọn chỉ hỗ trợ 1 ngày (Từ ngày = Đến ngày).');
    }
    const needsUid = ui.modules.includes('Module_Custom_Data') || ui.modules.some((id) => MODULES[id]?.input?.source === 'uid_list');
    if (needsUid && !uidList().length) return showError('Vui lòng nhập ít nhất 1 UID vào danh sách.');
    if (ui.modules.includes('Module_Custom_Data')) {
      if (!ui.customRanges.length) return showError('Module 13: Vui lòng chọn ít nhất 1 khoảng ngày.');
      if (!ui.customFields.length) return showError('Module 13: Vui lòng chọn ít nhất 1 cột cần lấy.');
    }
    const def = defaultFromTo();
    const range = dateRangeStr();
    const payload = {
      brand: ui.brand,
      moduleQueue: MODULE_ORDER.filter((m) => ui.modules.includes(m) && MODULES[m] && !MODULES[m].disabled),
      dateRange: range,
      customConfig: {
        selectedDateRanges: ui.customRanges,
        customFromDate: el.fromDt.value || def.from,
        customToDate: el.toDt.value || def.to,
        selectedFields: ui.customFields,
        uidList: uidList()
      }
    };
    log('info', `Khởi chạy ${payload.moduleQueue.length} module cho ${(BRANDS[ui.brand] && BRANDS[ui.brand].label) || ui.brand} (${range})...`);
    running = true; el.btnStart.disabled = true; el.btnStart.textContent = 'Đang khởi động...';
    chrome.runtime.sendMessage({ action: 'START_MULTI_SCRAPING', payload }, (res) => {
      const err = chrome.runtime.lastError ? chrome.runtime.lastError.message : (res && !res.success ? res.error : null);
      if (err) { log('error', 'Lỗi khởi động: ' + err); showError(err); running = false; refresh(); }
      else log('success', 'Đã mở tab và bắt đầu chạy.');
    });
  });

  el.btnPause.addEventListener('click', () => {
    const paused = el.btnPause.dataset.paused === '1';
    chrome.runtime.sendMessage({ action: paused ? 'RESUME_SCRAPING' : 'PAUSE_SCRAPING' });
  });
  $('btn-stop').addEventListener('click', () => {
    if (confirm('Dừng toàn bộ quy trình?')) {
      chrome.runtime.sendMessage({ action: 'STOP_SCRAPING' });
      log('error', 'Đã dừng tiến trình.');
    }
  });
  $('btn-google-auth').addEventListener('click', () => {
    log('info', 'Đang xác thực Google OAuth...');
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) { log('error', 'Lỗi Google Auth: ' + chrome.runtime.lastError.message); showError('Lỗi đăng nhập Google: ' + chrome.runtime.lastError.message); }
      else if (token) log('success', 'Xác thực Google Sheets thành công!');
    });
  });

  const openOptions = () => chrome.runtime.openOptionsPage();
  $('btn-open-options').addEventListener('click', openOptions);
  $('btn-open-options-top').addEventListener('click', openOptions);

  function renderRun(st) {
    running = !!(st && st.isRunning && !st.isStopped);
    el.banner.classList.toggle('hidden', !running);
    el.setup.classList.toggle('hidden', running);
    if (running) {
      const pct = st.progressPercent || 0;
      el.runTitle.textContent = (MODULES[st.module] && MODULES[st.module].name) || st.module || '';
      el.runBrand.textContent = (BRANDS[st.brand] && BRANDS[st.brand].label) || st.brand || '';
      el.runSub.textContent = `${pct}%`;
      el.bar.style.width = pct + '%';
      el.btnPause.dataset.paused = st.isPaused ? '1' : '0';
      el.btnPause.textContent = st.isPaused ? 'Tiếp tục' : 'Tạm dừng';
    } else {
      el.bar.style.width = '0%';
      refresh();
    }
    if (st && st.currentLog && st.currentLog !== lastLog) {
      lastLog = st.currentLog; el.progText.textContent = st.currentLog; log('info', st.currentLog);
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.SCRAPER_STATE) renderRun(changes.SCRAPER_STATE.newValue);
  });

  const def = defaultFromTo();
  el.fromDt.value = def.from; el.toDt.value = def.to;
  applyPreset('yesterday');
  const saved = await chrome.storage.local.get([OPTIONS_KEY, 'SCRAPER_STATE']);
  apply(saved[OPTIONS_KEY]);
  if (ui.preset !== 'custom') applyPreset(ui.preset);
  refresh();
  renderRun(saved.SCRAPER_STATE);
});