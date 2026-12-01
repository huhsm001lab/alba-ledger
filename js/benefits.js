/*
 * benefits.js — 혜택 판정 엔진 + 신고·신청 일정 파생 (순수 함수, 화면·저장소를 모릅니다)
 *
 * 데이터는 benefitsData.js(규칙·문구)와 인자로 받은 data/profile만 읽습니다.
 * 판정은 '가능성' 표현만 냅니다. 상태 우선순위: unlikely > unknown > check > maybe.
 * 판정 문구와 고정 안내문은 이 모듈에서만 만들고, 화면은 그대로 출력합니다.
 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  var isNode = (typeof require === 'function' && typeof module !== 'undefined');
  var payroll = isNode ? require('./payroll.js') : Alba.payroll;
  var yearly = isNode ? require('./yearly.js') : Alba.yearly;
  var D = isNode ? require('./benefitsData.js') : Alba.benefitsData;

  var util = payroll.util;
  var OPS = ['eq', 'lt', 'lte', 'gte', 'in', 'hasIncomeType'];
  var ONFAILS = ['unlikely', 'check'];
  var FACT_NAMES = [
    'ageBand', 'isStudent', 'singleHousehold', 'monthlyRent', 'homelessHead', 'smeEmployee', 'hasOtherIncome',
    'incomeYear', 'incomeUpper', 'incomeTypes', 'biz33National', 'hasWageIncome', 'hasInsuredIncome', 'dailyOnly'
  ];
  var PROFILE_FACTS = ['ageBand', 'isStudent', 'singleHousehold', 'monthlyRent', 'homelessHead', 'smeEmployee', 'hasOtherIncome'];
  var INCOME_TYPE_ORDER = ['biz33', 'daily', 'insured', 'none'];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function isDateStr(s) { return typeof s === 'string' && util.parseDate(s) !== null; }

  // ---------- 날짜 ----------
  function daysBetween(fromStr, toStr) {
    var a = util.parseDate(fromStr), b = util.parseDate(toStr);
    if (!a || !b) return NaN;
    var ms = Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d);
    return Math.round(ms / 86400000);
  }

  function dateText(str) {
    var p = util.parseDate(str);
    return p ? p.m + '월 ' + p.d + '일' : '';
  }

  // ---------- 사실값 ----------
  function buildFacts(data, profile, year) {
    var facts = {};
    var p = (profile && typeof profile === 'object') ? profile : {};
    PROFILE_FACTS.forEach(function (k) {
      facts[k] = (p[k] === undefined) ? null : p[k];
    });
    facts.incomeYear = year;
    var s = yearly.summarize(data, year);
    if (s.monthsWithData.length === 0) {
      facts.incomeUpper = null;
      facts.incomeTypes = null;
      facts.biz33National = null;
      facts.hasWageIncome = null;
      facts.hasInsuredIncome = null;
      facts.dailyOnly = null;
      return facts;
    }
    var t = s.byIncomeType;
    facts.incomeUpper = s.incomeUpper;
    facts.incomeTypes = INCOME_TYPE_ORDER.filter(function (k) { return t[k].gross > 0; });
    facts.biz33National = t.biz33.national;
    facts.hasWageIncome = t.daily.gross > 0 || t.insured.gross > 0;
    facts.hasInsuredIncome = t.insured.gross > 0;
    facts.dailyOnly = facts.incomeTypes.length > 0 && facts.incomeTypes.every(function (k) { return k === 'daily'; });
    return facts;
  }

  // ---------- 판정 ----------
  function compare(op, actual, value) {
    switch (op) {
      case 'eq': return actual === value;
      case 'lt': return typeof actual === 'number' && actual < value;
      case 'lte': return typeof actual === 'number' && actual <= value;
      case 'gte': return typeof actual === 'number' && actual >= value;
      case 'in': return Array.isArray(value) && value.indexOf(actual) >= 0;
      case 'hasIncomeType': return Array.isArray(actual) && actual.indexOf(value) >= 0;
      default: return false;
    }
  }

  function addMissing(missing, fact, text) {
    for (var i = 0; i < missing.length; i++) if (missing[i].text === text) return;
    missing.push({ fact: fact, text: text });
  }

  function runConditions(list, facts, acc) {
    list.forEach(function (c) {
      var actual = facts[c.fact];
      if (actual === null || actual === undefined) {
        addMissing(acc.missing, c.fact, c.missingText);
        return;
      }
      if (compare(c.op, actual, c.value)) {
        acc.reasons.push({ ok: true, text: c.reasonPass });
        if (Array.isArray(c.then)) runConditions(c.then, facts, acc);
      } else {
        acc.reasons.push({ ok: false, text: c.reasonFail });
        acc.failed.push(c.onFail);
      }
    });
  }

  function evaluate(rule, facts, today) {
    var f = facts || {};
    var t = isDateStr(today) ? today : util.todayStr();
    var acc = { reasons: [], missing: [], failed: [] };
    runConditions(rule.conditions || [], f, acc);

    var stale = t > rule.reviewBy;
    var status;
    if (acc.failed.indexOf('unlikely') >= 0) status = 'unlikely';
    else if (acc.missing.length > 0) status = 'unknown';
    else if (acc.failed.indexOf('check') >= 0) status = 'check';
    else status = 'maybe';

    var caps = [];
    if (status === 'maybe') {
      if (rule.sourceType === 'unofficial') {
        caps.push('unofficial');
        acc.reasons.push({ ok: false, text: '공식 기관 자료가 아니어서 공식 자료로 확인이 필요해요.' });
      }
      if (stale) {
        caps.push('stale');
        acc.reasons.push({ ok: false, text: '자료 확인 기한이 지나 최신 기준과 다를 수 있어요.' });
      }
      if (f.incomeYear !== rule.incomeYear) {
        caps.push('year');
        acc.reasons.push({ ok: false, text: '이 기준은 ' + rule.incomeYear + '년 소득 기준이라 앱의 ' + f.incomeYear + '년 기록과 연도가 달라요.' });
      }
      if (caps.length > 0) status = 'check';
    }

    return {
      id: rule.id,
      status: status,
      reasons: acc.reasons,
      missing: acc.missing,
      toVerify: (rule.toVerify || []).slice(),
      stale: stale,
      sourceType: rule.sourceType,
      caps: caps
    };
  }

  function buildCard(rule, res) {
    return {
      id: rule.id, title: rule.title, plain: rule.plain,
      status: res.status, statusLabel: D.STATUS_LABEL[res.status],
      reasons: res.reasons, missing: res.missing, toVerify: res.toVerify,
      stale: res.stale, caps: res.caps,
      sourceType: rule.sourceType, sourceLabel: D.SOURCE_LABEL[rule.sourceType],
      sourceUrls: rule.sourceUrls.slice(),
      baseYear: rule.baseYear, incomeYear: rule.incomeYear, checkedAt: rule.checkedAt, reviewBy: rule.reviewBy,
      applyInfo: rule.applyInfo || '',
      maxAmountText: rule.maxAmountText === undefined ? null : rule.maxAmountText,
      maxAmountDetail: rule.maxAmountDetail || null,
      amountNote: D.AMOUNT_NOTE
    };
  }

  // 규칙 목록을 받아 카드로 만든다(테스트에서 임시 규칙을 넣어 보려고 공개).
  function evaluateRules(rules, data, profile, today) {
    var t = isDateStr(today) ? today : util.todayStr();
    var year = Number(t.slice(0, 4));
    var facts = buildFacts(data, profile, year);
    var cards = [];
    rules.forEach(function (rule) {
      if (!Array.isArray(rule.sourceUrls) || rule.sourceUrls.length === 0) return; // 출처 없는 규칙은 보이지 않음
      cards.push({ idx: cards.length, card: buildCard(rule, evaluate(rule, facts, t)) });
    });
    cards.sort(function (a, b) {
      var d = D.STATUS_ORDER.indexOf(a.card.status) - D.STATUS_ORDER.indexOf(b.card.status);
      return d !== 0 ? d : a.idx - b.idx;
    });
    return {
      year: year, today: t,
      cards: cards.map(function (x) { return x.card; }),
      footer: D.FOOTER, incomeLimitNote: D.INCOME_LIMIT_NOTE, localSupportNote: D.LOCAL_SUPPORT_NOTE,
      facts: facts
    };
  }

  function evaluateAll(data, profile, today) {
    return evaluateRules(D.RULES, data, profile, today);
  }

  // ---------- 일정 ----------
  function buildEvent(sc, today, hiddenIds) {
    var daysLeft = daysBetween(today, sc.end);
    var state = today < sc.start ? 'upcoming' : (today <= sc.end ? 'open' : 'closed');
    var daysText = daysLeft === 0 ? '오늘이 마감일이에요'
      : (daysLeft > 0 ? '마감까지 ' + daysLeft + '일 남았어요' : '마감이 지났어요');
    var id = 'sys:' + sc.id + ':' + sc.year;
    return {
      id: id, readonly: true, derived: true,
      title: sc.deadlineTitle,
      date: sc.end, start: '', end: '', memo: sc.note,
      scheduleId: sc.id, ruleId: sc.ruleId, year: sc.year,
      periodText: (sc.startText || dateText(sc.start)) + '~' + dateText(sc.end),
      endText: sc.endText,
      daysLeft: daysLeft, state: state, daysText: daysText,
      sourceType: sc.sourceType, sourceUrls: sc.sourceUrls.slice(),
      hidden: hiddenIds.indexOf(id) >= 0
    };
  }

  function normHidden(h) { return Array.isArray(h) ? h.slice() : []; }

  function scheduleEvents(ym, today, hiddenIds) {
    var t = isDateStr(today) ? today : util.todayStr();
    var hid = normHidden(hiddenIds);
    var out = [];
    D.SCHEDULE.forEach(function (sc) {
      if (sc.end.slice(0, 7) !== ym) return;
      var e = buildEvent(sc, t, hid);
      if (e.hidden) return;
      delete e.hidden;
      delete e.year;
      out.push(e);
    });
    return out;
  }

  function scheduleList(today, hiddenIds) {
    var t = isDateStr(today) ? today : util.todayStr();
    var hid = normHidden(hiddenIds);
    var list = D.SCHEDULE.map(function (sc, i) { return { e: buildEvent(sc, t, hid), i: i }; });
    list.sort(function (a, b) {
      var ac = a.e.state === 'closed', bc = b.e.state === 'closed';
      if (ac !== bc) return ac ? 1 : -1;
      if (!ac) { if (a.e.date !== b.e.date) return a.e.date < b.e.date ? -1 : 1; }
      else if (a.e.date !== b.e.date) return a.e.date < b.e.date ? 1 : -1;
      return a.i - b.i;
    });
    return list.map(function (x) { return x.e; });
  }

  // ---------- 지방세 설명 ----------
  function localTaxText(profile) {
    var p = (profile && typeof profile === 'object') ? profile : {};
    var names = { seoul: '서울', busan: '부산', daegu: '대구', incheon: '인천', gwangju: '광주',
      daejeon: '대전', ulsan: '울산', sejong: '세종', gyeonggi: '경기', gangwon: '강원',
      chungbuk: '충북', chungnam: '충남', jeonbuk: '전북', jeonnam: '전남', gyeongbuk: '경북',
      gyeongnam: '경남', jeju: '제주' };
    var sidoName = (typeof p.sido === 'string' && names[p.sido]) ? names[p.sido] : null;
    var sg = (typeof p.sigungu === 'string' && p.sigungu !== '') ? p.sigungu : null;
    var place = null;
    if (p.sido === 'sejong') place = '세종';
    else if (sg !== null) place = sidoName ? sidoName + ' ' + sg : sg;
    else place = sidoName;
    if (place === null) return '사는 곳을 입력하면 지방세가 어디로 가는지 알려 드려요. 원칙적으로 사는 곳 지자체로 가요(회사 소재지로 처리되는 경우도 있어요).';
    var code = place.charCodeAt(place.length - 1);
    var josa = '로';
    if (code >= 0xAC00 && code <= 0xD7A3) { var jong = (code - 0xAC00) % 28; josa = (jong === 0 || jong === 8) ? '로' : '으로'; }
    return '원칙적으로 ' + place + josa + ' 가요(회사 소재지로 처리되는 경우도 있어요)';
  }

  // ---------- 데이터 점검 ----------
  function validateRules(rules) {
    var errors = [];
    var ids = {};
    function err(id, text) { errors.push({ id: id, text: text }); }
    function checkConds(id, list, where) {
      if (!Array.isArray(list) || list.length === 0) { err(id, where + ': 조건이 비어 있어요.'); return; }
      list.forEach(function (c, i) {
        var w = where + '[' + i + ']';
        if (FACT_NAMES.indexOf(c.fact) < 0) err(id, w + ': 알 수 없는 fact ' + c.fact);
        if (OPS.indexOf(c.op) < 0) err(id, w + ': 알 수 없는 op ' + c.op);
        if (ONFAILS.indexOf(c.onFail) < 0) err(id, w + ': 알 수 없는 onFail ' + c.onFail);
        ['reasonPass', 'reasonFail', 'missingText'].forEach(function (k) {
          if (typeof c[k] !== 'string' || c[k] === '') err(id, w + ': ' + k + ' 문구가 없어요.');
        });
        if (c.then !== undefined) checkConds(id, c.then, w + '.then');
      });
    }
    (rules || []).forEach(function (r) {
      var id = r && r.id;
      if (typeof id !== 'string' || id === '') { err('(없음)', 'id가 없어요.'); return; }
      if (ids[id]) err(id, 'id가 중복돼요.');
      ids[id] = true;
      ['title', 'plain', 'checkedAt', 'reviewBy'].forEach(function (k) {
        if (typeof r[k] !== 'string' || r[k] === '') err(id, k + '가 없어요.');
      });
      if (r.sourceType !== 'official' && r.sourceType !== 'unofficial') err(id, 'sourceType이 올바르지 않아요.');
      if (!isInt(r.baseYear)) err(id, 'baseYear가 정수가 아니에요.');
      if (!isInt(r.incomeYear)) err(id, 'incomeYear가 정수가 아니에요.');
      if (!isDateStr(r.checkedAt)) err(id, 'checkedAt 날짜 형식이 올바르지 않아요.');
      if (!isDateStr(r.reviewBy)) err(id, 'reviewBy 날짜 형식이 올바르지 않아요.');
      if (!Array.isArray(r.sourceUrls) || r.sourceUrls.length === 0) err(id, 'sourceUrls가 비어 있어요.');
      else r.sourceUrls.forEach(function (u) { if (typeof u !== 'string' || u.indexOf('https://') !== 0) err(id, 'sourceUrls는 https://로 시작해야 해요.'); });
      if (!Array.isArray(r.toVerify)) err(id, 'toVerify가 배열이 아니에요.');
      checkConds(id, r.conditions, 'conditions');
    });
    return { ok: errors.length === 0, errors: errors };
  }

  var api = {
    STATUS_LABEL: D.STATUS_LABEL, STATUS_ORDER: D.STATUS_ORDER, FOOTER: D.FOOTER,
    INCOME_LIMIT_NOTE: D.INCOME_LIMIT_NOTE, LOCAL_SUPPORT_NOTE: D.LOCAL_SUPPORT_NOTE,
    NEXT_YEAR_NOTE: D.NEXT_YEAR_NOTE, AMOUNT_NOTE: D.AMOUNT_NOTE, SOURCE_LABEL: D.SOURCE_LABEL,
    TAX_DISCLAIMER: D.TAX_DISCLAIMER, PROFILE_FIELDS: D.PROFILE_FIELDS,
    buildFacts: buildFacts,
    evaluate: evaluate,
    evaluateAll: evaluateAll,
    evaluateRules: evaluateRules,
    scheduleEvents: scheduleEvents,
    scheduleList: scheduleList,
    localTaxText: localTaxText,
    daysBetween: daysBetween,
    validateRules: validateRules
  };
  void clone;
  Alba.benefits = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
