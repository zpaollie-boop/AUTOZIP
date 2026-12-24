/**
 * ZIPAUTO Studio v3.2 — 4 module báo cáo có cùng khung:
 * NRU (01), WL Day (02), MB Day (03), WL ByDay (10).
 * Đồng bộ 100% CSS Selector qua ZIPAUTO_CONFIG.resolveSelectors.
 */
(function (Z) {
  const {
    state, sleep, checkAppStates, setPaused, setStatus,
    waitForElement, querySelectorFirst, sendDataToBackEnd, finalizeModuleAndContinue
  } = Z;

  const getSels = (key, fallback = []) => {
    const resolved = ZIPAUTO_CONFIG.resolveSelectors(key, state.brandId);
    return resolved.length ? resolved : fallback;
  };

  function createReportModule({ label, sheet, prepare, wideSubmit }) {
    return async function run(taskState) {
      if ((taskState.step || 'FILL_FORM_AND_SCRAPE') !== 'FILL_FORM_AND_SCRAPE') return;
      await checkAppStates();
      setStatus(`[${label}] Đang chuẩn bị form báo cáo...`);

      if (prepare) await prepare(taskState);
      const readySels = getSels('date_range_input', ['input[name="date_range"]', 'input.date-range', 'input[name="date"]'])
        .concat(getSels('submit_btn', ['#btnSubmit', '.btn-primary']));
      await waitForElement(readySels, 15000).catch(() => {});
      await sleep(400);

      await Z.selectBrandIfNeeded(taskState.brand, label);
      await sleep(400);

      const range = Z.ensureStrictDateRange(taskState.dateRange);
      setStatus(`[${label}] Điền ngày ${range}...`);
      await Z.autoFillDate(range, true);
      await sleep(500);

      setStatus(`[${label}] Đang gửi yêu cầu tìm kiếm...`);
      Z.clickSubmit(wideSubmit);

      setStatus(`[${label}] Đã submit! Kiểm tra dữ liệu trên bảng rồi bấm "Tiếp tục"...`, 'status-paused');
      setPaused(true);
      await checkAppStates();

      setStatus(`[${label}] Đang trích xuất dữ liệu bảng kết quả...`);
      await sleep(300);

      const rows = Z.readResultTable().map((row) => {
        const r = [...row];
        r[0] = Z.formatDateToFormula(r[0]);
        return r;
      });

      if (rows.length) {
        setStatus(`[${label}] Đã cào ${rows.length} dòng! Đang đẩy Google Sheets...`);
        state.dataBuffer[sheet] = rows;
        await sendDataToBackEnd(state.dataBuffer);
      } else {
        delete state.dataBuffer[sheet];
        setStatus(`[${label}] Bảng rỗng. Bỏ qua, chuyển module tiếp theo...`);
        await sleep(1500);
      }
      await finalizeModuleAndContinue();
    };
  }

  const NRU_RADIO_FALLBACK = [
    'input#group-by-time[value="time"]', 'input#group-by-time',
    'input[name="group_by"][value="time"]', 'input[name="groupby"][value="time"]', 'input[value="time"]'
  ];

  Z.registerModule('Module_NRU', createReportModule({
    label: 'NRU', sheet: 'WH_NRU', wideSubmit: true,
    async prepare() {
      const sels = getSels('nru_group_by_time', NRU_RADIO_FALLBACK);
      let radio = querySelectorFirst(sels);
      if (radio) { await Z.clickRadio(radio, 500); return; }
      radio = await waitForElement(sels, 10000).catch(() => null);
      if (radio) await Z.clickRadio(radio, 500);
    }
  }));

  Z.registerModule('Module_WL_Day', createReportModule({ label: 'WL Day', sheet: 'WH_WL_Day' }));
  Z.registerModule('Module_MB_Day', createReportModule({ label: 'MB Day', sheet: 'WH_MB_Day' }));

  Z.registerModule('Module_WL_ByDay', createReportModule({
    label: 'WL ByDay', sheet: 'WH_WL_ByDay',
    async prepare() {
      const sels = getSels('wl_group_by_game_day', ['input[name="group_by"][value="game_by_day"]']);
      const radio = await waitForElement(sels, 10000).catch(() => querySelectorFirst(sels));
      if (radio) await Z.clickRadio(radio, 500);
    }
  }));
})(ZIPAUTO);
