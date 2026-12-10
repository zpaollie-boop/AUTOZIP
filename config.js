/**
 * ZIPAUTO - cấu hình dùng chung (service worker + content script + popup).
 * Đây là NGUỒN DUY NHẤT cho: brand, host, URL module, sheet, bước khởi đầu.
 */
(function (root) {
  const BRANDS = {
    '122': {
      id: '122', label: 'BC118122', selectCode: null,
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

  const CPBACKEND_TICKETS_URL = 'https://brand.cpbackend.com/brand-bo/tickets';
  const FILL = 'FILL_FORM_AND_SCRAPE';

  // host: 'report' | 'admin'. singleDate: module chỉ hỗ trợ 1 ngày.
  const MODULES = {
    Module_NRU:             { code: '01', name: 'NRU',               desc: 'Báo cáo tổng quan người dùng mới',      host: 'report', path: '/dashboard/nru',                     step: FILL, sheet: 'WH_NRU' },
    Module_WL_Day:          { code: '02', name: 'WL Day',            desc: 'Thắng thua tổng hợp theo ngày',         host: 'report', path: '/winlose',                           step: FILL, sheet: 'WH_WL_Day' },
    Module_MB_Day:          { code: '03', name: 'MB Day',            desc: 'Báo cáo tiền gửi rút theo ngày',        host: 'report', path: '/nr',                                step: FILL, sheet: 'WH_MB_Day' },
    Module_Detail_MB:       { code: '04', name: 'Chi tiết MB',       desc: 'Chi tiết từng giao dịch Nạp / Rút',     host: 'report', path: '/bm',                                step: FILL, sheet: 'WH_ChiTiet_MB' },
    Module_SL_Phieu:        { code: '05', name: 'SL Phiếu Time',     desc: 'Số lượng phiếu theo khung giờ',         host: 'report', path: '/automation/processing-overview',    step: 'NAVIGATE_TO_SL_TAB', sheet: 'WH_SLPhieu_Time' },
    Module_RangePhieu_MB:   { code: '06', name: 'Range Phiếu MB',    desc: 'Dải thời gian xử lý phiếu nạp rút',     host: 'report', path: '/automation/processing-overview',    step: FILL, sheet: 'WH_RangePhieu_MB', singleDate: true },
    Module_MB_TheoKhungGio: { code: '07', name: 'MB Khung Giờ', desc: 'Tổng nạp rút theo khung giờ cố định',   host: 'report', path: '/nr',                                step: FILL, sheet: 'WH_MB_TheoKhungGio', singleDate: true },
    Module_PhieuBanLoi:     { code: '08', name: 'Phiếu Bán Lỗi',     desc: 'Báo cáo phiếu giao dịch lỗi / bồi hoàn', host: 'admin',  path: '/admin/tran_es/index.html',          step: 'NAVIGATE_TO_HISTORY_TAB', sheet: 'WH_PhieuBanLoi' },
    Module_Hu:              { code: '09', name: 'Hũ (Jackpot)',      desc: 'Chi tiết thắng thưởng nổ hũ Slots',     host: 'admin',  path: '/admin/tran_es/index.html',          step: 'FILL_TRAN_ES_JACK', sheet: 'WH_Hu' },
    Module_WL_ByDay:        { code: '10', name: 'WL ByDay',          desc: 'Thắng thua chi tiết sản phẩm / sảnh',   host: 'report', path: '/winlose',                           step: FILL, sheet: 'WH_WL_ByDay' },
    Module_LodeBM:          { code: '11', name: 'Lô Đề BM',          desc: 'Vé cược lô đề truyền thống BM',         host: 'admin',  path: '/admin/betlog_es/index.html',        step: FILL, sheet: 'WH_LodeBM', singleDate: true },
    Module_LodeLSC:         { code: '12', name: 'Lô Đề LSC',         desc: 'Vé cược lô đề siêu tốc LSC',            host: 'admin',  path: '/admin/betlog_es/ridepl.html',       step: FILL, sheet: 'WH_LodeLSC', singleDate: true, disabled: true },
    Module_Custom_Data:     { code: '13', name: 'Custom Data',       desc: 'Trích xuất theo UID từ Google Sheet',   host: 'admin',  path: '/admin/user/view_es/i.html',         step: 'CUSTOM_RUN', sheet: 'WH_Custom', highlight: true },
    Module_Aff_ID:          { code: '14', name: 'Aff ID',            desc: 'Chỉ số DA theo Aff ID / UTM',           host: 'report', path: '/da-indicator',                      step: FILL, sheet: 'WH_Aff_ID',
                              // Chỉ date_range thay đổi theo ngày người dùng chọn; các tham số khác giữ nguyên.
                              query: ['group_by_utm=full_utm', 'affid_filter_by=include', 'utm_source_filter_by=include', 'date_range={date_range}', 'user_type=USER'] },
    Module_Aff_1stDep:      { code: '15', name: 'Aff 1stDep',        desc: 'Tổng cột 5 bảng Aff ID',                 host: 'report', path: '/aff-id',                            step: FILL, sheet: 'WH_Aff_1stDep', singleDate: true,
                              query: ['created_date={date_range}', 'deposit_date={date_range}', 'user_type=USER', 'limit=1000', 'page=1'] },
    Module_User_Analytics:  { code: '16', name: 'User Analytics',    desc: 'Phân tích đăng ký / nạp theo Aff ID',    host: 'report', path: '/user-register',                     step: FILL, sheet: 'WH_User_Analytics',
                              query: ['view_group=analytics', 'view_by=table', 'date_range={date_range}', 'user_type=USER'] }
  };

  const MODULE_ORDER = Object.keys(MODULES);

  /**
   * URL mở module. Module có `query` cần ctx.dateRange ("dd/mm/yyyy - dd/mm/yyyy"):
   * date_range được viết dạng "14/10/2026+-+14/10/2026". Trả null nếu thiếu/sai ngày.
   */
  function moduleUrl(moduleId, brandId, ctx) {
    const m = MODULES[moduleId], b = BRANDS[brandId];
    if (!m || !b) return null;
    let url = (m.host === 'admin' ? b.adminHost : b.reportHost) + m.path;
    if (m.query) {
      const dates = root.ZIPAUTO_DATES || (typeof require === 'function' ? require('./date-utils.js') : null);
      const range = dates && dates.ensureStrictDateRange(ctx && ctx.dateRange);
      if (!range || !dates.parseDateRange(range)) return null;

      const queryParts = [...m.query];
      // Nếu không phải BC118122 (tức brand 186 -> BC376186, brand 592 -> BC180592)
      if (b.selectCode) {
        queryParts.push(`branch=${encodeURIComponent(b.selectCode)}`);
      }

      url += '?' + queryParts.join('&').replace(/\{date_range\}/g, range.replace(/ /g, '+'));
    }
    return url;
  }

  root.ZIPAUTO_CONFIG = { BRANDS, MODULES, MODULE_ORDER, CPBACKEND_TICKETS_URL, moduleUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ZIPAUTO_CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
