/**
 * ZIPAUTO v3 - Cấu hình động dùng chung (Service Worker + Content Script + Popup + Options).
 * Nguồn duy nhất cho: Brand/Domain, Module/Flow (URL, Path, Query, Steps, Input, Transform, Output), Sheet Files.
 * Tự động đồng bộ từ chrome.storage.local (key: ZIPAUTO_USER_CONFIG) và giữ tương thích ngược 100%.
 */
(function (root) {
  const STORAGE_KEY = 'ZIPAUTO_USER_CONFIG';
  const FILL = 'FILL_FORM_AND_SCRAPE';
  const DEFAULT_CPBACKEND_URL = 'https://brand.cpbackend.com/brand-bo/tickets';

  const DEFAULT_BRANDS = {
    '122': {
      id: '122', label: 'BC118122', selectCode: '',
      ticketPrefix: 'ZP', plusTicketPrefix: 'FPBC118122',
      defaultSheetId: '123h_LEG-iIlVk_ZAtjo0KK5zl_vV2QOlt9mRZIY68_s',
      reportHost: 'https://bozb-report.zbetd.com',
      adminHost: 'https://z004bc118122-new.d002d.com'
    },
    '186': {
      id: '186', label: 'BC376186', selectCode: 'BC376186',
      ticketPrefix: 'BC376186', plusTicketPrefix: 'FPBC376186',
      defaultSheetId: '1NRYI7ozFIH9HQIIAsSMDzheDvHHiUAEFRB_ahNdijjU',
      reportHost: 'https://u002bc376170-report.d002d.com',
      adminHost: 'https://u002bc376170.d002d.com'
    },
    '592': {
      id: '592', label: 'BC180592', selectCode: 'BC180592',
      ticketPrefix: 'BC180592', plusTicketPrefix: 'FPBC180592',
      defaultSheetId: '1crHOJ9jkz-x4WAnzSGnqoPEKbicMMtrSPz-B32glf9g',
      reportHost: 'https://u002bc376170-report.d002d.com',
      adminHost: 'https://u002bc376170.d002d.com'
    }
  };

  const DEFAULT_SHEETS = [
    { id: 'sheet_122', name: 'Sheet BC118122 (Mặc định)', spreadsheetId: '123h_LEG-iIlVk_ZAtjo0KK5zl_vV2QOlt9mRZIY68_s', brandId: '122', desc: 'Google Sheet chính cho BC118122' },
    { id: 'sheet_186', name: 'Sheet BC376186 (Mặc định)', spreadsheetId: '1NRYI7ozFIH9HQIIAsSMDzheDvHHiUAEFRB_ahNdijjU', brandId: '186', desc: 'Google Sheet chính cho BC376186' },
    { id: 'sheet_592', name: 'Sheet BC180592 (Mặc định)', spreadsheetId: '1crHOJ9jkz-x4WAnzSGnqoPEKbicMMtrSPz-B32glf9g', brandId: '592', desc: 'Google Sheet chính cho BC180592' }
  ];

  const DEFAULT_MODULES = {
    Module_NRU:             { code: '01', name: 'NRU',            desc: 'Báo cáo tổng quan người dùng mới',      host: 'report', path: '/dashboard/nru',                  step: FILL, sheet: 'WH_NRU', builtin: true },
    Module_WL_Day:          { code: '02', name: 'WL Day',         desc: 'Thắng thua tổng hợp theo ngày',         host: 'report', path: '/winlose',                        step: FILL, sheet: 'WH_WL_Day', builtin: true },
    Module_MB_Day:          { code: '03', name: 'MB Day',         desc: 'Báo cáo tiền gửi rút theo ngày',        host: 'report', path: '/nr',                             step: FILL, sheet: 'WH_MB_Day', builtin: true },
    Module_Detail_MB:       { code: '04', name: 'Chi tiết MB',    desc: 'Chi tiết từng giao dịch Nạp / Rút',     host: 'report', path: '/bm',                             step: FILL, sheet: 'WH_ChiTiet_MB', builtin: true },
    Module_SL_Phieu:        { code: '05', name: 'SL Phiếu Time',  desc: 'Số lượng phiếu theo khung giờ',         host: 'report', path: '/automation/processing-overview', step: 'NAVIGATE_TO_SL_TAB', sheet: 'WH_SLPhieu_Time', builtin: true },
    Module_RangePhieu_MB:   { code: '06', name: 'Range Phiếu MB', desc: 'Dải thời gian xử lý phiếu nạp rút',     host: 'report', path: '/automation/processing-overview', step: FILL, sheet: 'WH_RangePhieu_MB', singleDate: true, builtin: true },
    Module_MB_TheoKhungGio: { code: '07', name: 'MB Khung Giờ',   desc: 'Tổng nạp rút theo khung giờ cố định',   host: 'report', path: '/nr',                             step: FILL, sheet: 'WH_MB_TheoKhungGio', singleDate: true, builtin: true },
    Module_PhieuBanLoi:     { code: '08', name: 'Phiếu Bán Lỗi',  desc: 'Báo cáo phiếu giao dịch lỗi / bồi hoàn', host: 'admin', path: '/admin/tran_es/index.html',       step: 'NAVIGATE_TO_HISTORY_TAB', sheet: 'WH_PhieuBanLoi', builtin: true },
    Module_Hu:              { code: '09', name: 'Hũ (Jackpot)',   desc: 'Chi tiết thắng thưởng nổ hũ Slots',     host: 'admin',  path: '/admin/tran_es/index.html',       step: 'FILL_TRAN_ES_JACK', sheet: 'WH_Hu', builtin: true },
    Module_WL_ByDay:        { code: '10', name: 'WL ByDay',       desc: 'Thắng thua chi tiết sản phẩm / sảnh',   host: 'report', path: '/winlose',                        step: FILL, sheet: 'WH_WL_ByDay', builtin: true },
    Module_LodeBM:          { code: '11', name: 'Lô Đề BM',       desc: 'Vé cược lô đề truyền thống BM',         host: 'admin',  path: '/admin/betlog_es/index.html',     step: FILL, sheet: 'WH_LodeBM', singleDate: true, builtin: true },
    Module_LodeLSC:         { code: '12', name: 'Lô Đề LSC',      desc: 'Vé cược lô đề siêu tốc LSC',            host: 'admin',  path: '/admin/betlog_es/ridepl.html',    step: FILL, sheet: 'WH_LodeLSC', singleDate: true, disabled: true, builtin: true },
    Module_Custom_Data:     { code: '13', name: 'Custom Data',    desc: 'Trích xuất theo UID từ Google Sheet',   host: 'admin',  path: '/admin/user/view_es/i.html',      step: 'CUSTOM_RUN', sheet: 'WH_Custom', highlight: true, builtin: true },
    Module_Aff_ID:          { code: '14', name: 'Aff ID',         desc: 'Chỉ số DA theo Aff ID / UTM',           host: 'report', path: '/da-indicator',                   step: FILL, sheet: 'WH_Aff_ID', builtin: true,
                              query: ['group_by_utm=full_utm', 'affid_filter_by=include', 'utm_source_filter_by=include', 'date_range={date_range}', 'user_type=USER'] },
    Module_Aff_1stDep:      { code: '15', name: 'Aff 1stDep',     desc: 'Tổng cột 5 bảng Aff ID',                host: 'report', path: '/aff-id',                         step: FILL, sheet: 'WH_Aff_1stDep', singleDate: true, builtin: true,
                              query: ['created_date={date_range}', 'deposit_date={date_range}', 'user_type=USER', 'limit=1000', 'page=1'] },
    Module_User_Analytics:  { code: '16', name: 'User Analytics', desc: 'Phân tích đăng ký / nạp theo Aff ID',   host: 'report', path: '/user-register',                  step: FILL, sheet: 'WH_User_Analytics', builtin: true,
                              query: ['view_group=analytics', 'view_by=table', 'date_range={date_range}', 'user_type=USER'] }
  };


  const DEFAULT_MODULE_STEPS = {
    Module_NRU: [
      { type: 'click', selector: 'input#group-by-time[value="time"], input[value="time"]', ms: 500, note: 'Chọn nhóm theo thời gian' },
      { type: 'select_brand', ms: 400, note: 'Chọn Brand (186/592)' },
      { type: 'fill_date', ms: 500, note: 'Điền khoảng ngày' },
      { type: 'submit', wide: true, ms: 500, note: 'Bấm tìm kiếm' },
      { type: 'pause_user', value: 'Kiểm tra bảng NRU rồi bấm Tiếp tục...', note: 'Chờ xác nhận bảng' },
      { type: 'extract_table', selector: '', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_WL_Day: [
      { type: 'select_brand', ms: 400, note: 'Chọn Brand (186/592)' },
      { type: 'fill_date', ms: 500, note: 'Điền khoảng ngày' },
      { type: 'submit', ms: 500, note: 'Bấm tìm kiếm' },
      { type: 'pause_user', value: 'Kiểm tra bảng WL Day rồi bấm Tiếp tục...', note: 'Chờ xác nhận bảng' },
      { type: 'extract_table', selector: '', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_MB_Day: [
      { type: 'select_brand', ms: 400, note: 'Chọn Brand (186/592)' },
      { type: 'fill_date', ms: 500, note: 'Điền khoảng ngày' },
      { type: 'submit', ms: 500, note: 'Bấm tìm kiếm' },
      { type: 'pause_user', value: 'Kiểm tra bảng MB Day rồi bấm Tiếp tục...', note: 'Chờ xác nhận bảng' },
      { type: 'extract_table', selector: '', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_WL_ByDay: [
      { type: 'click', selector: 'input[name="group_by"][value="game_by_day"]', ms: 500, note: 'Chọn nhóm theo Game By Day' },
      { type: 'select_brand', ms: 400, note: 'Chọn Brand (186/592)' },
      { type: 'fill_date', ms: 500, note: 'Điền khoảng ngày' },
      { type: 'submit', ms: 500, note: 'Bấm tìm kiếm' },
      { type: 'pause_user', value: 'Kiểm tra bảng WL ByDay rồi bấm Tiếp tục...', note: 'Chờ xác nhận bảng' },
      { type: 'extract_table', selector: '', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_PhieuBanLoi: [
      { type: 'click', selector: 'span.ml5', ms: 1500, note: 'Mở tab Lịch sử mua bán' },
      { type: 'fill_input', selector: 'input[name="key"]', value: '*thất bại', ms: 300, note: 'Điền ghi chú *thất bại' },
      { type: 'pause_user', value: 'Bấm Tìm kiếm & xác thực Passkey rồi bấm Tiếp tục...', note: 'Chờ Passkey CRM' },
      { type: 'navigate', value: 'https://brand.cpbackend.com/brand-bo/tickets', ms: 3000, note: 'Mở CPBackend Tickets' },
      { type: 'pause_user', value: 'Dán mã vé vào CPBackend, tìm kiếm xong rồi bấm Tiếp tục...', note: 'Chờ tra cứu CPBackend' },
      { type: 'extract_table', selector: 'table', skipRows: 0, note: 'Đọc bảng kết quả CPBackend' }
    ],
    Module_Aff_ID: [
      { type: 'pause_user', value: 'Xác nhận bảng Aff ID đã tải xong rồi bấm Tiếp tục...', note: 'Chờ tải trang' },
      { type: 'extract_table', selector: '', skipRows: 1, note: 'Đọc bảng (bỏ dòng đầu)' }
    ],
    Module_Aff_1stDep: [
      { type: 'pause_user', value: 'Chọn Aff Id = Tất cả, bấm Tìm kiếm rồi bấm Tiếp tục...', note: 'Chờ tải bảng' },
      { type: 'extract_table', selector: '', skipRows: 0, note: 'Đọc bảng Aff 1stDep' }
    ],
    Module_User_Analytics: [
      { type: 'pause_user', value: 'Xác nhận bảng User Analytics đã tải xong rồi bấm Tiếp tục...', note: 'Chờ tải trang' },
      { type: 'extract_table', selector: '#user-deposit-aff-id-table', skipRows: 0, note: 'Đọc bảng User Analytics' }
    ]
  };

  for (const [mid, m] of Object.entries(DEFAULT_MODULES)) {
    if (!Array.isArray(m.steps)) {
      m.steps = DEFAULT_MODULE_STEPS[mid] ? JSON.parse(JSON.stringify(DEFAULT_MODULE_STEPS[mid])) : [
        { type: 'select_brand', ms: 400, note: 'Chọn Brand (nếu cần)' },
        { type: 'fill_date', ms: 500, note: 'Điền khoảng ngày' },
        { type: 'submit', ms: 500, note: 'Bấm tìm kiếm' },
        { type: 'pause_user', value: 'Kiểm tra dữ liệu rồi bấm Tiếp tục...', note: 'Chờ xác nhận' },
        { type: 'extract_table', selector: '', skipRows: 0, note: 'Đọc bảng kết quả' }
      ];
    }
  }

  const clone = (v) => JSON.parse(JSON.stringify(v));

  const BRANDS = clone(DEFAULT_BRANDS);
  const MODULES = clone(DEFAULT_MODULES);
  const MODULE_ORDER = Object.keys(DEFAULT_MODULES);
  const SHEETS = clone(DEFAULT_SHEETS);
  const TRANSFORM_RULES = {};
  const CUSTOM_DOMAINS = [];

  const configObj = {
    STORAGE_KEY,
    DEFAULTS: {
      CPBACKEND_TICKETS_URL: DEFAULT_CPBACKEND_URL,
      BRANDS: DEFAULT_BRANDS,
      MODULES: DEFAULT_MODULES,
      SHEETS: DEFAULT_SHEETS,
      TRANSFORM_RULES: {}
    },
    BRANDS,
    MODULES,
    MODULE_ORDER,
    SHEETS,
    TRANSFORM_RULES,
    CUSTOM_DOMAINS,
    CPBACKEND_TICKETS_URL: DEFAULT_CPBACKEND_URL
  };

  function replaceObject(target, next) {
    for (const k of Object.keys(target)) delete target[k];
    Object.assign(target, clone(next || {}));
  }

  function replaceArray(target, next) {
    target.length = 0;
    if (Array.isArray(next)) target.push(...clone(next));
  }

  function applyUserConfig(userCfg) {
    const cfg = userCfg || {};
    replaceObject(BRANDS, cfg.brands && Object.keys(cfg.brands).length ? cfg.brands : DEFAULT_BRANDS);
    replaceObject(MODULES, cfg.modules && Object.keys(cfg.modules).length ? cfg.modules : DEFAULT_MODULES);
    for (const [mid, m] of Object.entries(MODULES)) {
      if (!Array.isArray(m.steps) && DEFAULT_MODULES[mid] && Array.isArray(DEFAULT_MODULES[mid].steps)) {
        m.steps = clone(DEFAULT_MODULES[mid].steps);
      }
    }
    const order = Array.isArray(cfg.moduleOrder) && cfg.moduleOrder.length
      ? cfg.moduleOrder.filter((id) => !!MODULES[id]).concat(Object.keys(MODULES).filter((id) => !cfg.moduleOrder.includes(id)))
      : Object.keys(MODULES);
    replaceArray(MODULE_ORDER, order);
    replaceArray(SHEETS, Array.isArray(cfg.sheets) && cfg.sheets.length ? cfg.sheets : DEFAULT_SHEETS);
    replaceObject(TRANSFORM_RULES, cfg.transformRules || {});
    replaceArray(CUSTOM_DOMAINS, Array.isArray(cfg.customDomains) ? cfg.customDomains : []);
    configObj.CPBACKEND_TICKETS_URL = cfg.cpbackendTicketsUrl || DEFAULT_CPBACKEND_URL;
  }

  let _readyPromise = null;

  async function loadConfig() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return configObj;
    try {
      const data = await chrome.storage.local.get([STORAGE_KEY, 'SPREADSHEET_MAP']);
      const userCfg = data[STORAGE_KEY] || null;
      applyUserConfig(userCfg);
      if (!userCfg && data.SPREADSHEET_MAP) {
        for (const [brandId, sid] of Object.entries(data.SPREADSHEET_MAP)) {
          if (BRANDS[brandId] && sid) BRANDS[brandId].defaultSheetId = sid;
          const found = SHEETS.find((s) => s.brandId === brandId);
          if (found && sid) found.spreadsheetId = sid;
        }
      }
    } catch (e) {
      console.warn('[ZIPAUTO Config] Không thể đọc storage:', e);
    }
    return configObj;
  }

  function ready() {
    if (!_readyPromise) _readyPromise = loadConfig();
    return _readyPromise;
  }

  async function saveUserConfig(nextCfg) {
    const clean = {
      brands: nextCfg.brands || BRANDS,
      modules: nextCfg.modules || MODULES,
      moduleOrder: nextCfg.moduleOrder || Object.keys(nextCfg.modules || MODULES),
      sheets: nextCfg.sheets || SHEETS,
      transformRules: nextCfg.transformRules || TRANSFORM_RULES,
      customDomains: nextCfg.customDomains || CUSTOM_DOMAINS,
      cpbackendTicketsUrl: nextCfg.cpbackendTicketsUrl || configObj.CPBACKEND_TICKETS_URL
    };
    applyUserConfig(clean);
    const sheetMap = {};
    for (const b of Object.values(BRANDS)) {
      if (b.defaultSheetId) sheetMap[b.id] = b.defaultSheetId;
    }
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [STORAGE_KEY]: clean, SPREADSHEET_MAP: sheetMap });
    }
    return clean;
  }

  async function resetUserConfig() {
    applyUserConfig(null);
    const sheetMap = {};
    for (const b of Object.values(DEFAULT_BRANDS)) sheetMap[b.id] = b.defaultSheetId;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.remove([STORAGE_KEY]);
      await chrome.storage.local.set({ SPREADSHEET_MAP: sheetMap });
    }
    return getSnapshot();
  }

  function getSnapshot() {
    return clone({
      brands: BRANDS,
      modules: MODULES,
      moduleOrder: MODULE_ORDER,
      sheets: SHEETS,
      transformRules: TRANSFORM_RULES,
      customDomains: CUSTOM_DOMAINS,
      cpbackendTicketsUrl: configObj.CPBACKEND_TICKETS_URL
    });
  }

  function moduleUrl(moduleId, brandId, ctx) {
    const m = MODULES[moduleId], b = BRANDS[brandId];
    if (!m) return null;

    let baseUrl = '';
    if (m.host === 'custom') {
      baseUrl = (m.customUrl || '').trim();
      if (!baseUrl && m.customDomain) baseUrl = m.customDomain.replace(/\/+$/, '') + (m.path || '');
    } else {
      if (!b) return null;
      const hostUrl = (m.host === 'admin' ? b.adminHost : b.reportHost) || '';
      baseUrl = hostUrl.replace(/\/+$/, '') + (m.path || '');
    }
    if (!baseUrl) return null;

    const queryList = Array.isArray(m.query) ? m.query.filter(Boolean) : [];
    if (queryList.length) {
      const dates = root.ZIPAUTO_DATES || (typeof require === 'function' ? require('./date-utils.js') : null);
      const rawRange = ctx && ctx.dateRange;
      const range = dates && rawRange ? dates.ensureStrictDateRange(rawRange) : '';
      const parsed = dates && range ? dates.parseDateRange(range) : null;
      const needsDate = queryList.some((q) => /\{date_(range|from|to)\}/.test(q));
      if (needsDate && (!range || !parsed)) return null;

      const queryParts = [...queryList];
      const hasBranch = queryParts.some((q) => /^branch=/.test(q));
      if (b && b.selectCode && !hasBranch && m.autoBranch !== false && m.host !== 'custom') {
        queryParts.push(`branch=${encodeURIComponent(b.selectCode)}`);
      }

      const replaced = queryParts.join('&')
        .replace(/\{date_range\}/g, range ? range.replace(/ /g, '+') : '')
        .replace(/\{date_from\}/g, parsed ? parsed.from : '')
        .replace(/\{date_to\}/g, parsed ? parsed.to : '')
        .replace(/\{brand\}/g, b ? encodeURIComponent(b.selectCode || b.label || b.id) : '')
        .replace(/\{brand_id\}/g, b ? encodeURIComponent(b.id) : '');

      baseUrl += (baseUrl.includes('?') ? '&' : '?') + replaced;
    }
    return baseUrl;
  }

  function resolveOutputTarget(moduleId, brandId, fallbackSheetName) {
    const m = MODULES[moduleId] || {};
    const b = BRANDS[brandId] || {};
    const out = m.output || {};
    let spreadsheetId = '';
    if (out.sheetFileId) {
      const file = SHEETS.find((s) => s.id === out.sheetFileId);
      if (file) spreadsheetId = file.spreadsheetId;
    }
    if (!spreadsheetId) {
      const byBrand = SHEETS.find((s) => s.brandId === brandId);
      spreadsheetId = (byBrand && byBrand.spreadsheetId) || b.defaultSheetId || '';
    }
    return {
      type: out.type || 'google_sheets',
      spreadsheetId,
      sheetName: out.sheetName || m.sheet || fallbackSheetName || 'Sheet1',
      writeMode: out.writeMode || 'APPEND',
      valueInputOption: out.valueInputOption || 'USER_ENTERED'
    };
  }

  function getAllCustomMatchPatterns() {
    const builtInHosts = ['zbetd.com', 'd002d.com', 'cpbackend.com'];
    const origins = new Set();
    const addFromUrl = (u) => {
      if (!u) return;
      try {
        const parsed = new URL(u.startsWith('http') ? u : 'https://' + u);
        if (!builtInHosts.some((h) => parsed.hostname.endsWith(h))) {
          origins.add(`${parsed.protocol}//${parsed.hostname}/*`);
        }
      } catch (_) {}
    };
    for (const b of Object.values(BRANDS)) {
      addFromUrl(b.reportHost);
      addFromUrl(b.adminHost);
    }
    for (const m of Object.values(MODULES)) {
      addFromUrl(m.customUrl);
      addFromUrl(m.customDomain);
    }
    for (const d of CUSTOM_DOMAINS) addFromUrl(d);
    return Array.from(origins);
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEY]) {
        applyUserConfig(changes[STORAGE_KEY].newValue || null);
      }
    });
  }

  ready();

  Object.assign(configObj, {
    ready,
    loadConfig,
    saveUserConfig,
    resetUserConfig,
    getSnapshot,
    moduleUrl,
    resolveOutputTarget,
    getAllCustomMatchPatterns
  });

  root.ZIPAUTO_CONFIG = configObj;
  if (typeof module !== 'undefined' && module.exports) module.exports = configObj;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);