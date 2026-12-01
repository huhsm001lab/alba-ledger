/* 추가 보험료 + 용돈 계산 테스트: node tests/extras.test.js */
'use strict';
var X = require('../js/extras.js');
var A = require('../js/allowance.js');
var pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('통과  ' + name); } catch (e) { fail++; console.log('실패  ' + name + ' → ' + e.message); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' 기대 ' + JSON.stringify(b) + ' / 실제 ' + JSON.stringify(a)); }
function ok(c, m) { if (!c) throw new Error(m || '조건이 거짓'); }

// ---------- 추가 보험료 ----------
t('고정 금액: 세전 100,000원 + 매달 5,000원 → 합계 5,000원', function () {
  var r = X.compute({ extraDeductions: [{ id: 'a', label: '고용보험(직접 입력)', mode: 'fixed', value: 5000 }] }, 100000);
  eq(r.total, 5000); eq(r.items[0].amount, 5000); eq(r.items[0].kind, 'userInput'); eq(r.invalid, false);
});
t('퍼센트: 세전 1,000,000원의 0.9% = 9,000원(원 단위 버림)', function () {
  eq(X.compute({ extraDeductions: [{ id: 'a', label: '보험', mode: 'rate', value: 0.9 }] }, 1000000).total, 9000);
  eq(X.compute({ extraDeductions: [{ id: 'a', label: '보험', mode: 'rate', value: 0.9 }] }, 123456).total, 1111, '123456 × 0.9% = 1111.1 → 버림');
});
t('퍼센트 문자열 입력("4.75")도 정수 계산으로 처리, 소수 셋째 자리는 거부', function () {
  eq(X.compute({ extraDeductions: [{ id: 'a', label: '연금', mode: 'rate', value: '4.75' }] }, 200000).total, 9500);
  eq(X.validateExtra({ label: '연금', mode: 'rate', value: 4.755 }).ok, false);
});
t('여러 항목 합산, 최대 5개까지만', function () {
  var list = [1, 2, 3, 4, 5, 6, 7].map(function (i) { return { id: 'i' + i, label: '항목' + i, mode: 'fixed', value: 1000 }; });
  var r = X.compute({ extraDeductions: list }, 100000);
  eq(r.items.length, 5); eq(r.total, 5000);
});
t('잘못된 항목은 amount:null(미입력)이고 합계에서 빠짐', function () {
  var r = X.compute({ extraDeductions: [{ id: 'a', label: '정상', mode: 'fixed', value: 3000 }, { id: 'b', label: '잘못', mode: 'rate', value: 150 }, { id: 'c', label: '', mode: 'fixed', value: 1 }] }, 100000);
  eq(r.total, 3000); eq(r.items[1].amount, null); eq(r.items[2].amount, null); eq(r.invalid, true);
});
t('공제 합계가 세전 금액보다 크면 경고만(몰래 깎지 않음)', function () {
  var r = X.compute({ extraDeductions: [{ id: 'a', label: '큰 공제', mode: 'fixed', value: 200000 }] }, 100000);
  eq(r.total, 200000); eq(r.exceedsGross, true);
});
t('추가 보험료가 없으면 빈 결과', function () {
  eq(X.compute({}, 100000), { items: [], total: 0, invalid: false, exceedsGross: false });
  eq(X.compute({ extraDeductions: 'x' }, 100000).total, 0);
});
t('검증: 이름 길이, 계좌·주민번호 모양 숫자 거부, 금액 범위', function () {
  eq(X.validateExtra({ label: '', mode: 'fixed', value: 1 }).ok, false);
  eq(X.validateExtra({ label: '가'.repeat(21), mode: 'fixed', value: 1 }).ok, false);
  eq(X.validateExtra({ label: '123456-1234567', mode: 'fixed', value: 1 }).ok, false);
  eq(X.validateExtra({ label: '110-123-456789', mode: 'fixed', value: 1 }).ok, false);
  eq(X.validateExtra({ label: '국민연금', mode: 'fixed', value: -1 }).ok, false);
  eq(X.validateExtra({ label: '국민연금', mode: 'fixed', value: 100000001 }).ok, false);
  eq(X.validateExtra({ label: '국민연금', mode: 'rate', value: 0 }).ok, false);
  eq(X.validateExtra({ label: '국민연금', mode: 'rate', value: 100 }).ok, false);
  eq(X.validateExtra({ label: '국민연금', mode: 'bogus', value: 1 }).ok, false);
  eq(X.validateExtra({ label: '국민연금', mode: 'rate', value: 4.5 }).ok, true);
});

