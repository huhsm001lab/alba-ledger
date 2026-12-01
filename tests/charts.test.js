/* 그래프 데이터 계산 테스트: node tests/charts.test.js */
'use strict';
var charts = require('../js/charts.js');
var pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('통과  ' + name); } catch (e) { fail++; console.log('실패  ' + name + ' → ' + e.message); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' 기대 ' + JSON.stringify(b) + ' / 실제 ' + JSON.stringify(a)); }
function ok(c, m) { if (!c) throw new Error(m || '조건이 거짓'); }

function base(txns) { return { jobs: [], shifts: [], events: [], goals: [], settings: {}, txns: txns || [] }; }
function tx(date, kind, category, amount) { return { id: date + kind + category + amount, date: date, kind: kind, category: category, amount: amount, source: 'manual', ref: '', memo: '' }; }

t('barsData: 값이 가장 큰 막대가 100%, 값 0이면 0%', function () {
  var b = charts.barsData({ income: 100000, expense: 50000, saving: 0 });
  eq(b.map(function (x) { return x.pct; }), [100, 50, 0]);
  eq(b.map(function (x) { return x.sign; }), ['+', '−', '']);
});
t('barsData: 아주 작은 값도 3% 이상으로 보이게', function () {
  var b = charts.barsData({ income: 1000000, expense: 1000, saving: 0 });
  eq(b[1].pct, 3);
});
t('barsData: 전부 0이면 전부 0%', function () {
  eq(charts.barsData({ income: 0, expense: 0, saving: 0 }).map(function (x) { return x.pct; }), [0, 0, 0]);
});

t('donutData: 지출이 없으면 빈 조각', function () {
  eq(charts.donutData({ expense: 0, byCategory: [] }), { total: 0, slices: [] });
});
t('donutData: 비율 합이 정확히 100, 큰 순서', function () {
  var d = charts.donutData({ expense: 30000, byCategory: [
    { kind: 'expense', category: '식비', amount: 10000 }, { kind: 'expense', category: '교통', amount: 10000 }, { kind: 'expense', category: '취미', amount: 10000 }] });
  eq(d.slices.reduce(function (a, s) { return a + s.pct; }, 0), 100);
  eq(d.slices.length, 3);
});
t('donutData: 6개 이상은 5조각(상위 4 + 그 밖)으로 합침', function () {
  var cats = ['가', '나', '다', '라', '마', '바', '사'].map(function (c, i) { return { kind: 'expense', category: c, amount: (7 - i) * 1000 }; });
  var total = cats.reduce(function (a, c) { return a + c.amount; }, 0);
  var d = charts.donutData({ expense: total, byCategory: cats });
  eq(d.slices.length, 5);
  eq(d.slices[4].label, '그 밖');
  eq(d.slices[4].amount, 3000 + 2000 + 1000);
  eq(d.slices.reduce(function (a, s) { return a + s.pct; }, 0), 100);
});
t('donutData: 수입·저축 카테고리는 섞이지 않음', function () {
  var d = charts.donutData({ expense: 5000, byCategory: [{ kind: 'income', category: '용돈', amount: 90000 }, { kind: 'expense', category: '식비', amount: 5000 }, { kind: 'saving', category: '목표', amount: 7000 }] });
  eq(d.slices.map(function (s) { return s.label; }), ['식비']);
  eq(d.slices[0].pct, 100);
});

