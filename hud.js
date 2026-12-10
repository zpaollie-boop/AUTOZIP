/** HUD nổi, overlay chờ thao tác người dùng, và các hành động Stop. Style nằm trong content.css. */
(function (Z) {
  const { state } = Z;
  const overlays = new Set(); // { el, resolve }

  // ---------- Status ----------
  function setStatus(text, kind) {
    if (state.isPaused && state.autoPausedBy === 'session' && !/Phiên bảo mật|xác thực lại phiên/.test(text)) return; // giữ thông báo xác thực
    state.lastStatus = text;
    const el = document.getElementById('scraper-status');
    if (el) { el.textContent = text; el.className = kind || 'status-running'; }
  }

  // ---------- HUD ----------
  function injectControlUI() {
    if (document.getElementById('scraper-control-ui')) return;
    const ui = document.createElement('div');
    ui.id = 'scraper-control-ui';
    ui.innerHTML = `
      <div class="hud-header"><span class="hud-badge">ZIPAUTO</span></div>
      <div id="scraper-status" class="status-running">Đang khởi động luồng...</div>
      <div class="hud-actions">
        <button class="hud-btn" id="scraper-btn-pause">⏸ Tạm dừng</button>
        <button class="hud-btn" id="scraper-btn-resume" style="display:none">▶ Tiếp tục</button>
        <button class="hud-btn hud-btn-retry" id="scraper-btn-resubmit" style="display:none" title="Mở khóa và bấm Submit lại khi CRM bị đơ">🔄 Thử lại Submit</button>
        <button class="hud-btn" id="scraper-btn-stop">⏹ Stop & Gửi data</button>
        <button class="hud-btn hud-btn-danger" id="scraper-btn-stop-clear">✕ Stop & Xóa</button>
      </div>`;
    document.body.appendChild(ui);
    ui.querySelector('#scraper-btn-pause').addEventListener('click', () => Z.setPaused(true));
    ui.querySelector('#scraper-btn-resume').addEventListener('click', () => Z.setPaused(false));
    ui.querySelector('#scraper-btn-resubmit').addEventListener('click', () => {
      if (Z.unlockCRMSubmit) Z.unlockCRMSubmit();
      Z.clickSubmit(true);
      setStatus('Đã mở khóa và gửi lại Submit. Chờ bảng tải xong rồi bấm Tiếp tục...', 'status-paused');
    });
    ui.querySelector('#scraper-btn-stop').addEventListener('click', stopAndFallback);
    ui.querySelector('#scraper-btn-stop-clear').addEventListener('click', stopAndClear);
  }

  function updateUI() {
    const ui = document.getElementById('scraper-control-ui');
    if (state.isStopped) {
      if (ui) ui.style.display = 'none';
      removeOverlays(null);
      return;
    }
    if (!ui) return;
    ui.style.display = state.isRunning ? 'block' : 'none';
    const statusEl = document.getElementById('scraper-status');
    const pauseBtn = document.getElementById('scraper-btn-pause');
    const resumeBtn = document.getElementById('scraper-btn-resume');
    const resubmitBtn = document.getElementById('scraper-btn-resubmit');
    if (state.isPaused) {
      // Giữ nguyên thông điệp "đang chờ bạn làm gì" mà module đã đặt; chỉ thay khi chưa có.
      if (statusEl.className !== 'status-paused') { statusEl.textContent = 'ĐANG DỪNG - Đợi thao tác của bạn!'; statusEl.className = 'status-paused'; }
    } else if (statusEl.className === 'status-paused') {
      statusEl.textContent = `[${state.currentModuleIndex + 1}/${state.moduleQueue.length}] ĐANG CHẠY: ${state.moduleQueue[state.currentModuleIndex]}...`;
      statusEl.className = 'status-running';
    }
    pauseBtn.style.display = state.isPaused ? 'none' : 'block';
    resumeBtn.style.display = state.isPaused ? 'block' : 'none';
    if (resubmitBtn) resubmitBtn.style.display = state.isPaused ? 'block' : 'none';
  }

  // ---------- Stop ----------
  async function stopAndFallback() {
    Z.haltRun();
    try { await Z.sendDataToBackEnd(state.dataBuffer); } catch (e) { console.error(e); }
    await chrome.storage.local.remove(['SCRAPER_STATE']);
    alert('Đã dừng. Dữ liệu đã cào (nếu có) đã được gửi lên Sheets.');
  }

  async function stopAndClear() {
    Z.haltRun();
    state.dataBuffer = {};
    await chrome.storage.local.remove(['SCRAPER_STATE']);
    alert('Đã dừng và xóa dữ liệu tạm.');
  }

  // ---------- Overlay ----------
  function appendRich(parent, text) {
    // "**đậm**" -> <b>, mọi thứ khác là textContent (không dùng innerHTML => không XSS).
    text.split('**').forEach((part, i) => {
      if (i % 2) { const b = document.createElement('b'); b.textContent = part; parent.appendChild(b); }
      else parent.appendChild(document.createTextNode(part));
    });
  }

  function removeOverlays(value) {
    for (const o of Array.from(overlays)) { o.el.remove(); overlays.delete(o); o.resolve(value); }
  }

  /**
   * Hiện hộp thoại và chờ người dùng bấm nút.
   * opts: { variant:'dock'|'center', tone:'red'|'blue'|'amber'|'green', title, heading, lines[], textarea,
   *         buttons:[{label, value, tone, keepOpen, onClick(btn, ctx)}] }
   * Trả về value của nút đã bấm (null nếu run bị dừng).
   */
  function showOverlay(opts) {
    removeOverlays(null);
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = `zipauto-overlay zipauto-${opts.variant || 'dock'} tone-${opts.tone || 'red'}`;
      const add = (cls, text) => { const d = document.createElement('div'); d.className = cls; appendRich(d, text); el.appendChild(d); return d; };
      if (opts.title) add('zo-title', opts.title);
      if (opts.heading) add('zo-heading', opts.heading);
      (opts.lines || []).forEach((l) => add('zo-line', l));
      let ta = null;
      if (opts.textarea !== undefined) {
        ta = document.createElement('textarea');
        ta.className = 'zo-textarea'; ta.readOnly = true; ta.value = opts.textarea;
        el.appendChild(ta);
      }
      const row = document.createElement('div'); row.className = 'zo-buttons';
      const entry = { el, resolve };
      (opts.buttons || [{ label: '▶ Tiếp tục', value: true }]).forEach((b) => {
        const btn = document.createElement('button');
        btn.className = `zo-btn tone-${b.tone || opts.tone || 'red'}`;
        btn.textContent = b.label;
        btn.addEventListener('click', () => {
          if (b.onClick) b.onClick(btn, { textarea: ta });
          if (b.keepOpen) return;
          el.remove(); overlays.delete(entry); resolve(b.value);
        });
        row.appendChild(btn);
      });
      el.appendChild(row);
      document.body.appendChild(el);
      overlays.add(entry);
    });
  }

  /** Tạm dừng HUD, hiện overlay "bấm Yubikey rồi Tiếp tục", mở khoá khi bấm. Trả value nút bấm. */
  async function waitForUser(opts) {
    Z.setPaused(true);
    const value = await showOverlay(opts);
    if (!state.isStopped) Z.setPaused(false);
    if (state.isStopped) throw new Error(Z.STOPPED);
    return value;
  }

  const YUBI_LINE = '🔑 Bấm **Yubikey** → kết quả load xong → nhấn Tiếp tục';

  async function copyText(text, ta) {
    try { await navigator.clipboard.writeText(text); }
    catch (_) { if (ta) { ta.select(); document.execCommand('copy'); } }
  }

  /** Overlay danh sách mã vé cần dán vào CPBackend. */
  function showCopyOverlay(text, count, isResume) {
    return waitForUser({
      variant: 'center', tone: 'amber',
      heading: `📋 DANH SÁCH MÃ VÉ CẦN COPY CPBACKEND (${count} hàng)${isResume ? ' — tiếp tục' : ''}`,
      lines: ['Bấm **Copy**, dán vào ô tìm kiếm CP Backend rồi bấm **Tiếp tục**:'],
      textarea: text,
      buttons: [
        { label: 'Copy', tone: 'blue', keepOpen: true, onClick: (btn, ctx) => { copyText(text, ctx.textarea); btn.textContent = '✓ Đã Copy!'; } },
        { label: '▶ Tiếp tục', tone: 'green', value: true }
      ]
    });
  }

  Object.assign(Z, { setStatus, injectControlUI, updateUI, stopAndFallback, stopAndClear,
    showOverlay, waitForUser, showCopyOverlay, removeOverlays, YUBI_LINE,
    hasOverlay: () => overlays.size > 0 });
})(ZIPAUTO);
