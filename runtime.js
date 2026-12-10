/**
 * Runtime của content script: trạng thái chạy, pause/stop, lưu task state, gửi dữ liệu lên background.
 * Nguyên tắc: MỌI thay đổi SCRAPER_STATE từ content đi qua saveTaskState() để popup/background luôn đồng bộ.
 */
(function (Z) {
  const { BRANDS } = ZIPAUTO_CONFIG;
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
    lastStatus: ''
  };

  // Khi đang chờ xác thực phiên hết hạn, mọi bước chờ của module dừng tại chỗ (không thao tác tiếp lên trang bị khoá).
  const sleep = async (ms) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    if (state.isPaused && state.autoPausedBy === 'session') await checkAppStates();
  };

  // ---------- Brand helpers ----------
  /** Mã brand trong ô Select2/multiselect; null nếu brand mặc định (122) không cần chọn. */
  const brandSelectCode = (brandId) => (BRANDS[brandId] && BRANDS[brandId].selectCode) || null;
  const ticketPrefix = (brandId) => (BRANDS[brandId] ? BRANDS[brandId].ticketPrefix + '_' : '');
  const plusTicketPrefix = (brandId) => (BRANDS[brandId] ? BRANDS[brandId].plusTicketPrefix + '_' : '');

  // ---------- Pause / stop ----------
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
    if (!paused && state.pauseResolve) {
      state.pauseResolve();
      state.pauseResolve = null;
      state.pauseReject = null;
    }
    if (!(opts && opts.remote)) persistControlFlags();
  }

  /** Ghi isPaused/currentLog lên storage để popup phản ánh đúng trạng thái HUD. */
  async function persistControlFlags() {
    try {
      const { SCRAPER_STATE: cur } = await chrome.storage.local.get('SCRAPER_STATE');
      if (!cur || !cur.isRunning || cur.isStopped) return;
      if (cur.isPaused === state.isPaused && cur.currentLog === state.lastStatus) return;
      await chrome.storage.local.set({ SCRAPER_STATE: { ...cur, isPaused: state.isPaused, currentLog: state.lastStatus || cur.currentLog } });
    } catch (_) { /* extension context invalidated */ }
  }

  /** Nhận lệnh pause/resume/stop từ popup/background qua storage. */
  function applyRemoteControl(next) {
    if (!state.isRunning || state.isStopped) return;
    if (!next || !next.isRunning || next.isStopped) { haltRun(); return; }
    if (!!next.isPaused !== state.isPaused) setPaused(!!next.isPaused, { remote: true });
  }

  // ---------- Task state ----------
  function progressOf(taskState) {
    const total = (taskState.moduleQueue || []).length || 1;
    return Math.round(((taskState.currentModuleIndex || 0) / total) * 100);
  }

  /**
   * Lưu taskState. Trả false (và dừng run) nếu popup/background đã Stop, để không "hồi sinh" run đã dừng.
   */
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

  // ---------- Chờ phần tử ----------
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

  // ---------- Cô lập tab ----------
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

  // ---------- Yubikey/OTP monitor ----------
  function stopOTPMonitor() {
    if (state.otpMonitorId) { clearInterval(state.otpMonitorId); state.otpMonitorId = null; }
  }

  // Popup "Phiên bảo mật hết hạn" của CRM: cần người dùng xác thực thủ công (FIDO2/Passkey).
  const SESSION_POPUP = '#fido2-exchange-popup';
  const isShown = (el) => !!el && el.isConnected && (el.getClientRects().length > 0 || getComputedStyle(el).display !== 'none');

  function checkSecurityPrompts() {
    if (!state.isRunning || state.isStopped) return;

    const popup = document.querySelector(SESSION_POPUP);
    if (isShown(popup)) {
      if (!state.isPaused) {
        console.warn('[ZIPAUTO] Phiên bảo mật hết hạn — tạm dừng chờ xác thực thủ công.');
        state.autoPausedBy = 'session';
        Z.setStatus('⚠️ Phiên bảo mật hết hạn. Hãy bấm "Xác thực ngay" và xác thực thủ công — tool sẽ tự tiếp tục.', 'status-paused');
        setPaused(true);
      }
      return;
    }
    // Popup đã đóng (xác thực xong) -> tự tiếp tục, trừ khi module đang chờ người dùng ở hộp thoại khác.
    if (state.autoPausedBy === 'session') {
      state.autoPausedBy = null;
      if (state.isPaused && !(Z.hasOverlay && Z.hasOverlay())) {
        Z.setStatus('Đã xác thực lại phiên. Tiếp tục cào...');
        setTimeout(() => { if (!state.isStopped) setPaused(false); }, 800); // chờ trang ổn định
      }
      return;
    }

    if (state.isPaused) return;
    const otp = document.querySelector('input[placeholder*="OTP"], input[name="yubico"], .otp-modal-container');
    if (otp) {
      console.warn('[ZIPAUTO] Phát hiện form Yubikey/OTP — tạm dừng luồng cào.');
      setPaused(true);
      otp.focus();
    }
  }

  function startOTPMonitor() {
    stopOTPMonitor();
    state.otpMonitorId = setInterval(checkSecurityPrompts, 1000);
  }

  // ---------- Gửi dữ liệu lên Google Sheets (qua background) ----------
  async function sendDataToBackEnd(dataObj) {
    if (!dataObj) return;
    const hasRows = Object.values(dataObj).some((rows) => Array.isArray(rows) && rows.length > 0);
    if (!hasRows) { console.log('[ZIPAUTO] Bỏ qua gửi: dữ liệu rỗng.'); return; }

    const response = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ action: 'UPLOAD_TO_SHEETS', payload: { brandId: state.brandId, data: dataObj } }, (res) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(res);
      });
    });

    if (!response || !response.success) {
      const err = (response && response.error) || 'Unknown Sheet Error';
      if (/auth|sign-in|token|CHUA_LOGIN_MAIL/i.test(err)) {
        alert('⚠️ Chưa đăng nhập Google. Hãy bấm "Đăng nhập Google Sheets" trong popup rồi chạy lại.');
      }
      throw new Error(err);
    }

    // Đã gửi xong -> bỏ khỏi buffer để Stop & Fallback không gửi trùng.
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
