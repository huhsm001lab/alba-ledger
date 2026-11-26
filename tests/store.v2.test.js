// store.v2.test.js — 스키마 2 마이그레이션·내 정보(profile)·안전장치 (node tests/store.v2.test.js)
'use strict';
var assert = require('assert');
var store = require('../js/store.js');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('통과  ' + name); }
  catch (e) { fail++; console.log('실패  ' + name + '\n      ' + e.message.split('\n')[0]); }
}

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
function clone(x) { return JSON.parse(JSON.stringify(x)); }

var V1 = {
  schemaVersion: 1,
  jobs: [{ id: 'j1', name: '카페', hourlyWage: 10000, incomeType: 'biz33', payDay: 5, color: '#112233' }],
  shifts: [{ id: 's1', jobId: 'j1', date: '2026-03-02', start: '09:00', end: '10:00', breakMin: 0, wageSnapshot: 10000 }],
  events: [{ id: 'e1', title: '회식', date: '2026-03-05', start: '', end: '', memo: '' }],
  txns: [{ id: 't1', date: '2026-03-05', kind: 'expense', category: '식비', amount: 5000, memo: '', source: 'manual', ref: '' }],
  goals: [{ id: 'g1', name: '여행', targetAmount: 1000000, deadline: '' }],
  settings: { rates: { insured: { longTermCare: null } }, rounding: { health: { mode: 'floor', unit: 10 } } },
  extraField: 7
};
var V1RAW = JSON.stringify(V1);
function v2file(profile, extra) {
  var o = clone(V1);
  o.schemaVersion = 2;
  if (profile !== undefined) o.profile = profile;
  if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
  return JSON.stringify(o);
}
var NOW = '2026-11-26T00:00:00.000Z';
function mk(mem, opts) {
  var o = { now: function () { return NOW; } };
  if (opts) Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
  return store.createStore(mem, o);
}

