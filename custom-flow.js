/**
 * ZIPAUTO v3 - Custom Flow Execution Engine.
 * Thực thi các bước tùy biến do user thiết lập trong Settings Studio:
 * navigate, wait, click, fill_input, select_brand, fill_date, submit, pause_user, extract_table, extract_selector.
 * Hỗ trợ lặp Input Data (uid_list / static_list), Transform Rules và Output (Google Sheets / CSV / JSON / Clipboard).
 */
(function (Z) {
  const { state, sleep, checkAppStates, setPaused, setStatus, waitForElement, sendDataToBackEnd, finalizeModuleAndContinue } = Z;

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

  async function executeSteps(steps, vars, collectedRows, label) {
    for (let i = 0; i < steps.length; i++) {
      await checkAppStates();
      const s = steps[i];
      if (!s || s.disabled) continue;
      setStatus(`[${label}] Bước ${i + 1}/${steps.length}: ${s.note || s.type}...`);

      switch (s.type) {
        case 'navigate': {
          const targetUrl = interpolate(s.value || '', vars);
          if (targetUrl && window.location.href !== targetUrl) {
            window.location.href = targetUrl;
            await sleep(Number(s.ms) || 4000);
          }
          break;
        }
        case 'wait':
          if (s.selector) await waitForElement(s.selector, Number(s.timeout) || 10000).catch(() => {});
          if (Number(s.ms) > 0) await sleep(Number(s.ms));
          break;
        case 'click': {
          const el = await waitForElement(s.selector, Number(s.timeout) || 8000).catch(() => null);
          if (el) { el.click(); await sleep(Number(s.ms) || 350); }
          break;
        }
        case 'fill_input': {
          const el = await waitForElement(s.selector, Number(s.timeout) || 8000).catch(() => null);
          if (el) {
            Z.setInputValue(el, interpolate(s.value || '', vars));
            await sleep(Number(s.ms) || 250);
          }
          break;
        }
        case 'select_brand':
          await Z.selectBrandIfNeeded(vars.brandId, label);
          await sleep(300);
          break;
        case 'fill_date':
          if (s.single) await Z.autoFillSingleDate(vars.dateRange);
          else await Z.autoFillDate(vars.dateRange, true);
          await sleep(400);
          break;
        case 'submit':
          Z.clickSubmit(!!s.wide);
          await sleep(Number(s.ms) || 500);
          break;
        case 'pause_user':
          setStatus(`[${label}] ${s.value || 'Kiểm tra trang rồi bấm Tiếp tục...'}`, 'status-paused');
          setPaused(true);
          await checkAppStates();
          break;
        case 'extract_table': {
          const table = s.selector ? document.querySelector(s.selector) : Z.filterValidTables()[0];
          if (table) {
            const skip = Number(s.skipRows) || 0;
            const trs = Array.from(table.querySelectorAll('tbody tr')).slice(skip);
            for (const tr of trs) {
              const cells = Array.from(tr.querySelectorAll('td')).map((td) => td.innerText.trim().replace(/\s+/g, ' '));
              if (cells.length && Z.hasRealData(cells)) {
                collectedRows.push(vars.inputItem ? [vars.inputItem, ...cells] : cells);
              }
            }
          }
          break;
        }
        case 'extract_selector': {
          const nodes = Array.from(document.querySelectorAll(s.selector || ''));
          const row = nodes.map((n) => (s.attr ? (n.getAttribute(s.attr) || '') : n.innerText.trim()));
          if (row.length) collectedRows.push(vars.inputItem ? [vars.inputItem, ...row] : row);
          break;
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
          { type: 'pause_user', value: 'Xác nhận trang đã tải xong rồi bấm Tiếp tục...' },
          { type: 'extract_table', selector: '' }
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
