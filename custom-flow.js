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
    if (!key || key === 'innerText') return (node.innerText || '').trim().replace(/\s+/g, ' ');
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
      setStatus(`[${modDef.name}] Không có dữ liệu sau xử lý. Bỏ qua...`);
      await sleep(1200);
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
        outputOverride: target
      });
    }
  }

  async function runSingleStep(s, vars, collectedRows, label) {
    // Điều kiện chạy bước
    if (s.conditionUrl && !window.location.href.includes(interpolate(s.conditionUrl, vars))) return;
    if (s.conditionSelector && !querySelectorFirst(s.conditionSelector)) return;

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
        let table = null;
        if (selectors.length) {
          table = await waitForElement(selectors, timeout, findOpts).catch(() => null) || querySelectorFirst(selectors, findOpts);
        }
        if (!table) table = Z.filterValidTables()[0];
        if (!table) throw new Error('Không tìm thấy bảng dữ liệu để trích xuất');

        if (s.revealCopy) {
          table.querySelectorAll('[onclick*="copyToClipboard"]').forEach(Z.revealCopyValue);
        }
        const skipFirst = Number(s.skipRows) || 0;
        const skipLast = Number(s.skipLastRows) || 0;
        const pickCols = parseColList(s.cols);

        let trs = Array.from(table.querySelectorAll('tbody tr')).slice(skipFirst);
        if (skipLast > 0) trs = trs.slice(0, Math.max(0, trs.length - skipLast));
        if (s.includeFooter) {
          trs = trs.concat(Array.from(table.querySelectorAll('tfoot tr')));
        }

        for (const tr of trs) {
          const rawCells = Array.from(tr.querySelectorAll('td, th')).map((td) => readNodeAttr(td, attr));
          const cells = pickCols.length ? pickCols.map((ci) => (rawCells[ci] !== undefined ? rawCells[ci] : '')) : rawCells;
          if (cells.length && Z.hasRealData(cells)) {
            collectedRows.push(vars.inputItem ? [vars.inputItem, ...cells] : cells);
          }
        }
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
        setStatus(`[${label}] Bước ${i + 1}/${steps.length}: ${stepTitle}${retryTag}...`);
        try {
          await runSingleStep(s, vars, collectedRows, label);
          break;
        } catch (err) {
          if (err.message === Z.STOPPED) throw err;
          if (attempt < maxRetries) {
            await sleep(800);
            continue;
          }
          if (onError === 'stop') {
            throw err;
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
