/** HUD nổi gọn nhẹ (hỗ trợ kéo thả + thu gọn), overlay chờ thao tác người dùng, và hành động Stop. */
(function (Z) {
  const { state } = Z;
  const overlays = new Set();

  function setStatus(text, kind) {
    if (state.isPaused && state.autoPausedBy === 'session' && !/Phiên bảo mật|xác thực lại phiên/.test(text)) return;
    state.lastStatus = text;
    const el = document.getElementById('scraper-status');
    if (el) { el.textContent = text; el.className = kind || 'status-running'; }
  }

  function makeDraggable(el, handle) {
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const r = el.getBoundingClientRect();
      el.style.right = 'auto'; el.style.bottom = 'auto';
      el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      el.style.left = Math.max(8, Math.min(window.innerWidth - 100, ox + (e.clientX - sx))) + 'px';
      el.style.top = Math.max(8, Math.min(window.innerHeight - 60, oy + (e.clientY - sy))) + 'px';
    });
    window.addEventListener('mouseup', () => { dragging = false; });
  }

  function injectControlUI() {
    if (document.getElementById('scraper-control-ui')) return;
    const ui = document.createElement('div');
    ui.id = 'scraper-control-ui';
    ui.innerHTML = `
      <div class="hud-header" id="scraper-drag-handle" title="Kéo để di chuyển">
        <div class="hud-brand">
          <span class="hud-dot" id="scraper-dot"></span>
          <span class="hud-badge">ZIPAUTO v3</span>
          <span class="hud-step" id="scraper-step-badge">1/1</span>
        </div>
        <button class="hud-min-btn" id="scraper-btn-min" title="Thu gọn / Mở rộng">—</button>
      </div>
      <div class="hud-body" id="scraper-hud-body">
        <div id="scraper-status" class="status-running">Đang khởi động luồng...</div>
        <div class="hud-actions">
          <button class="hud-btn hud-btn-primary" id="scraper-btn-pause">⏸ Tạm dừng</button>
          <button class="hud-btn hud-btn-success" id="scraper-btn-resume" style="display:none">▶ Tiếp tục</button>
          <button class="hud-btn hud-btn-retry" id="scraper-btn-resubmit" style="display:none" title="Mở khóa và bấm Submit lại khi CRM bị đơ">🔄 Thử lại</button>
          <button class="hud-btn" id="scraper-btn-stop">⏹ Gửi & Dừng</button>
          <button class="hud-btn hud-btn-danger" id="scraper-btn-stop-clear">✕ Hủy bỏ</button>
        </div>
      </div>`;
    (document.documentElement || document.body).appendChild(ui);

    makeDraggable(ui, ui.querySelector('#scraper-drag-handle'));

    ui.querySelector('#scraper-btn-min').addEventListener('click', () => {
      const collapsed = ui.classList.toggle('hud-collapsed');
      ui.querySelector('#scraper-btn-min').textContent = collapsed ? '+' : '—';
    });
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

  function ensureUIAlive() {
    if (!state.isRunning || state.isStopped) return;
    const host = document.documentElement || document.body;
    if (!document.getElementById('scraper-control-ui')) {
      injectControlUI();
      updateUI();
      if (state.lastStatus) setStatus(state.lastStatus, state.isPaused ? 'status-paused' : 'status-running');
    }
    for (const o of overlays) {
      if (o.el && !o.el.isConnected && host) host.appendChild(o.el);
    }
  }

  function updateUI() {
    let ui = document.getElementById('scraper-control-ui');
    if (state.isStopped) {
      if (ui) ui.style.display = 'none';
      removeOverlays(null);
      return;
    }
    if (!ui && state.isRunning) {
      injectControlUI();
      ui = document.getElementById('scraper-control-ui');
    }
    if (!ui) return;
    ui.style.display = state.isRunning ? 'block' : 'none';
    const statusEl = document.getElementById('scraper-status');
    const dotEl = document.getElementById('scraper-dot');
    const stepBadge = document.getElementById('scraper-step-badge');
    const pauseBtn = document.getElementById('scraper-btn-pause');
    const resumeBtn = document.getElementById('scraper-btn-resume');
    const resubmitBtn = document.getElementById('scraper-btn-resubmit');

    if (stepBadge) stepBadge.textContent = `${state.currentModuleIndex + 1}/${state.moduleQueue.length || 1}`;
    if (dotEl) dotEl.className = 'hud-dot ' + (state.isPaused ? 'is-paused' : 'is-running');

    if (state.isPaused) {
      if (statusEl.className !== 'status-paused') {
        statusEl.textContent = 'ĐANG DỪNG — Đợi thao tác của bạn!';
        statusEl.className = 'status-paused';
      }
    } else if (statusEl.className === 'status-paused') {
      const curMod = state.moduleQueue[state.currentModuleIndex];
      const modName = (ZIPAUTO_CONFIG.MODULES[curMod] && ZIPAUTO_CONFIG.MODULES[curMod].name) || curMod;
      statusEl.textContent = `[${state.currentModuleIndex + 1}/${state.moduleQueue.length}] ĐANG CHẠY: ${modName}...`;
      statusEl.className = 'status-running';
    }
    pauseBtn.style.display = state.isPaused ? 'none' : 'block';
    resumeBtn.style.display = state.isPaused ? 'block' : 'none';
    if (resubmitBtn) resubmitBtn.style.display = state.isPaused ? 'block' : 'none';
  }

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

  function appendRich(parent, text) {
    String(text || '').split('**').forEach((part, i) => {
      if (i % 2) { const b = document.createElement('b'); b.textContent = part; parent.appendChild(b); }
      else parent.appendChild(document.createTextNode(part));
    });
  }

  function removeOverlays(value) {
    for (const o of Array.from(overlays)) {
      if (o.cleanup) o.cleanup();
      else { o.el.remove(); overlays.delete(o); }
      o.resolve(value);
    }
  }

  function showOverlay(opts) {
    removeOverlays(null);
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = `zipauto-overlay zipauto-${opts.variant || 'dock'} tone-${opts.tone || 'red'}`;
      el.style.pointerEvents = 'auto';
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
      const btnHandlers = new Map();
      const cleanup = () => {
        window.removeEventListener('pointerdown', winCapture, true);
        el.remove();
        overlays.delete(entry);
      };
      entry.cleanup = cleanup;

      (opts.buttons || [{ label: '▶ Tiếp tục', value: true }]).forEach((b) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `zo-btn tone-${b.tone || opts.tone || 'red'}`;
        btn.style.pointerEvents = 'auto';
        btn.textContent = b.label;
        let fired = false;
        const trigger = (e) => {
          if (e) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
          if (b.onClick) b.onClick(btn, { textarea: ta, overlayEl: el });
          if (b.keepOpen) return;
          if (fired) return;
          fired = true;
          cleanup();
          resolve(b.value);
          if (!state.isStopped && state.isPaused) Z.setPaused(false);
        };
        btnHandlers.set(btn, trigger);
        btn.addEventListener('click', trigger, true);
        row.appendChild(btn);
      });

      const winCapture = (e) => {
        const hit = e.target && e.target.closest ? e.target.closest('.zo-btn') : null;
        if (hit && btnHandlers.has(hit)) {
          btnHandlers.get(hit)(e);
        }
      };
      window.addEventListener('pointerdown', winCapture, true);

      el.appendChild(row);
      (document.documentElement || document.body).appendChild(el);
      overlays.add(entry);
    });
  }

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

  function showCopyOverlay(text, count, isResume) {
    return waitForUser({
      variant: 'center', tone: 'amber',
      heading: `📋 DANH SÁCH MÃ VÉ CẦN COPY CPBACKEND (${count} hàng)${isResume ? ' — tiếp tục' : ''}`,
      lines: ['Bấm **Copy** (hộp thoại sẽ tự ẩn để bạn dán & tìm kiếm), sau đó bấm **▶ Tiếp tục** trên thanh HUD bên dưới:'],
      textarea: text,
      buttons: [
        {
          label: '📋 Copy & Ẩn hộp thoại',
          tone: 'blue',
          keepOpen: true,
          onClick: (btn, ctx) => {
            copyText(text, ctx.textarea);
            btn.textContent = '✓ Đã Copy!';
            setStatus(`✓ Đã copy ${count} mã vé! Dán vào CPBackend, bấm Search xong rồi bấm "▶ Tiếp tục" ở đây.`, 'status-paused');
            if (ctx.overlayEl) ctx.overlayEl.style.display = 'none';
          }
        },
        { label: '▶ Tiếp tục', tone: 'green', value: true }
      ]
    });
  }

  Object.assign(Z, {
    setStatus, injectControlUI, updateUI, stopAndFallback, stopAndClear,
    showOverlay, waitForUser, showCopyOverlay, removeOverlays, YUBI_LINE,
    ensureUIAlive,
    hasOverlay: () => overlays.size > 0
  });
})(ZIPAUTO);