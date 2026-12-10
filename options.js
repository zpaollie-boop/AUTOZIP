/** Trang cấu hình: Spreadsheet ID theo brand. Mặc định lấy từ shared/config.js. */
document.addEventListener('DOMContentLoaded', async () => {
  const { BRANDS } = ZIPAUTO_CONFIG;
  const inputs = Object.fromEntries(Object.keys(BRANDS).map((id) => [id, document.getElementById(`sheet-${id}`)]));
  const msg = document.getElementById('save-msg');
  const say = (text, ok) => { msg.className = 'msg ' + (ok ? 'success' : 'error'); msg.textContent = text; };

  const { SPREADSHEET_MAP: saved = {} } = await chrome.storage.local.get('SPREADSHEET_MAP');
  for (const [id, input] of Object.entries(inputs)) input.value = saved[id] || BRANDS[id].defaultSheetId;

  document.getElementById('btn-save').addEventListener('click', async () => {
    const map = {};
    for (const [id, input] of Object.entries(inputs)) map[id] = input.value.trim() || BRANDS[id].defaultSheetId;
    await chrome.storage.local.set({ SPREADSHEET_MAP: map });
    say('Đã lưu cấu hình Spreadsheet IDs thành công!', true);
  });

  document.getElementById('btn-test').addEventListener('click', () => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) say('Lỗi Google OAuth: ' + chrome.runtime.lastError.message, false);
      else if (token) say('Đã xác thực Google Sheets OAuth2 thành công!', true);
    });
  });

  document.getElementById('btn-clear-pass').addEventListener('click', async () => {
    await chrome.storage.local.remove('CP_BACKEND_PASS');
    say('Đã xóa mật khẩu CPBackend đã lưu.', true);
  });
});
