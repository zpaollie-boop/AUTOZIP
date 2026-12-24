/**
 * Module 11 Lô Đề BM (+ helper chọn đài theo thứ trong tuần).
 */
(function (Z) {
  const { YUBI_LINE, brandSelectCode, checkAppStates, cleanAndParseNumber, finalizeModuleAndContinue, formatVNNumber, parseDateRange, saveTaskState, selectMultiselectOption, sendDataToBackEnd, setPaused, sleep, state, waitForElement, waitForUser } = Z;

  function getLuckyOptionsForDate(dateStr) {
      const parsed = parseDateRange(dateStr);
      if (!parsed || !parsed.from) return ["MIỀN BẮC"];
      const parts = parsed.from.split('/');
      if (parts.length !== 3) return ["MIỀN BẮC"];
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1; 
      const year = parseInt(parts[2], 10);
      const dateObj = new Date(year, month, day);
      const dayOfWeek = dateObj.getDay(); 
    
      switch (dayOfWeek) {
          case 1: return ["MIỀN BẮC", "PHÚ YÊN", "THỪA THIÊN HUẾ", "HỒ CHÍ MINH", "ĐỒNG THÁP", "CÀ MAU"];
          case 2: return ["MIỀN BẮC", "ĐẮK LẮK", "QUẢNG NAM", "BẠC LIÊU", "BẾN TRE", "VŨNG TÀU"];
          case 3: return ["MIỀN BẮC", "KHÁNH HÒA", "ĐÀ NẴNG", "CẦN THƠ", "ĐỒNG NAI", "SÓC TRĂNG"];
          case 4: return ["MIỀN BẮC", "BÌNH ĐỊNH", "QUẢNG TRỊ", "QUẢNG BÌNH", "AN GIANG", "TÂY NINH", "BÌNH THUẬN"];
          case 5: return ["MIỀN BẮC", "GIA LAI", "NINH THUẬN", "VĨNH LONG", "BÌNH DƯƠNG", "TRÀ VINH"];
          case 6: return ["MIỀN BẮC", "ĐÀ NẴNG", "QUẢNG NGÃI", "ĐẮK NÔNG", "HỒ CHÍ MINH", "LONG AN", "BÌNH PHƯỚC", "HẬU GIANG"];
          default: return ["MIỀN BẮC", "KHÁNH HÒA", "KON TUM", "THỪA THIÊN HUẾ", "TIỀN GIANG", "KIÊN GIANG", "LÂM ĐỒNG"];
      }
  }

  function getLuckyDropdown() {
      var dropdowns = document.querySelectorAll('.multiselect-dropdown');
      for (var i = 0; i < dropdowns.length; i++) {
          if (dropdowns[i].querySelector('div[data-search="MIỀN BẮC"]') || dropdowns[i].querySelector('div[data-search="AN GIANG"]')) {
              return dropdowns[i];
          }
      }
      return null;
  }

  async function waitForLuckyDropdown(timeout = 12000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
          await checkAppStates();
          const dropdowns = document.querySelectorAll('.multiselect-dropdown');
          for (let i = 0; i < dropdowns.length; i++) {
              if (dropdowns[i].querySelector('div[data-search="MIỀN BẮC"]') || dropdowns[i].querySelector('div[data-search="AN GIANG"]') || dropdowns[i].querySelector('div[data-search="KHÁNH HÒA"]')) {
                  return dropdowns[i];
              }
          }
          await sleep(350);
      }
      return null;
  }

  async function selectOnlyThisLuckyOption(optionName) {
      const dropdown = await waitForLuckyDropdown(12000);
      if (!dropdown) {
          console.error("Không tìm thấy lucky multiselect dropdown sau khi chờ DOM!");
          return false;
      }
    
      dropdown.click();
      await sleep(400);
    
      let attempts = 0;
      while (attempts < 20) {
          let checkedCb = null;
          const checkboxes = dropdown.querySelectorAll('.multiselect-dropdown-list input[type="checkbox"]');
          for (let i = 0; i < checkboxes.length; i++) {
              if (checkboxes[i].checked) {
                  checkedCb = checkboxes[i];
                  break;
              }
          }
          if (!checkedCb) break;
          checkedCb.click();
          await sleep(200);
          attempts++;
      }
    
      const optDiv = dropdown.querySelector('div[data-search="' + optionName.toUpperCase() + '"]')
          || Array.from(dropdown.querySelectorAll('.multiselect-dropdown-list div')).find(d => {
              const ds = (d.getAttribute('data-search') || d.textContent || '').trim().toUpperCase();
              return ds === optionName.toUpperCase() || ds.includes(optionName.toUpperCase());
          });

      if (optDiv) {
          const cb = optDiv.querySelector('input[type="checkbox"]');
          if (cb && !cb.checked) {
              cb.click();
              cb.dispatchEvent(new Event('change', { bubbles: true }));
              await sleep(200);
          }
      } else {
          console.warn("Không tìm thấy option " + optionName);
      }
    
      dropdown.click();
      await sleep(400);
      return true;
  }


  // ==========================================
  // ─── PHẦN 3: CORE LOGIC CỦA 12 MODULES ───

  async function runModule_LodeBM(taskState) {
      if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
          await checkAppStates();
          Z.setStatus('[Lô Đề BM] Đang đợi DOM form render...');

          // 1. Chờ form xuất hiện
          await waitForElement('#date_option_result, select[name="datetime_result"], #formSearch, .multiselect-dropdown', 15000).catch(()=>{});
          await sleep(500);

          // 2. Chọn Brand (186/592) qua multiselect dropdown
          if (Z.adminBrandCode(taskState.brand)) {
              Z.setStatus(`[Lô Đề BM] Chọn brand ${Z.adminBrandCode(taskState.brand)}...`);
              await selectMultiselectOption(Z.adminBrandCode(taskState.brand), 12000);
              await sleep(400);
          }

          // 3. Chọn chế độ thời gian FROM_TO
          const dateOptBL = await waitForElement('#date_option_result, select[name="datetime_result"]', 10000).catch(() => null);
          if (dateOptBL) { 
              dateOptBL.value = 'FROM_TO'; 
              dateOptBL.dispatchEvent(new Event('change', { bubbles: true })); 
              if (typeof jQuery !== 'undefined') jQuery(dateOptBL).trigger('change'); 
              await sleep(800); // Chờ CRM render 2 ô from/to
          }

          // 4. Chờ 2 ô from_date và to_date xuất hiện trong DOM trước khi điền
          const parsedBL = parseDateRange(taskState.dateRange);
          if (parsedBL) {
              const fpB = parsedBL.from.split('/'); const tpB = parsedBL.to.split('/');
              const fromStrB = fpB[2] + '-' + fpB[1] + '-' + fpB[0] + ' 00:00';
              const toDateObjB = new Date(parseInt(tpB[2], 10), parseInt(tpB[1], 10) - 1, parseInt(tpB[0], 10));
              toDateObjB.setDate(toDateObjB.getDate() + 1);
              const toStrB = toDateObjB.getFullYear() + '-' + String(toDateObjB.getMonth() + 1).padStart(2, '0') + '-' + String(toDateObjB.getDate()).padStart(2, '0') + ' 00:00';
            
              const fromSel = '#from_date_result, #from_datetime_result, input[name="from_date_time_result"], input[name="from_datetime_result"]';
              const toSel = '#to_date_result, #to_datetime_result, input[name="to_date_time_result"], input[name="to_datetime_result"]';

              const fromElB = await waitForElement(fromSel, 10000).catch(() => null);
              const toElB = await waitForElement(toSel, 10000).catch(() => null);

              if (fromElB) { 
                  fromElB.value = fromStrB; 
                  fromElB.dispatchEvent(new Event('input', { bubbles: true })); 
                  fromElB.dispatchEvent(new Event('change', { bubbles: true })); 
                  if (typeof jQuery !== 'undefined') jQuery(fromElB).trigger('change');
              }
              if (toElB) { 
                  toElB.value = toStrB; 
                  toElB.dispatchEvent(new Event('input', { bubbles: true })); 
                  toElB.dispatchEvent(new Event('change', { bubbles: true })); 
                  if (typeof jQuery !== 'undefined') jQuery(toElB).trigger('change');
              }
              await sleep(300);
          }

          // 5. User Type: USER
          const userTypeSelect = await waitForElement('select[name="user_type"]', 8000).catch(() => null);
          if (userTypeSelect) {
              userTypeSelect.value = 'USER';
              userTypeSelect.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(userTypeSelect).trigger('change');
              await sleep(300);
          }

          // 6. Game Dropdown ("techplay - Lô đề") có cơ chế chờ DOM
          Z.setStatus('[Lô Đề BM] Đang chọn game techplay - Lô đề...');
          const gameDropdownStart = Date.now();
          let gameFound = false;
          while (Date.now() - gameDropdownStart < 12000) {
              await checkAppStates();
              const placeholders = Array.from(document.querySelectorAll('span.placeholder'));
              const targetSpan = placeholders.find((span) => {
                  const t = span.textContent.trim();
                  return t === 'Chọn Game' || t === 'Game/Product';
              });
            
              if (targetSpan) {
                  const gameDropdown = targetSpan.closest('.multiselect-dropdown');
                  if (gameDropdown) {
                      gameDropdown.click(); 
                      await sleep(600);
                    
                      const searchInputGame = gameDropdown.querySelector('.multiselect-dropdown-search');
                      const gameName = "techplay - Lô đề";
                      if (searchInputGame) { 
                          searchInputGame.value = gameName; 
                          searchInputGame.dispatchEvent(new Event('input', { bubbles: true })); 
                          await sleep(500); 
                      }
                    
                      const optDivGame = gameDropdown.querySelector(`div[data-search="${gameName}" i]`) || gameDropdown.querySelector(`div[data-search="${gameName.toUpperCase()}"]`); 
                      if (optDivGame) {
                          const cbGame = optDivGame.querySelector('input[type="checkbox"]');
                          if (cbGame && !cbGame.checked) {
                              cbGame.click();
                              cbGame.dispatchEvent(new Event('change', { bubbles: true }));
                              await sleep(300);
                          }
                          gameFound = true;
                      }
                      gameDropdown.click(); 
                      await sleep(400);
                      if (gameFound) break;
                  }
              }
              await sleep(400);
          }

          const luckyOptions = getLuckyOptionsForDate(taskState.dateRange);
          taskState.luckyOptions = luckyOptions;
          taskState.luckyIndex = 0;
          taskState.luckySubStep = 'START_SEARCH';
          taskState.storage1 = [];
          taskState.step = 'LOOP_LUCKY_AND_SCRAPE';
          taskState.isRunning = true;
        
          if (!(await saveTaskState(taskState))) return;
          await sleep(800);
      }

      if (taskState.step === 'LOOP_LUCKY_AND_SCRAPE') {
    const luckyOptions = taskState.luckyOptions || [];
    taskState.storage1 = taskState.storage1 || [];

    while ((taskState.luckyIndex || 0) < luckyOptions.length) {
        await checkAppStates();
        const idx = taskState.luckyIndex || 0;
        const currentLucky = luckyOptions[idx];
        const progress = `[${idx + 1}/${luckyOptions.length}] Lucky=${currentLucky}`;

        // 1) Chọn đài + submit
        if ((taskState.luckySubStep || 'START_SEARCH') === 'START_SEARCH') {
            Z.setStatus(`${progress} — đang chọn đài và tìm kiếm...`);
            await selectOnlyThisLuckyOption(currentLucky);

            const userTypeSelect = document.querySelector('select[name="user_type"]');
            if (userTypeSelect) {
                userTypeSelect.value = 'USER';
                userTypeSelect.dispatchEvent(new Event('change', { bubbles: true }));
            }

            const submitBtn = Array.from(document.querySelectorAll('span')).find(s => s.textContent.trim() === 'Tìm kiếm')
                || document.querySelector('button[type="submit"]');

            // Lưu bước kế tiếp TRƯỚC khi submit: nếu trang reload, engine vào lại đúng WAIT_YUBIKEY.
            taskState.luckySubStep = 'WAIT_YUBIKEY';
            if (!(await saveTaskState(taskState))) return;
            await sleep(200);
            if (submitBtn) submitBtn.click();
        }

        // 2) Dừng chờ người dùng bấm Yubikey / Tiếp tục (luôn chặn tại đây)
        if (taskState.luckySubStep === 'WAIT_YUBIKEY') {
            Z.setStatus(`${progress} — bấm Yubikey rồi nhấn Tiếp tục`, 'status-paused');
            await waitForUser({
                variant: 'dock', tone: 'red',
                title: `LÔ ĐỀ BM - Tra cứu ${idx + 1} / ${luckyOptions.length}`,
                heading: `Đài: ${currentLucky}`,
                lines: [YUBI_LINE]
            });
            await checkAppStates();

            taskState.luckySubStep = 'SCRAPE_LUCKY';
            if (!(await saveTaskState(taskState))) return;
        }

        // 3) Đọc kết quả
        if (taskState.luckySubStep === 'SCRAPE_LUCKY') {
            Z.setStatus(`${progress} — đang đọc kết quả...`);
            const val = (id, allowNeg = true) => {
                const el = document.getElementById(id);
                return el ? cleanAndParseNumber(el.innerText, allowNeg) : 0;
            };
            const stake = val('sum-stake') * 1000;
            const winlost = val('sum-winlost') * 1000;
            const totalBet = val('total_bet', false);
            const sumUser = val('sum-user');

            let dd = '', mm = '', yyyy = '';
            const parsedD = parseDateRange(taskState.dateRange);
            if (parsedD) {
                const fp = parsedD.from.split('/');
                if (fp.length === 3) { dd = fp[0]; mm = fp[1]; yyyy = fp[2]; }
            }

            taskState.storage1.push([
                dd, mm, yyyy, taskState.brand, currentLucky,
                formatVNNumber(stake), formatVNNumber(winlost),
                formatVNNumber(totalBet), formatVNNumber(sumUser)
            ]);

            taskState.luckyIndex = idx + 1;
            taskState.luckySubStep = 'START_SEARCH';
            if (!(await saveTaskState(taskState))) return;
        }
    }

    // Hết các đài -> gửi Sheets
    Z.setStatus('Đang format và gửi Sheet...');
          state.dataBuffer['WH_LodeBM'] = taskState.storage1;
          await sendDataToBackEnd(state.dataBuffer);
          await finalizeModuleAndContinue();
          return;
      }          // <- đóng if LOOP_LUCKY_AND_SCRAPE
  }              // <- đóng function runModule_LodeBM  (dễ bị xóa nhầm)


  Z.registerModule('Module_LodeBM', runModule_LodeBM);
})(ZIPAUTO);
