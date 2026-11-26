// payroll.test.js — 집계 검증 + 저장소 최소 점검 (node tests/payroll.test.js)
'use strict';
var assert = require('assert');
var rates = require('../js/rates.js');
var tax = require('../js/tax.js');
var payroll = require('../js/payroll.js');
var store = require('../js/store.js');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('통과  ' + name); }
  catch (e) { fail++; console.log('실패  ' + name + '\n      ' + e.message.split('\n')[0]); }
}

var seq = 0;
function job(id, type, wage) { return { id: id, name: id, hourlyWage: wage, incomeType: type, payDay: 10, color: '#336699' }; }
function shift(jobId, date, start, end, brk, wage) {
  var s = { id: 's' + (++seq), jobId: jobId, date: date, start: start, end: end, breakMin: brk };
  if (wage !== undefined) s.wageSnapshot = wage;
  return s;
}
function data(jobs, shifts, settings) {
  return { schemaVersion: 1, jobs: jobs, shifts: shifts, events: [], txns: [], goals: [], settings: settings || { rates: {}, rounding: {} } };
}
function item(res, key) { return res.items.filter(function (x) { return x.key === key; })[0].amount; }
function codes(res) { return res.notes.map(function (n) { return n.code; }); }
function find(sum, id) { return sum.byJob.filter(function (j) { return j.jobId === id; })[0]; }

// ---- 근무 검증·시간 ----
test('09:00~18:00 휴게 60 -> 480분', function () {
  var p = payroll.previewShift(shift('j', '2026-03-02', '09:00', '18:00', 60, 10320), job('j', 'none', 10320));
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.minutes, 480);
  assert.strictEqual(p.hours, 8);
  assert.strictEqual(p.gross, 82560);
  assert.strictEqual(p.crossesMidnight, false);
});
test('22:00~02:00 휴게 0 -> 240분, 자정 넘김, 귀속일=시작일', function () {
  var s = shift('j', '2026-03-05', '22:00', '02:00', 0, 10000);
  var p = payroll.previewShift(s, job('j', 'none', 10000));
  assert.strictEqual(p.minutes, 240);
  assert.strictEqual(p.crossesMidnight, true);
  var sum = payroll.summarize(data([job('j', 'none', 10000)], [s]), '2026-03');
  assert.strictEqual(find(sum, 'j').days[0].date, '2026-03-05');
});
test('종료=시작(09:00~09:00)은 24시간 처리', function () {
  var p = payroll.previewShift(shift('j', '2026-03-02', '09:00', '09:00', 0, 1000), job('j', 'none', 1000));
  assert.strictEqual(p.minutes, 1440);
});
test('휴게가 근무시간 이상이면 NON_POSITIVE', function () {
  var v = payroll.validateShift(shift('j', '2026-03-02', '09:00', '10:00', 60, 1000));
  assert.strictEqual(v.ok, false);
  assert.strictEqual(v.errors[0].code, 'NON_POSITIVE');
});
test('2026-02-30 -> BAD_DATE, 시각 오류 -> BAD_TIME', function () {
  var v = payroll.validateShift(shift('j', '2026-02-30', '09:00', '10:00', 0, 1000));
  assert.ok(v.errors.some(function (e) { return e.code === 'BAD_DATE'; }));
  var v2 = payroll.validateShift(shift('j', '2026-02-20', '25:00', '10:00', 0, 1000));
  assert.ok(v2.errors.some(function (e) { return e.code === 'BAD_TIME'; }));
});
test('breakMin 음수·소수 -> BAD_BREAK', function () {
  [-1, 1.5].forEach(function (b) {
    var v = payroll.validateShift(shift('j', '2026-03-02', '09:00', '12:00', b, 1000));
    assert.ok(v.errors.some(function (e) { return e.code === 'BAD_BREAK'; }), String(b));
  });
});
test('날짜 도우미', function () {
  var u = payroll.util;
  assert.strictEqual(u.pad2(5), '05');
  assert.strictEqual(u.toDateStr(2026, 3, 5), '2026-03-05');
  assert.deepStrictEqual(u.parseDate('2026-03-05'), { y: 2026, m: 3, d: 5 });
  assert.strictEqual(u.parseDate('2026-02-30'), null);
  assert.strictEqual(u.parseDate('2024-02-29').d, 29);
  assert.strictEqual(u.parseDate('2026-2-3'), null);
  assert.strictEqual(u.ymOf('2026-03-05'), '2026-03');
  assert.strictEqual(u.addMonths('2026-01', -1), '2025-12');
  assert.strictEqual(u.addMonths('2026-11', 3), '2027-02');
  assert.strictEqual(u.daysInMonth(2026, 2), 28);
  assert.strictEqual(u.daysInMonth(2024, 2), 29);
  assert.strictEqual(u.weekday(2026, 3, 1), 0); // 2026-03-01은 일요일
  assert.strictEqual(u.timeToMin('09:30'), 570);
  assert.ok(isNaN(u.timeToMin('9:30')));
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(u.todayStr()));
});

