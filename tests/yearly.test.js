// yearly.test.js — 연간 세금·소득 집계 (node tests/yearly.test.js)
'use strict';
var assert = require('assert');
var payroll = require('../js/payroll.js');
var yearly = require('../js/yearly.js');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('통과  ' + name); }
  catch (e) { fail++; console.log('실패  ' + name + '\n      ' + e.message.split('\n')[0]); }
}

var seq = 0;
function job(id, type, wage) { return { id: id, name: id, hourlyWage: wage, incomeType: type, payDay: 5, color: '#336699' }; }
function shift(jobId, date, start, end, brk, wage) {
  var s = { id: 's' + (++seq), jobId: jobId, date: date, start: start, end: end, breakMin: brk };
  if (wage !== undefined) s.wageSnapshot = wage;
  return s;
}
function mkData(jobs, shifts, settings) {
  return { schemaVersion: 2, jobs: jobs, shifts: shifts, events: [], txns: [], goals: [], settings: settings || { rates: {}, rounding: {} } };
}
function base() {
  return mkData(
    [job('cvs', 'biz33', 10000), job('ev', 'daily', 20000), job('cafe', 'insured', 10000)],
    [
      shift('cvs', '2026-03-02', '09:00', '19:00', 0),
      shift('ev', '2026-03-10', '09:00', '19:00', 0),
      shift('cafe', '2026-04-06', '09:00', '19:00', 0)
    ]
  );
}