// ---- 마이그레이션 ----
test('v1 읽기: 데이터 보존 + schemaVersion 2 + 기본 profile', function () {
  var st = mk(memStorage({ albaLedger: V1RAW }));
  var expected = clone(V1);
  expected.schemaVersion = 2;
  expected.profile = st.defaultProfile();
  assert.deepStrictEqual(st.getData(), expected);
  assert.strictEqual(st.status().ok, true);
});
test('v1 읽기: 첫 쓰기 전 원본 그대로, 백업 v1 생성', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  mk(mem);
  assert.strictEqual(mem.getItem('albaLedger'), V1RAW);
  assert.strictEqual(mem.getItem('albaLedger_backup_v1'), V1RAW);
});
test('v1 읽기: 첫 쓰기 후 저장본은 v2, 백업은 원본 그대로', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  var st = mk(mem);
  assert.strictEqual(st.upsert('events', { title: 'x', date: '2026-03-06', start: '', end: '', memo: '' }).ok, true);
  var saved = JSON.parse(mem.getItem('albaLedger'));
  assert.strictEqual(saved.schemaVersion, 2);
  assert.ok(saved.profile);
  assert.strictEqual(saved.extraField, 7);
  assert.strictEqual(mem.getItem('albaLedger_backup_v1'), V1RAW);
});
test('v2 읽기: 백업 키가 생기지 않음', function () {
  var mem = memStorage({ albaLedger: v2file(mk(memStorage()).defaultProfile()) });
  mk(mem);
  assert.strictEqual(mem.getItem('albaLedger_backup_v1'), null);
  assert.strictEqual(mem.getItem('albaLedger_backup_v2'), null);
});
test('백업이 마이그레이션보다 먼저 쓰임', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  var seen = null;
  mk(mem, { migrations: { 2: function (d) { seen = mem.getItem('albaLedger_backup_v1'); d.profile = {}; return d; } } });
  assert.ok(seen !== null);
  assert.strictEqual(seen, V1RAW);
});
test('마이그레이션이 오류를 던짐: 읽기 전용, 원본 유지', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  var st = mk(mem, { migrations: { 2: function () { throw new Error('boom'); } } });
  assert.strictEqual(st.status().ok, false);
  assert.strictEqual(st.status().readOnly, true);
  assert.strictEqual(st.status().error.code, 'MIGRATION_FAILED');
  assert.strictEqual(mem.getItem('albaLedger'), V1RAW);
  assert.strictEqual(st.upsert('jobs', { name: 'x' }).error.code, 'STORE_READONLY');
  assert.strictEqual(st.setProfile({ ageBand: '15_29' }).error.code, 'STORE_READONLY');
});
test('마이그레이션이 객체가 아닌 값을 돌려줌: 읽기 전용', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  var st = mk(mem, { migrations: { 2: function () { return 5; } } });
  assert.strictEqual(st.status().readOnly, true);
  assert.strictEqual(mem.getItem('albaLedger'), V1RAW);
});
test('v1 원본의 jobs가 배열이 아님: 읽기 전용, 원본 유지(조용히 []로 바꾸지 않음)', function () {
  var bad = clone(V1); bad.jobs = {};
  var raw = JSON.stringify(bad);
  var mem = memStorage({ albaLedger: raw });
  var st = mk(mem);
  assert.strictEqual(st.status().readOnly, true);
  assert.strictEqual(mem.getItem('albaLedger'), raw);
  assert.strictEqual(st.upsert('jobs', { name: 'x' }).error.code, 'STORE_READONLY');
});
test('마이그레이션 결과의 jobs가 배열이 아님: 읽기 전용', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  var st = mk(mem, { migrations: { 2: function (d) { d.jobs = {}; return d; } } });
  assert.strictEqual(st.status().readOnly, true);
  assert.strictEqual(st.upsert('jobs', { name: 'x' }).error.code, 'STORE_READONLY');
  assert.strictEqual(mem.getItem('albaLedger'), V1RAW);
});
test('마이그레이션 함수가 인자를 바꾼 뒤 던져도 원본·저장본 불변', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  var st = mk(mem, { migrations: { 2: function (d) { d.jobs.length = 0; d.extraField = 'x'; throw new Error('boom'); } } });
  assert.strictEqual(mem.getItem('albaLedger'), V1RAW);
  assert.strictEqual(mem.getItem('albaLedger_backup_v1'), V1RAW);
  assert.strictEqual(st.exportJSON(), V1RAW);
});
test('백업 쓰기 실패: 읽기 전용, 원본 불변, 마이그레이션 호출 안 됨', function () {
  var mem = memStorage({ albaLedger: V1RAW });
  var origSet = mem.setItem;
  mem.setItem = function (k, v) { if (String(k).indexOf('backup') >= 0) throw new Error('quota'); return origSet(k, v); };
  var called = false;
  var st = mk(mem, { migrations: { 2: function (d) { called = true; return d; } } });
  assert.strictEqual(st.status().readOnly, true);
  assert.strictEqual(called, false);
  assert.strictEqual(mem.getItem('albaLedger'), V1RAW);
});
test('importJSON(v1 파일): counts 5개, profile 기본값, 가져오기 전 백업', function () {
  var mem = memStorage();
  var st = mk(mem);
  st.upsert('jobs', { name: 'old', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' });
  var before = mem.getItem('albaLedger');
  var r = st.importJSON(V1RAW);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.counts, { jobs: 1, shifts: 1, events: 1, txns: 1, goals: 1 });
  assert.deepStrictEqual(st.getProfile(), st.defaultProfile());
  assert.strictEqual(mem.getItem('albaLedger_backup_beforeImport'), before);
});
test('importJSON 중 마이그레이션 오류: MIGRATION_FAILED, 현재 데이터 불변', function () {
  var mem = memStorage();
  var st = mk(mem, { migrations: { 2: function () { throw new Error('boom'); } } });
  st.upsert('jobs', { name: 'old', hourlyWage: 1, incomeType: 'none', payDay: 1, color: '#000000' });
  var before = st.getData();
  var rawBefore = mem.getItem('albaLedger');
  var r = st.importJSON(V1RAW);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error.code, 'MIGRATION_FAILED');
  assert.deepStrictEqual(st.getData(), before);
  assert.strictEqual(mem.getItem('albaLedger'), rawBefore);
});

