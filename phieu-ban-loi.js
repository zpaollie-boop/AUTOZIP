/**
 * Module 08 Phiếu Bán Lỗi (Passkey -> CPBackend -> bù prefix FP).
 */
(function (Z) {
  const { brandSelectCode, checkAppStates, finalizeModuleAndContinue, parseDateRange, plusTicketPrefix, saveTaskState, selectMultiselectOption, sendDataToBackEnd, setPaused, showCopyOverlay, sleep, state, stopAndClear, ticketPrefix, waitForElement, waitForUser } = Z;

  async function runModule_PhieuBanLoi(taskState) {
      if (taskState.step === 'NAVIGATE_TO_HISTORY_TAB') {
          var historyLink = Array.from(document.querySelectorAll('span.ml5, span, a')).find(function(el) {
              var t = el.textContent.trim();
              return t === 'Lịch sử mua bán' || t === 'Lich su mua ban';
          });

          if (!historyLink) {
              try {
                  await checkAppStates();
                  var lsgd = Array.from(document.querySelectorAll('span')).find(function(s) {
                      return s.textContent && s.textContent.trim() === 'Lịch sử giao dịch';
                  });
                  if (lsgd) { lsgd.click(); await sleep(1500); }

                  historyLink = Array.from(document.querySelectorAll('span.ml5, span, a')).find(function(el) {
                      var t = el.textContent.trim();
                      return t === 'Lịch sử mua bán' || t === 'Lich su mua ban';
                  });
              } catch(e) { console.error(e); setPaused(true); return; }
          }

          if (historyLink) {
              taskState.step = 'FILL_HISTORY_FORM';
              await saveTaskState(taskState);
              historyLink.click();
              await sleep(3000);
          } else {
              setPaused(true);
              return;
          }
      }

      if (taskState.step === 'FILL_HISTORY_FORM') {
          await checkAppStates();
          const sElInit = document.getElementById('scraper-status');
          if (sElInit) { sElInit.textContent = '[Phiếu Bán Lỗi] Đang đợi DOM form render...'; sElInit.className = 'status-running'; }

          // 1. Chờ form xuất hiện
          await (Z.waitForElement ? Z.waitForElement('#date_option, input[name="key"], .multiselect-dropdown', 15000) : sleep(1000)).catch(()=>{});
          await sleep(500);

          // 2. Chọn Brand nếu cần
          if (Z.adminBrandCode(taskState.brand)) {
              var bVal = Z.adminBrandCode(taskState.brand);
              if (sElInit) { sElInit.textContent = `[Phiếu Bán Lỗi] Chọn brand ${bVal}...`; }
              await selectMultiselectOption(bVal, 12000);
              await sleep(400);
          }

          // 3. Ghi chú: *thất bại
          const noteInput = await (Z.waitForElement ? Z.waitForElement('input[name="key"][placeholder="Nhập ghi chú"], input[name="key"]', 8000) : Promise.resolve(document.querySelector('input[name="key"]'))).catch(() => null);
          if (noteInput) {
              noteInput.value = '*thất bại';
              noteInput.dispatchEvent(new Event('input', { bubbles: true }));
              noteInput.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(noteInput).trigger('change');
              await sleep(300);
          }

          // 4. Trạng thái HOÀN THÀNH
          if (sElInit) { sElInit.textContent = '[Phiếu Bán Lỗi] Chọn trạng thái HOÀN THÀNH...'; }
          await selectMultiselectOption('HOÀN THÀNH', 12000);
          await sleep(400);

          // 5. Chọn chế độ thời gian FROM_TO
          const dateOpt = await (Z.waitForElement ? Z.waitForElement('#date_option', 8000) : Promise.resolve(document.getElementById('date_option'))).catch(() => null);
          if (dateOpt) {
              dateOpt.value = 'FROM_TO';
              dateOpt.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(dateOpt).trigger('change');
              await sleep(800); // Chờ CRM render 2 ô from/to
          }

          // 6. Chờ 2 ô from_by_date và to_by_date xuất hiện trong DOM
          const parsed = parseDateRange(taskState.dateRange);
          if (parsed) {
              const fp = parsed.from.split('/'); 
              const tp = parsed.to.split('/');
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

          // 7. user_type = USER
          const userTypeEl = await (Z.waitForElement ? Z.waitForElement('select[name="user_type"]', 6000) : Promise.resolve(document.querySelector('select[name="user_type"]'))).catch(() => null);
          if (userTypeEl) {
              userTypeEl.value = 'USER';
              userTypeEl.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(userTypeEl).trigger('change');
              await sleep(300);
          }

          // 8. action = DEPOSIT
          const actionEl = await (Z.waitForElement ? Z.waitForElement('select[name="q[action]"]', 6000) : Promise.resolve(document.querySelector('select[name="q[action]"]'))).catch(() => null);
          if (actionEl) {
              actionEl.value = 'DEPOSIT';
              actionEl.dispatchEvent(new Event('change', { bubbles: true }));
              if (typeof jQuery !== 'undefined') jQuery(actionEl).trigger('change');
              await sleep(300);
          }

          await Z.selectAdminBrand(Z.adminBrandCode(taskState.brand));

          var sEl = document.getElementById('scraper-status');
          if (sEl) { 
              sEl.textContent = 'Vui lòng tự bấm Tìm kiếm & xác thực Passkey...'; 
              sEl.className = 'status-paused'; 
          }

          let userAction = await waitForUser({ variant: 'dock', tone: 'blue', title: 'PHIẾU BÁN LỖI — XÁC THỰC PASSKEY',
    heading: '👆 Vui lòng bấm thủ công nút **Tìm kiếm** và xác thực Passkey / Yubikey.',
    lines: ['Đợi bảng kết quả load xong rồi mới bấm Tiếp tục bên dưới nhé!'],
    buttons: [{ label: 'Không có data - Bỏ qua', tone: 'red', value: 'NO_DATA' }, { label: '▶ Có data - Tiếp tục', tone: 'blue', value: 'CONTINUE' }] });

          if (state.isStopped) throw new Error("STOPPED_BY_USER");

          if (userAction === "NO_DATA") {
              console.log("Không có data, breakout module 8.");
              await finalizeModuleAndContinue();
              return;
          }

          if (sEl) { sEl.className = 'status-running'; }

          taskState.step = 'READ_DATA_AND_GO_CPBACKEND';
          await saveTaskState(taskState);
      }

      if (taskState.step === 'READ_DATA_AND_GO_CPBACKEND') {
          var sElR = document.getElementById('scraper-status');
          if (sElR) { sElR.textContent = 'Đang đọc dữ liệu...'; sElR.className = 'status-running'; }

          var tbody = document.querySelector('tbody');
          var rows = tbody ? Array.from(tbody.querySelectorAll('tr')) : [];

          var storage1 = [];
          for (var r of rows) {
              if(r.querySelector('th')) continue;

              var tds = Array.from(r.querySelectorAll('td'));
              if (tds.length > 7) { 
                  var text = tds[7].textContent.trim();
                  var match = text.match(/\d{9,}/);
                  if (match) {
                      storage1.push(match[0]);
                  }
              }
          }

          if (storage1.length === 0) {
              var rawDump = rows.slice(0,10).map(function(r, ri) {
                  var tds = Array.from(r.querySelectorAll('td'));
                  return '[' + ri + '] ' + tds.map(function(td) { return td.textContent.trim().slice(0,30); }).join(' | ');
              }).join('\n') || '(Bảng rỗng)';

              await waitForUser({ variant: 'center', tone: 'red', heading: 'LỖI: Không tìm được mã số nào ở Cột 8 — Dữ liệu gốc đang đọc:',
    textarea: rawDump,
    lines: ['Có thể cột chứa ghi chú không nằm ở vị trí thứ 8 (index 7) như dự tính.', 'Bấm bên dưới để tiếp tục (Bỏ qua copy).'],
    buttons: [{ label: 'Đã hiểu — Tiếp tục', tone: 'blue', value: true }] });
          }

          taskState.storage1 = storage1;
          taskState.step = 'LOGIN_CPBACKEND';
          await saveTaskState(taskState);
          window.location.href = ZIPAUTO_CONFIG.CPBACKEND_TICKETS_URL;
          return;
      }

      if (taskState.step === 'LOGIN_CPBACKEND') {
          var curUrl = window.location.href;
          var isLoginPage = curUrl.includes('/login') || document.querySelector('input[type="password"]') !== null;

          if (isLoginPage) {
              var storedPass = await new Promise(function(res) {
                  chrome.storage.local.get(['CP_BACKEND_PASS'], function(r) { res(r.CP_BACKEND_PASS || null); });
              });
              var password = storedPass;
              if (!password) {
                  password = window.prompt('Nhập mật khẩu CPBackend (sẽ lưu an toàn):');
                  if (password) chrome.storage.local.set({ CP_BACKEND_PASS: password });
                  else { alert('Không có mật khẩu. Dừng.'); await stopAndClear(); return; }
              }
              var pwdEl = document.querySelector('input[type="password"]');
              if (pwdEl) {
                  var ns = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                  if (ns) ns.call(pwdEl, password); else pwdEl.value = password;
                  pwdEl.dispatchEvent(new Event('input', { bubbles: true }));
                  pwdEl.dispatchEvent(new Event('change', { bubbles: true }));
              }
              var sElL = document.getElementById('scraper-status');
              if (sElL) { sElL.textContent = 'Hoàn thành login CPBackend rồi bấm Tiếp tục'; sElL.className = 'status-paused'; }
              taskState.step = 'PROCESS_CPBACKEND';
              await saveTaskState(taskState);
              setPaused(true);
              await checkAppStates();
          } else {
              taskState.step = 'PROCESS_CPBACKEND';
              await saveTaskState(taskState);
          }
      }

      if (taskState.step === 'PROCESS_CPBACKEND') {
          var storage2 = (taskState.storage1 || []).map(function(id) {
              return ticketPrefix(taskState.brand) + id + ',';
          });
        
          var fillValue = storage2.join('');
          taskState.storage2 = storage2;
          taskState.step = 'READ_CPBACKEND_DATA';
          taskState.overlayShown = true; 
          await saveTaskState(taskState);

          await showCopyOverlay(fillValue, storage2.length, false);
      }

      if (taskState.step === 'PROCESS_CPBACKEND_PLUS') {
          var storage2_plus = (taskState.missingIds || []).map(function(id) {
              return plusTicketPrefix(taskState.brand) + id + ',';
          });
        
          var fillValuePlus = storage2_plus.join('');
          taskState.storage2_plus = storage2_plus;
          taskState.step = 'READ_CPBACKEND_DATA';
          taskState.missingIds = []; 
          taskState.overlayShown = true; 
          await saveTaskState(taskState);

          await showCopyOverlay(fillValuePlus, storage2_plus.length, false);
      }

      if (taskState.step === 'READ_CPBACKEND_DATA') {
          var currentStorage2 = taskState.storage2_plus || taskState.storage2 || [];
          var fvResume = currentStorage2.join('');
          if (fvResume && !taskState.overlayShown) {
              await showCopyOverlay(fvResume, currentStorage2.length, true);
          }
        
          taskState.overlayShown = false; 
          await saveTaskState(taskState);

          var sElD = document.getElementById('scraper-status');
          if (sElD) { sElD.textContent = 'Đang đọc kết quả bảng...'; sElD.className = 'status-running'; }

          var storage3 = [];
          try {
              var iRes = await executeInFramesWithRetry('READ_IFRAME_TABLE', {}, 10000);
              storage3 = iRes.data || [];
          } catch(e) {}

          if (storage3.length === 0) {
              var tb2 = document.querySelector('tbody');
              if (tb2) {
                  storage3 = Array.from(tb2.querySelectorAll('tr')).map(function(tr) {
                      var tds2 = Array.from(tr.querySelectorAll('td'));
                      var col1_raw = tds2[0] ? tds2[0].textContent.trim() : '';
                      var col1_processed = col1_raw.includes('_') ? col1_raw.split('_')[1].trim() : col1_raw;
                      return {
                          id: col1_processed,
                          val1: tds2[3] ? tds2[3].textContent.trim() : '',
                          val2: tds2[5] ? tds2[5].textContent.trim() : ''
                      };
                  }).filter(function(row) { return row.id !== ''; });
              }
          }

          var combinedStorage3 = (taskState.partialCPData || []).concat(storage3);

          if (!taskState.storage2_plus) {
              var foundIds = combinedStorage3.map(item => item.id);
              var missingIds = (taskState.storage1 || []).filter(function(originalId) {
                  return !foundIds.includes(originalId);
              });

              if (missingIds.length > 0) {
                  console.log(`Phát hiện thiếu ${missingIds.length} ID. Tiến hành vòng bù data prefix lần 2...`);
                  taskState.partialCPData = combinedStorage3;
                  taskState.missingIds = missingIds;
                  taskState.step = 'PROCESS_CPBACKEND_PLUS';
                  await saveTaskState(taskState);
                  window.location.href = ZIPAUTO_CONFIG.CPBACKEND_TICKETS_URL;
                  return;
              }
          }

          var parsedD = parseDateRange(taskState.dateRange);
          var dd2 = '', mm2 = '', yyyy2 = '';
          if (parsedD) {
              var fp2 = parsedD.from.split('/');
              if (fp2.length === 3) { dd2 = fp2[0]; mm2 = fp2[1]; yyyy2 = fp2[2]; }
          }

          var seenIds = new Set();
          var finalData = [];
          for (var i = 0; i < combinedStorage3.length; i++) {
              var rowObj = combinedStorage3[i];
              if (!rowObj || !rowObj.id) continue;
            
              var v1 = (rowObj.val1 || "").trim();
              var v2 = (rowObj.val2 || "").trim();
              var isNoData = v1.toLowerCase() === "no data" || v2.toLowerCase() === "no data" || (v1 === "" && v2 === "");
              if (isNoData) continue;

              if (!seenIds.has(rowObj.id)) {
                  seenIds.add(rowObj.id);
                  finalData.push([
                      dd2, mm2, yyyy2, 
                      rowObj.id,
                      rowObj.val1, 
                      rowObj.val2
                  ]);
              }
          }

          delete taskState.partialCPData;
          delete taskState.storage2_plus;
          delete taskState.missingIds;

          state.dataBuffer['WH_PhieuBanLoi'] = finalData;
          await sendDataToBackEnd(state.dataBuffer);
          console.log(`✅ Hoàn tất cào Phiếu Bán Lỗi! Đã xóa bỏ các ID không tìm thấy và đẩy ${finalData.length} dòng hợp lệ lên Sheet.`);

          await finalizeModuleAndContinue();
      }
  }

  async function executeInFramesWithRetry(action, payload, timeout) {
      const searchInDoc = (doc) => {
          try {
              const table = doc.querySelector('table');
              if (!table) return null;
              const tbody = table.querySelector('tbody') || table;
              const rows = Array.from(tbody.querySelectorAll('tr')).map(function(tr) {
                  var tds2 = Array.from(tr.querySelectorAll('td'));
                  var col1_raw = tds2[0] ? tds2[0].textContent.trim() : '';
                  var col1_processed = col1_raw.includes('_') ? col1_raw.split('_')[1].trim() : col1_raw;
                  return {
                      id: col1_processed,
                      val1: tds2[3] ? tds2[3].textContent.trim() : '',
                      val2: tds2[5] ? tds2[5].textContent.trim() : ''
                  };
              }).filter(function(row) { return row.id !== ''; });
              return rows.length > 0 ? rows : null;
          } catch(e) { return null; }
      };

      let res = searchInDoc(document);
      if (res) return { success: true, data: res };

      const iframes = document.querySelectorAll('iframe');
      for (const iframe of iframes) {
          try {
              const doc = iframe.contentDocument || iframe.contentWindow.document;
              if (doc) {
                  let res = searchInDoc(doc);
                  if (res) return { success: true, data: res };
              }
          } catch(e) {}
      }
      return { success: false, data: [] };
  }

  Z.registerModule('Module_PhieuBanLoi', runModule_PhieuBanLoi);
})(ZIPAUTO);
