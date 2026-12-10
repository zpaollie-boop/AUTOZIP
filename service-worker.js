/** ZIPAUTO CRM Scraper Pro - Service Worker (MV3). Chỉ định tuyến message; logic ở session.js / sheets.js. */
function loadWorkerScripts(...dependencyGroups) {
  for (const group of dependencyGroups) {
    let loaded = false;
    const errors = [];
    for (const path of group) {
      try {
        importScripts(path);
        loaded = true;
        break;
      } catch (err) {
        errors.push(`${path} -> ${err && err.name}: ${err && err.message}`);
      }
    }
    if (!loaded) {
      console.error('[ZIPAUTO Worker] Không thể nạp script:\n' + errors.join('\n'));
      throw new Error(`Không thể nạp dependency: ${group[0]}`);
    }
  }
}

loadWorkerScripts(
  ['/shared/config.js', '../shared/config.js', 'shared/config.js', '/config.js', 'config.js'],
  ['/shared/date-utils.js', '../shared/date-utils.js', 'shared/date-utils.js', '/date-utils.js', 'date-utils.js'],
  ['/shared/transformer.js', '../shared/transformer.js', 'shared/transformer.js', '/transformer.js', 'transformer.js'],
  ['/background/sheets.js', 'sheets.js', '../background/sheets.js', '/sheets.js'],
  ['/background/session.js', 'session.js', '../background/session.js', '/session.js']
);

const S = self.ZIPAUTO_SESSION;

chrome.runtime.onInstalled.addListener(async () => {
  const { SPREADSHEET_MAP } = await chrome.storage.local.get('SPREADSHEET_MAP');
  if (!SPREADSHEET_MAP) {
    const map = {};
    for (const b of Object.values(self.ZIPAUTO_CONFIG.BRANDS)) map[b.id] = b.defaultSheetId;
    await chrome.storage.local.set({ SPREADSHEET_MAP: map });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => { S.onTabRemoved(tabId); });

const HANDLERS = {
  VERIFY_SCRAPER_TAB: (req, sender) => S.verifyTab(sender.tab ? sender.tab.id : null),
  START_MULTI_SCRAPING: (req) => S.start(req.payload),
  PAUSE_SCRAPING: async () => { await S.pause(); return { success: true }; },
  RESUME_SCRAPING: async () => { await S.resume(); return { success: true }; },
  STOP_SCRAPING: async () => { await S.stop(); return { success: true }; },
  UPLOAD_TO_SHEETS: async (req) => ({ success: true, ...(await self.ZIPAUTO_SHEETS.uploadToSheets(req.payload)) }),
  CLOSE_CURRENT_TAB: async (req, sender) => { await S.closeSenderTab(sender.tab); return { success: true }; }
};

chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
  const handler = HANDLERS[req && req.action];
  if (!handler) return false;
  Promise.resolve()
    .then(() => handler(req, sender))
    .then(sendResponse)
    .catch((err) => sendResponse({ success: false, error: err.message }));
  return true; // phản hồi bất đồng bộ
});