// ---- 하루 일당 반올림 한 번 ----
test('시급 10,030 x 100분 -> round 16,717 / floor 16,716', function () {
  var j = job('j', 'none', 10030);
  var s = shift('j', '2026-03-02', '09:00', '10:40', 0, 10030);
  var a = payroll.summarize(data([j], [s]), '2026-03');
  assert.strictEqual(find(a, 'j').gross, 16717);
  var b = payroll.summarize(data([j], [s], { rates: {}, rounding: { dailyWage: { mode: 'floor', unit: 1 } } }), '2026-03');
  assert.strictEqual(find(b, 'j').gross, 16716);
});
test('같은 날 같은 알바처 2건(시급 다름)은 합친 분자로 한 번만 반올림', function () {
  var j = job('j', 'none', 10000);
  var s1 = shift('j', '2026-03-02', '09:00', '09:50', 0, 10030); // 50분
  var s2 = shift('j', '2026-03-02', '13:00', '13:50', 0, 10031); // 50분
  var sum = payroll.summarize(data([j], [s1, s2]), '2026-03');
  var exact = (10030 * 50 + 10031 * 50) / 60; // 16717.5
  assert.strictEqual(find(sum, 'j').days.length, 1);
  assert.strictEqual(find(sum, 'j').days[0].gross, Math.round(exact));
  assert.strictEqual(find(sum, 'j').days[0].minutes, 100);
  // 건별로 반올림해 더한 값(8358+8359=16717)과 다름을 확인: 한 번만 반올림하면 16,718
  assert.strictEqual(find(sum, 'j').gross, 16718);
});

// ---- 귀속월 ----
test('2026-01-31 22:00~02:00 근무는 1월에만 집계', function () {
  var j = job('j', 'none', 10000);
  var s = shift('j', '2026-01-31', '22:00', '02:00', 0, 10000);
  var d = data([j], [s]);
  assert.strictEqual(find(payroll.summarize(d, '2026-01'), 'j').minutes, 240);
  assert.strictEqual(payroll.summarize(d, '2026-02').byJob.length, 0);
});

// ---- 알바처 분리 / 일용직 ----
test('같은 날 일용직 알바처 2곳이 각 100,000원 -> 각각 세금 0', function () {
  var ja = job('a', 'daily', 10000), jb = job('b', 'daily', 10000);
  var sum = payroll.summarize(data([ja, jb], [
    shift('a', '2026-03-02', '09:00', '19:00', 0, 10000),
    shift('b', '2026-03-02', '09:00', '19:00', 0, 10000)
  ]), '2026-03');
  assert.strictEqual(item(find(sum, 'a').result, 'incomeTax'), 0);
  assert.strictEqual(item(find(sum, 'b').result, 'incomeTax'), 0);
  assert.strictEqual(sum.total.net, 200000);
});
test('한 알바처만 하루 200,000 -> 1,350 / 135', function () {
  var ja = job('a', 'daily', 20000);
  var sum = payroll.summarize(data([ja], [shift('a', '2026-03-02', '09:00', '19:00', 0, 20000)]), '2026-03');
  assert.strictEqual(item(find(sum, 'a').result, 'incomeTax'), 1350);
  assert.strictEqual(item(find(sum, 'a').result, 'localTax'), 135);
});
test('일용직 월: 하루 200,000 x 2일 -> 2,700 / 270, 하루 결과 합 = byJob.result', function () {
  var ja = job('a', 'daily', 20000);
  var sum = payroll.summarize(data([ja], [
    shift('a', '2026-03-02', '09:00', '19:00', 0, 20000),
    shift('a', '2026-03-03', '09:00', '19:00', 0, 20000)
  ]), '2026-03');
  var jb = find(sum, 'a');
  assert.strictEqual(item(jb.result, 'incomeTax'), 2700);
  assert.strictEqual(item(jb.result, 'localTax'), 270);
  assert.ok(jb.days.every(function (d) { return d.result; }));
  var again = tax.sumResults(jb.days.map(function (d) { return d.result; }));
  assert.strictEqual(again.net, jb.result.net);
  assert.strictEqual(jb.result.net, 397030);
  assert.ok(codes(jb.result).indexOf('DAILY_3MONTHS') >= 0);
  assert.strictEqual(sum.total.taxNational, 2700);
  assert.strictEqual(sum.total.taxLocal, 270);
});

