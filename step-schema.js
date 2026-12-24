/**
 * ZIPAUTO Studio v3.4 — Step Schema.
 * Nguồn duy nhất mô tả các loại bước trong Flow: nhóm, tham số, mặc định, kiểm tra hợp lệ, mẫu nhanh.
 * Settings Studio dựng form tự động từ schema này; runtime tương ứng nằm ở content/modules/custom-flow.js.
 */
(function (root) {
  const clone = (v) => JSON.parse(JSON.stringify(v));

  const GROUPS = {
    nav: { label: 'Điều hướng & Chờ', color: '#2563eb' },
    act: { label: 'Thao tác trên trang', color: '#ea4b1f' },
    form: { label: 'Điền form & Chọn giá trị', color: '#7c3aed' },
    data: { label: 'Trích xuất dữ liệu', color: '#15803d' },
    flow: { label: 'Điều khiển & Thông báo', color: '#b45309' }
  };

  // Helpers dựng định nghĩa field. w = số cột chiếm (lưới 4 cột). rerender = vẽ lại thẻ bước khi đổi giá trị.
  const B = (key, label, def, x) => Object.assign({ kind: 'bool', key, label, def: !!def, w: 2 }, x);
  const S = (key, label, def, options, x) => Object.assign({ kind: 'select', key, label, def, options }, x);
  const N = (key, label, def, x) => Object.assign({ kind: 'number', key, label, def }, x);
  const T = (key, label, x) => Object.assign({ kind: 'text', key, label }, x);

  const TYPES = {
    navigate: {
      group: 'nav', icon: '🧭', label: 'Điều hướng tới URL', selector: 'none',
      desc: 'Mở URL mới (hỗ trợ biến). Tiến độ được lưu nên Flow tự chạy tiếp từ bước kế tiếp sau khi trang tải xong.',
      value: { label: 'URL đích', ph: 'https://domain.com/path?date_range={date_range}' },
      fields: [B('onlyIfDifferent', 'Chỉ chuyển trang nếu URL hiện tại khác URL đích', true, { w: 4 })]
    },
    reload: {
      group: 'nav', icon: '🔄', label: 'Tải lại trang (F5)', selector: 'none',
      desc: 'Tải lại trang hiện tại. Flow tự chạy tiếp từ bước kế tiếp sau khi trang tải xong.',
      value: null, fields: []
    },
    wait: {
      group: 'nav', icon: '⏳', label: 'Chờ', selector: 'optional',
      desc: 'Chờ phần tử xuất hiện / biến mất, bảng tải xong, một đoạn văn bản hoặc URL thay đổi.',
      value: { label: 'Văn bản / đoạn URL cần chờ', ph: 'vd: Tổng cộng', show: (s) => ['text_contains', 'url_contains'].includes(s.waitMode) },
      fields: [S('waitMode', 'Kiểu chờ', 'appear', [
        ['appear', 'Chờ phần tử xuất hiện'], ['disappear', 'Chờ phần tử / loading biến mất'],
        ['table_settled', 'Chờ bảng tải xong & ổn định'], ['text_contains', 'Chờ văn bản xuất hiện'],
        ['url_contains', 'Chờ URL chứa chuỗi'], ['fixed', 'Chỉ ngủ cố định (theo Delay sau)']
      ], { w: 2, rerender: true })]
    },
    scroll: {
      group: 'nav', icon: '↕️', label: 'Cuộn trang', selector: 'optional',
      desc: 'Cuộn tới phần tử, lên đầu / xuống cuối trang hoặc cuộn theo số pixel (kích hoạt lazy-load).',
      value: { label: 'Số pixel cần cuộn', ph: 'vd: 600 (số âm = cuộn lên)', show: (s) => s.scrollMode === 'by' },
      fields: [S('scrollMode', 'Kiểu cuộn', 'element', [
        ['element', 'Tới phần tử (cần selector)'], ['top', 'Lên đầu trang'], ['bottom', 'Xuống cuối trang'], ['by', 'Cuộn theo pixel']
      ], { w: 2, rerender: true })]
    },
    click: {
      group: 'act', icon: '👆', label: 'Click phần tử', selector: 'required',
      desc: 'Click vào phần tử theo CSS selector. Có thể gỡ thuộc tính disabled và cuộn tới phần tử trước khi click.',
      value: null,
      fields: [
        S('clickMode', 'Kiểu click', 'native', [['native', 'Native .click()'], ['mouse', 'MouseEvent (mousedown/up/click)'], ['jquery', "jQuery trigger('click')"]], { w: 2 }),
        B('unlockDisabled', 'Tự gỡ disabled trước khi click', false), B('scrollIntoView', 'Cuộn tới phần tử trước', false)
      ]
    },
    click_radio: {
      group: 'act', icon: '🔘', label: 'Chọn Radio', selector: 'required',
      desc: 'Chọn radio button (kích hoạt cả native và jQuery change).', value: null, fields: []
    },
    hover: {
      group: 'act', icon: '🖱️', label: 'Rê chuột (hover)', selector: 'required',
      desc: 'Phát sự kiện mouseover / mouseenter để mở menu hoặc tooltip.', value: null, fields: []
    },
    check: {
      group: 'act', icon: '☑️', label: 'Đặt Checkbox', selector: 'required',
      desc: 'Bật, tắt hoặc đảo trạng thái checkbox.', value: null,
      fields: [S('checkState', 'Trạng thái mong muốn', 'checked', [['checked', 'Bật (checked)'], ['unchecked', 'Tắt (unchecked)'], ['toggle', 'Đảo trạng thái']], { w: 2 })]
    },
    press_key: {
      group: 'act', icon: '⌨️', label: 'Nhấn phím', selector: 'optional',
      desc: 'Gửi phím (keydown / keypress / keyup) vào phần tử, hoặc vào phần tử đang focus nếu không có selector.',
      value: { label: 'Tên phím', ph: 'Enter, Escape, Tab, ArrowDown...' }, fields: []
    },
    fill_input: {
      group: 'form', icon: '✏️', label: 'Điền ô input', selector: 'required',
      desc: 'Điền giá trị vào ô input / textarea (hỗ trợ biến).',
      value: { label: 'Nội dung điền', ph: '{input_item}, {date_range}...' },
      fields: [B('clearFirst', 'Xóa trắng giá trị cũ trước khi điền', true), B('pressEnter', 'Nhấn Enter sau khi điền', false)]
    },
    select_brand: {
      group: 'form', icon: '🏷️', label: 'Chọn Brand', selector: 'optional',
      desc: 'Chọn Brand đang chạy trong dropdown (Multiselect / Select2 / select thường). Tự lấy mã từ cấu hình Brand.',
      value: null,
      fields: [
        S('dropdownMode', 'Loại dropdown', 'auto', [['auto', 'Tự động nhận diện (khuyên dùng)'], ['multiselect', 'Custom Multiselect'], ['select2', 'Select2 truyền thống'], ['native', 'Thẻ <select> chuẩn']], { w: 2 }),
        B('clearExistingTags', 'Bỏ chọn tag Brand cũ đang gắn sẵn', true), B('exactMatch', 'Khớp chính xác 100% tên Brand', false)
      ]
    },
    select_provider: {
      group: 'form', icon: '🎰', label: 'Chọn / Xóa Provider', selector: 'optional',
      desc: 'Chọn nhà cung cấp / sảnh trong Select2. Để trống giá trị hoặc bật “Xóa” để chọn tất cả.',
      value: { label: 'Tên Provider (trống = tất cả)', ph: 'vd: INTERNAL' },
      fields: [B('clearProvider', 'Xóa Provider đang chọn (= tất cả)', false, { w: 4 })]
    },
    select_option: {
      group: 'form', icon: '📋', label: 'Chọn giá trị thẻ <select>', selector: 'required',
      desc: 'Chọn option trong thẻ <select> native theo văn bản hiển thị hoặc theo value.',
      value: { label: 'Giá trị cần chọn', ph: 'deposited_time' },
      fields: [S('matchBy', 'Khớp giá trị theo', 'text', [['text', 'Văn bản hiển thị (text)'], ['value', 'Thuộc tính value']], { w: 2 })]
    },
    fill_date: {
      group: 'form', icon: '📅', label: 'Điền ngày', selector: 'optional',
      desc: 'Điền khoảng ngày / 1 ngày / cặp ô Từ–Đến lấy từ khoảng ngày bạn chọn ở Popup.',
      value: null,
      fields: [
        S('dateMode', 'Chế độ ngày', 'range', [['range', 'Khoảng ngày (date_range)'], ['single', '1 ngày đơn (single)'], ['from_to', 'Cặp ô Từ / Đến (FROM_TO)']], { w: 2, rerender: true }),
        T('fromSelector', 'Selector ô Từ', { w: 1, ph: '#from_by_date', mono: true, show: (s) => s.dateMode === 'from_to' }),
        T('toSelector', 'Selector ô Đến', { w: 1, ph: '#to_by_date', mono: true, show: (s) => s.dateMode === 'from_to' }),
        B('dateOnly', 'Chỉ ngày (bỏ giờ 00:00)', false, { show: (s) => s.dateMode === 'from_to' })
      ]
    },
    submit: {
      group: 'act', icon: '🔎', label: 'Bấm Tìm kiếm / Submit', selector: 'optional',
      desc: 'Bấm nút tìm kiếm của form. Có thể mở khóa nút / overlay khi CRM bị đơ.', value: null,
      fields: [B('wide', 'Tìm nút mở rộng trên toàn trang (wide)', false), B('unlockDisabled', 'Tự gỡ khóa nút / overlay đơ CRM', true)]
    },
    pause_user: {
      group: 'flow', icon: '⏸️', label: 'Tạm dừng chờ người dùng', selector: 'none',
      desc: 'Hiện hộp thoại chờ bạn thao tác (Passkey, Yubikey, kiểm tra bảng…) rồi bấm Tiếp tục.',
      value: { label: 'Nội dung thông báo', ph: 'Kiểm tra dữ liệu rồi bấm Tiếp tục...' },
      fields: [
        S('tone', 'Màu cảnh báo HUD', 'amber', [['amber', 'Vàng (xác nhận thường)'], ['red', 'Đỏ (bảo mật / Passkey)'], ['blue', 'Xanh (thông tin)']], { w: 2 }),
        T('autoResumeSelector', 'Tự tiếp tục nếu thấy selector này', { w: 2, mono: true, ph: 'vd: table tbody tr td' })
      ]
    },
    notify: {
      group: 'flow', icon: '💬', label: 'Hiển thị thông báo HUD', selector: 'none',
      desc: 'Ghi một dòng trạng thái lên HUD (không dừng Flow).',
      value: { label: 'Nội dung', ph: 'Đang xử lý {brand}...' },
      fields: [S('notifyKind', 'Kiểu hiển thị', 'info', [['info', 'Thông tin (xanh)'], ['warn', 'Cảnh báo (vàng)']], { w: 2 })]
    },
    extract_table: {
      group: 'data', icon: '📊', label: 'Trích xuất bảng', selector: 'optional', attr: true,
      desc: 'Đọc bảng <table> thành các dòng dữ liệu. Hỗ trợ lọc cột / dòng, gắn nhãn, dòng tổng và phân trang.',
      value: null,
      fields: [
        N('skipRows', 'Bỏ N dòng đầu', 0, { min: 0, w: 1 }), N('skipLastRows', 'Bỏ N dòng cuối', 0, { min: 0, w: 1 }),
        T('cols', 'Chỉ lấy cột (vd: 0,1,4)', { w: 2, mono: true, ph: 'Trống = tất cả', kind: 'cols' }),
        T('rowPrefix', 'Nhãn chèn vào cột đầu (rowPrefix)', { w: 2, mono: true, ph: 'vd: Tong Mua, Nạp...' }),
        N('filterCol', 'Lọc dòng theo cột (từ 0)', 0, { min: 0, w: 1 }),
        T('filterContains', 'Chỉ giữ dòng chứa (ngăn cách |)', { w: 1, mono: true, ph: 'nổ hũ|jackpot' }),
        B('revealCopy', 'Bóc giá trị copyToClipboard', false), B('includeFooter', 'Lấy cả dòng tfoot', false),
        B('dedupe', 'Loại dòng trùng lặp', false),
        T('nextPageSelector', 'Nút “Trang sau” (phân trang)', { w: 2, mono: true, ph: '.paginate_button.next:not(.disabled)' }),
        N('maxPages', 'Số trang tối đa', 10, { min: 1, w: 1 }), N('pageDelay', 'Chờ sau mỗi trang (ms)', 500, { min: 0, w: 1 })
      ]
    },
    extract_selector: {
      group: 'data', icon: '🧲', label: 'Trích xuất theo selector', selector: 'required', attr: true,
      desc: 'Đọc văn bản / thuộc tính của một hoặc nhiều phần tử, thêm thành một dòng dữ liệu.', value: null,
      fields: [
        S('extractMode', 'Chế độ lấy', 'all', [['all', 'Tất cả phần tử khớp'], ['single', 'Chỉ 1 phần tử (theo nth)']], { w: 1 }),
        T('regex', 'Lọc Regex (nhóm 1)', { w: 1, mono: true, ph: '([\\d,.]+)' }),
        T('joinWith', 'Nối thành 1 ô bằng', { w: 1, mono: true, ph: 'Trống = nhiều cột' }),
        T('defaultValue', 'Giá trị mặc định nếu rỗng', { w: 1, mono: true, ph: '0' }),
        T('rowPrefix', 'Nhãn chèn vào cột đầu (rowPrefix)', { w: 2, mono: true })
      ]
    }
  };

  const COMMON = {
    element: [
      N('nth', 'Chỉ số phần tử (nth)', 0, { min: 0, w: 1 }),
      S('waitUntil', 'Điều kiện chờ', 'present', [['present', 'Có trong DOM'], ['visible', 'Đang hiển thị'], ['clickable', 'Có thể click']], { w: 1 }),
      B('visibleOnly', 'Chỉ lấy phần tử đang hiển thị', false, { w: 1 })
    ],
    attr: T('attr', 'Thuộc tính HTML cần đọc', { w: 1, mono: true, list: 'html-attr-list', ph: 'innerText, value, href...' }),
    timing: [
      N('timeout', 'Timeout tìm phần tử (ms)', 10000, { min: 0, w: 1 }),
      N('delayBefore', 'Delay trước bước (ms)', 0, { min: 0, w: 1 }),
      N('delayAfter', 'Delay sau bước (ms)', null, { min: 0, w: 1, alias: 'ms', ph: 'mặc định theo loại bước' })
    ],
    cond: [
      T('conditionUrl', 'Chỉ chạy khi URL chứa', { w: 2, mono: true, ph: '/admin/tran_es/' }),
      T('conditionSelector', 'Chỉ chạy khi CÓ phần tử', { w: 2, mono: true, ph: '#formSearch' }),
      T('conditionNotSelector', 'Chỉ chạy khi KHÔNG có phần tử', { w: 2, mono: true, ph: '.no-data-banner' }),
      T('onlyBrands', 'Chỉ chạy cho Brand (ID, cách nhau dấu phẩy)', { w: 1, mono: true, list: 'brand-ids-datalist', ph: '186,592' }),
      T('skipBrands', 'Bỏ qua cho Brand (ID)', { w: 1, mono: true, list: 'brand-ids-datalist', ph: '122' })
    ],
    error: [
      S('onError', 'Khi bước lỗi', 'continue', [['continue', 'Bỏ qua & chạy tiếp'], ['retry', 'Thử lại N lần'], ['pause', 'Tạm dừng chờ xử lý'], ['stop', 'Dừng hẳn luồng']], { w: 1, rerender: true }),
      N('maxRetries', 'Số lần thử lại', 2, { min: 1, max: 10, w: 1, show: (s) => s.onError === 'retry' }),
      N('retryDelay', 'Chờ giữa các lần thử (ms)', 800, { min: 0, w: 1, show: (s) => s.onError === 'retry' }),
      B('causesNavigation', 'Bước này làm tải lại trang — sau khi tải, chạy tiếp từ bước kế tiếp', false, { w: 4 })
    ]
  };

  const PRESETS = [
    { id: 'report_form', icon: '📊', label: 'Form báo cáo chuẩn', desc: 'Brand → Ngày → Tìm kiếm → Xác nhận → Trích xuất bảng',
      steps: [['select_brand'], ['fill_date'], ['submit', { wide: true }], ['pause_user'], ['extract_table']] },
    { id: 'confirm_extract', icon: '✅', label: 'Xác nhận rồi trích xuất', desc: 'Chờ bạn kiểm tra trang → đọc bảng',
      steps: [['pause_user'], ['extract_table']] },
    { id: 'open_wait', icon: '🧭', label: 'Mở trang & chờ bảng', desc: 'Điều hướng tới URL → chờ bảng tải xong',
      steps: [['navigate', { value: 'https://' }], ['wait', { waitMode: 'table_settled', selectorKey: 'result_table', name: 'Chờ bảng tải xong' }]] },
    { id: 'paged_table', icon: '📑', label: 'Bảng nhiều trang', desc: 'Đọc bảng và tự bấm “Trang sau”, loại dòng trùng',
      steps: [['extract_table', { nextPageSelector: '.paginate_button.next:not(.disabled)', maxPages: 20, dedupe: true, name: 'Trích xuất bảng (nhiều trang)' }]] }
  ];

  const INIT = {
    navigate: { value: 'https://' },
    wait: { waitMode: 'appear', selector: 'table', selectorKey: 'result_table' },
    scroll: { scrollMode: 'bottom' },
    click_radio: {}, check: { checkState: 'checked' },
    press_key: { value: 'Enter' },
    fill_input: { clearFirst: true },
    select_brand: { selectorKey: 'brand_select', dropdownMode: 'auto', clearExistingTags: true },
    select_provider: { selectorKey: 'provider_select' },
    fill_date: { selectorKey: 'date_range_input', dateMode: 'range' },
    submit: { selectorKey: 'submit_btn', unlockDisabled: true },
    pause_user: { value: 'Kiểm tra dữ liệu rồi bấm Tiếp tục...', tone: 'amber' },
    notify: { value: 'Đang xử lý...' },
    extract_table: { selectorKey: 'result_table', skipRows: 0 },
    extract_selector: { extractMode: 'all' }
  };

  function newStep(type, over) {
    const t = TYPES[type] || TYPES.wait;
    return Object.assign({
      name: t.label, type, enabled: true, selector: '', selectorKey: '', backupSelectors: [],
      timeout: 10000, delayBefore: 0, delayAfter: 500, onError: 'continue', waitUntil: 'present',
      nth: 0, visibleOnly: false, attr: '', note: ''
    }, clone(INIT[type] || {}), over || {});
  }

  /** Áp mặc định của loại bước mới lên bước hiện có (chỉ điền các khóa còn thiếu). */
  function applyInit(step) {
    const init = INIT[step.type] || {};
    for (const [k, v] of Object.entries(init)) {
      if (step[k] === undefined || step[k] === '') step[k] = clone(v);
    }
    return step;
  }

  function summary(s) {
    const t = TYPES[s.type];
    const bits = [];
    if (s.selector) bits.push(s.selector);
    else if (s.selectorKey) bits.push('🔑 ' + s.selectorKey);
    if (s.value && t && t.value) bits.push('“' + String(s.value).slice(0, 44) + '”');
    if (s.rowPrefix) bits.push('nhãn: ' + s.rowPrefix);
    if (s.type === 'wait' && s.waitMode && s.waitMode !== 'appear') bits.push(s.waitMode);
    if (s.type === 'fill_date' && s.dateMode && s.dateMode !== 'range') bits.push(s.dateMode);
    if (s.conditionUrl || s.conditionSelector || s.conditionNotSelector || s.onlyBrands || s.skipBrands) bits.push('có điều kiện');
    return bits.join('  ·  ');
  }

  /** env: { chainLen: số selector khả dụng, keyKnown: DOM key có tồn tại }. Trả về [{ level: 'error'|'warn', msg }]. */
  function validate(s, env) {
    const out = [];
    const t = TYPES[s.type];
    if (!t) return [{ level: 'error', msg: `Loại bước không được hỗ trợ: "${s.type}".` }];
    if (t.selector === 'required' && !(env && env.chainLen)) out.push({ level: 'error', msg: 'Thiếu CSS selector — loại bước này bắt buộc có phần tử mục tiêu.' });
    if (s.selectorKey && env && env.keyKnown === false) out.push({ level: 'warn', msg: `DOM Key "${s.selectorKey}" chưa tồn tại ở Tầng 2 / Tầng 3.` });
    if (s.type === 'navigate' && !String(s.value || '').replace(/^https?:\/\/$/, '').trim()) out.push({ level: 'error', msg: 'Thiếu URL đích.' });
    if (s.type === 'wait' && ['text_contains', 'url_contains'].includes(s.waitMode) && !s.value) out.push({ level: 'error', msg: 'Thiếu văn bản / đoạn URL cần chờ.' });
    if (s.type === 'select_option' && !s.value) out.push({ level: 'warn', msg: 'Chưa có giá trị cần chọn.' });
    if (s.type === 'scroll' && (s.scrollMode || 'element') === 'element' && !(env && env.chainLen)) out.push({ level: 'error', msg: 'Kiểu cuộn “Tới phần tử” cần có selector.' });
    return out;
  }

  root.ZIPAUTO_STEP_SCHEMA = { GROUPS, TYPES, COMMON, PRESETS, newStep, applyInit, summary, validate, typeOrder: Object.keys(TYPES) };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ZIPAUTO_STEP_SCHEMA;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
