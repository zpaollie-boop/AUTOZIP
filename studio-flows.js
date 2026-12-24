/**
 * ZIPAUTO Studio v3.4 — Flows, URL & Steps.
 *  - Danh sách Flow kéo thả, ghi đè theo Brand, hoàn tác (Ctrl+Z), nhập / xuất JSON.
 *  - Mỗi bước: thêm (menu loại bước + mẫu nhanh) · sửa · xóa · nhân bản · lên / xuống · kéo thả · bật / tắt.
 *  - Form bước dựng tự động từ ZIPAUTO_STEP_SCHEMA; cảnh báo hợp lệ ngay trên từng bước.
 *  - Chọn / test / highlight selector trực tiếp trên tab CRM.
 */
(function (root) {
  'use strict';
  const SCHEMA = root.ZIPAUTO_STEP_SCHEMA;
  const UI = root.StudioUI;
  const VARS = ['{date_range}', '{date_from}', '{date_to}', '{brand}', '{brand_id}', '{input_item}'];

  root.StudioFlows = function (studio) {
    const { $, esc, toast } = studio;
    const C = () => studio.cfg;

    let selectedFlowId = null;
    let selectedFlowBrand = 'DEFAULT';
    let subtab = 'steps';
    let stepQ = '';
    let warnOnly = false;
    let lastQueryInput = null;
    const openSet = new Set();
    const uids = new WeakMap();
    let seq = 0;
    const uidOf = (o) => { if (!uids.has(o)) uids.set(o, 's' + (++seq)); return uids.get(o); };
    const testRes = new Map(); // uid -> { selector: kết quả }
    const undoStack = [];

    // ------------------------------------------------------------ Ngữ cảnh đang sửa
    function ctx() {
      const cfg = C();
      const base = selectedFlowId && cfg.modules[selectedFlowId];
      if (!base) return null;
      if (!base.brandOverrides) base.brandOverrides = {};
      const isBrandScope = selectedFlowBrand !== 'DEFAULT' && !!cfg.brands[selectedFlowBrand];
      const hasOv = isBrandScope && !!base.brandOverrides[selectedFlowBrand];
      const target = hasOv ? base.brandOverrides[selectedFlowBrand] : base;
      return { cfg, base, isBrandScope, hasOv, target, idx: cfg.moduleOrder.indexOf(selectedFlowId) };
    }
    const previewBrand = (c) => (c.isBrandScope ? selectedFlowBrand : c.cfg.brandOrder[0]);
    const dirty = () => studio.markDirty();

    function markCustom(c) {
      if (c.base.builtin && !c.target.useCustomSteps) { c.target.useCustomSteps = true; renderRunner(); }
    }

    // ------------------------------------------------------------ Hoàn tác
    function snap() {
      const c = ctx();
      if (!c) return;
      undoStack.push(JSON.stringify({ id: selectedFlowId, mod: c.base }));
      if (undoStack.length > 40) undoStack.shift();
      updateUndoBtn();
    }
    function updateUndoBtn() {
      const b = $('f-undo');
      if (b) { b.disabled = !undoStack.length; b.textContent = `↶ Hoàn tác${undoStack.length ? ` (${undoStack.length})` : ''}`; }
    }
    function doUndo() {
      const e = undoStack.pop();
      if (!e) return toast('Không còn thao tác để hoàn tác.', false);
      const { id, mod } = JSON.parse(e);
      if (!C().modules[id]) { updateUndoBtn(); return toast('Flow của thao tác này đã bị xóa.', false); }
      C().modules[id] = mod;
      selectedFlowId = id;
      dirty(); renderAllFlow(); studio.afterFlowMeta();
      toast('↶ Đã hoàn tác thao tác gần nhất.');
    }

    // ------------------------------------------------------------ Danh sách Flow (cột trái)
    function renderList() {
      const cfg = C();
      const list = $('flows-list');
      list.innerHTML = '';
      const q = ($('flow-filter').value || '').trim().toLowerCase();
      list.classList.toggle('no-drag', !!q);
      cfg.moduleOrder.forEach((id, i) => {
        const m = cfg.modules[id];
        if (!m) return;
        if (q && !`${m.code || ''} ${m.name || ''} ${m.path || ''} ${m.sheet || ''}`.toLowerCase().includes(q)) return;
        const ov = m.brandOverrides ? Object.keys(m.brandOverrides).length : 0;
        const custom = !m.builtin || m.useCustomSteps;
        const el = document.createElement('div');
        el.className = `flow-item${id === selectedFlowId ? ' active' : ''}${m.disabled ? ' is-disabled' : ''}`;
        el.dataset.idx = i; el.dataset.id = id;
        el.setAttribute('role', 'button'); el.tabIndex = 0;
        el.innerHTML = `<span class="drag-handle" title="Kéo để đổi thứ tự">⠿</span>
          <span class="code">${esc(m.code || '—')}</span><span class="title">${esc(m.name || id)}</span>
          <span class="pill" title="Số bước">${(m.steps || []).length}</span>
          ${ov ? `<span class="pill brand" title="Có ${ov} Brand ghi đè">${ov}B</span>` : ''}
          <span class="pill ${custom ? 'on' : ''}" title="${custom ? 'Chạy bằng Custom Steps' : 'Chạy bằng code lõi'}">${custom ? '⚡' : 'Core'}</span>`;
        const open = () => select(id, 'DEFAULT');
        el.addEventListener('click', (e) => { if (!e.target.closest('.drag-handle')) open(); });
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
        list.appendChild(el);
      });
    }

    function select(id, brand) {
      selectedFlowId = id; selectedFlowBrand = brand || 'DEFAULT';
      renderList(); renderEditor();
    }

    // ------------------------------------------------------------ Khung trình sửa Flow
    function renderEditor() {
      const c = ctx();
      const box = $('flow-editor');
      if (!c) { box.innerHTML = '<div class="empty-state">Chọn một Module / Flow bên trái để chỉnh sửa, hoặc bấm “＋ Tạo Flow mới”.</div>'; return; }
      const { cfg, base, isBrandScope, hasOv, target } = c;

      const scopeOptions = [`<option value="DEFAULT" ${!isBrandScope ? 'selected' : ''}>🌐 Cấu hình mặc định (mọi Brand)</option>`]
        .concat(studio.orderedBrands().map((b) => `<option value="${esc(b.id)}" ${selectedFlowBrand === b.id ? 'selected' : ''}>🏷 Brand: ${esc(b.label || b.id)} ${base.brandOverrides[b.id] ? '(★ đang ghi đè riêng)' : '(dùng mặc định)'}</option>`)).join('');
      const scopeBar = `<div class="scope-bar${hasOv ? ' is-override' : ''}">
          <label class="field inline-select" style="margin:0;flex:1"><span>Cấu hình Flow theo Brand:</span><select id="f-brand-scope" class="input" data-nodirty>${scopeOptions}</select></label>
          <div class="btn-row">
            ${isBrandScope && !hasOv ? '<button type="button" id="f-enable-brand-ov" class="btn sm primary">＋ Bật ghi đè riêng cho Brand này</button>' : ''}
            ${hasOv ? '<button type="button" id="f-clear-brand-ov" class="btn sm danger">↺ Bỏ ghi đè (về mặc định)</button>' : ''}
          </div></div>`;

      const bindScope = () => {
        $('f-brand-scope').addEventListener('change', (e) => { selectedFlowBrand = e.target.value; renderEditor(); });
        const en = $('f-enable-brand-ov');
        if (en) en.addEventListener('click', () => {
          snap();
          base.brandOverrides[selectedFlowBrand] = JSON.parse(JSON.stringify({
            enabled: true, disabled: !!base.disabled, useCustomSteps: !!base.useCustomSteps, host: base.host || 'report',
            customUrl: base.customUrl || '', path: base.path || '', sheet: base.sheet || '', query: base.query || [], steps: base.steps || []
          }));
          dirty(); renderList(); renderEditor();
          toast(`Đã bật ghi đè Flow riêng cho Brand ${cfg.brands[selectedFlowBrand].label || selectedFlowBrand}.`);
        });
        const cl = $('f-clear-brand-ov');
        if (cl) cl.addEventListener('click', () => {
          if (!confirm('Xóa cấu hình ghi đè riêng của Brand này và dùng lại mặc định?')) return;
          snap(); delete base.brandOverrides[selectedFlowBrand]; dirty(); renderList(); renderEditor();
        });
      };

      if (isBrandScope && !hasOv) {
        const bl = cfg.brands[selectedFlowBrand].label || selectedFlowBrand;
        box.innerHTML = `${scopeBar}<div class="empty-state">Module <strong>${esc(base.name)}</strong> đang dùng <strong>cấu hình mặc định</strong> cho Brand <strong>${esc(bl)}</strong>.<br/><br/>Bấm “＋ Bật ghi đè riêng cho Brand này” để tùy chỉnh URL, Query, Tab Sheet hoặc các bước riêng cho Brand này.</div>`;
        bindScope();
        return;
      }

      const steps = Array.isArray(target.steps) ? target.steps : [];
      box.innerHTML = `
        <div class="card flow-head">
          <div class="fh-title"><span class="code-tag">${esc(base.code || '—')}</span><strong>${esc(base.name)}</strong>
            <small class="muted">${esc(selectedFlowId)}${hasOv ? ` · bản ghi đè Brand ${esc(selectedFlowBrand)}` : ''}</small></div>
          ${!hasOv ? `<div class="btn-row">
            <button type="button" class="btn sm" id="f-up" title="Đưa Flow lên" ${c.idx <= 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn sm" id="f-down" title="Đưa Flow xuống" ${c.idx >= cfg.moduleOrder.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn sm" id="f-copy-json" title="Copy JSON của Flow">{ } JSON</button>
            ${base.builtin ? '<button type="button" class="btn sm" id="f-reset-flow" title="Khôi phục Flow về mặc định gốc">↺ Mặc định</button>' : ''}
            <button type="button" class="btn sm" id="f-dup">❐ Nhân bản</button>
            <button type="button" class="btn sm danger" id="f-del">✕ Xóa</button></div>` : '<span class="badge tier-brand">Đang chỉnh bản ghi đè Brand</span>'}
        </div>
        ${scopeBar}
        <div class="subtabs" role="tablist">
          <button type="button" class="subtab${subtab === 'steps' ? ' active' : ''}" data-sub="steps">⚡ Các bước <span class="cnt">${steps.length}</span></button>
          <button type="button" class="subtab${subtab === 'url' ? ' active' : ''}" data-sub="url">🔗 URL &amp; Query</button>
          <button type="button" class="subtab${subtab === 'info' ? ' active' : ''}" data-sub="info">ℹ️ Thông tin chung</button>
        </div>
        <div id="f-panel" class="stack"></div>`;
      bindScope();
      box.querySelectorAll('.subtab').forEach((b) => b.addEventListener('click', () => { subtab = b.dataset.sub; renderEditor(); }));

      if (!hasOv) {
        $('f-up').addEventListener('click', () => { const i = c.idx; if (i <= 0) return; const o = cfg.moduleOrder; [o[i - 1], o[i]] = [o[i], o[i - 1]]; dirty(); renderList(); renderEditor(); studio.afterFlowMeta(); });
        $('f-down').addEventListener('click', () => { const i = c.idx; const o = cfg.moduleOrder; if (i >= o.length - 1) return; [o[i + 1], o[i]] = [o[i], o[i + 1]]; dirty(); renderList(); renderEditor(); studio.afterFlowMeta(); });
        $('f-copy-json').addEventListener('click', () => copyText(JSON.stringify(base, null, 2), 'Đã copy JSON của Flow.'));
        if ($('f-reset-flow')) $('f-reset-flow').addEventListener('click', () => {
          const def = ZIPAUTO_CONFIG.DEFAULTS.MODULES[selectedFlowId];
          if (!def) return toast('Flow này không có cấu hình mặc định gốc.', false);
          if (!confirm(`Khôi phục toàn bộ Flow "${base.name}" (URL, Query, Sheet, Steps) về mặc định?`)) return;
          snap(); cfg.modules[selectedFlowId] = JSON.parse(JSON.stringify(def)); dirty(); studio.renderAll();
          toast(`Đã khôi phục Flow "${def.name}" về mặc định.`);
        });
        $('f-dup').addEventListener('click', () => {
          const newId = `Flow_${Date.now().toString(36)}`;
          const copy = JSON.parse(JSON.stringify(base));
          copy.builtin = false; delete copy.useCustomSteps;
          copy.name = `${base.name} (Copy)`;
          copy.code = String(cfg.moduleOrder.length + 1).padStart(2, '0');
          cfg.modules[newId] = copy; cfg.moduleOrder.push(newId);
          selectedFlowId = newId; selectedFlowBrand = 'DEFAULT';
          dirty(); studio.renderAll(); toast('Đã nhân bản Flow thành công.');
        });
        $('f-del').addEventListener('click', () => {
          if (!confirm(`Xóa module / flow "${base.name}"?`)) return;
          delete cfg.modules[selectedFlowId];
          cfg.moduleOrder = cfg.moduleOrder.filter((x) => x !== selectedFlowId);
          selectedFlowId = cfg.moduleOrder[0] || null; selectedFlowBrand = 'DEFAULT';
          dirty(); studio.renderAll();
        });
      }
      renderPanel();
    }

    function renderPanel() {
      const c = ctx();
      if (!c) return;
      if (subtab === 'url') renderUrlPanel(c);
      else if (subtab === 'info') renderInfoPanel(c);
      else renderStepsPanel(c);
    }

    function renderAllFlow() { renderList(); renderEditor(); }

    // ------------------------------------------------------------ Tab: Thông tin chung
    function renderInfoPanel(c) {
      const { base, target, hasOv } = c;
      $('f-panel').innerHTML = `
        <div class="card">
          <h3>Thông tin Module / Flow</h3>
          <div class="grid-3">
            <label class="field"><span>Mã hiển thị</span><input id="f-code" class="input mono" value="${esc(base.code || '')}" ${hasOv ? 'disabled' : ''}/></label>
            <label class="field"><span>Tên Module / Flow</span><input id="f-name" class="input" value="${esc(base.name || '')}" ${hasOv ? 'disabled' : ''}/></label>
            <label class="field"><span>Tab Sheet đích (đồng bộ Tab Output)</span><input id="f-sheet" class="input mono" value="${esc(target.sheet || base.sheet || '')}"/></label>
          </div>
          ${!hasOv ? `<label class="field"><span>Mô tả ngắn</span><input id="f-desc" class="input" value="${esc(base.desc || '')}"/></label>` : ''}
          <div class="btn-row">
            ${!hasOv ? `<label class="check-field"><input type="checkbox" id="f-single" ${base.singleDate ? 'checked' : ''}/> Chỉ hỗ trợ 1 ngày</label>` : ''}
            <label class="check-field"><input type="checkbox" id="f-disabled" ${target.disabled ? 'checked' : ''}/> Tạm khóa ${hasOv ? 'cho Brand này' : '(ẩn khỏi danh sách chạy)'}</label>
          </div>
        </div>`;
      if (!hasOv) {
        $('f-code').addEventListener('input', (e) => { base.code = e.target.value.trim(); renderList(); $('flow-editor').querySelector('.code-tag').textContent = base.code || '—'; studio.afterFlowMeta(); });
        $('f-name').addEventListener('input', (e) => { base.name = e.target.value; renderList(); $('flow-editor').querySelector('.fh-title strong').textContent = base.name; studio.afterFlowMeta(); });
        $('f-desc').addEventListener('input', (e) => { base.desc = e.target.value; });
        $('f-single').addEventListener('change', (e) => { base.singleDate = e.target.checked; });
      }
      $('f-sheet').addEventListener('input', (e) => {
        const val = e.target.value.trim();
        target.sheet = val;
        if (!hasOv) {
          if (!base.output) base.output = { type: 'google_sheets', sheetFileId: '', sheetName: val, writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' };
          base.output.sheetName = val;
          studio.afterFlowMeta();
        }
      });
      $('f-disabled').addEventListener('change', (e) => { target.disabled = e.target.checked; renderList(); });
    }

    // ------------------------------------------------------------ Tab: URL & Query
    function previewUrl(t, brand) {
      let base = '';
      if (t.host === 'custom') base = (t.customUrl || '').trim();
      else {
        const h = (t.host === 'admin' ? brand.adminHost : brand.reportHost) || '';
        base = h.replace(/\/+$/, '') + (t.path || '');
      }
      if (!base) return '';
      const q = (t.query || []).filter(Boolean);
      if (!q.length) return base;
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const day = `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
      const parts = [...q];
      if (brand.selectCode && !parts.some((x) => /^branch=/.test(x)) && t.autoBranch !== false && t.host !== 'custom') parts.push(`branch=${encodeURIComponent(brand.selectCode)}`);
      const s = parts.join('&')
        .replace(/\{date_range\}/g, `${day} - ${day}`.replace(/ /g, '+')).replace(/\{date_from\}/g, day).replace(/\{date_to\}/g, day)
        .replace(/\{brand\}/g, encodeURIComponent(brand.selectCode || brand.label || brand.id)).replace(/\{brand_id\}/g, encodeURIComponent(brand.id));
      return base + (base.includes('?') ? '&' : '?') + s;
    }

    function renderUrlPanel(c) {
      const { target, base, cfg, isBrandScope } = c;
      if (!Array.isArray(target.query)) target.query = [];
      const q = target.query;
      const host = target.host || 'report';
      $('f-panel').innerHTML = `
        <div class="card">
          <h3>URL &amp; Path</h3>
          <div class="grid-3">
            <label class="field"><span>Nguồn Host / Domain</span><select id="f-host" class="input">
              <option value="report" ${host === 'report' ? 'selected' : ''}>Report Host (theo Brand)</option>
              <option value="admin" ${host === 'admin' ? 'selected' : ''}>Admin Host (theo Brand)</option>
              <option value="custom" ${host === 'custom' ? 'selected' : ''}>URL / Domain tùy chỉnh</option></select></label>
            <label class="field" style="grid-column:span 2"><span>${host === 'custom' ? 'Full URL hoặc Domain + Path' : 'Path (bắt đầu bằng /)'}</span>
              <input id="f-path" class="input mono" value="${esc(host === 'custom' ? (target.customUrl || target.path || '') : (target.path || ''))}" placeholder="${host === 'custom' ? 'https://domain.com/path' : '/dashboard/nru'}"/></label>
          </div>
          <div class="field"><div class="row-between"><span>Tham số truy vấn (Query Params)</span><button type="button" class="btn sm" id="f-add-query">＋ Thêm tham số</button></div>
            <div class="var-chips"><span class="muted">Chèn biến:</span>${VARS.map((v) => `<button type="button" class="chip-btn" data-var="${v}">${v}</button>`).join('')}</div>
            <div id="f-queries" class="stack-sm"></div></div>
        </div>
        <div class="card"><h3>🔗 Xem trước URL <small class="muted">(dùng ngày hôm nay)</small></h3><div id="f-url-preview" class="url-preview"></div></div>`;

      const refreshPrev = () => {
        const brands = isBrandScope ? [cfg.brands[selectedFlowBrand]] : studio.orderedBrands();
        $('f-url-preview').innerHTML = brands.map((b) => {
          const u = previewUrl(target, b);
          return `<div class="up-row"><span class="badge tier-brand">${esc(b.label || b.id)}</span>${u ? `<code>${esc(u)}</code>` : '<span class="muted">Chưa đủ thông tin để dựng URL.</span>'}</div>`;
        }).join('');
      };
      $('f-host').addEventListener('change', (e) => { target.host = e.target.value; renderUrlPanel(c); });
      $('f-path').addEventListener('input', (e) => { if (target.host === 'custom') target.customUrl = e.target.value.trim(); else target.path = e.target.value.trim(); refreshPrev(); });

      const qWrap = $('f-queries');
      q.forEach((qs, qi) => {
        const row = document.createElement('div');
        row.className = 'kv-row';
        row.innerHTML = `<input class="input mono q-inp" value="${esc(qs)}" placeholder="key=value"/>
          <button type="button" class="btn sm q-up" ${qi === 0 ? 'disabled' : ''} title="Đưa lên">↑</button>
          <button type="button" class="btn sm q-down" ${qi === q.length - 1 ? 'disabled' : ''} title="Đưa xuống">↓</button>
          <button type="button" class="btn sm q-ins" title="Chèn tham số bên dưới">＋</button>
          <button type="button" class="btn sm danger q-del" title="Xóa">✕</button>`;
        const inp = row.querySelector('.q-inp');
        inp.addEventListener('focus', () => { lastQueryInput = inp; });
        inp.addEventListener('input', () => { q[qi] = inp.value.trim(); refreshPrev(); });
        row.querySelector('.q-up').addEventListener('click', () => { [q[qi - 1], q[qi]] = [q[qi], q[qi - 1]]; dirty(); renderUrlPanel(c); });
        row.querySelector('.q-down').addEventListener('click', () => { [q[qi + 1], q[qi]] = [q[qi], q[qi + 1]]; dirty(); renderUrlPanel(c); });
        row.querySelector('.q-ins').addEventListener('click', () => { q.splice(qi + 1, 0, 'key=value'); dirty(); renderUrlPanel(c); });
        row.querySelector('.q-del').addEventListener('click', () => { q.splice(qi, 1); dirty(); renderUrlPanel(c); });
        qWrap.appendChild(row);
      });
      if (!q.length) qWrap.innerHTML = '<p class="muted">Chưa có tham số nào. Bấm “＋ Thêm tham số”.</p>';
      lastQueryInput = null;
      $('f-add-query').addEventListener('click', () => { q.push('date_range={date_range}'); dirty(); renderUrlPanel(c); });
      $('f-panel').querySelectorAll('[data-var]').forEach((b) => b.addEventListener('click', () => {
        const inp = lastQueryInput && lastQueryInput.isConnected ? lastQueryInput : qWrap.querySelector('.q-inp:last-of-type') || Array.from(qWrap.querySelectorAll('.q-inp')).pop();
        if (!inp) return toast('Hãy thêm một tham số trước.', false);
        const pos = inp.selectionStart != null ? inp.selectionStart : inp.value.length;
        inp.value = inp.value.slice(0, pos) + b.dataset.var + inp.value.slice(pos);
        inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus();
      }));
      refreshPrev();
    }

    // ------------------------------------------------------------ Tab: Các bước
    function renderRunner() {
      const el = $('f-runner');
      const c = ctx();
      if (!el || !c) return;
      const { base, target } = c;
      const custom = !base.builtin || target.useCustomSteps;
      el.className = `runner-banner ${custom ? 'is-custom' : 'is-core'}`;
      el.innerHTML = base.builtin
        ? `<div><strong>${custom ? '⚡ Đang chạy bằng Custom Steps' : '⚙ Đang chạy bằng code lõi tích hợp'}</strong>
            <span class="muted">${custom ? 'Các bước bên dưới được thực thi trực tiếp, bỏ qua code lõi của module.' : 'Các bước bên dưới là bản tham chiếu. Chỉnh sửa bất kỳ bước nào sẽ tự chuyển sang Custom Steps.'}</span></div>
           <label class="check-field"><input type="checkbox" id="f-use-steps" ${target.useCustomSteps ? 'checked' : ''}/> Chạy theo Custom Steps</label>`
        : '<div><strong>⚡ Flow tùy biến</strong><span class="muted">Luôn chạy bằng các bước bên dưới.</span></div>';
      const cb = $('f-use-steps');
      if (cb) cb.addEventListener('change', (e) => { target.useCustomSteps = e.target.checked; dirty(); renderRunner(); renderList(); });
    }

    function stepEnv(c, s) {
      const chain = studio.dom.buildChain(s, s.selectorKey, previewBrand(c));
      return { chain, env: { chainLen: chain.length, keyKnown: studio.dom.keyKnown(s.selectorKey) } };
    }

    function renderStats() {
      const c = ctx();
      const el = $('f-stats');
      if (!el || !c) return;
      const steps = c.target.steps || [];
      const on = steps.filter((s) => s.enabled !== false && !s.disabled).length;
      const warns = steps.reduce((n, s) => n + SCHEMA.validate(s, stepEnv(c, s).env).length, 0);
      el.innerHTML = `${steps.length} bước · ${on} bật${warns ? ` · <span class="warn-text">${warns} cảnh báo</span>` : ''}`;
      const cnt = document.querySelector('.subtab[data-sub="steps"] .cnt');
      if (cnt) cnt.textContent = steps.length;
    }

    function renderStepsPanel(c) {
      const panel = $('f-panel');
      panel.innerHTML = `
        <div id="f-runner"></div>
        <div class="step-toolbar">
          <button type="button" class="btn primary" id="f-add-step">＋ Thêm bước ▾</button>
          <button type="button" class="btn" id="f-paste-step" title="Dán JSON của một bước hoặc mảng bước">📋 Dán bước</button>
          <span class="tb-sep"></span>
          <button type="button" class="btn" id="f-expand-all">⤢ Mở hết</button>
          <button type="button" class="btn" id="f-collapse-all">⤡ Thu gọn</button>
          <button type="button" class="btn" id="f-enable-all">☑ Bật hết</button>
          <button type="button" class="btn" id="f-disable-all">☐ Tắt hết</button>
          <span class="tb-sep"></span>
          <button type="button" class="btn" id="f-undo" disabled>↶ Hoàn tác</button>
          ${c.base.builtin && !c.hasOv ? '<button type="button" class="btn" id="f-reset-steps" title="Khôi phục các bước gốc của module">↺ Bước gốc</button>' : ''}
          <input type="search" id="f-step-q" data-nodirty class="input tb-search" placeholder="Lọc bước theo tên / selector..." value="${esc(stepQ)}"/>
          <label class="check-field"><input type="checkbox" id="f-step-warn" data-nodirty ${warnOnly ? 'checked' : ''}/> Chỉ cảnh báo</label>
          <span class="stat" id="f-stats"></span>
        </div>
        <p class="muted">Biến hỗ trợ: ${VARS.map((v) => `<code>${v}</code>`).join(' ')}. Kéo biểu tượng <b>⠿</b> để đổi thứ tự. Bấm vào tiêu đề bước để mở rộng cài đặt chi tiết.</p>
        <div id="f-steps" class="stack-sm"></div>`;
      renderRunner();
      updateUndoBtn();

      $('f-add-step').addEventListener('click', (e) => openTypeMenu(e.currentTarget, (c.target.steps || []).length));
      $('f-paste-step').addEventListener('click', () => pasteStep());
      $('f-expand-all').addEventListener('click', () => { (c.target.steps || []).forEach((s) => openSet.add(uidOf(s))); renderSteps(); });
      $('f-collapse-all').addEventListener('click', () => { openSet.clear(); renderSteps(); });
      $('f-enable-all').addEventListener('click', () => bulkEnable(true));
      $('f-disable-all').addEventListener('click', () => bulkEnable(false));
      $('f-undo').addEventListener('click', doUndo);
      if ($('f-reset-steps')) $('f-reset-steps').addEventListener('click', () => {
        const def = ZIPAUTO_CONFIG.DEFAULTS.MODULES[selectedFlowId];
        if (!confirm('Khôi phục các bước gốc của module này? Các chỉnh sửa bước hiện tại sẽ mất.')) return;
        snap(); c.base.steps = def && Array.isArray(def.steps) ? JSON.parse(JSON.stringify(def.steps)) : [];
        c.base.useCustomSteps = false; dirty(); renderEditor(); toast('Đã khôi phục các bước mặc định.');
      });
      $('f-step-q').addEventListener('input', (e) => { stepQ = e.target.value.trim().toLowerCase(); renderSteps(); });
      $('f-step-warn').addEventListener('change', (e) => { warnOnly = e.target.checked; renderSteps(); });

      UI.sortable($('f-steps'), {
        item: '.step-card', handle: '.drag-handle',
        onMove: (from, to) => {
          const cc = ctx(); if (!cc) return;
          snap(); const arr = cc.target.steps; const [m] = arr.splice(from, 1); arr.splice(to, 0, m);
          markCustom(cc); dirty(); renderSteps();
        }
      });
      renderSteps();
    }

    function bulkEnable(on) {
      const c = ctx(); if (!c) return;
      snap();
      (c.target.steps || []).forEach((s) => { s.enabled = on; s.disabled = !on; });
      markCustom(c); dirty(); renderSteps();
    }

    function renderSteps() {
      const c = ctx();
      const wrap = $('f-steps');
      if (!c || !wrap) return;
      const steps = c.target.steps || (c.target.steps = []);
      wrap.innerHTML = '';
      wrap.classList.toggle('no-drag', !!(stepQ || warnOnly));
      let shown = 0;
      steps.forEach((s, si) => {
        if (stepQ || warnOnly) {
          const hay = `${s.name || ''} ${s.note || ''} ${s.type} ${s.selector || ''} ${s.selectorKey || ''} ${s.value || ''}`.toLowerCase();
          if (stepQ && !hay.includes(stepQ)) return;
          if (warnOnly && !SCHEMA.validate(s, stepEnv(c, s).env).length) return;
        }
        wrap.appendChild(buildStepCard(c, s, si, steps.length));
        shown++;
      });
      if (!steps.length) {
        wrap.innerHTML = `<div class="empty-state">Flow này chưa có bước nào.<br/><br/>${SCHEMA.PRESETS.map((p) => `<button type="button" class="btn" data-preset="${p.id}" title="${esc(p.desc)}">${p.icon} ${esc(p.label)}</button>`).join(' ')}</div>`;
        wrap.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => addPreset(b.dataset.preset, 0)));
      } else if (!shown) wrap.innerHTML = '<div class="empty-state">Không có bước nào khớp bộ lọc.</div>';
      renderStats();
    }

    // ------------------------------------------------------------ Thẻ bước
    function chipHtml(s) {
      const t = SCHEMA.TYPES[s.type] || { icon: '❔', label: s.type };
      return `<i>${t.icon}</i>${esc(t.label)}`;
    }

    function buildStepCard(c, s, si, total) {
      const uid = uidOf(s);
      const t = SCHEMA.TYPES[s.type] || { group: 'flow' };
      const g = SCHEMA.GROUPS[t.group] || { color: '#64748b' };
      const on = s.enabled !== false && !s.disabled;
      const open = openSet.has(uid);
      const card = document.createElement('div');
      card.className = `step-card${on ? '' : ' is-off'}${open ? ' is-open' : ''}`;
      card.dataset.idx = si; card.dataset.uid = uid;
      card.style.setProperty('--tc', g.color);
      card.innerHTML = `
        <div class="step-bar">
          <span class="drag-handle" title="Kéo để đổi vị trí">⠿</span>
          <input type="checkbox" class="s-enabled" title="Bật / tắt bước" ${on ? 'checked' : ''}/>
          <span class="step-num">#${si + 1}</span>
          <span class="type-chip">${chipHtml(s)}</span>
          <input class="input s-name" value="${esc(s.name || '')}" placeholder="Tên bước (hiển thị trên HUD)..."/>
          <span class="step-sum"></span>
          <span class="warn-pill" hidden></span>
          <div class="btn-row step-tools">
            <button type="button" class="btn sm s-up" title="Đưa bước lên" ${si === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn sm s-down" title="Đưa bước xuống" ${si === total - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn sm s-ins" title="Chèn bước mới bên dưới">＋</button>
            <button type="button" class="btn sm s-dup" title="Nhân bản bước">❐</button>
            <button type="button" class="btn sm s-copy" title="Copy JSON của bước">{ }</button>
            <button type="button" class="btn sm danger s-del" title="Xóa bước">✕</button>
            <button type="button" class="btn sm s-toggle" title="Mở / thu gọn">${open ? '▾' : '▸'}</button>
          </div>
        </div>
        <div class="step-body"></div>`;
      refreshHeader(card, c, s);
      if (open) fillBody(card, c, s);
      bindCard(card, c, s, si);
      return card;
    }

    function refreshHeader(card, c, s) {
      const { env } = stepEnv(c, s);
      const sum = SCHEMA.summary(s);
      const el = card.querySelector('.step-sum');
      el.textContent = sum; el.title = sum;
      const warns = SCHEMA.validate(s, env);
      const wp = card.querySelector('.warn-pill');
      wp.hidden = !warns.length;
      if (warns.length) {
        wp.textContent = `⚠ ${warns.length}`;
        wp.title = warns.map((w) => w.msg).join('\n');
        wp.classList.toggle('error', warns.some((w) => w.level === 'error'));
      }
      card.querySelector('.type-chip').innerHTML = chipHtml(s);
    }

    function refreshChain(card, c, s) {
      const el = card.querySelector('.chain-preview');
      if (el) el.innerHTML = UI.chainHtml(stepEnv(c, s).chain, testRes.get(uidOf(s)));
    }

    function fieldHtml(f, s) {
      let v = s[f.key];
      if ((v === undefined || v === '') && f.alias) v = s[f.alias];
      const span = f.w ? ` style="grid-column:span ${f.w}"` : '';
      const tip = f.hint ? ` title="${esc(f.hint)}"` : '';
      const rr = f.rerender ? ' data-rerender="1"' : '';
      if (f.kind === 'bool') {
        const on = v === undefined ? !!f.def : !!v;
        return `<label class="check-field"${span}${tip}><input type="checkbox" data-k="${f.key}"${rr} ${on ? 'checked' : ''}/> ${esc(f.label)}</label>`;
      }
      if (f.kind === 'select') {
        const cur = v === undefined || v === '' ? f.def : v;
        return `<label class="field"${span}${tip}><span>${esc(f.label)}</span><select class="input" data-k="${f.key}"${rr}>${f.options.map(([val, lab]) => `<option value="${esc(val)}" ${String(cur) === String(val) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select></label>`;
      }
      if (f.kind === 'number') {
        const has = !(v === undefined || v === '' || v === null);
        return `<label class="field"${span}${tip}><span>${esc(f.label)}</span><input type="number" class="input mono" data-k="${f.key}" data-kind="number" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} value="${has ? esc(v) : ''}" placeholder="${f.def != null ? esc(f.def) : esc(f.ph || 'mặc định')}"/></label>`;
      }
      const val = Array.isArray(v) ? v.join(', ') : (v == null ? '' : v);
      return `<label class="field"${span}${tip}><span>${esc(f.label)}</span><input class="input${f.mono ? ' mono' : ''}" data-k="${f.key}" data-trim="1" ${f.list ? `list="${f.list}"` : ''} value="${esc(val)}" placeholder="${esc(f.ph || '')}"/></label>`;
    }

    const grid = (fields, s) => fields.filter((f) => !f.show || f.show(s)).map((f) => fieldHtml(f, s)).join('');

    function fillBody(card, c, s) {
      const body = card.querySelector('.step-body');
      const t = SCHEMA.TYPES[s.type] || { label: s.type, selector: 'optional', fields: [], desc: '' };
      const sec = (title, inner, openAttr) => `<details class="sec" ${openAttr ? 'open' : ''}><summary>${title}</summary><div class="grid-4">${inner}</div></details>`;
      const typeOpts = Object.entries(SCHEMA.GROUPS).map(([gk, g]) =>
        `<optgroup label="${esc(g.label)}">${SCHEMA.typeOrder.filter((k) => SCHEMA.TYPES[k].group === gk).map((k) => `<option value="${k}" ${s.type === k ? 'selected' : ''}>${SCHEMA.TYPES[k].icon} ${esc(SCHEMA.TYPES[k].label)}</option>`).join('')}</optgroup>`).join('');
      const unknown = !SCHEMA.TYPES[s.type] ? `<option value="${esc(s.type)}" selected>❔ ${esc(s.type)} (không hỗ trợ)</option>` : '';

      let element = '';
      if (t.selector !== 'none') {
        const attrField = t.attr ? [SCHEMA.COMMON.attr] : [];
        element = `<div class="sec-block">
          <div class="sec-title">🎯 Phần tử mục tiêu <small>${t.selector === 'required' ? '· bắt buộc' : '· tùy chọn'} · ưu tiên Tầng 1 → 2 → 3</small></div>
          <div class="sel-line"><input class="input mono" data-k="selector" data-trim="1" value="${esc(s.selector || '')}" placeholder="#id, .class, table.result..."/>
            <button type="button" class="btn sm" data-act="pick" title="Chuyển sang tab CRM và click chọn phần tử">🎯 Chọn trên trang</button>
            <button type="button" class="btn sm" data-act="test" title="Test chuỗi selector trên tab CRM">🔍 Test</button>
            <button type="button" class="btn sm" data-act="hl" title="Highlight phần tử khớp">💡</button></div>
          <div class="grid-2">
            <label class="field"><span>DOM Key (kế thừa Tầng 2 → 3)</span><div class="sel-line"><input class="input mono" data-k="selectorKey" data-trim="1" list="selector-keys-datalist" value="${esc(s.selectorKey || '')}" placeholder="vd: brand_select, submit_btn"/>
              <button type="button" class="btn sm" data-act="openkey" title="Mở key này trong Quản lý DOM">↗</button></div></label>
            <div class="field"><span>Backup selectors (Tầng 1)</span><div class="bak-host"></div></div>
          </div>
          <div class="grid-4">${grid(SCHEMA.COMMON.element.concat(attrField), s)}</div>
          <div class="chain-preview"></div></div>`;
      }

      const valDef = t.value && (!t.value.show || t.value.show(s))
        ? `<label class="field" style="grid-column:span 4"><span>${esc(t.value.label)}</span><input class="input mono" data-k="value" value="${esc(s.value || '')}" placeholder="${esc(t.value.ph || '')}"/></label>` : '';
      const fields = grid(t.fields || [], s);
      const params = (valDef || fields) ? `<div class="sec-block"><div class="sec-title">⚙ Tham số của bước</div><div class="grid-4">${valDef}${fields}</div></div>` : '';

      const hasCond = ['conditionUrl', 'conditionSelector', 'conditionNotSelector', 'onlyBrands', 'skipBrands'].some((k) => s[k]);
      body.innerHTML = `
        <div class="grid-4">
          <label class="field"><span>Loại bước</span><select class="input" data-k="type" data-rerender="1">${unknown}${typeOpts}</select></label>
          <label class="field" style="grid-column:span 3"><span>Ghi chú / Mô tả</span><input class="input" data-k="note" value="${esc(s.note || '')}" placeholder="Mô tả ngắn cho người cấu hình..."/></label>
        </div>
        ${t.desc ? `<p class="type-desc">${esc(t.desc)}</p>` : ''}
        ${element}${params}
        ${sec('⏱ Thời gian', grid(SCHEMA.COMMON.timing, s))}
        ${sec(`🔀 Điều kiện chạy${hasCond ? ' <span class="dot-on">●</span>' : ''}`, grid(SCHEMA.COMMON.cond, s), hasCond)}
        ${sec('🛟 Xử lý lỗi & điều hướng', grid(SCHEMA.COMMON.error, s), s.onError && s.onError !== 'continue')}`;

      const host = body.querySelector('.bak-host');
      if (host) {
        if (!Array.isArray(s.backupSelectors)) s.backupSelectors = [];
        UI.selectorList(host, s.backupSelectors, { toast, onChange: () => { markCustom(c); dirty(); refreshHeader(card, c, s); refreshChain(card, c, s); } });
      }
      refreshChain(card, c, s);
    }

    function replaceCard(card, c, s, si) {
      const total = (c.target.steps || []).length;
      const nc = buildStepCard(c, s, si, total);
      card.replaceWith(nc);
      return nc;
    }

    function bindCard(card, c, s, si) {
      const toggleOpen = () => {
        const uid = uidOf(s);
        if (openSet.has(uid)) openSet.delete(uid); else openSet.add(uid);
        replaceCard(card, c, s, si);
      };
      card.querySelector('.step-bar').addEventListener('click', (e) => {
        if (e.target.closest('input, select, button, .drag-handle')) return;
        toggleOpen();
      });
      card.querySelector('.s-toggle').addEventListener('click', toggleOpen);
      card.querySelector('.s-enabled').addEventListener('change', (e) => {
        s.enabled = e.target.checked; s.disabled = !e.target.checked;
        card.classList.toggle('is-off', !e.target.checked);
        markCustom(c); dirty(); renderStats();
      });
      card.querySelector('.s-name').addEventListener('input', (e) => { s.name = e.target.value; markCustom(c); });
      const steps = () => c.target.steps;
      const structural = (fn) => { snap(); fn(); markCustom(c); dirty(); renderSteps(); };
      card.querySelector('.s-up').addEventListener('click', () => structural(() => { const a = steps(); [a[si - 1], a[si]] = [a[si], a[si - 1]]; focusStep(si - 1); }));
      card.querySelector('.s-down').addEventListener('click', () => structural(() => { const a = steps(); [a[si + 1], a[si]] = [a[si], a[si + 1]]; focusStep(si + 1); }));
      card.querySelector('.s-ins').addEventListener('click', (e) => openTypeMenu(e.currentTarget, si + 1));
      card.querySelector('.s-dup').addEventListener('click', () => structural(() => {
        const cp = JSON.parse(JSON.stringify(s)); cp.name = `${cp.name || cp.type} (Copy)`;
        steps().splice(si + 1, 0, cp); openSet.add(uidOf(cp)); focusStep(si + 1);
      }));
      card.querySelector('.s-copy').addEventListener('click', () => copyText(JSON.stringify(s, null, 2), 'Đã copy JSON của bước.'));
      card.querySelector('.s-del').addEventListener('click', () => {
        if (!confirm(`Xóa bước #${si + 1} “${s.name || s.type}”? (Có thể Hoàn tác)`)) return;
        structural(() => { steps().splice(si, 1); });
      });

      const onField = (e) => {
        const el = e.target.closest('[data-k]');
        if (!el || !card.contains(el)) return;
        if (el.dataset.rerender && e.type !== 'change') return;
        const key = el.dataset.k;
        let v;
        if (el.type === 'checkbox') v = el.checked;
        else if (el.dataset.kind === 'number') v = el.value === '' ? undefined : Number(el.value);
        else v = el.dataset.trim ? el.value.trim() : el.value;
        if (v === undefined) delete s[key]; else s[key] = v;
        if (key === 'delayAfter') { if (v === undefined) delete s.ms; else s.ms = v; }
        if (key === 'dateMode') s.single = v === 'single';
        if (key === 'type') SCHEMA.applyInit(s);
        markCustom(c); dirty();
        if (el.dataset.rerender) { replaceCard(card, c, s, si); renderStats(); return; }
        refreshHeader(card, c, s); refreshChain(card, c, s); renderStats();
      };
      card.addEventListener('input', onField);
      card.addEventListener('change', onField);

      card.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn || !card.contains(btn)) return;
        const act = btn.dataset.act;
        try {
          if (act === 'openkey') {
            if (!s.selectorKey) return toast('Bước này chưa có DOM Key.', false);
            studio.dom.openKey(s.selectorKey);
          } else if (act === 'test') {
            const sels = stepEnv(c, s).chain.map((i) => i.sel);
            const rs = await UI.test(sels);
            const map = {}; rs.forEach((r) => { map[r.sel] = r; });
            testRes.set(uidOf(s), map); refreshChain(card, c, s);
            const ok = rs.some((r) => r.count);
            toast(ok ? `✓ ${rs.filter((r) => r.count).length}/${rs.length} selector khớp phần tử trên trang.` : (rs.length ? '✗ Không selector nào khớp trên trang đang mở.' : 'Chưa có selector để test.'), ok);
          } else if (act === 'hl') {
            const n = await UI.highlight(stepEnv(c, s).chain.map((i) => i.sel));
            toast(n ? `Đã highlight ${n} phần tử trên trang CRM (3 giây).` : 'Không có phần tử nào khớp.', !!n);
          } else if (act === 'pick') {
            toast('Chuyển sang tab CRM — click vào phần tử cần lấy selector (Esc để huỷ)...');
            const r = await UI.pick();
            if (!r) return toast('Đã huỷ chọn phần tử.', false);
            s.selector = r.selector;
            const inp = card.querySelector('[data-k="selector"]'); if (inp) inp.value = r.selector;
            markCustom(c); dirty(); refreshHeader(card, c, s); refreshChain(card, c, s);
            toast(`🎯 Đã lấy selector (${r.tag}): ${r.selector}`);
          }
        } catch (err) { toast(err.message, false); }
      });
    }

    function focusStep(idx) {
      setTimeout(() => {
        const el = document.querySelector(`#f-steps .step-card[data-idx="${idx}"]`);
        if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 30);
    }

    // ------------------------------------------------------------ Thêm bước: menu loại + mẫu
    function closeMenu() { const m = document.querySelector('.type-menu'); if (m) m.remove(); document.removeEventListener('mousedown', outside, true); }
    function outside(e) { if (!e.target.closest('.type-menu') && !e.target.closest('#f-add-step, .s-ins')) closeMenu(); }

    function openTypeMenu(anchor, at) {
      closeMenu();
      const menu = document.createElement('div');
      menu.className = 'type-menu';
      const groups = Object.entries(SCHEMA.GROUPS).map(([gk, g]) => `
        <div class="tm-group" style="--tc:${g.color}"><div class="tm-title">${esc(g.label)}</div>
          ${SCHEMA.typeOrder.filter((k) => SCHEMA.TYPES[k].group === gk).map((k) => { const t = SCHEMA.TYPES[k]; return `<button type="button" class="tm-item" data-type="${k}" title="${esc(t.desc)}"><i>${t.icon}</i><span>${esc(t.label)}</span></button>`; }).join('')}
        </div>`).join('');
      menu.innerHTML = `<div class="tm-presets"><div class="tm-title">Mẫu nhanh (nhiều bước)</div>
        ${SCHEMA.PRESETS.map((p) => `<button type="button" class="tm-preset" data-preset="${p.id}"><i>${p.icon}</i><span><b>${esc(p.label)}</b><small>${esc(p.desc)}</small></span></button>`).join('')}</div>
        <div class="tm-cols">${groups}</div>`;
      document.body.appendChild(menu);
      const r = anchor.getBoundingClientRect();
      const w = Math.min(640, window.innerWidth - 24);
      menu.style.width = w + 'px';
      menu.style.left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12)) + 'px';
      const below = window.innerHeight - r.bottom;
      if (below < 360 && r.top > below) { menu.style.bottom = (window.innerHeight - r.top + 6) + 'px'; menu.style.maxHeight = (r.top - 16) + 'px'; }
      else { menu.style.top = (r.bottom + 6) + 'px'; menu.style.maxHeight = (below - 16) + 'px'; }
      menu.addEventListener('click', (e) => {
        const it = e.target.closest('.tm-item');
        const pr = e.target.closest('.tm-preset');
        if (it) addStep(it.dataset.type, at);
        else if (pr) addPreset(pr.dataset.preset, at);
        else return;
        closeMenu();
      });
      setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
    }

    function insertSteps(list, at) {
      const c = ctx(); if (!c) return;
      snap();
      if (!Array.isArray(c.target.steps)) c.target.steps = [];
      const i = Math.max(0, Math.min(at, c.target.steps.length));
      c.target.steps.splice(i, 0, ...list);
      list.forEach((s) => openSet.add(uidOf(s)));
      markCustom(c); dirty();
      stepQ = ''; warnOnly = false;
      renderStepsPanel(c);
      focusStep(i);
    }
    const addStep = (type, at) => insertSteps([SCHEMA.newStep(type)], at);
    function addPreset(id, at) {
      const p = SCHEMA.PRESETS.find((x) => x.id === id);
      if (!p) return;
      insertSteps(p.steps.map(([t, o]) => SCHEMA.newStep(t, o)), at);
      toast(`Đã thêm mẫu “${p.label}” (${p.steps.length} bước).`);
    }

    function pasteStep() {
      const raw = prompt('Dán JSON của một bước hoặc một mảng các bước:');
      if (!raw) return;
      try {
        const v = JSON.parse(raw);
        const arr = (Array.isArray(v) ? v : [v]).filter((x) => x && typeof x === 'object' && x.type);
        if (!arr.length) throw new Error('JSON không có bước hợp lệ (cần trường "type").');
        const c = ctx();
        insertSteps(arr.map((s) => Object.assign(SCHEMA.newStep(s.type), s)), (c.target.steps || []).length);
        toast(`Đã dán ${arr.length} bước.`);
      } catch (e) { toast('JSON không hợp lệ: ' + e.message, false); }
    }

    async function copyText(text, okMsg) {
      try { await navigator.clipboard.writeText(text); toast(okMsg); }
      catch (_) { prompt('Copy nội dung bên dưới (Ctrl+C):', text); }
    }

    // ------------------------------------------------------------ Tạo / nhập Flow
    $('flow-filter').addEventListener('input', renderList);
    UI.sortable($('flows-list'), {
      item: '.flow-item', handle: '.drag-handle',
      onMove: (from, to) => {
        const o = C().moduleOrder;
        const [m] = o.splice(from, 1); o.splice(to, 0, m);
        dirty(); renderList(); renderEditor(); studio.afterFlowMeta();
      }
    });

    $('btn-add-flow').addEventListener('click', () => {
      const cfg = C();
      const newId = `CustomFlow_${Date.now().toString(36)}`;
      const code = String(cfg.moduleOrder.length + 1).padStart(2, '0');
      cfg.modules[newId] = {
        code, name: `Flow mới ${code}`, desc: 'Luồng cào dữ liệu tùy chỉnh',
        host: 'custom', customUrl: 'https://', path: '', query: [],
        step: 'FILL_FORM_AND_SCRAPE', sheet: `WH_Custom_${code}`, builtin: false, brandOverrides: {},
        input: { source: 'date_range', items: [] },
        steps: [
          SCHEMA.newStep('wait', { name: 'Đợi bảng tải', delayAfter: 800 }),
          SCHEMA.newStep('pause_user', { name: 'Xác nhận dữ liệu' }),
          SCHEMA.newStep('extract_table', { name: 'Trích xuất bảng' })
        ],
        output: { type: 'google_sheets', sheetFileId: '', sheetName: `WH_Custom_${code}`, writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' }
      };
      cfg.moduleOrder.push(newId);
      selectedFlowId = newId; selectedFlowBrand = 'DEFAULT'; subtab = 'steps';
      dirty(); studio.renderAll();
      toast('Đã tạo Flow mới! Hãy cấu hình URL, các bước rồi bấm Lưu.');
    });

    $('btn-import-flow').addEventListener('click', () => {
      const raw = prompt('Dán JSON của Flow (đã Copy bằng nút { } JSON):');
      if (!raw) return;
      try {
        const m = JSON.parse(raw);
        if (!m || typeof m !== 'object' || !m.name || !Array.isArray(m.steps)) throw new Error('Cần đối tượng Flow có "name" và "steps".');
        const cfg = C();
        const newId = `CustomFlow_${Date.now().toString(36)}`;
        m.builtin = false; delete m.useCustomSteps; m.brandOverrides = m.brandOverrides || {};
        m.code = String(cfg.moduleOrder.length + 1).padStart(2, '0');
        cfg.modules[newId] = m; cfg.moduleOrder.push(newId);
        selectedFlowId = newId; selectedFlowBrand = 'DEFAULT';
        dirty(); studio.renderAll(); toast(`Đã nhập Flow “${m.name}”.`);
      } catch (e) { toast('JSON không hợp lệ: ' + e.message, false); }
    });

    // Ctrl+Z: hoàn tác thao tác trên Flow khi không đang gõ trong ô nhập
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return;
      if (!$('tab-flows').classList.contains('active')) return;
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      e.preventDefault(); doUndo();
    });

    // ------------------------------------------------------------ API công khai
    function render() {
      const cfg = C();
      if (!selectedFlowId || !cfg.modules[selectedFlowId]) selectedFlowId = cfg.moduleOrder[0] || null;
      if (selectedFlowBrand !== 'DEFAULT' && !cfg.brands[selectedFlowBrand]) selectedFlowBrand = 'DEFAULT';
      renderList(); renderEditor();
    }

    return {
      render, renderList, renderEditor,
      reset() { selectedFlowId = C().moduleOrder[0] || null; selectedFlowBrand = 'DEFAULT'; undoStack.length = 0; openSet.clear(); },
      onBrandRemoved(id) { if (selectedFlowBrand === id) selectedFlowBrand = 'DEFAULT'; },
      syncSheetField(id, val) {
        if (selectedFlowId === id && selectedFlowBrand === 'DEFAULT' && subtab === 'info') { const f = $('f-sheet'); if (f) f.value = val; }
      },
      openStep(mid, si, brand) {
        const cfg = C();
        if (!cfg.modules[mid]) return toast('Flow không còn tồn tại.', false);
        selectedFlowId = mid; selectedFlowBrand = brand && cfg.brands[brand] ? brand : 'DEFAULT'; subtab = 'steps';
        const c = ctx();
        const s = c && c.target.steps && c.target.steps[si];
        if (s) openSet.add(uidOf(s));
        stepQ = ''; warnOnly = false;
        studio.gotoTab('flows');
        renderList(); renderEditor();
        focusStep(si);
      }
    };
  };
})(window);
