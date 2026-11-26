// tax.test.js — 세금 계산 검증 (node tests/tax.test.js). 외부 패키지 없이 node 내장 assert만 사용.
'use strict';
var assert = require('assert');
var rates = require('../js/rates.js');
var tax = require('../js/tax.js');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('통과  ' + name); }
  catch (e) { fail++; console.log('실패  ' + name + '\n      ' + e.message.split('\n')[0]); }
}

var R = rates.resolve({});
var RATES = R.rates, ROUND = R.rounding;
function withRound(over) { return rates.resolve({ rounding: over }).rounding; }
function amt(res, key) {
  var it = res.items.filter(function (x) { return x.key === key; })[0];
  return it ? it.amount : undefined;
}
function codes(res) { return res.notes.map(function (n) { return n.code; }); }
function daily(g, rounding) { return tax.calcDaily({ gross: g, rates: RATES, rounding: rounding || ROUND }); }
function monthly(type, g, h, rounding, r) {
  return tax.calcMonthly({ type: type, gross: g, hours: h, rates: r || RATES, rounding: rounding || ROUND });
}

// ---- 3.3% ----
test('3.3% 월 1,000,000 -> 30,000 / 3,000 / 967,000', function () {
  var r = monthly('biz33', 1000000, 0);
  assert.strictEqual(amt(r, 'incomeTax'), 30000);
  assert.strictEqual(amt(r, 'localTax'), 3000);
  assert.strictEqual(r.net, 967000);
  assert.ok(codes(r).indexOf('BIZ33_PREPAID') >= 0);
});
test('3.3% 월 1,234,567 (round)', function () {
  var r = monthly('biz33', 1234567, 0);
  assert.strictEqual(amt(r, 'incomeTax'), 37037);
  assert.strictEqual(amt(r, 'localTax'), 3704);
  assert.strictEqual(r.net, 1193826);
});
test('3.3% 월 1,234,567 (floor/1)', function () {
  var r = monthly('biz33', 1234567, 0, withRound({ localTax: { mode: 'floor', unit: 1 } }));
  assert.strictEqual(amt(r, 'incomeTax'), 37037);
  assert.strictEqual(amt(r, 'localTax'), 3703);
  assert.strictEqual(r.net, 1193827);
});

// ---- 일용직 ----
[80000, 150000, 150001].forEach(function (g) {
  test('일용직 일당 ' + g + ' -> 세금 0, 실수령 그대로', function () {
    var r = daily(g);
    assert.strictEqual(amt(r, 'incomeTax'), 0);
    assert.strictEqual(amt(r, 'localTax'), 0);
    assert.strictEqual(r.net, g);
  });
});
test('일용직 200,000 -> 1,350 / 135 / 198,515', function () {
  var r = daily(200000);
  assert.strictEqual(amt(r, 'incomeTax'), 1350);
  assert.strictEqual(amt(r, 'localTax'), 135);
  assert.strictEqual(r.net, 198515);
  assert.deepStrictEqual(codes(r), ['DAILY_EMPLOYMENT_ZERO']);
});
test('일용직 300,000 -> 4,050 / 405 / 295,545', function () {
  var r = daily(300000);
  assert.strictEqual(amt(r, 'incomeTax'), 4050);
  assert.strictEqual(amt(r, 'localTax'), 405);
  assert.strictEqual(r.net, 295545);
});
[186000, 187000].forEach(function (g) {
  test('소액부징수 ' + g + ' -> 소득세 0', function () {
    var r = daily(g);
    assert.strictEqual(amt(r, 'incomeTax'), 0);
    assert.ok(codes(r).indexOf('DAILY_SMALL_EXEMPT') >= 0);
  });
});
test('소액부징수 경계 187,037 -> 0 + DAILY_SMALL_EXEMPT', function () {
  var r = daily(187037);
  assert.strictEqual(amt(r, 'incomeTax'), 0);
  assert.ok(codes(r).indexOf('DAILY_SMALL_EXEMPT') >= 0);
});
test('소액부징수 경계 187,038 -> 1,000 / 100 / 185,938', function () {
  var r = daily(187038);
  assert.strictEqual(amt(r, 'incomeTax'), 1000);
  assert.strictEqual(amt(r, 'localTax'), 100);
  assert.strictEqual(r.net, 185938);
  assert.ok(codes(r).indexOf('DAILY_SMALL_EXEMPT') < 0);
});
test('일용직 187,100 -> 1,002 / 100 / 185,998', function () {
  var r = daily(187100);
  assert.strictEqual(amt(r, 'incomeTax'), 1002);
  assert.strictEqual(amt(r, 'localTax'), 100);
  assert.strictEqual(r.net, 185998);
});
test('일용직 floor/1 187,100 -> 1,001 / 100 / 185,999', function () {
  var r = daily(187100, withRound({ incomeTax: { mode: 'floor', unit: 1 } }));
  assert.strictEqual(amt(r, 'incomeTax'), 1001);
  assert.strictEqual(amt(r, 'localTax'), 100);
  assert.strictEqual(r.net, 185999);
});
test('일용직 round/10 187,037 -> 0 (경계가 움직이지 않음)', function () {
  var r = daily(187037, withRound({ incomeTax: { mode: 'round', unit: 10 } }));
  assert.strictEqual(amt(r, 'incomeTax'), 0);
});

