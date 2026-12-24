/**
 * ZIPAUTO Studio v3.2 — Module 04 Chi tiết MB, 05 SL Phiếu Time, 06 Range Phiếu MB, 07 MB Theo Khung Giờ.
 * Đồng bộ 100% CSS Selector qua ZIPAUTO_CONFIG.resolveSelectors (Tầng 2 Brand -> Tầng 3 Toàn cục).
 */
(function (Z) {
  const {
    autoFillDate, autoFillSingleDate, brandSelectCode, checkAppStates, clearProviderSelect2,
    clickSubmit, filterValidTables, finalizeModuleAndContinue, formatDateToFormula,
    querySelectorFirst, readRowCells, readTableData, saveTaskState, selectBrandIfNeeded,
    selectProviderSelect2, sendDataToBackEnd, setPaused, setStatus, sleep, state, waitForElement
  } = Z;

  const getSels = (key, fallback = []) => {
    const resolved = ZIPAUTO_CONFIG.resolveSelectors(key, state.brandId);
    return resolved.length ? resolved : fallback;
  };

  function detailMbUrl(brandId, dateRange, provider) {
    const url = new URL(ZIPAUTO_CONFIG.moduleUrl('Module_Detail_MB', brandId, { dateRange }));
    const params = new URLSearchParams({ group_by: 'bank' });
    const branch = brandSelectCode(brandId);
    if (branch) params.set('branch', branch);
    params.set('date_range', Z.ensureStrictDateRange(dateRange));
    if (provider) params.set('provider', provider);
    url.search = params.toString();
    return url.href;
  }

  function isOnUrl(target) {
    const t = new URL(target), c = new URL(window.location.href);
    return t.origin === c.origin && t.pathname === c.pathname
      && ['group_by', 'branch', 'date_range', 'provider'].every((k) => t.searchParams.get(k) === c.searchParams.get(k));
  }

  async function runModule_Detail_MB(taskState) {
    if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
      taskState.step = 'MB_OPEN_1';
      taskState.detailMbFirst = [];
    }

    for (const round of [1, 2]) {
      const url = detailMbUrl(taskState.brand, taskState.dateRange, round === 2 ? 'INTERNAL' : '');
      const label = `Chi tiết MB - Lần ${round}`;

      if (taskState.step === `MB_OPEN_${round}`) {
        await checkAppStates();
        taskState.step = `MB_SUBMIT_${round}`;
        if (!(await saveTaskState(taskState))) return;
        if (!isOnUrl(url)) {
          setStatus(`[${label}] Đang mở trang báo cáo...`);
          window.location.href = url;
          return;
        }
      }

      if (taskState.step === `MB_SUBMIT_${round}`) {
        const submitSels = getSels('submit_btn', ['#btnSubmit', 'button[type="submit"]']);
        const btn = await waitForElement(submitSels, 15000).catch(() => null);
        if (!btn) {
          setStatus(`[${label}] Không thấy nút Submit. Đăng nhập / kiểm tra trang rồi bấm Tiếp tục.`, 'status-paused');
          setPaused(true);
          await checkAppStates();
          window.location.href = url;
          return;
        }
        await sleep(400);
        await checkAppStates();
        setStatus(`[${label}] Kiểm tra bảng rồi bấm "Tiếp tục"...`, 'status-paused');
        setPaused(true, { remote: true });
        taskState.step = `MB_READ_${round}`;
        if (!(await saveTaskState(taskState))) return;
        btn.click();
      }

      if (taskState.step === `MB_READ_${round}`) {
        setStatus(`[${label}] Kiểm tra bảng rồi bấm "Tiếp tục"...`, 'status-paused');
        setPaused(true);
        await checkAppStates();

        const table = filterValidTables()[0];
        const rows = table ? readTableData(table).map(fit6) : [];

        if (round === 1) {
          taskState.detailMbFirst = rows;
          taskState.step = 'MB_OPEN_2';
          if (!(await saveTaskState(taskState))) return;
          continue;
        }

        const first = taskState.detailMbFirst || [];
        const empty = ['', '', '', '', '', ''];
        const finalData = [];
        for (let i = 0; i < Math.max(first.length, rows.length); i++) {
          finalData.push([...(first[i] || empty), '', '', ...(rows[i] || empty)]);
        }
        state.dataBuffer['WH_ChiTiet_MB'] = finalData;
        await sendDataToBackEnd(state.dataBuffer);
        await finalizeModuleAndContinue();
      }
    }
  }

  const fit6 = (row) => { const r = row.slice(0, 6); while (r.length < 6) r.push(''); return r; };
  const detailMbFirstUrl = (brandId) => detailMbUrl(brandId, state.dateRange, '');

  async function waitForProcessingFormReady(opts = {}) {
    const { needBrand = false, timeout = 15000, label = 'Form', requiredMenu = '' } = opts;
    if (setStatus) setStatus(`[${label}] Đang đợi DOM form render sẵn sàng...`);
    const start = Date.now();
    const menuSels = getSels('processing_menu', ['#processing_menu']);
    const dateSels = getSels('date_range_input', ['input[name="date_range"]', 'input.date-range', 'input[name="date"]']);
    const submitSels = getSels('submit_btn', ['#btnSubmit', 'button[type="submit"]', '#formSearch button', '.btn-primary', '.btn-search']);
    const brandSels = getSels('brand_select', ['.select2-selection', '.multiselect-dropdown']);

    while (Date.now() - start < timeout) {
      await checkAppStates();

      const pMenu = querySelectorFirst(menuSels);
      const menuReady = pMenu && (!requiredMenu || pMenu.querySelector(`option[value="${requiredMenu}"]`) || pMenu.options.length > 0);
      const dateInput = querySelectorFirst(dateSels, { visibleOnly: true }) || querySelectorFirst(dateSels);
      const btnSubmit = querySelectorFirst(submitSels);
      const select2Ready = !needBrand || querySelectorFirst(brandSels) || document.querySelector('.select2-selection');

      if (menuReady && (dateInput || btnSubmit) && select2Ready) {
        await sleep(400);
        return true;
      }
      await sleep(300);
    }
    console.warn(`[ZIPAUTO Studio ${label}] Hết thời gian chờ DOM form render, tiếp tục thử điền.`);
    return false;
  }

  async function fillProcessingForm({ menuValue, brandId, dateRange, provider, isGeneral = false, label = '' }) {
    if (setStatus) setStatus(`[${label}] Đang chuẩn bị và điền form...`);

    const needBrand = !!brandSelectCode(brandId);
    const menuSels = getSels('processing_menu', ['#processing_menu']);
    const generalSels = getSels('group_by_general_radio', [
      'input#group-by-general[name="group_by"][value="general"]',
      '#group-by-general',
      'input[name="group_by"][value="general"]',
      'label[for="group-by-general"]'
    ]);
    const provCfg = ZIPAUTO_CONFIG.resolveDomConfig({ selectorKey: 'provider_select' }, brandId);

    // 1. Chờ form DOM xuất hiện ban đầu
    await waitForProcessingFormReady({ needBrand, timeout: 15000, label, requiredMenu: menuValue });

    // 2. Chọn #processing_menu (deposited_time / withdrawn_time)
    if (menuValue) {
      const pMenu = await waitForElement(menuSels, 10000).catch(() => querySelectorFirst(menuSels));
      if (pMenu) {
        const optStart = Date.now();
        while (Date.now() - optStart < 6000) {
          if (pMenu.querySelector(`option[value="${menuValue}"]`) || pMenu.options.length > 1) break;
          await sleep(250);
        }

        if (pMenu.value !== menuValue) {
          pMenu.value = menuValue;
          pMenu.dispatchEvent(new Event('input', { bubbles: true }));
          pMenu.dispatchEvent(new Event('change', { bubbles: true }));
          if (typeof jQuery !== 'undefined') {
            try { jQuery(pMenu).val(menuValue).trigger('change'); } catch (_) {}
          }
          await sleep(1000);
          await waitForProcessingFormReady({ needBrand, timeout: 10000, label: `${label} sau đổi menu` });
        }
      } else {
        console.error(`[ZIPAUTO Studio ${label}] Không tìm thấy processing_menu!`);
      }
    }

    // 3. Chọn radio General nếu cần (chờ DOM render + kích hoạt native & jQuery)
    if (isGeneral) {
      const generalRadio = await waitForElement(generalSels, 8000).catch(() => querySelectorFirst(generalSels));
      if (generalRadio) {
        await Z.clickRadio(generalRadio, 400);
        // Nếu vẫn chưa checked (do Bootstrap/label), thử click thẳng vào label[for="group-by-general"]
        if (generalRadio.tagName === 'INPUT' && !generalRadio.checked) {
          const lbl = document.querySelector('label[for="group-by-general"]');
          if (lbl) await Z.clickRadio(lbl, 400);
        }
      } else {
        console.warn(`[ZIPAUTO Studio ${label}] Không tìm thấy radio General!`);
      }
    }

    // 4. Chọn Brand (186/592)
    if (needBrand) {
      await selectBrandIfNeeded(brandId, label);
      await sleep(500);
    }

    // 5. Chọn Provider (đồng bộ qua provider_select)
    if (provider === 'Internal') {
      await selectProviderSelect2('Internal', provCfg);
      await sleep(500);
    } else if (provider === 'clear') {
      await clearProviderSelect2();
      await sleep(500);
    }

    // 6. Điền ngày
    if (dateRange) {
      await autoFillDate(dateRange);
      await sleep(500);
    }

    await checkAppStates();
  }

  async function runModule_SL_Phieu(taskState) {
    const currentUrl = window.location.href;

    if (taskState.step === 'NAVIGATE_TO_SL_TAB') {
      const urlWithoutQuery = currentUrl.split('?')[0];
      if (urlWithoutQuery.endsWith('/automation/processing-overview') || urlWithoutQuery.endsWith('/processing-overview')) {
        taskState.step = 'FILL_FORM_AND_SCRAPE';
      } else {
        try {
          await checkAppStates();
          const slSels = getSels('sl_phieu_tab', ['a[href*="/processing-overview"]']);
          const txSels = getSels('tx_collapse_menu', ['a[href="#collapse-Transaction"]']);
          const findSlLink = () => querySelectorFirst(slSels) || Array.from(document.querySelectorAll('a')).find((a) => a.href && a.href.includes('/processing-overview'));
          let slLink = findSlLink();
          if (!slLink) {
            let txMenu = querySelectorFirst(txSels);
            if (!txMenu) {
              const span = Array.from(document.querySelectorAll('span')).find((s) => s.textContent && s.textContent.trim() === 'Transaction');
              if (span) txMenu = span.closest('a') || span;
            }
            if (txMenu) { txMenu.click(); await sleep(1500); slLink = findSlLink(); }
          }
          if (slLink) {
            taskState.step = 'FILL_FORM_AND_SCRAPE';
            await saveTaskState(taskState);
            slLink.click();
            await waitForProcessingFormReady({ timeout: 15000, label: 'Chuyển tab SL Phiếu' });
          } else {
            console.error('[ZIPAUTO Studio] Không tìm thấy link Processing Overview!');
            setPaused(true);
            return;
          }
        } catch (e) { console.error(e); setPaused(true); return; }
      }
    }

if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
  const rounds = [
    { tag: 'Tong Mua',     menu: 'deposited_time', provider: 'clear' },
    { tag: 'Internal Mua', menu: 'deposited_time', provider: 'Internal' },
    { tag: 'Tong Ban',     menu: 'withdrawn_time', provider: 'clear' },
    { tag: 'Internal Ban', menu: 'withdrawn_time', provider: 'Internal' }
  ];
  taskState.slRound = taskState.slRound || 0;
  taskState.slData = taskState.slData || [];

  while (taskState.slRound < rounds.length) {
    const r = rounds[taskState.slRound];
    const label = `LẦN ${taskState.slRound + 1} (${r.tag})`;

    if (taskState.slPhase !== 'READ') {
      await checkAppStates();
      await fillProcessingForm({
        menuValue: r.menu, brandId: taskState.brand, dateRange: taskState.dateRange,
        provider: r.provider, isGeneral: true, label
      });
      // Lưu tiến độ TRƯỚC khi submit, phòng trang reload
      taskState.slPhase = 'READ';
      setPaused(true, { remote: true });
      if (!(await saveTaskState(taskState))) return;
      clickSubmit(true);
    }

    setStatus(`${label}: Chờ kết quả / Yubikey, bảng hiện xong thì bấm Tiếp tục`, 'status-paused');
    setPaused(true);
    await checkAppStates();
    await sleep(400);

    const table = filterValidTables()[0] || document.querySelector('#content-table table') || document.querySelector('table');
    if (!table) {
      setStatus(`${label}: Không thấy bảng. Kiểm tra trang rồi bấm Tiếp tục.`, 'status-paused');
      continue; // quay lại chờ, không submit lại
    }

    readTableData(table).forEach((row) => taskState.slData.push([r.tag, ...row]));
    taskState.slRound += 1;
    taskState.slPhase = 'FILL';
    if (!(await saveTaskState(taskState))) return;
  }

  state.dataBuffer['WH_SLPhieu_Time'] = taskState.slData;
  await sendDataToBackEnd(state.dataBuffer);
  await finalizeModuleAndContinue();
}
}

  async function runModule_RangePhieu_MB(taskState) {
    if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
      await checkAppStates();

      const performRangeScrape = async (menuValue, label) => {
        await fillProcessingForm({
          menuValue, brandId: taskState.brand, dateRange: taskState.dateRange,
          label: `Range Phiếu - ${label}`
        });

        if (setStatus) setStatus(`[Range Phiếu - ${label}] Đang gửi tìm kiếm...`);
        clickSubmit(true);

        const statusEl = document.getElementById('scraper-status');
        if (statusEl) {
          statusEl.textContent = `Range Phiếu (${label}): Chờ kết quả... Bấm Tiếp tục khi bảng hiển thị`;
          statusEl.style.color = '#ef4444';
        }
        setPaused(true);
        await checkAppStates();

        if (statusEl) {
          statusEl.textContent = `Đang đọc KQ ${label}...`;
          statusEl.style.color = '#10b981';
        }
        await sleep(400);

        const findRangeTable = () => Array.from(document.querySelectorAll('table')).find((t) =>
          (t.tHead && t.tHead.textContent.includes('Tổng tiền')) || t.textContent.includes('Tổng tiền')
        ) || filterValidTables()[0];

        const table = findRangeTable();
        const footerSels = getSels('range_footer_row', ['#content-table > div.row.mb-3 > div:nth-child(1) > div > table > tfoot > tr']);
        const footer = readRowCells(...footerSels, table && table.querySelector('tfoot tr'));
        const rows = table ? readTableData(table) : [];
        return { rows, footer };
      };

      const r1 = await performRangeScrape('deposited_time', 'Nạp');
      const r2 = await performRangeScrape('withdrawn_time', 'Rút');
      const s1 = r1.rows, s2 = r2.rows;

      const finalData = [];
      const maxRows = Math.max(s1.length, s2.length);
      const reportDate = taskState.dateRange ? taskState.dateRange.split(' - ')[0].trim() : '';
      const formattedReportDate = formatDateToFormula(reportDate);

      const fit6Local = (arr) => { const r = (arr || []).slice(0, 6); while (r.length < 6) r.push(''); return r; };
      const fit7 = (arr) => { const r = (arr || []).slice(0, 7); while (r.length < 7) r.push(''); return r; };

      for (let i = 0; i < maxRows; i++) {
        finalData.push([formattedReportDate, ...fit6Local(s1[i]), '', ...fit7(s2[i])]);
      }
      if (maxRows > 0 && (r1.footer.length || r2.footer.length)) {
        finalData.push([formattedReportDate, ...fit6Local(r1.footer), '', ...fit7(r2.footer)]);
      }
      state.dataBuffer['WH_RangePhieu_MB'] = finalData;
      await sendDataToBackEnd(state.dataBuffer);
      await finalizeModuleAndContinue();
    }
  }

  async function runModule_MB_TheoKhungGio(taskState) {
    if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
      await checkAppStates();
      if (setStatus) setStatus('[MB Khung Giờ] Đang đợi DOM form render...');
      const hourSels = getSels('mb_hour_radio', ['input#report-time-hour[value="hour"]', 'input#report-time-hour']);
      await waitForElement(hourSels.concat(getSels('submit_btn', ['#btnSubmit'])), 15000).catch(() => {});
      await sleep(400);

      const hourRadio = querySelectorFirst(hourSels);
      if (hourRadio && !hourRadio.checked) {
        hourRadio.click();
        hourRadio.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(800);
      }

      await selectBrandIfNeeded(taskState.brand, 'MB Khung Giờ');
      await autoFillSingleDate(taskState.dateRange);
      await sleep(500);

      if (setStatus) setStatus('[MB Khung Giờ] Đang gửi tìm kiếm...');
      clickSubmit(true);
      const statusEl = document.getElementById('scraper-status');
      if (statusEl) { statusEl.textContent = 'MB Khung Giờ: Chờ kết quả... Bấm Tiếp tục khi bảng hiển thị'; statusEl.style.color = '#ef4444'; }
      setPaused(true);
      await checkAppStates();

      await sleep(400);
      const table = filterValidTables()[0];

      if (table) {
        const data = readTableData(table).map((row) => {
          const padded = [...row];
          while (padded.length < 20) padded.push('');
          const reportDate = taskState.dateRange ? taskState.dateRange.split(' - ')[0].trim() : '';
          const formattedDate = formatDateToFormula(reportDate);
          return [...padded.slice(0, 20), formattedDate];
        });
        state.dataBuffer['WH_MB_TheoKhungGio'] = data;
        await sendDataToBackEnd(state.dataBuffer);
        await finalizeModuleAndContinue();
      } else {
        setPaused(true);
      }
    }
  }

  Z.registerModule('Module_Detail_MB', runModule_Detail_MB, { firstUrl: detailMbFirstUrl });
  Z.registerModule('Module_SL_Phieu', runModule_SL_Phieu);
  Z.registerModule('Module_RangePhieu_MB', runModule_RangePhieu_MB);
  Z.registerModule('Module_MB_TheoKhungGio', runModule_MB_TheoKhungGio);
})(ZIPAUTO);