// ---------- 용돈 ----------
function al(extra) { return Object.assign({ id: 'a1', name: '엄마 용돈', amount: 30000, cycle: 'monthly', day: 5, active: true }, extra || {}); }

t('매월 5일: 해당 달에 1건', function () { eq(A.occurrences(al(), '2026-12'), ['2026-12-05']); });
t('매월 31일은 그 달 마지막 날(2월 평년 28일, 윤년 29일, 4월 30일)', function () {
  eq(A.occurrences(al({ day: 31 }), '2027-02'), ['2027-02-28']);
  eq(A.occurrences(al({ day: 31 }), '2028-02'), ['2028-02-29']);
  eq(A.occurrences(al({ day: 31 }), '2026-04'), ['2026-04-30']);
  eq(A.occurrences(al({ day: 31 }), '2026-12'), ['2026-12-31']);
});
t('매주 월요일: 2026년 12월은 7·14·21·28일(월=1)', function () {
  eq(A.occurrences(al({ cycle: 'weekly', weekday: 1, day: undefined }), '2026-12'), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
});
t('한 번만: 그 달에만, 다른 달엔 없음', function () {
  var o = al({ cycle: 'once', date: '2026-12-24', day: undefined });
  eq(A.occurrences(o, '2026-12'), ['2026-12-24']); eq(A.occurrences(o, '2026-11'), []);
});
t('시작일 이전은 제외, 쉬는 중(active:false)이면 없음', function () {
  eq(A.occurrences(al({ cycle: 'weekly', weekday: 1, startDate: '2026-12-15' }), '2026-12'), ['2026-12-21', '2026-12-28']);
  eq(A.occurrences(al({ active: false }), '2026-12'), []);
});
t('잘못된 항목은 계산에서 조용히 빠짐(오류 없음)', function () {
  eq(A.occurrences({ id: 'x', name: '', amount: 5, cycle: 'monthly', day: 5 }, '2026-12'), []);
  eq(A.occurrences(null, '2026-12'), []);
});
t('이 달 합계: 오늘까지는 받음, 오늘 이후는 예정(합계에 안 넣음)', function () {
  var s = A.summarizeMonth([al({ day: 5 }), al({ id: 'a2', name: '할머니', amount: 10000, day: 20 })], '2026-12', '2026-12-10');
  eq(s.received, 30000); eq(s.planned, 10000);
  eq(s.items.map(function (i) { return i.state; }), ['received', 'planned']);
});
t('오늘 당일은 받음, 지난 달은 전부 받음, 앞으로의 달은 전부 예정', function () {
  eq(A.summarizeMonth([al({ day: 10 })], '2026-12', '2026-12-10').received, 30000);
  eq(A.summarizeMonth([al({ day: 25 })], '2026-11', '2026-12-10').received, 30000);
  var f = A.summarizeMonth([al({ day: 5 })], '2027-01', '2026-12-10'); eq(f.received, 0); eq(f.planned, 30000);
});
t('검증: 금액·주기·날짜 범위, 계좌 모양 이름 거부', function () {
  eq(A.validate(al()).ok, true);
  eq(A.validate(al({ amount: 0 })).ok, false); eq(A.validate(al({ amount: 1.5 })).ok, false); eq(A.validate(al({ amount: 100000001 })).ok, false);
  eq(A.validate(al({ day: 32 })).ok, false); eq(A.validate(al({ day: 0 })).ok, false);
  eq(A.validate(al({ cycle: 'weekly' })).ok, false, '요일 없음');
  eq(A.validate(al({ cycle: 'once', date: '2026-02-30' })).ok, false);
  eq(A.validate(al({ cycle: 'daily' })).ok, false);
  eq(A.validate(al({ name: '1234567890123' })).ok, false);
});
t('설명 문구', function () {
  eq(A.cycleText(al({ day: 5 })), '매월 5일'); ok(A.cycleText(al({ day: 31 })).indexOf('마지막 날') >= 0);
  eq(A.cycleText(al({ cycle: 'weekly', weekday: 6 })), '매주 토요일');
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
process.exit(fail ? 1 : 0);
