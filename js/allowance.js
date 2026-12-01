/* 용돈 소득 유형 (Alba.allowance)
   - 용돈은 시급·근무 기록 없이 이름, 금액, 받는 주기(매월/매주/한 번)만 입력해요. 세금 계산 대상이 아니에요(법적 판단은 아니에요).
   - payroll.summarize 에는 넣지 않아요 → 연간 국세·지방세 집계와 혜택 판정의 '앱에 기록된 소득'에서 자동으로 빠져요.
   - 정기 용돈은 거래로 저장하지 않고 날짜를 계산해서 보여 줘요(오늘까지는 '받음', 그 뒤는 '예정'으로 합계에서 뺐어요).
   - 안 받은 달은 해당 용돈을 '쉬는 중'(active:false)으로 바꾸거나 날짜를 바꿔 주세요.
   - 매월 31일처럼 그 달에 없는 날은 그 달의 마지막 날로 봐요(앱 규칙). */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};

  var CYCLES = ['monthly', 'weekly', 'once'];
  var WEEK_NAME = ['일', '월', '화', '수', '목', '금', '토'];
  var MAX_AMOUNT = 100000000;
  var MAX_ALLOWANCES = 10;
  var PRIVATE_RE = /\d{6}[-\s]?\d{7}|\d{10,}|\d{2,4}-\d{2,6}-\d{4,8}/;

  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function dim(y, m) { return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof s === 'string' ? s : '');
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    return (mo >= 1 && mo <= 12 && d >= 1 && d <= dim(y, mo)) ? { y: y, m: mo, d: d } : null;
  }
  function dstr(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }

  function validate(a) {
    if (!a || typeof a !== 'object') return { ok: false, field: 'name', text: '용돈 항목 모양이 올바르지 않아요.' };
    var name = typeof a.name === 'string' ? a.name.trim() : '';
    if (name.length < 1 || name.length > 20) return { ok: false, field: 'name', text: '이름은 1~20자로 적어 주세요.' };
    if (PRIVATE_RE.test(name)) return { ok: false, field: 'name', text: '계좌번호·주민등록번호처럼 보이는 숫자는 이름에 쓸 수 없어요.' };
    if (!isInt(a.amount) || a.amount < 1 || a.amount > MAX_AMOUNT) return { ok: false, field: 'amount', text: '금액은 1원 이상 1억 원 이하의 정수로 적어 주세요.' };
    if (CYCLES.indexOf(a.cycle) < 0) return { ok: false, field: 'cycle', text: '매월·매주·한 번 중에서 골라 주세요.' };
    if (a.cycle === 'monthly' && !(isInt(a.day) && a.day >= 1 && a.day <= 31)) return { ok: false, field: 'day', text: '받는 날은 1~31일 중에서 골라 주세요.' };
    if (a.cycle === 'weekly' && !(isInt(a.weekday) && a.weekday >= 0 && a.weekday <= 6)) return { ok: false, field: 'weekday', text: '받는 요일을 골라 주세요.' };
    if (a.cycle === 'once' && !parseDate(a.date)) return { ok: false, field: 'date', text: '받는 날짜를 골라 주세요.' };
    if (a.startDate && !parseDate(a.startDate)) return { ok: false, field: 'startDate', text: '시작일 모양이 올바르지 않아요.' };
    return { ok: true };
  }

  // 이 용돈이 ym('YYYY-MM') 달에 들어오는 날짜 목록. 쉬는 중이거나 잘못된 항목은 빈 목록
  function occurrences(a, ym) {
    if (!a || a.active === false || !validate(a).ok) return [];
    var m = /^(\d{4})-(\d{2})$/.exec(ym || '');
    if (!m) return [];
    var y = +m[1], mo = +m[2], last = dim(y, mo), out = [];
    if (a.cycle === 'monthly') out.push(dstr(y, mo, Math.min(a.day, last)));
    else if (a.cycle === 'weekly') {
      for (var d = 1; d <= last; d++) if (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() === a.weekday) out.push(dstr(y, mo, d));
    } else if (a.date.slice(0, 7) === ym) out.push(a.date);
    return a.startDate ? out.filter(function (x) { return x >= a.startDate; }) : out;
  }

  // 이 달 용돈 합계: 오늘까지 = 받음(received), 오늘 이후 = 예정(planned, 합계에 안 넣음)
  function summarizeMonth(list, ym, today) {
    var received = 0, planned = 0, items = [];
    (Array.isArray(list) ? list : []).forEach(function (a) {
      occurrences(a, ym).forEach(function (date) {
        var state = date <= today ? 'received' : 'planned';
        if (state === 'received') received += a.amount; else planned += a.amount;
        items.push({ allowanceId: a.id, name: a.name, date: date, amount: a.amount, state: state });
      });
    });
    items.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    return { received: received, planned: planned, items: items };
  }

  function cycleText(a) {
    if (a.cycle === 'monthly') return '매월 ' + a.day + '일' + (a.day > 28 ? '(없는 달은 마지막 날)' : '');
    if (a.cycle === 'weekly') return '매주 ' + WEEK_NAME[a.weekday] + '요일';
    return (a.date || '') + ' 한 번';
  }

  var api = {
    CYCLES: CYCLES, WEEK_NAME: WEEK_NAME, MAX_ALLOWANCES: MAX_ALLOWANCES,
    validate: validate, occurrences: occurrences, summarizeMonth: summarizeMonth, cycleText: cycleText
  };
  Alba.allowance = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
