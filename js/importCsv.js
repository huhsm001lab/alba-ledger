/* 은행·카드 내역 파일(CSV) 가져오기 계산부 (Alba.importCsv) — 화면 없이 node 에서 테스트할 수 있어요.
   - 파일은 이 기기 안에서만 읽어요(서버로 보내지 않고, 계좌를 연결하지도 않아요).
   - 파일의 모든 칸을 저장하지 않아요. 날짜·금액·가게 이름(내용)만 쓰고, 계좌번호·잔액·승인번호 같은 칸은 읽지도 않아요.
   - 가게 이름에 섞인 긴 숫자(계좌·카드번호 모양)는 지워서 저장해요.
   - 은행마다 파일 모양이 달라서 첫 줄(열 이름)로 칸을 찾아요. 못 찾으면 가져오지 않고 이유를 알려요.
   - 엑셀(.xlsx) 파일은 읽지 않아요. 엑셀에서 'CSV로 저장'한 파일을 쓰세요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  var isNode = (typeof require === 'function' && typeof module !== 'undefined');
  var cats = isNode ? require('./categories.js') : Alba.categories;

  var MAX_ROWS = 500;            // 한 번에 가져올 수 있는 최대 줄 수(화면이 느려지는 것 방지)
  var MAX_BYTES = 2 * 1024 * 1024;

  // ---------- 글자 깨짐 방지: UTF-8 먼저, 깨지면 EUC-KR(한글 은행 파일에 많음) ----------
  function decodeBuffer(buf) {
    var bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, ''); } catch (e) { /* 아래 EUC-KR 시도 */ }
    try { return new TextDecoder('euc-kr').decode(bytes); } catch (e2) { /* 지원 안 하면 */ }
    return new TextDecoder('utf-8').decode(bytes);
  }

  // ---------- CSV 읽기: 따옴표·쉼표·줄바꿈·탭/세미콜론 구분 ----------
  function guessDelimiter(text) {
    var first = text.split(/\r?\n/).slice(0, 10).join('\n');
    var c = { ',': (first.match(/,/g) || []).length, '\t': (first.match(/\t/g) || []).length, ';': (first.match(/;/g) || []).length };
    return c['\t'] > c[','] && c['\t'] >= c[';'] ? '\t' : (c[';'] > c[','] ? ';' : ',');
  }
  function parseCsv(text) {
    var delim = guessDelimiter(text), rows = [], row = [], cell = '', q = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }

  // ---------- 열 이름으로 칸 찾기 ----------
  function normHead(s) { return String(s == null ? '' : s).replace(/\([^)]*\)/g, '').replace(/[\s_\-\/]/g, '').toLowerCase(); }
  var HEAD = {
    date: ['거래일자', '거래일시', '거래일', '일자', '날짜', '이용일자', '이용일', '승인일자', '승인일시', '사용일', '일시'],
    // 가게·상대방 이름이 들어 있는 열을 먼저 고르고, '적요'(체크카드·이체 같은 거래 종류)는 마지막 후보예요
    memo: ['기재내용', '거래내용', '가맹점명', '이용가맹점', '가맹점', '이용처', '사용처', '거래처', '받는분', '보낸분', '상호', '내용', '적요'],
    debit: ['출금액', '출금금액', '출금', '지급액', '찾으신금액', '지출'],
    credit: ['입금액', '입금금액', '입금', '맡기신금액', '수입'],
    amount: ['금액', '이용금액', '승인금액', '결제금액', '거래금액', '거래액'],
    type: ['구분', '입출금구분', '거래구분', '입출구분']
  };
  var IGNORE = ['잔액', '잔고', '거래후잔액', '계좌번호', '승인번호', '카드번호', '번호', '통장메모', '거래점', '취급점', '비고'];

  function findCol(headers, key) {
    for (var k = 0; k < HEAD[key].length; k++) for (var i = 0; i < headers.length; i++) if (headers[i] === HEAD[key][k]) return i;
    return -1;
  }
  function detectLayout(rows) {
    for (var r = 0; r < Math.min(rows.length, 40); r++) {
      var hs = rows[r].map(normHead);
      var cols = { date: findCol(hs, 'date'), memo: findCol(hs, 'memo'), debit: findCol(hs, 'debit'), credit: findCol(hs, 'credit'), amount: findCol(hs, 'amount'), type: findCol(hs, 'type') };
      var hasMoney = cols.debit >= 0 || cols.credit >= 0 || cols.amount >= 0;
      if (cols.date >= 0 && hasMoney) {
        var ignored = rows[r].filter(function (h, i) { return IGNORE.indexOf(hs[i]) >= 0; });
        return { ok: true, headerIndex: r, cols: cols, ignored: ignored, hasType: cols.type >= 0, split: cols.debit >= 0 || cols.credit >= 0 };
      }
    }
    return { ok: false, text: '날짜와 금액 열을 찾지 못했어요. 은행·카드 앱에서 내려받은 거래내역 CSV인지, 첫 줄에 "거래일자", "출금액", "입금액" 같은 열 이름이 있는지 확인해 주세요.' };
  }

  // ---------- 값 읽기 ----------
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function parseDateCell(s) {
    var m = /^\s*(\d{4})[-./]?(\d{1,2})[-./]?(\d{1,2})/.exec(String(s == null ? '' : s));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dim = [31, ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
    if (mo < 1 || mo > 12 || d < 1 || d > dim || y < 2000 || y > 2100) return null;
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }
  // 금액 칸 → 정수(원). 비었거나 숫자가 아니면 null. 부호는 그대로(음수 가능)
  function parseMoneyCell(s) {
    var t = String(s == null ? '' : s).replace(/[,\s원₩]/g, '');
    if (t === '' || t === '-') return null;
    var neg = /^\(.*\)$/.test(t) || t[0] === '-';
    t = t.replace(/[()\-+]/g, '');
    if (!/^\d+(\.0+)?$/.test(t)) return null;
    var n = Math.round(Number(t));
    return neg ? -n : n;
  }
  // 가게 이름에서 긴 숫자(계좌·카드번호 모양)를 지우고 50자로 줄여요
  function maskMemo(s) {
    return String(s == null ? '' : s).replace(/\d[\d-]{5,}\d/g, '').replace(/\s+/g, ' ').trim().slice(0, 50);
  }

  // ---------- 줄 → 가계부 내역 후보 ----------
  // opts.mode: 'auto'(기본) | 'expense'(금액 칸 하나일 때 전부 지출) | 'income'(전부 수입)
  function toTransactions(rows, layout, opts) {
    var o = opts || {}, mode = o.mode || 'auto', items = [], skipped = [];
    if (!layout || !layout.ok) return { items: items, skipped: skipped, truncated: false };
    var c = layout.cols, truncated = false;
    for (var r = layout.headerIndex + 1; r < rows.length; r++) {
      var row = rows[r];
      var date = parseDateCell(row[c.date]);
      if (!date) continue;                                    // 합계·안내 줄 등 날짜가 없는 줄은 조용히 건너뜀
      if (items.length >= MAX_ROWS) { truncated = true; break; }
      var memo = c.memo >= 0 ? maskMemo(row[c.memo]) : '';
      var kind = null, amount = null;
      if (layout.split) {
        var d = c.debit >= 0 ? parseMoneyCell(row[c.debit]) : null, cr = c.credit >= 0 ? parseMoneyCell(row[c.credit]) : null;
        if (d && Math.abs(d) > 0) { kind = 'expense'; amount = Math.abs(d); } else if (cr && Math.abs(cr) > 0) { kind = 'income'; amount = Math.abs(cr); }
      } else {
        var a = parseMoneyCell(row[c.amount]);
        if (a !== null && a !== 0) {
          var t = c.type >= 0 ? String(row[c.type] || '') : '';
          if (/취소/.test(t)) { skipped.push({ line: r + 1, reason: '취소 건은 건너뛰었어요' }); continue; }
          if (/입금|수입|환급/.test(t)) kind = 'income';
          else if (/출금|지출|승인|결제|이용/.test(t)) kind = 'expense';
          else if (mode === 'income') kind = 'income';
          else if (mode === 'expense') kind = 'expense';
          else kind = a < 0 ? 'expense' : (hasNegative(rows, layout) ? 'income' : 'expense');   // 부호가 섞인 파일이면 음수=지출·양수=수입, 전부 양수면 카드 내역으로 보고 지출
          amount = Math.abs(a);
        }
      }
      if (!kind || !amount) { skipped.push({ line: r + 1, reason: '금액이 없거나 읽을 수 없어요' }); continue; }
      items.push({
        line: r + 1, date: date, kind: kind, amount: amount, memo: memo,
        category: kind === 'expense' ? cats.guessExpense(memo) : cats.guessIncome(memo)
      });
    }
    return { items: items, skipped: skipped, truncated: truncated };
  }
  function hasNegative(rows, layout) {
    var c = layout.cols.amount;
    for (var r = layout.headerIndex + 1; r < rows.length; r++) { var a = parseMoneyCell(rows[r][c]); if (a !== null && a < 0) return true; }
    return false;
  }

  // 이미 같은 날짜·종류·금액·내용이 있으면 중복 표시(기본으로 가져오지 않음)
  function markDuplicates(items, existingTxns) {
    var seen = {};
    (existingTxns || []).forEach(function (t) { seen[[t.date, t.kind, t.amount, String(t.memo || '')].join('|')] = true; });
    var inFile = {};
    return items.map(function (it) {
      var key = [it.date, it.kind, it.amount, it.memo].join('|');
      var dup = !!seen[key];
      var again = !!inFile[key]; inFile[key] = true;      // 같은 파일 안의 똑같은 줄은 정말 두 번 쓴 것일 수 있어 '확인' 표시만
      return Object.assign({}, it, { duplicate: dup, repeatInFile: again && !dup });
    });
  }

  function parseFile(text, existingTxns, opts) {
    var rows = parseCsv(text);
    if (!rows.length) return { ok: false, text: '파일이 비어 있어요.' };
    var layout = detectLayout(rows);
    if (!layout.ok) return { ok: false, text: layout.text };
    var res = toTransactions(rows, layout, opts);
    return {
      ok: true, layout: layout, items: markDuplicates(res.items, existingTxns), skipped: res.skipped, truncated: res.truncated,
      amountOnly: !layout.split && !layout.hasType
    };
  }

  var api = {
    MAX_ROWS: MAX_ROWS, MAX_BYTES: MAX_BYTES, decodeBuffer: decodeBuffer, parseCsv: parseCsv, detectLayout: detectLayout,
    parseDateCell: parseDateCell, parseMoneyCell: parseMoneyCell, maskMemo: maskMemo, toTransactions: toTransactions,
    markDuplicates: markDuplicates, parseFile: parseFile
  };
  Alba.importCsv = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
