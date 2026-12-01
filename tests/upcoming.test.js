/* '2027년 달라지는 점' 안내 데이터 검사: node tests/upcoming.test.js */
'use strict';
var D = require('../js/benefitsData.js');
var pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('통과  ' + name); } catch (e) { fail++; console.log('실패  ' + name + ' → ' + e.message); } }
function ok(c, m) { if (!c) throw new Error(m || '조건이 거짓'); }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' 기대 ' + JSON.stringify(b) + ' / 실제 ' + JSON.stringify(a)); }

var BANNED = ['대상입니다', '받을 수 있어요', '환급됩니다', '반드시', '무조건'];
var STATUSES = Object.keys(D.UPCOMING_STATUS);

t('목록이 있고 항목마다 필수 칸이 있어요', function () {
  ok(D.UPCOMING.length >= 6, '항목 수');
  D.UPCOMING.forEach(function (u) {
    ['id', 'title', 'status', 'effective', 'plain', 'appUse', 'sourceType'].forEach(function (k) { ok(typeof u[k] === 'string' && u[k].length > 0, u.id + ' ' + k); });
    ok(STATUSES.indexOf(u.status) >= 0, u.id + ' 상태값');
    ok(u.sourceUrls && u.sourceUrls.length >= 1, u.id + ' 출처');
    u.sourceUrls.forEach(function (x) { ok(x.indexOf('https://') === 0, u.id + ' https 출처'); });
  });
});
t('id가 겹치지 않아요', function () {
  var ids = D.UPCOMING.map(function (u) { return u.id; });
  eq(ids.length, ids.filter(function (v, i, a) { return a.indexOf(v) === i; }).length);
});
t('조사일이 2026-12-01 형식이에요', function () { ok(/^\d{4}-\d{2}-\d{2}$/.test(D.UPCOMING_CHECKED)); eq(D.UPCOMING_CHECKED, '2026-12-01'); });
t('단정하는 금지 표현이 없어요', function () {
  D.UPCOMING.forEach(function (u) {
    var txt = [u.title, u.effective, u.plain, u.appUse].join(' ');
    BANNED.forEach(function (w) { ok(txt.indexOf(w) < 0, u.id + ' 금지어 ' + w); });
    ok(!/확정(?!이 아니)/.test(txt.replace(/확정 수준/g, '')) || u.status === 'unknown', u.id + ' 확정 표현');
  });
});
t('정부안·미확인 항목은 화면 문구에 확정 수준이 드러나요', function () {
  D.UPCOMING.filter(function (u) { return u.status === 'proposal'; }).forEach(function (u) {
    ok(u.plain.indexOf('확인하지 못했어요') >= 0, u.id + ' 국회 통과 미확인 문구');
    ok(u.appUse.indexOf('지금 제도') >= 0, u.id + ' 앱은 지금 제도 기준이라는 문구');
  });
});
t('정부안 숫자(2,600만·180만·1,200만원)가 판정 규칙(RULES)에 섞이지 않았어요', function () {
  var s = JSON.stringify(D.RULES);
  ['26000000', '1800000', '12000000'].forEach(function (n) { ok(s.indexOf(n) < 0, 'RULES 에 ' + n + ' 가 들어 있어요'); });
});
t('최저임금 숫자가 서로 맞아요(10,700원 × 209시간, 3.7%)', function () {
  eq(10700 * 209, 2236300);
  eq(Math.round((10700 - 10320) * 1000 / 10320) / 10, 3.7);
  var mw = D.UPCOMING.filter(function (u) { return u.id === 'minWage2027'; })[0];
  ok(mw.plain.indexOf('10,700원') >= 0 && mw.plain.indexOf('2,236,300원') >= 0 && mw.plain.indexOf('3.7%') >= 0);
});
t('국민연금: 해마다 0.5%p, 2026년 9.5% → 2027년 10%', function () {
  var p = D.UPCOMING.filter(function (u) { return u.id === 'pension2027'; })[0];
  ok(p.plain.indexOf('9.5%') >= 0 && p.plain.indexOf('10%') >= 0 && p.plain.indexOf('2033') >= 0 && p.plain.indexOf('13%') >= 0);
  eq(9.5 + 0.5 * 7, 13, '2026 + 7년 = 2033년 13%');
});
t('2027년 안내 시작 달이 2027-01이에요', function () { eq(D.RATE_NOTICE.fromYm, '2027-01'); ok(D.RATE_NOTICE.text.indexOf('2026년 요율') >= 0); });

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
process.exit(fail ? 1 : 0);