// ---- 4대보험 ----
test('4대보험 월 2,156,880 / 209시간 (PRD 필수 숫자)', function () {
  var r = monthly('insured', 2156880, 209);
  assert.strictEqual(amt(r, 'pension'), 102452);
  assert.strictEqual(amt(r, 'health'), 77540);
  assert.strictEqual(amt(r, 'employment'), 19412);
  var sub = amt(r, 'pension') + amt(r, 'health') + amt(r, 'employment');
  assert.strictEqual(sub, 199404);
  assert.strictEqual(r.net, 1957476);
  assert.strictEqual(amt(r, 'longTermCare'), null);
  assert.strictEqual(amt(r, 'incomeTax'), null);
  assert.strictEqual(amt(r, 'localTax'), null);
  ['LTC_UNCONFIRMED', 'INCOME_TAX_UNCONFIRMED', 'NET_MAY_BE_LOWER'].forEach(function (c) {
    assert.ok(codes(r).indexOf(c) >= 0, c);
  });
  assert.deepStrictEqual(r.items.map(function (x) { return x.key; }),
    ['pension', 'health', 'employment', 'longTermCare', 'incomeTax', 'localTax']);
  var by = tax.sumByKind(r);
  assert.deepStrictEqual(by, { national: 0, local: 0, insurance: 199404, unconfirmed: true });
});
test('4대보험 floor/10', function () {
  var fl = { mode: 'floor', unit: 10 };
  var r = monthly('insured', 2156880, 209, withRound({ pension: fl, health: fl, employment: fl }));
  assert.strictEqual(amt(r, 'pension'), 102450);
  assert.strictEqual(amt(r, 'health'), 77530);
  assert.strictEqual(amt(r, 'employment'), 19410);
  assert.strictEqual(r.gross - r.net, 199390);
  assert.strictEqual(r.net, 1957490);
});
test('4대보험 + 장기요양 테스트값(가짜 10%)', function () {
  var r2 = rates.resolve({ rates: { insured: { longTermCare: 10000 } } });
  var r = monthly('insured', 2156880, 209, r2.rounding, r2.rates);
  assert.strictEqual(amt(r, 'longTermCare'), 7754);
  assert.strictEqual(r.net, 1949722);
  assert.ok(codes(r).indexOf('LTC_UNCONFIRMED') < 0);
  assert.strictEqual(amt(r, 'incomeTax'), null);
});
test('4대보험 60시간 안내: 59시간 있음 / 60시간 없음, 계산은 동일', function () {
  var a = monthly('insured', 2156880, 59), b = monthly('insured', 2156880, 60);
  assert.ok(codes(a).indexOf('INSURED_UNDER_60H') >= 0);
  assert.ok(codes(b).indexOf('INSURED_UNDER_60H') < 0);
  assert.strictEqual(a.net, b.net);
});

// ---- 세금 없음 ----
test('세금 없음 500,000', function () {
  var r = monthly('none', 500000, 0);
  assert.deepStrictEqual(r.items, []);
  assert.strictEqual(r.net, 500000);
  assert.deepStrictEqual(codes(r), ['NONE_TYPE']);
});