// ---- 월급형 ----
test('biz33: 하루 일당(반올림 후) 합으로 월 한 번 계산, days[i].result 없음', function () {
  var j = job('c', 'biz33', 10320);
  var sum = payroll.summarize(data([j], [
    shift('c', '2026-03-02', '09:00', '14:00', 0, 10320),
    shift('c', '2026-03-09', '09:00', '14:00', 0, 10320)
  ]), '2026-03');
  var b = find(sum, 'c');
  assert.strictEqual(b.gross, 103200);
  assert.strictEqual(item(b.result, 'incomeTax'), 3096);
  assert.strictEqual(item(b.result, 'localTax'), 310);
  assert.strictEqual(b.result.net, 99794);
  assert.ok(b.days.every(function (d) { return d.result === undefined; }));
  assert.strictEqual(b.hours, 10);
});
test('insured: 59시간 -> UNDER_60H / 60시간 -> 없음, unconfirmed=true', function () {
  var j = job('o', 'insured', 10000);
  function mk(totalMin) {
    var list = [], left = totalMin, day = 1;
    while (left > 0) {
      var m = Math.min(660, left); left -= m;
      var h = 9 + Math.floor(m / 60), mm = m % 60;
      list.push(shift('o', '2026-03-' + (day < 10 ? '0' + day : day), '09:00', (h < 10 ? '0' + h : h) + ':' + (mm < 10 ? '0' + mm : mm), 0, 10000));
      day++;
    }
    return payroll.summarize(data([j], list), '2026-03');
  }
  var a = mk(59 * 60), b = mk(60 * 60);
  assert.ok(codes(find(a, 'o').result).indexOf('INSURED_UNDER_60H') >= 0);
  assert.ok(codes(find(b, 'o').result).indexOf('INSURED_UNDER_60H') < 0);
  assert.strictEqual(a.total.unconfirmed, true);
});
test('insured PRD 숫자: 세전 2,156,880', function () {
  var j = job('o', 'insured', 10320);
  var shifts = [];
  for (var d = 1; d <= 20; d++) shifts.push(shift('o', '2026-03-' + (d < 10 ? '0' + d : d), '09:00', '19:00', 0, 10320)); // 200시간
  shifts.push(shift('o', '2026-03-21', '09:00', '18:00', 0, 10320)); // 9시간 = 209시간
  var sum = payroll.summarize(data([j], shifts), '2026-03');
  var b = find(sum, 'o');
  assert.strictEqual(b.gross, 2156880);
  assert.strictEqual(b.result.net, 1957476);
});

// ---- 오류·예외 ----
test('입력 오류 근무는 제외되고 errors에 담기며 나머지는 정상 집계', function () {
  var j = job('j', 'none', 10000);
  var bad = shift('j', '2026-03-03', '09:00', '10:00', 90, 10000);
  var ghost = shift('nope', '2026-03-04', '09:00', '10:00', 0, 10000);
  var ok = shift('j', '2026-03-02', '09:00', '10:00', 0, 10000);
  var sum = payroll.summarize(data([j], [bad, ghost, ok]), '2026-03');
  assert.strictEqual(find(sum, 'j').gross, 10000);
  assert.strictEqual(sum.errors.length, 2);
  assert.strictEqual(sum.errors[0].shiftId, bad.id);
  assert.strictEqual(sum.errors[0].code, 'NON_POSITIVE');
  assert.strictEqual(sum.errors[1].code, 'BAD_JOB');
});
test('근무 없는 알바처는 byJob에 없음', function () {
  var sum = payroll.summarize(data([job('a', 'none', 1000), job('b', 'none', 1000)],
    [shift('a', '2026-03-02', '09:00', '10:00', 0, 1000)]), '2026-03');
  assert.deepStrictEqual(sum.byJob.map(function (x) { return x.jobId; }), ['a']);
});
test('wageSnapshot 없으면 job.hourlyWage 사용, 있으면 시급 변경과 무관', function () {
  var s1 = shift('j', '2026-03-02', '09:00', '10:00', 0);        // 스냅샷 없음
  var s2 = shift('j', '2026-03-03', '09:00', '10:00', 0, 8000);  // 과거 시급 8,000
  var sum = payroll.summarize(data([job('j', 'none', 12000)], [s1, s2]), '2026-03');
  var days = find(sum, 'j').days;
  assert.strictEqual(days[0].gross, 12000);
  assert.strictEqual(days[1].gross, 8000);
  var sum2 = payroll.summarize(data([job('j', 'none', 15000)], [s1, s2]), '2026-03');
  assert.strictEqual(find(sum2, 'j').days[1].gross, 8000); // 시급을 올려도 과거 근무 불변
});
test('settings.rounding 덮어쓰기가 summarize에 반영됨', function () {
  var j = job('j', 'biz33', 10000);
  var s = shift('j', '2026-03-02', '09:00', '10:00', 0, 1234567); // 시급 1,234,567 x 1시간
  var d1 = payroll.summarize(data([j], [s]), '2026-03');
  assert.strictEqual(item(find(d1, 'j').result, 'localTax'), 3704);
  var d2 = payroll.summarize(data([j], [s], { rates: {}, rounding: { localTax: { mode: 'floor', unit: 1 } } }), '2026-03');
  assert.strictEqual(item(find(d2, 'j').result, 'localTax'), 3703);
});

