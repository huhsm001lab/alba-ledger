// benefits.test.js — 혜택 판정·일정·고정 문구·금지어·출처 (node tests/benefits.test.js)
'use strict';
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var D = require('../js/benefitsData.js');
var B = require('../js/benefits.js');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('통과  ' + name); }
  catch (e) { fail++; console.log('실패  ' + name + '\n      ' + e.message.split('\n')[0]); }
}
function clone(x) { return JSON.parse(JSON.stringify(x)); }

var TODAY = '2026-11-26';
function rule(id) { return D.RULES.filter(function (r) { return r.id === id; })[0]; }
var F0 = { ageBand: '15_29', isStudent: null, singleHousehold: true, monthlyRent: true, homelessHead: true, smeEmployee: true,
  hasOtherIncome: false, incomeYear: 2026, incomeUpper: 12000000, incomeTypes: ['insured'], biz33National: 0,
  hasWageIncome: true, hasInsuredIncome: true, dailyOnly: false };
function F(over) { var f = clone(F0); Object.keys(over || {}).forEach(function (k) { f[k] = over[k]; }); return f; }
function ev(id, over, today) { return B.evaluate(rule(id), F(over), today || TODAY); }
function reasonHas(res, s) { return res.reasons.some(function (r) { return r.text.indexOf(s) >= 0; }); }
var NULLINC = { incomeUpper: null, incomeTypes: null, biz33National: null, hasWageIncome: null, hasInsuredIncome: null, dailyOnly: null };

