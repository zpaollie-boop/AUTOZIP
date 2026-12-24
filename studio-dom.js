/**
 * ZIPAUTO Studio v3.4 — Quản lý DOM & CSS Selector (3 tầng).
 * Tầng 3 Toàn cục → Tầng 2 Brand → Tầng 1 Step. Có điều hướng cây, chỉ mục sử dụng,
 * đổi tên key kéo theo mọi bước, test / chọn / highlight trên tab CRM và kiểm tra sức khỏe cấu hình.
 */
(function (root) {
  'use strict';
  const SCHEMA = root.ZIPAUTO_STEP_SCHEMA;
  const UI = root.StudioUI;

  const CATS = [
    ['select2', 'Select2 / Brand / Provider'], ['form', 'Form / Ngày / Nút'], ['table', 'Bảng & Trạng thái tải'],
    ['security', 'Bảo mật / Phiên / OTP'], ['modules', 'Module nghiệp vụ (01–16)'], ['custom_data', 'Module 13 (Custom Data)'], ['custom', 'Tùy biến (Custom)']
  ];
  const catLabel = (c) => (CATS.find((x) => x[0] === c) || [c, c])[1];
  const blank = (key) => ({ label: key, category: 'custom', primary: '', backups: [], timeout: 10000, attr: '', visibleOnly: false, nth: 0 });

  root.StudioDom = function (studio) {
    const { $, esc, toast } = studio;
    const C = () => studio.cfg;

    let scope = 'GLOBAL';
    const openKeys = new Set();
    const liveRes = new Map(); // `${key}|${brand}` -> { selector: kết quả test }
    let usageMap = {};

    // ------------------------------------------------------------ Dữ liệu dẫn xuất
    function forEachStep(fn) {
      for (const [mid, m] of Object.entries(C().modules)) {
        (m.steps || []).forEach((s, si) => fn(s, { mid, si, brand: null, m }));
        for (const [bid, ov] of Object.entries(m.brandOverrides || {})) (ov.steps || []).forEach((s, si) => fn(s, { mid, si, brand: bid, m }));
      }
    }

    function computeUsage() {
      usageMap = {};
      forEachStep((s, loc) => {
        if (s.selectorKey) (usageMap[s.selectorKey] = usageMap[s.selectorKey] || []).push({ name: s.name || s.type, mid: loc.mid, si: loc.si, brand: loc.brand, code: loc.m.code });
      });
    }

    /** Chuỗi selector theo thứ tự ưu tiên Tầng 1 → 2 → 3. Trả về [{ sel, tier }]. */
    function buildChain(stepObj, key, brandId) {
      const cfg = C();
      const items = [];
      const push = (sel, tier) => { const s = (sel || '').trim(); if (s && !items.some((x) => x.sel === s)) items.push({ sel: s, tier }); };
      if (stepObj) {
        push(stepObj.selector, 'Tầng 1: Step');
        (stepObj.backupSelectors || []).forEach((x) => push(x, 'Tầng 1: Step'));
      }
      if (key) {
        const b = brandId && cfg.brands[brandId];
        const be = b && b.selectors && b.selectors[key];
        if (be) { push(be.primary, `Tầng 2: Brand ${brandId}`); (be.backups || []).forEach((x) => push(x, `Tầng 2: Brand ${brandId}`)); }
        const ge = cfg.globalSelectors && cfg.globalSelectors[key];
        if (ge) { push(ge.primary, 'Tầng 3: Toàn cục'); (ge.backups || []).forEach((x) => push(x, 'Tầng 3: Toàn cục')); }
      }
      return items;
    }

    const keyKnown = (key) => !key || !!((C().globalSelectors || {})[key] || Object.values(C().brands).some((b) => b.selectors && b.selectors[key]));

    function healthIssues() {
      const cfg = C();
      const out = [];
      const brand0 = cfg.brandOrder[0];
      for (const [mid, m] of Object.entries(cfg.modules)) {
        const lists = [[m.steps, null]].concat(Object.entries(m.brandOverrides || {}).map(([b, ov]) => [ov.steps, b]));
        for (const [steps, bid] of lists) {
          (steps || []).forEach((s, si) => {
            if (s.enabled === false || s.disabled) return;
            const chain = buildChain(s, s.selectorKey, bid || brand0);
            SCHEMA.validate(s, { chainLen: chain.length, keyKnown: keyKnown(s.selectorKey) }).forEach((v) => out.push({
              level: v.level, msg: v.msg, mid, si, brand: bid,
              where: `[${m.code || '—'}] ${m.name}${bid ? ` · Brand ${bid}` : ''} · Bước #${si + 1} “${s.name || s.type}”`
            }));
          });
        }
      }
      for (const [k, g] of Object.entries(cfg.globalSelectors || {})) {
        if (!(g.primary || '').trim() && !(g.backups || []).length) out.push({ level: 'warn', msg: `DOM Key "${k}" chưa có selector nào.`, where: 'Tầng 3 · Toàn cục', key: k });
      }
      for (const b of Object.values(cfg.brands)) {
        for (const k of Object.keys(b.selectors || {})) {
          if (!(cfg.globalSelectors || {})[k]) out.push({ level: 'info', msg: `Ghi đè Brand cho key "${k}" nhưng key này không có ở Tầng 3 (chỉ dùng khi bước tham chiếu đúng key).`, where: `Tầng 2 · Brand ${b.label || b.id}`, brandScope: b.id, key: k });
        }
      }
      return out;
    }

    // ------------------------------------------------------------ Điều hướng cây (cột trái)
    function renderNav() {
      const nav = $('dom-nav');
      if (!nav) return;
      const cfg = C();
      const item = (val, icon, label, badge, extra) =>
        `<button type="button" class="nav-item${scope === val ? ' active' : ''}" data-scope="${esc(val)}"><span class="ni-icon">${icon}</span><span class="ni-label">${esc(label)}</span>${badge !== '' && badge != null ? `<span class="ni-badge${extra || ''}">${esc(badge)}</span>` : ''}</button>`;
      const issues = healthIssues().filter((i) => i.level !== 'info').length;
      nav.innerHTML = `
        <div class="nav-group">Tầng 3 · Toàn cục</div>
        ${item('GLOBAL', '🌐', 'Toàn cục (fallback)', Object.keys(cfg.globalSelectors || {}).length)}
        <div class="nav-group">Tầng 2 · Ghi đè theo Brand</div>
        ${studio.orderedBrands().map((b) => item('BRAND:' + b.id, '🏷', b.label || b.id, Object.keys(b.selectors || {}).length)).join('')}
        <div class="nav-group">Tầng 1 · Bước trong Flow</div>
        ${cfg.moduleOrder.map((mid) => {
          const m = cfg.modules[mid];
          return m ? item('STEP:' + mid, '⚡', `${m.code || '—'} · ${m.name}`, (m.steps || []).length) : '';
        }).join('')}
        <div class="nav-group">Công cụ</div>
        ${item('HEALTH', '🩺', 'Kiểm tra cấu hình', issues || '✓', issues ? ' warn' : ' ok')}`;
    }

    // ------------------------------------------------------------ Thẻ DOM Key (Tầng 3 / Tầng 2)
    function keyCard(key, brandObj) {
      const cfg = C();
      const isGlobal = !brandObj;
      const brandId = brandObj && brandObj.id;
      const g = cfg.globalSelectors[key] || blank(key);
      const getBEntry = () => (brandObj && brandObj.selectors ? brandObj.selectors[key] : null);
      const bEntry = getBEntry();
      const entry = isGlobal ? g : (bEntry || g);
      const editable = isGlobal || !!bEntry;
      const uses = usageMap[key] || [];
      const ovBrands = Object.values(cfg.brands).filter((b) => b.selectors && b.selectors[key]);
      const open = openKeys.has(key);
      const card = document.createElement('div');
      card.className = `dom-card${bEntry ? ' has-override' : ''}${open ? ' is-open' : ''}`;
      card.dataset.key = key;

      const tier = isGlobal ? '<span class="badge tier-global">Tầng 3</span>'
        : (bEntry ? '<span class="badge tier-brand">Tầng 2 · ghi đè</span>' : '<span class="badge">kế thừa Tầng 3</span>');
      card.innerHTML = `
        <div class="dom-head">
          <button type="button" class="btn sm k-toggle" title="Mở / thu gọn">${open ? '▾' : '▸'}</button>
          <strong class="mono k-name">${esc(key)}</strong>
          ${tier}<span class="badge">${esc(catLabel(g.category || 'custom'))}</span>
          <span class="badge ${uses.length ? 'ok' : ''}" title="Số bước đang tham chiếu key này">${uses.length ? `dùng ở ${uses.length} bước` : 'chưa dùng'}</span>
          ${isGlobal && ovBrands.length ? `<span class="badge tier-brand">ghi đè ở ${ovBrands.length} Brand</span>` : ''}
          <span class="dom-pri mono" title="${esc(entry.primary || '')}">${esc(entry.primary || '— chưa có selector —')}</span>
          <div class="btn-row">
            <button type="button" class="btn sm" data-act="test" title="Test chuỗi selector trên tab CRM đang mở">🔍 Test</button>
            ${!isGlobal && !bEntry ? '<button type="button" class="btn sm primary" data-act="ovr-on">＋ Ghi đè Brand này</button>' : ''}
            ${!isGlobal && bEntry ? '<button type="button" class="btn sm danger" data-act="ovr-off">↺ Bỏ ghi đè</button>' : ''}
            ${isGlobal ? '<button type="button" class="btn sm" data-act="dup" title="Nhân bản key">❐</button><button type="button" class="btn sm" data-act="rename" title="Đổi tên key (cập nhật mọi bước)">✎</button>' : ''}
            ${isGlobal && ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS[key] ? '<button type="button" class="btn sm" data-act="default" title="Khôi phục mặc định">↺</button>' : ''}
            ${isGlobal ? '<button type="button" class="btn sm danger" data-act="del" title="Xóa key">✕</button>' : ''}
          </div>
        </div>
        <div class="dom-body"></div>`;

      const head = card.querySelector('.dom-head');
      const target = () => (isGlobal ? cfg.globalSelectors[key] : getBEntry());
      const chain = () => buildChain(null, key, brandId);
      const resKey = `${key}|${brandId || ''}`;
      const refreshChain = () => { const el = card.querySelector('.chain-preview'); if (el) el.innerHTML = UI.chainHtml(chain(), liveRes.get(resKey)); };
      const refreshHead = () => { const p = head.querySelector('.dom-pri'); const e = (isGlobal ? cfg.globalSelectors[key] : (getBEntry() || cfg.globalSelectors[key])) || {}; p.textContent = e.primary || '— chưa có selector —'; p.title = e.primary || ''; };

      function fillBody() {
        const body = card.querySelector('.dom-body');
        const e = isGlobal ? cfg.globalSelectors[key] : (getBEntry() || g);
        const ed = isGlobal || !!getBEntry();
        body.innerHTML = `
          <div class="grid-3">
            <label class="field"><span>Tên mô tả</span><input class="input" data-f="label" value="${esc(g.label || key)}" ${isGlobal ? '' : 'disabled'}/></label>
            <label class="field"><span>Nhóm phần tử</span><select class="input" data-f="category" ${isGlobal ? '' : 'disabled'}>${CATS.map(([v, l]) => `<option value="${v}" ${(g.category || 'custom') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
            <div class="field"><span>CSS Selector chính ${isGlobal ? '(Tầng 3)' : '(Tầng 2 · Brand)'}</span>
              <div class="sel-line"><input class="input mono" data-f="primary" value="${esc(e.primary || '')}" ${ed ? '' : 'disabled'}/>
                <button type="button" class="btn sm" data-act="pick" title="Chọn phần tử trực tiếp trên trang CRM" ${ed ? '' : 'disabled'}>🎯</button>
                <button type="button" class="btn sm" data-act="hl" title="Highlight trên trang">💡</button></div></div>
          </div>
          <div class="grid-4">
            <label class="field"><span>Timeout mặc định (ms)</span><input type="number" min="0" class="input mono" data-f="timeout" value="${esc(e.timeout != null ? e.timeout : 10000)}" ${ed ? '' : 'disabled'}/></label>
            <label class="field"><span>Thuộc tính HTML</span><input class="input mono" list="html-attr-list" data-f="attr" value="${esc(e.attr || '')}" placeholder="innerText, value, href..." ${ed ? '' : 'disabled'}/></label>
            <label class="field"><span>Chỉ số phần tử (nth)</span><input type="number" min="0" class="input mono" data-f="nth" value="${esc(e.nth || 0)}" ${ed ? '' : 'disabled'}/></label>
            <label class="check-field" style="margin-top:20px"><input type="checkbox" data-f="visibleOnly" ${e.visibleOnly ? 'checked' : ''} ${ed ? '' : 'disabled'}/> Chỉ lấy phần tử hiển thị</label>
          </div>
          <div class="field"><span>Backup selectors ${ed ? '(thử lần lượt từ trên xuống)' : ''}</span>
            ${ed ? '<div class="bak-host"></div>' : '<p class="muted">Đang kế thừa Tầng 3 — bấm “＋ Ghi đè Brand này” để chỉnh riêng cho Brand.</p>'}</div>
          <div class="chain-preview"></div>
          ${uses.length ? `<div class="usage-row"><span class="muted">Đang được dùng bởi:</span>${uses.slice(0, 14).map((u) => `<button type="button" class="chip-btn" data-act="goto" data-mid="${esc(u.mid)}" data-si="${u.si}" data-brand="${esc(u.brand || '')}">[${esc(u.code || '—')}] #${u.si + 1} ${esc(u.name)}${u.brand ? ' · ' + esc(u.brand) : ''}</button>`).join('')}${uses.length > 14 ? `<span class="muted">+${uses.length - 14} bước nữa</span>` : ''}</div>` : ''}
          ${isGlobal ? `<div class="usage-row"><span class="muted">Ghi đè theo Brand:</span>${studio.orderedBrands().map((b) => `<button type="button" class="chip-btn${b.selectors && b.selectors[key] ? ' on' : ''}" data-act="brand" data-brand="${esc(b.id)}">${esc(b.label || b.id)} ${b.selectors && b.selectors[key] ? '★' : '·'}</button>`).join('')}</div>` : ''}`;
        const host = body.querySelector('.bak-host');
        if (host && e) { if (!Array.isArray(e.backups)) e.backups = []; UI.selectorList(host, e.backups, { toast, onChange: () => { studio.markDirty(); refreshChain(); } }); }
        refreshChain();
      }
      if (open) fillBody();

      // Sửa trường (ủy quyền sự kiện)
      const onField = (ev) => {
        const el = ev.target.closest('[data-f]');
        if (!el) return;
        const t = target();
        if (!t) return;
        const f = el.dataset.f;
        if (el.type === 'checkbox') t[f] = el.checked;
        else if (el.type === 'number') t[f] = Number(el.value) || 0;
        else t[f] = (f === 'label' || f === 'category') ? el.value : el.value.trim();
        if (f === 'primary') { refreshHead(); refreshChain(); }
        if (f === 'label') studio.refreshKeyDatalist();
      };
      card.addEventListener('input', onField);
      card.addEventListener('change', onField);

      card.addEventListener('click', async (ev) => {
        const btn = ev.target.closest('button');
        if (!btn) return;
        if (btn.classList.contains('k-toggle')) { if (openKeys.has(key)) openKeys.delete(key); else openKeys.add(key); renderMain(); return; }
        const act = btn.dataset.act;
        if (!act) return;
        try {
          if (act === 'test') {
            const items = chain();
            const rs = await UI.test(items.map((i) => i.sel));
            const map = {}; rs.forEach((r) => { map[r.sel] = r; });
            liveRes.set(resKey, map);
            if (!openKeys.has(key)) { openKeys.add(key); renderMain(); } else refreshChain();
            const hit = rs.filter((r) => r.count).length;
            toast(hit ? `✓ ${hit}/${rs.length} selector khớp phần tử trên trang.` : '✗ Không selector nào khớp trên trang đang mở.', !!hit);
          } else if (act === 'hl') {
            const n = await UI.highlight(chain().map((i) => i.sel));
            toast(n ? `Đã highlight ${n} phần tử trên trang CRM (3 giây).` : 'Không có phần tử nào khớp.', !!n);
          } else if (act === 'pick') {
            toast('Chuyển sang tab CRM — click vào phần tử cần lấy selector (Esc để huỷ)...');
            const r = await UI.pick();
            if (!r) return toast('Đã huỷ chọn phần tử.', false);
            const t = target();
            if (t) { t.primary = r.selector; studio.markDirty(); fillBody(); refreshHead(); toast(`🎯 Đã lấy selector: ${r.selector}`); }
          } else if (act === 'ovr-on') {
            brandObj.selectors[key] = { primary: g.primary || '', backups: [...(g.backups || [])], timeout: g.timeout != null ? g.timeout : 10000, attr: g.attr || '', visibleOnly: !!g.visibleOnly, nth: g.nth || 0 };
            openKeys.add(key); studio.markDirty(); studio.renderBrands(); render();
          } else if (act === 'ovr-off') {
            delete brandObj.selectors[key]; studio.markDirty(); studio.renderBrands(); render();
          } else if (act === 'dup') {
            let nk = `${key}_copy`, n = 2;
            while (cfg.globalSelectors[nk]) nk = `${key}_copy${n++}`;
            cfg.globalSelectors[nk] = JSON.parse(JSON.stringify(cfg.globalSelectors[key]));
            cfg.globalSelectors[nk].label = `${g.label || key} (bản sao)`;
            openKeys.add(nk); studio.markDirty(); render(); toast(`Đã nhân bản thành "${nk}".`);
          } else if (act === 'rename') renameKey(key);
          else if (act === 'default') {
            cfg.globalSelectors[key] = JSON.parse(JSON.stringify(ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS[key]));
            studio.markDirty(); render(); toast(`Đã khôi phục DOM Key "${key}" về mặc định.`);
          } else if (act === 'del') {
            const n = (usageMap[key] || []).length;
            if (!confirm(`Xóa DOM Key "${key}"?${n ? `\nĐang có ${n} bước tham chiếu key này — các bước đó sẽ mất selector.` : ''}`)) return;
            delete cfg.globalSelectors[key]; studio.markDirty(); render();
          } else if (act === 'goto') studio.flows.openStep(btn.dataset.mid, Number(btn.dataset.si), btn.dataset.brand || 'DEFAULT');
          else if (act === 'brand') { openKeys.add(key); setScope('BRAND:' + btn.dataset.brand); }
        } catch (e) { toast(e.message, false); }
      });
      return card;
    }

    function renameKey(old) {
      const cfg = C();
      const nk = (prompt(`Đổi tên DOM Key "${old}" thành:`, old) || '').trim().replace(/\s+/g, '_');
      if (!nk || nk === old) return;
      if (!/^[\w.-]+$/.test(nk)) return toast('Tên key chỉ gồm chữ, số, dấu _ . -', false);
      if (cfg.globalSelectors[nk]) return toast(`Key "${nk}" đã tồn tại.`, false);
      cfg.globalSelectors[nk] = cfg.globalSelectors[old];
      delete cfg.globalSelectors[old];
      for (const b of Object.values(cfg.brands)) {
        if (b.selectors && b.selectors[old]) { b.selectors[nk] = b.selectors[old]; delete b.selectors[old]; }
      }
      let n = 0;
      forEachStep((s) => { if (s.selectorKey === old) { s.selectorKey = nk; n++; } });
      if (openKeys.delete(old)) openKeys.add(nk);
      studio.markDirty(); studio.renderAll();
      toast(`Đã đổi "${old}" → "${nk}" (cập nhật ${n} bước).`);
    }

    // ------------------------------------------------------------ Phạm vi Tầng 1 (các bước)
    function renderStepScope(wrap, hint, q) {
      const cfg = C();
      const modId = scope.slice(5);
      const m = cfg.modules[modId];
      if (!m) { wrap.innerHTML = '<div class="empty-state">Module không tồn tại.</div>'; return; }
      const steps = m.steps || [];
      hint.innerHTML = `Đang xem <strong>Tầng 1 (Step)</strong> của <strong>${esc(m.name)}</strong> — selector ở đây ưu tiên cao nhất, sau đó rơi về Brand (Tầng 2) và Toàn cục (Tầng 3) qua <code>DOM Key</code>. Các bước ghi đè riêng theo Brand chỉnh trong Tab Flows.`;
      const brandId = cfg.brandOrder[0];
      let n = 0;
      steps.forEach((s, si) => {
        const t = SCHEMA.TYPES[s.type] || { label: s.type, icon: '❔', selector: 'optional' };
        if (t.selector === 'none') return;
        const hay = `${s.name || ''} ${s.note || ''} ${s.type} ${s.selector || ''} ${s.selectorKey || ''} ${(s.backupSelectors || []).join(' ')}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        n++;
        const card = document.createElement('div');
        card.className = 'dom-card has-override';
        card.innerHTML = `
          <div class="dom-head"><span class="step-num">#${si + 1}</span><span class="type-chip"><i>${t.icon}</i>${esc(t.label)}</span><strong>${esc(s.name || s.type)}</strong>
            <div class="btn-row"><button type="button" class="btn sm" data-act="test">🔍 Test</button><button type="button" class="btn sm" data-act="open">Mở trong Flow</button></div></div>
          <div class="grid-3">
            <div class="field"><span>CSS Selector chính (Tầng 1)</span><div class="sel-line"><input class="input mono" data-f="selector" value="${esc(s.selector || '')}"/><button type="button" class="btn sm" data-act="pick">🎯</button></div></div>
            <label class="field"><span>DOM Key (kế thừa Tầng 2 → 3)</span><input class="input mono" data-f="selectorKey" list="selector-keys-datalist" value="${esc(s.selectorKey || '')}"/></label>
            <label class="field"><span>Thuộc tính HTML</span><input class="input mono" data-f="attr" list="html-attr-list" value="${esc(s.attr || '')}"/></label>
          </div>
          <div class="grid-4">
            <label class="field"><span>Timeout (ms)</span><input type="number" min="0" class="input mono" data-f="timeout" value="${esc(s.timeout || 10000)}"/></label>
            <label class="field"><span>Chỉ số phần tử (nth)</span><input type="number" min="0" class="input mono" data-f="nth" value="${esc(s.nth || 0)}"/></label>
            <label class="field"><span>Điều kiện chờ</span><select class="input" data-f="waitUntil">${[['present', 'Có trong DOM'], ['visible', 'Đang hiển thị'], ['clickable', 'Có thể click']].map(([v, l]) => `<option value="${v}" ${(s.waitUntil || 'present') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <label class="check-field" style="margin-top:20px"><input type="checkbox" data-f="visibleOnly" ${s.visibleOnly ? 'checked' : ''}/> Chỉ lấy phần tử hiển thị</label>
          </div>
          <div class="field"><span>Backup selectors (Tầng 1)</span><div class="bak-host"></div></div>
          <div class="chain-preview"></div>`;
        const resKey = `step|${modId}|${si}`;
        const refresh = () => { card.querySelector('.chain-preview').innerHTML = UI.chainHtml(buildChain(s, s.selectorKey, brandId), liveRes.get(resKey)); };
        const mark = () => { if (m.builtin) m.useCustomSteps = true; studio.markDirty(); };
        if (!Array.isArray(s.backupSelectors)) s.backupSelectors = [];
        UI.selectorList(card.querySelector('.bak-host'), s.backupSelectors, { toast, onChange: () => { mark(); refresh(); } });
        const onField = (ev) => {
          const el = ev.target.closest('[data-f]');
          if (!el) return;
          const f = el.dataset.f;
          if (el.type === 'checkbox') s[f] = el.checked;
          else if (el.type === 'number') s[f] = Number(el.value) || 0;
          else s[f] = el.value.trim();
          mark(); refresh();
        };
        card.addEventListener('input', onField);
        card.addEventListener('change', onField);
        card.addEventListener('click', async (ev) => {
          const btn = ev.target.closest('button[data-act]');
          if (!btn) return;
          try {
            if (btn.dataset.act === 'open') studio.flows.openStep(modId, si, 'DEFAULT');
            else if (btn.dataset.act === 'test') {
              const items = buildChain(s, s.selectorKey, brandId);
              const rs = await UI.test(items.map((i) => i.sel));
              const map = {}; rs.forEach((r) => { map[r.sel] = r; });
              liveRes.set(resKey, map); refresh();
              toast(rs.some((r) => r.count) ? '✓ Có selector khớp trên trang.' : '✗ Không selector nào khớp.', rs.some((r) => r.count));
            } else if (btn.dataset.act === 'pick') {
              toast('Chuyển sang tab CRM — click vào phần tử cần lấy selector (Esc để huỷ)...');
              const r = await UI.pick();
              if (!r) return toast('Đã huỷ chọn phần tử.', false);
              s.selector = r.selector; card.querySelector('[data-f="selector"]').value = r.selector; mark(); refresh();
              toast(`🎯 Đã lấy selector: ${r.selector}`);
            }
          } catch (e) { toast(e.message, false); }
        });
        refresh();
        wrap.appendChild(card);
      });
      if (!n) wrap.innerHTML = '<div class="empty-state">Không có bước nào cần selector khớp bộ lọc.</div>';
    }

    // ------------------------------------------------------------ Kiểm tra sức khỏe
    function renderHealth(wrap, hint) {
      const issues = healthIssues();
      const icon = { error: '⛔', warn: '⚠️', info: 'ℹ️' };
      hint.innerHTML = 'Quét toàn bộ Flow, bước, DOM key và ghi đè Brand để tìm cấu hình thiếu hoặc sai.';
      if (!issues.length) { wrap.innerHTML = '<div class="empty-state">✓ Không phát hiện vấn đề nào. Cấu hình DOM và các bước đều hợp lệ.</div>'; return; }
      const order = { error: 0, warn: 1, info: 2 };
      issues.sort((a, b) => order[a.level] - order[b.level]);
      issues.forEach((it) => {
        const row = document.createElement('div');
        row.className = `health-item ${it.level}`;
        row.innerHTML = `<span class="hi-icon">${icon[it.level]}</span><div class="hi-main"><strong>${esc(it.where)}</strong><span>${esc(it.msg)}</span></div>
          <button type="button" class="btn sm">Mở</button>`;
        row.querySelector('button').addEventListener('click', () => {
          if (it.mid) studio.flows.openStep(it.mid, it.si, it.brand || 'DEFAULT');
          else if (it.brandScope) { openKeys.add(it.key); setScope('BRAND:' + it.brandScope); }
          else if (it.key) openKey(it.key);
        });
        wrap.appendChild(row);
      });
    }

    // ------------------------------------------------------------ Vẽ chính
    function renderMain() {
      const cfg = C();
      const wrap = $('dom-list');
      const hint = $('dom-hint');
      if (!wrap) return;
      wrap.innerHTML = '';
      computeUsage();
      const q = ($('dom-search').value || '').trim().toLowerCase();
      const catFilter = $('dom-cat-filter').value || '';
      if (!cfg.globalSelectors) cfg.globalSelectors = {};

      if (scope === 'HEALTH') return renderHealth(wrap, hint);
      if (scope.startsWith('STEP:')) return renderStepScope(wrap, hint, q);

      const isGlobal = scope === 'GLOBAL';
      const brandObj = isGlobal ? null : cfg.brands[scope.slice(6)];
      if (!isGlobal && !brandObj) { scope = 'GLOBAL'; return renderMain(); }
      if (brandObj && !brandObj.selectors) brandObj.selectors = {};

      hint.innerHTML = isGlobal
        ? `<strong>Tầng 3 · Toàn cục</strong> — ${Object.keys(cfg.globalSelectors).length} DOM key dùng chung. Mỗi Brand có thể ghi đè riêng ở Tầng 2.`
        : `<strong>Tầng 2 · Brand “${esc(brandObj.label || brandObj.id)}”</strong> — chỉ những key bật ghi đè mới chạy trước Tầng Toàn cục.`;

      const keys = new Set(Object.keys(cfg.globalSelectors));
      if (brandObj) Object.keys(brandObj.selectors).forEach((k) => keys.add(k));

      const groups = {};
      for (const key of keys) {
        const g = cfg.globalSelectors[key] || blank(key);
        const e = (!isGlobal && brandObj.selectors[key]) || g;
        const cat = g.category || 'custom';
        if (catFilter && cat !== catFilter) continue;
        if (q && !`${key} ${g.label || ''} ${e.primary || ''} ${(e.backups || []).join(' ')}`.toLowerCase().includes(q)) continue;
        (groups[cat] = groups[cat] || []).push(key);
      }
      let n = 0;
      const catOrder = CATS.map((c) => c[0]).concat(Object.keys(groups).filter((c) => !CATS.some((x) => x[0] === c)));
      for (const cat of catOrder) {
        if (!groups[cat]) continue;
        const head = document.createElement('div');
        head.className = 'dom-group-head';
        head.textContent = `${catLabel(cat)} (${groups[cat].length})`;
        wrap.appendChild(head);
        groups[cat].forEach((k) => { wrap.appendChild(keyCard(k, brandObj)); n++; });
      }
      if (!n) wrap.innerHTML = '<div class="empty-state">Không có DOM key nào khớp bộ lọc.</div>';
      studio.refreshKeyDatalist();
    }

    function render() { renderNav(); renderMain(); }

    function setScope(s) { scope = s; render(); }
    function openKey(key) {
      scope = 'GLOBAL';
      $('dom-search').value = key;
      $('dom-cat-filter').value = '';
      openKeys.add(key);
      studio.gotoTab('dom');
      render();
    }

    // ------------------------------------------------------------ Điều khiển thanh công cụ
    $('dom-nav').addEventListener('click', (e) => { const b = e.target.closest('[data-scope]'); if (b) setScope(b.dataset.scope); });
    $('dom-search').addEventListener('input', renderMain);
    $('dom-cat-filter').addEventListener('change', renderMain);
    $('btn-dom-expand').addEventListener('click', () => { document.querySelectorAll('#dom-list .dom-card[data-key]').forEach((c) => openKeys.add(c.dataset.key)); renderMain(); });
    $('btn-dom-collapse').addEventListener('click', () => { openKeys.clear(); renderMain(); });

    $('btn-add-dom-key').addEventListener('click', () => {
      const cfg = C();
      const key = (prompt('Nhập mã DOM Key mới (vd: brand_select, custom_btn):') || '').trim().replace(/\s+/g, '_');
      if (!key) return;
      if (!/^[\w.-]+$/.test(key)) return toast('Tên key chỉ gồm chữ, số, dấu _ . -', false);
      if (!cfg.globalSelectors) cfg.globalSelectors = {};
      if (!cfg.globalSelectors[key]) cfg.globalSelectors[key] = blank(key);
      if (scope.startsWith('BRAND:') && cfg.brands[scope.slice(6)]) {
        const b = cfg.brands[scope.slice(6)];
        b.selectors = b.selectors || {};
        b.selectors[key] = { primary: '', backups: [], timeout: 10000, attr: '', visibleOnly: false, nth: 0 };
        studio.renderBrands();
      } else if (scope !== 'GLOBAL') scope = 'GLOBAL';
      openKeys.add(key);
      studio.markDirty(); render();
      toast(`Đã thêm DOM Key "${key}".`);
    });

    $('btn-seed-dom-presets').addEventListener('click', () => {
      const cfg = C();
      const defs = ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS;
      let added = 0;
      for (const [k, v] of Object.entries(defs)) if (!cfg.globalSelectors[k]) { cfg.globalSelectors[k] = JSON.parse(JSON.stringify(v)); added++; }
      studio.markDirty(); render();
      toast(added ? `Đã nạp bổ sung ${added} DOM key chuẩn của ZIPAUTO Studio.` : 'Đã có đầy đủ DOM key chuẩn.');
    });

    $('btn-reset-all-dom').addEventListener('click', () => {
      const cfg = C();
      if (scope === 'GLOBAL') {
        if (!confirm('Khôi phục TOÀN BỘ DOM Tầng 3 (Toàn cục) về mặc định?')) return;
        cfg.globalSelectors = JSON.parse(JSON.stringify(ZIPAUTO_CONFIG.DEFAULTS.GLOBAL_SELECTORS));
        studio.markDirty(); render(); toast('Đã khôi phục DOM Toàn cục về mặc định.');
      } else if (scope.startsWith('BRAND:')) {
        const b = cfg.brands[scope.slice(6)];
        if (!b || !confirm(`Xóa toàn bộ ghi đè DOM Tầng 2 của Brand "${b.label || b.id}"?`)) return;
        b.selectors = {};
        studio.markDirty(); studio.renderBrands(); render(); toast('Đã xóa toàn bộ ghi đè DOM của Brand.');
      } else if (scope.startsWith('STEP:')) {
        const mid = scope.slice(5);
        const def = ZIPAUTO_CONFIG.DEFAULTS.MODULES[mid];
        if (!def) return toast('Flow tùy biến này không có bộ bước mặc định gốc.', false);
        if (!confirm(`Khôi phục toàn bộ bước & DOM Tầng 1 của "${cfg.modules[mid].name}" về mặc định?`)) return;
        cfg.modules[mid].steps = JSON.parse(JSON.stringify(def.steps || []));
        cfg.modules[mid].useCustomSteps = false;
        studio.markDirty(); studio.renderAll(); toast('Đã khôi phục các bước về mặc định.');
      } else toast('Phạm vi này không có mặc định để khôi phục.', false);
    });

    return {
      render, renderNav, setScope, openKey, buildChain, keyKnown,
      getScope: () => scope,
      reset() { scope = 'GLOBAL'; openKeys.clear(); liveRes.clear(); },
      onBrandRemoved(id) { if (scope === `BRAND:${id}`) scope = 'GLOBAL'; }
    };
  };
})(window);
