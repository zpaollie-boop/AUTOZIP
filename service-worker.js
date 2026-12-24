/** ZIPAUTO CRM Scraper Pro v3 - Service Worker (MV3). Định tuyến message + đăng ký dynamic content scripts cho custom domains. */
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
  ['/shared/config.js', '../shared/config.js', 'shared/config.js'],
  ['/shared/date-utils.js', '../shared/date-utils.js', 'shared/date-utils.js'],
  ['/shared/transformer.js', '../shared/transformer.js', 'shared/transformer.js'],
  ['/background/sheets.js', 'sheets.js'],
  ['/background/session.js', 'session.js']
);

const S = self.ZIPAUTO_SESSION;
const DYNAMIC_SCRIPT_ID = 'zipauto-custom-domains';

const CONTENT_JS_FILES = [
  'shared/config.js',
  'shared/date-utils.js',
  'shared/transformer.js',
  'content/core/namespace.js',
  'content/core/runtime.js',
  'content/core/hud.js',
  'content/core/dom.js',
  'content/core/navigation.js',
  'content/modules/custom-flow.js',
  'content/modules/report-modules.js',
  'content/modules/finance-modules.js',
  'content/modules/phieu-ban-loi.js',
  'content/modules/hu.js',
  'content/modules/lode-bm.js',
  'content/modules/lode-lsc.js',
  'content/modules/custom-data.js',
  'content/modules/aff-id.js',
  'content/modules/aff-1stdep.js',
  'content/modules/user-analytics.js',
  'content/core/engine.js'
];

async function syncCustomDomainScripts() {
  if (!chrome.scripting || !chrome.scripting.registerContentScripts) return { registered: 0 };
  await self.ZIPAUTO_CONFIG.ready();
  const patterns = self.ZIPAUTO_CONFIG.getAllCustomMatchPatterns();
  const granted = [];
  for (const origin of patterns) {
    try {
      const ok = await chrome.permissions.contains({ origins: [origin] });
      if (ok) granted.push(origin);
    } catch (_) {}
  }
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [DYNAMIC_SCRIPT_ID] });
  } catch (_) {}

  if (granted.length) {
    await chrome.scripting.registerContentScripts([{
      id: DYNAMIC_SCRIPT_ID,
      matches: granted,
      js: CONTENT_JS_FILES,
      css: ['content/content.css'],
      runAt: 'document_idle'
    }]);
  }
  return { registered: granted.length, origins: granted };
}

chrome.runtime.onInstalled.addListener(async () => {
  await self.ZIPAUTO_CONFIG.ready();
  const { SPREADSHEET_MAP } = await chrome.storage.local.get('SPREADSHEET_MAP');
  if (!SPREADSHEET_MAP) {
    const map = {};
    for (const b of Object.values(self.ZIPAUTO_CONFIG.BRANDS)) map[b.id] = b.defaultSheetId;
    await chrome.storage.local.set({ SPREADSHEET_MAP: map });
  }
  await syncCustomDomainScripts();
});

chrome.runtime.onStartup.addListener(() => { syncCustomDomainScripts().catch(() => {}); });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[self.ZIPAUTO_CONFIG.STORAGE_KEY]) {
    syncCustomDomainScripts().catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((tabId) => { S.onTabRemoved(tabId); });

/** Chạy trong MAIN world của trang CRM để dùng được jQuery/Select2 của chính trang. */
function setBrandInPage(selectors, value) {
  const norm = (s) => String(s || '').trim().toLowerCase();
  for (const sel of selectors) {
    let done = false;
    let nodes = [];
    try { nodes = document.querySelectorAll(sel); } catch (_) {}
    for (const el of nodes) {
      if (el.tagName !== 'SELECT') continue;
      const opt = Array.from(el.options).find((o) => norm(o.value) === norm(value) || norm(o.textContent) === norm(value));
      if (!opt) continue;
      if (el.multiple) Array.from(el.options).forEach((o) => { o.selected = o === opt; });
      else el.value = opt.value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      if (window.jQuery) window.jQuery(el).trigger({ type: 'select2:select', params: { data: { id: opt.value, text: opt.text, element: opt } } });
      done = true;
    }
    if (done) return true;
  }
  return false;
}

const HANDLERS = {
  SET_ADMIN_BRAND: async (req, sender) => {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] },
      world: 'MAIN', func: setBrandInPage, args: [req.selectors, req.value]
    });
    return { success: true, ok: !!(r && r.result) };
  },
  VERIFY_SCRAPER_TAB: (req, sender) => S.verifyTab(sender.tab ? sender.tab.id : null),
  START_MULTI_SCRAPING: (req) => S.start(req.payload),
  PAUSE_SCRAPING: async () => { await S.pause(); return { success: true }; },
  RESUME_SCRAPING: async () => { await S.resume(); return { success: true }; },
  STOP_SCRAPING: async () => { await S.stop(); return { success: true }; },
  UPLOAD_TO_SHEETS: async (req) => ({ success: true, ...(await self.ZIPAUTO_SHEETS.uploadToSheets(req.payload)) }),
  SYNC_CUSTOM_DOMAINS: async () => ({ success: true, ...(await syncCustomDomainScripts()) }),
  CLOSE_CURRENT_TAB: async (req, sender) => { await S.closeSenderTab(sender.tab); return { success: true }; }
};

chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
  const handler = HANDLERS[req && req.action];
  if (!handler) return false;
  Promise.resolve()
    .then(() => self.ZIPAUTO_CONFIG.ready())
    .then(() => handler(req, sender))
    .then(sendResponse)
    .catch((err) => sendResponse({ success: false, error: err.message }));
  return true;
});