// ---- 판정표 ----
test('1 rentCredit 기본 maybe', function () {
  var r = ev('rentCredit');
  assert.strictEqual(r.status, 'maybe');
  assert.ok(r.reasons.every(function (x) { return x.ok; }));
  assert.deepStrictEqual(r.missing, []);
  assert.deepStrictEqual(r.caps, []);
});
test('2 monthlyRent false -> unlikely', function () { assert.strictEqual(ev('rentCredit', { monthlyRent: false }).status, 'unlikely'); });
test('3 monthlyRent null -> unknown', function () {
  var r = ev('rentCredit', { monthlyRent: null });
  assert.strictEqual(r.status, 'unknown');
  assert.strictEqual(r.missing[0].fact, 'monthlyRent');
});
test('4 소득 8천만 -> check(unlikely 아님), then 검사 안 함', function () {
  var r = ev('rentCredit', { incomeUpper: 80000000 });
  assert.strictEqual(r.status, 'check');
  assert.ok(reasonHas(r, '경비를 빼면 확인해 볼 수 있는 범위일 수도 있어요'));
  assert.ok(!reasonHas(r, '앱에 기록하지 않은 다른 소득'));
});
test('5 69,999,999 -> maybe', function () { assert.strictEqual(ev('rentCredit', { incomeUpper: 69999999 }).status, 'maybe'); });
test('6 70,000,000 -> check', function () { assert.strictEqual(ev('rentCredit', { incomeUpper: 70000000 }).status, 'check'); });
test('7 hasOtherIncome null -> unknown', function () {
  var r = ev('rentCredit', { hasOtherIncome: null });
  assert.strictEqual(r.status, 'unknown');
  assert.ok(r.missing.some(function (m) { return m.fact === 'hasOtherIncome'; }));
});
test('8 hasOtherIncome true -> check', function () {
  var r = ev('rentCredit', { hasOtherIncome: true });
  assert.strictEqual(r.status, 'check');
  assert.ok(reasonHas(r, '다른 소득이 있어 합산하면'));
});
test('9 3.3%만 -> check', function () {
  var r = ev('rentCredit', { incomeTypes: ['biz33'], hasWageIncome: false });
  assert.strictEqual(r.status, 'check');
  assert.ok(reasonHas(r, '3.3%'));
});
test('10 소득 사실값 전부 null -> unknown', function () { assert.strictEqual(ev('rentCredit', NULLINC).status, 'unknown'); });
test('11 unlikely가 unknown보다 우선', function () { assert.strictEqual(ev('rentCredit', { monthlyRent: false, homelessHead: null }).status, 'unlikely'); });
test('12 unknown이 check보다 우선', function () { assert.strictEqual(ev('rentCredit', { homelessHead: false, hasOtherIncome: null }).status, 'unknown'); });
test('13 eitc 2025 소득 기준 -> maybe', function () { assert.strictEqual(ev('eitc', { incomeYear: 2025 }).status, 'maybe'); });
test('14 eitc 올해 기록 -> check + year cap', function () {
  var r = ev('eitc');
  assert.strictEqual(r.status, 'check');
  assert.deepStrictEqual(r.caps, ['year']);
  assert.ok(reasonHas(r, '연도가 달라요'));
});
test('15 eitc 21,999,999 -> maybe', function () { assert.strictEqual(ev('eitc', { incomeYear: 2025, incomeUpper: 21999999 }).status, 'maybe'); });
test('16 eitc 22,000,000 -> check', function () { assert.strictEqual(ev('eitc', { incomeYear: 2025, incomeUpper: 22000000 }).status, 'check'); });
test('17 eitc 단독가구 아님 -> check', function () {
  var r = ev('eitc', { incomeYear: 2025, singleHousehold: false });
  assert.strictEqual(r.status, 'check');
  assert.ok(reasonHas(r, '단독가구 기준만'));
});
test('18 eitc 단독가구 모름 -> unknown', function () { assert.strictEqual(ev('eitc', { incomeYear: 2025, singleHousehold: null }).status, 'unknown'); });
test('19 smeYouth 기본 maybe, stale 아님', function () {
  var r = ev('smeYouth');
  assert.strictEqual(r.status, 'maybe');
  assert.strictEqual(r.stale, false);
});
test('20 smeYouth 2026-12-31 당일까지 유효', function () {
  var r = ev('smeYouth', {}, '2026-12-31');
  assert.strictEqual(r.status, 'maybe');
  assert.strictEqual(r.stale, false);
});
test('21 smeYouth 2027-01-01 -> check + stale', function () {
  var r = ev('smeYouth', {}, '2027-01-01');
  assert.strictEqual(r.stale, true);
  assert.deepStrictEqual(r.caps.indexOf('stale') >= 0, true);
  assert.strictEqual(r.status, 'check');
});
test('22 smeYouth 일용직만 -> unlikely', function () {
  assert.strictEqual(ev('smeYouth', { incomeTypes: ['daily'], dailyOnly: true, hasWageIncome: true, hasInsuredIncome: false }).status, 'unlikely');
});
test('23 smeYouth 35세 이상 -> check', function () {
  var r = ev('smeYouth', { ageBand: '35p' });
  assert.strictEqual(r.status, 'check');
  assert.ok(reasonHas(r, '병역 이행 기간'));
});
test('24 smeYouth 15세 미만 -> unlikely', function () { assert.strictEqual(ev('smeYouth', { ageBand: 'u15' }).status, 'unlikely'); });
test('25 smeYouth 중소기업 아님 -> unlikely', function () { assert.strictEqual(ev('smeYouth', { smeEmployee: false }).status, 'unlikely'); });
test('26 smeYouth 중소기업 모름 -> unknown', function () { assert.strictEqual(ev('smeYouth', { smeEmployee: null }).status, 'unknown'); });
test('27 smeYouth 나이대 모름 -> unknown, 문구 중복 없음', function () {
  var r = ev('smeYouth', { ageBand: null });
  assert.strictEqual(r.status, 'unknown');
  assert.strictEqual(r.missing.filter(function (m) { return m.fact === 'ageBand'; }).length, 1);
});
test('28 smeYouth 4대보험 기록 없음 -> check', function () {
  assert.strictEqual(ev('smeYouth', { hasInsuredIncome: false, dailyOnly: false, incomeTypes: ['biz33'], hasWageIncome: false }).status, 'check');
});
test('29 smeYouth toVerify에 취업 기한 문장이 항상 있음', function () {
  [{}, { ageBand: 'u15' }, { smeEmployee: null }, { smeEmployee: false }].forEach(function (o) {
    var r = ev('smeYouth', o);
    assert.ok(r.toVerify.some(function (t) { return t.indexOf('2026년 12월 31일') >= 0 && t.indexOf('연장 여부') >= 0; }));
  });
});
test('30 biz33Refund 조건 통과해도 비공식이라 check', function () {
  var r = ev('biz33Refund', { biz33National: 3000, hasWageIncome: false, incomeTypes: ['biz33'] });
  assert.strictEqual(r.status, 'check');
  assert.deepStrictEqual(r.caps, ['unofficial']);
  assert.strictEqual(r.sourceType, 'unofficial');
});
test('31 biz33Refund 근로소득도 있음 -> check', function () {
  var r = ev('biz33Refund', { biz33National: 3000, hasWageIncome: true });
  assert.strictEqual(r.status, 'check');
  assert.ok(reasonHas(r, '근로소득도 있어서'));
});
test('32 biz33Refund 3.3% 세금 0 -> unlikely', function () { assert.strictEqual(ev('biz33Refund', { biz33National: 0, incomeTypes: ['insured'] }).status, 'unlikely'); });
test('33 biz33Refund 소득 사실값 null -> unknown', function () { assert.strictEqual(ev('biz33Refund', NULLINC).status, 'unknown'); });
test('34 비공식 규칙을 official로 복제하면 maybe', function () {
  var copy = clone(rule('biz33Refund'));
  copy.sourceType = 'official';
  var r = B.evaluate(copy, F({ biz33National: 3000, hasWageIncome: false, incomeTypes: ['biz33'] }), TODAY);
  assert.strictEqual(r.status, 'maybe');
  assert.deepStrictEqual(r.caps, []);
});

