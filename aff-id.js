/**
 * Module 14 Aff ID (/da-indicator).
 * URL đã mang đủ bộ lọc + date_range (dựng ở shared/config.js) nên không cần điền form:
 * mở trang -> tạm dừng chờ người dùng xác nhận -> đọc bảng, BỎ DÒNG ĐẦU TIÊN,
 * thêm ngày đã chọn (=DATE) vào cột A của mỗi dòng -> đẩy sheet WH_Aff_ID.
 */
(function (Z) {
  const { state, sleep, checkAppStates, setPaused, setStatus, waitForElement, sendDataToBackEnd,
    finalizeModuleAndContinue, filterValidTables, hasRealData, ensureStrictDateRange, parseDateRange, formatDateToFormula, ensureOnPath } = Z;

  const SHEET = 'WH_Aff_ID';
  const PATH = '/da-indicator';

  /** Các dòng tbody của bảng kết quả đầu tiên, đã bỏ dòng đầu tiên, chỉ giữ dòng có dữ liệu thật. */
  function readAffRows() {
    const table = filterValidTables()[0];
    if (!table) return [];
    return Array.from(table.querySelectorAll('tbody tr'))
      .slice(1) // bỏ dòng đầu tiên
      .map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.innerText.trim().replace(/\s+/g, ' ')))
      .filter((row) => row.length > 0 && hasRealData(row));
  }

  async function runModule_Aff_ID(taskState) {
    if ((taskState.step || 'FILL_FORM_AND_SCRAPE') !== 'FILL_FORM_AND_SCRAPE') return;
    await checkAppStates();

    await ensureOnPath(PATH, 'Aff ID');

    setStatus('[Aff ID] Đã mở trang. Xác nhận dữ liệu đã tải xong rồi bấm "Tiếp tục"...', 'status-paused');
    setPaused(true);
    await checkAppStates();

    setStatus('[Aff ID] Đang đọc bảng...');
    await waitForElement('table tbody tr', 8000).catch(() => {});
    await sleep(500);

    // Cột A của mọi dòng = ngày người dùng chọn, định dạng =DATE(yyyy, m, d) (lấy ngày bắt đầu của khoảng).
    const parsed = parseDateRange(ensureStrictDateRange(taskState.dateRange));
    const dateCell = parsed ? formatDateToFormula(parsed.from) : '';
    const rows = readAffRows().map((row) => [dateCell, ...row]);
    if (rows.length) {
      setStatus(`[Aff ID] Đã đọc ${rows.length} dòng! Đang đẩy Google Sheets...`);
      state.dataBuffer[SHEET] = rows;
      await sendDataToBackEnd(state.dataBuffer);
    } else {
      delete state.dataBuffer[SHEET];
      setStatus('[Aff ID] Bảng không có dữ liệu. Bỏ qua, chuyển module tiếp theo...');
      await sleep(1500);
    }
    await finalizeModuleAndContinue();
  }

  Z.registerModule('Module_Aff_ID', runModule_Aff_ID);
})(ZIPAUTO);
