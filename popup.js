/** ZIPAUTO CRM Scraper Pro - Popup controller. Dữ liệu module/brand lấy từ shared/config.js. */
const { MODULES, MODULE_ORDER, BRANDS } = ZIPAUTO_CONFIG;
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

const SELECTABLE_IDS = MODULE_ORDER.filter((id) => !MODULES[id].disabled);
const SINGLE_DATE_IDS = SELECTABLE_IDS.filter((id) => MODULES[id].singleDate);
const SINGLE_DATE_CODES = SINGLE_DATE_IDS.map((id) => MODULES[id].code).join(', ');
const OPTIONS_KEY = 'ZIPAUTO_USER_OPTIONS';

document.addEventListener('DOMContentLoaded', async () => {
  const $ = (id) => document.getElementById(id);
  const el = {
    brandBtns: document.querySelectorAll('.brand-btn'), presetBtns: document.querySelectorAll('.preset-btn'),
    badge: $('date-range-badge'), customDates: $('custom-date-inputs'), from: $('date-from'), to: $('date-to'),
    singleWarn: $('single-date-warning'), modList: $('modules-list'), setup: $('setup'),
    customBox: $('custom-data-box'), pills: document.querySelectorAll('.range-pill'),
    fromToRow: $('from-to-inputs'), fromDt: $('custom-from-dt'), toDt: $('custom-to-dt'), fieldsGrid: $('custom-fields-grid'),
    uidText: $('custom-uid-text'), uidCount: $('uid-count-badge'), btnPaste: $('btn-paste-uids'),
    btnStart: $('btn-start'), banner: $('running-banner'), runTitle: $('running-title'), runSub: $('running-sub'),
    runBrand: $('running-brand'), btnPause: $('btn-pause'), bar: $('progress-bar-fill'), progText: $('progress-text'),
    log: $('log-box'), errBox: $('error-alert'), errMsg: $('error-message')
  };

  const defaultFromTo = () => {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const t = new Date();
    return { from: `${toIsoDate(y)} 00:00`, to: `${toIsoDate(t)} 00:00` };
  };

  const ui = {
    brand: '122', preset: 'yesterday',
    modules: ['Module_NRU', 'Module_WL_Day', 'Module_Custom_Data'],
    customRanges: ['TODAY', 'YESTERDAY'], customFields: CUSTOM_FIELDS.map((f) => f.id)
  };
  let lastLog = '';
  let running = false;
  const startLabel = () => (ui.modules.length ? `Chạy ${ui.modules.length} module` : 'Chọn dữ liệu để chạy');

  // ---------- Tiện ích ----------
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

  // ---------- Lưu / khôi phục tuỳ chọn ----------
  const snapshot = () => ({
    brand: ui.brand, datePreset: ui.preset, dateFrom: el.from.value, dateTo: el.to.value,
    selectedModules: ui.modules, customDateRanges: ui.customRanges, customFromDate: el.fromDt.value,
    customToDate: el.toDt.value, customFields: ui.customFields, customUidText: el.uidText.value
  });
  const save = () => chrome.storage.local.set({ [OPTIONS_KEY]: snapshot() });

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

  // ---------- Hiển thị ----------
  function refresh() {
    el.brandBtns.forEach((b) => { const on = b.dataset.brand === ui.brand; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    el.presetBtns.forEach((b) => { const on = b.dataset.preset === ui.preset; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    el.customDates.classList.toggle('hidden', ui.preset !== 'custom');
    el.badge.textContent = !el.from.value ? '' : el.from.value === el.to.value ? toDisplayDate(el.from.value) : dateRangeStr();

    const multi = el.from.value !== el.to.value;
    el.singleWarn.textContent = `Module ${SINGLE_DATE_CODES} chỉ nhận một ngày.`;
    el.singleWarn.classList.toggle('hidden', !(multi && ui.modules.some((m) => SINGLE_DATE_IDS.includes(m))));

    el.modList.querySelectorAll('.row').forEach((r) => {
      r.querySelector('input').checked = ui.modules.includes(r.dataset.id);
      r.classList.toggle('needs-single', multi && SINGLE_DATE_IDS.includes(r.dataset.id));
    });
    el.customBox.classList.toggle('hidden', !ui.modules.includes('Module_Custom_Data'));

    el.pills.forEach((p) => { const on = ui.customRanges.includes(p.dataset.range); p.classList.toggle('active', on); p.setAttribute('aria-pressed', on); });
    el.fromToRow.classList.toggle('hidden', !ui.customRanges.includes('FROM_TO'));

    el.fieldsGrid.querySelectorAll('.row').forEach((r) => { r.querySelector('input').checked = ui.customFields.includes(r.dataset.id); });
    el.uidCount.textContent = uidList().length;

    if (!running) { el.btnStart.textContent = startLabel(); el.btnStart.disabled = !ui.modules.length; }
  }

  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const change = (fn) => () => { fn(); refresh(); save(); };

  function applyPreset(preset) {
    ui.preset = preset;
    const today = new Date(); let from = new Date(), to = new Date();
    if (preset === 'yesterday') { from.setDate(today.getDate() - 1); to = new Date(from); }
    else if (preset === 'last_month') { from = new Date(today.getFullYear(), today.getMonth() - 1, 1); to = new Date(today.getFullYear(), today.getMonth(), 0); }
    if (preset !== 'custom' || !el.from.value) { el.from.value = toIsoDate(from); el.to.value = toIsoDate(to); }
  }

  // ---------- Render danh sách ----------
  function makeRow(id, code, name, onToggle, locked) {
    const row = document.createElement('label');
    row.className = 'row'; row.dataset.id = id;
    row.innerHTML = '<input type="checkbox" /><span class="code"></span><span class="name"></span>';
    row.querySelector('.code').textContent = code;
    row.querySelector('.name').textContent = name;
    row.title = name;
    if (locked) {
      row.classList.add('locked');
      row.title = `${name} (tạm khóa)`;
      row.querySelector('input').disabled = true;
      return row; // không gắn sự kiện change
    }
    row.querySelector('input').addEventListener('change', change(onToggle));
    return row;
  }
  MODULE_ORDER.forEach((id) => {
    const m = MODULES[id];
    el.modList.appendChild(makeRow(id, m.code, m.name, () => { ui.modules = toggle(ui.modules, id); }, !!m.disabled));
  });
  CUSTOM_FIELDS.forEach((f) => {
    el.fieldsGrid.appendChild(makeRow(f.id, f.col, f.label, () => { ui.customFields = toggle(ui.customFields, f.id); }));
  });

  // ---------- Sự kiện ----------
  el.brandBtns.forEach((b) => b.addEventListener('click', change(() => { ui.brand = b.dataset.brand; })));
  el.presetBtns.forEach((b) => b.addEventListener('click', change(() => applyPreset(b.dataset.preset))));
  el.from.addEventListener('change', change(() => {}));
  el.to.addEventListener('change', change(() => {}));
  $('btn-select-all').addEventListener('click', change(() => { ui.modules = [...SELECTABLE_IDS]; }));
  $('btn-clear-all').addEventListener('click', change(() => { ui.modules = []; }));
  el.pills.forEach((p) => p.addEventListener('click', change(() => {
    const next = toggle(ui.customRanges, p.dataset.range);
    if (next.length) ui.customRanges = next; // luôn giữ ít nhất 1 khoảng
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
      el.btnPaste.textContent = 'Đã dán'; setTimeout(() => { el.btnPaste.textContent = 'Dán từ clipboard'; }, 1500);
    } catch (_) {
      el.uidText.focus();
      showError('Không đọc được Clipboard. Hãy bấm vào ô UID và nhấn Ctrl+V.');
    }
  });

  el.btnStart.addEventListener('click', () => {
    showError(null);
    if (!ui.modules.length) return showError('Vui lòng chọn ít nhất 1 module để tiếp tục.');
    if (el.from.value !== el.to.value && ui.modules.some((m) => SINGLE_DATE_IDS.includes(m))) {
      return showError(`Module ${SINGLE_DATE_CODES} chỉ nhận một ngày (Từ ngày = Đến ngày).`);
    }
    if (ui.modules.includes('Module_Custom_Data')) {
      if (!uidList().length) return showError('Module 13: Vui lòng dán ít nhất 1 UID vào danh sách.');
      if (!ui.customRanges.length) return showError('Module 13: Vui lòng chọn ít nhất 1 khoảng ngày.');
      if (!ui.customFields.length) return showError('Module 13: Vui lòng chọn ít nhất 1 trường dữ liệu cần lấy.');
    }
    const def = defaultFromTo();
    const range = dateRangeStr();
    const payload = {
      brand: ui.brand,
      moduleQueue: MODULE_ORDER.filter((m) => ui.modules.includes(m) && !MODULES[m].disabled), // luôn chạy theo thứ tự 01 → 13
      dateRange: range,
      customConfig: {
        selectedDateRanges: ui.customRanges,
        customFromDate: el.fromDt.value || def.from,
        customToDate: el.toDt.value || def.to,
        selectedFields: ui.customFields,
        uidList: uidList()
      }
    };
    log('info', `Bắt đầu cào ${payload.moduleQueue.length} module cho ${BRANDS[ui.brand].label} (${range})...`);
    running = true; el.btnStart.disabled = true; el.btnStart.textContent = 'Đang khởi động...';
    chrome.runtime.sendMessage({ action: 'START_MULTI_SCRAPING', payload }, (res) => {
      const err = chrome.runtime.lastError ? chrome.runtime.lastError.message : (res && !res.success ? res.error : null);
      if (err) { log('error', 'Lỗi khởi động: ' + err); showError(err); running = false; refresh(); }
      else log('success', 'Đã mở tab CRM và khởi động.');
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
    log('info', 'Đang yêu cầu Google OAuth token...');
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) { log('error', 'Lỗi Google Auth: ' + chrome.runtime.lastError.message); showError('Lỗi đăng nhập Google: ' + chrome.runtime.lastError.message); }
      else if (token) log('success', 'Xác thực Google Sheets thành công!');
    });
  });
  $('btn-open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());

  // ---------- Trạng thái chạy (dùng chung cho lúc mở popup và khi storage đổi) ----------
  function renderRun(st) {
    running = !!(st && st.isRunning && !st.isStopped);
    el.banner.classList.toggle('hidden', !running);
    el.setup.classList.toggle('hidden', running);
    if (running) {
      const pct = st.progressPercent || 0;
      el.runTitle.textContent = (MODULES[st.module] && MODULES[st.module].name) || st.module || '';
      el.runBrand.textContent = (BRANDS[st.brand] || { label: 'BC' + st.brand }).label;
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

  // ---------- Khởi tạo ----------
  const def = defaultFromTo();
  el.fromDt.value = def.from; el.toDt.value = def.to;
  applyPreset('yesterday');
  const saved = await chrome.storage.local.get([OPTIONS_KEY, 'SCRAPER_STATE']);
  apply(saved[OPTIONS_KEY]);
  if (ui.preset !== 'custom') applyPreset(ui.preset); // ngày luôn tính lại theo hôm nay
  refresh();
  renderRun(saved.SCRAPER_STATE);
});
