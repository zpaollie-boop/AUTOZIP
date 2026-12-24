/**
 * ZIPAUTO Studio v3.3 — Settings Studio Controller.
 * 1. Sắp xếp thứ tự Brand trên UI (brandOrder)
 * 2. Tab Quản lý DOM đủ 3 tầng (Tầng 1 Step -> Tầng 2 Brand -> Tầng 3 Toàn cục) + toàn bộ DOM Studio
 * 3. Flows, URL & Steps hỗ trợ ghi đè theo từng Brand (brandOverrides)
 * 4. Cài đặt sâu chi tiết theo từng loại bước (gồm select_provider, select_option, click_radio & lọc cột extract_table)
 * 5. Đồng bộ 2 chiều File Google Sheets <-> Brand <-> Module Output
 */
document.addEventListener('DOMContentLoaded', async () => {
  await ZIPAUTO_CONFIG.ready();

  let cfg = ZIPAUTO_CONFIG.getSnapshot();
  if (!Array.isArray(cfg.brandOrder) || !cfg.brandOrder.length) cfg.brandOrder = Object.keys(cfg.brands);
  let selectedFlowId = cfg.moduleOrder[0] || null;
  let selectedFlowBrand = 'DEFAULT';
  let selectedDataModId = cfg.moduleOrder[0] || null;
  let domScope = 'GLOBAL';

  const $ = (id) => document.getElementById(id);
  const toastEl = $('toast');

  function toast(msg, ok = true) {
    toastEl.className = 'toast ' + (ok ? 'ok' : 'err');
    toastEl.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.textContent = ''; }, 3500);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const splitLines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const orderedBrands = () => cfg.brandOrder.map((id) => cfg.brands[id]).filter(Boolean);

  function syncLocalIntegrity() {
    cfg.brandOrder = ZIPAUTO_CONFIG.syncIntegrity(cfg.brands, cfg.brandOrder, cfg.sheets, cfg.modules);
  }

  // ---------- Tab Navigation ----------
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${btn.dataset.tab}`));
    });
  });

  // =========================================================================
  // TAB 1: BRAND & DOMAIN
  // =========================================================================
  function renderBrands() {
    syncLocalIntegrity();
    const wrap = $('brands-container');
    wrap.innerHTML = '';
    const list = orderedBrands();

    const sheetOptionsHtml = (selId) =>
      `<option value="">-- Chưa chọn File Sheet --</option>` +
      cfg.sheets.map((s) => `<option value="${esc(s.id)}" ${s.id === selId ? 'selected' : ''}>${esc(s.name)} (${esc((s.spreadsheetId || '').slice(0, 12))}...)</option>`).join('');

    list.forEach((b, bi) => {
      if (!b.selectors || typeof b.selectors !== 'object') b.selectors = {};
      const overrideCount = Object.keys(b.selectors).length;
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <h3>
          <span>#${bi + 1} · Brand: ${esc(b.label || b.id)} <small class="muted">(ID: ${esc(b.id)})</small></span>
          <div class="btn-row">
            <button type="button" class="btn sm b-up" ${bi === 0 ? 'disabled' : ''} title="Đưa Brand lên">↑</button>
            <button type="button" class="btn sm b-down" ${bi === list.length - 1 ? 'disabled' : ''} title="Đưa Brand xuống">↓</button>
            <button type="button" class="btn sm b-open-dom">🎯 DOM Tầng 2 (${overrideCount})</button>
            <button type="button" class="btn sm danger btn-del-brand">✕ Xóa</button>
          </div>
        </h3>
        <div class="grid-4">
          <label class="field"><span>Mã ID</span><input class="input mono b-id" value="${esc(b.id)}" disabled /></label>
          <label class="field"><span>Tên hiển thị</span><input class="input b-label" value="${esc(b.label)}" /></label>
          <label class="field"><span>Select Code (Report)</span><input class="input mono b-select" value="${esc(b.selectCode || '')}" placeholder="Để trống nếu mặc định" /></label>
          <label class="field"><span>File Sheet mặc định (đồng bộ Tab Sheets)</span><select class="input b-sheet-file">${sheetOptionsHtml(b.defaultSheetFileId)}</select></label>
        </div>
        <div class="grid-3">
          <label class="field"><span>Report Domain (reportHost)</span><input class="input mono b-report" value="${esc(b.reportHost || '')}" placeholder="https://..." /></label>
          <label class="field"><span>Admin Domain (adminHost)</span><input class="input mono b-admin" value="${esc(b.adminHost || '')}" placeholder="https://..." /></label>
          <label class="field"><span>Spreadsheet ID trực tiếp (đồng bộ 2 chiều)</span><input class="input mono b-sheet-id" value="${esc(b.defaultSheetId || '')}" placeholder="123h_LEG..." /></label>
        </div>
        <div class="grid-3">
          <label class="field"><span>Branch Code Admin</span><input class="input mono b-adminbranch" value="${esc(b.adminBranchCode || '')}" placeholder="Trống = dùng Select Code" /></label>
          <label class="field"><span>Ticket Prefix (CPBackend)</span><input class="input mono b-prefix" value="${esc(b.ticketPrefix || '')}" /></label>
          <label class="field"><span>Plus Ticket Prefix</span><input class="input mono b-plus" value="${esc(b.plusTicketPrefix || '')}" /></label>
        </div>`;

      const bind = (sel, key) => card.querySelector(sel).addEventListener('input', (e) => {
        cfg.brands[b.id][key] = e.target.value.trim();
        if (key === 'label') {
          renderDomScopeSelect();
          renderFlowEditor();
          renderSheets();
        }
      });
      bind('.b-label', 'label');
      bind('.b-select', 'selectCode');
      bind('.b-adminbranch', 'adminBranchCode');
      bind('.b-report', 'reportHost');
      bind('.b-admin', 'adminHost');
      bind('.b-prefix', 'ticketPrefix');
      bind('.b-plus', 'plusTicketPrefix');

      card.querySelector('.b-sheet-file').addEventListener('change', (e) => {
        const fid = e.target.value;
        b.defaultSheetFileId = fid;
        const found = cfg.sheets.find((s) => s.id === fid);
        if (found) {
          b.defaultSheetId = found.spreadsheetId || '';
          if (!found.brandId) found.brandId = b.id;
        } else {
          b.defaultSheetId = '';
        }
        renderBrands();
        renderSheets();
        renderOutputMapping();
      });

      card.querySelector('.b-sheet-id').addEventListener('input', (e) => {
        const sid = e.target.value.trim();
        b.defaultSheetId = sid;
        let found = b.defaultSheetFileId ? cfg.sheets.find((s) => s.id === b.defaultSheetFileId) : cfg.sheets.find((s) => s.brandId === b.id);
        if (found) {
          found.spreadsheetId = sid;
        } else if (sid) {
          const newId = `sheet_${b.id}_${Date.now().toString(36)}`;
          cfg.sheets.push({ id: newId, name: `Sheet ${b.label || b.id}`, spreadsheetId: sid, brandId: b.id, desc: '' });
          b.defaultSheetFileId = newId;
        }
        renderSheets();
        renderOutputMapping();
      });

      card.querySelector('.b-up').addEventListener('click', () => {
        if (bi <= 0) return;
        [cfg.brandOrder[bi - 1], cfg.brandOrder[bi]] = [cfg.brandOrder[bi], cfg.brandOrder[bi - 1]];
        renderAll();
      });
      card.querySelector('.b-down').addEventListener('click', () => {
        if (bi >= cfg.brandOrder.length - 1) return;
        [cfg.brandOrder[bi + 1], cfg.brandOrder[bi]] = [cfg.brandOrder[bi], cfg.brandOrder[bi + 1]];
        renderAll();
      });

      card.querySelector('.b-open-dom').addEventListener('click', () => {
        domScope = `BRAND:${b.id}`;
        renderDomScopeSelect();
        renderDomManager();
        document.querySelector('.nav-btn[data-tab="dom"]').click();
      });

      card.querySelector('.btn-del-brand').addEventListener('click', () => {
        if (cfg.brandOrder.length <= 1) return toast('Cần giữ lại ít nhất 1 Brand.', false);
        if (!confirm(`Xóa Brand "${b.label || b.id}"? Các ghi đè Flow/DOM của Brand này cũng sẽ bị gỡ.`)) return;
        delete cfg.brands[b.id];
        cfg.brandOrder = cfg.brandOrder.filter((x) => x !== b.id);
        if (domScope === `BRAND:${b.id}`) domScope = 'GLOBAL';
        if (selectedFlowBrand === b.id) selectedFlowBrand = 'DEFAULT';
        syncLocalIntegrity();
        renderAll();
      });

      wrap.appendChild(card);
    });

    $('cpbackend-url').value = cfg.cpbackendTicketsUrl || '';
    $('custom-domains-text').value = (cfg.customDomains || []).join('\n');
  }

  $('cpbackend-url').addEventListener('input', (e) => { cfg.cpbackendTicketsUrl = e.target.value.trim(); });
  $('custom-domains-text').addEventListener('input', (e) => { cfg.customDomains = splitLines(e.target.value); });

  $('btn-add-brand').addEventListener('click', () => {
    const id = prompt('Nhập mã ID cho Brand mới (vd: 999 hoặc VN01):');
    if (!id || !id.trim()) return;
    const cleanId = id.trim();
    if (cfg.brands[cleanId]) return toast('Mã Brand đã tồn tại!', false);
    const sheetId = `sheet_${cleanId}_${Date.now().toString(36)}`;
    cfg.sheets.push({ id: sheetId, name: `Sheet Brand ${cleanId}`, spreadsheetId: '', brandId: cleanId, desc: '' });
    cfg.brands[cleanId] = {
      id: cleanId, label: `Brand ${cleanId}`, selectCode: '', adminBranchCode: '',
      ticketPrefix: '', plusTicketPrefix: '', defaultSheetFileId: sheetId, defaultSheetId: '',
      reportHost: 'https://', adminHost: 'https://',
      selectors: {}
    };
    cfg.brandOrder.push(cleanId);
    renderAll();
    toast(`Đã thêm Brand ${cleanId} và tự động tạo File Sheet tương ứng.`);
  });

  $('btn-grant-domains').addEventListener('click', async () => {
    await ZIPAUTO_CONFIG.saveUserConfig(cfg);
    const origins = ZIPAUTO_CONFIG.getAllCustomMatchPatterns();
    if (!origins.length) return toast('Không có domain mở rộng nào cần cấp quyền.');
    chrome.permissions.request({ origins }, (granted) => {
      if (chrome.runtime.lastError) return toast('Lỗi cấp quyền: ' + chrome.runtime.lastError.message, false);
      if (!granted) return toast('Người dùng chưa chấp thuận quyền truy cập domain.', false);
      chrome.runtime.sendMessage({ action: 'SYNC_CUSTOM_DOMAINS' }, (res) => {
        toast(`Đã cấp quyền và kích hoạt ${(res && res.registered) || origins.length} domain mới!`);
      });
    });
  });

  // =========================================================================
  // TAB 2: QUẢN LÝ DOM & CSS SELECTOR ĐỦ 3 TẦNG
  // =========================================================================
  function renderSelectorKeyDatalist() {
    const dl = $('selector-keys-datalist');
    if (!dl) return;
    const keys = new Set(Object.keys(cfg.globalSelectors || {}));
    for (const b of Object.values(cfg.brands)) {
      if (b.selectors) Object.keys(b.selectors).forEach((k) => keys.add(k));
    }
    dl.innerHTML = Array.from(keys).map((k) => {
      const label = (cfg.globalSelectors && cfg.globalSelectors[k] && cfg.globalSelectors[k].label) || k;
      return `<option value="${esc(k)}">${esc(label)}</option>`;
    }).join('');
  }

  function renderDomScopeSelect() {
    const sel = $('dom-scope-select');
    if (!sel) return;
    const groups = [];
    groups.push(`<optgroup label="Tầng 3 — Toàn cục (Fallback mặc định)">
      <option value="GLOBAL" ${domScope === 'GLOBAL' ? 'selected' : ''}>🌐 Toàn cục (${Object.keys(cfg.globalSelectors || {}).length} DOM Keys)</option>
    </optgroup>`);

    const brandOpts = orderedBrands().map((b) => {
      const cnt = b.selectors ? Object.keys(b.selectors).length : 0;
      const val = `BRAND:${b.id}`;
      return `<option value="${esc(val)}" ${domScope === val ? 'selected' : ''}>🏷 Brand: ${esc(b.label || b.id)} (${cnt} ghi đè)</option>`;
    }).join('');
    groups.push(`<optgroup label="Tầng 2 — Ghi đè theo từng Brand">${brandOpts}</optgroup>`);

    const stepOpts = cfg.moduleOrder.map((mid) => {
      const m = cfg.modules[mid];
      if (!m) return '';
      const val = `STEP:${mid}`;
      const cnt = Array.isArray(m.steps) ? m.steps.length : 0;
      return `<option value="${esc(val)}" ${domScope === val ? 'selected' : ''}>⚡ [${esc(m.code || '—')}] ${esc(m.name)} (${cnt} bước)</option>`;
    }).join('');
    groups.push(`<optgroup label="Tầng 1 — Từng Bước trong Module / Flow">${stepOpts}</optgroup>`);

    sel.innerHTML = groups.join('');
  }

  function buildChainPreview(stepObj, key, brandId) {
    const items = [];
    const push = (sel, tier) => {
      const s = (sel || '').trim();
      if (s && !items.some((x) => x.sel === s)) items.push({ sel: s, tier });
    };
    if (stepObj) {
      push(stepObj.selector, 'Tầng 1: Step');
      (stepObj.backupSelectors || []).forEach((x) => push(x, 'Tầng 1: Step'));
    }
    if (key) {
      if (brandId && cfg.brands[brandId] && cfg.brands[brandId].selectors && cfg.brands[brandId].selectors[key]) {
        const be = cfg.brands[brandId].selectors[key];
        push(be.primary, `Tầng 2: Brand ${brandId}`);
        (be.backups || []).forEach((x) => push(x, `Tầng 2: Brand ${brandId}`));
      }
      const ge = cfg.globalSelectors && cfg.globalSelectors[key];
      if (ge) {
        push(ge.primary, 'Tầng 3: Toàn cục');
        (ge.backups || []).forEach((x) => push(x, 'Tầng 3: Toàn cục'));
      }
    }
    if (!items.length) return '<span class="muted">Chưa có CSS Selector nào.</span>';
    return '<span>Chuỗi Fallback thực tế:</span>' + items
      .map((it) => `<span class="chain-chip" title="${esc(it.tier)}">${esc(it.sel)}</span>`)
      .join('<span class="chain-arrow">→</span>');
  }

  function renderDomManager() {
    const wrap = $('dom-list');
    if (!wrap) return;
    wrap.innerHTML = '';
    if (!cfg.globalSelectors) cfg.globalSelectors = {};

    const q = ($('dom-search').value || '').trim().toLowerCase();
    const catFilter = $('dom-cat-filter').value || '';
    const hint = $('dom-scope-hint');

    if (domScope.startsWith('STEP:')) {
      const modId = domScope.slice(5);
      const m = cfg.modules[modId];
      if (!m) { wrap.innerHTML = '<div class="empty-state">Module không tồn tại.</div>'; return; }
      const steps = Array.isArray(m.steps) ? m.steps : [];
      if (hint) {
        hint.innerHTML = `Đang chỉnh sửa <strong>Tầng 1 (Step)</strong> của Module <strong>${esc(m.name)}</strong>. Mọi chỉnh sửa CSS Selector tại đây ưu tiên cao nhất, sau đó tự rơi về Brand (Tầng 2) và Toàn cục (Tầng 3) qua <code>Selector Key</code>.`;
      }

      let rendered = 0;
      steps.forEach((s, si) => {
        const hay = `${s.name || ''} ${s.note || ''} ${s.type || ''} ${s.selector || ''} ${s.selectorKey || ''} ${(s.backupSelectors || []).join(' ')}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        rendered++;

        const card = document.createElement('div');
        card.className = 'dom-card has-override';
        card.innerHTML = `
          <div class="dom-card-head">
            <div class="dom-badges">
              <span class="step-num">#${si + 1}</span>
              <strong>${esc(s.name || s.note || s.type)}</strong>
              <span class="badge tier-step">Tầng 1: Step (${esc(s.type)})</span>
            </div>
            <div class="btn-row">
              <button type="button" class="btn sm danger d-reset-step-dom" title="Khôi phục DOM bước này về mặc định">↺ Mặc định bước</button>
              <button type="button" class="btn sm d-up" ${si === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn sm d-down" ${si === steps.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="btn sm danger d-del-step">✕ Xóa bước</button>
              <button type="button" class="btn sm d-goto-flow">Mở trong Tab Flows →</button>
            </div>
          </div>
          <div class="grid-3">
            <label class="field"><span>CSS Selector Chính (Tầng 1)</span><input class="input mono ds-sel" value="${esc(s.selector || '')}" placeholder="#id, .class..." /></label>
            <label class="field"><span>DOM Selector Key (Kế thừa Tầng 2 → 3)</span><input class="input mono ds-key" list="selector-keys-datalist" value="${esc(s.selectorKey || '')}" placeholder="vd: brand_select, submit_btn" /></label>
            <label class="field"><span>Thuộc tính HTML</span><input class="input mono ds-attr" list="html-attr-list" value="${esc(s.attr || '')}" placeholder="innerText, value, href..." /></label>
          </div>
          <div class="grid-4">
            <label class="field"><span>Timeout (ms)</span><input type="number" class="input mono ds-to" value="${esc(s.timeout || 10000)}" min="0" /></label>
            <label class="field"><span>Chỉ số phần tử (nth)</span><input type="number" class="input mono ds-nth" value="${esc(s.nth || 0)}" min="0" /></label>
            <label class="field"><span>Điều kiện chờ (waitUntil)</span>
              <select class="input ds-wu">
                <option value="present" ${(s.waitUntil || 'present') === 'present' ? 'selected' : ''}>Có trong DOM (present)</option>
                <option value="visible" ${s.waitUntil === 'visible' ? 'selected' : ''}>Đang hiển thị (visible)</option>
                <option value="clickable" ${s.waitUntil === 'clickable' ? 'selected' : ''}>Có thể click (clickable)</option>
              </select>
            </label>
            <label class="check-field" style="margin-top:20px"><input type="checkbox" class="ds-vis" ${s.visibleOnly ? 'checked' : ''} /> Chỉ lấy phần tử hiển thị</label>
          </div>
          <label class="field">
            <span>Backup CSS Selectors cho Bước #${si + 1} (Tầng 1 — mỗi dòng 1 selector)</span>
            <textarea class="input mono ds-bak" rows="2">${esc((s.backupSelectors || []).join('\n'))}</textarea>
          </label>
          <div class="chain-preview">${buildChainPreview(s, s.selectorKey, cfg.brandOrder[0])}</div>`;

        const markCustom = () => { if (m.builtin) m.useCustomSteps = true; };
        const refresh = () => { card.querySelector('.chain-preview').innerHTML = buildChainPreview(s, s.selectorKey, cfg.brandOrder[0]); };

        const redraw = () => { markCustom(); renderDomScopeSelect(); renderDomManager(); renderFlowEditor(); };
        const move = (d) => { [steps[si], steps[si + d]] = [steps[si + d], steps[si]]; redraw(); };
        card.querySelector('.d-up').addEventListener('click', () => move(-1));
        card.querySelector('.d-down').addEventListener('click', () => move(1));
        card.querySelector('.d-del-step').addEventListener('click', () => {
          if (!confirm(`Xóa bước #${si + 1}?`)) return;
          steps.splice(si, 1); redraw();
        });
        card.querySelector('.ds-sel').addEventListener('input', (e) => { s.selector = e.target.value.trim(); markCustom(); refresh(); });
        card.querySelector('.ds-key').addEventListener('input', (e) => { s.selectorKey = e.target.value.trim(); markCustom(); refresh(); });
        card.querySelector('.ds-attr').addEventListener('input', (e) => { s.attr = e.target.value.trim(); markCustom(); });
        card.querySelector('.ds-to').addEventListener('input', (e) => { s.timeout = Number(e.target.value) || 0; markCustom(); });
        card.querySelector('.ds-nth').addEventListener('input', (e) => { s.nth = Number(e.target.value) || 0; markCustom(); });
        card.querySelector('.ds-wu').addEventListener('change', (e) => { s.waitUntil = e.target.value; markCustom(); });
        card.querySelector('.ds-vis').addEventListener('change', (e) => { s.visibleOnly = e.target.checked; markCustom(); });
        card.querySelector('.ds-bak').addEventListener('input', (e) => { s.backupSelectors = splitLines(e.target.value); markCustom(); refresh(); });
        card.querySelector('.d-reset-step-dom').addEventListener('click', () => {
          const defMod = ZIPAUTO_CONFIG.DEFAULTS.MODULES[modId];
          const defStep = defMod && Array.isArray(defMod.steps) ? defMod.steps[si] : null;
          if (!defStep) return toast('Bước này không có cấu hình mặc định gốc.', false);
          Object.assign(s, {
            selector: defStep.selector || '',
            selectorKey: defStep.selectorKey || '',
            backupSelectors: JSON.parse(JSON.stringify(defStep.backupSelectors || [])),
            timeout: defStep.timeout || 10000,
            attr: defStep.attr || '',
            nth: defStep.nth || 0,
            visibleOnly: !!defStep.visibleOnly,
            waitUntil: defStep.waitUntil || 'present'
          });
          renderDomManager();
          toast(`Đã khôi phục DOM mặc định cho Bước #${si + 1}.`);
        });
        card.querySelector('.d-goto-flow').addEventListener('click', () => {
          selectedFlowId = modId;
          selectedFlowBrand = 'DEFAULT';
          renderFlowsList();
          renderFlowEditor();
          document.querySelector('.nav-btn[data-tab="flows"]').click();
        });
        wrap.appendChild(card);
      });

      if (!rendered) wrap.innerHTML = '<div class="empty-state">Module này chưa có bước nào khớp bộ lọc.</div>';
      return;
    }

    const isGlobal = domScope === 'GLOBAL';
    const brandId = isGlobal ? null : domScope.slice(6);
    const brandObj = brandId ? cfg.brands[brandId] : null;
    if (brandObj && !brandObj.selectors) brandObj.selectors = {};

    if (hint) {
      hint.innerHTML = isGlobal
        ? `Đang chỉnh sửa <strong>Tầng 3 (Toàn cục)</strong> — chứa toàn bộ <strong>${Object.keys(cfg.globalSelectors).length}</strong> DOM Selector của ZIPAUTO Studio.`
        : `Đang chỉnh sửa <strong>Tầng 2 — Ghi đè cho Brand "${esc(brandObj.label || brandObj.id)}"</strong>. Chỉ những Key bật ghi đè mới chạy ưu tiên trước Tầng Toàn cục.`;
    }

    const allKeys = new Set(Object.keys(cfg.globalSelectors));
    if (brandObj && brandObj.selectors) Object.keys(brandObj.selectors).forEach((k) => allKeys.add(k));

    let rendered = 0;
    for (const key of Array.from(allKeys)) {
      const gEntry = cfg.globalSelectors[key] || { label: key, category: 'custom', primary: '', backups: [], timeout: 10000, attr: '', visibleOnly: false, nth: 0 };
      const bEntry = brandObj && brandObj.selectors[key] ? brandObj.selectors[key] : null;
      const activeEntry = isGlobal ? gEntry : (bEntry || gEntry);
      const cat = gEntry.category || 'custom';

      if (catFilter && cat !== catFilter) continue;
      if (q) {
        const hay = `${key} ${gEntry.label || ''} ${activeEntry.primary || ''} ${(activeEntry.backups || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      rendered++;
      const card = document.createElement('div');
      card.className = `dom-card${!isGlobal && bEntry ? ' has-override' : ''}`;
      const tierBadge = isGlobal
        ? '<span class="badge tier-global">Tầng 3: Toàn cục</span>'
        : (bEntry ? '<span class="badge tier-brand">Tầng 2: Đang ghi đè Brand</span>' : '<span class="badge">Đang kế thừa Toàn cục</span>');

      card.innerHTML = `
        <div class="dom-card-head">
          <div class="dom-badges">
            <strong class="mono">${esc(key)}</strong>
            ${tierBadge}
            <span class="badge">${esc(cat)}</span>
          </div>
          <div class="btn-row">
            ${!isGlobal && !bEntry ? '<button type="button" class="btn sm primary d-enable-ovr">+ Ghi đè cho Brand này</button>' : ''}
            ${!isGlobal && bEntry ? '<button type="button" class="btn sm danger d-clear-ovr">↺ Bỏ ghi đè</button>' : ''}
            ${isGlobal && ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS[key] ? '<button type="button" class="btn sm d-reset-key" title="Khôi phục DOM Key này về mặc định">↺ Mặc định</button>' : ''}
            ${isGlobal ? '<button type="button" class="btn sm danger d-del-key">✕ Xóa Key</button>' : ''}
          </div>
        </div>

        <div class="grid-3">
          <label class="field"><span>Tên mô tả phần tử</span><input class="input d-label" value="${esc(gEntry.label || key)}" ${!isGlobal ? 'disabled' : ''} /></label>
          <label class="field"><span>Nhóm phần tử</span>
            <select class="input d-cat" ${!isGlobal ? 'disabled' : ''}>
              <option value="select2" ${cat === 'select2' ? 'selected' : ''}>Select2 / Brand / Provider</option>
              <option value="form" ${cat === 'form' ? 'selected' : ''}>Form / Ngày / Nút</option>
              <option value="table" ${cat === 'table' ? 'selected' : ''}>Bảng &amp; Trạng thái tải</option>
              <option value="security" ${cat === 'security' ? 'selected' : ''}>Bảo mật / Phiên / OTP</option>
              <option value="modules" ${cat === 'modules' ? 'selected' : ''}>Các Module Nghiệp Vụ (01–16)</option>
              <option value="custom_data" ${cat === 'custom_data' ? 'selected' : ''}>Module 13 (Custom Data)</option>
              <option value="custom" ${cat === 'custom' ? 'selected' : ''}>Tùy biến (Custom)</option>
            </select>
          </label>
          <label class="field"><span>CSS Selector Chính ${isGlobal ? '(Tầng 3)' : '(Tầng 2 - Brand)'}</span><input class="input mono d-pri" value="${esc(activeEntry.primary || '')}" ${!isGlobal && !bEntry ? 'disabled' : ''} /></label>
        </div>

        <details class="step-deep" ${(isGlobal || bEntry) ? 'open' : ''}>
          <summary>⚙ Tùy chỉnh sâu: Backup Selectors, Timeout, Thuộc tính HTML, nth &amp; visibleOnly</summary>
          <div class="grid-4" style="margin-bottom:8px">
            <label class="field"><span>Timeout mặc định (ms)</span><input type="number" class="input mono d-timeout" value="${esc(activeEntry.timeout != null ? activeEntry.timeout : 10000)}" min="0" ${!isGlobal && !bEntry ? 'disabled' : ''} /></label>
            <label class="field"><span>Thuộc tính HTML</span><input class="input mono d-attr" list="html-attr-list" value="${esc(activeEntry.attr || '')}" placeholder="innerText, value, href..." ${!isGlobal && !bEntry ? 'disabled' : ''} /></label>
            <label class="field"><span>Chỉ số phần tử (nth)</span><input type="number" class="input mono d-nth" value="${esc(activeEntry.nth || 0)}" min="0" ${!isGlobal && !bEntry ? 'disabled' : ''} /></label>
            <label class="check-field" style="margin-top:20px"><input type="checkbox" class="d-vis" ${activeEntry.visibleOnly ? 'checked' : ''} ${!isGlobal && !bEntry ? 'disabled' : ''} /> Chỉ lấy phần tử hiển thị</label>
          </div>
          <span class="muted">Nhận diện select mục tiêu</span>
          <div class="grid-3" style="margin-bottom:8px"><label class="field"><span>Thuộc tính name</span><input class="input mono d-mname" value="${esc(activeEntry.matchName || '')}" placeholder="vd: branch" ${!isGlobal && !bEntry ? 'disabled' : ''}/></label><label class="field"><span>Option mặc định (value hoặc chữ)</span><input class="input mono d-mopt" value="${esc(activeEntry.matchOption || '')}" placeholder="vd: AC183423" ${!isGlobal && !bEntry ? 'disabled' : ''}/></label><label class="field"><span>Placeholder</span><input class="input mono d-mph" value="${esc(activeEntry.matchPlaceholder || '')}" placeholder="vd: Aff Id" ${!isGlobal && !bEntry ? 'disabled' : ''}/></label></div>
          <label class="field">
            <span>Backup CSS Selectors (mỗi dòng 1 selector)</span>
            <textarea class="input mono d-bak" rows="2" ${!isGlobal && !bEntry ? 'disabled' : ''}>${esc((activeEntry.backups || []).join('\n'))}</textarea>
          </label>
        </details>

        <div class="chain-preview">${buildChainPreview(null, key, brandId)}</div>`;

      const refreshPreview = () => { card.querySelector('.chain-preview').innerHTML = buildChainPreview(null, key, brandId); };

      if (isGlobal) {
        card.querySelector('.d-label').addEventListener('input', (e) => { gEntry.label = e.target.value; renderSelectorKeyDatalist(); });
        card.querySelector('.d-cat').addEventListener('change', (e) => { gEntry.category = e.target.value; });
        const btnResetKey = card.querySelector('.d-reset-key');
        if (btnResetKey) btnResetKey.addEventListener('click', () => {
          const defEntry = ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS[key];
          if (!defEntry) return;
          cfg.globalSelectors[key] = JSON.parse(JSON.stringify(defEntry));
          renderDomManager();
          toast(`Đã khôi phục DOM Key "${key}" về mặc định.`);
        });
        card.querySelector('.d-del-key').addEventListener('click', () => {
          if (!confirm(`Xóa DOM Key "${key}"?`)) return;
          delete cfg.globalSelectors[key];
          cfg.deletedSelectors = [...new Set([...(cfg.deletedSelectors || []), key])];
          renderDomScopeSelect(); renderDomManager();
        });
      } else {
        const btnEn = card.querySelector('.d-enable-ovr');
        if (btnEn) btnEn.addEventListener('click', () => {
          brandObj.selectors[key] = {
            primary: gEntry.primary || '', backups: [...(gEntry.backups || [])],
            timeout: gEntry.timeout != null ? gEntry.timeout : 10000,
            attr: gEntry.attr || '', visibleOnly: !!gEntry.visibleOnly, nth: gEntry.nth || 0,
            matchName: gEntry.matchName || '', matchOption: gEntry.matchOption || '', matchPlaceholder: gEntry.matchPlaceholder || ''
          };
          renderBrands(); renderDomScopeSelect(); renderDomManager();
        });
        const btnClr = card.querySelector('.d-clear-ovr');
        if (btnClr) btnClr.addEventListener('click', () => {
          delete brandObj.selectors[key];
          renderBrands(); renderDomScopeSelect(); renderDomManager();
        });
      }

      if (isGlobal || bEntry) {
        const target = isGlobal ? gEntry : bEntry;
        [['.d-mname', 'matchName'], ['.d-mopt', 'matchOption'], ['.d-mph', 'matchPlaceholder']].forEach(([c, k]) =>
          card.querySelector(c).addEventListener('input', (e) => { target[k] = e.target.value.trim(); }));
        card.querySelector('.d-pri').addEventListener('input', (e) => { target.primary = e.target.value.trim(); refreshPreview(); });
        card.querySelector('.d-bak').addEventListener('input', (e) => { target.backups = splitLines(e.target.value); refreshPreview(); });
        card.querySelector('.d-timeout').addEventListener('input', (e) => { target.timeout = Number(e.target.value) || 0; });
        card.querySelector('.d-attr').addEventListener('input', (e) => { target.attr = e.target.value.trim(); });
        card.querySelector('.d-nth').addEventListener('input', (e) => { target.nth = Number(e.target.value) || 0; });
        card.querySelector('.d-vis').addEventListener('change', (e) => { target.visibleOnly = e.target.checked; });
      }
      wrap.appendChild(card);
    }

    if (!rendered) wrap.innerHTML = '<div class="empty-state">Không tìm thấy DOM Key nào khớp bộ lọc.</div>';
    renderSelectorKeyDatalist();
  }

  $('dom-scope-select').addEventListener('change', (e) => { domScope = e.target.value; renderDomManager(); });
  $('dom-search').addEventListener('input', renderDomManager);
  $('dom-cat-filter').addEventListener('change', renderDomManager);

  $('btn-add-dom-key').addEventListener('click', () => {
    const key = prompt('Nhập mã DOM Key mới (vd: brand_select, custom_btn):');
    if (!key || !key.trim()) return;
    const clean = key.trim().replace(/\s+/g, '_');
    if (!cfg.globalSelectors) cfg.globalSelectors = {};
    cfg.deletedSelectors = (cfg.deletedSelectors || []).filter((k) => k !== clean);
    if (!cfg.globalSelectors[clean]) {
      cfg.globalSelectors[clean] = { label: clean, category: 'custom', primary: '', backups: [], timeout: 10000, attr: '', visibleOnly: false, nth: 0 };
    }
    if (domScope.startsWith('BRAND:')) {
      const bid = domScope.slice(6);
      if (cfg.brands[bid]) {
        if (!cfg.brands[bid].selectors) cfg.brands[bid].selectors = {};
        cfg.brands[bid].selectors[clean] = { primary: '', backups: [], timeout: 10000, attr: '', visibleOnly: false, nth: 0 };
      }
      renderBrands();
    }
    renderDomScopeSelect();
    renderDomManager();
    toast(`Đã thêm DOM Key "${clean}".`);
  });

  $('btn-reset-all-dom').addEventListener('click', () => {
    if (domScope === 'GLOBAL') {
      if (!confirm('Khôi phục toàn bộ DOM Tầng 3 (Toàn cục) về mặc định ZIPAUTO Studio?')) return;
      cfg.globalSelectors = JSON.parse(JSON.stringify(ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS));
      cfg.deletedSelectors = [];
      renderDomScopeSelect();
      renderDomManager();
      toast('Đã khôi phục toàn bộ DOM Toàn cục về mặc định.');
    } else if (domScope.startsWith('BRAND:')) {
      const bid = domScope.slice(6);
      const b = cfg.brands[bid];
      if (!b) return;
      if (!confirm(`Xóa toàn bộ ghi đè DOM Tầng 2 của Brand "${b.label || bid}" để dùng lại mặc định Toàn cục?`)) return;
      b.selectors = {};
      renderBrands();
      renderDomScopeSelect();
      renderDomManager();
      toast(`Đã khôi phục DOM Brand "${b.label || bid}" về mặc định Toàn cục.`);
    } else if (domScope.startsWith('STEP:')) {
      const modId = domScope.slice(5);
      const defMod = ZIPAUTO_CONFIG.DEFAULTS.MODULES[modId];
      if (!defMod) return toast('Flow tùy biến này không có bộ bước mặc định gốc.', false);
      if (!confirm(`Khôi phục toàn bộ DOM & bước Tầng 1 của "${cfg.modules[modId].name}" về mặc định?`)) return;
      cfg.modules[modId].steps = JSON.parse(JSON.stringify(defMod.steps || []));
      cfg.modules[modId].useCustomSteps = false;
      renderDomScopeSelect();
      renderDomManager();
      renderFlowEditor();
      toast(`Đã khôi phục DOM & các bước của "${cfg.modules[modId].name}" về mặc định.`);
    }
  });

  $('btn-seed-dom-presets').addEventListener('click', () => {
    const defaults = ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS;
    if (!cfg.globalSelectors) cfg.globalSelectors = {};
    let added = 0;
    cfg.deletedSelectors = [];
    for (const [k, v] of Object.entries(defaults)) {
      if (!cfg.globalSelectors[k]) {
        cfg.globalSelectors[k] = JSON.parse(JSON.stringify(v));
        added++;
      }
    }
    renderDomScopeSelect();
    renderDomManager();
    toast(added ? `Đã nạp bổ sung ${added} DOM Key chuẩn của ZIPAUTO Studio.` : 'Đã có đầy đủ toàn bộ DOM Key chuẩn.');
  });

  // =========================================================================
  // TAB 3: FLOWS, URL, PATH, QUERY & STEPS
  // =========================================================================
  const STEP_TYPES = [
    { v: 'wait', l: 'Chờ (wait selector / ổn định / ms)' },
    { v: 'click', l: 'Click phần tử (CSS selector)' },
    { v: 'click_radio', l: 'Chọn Radio button (click_radio)' },
    { v: 'fill_input', l: 'Điền ô input (CSS selector + giá trị)' },
    { v: 'select_brand', l: 'Chọn Brand tự động (Multiselect/Select2)' },
    { v: 'select_provider', l: 'Chọn / Xóa Provider (Select2)' },
    { v: 'select_option', l: 'Chọn giá trị thẻ <select> (Native)' },
    { v: 'fill_date', l: 'Điền ngày tự động (Range / Single / From-To)' },
    { v: 'submit', l: 'Bấm nút Submit / Tìm kiếm' },
    { v: 'pause_user', l: 'Tạm dừng chờ người dùng xác nhận' },
    { v: 'extract_table', l: 'Trích xuất bảng <table>' },
    { v: 'extract_selector', l: 'Trích xuất theo CSS selector' },
    { v: 'navigate', l: 'Điều hướng tới URL mới' }
  ];

  function renderStepSpecificFields(s) {
    switch (s.type) {
      case 'click':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết hành động Click</div>
            <div class="grid-3">
              <label class="field"><span>Kiểu Click</span>
                <select class="input sp-clickmode">
                  <option value="native" ${(s.clickMode || 'native') === 'native' ? 'selected' : ''}>Native .click()</option>
                  <option value="mouse" ${s.clickMode === 'mouse' ? 'selected' : ''}>MouseEvent (mousedown/up/click)</option>
                  <option value="jquery" ${s.clickMode === 'jquery' ? 'selected' : ''}>jQuery trigger('click')</option>
                </select>
              </label>
              <label class="check-field" style="margin-top:20px"><input type="checkbox" class="sp-unlock" ${s.unlockDisabled ? 'checked' : ''} /> Tự gỡ disabled trước khi click</label>
              <label class="check-field" style="margin-top:20px"><input type="checkbox" class="sp-scroll" ${s.scrollIntoView ? 'checked' : ''} /> Cuộn tới phần tử trước</label>
            </div>
          </div>`;
      case 'fill_input':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết điền ô Input</div>
            <div class="grid-2">
              <label class="check-field"><input type="checkbox" class="sp-clear" ${s.clearFirst !== false ? 'checked' : ''} /> Xóa trắng giá trị cũ trước khi điền</label>
              <label class="check-field"><input type="checkbox" class="sp-enter" ${s.pressEnter ? 'checked' : ''} /> Nhấn phím Enter sau khi điền</label>
            </div>
          </div>`;
      case 'select_brand':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết chọn Brand Dropdown</div>
            <div class="grid-3">
              <label class="field"><span>Loại Dropdown</span>
                <select class="input sp-ddmode">
                  <option value="auto" ${(s.dropdownMode || 'auto') === 'auto' ? 'selected' : ''}>Tự động nhận diện (Khuyên dùng)</option>
                  <option value="multiselect" ${s.dropdownMode === 'multiselect' ? 'selected' : ''}>Custom Multiselect (.multiselect-dropdown)</option>
                  <option value="select2" ${s.dropdownMode === 'select2' ? 'selected' : ''}>Select2 truyền thống</option>
                  <option value="admin" ${s.dropdownMode === 'admin' ? 'selected' : ''}>Admin &lt;select&gt; + Select2 (brand_select_admin)</option>
                  <option value="native" ${s.dropdownMode === 'native' ? 'selected' : ''}>Thẻ &lt;select&gt; chuẩn HTML</option>
                </select>
              </label>
              <label class="check-field" style="margin-top:20px"><input type="checkbox" class="sp-cleartags" ${s.clearExistingTags !== false ? 'checked' : ''} /> Bỏ chọn tag Brand cũ đang gắn sẵn</label>
              <label class="check-field" style="margin-top:20px"><input type="checkbox" class="sp-exact" ${s.exactMatch ? 'checked' : ''} /> Khớp chính xác 100% tên Brand</label>
            </div>
          </div>`;
      case 'select_provider':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết chọn Provider / Sảnh (Select2)</div>
            <label class="check-field"><input type="checkbox" class="sp-clearprov" ${s.clearProvider ? 'checked' : ''} /> Xóa Provider đang chọn (để trống ô Giá trị = chọn Tất cả)</label>
          </div>`;
      case 'select_option':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết chọn thẻ &lt;select&gt;</div>
            <label class="field" style="max-width:280px"><span>Khớp giá trị theo</span>
              <select class="input sp-matchby">
                <option value="text" ${(s.matchBy || 'text') === 'text' ? 'selected' : ''}>Văn bản hiển thị (text)</option>
                <option value="value" ${s.matchBy === 'value' ? 'selected' : ''}>Thuộc tính value</option>
              </select>
            </label>
          </div>`;
      case 'fill_date': {
        const dm = s.dateMode || (s.single ? 'single' : 'range');
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết điền Ngày</div>
            <div class="grid-4">
              <label class="field"><span>Chế độ ngày</span>
                <select class="input sp-datemode">
                  <option value="range" ${dm === 'range' ? 'selected' : ''}>Khoảng ngày (date_range)</option>
                  <option value="single" ${dm === 'single' ? 'selected' : ''}>1 ngày đơn (single)</option>
                  <option value="from_to" ${dm === 'from_to' ? 'selected' : ''}>Cặp ô Từ/Đến (FROM_TO)</option>
                </select>
              </label>
              <label class="field"><span>Selector ô Từ (nếu FROM_TO)</span><input class="input mono sp-fromsel" value="${esc(s.fromSelector || '')}" placeholder="#from_by_date" /></label>
              <label class="field"><span>Selector ô Đến (nếu FROM_TO)</span><input class="input mono sp-tosel" value="${esc(s.toSelector || '')}" placeholder="#to_by_date" /></label>
              <label class="check-field" style="margin-top:20px"><input type="checkbox" class="sp-dateonly" ${s.dateOnly ? 'checked' : ''} /> Chỉ ngày (bỏ 00:00)</label>
            </div>
          </div>`;
      }
      case 'submit':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết Submit</div>
            <div class="grid-2">
              <label class="check-field"><input type="checkbox" class="sp-wide" ${s.wide ? 'checked' : ''} /> Tìm mở rộng trên toàn trang (wide)</label>
              <label class="check-field"><input type="checkbox" class="sp-unlock" ${s.unlockDisabled !== false ? 'checked' : ''} /> Tự gỡ khóa nút / overlay đơ CRM</label>
            </div>
          </div>`;
      case 'wait':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết chế độ Chờ</div>
            <label class="field" style="max-width:340px"><span>Kiểu chờ</span>
              <select class="input sp-waitmode">
                <option value="appear" ${(s.waitMode || 'appear') === 'appear' ? 'selected' : ''}>Chờ phần tử xuất hiện (appear)</option>
                <option value="disappear" ${s.waitMode === 'disappear' ? 'selected' : ''}>Chờ phần tử/loading biến mất (disappear)</option>
                <option value="table_settled" ${s.waitMode === 'table_settled' ? 'selected' : ''}>Chờ bảng tải xong &amp; ổn định</option>
                <option value="fixed" ${s.waitMode === 'fixed' ? 'selected' : ''}>Chỉ ngủ cố định theo Delay sau (fixed)</option>
              </select>
            </label>
          </div>`;
      case 'pause_user':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết Tạm dừng chờ người dùng</div>
            <div class="grid-2">
              <label class="field"><span>Màu cảnh báo HUD</span>
                <select class="input sp-tone">
                  <option value="amber" ${(s.tone || 'amber') === 'amber' ? 'selected' : ''}>Vàng (Xác nhận thường)</option>
                  <option value="red" ${s.tone === 'red' ? 'selected' : ''}>Đỏ (Cần thao tác bảo mật / Passkey)</option>
                  <option value="blue" ${s.tone === 'blue' ? 'selected' : ''}>Xanh (Thông tin)</option>
                </select>
              </label>
              <label class="field"><span>Tự tiếp tục nếu thấy Selector này (tùy chọn)</span><input class="input mono sp-autoresume" value="${esc(s.autoResumeSelector || '')}" placeholder="vd: table tbody tr td" /></label>
            </div>
          </div>`;
      case 'extract_table':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết Trích xuất Bảng</div>
            <div class="grid-4">
              <label class="field"><span>Bỏ N dòng đầu</span><input type="number" class="input mono sp-skip" value="${esc(s.skipRows || 0)}" min="0" /></label>
              <label class="field"><span>Bỏ N dòng cuối</span><input type="number" class="input mono sp-skiplast" value="${esc(s.skipLastRows || 0)}" min="0" /></label>
              <label class="field"><span>Chỉ lấy cột (vd: 0,1,4)</span><input class="input mono sp-cols" value="${esc(Array.isArray(s.cols) ? s.cols.join(', ') : (s.cols || ''))}" placeholder="Trống = tất cả" /></label>
              <div style="display:flex;flex-direction:column;gap:6px;justify-content:center;padding-top:14px">
                <label class="check-field"><input type="checkbox" class="sp-reveal" ${s.revealCopy ? 'checked' : ''} /> Bóc copyToClipboard</label>
                <label class="check-field"><input type="checkbox" class="sp-footer" ${s.includeFooter ? 'checked' : ''} /> Lấy cả dòng tfoot</label>
              </div>
            </div>
            <div class="grid-3" style="margin-top:8px">
              <label class="field"><span>Nhãn chèn cột đầu (rowPrefix)</span><input class="input mono sp-rowprefix" value="${esc(s.rowPrefix || '')}" placeholder="vd: Tong Mua, Internal Ban, Nạp..." /></label>
              <label class="field"><span>Lọc dòng theo cột (index từ 0)</span><input type="number" class="input mono sp-filtercol" value="${esc(s.filterCol != null ? s.filterCol : 0)}" min="0" /></label>
              <label class="field"><span>Chỉ giữ dòng chứa từ khóa (ngăn cách |)</span><input class="input mono sp-filtercontains" value="${esc(s.filterContains || '')}" placeholder="vd: nổ hũ|jackpot" /></label>
            </div>
          </div>`;
      case 'extract_selector':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết Trích xuất CSS Selector</div>
            <div class="grid-4">
              <label class="field"><span>Chế độ lấy</span>
                <select class="input sp-exmode">
                  <option value="all" ${(s.extractMode || 'all') === 'all' ? 'selected' : ''}>Tất cả phần tử khớp (all)</option>
                  <option value="single" ${s.extractMode === 'single' ? 'selected' : ''}>Chỉ 1 phần tử (single + nth)</option>
                </select>
              </label>
              <label class="field"><span>Lọc Regex (tùy chọn)</span><input class="input mono sp-regex" value="${esc(s.regex || '')}" placeholder="vd: ([\\d,.]+)" /></label>
              <label class="field"><span>Nối thành 1 ô bằng</span><input class="input mono sp-join" value="${esc(s.joinWith || '')}" placeholder="Trống = nhiều cột" /></label>
              <label class="field"><span>Giá trị mặc định nếu rỗng</span><input class="input mono sp-defval" value="${esc(s.defaultValue || '')}" placeholder="vd: 0" /></label>
            </div>
            <label class="field" style="margin-top:8px;max-width:340px"><span>Nhãn chèn cột đầu (rowPrefix, tùy chọn)</span><input class="input mono sp-rowprefix" value="${esc(s.rowPrefix || '')}" placeholder="vd: UID_Info" /></label>
          </div>`;
      case 'navigate':
        return `
          <div class="step-subbox">
            <div class="step-subbox-title">Chi tiết Điều hướng</div>
            <label class="check-field"><input type="checkbox" class="sp-onlydiff" ${s.onlyIfDifferent !== false ? 'checked' : ''} /> Chỉ chuyển trang nếu URL hiện tại khác URL đích</label>
          </div>`;
      default:
        return '';
    }
  }

  function bindStepSpecificFields(card, s, markCustom) {
    const on = (sel, ev, fn) => { const el = card.querySelector(sel); if (el) el.addEventListener(ev, (e) => { fn(e); markCustom(); }); };
    on('.sp-clickmode', 'change', (e) => { s.clickMode = e.target.value; });
    on('.sp-unlock', 'change', (e) => { s.unlockDisabled = e.target.checked; });
    on('.sp-scroll', 'change', (e) => { s.scrollIntoView = e.target.checked; });
    on('.sp-clear', 'change', (e) => { s.clearFirst = e.target.checked; });
    on('.sp-enter', 'change', (e) => { s.pressEnter = e.target.checked; });
    on('.sp-ddmode', 'change', (e) => {
      s.dropdownMode = e.target.value;
      if (s.dropdownMode === 'admin') s.selectorKey = 'brand_select_admin';
      else if (s.selectorKey === 'brand_select_admin') s.selectorKey = 'brand_select';
      const k = card.querySelector('.s-selkey'); if (k) k.value = s.selectorKey || '';
    });
    on('.sp-cleartags', 'change', (e) => { s.clearExistingTags = e.target.checked; });
    on('.sp-exact', 'change', (e) => { s.exactMatch = e.target.checked; });
    on('.sp-clearprov', 'change', (e) => { s.clearProvider = e.target.checked; });
    on('.sp-matchby', 'change', (e) => { s.matchBy = e.target.value; });
    on('.sp-datemode', 'change', (e) => { s.dateMode = e.target.value; s.single = e.target.value === 'single'; });
    on('.sp-fromsel', 'input', (e) => { s.fromSelector = e.target.value.trim(); });
    on('.sp-tosel', 'input', (e) => { s.toSelector = e.target.value.trim(); });
    on('.sp-dateonly', 'change', (e) => { s.dateOnly = e.target.checked; });
    on('.sp-wide', 'change', (e) => { s.wide = e.target.checked; });
    on('.sp-waitmode', 'change', (e) => { s.waitMode = e.target.value; });
    on('.sp-tone', 'change', (e) => { s.tone = e.target.value; });
    on('.sp-autoresume', 'input', (e) => { s.autoResumeSelector = e.target.value.trim(); });
    on('.sp-skip', 'input', (e) => { s.skipRows = Number(e.target.value) || 0; });
    on('.sp-skiplast', 'input', (e) => { s.skipLastRows = Number(e.target.value) || 0; });
    on('.sp-cols', 'input', (e) => { s.cols = e.target.value.trim(); });
    on('.sp-reveal', 'change', (e) => { s.revealCopy = e.target.checked; });
    on('.sp-footer', 'change', (e) => { s.includeFooter = e.target.checked; });
    on('.sp-rowprefix', 'input', (e) => { s.rowPrefix = e.target.value.trim(); });
    on('.sp-filtercol', 'input', (e) => { s.filterCol = Number(e.target.value) || 0; });
    on('.sp-filtercontains', 'input', (e) => { s.filterContains = e.target.value.trim(); });
    on('.sp-exmode', 'change', (e) => { s.extractMode = e.target.value; });
    on('.sp-regex', 'input', (e) => { s.regex = e.target.value; });
    on('.sp-join', 'input', (e) => { s.joinWith = e.target.value; });
    on('.sp-defval', 'input', (e) => { s.defaultValue = e.target.value; });
    on('.sp-onlydiff', 'change', (e) => { s.onlyIfDifferent = e.target.checked; });
  }

  function renderFlowsList() {
    const list = $('flows-list');
    list.innerHTML = '';
    const q = ($('flow-filter').value || '').trim().toLowerCase();

    cfg.moduleOrder.forEach((id) => {
      const m = cfg.modules[id];
      if (!m) return;
      if (q && !`${m.code || ''} ${m.name || ''} ${m.path || ''} ${m.sheet || ''}`.toLowerCase().includes(q)) return;
      const ovCnt = m.brandOverrides ? Object.keys(m.brandOverrides).length : 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `flow-item${id === selectedFlowId ? ' active' : ''}${m.disabled ? ' is-disabled' : ''}`;
      btn.innerHTML = `
        <span class="code">${esc(m.code || '—')}</span>
        <span class="title">${esc(m.name || id)}</span>
        ${ovCnt ? `<span class="pill" title="Có ${ovCnt} Brand ghi đè">${ovCnt}B</span>` : ''}
        <span class="pill">${m.builtin ? 'Core' : 'Custom'}</span>`;
      btn.addEventListener('click', () => {
        selectedFlowId = id;
        selectedFlowBrand = 'DEFAULT';
        renderFlowsList();
        renderFlowEditor();
      });
      list.appendChild(btn);
    });
  }

  function renderFlowEditor() {
    const box = $('flow-editor');
    const baseMod = selectedFlowId && cfg.modules[selectedFlowId];
    if (!baseMod) {
      box.innerHTML = '<div class="empty-state">Chọn một Module/Flow bên trái để chỉnh sửa.</div>';
      return;
    }
    if (!baseMod.brandOverrides) baseMod.brandOverrides = {};

    const isBrandScope = selectedFlowBrand !== 'DEFAULT' && !!cfg.brands[selectedFlowBrand];
    const hasBrandOv = isBrandScope && !!baseMod.brandOverrides[selectedFlowBrand];
    const target = hasBrandOv ? baseMod.brandOverrides[selectedFlowBrand] : baseMod;

    const idx = cfg.moduleOrder.indexOf(selectedFlowId);
    const queries = Array.isArray(target.query) ? target.query : [];
    const steps = Array.isArray(target.steps) ? target.steps : [];

    const scopeOptions = [
      `<option value="DEFAULT" ${!isBrandScope ? 'selected' : ''}>🌐 Cấu hình Mặc định (Áp dụng mọi Brand)</option>`,
      ...orderedBrands().map((b) => {
        const has = !!baseMod.brandOverrides[b.id];
        return `<option value="${esc(b.id)}" ${selectedFlowBrand === b.id ? 'selected' : ''}>🏷 Brand: ${esc(b.label || b.id)} ${has ? '(★ Đang ghi đè riêng)' : '(Dùng mặc định)'}</option>`;
      })
    ].join('');

    const brandScopeBarHtml = `
      <div class="scope-bar${hasBrandOv ? ' is-override' : ''}">
        <label class="field inline-select" style="margin:0;flex:1">
          <span>Cấu hình Flow theo Brand:</span>
          <select id="f-brand-scope" class="input">${scopeOptions}</select>
        </label>
        <div class="btn-row">
          ${isBrandScope && !hasBrandOv ? '<button type="button" id="f-enable-brand-ov" class="btn sm primary">+ Bật ghi đè riêng cho Brand này</button>' : ''}
          ${hasBrandOv ? '<button type="button" id="f-clear-brand-ov" class="btn sm danger">↺ Bỏ ghi đè (về Mặc định)</button>' : ''}
        </div>
      </div>`;

    if (isBrandScope && !hasBrandOv) {
      const bLabel = cfg.brands[selectedFlowBrand].label || selectedFlowBrand;
      box.innerHTML = `${brandScopeBarHtml}
        <div class="empty-state">
          Module <strong>${esc(baseMod.name)}</strong> hiện đang dùng <strong>Cấu hình Mặc định</strong> cho Brand <strong>${esc(bLabel)}</strong>.<br/><br/>
          Bấm <strong>"+ Bật ghi đè riêng cho Brand này"</strong> để tùy chỉnh URL, Path, Query, Tab Sheet hoặc các Bước riêng cho Brand này.
        </div>`;
      $('f-brand-scope').addEventListener('change', (e) => { selectedFlowBrand = e.target.value; renderFlowEditor(); });
      $('f-enable-brand-ov').addEventListener('click', () => {
        baseMod.brandOverrides[selectedFlowBrand] = {
          enabled: true,
          disabled: !!baseMod.disabled,
          useCustomSteps: !!baseMod.useCustomSteps,
          host: baseMod.host || 'report',
          customUrl: baseMod.customUrl || '',
          path: baseMod.path || '',
          sheet: baseMod.sheet || '',
          query: JSON.parse(JSON.stringify(baseMod.query || [])),
          steps: JSON.parse(JSON.stringify(baseMod.steps || []))
        };
        renderFlowsList();
        renderFlowEditor();
        toast(`Đã bật ghi đè Flow riêng cho Brand ${bLabel}.`);
      });
      return;
    }

    box.innerHTML = `
      ${brandScopeBarHtml}

      <div class="card">
        <h3>
          <span>${esc(baseMod.name)} <small class="muted">(${esc(selectedFlowId)}${hasBrandOv ? ` · Brand ${esc(selectedFlowBrand)}` : ''})</small></span>
          ${!hasBrandOv ? `<div class="btn-row">
            <button type="button" class="btn sm" id="f-up" ${idx <= 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn sm" id="f-down" ${idx >= cfg.moduleOrder.length - 1 ? 'disabled' : ''}>↓</button>
            ${baseMod.builtin ? '<button type="button" class="btn sm" id="f-reset-flow" title="Khôi phục toàn bộ Flow này (URL, Query, Sheet, Steps) về mặc định">↺ Mặc định Flow</button>' : ''}
            <button type="button" class="btn sm" id="f-dup">❐ Nhân bản</button>
            <button type="button" class="btn sm danger" id="f-del">✕ Xóa</button>
          </div>` : '<span class="badge tier-brand">Đang chỉnh bản ghi đè Brand</span>'}
        </h3>

        <div class="grid-3">
          <label class="field"><span>Mã hiển thị</span><input id="f-code" class="input mono" value="${esc(baseMod.code || '')}" ${hasBrandOv ? 'disabled' : ''} /></label>
          <label class="field"><span>Tên Module / Flow</span><input id="f-name" class="input" value="${esc(baseMod.name || '')}" ${hasBrandOv ? 'disabled' : ''} /></label>
          <label class="field"><span>Tab Sheet đích (đồng bộ Tab Output)</span><input id="f-sheet" class="input mono" value="${esc(target.sheet || baseMod.sheet || '')}" /></label>
        </div>

        ${!hasBrandOv ? `<label class="field"><span>Mô tả ngắn</span><input id="f-desc" class="input" value="${esc(baseMod.desc || '')}" /></label>` : ''}

        <div class="btn-row">
          ${!hasBrandOv ? `<label class="check-field"><input type="checkbox" id="f-single" ${baseMod.singleDate ? 'checked' : ''} /> Chỉ hỗ trợ 1 ngày</label>` : ''}
          <label class="check-field"><input type="checkbox" id="f-disabled" ${target.disabled ? 'checked' : ''} /> Tạm khóa ${hasBrandOv ? 'cho Brand này' : '(ẩn khỏi chạy)'}</label>
          ${baseMod.builtin ? `<label class="check-field"><input type="checkbox" id="f-use-steps" ${target.useCustomSteps ? 'checked' : ''} /> Ghi đè bằng Custom Steps bên dưới</label>` : ''}
        </div>
      </div>

      <div class="card">
        <h3>Cấu hình URL, Path &amp; Truy vấn (Query Params)</h3>
        <div class="grid-3">
          <label class="field">
            <span>Nguồn Host / Domain</span>
            <select id="f-host" class="input">
              <option value="report" ${target.host === 'report' ? 'selected' : ''}>Report Host (theo Brand)</option>
              <option value="admin" ${target.host === 'admin' ? 'selected' : ''}>Admin Host (theo Brand)</option>
              <option value="custom" ${target.host === 'custom' ? 'selected' : ''}>URL / Domain tùy chỉnh</option>
            </select>
          </label>
          <label class="field" style="grid-column:span 2">
            <span>${target.host === 'custom' ? 'Full URL hoặc Domain + Path' : 'Path (bắt đầu bằng /)'}</span>
            <input id="f-path" class="input mono" value="${esc(target.host === 'custom' ? (target.customUrl || target.path || '') : (target.path || ''))}" placeholder="${target.host === 'custom' ? 'https://domain.com/path' : '/dashboard/nru'}" />
          </label>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span class="field" style="margin:0">Tham số truy vấn (hỗ trợ <code>{date_range}</code>, <code>{date_from}</code>, <code>{date_to}</code>, <code>{brand}</code>)</span>
            <button type="button" class="btn sm" id="f-add-query">+ Thêm tham số</button>
          </div>
          <div id="f-queries" class="stack-sm"></div>
        </div>
      </div>

      <div class="card">
        <h3>
          <span>Các bước chi tiết trong Flow (${steps.length} bước)</span>
          <div class="btn-row">
            ${baseMod.builtin && !hasBrandOv ? '<button type="button" class="btn sm" id="f-reset-steps">↺ Bước gốc</button>' : ''}
            <button type="button" class="btn sm primary" id="f-add-step">+ Thêm bước</button>
          </div>
        </h3>
        <p class="muted">Biến hỗ trợ: <code>{date_range}</code>, <code>{date_from}</code>, <code>{date_to}</code>, <code>{brand}</code>, <code>{input_item}</code>. Mọi chỉnh sửa bước trên module gốc tự bật chế độ chạy theo Custom Steps.</p>
        <div id="f-steps" class="stack-sm"></div>
      </div>`;

    $('f-brand-scope').addEventListener('change', (e) => { selectedFlowBrand = e.target.value; renderFlowEditor(); });
    if ($('f-clear-brand-ov')) {
      $('f-clear-brand-ov').addEventListener('click', () => {
        if (!confirm('Xóa cấu hình ghi đè riêng của Brand này và dùng lại Mặc định?')) return;
        delete baseMod.brandOverrides[selectedFlowBrand];
        renderFlowsList();
        renderFlowEditor();
      });
    }

    if (!hasBrandOv) {
      $('f-code').addEventListener('input', (e) => { baseMod.code = e.target.value.trim(); renderFlowsList(); });
      $('f-name').addEventListener('input', (e) => { baseMod.name = e.target.value; renderFlowsList(); renderDomScopeSelect(); renderDataSelect(); renderOutputMapping(); });
      $('f-desc').addEventListener('input', (e) => { baseMod.desc = e.target.value; });
      $('f-single').addEventListener('change', (e) => { baseMod.singleDate = e.target.checked; });
      $('f-up').addEventListener('click', () => {
        if (idx <= 0) return;
        [cfg.moduleOrder[idx - 1], cfg.moduleOrder[idx]] = [cfg.moduleOrder[idx], cfg.moduleOrder[idx - 1]];
        renderFlowsList(); renderFlowEditor();
      });
      $('f-down').addEventListener('click', () => {
        if (idx >= cfg.moduleOrder.length - 1) return;
        [cfg.moduleOrder[idx + 1], cfg.moduleOrder[idx]] = [cfg.moduleOrder[idx], cfg.moduleOrder[idx + 1]];
        renderFlowsList(); renderFlowEditor();
      });
      if ($('f-reset-flow')) {
        $('f-reset-flow').addEventListener('click', () => {
          const defMod = ZIPAUTO_CONFIG.DEFAULTS.MODULES[selectedFlowId];
          if (!defMod) return toast('Flow này không có cấu hình mặc định gốc.', false);
          if (!confirm(`Khôi phục toàn bộ cấu hình của Flow "${baseMod.name}" (URL, Path, Query, Sheet, Steps) về mặc định?`)) return;
          cfg.modules[selectedFlowId] = JSON.parse(JSON.stringify(defMod));
          renderAll();
          toast(`Đã khôi phục toàn bộ Flow "${defMod.name}" về mặc định.`);
        });
      }
      $('f-dup').addEventListener('click', () => {
        const newId = `Flow_${Date.now().toString(36)}`;
        const copy = JSON.parse(JSON.stringify(baseMod));
        copy.builtin = false;
        copy.name = `${baseMod.name} (Copy)`;
        copy.code = String(cfg.moduleOrder.length + 1).padStart(2, '0');
        cfg.modules[newId] = copy;
        cfg.moduleOrder.push(newId);
        selectedFlowId = newId;
        selectedFlowBrand = 'DEFAULT';
        renderAll();
        toast('Đã nhân bản Flow thành công.');
      });
      $('f-del').addEventListener('click', () => {
        if (!confirm(`Xóa module/flow "${baseMod.name}"?`)) return;
        delete cfg.modules[selectedFlowId];
        cfg.moduleOrder = cfg.moduleOrder.filter((x) => x !== selectedFlowId);
        selectedFlowId = cfg.moduleOrder[0] || null;
        selectedFlowBrand = 'DEFAULT';
        renderAll();
      });
    }

    $('f-sheet').addEventListener('input', (e) => {
      const val = e.target.value.trim();
      target.sheet = val;
      if (!hasBrandOv) {
        if (!baseMod.output) baseMod.output = { type: 'google_sheets', sheetFileId: '', sheetName: val, writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' };
        baseMod.output.sheetName = val;
        renderOutputMapping();
      }
    });
    $('f-disabled').addEventListener('change', (e) => { target.disabled = e.target.checked; renderFlowsList(); });
    if ($('f-use-steps')) $('f-use-steps').addEventListener('change', (e) => { target.useCustomSteps = e.target.checked; });
    $('f-host').addEventListener('change', (e) => { target.host = e.target.value; renderFlowEditor(); });
    $('f-path').addEventListener('input', (e) => {
      if (target.host === 'custom') target.customUrl = e.target.value.trim();
      else target.path = e.target.value.trim();
    });

    const qWrap = $('f-queries');
    queries.forEach((qStr, qi) => {
      const row = document.createElement('div');
      row.className = 'kv-row';
      row.innerHTML = `
        <input class="input mono q-inp" value="${esc(qStr)}" placeholder="key=value" />
        <button type="button" class="btn sm q-up" ${qi === 0 ? 'disabled' : ''} title="Đưa lên">↑</button>
        <button type="button" class="btn sm q-down" ${qi === queries.length - 1 ? 'disabled' : ''} title="Đưa xuống">↓</button>
        <button type="button" class="btn sm q-ins" title="Chèn tham số ngay bên dưới">+</button>
        <button type="button" class="btn sm danger q-del" title="Xóa tham số">✕</button>`;
      row.querySelector('.q-inp').addEventListener('input', (e) => { target.query[qi] = e.target.value.trim(); });
      row.querySelector('.q-up').addEventListener('click', () => {
        if (qi <= 0) return;
        [target.query[qi - 1], target.query[qi]] = [target.query[qi], target.query[qi - 1]];
        renderFlowEditor();
      });
      row.querySelector('.q-down').addEventListener('click', () => {
        if (qi >= target.query.length - 1) return;
        [target.query[qi + 1], target.query[qi]] = [target.query[qi], target.query[qi + 1]];
        renderFlowEditor();
      });
      row.querySelector('.q-ins').addEventListener('click', () => {
        target.query.splice(qi + 1, 0, 'key=value');
        renderFlowEditor();
      });
      row.querySelector('.q-del').addEventListener('click', () => { target.query.splice(qi, 1); renderFlowEditor(); });
      qWrap.appendChild(row);
    });
    $('f-add-query').addEventListener('click', () => {
      if (!Array.isArray(target.query)) target.query = [];
      target.query.push('date_range={date_range}');
      renderFlowEditor();
    });

    const sWrap = $('f-steps');
    if (!steps.length) sWrap.innerHTML = '<p class="muted">Chưa có bước nào. Bấm "+ Thêm bước" để xây dựng luồng.</p>';

    steps.forEach((s, si) => {
      const isOn = s.enabled !== false && !s.disabled;
      const card = document.createElement('div');
      card.className = `step-card${isOn ? '' : ' is-off'}`;
      const opts = STEP_TYPES.map((t) => `<option value="${t.v}" ${s.type === t.v ? 'selected' : ''}>${esc(t.l)}</option>`).join('');
      const delayAfterVal = s.delayAfter !== undefined && s.delayAfter !== '' ? s.delayAfter : (s.ms != null ? s.ms : 400);

      card.innerHTML = `
        <div class="step-head">
          <div style="display:flex;align-items:center;gap:8px;flex:1;flex-wrap:wrap">
            <label class="check-field" title="Bật / Tắt bước này"><input type="checkbox" class="s-enabled" ${isOn ? 'checked' : ''} /></label>
            <span class="step-num">#${si + 1}</span>
            <input class="input s-name" style="max-width:210px;font-weight:600" value="${esc(s.name || '')}" placeholder="Tên bước (hiển thị HUD)..." />
            <select class="input s-type" style="max-width:260px">${opts}</select>
            <input class="input s-note" style="flex:1;min-width:140px" value="${esc(s.note || '')}" placeholder="Mô tả / Ghi chú..." />
          </div>
          <div class="btn-row">
            <button type="button" class="btn sm s-up" ${si === 0 ? 'disabled' : ''} title="Đưa bước lên">↑</button>
            <button type="button" class="btn sm s-down" ${si === steps.length - 1 ? 'disabled' : ''} title="Đưa bước xuống">↓</button>
            <button type="button" class="btn sm s-ins" title="Chèn bước mới ngay bên dưới">+</button>
            <button type="button" class="btn sm s-dup" title="Nhân bản bước">❐</button>
            <button type="button" class="btn sm danger s-del" title="Xóa bước">✕ Xóa</button>
          </div>
        </div>

        <div class="grid-3">
          <label class="field"><span>CSS Selector Chính (Tầng 1)</span><input class="input mono s-sel" value="${esc(s.selector || '')}" placeholder="#btnSubmit, table.result..." /></label>
          <label class="field"><span>DOM Selector Key (Kế thừa Tầng 2 → 3)</span><input class="input mono s-selkey" list="selector-keys-datalist" value="${esc(s.selectorKey || '')}" placeholder="vd: brand_select, submit_btn" /></label>
          <label class="field"><span>Giá trị / URL / Thông báo</span><input class="input mono s-val" value="${esc(s.value || '')}" placeholder="{date_range}, {input_item}..." /></label>
        </div>

        ${renderStepSpecificFields(s)}

        <details class="step-deep">
          <summary>⚙ Cài đặt sâu: Thời gian, Điều kiện chạy, Xử lý lỗi/Retry, Thuộc tính HTML &amp; Backup Selector (Tầng 1)</summary>
          <div class="grid-4" style="margin-bottom:8px">
            <label class="field"><span>Timeout tìm DOM (ms)</span><input type="number" class="input mono s-timeout" value="${esc(s.timeout || 10000)}" min="0" /></label>
            <label class="field"><span>Delay trước bước (ms)</span><input type="number" class="input mono s-delay-before" value="${esc(s.delayBefore || 0)}" min="0" /></label>
            <label class="field"><span>Delay sau bước (ms)</span><input type="number" class="input mono s-delay-after" value="${esc(delayAfterVal)}" min="0" /></label>
            <label class="field"><span>Thuộc tính HTML</span><input class="input mono s-attr" list="html-attr-list" value="${esc(s.attr || '')}" placeholder="innerText, value, href..." /></label>
          </div>
          <div class="grid-4" style="margin-bottom:8px">
            <label class="field"><span>Khi bước lỗi (onError)</span>
              <select class="input s-onerror">
                <option value="continue" ${(s.onError || 'continue') === 'continue' ? 'selected' : ''}>Bỏ qua &amp; chạy tiếp (continue)</option>
                <option value="retry" ${s.onError === 'retry' ? 'selected' : ''}>Thử lại N lần (retry)</option>
                <option value="pause" ${s.onError === 'pause' ? 'selected' : ''}>Tạm dừng chờ xử lý (pause)</option>
                <option value="stop" ${s.onError === 'stop' ? 'selected' : ''}>Dừng hẳn luồng (stop)</option>
              </select>
            </label>
            <label class="field"><span>Số lần thử lại (maxRetries)</span><input type="number" class="input mono s-retries" value="${esc(s.maxRetries || 2)}" min="1" max="10" /></label>
            <label class="field"><span>Điều kiện chờ (waitUntil)</span>
              <select class="input s-waituntil">
                <option value="present" ${(s.waitUntil || 'present') === 'present' ? 'selected' : ''}>Có trong DOM (present)</option>
                <option value="visible" ${s.waitUntil === 'visible' ? 'selected' : ''}>Đang hiển thị (visible)</option>
                <option value="clickable" ${s.waitUntil === 'clickable' ? 'selected' : ''}>Có thể click (clickable)</option>
              </select>
            </label>
            <label class="field"><span>Chỉ số phần tử (nth)</span><input type="number" class="input mono s-nth" value="${esc(s.nth || 0)}" min="0" /></label>
          </div>
          <div class="grid-3" style="margin-bottom:8px">
            <label class="field"><span>Chỉ chạy khi URL chứa (tùy chọn)</span><input class="input mono s-condurl" value="${esc(s.conditionUrl || '')}" placeholder="vd: /admin/tran_es/" /></label>
            <label class="field"><span>Chỉ chạy khi có Selector (tùy chọn)</span><input class="input mono s-condsel" value="${esc(s.conditionSelector || '')}" placeholder="vd: #formSearch" /></label>
            <label class="check-field" style="margin-top:20px"><input type="checkbox" class="s-vis" ${s.visibleOnly ? 'checked' : ''} /> Chỉ lấy phần tử đang hiển thị</label>
          </div>
          <div class="grid-3" style="margin-bottom:8px">
            <label class="field"><span>Nghỉ giữa các lần thử lại (ms)</span><input type="number" class="input mono s-rdelay" value="${esc(s.retryDelay || 800)}" min="0" /></label>
            <label class="field"><span>Bỏ qua bước nếu đã có Selector</span><input class="input mono s-skipsel" value="${esc(s.skipIfSelector || '')}" /></label>
            <label class="field"><span>Chỉ chạy cho Brand ID (vd: 186,592)</span><input class="input mono s-brands" value="${esc(s.onlyBrands || '')}" placeholder="Trống = mọi Brand" /></label>
          </div>
          <div class="grid-3" style="margin-bottom:8px"><label class="field"><span>Thuộc tính name</span><input class="input mono s-mname" value="${esc(s.matchName || '')}" placeholder="vd: branch" /></label><label class="field"><span>Option mặc định (value hoặc chữ)</span><input class="input mono s-mopt" value="${esc(s.matchOption || '')}" placeholder="vd: AC183423" /></label><label class="field"><span>Placeholder</span><input class="input mono s-mph" value="${esc(s.matchPlaceholder || '')}" placeholder="vd: Aff Id" /></label></div>
          <label class="field">
            <span>Backup CSS Selectors cho bước này (Tầng 1 — mỗi dòng 1 selector)</span>
            <textarea class="input mono s-backups" rows="2" placeholder=".selector-du-phong-1&#10;button[type=submit]">${esc((s.backupSelectors || []).join('\n'))}</textarea>
          </label>
        </details>`;

      const markCustom = () => {
        if (baseMod.builtin && !target.useCustomSteps) {
          target.useCustomSteps = true;
          const cb = $('f-use-steps');
          if (cb) cb.checked = true;
        }
      };

      bindStepSpecificFields(card, s, markCustom);

      card.querySelector('.s-enabled').addEventListener('change', (e) => {
        s.enabled = e.target.checked;
        s.disabled = !e.target.checked;
        card.classList.toggle('is-off', !e.target.checked);
        markCustom();
      });
      card.querySelector('.s-name').addEventListener('input', (e) => { s.name = e.target.value; markCustom(); });
      card.querySelector('.s-type').addEventListener('change', (e) => { s.type = e.target.value; markCustom(); renderFlowEditor(); });
      card.querySelector('.s-note').addEventListener('input', (e) => { s.note = e.target.value; markCustom(); });
      card.querySelector('.s-sel').addEventListener('input', (e) => { s.selector = e.target.value.trim(); markCustom(); });
      card.querySelector('.s-selkey').addEventListener('input', (e) => { s.selectorKey = e.target.value.trim(); markCustom(); });
      card.querySelector('.s-val').addEventListener('input', (e) => { s.value = e.target.value; markCustom(); });
      card.querySelector('.s-timeout').addEventListener('input', (e) => { s.timeout = Number(e.target.value) || 0; markCustom(); });
      card.querySelector('.s-delay-before').addEventListener('input', (e) => { s.delayBefore = Number(e.target.value) || 0; markCustom(); });
      card.querySelector('.s-delay-after').addEventListener('input', (e) => { s.delayAfter = Number(e.target.value) || 0; s.ms = s.delayAfter; markCustom(); });
      card.querySelector('.s-attr').addEventListener('input', (e) => { s.attr = e.target.value.trim(); markCustom(); });
      card.querySelector('.s-onerror').addEventListener('change', (e) => { s.onError = e.target.value; markCustom(); });
      card.querySelector('.s-retries').addEventListener('input', (e) => { s.maxRetries = Number(e.target.value) || 1; markCustom(); });
      card.querySelector('.s-waituntil').addEventListener('change', (e) => { s.waitUntil = e.target.value; markCustom(); });
      card.querySelector('.s-nth').addEventListener('input', (e) => { s.nth = Number(e.target.value) || 0; markCustom(); });
      card.querySelector('.s-condurl').addEventListener('input', (e) => { s.conditionUrl = e.target.value.trim(); markCustom(); });
      card.querySelector('.s-condsel').addEventListener('input', (e) => { s.conditionSelector = e.target.value.trim(); markCustom(); });
      [['.s-rdelay', 'retryDelay'], ['.s-skipsel', 'skipIfSelector'], ['.s-brands', 'onlyBrands'], ['.s-mname', 'matchName'], ['.s-mopt', 'matchOption'], ['.s-mph', 'matchPlaceholder']].forEach(([c, k]) =>
        card.querySelector(c).addEventListener('input', (e) => { s[k] = e.target.value.trim(); markCustom(); }));
      card.querySelector('.s-vis').addEventListener('change', (e) => { s.visibleOnly = e.target.checked; markCustom(); });
      card.querySelector('.s-backups').addEventListener('input', (e) => { s.backupSelectors = splitLines(e.target.value); markCustom(); });

      card.querySelector('.s-up').addEventListener('click', () => {
        if (si <= 0) return;
        [target.steps[si - 1], target.steps[si]] = [target.steps[si], target.steps[si - 1]];
        markCustom(); renderFlowEditor();
      });
      card.querySelector('.s-down').addEventListener('click', () => {
        if (si >= target.steps.length - 1) return;
        [target.steps[si + 1], target.steps[si]] = [target.steps[si], target.steps[si + 1]];
        markCustom(); renderFlowEditor();
      });
      card.querySelector('.s-ins').addEventListener('click', () => {
        target.steps.splice(si + 1, 0, {
          name: `Bước mới ${si + 2}`, type: 'wait', enabled: true,
          selector: '', selectorKey: '', backupSelectors: [],
          timeout: 10000, delayBefore: 0, delayAfter: 500, onError: 'continue',
          waitUntil: 'present', nth: 0, visibleOnly: false, attr: '', note: ''
        });
        markCustom(); renderFlowEditor();
      });
      card.querySelector('.s-dup').addEventListener('click', () => {
        const cp = JSON.parse(JSON.stringify(s));
        cp.name = (cp.name || cp.type) + ' (Copy)';
        target.steps.splice(si + 1, 0, cp);
        markCustom(); renderFlowEditor();
      });
      card.querySelector('.s-del').addEventListener('click', () => {
        target.steps.splice(si, 1);
        markCustom(); renderFlowEditor();
      });
      sWrap.appendChild(card);
    });

    if ($('f-reset-steps')) {
      $('f-reset-steps').addEventListener('click', () => {
        const defMod = ZIPAUTO_CONFIG.DEFAULTS.MODULES[selectedFlowId];
        baseMod.steps = defMod && Array.isArray(defMod.steps) ? JSON.parse(JSON.stringify(defMod.steps)) : [];
        baseMod.useCustomSteps = false;
        renderFlowEditor();
        toast('Đã khôi phục các bước mặc định của module.');
      });
    }

    $('f-add-step').addEventListener('click', () => {
      if (!Array.isArray(target.steps)) target.steps = [];
      target.steps.push({
        name: `Bước ${target.steps.length + 1}`, type: 'wait', enabled: true,
        selector: 'table', selectorKey: '', backupSelectors: [],
        timeout: 10000, delayBefore: 0, delayAfter: 500, onError: 'continue',
        waitUntil: 'present', nth: 0, visibleOnly: false, attr: '', note: ''
      });
      if (baseMod.builtin) target.useCustomSteps = true;
      renderFlowEditor();
    });
  }

  $('flow-filter').addEventListener('input', renderFlowsList);
  $('btn-add-flow').addEventListener('click', () => {
    const newId = `CustomFlow_${Date.now().toString(36)}`;
    const code = String(cfg.moduleOrder.length + 1).padStart(2, '0');
    cfg.modules[newId] = {
      code, name: `Flow mới ${code}`, desc: 'Luồng cào dữ liệu tùy chỉnh',
      host: 'custom', customUrl: 'https://', path: '', query: [],
      step: 'FILL_FORM_AND_SCRAPE', sheet: `WH_Custom_${code}`, builtin: false,
      brandOverrides: {},
      input: { source: 'date_range', items: [] },
      steps: [
        { name: 'Đợi bảng tải', type: 'wait', enabled: true, selector: 'table', selectorKey: 'result_table', timeout: 10000, delayAfter: 800, note: 'Đợi bảng hiển thị' },
        { name: 'Xác nhận dữ liệu', type: 'pause_user', enabled: true, value: 'Kiểm tra dữ liệu rồi bấm Tiếp tục...', tone: 'amber', note: 'Xác nhận thủ công' },
        { name: 'Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table', skipRows: 0, note: 'Đọc bảng kết quả' }
      ],
      output: { type: 'google_sheets', sheetFileId: '', sheetName: `WH_Custom_${code}`, writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' }
    };
    cfg.moduleOrder.push(newId);
    selectedFlowId = newId;
    selectedFlowBrand = 'DEFAULT';
    renderAll();
    toast('Đã tạo Flow mới! Hãy cấu hình URL, các bước và bấm Lưu.');
  });

  // =========================================================================
  // TAB 4: INPUT DATA & TRANSFORM RULES
  // =========================================================================
  function renderDataSelect() {
    const sel = $('data-module-select');
    sel.innerHTML = cfg.moduleOrder.map((id) => {
      const m = cfg.modules[id];
      return m ? `<option value="${esc(id)}" ${id === selectedDataModId ? 'selected' : ''}>[${esc(m.code || '—')}] ${esc(m.name)} (${esc(m.sheet || '')})</option>` : '';
    }).join('');
  }

  const parseNums = (str) => String(str || '').split(',').map((s) => s.trim()).filter((s) => s !== '' && !isNaN(Number(s))).map(Number);

  function renderDataEditor() {
    const wrap = $('data-editor');
    const m = selectedDataModId && cfg.modules[selectedDataModId];
    if (!m) { wrap.innerHTML = ''; return; }

    if (!m.input) m.input = { source: 'date_range', items: [] };
    const rule = cfg.transformRules[selectedDataModId] || {
      enabled: false, filterNoData: true, parseNumbers: true, prependDate: false,
      skipFirstRows: 0, skipLastRows: 0, dateCols: [], dateTimeCols: [], keepTextCols: [], selectCols: [],
      filterRules: [], replaceRules: []
    };
    const ensureRule = () => { cfg.transformRules[selectedDataModId] = rule; };

    wrap.innerHTML = `
      <div class="card">
        <h3>Nguồn Input Data cho "${esc(m.name)}"</h3>
        <div class="grid-2">
          <label class="field">
            <span>Kiểu dữ liệu đầu vào</span>
            <select id="d-input-src" class="input">
              <option value="date_range" ${m.input.source === 'date_range' ? 'selected' : ''}>Khoảng ngày từ Popup (date_range)</option>
              <option value="single_date" ${m.input.source === 'single_date' ? 'selected' : ''}>1 ngày đơn từ Popup (single_date)</option>
              <option value="uid_list" ${m.input.source === 'uid_list' ? 'selected' : ''}>Danh sách UID nhập ở Popup (lặp từng UID)</option>
              <option value="static_list" ${m.input.source === 'static_list' ? 'selected' : ''}>Danh sách cố định bên dưới (lặp {input_item})</option>
              <option value="none" ${m.input.source === 'none' ? 'selected' : ''}>Không cần Input</option>
            </select>
          </label>
          <label class="field">
            <span>Danh sách giá trị cố định (dùng khi chọn static_list, mỗi dòng 1 item)</span>
            <textarea id="d-input-items" class="input mono" rows="3" placeholder="item_1&#10;item_2">${esc((m.input.items || []).join('\n'))}</textarea>
          </label>
        </div>
      </div>

      <div class="card">
        <h3>
          <span>Quy tắc Xử lý Dữ liệu (Transform Engine)</span>
          <label class="check-field"><input type="checkbox" id="t-enabled" ${rule.enabled ? 'checked' : ''} /> Bật quy tắc tùy biến cho module này</label>
        </h3>
        <div class="btn-row">
          <label class="check-field"><input type="checkbox" id="t-nodata" ${rule.filterNoData !== false ? 'checked' : ''} /> Tự động lọc dòng rỗng / No data</label>
          <label class="check-field"><input type="checkbox" id="t-num" ${rule.parseNumbers !== false ? 'checked' : ''} /> Tự động ép kiểu số &amp; %</label>
          <label class="check-field"><input type="checkbox" id="t-prepend" ${rule.prependDate ? 'checked' : ''} /> Chèn ngày (=DATE) vào đầu mỗi dòng</label>
        </div>
        <div class="grid-4">
          <label class="field"><span>Bỏ N dòng đầu</span><input type="number" id="t-skip-first" class="input mono" value="${esc(rule.skipFirstRows || 0)}" /></label>
          <label class="field"><span>Bỏ N dòng cuối</span><input type="number" id="t-skip-last" class="input mono" value="${esc(rule.skipLastRows || 0)}" /></label>
          <label class="field"><span>Cột ép =DATE() (index từ 0)</span><input id="t-date-cols" class="input mono" value="${esc((rule.dateCols || []).join(', '))}" placeholder="vd: 0, 2" /></label>
          <label class="field"><span>Cột ép =DATE+TIME()</span><input id="t-dt-cols" class="input mono" value="${esc((rule.dateTimeCols || []).join(', '))}" placeholder="vd: 1" /></label>
        </div>
        <div class="grid-2">
          <label class="field"><span>Cột giữ nguyên dạng Text (không ép số)</span><input id="t-text-cols" class="input mono" value="${esc((rule.keepTextCols || []).join(', '))}" placeholder="vd: 0, 3" /></label>
          <label class="field"><span>Chỉ giữ / sắp xếp lại cột (để trống = giữ tất cả)</span><input id="t-select-cols" class="input mono" value="${esc((rule.selectCols || []).join(', '))}" placeholder="vd: 0, 1, 4, 2" /></label>
        </div>
        <div class="grid-2">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="font-size:12.5px">Điều kiện lọc dòng</strong>
              <button type="button" class="btn sm" id="t-add-filter">+ Thêm lọc</button>
            </div>
            <div id="t-filters" class="stack-sm"></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <strong style="font-size:12.5px">Tìm &amp; Thay thế chuỗi</strong>
              <button type="button" class="btn sm" id="t-add-replace">+ Thêm thay thế</button>
            </div>
            <div id="t-replaces" class="stack-sm"></div>
          </div>
        </div>
      </div>`;

    $('d-input-src').addEventListener('change', (e) => { m.input.source = e.target.value; });
    $('d-input-items').addEventListener('input', (e) => { m.input.items = splitLines(e.target.value); });
    $('t-enabled').addEventListener('change', (e) => { rule.enabled = e.target.checked; ensureRule(); });
    $('t-nodata').addEventListener('change', (e) => { rule.filterNoData = e.target.checked; ensureRule(); });
    $('t-num').addEventListener('change', (e) => { rule.parseNumbers = e.target.checked; ensureRule(); });
    $('t-prepend').addEventListener('change', (e) => { rule.prependDate = e.target.checked; ensureRule(); });
    $('t-skip-first').addEventListener('input', (e) => { rule.skipFirstRows = Number(e.target.value) || 0; ensureRule(); });
    $('t-skip-last').addEventListener('input', (e) => { rule.skipLastRows = Number(e.target.value) || 0; ensureRule(); });
    $('t-date-cols').addEventListener('input', (e) => { rule.dateCols = parseNums(e.target.value); ensureRule(); });
    $('t-dt-cols').addEventListener('input', (e) => { rule.dateTimeCols = parseNums(e.target.value); ensureRule(); });
    $('t-text-cols').addEventListener('input', (e) => { rule.keepTextCols = parseNums(e.target.value); ensureRule(); });
    $('t-select-cols').addEventListener('input', (e) => { rule.selectCols = parseNums(e.target.value); ensureRule(); });

    const fWrap = $('t-filters');
    (rule.filterRules || []).forEach((fr, fi) => {
      const r = document.createElement('div');
      r.style.cssText = 'display:grid;grid-template-columns:64px 115px 1fr auto;gap:6px';
      r.innerHTML = `
        <input type="number" class="input mono fr-col" value="${esc(fr.col)}" />
        <select class="input fr-op">
          <option value="not_empty" ${fr.op === 'not_empty' ? 'selected' : ''}>Không rỗng</option>
          <option value="contains" ${fr.op === 'contains' ? 'selected' : ''}>Chứa</option>
          <option value="not_contains" ${fr.op === 'not_contains' ? 'selected' : ''}>Không chứa</option>
          <option value="equals" ${fr.op === 'equals' ? 'selected' : ''}>Bằng</option>
          <option value="not_equals" ${fr.op === 'not_equals' ? 'selected' : ''}>Khác</option>
        </select>
        <input class="input fr-val" value="${esc(fr.value || '')}" placeholder="Giá trị..." />
        <button type="button" class="btn sm danger">✕</button>`;
      r.querySelector('.fr-col').addEventListener('input', (e) => { fr.col = Number(e.target.value) || 0; ensureRule(); });
      r.querySelector('.fr-op').addEventListener('change', (e) => { fr.op = e.target.value; ensureRule(); });
      r.querySelector('.fr-val').addEventListener('input', (e) => { fr.value = e.target.value; ensureRule(); });
      r.querySelector('button').addEventListener('click', () => { rule.filterRules.splice(fi, 1); ensureRule(); renderDataEditor(); });
      fWrap.appendChild(r);
    });
    $('t-add-filter').addEventListener('click', () => {
      if (!Array.isArray(rule.filterRules)) rule.filterRules = [];
      rule.filterRules.push({ col: 0, op: 'not_empty', value: '' });
      ensureRule(); renderDataEditor();
    });

    const rWrap = $('t-replaces');
    (rule.replaceRules || []).forEach((rr, ri) => {
      const r = document.createElement('div');
      r.style.cssText = 'display:grid;grid-template-columns:64px 1fr 1fr auto;gap:6px';
      r.innerHTML = `
        <input type="number" class="input mono rr-col" value="${esc(rr.col)}" />
        <input class="input mono rr-find" value="${esc(rr.find || '')}" placeholder="Tìm..." />
        <input class="input mono rr-rep" value="${esc(rr.replace || '')}" placeholder="Thay bằng..." />
        <button type="button" class="btn sm danger">✕</button>`;
      r.querySelector('.rr-col').addEventListener('input', (e) => { rr.col = Number(e.target.value); ensureRule(); });
      r.querySelector('.rr-find').addEventListener('input', (e) => { rr.find = e.target.value; ensureRule(); });
      r.querySelector('.rr-rep').addEventListener('input', (e) => { rr.replace = e.target.value; ensureRule(); });
      r.querySelector('button').addEventListener('click', () => { rule.replaceRules.splice(ri, 1); ensureRule(); renderDataEditor(); });
      rWrap.appendChild(r);
    });
    $('t-add-replace').addEventListener('click', () => {
      if (!Array.isArray(rule.replaceRules)) rule.replaceRules = [];
      rule.replaceRules.push({ col: -1, find: '', replace: '' });
      ensureRule(); renderDataEditor();
    });
  }

  $('data-module-select').addEventListener('change', (e) => {
    selectedDataModId = e.target.value;
    renderDataEditor();
  });

  // =========================================================================
  // TAB 5: OUTPUT & FILE SHEETS
  // =========================================================================
  function renderSheets() {
    const wrap = $('sheets-list');
    wrap.innerHTML = '';
    const brandOpts = (selected) => `<option value="">-- Dùng chung / Không gắn Brand --</option>` +
      orderedBrands().map((b) => `<option value="${esc(b.id)}" ${selected === b.id ? 'selected' : ''}>${esc(b.label || b.id)}</option>`).join('');

    cfg.sheets.forEach((s, si) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:1.1fr 1.8fr 1fr auto;gap:8px;align-items:center';
      row.innerHTML = `
        <input class="input s-name" value="${esc(s.name)}" placeholder="Tên gợi nhớ file Sheet" />
        <input class="input mono s-sid" value="${esc(s.spreadsheetId)}" placeholder="Spreadsheet ID" />
        <select class="input s-brand">${brandOpts(s.brandId)}</select>
        <button type="button" class="btn sm danger">✕</button>`;

      row.querySelector('.s-name').addEventListener('input', (e) => {
        s.name = e.target.value;
        renderBrands();
        renderOutputMapping();
      });
      row.querySelector('.s-sid').addEventListener('input', (e) => {
        s.spreadsheetId = e.target.value.trim();
        for (const b of Object.values(cfg.brands)) {
          if (b.defaultSheetFileId === s.id || b.id === s.brandId) {
            b.defaultSheetId = s.spreadsheetId;
          }
        }
        renderBrands();
      });
      row.querySelector('.s-brand').addEventListener('change', (e) => {
        const prevBrand = s.brandId;
        const nextBrand = e.target.value;
        s.brandId = nextBrand;
        if (prevBrand && cfg.brands[prevBrand] && cfg.brands[prevBrand].defaultSheetFileId === s.id) {
          cfg.brands[prevBrand].defaultSheetFileId = '';
          cfg.brands[prevBrand].defaultSheetId = '';
        }
        if (nextBrand && cfg.brands[nextBrand]) {
          cfg.brands[nextBrand].defaultSheetFileId = s.id;
          cfg.brands[nextBrand].defaultSheetId = s.spreadsheetId;
        }
        renderBrands();
        renderOutputMapping();
      });
      row.querySelector('button').addEventListener('click', () => {
        if (!confirm(`Xóa file Sheet "${s.name}"? Các Brand/Module đang trỏ vào file này sẽ tự động cập nhật lại.`)) return;
        const removedId = s.id;
        cfg.sheets.splice(si, 1);
        for (const b of Object.values(cfg.brands)) {
          if (b.defaultSheetFileId === removedId) {
            b.defaultSheetFileId = '';
            b.defaultSheetId = '';
          }
        }
        syncLocalIntegrity();
        renderBrands();
        renderSheets();
        renderOutputMapping();
      });
      wrap.appendChild(row);
    });
  }

  $('btn-add-sheet').addEventListener('click', () => {
    cfg.sheets.push({ id: `sheet_${Date.now().toString(36)}`, name: 'File Sheet mới', spreadsheetId: '', brandId: '', desc: '' });
    renderBrands();
    renderSheets();
    renderOutputMapping();
  });

  function renderOutputMapping() {
    const tbody = $('output-mapping-body');
    tbody.innerHTML = '';
    const sheetOpts = (selId) => `<option value="">Theo Brand mặc định</option>` +
      cfg.sheets.map((s) => `<option value="${esc(s.id)}" ${s.id === selId ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

    cfg.moduleOrder.forEach((id) => {
      const m = cfg.modules[id];
      if (!m) return;
      if (!m.output) m.output = { type: 'google_sheets', sheetFileId: '', sheetName: m.sheet || '', writeMode: 'APPEND', valueInputOption: 'USER_ENTERED' };
      const out = m.output;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>[${esc(m.code || '—')}] ${esc(m.name)}</strong></td>
        <td>
          <select class="input o-type">
            <option value="google_sheets" ${out.type === 'google_sheets' ? 'selected' : ''}>Google Sheets</option>
            <option value="csv" ${out.type === 'csv' ? 'selected' : ''}>Tải file CSV</option>
            <option value="json" ${out.type === 'json' ? 'selected' : ''}>Tải file JSON</option>
            <option value="clipboard" ${out.type === 'clipboard' ? 'selected' : ''}>Copy Clipboard</option>
          </select>
        </td>
        <td><select class="input o-file">${sheetOpts(out.sheetFileId)}</select></td>
        <td><input class="input mono o-tab" value="${esc(out.sheetName || m.sheet || '')}" /></td>
        <td>
          <select class="input o-mode">
            <option value="APPEND" ${out.writeMode !== 'OVERWRITE' ? 'selected' : ''}>Ghi nối tiếp (APPEND)</option>
            <option value="OVERWRITE" ${out.writeMode === 'OVERWRITE' ? 'selected' : ''}>Ghi đè (OVERWRITE)</option>
          </select>
        </td>
        <td>
          <select class="input o-fmt">
            <option value="USER_ENTERED" ${out.valueInputOption !== 'RAW' ? 'selected' : ''}>Công thức (USER_ENTERED)</option>
            <option value="RAW" ${out.valueInputOption === 'RAW' ? 'selected' : ''}>Thô (RAW)</option>
          </select>
        </td>`;
      tr.querySelector('.o-type').addEventListener('change', (e) => { out.type = e.target.value; });
      tr.querySelector('.o-file').addEventListener('change', (e) => { out.sheetFileId = e.target.value; });
      tr.querySelector('.o-tab').addEventListener('input', (e) => {
        out.sheetName = e.target.value.trim();
        m.sheet = out.sheetName;
        if (selectedFlowId === id && selectedFlowBrand === 'DEFAULT') {
          const fSheet = $('f-sheet');
          if (fSheet) fSheet.value = m.sheet;
        }
        renderDataSelect();
      });
      tr.querySelector('.o-mode').addEventListener('change', (e) => { out.writeMode = e.target.value; });
      tr.querySelector('.o-fmt').addEventListener('change', (e) => { out.valueInputOption = e.target.value; });
      tbody.appendChild(tr);
    });
  }

  $('btn-test-oauth').addEventListener('click', () => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) toast('Lỗi OAuth: ' + chrome.runtime.lastError.message, false);
      else if (token) toast('Xác thực Google Sheets OAuth2 thành công!');
    });
  });

  // =========================================================================
  // TAB 6: BACKUP & GLOBAL SAVE
  // =========================================================================
  $('btn-export-json').addEventListener('click', () => {
    syncLocalIntegrity();
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `zipauto-studio-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast('Đã tải xuống file sao lưu JSON.');
  });

  $('import-json-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || !parsed.brands || !parsed.modules) {
        throw new Error('File JSON không đúng định dạng cấu hình ZIPAUTO Studio.');
      }
      await ZIPAUTO_CONFIG.saveUserConfig(parsed);
      cfg = ZIPAUTO_CONFIG.getSnapshot();
      selectedFlowId = cfg.moduleOrder[0] || null;
      selectedFlowBrand = 'DEFAULT';
      selectedDataModId = cfg.moduleOrder[0] || null;
      domScope = 'GLOBAL';
      renderAll();
      toast('Đã nhập và lưu cấu hình từ JSON thành công!');
    } catch (err) {
      toast('Lỗi nhập JSON: ' + err.message, false);
    } finally {
      e.target.value = '';
    }
  });

  $('btn-clear-pass').addEventListener('click', async () => {
    await chrome.storage.local.remove('CP_BACKEND_PASS');
    toast('Đã xóa mật khẩu CPBackend đã lưu.');
  });

  async function resetAllSettings() {
    if (!confirm('Khôi phục TOÀN BỘ Brands, DOM Selectors (3 tầng), Flows, Transform Rules và Sheets về mặc định ZIPAUTO Studio v3.3?')) return;
    cfg = await ZIPAUTO_CONFIG.resetUserConfig();
    selectedFlowId = cfg.moduleOrder[0] || null;
    selectedFlowBrand = 'DEFAULT';
    selectedDataModId = cfg.moduleOrder[0] || null;
    domScope = 'GLOBAL';
    renderAll();
    toast('✓ Đã khôi phục toàn bộ cấu hình về mặc định!');
  }

  $('btn-reset-default').addEventListener('click', resetAllSettings);
  if ($('btn-reset-all-sidebar')) $('btn-reset-all-sidebar').addEventListener('click', resetAllSettings);

  $('btn-save-all').addEventListener('click', async () => {
    try {
      await ZIPAUTO_CONFIG.saveUserConfig(cfg);
      cfg = ZIPAUTO_CONFIG.getSnapshot();
      chrome.runtime.sendMessage({ action: 'SYNC_CUSTOM_DOMAINS' }, () => {});
      renderAll();
      toast('✓ Đã đồng bộ & lưu toàn bộ cấu hình ZIPAUTO Studio!');
    } catch (err) {
      toast('Lỗi lưu cấu hình: ' + err.message, false);
    }
  });

  function renderAll() {
    syncLocalIntegrity();
    renderBrands();
    renderDomScopeSelect();
    renderDomManager();
    renderFlowsList();
    renderFlowEditor();
    renderDataSelect();
    renderDataEditor();
    renderSheets();
    renderOutputMapping();
  }

  renderAll();
});
