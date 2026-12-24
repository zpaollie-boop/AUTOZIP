/** Helper thao tác DOM của CRM: Select2, Custom Multiselect, Native Select, ô ngày, bảng, nút submit. */
(function (Z) {
  const { sleep, checkAppStates, waitForElement, querySelectorFirst } = Z;
  const { parseDateRange, ensureStrictDateRange } = ZIPAUTO_DATES;

  // ---------- Sự kiện / giá trị ----------
  function setNativeValue(el, value) {
    if (!el) return;
    const proto = el.tagName.toLowerCase() === 'textarea' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    if (setter) setter.call(el, value); else el.value = value;
  }

  function setInputValue(el, value) {
    if (!el) return;
    setNativeValue(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setSelectValue(el, value) {
    if (!el) return;
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (typeof jQuery !== 'undefined') jQuery(el).trigger('change');
  }

  async function clickRadio(radio, delay = 500) {
    if (radio && !radio.checked) {
      radio.click();
      radio.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(delay);
    }
  }

  function selectOptionByText(select, text) {
    if (!select) return false;
    const idx = Array.from(select.options).findIndex((o) => o.textContent.trim().toLowerCase() === text.trim().toLowerCase());
    if (idx < 0) return false;
    select.selectedIndex = idx;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    if (typeof jQuery !== 'undefined') jQuery(select).trigger('change');
    return true;
  }

  async function ensureOnPath(pathPart, label) {
    while (!window.location.pathname.includes(pathPart)) {
      Z.setStatus(`[${label}] Chưa ở trang ${pathPart}. Hãy đăng nhập/mở đúng trang rồi bấm "Tiếp tục".`, 'status-paused');
      Z.setPaused(true);
      await Z.checkAppStates();
    }
  }

  // ---------- Select2 / Custom Multiselect / Native Select ----------
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  function findSelect2(kinds) {
    let span = null;
    for (const k of kinds) { span = document.querySelector(`.select2-selection__rendered[id*="${k}"]`); if (span) break; }
    let wrapper = span ? span.closest('.select2-selection') : null;
    if (!wrapper) for (const k of kinds) { wrapper = document.querySelector(`span.select2-selection[aria-labelledby*="${k}"]`); if (wrapper) break; }
    return { span, wrapper };
  }

  function fireMouse(el, types) { types.forEach((t) => el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true }))); }

  function setSelect2Search(input, value) {
    if (!input) return;
    input.focus();
    setNativeValue(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: value.slice(-1) }));
  }

  /** <select> Branch của Admin (Select2): nhờ service worker chọn trong MAIN world của trang. */
  /** Thao tác như người dùng: bấm mở ô Select2 của <select>, gõ mã, bấm vào kết quả. */
  async function pickSelect2(el, value) {
    const want = norm(value);
    const chosen = () => norm(el.options[el.selectedIndex] && el.options[el.selectedIndex].textContent) === want;
    if (chosen()) return true;
    const box = el.nextElementSibling && el.nextElementSibling.querySelector('.select2-selection');
    if (!box) return false;
    box.scrollIntoView({ block: 'center' });
    fireMouse(box, ['mousedown', 'mouseup']);
    await sleep(500);
    setSelect2Search(document.querySelector('.select2-container--open .select2-search__field'), value);
    for (let i = 0; i < 10; i++) {
      await sleep(300);
      const opt = Array.from(document.querySelectorAll('.select2-container--open .select2-results__option'))
        .find((o) => norm(o.textContent) === want);
      if (opt) {
        fireMouse(opt, ['mouseover', 'mouseenter', 'mousedown', 'mouseup']);
        await sleep(400);
        return chosen();
      }
    }
    fireMouse(box, ['mousedown']); // đóng lại nếu không thấy kết quả
    return false;
  }

  async function selectAdminBrand(value, selectors, match) {
    if (!value) return false;
    const cfg = ZIPAUTO_CONFIG.resolveDomConfig({ selectorKey: 'brand_select_admin' }, Z.state.brandId);
    const sels = selectors && selectors.length ? selectors : cfg.selectors;
    const el = Z.querySelectorAllFirst(sels, { match: match || cfg.match })
      .find((x) => x.tagName === 'SELECT' && Array.from(x.options).some((o) => norm(o.value) === norm(value) || norm(o.textContent) === norm(value)));
    if (!el) return false;
    if (!(await pickSelect2(el, value))) {
      // Dự phòng: gán qua jQuery của trang
      el.setAttribute('data-zipauto-target', '1');
      const res = await chrome.runtime.sendMessage({ action: 'SET_ADMIN_BRAND', selectors: ['select[data-zipauto-target]'], value }).catch((e) => ({ error: e.message }));
      el.removeAttribute('data-zipauto-target');
      if (!res || !res.ok) { console.warn('[ZIPAUTO] Không chọn được Branch Admin', value, res); return false; }
    }
    await sleep(300);
    Z.setStatus(`✓ Đã chọn Branch Admin: ${value} (select name="${el.name}")`);
    return true;
  }

  async function selectMultiselectOption(value, timeout = 12000, opts = {}) {
    if (!value) return false;
    const valUpper = value.trim().toUpperCase();
    const targetDropdown = opts.dropdown || null;
    const clearExisting = opts.clearExistingTags !== false;
    const start = Date.now();

    while (Date.now() - start < timeout) {
      await Z.checkAppStates();
      if (!targetDropdown && await selectAdminBrand(value)) return true;
      const dropdowns = targetDropdown ? [targetDropdown] : Array.from(document.querySelectorAll('.multiselect-dropdown'));
      if (!targetDropdown && /^[A-Z]{2}\d{6}$/.test(valUpper)) {
        const hasSelect = !!document.querySelector('select[name="branch"]:not([data-multiselect-init])');
        for (let i = dropdowns.length - 1; i >= 0; i--) {
          if (hasSelect || !dropdowns[i].querySelector(`div[data-search="${valUpper}" i]`)) dropdowns.splice(i, 1);
        }
      }
      if (dropdowns.length === 0) {
        await sleep(300);
        continue;
      }

      for (const dd of dropdowns) {
        if (clearExisting) {
          dd.querySelectorAll('.optext').forEach((tag) => {
            if (!norm(tag.textContent).includes(norm(value))) {
              const del = tag.querySelector('.optdel');
              if (del) del.click();
            }
          });
          await sleep(120);
        }

        // Nếu đã được chọn sẵn đúng brand -> xong luôn
        const alreadySelected = Array.from(dd.querySelectorAll('.optext')).some((tag) => norm(tag.textContent).includes(norm(value)));
        if (alreadySelected) return true;

        dd.click();
        await sleep(350);

        const search = dd.querySelector('.multiselect-dropdown-search');
        if (search) {
          search.value = value;
          search.dispatchEvent(new Event('input', { bubbles: true }));
          await sleep(250);
        }

        let opt = dd.querySelector(`div[data-search="${value}"]`)
          || dd.querySelector(`div[data-search="${valUpper}"]`)
          || Array.from(dd.querySelectorAll('.multiselect-dropdown-list div')).find((d) => {
            const ds = (d.getAttribute('data-search') || d.textContent || '').trim().toUpperCase();
            return opts.exactMatch ? ds === valUpper : (ds === valUpper || ds.includes(valUpper));
          });

        if (opt) {
          const cb = opt.querySelector('input[type="checkbox"]');
          if (cb && !cb.checked) {
            cb.click();
            cb.dispatchEvent(new Event('change', { bubbles: true }));
          }
          await sleep(200);
          dd.click();
          await sleep(200);
          return true;
        }

        dd.click();
        await sleep(150);
      }

      await sleep(400);
    }
    const names = Array.from(document.querySelectorAll('select')).map((x) => x.name || x.id).filter(Boolean).join(', ');
    Z.setStatus(`Không chọn được "${value}". Select trên trang: ${names || 'không có'}`, 'status-paused');
    console.warn(`[ZIPAUTO] Select trên trang: ${names}`);
    console.warn(`[ZIPAUTO] Hết thời gian chờ multiselect option: "${value}"`);
    return false;
  }

  async function chooseSelect2(kinds, wanted, exact, opts = {}) {
    const customSelectors = Array.isArray(opts.selectors) ? opts.selectors : [];
    const timeout = Number(opts.timeout) || 8000;
    const mode = opts.dropdownMode || 'auto';
    const want = norm(wanted);

    let customEl = null;
    if (customSelectors.length && waitForElement) {
      customEl = await waitForElement(customSelectors, timeout, {
        visibleOnly: opts.visibleOnly,
        nth: opts.nth
      }).catch(() => null);
    }

    // Nhánh A: Custom Multiselect (.multiselect-dropdown)
    const dd = customEl
      ? (customEl.classList.contains('multiselect-dropdown') ? customEl : customEl.querySelector('.multiselect-dropdown'))
      : null;
    if (mode === 'multiselect' || (mode === 'auto' && dd)) {
      return selectMultiselectOption(wanted, timeout, {
        dropdown: dd,
        clearExistingTags: opts.clearExistingTags !== false,
        exactMatch: exact
      });
    }

    // Nhánh B: Thẻ <select> thường (không bị ẩn bởi multiselect)
    if (customEl && customEl.tagName === 'SELECT' && (mode === 'native' || !customEl.hasAttribute('data-multiselect-init'))) {
      if (!selectOptionByText(customEl, wanted)) setSelectValue(customEl, wanted);
      await sleep(400);
      return;
    }

    // Nhánh C: Select2 truyền thống
    let span = null;
    let wrapper = null;
    if (customEl) {
      wrapper = customEl.classList.contains('select2-selection')
        ? customEl
        : (customEl.querySelector('.select2-selection') || customEl.closest('.select2-selection') || customEl);
      span = wrapper.querySelector('.select2-selection__rendered') || (customEl.classList.contains('select2-selection__rendered') ? customEl : null);
    } else {
      ({ span, wrapper } = findSelect2(kinds));
    }

    if (span) {
      const cur = norm(span.getAttribute('title') || span.innerText);
      if (exact ? cur === want : cur.includes(want)) return;
    }
    if (!wrapper) {
      await waitForElement('.select2-selection', timeout).catch(() => {});
      await sleep(300);
      wrapper = findSelect2(kinds).wrapper;
      if (!wrapper) return;
    }

    fireMouse(wrapper, ['mousedown']); wrapper.click();
    await sleep(600);
    const searchSels = ZIPAUTO_CONFIG.resolveSelectors('select2_search', Z.state.brandId);
    const searchInput = querySelectorFirst(searchSels.length ? searchSels : ['.select2-container--open .select2-search__field', '.select2-search__field']);
    setSelect2Search(searchInput, wanted);
    await sleep(800);

    const optSels = ZIPAUTO_CONFIG.resolveSelectors('select2_option', Z.state.brandId);
    for (let i = 0; i < 4; i++) {
      const options = Z.querySelectorAllFirst(optSels.length ? optSels : ['.select2-container--open .select2-results__option']);
      const target = (exact && options.find((o) => norm(o.textContent) === want)) || options.find((o) => norm(o.textContent).includes(want));
      if (target) {
        fireMouse(target, ['mouseenter']); await sleep(80);
        fireMouse(target, ['mousedown', 'mouseup']); target.click();
        await sleep(600);
        return;
      }
      await sleep(800);
    }
  }

  const selectBrandSelect2 = (name, opts) => chooseSelect2(['branch', 'merchant', 'brand'], name, !!(opts && opts.exactMatch), opts);
  const selectProviderSelect2 = (name, opts) => chooseSelect2(['provider', 'vendor'], name, true, opts);

  async function clearProviderSelect2() {
    let { wrapper } = findSelect2(['provider', 'vendor']);
    if (!wrapper) {
      await waitForElement('.select2-selection', 8000).catch(() => {});
      await sleep(300);
      wrapper = findSelect2(['provider', 'vendor']).wrapper;
      if (!wrapper) return;
    }
    const clearBtn = wrapper.querySelector('.select2-selection__clear');
    if (clearBtn) { clearBtn.click(); await sleep(400); return; }
    fireMouse(wrapper, ['mousedown']); wrapper.click();
    await sleep(600);
    const input = document.querySelector('.select2-container--open .select2-search__field') || document.querySelector('.select2-search__field');
    if (input) { setSelect2Search(input, ''); await sleep(500); }
    const first = document.querySelector('.select2-results__option');
    if (first) { first.click(); await sleep(400); }
  }

  async function selectBrandIfNeeded(brandId, label, opts = {}) {
    const code = Z.brandSelectCode(brandId);
    if (!code || await selectAdminBrand(code)) return;
    const domCfg = opts.selectors && opts.selectors.length
      ? opts
      : ZIPAUTO_CONFIG.resolveDomConfig({ selectorKey: 'brand_select' }, brandId);
    await selectBrandSelect2(code, Object.assign({}, domCfg, opts)).catch((e) => console.warn(`[ZIPAUTO ${label || ''}] chọn brand lỗi (bỏ qua):`, e));
    await sleep(500);
  }

  // ---------- Ngày ----------
  function setDateRangePickerValue(target, value) {
    const input = typeof target === 'string' ? document.querySelector(target) : target;
    if (!input) return;
    input.focus();
    setNativeValue(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    if (typeof jQuery !== 'undefined') {
      try {
        const $el = jQuery(input);
        const picker = $el.data('daterangepicker');
        if (picker && value.includes(' - ')) {
          const [s, e] = value.split(' - ').map((x) => x.trim());
          if (picker.setStartDate) picker.setStartDate(s);
          if (picker.setEndDate) picker.setEndDate(e);
        } else if (picker) {
          if (picker.setStartDate) picker.setStartDate(value);
          if (picker.setEndDate) picker.setEndDate(value);
        }
        $el.trigger('input').trigger('change').trigger('apply.daterangepicker');
      } catch (_) {}
    }
    input.blur();
  }

  const DATE_INPUT_SELECTORS = [
    'input[name="date_range"]', 'input.date-range', 'input.date-range[name="date_range"]',
    'input.date-single[name="date"]', 'input.date-single', 'input[name="date"]'
  ];

  async function autoFillDate(dateRangeStr, forceFullRange = false, timeout = 10000, customSelectors = null) {
    if (!dateRangeStr) return false;
    const formatted = ensureStrictDateRange(dateRangeStr);
    const selectors = (Array.isArray(customSelectors) && customSelectors.length)
      ? customSelectors
      : (ZIPAUTO_CONFIG.resolveSelectors('date_range_input', Z.state.brandId).concat(DATE_INPUT_SELECTORS));

    const start = Date.now();
    let input = null;
    while (Date.now() - start < timeout) {
      await Z.checkAppStates();
      input = querySelectorFirst(selectors, { visibleOnly: true }) || querySelectorFirst(selectors);
      if (input) break;
      await sleep(250);
    }

    if (!input) {
      console.warn('[ZIPAUTO] Không tìm thấy ô nhập ngày sau khi chờ DOM render!');
      return false;
    }

    let value = formatted;
    const isSingle = input.classList.contains('date-single') || input.name === 'date';
    if (!forceFullRange && isSingle && formatted.includes(' - ')) {
      value = formatted.split(' - ')[0].trim();
    }
    setDateRangePickerValue(input, value);
    await sleep(200);
    return true;
  }

  const SINGLE_DATE_SELECTORS = ['input.date-single[name="date"]', 'input.date-single', 'input[name="date"]'];

  async function autoFillSingleDate(dateRangeStr, timeout = 10000, customSelectors = null) {
    const parsed = parseDateRange(ensureStrictDateRange(dateRangeStr));
    if (!parsed) return false;
    const selectors = (Array.isArray(customSelectors) && customSelectors.length)
      ? customSelectors
      : (ZIPAUTO_CONFIG.resolveSelectors('date_single_input', Z.state.brandId).concat(SINGLE_DATE_SELECTORS));

    const start = Date.now();
    let input = null;
    while (Date.now() - start < timeout) {
      await Z.checkAppStates();
      input = querySelectorFirst(selectors, { visibleOnly: true });
      if (input) break;
      await sleep(250);
    }

    if (!input) {
      console.warn('[ZIPAUTO] Không thấy ô ngày đơn, thử ô khoảng ngày.');
      return autoFillDate(dateRangeStr, false, timeout, customSelectors);
    }
    setDateRangePickerValue(input, parsed.from);
    await sleep(200);
    return true;
  }

  async function fillFromTo(fromTarget, toTarget, dateRange, timeout = 10000, dateOnly = false) {
    const parsed = parseDateRange(dateRange);
    if (!parsed) return false;
    const start = Date.now();
    let fromEl = null;
    let toEl = null;

    while (Date.now() - start < timeout) {
      await Z.checkAppStates();
      fromEl = typeof fromTarget === 'string' || Array.isArray(fromTarget) ? querySelectorFirst(fromTarget) : fromTarget;
      toEl = typeof toTarget === 'string' || Array.isArray(toTarget) ? querySelectorFirst(toTarget) : toTarget;
      if (fromEl && toEl) break;
      await sleep(250);
    }

    if (!fromEl || !toEl) {
      console.warn(`[ZIPAUTO] fillFromTo: Chưa render đủ 2 ô ngày sau ${timeout}ms!`);
      return false;
    }

    const fp = parsed.from.split('/');
    const tp = parsed.to.split('/');
    let fromVal, toVal;

    if (dateOnly) {
      fromVal = `${fp[2]}-${fp[1]}-${fp[0]}`;
      const toDateObj = new Date(parseInt(tp[2], 10), parseInt(tp[1], 10) - 1, parseInt(tp[0], 10));
      toDateObj.setDate(toDateObj.getDate() + 1);
      toVal = `${toDateObj.getFullYear()}-${String(toDateObj.getMonth() + 1).padStart(2, '0')}-${String(toDateObj.getDate()).padStart(2, '0')}`;
    } else {
      fromVal = `${fp[2]}-${fp[1]}-${fp[0]} 00:00`;
      const toDateObj = new Date(parseInt(tp[2], 10), parseInt(tp[1], 10) - 1, parseInt(tp[0], 10));
      toDateObj.setDate(toDateObj.getDate() + 1);
      toVal = `${toDateObj.getFullYear()}-${String(toDateObj.getMonth() + 1).padStart(2, '0')}-${String(toDateObj.getDate()).padStart(2, '0')} 00:00`;
    }

    setInputValue(fromEl, fromVal);
    setInputValue(toEl, toVal);
    if (typeof jQuery !== 'undefined') {
      try {
        jQuery(fromEl).trigger('input').trigger('change');
        jQuery(toEl).trigger('input').trigger('change');
      } catch (_) {}
    }
    return true;
  }

  async function waitForOptions(selectTarget, minCount = 1, timeout = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      await Z.checkAppStates();
      const el = typeof selectTarget === 'string' || Array.isArray(selectTarget) ? querySelectorFirst(selectTarget) : selectTarget;
      if (el && el.options && el.options.length >= minCount) return el;
      await sleep(250);
    }
    return null;
  }

  async function waitForCondition(fn, timeout = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      await Z.checkAppStates();
      try {
        const res = fn();
        if (res) return res;
      } catch (_) {}
      await sleep(250);
    }
    return null;
  }

  // ---------- Bảng ----------
  const NO_DATA_TEXT = ['no data', 'no data available in table', 'không có dữ liệu', 'không tìm thấy kết quả',
    'không có dữ liệu trong bảng', 'no matching records found', 'chưa có dữ liệu', 'nodata'];

  function filterValidTables() {
    return Array.from(document.querySelectorAll('table')).filter((t) => {
      if (t.closest('.daterangepicker, .calendar-table, .datepicker, .calendar')) return false;
      const first = t.querySelector('thead tr, tbody tr');
      if (first) {
        const text = first.innerText.toLowerCase();
        if ((text.includes('su') && text.includes('mo')) || (text.includes('cn') && text.includes('t2'))) return false;
      }
      return true;
    });
  }

  function readTableData(table) {
    if (!table) return [];
    const data = [];
    table.querySelectorAll('tbody tr').forEach((row) => {
      if (row.querySelector('th')) return;
      const cells = Array.from(row.querySelectorAll('td'));
      if (!cells.length) return;
      const values = cells.map((c) => c.innerText.trim().replace(/\s+/g, ' '));
      const noData = values.some((v) => NO_DATA_TEXT.includes(v.toLowerCase()));
      const blank = values.every((v) => v === '' || v === '-');
      if (!noData && !blank) data.push(values);
    });
    return data;
  }

  function hasRealData(row) {
    if (!Array.isArray(row) || !row.length) return false;
    return row.some((cell) => {
      if (!cell || typeof cell !== 'string') return false;
      const c = cell.trim().toLowerCase();
      return c !== '' && c !== '-' && !['no data', 'không có dữ liệu', 'chưa có dữ liệu', 'no records', 'không tìm thấy'].some((k) => c.includes(k));
    });
  }

  function readResultTable() {
    const tables = filterValidTables();
    let data = tables.length ? readTableData(tables[0]) : [];
    if (!data.length) {
      const fallback = document.querySelector('table tbody tr') ? document.querySelector('table') : null;
      if (fallback) data = readTableData(fallback);
    }
    return data.filter(hasRealData);
  }

  async function waitForTableData(getTableFn, opts = {}) {
    const { timeout = 20000, previousHtml = null, label = 'Bảng' } = opts;
    const start = Date.now();
    let table = null;
    const loadingSels = ZIPAUTO_CONFIG.resolveSelectors('loading_overlay', Z.state.brandId);

    while (Date.now() - start < timeout) {
      if (Z.checkAppStates) await Z.checkAppStates();
      const isLoading = !!querySelectorFirst(loadingSels.length ? loadingSels : ['.loading', '.blockUI', '.blockOverlay', '.spinner', '.loading-mask', '.dataTables_processing:not([style*="display: none"])'], { visibleOnly: true });
      table = typeof getTableFn === 'function' ? getTableFn() : (filterValidTables()[0] || document.querySelector('table'));

      if (table && !isLoading) {
        const text = table.textContent.toLowerCase();
        const hasNoDataText = NO_DATA_TEXT.some((t) => text.includes(t));
        const currentHtml = table.innerHTML;
        const isContentUpdated = !previousHtml || currentHtml !== previousHtml;

        if (isContentUpdated) {
          const rows = readTableData(table);
          if (rows.length > 0 && rows.some(hasRealData)) {
            await sleep(500);
            return table;
          }
          if (hasNoDataText && (Date.now() - start > 3000)) {
            return table;
          }
        }
      }

      const elapsed = Math.round((Date.now() - start) / 1000);
      if (elapsed > 2 && Z.setStatus) {
        Z.setStatus(`[${label}] Đang đợi bảng tải dữ liệu (${elapsed}s)...`);
      }
      await sleep(500);
    }

    table = typeof getTableFn === 'function' ? getTableFn() : (filterValidTables()[0] || document.querySelector('table'));
    return table;
  }

  function readRowCells(...selectors) {
    let tr = null;
    for (const sel of selectors) { tr = typeof sel === 'string' ? document.querySelector(sel) : sel; if (tr) break; }
    if (!tr) return [];
    const out = [];
    tr.querySelectorAll('th, td').forEach((cell) => {
      out.push(cell.innerText.trim().replace(/\s+/g, ' '));
      const span = parseInt(cell.getAttribute('colspan'), 10) || 1;
      for (let i = 1; i < span; i++) out.push('');
    });
    return out;
  }

  function revealCopyValue(el) {
    const onclick = el && el.getAttribute('onclick');
    const m = onclick && onclick.match(/copyToClipboard(?:[^'"]*)['"]([^'"]+)['"]/);
    if (m && m[1]) el.innerText = m[1];
  }

  function readTableDataText() {
    const tables = filterValidTables();
    if (!tables.length) return [];
    const tbody = tables[0].querySelector('tbody');
    if (!tbody) return [];
    tbody.querySelectorAll('[onclick*="copyToClipboard"]').forEach(revealCopyValue);
    return Array.from(tbody.querySelectorAll('tr'))
      .filter((tr) => !tr.querySelector('th'))
      .map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.innerText.trim()))
      .filter((row) => row.length > 0);
  }

  function readBetlogESFiltered() {
    const tbody = document.querySelector('#table-betlog-es-v2 > tbody:nth-child(3)');
    if (!tbody) return [];
    const result = [];
    for (const tr of tbody.querySelectorAll('tr')) {
      if (tr.querySelector('th')) continue;
      const tds = Array.from(tr.querySelectorAll('td'));
      if (tds.length < 4) continue;
      const col3 = tds[2].innerText.trim().toLowerCase();
      if (!col3.includes('nổ hũ') && !col3.includes('jackpot')) continue;
      result.push(tds.map((td) => { revealCopyValue(td.querySelector('[onclick*="copyToClipboard"]')); return td.innerText.trim(); }));
    }
    return result;
  }

  // ---------- Nút submit & Xử lý đơ CRM ----------
  const SUBMIT_SELECTORS = ['#btnSubmit', 'button[type="submit"]', '#formSearch button', '.btn-primary', '.btn-search'];
  const SUBMIT_SELECTORS_WIDE = ['#btnSubmit', 'button[type="submit"]', '#formSearch button', '#form-search button', '.btn-search', '.btn-primary', 'button.btn-success', 'input[type="submit"]', '#btn-search', '#btnSearch'];

  function unlockCRMSubmit() {
    try {
      const allButtons = document.querySelectorAll('#btnSubmit, button[type="submit"], #formSearch button, #form-search button, .btn-search, .btn-primary, button.btn-success, input[type="submit"], #btn-search, #btnSearch');
      allButtons.forEach((btn) => {
        btn.disabled = false;
        btn.removeAttribute('disabled');
        btn.classList.remove('disabled');
        btn.style.pointerEvents = 'auto';
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
      });
      document.querySelectorAll('.blockUI, .blockOverlay, .loading, .spinner-backdrop, .overlay, .loading-mask').forEach((el) => {
        el.style.display = 'none';
      });
    } catch (e) {
      console.warn('[ZIPAUTO] unlockCRMSubmit warning:', e);
    }
  }

  function clickSubmit(wide) {
    const globalBtnSels = ZIPAUTO_CONFIG.resolveSelectors('submit_btn', Z.state.brandId);
    let btn = null;
    if (wide) {
      btn = querySelectorFirst(globalBtnSels.concat(SUBMIT_SELECTORS_WIDE), { visibleOnly: true })
        || document.querySelector('#btnSubmit') || document.querySelector('button[type="submit"]');
    } else {
      btn = querySelectorFirst(globalBtnSels.concat(SUBMIT_SELECTORS));
    }
    if (btn) {
      if (btn.disabled) {
        btn.disabled = false;
        btn.removeAttribute('disabled');
      }
      btn.classList.remove('disabled');
      btn.style.pointerEvents = 'auto';
      btn.click();
      if (typeof jQuery !== 'undefined') {
        try { jQuery(btn).trigger('click'); } catch (_) {}
      }
      return true;
    }
    const form = document.querySelector('form');
    if (form) {
      form.dispatchEvent(new Event('submit', { bubbles: true }));
      if (typeof jQuery !== 'undefined') {
        try { jQuery(form).trigger('submit'); } catch (_) {}
      }
      return true;
    }
    return false;
  }

  // ---------- Số ----------
  function cleanAndParseNumber(str, allowNegative = true) {
    if (!str) return 0;
    const v = parseFloat(str.replace(/[^\d.-]/g, ''));
    if (isNaN(v)) return 0;
    return allowNegative ? v : Math.abs(v);
  }
  const formatVNNumber = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : n);

  Object.assign(Z, {
    setNativeValue, setInputValue, setSelectValue, clickRadio, selectOptionByText, ensureOnPath,
    selectBrandSelect2, selectProviderSelect2, clearProviderSelect2, selectBrandIfNeeded,
    selectMultiselectOption, selectAdminBrand, setDateRangePickerValue, autoFillDate, autoFillSingleDate, fillFromTo,
    waitForOptions, waitForCondition,
    filterValidTables, readTableData, readResultTable, waitForTableData, readRowCells, readTableDataText, hasRealData, revealCopyValue, readBetlogESFiltered,
    clickSubmit, unlockCRMSubmit, cleanAndParseNumber, formatVNNumber,
    parseDateRange, ensureStrictDateRange,
    formatDateToFormula: ZIPAUTO_DATES.toDateFormula,
    formatNruDateToFormula: ZIPAUTO_DATES.toDateFormula
  });
})(ZIPAUTO);
