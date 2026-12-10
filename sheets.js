/** Google Sheets v4: lấy OAuth token, đẩy dữ liệu (append), tự làm mới token khi 401. */
(function (root) {
  const { BRANDS } = root.ZIPAUTO_CONFIG;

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

  async function resolveSpreadsheetId(brandId) {
    const { SPREADSHEET_MAP } = await chrome.storage.local.get('SPREADSHEET_MAP');
    const id = (SPREADSHEET_MAP && SPREADSHEET_MAP[brandId]) || (BRANDS[brandId] && BRANDS[brandId].defaultSheetId);
    if (!id) throw new Error(`Không tìm thấy Spreadsheet ID cho Brand ${brandId}`);
    return id;
  }

  async function appendRows(spreadsheetId, sheetName, rows, token) {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1:append?valueInputOption=USER_ENTERED`;
    return fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows })
    });
  }

  /** data = { [sheetName]: rows[][] }. Trả { count }. */
  async function uploadToSheets({ brandId, data }) {
    const spreadsheetId = await resolveSpreadsheetId(brandId);
    const T = root.ZIPAUTO_TRANSFORMER;
    let token = await getToken(true);
    let total = 0;

    for (const [sheetName, raw] of Object.entries(data || {})) {
      if (!Array.isArray(raw) || !raw.length) continue;
      const rows = T ? T.formatSheetPayload(sheetName, raw) : raw;
      if (!rows.length) continue;

      let res = await appendRows(spreadsheetId, sheetName, rows, token);
      if (res.status === 401) { // token hết hạn -> xin lại và thử 1 lần
        await dropToken(token);
        token = await getToken(true);
        res = await appendRows(spreadsheetId, sheetName, rows, token);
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