// ---- 가져오기 profile 정리 ----
function importProfile(p) {
  var st = mk(memStorage());
  var r = st.importJSON(v2file(p));
  assert.strictEqual(r.ok, true);
  return st.getProfile();
}
test('가져오기: 틀린 profile 필드만 null, 유효한 값은 유지', function () {
  var p = importProfile({ sido: 'mars', ageBand: '99', smeEmployee: 'yes', singleHousehold: true, monthlyRent: false });
  assert.strictEqual(p.sido, null);
  assert.strictEqual(p.ageBand, null);
  assert.strictEqual(p.smeEmployee, null);
  assert.strictEqual(p.singleHousehold, true);
  assert.strictEqual(p.monthlyRent, false);
});
test('가져오기: sigungu에 상세주소가 있으면 sigungu만 null', function () {
  var p = importProfile({ sido: 'seoul', sigungu: '강남구 12번지' });
  assert.strictEqual(p.sido, 'seoul');
  assert.strictEqual(p.sigungu, null);
});
test('가져오기: 세종의 sigungu는 null', function () {
  assert.strictEqual(importProfile({ sido: 'sejong', sigungu: '세종시' }).sigungu, null);
});
test('가져오기: profile이 문자열/배열이면 기본값', function () {
  var st = mk(memStorage());
  assert.deepStrictEqual(importProfile('문자열'), st.defaultProfile());
  assert.deepStrictEqual(importProfile([]), st.defaultProfile());
});
test('가져오기: 모르는 키 버림, updatedAt 숫자는 null', function () {
  var p = importProfile({ foo: 1, updatedAt: 123 });
  assert.strictEqual(p.foo, undefined);
  assert.strictEqual(p.updatedAt, null);
});
test('가져오기: hiddenSchedule이 틀리면 []', function () {
  assert.deepStrictEqual(importProfile({ hiddenSchedule: ['eitcLate'] }).hiddenSchedule, []);
  assert.deepStrictEqual(importProfile({ hiddenSchedule: ['sys:eitcLate:2026'] }).hiddenSchedule, ['sys:eitcLate:2026']);
});

// ---- 버전 ----
test('스키마 3 / 99: IMPORT_TOO_NEW, 읽기 전용, 원본 불변', function () {
  [3, 99].forEach(function (v) {
    var o = clone(V1); o.schemaVersion = v;
    var raw = JSON.stringify(o);
    var mem = memStorage({ albaLedger: raw });
    var st = mk(mem);
    assert.strictEqual(st.status().readOnly, true);
    assert.strictEqual(mem.getItem('albaLedger'), raw);
    var st2 = mk(memStorage());
    assert.strictEqual(st2.importJSON(raw).error.code, 'IMPORT_TOO_NEW');
  });
});
test('schemaVersion 없음·0·"2": 읽기 전용 / IMPORT_BAD_SHAPE', function () {
  [undefined, 0, '2'].forEach(function (v) {
    var o = clone(V1);
    if (v === undefined) delete o.schemaVersion; else o.schemaVersion = v;
    var raw = JSON.stringify(o);
    var mem = memStorage({ albaLedger: raw });
    assert.strictEqual(mk(mem).status().readOnly, true);
    assert.strictEqual(mem.getItem('albaLedger'), raw);
    assert.strictEqual(mk(memStorage()).importJSON(raw).error.code, 'IMPORT_BAD_SHAPE');
  });
});

