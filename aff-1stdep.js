/**
 * Module 15 Aff 1stDep (/aff-id).
 * URL mang sẵn created_date/deposit_date (shared/config.js) -> chọn Aff Id = "Tất cả" -> Submit -> chờ người dùng xác nhận
 * -> đọc bảng, làm sạch cột 5 (bỏ dấu phân cách, thành số) và cộng tổng -> 1 dòng [=DATE(...), tổng] -> sheet WH_Aff_1stDep.
 */
(function (Z) {
  const { state, sleep, checkAppStates, setPaused, setStatus, waitForElement, sendDataToBackEnd, finalizeModuleAndContinue,
    filterValidTables, hasRealData, ensureStrictDateRange, parseDateRange, formatDateToFormula, ensureOnPath,
    selectOptionByText, cleanAndParseNumber } = Z;

  const SHEET = 'WH_Aff_1stDep';
  const PATH = '/aff-id';
  const MODE_SELECT = '#form-filter-affId > div:nth-child(1) > div:nth-child(6) > select, select[name="aff_id_mode"]';
  const SUM_COL = 5; // td:nth-child(5)

  /** Tổng cột 5 của mọi dòng dữ liệu ("1,194,895" -> 1194895). Trả { sum, count }. */
  function sumColumn5() {
    const table = filterValidTables()[0];
    if (!table) return { sum: 0, count: 0 };
    let sum = 0, count = 0;
    table.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = Array.from(tr.querySelectorAll('td'));
      if (cells.length < SUM_COL || !hasRealData(cells.map((c) => c.innerText.trim()))) return; // bỏ dòng "no data"
      sum += cleanAndParseNumber(cells[SUM_COL - 1].innerText.trim());
      count++;
    });
    return { sum: Math.round(sum * 100) / 100, count };
  }

  async function runModule_Aff_1stDep(taskState) {
    if ((taskState.step || 'FILL_FORM_AND_SCRAPE') !== 'FILL_FORM_AND_SCRAPE') return;
    await checkAppStates();
    await ensureOnPath(PATH, 'Aff 1stDep');

    setStatus('[Aff 1stDep] Chọn Aff Id = "Tất cả"...');
    const select = await waitForElement(MODE_SELECT, 15000);
    let chosen = false;
    const optStart = Date.now();
    while (Date.now() - optStart < 10000) {
      await checkAppStates();
      if (selectOptionByText(select, 'Tất cả')) { chosen = true; break; }
      await sleep(350);
    }
    if (!chosen) throw new Error('Không tìm thấy lựa chọn "Tất cả" ở ô Aff Id sau khi chờ DOM.');
    await sleep(500);

    setStatus('[Aff 1stDep] Đang bấm tìm kiếm...');
    const submit = await waitForElement('#btnSubmit, button[type="submit"]', 10000);
    submit.click();

    setStatus('[Aff 1stDep] Đã submit. Xác nhận bảng đã tải xong rồi bấm "Tiếp tục"...', 'status-paused');
    setPaused(true);
    await checkAppStates();

    setStatus('[Aff 1stDep] Đang đọc bảng...');
    await sleep(500);
    const { sum, count } = sumColumn5();

    if (count > 0) {
      const parsed = parseDateRange(ensureStrictDateRange(taskState.dateRange));
      const dateCell = parsed ? formatDateToFormula(parsed.from) : '';
      setStatus(`[Aff 1stDep] ${count} dòng, tổng cột 5 = ${sum.toLocaleString('en-US')}. Đang đẩy Google Sheets...`);
      state.dataBuffer[SHEET] = [[dateCell, sum]]; // cột A: ngày, cột B: tổng
      await sendDataToBackEnd(state.dataBuffer);
    } else {
      delete state.dataBuffer[SHEET];
      setStatus('[Aff 1stDep] Bảng không có dữ liệu. Bỏ qua, chuyển module tiếp theo...');
      await sleep(1500);
    }
    await finalizeModuleAndContinue();
  }

  Z.registerModule('Module_Aff_1stDep', runModule_Aff_1stDep);
})(ZIPAUTO);
