/** Google Sheets v4: hỗ trợ nhiều file Sheet, APPEND / OVERWRITE, USER_ENTERED / RAW, tự làm mới token khi 401. */
(function (root) {
  const CFG = root.ZIPAUTO_CONFIG;

  function getToken(interactive) {
    return new Promise((resolve, reject) => {
      chrome.identity.getAuthToken({ interactive: !!interactive }, (token) => {
        if (chrome.runtime.lastError) reject(new Error('LỖI OAUTH GOOGLE: ' + chrome.runtime.lastError.message));
        else if (!token) reject(new Error('Token Google Sheets rỗng. Vui lòng đăng nhập Google.'));
        else resolve(token);
      });
    });
  }

  const dropToken = (token) => new Promise((r) => chrome.identity.removeCachedAuthToken({ token }, r));

  async function resolveSpreadsheetId(brandId, explicitId) {
    if (explicitId) return explicitId;
    await CFG.ready();
    const byBrand = CFG.SHEETS.find((s) => s.brandId === brandId);
    if (byBrand && byBrand.spreadsheetId) return byBrand.spreadsheetId;
    const { SPREADSHEET_MAP } = await chrome.storage.local.get('SPREADSHEET_MAP');
    const id = (SPREADSHEET_MAP && SPREADSHEET_MAP[brandId]) || (CFG.BRANDS[brandId] && CFG.BRANDS[brandId].defaultSheetId);
    if (!id) throw new Error(`Không tìm thấy Spreadsheet ID cho Brand ${brandId}`);
    return id;
  }

  async function writeRows(spreadsheetId, sheetName, rows, token, opts) {
    const mode = (opts && opts.writeMode) || 'APPEND';
    const inputOpt = (opts && opts.valueInputOption) || 'USER_ENTERED';
    const encSheet = encodeURIComponent(sheetName);

    if (mode === 'OVERWRITE') {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encSheet}!A:ZZ:clear`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}'
      });
      const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encSheet}!A1?valueInputOption=${inputOpt}`;
      return fetch(putUrl, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: rows })
      });
    }

    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encSheet}!A1:append?valueInputOption=${inputOpt}`;
    return fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows })
    });
  }

  async function uploadToSheets({ brandId, moduleId, dateRange, data, outputOverride, preformatted }) {
    await CFG.ready();
    const target = outputOverride || (moduleId ? CFG.resolveOutputTarget(moduleId, brandId) : null);
    const spreadsheetId = await resolveSpreadsheetId(brandId, target && target.spreadsheetId);
    const T = root.ZIPAUTO_TRANSFORMER;
    const D = root.ZIPAUTO_DATES;
    const parsedRange = D && dateRange ? D.parseDateRange(D.ensureStrictDateRange(dateRange)) : null;

    let token = await getToken(true);
    let total = 0;

    for (const [rawSheetName, raw] of Object.entries(data || {})) {
      if (!Array.isArray(raw) || !raw.length) continue;

      const sheetName = (target && target.sheetName && Object.keys(data).length === 1) ? target.sheetName : rawSheetName;
      const rows = T && !preformatted
        ? T.formatSheetPayload(sheetName, raw, { moduleId, dateFrom: parsedRange ? parsedRange.from : '' })
        : raw;
      if (!rows.length) continue;

      let res = await writeRows(spreadsheetId, sheetName, rows, token, target);
      if (res.status === 401) {
        await dropToken(token);
        token = await getToken(true);
        res = await writeRows(spreadsheetId, sheetName, rows, token, target);
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err.error && err.error.message) || `Lỗi HTTP ${res.status} khi đẩy sheet ${sheetName}`);
      }
      total += rows.length;
    }
    return { count: total };
  }

  root.ZIPAUTO_SHEETS = { getToken, uploadToSheets };
})(self);