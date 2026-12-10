/** Chuyển module tiếp theo trong hàng đợi (điều hướng ngay trong tab) và kết thúc run. */
(function (Z) {
  const { state } = Z;

  async function finalizeModuleAndContinue() {
    if (state.isStopped) return;
    const { SCRAPER_STATE: cur } = await chrome.storage.local.get('SCRAPER_STATE');
    if (!cur || !cur.isRunning || cur.isStopped) { Z.haltRun(); return; }

    const next = state.currentModuleIndex + 1;
    if (next < state.moduleQueue.length) {
      const nextModule = state.moduleQueue[next];
      const def = ZIPAUTO_CONFIG.MODULES[nextModule];
      const handler = Z.modules[nextModule];
      const url = (handler && handler.firstUrl && handler.firstUrl(state.brandId, state.customConfig || {}))
        || ZIPAUTO_CONFIG.moduleUrl(nextModule, state.brandId, { dateRange: state.dateRange });
      if (!def || !url) {
        alert(`Lỗi: Không tìm thấy URL của module ${nextModule}`);
        state.isRunning = false;
        return;
      }
      state.currentModuleIndex = next;
      const taskState = {
        isRunning: true, isPaused: false, isStopped: false,
        brand: state.brandId, moduleQueue: state.moduleQueue,
        currentModuleIndex: next, module: nextModule, step: def.step,
        dateRange: state.dateRange, customConfig: state.customConfig,
        dataBuffer: {}, targetTabId: cur.targetTabId,
        progressPercent: Math.round((next / state.moduleQueue.length) * 100),
        currentLog: `Chuyển sang module [${next + 1}/${state.moduleQueue.length}] ${def.name}...`
      };
      await chrome.storage.local.set({ SCRAPER_STATE: taskState });
      window.location.href = url;
      return;
    }

    alert('🎉 Đã cào và đẩy dữ liệu hoàn tất toàn bộ các module!');
    state.isRunning = false;
    await chrome.storage.local.remove(['SCRAPER_STATE']);
    const ui = document.getElementById('scraper-control-ui');
    if (ui) ui.remove();
    chrome.runtime.sendMessage({ action: 'CLOSE_CURRENT_TAB' });
  }

  /** Đăng ký handler cho 1 module: register('Module_X', runFn, { firstUrl }) */
  function registerModule(name, run, extras) {
    Z.modules[name] = Object.assign(run, extras || {});
  }

  Object.assign(Z, { finalizeModuleAndContinue, registerModule });
})(ZIPAUTO);
