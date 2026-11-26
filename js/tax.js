/*
 * tax.js — 금액 하나에 대한 세금 계산과 풀이 문장 (화면·저장소를 모르는 순수 함수)
 *
 * 요율 출처·기준연도는 rates.js 맨 위 주석 참고(PRD 7장, 웹 검색 기반이라 재확인 필요).
 * 돈은 정수 원, 요율은 분모 100000 정수. 나눗셈은 roundDiv(BigInt 정수 연산)만 사용.
 * 입력이 잘못되면 RangeError를 던집니다(사용자 입력 검증은 payroll/화면에서 먼저 함).
 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  var rates = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./rates.js') : Alba.rates;

  var DENOM = rates.DENOM;
  var MAX_DAILY_GROSS = 30000000;
  var MAX_MONTHLY_GROSS = 1000000000000; // 1조 (정수 계산 안전 범위용 상한)

  var LABELS = {
    incomeTax: '소득세', localTax: '지방소득세', pension: '국민연금',
    health: '건강보험', employment: '고용보험', longTermCare: '장기요양보험'
  };
  var KINDS = {
    incomeTax: 'national', localTax: 'local', pension: 'insurance',
    health: 'insurance', employment: 'insurance', longTermCare: 'insurance'
  };
  var MARKS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

  var NOTE_TEXT = {
    BIZ33_PREPAID: '3.3%는 미리 낸 세금이에요. 다음 해 5월 종합소득세 신고로 정산해요. 신고하지 않으면 자동으로 환급되지 않아요.',
    DAILY_SMALL_EXEMPT: '소득세가 1,000원 미만이라 세금을 떼지 않아요(소액부징수).',
    DAILY_EMPLOYMENT_ZERO: '일용직 고용보험은 지금은 0원으로 계산했어요(부과 여부는 확인이 필요해요).',
    DAILY_3MONTHS: '같은 곳에서 3개월 이상 계속 일하면 계산 방식이 달라질 수 있어요.',
    LTC_UNCONFIRMED: '장기요양보험은 아직 확인되지 않아 계산에서 뺐어요(미반영).',
    INCOME_TAX_UNCONFIRMED: '월급제 소득세(간이세액표 = 월급 구간별로 정해 둔 소득세 표)는 아직 반영하지 않았어요. 지방소득세도 함께 미반영이에요.',
    NET_MAY_BE_LOWER: '실제 받는 돈은 이보다 적을 수 있어요.',
    INSURED_UNDER_60H: '이번 달 근무시간이 기준보다 적어 4대보험 가입 대상이 아닐 수 있어요. 근로계약서·급여명세서를 확인하세요. (계산은 가입한 것으로 해 두었어요.)',
    NONE_TYPE: '세금 없이 입력한 금액 그대로 계산했어요(직접 입력·용돈).'
  };
  function note(code) { return { code: code, text: NOTE_TEXT[code] }; }

  // ---------- 정수 도우미 ----------
  function isNonNegInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n >= 0; }
  function big(n) {
    if (typeof n === 'bigint') return n;
    if (!isNonNegInt(n)) throw new RangeError('0 이상의 정수여야 해요: ' + n);
    return BigInt(n);
  }

  function normRule(rule) {
    var r = rule || { mode: 'round', unit: 1 };
    if (r.mode !== 'round' && r.mode !== 'floor') throw new RangeError('반올림 방식은 round 또는 floor 여야 해요.');
    if (r.unit !== 1 && r.unit !== 10) throw new RangeError('반올림 단위는 1 또는 10 이어야 해요.');
    return r;
  }

  // numerator/denominator 를 unit 단위로 처리한 정수 원(정수 연산만)
  function roundDiv(numerator, denominator, rule) {
    var r = normRule(rule);
    var num = big(numerator);
    var den = big(denominator);
    if (den <= 0n) throw new RangeError('나누는 수는 0보다 커야 해요.');
    var unit = BigInt(r.unit);
    var q;
    if (r.mode === 'floor') q = num / (den * unit);
    else q = (2n * num + den * unit) / (2n * den * unit);
    return Number(q * unit);
  }

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function formatWon(n) { return (n === null || n === undefined) ? '미반영' : fmt(n) + '원'; }
  function pct(n) { return rates.rateToPercent(n) + '%'; }

  function checkGross(g, max) {
    if (!isNonNegInt(g) || g > max) throw new RangeError('금액은 0 이상 ' + fmt(max) + ' 이하의 정수여야 해요.');
  }

  function mkItem(key, amount) {
    return { key: key, label: LABELS[key], amount: amount, kind: KINDS[key] };
  }

  function build(gross, items, notes) {
    var sum = 0, hasNull = false;
    items.forEach(function (it) { if (it.amount === null) hasNull = true; else sum += it.amount; });
    var out = notes.slice();
    if (hasNull) out.push(note('NET_MAY_BE_LOWER'));
    return { gross: gross, items: items, net: gross - sum, notes: out };
  }

  // ---------- 일용직 ----------
  // 소득세 정확값 = T × taxRate × creditKeepRate / DENOM²  (분자만 BigInt로 유지)
  function dailyParts(gross, R, RD) {
    checkGross(gross, MAX_DAILY_GROSS);
    var d = R.daily;
    var T = Math.max(0, gross - d.deduction);
    var num = BigInt(T) * BigInt(d.taxRate) * BigInt(d.creditKeepRate);
    var den = BigInt(DENOM) * BigInt(DENOM);
    var exempt = false;
    var below = num < BigInt(d.minTax) * den;           // 소액부징수 판정: 반올림과 무관하게 정확값으로
    var taxBeforeExempt = roundDiv(num, den, RD.incomeTax);
    var incomeTax;
    if (T === 0) incomeTax = 0;
    else if (below) { incomeTax = 0; exempt = true; }
    else incomeTax = taxBeforeExempt;
    return { T: T, num: num, den: den, exempt: exempt, taxBeforeExempt: taxBeforeExempt, incomeTax: incomeTax };
  }

  function calcDaily(input) {
    var R = input.rates, RD = input.rounding, gross = input.gross;
    var p = dailyParts(gross, R, RD);
    var local = roundDiv(BigInt(p.incomeTax) * BigInt(R.localOfIncomeTax), DENOM, RD.localTax);
    var emp = roundDiv(BigInt(gross) * BigInt(R.daily.employment), DENOM, RD.employment);
    var notes = [];
    if (p.exempt) notes.push(note('DAILY_SMALL_EXEMPT'));
    if (R.daily.employment === 0) notes.push(note('DAILY_EMPLOYMENT_ZERO'));
    return build(gross, [mkItem('incomeTax', p.incomeTax), mkItem('localTax', local), mkItem('employment', emp)], notes);
  }

  // ---------- 월 합계 ----------
  function calcMonthly(input) {
    var type = input.type, R = input.rates, RD = input.rounding, gross = input.gross;
    if (type === 'daily') throw new RangeError('일용직은 calcDaily를 사용하세요.');
    if (type !== 'biz33' && type !== 'insured' && type !== 'none') throw new RangeError('알 수 없는 소득유형이에요: ' + type);
    checkGross(gross, MAX_MONTHLY_GROSS);
    var G = BigInt(gross);

    if (type === 'none') return { gross: gross, items: [], net: gross, notes: [note('NONE_TYPE')] };

    if (type === 'biz33') {
      var it = roundDiv(G * BigInt(R.biz33.incomeTax), DENOM, RD.incomeTax);
      var lt = roundDiv(BigInt(it) * BigInt(R.localOfIncomeTax), DENOM, RD.localTax);
      return build(gross, [mkItem('incomeTax', it), mkItem('localTax', lt)], [note('BIZ33_PREPAID')]);
    }

    var hours = input.hours;
    if (typeof hours !== 'number' || !isFinite(hours) || hours < 0) throw new RangeError('근무시간은 0 이상의 숫자여야 해요.');
    var I = R.insured;
    var pension = roundDiv(G * BigInt(I.pension), DENOM, RD.pension);
    var health = roundDiv(G * BigInt(I.health), DENOM, RD.health);
    var emp = roundDiv(G * BigInt(I.employment), DENOM, RD.employment);
    var notes = [];
    var ltc = null, tax = null, local = null;
    if (I.longTermCare === null) notes.push(note('LTC_UNCONFIRMED'));
    else ltc = roundDiv(BigInt(health) * BigInt(I.longTermCare), DENOM, RD.longTermCare);
    if (I.incomeTaxRate === null) notes.push(note('INCOME_TAX_UNCONFIRMED'));
    else {
      tax = roundDiv(G * BigInt(I.incomeTaxRate), DENOM, RD.incomeTax);
      local = roundDiv(BigInt(tax) * BigInt(R.localOfIncomeTax), DENOM, RD.localTax);
    }
    var res = build(gross, [
      mkItem('pension', pension), mkItem('health', health), mkItem('employment', emp),
      mkItem('longTermCare', ltc), mkItem('incomeTax', tax), mkItem('localTax', local)
    ], notes);
    if (hours < I.minHours) res.notes.push(note('INSURED_UNDER_60H'));
    return res;
  }

  // ---------- 합산·보조 ----------
  function sumResults(results) {
    var gross = 0, net = 0, order = [], map = {}, notes = [], seen = {};
    results.forEach(function (r) {
      gross += r.gross; net += r.net;
      r.items.forEach(function (it) {
        if (!map[it.key]) { map[it.key] = { key: it.key, label: it.label, amount: null, kind: it.kind }; order.push(it.key); }
        if (it.amount !== null) map[it.key].amount = (map[it.key].amount || 0) + it.amount;
      });
      r.notes.forEach(function (n) { if (!seen[n.code]) { seen[n.code] = true; notes.push({ code: n.code, text: n.text }); } });
    });
    return { gross: gross, items: order.map(function (k) { return map[k]; }), net: net, notes: notes };
  }

  function sumByKind(result) {
    var out = { national: 0, local: 0, insurance: 0, unconfirmed: false };
    result.items.forEach(function (it) {
      if (it.amount === null) out.unconfirmed = true;
      else out[it.kind] += it.amount;
    });
    return out;
  }

  // ---------- 풀이 ----------
  function step(no, key, label, expr, amount, plain, kind) {
    return { no: no, mark: MARKS[no - 1] || '(' + no + ')', key: key, label: label, expr: expr, amount: amount, plain: plain, kind: kind || null };
  }

  function explainDaily(input) {
    var R = input.rates, RD = input.rounding, gross = input.gross;
    var p = dailyParts(gross, R, RD);
    var calc = calcDaily(input);
    var d = R.daily;
    var assessed = roundDiv(BigInt(p.T) * BigInt(d.taxRate), DENOM, { mode: 'round', unit: 1 }); // 표시용
    var credit = assessed - p.taxBeforeExempt;                                                   // 표시용
    var creditPct = rates.rateToPercent(DENOM - d.creditKeepRate) + '%';
    var tax = calc.items[0].amount, local = calc.items[1].amount;
    var taxPlain = '나라(국세)에 내는 세금이에요.';
    if (p.exempt) taxPlain = '소득세가 ' + fmt(d.minTax) + '원 미만이라 안 뗐어요(소액부징수).';
    var taxExpr = p.exempt ? '소액부징수로 0원' : fmt(assessed) + '원 − ' + fmt(credit) + '원';
    var steps = [
      step(1, 'taxable', '과세 대상', fmt(gross) + '원 − ' + fmt(d.deduction) + '원', p.T,
        '하루 일당에서 ' + fmt(d.deduction) + '원을 먼저 빼요. 이 금액까지는 세금 계산에서 빠져요.'),
      step(2, 'assessed', '산출세액', fmt(p.T) + '원 × ' + pct(d.taxRate), assessed, '산출세액은 세율을 곱해서 나온 세금 금액이에요. 과세 대상에 ' + pct(d.taxRate) + '를 곱해요.'),
      step(3, 'credit', '세액공제', fmt(assessed) + '원 × ' + creditPct, credit, '산출세액의 ' + creditPct + '를 깎아 줘요.'),
      step(4, 'incomeTax', '소득세(국세)', taxExpr, tax, taxPlain, 'national'),
      step(5, 'localTax', '지방소득세(지방세)', fmt(tax) + '원 × ' + pct(R.localOfIncomeTax), local,
        '내가 사는 지역(지방세)에 내는 세금, 소득세의 ' + pct(R.localOfIncomeTax) + '예요.', 'local')
    ];
    var parts = fmt(gross) + '원 − ' + fmt(tax) + '원 − ' + fmt(local) + '원';
    var emp = calc.items[2].amount;
    if (emp > 0) parts += ' − ' + fmt(emp) + '원';
    steps.push(step(6, 'net', '예상 실수령', parts, calc.net, '실제 입금될 것으로 예상되는 금액이에요.'));
    return { title: '일용직 세금 계산 풀이', steps: steps, notes: calc.notes };
  }

  function explain(input) {
    var type = input.type, R = input.rates;
    var calc = calcMonthly(input);
    var g = fmt(input.gross) + '원';
    var byKey = {};
    calc.items.forEach(function (it) { byKey[it.key] = it; });
    var steps = [];

    if (type === 'none') {
      steps.push(step(1, 'net', '예상 실수령', g, calc.net, '세금 없이 입력한 금액 그대로예요. 세금 없음으로 처리했어요.'));
      return { title: '세금 계산 풀이', steps: steps, notes: calc.notes };
    }

    if (type === 'biz33') {
      steps.push(step(1, 'incomeTax', '소득세(국세)', g + ' × ' + pct(R.biz33.incomeTax), byKey.incomeTax.amount,
        '나라(국세)에 미리 내는 세금이에요.', 'national'));
      steps.push(step(2, 'localTax', '지방소득세(지방세)', fmt(byKey.incomeTax.amount) + '원 × ' + pct(R.localOfIncomeTax), byKey.localTax.amount,
        '지방세는 소득세의 ' + pct(R.localOfIncomeTax) + '예요. 3% + 0.3% = 3.3%라서 "3.3%"라고 불러요.', 'local'));
      steps.push(step(3, 'net', '예상 실수령', g + ' − ' + fmt(byKey.incomeTax.amount) + '원 − ' + fmt(byKey.localTax.amount) + '원', calc.net,
        '실제 입금될 것으로 예상되는 금액이에요.'));
      return { title: '3.3% 세금 계산 풀이', steps: steps, notes: calc.notes };
    }

    // insured
    var I = R.insured, n = 0, subtotal = 0;
    var insDefs = [
      ['pension', I.pension, g], ['health', I.health, g], ['employment', I.employment, g],
      ['longTermCare', I.longTermCare, fmt(byKey.health.amount) + '원']
    ];
    insDefs.forEach(function (def) {
      var key = def[0], it = byKey[key];
      n += 1;
      if (it.amount === null) {
        steps.push(step(n, key, it.label, '', null, '아직 확인되지 않아 계산에서 뺐어요(미반영).', 'insurance'));
      } else {
        subtotal += it.amount;
        var plain = key === 'longTermCare'
          ? '건강보험료에 ' + pct(def[1]) + '를 곱해요.'
          : '월급에 ' + pct(def[1]) + '를 곱해요. 내가 내는 몫이에요.';
        steps.push(step(n, key, it.label, def[2] + ' × ' + pct(def[1]), it.amount, plain, 'insurance'));
      }
    });
    n += 1;
    steps.push(step(n, 'insuranceSubtotal', '보험료 소계', '보험료 항목의 합', subtotal, '4대보험으로 빠지는 돈의 합이에요.', 'insurance'));
    n += 1;
    var afterIns = input.gross - subtotal;
    steps.push(step(n, 'netAfterInsurance', '보험료 제외 금액', g + ' − ' + fmt(subtotal) + '원', afterIns, '보험료만 뺀 금액이에요.'));
    n += 1;
    if (byKey.incomeTax.amount === null) {
      steps.push(step(n, 'incomeTax', '소득세(국세)', '', null, '월급제 소득세(간이세액표 = 월급 구간별 소득세 표)는 아직 확인되지 않아 계산에서 뺐어요(미반영).', 'national'));
      n += 1;
      steps.push(step(n, 'localTax', '지방소득세(지방세)', '', null, '소득세가 미반영이라 지방소득세도 함께 미반영이에요.', 'local'));
    } else {
      steps.push(step(n, 'incomeTax', '소득세(국세)', g + ' × ' + pct(I.incomeTaxRate), byKey.incomeTax.amount, '나라(국세)에 내는 세금이에요.', 'national'));
      n += 1;
      steps.push(step(n, 'localTax', '지방소득세(지방세)', fmt(byKey.incomeTax.amount) + '원 × ' + pct(R.localOfIncomeTax), byKey.localTax.amount,
        '지방세는 소득세의 ' + pct(R.localOfIncomeTax) + '예요.', 'local'));
    }
    return { title: '4대보험 계산 풀이', steps: steps, notes: calc.notes };
  }

  var api = {
    roundDiv: roundDiv,
    calcDaily: calcDaily,
    calcMonthly: calcMonthly,
    explainDaily: explainDaily,
    explain: explain,
    sumResults: sumResults,
    sumByKind: sumByKind,
    formatWon: formatWon,
    noteText: function (code) { return NOTE_TEXT[code]; },
    makeNote: note
  };
  Alba.tax = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
