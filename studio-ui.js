/**
 * ZIPAUTO Studio v3.4 — Tiện ích UI dùng chung cho Settings Studio.
 *  - sortable: kéo thả sắp xếp bằng tay cầm (⠿)
 *  - selectorList: trình sửa danh sách selector (thêm / xóa / lên / xuống / test)
 *  - test / highlight / pick: làm việc trực tiếp với tab CRM đang mở (chrome.scripting)
 */
(function (root) {
  'use strict';

  const esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  let getCfg = () => ({ brands: {}, modules: {}, customDomains: [] });
  const init = (fn) => { getCfg = fn; };

  // ---------------------------------------------------------------- Kéo thả
  /** container: phần tử cha. o: { item, handle, onMove(from, to) }. Mỗi item cần data-idx = chỉ số gốc. */
  function sortable(container, o) {
    let dragEl = null;
    container.addEventListener('mousedown', (e) => {
      const h = e.target.closest(o.handle);
      if (!h) return;
      const it = h.closest(o.item);
      if (it && it.parentElement === container) it.draggable = true;
    });
    container.addEventListener('mouseup', () => {
      container.querySelectorAll(o.item).forEach((i) => { if (!dragEl) i.draggable = false; });
    });
    container.addEventListener('dragstart', (e) => {
      const it = e.target.closest ? e.target.closest(o.item) : null;
      if (!it || it.parentElement !== container || !it.draggable) return;
      dragEl = it;
      it.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', it.dataset.idx || ''); } catch (_) {}
    });
    container.addEventListener('dragover', (e) => {
      if (!dragEl) return;
      e.preventDefault();
      const over = e.target.closest ? e.target.closest(o.item) : null;
      if (!over || over === dragEl || over.parentElement !== container) return;
      const r = over.getBoundingClientRect();
      const after = (e.clientY - r.top) > r.height / 2;
      container.insertBefore(dragEl, after ? over.nextSibling : over);
    });
    container.addEventListener('dragend', () => {
      if (!dragEl) return;
      const items = Array.from(container.children).filter((c) => c.matches(o.item));
      const from = Number(dragEl.dataset.idx);
      const to = items.indexOf(dragEl);
      dragEl.classList.remove('is-dragging');
      dragEl.draggable = false;
      dragEl = null;
      if (from !== to && !isNaN(from)) o.onMove(from, to);
    });
  }

  // ---------------------------------------------------------------- Chain preview
  function chainHtml(items, results) {
    if (!items.length) return '<span class="muted">Chưa có CSS selector nào.</span>';
    return '<span>Chuỗi fallback thực tế:</span>' + items.map((it) => {
      const r = results && results[it.sel];
      const cls = r ? (r.error || !r.count ? 'bad' : 'ok') : '';
      const meta = r ? (r.error ? ' ⚠' : ` ×${r.count}`) : '';
      const tip = `${it.tier}${r && r.text ? ' — ' + r.text : ''}${r && r.error ? ' — ' + r.error : ''}`;
      return `<span class="chain-chip ${cls}" title="${esc(tip)}">${esc(it.sel)}${meta}</span>`;
    }).join('<span class="chain-arrow">→</span>');
  }

  // ---------------------------------------------------------------- Tab CRM
  function crmHosts() {
    const cfg = getCfg();
    const set = new Set(['zbetd.com', 'd002d.com', 'cpbackend.com']);
    const add = (u) => { try { set.add(new URL(/^https?:/.test(u) ? u : 'https://' + u).hostname); } catch (_) {} };
    Object.values(cfg.brands || {}).forEach((b) => { add(b.reportHost); add(b.adminHost); });
    (cfg.customDomains || []).forEach(add);
    Object.values(cfg.modules || {}).forEach((m) => {
      if (m.customUrl) add(m.customUrl);
      Object.values(m.brandOverrides || {}).forEach((ov) => { if (ov.customUrl) add(ov.customUrl); });
    });
    return Array.from(set);
  }

  async function findCrmTab() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) throw new Error('Tính năng này chỉ chạy trong extension.');
    const hosts = crmHosts();
    const me = await new Promise((r) => chrome.tabs.getCurrent((t) => r(t || null)));
    const tabs = await chrome.tabs.query({});
    const ok = tabs.filter((t) => {
      if (!t.url || !/^https?:/.test(t.url) || (me && t.id === me.id)) return false;
      try { const h = new URL(t.url).hostname; return hosts.some((x) => h === x || h.endsWith('.' + x)); } catch (_) { return false; }
    });
    ok.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    if (!ok.length) throw new Error('Chưa có tab CRM nào đang mở. Hãy mở trang CRM cần thao tác rồi thử lại.');
    return { tab: ok[0], me };
  }

  async function runInTab(func, args, o) {
    const { tab, me } = await findCrmTab();
    if (o && o.focus) {
      await chrome.tabs.update(tab.id, { active: true });
      try { await chrome.windows.update(tab.windowId, { focused: true }); } catch (_) {}
    }
    try {
      const res = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args: args || [] });
      return res && res[0] ? res[0].result : null;
    } catch (e) {
      throw new Error('Không thao tác được trên tab CRM (chưa cấp quyền domain hoặc trang chưa tải xong): ' + e.message);
    } finally {
      if (o && o.focus && me) {
        try { await chrome.tabs.update(me.id, { active: true }); await chrome.windows.update(me.windowId, { focused: true }); } catch (_) {}
      }
    }
  }

  // Các hàm dưới đây được serialize và chạy TRONG trang CRM — phải tự đứng được, không dùng biến ngoài.
  function pageProbe(selectors) {
    return selectors.map((sel) => {
      try {
        const nodes = Array.from(document.querySelectorAll(sel));
        const vis = nodes.filter((n) => n.getClientRects().length > 0);
        const f = nodes[0];
        return { sel, count: nodes.length, visible: vis.length, text: f ? String(f.innerText || f.value || '').trim().replace(/\s+/g, ' ').slice(0, 60) : '' };
      } catch (_) { return { sel, error: 'Selector không hợp lệ', count: 0 }; }
    });
  }

  function pageHighlight(selectors) {
    let total = 0, first = null;
    selectors.forEach((sel) => {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          total++; if (!first) first = el;
          const prev = [el.style.outline, el.style.outlineOffset];
          el.style.outline = '3px solid #ea4b1f'; el.style.outlineOffset = '2px';
          setTimeout(() => { el.style.outline = prev[0]; el.style.outlineOffset = prev[1]; }, 3000);
        });
      } catch (_) {}
    });
    if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return total;
  }

  function pagePicker() {
    return new Promise((resolve) => {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #ea4b1f;background:rgba(234,75,31,.15);border-radius:3px';
      const tip = document.createElement('div');
      tip.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483647;background:#16181d;color:#fff;font:13px system-ui,sans-serif;padding:8px 14px;border-radius:8px;pointer-events:none';
      tip.textContent = '🎯 ZIPAUTO: click vào phần tử cần lấy selector · Esc để huỷ';
      document.documentElement.append(box, tip);
      const cssEsc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&'));
      const unique = (sel) => { try { return document.querySelectorAll(sel).length === 1; } catch (_) { return false; } };
      const gen = (el) => {
        if (el.id && unique('#' + cssEsc(el.id))) return '#' + cssEsc(el.id);
        const tag = el.tagName.toLowerCase();
        for (const a of ['name', 'data-id', 'placeholder', 'aria-label', 'title']) {
          const v = el.getAttribute(a);
          if (v) { const s = `${tag}[${a}="${v.replace(/"/g, '\\"')}"]`; if (unique(s)) return s; }
        }
        const parts = [];
        let cur = el;
        while (cur && cur.nodeType === 1 && cur !== document.body) {
          let part = cur.tagName.toLowerCase();
          if (cur.id) { parts.unshift('#' + cssEsc(cur.id)); break; }
          const cls = Array.from(cur.classList).filter((c) => !/^(active|open|show|hover|focus|selected|is-|ng-|select2-container--)/.test(c)).slice(0, 2);
          if (cls.length) part += '.' + cls.map(cssEsc).join('.');
          const sibs = cur.parentElement ? Array.from(cur.parentElement.children).filter((c) => c.tagName === cur.tagName) : [];
          if (sibs.length > 1) part += ':nth-of-type(' + (sibs.indexOf(cur) + 1) + ')';
          parts.unshift(part);
          const sel = parts.join(' > ');
          if (unique(sel)) return sel;
          cur = cur.parentElement;
        }
        return parts.join(' > ');
      };
      const move = (e) => {
        const r = e.target.getBoundingClientRect();
        box.style.left = r.left + 'px'; box.style.top = r.top + 'px';
        box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
      };
      const done = (val) => {
        document.removeEventListener('mousemove', move, true);
        document.removeEventListener('click', click, true);
        document.removeEventListener('keydown', key, true);
        box.remove(); tip.remove();
        resolve(val);
      };
      const click = (e) => {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        const el = e.target;
        done({ selector: gen(el), tag: el.tagName.toLowerCase(), text: String(el.innerText || el.value || '').trim().slice(0, 40) });
      };
      const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(null); } };
      document.addEventListener('mousemove', move, true);
      document.addEventListener('click', click, true);
      document.addEventListener('keydown', key, true);
    });
  }

  const test = (selectors) => runInTab(pageProbe, [selectors.filter(Boolean)]).then((r) => r || []);
  const highlight = (selectors) => runInTab(pageHighlight, [selectors.filter(Boolean)]);
  const pick = () => runInTab(pagePicker, [], { focus: true });

  // ---------------------------------------------------------------- Danh sách selector
  /**
   * host: phần tử chứa. arr: mảng selector (sửa trực tiếp). o: { onChange, toast, disabled }.
   */
  function selectorList(host, arr, o) {
    o = o || {};
    function render() {
      host.innerHTML = '';
      arr.forEach((sel, i) => {
        const row = document.createElement('div');
        row.className = 'sel-row';
        row.innerHTML = `<span class="sel-idx">${i + 1}</span>
          <input class="input mono" value="${esc(sel)}" placeholder=".selector-du-phong" ${o.disabled ? 'disabled' : ''}/>
          <span class="sel-badge"></span>
          <button type="button" class="btn sm up" title="Đưa lên" ${i === 0 || o.disabled ? 'disabled' : ''}>↑</button>
          <button type="button" class="btn sm down" title="Đưa xuống" ${i === arr.length - 1 || o.disabled ? 'disabled' : ''}>↓</button>
          <button type="button" class="btn sm tst" title="Test selector này trên tab CRM">🔍</button>
          <button type="button" class="btn sm danger del" title="Xóa" ${o.disabled ? 'disabled' : ''}>✕</button>`;
        const input = row.querySelector('input');
        input.addEventListener('input', () => { arr[i] = input.value.trim(); if (o.onChange) o.onChange(); });
        row.querySelector('.up').addEventListener('click', () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; if (o.onChange) o.onChange(); render(); });
        row.querySelector('.down').addEventListener('click', () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; if (o.onChange) o.onChange(); render(); });
        row.querySelector('.del').addEventListener('click', () => { arr.splice(i, 1); if (o.onChange) o.onChange(); render(); });
        row.querySelector('.tst').addEventListener('click', async () => {
          const badge = row.querySelector('.sel-badge');
          try {
            const [r] = await test([arr[i]]);
            badge.textContent = r.error ? '⚠ sai cú pháp' : `${r.count} khớp`;
            badge.className = 'sel-badge ' + (r.error || !r.count ? 'bad' : 'ok');
          } catch (e) { if (o.toast) o.toast(e.message, false); }
        });
        host.appendChild(row);
      });
      if (!o.disabled) {
        const add = document.createElement('button');
        add.type = 'button'; add.className = 'btn sm'; add.textContent = '＋ Thêm selector dự phòng';
        add.addEventListener('click', () => { arr.push(''); if (o.onChange) o.onChange(); render(); const ins = host.querySelectorAll('.sel-row input'); if (ins.length) ins[ins.length - 1].focus(); });
        host.appendChild(add);
      }
    }
    render();
    return { render };
  }

  root.StudioUI = { esc, init, sortable, chainHtml, selectorList, test, highlight, pick, crmHosts };
})(window);
