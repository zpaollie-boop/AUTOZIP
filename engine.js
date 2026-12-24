/** Điều phối: nạp ZIPAUTO_CONFIG, hợp nhất Brand Override, kiểm tra tab, gọi handler built-in hoặc custom-flow engine. */
(function (Z) {
  const { state } = Z;
  let executing = false;

  async function processTaskState(task) {
    if (!task || !task.isRunning || task.isStopped || executing) return;
    executing = true;
    try {
      await ZIPAUTO_CONFIG.ready();
      if (!(await Z.checkIsScraperTab())) return;

      const modDef = ZIPAUTO_CONFIG.resolveModuleConfig(task.module, task.brand);
      // Module có script riêng tự đọc Custom Steps (giữ logic CPBackend), không chạy qua custom-flow engine.
      const selfHandled = ['Module_PhieuBanLoi'].includes(task.module) && !!Z.modules[task.module];
      const useCustomSteps = !selfHandled && modDef && Array.isArray(modDef.steps) && modDef.steps.length > 0 && (!modDef.builtin || modDef.useCustomSteps);
      const handler = useCustomSteps ? null : Z.modules[task.module];

      if (!handler && !(modDef && Z.runCustomFlow)) {
        console.error(`[ZIPAUTO] Không có handler cho module: ${task.module}`);
        return;
      }

      task.step = task.step || (modDef && modDef.step) || 'FILL_FORM_AND_SCRAPE';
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
      Z.setStatus(task.currentLog || `Đang chạy ${(modDef && modDef.name) || task.module}...`);

      if (handler) {
        await handler(task);
      } else {
        await Z.runCustomFlow(task, modDef);
      }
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

  Z.processTaskState = processTaskState;

  function init() {
    if (!chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(['SCRAPER_STATE'], ({ SCRAPER_STATE: s }) => {
      if (s && s.isRunning && !s.isStopped) setTimeout(() => processTaskState(s), 1100);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.SCRAPER_STATE) return;
      const next = changes.SCRAPER_STATE.newValue;
      if (state.isRunning) Z.applyRemoteControl(next);
      else if (next && next.isRunning && !next.isStopped) setTimeout(() => processTaskState(next), 700);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(ZIPAUTO);