// ---- 저장소 ----
function memStorage(init) {
  var m = {};
  if (init) Object.keys(init).forEach(function (k) { m[k] = init[k]; });
  return {
    m: m,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; }
  };
}

test('store: upsert -> getAll 은 복사본, 첫 쓰기 전엔 저장 없음', function () {
  var mem = memStorage();
  var st = store.createStore(mem);
  assert.strictEqual(mem.getItem('albaLedger'), null);
  var r = st.upsert('jobs', { name: '카페', hourlyWage: 10000, incomeType: 'biz33', payDay: 10, color: '#112233' });
  assert.strictEqual(r.ok, true);
  assert.ok(r.value.id);
  assert.ok(mem.getItem('albaLedger'));
  var list = st.getAll('jobs');
  list[0].name = '바뀜';
  assert.strictEqual(st.getAll('jobs')[0].name, '카페');
  r.value.name = '또바뀜';
  assert.strictEqual(st.getAll('jobs')[0].name, '카페');
  // 같은 id로 교체
  st.upsert('jobs', { id: r.value.id, name: '카페2', hourlyWage: 11000, incomeType: 'biz33', payDay: 5, color: '#112233' });
  assert.strictEqual(st.getAll('jobs').length, 1);
  assert.strictEqual(st.getAll('jobs')[0].name, '카페2');
  assert.strictEqual(st.upsert('nothing', {}).error.code, 'BAD_COLLECTION');
});
test('store: JOB_HAS_SHIFTS 와 cascade 삭제', function () {
  var st = store.createStore(memStorage());
  var j = st.upsert('jobs', { name: 'a', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' }).value;
  st.upsert('shifts', { jobId: j.id, date: '2026-03-02', start: '09:00', end: '10:00', breakMin: 0, wageSnapshot: 1 });
  var r = st.remove('jobs', j.id);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error.code, 'JOB_HAS_SHIFTS');
  assert.strictEqual(st.getAll('jobs').length, 1);
  assert.strictEqual(st.remove('jobs', j.id, { cascade: true }).ok, true);
  assert.strictEqual(st.getAll('jobs').length, 0);
  assert.strictEqual(st.getAll('shifts').length, 0);
  assert.strictEqual(st.remove('jobs', 'x').error.code, 'NOT_FOUND');
});
test('store: 깨진 JSON -> 읽기 전용, 원본 유지, 쓰기 STORE_READONLY', function () {
  var mem = memStorage({ albaLedger: '{깨진' });
  var st = store.createStore(mem);
  assert.strictEqual(st.status().ok, false);
  assert.strictEqual(st.status().readOnly, true);
  assert.strictEqual(st.upsert('jobs', { name: 'x' }).error.code, 'STORE_READONLY');
  assert.strictEqual(st.setSettings({ rates: {} }).error.code, 'STORE_READONLY');
  assert.strictEqual(mem.getItem('albaLedger'), '{깨진');
  assert.strictEqual(st.exportRaw(), '{깨진');
  assert.strictEqual(st.exportJSON(), '{깨진');
});
test('store: 더 높은 schemaVersion 거부(읽기 전용, 원본 유지)', function () {
  var raw = JSON.stringify({ schemaVersion: 99, jobs: [], shifts: [], events: [], txns: [], goals: [], settings: {} });
  var mem = memStorage({ albaLedger: raw });
  var st = store.createStore(mem);
  assert.strictEqual(st.status().ok, false);
  assert.strictEqual(st.upsert('jobs', { name: 'x' }).ok, false);
  assert.strictEqual(mem.getItem('albaLedger'), raw);
  var st2 = store.createStore(memStorage());
  var r = st2.importJSON(raw);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error.code, 'IMPORT_TOO_NEW');
});
test('store: importJSON 모양 오류 거부, 성공 시 백업 키 생성', function () {
  var mem = memStorage();
  var st = store.createStore(mem);
  st.upsert('jobs', { name: 'old', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' });
  assert.strictEqual(st.importJSON('안녕').error.code, 'IMPORT_BAD_JSON');
  assert.strictEqual(st.importJSON('[]').error.code, 'IMPORT_BAD_SHAPE');
  assert.strictEqual(st.importJSON('{"schemaVersion":1,"jobs":[]}').error.code, 'IMPORT_BAD_SHAPE');
  assert.strictEqual(st.getAll('jobs').length, 1); // 실패해도 그대로
  var before = mem.getItem('albaLedger');
  var good = JSON.stringify({ schemaVersion: 1, jobs: [{ id: 'j1', name: 'new' }], shifts: [], events: [], txns: [], goals: [], settings: { rates: {}, rounding: {} }, extraField: 7 });
  var r = st.importJSON(good);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.counts, { jobs: 1, shifts: 0, events: 0, txns: 0, goals: 0 });
  assert.strictEqual(mem.getItem('albaLedger_backup_beforeImport'), before);
  assert.strictEqual(st.getAll('jobs')[0].id, 'j1');
  assert.strictEqual(JSON.parse(st.exportJSON()).extraField, 7); // 모르는 필드 보존
});
test('store: exportJSON -> importJSON 왕복 동일', function () {
  var st = store.createStore(memStorage());
  var j = st.upsert('jobs', { name: '카페', hourlyWage: 10320, incomeType: 'biz33', payDay: 10, color: '#112233' }).value;
  st.upsert('shifts', { jobId: j.id, date: '2026-03-02', start: '09:00', end: '14:00', breakMin: 0, wageSnapshot: 10320 });
  st.upsert('events', { title: '회식', date: '2026-03-05', start: '', end: '', memo: '' });
  st.upsert('txns', { date: '2026-03-05', kind: 'expense', category: '식비', amount: 5000, memo: '', source: 'manual', ref: '' });
  st.upsert('goals', { name: '여행', targetAmount: 1000000, deadline: '' });
  assert.strictEqual(st.setSettings({ rates: { insured: { longTermCare: null } }, rounding: { health: { mode: 'floor', unit: 10 } } }).ok, true);
  var text = st.exportJSON();
  var st2 = store.createStore(memStorage());
  assert.strictEqual(st2.importJSON(text).ok, true);
  assert.deepStrictEqual(st2.getData(), st.getData());
  assert.strictEqual(st2.exportJSON(), text);
});
test('store: 쓰기 실패(setItem throw) -> STORAGE_WRITE_FAILED, 메모리 불변', function () {
  var mem = memStorage();
  var st = store.createStore(mem);
  st.upsert('jobs', { name: 'a', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' });
  mem.setItem = function () { throw new Error('QuotaExceeded'); };
  var r = st.upsert('jobs', { name: 'b', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error.code, 'STORAGE_WRITE_FAILED');
  assert.strictEqual(st.getAll('jobs').length, 1);
  assert.strictEqual(st.remove('jobs', st.getAll('jobs')[0].id).error.code, 'STORAGE_WRITE_FAILED');
  assert.strictEqual(st.getAll('jobs').length, 1);
});
test('store: subscribe 호출·해제', function () {
  var st = store.createStore(memStorage());
  var events = [];
  var off = st.subscribe(function (e) { events.push(e.type); });
  var j = st.upsert('jobs', { name: 'a', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' }).value;
  st.setSettings({ rates: {} });
  st.remove('jobs', j.id);
  assert.deepStrictEqual(events, ['upsert', 'settings', 'remove']);
  off();
  st.upsert('jobs', { name: 'b', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' });
  assert.strictEqual(events.length, 3);
});
test('store: setSettings 검증 실패 -> INVALID_SETTINGS', function () {
  var st = store.createStore(memStorage());
  var r = st.setSettings({ rates: { insured: { pension: 4.75 } } });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error.code, 'INVALID_SETTINGS');
  assert.deepStrictEqual(st.getSettings(), { rates: {}, rounding: {} });
});
test('store: 기본 Alba.store(node)는 저장소 없음 상태로 안전하게 로드', function () {
  assert.strictEqual(typeof store.getData, 'function');
  assert.strictEqual(store.SCHEMA_VERSION, 2);
  assert.ok(store.uid() !== store.uid());
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
if (fail > 0) process.exit(1);
