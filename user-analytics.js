/**
 * Module 16 User Analytics (/user-register).
 * URL mang sẵn date_range (shared/config.js) -> chờ người dùng xác nhận -> đọc tbody + dòng tfoot tr.data-total-unique của
 * #user-deposit-aff-id-table -> thêm cột A = =DATE(yyyy, m, d) -> sheet WH_User_Analytics.
 */
(function (Z) {
  const { state, sleep, checkAppStates, setPaused, setStatus, waitForElement, sendDataToBackEnd, finalizeModuleAndContinue,
    filterValidTables, hasRealData, readRowCells, ensureStrictDateRange, parseDateRange, formatDateToFormula, ensureOnPath } = Z;

  const SHEET = 'WH_User_Analytics';
  const PATH = '/user-register';
  const TABLE = '#user-deposit-aff-id-table';
  const FOOTER_ROW = `${TABLE} > tfoot > tr.data-total-unique`;

  /** { rows: các dòng tbody có dữ liệu thật, footer: dòng tổng (hoặc []) } */
  function readAnalyticsTable() {
    const table = document.querySelector(TABLE) || filterValidTables()[0];
    if (!table) return { rows: [], footer: [] };
    const rows = Array.from(table.querySelectorAll('tbody tr'))
      .map((tr) => readRowCells(tr))
      .filter((cells) => cells.length > 0 && hasRealData(cells));
    return { rows, footer: readRowCells(FOOTER_ROW) };
  }

  async function runModule_User_Analytics(taskState) {
    if ((taskState.step || 'FILL_FORM_AND_SCRAPE') !== 'FILL_FORM_AND_SCRAPE') return;
    await checkAppStates();
    await ensureOnPath(PATH, 'User Analytics');

    setStatus('[User Analytics] Đã mở trang. Xác nhận dữ liệu đã tải xong rồi bấm "Tiếp tục"...', 'status-paused');
    setPaused(true);
    await checkAppStates();

    setStatus('[User Analytics] Đang đọc bảng...');
    await waitForElement(`${TABLE} tbody tr, table tbody tr`, 8000).catch(() => {});
    await sleep(500);

    const { rows, footer } = readAnalyticsTable();
    if (rows.length) {
      const parsed = parseDateRange(ensureStrictDateRange(taskState.dateRange));
      const dateCell = parsed ? formatDateToFormula(parsed.from) : '';
      const data = rows.map((r) => [dateCell, ...r]);
      if (footer.length) data.push([dateCell, ...footer]); // dòng tổng nối cuối
      setStatus(`[User Analytics] Đã đọc ${rows.length} dòng${footer.length ? ' + dòng tổng' : ''}! Đang đẩy Google Sheets...`);
      state.dataBuffer[SHEET] = data;
      await sendDataToBackEnd(state.dataBuffer);
    } else {
      delete state.dataBuffer[SHEET];
      setStatus('[User Analytics] Bảng không có dữ liệu. Bỏ qua, chuyển module tiếp theo...');
      await sleep(1500);
    }
    await finalizeModuleAndContinue();
  }

  Z.registerModule('Module_User_Analytics', runModule_User_Analytics);
})(ZIPAUTO);
