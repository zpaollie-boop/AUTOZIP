/** Điều phối: đọc SCRAPER_STATE, kiểm tra tab, gọi đúng module handler. */
(function (Z) {
  const { state } = Z;
  let executing = false;

  async function processTaskState(task) {
    if (!task || !task.isRunning || task.isStopped || executing) return;
    executing = true;
    try {
      if (!(await Z.checkIsScraperTab())) return; // tab không phải tab đã được phân công

      const handler = Z.modules[task.module];
      if (!handler) { console.error(`[ZIPAUTO] Không có handler cho module: ${task.module}`); return; }
      task.step = task.step || ZIPAUTO_CONFIG.MODULES[task.module].step;
      Object.assign(state, {
        isRunning: true, isPaused: !!task.isPaused, isStopped: false,
        brandId: task.brand,
        moduleQueue: task.moduleQueue || [task.module],
        currentModuleIndex: task.currentModuleIndex || 0,
        dateRange: task.dateRange,
        dataBuffer: task.dataBuffer || {},
        customConfig: task.customConfig || state.customConfig
      });
      Z.injectControlUI();
      Z.updateUI();
      Z.startOTPMonitor();
      Z.setStatus(task.currentLog || `Đang chạy ${task.module}...`);
      console.log(`[ZIPAUTO] ${task.module} @ ${task.step}`);
      await handler(task);
    } catch (e) {
      if (e.message !== Z.STOPPED) {
        console.error('[ZIPAUTO] Lỗi luồng cào:', e);
        Z.setStatus(`Lỗi: ${e.message}. Kiểm tra trang rồi bấm Tiếp tục.`, 'status-paused');
        Z.setPaused(true);
      }
    } finally {
      executing = false;
    }
  }

  Z.processTaskState = processTaskState; // các module lặp bước trong cùng trang tự gọi lại

  function init() {
    if (!chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(['SCRAPER_STATE'], ({ SCRAPER_STATE: s }) => {
      if (s && s.isRunning && !s.isStopped) setTimeout(() => processTaskState(s), 1200);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.SCRAPER_STATE) return;
      const next = changes.SCRAPER_STATE.newValue;
      if (state.isRunning) Z.applyRemoteControl(next);                       // pause/resume/stop từ popup
      else if (next && next.isRunning && !next.isStopped) setTimeout(() => processTaskState(next), 800); // run mới
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(ZIPAUTO);
