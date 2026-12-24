/**
 * Module 09 Hũ (Jackpot).
 */
(function (Z) {
  const { YUBI_LINE, brandSelectCode, checkAppStates, finalizeModuleAndContinue, parseDateRange, readBetlogESFiltered, readTableDataText, saveTaskState, selectMultiselectOption, sendDataToBackEnd, setPaused, sleep, state, waitForElement, waitForUser } = Z;

  async function runModule_Hu(taskState) {
      var currentUrl = window.location.href;

      if (taskState.step === 'NAVIGATE_TO_TRAN_ES') {
          if (!currentUrl.includes('/admin/tran_es/')) {
              taskState.step = 'FILL_TRAN_ES_JACK';
              await saveTaskState(taskState);
              window.location.href = window.location.origin + '/admin/tran_es/index.html';
              return;
          } else {
              taskState.step = 'FILL_TRAN_ES_JACK';
          }
      }

      if (taskState.step === 'FILL_TRAN_ES_JACK') {
          await checkAppStates();
          const sElInit = document.getElementById('scraper-status');
          if (sElInit) { sElInit.textContent = '[Hũ Jackpot] Đang đợi DOM form render...'; sElInit.className = 'status-running'; }

          // 1. Chờ form xuất hiện
          await (Z.waitForElement ? Z.waitForElement('#date_option, input[name="key"], #from_amount, .multiselect-dropdown', 15000) : sleep(1000)).catch(()=>{});
          await sleep(500);

          // 2. Chọn Brand nếu cần
          if (Z.adminBrandCode(taskState.brand)) {
              if (sElInit) { sElInit.textContent = `[Hũ Jackpot] Chọn brand ${Z.adminBrandCode(taskState.brand)}...`; }
              await selectMultiselectOption(Z.adminBrandCode(taskState.brand), 12000);
              await sleep(400);
          }

          // 3. Ghi chú: *Jack
          const noteInput = await (Z.waitForElement ? Z.waitForElement('input[name="key"][placeholder="Nhập ghi chú"], input[name="key"]', 8000) : Promise.resolve(document.querySelector('input[name="key"]'))).catch(() => null);
          if (noteInput) {
              noteInput.value = '*Jack';
              noteInput.dispatchEvent(new Event('input', { bubbles: true }));
              noteInput.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(noteInput).trigger('change');
              await sleep(300);
          }

          // 4. Action: CASINO_WIN
          const actionEl = await (Z.waitForElement ? Z.waitForElement('select[name="q[action]"]', 8000) : Promise.resolve(document.querySelector('select[name="q[action]"]'))).catch(() => null);
          if (actionEl) {
              actionEl.value = 'CASINO_WIN';
              actionEl.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(actionEl).trigger('change');
              await sleep(300);
          }

          // 5. Chọn chế độ thời gian FROM_TO
          const dateOpt = await (Z.waitForElement ? Z.waitForElement('#date_option', 8000) : Promise.resolve(document.getElementById('date_option'))).catch(() => null);
          if (dateOpt) {
              dateOpt.value = 'FROM_TO';
              dateOpt.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(dateOpt).trigger('change');
              await sleep(800); // Chờ CRM render 2 ô from/to
          }

          // 6. Chờ 2 ô from_by_date và to_by_date
          const parsed = parseDateRange(taskState.dateRange);
          if (parsed) {
              const fp = parsed.from.split('/'); const tp = parsed.to.split('/');
              const fromStr = fp[2] + '-' + fp[1] + '-' + fp[0] + ' 00:00';
              const toDateObj = new Date(parseInt(tp[2], 10), parseInt(tp[1], 10) - 1, parseInt(tp[0], 10));
              toDateObj.setDate(toDateObj.getDate() + 1);
              const toStr = toDateObj.getFullYear() + '-' + String(toDateObj.getMonth()+1).padStart(2,'0') + '-' + String(toDateObj.getDate()).padStart(2,'0') + ' 00:00';
            
              const fromEl = await (Z.waitForElement ? Z.waitForElement('#from_by_date', 8000) : Promise.resolve(document.getElementById('from_by_date'))).catch(() => null);
              const toEl = await (Z.waitForElement ? Z.waitForElement('#to_by_date', 8000) : Promise.resolve(document.getElementById('to_by_date'))).catch(() => null);

              if (fromEl) {
                  fromEl.value = fromStr;
                  fromEl.dispatchEvent(new Event('input', { bubbles: true }));
                  fromEl.dispatchEvent(new Event('change', { bubbles: true }));
                  if (typeof jQuery !== 'undefined') jQuery(fromEl).trigger('change');
              }
              if (toEl) {
                  toEl.value = toStr;
                  toEl.dispatchEvent(new Event('input', { bubbles: true }));
                  toEl.dispatchEvent(new Event('change', { bubbles: true }));
                  if (typeof jQuery !== 'undefined') jQuery(toEl).trigger('change');
              }
              await sleep(300);
          }

          // 7. Số tiền từ: 100000000
          const amtInput = await (Z.waitForElement ? Z.waitForElement('#from_amount', 6000) : Promise.resolve(document.getElementById('from_amount'))).catch(() => null);
          if (amtInput) {
              amtInput.value = '100000000';
              amtInput.dispatchEvent(new Event('input', { bubbles: true }));
              amtInput.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(amtInput).trigger('change');
              await sleep(300);
          }

          const searchBtn = await (Z.waitForElement ? Z.waitForElement('button[type="submit"], #btnSubmit, .btn-primary', 8000) : Promise.resolve(null)).catch(() => null)
              || Array.from(document.querySelectorAll('span')).find(s => s.textContent.trim() === 'Tìm kiếm');
          if (searchBtn) searchBtn.click();

          const sEl = document.getElementById('scraper-status');
          if (sEl) { sEl.textContent = 'LẦN 1 (*Jack): Chờ Yubikey... Có data bấm Tiếp tục'; sEl.className = 'status-paused'; }

          taskState.step = 'READ_TRAN_ES_JACK';
          await saveTaskState(taskState);
          setPaused(true); await checkAppStates();
      }

      if (taskState.step === 'READ_TRAN_ES_JACK') {
          var sElR = document.getElementById('scraper-status');
          if (sElR) { sElR.textContent = 'Đang đọc KQ *Jack...'; sElR.className = 'status-running'; }

          taskState.storage1 = readTableDataText();

          var noteInput2 = document.querySelector('input[name="key"][placeholder="Nhập ghi chú"]');
          if (noteInput2) { noteInput2.value = '*Hũ'; noteInput2.dispatchEvent(new Event('change', { bubbles: true })); }

          var searchBtn2 = Array.from(document.querySelectorAll('span')).find(s => s.textContent.trim() === 'Tìm kiếm') || document.querySelector('button[type="submit"]');
          if (searchBtn2) searchBtn2.click();

          if (sElR) { sElR.textContent = 'LẦN 2 (*Hũ): Chờ Yubikey... Có data bấm Tiếp tục'; sElR.className = 'status-paused'; }

          taskState.step = 'READ_TRAN_ES_HU';
          await saveTaskState(taskState);
          setPaused(true); await checkAppStates();
      }

      if (taskState.step === 'READ_TRAN_ES_HU') {
          var sElR2 = document.getElementById('scraper-status');
          if (sElR2) { sElR2.textContent = 'Đang đọc KQ *Hũ & Chuyển trang...'; sElR2.className = 'status-running'; }

          taskState.storage2 = readTableDataText();
        
          taskState.step = 'FILL_BETLOG_ES';
          await saveTaskState(taskState);
          window.location.href = window.location.origin + '/admin/betlog_es/index.html';
          return;
      }

      if (taskState.step === 'FILL_BETLOG_ES') {
          await checkAppStates();
          await waitForElement('input[name="winlost_from"]', 10000).catch(()=>{});

          if (Z.adminBrandCode(taskState.brand)) {
              await selectMultiselectOption(Z.adminBrandCode(taskState.brand));
          }

          var dateOptBL = document.getElementById('date_option_created');
          if (dateOptBL) { dateOptBL.value = 'FROM_TO'; dateOptBL.dispatchEvent(new Event('change', { bubbles: true })); if (typeof jQuery !== 'undefined') jQuery(dateOptBL).trigger('change'); await sleep(600); }

          var parsedBL = parseDateRange(taskState.dateRange);
          if (parsedBL) {
              var fpB = parsedBL.from.split('/'); var tpB = parsedBL.to.split('/');
              var fromStrB = fpB[2] + '-' + fpB[1] + '-' + fpB[0] + ' 00:00';
              var toDateObjB = new Date(tpB[2] + '-' + tpB[1] + '-' + tpB[0] + 'T00:00:00');
              toDateObjB.setDate(toDateObjB.getDate() + 1);
              var toStrB = toDateObjB.getFullYear() + '-' + String(toDateObjB.getMonth()+1).padStart(2,'0') + '-' + String(toDateObjB.getDate()).padStart(2,'0') + ' 00:00';
            
              var fromElB = document.getElementById('from_created_date');
              if (fromElB) { fromElB.value = fromStrB; fromElB.dispatchEvent(new Event('change', { bubbles: true })); }
              var toElB = document.getElementById('to_created_date');
              if (toElB) { toElB.value = toStrB; toElB.dispatchEvent(new Event('change', { bubbles: true })); }
          }

          var wlSpan = Array.from(document.querySelectorAll('span.label-v2')).find(s => s.textContent.includes('Winlost (H)'));
          if (wlSpan) {
              wlSpan.click();
              var prevRadio = wlSpan.previousElementSibling;
              if (prevRadio && prevRadio.type === 'radio') prevRadio.click();
          }

          var winlostInput = document.querySelector('input[name="winlost_from"]');
          if (winlostInput) { winlostInput.value = '100000'; winlostInput.dispatchEvent(new Event('change', { bubbles: true })); }

          var searchBtnBL = Array.from(document.querySelectorAll('span')).find(s => s.textContent.trim() === 'Tìm kiếm') || document.querySelector('button[type="submit"]');
          if (searchBtnBL) searchBtnBL.click();

          var sElBL = document.getElementById('scraper-status');
          if (sElBL) { sElBL.textContent = 'LẦN 3 (Betlog): Chờ Yubikey... Có data bấm Tiếp tục'; sElBL.className = 'status-paused'; }

          taskState.step = 'READ_BETLOG_AND_PROCESS';
          await saveTaskState(taskState);
          setPaused(true); await checkAppStates();
      }

      if (taskState.step === 'READ_BETLOG_AND_PROCESS') {
          var sElRP = document.getElementById('scraper-status');

          var pageSizeSelect = document.querySelector('select[name="pageSize"], .item-per-page');
          if (pageSizeSelect && pageSizeSelect.value !== "1000") {
              if (sElRP) { sElRP.textContent = 'Đang load hiển thị 1000 dòng...'; sElRP.className = 'status-running'; }
              pageSizeSelect.value = "1000";
              pageSizeSelect.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(pageSizeSelect).trigger('change');
              await sleep(3000); 
          }

          if (sElRP) { sElRP.textContent = 'Đang xử lý tạo danh sách tra cứu...'; }

          var storage4 = readBetlogESFiltered();

          var searchPairs = [];
          var seenPairs = new Set();
        
          [...(taskState.storage1 || []), ...(taskState.storage2 || [])].forEach((row, index) => {
              let phien = "";
              let uid = "";
              if (row.length > 3 && row[3]) {
                  uid = row[3].split(/\r?\n|\\n/)[0].trim();
              }
              if (row.length > 8 && row[8]) {
                  let parts = row[8].split(' : ');
                  if (parts.length >= 2) phien = parts[0].trim();
              }
              if (phien && uid) {
                  let key = uid + "|" + phien;
                  if (!seenPairs.has(key)) {
                      seenPairs.add(key);
                      searchPairs.push({ uid, phien });
                  }
              }
          });

          const nativeSet = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          for (let idx = 0; idx < searchPairs.length; idx++) {
              if (state.isStopped) throw new Error("STOPPED_BY_USER");
              if (sElRP) { sElRP.textContent = `Đang tra cứu ${idx + 1}/${searchPairs.length}: UID=${searchPairs[idx].uid} Phiên=${searchPairs[idx].phien}`; }
            
              let pair = searchPairs[idx];

              let uidInput = document.querySelector('input[name="q[user_bet_term]"], input[name="user_id"], .user_id input, input[placeholder*="UID"], input[placeholder*="user"]');
              if (uidInput) {
                  if(nativeSet) nativeSet.call(uidInput, ''); else uidInput.value = '';
                  uidInput.dispatchEvent(new Event('input', {bubbles: true}));
                  await sleep(100);
                  if(nativeSet) nativeSet.call(uidInput, pair.uid); else uidInput.value = pair.uid;
                  uidInput.dispatchEvent(new Event('input', {bubbles: true}));
                  uidInput.dispatchEvent(new Event('change', {bubbles: true}));
              }
            
              let phienInput = document.querySelector('input[name="id"], input[name="q[id]"], input[placeholder*="phiên"], input[placeholder*="Phiên"], input[placeholder*="ID"]');
              if (phienInput) {
                  if(nativeSet) nativeSet.call(phienInput, ''); else phienInput.value = '';
                  phienInput.dispatchEvent(new Event('input', {bubbles: true}));
                  await sleep(100);
                  if(nativeSet) nativeSet.call(phienInput, pair.phien); else phienInput.value = pair.phien;
                  phienInput.dispatchEvent(new Event('input', {bubbles: true}));
                  phienInput.dispatchEvent(new Event('change', {bubbles: true}));
              }

              await sleep(300);

              let searchBtn = Array.from(document.querySelectorAll('span')).find(s => s.textContent.trim() === 'Tìm kiếm') || document.querySelector('button[type="submit"]');
              if (searchBtn) searchBtn.click();

              if (sElRP) { sElRP.textContent = `[${idx+1}/${searchPairs.length}] UID=${pair.uid} | Phiên=${pair.phien} — Bấm Yubikey rồi nhấn Tiếp tục`; sElRP.className = 'status-paused'; }
              await waitForUser({ variant: 'dock', tone: 'amber', title: `Tra cứu ${idx + 1} / ${searchPairs.length}`,
    heading: `UID: ${pair.uid}`, lines: [`Phiên: ${pair.phien}`, YUBI_LINE],
    buttons: [{ label: '▶ Tiếp tục', tone: 'blue', value: true }] });
              if (state.isStopped) throw new Error("STOPPED_BY_USER");
              if (sElRP) { sElRP.className = 'status-running'; }

              let currentTable = readBetlogESFiltered();
              for (let row of currentTable) {
                  if (row.length > 2 && row[2]) {
                      let col3Txt = row[2].trim();
                      let exists = storage4.some(s4row => s4row.length > 2 && s4row[2].trim() === col3Txt);
                      if (!exists) {
                          storage4.push(row);
                      }
                  }
              }
          }

          taskState.storage4 = storage4;
          taskState.step = 'FORMAT_AND_SEND_HU';
          await saveTaskState(taskState);
          setPaused(true);
          await checkAppStates();
      }

      if (taskState.step === 'FORMAT_AND_SEND_HU') {
          var storage4 = taskState.storage4 || [];
          var finalData = [];
          var dataGroupedByDate = {};
        
          storage4.forEach(row => {
              var dd = "", mm = "", yyyy = "", time = "'00:00";
              if (row[0]) {
                  var linesCol1 = row[0].split(/\r?\n|\\n/);
                  var lastLine = linesCol1[linesCol1.length - 1].trim();
                  var matchDate = lastLine.match(/(\d{2}:\d{2}):\d{2}\s+(\d{2})\/(\d{2})\/(\d{4})/);
                  if (matchDate) {
                      time = "'" + matchDate[1];
                      dd   = matchDate[2];
                      mm   = matchDate[3];
                      yyyy = matchDate[4];
                  }
              }
            
              var emptyE = "";
              var emptyG = "";
            
              var colF_val = 0;
              if (row.length > 5 && row[5]) {
                  var rawVal = row[5].replace('.00 H', '').replace(/,/g, '').trim();
                  colF_val = parseFloat(rawVal) * 1000;
                  if (isNaN(colF_val)) colF_val = 0;
              }
            
              var game = "", ncc = "";
              if (row.length > 2 && row[2]) {
                  var linesCol3 = row[2].split(/\r?\n|\\n/);
                  if (linesCol3.length > 0) {
                      var parts = linesCol3[0].split(' / ');
                      if (parts.length > 1) {
                          ncc = parts[0].trim();
                          game = parts.slice(1).join(' / ').trim();
                      } else {
                          game = linesCol3[0].trim();
                      }
                  }
              }
            
              var idGame = "";
              if (row.length > 3 && row[3]) {
                  var linesCol4 = row[3].split(/\r?\n|\\n/);
                  for (let line of linesCol4) {
                      if (line.includes('Shop:')) {
                          idGame = line.replace('Shop:', '').trim();
                          break;
                      }
                  }
              }

              if (dd && mm && yyyy) {
                  var dateKey = yyyy + "-" + mm + "-" + dd;
                  if (!dataGroupedByDate[dateKey]) dataGroupedByDate[dateKey] = [];
                  dataGroupedByDate[dateKey].push([dd, mm, yyyy, time, emptyE, colF_val, emptyG, game, idGame, ncc]);
              }
          });

          var parsedDate = parseDateRange(taskState.dateRange);
          if (parsedDate && parsedDate.from && parsedDate.to) {
              var fp = parsedDate.from.split('/');
              var tp = parsedDate.to.split('/');
            
              if (fp.length === 3 && tp.length === 3) {
                  var startDate = new Date(parseInt(fp[2]), parseInt(fp[1]) - 1, parseInt(fp[0]));
                  var endDate = new Date(parseInt(tp[2]), parseInt(tp[1]) - 1, parseInt(tp[0]));
                
                  for (var d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                      var curDd = String(d.getDate()).padStart(2, '0');
                      var curMm = String(d.getMonth() + 1).padStart(2, '0');
                      var curYyyy = String(d.getFullYear());
                    
                      var checkKey = curYyyy + "-" + curMm + "-" + curDd;
                    
                      if (dataGroupedByDate[checkKey] && dataGroupedByDate[checkKey].length > 0) {
                          finalData.push(...dataGroupedByDate[checkKey]);
                      } else {
                          finalData.push([curDd, curMm, curYyyy, "", "", "Không có", "", "", "", ""]);
                      }
                  }
              }
          }

          state.dataBuffer['WH_Hu'] = finalData;
          await sendDataToBackEnd(state.dataBuffer);
          await finalizeModuleAndContinue();
      }
  }


  Z.registerModule('Module_Hu', runModule_Hu);
})(ZIPAUTO);