// ---- setProfile ----
test('setProfile 정상 저장·updatedAt·알림 1회', function () {
  var st = mk(memStorage());
  var evts = [];
  st.subscribe(function (e) { evts.push(e); });
  var r = st.setProfile({ sido: 'seoul', sigungu: '강남구', ageBand: '15_29', singleHousehold: true });
  assert.strictEqual(r.ok, true);
  var p = st.getProfile();
  assert.strictEqual(p.sido, 'seoul');
  assert.strictEqual(p.sigungu, '강남구');
  assert.strictEqual(p.ageBand, '15_29');
  assert.strictEqual(p.singleHousehold, true);
  assert.strictEqual(p.updatedAt, NOW);
  assert.deepStrictEqual(evts, [{ type: 'profile', collection: 'profile', id: '' }]);
});
test('setProfile 잘못된 값은 INVALID_PROFILE이고 아무것도 저장 안 함(원자적)', function () {
  var bad = [{ sido: 'mars' }, { ageBand: '20대' }, { isStudent: 'true' }, { foo: 1 }, { updatedAt: 'x' }];
  bad.forEach(function (patch) {
    var st = mk(memStorage());
    var evts = 0;
    st.subscribe(function () { evts++; });
    var before = st.getProfile();
    var withGood = clone(patch); withGood.monthlyRent = true;
    var r = st.setProfile(withGood);
    assert.strictEqual(r.ok, false, JSON.stringify(patch));
    assert.strictEqual(r.error.code, 'INVALID_PROFILE');
    assert.deepStrictEqual(st.getProfile(), before);
    assert.strictEqual(evts, 0);
  });
});
test('시·군·구 거부 목록', function () {
  ['강남구 12번지', '서울 1구', 'gangnam', '테헤란로', '가나다라마바사아자차카타파하가나다라마바사구', '<script>구'].forEach(function (v) {
    var st = mk(memStorage());
    var r = st.setProfile({ sido: 'seoul', sigungu: v });
    assert.strictEqual(r.ok, false, v);
    assert.strictEqual(r.error.code, 'INVALID_PROFILE');
    assert.strictEqual(r.error.field, 'sigungu');
  });
});
test('시·군·구 허용 목록', function () {
  var cases = [['강남구', '강남구'], ['수원시 영통구', '수원시 영통구'], [' 고성군 ', '고성군'], ['', null]];
  cases.forEach(function (c) {
    var st = mk(memStorage());
    var r = st.setProfile({ sido: 'gyeonggi', sigungu: c[0] });
    assert.strictEqual(r.ok, true, c[0]);
    assert.strictEqual(st.getProfile().sigungu, c[1]);
  });
});
test('세종은 sigungu 문자열 거부, sido null이면 sigungu 거부', function () {
  var st = mk(memStorage());
  var r = st.setProfile({ sido: 'sejong', sigungu: '세종시' });
  assert.strictEqual(r.error.code, 'INVALID_PROFILE');
  assert.strictEqual(r.error.field, 'sigungu');
  var r2 = st.setProfile({ sigungu: '강남구' });
  assert.strictEqual(r2.error.code, 'INVALID_PROFILE');
  assert.strictEqual(r2.error.field, 'sigungu');
  assert.strictEqual(st.setProfile({ sido: 'sejong' }).ok, true);
});
test('sido 변경 시 sigungu가 null로 초기화', function () {
  var st = mk(memStorage());
  assert.strictEqual(st.setProfile({ sido: 'seoul', sigungu: '강남구' }).ok, true);
  assert.strictEqual(st.setProfile({ sido: 'busan' }).ok, true);
  assert.strictEqual(st.getProfile().sigungu, null);
  assert.strictEqual(st.getProfile().sido, 'busan');
});
test('hiddenSchedule 검증', function () {
  var st = mk(memStorage());
  assert.strictEqual(st.setProfile({ hiddenSchedule: ['sys:eitcLate:2026'] }).ok, true);
  var many = [];
  for (var i = 0; i < 21; i++) many.push('sys:a' + i + ':2026');
  [[1], ['eitcLate'], ['sys:a:2026', 'sys:a:2026'], many].forEach(function (h) {
    var r = st.setProfile({ hiddenSchedule: h });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.error.code, 'INVALID_PROFILE');
    assert.strictEqual(r.error.field, 'hiddenSchedule');
  });
  assert.deepStrictEqual(st.getProfile().hiddenSchedule, ['sys:eitcLate:2026']);
});
test('clearProfile: 기본값으로, 알림', function () {
  var st = mk(memStorage());
  st.setProfile({ sido: 'seoul', hiddenSchedule: ['sys:eitcLate:2026'], monthlyRent: true });
  var evts = [];
  st.subscribe(function (e) { evts.push(e.type); });
  assert.strictEqual(st.clearProfile().ok, true);
  assert.deepStrictEqual(st.getProfile(), st.defaultProfile());
  assert.strictEqual(st.getProfile().updatedAt, null);
  assert.deepStrictEqual(evts, ['profile']);
});
test('읽기 전용에서 setProfile·clearProfile은 STORE_READONLY', function () {
  var st = mk(memStorage({ albaLedger: '{깨진' }));
  assert.strictEqual(st.setProfile({ sido: 'seoul' }).error.code, 'STORE_READONLY');
  assert.strictEqual(st.clearProfile().error.code, 'STORE_READONLY');
});
test('쓰기 실패 후 setProfile: STORAGE_WRITE_FAILED, 메모리 불변', function () {
  var mem = memStorage();
  var st = mk(mem);
  st.setProfile({ sido: 'seoul' });
  mem.setItem = function () { throw new Error('quota'); };
  var r = st.setProfile({ sido: 'busan' });
  assert.strictEqual(r.error.code, 'STORAGE_WRITE_FAILED');
  assert.strictEqual(st.getProfile().sido, 'seoul');
  assert.strictEqual(st.clearProfile().error.code, 'STORAGE_WRITE_FAILED');
  assert.strictEqual(st.getProfile().sido, 'seoul');
});
test('profile은 컬렉션이 아님', function () {
  var st = mk(memStorage());
  assert.deepStrictEqual(st.getAll('profile'), []);
  assert.strictEqual(st.upsert('profile', {}).error.code, 'BAD_COLLECTION');
  assert.strictEqual(st.remove('profile', 'x').error.code, 'BAD_COLLECTION');
});
test('getProfile은 복사본', function () {
  var st = mk(memStorage());
  var p = st.getProfile();
  p.sido = 'seoul'; p.hiddenSchedule.push('x');
  assert.strictEqual(st.getProfile().sido, null);
  assert.deepStrictEqual(st.getProfile().hiddenSchedule, []);
});
test('exportJSON -> importJSON 왕복 동일(profile 포함)', function () {
  var st = mk(memStorage());
  st.upsert('jobs', { name: '카페', hourlyWage: 10320, incomeType: 'biz33', payDay: 10, color: '#112233' });
  st.setProfile({ sido: 'gyeonggi', sigungu: '수원시 영통구', ageBand: '30_34', monthlyRent: true, hiddenSchedule: ['sys:eitcLate:2026'] });
  var text = st.exportJSON();
  assert.ok(JSON.parse(text).profile);
  var st2 = mk(memStorage());
  assert.strictEqual(st2.importJSON(text).ok, true);
  assert.deepStrictEqual(st2.getData(), st.getData());
  assert.strictEqual(st2.exportJSON(), text);
});
test('sys: 문자열은 내보내기에서 hiddenSchedule 안에만 나타남', function () {
  var st = mk(memStorage());
  st.setProfile({ hiddenSchedule: ['sys:eitcLate:2026'] });
  var d = JSON.parse(st.exportJSON());
  var copy = clone(d); copy.profile.hiddenSchedule = [];
  assert.ok(JSON.stringify(copy).indexOf('sys:') < 0);
});
test('상수', function () {
  assert.strictEqual(store.SCHEMA_VERSION, 2);
  assert.strictEqual(store.CURRENT_SCHEMA, undefined);
  assert.strictEqual(store.SIDO.length, 17);
  var codes = {}; store.SIDO.forEach(function (s) { codes[s.code] = true; });
  assert.strictEqual(Object.keys(codes).length, 17);
  assert.strictEqual(store.AGE_BANDS.length, 4);
  assert.strictEqual(store.getProfile().sido, null);
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
if (fail > 0) process.exit(1);
