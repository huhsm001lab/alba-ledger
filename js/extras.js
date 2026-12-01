/* 알바처별 '추가 보험료(직접 입력)' 계산·검증 (Alba.extras)
   - 3.3%인데 고용보험이 따로 빠지는 경우, 지역가입자 보험료를 따로 내는 경우처럼 앱이 모르는 공제를 사용자가 직접 적어요.
   - 앱은 요율을 지어내지 않아요. 입력한 값을 그대로 쓰고 '사용자 입력'으로 표시해요.
   - 결과는 세금 계산 결과(result.items)에 섞지 않고 따로 계산해요(국세·지방세·4대보험 합계가 깨지지 않게).
   - 입력 범위(0 초과 100 미만 %, 1억 원 이하)는 입력 실수를 막기 위한 값이고 제도 수치가 아니에요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};

  var MAX_EXTRAS = 5;
  var MAX_FIXED = 100000000;
  // 계좌번호·주민번호처럼 긴 숫자 덩어리는 이름 칸에 못 쓰게 막아요
  var PRIVATE_RE = /\d{6}[-\s]?\d{7}|\d{10,}|\d{2,4}-\d{2,6}-\d{4,8}/;

  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }

  // 퍼센트(소수 둘째 자리까지) -> 0.01% 단위 정수. 잘못되면 NaN
  function toBp(value) {
    var n = typeof value === 'string' ? Number(value.trim()) : value;
    if (typeof n !== 'number' || !isFinite(n) || n <= 0 || n >= 100) return NaN;
    var bp = Math.round(n * 100);
    return Math.abs(bp / 100 - n) < 1e-9 ? bp : NaN;
  }

  function validateExtra(x) {
    if (!x || typeof x !== 'object') return { ok: false, field: 'label', text: '항목 모양이 올바르지 않아요.' };
    var label = typeof x.label === 'string' ? x.label.trim() : '';
    if (label.length < 1 || label.length > 20) return { ok: false, field: 'label', text: '이름은 1~20자로 적어 주세요.' };
    if (PRIVATE_RE.test(label)) return { ok: false, field: 'label', text: '계좌번호·주민등록번호처럼 보이는 숫자는 이름에 쓸 수 없어요.' };
    if (x.mode === 'rate') {
      if (isNaN(toBp(x.value))) return { ok: false, field: 'value', text: '퍼센트는 0보다 크고 100보다 작게, 소수 둘째 자리까지만 적어 주세요.' };
    } else if (x.mode === 'fixed') {
      var v = typeof x.value === 'string' ? Number(x.value.replace(/,/g, '').trim()) : x.value;
      if (!isInt(v) || v < 0 || v > MAX_FIXED) return { ok: false, field: 'value', text: '금액은 0원 이상 1억 원 이하의 정수로 적어 주세요.' };
    } else return { ok: false, field: 'mode', text: '퍼센트(%)나 매달 금액(원) 중에서 골라 주세요.' };
    return { ok: true };
  }

  // job.extraDeductions 를 월 세전 금액(gross)에 적용해요. 잘못된 항목은 amount:null(= '미입력'), 합계에는 넣지 않아요.
  function compute(job, gross) {
    var list = job && Array.isArray(job.extraDeductions) ? job.extraDeductions.slice(0, MAX_EXTRAS) : [];
    var items = [], total = 0, invalid = false;
    list.forEach(function (x, i) {
      var v = validateExtra(x), amount = null;
      if (v.ok) {
        if (x.mode === 'rate') amount = Math.floor(gross * toBp(x.value) / 10000);
        else amount = typeof x.value === 'string' ? Number(x.value.replace(/,/g, '').trim()) : x.value;
        total += amount;
      } else invalid = true;
      items.push({
        key: 'extra:' + (x && x.id ? x.id : i), id: x && x.id ? x.id : String(i),
        label: x && typeof x.label === 'string' ? x.label.trim() : '', amount: amount,
        kind: 'userInput', source: 'user', mode: x && x.mode, value: x && x.value
      });
    });
    return { items: items, total: total, invalid: invalid, exceedsGross: total > gross };
  }

  var api = { MAX_EXTRAS: MAX_EXTRAS, MAX_FIXED: MAX_FIXED, validateExtra: validateExtra, compute: compute, toBp: toBp };
  Alba.extras = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
