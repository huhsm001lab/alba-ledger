/* 용돈·추가 보험료가 급여/월 요약/연간 집계/저장소와 맞물리는지: node tests/integration3.test.js */
'use strict';
var payroll = require('../js/payroll.js');
var ledger = require('../js/ledger.js');
var yearly = require('../js/yearly.js');
var storeMod = require('../js/store.js');
var pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('통과  ' + name); } catch (e) { fail++; console.log('실패  ' + name + ' → ' + e.message); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' 기대 ' + JSON.stringify(b) + ' / 실제 ' + JSON.stringify(a)); }
function ok(c, m) { if (!c) throw new Error(m || '조건이 거짓'); }

function memStorage() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, _m: m }; }
function base(extra) {
  return Object.assign({
    jobs: [{ id: 'j1', name: '편의점', hourlyWage: 10000, incomeType: 'biz33', payDay: 25, color: '#e11d48' }],
    shifts: [{ id: 's1', jobId: 'j1', date: '2026-12-02', start: '10:00', end: '20:00', breakMin: 0, wageSnapshot: 10000 }],
    txns: [], events: [], goals: [], settings: { rates: {}, rounding: {} }
  }, extra || {});
}

t('3.3% 알바: 세금은 그대로(국세 3,000·지방 300·실수령 96,700), 추가 보험료 5,000원이면 netAfterExtra 91,700', function () {
  var d = base(); d.jobs[0].extraDeductions = [{ id: 'e1', label: '고용보험(직접 입력)', mode: 'fixed', value: 5000 }];
  var s = payroll.summarize(d, '2026-12'), j = s.byJob[0];
  eq(j.gross, 100000); eq(j.result.net, 96700, 'result.net 은 세금만 뺀 값 그대로');
  eq(j.extra.total, 5000); eq(j.netAfterExtra, 91700);
  eq(s.total.extra, 5000); eq(s.total.netAfterExtra, 91700); eq(s.total.net, 96700);
  eq(j.result.items.filter(function (i) { return i.kind === 'userInput'; }).length, 0, '세금 결과 items 에 섞이지 않음');
});
t('추가 보험료가 없으면 netAfterExtra === result.net', function () {
  var j = payroll.summarize(base(), '2026-12').byJob[0];
  eq(j.extra.total, 0); eq(j.netAfterExtra, j.result.net);
});
t('연간 집계(국세·지방세)에는 추가 보험료가 섞이지 않음', function () {
  var a = base(), b = base(); b.jobs[0].extraDeductions = [{ id: 'e1', label: '기타', mode: 'rate', value: 5 }];
  var ya = yearly.summarize(a, 2026), yb = yearly.summarize(b, 2026);
  eq(yb.taxNational, ya.taxNational); eq(yb.taxLocal, ya.taxLocal); eq(yb.incomeUpper, ya.incomeUpper);
});
t('월 요약: 알바 예상 실수령은 추가 보험료까지 뺀 값을 사용', function () {
  var d = base(); d.jobs[0].extraDeductions = [{ id: 'e1', label: '보험', mode: 'fixed', value: 5000 }];
  var m = ledger.summarizeMonth(d, '2026-12', '2026-12-10');
  eq(m.parts.payrollNet, 91700); eq(m.income, 91700); eq(m.extraTotal, 5000);
});

