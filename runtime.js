/**
 * Runtime của content script: trạng thái chạy, pause/stop, lưu task state, gửi dữ liệu lên background.
 * Hỗ trợ dò tìm phần tử theo chuỗi CSS Selector 3 tầng với visibleOnly, nth, waitUntil (present/visible/clickable).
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
  const adminBrandCode = (brandId) => (ZIPAUTO_CONFIG.BRANDS[brandId] && ZIPAUTO_CONFIG.BRANDS[brandId].adminBranchCode) || brandSelectCode(brandId);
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

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    return el.getClientRects().length > 0;
  }

  function isElementClickable(el) {
    if (!isElementVisible(el)) return false;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    const style = getComputedStyle(el);
    return style.pointerEvents !== 'none';
  }

  /** Điều kiện nhận diện ô mục tiêu: name, option mặc định, placeholder (ô nào có khai báo thì phải khớp). */
  function matchesDom(el, m) {
    const eq = (a, b) => String(a || '').trim().toLowerCase() === String(b).trim().toLowerCase();
    const name = el.getAttribute('name');
    if (m.name && !eq(name, m.name) && !eq(name, `${m.name}[]`)) return false;
    const ph = el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || (el.querySelector('span.placeholder') || {}).textContent;
    if (m.placeholder && !eq(ph, m.placeholder)) return false;
    return !m.option || Array.from(el.options || []).some((o) => eq(o.value, m.option) || eq(o.textContent, m.option));
  }

  function querySelectorAllFirst(selectorOrList, opts = {}) {
    const root = opts.root || document;
    const list = Array.isArray(selectorOrList) ? selectorOrList : [selectorOrList];
    const visibleOnly = !!opts.visibleOnly || opts.waitUntil === 'visible' || opts.waitUntil === 'clickable';
    const clickableOnly = opts.waitUntil === 'clickable';

    const m = opts.match;
    const filtering = !!(m && (m.name || m.option || m.placeholder));
    // Có điều kiện nhận diện: nếu các selector đều trượt thì quét mọi ô form, không bao giờ lấy ô không khớp.
    for (const sel of filtering ? [...list, 'select, input, textarea'] : list) {
      if (!sel || typeof sel !== 'string') continue;
      try {
        let nodes = Array.from(root.querySelectorAll(sel.trim()));
        if (clickableOnly) nodes = nodes.filter(isElementClickable);
        else if (visibleOnly) nodes = nodes.filter(isElementVisible);
        if (filtering) nodes = nodes.filter((n) => matchesDom(n, m));
        if (nodes.length) return nodes;
      } catch (_) {}
    }
    return [];
  }

  function querySelectorFirst(selectorOrList, opts = {}) {
    const nodes = querySelectorAllFirst(selectorOrList, opts);
    if (!nodes.length) return null;
    const nth = Number(opts.nth) || 0;
    return nodes[nth] || nodes[0] || null;
  }

  async function waitForElement(selectorOrList, timeout = 10000, opts = {}) {
    await checkAppStates();
    const list = Array.isArray(selectorOrList)
      ? selectorOrList.filter((s) => typeof s === 'string' && s.trim())
      : (selectorOrList ? [selectorOrList] : []);
    if (!list.length) return null;

    return new Promise((resolve, reject) => {
      const check = () => querySelectorFirst(list, opts);
      const found = check();
      if (found) return resolve(found);

      let done = false;
      const finish = (el, err) => {
        if (done) return;
        done = true;
        observer.disconnect();
        clearInterval(poller);
        clearTimeout(timer);
        if (err) reject(err);
        else resolve(el);
      };

      const observer = new MutationObserver(() => {
        const el = check();
        if (el) finish(el);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
      const poller = setInterval(() => {
        if (state.isStopped) return finish(null, new Error(STOPPED));
        const el = check();
        if (el) finish(el);
      }, 250);
      const timer = setTimeout(() => finish(null, new Error(`Timeout_${list[0]}`)), timeout);
    });
  }

  async function waitForElementGone(selectorOrList, timeout = 10000, opts = {}) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      await checkAppStates();
      if (!querySelectorFirst(selectorOrList, opts)) return true;
      await sleep(250);
    }
    return false;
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

  function checkSecurityPrompts() {
    if (!state.isRunning || state.isStopped) return;
    if (Z.ensureUIAlive) Z.ensureUIAlive();

    const fidoSels = ZIPAUTO_CONFIG.resolveSelectors('session_fido2_popup', state.brandId);
    const popup = querySelectorFirst(fidoSels.length ? fidoSels : ['#fido2-exchange-popup'], { visibleOnly: true });
    if (popup) {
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
    const otpSels = ZIPAUTO_CONFIG.resolveSelectors('otp_input', state.brandId);
    const otp = querySelectorFirst(otpSels.length ? otpSels : ['input[placeholder*="OTP"]', 'input[name="yubico"]', '.otp-modal-container'], { visibleOnly: true });
    if (otp) {
      setPaused(true);
      if (typeof otp.focus === 'function') otp.focus();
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
      data: dataObj,
      preformatted: !!(extraOpts && extraOpts.preformatted)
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
    state, STOPPED, sleep, brandSelectCode, adminBrandCode, ticketPrefix, plusTicketPrefix,
    haltRun, checkAppStates, setPaused, applyRemoteControl,
    saveTaskState, isElementVisible, isElementClickable,
    querySelectorFirst, querySelectorAllFirst, waitForElement, waitForElementGone,
    checkIsScraperTab, startOTPMonitor, stopOTPMonitor, sendDataToBackEnd
  });
  globalThis.waitForElement = waitForElement;
})(ZIPAUTO);