test('기본 집계 숫자', function () {
  var r = yearly.summarize(base(), 2026);
  assert.deepStrictEqual(r.byIncomeType.biz33, { gross: 100000, national: 3000, local: 300, unconfirmed: false });
  assert.deepStrictEqual(r.byIncomeType.daily, { gross: 200000, national: 1350, local: 135, unconfirmed: false });
  assert.deepStrictEqual(r.byIncomeType.insured, { gross: 100000, national: 0, local: 0, unconfirmed: true });
  assert.deepStrictEqual(r.byIncomeType.none, { gross: 0, national: 0, local: 0, unconfirmed: false });
  assert.strictEqual(r.year, 2026);
  assert.strictEqual(r.taxNational, 4350);
  assert.strictEqual(r.taxLocal, 435);
  assert.strictEqual(r.nationalUnconfirmed, true);
  assert.strictEqual(r.localUnconfirmed, true);
  assert.strictEqual(r.incomeUpper, 400000);
  assert.deepStrictEqual(r.monthsWithData, ['2026-03', '2026-04']);
  assert.strictEqual(r.excludedShiftCount, 0);
});
test('4대보험료는 세금에 들어가지 않음', function () {
  var r = yearly.summarize(base(), 2026);
  [4750, 3595, 900, 4750 + 3595 + 900, 4350 + 4750].forEach(function (n) {
    assert.notStrictEqual(r.taxNational, n);
  });
  assert.strictEqual(r.byIncomeType.insured.national, 0);
});
test('카페만 있으면 국세 0이지만 미반영', function () {
  var d = mkData([job('cafe', 'insured', 10000)], [shift('cafe', '2026-04-06', '09:00', '19:00', 0)]);
  var r = yearly.summarize(d, 2026);
  assert.strictEqual(r.taxNational, 0);
  assert.strictEqual(r.nationalUnconfirmed, true);
});
test('가짜 소득세율을 넣으면 반영됨(장기요양 null은 영향 없음)', function () {
  var d = mkData([job('cafe', 'insured', 10000)], [shift('cafe', '2026-04-06', '09:00', '19:00', 0)],
    { rates: { insured: { incomeTaxRate: 3000 } }, rounding: {} });
  var r = yearly.summarize(d, 2026);
  assert.strictEqual(r.byIncomeType.insured.national, 3000);
  assert.strictEqual(r.byIncomeType.insured.local, 300);
  assert.strictEqual(r.nationalUnconfirmed, false);
  assert.strictEqual(r.localUnconfirmed, false);
  assert.strictEqual(r.byIncomeType.insured.unconfirmed, false);
});
test('편의점만 있으면 미반영 없음', function () {
  var d = mkData([job('cvs', 'biz33', 10000)], [shift('cvs', '2026-03-02', '09:00', '19:00', 0)]);
  var r = yearly.summarize(d, 2026);
  assert.strictEqual(r.nationalUnconfirmed, false);
  assert.strictEqual(r.localUnconfirmed, false);
});
test('귀속연도 분리(시작일 기준)', function () {
  var d = mkData([job('cvs', 'biz33', 10000)], [
    shift('cvs', '2025-12-31', '22:00', '02:00', 0),
    shift('cvs', '2026-01-31', '22:00', '02:00', 0)
  ]);
  var y25 = yearly.summarize(d, 2025), y26 = yearly.summarize(d, 2026);
  assert.strictEqual(y25.incomeUpper, 40000);
  assert.deepStrictEqual(y25.monthsWithData, ['2025-12']);
  assert.strictEqual(y26.incomeUpper, 40000);
  assert.deepStrictEqual(y26.monthsWithData, ['2026-01']);
});
test('오류 근무는 제외되고 개수로 셈', function () {
  var d = base();
  d.shifts.push(shift('cvs', '2026-02-30', '09:00', '10:00', 0));
  d.shifts.push(shift('cvs', '2026-02-10', '09:00', '10:00', 120));
  var r = yearly.summarize(d, 2026);
  assert.strictEqual(r.excludedShiftCount, 2);
  assert.strictEqual(r.taxNational, 4350);
  assert.strictEqual(r.incomeUpper, 400000);
});
test('한 근무에 오류가 2개여도 1건', function () {
  var d = base();
  d.shifts.push(shift('cvs', '2026-03-05', '25:00', '99:00', 0)); // 시각 오류
  var bad = shift('cvs', '2026-03-06', '09:00', '10:00', -1);    // 휴게 오류
  d.shifts.push(bad);
  var s = payroll.summarize(d, '2026-03');
  var mine = s.errors.filter(function (e) { return e.shiftId === bad.id; });
  assert.ok(mine.length >= 1);
  var r = yearly.summarize(d, 2026);
  assert.strictEqual(r.excludedShiftCount, 2);
  // 한 근무에 코드 2개: 날짜+시각
  var d2 = base();
  var two = shift('cvs', '2026-02-30', 'xx', 'yy', 0);
  d2.shifts.push(two);
  var errs = payroll.summarize(d2, '2026-02').errors.filter(function (e) { return e.shiftId === two.id; });
  assert.ok(errs.length >= 2);
  assert.strictEqual(yearly.summarize(d2, 2026).excludedShiftCount, 1);
});
test('근무 없는 해', function () {
  var r = yearly.summarize(base(), 2027);
  assert.strictEqual(r.taxNational, 0);
  assert.strictEqual(r.taxLocal, 0);
  assert.strictEqual(r.incomeUpper, 0);
  assert.deepStrictEqual(r.monthsWithData, []);
  assert.strictEqual(r.nationalUnconfirmed, false);
  assert.strictEqual(r.localUnconfirmed, false);
  assert.strictEqual(r.excludedShiftCount, 0);
});
test('반올림 설정이 월 집계와 같음', function () {
  var d = mkData([job('cvs', 'biz33', 10330)], [shift('cvs', '2026-03-02', '09:00', '19:07', 0)],
    { rates: {}, rounding: { incomeTax: { mode: 'floor', unit: 10 } } });
  var m = payroll.summarize(d, '2026-03');
  var r = yearly.summarize(d, 2026);
  assert.strictEqual(r.taxNational, m.total.taxNational);
  assert.strictEqual(r.taxNational % 10, 0);
});
test('월 합과 연 합 일치', function () {
  var d = base();
  d.shifts.push(shift('cvs', '2026-07-01', '09:00', '17:30', 30));
  d.shifts.push(shift('ev', '2026-09-12', '10:00', '15:00', 0));
  d.shifts.push(shift('cvs', '2026-12-31', '22:00', '03:00', 0));
  var nat = 0, loc = 0;
  for (var m = 1; m <= 12; m++) {
    var s = payroll.summarize(d, '2026-' + (m < 10 ? '0' : '') + m);
    nat += s.total.taxNational; loc += s.total.taxLocal;
  }
  var r = yearly.summarize(d, 2026);
  assert.strictEqual(r.taxNational, nat);
  assert.strictEqual(r.taxLocal, loc);
});
test('입력 불변', function () {
  var d = base();
  var before = JSON.stringify(d);
  yearly.summarize(d, 2026);
  assert.strictEqual(JSON.stringify(d), before);
});
test('잘못된 year는 RangeError', function () {
  ['2026', 2026.5, NaN, 1800, 2300, null, undefined].forEach(function (y) {
    assert.throws(function () { yearly.summarize(base(), y); }, RangeError);
  });
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
if (fail > 0) process.exit(1);