// ---- 풀이 ----
test('explainDaily 200,000 -> 단계 ①~⑥', function () {
  var e = tax.explainDaily({ gross: 200000, rates: RATES, rounding: ROUND });
  assert.deepStrictEqual(e.steps.map(function (s) { return s.amount; }), [50000, 3000, 1650, 1350, 135, 198515]);
  assert.deepStrictEqual(e.steps.map(function (s) { return s.mark; }), ['①', '②', '③', '④', '⑤', '⑥']);
  assert.deepStrictEqual(e.steps.map(function (s) { return s.key; }),
    ['taxable', 'assessed', 'credit', 'incomeTax', 'localTax', 'net']);
  assert.strictEqual(e.steps[3].amount, amt(daily(200000), 'incomeTax'));
  assert.strictEqual(e.steps[0].expr, '200,000원 − 150,000원');
  assert.strictEqual(e.steps[5].expr, '200,000원 − 1,350원 − 135원');
  assert.strictEqual(e.steps[2].expr, '3,000원 × 55%');
});
test('explainDaily 소액부징수일 때 ④ 설명과 calcDaily 일치', function () {
  var e = tax.explainDaily({ gross: 187037, rates: RATES, rounding: ROUND });
  assert.strictEqual(e.steps[3].amount, 0);
  assert.ok(e.steps[3].plain.indexOf('1,000원 미만') >= 0);
  assert.strictEqual(e.steps[5].amount, 187037);
});
test('explain biz33 / insured / none', function () {
  var b = tax.explain({ type: 'biz33', gross: 1000000, hours: 0, rates: RATES, rounding: ROUND });
  assert.deepStrictEqual(b.steps.map(function (s) { return s.amount; }), [30000, 3000, 967000]);
  var i = tax.explain({ type: 'insured', gross: 2156880, hours: 209, rates: RATES, rounding: ROUND });
  var keys = i.steps.map(function (s) { return s.key; });
  assert.deepStrictEqual(keys, ['pension', 'health', 'employment', 'longTermCare', 'insuranceSubtotal', 'netAfterInsurance', 'incomeTax', 'localTax']);
  var by = {}; i.steps.forEach(function (s) { by[s.key] = s; });
  assert.strictEqual(by.longTermCare.amount, null);
  assert.strictEqual(by.incomeTax.amount, null);
  assert.strictEqual(by.localTax.amount, null);
  assert.ok(by.longTermCare.plain.indexOf('미반영') >= 0);
  assert.strictEqual(by.insuranceSubtotal.amount, 199404);
  assert.strictEqual(by.netAfterInsurance.amount, 1957476);
  var n = tax.explain({ type: 'none', gross: 500000, hours: 0, rates: RATES, rounding: ROUND });
  assert.strictEqual(n.steps.length, 1);
  assert.strictEqual(n.steps[0].amount, 500000);
});

// ---- 합산 ----
test('sumResults 일당 200,000 x 2일 -> 2,700 / 270 / 397,030', function () {
  var s = tax.sumResults([daily(200000), daily(200000)]);
  assert.strictEqual(amt(s, 'incomeTax'), 2700);
  assert.strictEqual(amt(s, 'localTax'), 270);
  assert.strictEqual(s.net, 397030);
  assert.strictEqual(s.gross, 400000);
  assert.strictEqual(codes(s).length, 1); // 중복 제거
});
test('sumResults: 둘 다 null이면 null 유지', function () {
  var s = tax.sumResults([monthly('insured', 2156880, 209), monthly('insured', 1000000, 100)]);
  assert.strictEqual(amt(s, 'incomeTax'), null);
});

// ---- 오류 ----
test('잘못된 입력은 RangeError', function () {
  [1.5, -1, '100', 30000001, NaN].forEach(function (g) {
    assert.throws(function () { daily(g); }, RangeError, String(g));
  });
  assert.throws(function () { monthly('biz33', 1.5, 0); }, RangeError);
  assert.throws(function () { monthly('biz33', -5, 0); }, RangeError);
  assert.throws(function () { monthly('daily', 100000, 0); }, RangeError);
  assert.doesNotThrow(function () { daily(30000000); });
});

