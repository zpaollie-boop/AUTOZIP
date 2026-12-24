/**
 * Module 12 Lô Đề LSC.
 */
(function (Z) {
  const { YUBI_LINE, brandSelectCode, checkAppStates, filterValidTables, finalizeModuleAndContinue, formatVNNumber, parseDateRange, processTaskState, saveTaskState, selectMultiselectOption, sendDataToBackEnd, setPaused, sleep, state, waitForElement, waitForUser } = Z;

  async function runModule_LodeLSC(taskState) {
      const currentUrl = window.location.href;

      function cleanValueLodeLSC(str, multiplier = 1) {
          if (!str) return 0;
          let clean = str.replace(/,/g, "").replace(/ H/gi, "").trim();
          let val = parseFloat(clean);
          if (isNaN(val)) return 0;
          return val * multiplier;
      }

      function cleanCol5Col6LodeLSC(str) {
          if (!str) return 0;
          let clean = str.replace(/,/g, "").replace(/\./g, "").replace(/ H/gi, "").trim();
          let val = parseFloat(clean);
          if (isNaN(val)) return 0;
          return val * 10;
      }

      function convertDateTimeToDateDash(dateTimeStr) {
          if (!dateTimeStr) return "";
          let match = dateTimeStr.match(/(\d{2}:\d{2}:\d{2})\s+(\d{2})\/(\d{2})\/(\d{4})/);
          if (!match) {
              let matchDate = dateTimeStr.match(/(\d{2})\/(\d{2})\/(\d{4})/);
              if (matchDate) {
                  return `${matchDate[1]}-${matchDate[2]}-${matchDate[3]}`;
              }
              return dateTimeStr;
          }
          let dd = match[2];
          let mm = match[3];
          let yyyy = match[4];
          return `${dd}-${mm}-${yyyy}`;
      }

      function isDateInUserRange(dd, mm, yyyy, userRangeStr) {
          if (!dd || !mm || !yyyy) return false;
          const d = new Date(parseInt(yyyy), parseInt(mm) - 1, parseInt(dd));
          const range = parseDateRange(userRangeStr);
          if (!range) return false;
        
          const fp = range.from.split('/');
          const tp = range.to.split('/');
          const start = new Date(parseInt(fp[2]), parseInt(fp[1]) - 1, parseInt(fp[0]));
          const end = new Date(parseInt(tp[2]), parseInt(tp[1]) - 1, parseInt(tp[0]));
          start.setHours(0,0,0,0);
          end.setHours(23,59,59,999);
          d.setHours(12,0,0,0);
          return d >= start && d <= end;
      }

      async function checkTimeoutAndReload(taskState, maxTime = 10000) {
          let now = Date.now();
          if (!taskState.stepStartTime) {
              taskState.stepStartTime = now;
              await saveTaskState(taskState);
          } else if (now - taskState.stepStartTime > maxTime) {
              delete taskState.stepStartTime;
              var sEl = document.getElementById('scraper-status');
              if (sEl) { sEl.textContent = "Chờ load quá 10s -> Đang reload page F5..."; sEl.className = 'status-running'; }
              await saveTaskState(taskState);
              await sleep(500);
              window.location.reload();
              return true;
          }
          return false;
      }

      if (taskState.step === 'FILL_FORM_AND_SCRAPE') {
          await checkAppStates();
          const sEl = document.getElementById('scraper-status');
          if (sEl) { sEl.textContent = '[Lô Đề LSC] Đang đợi DOM form render...'; sEl.className = 'status-running'; }

          // 1. Chờ form xuất hiện
          await (Z.waitForElement ? Z.waitForElement('#date_option_result, select[name="datetime_result"], select[name="timezone"], .multiselect-dropdown', 15000) : sleep(1000)).catch(()=>{});
          await sleep(500);

          // 2. Chọn Brand (186/592) qua multiselect dropdown
          if (Z.adminBrandCode(taskState.brand)) {
              if (sEl) { sEl.textContent = `[Lô Đề LSC] Chọn brand ${Z.adminBrandCode(taskState.brand)}...`; }
              await selectMultiselectOption(Z.adminBrandCode(taskState.brand), 12000);
              await sleep(400);
          }

          // 3. Timezone: 7
          const timezoneSelect = await (Z.waitForElement ? Z.waitForElement('select[name="timezone"]', 8000) : Promise.resolve(document.querySelector('select[name="timezone"]'))).catch(() => null);
          if (timezoneSelect) {
              timezoneSelect.value = '7';
              timezoneSelect.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(timezoneSelect).trigger('change');
              await sleep(300);
          }

          // 4. Chọn chế độ thời gian FROM_TO
          const dateOptLSC = await (Z.waitForElement ? Z.waitForElement('#date_option_result, select[name="datetime_result"]', 10000) : Promise.resolve(document.getElementById('date_option_result'))).catch(() => null);
          if (dateOptLSC) {
              dateOptLSC.value = 'FROM_TO';
              dateOptLSC.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(dateOptLSC).trigger('change');
              await sleep(800);
          }

          // 5. Chờ 2 ô from và to xuất hiện trong DOM trước khi điền
          const parsedBL = parseDateRange(taskState.dateRange);
          if (parsedBL) {
              const fpB = parsedBL.from.split('/'); 
              const tpB = parsedBL.to.split('/');
              const fromStrB = fpB[2] + '-' + fpB[1] + '-' + fpB[0];
            
              const toDateObjB = new Date(parseInt(tpB[2], 10), parseInt(tpB[1], 10) - 1, parseInt(tpB[0], 10));
              toDateObjB.setDate(toDateObjB.getDate() + 1);
              const toStrB = toDateObjB.getFullYear() + '-' + String(toDateObjB.getMonth() + 1).padStart(2, '0') + '-' + String(toDateObjB.getDate()).padStart(2, '0');
            
              const fromSel = 'input[name="fromdate_result"], input[name="from_date_time_result"], input[name="from_date"], #from_date_result';
              const toSel = 'input[name="todate_result"], input[name="to_date_time_result"], input[name="to_date"], #to_date_result';

              const fromElB = await (Z.waitForElement ? Z.waitForElement(fromSel, 10000) : Promise.resolve(document.querySelector(fromSel))).catch(() => null);
              const toElB = await (Z.waitForElement ? Z.waitForElement(toSel, 10000) : Promise.resolve(document.querySelector(toSel))).catch(() => null);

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

          // 6. Chọn Game ("techplay - Lô đề") có cơ chế chờ DOM
          if (sEl) { sEl.textContent = '[Lô Đề LSC] Đang chọn game techplay - Lô đề...'; }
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
                      await sleep(650);
                    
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

          const searchBtnBL = await (Z.waitForElement ? Z.waitForElement('#searchBtn, button[type="submit"]', 8000) : Promise.resolve(document.getElementById('searchBtn'))).catch(() => null);
          if (searchBtnBL) {
              taskState.step = 'WAIT_INITIAL_YUBIKEY';
              taskState.isRunning = true;
              await saveTaskState(taskState);
              await sleep(200);
              searchBtnBL.click();
            
              await sleep(1000);
              if (state.isRunning && !state.isStopped) {
                  // FIX: Đổi thành setTimeout
                  setTimeout(() => processTaskState(taskState), 300);
              }
          }
          return;
      }

      if (taskState.step === 'WAIT_INITIAL_YUBIKEY') {
          var sEl = document.getElementById('scraper-status');
          if (sEl) { 
              sEl.textContent = `LÔ ĐỀ LSC — Bấm Yubikey rồi nhấn Tiếp tục`; 
              sEl.className = 'status-paused'; 
          }
        
          setPaused(true); // FIX: Đồng bộ UI Tạm dừng
        
          await waitForUser({ variant: 'dock', tone: 'red', title: 'LÔ ĐỀ LSC', lines: [YUBI_LINE] });
        
          if (state.isStopped) throw new Error("STOPPED_BY_USER");
          if (sEl) { sEl.className = 'status-running'; }

          if (sEl) { 
              sEl.textContent = `Vui lòng click thủ công cột Winlost (ASC) rồi nhấn Tiếp tục...`; 
              sEl.className = 'status-paused'; 
          }
        
          setPaused(true); // FIX: Đồng bộ UI Tạm dừng
        
          await waitForUser({ variant: 'dock', tone: 'blue', title: 'LÔ ĐỀ LSC — BƯỚC SORT',
    heading: '👆 Vui lòng bấm vào Sort Ride PL.',
    lines: ['Đợi bảng load xong rồi mới bấm Tiếp tục bên dưới nhé!'],
    buttons: [{ label: '▶ Đã Sort xong - Tiếp tục', tone: 'blue', value: true }] });
        
          if (state.isStopped) throw new Error("STOPPED_BY_USER");
          if (sEl) { sEl.className = 'status-running'; }

          const validTables = filterValidTables();
          let uids = [];
          let srcTable = validTables[0]; 
        
          if (srcTable) {
              let trs = Array.from(srcTable.querySelectorAll('tbody tr'));
              for (let tr of trs) {
                  if (tr.querySelector('th')) continue;
                  let tds = Array.from(tr.querySelectorAll('td'));
                
                  let winlostColIndex = (brandSelectCode(taskState.brand)) ? 3 : 2;
                
                  if (tds.length > winlostColIndex) {
                      let wlText = tds[winlostColIndex].innerText || '';
                      let cleanValStr = wlText.replace(/,/g, "").replace(/\./g, "").trim();
                      let numericVal = parseFloat(cleanValStr) * 10;
                    
                      if (!isNaN(numericVal) && numericVal >= 100000000) {
                          let uidText = tds[0].innerText || '';
                          let lines = uidText.split('\n');
                          let uid = lines[0].trim();
                        
                          if (uid && !uids.includes(uid)) {
                              uids.push(uid);
                          }
                      }
                  }
              }
          }

          if (uids.length === 0) {
              let qDate = "";
              if (taskState.dateRange) {
                  qDate = taskState.dateRange.split('-')[0].trim();
              }
            
              let emptyRow = Array(21).fill("0");
              emptyRow[0] = qDate;
              emptyRow[19] = ""; 
              emptyRow[20] = ""; 
            
              taskState.scrapedData = [emptyRow];
            
              var sElEmpty = document.getElementById('scraper-status');
              if (sElEmpty) { 
                  sElEmpty.textContent = 'Đang Format và Gửi Sheet LodeLSC (No Data)...'; 
                  sElEmpty.className = 'status-running'; 
              }
            
              state.dataBuffer['WH_LodeLSC'] = taskState.scrapedData;
              await sendDataToBackEnd(state.dataBuffer);
              await finalizeModuleAndContinue();
              return;
          }

          taskState.uids = uids;
          taskState.uidIndex = 0;
          taskState.uidSubStep = 'START_UID_CRCRM';
          taskState.scrapedData = [];
          taskState.step = 'LOOP_UIDS_FLOW';
          taskState.isRunning = true;
          delete taskState.stepStartTime;

          await saveTaskState(taskState);
          await sleep(1000);
          // FIX: Đổi thành setTimeout
          setTimeout(() => processTaskState(taskState), 300);
          return;
      }

      if (taskState.step === 'LOOP_UIDS_FLOW') {
          await checkAppStates();
          let uids = taskState.uids || [];
          let uidIndex = taskState.uidIndex || 0;
        
          if (uidIndex >= uids.length) {
              var sEl = document.getElementById('scraper-status');
              if (sEl) { sEl.textContent = 'Đang Format và Gửi Sheet LodeLSC...'; sEl.className = 'status-running'; }
            
              state.dataBuffer['WH_LodeLSC'] = taskState.scrapedData || [];
              await sendDataToBackEnd(state.dataBuffer);
              await finalizeModuleAndContinue();
              return;
          }

          let currentUid = uids[uidIndex];
          let uidSubStep = taskState.uidSubStep || 'START_UID_CRCRM';

          var sEl = document.getElementById('scraper-status');
          if (sEl) {
              sEl.textContent = `[${uidIndex+1}/${uids.length}] UID ${currentUid} — ${uidSubStep}...`;
              sEl.className = 'status-running';
          }

          if (uidSubStep === 'START_UID_CRCRM') {
              const crmBetlogUrlMap = {
                  "122": "https://z004bc118122-new.d002d.com/admin/betlog_es/index.html",
                  "186": "https://u002bc376170.d002d.com/admin/betlog_es/index.html",
                  "592": "https://u002bc376170.d002d.com/admin/betlog_es/index.html"
              };
              const expectedUrl = crmBetlogUrlMap[taskState.brand];
            
              if (!taskState.forceRedirectDone) {
                  taskState.forceRedirectDone = true; 
                  taskState.stepStartTime = Date.now();
                  await saveTaskState(taskState);
                  window.location.href = expectedUrl; 
                  return; 
              }
            
              delete taskState.forceRedirectDone;

              if (await checkTimeoutAndReload(taskState)) return;

              let inputs = document.querySelectorAll('input[name="q[user_bet_term]"]');
              let uidInput = null;
              for (let input of inputs) {
                  let label = input.previousElementSibling;
                  if (label && label.classList.contains('label-v2') && label.textContent.includes('Username')) {
                      uidInput = input;
                      break;
                  }
              }

              if (!uidInput) {
                  await sleep(500);
                  return;
              }

              uidInput.value = currentUid;
              uidInput.dispatchEvent(new Event('input', { bubbles: true }));
              uidInput.dispatchEvent(new Event('change', { bubbles: true }));

              if (Z.adminBrandCode(taskState.brand)) {
                  await selectMultiselectOption(Z.adminBrandCode(taskState.brand));
              }

              let dateCreatedSelect = document.getElementById('date_option_created') || document.querySelector('select[name="datetime_created"]');
              if (dateCreatedSelect) {
                  dateCreatedSelect.value = "3_MONTH";
                  dateCreatedSelect.dispatchEvent(new Event('change', { bubbles: true }));
                  if (typeof jQuery !== 'undefined') jQuery(dateCreatedSelect).trigger('change');
                  await sleep(650);
              }

              var placeholders = Array.from(document.querySelectorAll('span.placeholder'));
              var targetSpan = placeholders.find(span => span.textContent.trim() === 'Chọn Game');
              if (targetSpan) {
                  var gameDropdown = targetSpan.closest('.multiselect-dropdown');
                  if (gameDropdown) {
                      gameDropdown.click();
                      await sleep(650);
                      var searchInputGame = gameDropdown.querySelector('.multiselect-dropdown-search');
                      var gameName = "techplay - Lô đề";
                      if (searchInputGame) { 
                          searchInputGame.value = gameName; 
                          searchInputGame.dispatchEvent(new Event('input', { bubbles: true })); 
                          await sleep(500); 
                      }
                      var optDivGame = gameDropdown.querySelector(`div[data-search="${gameName}" i]`) || gameDropdown.querySelector(`div[data-search="${gameName.toUpperCase()}"]`);
                      if (optDivGame) {
                          var cbGame = optDivGame.querySelector('input[type="checkbox"]');
                          if (cbGame && !cbGame.checked) {
                              cbGame.click();
                              await sleep(300);
                          }
                      }
                      gameDropdown.click();
                      await sleep(400);
                  }
              }

              var winlostInput = document.querySelector('input[name="winlost_from"]');
              if (winlostInput) { 
                  winlostInput.value = ''; 
                  winlostInput.dispatchEvent(new Event('change', { bubbles: true })); 
              }

              var searchBtnBL = Array.from(document.querySelectorAll('span')).find(s => s.textContent.trim() === 'Tìm kiếm') || document.querySelector('button[type="submit"]');
              if (searchBtnBL) {
                  taskState.uidSubStep = 'WAIT_UID_CRCRM_SEARCH';
                  taskState.stepStartTime = Date.now();
                  await saveTaskState(taskState);
                  await sleep(200);
                  searchBtnBL.click();
                
                  await sleep(1000);
                  if (state.isRunning && !state.isStopped) {
                      // FIX: Đổi thành setTimeout
                      setTimeout(() => processTaskState(taskState), 300);
                  }
              }
              return;
          }

          if (uidSubStep === 'WAIT_UID_CRCRM_SEARCH') {
              if (await checkTimeoutAndReload(taskState)) return;

              let validTables = filterValidTables();
              if (validTables.length > 0) {
                  taskState.uidSubStep = 'PAGE_SIZE_1000';
                  taskState.stepStartTime = Date.now();
                  await saveTaskState(taskState);
                  // FIX: Đổi thành setTimeout
                  setTimeout(() => processTaskState(taskState), 300);
              } else {
                  await sleep(500);
              }
              return;
          }

          if (uidSubStep === 'PAGE_SIZE_1000') {
              if (await checkTimeoutAndReload(taskState)) return;

              var pageSizeSelect = document.querySelector('select[name="pageSize"], .item-per-page');
              if (pageSizeSelect && pageSizeSelect.value !== "1000") {
                  pageSizeSelect.value = "1000";
                  pageSizeSelect.dispatchEvent(new Event('change', { bubbles: true }));
                  if (typeof jQuery !== 'undefined') jQuery(pageSizeSelect).trigger('change');
                
                  taskState.uidSubStep = 'SCRAPE_CRCRM';
                  taskState.stepStartTime = Date.now();
                  await saveTaskState(taskState);
                  await sleep(3000);
                  // FIX: Đổi thành setTimeout
                  setTimeout(() => processTaskState(taskState), 300);
              } else {
                  taskState.uidSubStep = 'SCRAPE_CRCRM';
                  taskState.stepStartTime = Date.now();
                  await saveTaskState(taskState);
                  // FIX: Đổi thành setTimeout
                  setTimeout(() => processTaskState(taskState), 300);
              }
              return;
          }

          if (uidSubStep === 'SCRAPE_CRCRM') {
              if (await checkTimeoutAndReload(taskState)) return;

              const validTables = filterValidTables();
              let tableEl = null;
              if (validTables.length > 1) {
                  tableEl = validTables[1];
              } else if (validTables.length > 0) {
                  tableEl = validTables[0];
              }

              let tbodyRows = tableEl ? Array.from(tableEl.querySelectorAll('tbody tr')) : [];

              let formattedRows = [];
              let dailyWL = {}; 

              for (let tr of tbodyRows) {
                  if (tr.querySelector('th')) continue;
                  let tds = Array.from(tr.querySelectorAll('td'));
                
                  if (tds.length < 6) continue;

                  let uidText = tds[1] ? tds[1].innerText.trim().split('\n')[0].trim() : "";
                  let rideVal = cleanCol5Col6LodeLSC(tds[4] ? tds[4].innerText : "0");
                  let wlVal = cleanCol5Col6LodeLSC(tds[5] ? tds[5].innerText : "0");
                  let statusText = tds[tds.length - 1].innerText.trim();

                  let colA = "", colB = "", colC = "", colE = "", colF = "", colG = "", colH = "", colK = "";
                  let col3Text = tds[2] ? tds[2].innerText.trim() : "";

                  let dateMatchYMD = col3Text.match(/(\d{4})[\/-](\d{2})[\/-](\d{2})/);
                  let dateMatchDMY = col3Text.match(/(\d{2})[\/-](\d{2})[\/-](\d{4})/);

                  if (dateMatchYMD) {
                      colC = dateMatchYMD[1]; 
                      colB = dateMatchYMD[2]; 
                      colA = dateMatchYMD[3]; 
                  } else if (dateMatchDMY) {
                      colA = dateMatchDMY[1]; 
                      colB = dateMatchDMY[2]; 
                      colC = dateMatchDMY[3]; 
                  }

                  let linesCol3 = col3Text.split('\n').map(l => l.trim()).filter(l => l);
                  if (linesCol3.length > 0) {
                      try {
                          let lastLine = linesCol3[linesCol3.length - 1];
                          let dataItems = lastLine.split(',').map(d => d.trim());

                          if (dataItems.length >= 4) {
                              let data1 = dataItems[0] || "";
                              let data2 = dataItems[1] || "";
                              let data3 = dataItems[2] || "";
                              let data4 = dataItems[3] || "";
                              let data5 = dataItems[4] || "";
                              let data7 = dataItems[6] || "";

                              if (data3.startsWith('#')) {
                                  colE = data2;
                                  let fSplit = data4.split(': ');
                                  colF = fSplit[0] || "";
                                  colG = fSplit.length > 1 ? data4.substring(data4.indexOf(': ') + 2) : "";
                                  colH = data5.replace('/con', '').trim();
                                  if (data7) {
                                      let kSplit = data7.split(': ');
                                      colK = kSplit.length > 1 ? data7.substring(data7.indexOf(': ') + 2) : data7;
                                  }
                              } else {
                                  colE = data1.split(': ')[1] || "";
                                  colF = data2;
                                  colG = data3.substring(data3.indexOf(': ') + 2);
                                  colH = data4.replace('/con', '').trim();
                                  let data6 = dataItems[5] || "";
                                  if (data6) {
                                      let kSplit = data6.split(': ');
                                      colK = kSplit.length > 1 ? data6.substring(data6.indexOf(': ') + 2) : data6;
                                  }
                              }

                              if (colK) {
                                  let checkStr = colK.trim().toLowerCase();
                                  if (checkStr === "null" || checkStr === "số trúng:") {
                                      colK = "";
                                  }
                              }
                          }
                      } catch (err) {}
                  }

                  let dateKey = `${colC}-${colB}-${colA}`;
                  if (colA && colB && colC) {
                      if (!dailyWL[dateKey]) dailyWL[dateKey] = 0;
                      dailyWL[dateKey] += wlVal;
                  }

                  let newRow = [colA, colB, colC, uidText, colE, colF, colG, colH, rideVal, statusText, colK, wlVal];
                
                  formattedRows.push({
                      rowArr: newRow,
                      colA: colA,
                      colB: colB,
                      colC: colC
                  });
              }

              let breakIndex = -1;
              for (let i = 0; i < formattedRows.length; i++) {
                  let item = formattedRows[i];
                  if (!item.colA || !item.colB || !item.colC) continue;
                
                  let dateKey = `${item.colC}-${item.colB}-${item.colA}`;
                  let inRange = isDateInUserRange(item.colA, item.colB, item.colC, taskState.dateRange);
                
                  if (!inRange && dailyWL[dateKey] >= 100000000) {
                      breakIndex = i;
                      break; 
                  }
              }

              let keptRows = (breakIndex !== -1) ? formattedRows.slice(0, breakIndex) : formattedRows;
              keptRows = keptRows.map(item => item.rowArr);

              let removedGame = false;
              let optextSpans = document.querySelectorAll('span.optext');
            
              for (let span of optextSpans) {
                  if (span.textContent.includes('techplay - Lô đề') || span.textContent.toLowerCase().includes('techplay')) {
                      let delBtn = span.querySelector('.optdel');
                      if (delBtn) {
                          delBtn.click();
                          removedGame = true;
                          break;
                      }
                  }
              }

              if (removedGame) {
                  await sleep(500);
                  let searchBtnBL = Array.from(document.querySelectorAll('span')).find(s => s.textContent.trim() === 'Tìm kiếm') || document.querySelector('button[type="submit"]');
                
                  if (searchBtnBL) {
                      searchBtnBL.click();
                      let sEl = document.getElementById('scraper-status');
                      if (sEl) { sEl.textContent = 'Đang tải lại Tổng cược (Tất cả Game)...'; }
                      await sleep(3500); 
                  }
              }

              let stakeEl = document.getElementById('sum-stake');
              let winlostEl = document.getElementById('sum-winlost');

              let col11 = stakeEl ? cleanValueLodeLSC(stakeEl.textContent, 1000) : 0;
              let col12 = winlostEl ? cleanValueLodeLSC(winlostEl.textContent, 1000) : 0;
              let col13 = col12 * -1;

              taskState.currentUidData = {
                  keptRows: keptRows,
                  col11: col11,
                  col12: col12,
                  col13: col13,
                  dataMUA: "loading",
                  dataBAN: "loading",
                  dataMB: "loading"
              };

              taskState.uidSubStep = 'START_UID_TRANES';
              taskState.stepStartTime = Date.now();
              await saveTaskState(taskState);
              // FIX: Đổi thành setTimeout
              setTimeout(() => processTaskState(taskState), 300);
              return;
          }

          if (uidSubStep === 'START_UID_TRANES') {
              const tranEsUrlMap = { 
                  "122": "https://z004bc118122-new.d002d.com/admin/tran_es/index.html", 
                  "186": "https://u002bc376170.d002d.com/admin/tran_es/index.html", 
                  "592": "https://u002bc376170.d002d.com/admin/tran_es/index.html" 
              };
              const expectedUrl = tranEsUrlMap[taskState.brand];
              if (!currentUrl.includes('/admin/tran_es/index.html')) {
                  taskState.uidSubStep = 'START_UID_TRANES';
                  taskState.stepStartTime = Date.now();
                  await saveTaskState(taskState);
                  window.location.href = expectedUrl;
                  return;
              }

              if (await checkTimeoutAndReload(taskState)) return;

              let uidInput = document.querySelector('input[name="q[user_term]"]');
              let dateSelect = document.getElementById('date_option') || document.querySelector('select[name="datetime"]');
              let searchBtn = document.getElementById('view-trans-sum') || document.querySelector('#view-trans-sum');

              if (!uidInput || !dateSelect || !searchBtn) {
                  await sleep(500);
                  return;
              }

              const nativeSet = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
              if (nativeSet) nativeSet.call(uidInput, currentUid); 
              else uidInput.value = currentUid;

              uidInput.dispatchEvent(new Event('input', { bubbles: true }));
              uidInput.dispatchEvent(new Event('change', { bubbles: true }));

              await Z.selectAdminBrand(Z.adminBrandCode(taskState.brand));
              dateSelect.value = "3_MONTH";
              dateSelect.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(dateSelect).trigger('change');
              await sleep(650);

              taskState.uidSubStep = 'WAIT_TRANES_YUBIKEY';
              taskState.stepStartTime = Date.now();
              await saveTaskState(taskState);
              await sleep(200);
              searchBtn.click();

              await sleep(1000);
              if (state.isRunning && !state.isStopped) {
                  // FIX: Đổi thành setTimeout
                  setTimeout(() => processTaskState(taskState), 300);
              }
              return;
          }

          if (uidSubStep === 'WAIT_TRANES_YUBIKEY') {
              var sEl = document.getElementById('scraper-status');
              if (sEl) { 
                  sEl.textContent = `[UID: ${currentUid}] TRAN ES Sum — Chờ Yubikey rồi nhấn Tiếp tục`; 
                  sEl.className = 'status-paused'; 
              }
            
              setPaused(true); // FIX: Đồng bộ UI Tạm dừng
            
              await waitForUser({ variant: 'dock', tone: 'red', title: `TRAN ES SUM — UID ${currentUid}`, lines: [YUBI_LINE] });
            
              if (state.isStopped) throw new Error("STOPPED_BY_USER");
              if (sEl) { sEl.className = 'status-running'; }

              let depEl = document.getElementById('deposit_amount_valid');
              let withEl = document.getElementById('withdraw_amount_valid');
              let totalEl = document.getElementById('deposit_withdraw_amount_valid');

              let col14 = depEl ? cleanValueLodeLSC(depEl.textContent, 1000) : 0;
              let col15 = withEl ? cleanValueLodeLSC(withEl.textContent, -1000) : 0;
              let col16 = totalEl ? cleanValueLodeLSC(totalEl.textContent, 1000) : 0;

              taskState.currentUidData.col14 = col14;
              taskState.currentUidData.col15 = col15;
              taskState.currentUidData.col16 = col16;

              taskState.uidSubStep = 'START_VIEW_ES_MAIN';
              taskState.stepStartTime = Date.now();
              await saveTaskState(taskState);
              // FIX: Đổi thành setTimeout
              setTimeout(() => processTaskState(taskState), 300);
              return;
          }

          if (uidSubStep === 'START_VIEW_ES_MAIN') {
              let viewEsDomain = taskState.brand === "122" ? "https://z004bc118122-new.d002d.com" : "https://u002bc376170.d002d.com";
              const targetUrl = `${viewEsDomain}/admin/user/view_es/i.html?icl=${currentUid}`;

              if (!currentUrl.includes('/admin/user/view_es/i.html') || currentUrl.includes('tab_active=')) {
                  taskState.uidSubStep = 'START_VIEW_ES_MAIN';
                  taskState.stepStartTime = Date.now();
                  await saveTaskState(taskState);
                  window.location.href = targetUrl;
                  return;
              }

              if (await checkTimeoutAndReload(taskState)) return;

              let divs = Array.from(document.querySelectorAll('div.user-item-data.whitespace-nowrap'));
              let dataTGDK = "";
              let dataTGDN = "";

              for (let div of divs) {
                  let text = div.innerText.trim();
                  let title = div.getAttribute('title') || '';
                  if (title.match(/\d{2}:\d{2}:\d{2}\s+\d{2}\/\d{2}\/\d{4}/)) {
                      dataTGDN = title.trim();
                  } else if (text.match(/\d{2}:\d{2}:\d{2}\s+\d{2}\/\d{2}\/\d{4}/)) {
                      dataTGDK = text.trim();
                  }
              }

              let soduSpan = Array.from(document.querySelectorAll('span')).find(s => {
                  let style = s.getAttribute('style') || '';
                  let styleClean = style.toLowerCase().replace(/\s+/g, '');
                  return (styleClean.includes('color:#f00') || styleClean.includes('color:red')) && s.textContent.includes('H');
              });
              let dataSODU = soduSpan ? cleanValueLodeLSC(soduSpan.textContent, 1000) : 0;

              if (!dataTGDK && !dataTGDN) {
                  await sleep(500);
                  return;
              }

              taskState.currentUidData.dataTGDK = dataTGDK;
              taskState.currentUidData.dataTGDN = dataTGDN;
              taskState.currentUidData.dataSODU = dataSODU;

              taskState.uidSubStep = 'START_VIEW_ES_BALANCE';
              taskState.stepStartTime = Date.now();
              await saveTaskState(taskState);
              // FIX: Đổi thành setTimeout
              setTimeout(() => processTaskState(taskState), 300);
              return;
          }

          if (uidSubStep === 'START_VIEW_ES_BALANCE') {
              let viewEsDomain = taskState.brand === "122" ? "https://z004bc118122-new.d002d.com" : "https://u002bc376170.d002d.com";
              const targetUrl = `${viewEsDomain}/admin/user/view_es/i.html?icl=${currentUid}&tab_active=balance`;

              if (!currentUrl.includes('tab_active=balance')) {
                  taskState.uidSubStep = 'START_VIEW_ES_BALANCE';
                  taskState.stepStartTime = Date.now();
                  taskState.balanceRetryCount = 0; 
                  delete taskState.balanceStartTime;
                  await saveTaskState(taskState);
                  window.location.href = targetUrl;
                  return;
              }

              if (taskState.balanceRetryCount === undefined) taskState.balanceRetryCount = 0;

              if (!taskState.balanceStartTime) {
                  taskState.balanceStartTime = Date.now();
                  await saveTaskState(taskState);
              }

              let muEl = document.getElementById('total_deposit');
              let banEl = document.getElementById('total_withdraw');
              let mbEl = document.querySelector('.total_withdraw_deposit');

              let muText = muEl ? muEl.textContent.trim() : "";
              let banText = banEl ? banEl.textContent.trim() : "";

              let isMuDefault = !muEl || !muText || muText === "0 H" || muText.toLowerCase().includes('loading');
              let isBanDefault = !banEl || !banText || banText === "0 H" || banText.toLowerCase().includes('loading');

              if (isMuDefault || isBanDefault) {
                  let timeElapsed = Date.now() - taskState.balanceStartTime;
                  if (timeElapsed > 10000) {
                      taskState.balanceRetryCount++;
                      if (taskState.balanceRetryCount <= 3) {
                          delete taskState.balanceStartTime;
                          var sEl = document.getElementById('scraper-status');
                          if (sEl) {
                              sEl.textContent = `[LodeLSC] Chờ Balance load -> Reload retry ${taskState.balanceRetryCount}/3...`;
                              sEl.className = 'status-running';
                          }
                          await saveTaskState(taskState);
                          await sleep(500);
                          window.location.reload(); 
                      } else {
                          taskState.currentUidData.dataMUA = "none";
                          taskState.currentUidData.dataBAN = "none";
                          taskState.currentUidData.dataMB = "none";

                          taskState.uidSubStep = 'START_VIEW_ES_SUM_BET';
                          taskState.stepStartTime = Date.now();
                          delete taskState.balanceStartTime;
                          delete taskState.balanceRetryCount;
                          await saveTaskState(taskState);
                          // FIX: Đổi thành setTimeout
                          setTimeout(() => processTaskState(taskState), 300);
                      }
                  } else {
                      await sleep(500);
                  }
                  return;
              }

              let dataMUA = cleanValueLodeLSC(muText, 1000);
              let dataBAN = cleanValueLodeLSC(banText, 1000);
              let dataMB = mbEl ? cleanValueLodeLSC(mbEl.textContent, 1000) : 0;

              taskState.currentUidData.dataMUA = dataMUA;
              taskState.currentUidData.dataBAN = dataBAN;
              taskState.currentUidData.dataMB = dataMB;

              taskState.uidSubStep = 'START_VIEW_ES_SUM_BET';
              taskState.stepStartTime = Date.now();
              delete taskState.balanceStartTime;
              delete taskState.balanceRetryCount;
              await saveTaskState(taskState);
              // FIX: Đổi thành setTimeout
              setTimeout(() => processTaskState(taskState), 300);
              return;
          }

          if (uidSubStep === 'START_VIEW_ES_SUM_BET') {
              let viewEsDomain = taskState.brand === "122" ? "https://z004bc118122-new.d002d.com" : "https://u002bc376170.d002d.com";
              const targetUrl = `${viewEsDomain}/admin/user/view_es/i.html?icl=${currentUid}&tab_active=sum_bet`;

              if (!currentUrl.includes('tab_active=sum_bet')) {
                  taskState.uidSubStep = 'START_VIEW_ES_SUM_BET';
                  taskState.stepStartTime = Date.now();
                  if (taskState.sumBetRetryCount === undefined) taskState.sumBetRetryCount = 0;
                  delete taskState.sumBetStartTime;
                  await saveTaskState(taskState);
                  window.location.href = targetUrl;
                  return;
              }

              if (await checkTimeoutAndReload(taskState)) return;

              let selectSumBet = document.getElementById('dateSumBet') || document.querySelector('select[name="datetime_result"]');
              if (!selectSumBet) {
                  await sleep(500);
                  return;
              }

              if (selectSumBet.value !== "ALL") {
                  let tableEl = document.getElementById('userSumBetTable') || document.querySelector('table');
                  if (tableEl) {
                      let tbody = tableEl.querySelector('tbody');
                      let flagHTML = '<tr class="ais-fetching-flag" style="display:none;"><td>loading...</td></tr>';
                      if (tbody) tbody.innerHTML = flagHTML;
                      else tableEl.innerHTML = `<tbody>${flagHTML}</tbody>`;
                  }

                  selectSumBet.value = "ALL";
                  selectSumBet.dispatchEvent(new Event('change', { bubbles: true }));
                  if (typeof jQuery !== 'undefined') jQuery(selectSumBet).trigger('change');
              }
            
              taskState.uidSubStep = 'SCRAPE_VIEW_ES_SUM_BET';
              taskState.stepStartTime = Date.now();
              await saveTaskState(taskState);
              await sleep(500);
              // FIX: Đổi thành setTimeout
              setTimeout(() => processTaskState(taskState), 300);
              return;
          }

          if (uidSubStep === 'SCRAPE_VIEW_ES_SUM_BET') {
              if (taskState.sumBetRetryCount === undefined) taskState.sumBetRetryCount = 0;
              if (!taskState.sumBetStartTime) {
                  taskState.sumBetStartTime = Date.now();
                  await saveTaskState(taskState);
              }

              const validTables = filterValidTables();
              let tableEl = null;
              if (validTables.length > 5) {
                  tableEl = validTables[5];
              } else {
                  tableEl = document.getElementById('userSumBetTable') || (validTables.length > 0 ? validTables[0] : document.querySelector('table'));
              }

              let isSumBetLoading = false;
              let tableText = tableEl ? tableEl.innerText.toLowerCase() : "";
              let hasFlag = document.querySelector('.ais-fetching-flag') !== null;
            
              if (hasFlag || !tableEl || tableText.includes('loading') || tableText.includes('đang tải')) {
                  isSumBetLoading = true;
              }

              let dataTO = 0, dataWL = 0;
              let dataTOPWIN = "N/A", dataWLTOPWIN = "0", dataTOPLOSE = "N/A", dataWLTOPLOSE = "0";

              if (isSumBetLoading) {
                  let timeElapsed = Date.now() - taskState.sumBetStartTime;
                  if (timeElapsed > 10000) {
                      taskState.sumBetRetryCount++;
                      if (taskState.sumBetRetryCount <= 3) {
                          delete taskState.sumBetStartTime;
                          var sEl = document.getElementById('scraper-status');
                          if (sEl) {
                              sEl.textContent = `[LodeLSC] Chờ Sum_bet load -> Reload retry ${taskState.sumBetRetryCount}/3...`;
                              sEl.className = 'status-running';
                          }
                        
                          taskState.uidSubStep = 'START_VIEW_ES_SUM_BET';
                          await saveTaskState(taskState);
                          await sleep(500);
                          window.location.reload();
                          return;
                      } else {
                          dataTO = "none";
                          dataWL = "none";
                          dataTOPWIN = "none";
                          dataWLTOPWIN = "none";
                          dataTOPLOSE = "none";
                          dataWLTOPLOSE = "none";

                          delete taskState.sumBetStartTime;
                          delete taskState.sumBetRetryCount;
                      }
                  } else {
                      await sleep(500); 
                      return;
                  }
              } else {
                  delete taskState.sumBetStartTime;
                  delete taskState.sumBetRetryCount;

                  let dataTOEl = null;
                  let dataWLEl = null;

                  if (tableEl) {
                      dataTOEl = Array.from(tableEl.querySelectorAll('th.textR')).find(th => th.textContent.includes('H') && th.getAttribute('rowspan') === '1');
                      let tfoot = tableEl.querySelector('tfoot');
                      if (tfoot) {
                          let ths = Array.from(tfoot.querySelectorAll('th, td'));
                          if (ths.length >= 4) {
                              dataWLEl = ths[3]; 
                          }
                      }
                  }

                  if (!dataTOEl) {
                      dataTOEl = Array.from(document.querySelectorAll('th.textR')).find(th => th.textContent.includes('H') && th.getAttribute('rowspan') === '1') || document.querySelector('th.textR');
                  }
                  if (!dataWLEl) {
                      let fallbackTfoot = document.querySelector('tfoot');
                      if (fallbackTfoot) {
                          let fallbackThs = Array.from(fallbackTfoot.querySelectorAll('th, td'));
                          if (fallbackThs.length >= 4) {
                              dataWLEl = fallbackThs[3];
                          }
                      }
                  }

                  dataTO = dataTOEl ? cleanValueLodeLSC(dataTOEl.textContent, 1000) : 0;
                  dataWL = dataWLEl ? cleanValueLodeLSC(dataWLEl.textContent, 1000) : 0;

                  let tbodyRows = tableEl ? Array.from(tableEl.querySelectorAll('tbody tr')) : [];

                  let gamesData = [];

                  for (let tr of tbodyRows) {
                      if (tr.querySelector('th')) continue;
                      let tds = Array.from(tr.querySelectorAll('td'));
                      if (tds.length >= 4) {
                          let col1Text = tds[0].innerText.trim();
                          let col4Text = tds[3].innerText.trim();
                          let numericVal = cleanValueLodeLSC(col4Text, 1000);
                        
                          gamesData.push({ name: col1Text, val: numericVal });
                      }
                  }
                
                  let datatopgamewin = gamesData.filter(g => g.val > 0).sort((a, b) => b.val - a.val);
                  let datatopgamelose = gamesData.filter(g => g.val < 0).sort((a, b) => a.val - b.val);

                  dataTOPWIN = datatopgamewin.length > 0 
                    ? datatopgamewin.map(g => `- ${g.name}: ${formatVNNumber(g.val)}`).join('\n')
                    : "- N/A: 0";
                
                  dataTOPLOSE = datatopgamelose.length > 0
                    ? datatopgamelose.map(g => `- ${g.name}: ${formatVNNumber(g.val)}`).join('\n')
                    : "- N/A: 0";
              }

              let info = taskState.currentUidData;

              let col17Text = `1. Thông tin Rider ID
  - Thời gian đăng nhập gần nhất: ${info.dataTGDN || "loading"}
  - Số tiền trong TK: ${formatVNNumber(info.dataSODU || 0)}
  Tổng Rider Sum: ${formatVNNumber(info.col11 || 0)}
  Tổng PL: ${formatVNNumber(info.col12 || 0)}
  Tổng Mua: ${formatVNNumber(info.col14 || 0)}
  Tổng Bán: ${formatVNNumber(info.col15 || 0)}
  Tổng Mua - Bán: ${formatVNNumber(info.col16 || 0)}
  =====
  Top Game thắng:
  ${dataTOPWIN}
  Top Game thua:
  ${dataTOPLOSE}
  2. Tài khoản liên quan:
  3. Đánh giá hành vi LoDe:
  4. Nhận định: `;

              let col18Raw = info.dataTGDK || "loading";
              let col18 = "loading";
              if (col18Raw && col18Raw !== "loading") {
                  col18 = convertDateTimeToDateDash(col18Raw);
              }

              let uidRowsToSave = [];
              let keptRows = info.keptRows || [];

              if (keptRows.length > 0) {
                  for (let rIdx = 0; rIdx < keptRows.length; rIdx++) {
                      let betlogRow = keptRows[rIdx]; 
                      if (rIdx === 0) {
                          uidRowsToSave.push([
                              ...betlogRow,
                              formatVNNumber(info.col11), 
                              formatVNNumber(info.col12), 
                              formatVNNumber(info.col13), 
                              formatVNNumber(info.col14), 
                              formatVNNumber(info.col15), 
                              formatVNNumber(info.col16), 
                              col17Text,                  
                              col18                       
                          ]);
                      } else {
                          uidRowsToSave.push([
                              ...betlogRow,
                              "", "", "", "", "", "", "", ""
                          ]);
                      }
                  }
              } else {
                  let empty12Cols = Array(12).fill("");
                  uidRowsToSave.push([
                      ...empty12Cols,
                      formatVNNumber(info.col11),
                      formatVNNumber(info.col12),
                      formatVNNumber(info.col13),
                      formatVNNumber(info.col14),
                      formatVNNumber(info.col15),
                      formatVNNumber(info.col16),
                      col17Text,
                      col18
                  ]);
              }

              let scrapedData = taskState.scrapedData || [];
              scrapedData.push(...uidRowsToSave);

              taskState.uidIndex = taskState.uidIndex + 1;
              taskState.uidSubStep = 'START_UID_CRCRM';
              taskState.scrapedData = scrapedData;
              taskState.isRunning = true;
              delete taskState.stepStartTime;
              delete taskState.currentUidData;

              await saveTaskState(taskState);
              await sleep(1000);
              // FIX: Đổi thành setTimeout
              setTimeout(() => processTaskState(taskState), 300);
              return;
          }
      }
  }

  // ============================================================================
  // MODULE 13: CUSTOM DATA (PHIÊN BẢN MỚI: LẤY ĐỦ 4 CỘT 1, 2, 3, 4 CỦA TABLE GAME)
  // ============================================================================
  // 1. Lấy cả 4 cột (1, 2, 3, 4) trong bảng #userSumBetTable
  // 2. Cột C, D, E, F dành cho 4 cột của table; ĐẨY các cột khác về phía sau:
  //    - Cột G: Nạp (deposit)
  //    - Cột H: Rút (withdraw)
  //    - Cột I: Doanh Thu tổng (turnover)
  //    - Cột J: Thắng Thua tổng (winloss)
  //    - Cột K: Ridecom (ridecom)
  //    - Cột L: Khuyến Mãi Khác (other_promotion)
  //    - Cột M: DateRange
  // 3. Nối chuỗi nhiều game bằng \n cho cả 4 cột và đẩy lên Google Sheets
  // 4. Lỗi timeout thay thế bằng 0 (CUSTOM_ERROR_TEXT = 0)

  Z.registerModule('Module_LodeLSC', runModule_LodeLSC);
})(ZIPAUTO);
