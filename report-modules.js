/**
 * 4 module báo cáo có cùng khung: [chuẩn bị form] -> chọn brand -> điền ngày -> submit -> chờ user -> đọc bảng -> gửi Sheets.
 * NRU (01), WL Day (02), MB Day (03), WL ByDay (10). Chỉ khác phần `prepare`, tên sheet và bộ chọn nút submit.
 */
(function (Z) {
  const { state, sleep, checkAppStates, setPaused, setStatus, waitForElement, sendDataToBackEnd, finalizeModuleAndContinue } = Z;

  function createReportModule({ label, sheet, prepare, wideSubmit }) {
    return async function run(taskState) {
      if ((taskState.step || 'FILL_FORM_AND_SCRAPE') !== 'FILL_FORM_AND_SCRAPE') return;
      await checkAppStates();
      setStatus(`[${label}] Đang chuẩn bị form báo cáo...`);

      if (prepare) await prepare(taskState);
      await waitForElement('input[name="date_range"], input.date-range, input[name="date"], #btnSubmit, .btn-primary', 15000).catch(() => {});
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

  const NRU_RADIO = ['input#group-by-time[value="time"]', 'input#group-by-time', 'input[name="group_by"][value="time"]', 'input[name="groupby"][value="time"]', 'input[value="time"]'];

  Z.registerModule('Module_NRU', createReportModule({
    label: 'NRU', sheet: 'WH_NRU', wideSubmit: true,
    async prepare() {
      let radio = null;
      for (const sel of NRU_RADIO) { radio = document.querySelector(sel); if (radio) break; }
      if (radio) { await Z.clickRadio(radio, 500); return; }
      await waitForElement('input#group-by-time, input[value="time"], input[name="group_by"]', 10000).catch(() => {});
      await Z.clickRadio(document.querySelector('input#group-by-time, input[value="time"]'), 500);
    }
  }));

  Z.registerModule('Module_WL_Day', createReportModule({ label: 'WL Day', sheet: 'WH_WL_Day' }));
  Z.registerModule('Module_MB_Day', createReportModule({ label: 'MB Day', sheet: 'WH_MB_Day' }));

  Z.registerModule('Module_WL_ByDay', createReportModule({
    label: 'WL ByDay', sheet: 'WH_WL_ByDay',
    async prepare() {
      const sel = 'input[name="group_by"][value="game_by_day"]';
      await waitForElement(sel, 10000).catch(() => {});
      await Z.clickRadio(document.querySelector(sel), 500);
    }
  }));
})(ZIPAUTO);
