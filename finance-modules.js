/**
 * Module 04 Chi tiết MB, 05 SL Phiếu Time, 06 Range Phiếu MB, 07 MB Theo Khung Giờ (logic giữ nguyên từ bản cũ).
 * Module 07 dùng autoFillSingleDate (chỉ điền 1 ngày vào ô ngày đơn). Cần có Z.autoFillSingleDate trong dom.js.
 */
(function (Z) {
  const { autoFillDate, autoFillSingleDate, brandSelectCode, checkAppStates, clearProviderSelect2, clickSubmit, filterValidTables, finalizeModuleAndContinue, formatDateToFormula, readRowCells, readTableData, saveTaskState, selectBrandIfNeeded, selectBrandSelect2, selectProviderSelect2, sendDataToBackEnd, setPaused, setStatus, sleep, state, waitForElement, waitForTableData } = Z;
 
  function detailMbUrl(brandId, dateRange, provider) {
      const url = new URL(ZIPAUTO_CONFIG.moduleUrl('Module_Detail_MB', brandId, { dateRange }));
      const params = new URLSearchParams({ group_by: 'bank' });
      const branch = brandSelectCode(brandId); // chỉ BC376186 / BC180592 có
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

  /**
   * Mỗi lần cào: OPEN (mở URL) -> SUBMIT (bấm #btnSubmit, tạm dừng) -> READ (chờ Tiếp tục, đọc bảng).
   * Bước được lưu trước mỗi lần chuyển trang / submit nên trang có tải lại cũng không bị lặp.
   */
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
              const btn = await waitForElement('#btnSubmit', 15000).catch(() => null);
              if (!btn) {
                  setStatus(`[${label}] Không thấy #btnSubmit. Đăng nhập / kiểm tra trang rồi bấm Tiếp tục.`, 'status-paused');
                  setPaused(true);
                  await checkAppStates();
                  window.location.href = url;
                  return;
              }
              await sleep(400);
              await checkAppStates();
              setStatus(`[${label}] Kiểm tra bảng rồi bấm "Tiếp tục"...`, 'status-paused');
              setPaused(true, { remote: true }); // saveTaskState bên dưới lưu luôn cờ tạm dừng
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

  // Dùng khi chuyển từ module khác sang: mở thẳng URL lần 1.
  const detailMbFirstUrl = (brandId) => detailMbUrl(brandId, state.dateRange, '');


  /**
   * Chờ DOM của form trên trang /automation/processing-overview render sẵn sàng trước khi điền:
   * - Menu xử lý #processing_menu và các options của nó
   * - Nút submit
   * - Ô ngày
   * - Select2 (nếu brand cần chọn)
   */
  async function waitForProcessingFormReady(opts = {}) {
    const { needBrand = false, timeout = 15000, label = 'Form', requiredMenu = '' } = opts;
    if (setStatus) setStatus(`[${label}] Đang đợi DOM form render sẵn sàng...`);
    const start = Date.now();

    while (Date.now() - start < timeout) {
      await checkAppStates();

      const pMenu = document.getElementById('processing_menu');
      const menuReady = pMenu && (!requiredMenu || pMenu.querySelector(`option[value="${requiredMenu}"]`) || pMenu.options.length > 0);
      const dateInput = Array.from(document.querySelectorAll('input[name="date_range"], input.date-range, input[name="date"]')).find((el) => el.offsetParent !== null) || document.querySelector('input[name="date_range"], input.date-range');
      const btnSubmit = document.querySelector('#btnSubmit, button[type="submit"], #formSearch button, .btn-primary, .btn-search');
      const select2Ready = !needBrand || document.querySelector('.select2-selection');

      if (menuReady && (dateInput || btnSubmit) && select2Ready) {
        await sleep(400); // Đợi framework / jQuery hoàn tất gắn event handlers
        return true;
      }
      await sleep(300);
    }
    console.warn(`[ZIPAUTO ${label}] Hết thời gian chờ DOM form render, tiếp tục thử điền.`);
    return false;
  }

  /**
   * Điền form an toàn sau khi DOM đã render:
   * - Chờ menu & options xuất hiện
   * - Chọn #processing_menu và chờ CRM re-render các bộ lọc theo menu
   * - Chọn radio General (nếu có)
   * - Chọn Brand (nếu cần)
   * - Chọn Provider ('Internal' hoặc 'clear')
   * - Điền khoảng ngày (tự chờ ô ngày xuất hiện)
   */
  async function fillProcessingForm({ menuValue, brandId, dateRange, provider, isGeneral = false, label = '' }) {
    if (setStatus) setStatus(`[${label}] Đang chuẩn bị và điền form...`);

    const needBrand = !!brandSelectCode(brandId);

    // 1. Chờ form DOM xuất hiện ban đầu
    await waitForProcessingFormReady({ needBrand, timeout: 15000, label, requiredMenu: menuValue });

    // 2. Chọn #processing_menu (deposited_time / withdrawn_time)
    if (menuValue) {
      const pMenu = await waitForElement('#processing_menu', 10000).catch(() => document.getElementById('processing_menu'));
      if (pMenu) {
        // Chờ option cụ thể sẵn sàng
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
          // Chờ CRM cập nhật lại DOM giao diện theo menu mới
          await sleep(1000);
          await waitForProcessingFormReady({ needBrand, timeout: 10000, label: `${label} sau đổi menu` });
        }
      } else {
        console.error(`[ZIPAUTO ${label}] Không tìm thấy #processing_menu!`);
      }
    }

    // 3. Chọn radio General nếu cần
    if (isGeneral) {
      const getGeneralRadio = () => document.querySelector('input#group-by-general[value="general"]') || document.querySelector('input[value="general"]');
      let generalRadio = getGeneralRadio();
      if (!generalRadio) {
        await sleep(500);
        generalRadio = getGeneralRadio();
      }
      if (generalRadio && !generalRadio.checked) {
        generalRadio.click();
        generalRadio.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(400);
      }
    }

    // 4. Chọn Brand (186/592)
    if (needBrand) {
      await selectBrandIfNeeded(brandId, label);
      await sleep(500);
    }

    // 5. Chọn Provider
    if (provider === 'Internal') {
      await selectProviderSelect2('Internal');
      await sleep(500);
    } else if (provider === 'clear') {
      await clearProviderSelect2();
      await sleep(500);
    }

    // 6. Điền ngày (hàm autoFillDate có sẵn cơ chế chờ DOM)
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
                  const findSlLink = () => Array.from(document.querySelectorAll('a')).find(a => a.href && a.href.includes('/processing-overview'));
                  let slLink = findSlLink();
                  if (!slLink) {
                      let txMenu = document.querySelector('a[href="#collapse-Transaction"]');
                      if (!txMenu) {
                          const span = Array.from(document.querySelectorAll('span')).find(s => s.textContent && s.textContent.trim() === 'Transaction');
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
                      console.error("Không tìm thấy link Processing Overview!");
                      setPaused(true);
                      return;
                  }
              } catch (e) { console.error(e); setPaused(true); return; }
          }
      }

      if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
          await checkAppStates();

          const performSearchAndScrape = async (label) => {
              if (setStatus) setStatus(`[SL Phiếu - ${label}] Đang gửi tìm kiếm...`);
              clickSubmit(true);

              const statusEl = document.getElementById('scraper-status');
              if (statusEl) {
                  statusEl.textContent = `${label}: Chờ kết quả hoặc Yubikey... Bấm Tiếp tục khi bảng hiển thị`;
                  statusEl.style.color = '#ef4444';
              }
              setPaused(true);
              await checkAppStates();

              // Người dùng đã manual xác nhận bằng nút "Tiếp tục" -> đọc ngay kết quả bảng
              if (statusEl) {
                  statusEl.textContent = `Đang đọc KQ ${label}...`;
                  statusEl.style.color = '#10b981';
              }
              await sleep(400);

              const table = filterValidTables()[0] || document.querySelector('#content-table table') || document.querySelector('table');
              if (!table) { console.error(`Không tìm thấy bảng KQ cho ${label}!`); setPaused(true); await checkAppStates(); return []; }
              const rows = readTableData(table);
              if (statusEl) { statusEl.textContent = `Đã đọc ${rows.length} dòng ${label}.`; statusEl.style.color = '#10b981'; }
              return rows;
          };

          // LẦN 1: Tong Mua
          await fillProcessingForm({
              menuValue: 'deposited_time',
              brandId: taskState.brand,
              dateRange: taskState.dateRange,
              provider: 'clear',
              isGeneral: true,
              label: 'LẦN 1 (Tong Mua)'
          });
          const storage1 = await performSearchAndScrape("LẦN 1 (Tong Mua)");

          // LẦN 2: Internal Mua
          await fillProcessingForm({
              menuValue: 'deposited_time',
              brandId: taskState.brand,
              dateRange: taskState.dateRange,
              provider: 'Internal',
              isGeneral: true,
              label: 'LẦN 2 (Internal Mua)'
          });
          const storage2 = await performSearchAndScrape("LẦN 2 (Internal Mua)");

          // LẦN 3: Tong Ban
          await fillProcessingForm({
              menuValue: 'withdrawn_time',
              brandId: taskState.brand,
              dateRange: taskState.dateRange,
              provider: 'clear',
              isGeneral: true,
              label: 'LẦN 3 (Tong Ban)'
          });
          const storage3 = await performSearchAndScrape("LẦN 3 (Tong Ban)");

          // LẦN 4: Internal Ban
          await fillProcessingForm({
              menuValue: 'withdrawn_time',
              brandId: taskState.brand,
              dateRange: taskState.dateRange,
              provider: 'Internal',
              isGeneral: true,
              label: 'LẦN 4 (Internal Ban)'
          });
          const storage4 = await performSearchAndScrape("LẦN 4 (Internal Ban)");

          const finalData = [];
          storage1.forEach(row => finalData.push(["Tong Mua", ...row]));
          storage2.forEach(row => finalData.push(["Internal Mua", ...row]));
          storage3.forEach(row => finalData.push(["Tong Ban", ...row]));
          storage4.forEach(row => finalData.push(["Internal Ban", ...row]));

          state.dataBuffer['WH_SLPhieu_Time'] = finalData;
          await sendDataToBackEnd(state.dataBuffer);
          await finalizeModuleAndContinue();
      }
  }

  const RANGE_FOOTER_SELECTOR = '#content-table > div.row.mb-3 > div:nth-child(1) > div > table > tfoot > tr';

  async function runModule_RangePhieu_MB(taskState) {
      if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
          await checkAppStates();
          
          const performRangeScrape = async (menuValue, label) => {
              // 1. Chờ DOM form render và điền đầy đủ form
              await fillProcessingForm({
                  menuValue,
                  brandId: taskState.brand,
                  dateRange: taskState.dateRange,
                  label: `Range Phiếu - ${label}`
              });

              // 2. Submit form
              if (setStatus) setStatus(`[Range Phiếu - ${label}] Đang gửi tìm kiếm...`);
              clickSubmit(true);

              // 3. Tạm dừng chờ người dùng kiểm tra bảng / Yubikey (người dùng manual xác nhận)
              const statusEl = document.getElementById('scraper-status');
              if (statusEl) {
                  statusEl.textContent = `Range Phiếu (${label}): Chờ kết quả... Bấm Tiếp tục khi bảng hiển thị`;
                  statusEl.style.color = '#ef4444';
              }
              setPaused(true);
              await checkAppStates();

              // 4. Người dùng đã manual xác nhận bằng nút "Tiếp tục" -> đọc ngay dữ liệu bảng
              if (statusEl) {
                  statusEl.textContent = `Đang đọc KQ ${label}...`;
                  statusEl.style.color = '#10b981';
              }
              await sleep(400);

              const findRangeTable = () => Array.from(document.querySelectorAll('table')).find(t =>
                  (t.tHead && t.tHead.textContent.includes('Tổng tiền')) || t.textContent.includes('Tổng tiền')
              ) || filterValidTables()[0];

              const table = findRangeTable();
              const footer = readRowCells(RANGE_FOOTER_SELECTOR, table && table.querySelector('tfoot tr'));
              const rows = table ? readTableData(table) : [];
              return { rows, footer };
          };

          const r1 = await performRangeScrape('deposited_time', 'Nạp');
          const r2 = await performRangeScrape('withdrawn_time', 'Rút');
          const s1 = r1.rows, s2 = r2.rows;

          const finalData = [];
          const maxRows = Math.max(s1.length, s2.length);
          const reportDate = taskState.dateRange ? taskState.dateRange.split(' - ')[0].trim() : "";
          const formattedReportDate = formatDateToFormula(reportDate);

          // Quy chuẩn cột:
          // - deposited_time (Bảng Nạp): đúng 6 cột
          // - withdrawn_time (Bảng Rút): đúng 7 cột
          // - Chưa bao gồm cột ngày
          const fit6 = (arr) => { const r = (arr || []).slice(0, 6); while (r.length < 6) r.push(""); return r; };
          const fit7 = (arr) => { const r = (arr || []).slice(0, 7); while (r.length < 7) r.push(""); return r; };

          for (let i = 0; i < maxRows; i++) {
              finalData.push([formattedReportDate, ...fit6(s1[i]), "", ...fit7(s2[i])]);
          }
          // Hàng tổng (tfoot) nối cuối, cùng bố cục: [ngày, 6 cột Nạp, "", 7 cột Rút]. Bỏ qua nếu không có dữ liệu.
          if (maxRows > 0 && (r1.footer.length || r2.footer.length)) {
              finalData.push([formattedReportDate, ...fit6(r1.footer), "", ...fit7(r2.footer)]);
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
          await waitForElement('input#report-time-hour, #btnSubmit, input[name="date_range"], input.date-range, input.date-single', 15000).catch(() => {});
          await sleep(400);

          // Chọn radio theo giờ; CRM có thể render lại form -> chờ ô ngày đơn xuất hiện
          const hourRadio = document.querySelector('input#report-time-hour[value="hour"]');
          if (hourRadio && !hourRadio.checked) {
              hourRadio.click();
              hourRadio.dispatchEvent(new Event('change', { bubbles: true }));
              await sleep(800);
          }

          if (brandSelectCode(taskState.brand)) await selectBrandSelect2(brandSelectCode(taskState.brand));

          // Module 07 chỉ nhận 1 ngày -> điền vào ô ngày đơn, không phải ô khoảng ngày
          await autoFillSingleDate(taskState.dateRange); await sleep(500);

          if (setStatus) setStatus('[MB Khung Giờ] Đang gửi tìm kiếm...');
          clickSubmit(true);
          const statusEl = document.getElementById('scraper-status');
          if (statusEl) { statusEl.textContent = 'MB Khung Giờ: Chờ kết quả... Bấm Tiếp tục khi bảng hiển thị'; statusEl.style.color = '#ef4444'; }
          setPaused(true);
          await checkAppStates();

          await sleep(400);
          const table = filterValidTables()[0];
        
          if (table) {
              const data = readTableData(table).map(row => {
                  let padded = [...row]; while (padded.length < 20) padded.push("");
                  const reportDate = taskState.dateRange ? taskState.dateRange.split(' - ')[0].trim() : "";
                  const formattedDate = formatDateToFormula(reportDate);
                  return [...padded.slice(0, 20), formattedDate];
              });
              state.dataBuffer['WH_MB_TheoKhungGio'] = data;
              await sendDataToBackEnd(state.dataBuffer);
              await finalizeModuleAndContinue();
          } else { setPaused(true); }
      }
  }
 
 
  Z.registerModule('Module_Detail_MB', runModule_Detail_MB, { firstUrl: detailMbFirstUrl });
  Z.registerModule('Module_SL_Phieu', runModule_SL_Phieu);
  Z.registerModule('Module_RangePhieu_MB', runModule_RangePhieu_MB);
  Z.registerModule('Module_MB_TheoKhungGio', runModule_MB_TheoKhungGio);
})(ZIPAUTO);