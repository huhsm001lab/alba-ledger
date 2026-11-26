/*
 * rates.js — 요율·반올림 기본값, 설정 병합/검증, 퍼센트 <-> 정수 변환
 *
 * [출처와 기준연도]
 *  - 기준연도: 2026 (버전 '2026-draft-1')
 *  - 출처: PRD.md 7장(웹 검색 기반 정리: 블로그·세무 서비스 글 위주) — 공식 확인 전의 "초안" 값입니다.
 *  - 요율은 매년 바뀝니다. 국세청 홈택스, 국가법령정보센터, 국민연금공단에서 반드시 재확인하세요.
 *  - 확인되지 않은 값(장기요양보험 요율, 월급제 소득세 간이세액표)은 null(미반영)로 둡니다. 지어내지 않습니다.
 *
 * [규칙] 요율은 분모 100000 기준 정수 분자(4.75% = 4750). 소수(부동소수점) 계산 없음.
 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};

  var DENOM = 100000;

  var defaults = {
    version: '2026-draft-1',
    baseYear: 2026,
    biz33: { incomeTax: 3000 },
    daily: { deduction: 150000, taxRate: 6000, creditKeepRate: 45000, minTax: 1000, employment: 0 },
    localOfIncomeTax: 10000,
    insured: {
      pension: 4750, health: 3595, employment: 900,
      longTermCare: null, incomeTaxRate: null, minHours: 60
    }
  };

  var ROUND_KEYS = ['dailyWage', 'incomeTax', 'localTax', 'pension', 'health', 'employment', 'longTermCare'];
  var defaultRounding = {};
  ROUND_KEYS.forEach(function (k) { defaultRounding[k] = { mode: 'round', unit: 1 }; });

  var fields = [
    { path: 'biz33.incomeTax', label: '3.3% 알바 소득세율', type: 'rate', nullable: false, help: '소득세(국세)율이에요. 기본 3%' },
    { path: 'localOfIncomeTax', label: '지방소득세율(소득세 기준)', type: 'rate', nullable: false, help: '소득세의 10%예요' },
    { path: 'daily.deduction', label: '일용직 하루 공제액', type: 'amount', nullable: false, help: '일당에서 먼저 빼는 금액이에요' },
    { path: 'daily.taxRate', label: '일용직 산출세율', type: 'rate', nullable: false, help: '공제 후 금액에 곱하는 세율이에요' },
    { path: 'daily.creditKeepRate', label: '세액공제 후 남는 비율', type: 'rate', nullable: false, help: '산출세액의 55%를 깎아 주므로 45%가 남아요' },
    { path: 'daily.minTax', label: '소액부징수 기준(원)', type: 'amount', nullable: false, help: '소득세가 이 금액 미만이면 안 떼요' },
    { path: 'daily.employment', label: '일용직 고용보험율', type: 'rate', nullable: false, help: '1단계는 0%예요(부과 여부 미확인)' },
    { path: 'insured.pension', label: '국민연금(내 부담)', type: 'rate', nullable: false, help: '월급에서 내가 내는 몫이에요' },
    { path: 'insured.health', label: '건강보험(내 부담)', type: 'rate', nullable: false, help: '월급에서 내가 내는 몫이에요' },
    { path: 'insured.employment', label: '고용보험(내 부담)', type: 'rate', nullable: false, help: '월급에서 내가 내는 몫이에요' },
    { path: 'insured.longTermCare', label: '장기요양보험(건강보험료 대비)', type: 'rate', nullable: true, help: '확인 전에는 비워 두세요(미반영)' },
    { path: 'insured.incomeTaxRate', label: '월급제 소득세(세전 대비 단순 비율)', type: 'rate', nullable: true, help: '간이세액표는 아직 없어요. 비워 두면 미반영' },
    { path: 'insured.minHours', label: '4대보험 안내 기준 시간(월)', type: 'hours', nullable: false, help: '이 시간 미만이면 가입 대상이 아닐 수 있다고 안내해요' }
  ];

  var roundingFields = [
    { key: 'dailyWage', label: '하루 일당(시급×시간)' },
    { key: 'incomeTax', label: '소득세' },
    { key: 'localTax', label: '지방소득세' },
    { key: 'pension', label: '국민연금' },
    { key: 'health', label: '건강보험' },
    { key: 'employment', label: '고용보험' },
    { key: 'longTermCare', label: '장기요양보험' }
  ];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function isPlain(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }

  // 깊은 병합: base 위에 over를 덮어쓴 새 객체(원본 수정 없음)
  function deepMerge(base, over) {
    var out = clone(base);
    (function walk(target, src) {
      Object.keys(src).forEach(function (k) {
        if (isPlain(src[k]) && isPlain(target[k])) walk(target[k], src[k]);
        else target[k] = isPlain(src[k]) ? clone(src[k]) : src[k];
      });
    })(out, over);
    return out;
  }

  function resolve(settings) {
    var s = isPlain(settings) ? settings : {};
    return {
      rates: deepMerge(defaults, isPlain(s.rates) ? s.rates : {}),
      rounding: deepMerge(defaultRounding, isPlain(s.rounding) ? s.rounding : {})
    };
  }

  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }

  function findField(path) {
    for (var i = 0; i < fields.length; i++) if (fields[i].path === path) return fields[i];
    return null;
  }

  function validate(settings) {
    var errors = [];
    var s = isPlain(settings) ? settings : {};

    function walkRates(obj, prefix) {
      Object.keys(obj).forEach(function (k) {
        var path = prefix ? prefix + '.' + k : k;
        var v = obj[k];
        if (!prefix && (k === 'version' || k === 'baseYear')) return; // 표시용 값은 검사하지 않음
        if (isPlain(v)) { walkRates(v, path); return; }
        var f = findField(path);
        if (!f) { errors.push({ path: path, text: '알 수 없는 설정 항목이에요.' }); return; }
        if (v === null) {
          if (!f.nullable) errors.push({ path: path, text: '이 항목은 비워 둘 수 없어요.' });
          return;
        }
        if (!isInt(v) || v < 0) {
          errors.push({ path: path, text: '0 이상의 정수여야 해요.' });
        } else if (f.type === 'rate' && v > DENOM) {
          errors.push({ path: path, text: '비율은 0%에서 100% 사이여야 해요.' });
        }
      });
    }
    if (s.rates !== undefined) {
      if (!isPlain(s.rates)) errors.push({ path: 'rates', text: '요율 설정 모양이 올바르지 않아요.' });
      else walkRates(s.rates, '');
    }

    if (s.rounding !== undefined) {
      if (!isPlain(s.rounding)) {
        errors.push({ path: 'rounding', text: '반올림 설정 모양이 올바르지 않아요.' });
      } else {
        Object.keys(s.rounding).forEach(function (k) {
          var r = s.rounding[k];
          var p = 'rounding.' + k;
          if (ROUND_KEYS.indexOf(k) < 0) { errors.push({ path: p, text: '알 수 없는 설정 항목이에요.' }); return; }
          if (!isPlain(r)) { errors.push({ path: p, text: '반올림 설정 모양이 올바르지 않아요.' }); return; }
          if (r.mode !== undefined && r.mode !== 'round' && r.mode !== 'floor') {
            errors.push({ path: p + '.mode', text: '방식은 반올림 또는 버림이어야 해요.' });
          }
          if (r.unit !== undefined && r.unit !== 1 && r.unit !== 10) {
            errors.push({ path: p + '.unit', text: '단위는 1원 또는 10원이어야 해요.' });
          }
        });
      }
    }
    return { ok: errors.length === 0, errors: errors };
  }

  // "4.75" -> 4750. 문자열 파싱만 사용(곱셈 금지). 잘못된 값은 undefined, 빈 값은 null.
  function percentToRate(str) {
    var t = String(str === undefined || str === null ? '' : str).trim();
    if (t === '') return null;
    var m = /^(\d+)(?:\.(\d{1,3}))?$/.exec(t);
    if (!m) return undefined;
    var frac = (m[2] || '') + '000';
    var n = parseInt(m[1], 10) * 1000 + parseInt(frac.slice(0, 3), 10);
    return isInt(n) ? n : undefined;
  }

  // 4750 -> "4.75"
  function rateToPercent(n) {
    if (n === null || n === undefined) return '';
    if (!isInt(n) || n < 0) return '';
    var whole = Math.floor(n / 1000);
    var frac = String(n % 1000);
    while (frac.length < 3) frac = '0' + frac;
    frac = frac.replace(/0+$/, '');
    return frac ? whole + '.' + frac : String(whole);
  }

  var api = {
    DENOM: DENOM,
    defaults: defaults,
    defaultRounding: defaultRounding,
    resolve: resolve,
    validate: validate,
    percentToRate: percentToRate,
    rateToPercent: rateToPercent,
    fields: fields,
    roundingFields: roundingFields
  };
  Alba.rates = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