// ---- buildFacts / evaluateAll ----
var seq = 0;
function job(id, type, wage) { return { id: id, name: id, hourlyWage: wage, incomeType: type, payDay: 5, color: '#336699' }; }
function shift(jobId, date) { return { id: 's' + (++seq), jobId: jobId, date: date, start: '09:00', end: '19:00', breakMin: 0 }; }
function mkData(jobs, shifts) { return { schemaVersion: 2, jobs: jobs, shifts: shifts, events: [], txns: [], goals: [], settings: { rates: {}, rounding: {} } }; }
function mixed() {
  return mkData([job('cvs', 'biz33', 10000), job('ev', 'daily', 20000), job('cafe', 'insured', 10000)],
    [shift('cvs', '2026-03-02'), shift('ev', '2026-03-10'), shift('cafe', '2026-04-06')]);
}
var PROFILE_NULL = { sido: null, sigungu: null, ageBand: null, isStudent: null, singleHousehold: null, monthlyRent: null,
  homelessHead: null, smeEmployee: null, hasOtherIncome: null, hiddenSchedule: [], updatedAt: null };

test('buildFacts(혼합 데이터)', function () {
  var f = B.buildFacts(mixed(), null, 2026);
  assert.strictEqual(f.incomeUpper, 400000);
  assert.deepStrictEqual(f.incomeTypes, ['biz33', 'daily', 'insured']);
  assert.strictEqual(f.biz33National, 3000);
  assert.strictEqual(f.hasWageIncome, true);
  assert.strictEqual(f.hasInsuredIncome, true);
  assert.strictEqual(f.dailyOnly, false);
  assert.strictEqual(f.incomeYear, 2026);
  ['ageBand', 'isStudent', 'singleHousehold', 'monthlyRent', 'homelessHead', 'smeEmployee', 'hasOtherIncome'].forEach(function (k) {
    assert.strictEqual(f[k], null);
  });
});
test('buildFacts: 근무 없으면 소득 사실값 null', function () {
  var f = B.buildFacts(mkData([job('cvs', 'biz33', 10000)], []), PROFILE_NULL, 2026);
  ['incomeUpper', 'incomeTypes', 'biz33National', 'hasWageIncome', 'hasInsuredIncome', 'dailyOnly'].forEach(function (k) {
    assert.strictEqual(f[k], null, k);
  });
});
test('buildFacts: 일용직만', function () {
  var f = B.buildFacts(mkData([job('ev', 'daily', 20000)], [shift('ev', '2026-03-10')]), null, 2026);
  assert.strictEqual(f.dailyOnly, true);
  assert.strictEqual(f.hasWageIncome, true);
  assert.strictEqual(f.hasInsuredIncome, false);
});
test('evaluateAll: 모든 정보 null', function () {
  var r = B.evaluateAll(mixed(), PROFILE_NULL, TODAY);
  assert.strictEqual(r.cards.length, 4);
  var order = D.STATUS_ORDER;
  for (var i = 1; i < r.cards.length; i++) assert.ok(order.indexOf(r.cards[i - 1].status) <= order.indexOf(r.cards[i].status));
  r.cards.forEach(function (c) {
    ['title', 'plain', 'statusLabel', 'sourceUrls', 'sourceLabel', 'baseYear', 'checkedAt', 'reviewBy', 'amountNote'].forEach(function (k) {
      assert.ok(c[k] !== undefined && c[k] !== null && c[k] !== '', c.id + '.' + k);
    });
  });
  var rc = r.cards.filter(function (c) { return c.id === 'rentCredit'; })[0];
  assert.strictEqual(rc.status, 'unknown');
  assert.ok(rc.missing.length > 0);
  assert.strictEqual(r.footer, D.FOOTER);
  assert.strictEqual(r.year, 2026);
});
test('evaluateAll: 프로필 채움 -> rentCredit maybe, eitc check(year)', function () {
  var p = clone(PROFILE_NULL);
  p.monthlyRent = true; p.homelessHead = true; p.hasOtherIncome = false;
  var r = B.evaluateAll(mixed(), p, TODAY);
  var by = {}; r.cards.forEach(function (c) { by[c.id] = c; });
  assert.strictEqual(by.rentCredit.status, 'maybe');
  p.singleHousehold = true;
  r = B.evaluateAll(mixed(), p, TODAY);
  by = {}; r.cards.forEach(function (c) { by[c.id] = c; });
  assert.strictEqual(by.eitc.status, 'check');
  assert.deepStrictEqual(by.eitc.caps, ['year']);
});
test('evaluateAll: smeYouth maybe(일용직+4대보험 혼합)', function () {
  var p = clone(PROFILE_NULL);
  p.smeEmployee = true; p.ageBand = '15_29';
  var by = {}; B.evaluateAll(mixed(), p, TODAY).cards.forEach(function (c) { by[c.id] = c; });
  assert.strictEqual(by.smeYouth.status, 'maybe');
});
test('sourceUrls 없는 규칙은 카드에 안 나옴', function () {
  var rules = clone(D.RULES);
  var extra = clone(rules[0]); extra.id = 'noSource'; extra.sourceUrls = [];
  rules.push(extra);
  assert.strictEqual(B.evaluateRules(rules, mixed(), PROFILE_NULL, TODAY).cards.length, 4);
  assert.strictEqual(B.validateRules(rules).ok, false);
});
test('evaluateAll 입력 불변', function () {
  var d = mixed(), p = clone(PROFILE_NULL);
  var a = JSON.stringify(d), b = JSON.stringify(p);
  B.evaluateAll(d, p, TODAY);
  assert.strictEqual(JSON.stringify(d), a);
  assert.strictEqual(JSON.stringify(p), b);
});

