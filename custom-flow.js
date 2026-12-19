/**
 * ZIPAUTO v3.1 - Custom Flow Execution Engine.
 * Hỗ trợ Cài đặt sâu đầy đủ cho từng bước:
 *  - Định danh (name, note, enabled), Điều kiện chạy (conditionUrl, conditionSelector)
 *  - Thời gian (timeout, delayBefore, delayAfter, waitUntil) & Xử lý lỗi (onError: continue/retry/pause/stop, maxRetries)
 *  - Hệ thống CSS Selector 3 tầng (Step -> Brand -> Toàn cục) kèm visibleOnly & nth
 *  - Tham số chuyên biệt theo từng step.type
 */
(function (Z) {
  const {
    state, sleep, checkAppStates, setPaused, setStatus,
    waitForElement, waitForElementGone, querySelectorFirst, querySelectorAllFirst,
    sendDataToBackEnd, finalizeModuleAndContinue
  } = Z;

  const BUILD = 'flow-r2';

  /** Lưu chẩn đoán vào storage để vẫn đọc được sau khi tab CRM đã đóng. */
  async function saveDiag(info) {
    const entry = { at: new Date().toISOString(), build: BUILD, url: window.location.href, ...info };
    console.warn('[ZIPAUTO DIAG]', entry);
    try {
      const { ZIPAUTO_DIAG: list = [] } = await chrome.storage.local.get('ZIPAUTO_DIAG');
      await chrome.storage.local.set({ ZIPAUTO_DIAG: [...list, entry].slice(-20) });
    } catch (_) {}
  }

  function interpolate(str, vars) {
    if (typeof str !== 'string') return str;
    return str
      .replace(/\{date_range\}/g, vars.dateRange || '')
      .replace(/\{date_from\}/g, vars.dateFrom || '')
      .replace(/\{date_to\}/g, vars.dateTo || '')
      .replace(/\{brand\}/g, vars.brandLabel || '')
      .replace(/\{brand_id\}/g, vars.brandId || '')
      .replace(/\{input_item\}/g, vars.inputItem || '');
  }

  function isStepEnabled(step) {
    return !!step && step.enabled !== false && !step.disabled;
  }

  function readNodeAttr(node, attr) {
    if (!node) return '';
    const key = (attr || '').trim();
    if (!key || key === 'innerText') return (node.innerText || node.textContent || '').trim().replace(/\s+/g, ' ');
    if (key === 'textContent') return (node.textContent || '').trim().replace(/\s+/g, ' ');
    if (key === 'value') return node.value != null ? String(node.value).trim() : '';
    if (key === 'innerHTML') return (node.innerHTML || '').trim();
    if (key === 'outerHTML') return (node.outerHTML || '').trim();
    return (node.getAttribute(key) || '').trim();
  }

  function applyRegex(val, pattern) {
    if (!pattern) return val;
    try {
      const m = String(val).match(new RegExp(pattern));
      return m ? (m[1] !== undefined ? m[1] : m[0]) : '';
    } catch (_) {
      return val;
    }
  }

  function parseColList(cols) {
    if (Array.isArray(cols)) return cols.map(Number).filter((n) => !isNaN(n) && n >= 0);
    if (typeof cols === 'string' && cols.trim()) {
      return cols.split(',').map((x) => x.trim()).filter((x) => x !== '' && !isNaN(Number(x))).map(Number);
    }
    return [];
  }

  function downloadBlob(filename, content, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2500);
  }

  function isCalendarTable(t) {
    if (!t || t.closest('.daterangepicker, .calendar-table, .datepicker, .calendar')) return true;
    if (t.classList.contains('table-condensed')) return true;
    const firstRow = t.querySelector('thead tr, tbody tr');
    if (!firstRow) return false;
    const cells = Array.from(firstRow.querySelectorAll('th, td'))
      .map((el) => (el.innerText || el.textContent || '').trim().toLowerCase());
    const hasEnDays = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'].every((d) => cells.includes(d));
    const hasViDays = ['cn', 't2', 't3', 't4', 't5', 't6', 't7'].every((d) => cells.includes(d));
    return hasEnDays || hasViDays;
  }

  async function dispatchOutput(modDef, taskState, rawRows) {
    const target = ZIPAUTO_CONFIG.resolveOutputTarget(taskState.module, taskState.brand, modDef.sheet);
    const T = globalThis.ZIPAUTO_TRANSFORMER;
    const parsed = Z.parseDateRange(Z.ensureStrictDateRange(taskState.dateRange));
    const rows = T
      ? T.formatSheetPayload(target.sheetName, rawRows, {
          moduleId: taskState.module,
          rule: modDef.transform,
          dateFrom: parsed ? parsed.from : ''
        })
      : rawRows;

    if (!rows.length) {
      const msg = `[${modDef.name}] Không có dữ liệu sau xử lý (cào=${rawRows.length}, sauXL=0, ${BUILD}).`;
      const rules = ZIPAUTO_CONFIG.TRANSFORM_RULES || {};
      await saveDiag({
        stage: 'output', module: taskState.module, raw: rawRows.length, sample: rawRows.slice(0, 2),
        rule: modDef.transform || rules[taskState.module] || rules[target.sheetName] || null
      });
      setStatus(msg, 'status-paused');
      await Z.waitForUser({
        variant: 'center', tone: 'red', heading: msg,
        lines: [rawRows.length ? 'Transform Rules đã lọc hết dữ liệu. Kiểm tra Tab Input & Xử lý Data.' : 'Không cào được dòng nào.'],
        buttons: [{ label: 'Bỏ qua module này', tone: 'red', value: 'skip' }]
      });
      return;
    }

    if (target.type === 'csv') {
      downloadBlob(`${target.sheetName}_${Date.now()}.csv`, T.toCsv(rows), 'text/csv;charset=utf-8;');
      setStatus(`[${modDef.name}] Đã xuất ${rows.length} dòng ra CSV.`);
      await sleep(600);
    } else if (target.type === 'json') {
      downloadBlob(`${target.sheetName}_${Date.now()}.json`, JSON.stringify(rows, null, 2), 'application/json');
      setStatus(`[${modDef.name}] Đã xuất ${rows.length} dòng ra JSON.`);
      await sleep(600);
    } else if (target.type === 'clipboard') {
      const tsv = rows.map((r) => (Array.isArray(r) ? r.join('\t') : r)).join('\n');
      await navigator.clipboard.writeText(tsv).catch(() => {});
      setStatus(`[${modDef.name}] Đã copy ${rows.length} dòng vào Clipboard.`);
      await sleep(600);
    } else {
      setStatus(`[${modDef.name}] Đang đẩy ${rows.length} dòng lên Sheet "${target.sheetName}"...`);
      state.dataBuffer[target.sheetName] = rows;
      await sendDataToBackEnd(state.dataBuffer, {
        moduleId: taskState.module,
        dateRange: taskState.dateRange,
        outputOverride: target,
        preformatted: true // rows đã qua Transform, background không xử lý lần 2
      });
    }
  }

  async function runSingleStep(s, vars, collectedRows, label) {
    // Điều kiện chạy bước
    const urlMiss = s.conditionUrl && !window.location.href.includes(interpolate(s.conditionUrl, vars));
    const selMiss = s.conditionSelector && !querySelectorFirst(s.conditionSelector);
    if (urlMiss || selMiss) {
      if (s.type === 'extract_table') {
        await saveDiag({ stage: 'condition', conditionUrl: s.conditionUrl, conditionSelector: s.conditionSelector });
      }
      return;
    }

    const domCfg = ZIPAUTO_CONFIG.resolveDomConfig(s, vars.brandId);
    const { selectors, timeout, attr, visibleOnly, nth, waitUntil } = domCfg;
    const findOpts = { visibleOnly, nth, waitUntil };

    const delayBefore = Number(s.delayBefore) > 0 ? Number(s.delayBefore) : 0;
    const rawAfter = s.delayAfter !== undefined && s.delayAfter !== '' ? s.delayAfter : s.ms;
    const delayAfter = rawAfter !== undefined && rawAfter !== '' && rawAfter !== null ? Number(rawAfter) : null;

    if (delayBefore > 0) await sleep(delayBefore);

    switch (s.type) {
      case 'navigate': {
        const targetUrl = interpolate(s.value || '', vars);
        const onlyIfDiff = s.onlyIfDifferent !== false;
        if (targetUrl && (!onlyIfDiff || window.location.href !== targetUrl)) {
          window.location.href = targetUrl;
          await sleep(delayAfter != null ? delayAfter : 4000);
        }
        break;
      }

      case 'wait': {
        const mode = s.waitMode || (selectors.length ? 'appear' : 'fixed');
        if (mode === 'disappear' && selectors.length) {
          const gone = await waitForElementGone(selectors, timeout, findOpts);
          if (!gone) throw new Error(`Phần tử chưa biến mất sau ${timeout}ms`);
        } else if (mode === 'table_settled') {
          await Z.waitForTableData(
            () => (selectors.length ? querySelectorFirst(selectors, findOpts) : Z.filterValidTables()[0]),
            { timeout, label }
          );
        } else if (mode === 'appear' && selectors.length) {
          await waitForElement(selectors, timeout, findOpts);
        }
        if (delayAfter > 0) await sleep(delayAfter);
        break;
      }

      case 'click': {
        if (!selectors.length) throw new Error('Thiếu CSS Selector cho bước Click');
        const el = await waitForElement(selectors, timeout, findOpts);
        if (!el) throw new Error(`Không tìm thấy phần tử để click: ${selectors[0]}`);
        if (s.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'instant' });
        if (s.unlockDisabled) {
          el.disabled = false;
          el.removeAttribute('disabled');
          el.classList.remove('disabled');
          el.style.pointerEvents = 'auto';
        }
        if (s.clickMode === 'mouse') {
          ['mouseenter', 'mousedown', 'mouseup', 'click'].forEach((t) =>
            el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true }))
          );
        } else if (s.clickMode === 'jquery' && typeof jQuery !== 'undefined') {
          jQuery(el).trigger('click');
        } else {
          el.click();
        }
        await sleep(delayAfter != null ? delayAfter : 350);
        break;
      }

      case 'fill_input': {
        if (!selectors.length) throw new Error('Thiếu CSS Selector cho bước Điền Input');
        const el = await waitForElement(selectors, timeout, findOpts);
        if (!el) throw new Error(`Không tìm thấy ô input: ${selectors[0]}`);
        if (s.clearFirst !== false) Z.setInputValue(el, '');
        Z.setInputValue(el, interpolate(s.value || '', vars));
        if (s.pressEnter) {
          el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
        }
        await sleep(delayAfter != null ? delayAfter : 250);
        break;
      }

      case 'select_brand': {
        await Z.selectBrandIfNeeded(vars.brandId, label, {
          selectors,
          timeout,
          visibleOnly,
          nth,
          dropdownMode: s.dropdownMode || 'auto',
          clearExistingTags: s.clearExistingTags !== false,
          exactMatch: !!s.exactMatch
        });
        await sleep(delayAfter != null ? delayAfter : 300);
        break;
      }

      case 'fill_date': {
        const mode = s.dateMode || (s.single ? 'single' : 'range');
        if (mode === 'from_to') {
          const fromSels = s.fromSelector ? [s.fromSelector] : ZIPAUTO_CONFIG.resolveSelectors('admin_from_date', vars.brandId);
          const toSels = s.toSelector ? [s.toSelector] : ZIPAUTO_CONFIG.resolveSelectors('admin_to_date', vars.brandId);
          const ok = await Z.fillFromTo(fromSels, toSels, vars.dateRange, timeout, !!s.dateOnly);
          if (!ok) throw new Error('Không điền được cặp ô FROM_TO');
        } else if (mode === 'single') {
          await Z.autoFillSingleDate(vars.dateRange, timeout, selectors);
        } else {
          await Z.autoFillDate(vars.dateRange, true, timeout, selectors);
        }
        await sleep(delayAfter != null ? delayAfter : 400);
        break;
      }

      case 'submit': {
        if (s.unlockDisabled) Z.unlockCRMSubmit();
        if (selectors.length) {
          const btn = await waitForElement(selectors, timeout, findOpts).catch(() => null);
          if (btn) {
            if (s.unlockDisabled) { btn.disabled = false; btn.removeAttribute('disabled'); }
            btn.click();
          } else {
            Z.clickSubmit(!!s.wide);
          }
        } else {
          Z.clickSubmit(!!s.wide);
        }
        await sleep(delayAfter != null ? delayAfter : 500);
        break;
      }

      case 'pause_user': {
        const msg = interpolate(s.value || 'Kiểm tra trang rồi bấm Tiếp tục...', vars);
        setStatus(`[${label}] ${msg}`, 'status-paused');
        if (s.autoResumeSelector) {
          const foundAuto = await waitForElement(s.autoResumeSelector, timeout).catch(() => null);
          if (foundAuto) break;
        }
        setPaused(true);
        await checkAppStates();
        break;
      }

      case 'extract_table': {
        const skipFirst = Number(s.skipRows) || 0;
        const skipLast = Number(s.skipLastRows) || 0;
        const pickCols = parseColList(s.cols);
        const hasBody = (t) => t.querySelectorAll('tbody tr').length > 0;
        const notCalendar = (t) => !isCalendarTable(t);

        const findTable = () => {
          const picked = selectors.length ? querySelectorAllFirst(selectors, findOpts).filter(notCalendar) : [];
          const found = picked.find(hasBody);
          if (found) return found;
          const all = Array.from(document.querySelectorAll('table')).filter(notCalendar);
          return all.find(hasBody) || picked[0] || all[0] || null;
        };

        const readRows = (table, useAttr) => {
          let trs = Array.from(table.querySelectorAll('tbody tr')).slice(skipFirst);
          if (skipLast > 0) trs = trs.slice(0, Math.max(0, trs.length - skipLast));
          if (s.includeFooter) trs = trs.concat(Array.from(table.querySelectorAll('tfoot tr')));
          return trs
            .map((tr) => {
              const raw = Array.from(tr.querySelectorAll('td, th')).map((td) => readNodeAttr(td, useAttr));
              return pickCols.length ? pickCols.map((ci) => (raw[ci] !== undefined ? raw[ci] : '')) : raw;
            })
            .filter((cells) => cells.length && Z.hasRealData(cells));
        };

        // Đọc lặp lại: CRM có thể đang render lại bảng đúng lúc bấm Tiếp tục.
        const end = Date.now() + Math.min(timeout, 8000);
        let table = null;
        let rows = [];
        for (;;) {
          await checkAppStates();
          table = findTable();
          if (table) {
            if (s.revealCopy) table.querySelectorAll('[onclick*="copyToClipboard"]').forEach(Z.revealCopyValue);
            rows = readRows(table, attr);
            // Thuộc tính HTML cấu hình sai (vd: value) làm mọi ô <td> rỗng -> đọc lại bằng innerText.
            if (!rows.length && attr && attr !== 'innerText') {
              rows = readRows(table, 'innerText');
              if (rows.length) await saveDiag({ stage: 'attr_fallback', attr });
            }
          }
          if (rows.length || Date.now() >= end) break;
          await sleep(400);
        }

        if (!rows.length) {
          const err = new Error(table
            ? `Đọc được 0 dòng (tbody=${table.querySelectorAll('tbody tr').length}, attr=${attr || 'innerText'}, cols=${pickCols.join(',') || 'tất cả'}, bỏ đầu=${skipFirst}, bỏ cuối=${skipLast})`
            : 'Không tìm thấy bảng dữ liệu');
          err.diag = {
            selectors, attr, pickCols, skipFirst, skipLast,
            tables: document.querySelectorAll('table').length,
            iframes: document.querySelectorAll('iframe').length,
            html: table ? table.outerHTML.slice(0, 1500) : ''
          };
          throw err;
        }

        for (const cells of rows) collectedRows.push(vars.inputItem ? [vars.inputItem, ...cells] : cells);
        if (delayAfter > 0) await sleep(delayAfter);
        break;
      }

      case 'extract_selector': {
        if (!selectors.length) throw new Error('Thiếu CSS Selector cho bước Trích xuất');
        await waitForElement(selectors, timeout, findOpts).catch(() => null);
        const nodes = s.extractMode === 'single'
          ? [querySelectorFirst(selectors, findOpts)].filter(Boolean)
          : querySelectorAllFirst(selectors, findOpts);

        let vals = nodes.map((n) => applyRegex(readNodeAttr(n, attr), s.regex));
        if (!vals.length && s.defaultValue !== undefined && s.defaultValue !== '') {
          vals = [s.defaultValue];
        }
        if (vals.length) {
          const row = s.joinWith ? [vals.join(s.joinWith)] : vals;
          collectedRows.push(vars.inputItem ? [vars.inputItem, ...row] : row);
        }
        if (delayAfter > 0) await sleep(delayAfter);
        break;
      }
    }
  }

  async function executeSteps(steps, vars, collectedRows, label) {
    for (let i = 0; i < steps.length; i++) {
      await checkAppStates();
      const s = steps[i];
      if (!isStepEnabled(s)) continue;

      const stepTitle = s.name || s.note || s.type;
      const onError = s.onError || 'continue';
      const maxRetries = onError === 'retry' ? Math.max(1, Number(s.maxRetries) || 2) : 0;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        await checkAppStates();
        const retryTag = attempt > 0 ? ` (Thử lại ${attempt}/${maxRetries})` : '';
        setStatus(`[${label} · ${BUILD}] Bước ${i + 1}/${steps.length}: ${stepTitle}${retryTag}...`);
        try {
          await runSingleStep(s, vars, collectedRows, label);
          break;
        } catch (err) {
          if (err.message === Z.STOPPED) throw err;
          if (attempt < maxRetries) {
            await sleep(800);
            continue;
          }
          if (s.type === 'extract_table') {
            await saveDiag({ stage: 'extract', step: stepTitle, error: err.message, ...(err.diag || {}) });
          }
          if (onError === 'stop') {
            throw err;
          } else if (s.type === 'extract_table') {
            // Bước cào không bao giờ được bỏ qua âm thầm.
            const choice = await Z.waitForUser({
              variant: 'center', tone: 'red',
              heading: `Lỗi bước "${stepTitle}" (${BUILD})`,
              lines: [err.message, 'Kiểm tra bảng trên trang rồi chọn:'],
              buttons: [
                { label: '↻ Đọc lại bảng', tone: 'blue', value: 'retry' },
                { label: 'Bỏ qua bước này', tone: 'red', value: 'skip' }
              ]
            });
            if (choice !== 'skip') { attempt--; continue; }
          } else if (onError === 'pause') {
            setStatus(`[${label}] Lỗi bước "${stepTitle}": ${err.message}. Xử lý rồi bấm Tiếp tục.`, 'status-paused');
            setPaused(true);
            await checkAppStates();
          } else {
            console.warn(`[ZIPAUTO] Bỏ qua lỗi bước "${stepTitle}":`, err.message);
          }
        }
      }
    }
  }

  Z.runCustomFlow = async function (taskState, modDef) {
    await checkAppStates();
    const range = Z.ensureStrictDateRange(taskState.dateRange);
    const parsed = Z.parseDateRange(range);
    const brand = ZIPAUTO_CONFIG.BRANDS[taskState.brand] || {};
    const baseVars = {
      brandId: taskState.brand,
      brandLabel: brand.selectCode || brand.label || '',
      dateRange: range,
      dateFrom: parsed ? parsed.from : '',
      dateTo: parsed ? parsed.to : ''
    };

    const steps = Array.isArray(modDef.steps) && modDef.steps.length
      ? modDef.steps
      : [
          { name: 'Xác nhận trang', type: 'pause_user', enabled: true, value: 'Xác nhận trang đã tải xong rồi bấm Tiếp tục...' },
          { name: 'Trích xuất bảng', type: 'extract_table', enabled: true, selector: '', selectorKey: 'result_table' }
        ];

    const collected = [];
    const inputCfg = modDef.input || { source: 'date_range' };

    if (inputCfg.source === 'static_list' || inputCfg.source === 'uid_list') {
      const items = inputCfg.source === 'uid_list'
        ? ((taskState.customConfig && taskState.customConfig.uidList) || [])
        : (Array.isArray(inputCfg.items) ? inputCfg.items : []);
      for (let i = 0; i < items.length; i++) {
        await executeSteps(steps, { ...baseVars, inputItem: items[i] }, collected, `${modDef.name} [${i + 1}/${items.length}]`);
      }
    } else {
      await executeSteps(steps, baseVars, collected, modDef.name);
    }

    await dispatchOutput(modDef, taskState, collected);
    await finalizeModuleAndContinue();
  };
})(ZIPAUTO);