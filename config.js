/**
 * ZIPAUTO Studio v3.3 — Cấu hình động dùng chung (Service Worker + Content Script + Popup + Options).
 * Nguồn duy nhất cho:
 *  - Brand/Domain + Thứ tự Brand (brandOrder)
 *  - Hệ thống CSS Selector 3 tầng (Step -> Brand -> Toàn cục) + Bộ DOM Preset đầy đủ của Studio
 *  - Module/Flow (đủ 16 module) + Ghi đè Flow theo từng Brand (brandOverrides) + Cài đặt sâu từng bước
 *  - Đồng bộ hóa 2 chiều File Google Sheets <-> Brand <-> Module Output
 */
(function (root) {
  const STORAGE_KEY = 'ZIPAUTO_USER_CONFIG';
  const FILL = 'FILL_FORM_AND_SCRAPE';
  const DEFAULT_CPBACKEND_URL = 'https://brand.cpbackend.com/brand-bo/tickets';

  const DEFAULT_GLOBAL_SELECTORS = {
    // --- Select2 / Brand / Provider / Multiselect ---
    brand_select: {
      label: 'Ô chọn Brand (Multiselect / Select2 / Select)',
      category: 'select2',
      primary: '#multiselect-dropdown-custom .multiselect-dropdown',
      backups: [
        '.multiselect-dropdown',
        '.select2-selection__rendered[id*="branch"]',
        '.select2-selection__rendered[id*="merchant"]',
        '.select2-selection__rendered[id*="brand"]',
        'select[name="branch"]',
        'select[name="branch[]"]'
      ],
      timeout: 8000, attr: '', visibleOnly: true, nth: 0
    },
    brand_select_admin: {
      label: 'Ô chọn Branch Admin (<select> + Select2)',
      category: 'select2',
      primary: 'select#branch_on_trans',
      backups: ['#multiselect-dropdown-custom select[name="branch"]', 'select[name="branch"]', 'select[name="branch[]"]'],
      timeout: 10000, attr: 'value', visibleOnly: false, nth: 0,
      matchName: 'branch', matchOption: 'AC183423', matchPlaceholder: ''
    },
    multiselect_dropdown: {
      label: 'Khung Multiselect Dropdown',
      category: 'select2',
      primary: '.multiselect-dropdown',
      backups: ['#multiselect-dropdown-custom .multiselect-dropdown'],
      timeout: 12000, attr: '', visibleOnly: true, nth: 0
    },
    multiselect_search: {
      label: 'Ô tìm kiếm bên trong Multiselect',
      category: 'select2',
      primary: '.multiselect-dropdown-search',
      backups: [],
      timeout: 5000, attr: 'value', visibleOnly: true, nth: 0
    },
    provider_select: {
      label: 'Ô chọn Nhà cung cấp (Provider / Vendor)',
      category: 'select2',
      primary: '.select2-selection__rendered[id*="provider"]',
      backups: ['.select2-selection__rendered[id*="vendor"]', 'span.select2-selection[aria-labelledby*="provider"]'],
      timeout: 8000, attr: '', visibleOnly: true, nth: 0
    },
    select2_search: {
      label: 'Ô tìm kiếm bên trong Select2',
      category: 'select2',
      primary: '.select2-container--open .select2-search__field',
      backups: ['.select2-search__field'],
      timeout: 5000, attr: 'value', visibleOnly: true, nth: 0
    },
    select2_option: {
      label: 'Danh sách kết quả Select2',
      category: 'select2',
      primary: '.select2-container--open .select2-results__option',
      backups: ['.select2-results__option'],
      timeout: 5000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    select2_clear_btn: {
      label: 'Nút xóa chọn (x) của Select2',
      category: 'select2',
      primary: '.select2-selection__clear',
      backups: [],
      timeout: 3000, attr: '', visibleOnly: true, nth: 0
    },

    // --- Form / Ngày / Nút ---
    date_range_input: {
      label: 'Ô nhập khoảng ngày (date_range)',
      category: 'form',
      primary: 'input[name="date_range"]',
      backups: ['input.date-range', 'input.date-range[name="date_range"]', 'input[name="date"]'],
      timeout: 10000, attr: 'value', visibleOnly: true, nth: 0
    },
    date_single_input: {
      label: 'Ô nhập 1 ngày đơn (date)',
      category: 'form',
      primary: 'input.date-single[name="date"]',
      backups: ['input.date-single', 'input[name="date"]'],
      timeout: 10000, attr: 'value', visibleOnly: true, nth: 0
    },
    admin_from_date: {
      label: 'Ô Từ ngày (Admin FROM_TO)',
      category: 'form',
      primary: '#from_by_date',
      backups: ['input[name="from_date"]', 'input[name="from"]'],
      timeout: 10000, attr: 'value', visibleOnly: false, nth: 0
    },
    admin_to_date: {
      label: 'Ô Đến ngày (Admin FROM_TO)',
      category: 'form',
      primary: '#to_by_date',
      backups: ['input[name="to_date"]', 'input[name="to"]'],
      timeout: 10000, attr: 'value', visibleOnly: false, nth: 0
    },
    submit_btn: {
      label: 'Nút Submit / Tìm kiếm',
      category: 'form',
      primary: '#btnSubmit',
      backups: ['button[type="submit"]', '#formSearch button', '#form-search button', '.btn-search', '.btn-primary', 'button.btn-success', 'input[type="submit"]', '#btn-search', '#btnSearch'],
      timeout: 8000, attr: '', visibleOnly: true, nth: 0
    },
    search_input: {
      label: 'Ô tìm kiếm từ khóa / Ghi chú',
      category: 'form',
      primary: 'input[name="key"]',
      backups: ['input[name="q[user_term]"]', '#formSearch input[type="text"]'],
      timeout: 8000, attr: 'value', visibleOnly: true, nth: 0
    },

    // --- Bảng & Trạng thái tải ---
    result_table: {
      label: 'Bảng kết quả chính',
      category: 'table',
      primary: 'table.dataTable',
      backups: ['table.table', 'table'],
      timeout: 15000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    loading_overlay: {
      label: 'Spinner / Overlay đang tải dữ liệu',
      category: 'table',
      primary: '.dataTables_processing:not([style*="display: none"])',
      backups: ['.loading', '.blockUI', '.blockOverlay', '.spinner', '.loading-mask'],
      timeout: 15000, attr: '', visibleOnly: true, nth: 0
    },

    // --- Bảo mật / Phiên ---
    session_fido2_popup: {
      label: 'Popup hết hạn phiên FIDO2 / Passkey',
      category: 'security',
      primary: '#fido2-exchange-popup',
      backups: ['.fido2-modal', '#session-expired-modal'],
      timeout: 5000, attr: '', visibleOnly: true, nth: 0
    },
    otp_input: {
      label: 'Ô nhập mã OTP / Yubico',
      category: 'security',
      primary: 'input[placeholder*="OTP"]',
      backups: ['input[name="yubico"]', '.otp-modal-container'],
      timeout: 5000, attr: 'value', visibleOnly: true, nth: 0
    },

    // --- Các Module Nghiệp Vụ (01 -> 16) ---
    nru_group_by_time: {
      label: '[01 NRU] Radio nhóm theo thời gian',
      category: 'modules',
      primary: 'input#group-by-time[value="time"]',
      backups: ['input[value="time"]'],
      timeout: 8000, attr: '', visibleOnly: false, nth: 0
    },
    tx_collapse_menu: {
      label: '[05 SL Phiếu] Menu cha Transaction (sidebar)',
      category: 'modules',
      primary: 'a[href="#collapse-Transaction"]',
      backups: [],
      timeout: 8000, attr: '', visibleOnly: true, nth: 0
    },
    sl_phieu_tab: {
      label: '[05 SL Phiếu] Link/Tab Processing Overview',
      category: 'modules',
      primary: 'a[href*="/processing-overview"]',
      backups: ['a[href*="processing-overview"]', '.nav-tabs li:nth-child(2) a'],
      timeout: 8000, attr: '', visibleOnly: true, nth: 0
    },
    processing_menu: {
      label: '[05-06 Processing] Select #processing_menu (Nạp / Rút)',
      category: 'modules',
      primary: '#processing_menu',
      backups: ['select[name="processing_menu"]'],
      timeout: 10000, attr: 'value', visibleOnly: false, nth: 0
    },
    group_by_general_radio: {
      label: '[05 SL Phiếu] Radio Group By General',
      category: 'modules',
      primary: 'input#group-by-general[name="group_by"][value="general"]',
      backups: ['#group-by-general', 'input[name="group_by"][value="general"]', 'label[for="group-by-general"]', 'input[value="general"]'],
      timeout: 8000, attr: '', visibleOnly: false, nth: 0
    },
    range_footer_row: {
      label: '[06 Range Phiếu] Dòng tổng tfoot',
      category: 'modules',
      primary: '#content-table > div.row.mb-3 > div:nth-child(1) > div > table > tfoot > tr',
      backups: ['#content-table table tfoot tr', 'table tfoot tr'],
      timeout: 8000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    mb_hour_radio: {
      label: '[07 MB Khung Giờ] Radio Báo cáo theo giờ (hour)',
      category: 'modules',
      primary: 'input#report-time-hour[value="hour"]',
      backups: ['input#report-time-hour', 'input[value="hour"]'],
      timeout: 10000, attr: '', visibleOnly: false, nth: 0
    },
    pbl_history_tab: {
      label: '[08 Phiếu Bán Lỗi] Tab Lịch sử mua bán',
      category: 'modules',
      primary: 'span.ml5',
      backups: ['a[href*="history"]'],
      timeout: 8000, attr: '', visibleOnly: true, nth: 0
    },
    hu_betlog_table: {
      label: '[09 Hũ] Bảng Betlog ES v2',
      category: 'modules',
      primary: '#table-betlog-es-v2',
      backups: ['table.dataTable', 'table'],
      timeout: 15000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    wl_group_by_game_day: {
      label: '[10 WL ByDay] Radio Game By Day',
      category: 'modules',
      primary: 'input[name="group_by"][value="game_by_day"]',
      backups: [],
      timeout: 8000, attr: '', visibleOnly: false, nth: 0
    },
    lode_game_select: {
      label: '[11-12 Lô Đề] Ô chọn Sảnh / Game',
      category: 'modules',
      primary: 'select[name="game_id"]',
      backups: ['select[name="provider"]', '#game_id'],
      timeout: 10000, attr: 'value', visibleOnly: false, nth: 0
    },
    ua_deposit_table: {
      label: '[16 User Analytics] Bảng User Deposit Aff ID',
      category: 'modules',
      primary: '#user-deposit-aff-id-table',
      backups: ['table.dataTable', 'table'],
      timeout: 15000, attr: 'innerText', visibleOnly: false, nth: 0
    },

    // --- Module 13: Custom Data (UID) ---
    cd_search_input: {
      label: '[Custom Data] Ô nhập UID tìm kiếm User',
      category: 'custom_data',
      primary: '#fr-searchuser > div > div:nth-child(1) > div:nth-child(1) > div.w-100 > input',
      backups: ['#fr-searchuser input[type="text"]'],
      timeout: 10000, attr: 'value', visibleOnly: true, nth: 0
    },
    cd_search_btn: {
      label: '[Custom Data] Nút Tìm kiếm User',
      category: 'custom_data',
      primary: '#fr-searchuser > div > div:nth-child(3) > div:nth-child(1) > button',
      backups: ['#fr-searchuser button[type="submit"]', '#fr-searchuser button'],
      timeout: 10000, attr: '', visibleOnly: true, nth: 0
    },
    cd_detail_link: {
      label: '[Custom Data] Link Xem chi tiết User',
      category: 'custom_data',
      primary: 'a.text-refer[title="Xem chi tiết"]',
      backups: ['a.text-refer[href*="/admin/user/view_es/"]'],
      timeout: 10000, attr: 'href', visibleOnly: false, nth: 0
    },
    cd_reg_date: {
      label: '[Custom Data] Ngày đăng ký (Tab Info)',
      category: 'custom_data',
      primary: '#info > div > div.flex.mt-4 > div > div.panel-v2-body > div > div:nth-child(1) > div.user-item-content > div',
      backups: ['#info .user-item-content > div'],
      timeout: 10000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_login_time: {
      label: '[Custom Data] Ngày đăng nhập gần nhất (title)',
      category: 'custom_data',
      primary: 'div.user-item-data.whitespace-nowrap[title]',
      backups: ['.user-item-data[title]'],
      timeout: 10000, attr: 'title', visibleOnly: false, nth: 0
    },
    cd_sumbet_table: {
      label: '[Custom Data] Bảng Sum Bet (#userSumBetTable)',
      category: 'custom_data',
      primary: '#userSumBetTable',
      backups: ['table[id*="SumBet"]'],
      timeout: 10000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_sumbet_date: {
      label: '[Custom Data] Select chọn ngày Sum Bet',
      category: 'custom_data',
      primary: '#dateSumBet',
      backups: ['select[name="date_option"]'],
      timeout: 10000, attr: 'value', visibleOnly: false, nth: 0
    },
    cd_sumbet_tz: {
      label: '[Custom Data] Select chọn múi giờ Sum Bet',
      category: 'custom_data',
      primary: 'select[name="tz_datetime_result_congtrugio"]',
      backups: [],
      timeout: 10000, attr: 'value', visibleOnly: false, nth: 0
    },
    cd_sumbet_total_bet: {
      label: '[Custom Data] Tổng doanh thu cược (tfoot)',
      category: 'custom_data',
      primary: '#userSumBetTable > tfoot > tr > th:nth-child(3)',
      backups: [],
      timeout: 8000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_sumbet_winloss: {
      label: '[Custom Data] Tổng thắng thua (tfoot)',
      category: 'custom_data',
      primary: '#userSumBetTable > tfoot > tr > th:nth-child(4) > span',
      backups: ['#userSumBetTable > tfoot > tr > th:nth-child(4)'],
      timeout: 8000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_tran_deposit: {
      label: '[Custom Data] Tổng Nạp (TRAN_ES)',
      category: 'custom_data',
      primary: '#deposit_amount_valid',
      backups: [],
      timeout: 8000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_tran_withdraw: {
      label: '[Custom Data] Tổng Rút (TRAN_ES)',
      category: 'custom_data',
      primary: '#withdraw_amount_valid',
      backups: [],
      timeout: 8000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_tran_commission: {
      label: '[Custom Data] Ridecom / Hoa hồng (TRAN_ES)',
      category: 'custom_data',
      primary: '#commission_amount',
      backups: [],
      timeout: 8000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_tran_promotion: {
      label: '[Custom Data] Khuyến mãi (TRAN_ES)',
      category: 'custom_data',
      primary: '#promotion_amount',
      backups: [],
      timeout: 8000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_bal_deposit: {
      label: '[Custom Data] Tổng Nạp (BALANCE)',
      category: 'custom_data',
      primary: '#total_deposit',
      backups: [],
      timeout: 15000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_bal_withdraw: {
      label: '[Custom Data] Tổng Rút (BALANCE)',
      category: 'custom_data',
      primary: '#total_withdraw',
      backups: [],
      timeout: 15000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_bal_commission: {
      label: '[Custom Data] Ridecom (BALANCE)',
      category: 'custom_data',
      primary: '#commission_amount_user',
      backups: [],
      timeout: 15000, attr: 'innerText', visibleOnly: false, nth: 0
    },
    cd_bal_promotion: {
      label: '[Custom Data] Khuyến mãi (BALANCE)',
      category: 'custom_data',
      primary: '#total_promotion',
      backups: [],
      timeout: 15000, attr: 'innerText', visibleOnly: false, nth: 0
    }
  };

  const DEFAULT_BRANDS = {
    '122': {
      id: '122', label: 'BC118122', selectCode: '', adminBranchCode: 'BC118122',
      ticketPrefix: 'ZP', plusTicketPrefix: 'FPBC118122',
      defaultSheetFileId: 'sheet_122',
      defaultSheetId: '123h_LEG-iIlVk_ZAtjo0KK5zl_vV2QOlt9mRZIY68_s',
      reportHost: 'https://bozb-report.zbetd.com',
      adminHost: 'https://z004bc118122-new.d002d.com',
      selectors: {}
    },
    '186': {
      id: '186', label: 'BC376186', selectCode: 'BC376186',
      ticketPrefix: 'BC376186', plusTicketPrefix: 'FPBC376186',
      defaultSheetFileId: 'sheet_186',
      defaultSheetId: '1NRYI7ozFIH9HQIIAsSMDzheDvHHiUAEFRB_ahNdijjU',
      reportHost: 'https://u002bc376170-report.d002d.com',
      adminHost: 'https://u002bc376170.d002d.com',
      selectors: {}
    },
    '592': {
      id: '592', label: 'BC180592', selectCode: 'BC180592',
      ticketPrefix: 'BC180592', plusTicketPrefix: 'FPBC180592',
      defaultSheetFileId: 'sheet_592',
      defaultSheetId: '1crHOJ9jkz-x4WAnzSGnqoPEKbicMMtrSPz-B32glf9g',
      reportHost: 'https://u002bc376170-report.d002d.com',
      adminHost: 'https://u002bc376170.d002d.com',
      selectors: {}
    }
  };

  const DEFAULT_BRAND_ORDER = ['122', '186', '592'];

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
    Module_PhieuBanLoi:     { code: '08', name: 'Phiếu Bán Lỗi',  desc: 'Báo cáo phiếu giao dịch lỗi / bồi hoàn', host: 'custom', customUrl: 'https://bo-merge.d002d.com/admin/tran_es/index.html', path: '/admin/tran_es/index.html', step: 'NAVIGATE_TO_HISTORY_TAB', sheet: 'WH_PhieuBanLoi', builtin: true },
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
      { name: 'Chọn nhóm theo thời gian', type: 'click_radio', enabled: true, selectorKey: 'nru_group_by_time', timeout: 8000, delayBefore: 0, delayAfter: 500, onError: 'continue', note: 'Radio group-by-time' },
      { name: 'Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, timeout: 8000, delayAfter: 400, onError: 'continue', note: 'Chọn Brand (186/592)' },
      { name: 'Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', timeout: 10000, delayAfter: 500, onError: 'continue', note: 'Điền khoảng ngày báo cáo' },
      { name: 'Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, timeout: 8000, delayAfter: 500, onError: 'continue', note: 'Submit form' },
      { name: 'Xác nhận bảng NRU', type: 'pause_user', enabled: true, value: 'Kiểm tra bảng NRU rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ xác nhận bảng' },
      { name: 'Trích xuất bảng NRU', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, skipLastRows: 0, revealCopy: false, onError: 'continue', note: 'Đọc bảng kết quả' }
    ],
    Module_WL_Day: [
      { name: 'Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Chọn Brand (186/592)' },
      { name: 'Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Điền khoảng ngày' },
      { name: 'Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', unlockDisabled: true, delayAfter: 500, note: 'Bấm tìm kiếm' },
      { name: 'Xác nhận bảng WL Day', type: 'pause_user', enabled: true, value: 'Kiểm tra bảng WL Day rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ xác nhận bảng' },
      { name: 'Trích xuất bảng WL Day', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_MB_Day: [
      { name: 'Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Chọn Brand (186/592)' },
      { name: 'Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Điền khoảng ngày' },
      { name: 'Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', unlockDisabled: true, delayAfter: 500, note: 'Bấm tìm kiếm' },
      { name: 'Xác nhận bảng MB Day', type: 'pause_user', enabled: true, value: 'Kiểm tra bảng MB Day rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ xác nhận bảng' },
      { name: 'Trích xuất bảng MB Day', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_Detail_MB: [
      // --- LẦN 1: Tổng (không lọc Provider) ---
      { name: '[Lần 1 · Tổng] Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Lần 1 - Chọn Brand' },
      { name: '[Lần 1 · Tổng] Xóa Provider', type: 'select_provider', enabled: true, selectorKey: 'provider_select', value: '', clearProvider: true, delayAfter: 400, onError: 'continue', note: 'Lần 1 - Tất cả Provider' },
      { name: '[Lần 1 · Tổng] Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Lần 1 - Điền ngày' },
      { name: '[Lần 1 · Tổng] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', unlockDisabled: true, delayAfter: 500, note: 'Lần 1 - Submit' },
      { name: '[Lần 1 · Tổng] Xác nhận bảng', type: 'pause_user', enabled: true, value: 'Chi tiết MB (Lần 1 - Tổng): Kiểm tra bảng rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 1 - Chờ xác nhận' },
      { name: '[Lần 1 · Tổng] Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'Tong', skipRows: 0, note: 'Lần 1 - Đọc bảng' },
      // --- LẦN 2: Provider INTERNAL ---
      { name: '[Lần 2 · INTERNAL] Chọn Provider INTERNAL', type: 'select_provider', enabled: true, selectorKey: 'provider_select', value: 'INTERNAL', clearProvider: false, delayAfter: 400, note: 'Lần 2 - Lọc INTERNAL' },
      { name: '[Lần 2 · INTERNAL] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', unlockDisabled: true, delayAfter: 500, note: 'Lần 2 - Submit' },
      { name: '[Lần 2 · INTERNAL] Xác nhận bảng', type: 'pause_user', enabled: true, value: 'Chi tiết MB (Lần 2 - INTERNAL): Kiểm tra bảng rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 2 - Chờ xác nhận' },
      { name: '[Lần 2 · INTERNAL] Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'INTERNAL', skipRows: 0, note: 'Lần 2 - Đọc bảng' }
    ],
    Module_SL_Phieu: [
      // --- ĐIỀU HƯỚNG ---
      { name: '[Điều hướng] Mở menu Transaction', type: 'click', enabled: true, selectorKey: 'tx_collapse_menu', delayAfter: 800, onError: 'continue', note: 'Mở menu cha Transaction (nếu chưa ở trang)' },
      { name: '[Điều hướng] Mở tab Processing Overview', type: 'click', enabled: true, selectorKey: 'sl_phieu_tab', delayAfter: 1200, onError: 'continue', note: 'Chuyển tab SL Phiếu' },
      // --- LẦN 1: TONG MUA (deposited_time + Clear Provider) ---
      { name: '[Lần 1 · Tong Mua] Chọn deposited_time', type: 'select_option', enabled: true, selectorKey: 'processing_menu', value: 'deposited_time', matchBy: 'value', delayAfter: 1000, note: 'Lần 1 - Menu Nạp' },
      { name: '[Lần 1 · Tong Mua] Chọn Radio General', type: 'click_radio', enabled: true, selectorKey: 'group_by_general_radio', delayAfter: 400, onError: 'continue', note: 'Lần 1 - Nhóm General' },
      { name: '[Lần 1 · Tong Mua] Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Lần 1 - Chọn Brand' },
      { name: '[Lần 1 · Tong Mua] Xóa Provider (Tất cả)', type: 'select_provider', enabled: true, selectorKey: 'provider_select', value: '', clearProvider: true, timeout: 8000, delayAfter: 400, onError: 'continue', note: 'Lần 1 - Clear Provider' },
      { name: '[Lần 1 · Tong Mua] Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Lần 1 - Điền ngày' },
      { name: '[Lần 1 · Tong Mua] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, delayAfter: 500, note: 'Lần 1 - Submit' },
      { name: '[Lần 1 · Tong Mua] Xác nhận bảng / Yubikey', type: 'pause_user', enabled: true, value: 'LẦN 1 (Tong Mua): Chờ kết quả / Yubikey rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 1 - Chờ xác nhận' },
      { name: '[Lần 1 · Tong Mua] Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'Tong Mua', skipRows: 0, note: 'Lần 1 - Gắn nhãn Tong Mua' },
      // --- LẦN 2: INTERNAL MUA (deposited_time + Provider Internal) ---
      { name: '[Lần 2 · Internal Mua] Chọn deposited_time', type: 'select_option', enabled: true, selectorKey: 'processing_menu', value: 'deposited_time', matchBy: 'value', delayAfter: 1000, note: 'Lần 2 - Menu Nạp' },
      { name: '[Lần 2 · Internal Mua] Chọn Radio General', type: 'click_radio', enabled: true, selectorKey: 'group_by_general_radio', delayAfter: 400, onError: 'continue', note: 'Lần 2 - Nhóm General' },
      { name: '[Lần 2 · Internal Mua] Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Lần 2 - Chọn Brand' },
      { name: '[Lần 2 · Internal Mua] Chọn Provider Internal', type: 'select_provider', enabled: true, selectorKey: 'provider_select', value: 'Internal', clearProvider: false, timeout: 8000, delayAfter: 400, onError: 'continue', note: 'Lần 2 - Provider Internal' },
      { name: '[Lần 2 · Internal Mua] Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Lần 2 - Điền ngày' },
      { name: '[Lần 2 · Internal Mua] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, delayAfter: 500, note: 'Lần 2 - Submit' },
      { name: '[Lần 2 · Internal Mua] Xác nhận bảng / Yubikey', type: 'pause_user', enabled: true, value: 'LẦN 2 (Internal Mua): Chờ kết quả / Yubikey rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 2 - Chờ xác nhận' },
      { name: '[Lần 2 · Internal Mua] Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'Internal Mua', skipRows: 0, note: 'Lần 2 - Gắn nhãn Internal Mua' },
      // --- LẦN 3: TONG BAN (withdrawn_time + Clear Provider) ---
      { name: '[Lần 3 · Tong Ban] Chọn withdrawn_time', type: 'select_option', enabled: true, selectorKey: 'processing_menu', value: 'withdrawn_time', matchBy: 'value', delayAfter: 1000, note: 'Lần 3 - Menu Rút' },
      { name: '[Lần 3 · Tong Ban] Chọn Radio General', type: 'click_radio', enabled: true, selectorKey: 'group_by_general_radio', delayAfter: 400, onError: 'continue', note: 'Lần 3 - Nhóm General' },
      { name: '[Lần 3 · Tong Ban] Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Lần 3 - Chọn Brand' },
      { name: '[Lần 3 · Tong Ban] Xóa Provider (Tất cả)', type: 'select_provider', enabled: true, selectorKey: 'provider_select', value: '', clearProvider: true, timeout: 8000, delayAfter: 400, onError: 'continue', note: 'Lần 3 - Clear Provider' },
      { name: '[Lần 3 · Tong Ban] Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Lần 3 - Điền ngày' },
      { name: '[Lần 3 · Tong Ban] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, delayAfter: 500, note: 'Lần 3 - Submit' },
      { name: '[Lần 3 · Tong Ban] Xác nhận bảng / Yubikey', type: 'pause_user', enabled: true, value: 'LẦN 3 (Tong Ban): Chờ kết quả / Yubikey rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 3 - Chờ xác nhận' },
      { name: '[Lần 3 · Tong Ban] Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'Tong Ban', skipRows: 0, note: 'Lần 3 - Gắn nhãn Tong Ban' },
      // --- LẦN 4: INTERNAL BAN (withdrawn_time + Provider Internal) ---
      { name: '[Lần 4 · Internal Ban] Chọn withdrawn_time', type: 'select_option', enabled: true, selectorKey: 'processing_menu', value: 'withdrawn_time', matchBy: 'value', delayAfter: 1000, note: 'Lần 4 - Menu Rút' },
      { name: '[Lần 4 · Internal Ban] Chọn Radio General', type: 'click_radio', enabled: true, selectorKey: 'group_by_general_radio', delayAfter: 400, onError: 'continue', note: 'Lần 4 - Nhóm General' },
      { name: '[Lần 4 · Internal Ban] Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Lần 4 - Chọn Brand' },
      { name: '[Lần 4 · Internal Ban] Chọn Provider Internal', type: 'select_provider', enabled: true, selectorKey: 'provider_select', value: 'Internal', clearProvider: false, timeout: 8000, delayAfter: 400, onError: 'continue', note: 'Lần 4 - Provider Internal' },
      { name: '[Lần 4 · Internal Ban] Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Lần 4 - Điền ngày' },
      { name: '[Lần 4 · Internal Ban] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, delayAfter: 500, note: 'Lần 4 - Submit' },
      { name: '[Lần 4 · Internal Ban] Xác nhận bảng / Yubikey', type: 'pause_user', enabled: true, value: 'LẦN 4 (Internal Ban): Chờ kết quả / Yubikey rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 4 - Chờ xác nhận' },
      { name: '[Lần 4 · Internal Ban] Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'Internal Ban', skipRows: 0, note: 'Lần 4 - Gắn nhãn Internal Ban' }
    ],
    Module_RangePhieu_MB: [
      // --- LẦN 1: NẠP (deposited_time) ---
      { name: '[Lần 1 · Nạp] Chọn deposited_time', type: 'select_option', enabled: true, selectorKey: 'processing_menu', value: 'deposited_time', matchBy: 'value', delayAfter: 1000, note: 'Lần 1 - Bảng Nạp' },
      { name: '[Lần 1 · Nạp] Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Lần 1 - Chọn Brand' },
      { name: '[Lần 1 · Nạp] Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Lần 1 - Điền ngày' },
      { name: '[Lần 1 · Nạp] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, delayAfter: 500, note: 'Lần 1 - Submit' },
      { name: '[Lần 1 · Nạp] Xác nhận bảng Nạp', type: 'pause_user', enabled: true, value: 'Range Phiếu (Nạp): Kiểm tra bảng rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 1 - Chờ xác nhận' },
      { name: '[Lần 1 · Nạp] Trích xuất bảng Nạp', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'Nạp', includeFooter: true, skipRows: 0, note: 'Lần 1 - Đọc bảng + dòng tổng' },
      // --- LẦN 2: RÚT (withdrawn_time) ---
      { name: '[Lần 2 · Rút] Chọn withdrawn_time', type: 'select_option', enabled: true, selectorKey: 'processing_menu', value: 'withdrawn_time', matchBy: 'value', delayAfter: 1000, note: 'Lần 2 - Bảng Rút' },
      { name: '[Lần 2 · Rút] Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Lần 2 - Chọn Brand' },
      { name: '[Lần 2 · Rút] Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Lần 2 - Điền ngày' },
      { name: '[Lần 2 · Rút] Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, delayAfter: 500, note: 'Lần 2 - Submit' },
      { name: '[Lần 2 · Rút] Xác nhận bảng Rút', type: 'pause_user', enabled: true, value: 'Range Phiếu (Rút): Kiểm tra bảng rồi bấm Tiếp tục...', tone: 'amber', note: 'Lần 2 - Chờ xác nhận' },
      { name: '[Lần 2 · Rút] Trích xuất bảng Rút', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', rowPrefix: 'Rút', includeFooter: true, skipRows: 0, note: 'Lần 2 - Đọc bảng + dòng tổng' }
    ],
    Module_MB_TheoKhungGio: [
      { name: 'Chọn Radio Theo Giờ (hour)', type: 'click_radio', enabled: true, selectorKey: 'mb_hour_radio', delayAfter: 800, note: 'Bật chế độ báo cáo theo giờ' },
      { name: 'Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Chọn Brand' },
      { name: 'Điền 1 ngày đơn', type: 'fill_date', enabled: true, selectorKey: 'date_single_input', dateMode: 'single', delayAfter: 500, note: 'Điền ngày đơn' },
      { name: 'Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', wide: true, unlockDisabled: true, delayAfter: 500, note: 'Bấm tìm kiếm' },
      { name: 'Xác nhận MB Khung Giờ', type: 'pause_user', enabled: true, value: 'Kiểm tra bảng MB Khung Giờ rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ xác nhận bảng' },
      { name: 'Trích xuất MB Khung Giờ', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_PhieuBanLoi: [
      { name: 'Mở tab Lịch sử mua bán', type: 'click', enabled: true, selectorKey: 'pbl_history_tab', timeout: 8000, delayAfter: 1500, note: 'Mở tab Lịch sử mua bán' },
      { name: 'Điền ghi chú *thất bại', type: 'fill_input', enabled: true, selectorKey: 'search_input', value: '*thất bại', clearFirst: true, timeout: 8000, delayAfter: 300, note: 'Lọc giao dịch thất bại' },
      { name: 'Chờ Passkey CRM', type: 'pause_user', enabled: true, value: 'Bấm Tìm kiếm & xác thực Passkey rồi bấm Tiếp tục...', tone: 'red', note: 'Chờ Passkey CRM' },
      { name: 'Mở CPBackend Tickets', type: 'navigate', enabled: true, value: 'https://brand.cpbackend.com/brand-bo/tickets', delayAfter: 3000, note: 'Mở CPBackend Tickets' },
      { name: 'Chờ tra cứu CPBackend', type: 'pause_user', enabled: true, value: 'Dán mã vé vào CPBackend, tìm kiếm xong rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ tra cứu CPBackend' },
      { name: 'Đọc bảng CPBackend', type: 'extract_table', enabled: true, selector: 'table', skipRows: 0, note: 'Đọc bảng kết quả CPBackend' }
    ],
    Module_Hu: [
      { name: 'Điền ngày Từ/Đến (Admin)', type: 'fill_date', enabled: true, dateMode: 'from_to', dateOnly: false, delayAfter: 400, note: 'Điền khoảng thời gian' },
      { name: 'Chờ lọc & Passkey (Hũ)', type: 'pause_user', enabled: true, value: 'Xác nhận bộ lọc Hũ & Passkey rồi bấm Tiếp tục...', tone: 'red', note: 'Chờ Passkey' },
      { name: 'Trích xuất bảng Hũ (lọc Nổ hũ/Jackpot)', type: 'extract_table', enabled: true, selectorKey: 'hu_betlog_table', revealCopy: true, filterCol: 2, filterContains: 'nổ hũ|jackpot', note: 'Lọc cột 3 chứa Nổ hũ hoặc Jackpot' }
    ],
    Module_WL_ByDay: [
      { name: 'Chọn nhóm Game By Day', type: 'click_radio', enabled: true, selectorKey: 'wl_group_by_game_day', timeout: 8000, delayAfter: 500, note: 'Chọn nhóm theo Game By Day' },
      { name: 'Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Chọn Brand (186/592)' },
      { name: 'Điền khoảng ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: 'range', delayAfter: 500, note: 'Điền khoảng ngày' },
      { name: 'Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', unlockDisabled: true, delayAfter: 500, note: 'Bấm tìm kiếm' },
      { name: 'Xác nhận bảng WL ByDay', type: 'pause_user', enabled: true, value: 'Kiểm tra bảng WL ByDay rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ xác nhận bảng' },
      { name: 'Trích xuất bảng WL ByDay', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, note: 'Đọc bảng kết quả' }
    ],
    Module_LodeBM: [
      { name: 'Điền ngày Từ/Đến (Admin)', type: 'fill_date', enabled: true, dateMode: 'from_to', dateOnly: false, delayAfter: 400, note: 'Điền ngày Lô Đề BM' },
      { name: 'Chọn Provider / Sảnh', type: 'select_provider', enabled: true, selectorKey: 'provider_select', value: '', delayAfter: 500, onError: 'continue', note: 'Chọn Provider nếu cần' },
      { name: 'Chờ tải bảng Lô Đề BM', type: 'pause_user', enabled: true, value: 'Xác nhận bảng Lô Đề BM rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ bảng tải' },
      { name: 'Trích xuất bảng Lô Đề BM', type: 'extract_table', enabled: true, selectorKey: 'result_table', revealCopy: true, note: 'Đọc bảng Lô Đề BM' }
    ],
    Module_LodeLSC: [
      { name: 'Điền ngày Từ/Đến (Admin)', type: 'fill_date', enabled: true, dateMode: 'from_to', dateOnly: false, delayAfter: 400, note: 'Điền ngày Lô Đề LSC' },
      { name: 'Chờ tải bảng Lô Đề LSC', type: 'pause_user', enabled: true, value: 'Xác nhận bảng Lô Đề LSC rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ bảng tải' },
      { name: 'Trích xuất bảng Lô Đề LSC', type: 'extract_table', enabled: true, selectorKey: 'result_table', revealCopy: true, note: 'Đọc bảng Lô Đề LSC' }
    ],
    Module_Custom_Data: [
      { name: 'Nhập UID cần tra cứu', type: 'fill_input', enabled: true, selectorKey: 'cd_search_input', value: '{input_item}', clearFirst: true, delayAfter: 300, note: 'Điền UID' },
      { name: 'Bấm Tìm kiếm User', type: 'click', enabled: true, selectorKey: 'cd_search_btn', delayAfter: 1200, note: 'Tìm kiếm User' },
      { name: 'Chờ link chi tiết User', type: 'wait', enabled: true, selectorKey: 'cd_detail_link', waitMode: 'appear', timeout: 10000, delayAfter: 400, note: 'Đợi kết quả tìm kiếm' },
      { name: 'Trích xuất link chi tiết', type: 'extract_selector', enabled: true, selectorKey: 'cd_detail_link', attr: 'href', extractMode: 'single', note: 'Lấy href trang chi tiết' }
    ],
    Module_Aff_ID: [
      { name: 'Chờ tải bảng Aff ID', type: 'pause_user', enabled: true, value: 'Xác nhận bảng Aff ID đã tải xong rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ tải trang' },
      { name: 'Trích xuất bảng Aff ID', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 1, note: 'Đọc bảng (bỏ dòng đầu)' }
    ],
    Module_Aff_1stDep: [
      { name: 'Chờ chọn Aff Id', type: 'pause_user', enabled: true, value: 'Chọn Aff Id = Tất cả, bấm Tìm kiếm rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ tải bảng' },
      { name: 'Trích xuất bảng Aff 1stDep', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, note: 'Đọc bảng Aff 1stDep' }
    ],
    Module_User_Analytics: [
      { name: 'Chờ tải User Analytics', type: 'pause_user', enabled: true, value: 'Xác nhận bảng User Analytics đã tải xong rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ tải trang' },
      { name: 'Trích xuất bảng User Analytics', type: 'extract_table', enabled: true, selectorKey: 'ua_deposit_table', skipRows: 0, note: 'Đọc bảng User Analytics' }
    ]
  };

  for (const mid of ['Module_PhieuBanLoi', 'Module_Hu', 'Module_LodeBM', 'Module_LodeLSC']) {
    DEFAULT_MODULE_STEPS[mid].splice(mid === 'Module_PhieuBanLoi' ? 1 : 0, 0, { name: 'Chọn Branch (Admin)', type: 'select_brand', enabled: true, selectorKey: 'brand_select_admin', dropdownMode: 'admin', delayAfter: 500, onError: 'pause' });
  }

  for (const [mid, m] of Object.entries(DEFAULT_MODULES)) {
    if (!m.brandOverrides) m.brandOverrides = {};
    if (!m.output) {
      m.output = { type: 'google_sheets', sheetFileId: '', sheetName: m.sheet || '', writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' };
    }
    if (!Array.isArray(m.steps)) {
      m.steps = DEFAULT_MODULE_STEPS[mid] ? JSON.parse(JSON.stringify(DEFAULT_MODULE_STEPS[mid])) : [
        { name: 'Chọn Brand', type: 'select_brand', enabled: true, selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true, delayAfter: 400, note: 'Chọn Brand (nếu cần)' },
        { name: 'Điền ngày', type: 'fill_date', enabled: true, selectorKey: 'date_range_input', dateMode: m.singleDate ? 'single' : 'range', delayAfter: 500, note: 'Điền khoảng ngày' },
        { name: 'Bấm Tìm kiếm', type: 'submit', enabled: true, selectorKey: 'submit_btn', unlockDisabled: true, delayAfter: 500, note: 'Bấm tìm kiếm' },
        { name: 'Xác nhận dữ liệu', type: 'pause_user', enabled: true, value: 'Kiểm tra dữ liệu rồi bấm Tiếp tục...', tone: 'amber', note: 'Chờ xác nhận' },
        { name: 'Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, note: 'Đọc bảng kết quả' }
      ];
    }
  }

  const clone = (v) => JSON.parse(JSON.stringify(v));

  const BRANDS = clone(DEFAULT_BRANDS);
  const BRAND_ORDER = clone(DEFAULT_BRAND_ORDER);
  const MODULES = clone(DEFAULT_MODULES);
  const MODULE_ORDER = Object.keys(DEFAULT_MODULES);
  const SHEETS = clone(DEFAULT_SHEETS);
  const TRANSFORM_RULES = {};
  const CUSTOM_DOMAINS = [];
  const GLOBAL_SELECTORS = clone(DEFAULT_GLOBAL_SELECTORS);

  const DELETED_SELECTORS = [];

  const configObj = {
    STORAGE_KEY,
    DEFAULTS: {
      CPBACKEND_TICKETS_URL: DEFAULT_CPBACKEND_URL,
      BRANDS: DEFAULT_BRANDS,
      BRAND_ORDER: DEFAULT_BRAND_ORDER,
      MODULES: DEFAULT_MODULES,
      SHEETS: DEFAULT_SHEETS,
      TRANSFORM_RULES: {},
      GLOBAL_SELECTORS: DEFAULT_GLOBAL_SELECTORS
    },
    BRANDS,
    BRAND_ORDER,
    MODULES,
    MODULE_ORDER,
    SHEETS,
    TRANSFORM_RULES,
    CUSTOM_DOMAINS,
    GLOBAL_SELECTORS,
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

  function syncIntegrity(brandsObj, brandOrderArr, sheetsArr, modulesObj) {
    const validBrandIds = Object.keys(brandsObj);
    const nextBrandOrder = (Array.isArray(brandOrderArr) ? brandOrderArr : [])
      .filter((id) => !!brandsObj[id])
      .concat(validBrandIds.filter((id) => !(Array.isArray(brandOrderArr) && brandOrderArr.includes(id))));

    const validSheetIds = new Set(sheetsArr.map((s) => s.id));
    for (const s of sheetsArr) {
      if (s.brandId && !brandsObj[s.brandId]) s.brandId = '';
    }
    for (const b of Object.values(brandsObj)) {
      if (!b.selectors || typeof b.selectors !== 'object') b.selectors = {};
      let linked = b.defaultSheetFileId ? sheetsArr.find((s) => s.id === b.defaultSheetFileId) : null;
      if (!linked) linked = sheetsArr.find((s) => s.brandId === b.id);
      if (linked) {
        b.defaultSheetFileId = linked.id;
        if (linked.spreadsheetId) b.defaultSheetId = linked.spreadsheetId;
        else if (b.defaultSheetId) linked.spreadsheetId = b.defaultSheetId;
      } else if (b.defaultSheetId) {
        const newSheetId = `sheet_${b.id}`;
        const existingId = validSheetIds.has(newSheetId) ? `sheet_${b.id}_${Date.now().toString(36)}` : newSheetId;
        const created = {
          id: existingId,
          name: `Sheet ${b.label || b.id} (Mặc định)`,
          spreadsheetId: b.defaultSheetId,
          brandId: b.id,
          desc: ''
        };
        sheetsArr.push(created);
        validSheetIds.add(existingId);
        b.defaultSheetFileId = existingId;
      } else {
        b.defaultSheetFileId = '';
      }
    }

    for (const m of Object.values(modulesObj)) {
      if (!m.output) {
        m.output = { type: 'google_sheets', sheetFileId: '', sheetName: m.sheet || '', writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' };
      }
      if (m.output.sheetFileId && !validSheetIds.has(m.output.sheetFileId)) {
        m.output.sheetFileId = '';
      }
      const tabName = (m.output.sheetName || m.sheet || '').trim();
      m.sheet = tabName;
      m.output.sheetName = tabName;

      if (!m.brandOverrides || typeof m.brandOverrides !== 'object') m.brandOverrides = {};
      for (const bid of Object.keys(m.brandOverrides)) {
        if (!brandsObj[bid]) {
          delete m.brandOverrides[bid];
        } else {
          const ov = m.brandOverrides[bid];
          if (ov && ov.output && ov.output.sheetFileId && !validSheetIds.has(ov.output.sheetFileId)) {
            ov.output.sheetFileId = '';
          }
        }
      }
    }

    return nextBrandOrder;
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
    for (const [id, b] of Object.entries(BRANDS)) {
      if (b.adminBranchCode === undefined) b.adminBranchCode = (DEFAULT_BRANDS[id] && DEFAULT_BRANDS[id].adminBranchCode) || '';
    }
    const pbl = MODULES.Module_PhieuBanLoi;
    if (pbl && pbl.host === 'admin' && !pbl.customUrl) {
      pbl.host = 'custom';
      pbl.customUrl = DEFAULT_MODULES.Module_PhieuBanLoi.customUrl;
    }
    const modOrder = Array.isArray(cfg.moduleOrder) && cfg.moduleOrder.length
      ? cfg.moduleOrder.filter((id) => !!MODULES[id]).concat(Object.keys(MODULES).filter((id) => !cfg.moduleOrder.includes(id)))
      : Object.keys(MODULES);
    replaceArray(MODULE_ORDER, modOrder);
    replaceArray(SHEETS, Array.isArray(cfg.sheets) && cfg.sheets.length ? cfg.sheets : DEFAULT_SHEETS);
    replaceObject(TRANSFORM_RULES, cfg.transformRules || {});
    replaceArray(CUSTOM_DOMAINS, Array.isArray(cfg.customDomains) ? cfg.customDomains : []);

    // Hợp nhất các Global Selector mới từ preset mà không làm mất tùy chỉnh của người dùng
    const mergedGlobal = clone(DEFAULT_GLOBAL_SELECTORS);
    if (cfg.globalSelectors && typeof cfg.globalSelectors === 'object') {
      Object.assign(mergedGlobal, clone(cfg.globalSelectors));
    }
    replaceArray(DELETED_SELECTORS, cfg.deletedSelectors || []);
    DELETED_SELECTORS.forEach((k) => delete mergedGlobal[k]);
    const adm = mergedGlobal.brand_select_admin;
    if (adm) ['matchName', 'matchOption'].forEach((k) => { if (adm[k] === undefined) adm[k] = DEFAULT_GLOBAL_SELECTORS.brand_select_admin[k]; });
    replaceObject(GLOBAL_SELECTORS, mergedGlobal);

    const syncedBrandOrder = syncIntegrity(BRANDS, cfg.brandOrder || DEFAULT_BRAND_ORDER, SHEETS, MODULES);
    replaceArray(BRAND_ORDER, syncedBrandOrder);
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
        syncIntegrity(BRANDS, BRAND_ORDER, SHEETS, MODULES);
      }
    } catch (e) {
      console.warn('[ZIPAUTO Studio Config] Không thể đọc storage:', e);
    }
    return configObj;
  }

  function ready() {
    if (!_readyPromise) _readyPromise = loadConfig();
    return _readyPromise;
  }

  async function saveUserConfig(nextCfg) {
    const clean = {
      brands: clone(nextCfg.brands || BRANDS),
      brandOrder: clone(nextCfg.brandOrder || BRAND_ORDER),
      modules: clone(nextCfg.modules || MODULES),
      moduleOrder: clone(nextCfg.moduleOrder || Object.keys(nextCfg.modules || MODULES)),
      sheets: clone(nextCfg.sheets || SHEETS),
      transformRules: clone(nextCfg.transformRules || TRANSFORM_RULES),
      customDomains: clone(nextCfg.customDomains || CUSTOM_DOMAINS),
      globalSelectors: clone(nextCfg.globalSelectors || GLOBAL_SELECTORS),
      deletedSelectors: clone(nextCfg.deletedSelectors || DELETED_SELECTORS),
      cpbackendTicketsUrl: nextCfg.cpbackendTicketsUrl || configObj.CPBACKEND_TICKETS_URL
    };
    clean.brandOrder = syncIntegrity(clean.brands, clean.brandOrder, clean.sheets, clean.modules);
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
      brandOrder: BRAND_ORDER,
      modules: MODULES,
      moduleOrder: MODULE_ORDER,
      sheets: SHEETS,
      transformRules: TRANSFORM_RULES,
      customDomains: CUSTOM_DOMAINS,
      globalSelectors: GLOBAL_SELECTORS,
      deletedSelectors: DELETED_SELECTORS,
      cpbackendTicketsUrl: configObj.CPBACKEND_TICKETS_URL
    });
  }

  function resolveModuleConfig(moduleId, brandId) {
    const base = MODULES[moduleId];
    if (!base) return null;
    const ov = brandId && base.brandOverrides && base.brandOverrides[brandId];
    if (!ov || ov.enabled === false) return base;
    return Object.assign({}, base, ov, {
      output: Object.assign({}, base.output || {}, ov.output || {}),
      steps: Array.isArray(ov.steps) ? ov.steps : base.steps,
      query: Array.isArray(ov.query) ? ov.query : base.query
    });
  }

  function resolveDomConfig(stepOrSel, brandId) {
    const selectors = [];
    const push = (sel) => {
      if (typeof sel !== 'string') return;
      const s = sel.trim();
      if (s && !selectors.includes(s)) selectors.push(s);
    };

    if (typeof stepOrSel === 'string') {
      const k = stepOrSel.trim();
      if (GLOBAL_SELECTORS[k] || (brandId && BRANDS[brandId] && BRANDS[brandId].selectors && BRANDS[brandId].selectors[k])) {
        return resolveDomConfig({ selectorKey: k }, brandId);
      }
      push(k);
      return { selectors, timeout: 10000, attr: '', visibleOnly: false, nth: 0, waitUntil: 'present' };
    }

    if (!stepOrSel || typeof stepOrSel !== 'object') {
      return { selectors, timeout: 10000, attr: '', visibleOnly: false, nth: 0, waitUntil: 'present' };
    }

    // Tầng 1: Step
    push(stepOrSel.selector);
    if (Array.isArray(stepOrSel.backupSelectors)) stepOrSel.backupSelectors.forEach(push);

    const key = (stepOrSel.selectorKey || '').trim();
    const bEntry = key && brandId && BRANDS[brandId] && BRANDS[brandId].selectors ? BRANDS[brandId].selectors[key] : null;
    const gEntry = key ? GLOBAL_SELECTORS[key] : null;

    // Tầng 2: Brand
    if (bEntry) {
      push(bEntry.primary);
      if (Array.isArray(bEntry.backups)) bEntry.backups.forEach(push);
    }
    // Tầng 3: Toàn cục
    if (gEntry) {
      push(gEntry.primary);
      if (Array.isArray(gEntry.backups)) gEntry.backups.forEach(push);
    }

    const pick = (...vals) => vals.find((v) => v !== undefined && v !== null && v !== '');
    const timeout = Number(pick(stepOrSel.timeout, bEntry && bEntry.timeout, gEntry && gEntry.timeout, 10000)) || 10000;
    const attr = String(pick(stepOrSel.attr, bEntry && bEntry.attr, gEntry && gEntry.attr, ''));
    const visibleOnly = Boolean(
      stepOrSel.visibleOnly !== undefined ? stepOrSel.visibleOnly
        : (bEntry && bEntry.visibleOnly !== undefined ? bEntry.visibleOnly : (gEntry && gEntry.visibleOnly))
    );
    const nth = Number(pick(stepOrSel.nth, bEntry && bEntry.nth, gEntry && gEntry.nth, 0)) || 0;
    const waitUntil = String(pick(stepOrSel.waitUntil, visibleOnly ? 'visible' : 'present'));

    const m = (k) => String(pick(stepOrSel[k], bEntry && bEntry[k], gEntry && gEntry[k], ''));
    const match = { name: m('matchName'), option: m('matchOption'), placeholder: m('matchPlaceholder') };

    return { selectors, timeout, attr, visibleOnly, nth, waitUntil, match };
  }

  function resolveSelectors(stepOrSel, brandId) {
    return resolveDomConfig(stepOrSel, brandId).selectors;
  }

  function moduleUrl(moduleId, brandId, ctx) {
    const m = resolveModuleConfig(moduleId, brandId);
    const b = BRANDS[brandId];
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
    const m = resolveModuleConfig(moduleId, brandId) || {};
    const b = BRANDS[brandId] || {};
    const out = m.output || {};
    let spreadsheetId = '';
    if (out.sheetFileId) {
      const file = SHEETS.find((s) => s.id === out.sheetFileId);
      if (file) spreadsheetId = file.spreadsheetId;
    }
    if (!spreadsheetId && b.defaultSheetFileId) {
      const file = SHEETS.find((s) => s.id === b.defaultSheetFileId);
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
      if (m.brandOverrides) {
        for (const ov of Object.values(m.brandOverrides)) {
          addFromUrl(ov.customUrl);
          addFromUrl(ov.customDomain);
        }
      }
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
    syncIntegrity,
    resolveModuleConfig,
    resolveDomConfig,
    resolveSelectors,
    moduleUrl,
    resolveOutputTarget,
    getAllCustomMatchPatterns
  });

  root.ZIPAUTO_CONFIG = configObj;
  if (typeof module !== 'undefined' && module.exports) module.exports = configObj;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