// ---- 고정 문구·금지어·출처 ----
function allStrings(x, out) {
  out = out || [];
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) x.forEach(function (y) { allStrings(y, out); });
  else if (x && typeof x === 'object') Object.keys(x).forEach(function (k) { allStrings(x[k], out); });
  return out;
}
var BANNED = ['대상입니다', '받을 수 있어요', '환급됩니다', '반드시', '무조건', '확실'];
function checkBanned(strs, label) {
  strs.forEach(function (s) {
    BANNED.forEach(function (b) { assert.ok(s.indexOf(b) < 0, label + ' 금지어 [' + b + '] : ' + s); });
    var rest = s.replace(/미확정|확정 아님|확정이 아니|확정은 아니/g, '');
    assert.ok(rest.indexOf('확정') < 0, label + ' 확정 사용: ' + s);
  });
}
test('STATUS_LABEL·FOOTER 고정 문구', function () {
  assert.deepStrictEqual(B.STATUS_LABEL, { maybe: '해당될 수 있어요 (확인 필요)', check: '기준을 확인해 보세요', unknown: '정보를 더 입력하면 알 수 있어요', unlikely: '해당될 가능성이 낮아요' });
  assert.deepStrictEqual(B.STATUS_ORDER, ['maybe', 'check', 'unknown', 'unlikely']);
  assert.strictEqual(B.FOOTER, '참고용이에요. 최종 확인은 국세청·지자체에서 해 주세요.');
});
test('금지어 없음(데이터·상수·여러 판정 결과)', function () {
  var strs = allStrings([D.RULES, D.SCHEDULE, D.PROFILE_FIELDS, D.STATUS_LABEL, D.FOOTER, D.INCOME_LIMIT_NOTE, D.LOCAL_SUPPORT_NOTE,
    D.NEXT_YEAR_NOTE, D.AMOUNT_NOTE, D.SOURCE_LABEL, D.TAX_DISCLAIMER]);
  var profiles = [PROFILE_NULL];
  var full = clone(PROFILE_NULL);
  Object.keys(full).forEach(function (k) { if (full[k] === null) full[k] = true; });
  full.ageBand = '35p'; full.sido = 'seoul'; full.sigungu = '강남구';
  profiles.push(full);
  var f2 = clone(full); f2.ageBand = '15_29'; f2.hasOtherIncome = false; profiles.push(f2);
  [TODAY, '2027-02-01'].forEach(function (t) {
    profiles.forEach(function (p) {
      strs = strs.concat(allStrings(B.evaluateAll(mixed(), p, t)));
      strs = strs.concat(allStrings(B.evaluateAll(mkData([], []), p, t)));
    });
  });
  strs = strs.concat(allStrings([B.scheduleList(TODAY, []), B.localTaxText(null), B.localTaxText({ sigungu: '고성군' })]));
  checkBanned(strs, '전체');
  assert.ok(strs.length > 50);
});
test('카드 제목에 금액·최대 금지, 최대 금액은 maxAmountText에만', function () {
  D.RULES.forEach(function (r) {
    assert.ok(!/\d+\s*만?\s*원/.test(r.title), r.title);
    assert.ok(r.title.indexOf('최대') < 0, r.title);
  });
  assert.ok(rule('eitc').maxAmountText.indexOf('165만원') >= 0);
  assert.ok(rule('rentCredit').maxAmountText.indexOf('170만원') >= 0);
  assert.ok(rule('rentCredit').maxAmountText.indexOf('150만원') >= 0);
  assert.ok(rule('smeYouth').maxAmountText.indexOf('200만원') >= 0);
  assert.strictEqual(rule('biz33Refund').maxAmountText, null);
  D.RULES.forEach(function (r) {
    ['165만원', '170만원', '150만원', '200만원'].forEach(function (m) {
      assert.ok(r.title.indexOf(m) < 0 && r.plain.indexOf(m) < 0, r.id + ' ' + m);
    });
  });
});
test('출처 URL은 RESEARCH-2단계.md에 글자 그대로 있음', function () {
  var file = path.join(__dirname, '..', 'RESEARCH-2단계.md');
  if (!fs.existsSync(file)) { console.log('      (건너뜀: RESEARCH-2단계.md 없음)'); return; }
  var text = fs.readFileSync(file, 'utf8');
  var urls = allStrings([D.RULES.map(function (r) { return r.sourceUrls; }), D.SCHEDULE.map(function (s) { return s.sourceUrls; })]);
  assert.ok(urls.length >= 8);
  urls.forEach(function (u) { assert.ok(text.indexOf(u) >= 0, u); });
});
test('validateRules(RULES) ok', function () {
  var v = B.validateRules(D.RULES);
  assert.deepStrictEqual(v.errors, []);
  assert.strictEqual(v.ok, true);
});
test('validateRules가 나쁜 규칙을 잡아냄', function () {
  var bad = clone(D.RULES);
  bad[0].conditions[0].op = 'zzz';
  bad[1].sourceUrls = ['http://x'];
  bad[2].checkedAt = '2026-13-01';
  bad[3].id = bad[0].id;
  assert.ok(B.validateRules(bad).errors.length >= 4);
});
test('미확정 개정안·지원 상품 흔적 없음', function () {
  var text = JSON.stringify(D.RULES);
  ['2,600', '2600', '180만원', '1,200만원', '청년월세', '청년도약'].forEach(function (w) { assert.ok(text.indexOf(w) < 0, w); });
});
test('카드 id는 정확히 4개', function () {
  var ids = B.evaluateAll(mixed(), PROFILE_NULL, TODAY).cards.map(function (c) { return c.id; }).sort();
  assert.deepStrictEqual(ids, ['biz33Refund', 'eitc', 'rentCredit', 'smeYouth']);
});
test('순수성: 저장소 접근 문자열 없음', function () {
  ['benefits.js', 'benefitsData.js', 'yearly.js'].forEach(function (f) {
    var t = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
    assert.ok(t.indexOf('localStorage') < 0, f);
    assert.ok(t.indexOf('Alba.store') < 0, f);
    assert.ok(!/new Date\(\s*['"`]/.test(t), f + ' new Date(문자열)');
  });
});
test('localTaxText', function () {
  assert.strictEqual(B.localTaxText({ sigungu: '강남구' }), '원칙적으로 강남구로 가요(회사 소재지로 처리되는 경우도 있어요)');
  assert.strictEqual(B.localTaxText({ sigungu: '고성군' }), '원칙적으로 고성군으로 가요(회사 소재지로 처리되는 경우도 있어요)');
  assert.strictEqual(B.localTaxText({ sido: 'sejong' }), '원칙적으로 세종으로 가요(회사 소재지로 처리되는 경우도 있어요)');
  assert.strictEqual(B.localTaxText({ sido: 'gyeonggi' }), '원칙적으로 경기로 가요(회사 소재지로 처리되는 경우도 있어요)');
  var none = B.localTaxText(PROFILE_NULL);
  assert.ok(none.indexOf('원칙적으로') >= 0 && none.indexOf('회사 소재지') >= 0);
  assert.strictEqual(B.localTaxText(null), none);
});
test('PROFILE_FIELDS: 이유 한 줄, 선택 목록, isStudent 숨김', function () {
  var keys = B.PROFILE_FIELDS.map(function (f) { return f.key; });
  assert.deepStrictEqual(keys, ['sido', 'sigungu', 'ageBand', 'singleHousehold', 'monthlyRent', 'homelessHead', 'smeEmployee', 'hasOtherIncome', 'isStudent']);
  B.PROFILE_FIELDS.forEach(function (f) { assert.ok(f.reason && f.label && f.type); });
  assert.strictEqual(B.PROFILE_FIELDS.filter(function (f) { return f.key === 'isStudent'; })[0].visible, false);
  var store = require('../js/store.js');
  var age = B.PROFILE_FIELDS.filter(function (f) { return f.key === 'ageBand'; })[0];
  assert.deepStrictEqual(age.options, store.AGE_BANDS);
});

// ---- 일정 ----
test('daysBetween', function () {
  assert.strictEqual(B.daysBetween('2026-11-26', '2026-12-01'), 5);
  assert.strictEqual(B.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.strictEqual(B.daysBetween('2028-02-28', '2028-03-01'), 2);
  assert.strictEqual(B.daysBetween('2026-05-01', '2026-05-01'), 0);
  assert.ok(B.daysBetween('2026-12-01', '2026-11-26') < 0);
  assert.ok(isNaN(B.daysBetween('2026-02-30', '2026-03-01')));
});
test('scheduleEvents 2026-12', function () {
  var e = B.scheduleEvents('2026-12', TODAY, []);
  assert.strictEqual(e.length, 1);
  assert.strictEqual(e[0].id, 'sys:eitcLate:2026');
  assert.strictEqual(e[0].date, '2026-12-01');
  assert.strictEqual(e[0].readonly, true);
  assert.strictEqual(e[0].derived, true);
  assert.strictEqual(e[0].daysLeft, 5);
  assert.strictEqual(e[0].daysText, '마감까지 5일 남았어요');
  assert.strictEqual(e[0].state, 'open');
  assert.ok(e[0].endText.indexOf('95%') >= 0);
  assert.strictEqual(e[0].periodText, '6월 2일~12월 1일');
});
test('scheduleEvents 2026-06', function () {
  var e = B.scheduleEvents('2026-06', TODAY, []);
  assert.deepStrictEqual(e.map(function (x) { return x.id; }).sort(), ['sys:biz33Refund:2026', 'sys:eitc:2026']);
  e.forEach(function (x) { assert.strictEqual(x.date, '2026-06-01'); assert.strictEqual(x.state, 'closed'); assert.strictEqual(x.daysText, '마감이 지났어요'); });
  assert.ok(e.filter(function (x) { return x.scheduleId === 'eitc'; })[0].endText.indexOf('일부 자료 5월 31일') >= 0);
});
test('scheduleEvents 5월·숨김·2027', function () {
  assert.deepStrictEqual(B.scheduleEvents('2026-05', TODAY, []), []);
  assert.deepStrictEqual(B.scheduleEvents('2026-12', TODAY, ['sys:eitcLate:2026']), []);
  assert.deepStrictEqual(B.scheduleEvents('2027-05', '2027-04-01', []), []);
  assert.deepStrictEqual(B.scheduleEvents('2027-12', '2027-04-01', []), []);
});
test('scheduleList', function () {
  var l = B.scheduleList(TODAY, []);
  assert.strictEqual(l.length, 3);
  assert.strictEqual(l[0].scheduleId, 'eitcLate');
  assert.strictEqual(l[1].state, 'closed');
  assert.strictEqual(l[2].state, 'closed');
  l.forEach(function (x) { assert.strictEqual(x.hidden, false); assert.ok(x.year); });
  var l2 = B.scheduleList('2026-05-10', []);
  var by = {}; l2.forEach(function (x) { by[x.scheduleId] = x; });
  assert.strictEqual(by.biz33Refund.state, 'open');
  assert.strictEqual(by.eitc.state, 'open');
  assert.strictEqual(by.eitcLate.state, 'upcoming');
});
test('근로장려금 정기 신청: 시작일을 날짜로 단정하지 않음, 캘린더엔 마감일만', function () {
  var l = B.scheduleList(TODAY, []).filter(function (x) { return x.scheduleId === 'eitc'; })[0];
  assert.strictEqual(l.periodText, '5월 시작(정확한 날짜는 공지 확인)~6월 1일');
  assert.strictEqual(l.date, '2026-06-01');
  assert.strictEqual(B.scheduleEvents('2026-05', TODAY, []).length, 0);
});
test('scheduleList 숨김 표시', function () {
  var l = B.scheduleList(TODAY, ['sys:eitcLate:2026']);
  assert.strictEqual(l.length, 3);
  assert.strictEqual(l.filter(function (x) { return x.scheduleId === 'eitcLate'; })[0].hidden, true);
});
test('마감일 당일·다음 날', function () {
  var a = B.scheduleList('2026-12-01', []).filter(function (x) { return x.scheduleId === 'eitcLate'; })[0];
  assert.strictEqual(a.daysLeft, 0);
  assert.strictEqual(a.daysText, '오늘이 마감일이에요');
  assert.strictEqual(a.state, 'open');
  var b = B.scheduleList('2026-12-02', []).filter(function (x) { return x.scheduleId === 'eitcLate'; })[0];
  assert.strictEqual(b.state, 'closed');
});
test('일정 데이터: 9월 반기 없음, id 형식, 날짜 집합', function () {
  var dates = {};
  D.SCHEDULE.forEach(function (s) {
    dates[s.start] = true; dates[s.end] = true;
    assert.ok(s.title.indexOf('반기') < 0 && s.deadlineTitle.indexOf('반기') < 0);
  });
  assert.deepStrictEqual(Object.keys(dates).sort(), ['2026-05-01', '2026-06-01', '2026-06-02', '2026-12-01']);
  B.scheduleList(TODAY, []).forEach(function (x) { assert.ok(/^sys:[A-Za-z0-9]+:\d{4}$/.test(x.id)); });
  assert.ok(D.NEXT_YEAR_NOTE.indexOf('내년 일정은 공지가 나온 뒤') >= 0);
});
test('일정은 저장·공유 없이 매번 새 객체', function () {
  var hid = ['sys:zzz:2026'];
  var a = B.scheduleEvents('2026-12', TODAY, hid);
  assert.deepStrictEqual(hid, ['sys:zzz:2026']);
  a[0].title = '바뀜'; a[0].sourceUrls.push('x');
  var b = B.scheduleEvents('2026-12', TODAY, hid);
  assert.notStrictEqual(b[0].title, '바뀜');
  assert.ok(b[0].sourceUrls.indexOf('x') < 0);
  var l = B.scheduleList(TODAY, hid); l[0].title = '바뀜';
  assert.notStrictEqual(B.scheduleList(TODAY, hid)[0].title, '바뀜');
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
if (fail > 0) process.exit(1);
