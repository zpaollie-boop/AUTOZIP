/**
 * Runtime của content script: trạng thái chạy, pause/stop, lưu task state, gửi dữ liệu lên background.
 */
(function (Z) {
  const STOPPED = 'STOPPED_BY_USER';

  const state = {
    isRunning: false,
    isPaused: false,
    isStopped: false,
    brandId: null,
    moduleQueue: [],
    currentModuleIndex: 0,
    dateRange: null,
    customConfig: null,
    dataBuffer: {},
    pauseResolve: null,
    pauseReject: null,
    otpMonitorId: null,
    autoPausedBy: null,
    lastStatus: '',
    lastResumeNonce: 0
  };

  const sleep = async (ms) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    if (state.isPaused && state.autoPausedBy === 'session') await checkAppStates();
  };

  const brandSelectCode = (brandId) => (ZIPAUTO_CONFIG.BRANDS[brandId] && ZIPAUTO_CONFIG.BRANDS[brandId].selectCode) || null;
  const ticketPrefix = (brandId) => (ZIPAUTO_CONFIG.BRANDS[brandId] ? ZIPAUTO_CONFIG.BRANDS[brandId].ticketPrefix + '_' : '');
  const plusTicketPrefix = (brandId) => (ZIPAUTO_CONFIG.BRANDS[brandId] ? ZIPAUTO_CONFIG.BRANDS[brandId].plusTicketPrefix + '_' : '');

  function haltRun() {
    state.isStopped = true;
    state.isRunning = false;
    stopOTPMonitor();
    if (state.pauseReject) state.pauseReject(new Error(STOPPED));
    state.pauseResolve = null;
    state.pauseReject = null;
    if (Z.updateUI) Z.updateUI();
  }

  async function checkAppStates() {
    if (state.isStopped) throw new Error(STOPPED);
    if (state.isPaused) {
      await new Promise((resolve, reject) => { state.pauseResolve = resolve; state.pauseReject = reject; });
      if (state.isStopped) throw new Error(STOPPED);
    }
  }

  function setPaused(paused, opts) {
    state.isPaused = !!paused;
    if (Z.updateUI) Z.updateUI();
    if (!paused) {
      if (state.pauseResolve) {
        state.pauseResolve();
        state.pauseResolve = null;
        state.pauseReject = null;
      }
      if (Z.hasOverlay && Z.hasOverlay() && Z.removeOverlays) {
        Z.removeOverlays(true);
      }
    }
    if (!(opts && opts.remote)) persistControlFlags();
  }

  async function persistControlFlags() {
    try {
      const { SCRAPER_STATE: cur } = await chrome.storage.local.get('SCRAPER_STATE');
      if (!cur || !cur.isRunning || cur.isStopped) return;
      if (cur.isPaused === state.isPaused && cur.currentLog === state.lastStatus) return;
      await chrome.storage.local.set({ SCRAPER_STATE: { ...cur, isPaused: state.isPaused, currentLog: state.lastStatus || cur.currentLog } });
    } catch (_) {}
  }

  function applyRemoteControl(next) {
    if (!state.isRunning || state.isStopped) return;
    if (!next || !next.isRunning || next.isStopped) { haltRun(); return; }
    const forcedResume = !next.isPaused && next.resumeNonce && next.resumeNonce !== state.lastResumeNonce;
    if (forcedResume) {
      state.lastResumeNonce = next.resumeNonce;
      setPaused(false, { remote: true });
      return;
    }
    if (!!next.isPaused !== state.isPaused) setPaused(!!next.isPaused, { remote: true });
  }

  function progressOf(taskState) {
    const total = (taskState.moduleQueue || []).length || 1;
    return Math.round(((taskState.currentModuleIndex || 0) / total) * 100);
  }

  async function saveTaskState(taskState) {
    const { SCRAPER_STATE: cur } = await chrome.storage.local.get('SCRAPER_STATE');
    if (!cur || !cur.isRunning || cur.isStopped) { haltRun(); return false; }
    Object.assign(taskState, {
      isRunning: true,
      isStopped: false,
      isPaused: state.isPaused,
      targetTabId: cur.targetTabId,
      progressPercent: progressOf(taskState),
      currentLog: state.lastStatus || taskState.currentLog
    });
    await chrome.storage.local.set({ SCRAPER_STATE: taskState });
    return true;
  }

  async function waitForElement(selector, timeout = 10000) {
    await checkAppStates();
    return new Promise((resolve, reject) => {
      const found = document.querySelector(selector);
      if (found) return resolve(found);
      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) { observer.disconnect(); clearTimeout(timer); resolve(el); }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
      const timer = setTimeout(() => { observer.disconnect(); reject(new Error(`Timeout_${selector}`)); }, timeout);
    });
  }

  function checkIsScraperTab() {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(true), 1500);
      try {
        chrome.runtime.sendMessage({ action: 'VERIFY_SCRAPER_TAB' }, (res) => {
          clearTimeout(timer);
          if (chrome.runtime.lastError || !res || typeof res.isScraperTab !== 'boolean') return resolve(true);
          resolve(res.isScraperTab);
        });
      } catch (_) { clearTimeout(timer); resolve(true); }
    });
  }

  function stopOTPMonitor() {
    if (state.otpMonitorId) { clearInterval(state.otpMonitorId); state.otpMonitorId = null; }
  }

  const SESSION_POPUP = '#fido2-exchange-popup';
  const isShown = (el) => !!el && el.isConnected && (el.getClientRects().length > 0 || getComputedStyle(el).display !== 'none');

  function checkSecurityPrompts() {
    if (!state.isRunning || state.isStopped) return;
    if (Z.ensureUIAlive) Z.ensureUIAlive();

    const popup = document.querySelector(SESSION_POPUP);
    if (isShown(popup)) {
      if (!state.isPaused) {
        state.autoPausedBy = 'session';
        Z.setStatus('⚠️ Phiên bảo mật hết hạn. Hãy xác thực thủ công — tool sẽ tự tiếp tục.', 'status-paused');
        setPaused(true);
      }
      return;
    }
    if (state.autoPausedBy === 'session') {
      state.autoPausedBy = null;
      if (state.isPaused && !(Z.hasOverlay && Z.hasOverlay())) {
        Z.setStatus('Đã xác thực lại phiên. Tiếp tục cào...');
        setTimeout(() => { if (!state.isStopped) setPaused(false); }, 800);
      }
      return;
    }

    if (state.isPaused) return;
    const otp = document.querySelector('input[placeholder*="OTP"], input[name="yubico"], .otp-modal-container');
    if (otp) {
      setPaused(true);
      otp.focus();
    }
  }

  function startOTPMonitor() {
    stopOTPMonitor();
    state.otpMonitorId = setInterval(checkSecurityPrompts, 1000);
  }

  async function sendDataToBackEnd(dataObj, extraOpts) {
    if (!dataObj) return;
    const hasRows = Object.values(dataObj).some((rows) => Array.isArray(rows) && rows.length > 0);
    if (!hasRows) return;

    const currentMod = state.moduleQueue[state.currentModuleIndex] || null;
    const payload = {
      brandId: state.brandId,
      moduleId: (extraOpts && extraOpts.moduleId) || currentMod,
      dateRange: (extraOpts && extraOpts.dateRange) || state.dateRange,
      outputOverride: (extraOpts && extraOpts.outputOverride) || null,
      data: dataObj
    };

    const response = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ action: 'UPLOAD_TO_SHEETS', payload }, (res) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(res);
      });
    });

    if (!response || !response.success) {
      const err = (response && response.error) || 'Unknown Sheet Error';
      if (/auth|sign-in|token|CHUA_LOGIN_MAIL/i.test(err)) {
        alert('⚠️ Chưa đăng nhập Google. Hãy bấm "Đăng nhập Google" trong popup rồi chạy lại.');
      }
      throw new Error(err);
    }

    for (const key of Object.keys(dataObj)) if (state.dataBuffer) delete state.dataBuffer[key];
    return response;
  }

  Object.assign(Z, {
    state, STOPPED, sleep, brandSelectCode, ticketPrefix, plusTicketPrefix,
    haltRun, checkAppStates, setPaused, applyRemoteControl,
    saveTaskState, waitForElement, checkIsScraperTab,
    startOTPMonitor, stopOTPMonitor, sendDataToBackEnd
  });
  globalThis.waitForElement = waitForElement;
})(ZIPAUTO);