t('flowData: 지출을 쓴 날이 4일 미만이면 enough=false', function () {
  var f = charts.flowData(base([tx('2026-12-02', 'expense', '식비', 3000), tx('2026-12-03', 'expense', '교통', 1500)]), '2026-12', '2026-12-10');
  eq(f.enough, false); eq(f.distinctDays, 2);
});
t('flowData: 누적 쓴 돈·남은 돈 계산(받은 돈 100,000)', function () {
  var data = base([tx('2026-12-01', 'income', '용돈', 100000), tx('2026-12-02', 'expense', '식비', 10000), tx('2026-12-02', 'expense', '교통', 2000),
    tx('2026-12-04', 'saving', '기타 저축', 20000), tx('2026-12-05', 'expense', '식비', 8000), tx('2026-12-06', 'expense', '취미', 5000), tx('2026-12-08', 'expense', '식비', 5000)]);
  var f = charts.flowData(data, '2026-12', '2026-12-10');
  eq(f.income, 100000); eq(f.lastDay, 10); eq(f.points.length, 10);
  eq(f.points[1].spend, 12000, '2일 누적');
  eq(f.points[3].saving, 20000, '4일 저축');
  eq(f.points[3].remaining, 100000 - 12000 - 20000, '4일 남은 돈');
  eq(f.totalSpend, 30000); eq(f.remaining, 100000 - 30000 - 20000);
  eq(f.enough, true); eq(f.distinctDays, 4);
});
t('flowData: 이번 달이면 오늘까지, 지난 달이면 그 달 끝까지', function () {
  eq(charts.flowData(base([]), '2026-12', '2026-12-10').lastDay, 10);
  eq(charts.flowData(base([]), '2026-02', '2026-12-10').lastDay, 28);
  eq(charts.flowData(base([]), '2028-02', '2028-12-10').lastDay, 29, '윤년 2월');
  eq(charts.flowData(base([]), '2027-01', '2026-12-10').lastDay, 0, '아직 오지 않은 달');
});
t('flowData: 다른 달 내역은 섞이지 않음', function () {
  var f = charts.flowData(base([tx('2026-11-30', 'expense', '식비', 9999), tx('2026-12-01', 'expense', '식비', 100)]), '2026-12', '2026-12-05');
  eq(f.totalSpend, 100);
});

t('monotonePath: 점 n개면 곡선 구간 n-1개', function () {
  var d = charts.monotonePath([[0, 0], [10, 5], [20, 5], [30, 20]]);
  eq((d.match(/C/g) || []).length, 3); ok(d.indexOf('M0 0') === 0, '시작 점');
});
t('monotonePath: 평평한 구간에서 값이 튀어 오르지 않음(단조)', function () {
  var d = charts.monotonePath([[0, 10], [10, 10], [20, 10]]);
  var nums = d.replace(/[MC]/g, ' ').trim().split(/\s+/).map(Number);
  for (var i = 1; i < nums.length; i += 2) eq(nums[i], 10, 'y=' + i);
});
t('monotonePath: 점이 없거나 하나여도 오류 없음', function () {
  eq(charts.monotonePath([]), ''); eq(charts.monotonePath([[3, 4]]), 'M3 4');
});

t('batteryData: 남은 돈 비율과 단계', function () {
  eq(charts.batteryData({ income: 100000, expense: 20000, saving: 0, remaining: 80000 }).level, 'good');
  eq(charts.batteryData({ income: 100000, expense: 50000, saving: 0, remaining: 50000 }).level, 'ok');
  eq(charts.batteryData({ income: 100000, expense: 80000, saving: 0, remaining: 20000 }).level, 'low');
  var c = charts.batteryData({ income: 100000, expense: 99000, saving: 0, remaining: 1000 });
  eq(c.level, 'critical'); eq(c.pct, 1);
});
t('batteryData: 경계값(60%, 30%, 10%)과 0.4%도 최소 1%', function () {
  eq(charts.batteryData({ income: 100, expense: 40, saving: 0, remaining: 60 }).level, 'good');
  eq(charts.batteryData({ income: 100, expense: 70, saving: 0, remaining: 30 }).level, 'ok');
  eq(charts.batteryData({ income: 100, expense: 90, saving: 0, remaining: 10 }).level, 'low');
  var tiny = charts.batteryData({ income: 1000000, expense: 996000, saving: 0, remaining: 4000 });
  eq(tiny.pct, 1); eq(tiny.level, 'critical');
});
t('batteryData: 0원·적자·받은 돈 없음', function () {
  eq(charts.batteryData({ income: 50000, expense: 50000, saving: 0, remaining: 0 }).level, 'empty');
  var d = charts.batteryData({ income: 50000, expense: 40000, saving: 20000, remaining: -10000 });
  eq(d.level, 'deficit'); eq(d.over, 10000); eq(d.pct, 0);
  eq(charts.batteryData({ income: 0, expense: 3000, saving: 0, remaining: -3000 }).level, 'none');
});
t('batteryData: 저축도 남은 돈에서 빠진 값을 그대로 사용(월 요약과 같음)', function () {
  var b = charts.batteryData({ income: 100000, expense: 30000, saving: 20000, remaining: 50000 });
  eq(b.pct, 50); eq(b.saved, 20000);
});
t('BATTERY_MESSAGE: 모든 단계에 문구가 있어요', function () {
  ['none', 'good', 'ok', 'low', 'critical', 'empty', 'deficit'].forEach(function (k) { ok(charts.BATTERY_MESSAGE[k] && charts.BATTERY_MESSAGE[k].length > 3, k); });
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
process.exit(fail ? 1 : 0);
