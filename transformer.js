/**
 * ZIPAUTO CRM Scraper Pro v3 - Data Transformer & Dynamic Rule Engine
 */
(function (root) {
  const ZIPAUTO_DATES = root.ZIPAUTO_DATES || (typeof require === 'function' ? require('./date-utils.js') : null);

  const Transformer = {
    tryParseNumber(val) {
      if (typeof val === 'number') return val;
      if (typeof val !== 'string') return val;
      let s = val.trim();
      if (s === '') return s;
      if (s.includes('/') || (s.includes('-') && s.split('-').length > 2)) return val;
      if (s.startsWith('=')) return s;
      if (/^0\d+/.test(s) && !/^0\./.test(s)) return val;

      let isPercent = false;
      if (s.endsWith('%')) { isPercent = true; s = s.slice(0, -1).trim(); }
      s = s.replace(/\s+/g, '');

      if (/^[+-]?[\d,.]+$/.test(s)) {
        let clean = s;
        if (s.includes(',') && s.includes('.')) {
          clean = s.indexOf(',') < s.indexOf('.') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(/,/g, '.');
        } else if (s.includes(',')) {
          clean = (s.split(',').length > 2 || s.split(',')[1].length === 3) ? s.replace(/,/g, '') : s.replace(/,/g, '.');
        } else if (s.includes('.')) {
          clean = (s.split('.').length > 2 || s.split('.')[1].length === 3) ? s.replace(/\./g, '') : s;
        }
        const num = Number(clean);
        if (!isNaN(num)) return isPercent ? num / 100 : num;
      }
      return val;
    },

    parseToDateFormula(str) {
      return ZIPAUTO_DATES ? ZIPAUTO_DATES.toDateFormula(str) : str;
    },

    parseToDateTimeFormula(str) {
      if (!str || typeof str !== 'string') return str;
      const s = str.trim();
      if (s.startsWith('=')) return s;
      const T = '(?:\\s+(\\d{1,2}):(\\d{1,2})(?::(\\d{1,2}))?)?';
      const build = (y, mo, d, h, mi, sec) =>
        `=DATE(${parseInt(y)}, ${parseInt(mo)}, ${parseInt(d)}) + TIME(${parseInt(h || 0)}, ${parseInt(mi || 0)}, ${parseInt(sec || 0)})`;
      let m = s.match(new RegExp('^(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})' + T));
      if (m) return build(m[1], m[2], m[3], m[4], m[5], m[6]);
      m = s.match(new RegExp('^(\\d{1,2})[-/](\\d{1,2})[-/](\\d{4})' + T));
      if (m) return build(m[3], m[2], m[1], m[4], m[5], m[6]);
      return str;
    },

    filterNoDataRows(rows) {
      if (!Array.isArray(rows)) return [];
      return rows.filter((r) => {
        if (!Array.isArray(r) || r.length === 0) return false;
        return r.some((cell) => {
          if (cell === null || cell === undefined) return false;
          const lc = String(cell).trim().toLowerCase();
          return lc !== '' && lc !== '-' && !lc.includes('no data') && !lc.includes('nodata') &&
            !lc.includes('không có dữ liệu') && !lc.includes('chưa có dữ liệu') && !lc.includes('no records');
        });
      });
    },

    filterPhieuBanLoiRows(rows) {
      if (!Array.isArray(rows)) return [];
      return rows.filter((r) => {
        const idVal = r[3];
        return idVal !== undefined && idVal !== null && String(idVal).trim() !== '' && String(idVal).trim().toLowerCase() !== 'no data';
      });
    },

    lastOtherIndex(rows, idx) {
      for (let i = rows.length - 1; i >= 0; i--) {
        const v = rows[i] && rows[i][idx];
        if (typeof v === 'string' && v.trim().toLowerCase() === 'other') return i;
      }
      return -1;
    },

    applyCustomRule(rows, rule, ctx) {
      if (!Array.isArray(rows) || !rows.length || !rule) return rows;
      let out = rows.map((r) => (Array.isArray(r) ? [...r] : [r]));

      if (rule.skipFirstRows > 0) out = out.slice(rule.skipFirstRows);
      if (rule.skipLastRows > 0) out = out.slice(0, Math.max(0, out.length - rule.skipLastRows));
      if (rule.filterNoData !== false) out = this.filterNoDataRows(out);

      if (Array.isArray(rule.filterRules) && rule.filterRules.length) {
        out = out.filter((row) => rule.filterRules.every((fr) => {
          const val = row[fr.col] == null ? '' : String(row[fr.col]).trim();
          const target = fr.value == null ? '' : String(fr.value).trim();
          switch (fr.op) {
            case 'not_empty': return val !== '';
            case 'contains': return val.toLowerCase().includes(target.toLowerCase());
            case 'not_contains': return !val.toLowerCase().includes(target.toLowerCase());
            case 'equals': return val.toLowerCase() === target.toLowerCase();
            case 'not_equals': return val.toLowerCase() !== target.toLowerCase();
            default: return true;
          }
        }));
      }

      if (rule.prependDate && ctx && ctx.dateFrom) {
        const dateFormula = this.parseToDateFormula(ctx.dateFrom);
        out = out.map((row) => [dateFormula, ...row]);
      }

      if (Array.isArray(rule.selectCols) && rule.selectCols.length) {
        out = out.map((row) => rule.selectCols.map((idx) => (idx >= 0 && idx < row.length ? row[idx] : '')));
      }

      const dateCols = new Set(Array.isArray(rule.dateCols) ? rule.dateCols : []);
      const dtCols = new Set(Array.isArray(rule.dateTimeCols) ? rule.dateTimeCols : []);
      const keepText = new Set(Array.isArray(rule.keepTextCols) ? rule.keepTextCols : []);
      const replaceRules = Array.isArray(rule.replaceRules) ? rule.replaceRules : [];
      const parseNumbers = rule.parseNumbers !== false;

      return out.map((row) => {
        const next = [...row];
        for (let i = 0; i < next.length; i++) {
          for (const rr of replaceRules) {
            if ((rr.col === -1 || rr.col === i) && typeof next[i] === 'string' && rr.find) {
              next[i] = next[i].split(rr.find).join(rr.replace || '');
            }
          }
          if (dateCols.has(i)) next[i] = this.parseToDateFormula(next[i]);
          else if (dtCols.has(i)) next[i] = this.parseToDateTimeFormula(next[i]);
          else if (parseNumbers && !keepText.has(i)) next[i] = this.tryParseNumber(next[i]);
        }
        return next;
      });
    },

    formatSheetPayload(sheetName, rows, opts) {
      if (!Array.isArray(rows) || rows.length === 0) return [];

      const cfg = root.ZIPAUTO_CONFIG;
      const rulesMap = (cfg && cfg.TRANSFORM_RULES) || {};
      const customRule = (opts && opts.rule) || (opts && opts.moduleId && rulesMap[opts.moduleId]) || rulesMap[sheetName];
      if (customRule && customRule.enabled !== false) {
        return this.applyCustomRule(rows, customRule, opts);
      }

      let cleanRows = this.filterNoDataRows(rows);
      if (sheetName === 'WH_PhieuBanLoi') cleanRows = this.filterPhieuBanLoiRows(cleanRows);
      if (cleanRows.length === 0) return [];

      const CHITIET_COLS = [0, 8];
      const otherAt = sheetName === 'WH_ChiTiet_MB' ? CHITIET_COLS.map((idx) => this.lastOtherIndex(cleanRows, idx)) : [];

      return cleanRows.map((originalRow, rowIdx) => {
        if (!Array.isArray(originalRow)) return originalRow;
        const row = [...originalRow];

        if (['WH_NRU', 'WH_WL_Day', 'WH_MB_Day', 'WH_RangePhieu_MB', 'WH_WL_ByDay', 'WH_LodeBM', 'WH_LodeLSC'].includes(sheetName)) {
          if (row.length > 0) row[0] = this.parseToDateFormula(row[0]);
        } else if (sheetName === 'WH_ChiTiet_MB') {
          CHITIET_COLS.forEach((idx, k) => {
            if (row.length <= idx) return;
            const v = typeof row[idx] === 'string' ? row[idx].trim() : row[idx];
            if (v !== '' && v !== null && v !== undefined) { row[idx] = v; return; }
            row[idx] = (otherAt[k] === -1 || rowIdx < otherAt[k]) ? 'a' : '';
          });
        } else if (sheetName === 'WH_SLPhieu_Time') {
          if (row.length > 1) row[1] = this.parseToDateTimeFormula(row[1]);
        } else if (sheetName === 'WH_MB_TheoKhungGio') {
          if (row.length > 20) {
            let val = row[20];
            if (val && typeof val === 'string') {
              if (val.includes('-')) val = val.split('-')[0].trim();
              row[20] = this.parseToDateFormula(val);
            }
          }
        } else if (sheetName === 'WH_Custom') {
          if (row.length > 1 && row[1]) {
            const dt = this.parseToDateTimeFormula(row[1]);
            row[1] = dt !== row[1] ? dt : this.parseToDateFormula(row[1]);
          }
        }

        for (let i = 0; i < row.length; i++) {
          if (sheetName === 'WH_Custom' && i === 0) continue;
          row[i] = this.tryParseNumber(row[i]);
        }
        return row;
      });
    },

    toCsv(rows) {
      const esc = (v) => {
        const s = v == null ? '' : String(v);
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      return '\uFEFF' + (rows || []).map((r) => (Array.isArray(r) ? r.map(esc).join(',') : esc(r))).join('\r\n');
    }
  };

  root.ZIPAUTO_TRANSFORMER = Transformer;
  if (typeof module !== 'undefined' && module.exports) module.exports = Transformer;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
