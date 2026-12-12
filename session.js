/**
 * Quản lý phiên cào: mở tab, pause/resume/stop, theo dõi tab đích.
 */
(function (root) {
  const CFG = root.ZIPAUTO_CONFIG;
  const TAB_KEY = 'SCRAPER_TAB_ID';

  const getTabId = async () => (await chrome.storage.session.get(TAB_KEY))[TAB_KEY] ?? null;
  const setTabId = (id) => chrome.storage.session.set({ [TAB_KEY]: id });
  const clearTabId = () => chrome.storage.session.remove(TAB_KEY);

  async function getState() { return (await chrome.storage.local.get('SCRAPER_STATE')).SCRAPER_STATE || null; }

  async function isTabAlive(tabId) {
    if (tabId == null) return false;
    try { return !!(await chrome.tabs.get(tabId)); } catch (_) { return false; }
  }

  async function verifyTab(senderTabId) {
    const target = (await getTabId()) ?? (await getState())?.targetTabId ?? null;
    return { isScraperTab: target == null || senderTabId === target, senderTabId, targetTabId: target };
  }

  async function start({ brand, moduleQueue, dateRange, customConfig }) {
    await CFG.ready();
    const { MODULES, BRANDS, moduleUrl } = CFG;

    if (!BRANDS[brand]) throw new Error(`Brand không hợp lệ: ${brand}`);
    if (!Array.isArray(moduleQueue) || !moduleQueue.length) throw new Error('Không có module nào được chọn.');
    const unknown = moduleQueue.find((m) => !MODULES[m]);
    if (unknown) throw new Error(`Module không tồn tại: ${unknown}`);

    const locked = moduleQueue.find((m) => MODULES[m].disabled);
    if (locked) throw new Error(`Module đang bị khóa: ${MODULES[locked].name}`);

    const running = await getState();
    if (running && running.isRunning && !running.isStopped && await isTabAlive(await getTabId())) {
      throw new Error('Đang có một tiến trình cào chạy. Hãy Stop trước khi chạy mới.');
    }

    const first = moduleQueue[0];
    const url = moduleUrl(first, brand, { dateRange });
    if (!url) throw new Error(`Không dựng được URL cho ${MODULES[first].name}. Kiểm tra domain/path hoặc khoảng ngày đã chọn.`);

    const task = {
      isRunning: true, isPaused: false, isStopped: false,
      brand, moduleQueue, currentModuleIndex: 0, module: first,
      step: MODULES[first].step || 'FILL_FORM_AND_SCRAPE',
      dateRange, customConfig: customConfig || {}, dataBuffer: {},
      progressPercent: 5,
      currentLog: `Khởi chạy ${MODULES[first].name} trên Brand ${BRANDS[brand].label}...`
    };
    await chrome.storage.local.set({ SCRAPER_STATE: task });
    const tab = await chrome.tabs.create({ url, active: true });
    await setTabId(tab.id);
    await chrome.storage.local.set({ SCRAPER_STATE: { ...task, targetTabId: tab.id } });
    return { success: true, tabId: tab.id };
  }

  async function patchState(patch) {
    const s = await getState();
    if (s) await chrome.storage.local.set({ SCRAPER_STATE: { ...s, ...patch } });
  }

  const pause = () => patchState({ isPaused: true });
  const resume = () => patchState({ isPaused: false, resumeNonce: Date.now() });

  async function stop(message) {
    await clearTabId();
    await chrome.storage.local.set({
      SCRAPER_STATE: { isRunning: false, isPaused: false, isStopped: true, progressPercent: 0, currentLog: message || 'Đã dừng quy trình cào.' }
    });
  }

  async function onTabRemoved(tabId) {
    if ((await getTabId()) !== tabId) return;
    await stop('Tab cào dữ liệu đã bị đóng. Đã dừng quy trình.');
  }

  async function closeSenderTab(senderTab) {
    await clearTabId();
    if (senderTab && senderTab.id) {
      try { await chrome.tabs.remove(senderTab.id); } catch (_) {}
    }
  }

  root.ZIPAUTO_SESSION = { start, pause, resume, stop, verifyTab, onTabRemoved, closeSenderTab };
})(self);
