/**
 * Module 13 Custom Data (theo UID từ Google Sheet).
 */
(function (Z) {
  const { YUBI_LINE, checkAppStates, finalizeModuleAndContinue, saveTaskState, sendDataToBackEnd, sleep, waitForElement, waitForUser } = Z;


  // Cấu trúc map cột mới (14 cột từ A đến N)
  const CUSTOM_FIELD_COLS = {
      register_date: ['B', 'N'], // Ngày đăng ký (B) + Ngày đăng nhập gần nhất (N)
      game_id: ['C', 'D'],       // Cột 1 và 2 của table
      game_big_win: ['E', 'F'],  // Cột 3 và 4 của table
      game_table_1: ['C'],
      game_table_2: ['D'],
      game_table_3: ['E'],
      game_table_4: ['F'],
      deposit: ['G'],            // Đẩy từ E -> G
      withdraw: ['H'],           // Đẩy từ F -> H
      turnover: ['I'],           // Đẩy từ G -> I
      winloss: ['J'],            // Đẩy từ H -> J
      ridecom: ['K'],            // Đẩy từ I -> K
      other_promotion: ['L']     // Đẩy từ J -> L
  };

  // Mỗi bước lấy những cột nào trong cấu trúc mới
  const CUSTOM_STEP_COLS = {
      SEARCH_USER: [],
      INFO: ['B', 'N'],                        // Ngày đăng ký (B) + Ngày đăng nhập (N)
      SUM_BET: ['C', 'D', 'E', 'F', 'I', 'J'], // 4 cột table game + Doanh thu (I) + Thắng thua (J)
      TRAN_ES: ['G', 'H', 'K', 'L'],           // Nạp (G), Rút (H), Ridecom (K), KM (L)
      BALANCE: ['G', 'H', 'K', 'L']
  };

  const CUSTOM_COL_INDEX = { 
      A: 0,  // UID
      B: 1,  // Ngày đăng ký
      C: 2,  // Table Col 1
      D: 3,  // Table Col 2
      E: 4,  // Table Col 3
      F: 5,  // Table Col 4
      G: 6,  // Nạp
      H: 7,  // Rút
      I: 8,  // Doanh Thu (Tổng cược)
      J: 9,  // Thắng Thua
      K: 10, // Ridecom
      L: 11, // Khuyến mãi khác
      M: 12, // Khoảng ngày (DateRange)
      N: 13  // Ngày đăng nhập gần nhất (title)
  };

  // Hằng số gán lỗi = 0
  const CUSTOM_ERROR_TEXT = 0;

  const CUSTOM_UNIT_MULTIPLIER = 1000;
  const CUSTOM_NUMERIC_COLS = ['G', 'H', 'I', 'J', 'K', 'L'];

  const CUSTOM_RANGE_LABELS = {
      TODAY: 'Hôm nay',
      YESTERDAY: 'Hôm qua',
      '1_MONTH': '30 ngày',
      THIS_MONTH: 'Tháng này',
      LAST_MONTH: 'Tháng trước',
      FROM_TO: 'Khoảng ngày',
      ALL: 'Tất cả'
  };

  const CUSTOM_SEL = {
      searchInput: '#fr-searchuser > div > div:nth-child(1) > div:nth-child(1) > div.w-100 > input',
      searchSubmit: '#fr-searchuser > div > div:nth-child(3) > div:nth-child(1) > button',
      detailLink: 'a.text-refer[title="Xem chi tiết"], a.text-refer[href*="/admin/user/view_es/"]',
      info: '#info > div > div.flex.mt-4 > div > div.panel-v2-body > div > div:nth-child(1) > div.user-item-content > div',
      loginTime: 'div.user-item-data.whitespace-nowrap[title]',
      sumFlag: '#userSumBetTable > tbody > tr:nth-child(1) > td:nth-child(4)',
      sumG: '#userSumBetTable > tfoot > tr > th:nth-child(3)',
      sumH: '#userSumBetTable > tfoot > tr > th:nth-child(4) > span, #userSumBetTable > tfoot > tr > th:nth-child(4)'
  };

  function customWantedCols(cfg) {
      return new Set((cfg.selectedFields || []).flatMap(f => CUSTOM_FIELD_COLS[f] || []));
  }

  function customBuildSteps(cfg, dateOption) {
      const wanted = customWantedCols(cfg);
      const need = (cols) => cols.some(c => wanted.has(c));
      const steps = [];
      const needInfo = need(CUSTOM_STEP_COLS.INFO);
      const needSumBet = need(CUSTOM_STEP_COLS.SUM_BET);
      const needBalance = need(CUSTOM_STEP_COLS.TRAN_ES) && dateOption === 'ALL';
      if (needInfo || needSumBet || needBalance) steps.push('SEARCH_USER');
      if (needInfo) steps.push('INFO');
      if (needSumBet) steps.push('SUM_BET');
      if (need(CUSTOM_STEP_COLS.TRAN_ES)) steps.push(dateOption === 'ALL' ? 'BALANCE' : 'TRAN_ES');
      return steps;
  }

  function appendTabParam(baseUrl, tabName) {
      const sep = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${sep}tab_active=${tabName}`;
  }

  function customBuildUrl(brand, uid, step, userDetailUrl) {
      const domain = (ZIPAUTO_CONFIG.BRANDS[brand] || {}).adminHost;
      if (!domain) return null;
      if (step === 'SEARCH_USER') return `${domain}/admin/user/index.html`;
      const user = userDetailUrl || `${domain}/admin/user/view_es/i.html?icl=${encodeURIComponent(uid)}`;
      if (step === 'INFO') return user;
      if (step === 'SUM_BET') return appendTabParam(user, 'sum_bet');
      if (step === 'BALANCE') return appendTabParam(user, 'balance');
      if (step === 'TRAN_ES') return `${domain}/admin/tran_es/index.html`;
      return null;
  }

  function customFirstUrl(brand, cfg) {
      for (const uid of (cfg.uidList || [])) {
          for (const d of (cfg.selectedDateRanges || [])) {
              const steps = customBuildSteps(cfg, d);
              if (steps.length) return customBuildUrl(brand, uid, steps[0]);
          }
      }
      return null;
  }

  function customIsOnStepPage(step, uid, userDetailUrl) {
      const path = window.location.pathname;
      const q = new URLSearchParams(window.location.search);
      if (step === 'SEARCH_USER') return path.includes('/admin/user/index.html');
      if (step === 'TRAN_ES') return path.includes('/admin/tran_es/');
      if (!path.includes('/admin/user/view_es/')) return false;

      if (userDetailUrl) {
          try {
              const expectedRef = new URL(userDetailUrl, window.location.origin).searchParams.get('ref');
              if (expectedRef && q.get('ref') !== expectedRef) return false;
          } catch (_) {}
      } else if (q.get('icl') !== String(uid)) {
          return false;
      }

      const tab = q.get('tab_active');
      if (step === 'INFO') return !tab;
      if (step === 'SUM_BET') return tab === 'sum_bet';
      if (step === 'BALANCE') return tab === 'balance';
      return false;
  }

  function customFmtDt(d) {
      const p = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 00:00`;
  }

  function customRangeFor(step, dateOption, cfg) {
      const isTran = step === 'TRAN_ES';
      if (dateOption === '1_MONTH') return { value: isTran ? '30_DAYS' : '1_MONTH' };
      if (dateOption === 'FROM_TO') {
          return { value: 'FROM_TO', from: cfg.customFromDate, to: cfg.customToDate };
      }
      if (dateOption === 'LAST_MONTH' && !isTran) {
          const now = new Date();
          return {
              value: 'FROM_TO',
              from: customFmtDt(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
              to: customFmtDt(new Date(now.getFullYear(), now.getMonth(), 1))
          };
      }
      return { value: dateOption };
  }

  function customSetInput(el, value) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      if (setter) setter.call(el, value); else el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function customSetSelect(el, value) {
      el.value = value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      if (typeof jQuery !== 'undefined') jQuery(el).trigger('change');
  }

  function customFillDates(from, to) {
      const f = document.querySelector('#from_by_date');
      const t = document.querySelector('#to_by_date');
      if (f && from) customSetInput(f, from);
      if (t && to) customSetInput(t, to);
  }

  function customNum(str) {
      if (str === undefined || str === null) return 0;
      const clean = String(str).replace(/,/g, '').replace(/\s*H\s*$/i, '').replace(/[^\d.\-]/g, '');
      const v = parseFloat(clean);
      return isNaN(v) ? 0 : v * CUSTOM_UNIT_MULTIPLIER;
  }

  async function customTryWait(selector, ms) {
      try {
          return await waitForElement(selector, ms);
      } catch (e) {
          if (e.message === 'STOPPED_BY_USER') throw e;
          return null;
      }
  }

  async function customWaitText(selector, ms, rejectRe) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
          await checkAppStates();
          const el = document.querySelector(selector);
          const t = el ? el.innerText.trim() : '';
          if (t && !(rejectRe && rejectRe.test(t))) return t;
          await sleep(400);
      }
      return null;
  }

  const CUSTOM_SUM_TZ = '-11';
  const CUSTOM_PRE_TZ_DELAY = 1000; // độ trễ cứng (ms) trước khi chọn múi giờ, cho trang gắn xong handler
  const CUSTOM_TZ_SEL = 'select[name="tz_datetime_result_congtrugio"]';

  function customPlaceSumFlag() {
      const tbody = document.querySelector('#userSumBetTable > tbody');
      if (tbody) tbody.innerHTML = '<tr class="ais-fetching-flag" style="display:none;"><td>loading...</td></tr>';
  }

  function customSumSignature() {
      const t = document.querySelector('#userSumBetTable');
      if (!t) return '';
      const body = t.querySelector('tbody');
      const foot = t.querySelector('tfoot');
      return (body ? body.innerText : '') + '||' + (foot ? foot.innerText : '');
  }

  // Bảng DataTables trả rỗng: <td class="dataTables_empty">No matching records found</td>
  const CUSTOM_EMPTY_SEL = '#userSumBetTable > tbody > tr > td.dataTables_empty';
  const customIsSumBetEmpty = () => !!document.querySelector(CUSTOM_EMPTY_SEL);

  // Chờ flag bị thay (request vừa gửi đã về). Hết giờ thì bỏ qua.
  async function customWaitFlagGone(ms) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
          await checkAppStates();
          if (!document.querySelector('.ais-fetching-flag')) return true;
          await sleep(250);
      }
      return false;
  }

  // Bảng hợp lệ = hết flag + có dòng + đúng múi giờ + nội dung ổn định liên tục >= 1200ms.
  async function customWaitSumBetSettled(ms) {
      const end = Date.now() + ms;
      let last = null, since = 0, tzFixes = 0;
      while (Date.now() < end) {
          await checkAppStates();
          const tz = document.querySelector(CUSTOM_TZ_SEL);
          if (tz && tz.value !== CUSTOM_SUM_TZ && tzFixes < 2) {
              tzFixes++;
              customPlaceSumFlag();
              customSetSelect(tz, CUSTOM_SUM_TZ);
              last = null;
              await sleep(500);
              continue;
          }
          const flagged = !!document.querySelector('.ais-fetching-flag');
          const first = document.querySelector('#userSumBetTable > tbody > tr:not(.ais-fetching-flag)');
          const hasRows = !!first && (first.querySelectorAll('td').length >= 4
              || !!first.querySelector('td.dataTables_empty')
              || /no data|no matching records|không có dữ liệu|no records|không tìm thấy/i.test(first.innerText));
          if (!flagged && hasRows && (!tz || tz.value === CUSTOM_SUM_TZ)) {
              const sig = customSumSignature();
              if (sig === last) { if (Date.now() - since >= 1200) return true; }
              else { last = sig; since = Date.now(); }
          } else {
              last = null;
          }
          await sleep(300);
      }
      return false;
  }

  // Spinner/overlay đang hiện?
  function customIsLoadingVisible() {
      return Array.from(document.querySelectorAll('.loading, .blockUI, .blockOverlay, .spinner, .loading-mask, [class*="loading"]'))
          .some((el) => el.offsetParent !== null && !el.closest('.ais-fetching-flag'));
  }

  // Cổng 0: trang SUM_BET đã tải xong lần đầu (select có option, hết spinner, bảng ổn định >= 1500ms).
  // Hết giờ vẫn cho đi tiếp; bước xác nhận phía sau sẽ bắt lỗi nếu trang thực sự chưa sẵn sàng.
  async function customWaitSumBetReady(ms) {
      const end = Date.now() + ms;
      let last = null, since = 0;
      while (Date.now() < end) {
          await checkAppStates();
          const dateSel = document.querySelector('#dateSumBet');
          const tz = document.querySelector(CUSTOM_TZ_SEL);
          const selectsReady = !!dateSel && dateSel.options.length > 1 && !!tz && tz.options.length > 1;
          if (selectsReady && document.readyState === 'complete' && !customIsLoadingVisible()) {
              const sig = customSumSignature();
              if (sig === last) { if (Date.now() - since >= 1500) return true; }
              else { last = sig; since = Date.now(); }
          } else {
              last = null;
          }
          await sleep(250);
      }
      return false;
  }

  // Đổi giá trị rồi xác nhận trang đã nhận: gắn flag -> apply() -> flag bị vẽ đè = handler đã chạy.
  // Flag còn nguyên = sự kiện bị mất (handler chưa gắn) -> bắn lại.
  async function customApplyAndConfirm(apply, waitMs, attempts) {
      for (let i = 0; i < attempts; i++) {
          await checkAppStates();
          customPlaceSumFlag();
          apply();
          if (await customWaitFlagGone(waitMs)) return true;
          await sleep(600);
      }
      return false;
  }

  async function customNavigate(url) {
      window.location.href = url;
      await sleep(15000);
  }

  async function customReload() {
      window.location.reload();
      await sleep(15000);
  }

  function customWaitUserNext(title) {
      return waitForUser({ variant: 'dock', tone: 'red', title, lines: [YUBI_LINE] });
  }

  function customInitState(cfg) {
      const jobs = [];
      for (const uid of (cfg.uidList || [])) {
          for (const dateOption of (cfg.selectedDateRanges || [])) {
              jobs.push({ uid, dateOption });
          }
      }
      return { jobs, jobIndex: 0, steps: null, stepIndex: 0, row: null, retry: 0, userUrlMap: {} };
  }

  function customEnterJob(c, cfg) {
      const job = c.jobs[c.jobIndex];
      c.steps = customBuildSteps(cfg, job.dateOption);
      c.stepIndex = 0;
      c.retry = 0;
      c.row = Array(14).fill(''); // 14 cột từ A đến N
      c.row[CUSTOM_COL_INDEX.A] = job.uid;
      c.row[CUSTOM_COL_INDEX.M] = job.dateOption === 'FROM_TO'
          ? `${cfg.customFromDate || ''} ~ ${cfg.customToDate || ''}`.trim()
          : (CUSTOM_RANGE_LABELS[job.dateOption] || job.dateOption);
  }

  async function runModule_Custom_Data(_staleTaskState) {
      const setStatus = (text, cls) => {
          const e = document.getElementById('scraper-status');
          if (e) { e.textContent = text; e.className = cls || 'status-running'; }
      };
      const save = (s) => saveTaskState(s);

      const stored = await chrome.storage.local.get(['SCRAPER_STATE']);
      const ts = stored.SCRAPER_STATE;
      if (!ts || !ts.isRunning || ts.isStopped || ts.module !== 'Module_Custom_Data') return;

      const cfg = ts.customConfig || {};
      const wanted = customWantedCols(cfg);
      if (!ts.custom) ts.custom = customInitState(cfg);
      const c = ts.custom;

      const put = (col, val) => {
          if (!wanted.has(col)) return;
          c.row[CUSTOM_COL_INDEX[col]] = CUSTOM_NUMERIC_COLS.includes(col) ? customNum(val) : val;
      };

      const retryOrFail = async (step) => {
          c.retry = (c.retry || 0) + 1;
          if (c.retry <= 3) {
              setStatus(`[Custom] ${step}: chưa có data -> reload retry ${c.retry}/3...`);
              await save(ts);
              await sleep(500);
              await customReload();
              return 'RELOAD';
          }
          for (const col of CUSTOM_STEP_COLS[step]) {
              if (wanted.has(col)) c.row[CUSTOM_COL_INDEX[col]] = CUSTOM_ERROR_TEXT; // = 0
          }
          c.stepIndex++;
          c.retry = 0;
          await save(ts);
          return 'FAILED';
      };

      const stepDone = async () => {
          c.stepIndex++;
          c.retry = 0;
          await save(ts);
      };

      while (true) {
          await checkAppStates();

          if (c.jobIndex >= c.jobs.length) {
              setStatus('[Custom] Hoàn tất toàn bộ UID. Chuyển module tiếp theo...');
              await sleep(800);
              await finalizeModuleAndContinue();
              return;
          }

          const job = c.jobs[c.jobIndex];
          if (!c.steps) {
              customEnterJob(c, cfg);
              await save(ts);
          }

          // Đẩy dòng 13 cột lên WH_Custom
          if (c.stepIndex >= c.steps.length) {
              setStatus(`[Custom ${c.jobIndex + 1}/${c.jobs.length}] Đẩy dòng UID ${job.uid} lên WH_Custom...`);
              await sendDataToBackEnd({ WH_Custom: [c.row] });
              c.jobIndex++;
              c.steps = null;
              c.row = null;
              await save(ts);
              continue;
          }

          const step = c.steps[c.stepIndex];
          setStatus(`[Custom ${c.jobIndex + 1}/${c.jobs.length}] UID ${job.uid} • ${job.dateOption} • ${step}`);

          if (!c.userUrlMap) c.userUrlMap = {};
          const userDetailUrl = c.userUrlMap[job.uid] || null;

          // Nếu bước SEARCH_USER đã có sẵn link chi tiết của UID này -> bỏ qua, sang bước tiếp theo
          if (step === 'SEARCH_USER' && userDetailUrl) {
              await stepDone();
              continue;
          }

          if (!customIsOnStepPage(step, job.uid, userDetailUrl)) {
              const url = customBuildUrl(ts.brand, job.uid, step, userDetailUrl);
              if (!url) {
                  alert(`Custom Data: không dựng được URL cho brand ${ts.brand}`);
                  return;
              }
              await save(ts);
              await customNavigate(url);
              return;
          }

          // ---- Bước 0 SEARCH_USER: Mở /admin/user/index.html -> điền UID -> submit -> lấy href chi tiết ----
          if (step === 'SEARCH_USER') {
              const inputEl = await customTryWait(CUSTOM_SEL.searchInput, 10000);
              const submitBtn = await customTryWait(CUSTOM_SEL.searchSubmit, 10000);
              if (!inputEl || !submitBtn) {
                  if (await retryOrFail(step) === 'RELOAD') return;
                  continue;
              }

              customSetInput(inputEl, String(job.uid));
              await sleep(300);
              submitBtn.click();

              // Chờ link kết quả a.text-refer xuất hiện
              let foundHref = null;
              const endWait = Date.now() + 10000;
              while (Date.now() < endWait) {
                  await checkAppStates();
                  const links = Array.from(document.querySelectorAll(CUSTOM_SEL.detailLink));
                  const matched = links.find((a) => a.textContent.trim() === String(job.uid))
                      || links.find((a) => a.textContent.includes(String(job.uid)))
                      || links[0];
                  if (matched && matched.getAttribute('href')) {
                      foundHref = new URL(matched.getAttribute('href'), window.location.origin).href;
                      break;
                  }
                  await sleep(350);
              }

              if (!foundHref) {
                  if (await retryOrFail(step) === 'RELOAD') return;
                  continue;
              }

              c.userUrlMap[job.uid] = foundHref;
              await stepDone();
              continue;
          }

          // ---- Bước 1 INFO: B (Ngày đăng ký) + N (Ngày đăng nhập từ title) ----
          if (step === 'INFO') {
              const text = await customWaitText(CUSTOM_SEL.info, 10000);
              if (!text) {
                  if (await retryOrFail(step) === 'RELOAD') return;
                  continue;
              }
              put('B', text);

              // Đọc ngày đăng nhập từ thuộc tính title của div.user-item-data.whitespace-nowrap
              const loginDivs = Array.from(document.querySelectorAll(CUSTOM_SEL.loginTime));
              const dtRegex = /\d{1,2}:\d{2}(?::\d{2})?\s+\d{1,2}\/\d{1,2}\/\d{4}/;
              const loginEl = loginDivs.find((d) => dtRegex.test((d.getAttribute('title') || '').trim()))
                  || loginDivs.find((d) => (d.getAttribute('title') || '').trim() !== '');
              const loginTitle = loginEl ? loginEl.getAttribute('title').trim() : '';
              put('N', loginTitle);

              await stepDone();
              continue;
          }

          // ====================================================================
          // ★ [CẬP NHẬT MỚI]: BƯỚC SUM_BET - LẤY CẢ 4 CỘT (1, 2, 3, 4) CỦA TABLE
          // ====================================================================
          if (step === 'SUM_BET') {
              const selDate = await customTryWait('#dateSumBet', 10000);
              if (!selDate) {
                  if (await retryOrFail(step) === 'RELOAD') return;
                  continue;
              }

              // 2) Ngày: đổi một lần (không xác nhận lặp)
              const rg = customRangeFor('SUM_BET', job.dateOption, cfg);
              customSetSelect(selDate, rg.value);
              if (rg.value === 'FROM_TO') customFillDates(rg.from, rg.to);

              // 0b) Chỉ chờ 1s trước khi chọn múi giờ
              setStatus(`[Custom] SUM_BET: chờ ${CUSTOM_PRE_TZ_DELAY / 1000}s trước khi chọn múi giờ...`);
              await sleep(CUSTOM_PRE_TZ_DELAY);
              await checkAppStates();

              // 1) Múi giờ: đổi + xác nhận trang đã nhận
              const tz = document.querySelector(CUSTOM_TZ_SEL);
              if (tz && tz.value !== CUSTOM_SUM_TZ) {
                  await customApplyAndConfirm(() => customSetSelect(tz, CUSTOM_SUM_TZ), 2000, 3);
                  await customWaitSumBetReady(1000); // chờ bảng yên trở lại sau khi đổi múi giờ
              }

              // 3) Chờ bảng ổn định, đúng múi giờ (timeout chỉ là mức trần, ổn định xong là thoát ngay)
              const ready = await customWaitSumBetSettled(3000);
              if (!ready) {
                  if (await retryOrFail(step) === 'RELOAD') return;
                  continue;
              }

              // Bảng rỗng (dataTables_empty): điền 0 cho các ô, không retry
              if (customIsSumBetEmpty()) {
                  ['C', 'D', 'E', 'F', 'I', 'J'].forEach((col) => put(col, 0));
                  await stepDone();
                  continue;
              }

              // 1. LẤY CẢ 4 CỘT 1, 2, 3, 4 TRONG TABLE #userSumBetTable
              const col1List = [];
              const col2List = [];
              const col3List = [];
              const col4List = [];

              document.querySelectorAll('#userSumBetTable > tbody > tr:not(.ais-fetching-flag)').forEach((tr) => {
                  const tds = tr.querySelectorAll('td');
                  if (tds.length < 4) return;
                
                  const c1 = tds[0] ? tds[0].innerText.trim() : '';
                  const c2 = tds[1] ? tds[1].innerText.trim() : '';
                  const c3 = tds[2] ? tds[2].innerText.trim() : '';
                  const c4 = tds[3] ? tds[3].innerText.trim() : '';

                  if (/no data|không có dữ liệu|no records|không tìm thấy/i.test(c1 + c2 + c3 + c4)) return;
                  if (!c1 && !c2 && !c3 && !c4) return;

                  col1List.push(c1);
                  col2List.push(c2);
                  col3List.push(c3);
                  col4List.push(c4);
              });

              // 2. GHI VÀO 4 CỘT C, D, E, F VÀ TIẾP TỤC BƯỚC 7 NỐI CHUỖI BẰNG \n
              put('C', col1List.join('\n')); // Cột 1 table
              put('D', col2List.join('\n')); // Cột 2 table
              put('E', col3List.join('\n')); // Cột 3 table
              put('F', col4List.join('\n')); // Cột 4 table

              // Đẩy Doanh thu tổng -> Cột I, Thắng thua tổng -> Cột J
              const gEl = document.querySelector(CUSTOM_SEL.sumG);
              const hEl = document.querySelector(CUSTOM_SEL.sumH);
              put('I', gEl ? gEl.innerText.trim() : '0');
              put('J', hEl ? hEl.innerText.trim() : '0');

              await stepDone();
              continue;
          }

          // ---- Bước TRAN_ES: Nạp (G), Rút (H), Ridecom (K), Khuyến mãi (L) ----
          if (step === 'TRAN_ES') {
              const uidInput = await customTryWait('input[name="q[user_term]"], #formSearch input[type="text"]', 10000);
              const dateSel = document.getElementById('date_option');
              const btnView = document.getElementById('view-trans-sum');
              if (!uidInput || !dateSel || !btnView) {
                  if (await retryOrFail(step) === 'RELOAD') return;
                  continue;
              }

              customSetInput(uidInput, String(job.uid));
              const rg = customRangeFor('TRAN_ES', job.dateOption, cfg);
              customSetSelect(dateSel, rg.value);
              if (rg.value === 'FROM_TO') {
                  await sleep(300);
                  customFillDates(rg.from, rg.to);
              }
              await Z.selectAdminBrand(Z.adminBrandCode(ts.brand));
              await sleep(600);
              btnView.click();

              await customWaitUserNext(`CUSTOM DATA — UID ${job.uid} • ${job.dateOption}`);
              await checkAppStates();

              const read = (sel) => {
                  const el = document.querySelector(sel);
                  return el ? el.innerText.trim() : '0';
              };
              put('G', read('#deposit_amount_valid'));   // Nạp (G)
              put('H', read('#withdraw_amount_valid'));  // Rút (H)
              put('K', read('#commission_amount'));      // Ridecom (K)
              put('L', read('#promotion_amount'));       // Khuyến Mãi (L)
              await stepDone();
              continue;
          }

          // ---- Bước BALANCE: Nạp (G), Rút (H), Ridecom (K), Khuyến mãi (L) ----
          if (step === 'BALANCE') {
              const dep = await customWaitText('#total_deposit', 15000, /^0\s*H?$/i);
              if (dep === null) {
                  const rendered = document.querySelector('#total_deposit');
                  if (!(rendered && c.retry >= 3)) {
                      if (await retryOrFail(step) === 'RELOAD') return;
                      continue;
                  }
              }
              const read = (sel) => {
                  const el = document.querySelector(sel);
                  return el ? el.innerText.trim() : '0';
              };
              put('G', read('#total_deposit'));             // Nạp (G)
              put('H', read('#total_withdraw'));            // Rút (H)
              put('K', read('#commission_amount_user'));    // Ridecom (K)
              put('L', read('#total_promotion'));           // Khuyến Mãi (L)
              await stepDone();
              continue;
          }

          c.stepIndex++;
          await save(ts);
      }
  }

  // ==========================================
  // ─── PHẦN 4: PROCESS ENGINE ───
  // ==========================================

  Z.registerModule('Module_Custom_Data', runModule_Custom_Data, { firstUrl: customFirstUrl });
})(ZIPAUTO);