t('용돈: 매월 5일 30,000원, 오늘이 12/10이면 받은 돈에 포함', function () {
  var d = base({ settings: { rates: {}, rounding: {}, allowances: [{ id: 'a1', name: '용돈', amount: 30000, cycle: 'monthly', day: 5, active: true }] } });
  var m = ledger.summarizeMonth(d, '2026-12', '2026-12-10');
  eq(m.parts.allowance, 30000); eq(m.income, 96700 + 30000); eq(m.allowancePlanned, 0);
  eq(m.remaining, m.income - m.expense - m.saving);
});
t('용돈: 오늘(12/3)이 받는 날(5일) 전이면 예정이라 합계에서 제외', function () {
  var d = base({ settings: { rates: {}, rounding: {}, allowances: [{ id: 'a1', name: '용돈', amount: 30000, cycle: 'monthly', day: 5, active: true }] } });
  var m = ledger.summarizeMonth(d, '2026-12', '2026-12-03');
  eq(m.parts.allowance, 0); eq(m.allowancePlanned, 30000); eq(m.income, 96700);
});
t('용돈만 있어도(알바처 없음) 받은 돈이 계산됨', function () {
  var d = { jobs: [], shifts: [], txns: [], events: [], goals: [], settings: { rates: {}, rounding: {}, allowances: [{ id: 'a1', name: '용돈', amount: 50000, cycle: 'weekly', weekday: 1, active: true }] } };
  var m = ledger.summarizeMonth(d, '2026-12', '2026-12-31');
  eq(m.parts.allowance, 50000 * 4, '12월 월요일 4번');
});
t('핵심: 용돈이 있어도 연간 세금 집계와 혜택 소득(incomeUpper)은 그대로', function () {
  var a = base(), b = base({ settings: { rates: {}, rounding: {}, allowances: [{ id: 'a1', name: '용돈', amount: 500000, cycle: 'monthly', day: 1, active: true }] } });
  var ya = yearly.summarize(a, 2026), yb = yearly.summarize(b, 2026);
  eq(yb.incomeUpper, ya.incomeUpper); eq(yb.taxNational, ya.taxNational); eq(yb.taxLocal, ya.taxLocal);
});
t('용돈이 없을 때 월 요약은 예전과 같은 값', function () {
  var m = ledger.summarizeMonth(base(), '2026-12', '2026-12-10');
  eq(m.parts.allowance, 0); eq(m.income, 96700);
});

t('저장소: 용돈 저장·불러오기, 저장 버전은 그대로(2)', function () {
  var st = storeMod.createStore(memStorage());
  eq(st.getAllowances(), []);
  var r = st.setAllowances([{ name: ' 엄마 용돈 ', amount: 30000, cycle: 'monthly', day: 5 }]);
  ok(r.ok, JSON.stringify(r));
  var list = st.getAllowances();
  eq(list.length, 1); eq(list[0].name, '엄마 용돈'); eq(list[0].active, true); ok(typeof list[0].id === 'string' && list[0].id.length > 0);
  eq(st.SCHEMA_VERSION, 2);
});
t('저장소: 잘못된 용돈은 저장 거부(코드·칸 이름 포함), 기존 값은 그대로', function () {
  var st = storeMod.createStore(memStorage());
  st.setAllowances([{ name: '용돈', amount: 1000, cycle: 'monthly', day: 1 }]);
  var r = st.setAllowances([{ name: '용돈', amount: -5, cycle: 'monthly', day: 1 }]);
  eq(r.ok, false); eq(r.error.code, 'INVALID_ALLOWANCE'); eq(r.error.field, 'amount');
  eq(st.getAllowances().length, 1);
  eq(st.setAllowances('x').ok, false);
  var many = []; for (var i = 0; i < 11; i++) many.push({ name: '용돈' + i, amount: 1000, cycle: 'monthly', day: 1 });
  eq(st.setAllowances(many).ok, false);
});
t('저장소: 내보내기 → 새 저장소로 가져오기에도 용돈 유지', function () {
  var st = storeMod.createStore(memStorage());
  st.setAllowances([{ name: '용돈', amount: 20000, cycle: 'weekly', weekday: 5 }]);
  var json = st.exportJSON();
  var st2 = storeMod.createStore(memStorage());
  var r = st2.importJSON(json);
  ok(r.ok, JSON.stringify(r));
  eq(st2.getAllowances().length, 1); eq(st2.getAllowances()[0].weekday, 5);
});
t('저장소: 용돈이 없는 예전 데이터도 정상으로 읽고, 설정 모양은 예전과 같음', function () {
  var ms = memStorage();
  ms.setItem('albaLedger', JSON.stringify({ schemaVersion: 2, jobs: [], shifts: [], events: [], txns: [], goals: [], settings: { rates: {}, rounding: {} }, profile: {} }));
  var st = storeMod.createStore(ms);
  eq(st.status().ok, true); eq(st.getAllowances(), []); eq(st.getSettings(), { rates: {}, rounding: {} });
});
t('저장소: 읽기 전용(깨진 데이터)이면 용돈을 덮어쓰지 않음', function () {
  var ms = memStorage(); ms.setItem('albaLedger', '{깨진 json');
  var st = storeMod.createStore(ms);
  var r = st.setAllowances([{ name: '용돈', amount: 1000, cycle: 'monthly', day: 1 }]);
  eq(r.ok, false); eq(ms.getItem('albaLedger'), '{깨진 json');
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
process.exit(fail ? 1 : 0);
