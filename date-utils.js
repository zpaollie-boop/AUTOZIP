/** ZIPAUTO - tiện ích ngày tháng dùng chung. Định dạng chuẩn: "dd/mm/yyyy - dd/mm/yyyy". */
(function (root) {
  const pad = (n) => String(n).padStart(2, '0');

  function parseDateRange(str) {
    if (!str || typeof str !== 'string') return null;
    const s = str.trim();
    let m = s.match(/^(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})$/);
    if (m) return { from: m[1], to: m[2], isSingle: false };
    m = s.match(/^(\d{2}\/\d{2}\/\d{4})$/);
    if (m) return { from: m[1], to: m[1], isSingle: true };
    return null;
  }

  function ensureStrictDateRange(str) {
    if (!str || typeof str !== 'string') return '';
    const s = str.trim();
    const dmy = (d, m, y) => `${pad(d)}/${pad(m)}/${y}`;
    let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*[-~]\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (m) return `${dmy(m[1], m[2], m[3])} - ${dmy(m[4], m[5], m[6])}`;
    m = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s*[-~]\s*(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (m) return `${dmy(m[3], m[2], m[1])} - ${dmy(m[6], m[5], m[4])}`;
    m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (m) { const d = dmy(m[1], m[2], m[3]); return `${d} - ${d}`; }
    m = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (m) { const d = dmy(m[3], m[2], m[1]); return `${d} - ${d}`; }
    return s;
  }

  /** "dd/mm/yyyy" hoặc "yyyy-mm-dd" -> =DATE(y, m, d). Giữ nguyên nếu không khớp. */
  function toDateFormula(val) {
    if (!val || typeof val !== 'string') return val;
    const s = val.trim();
    if (s.startsWith('=')) return s;
    let m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) return `=DATE(${+m[3]}, ${+m[2]}, ${+m[1]})`;
    m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) return `=DATE(${+m[1]}, ${+m[2]}, ${+m[3]})`;
    return val;
  }

  /** "dd/mm/yyyy" + n ngày -> "yyyy-mm-dd 00:00" (ô FROM_TO của CRM). */
  function dmyToDateTime(dmy, addDays = 0) {
    const [d, m, y] = dmy.split('/').map(Number);
    const dt = new Date(y, m - 1, d + addDays);
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} 00:00`;
  }

  function toIsoDate(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  const api = { parseDateRange, ensureStrictDateRange, toDateFormula, dmyToDateTime, toIsoDate };
  root.ZIPAUTO_DATES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