// ---- 불변·변환 ----
test('roundDiv 기본 동작', function () {
  var r = { mode: 'round', unit: 1 }, f = { mode: 'floor', unit: 1 };
  assert.strictEqual(tax.roundDiv(5, 2, r), 3);   // 2.5 -> 3 (.5는 올림)
  assert.strictEqual(tax.roundDiv(5, 2, f), 2);
  assert.strictEqual(tax.roundDiv(7, 3, r), 2);
  assert.strictEqual(tax.roundDiv(0, 7, r), 0);
  assert.strictEqual(tax.roundDiv(1234, 1, { mode: 'round', unit: 10 }), 1230);
  assert.strictEqual(tax.roundDiv(1235, 1, { mode: 'round', unit: 10 }), 1240);
  assert.strictEqual(tax.roundDiv(1239, 1, { mode: 'floor', unit: 10 }), 1230);
  assert.strictEqual(tax.roundDiv(10030 * 100, 60, r), 16717);
  assert.strictEqual(tax.roundDiv(10030 * 100, 60, f), 16716);
  assert.throws(function () { tax.roundDiv(-1, 2, r); }, RangeError);
  assert.throws(function () { tax.roundDiv(1, 0, r); }, RangeError);
});
test('rates.defaults의 모든 숫자는 정수 또는 null', function () {
  (function walk(o) {
    Object.keys(o).forEach(function (k) {
      var v = o[k];
      if (v !== null && typeof v === 'object') walk(v);
      else if (typeof v === 'number') assert.ok(Number.isInteger(v), k);
    });
  })(rates.defaults);
  assert.strictEqual(rates.defaults.insured.longTermCare, null);
  assert.strictEqual(rates.defaults.insured.incomeTaxRate, null);
});
test('percentToRate / rateToPercent', function () {
  assert.strictEqual(rates.percentToRate('4.75'), 4750);
  assert.strictEqual(rates.percentToRate('3.595'), 3595);
  assert.strictEqual(rates.percentToRate(''), null);
  assert.strictEqual(rates.percentToRate('4.7500'), undefined);
  assert.strictEqual(rates.percentToRate('-1'), undefined);
  assert.strictEqual(rates.percentToRate('abc'), undefined);
  assert.strictEqual(rates.percentToRate('3'), 3000);
  assert.strictEqual(rates.rateToPercent(4750), '4.75');
  assert.strictEqual(rates.rateToPercent(3595), '3.595');
  assert.strictEqual(rates.rateToPercent(3000), '3');
  assert.strictEqual(rates.rateToPercent(null), '');
});
test('rates.resolve / validate', function () {
  var base = JSON.stringify(rates.defaults);
  var r = rates.resolve({ rates: { insured: { pension: 4500 } }, rounding: { health: { mode: 'floor', unit: 10 } } });
  assert.strictEqual(r.rates.insured.pension, 4500);
  assert.strictEqual(r.rates.insured.health, 3595);
  assert.deepStrictEqual(r.rounding.health, { mode: 'floor', unit: 10 });
  assert.strictEqual(r.rounding.pension.mode, 'round');
  assert.strictEqual(JSON.stringify(rates.defaults), base); // 원본 불변
  assert.strictEqual(rates.validate({ rates: { insured: { longTermCare: null } } }).ok, true);
  assert.strictEqual(rates.validate({ rates: { insured: { pension: null } } }).ok, false);
  assert.strictEqual(rates.validate({ rates: { insured: { pension: 1.5 } } }).ok, false);
  assert.strictEqual(rates.validate({ rates: { insured: { pension: 100001 } } }).ok, false);
  assert.strictEqual(rates.validate({ rounding: { health: { mode: 'ceil', unit: 1 } } }).ok, false);
  assert.strictEqual(rates.validate({ rounding: { health: { mode: 'round', unit: 5 } } }).ok, false);
  assert.strictEqual(rates.validate({}).ok, true);
});
test('formatWon', function () {
  assert.strictEqual(tax.formatWon(12345), '12,345원');
  assert.strictEqual(tax.formatWon(0), '0원');
  assert.strictEqual(tax.formatWon(null), '미반영');
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
if (fail > 0) process.exit(1);
