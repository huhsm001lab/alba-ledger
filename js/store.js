/*
 * store.js — localStorage 저장소(마이그레이션·내보내기/가져오기·내 정보 포함)
 *
 * - 저장 키 하나: 'albaLedger'. 화면 코드는 localStorage를 직접 건드리지 않고 이 모듈만 씁니다.
 * - 오류는 던지지 않고 { ok:false, error:{code, text} }로 돌려줍니다(text는 그대로 보여줄 쉬운 한국어).
 * - 읽기 실패(JSON 깨짐, 버전 문제, 마이그레이션 실패)면 원본을 건드리지 않고 읽기 전용 상태가 됩니다.
 * - 저장은 쓰기 성공 후에만 메모리를 갱신합니다.
 * - 스키마 2: profile(내 정보)이 최상위 객체로 추가됨. 컬렉션이 아니라서 getAll/upsert/remove로는 못 건드립니다.
 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  var rates = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./rates.js') : Alba.rates;
  var allowance = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./allowance.js') : Alba.allowance;   // 용돈 검증(저장 버전은 올리지 않고 settings.allowances 에 보관)

  var KEY = 'albaLedger';
  var CURRENT = 2;
  var COLLECTIONS = ['jobs', 'shifts', 'events', 'txns', 'goals'];

  var SIDO = [
    { code: 'seoul', name: '서울특별시', short: '서울' },
    { code: 'busan', name: '부산광역시', short: '부산' },
    { code: 'daegu', name: '대구광역시', short: '대구' },
    { code: 'incheon', name: '인천광역시', short: '인천' },
    { code: 'gwangju', name: '광주광역시', short: '광주' },
    { code: 'daejeon', name: '대전광역시', short: '대전' },
    { code: 'ulsan', name: '울산광역시', short: '울산' },
    { code: 'sejong', name: '세종특별자치시', short: '세종' },
    { code: 'gyeonggi', name: '경기도', short: '경기' },
    { code: 'gangwon', name: '강원특별자치도', short: '강원' },
    { code: 'chungbuk', name: '충청북도', short: '충북' },
    { code: 'chungnam', name: '충청남도', short: '충남' },
    { code: 'jeonbuk', name: '전북특별자치도', short: '전북' },
    { code: 'jeonnam', name: '전라남도', short: '전남' },
    { code: 'gyeongbuk', name: '경상북도', short: '경북' },
    { code: 'gyeongnam', name: '경상남도', short: '경남' },
    { code: 'jeju', name: '제주특별자치도', short: '제주' }
  ];
  var AGE_BANDS = [
    { value: 'u15', label: '15세 미만' },
    { value: '15_29', label: '15~29세' },
    { value: '30_34', label: '30~34세' },
    { value: '35p', label: '35세 이상' }
  ];
  var BOOL_KEYS = ['isStudent', 'singleHousehold', 'monthlyRent', 'homelessHead', 'smeEmployee', 'hasOtherIncome'];
  var PROFILE_KEYS = ['sido', 'sigungu', 'ageBand'].concat(BOOL_KEYS, ['hiddenSchedule', 'updatedAt']);
  var HIDDEN_RE = /^sys:[A-Za-z0-9]+:\d{4}$/;

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function isPlain(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function fail(code, text) { return { ok: false, error: { code: code, text: text } }; }

  function defaultProfile() {
    return {
      sido: null, sigungu: null, ageBand: null, isStudent: null,
      singleHousehold: null, monthlyRent: null, homelessHead: null,
      smeEmployee: null, hasOtherIncome: null,
      hiddenSchedule: [], updatedAt: null
    };
  }

  // migrations[n]: (n-1) 버전 데이터 -> n 버전 데이터. 필드 추가만(기존 데이터·모르는 필드는 그대로).
  var migrations = {};
  migrations[2] = function (d) { d.profile = defaultProfile(); return d; };

  function isSido(v) { return SIDO.some(function (x) { return x.code === v; }); }
  function isAge(v) { return AGE_BANDS.some(function (x) { return x.value === v; }); }

  // 시·군·구 정리·검사. 반환: { ok:true, value(정리된 문자열 또는 null) } | { ok:false, text }
  function checkSigungu(raw, sido) {
    if (raw === null || raw === undefined) return { ok: true, value: null };
    if (typeof raw !== 'string') return { ok: false, text: '시·군·구는 글자로 입력해 주세요.' };
    var v = raw.replace(/\s+/g, ' ').replace(/^ | $/g, '');
    if (v === '') return { ok: true, value: null };
    if (sido === null || sido === undefined) return { ok: false, text: '시·군·구를 쓰려면 먼저 시·도를 골라 주세요.' };
    if (sido === 'sejong') return { ok: false, text: '세종특별자치시는 시·군·구를 입력하지 않아요.' };
    if (!/^[가-힣]+( [가-힣]+)*$/.test(v)) return { ok: false, text: '시·군·구는 한글로만 입력해 주세요. 상세 주소(번지·건물명)는 쓰지 마세요.' };
    var core = v.replace(/ /g, '');
    if (core.length > 20) return { ok: false, text: '시·군·구가 너무 길어요. 20글자 이하로 입력해 주세요.' };
    if (!/[시군구]$/.test(core)) return { ok: false, text: '시·군·구 이름으로 입력해 주세요. 예: 강남구, 수원시' };
    return { ok: true, value: v };
  }

  function invalid(text, field) {
    var e = { code: 'INVALID_PROFILE', text: text };
    if (field) e.field = field;
    return { ok: false, error: e };
  }

  // 엄격 검증(setProfile용): 하나라도 틀리면 { ok:false, error }, 통과하면 { ok:true, value }
  function validateProfile(p) {
    var out = defaultProfile();
    if (!(p.sido === null || isSido(p.sido))) return invalid('시·도를 목록에서 골라 주세요.', 'sido');
    out.sido = p.sido;
    var sg = checkSigungu(p.sigungu, p.sido);
    if (!sg.ok) return invalid(sg.text, 'sigungu');
    out.sigungu = sg.value;
    if (!(p.ageBand === null || isAge(p.ageBand))) return invalid('나이대를 목록에서 골라 주세요.', 'ageBand');
    out.ageBand = p.ageBand;
    for (var i = 0; i < BOOL_KEYS.length; i++) {
      var b = BOOL_KEYS[i];
      if (!(p[b] === true || p[b] === false || p[b] === null)) return invalid('예·아니오·모름 중에서 골라 주세요.', b);
      out[b] = p[b];
    }
    var h = p.hiddenSchedule;
    if (!Array.isArray(h) || h.length > 20) return invalid('숨긴 일정 목록이 올바르지 않아요.', 'hiddenSchedule');
    for (var j = 0; j < h.length; j++) {
      if (typeof h[j] !== 'string' || !HIDDEN_RE.test(h[j]) || h.indexOf(h[j]) !== j) return invalid('숨긴 일정 목록이 올바르지 않아요.', 'hiddenSchedule');
    }
    out.hiddenSchedule = h.slice();
    out.updatedAt = (typeof p.updatedAt === 'string') ? p.updatedAt : null;
    return { ok: true, value: out };
  }

  // 너그러운 정리(불러오기·로드용): 틀린 칸만 비우고 파일 전체는 거부하지 않는다. 모르는 키는 버린다.
  function sanitizeProfile(raw) {
    var out = defaultProfile();
    if (!isPlain(raw)) return out;
    if (isSido(raw.sido)) out.sido = raw.sido;
    var sg = checkSigungu(raw.sigungu, out.sido);
    out.sigungu = sg.ok ? sg.value : null;
    if (isAge(raw.ageBand)) out.ageBand = raw.ageBand;
    BOOL_KEYS.forEach(function (b) { if (raw[b] === true || raw[b] === false) out[b] = raw[b]; });
    if (Array.isArray(raw.hiddenSchedule)) {
      var ok = raw.hiddenSchedule.every(function (x, i, arr) {
        return typeof x === 'string' && HIDDEN_RE.test(x) && arr.indexOf(x) === i;
      });
      if (ok && raw.hiddenSchedule.length <= 20) out.hiddenSchedule = raw.hiddenSchedule.slice();
    }
    if (typeof raw.updatedAt === 'string') out.updatedAt = raw.updatedAt;
    return out;
  }

  function emptyData() {
    return {
      schemaVersion: CURRENT, jobs: [], shifts: [], events: [], txns: [], goals: [],
      settings: { rates: {}, rounding: {} }, profile: defaultProfile()
    };
  }

  function uid() {
    try {
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch (e) { /* 아래 대체 방식 사용 */ }
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  // 모양을 맞춘다(빠진 컬렉션·settings 채우기, profile 정리). 모르는 필드는 그대로 둔다.
  function normalize(data) {
    COLLECTIONS.forEach(function (c) { if (!Array.isArray(data[c])) data[c] = []; });
    if (!isPlain(data.settings)) data.settings = {};
    if (!isPlain(data.settings.rates)) data.settings.rates = {};
    if (!isPlain(data.settings.rounding)) data.settings.rounding = {};
    if (data.settings.allowances !== undefined && !Array.isArray(data.settings.allowances)) data.settings.allowances = [];   // 있을 때만 모양 확인
    data.profile = sanitizeProfile(data.profile);
    return data;
  }

  // 버전 숫자 확인. 반환: { version } 또는 { error }
  function checkVersion(obj) {
    var v = obj.schemaVersion;
    if (typeof v !== 'number' || Math.floor(v) !== v || v < 1) return { error: { code: 'IMPORT_BAD_SHAPE', text: '데이터 버전 정보가 없거나 올바르지 않아요.' } };
    if (v > CURRENT) return { error: { code: 'IMPORT_TOO_NEW', text: '더 새로운 버전의 앱에서 만든 데이터예요. 앱을 최신으로 바꾼 뒤 다시 시도해 주세요.' } };
    return { version: v };
  }

  // 오래된 버전을 현재 버전까지 올린다. 반환: { data } 또는 { error }
  // 마이그레이션 함수는 복사본을 받는다. 던지거나 이상한 값을 돌려주면 MIGRATION_FAILED.
  function migrateData(obj, migs) {
    var c = checkVersion(obj);
    if (c.error) return c;
    var v = c.version;
    var data = clone(obj);
    var failed = { error: { code: 'MIGRATION_FAILED', text: '데이터를 새 버전으로 바꾸지 못했어요. 원래 데이터는 그대로 두었어요.' } };
    while (v < CURRENT) {
      var fn = migs[v + 1];
      if (typeof fn !== 'function') return failed;
      var out;
      try { out = fn(clone(data)); } catch (e) { return failed; }
      if (!isPlain(out)) return failed;
      v += 1;
      out.schemaVersion = v;
      data = out;
    }
    for (var i = 0; i < COLLECTIONS.length; i++) {
      if (!Array.isArray(data[COLLECTIONS[i]])) return failed;
    }
    return { data: data };
  }

  function createStore(storage, opts) {
    var o = isPlain(opts) ? opts : {};
    var migs = {};
    Object.keys(migrations).forEach(function (k) { migs[k] = migrations[k]; });
    if (isPlain(o.migrations)) Object.keys(o.migrations).forEach(function (k) { migs[k] = o.migrations[k]; });
    function nowStr() {
      try { if (typeof o.now === 'function') return String(o.now()); } catch (e) { /* 아래 기본값 */ }
      return new Date().toISOString();
    }

    var data = emptyData();
    var status = { ok: true, error: null, readOnly: false };
    var listeners = [];

    function setBroken(text, code) {
      status = { ok: false, error: { code: code || 'STORE_READONLY', text: text }, readOnly: true };
    }

    function notify(evt) {
      listeners.slice().forEach(function (fn) { try { fn(evt); } catch (e) { /* 한 구독자의 오류가 다른 곳에 번지지 않게 */ } });
    }

    function rawGet() {
      try { return storage.getItem(KEY); } catch (e) { return undefined; }
    }

    function load() {
      data = emptyData();
      status = { ok: true, error: null, readOnly: false };
      if (!storage) { setBroken('이 브라우저에서는 저장 기능을 쓸 수 없어요. 브라우저 설정에서 저장소 사용이 막혀 있는지 확인해 주세요.'); return; }
      var raw = rawGet();
      if (raw === undefined) { setBroken('저장된 데이터를 읽지 못했어요. 브라우저 데이터를 지우지 말고 다시 시도해 주세요.'); return; }
      if (raw === null) return; // 첫 실행: 빈 데이터로 시작, 첫 쓰기 때 저장
      var obj;
      try { obj = JSON.parse(raw); } catch (e) {
        setBroken('저장된 데이터가 깨져 있어요. 아무것도 지우지 않았어요. [원본 내보내기]로 백업한 뒤 도움을 받으세요.');
        return;
      }
      if (!isPlain(obj)) { setBroken('저장된 데이터 모양이 올바르지 않아요. [원본 내보내기]로 백업해 두세요.'); return; }
      var c = checkVersion(obj);
      if (c.error) {
        setBroken(c.error.code === 'IMPORT_TOO_NEW'
          ? '더 새로운 버전의 앱에서 저장한 데이터예요. 덮어쓰지 않도록 읽기 전용으로 열었어요.'
          : '저장된 데이터의 버전을 확인할 수 없어요. 덮어쓰지 않도록 읽기 전용으로 열었어요.');
        return;
      }
      var origVersion = c.version;
      if (origVersion < CURRENT) {
        // 백업을 먼저 쓴다. 실패하면 바꾸지 않고 읽기 전용으로 둔다.
        try { storage.setItem(KEY + '_backup_v' + origVersion, raw); } catch (e) {
          setBroken('데이터를 새 버전으로 바꾸기 전 백업을 만들지 못했어요. 저장 공간을 확인해 주세요.');
          return;
        }
      }
      for (var ci = 0; ci < COLLECTIONS.length; ci++) {
        if (!Array.isArray(obj[COLLECTIONS[ci]])) {
          setBroken('저장된 데이터의 ' + COLLECTIONS[ci] + ' 목록 모양이 올바르지 않아요. 덮어쓰지 않도록 읽기 전용으로 열었어요. [원본 내보내기]로 백업해 두세요.');
          return;
        }
      }
      var m = migrateData(normalize(clone(obj)), migs);
      if (m.error) {
        setBroken('저장된 데이터를 새 버전으로 바꾸지 못했어요. 덮어쓰지 않도록 읽기 전용으로 열었어요. [원본 내보내기]로 백업해 두세요.', 'MIGRATION_FAILED');
        return;
      }
      data = normalize(m.data);
    }

    function persist(next) {
      if (status.readOnly) return fail('STORE_READONLY', '저장된 데이터를 읽지 못해서 지금은 바꿀 수 없어요. [원본 내보내기]로 백업해 주세요.');
      try { storage.setItem(KEY, JSON.stringify(next)); } catch (e) {
        return fail('STORAGE_WRITE_FAILED', '저장하지 못했어요. 저장 공간이 부족하거나 브라우저가 막고 있을 수 있어요. 데이터 내보내기로 백업해 주세요.');
      }
      data = next;
      return { ok: true };
    }

    function getAll(collection) {
      if (COLLECTIONS.indexOf(collection) < 0) return [];
      return clone(data[collection]);
    }

    function upsert(collection, obj) {
      if (COLLECTIONS.indexOf(collection) < 0) return fail('BAD_COLLECTION', '알 수 없는 저장 종류예요.');
      if (!isPlain(obj)) return fail('IMPORT_BAD_SHAPE', '저장할 내용의 모양이 올바르지 않아요.');
      if (status.readOnly) return persist(data);
      var value = clone(obj);
      if (typeof value.id !== 'string' || value.id === '') value.id = uid();
      var next = clone(data);
      var list = next[collection];
      var idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === value.id) { idx = i; break; }
      if (idx >= 0) list[idx] = value; else list.push(value);
      var r = persist(next);
      if (!r.ok) return r;
      notify({ type: 'upsert', collection: collection, id: value.id });
      return { ok: true, value: clone(value) };
    }

    function remove(collection, id, opts2) {
      if (COLLECTIONS.indexOf(collection) < 0) return fail('BAD_COLLECTION', '알 수 없는 저장 종류예요.');
      if (status.readOnly) return persist(data);
      var next = clone(data);
      var list = next[collection];
      var idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
      if (idx < 0) return fail('NOT_FOUND', '지우려는 항목을 찾지 못했어요.');
      if (collection === 'jobs') {
        var has = next.shifts.some(function (s) { return s.jobId === id; });
        if (has && !(opts2 && opts2.cascade === true)) {
          return fail('JOB_HAS_SHIFTS', '이 알바처에 근무기록이 남아 있어요. 근무기록도 함께 지울지 확인해 주세요.');
        }
        if (has) next.shifts = next.shifts.filter(function (s) { return s.jobId !== id; });
      }
      list.splice(idx, 1);
      var r = persist(next);
      if (!r.ok) return r;
      notify({ type: 'remove', collection: collection, id: id });
      return { ok: true };
    }

    function getSettings() { return clone(data.settings); }

    function setSettings(patch) {
      if (!isPlain(patch)) return fail('INVALID_SETTINGS', '설정 모양이 올바르지 않아요.');
      if (status.readOnly) return persist(data);
      var check = rates.validate({ rates: patch.rates, rounding: patch.rounding });
      if (!check.ok) return fail('INVALID_SETTINGS', check.errors[0].text);
      var next = clone(data);
      if (patch.rates !== undefined) next.settings.rates = clone(patch.rates);
      if (patch.rounding !== undefined) next.settings.rounding = clone(patch.rounding);
      var r = persist(next);
      if (!r.ok) return r;
      notify({ type: 'settings', collection: 'settings', id: '' });
      return { ok: true };
    }

    // ---- 용돈(settings.allowances): 알바처와 별개인 소득원. 세금·혜택 판정에는 쓰이지 않아요 ----
    function getAllowances() { return Array.isArray(data.settings.allowances) ? clone(data.settings.allowances) : []; }

    function setAllowances(list) {
      if (!Array.isArray(list)) return fail('INVALID_ALLOWANCE', '용돈 목록 모양이 올바르지 않아요.');
      if (list.length > allowance.MAX_ALLOWANCES) return fail('INVALID_ALLOWANCE', '용돈은 최대 ' + allowance.MAX_ALLOWANCES + '개까지 등록할 수 있어요.');
      var copy = [], seen = {};
      for (var i = 0; i < list.length; i++) {
        var v = allowance.validate(list[i]);
        if (!v.ok) return { ok: false, error: { code: 'INVALID_ALLOWANCE', text: v.text, field: v.field } };
        var item = clone(list[i]);
        item.name = item.name.trim();
        if (typeof item.id !== 'string' || item.id === '' || seen[item.id]) item.id = uid();
        seen[item.id] = true;
        if (item.active !== false) item.active = true;
        copy.push(item);
      }
      if (status.readOnly) return persist(data);
      var next = clone(data);
      next.settings.allowances = copy;
      var r = persist(next);
      if (!r.ok) return r;
      notify({ type: 'settings', collection: 'settings', id: '' });
      return { ok: true, value: clone(copy) };
    }

    // ---- 내 정보(profile) ----
    function getProfile() { return clone(data.profile); }

    function setProfile(patch) {
      if (!isPlain(patch)) return invalid('내 정보 모양이 올바르지 않아요.');
      if (status.readOnly) return persist(data);
      var keys = Object.keys(patch);
      for (var i = 0; i < keys.length; i++) {
        if (PROFILE_KEYS.indexOf(keys[i]) < 0) return invalid('알 수 없는 항목이에요.', keys[i]);
        if (keys[i] === 'updatedAt') return invalid('이 값은 직접 바꿀 수 없어요.', 'updatedAt');
      }
      var cur = data.profile;
      var merged = clone(cur);
      keys.forEach(function (k) { merged[k] = clone(patch[k]); });
      // 시·도를 바꾸면서 시·군·구를 안 주면 시·군·구는 비운다
      if (patch.sido !== undefined && patch.sido !== cur.sido && patch.sigungu === undefined) merged.sigungu = null;
      var v = validateProfile(merged);
      if (!v.ok) return v;
      v.value.updatedAt = nowStr();
      var next = clone(data);
      next.profile = v.value;
      var r = persist(next);
      if (!r.ok) return r;
      notify({ type: 'profile', collection: 'profile', id: '' });
      return { ok: true, value: clone(data.profile) };
    }

    function clearProfile() {
      if (status.readOnly) return persist(data);
      var next = clone(data);
      next.profile = defaultProfile();
      var r = persist(next);
      if (!r.ok) return r;
      notify({ type: 'profile', collection: 'profile', id: '' });
      return { ok: true };
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    }

    function exportRaw() {
      var raw = rawGet();
      return typeof raw === 'string' ? raw : '';
    }

    function exportJSON() {
      if (status.readOnly) return exportRaw();
      return JSON.stringify(data, null, 2);
    }

    function importJSON(text) {
      if (status.readOnly) return fail('STORE_READONLY', '저장된 데이터를 읽지 못해서 지금은 가져올 수 없어요. 먼저 [원본 내보내기]로 백업해 주세요.');
      var obj;
      try { obj = JSON.parse(text); } catch (e) { return fail('IMPORT_BAD_JSON', '파일 내용을 읽을 수 없어요. 이 앱에서 내보낸 파일이 맞는지 확인해 주세요.'); }
      if (!isPlain(obj)) return fail('IMPORT_BAD_SHAPE', '파일 모양이 이 앱의 데이터와 달라요.');
      for (var i = 0; i < COLLECTIONS.length; i++) {
        if (!Array.isArray(obj[COLLECTIONS[i]])) return fail('IMPORT_BAD_SHAPE', '파일 모양이 이 앱의 데이터와 달라요.(' + COLLECTIONS[i] + ' 목록이 없어요)');
      }
      if (obj.settings !== undefined && !isPlain(obj.settings)) return fail('IMPORT_BAD_SHAPE', '파일의 설정 모양이 올바르지 않아요.');
      var m = migrateData(normalize(clone(obj)), migs);
      if (m.error) return fail(m.error.code, m.error.text);
      var next = normalize(m.data);
      // 바꾸기 직전 현재 데이터를 백업
      try {
        var cur = rawGet();
        storage.setItem(KEY + '_backup_beforeImport', typeof cur === 'string' ? cur : JSON.stringify(data));
      } catch (e) {
        return fail('STORAGE_WRITE_FAILED', '가져오기 전 백업을 만들지 못했어요. 저장 공간을 확인해 주세요. 현재 데이터는 그대로예요.');
      }
      var r = persist(next);
      if (!r.ok) return r;
      notify({ type: 'import', collection: '', id: '' });
      var counts = {};
      COLLECTIONS.forEach(function (c) { counts[c] = data[c].length; });
      return { ok: true, counts: counts };
    }

    // 다른 탭에서 바뀌었을 때 다시 읽기
    function reload() {
      load();
      notify({ type: 'external', collection: '', id: '' });
    }

    load();

    return {
      status: function () { return clone(status); },
      getData: function () { return clone(data); },
      getAll: getAll,
      upsert: upsert,
      remove: remove,
      getSettings: getSettings,
      setSettings: setSettings,
      getAllowances: getAllowances,
      setAllowances: setAllowances,
      getProfile: getProfile,
      setProfile: setProfile,
      clearProfile: clearProfile,
      defaultProfile: defaultProfile,
      SIDO: clone(SIDO),
      AGE_BANDS: clone(AGE_BANDS),
      subscribe: subscribe,
      exportJSON: exportJSON,
      exportRaw: exportRaw,
      importJSON: importJSON,
      uid: uid,
      reload: reload,
      SCHEMA_VERSION: CURRENT,
      KEY: KEY
    };
  }

  // 기본 저장소: 브라우저에서만 window.localStorage 사용(node에서는 접근하지 않음)
  var storage = null;
  if (typeof window !== 'undefined') {
    try { storage = window.localStorage || null; } catch (e) { storage = null; }
  }
  var api = createStore(storage);
  api.createStore = createStore;

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', function (e) {
      if (e && (e.key === KEY || e.key === null)) api.reload();
    });
  }

  Alba.store = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
