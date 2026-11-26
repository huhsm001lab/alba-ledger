/*
 * yearly.js — 연간 세금·소득 집계 (순수 함수, 저장소를 모릅니다)
 *
 * payroll.summarize(data, 'YYYY-MM')를 1~12월 12번 호출해 합산합니다.
 * - 국세·지방세만 합산합니다(4대보험료는 세금이 아니라서 제외).
 * - 소득세/지방소득세 항목이 null(미반영)이면 해당 유형을 '미반영'으로 표시할 수 있게 플래그를 켭니다.
 *   이때 숫자는 null을 0으로 더한 값이라, 화면은 0원이 아니라 '미반영'으로 보여줘야 합니다.
 * - 귀속은 payroll과 같이 근무 시작일 기준(일한 날 기준 예상치). 미리 떼인 세금의 예상치예요.
 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  var isNode = (typeof require === 'function' && typeof module !== 'undefined');
  var payroll = isNode ? require('./payroll.js') : Alba.payroll;
  var tax = isNode ? require('./tax.js') : Alba.tax;

  var TYPES = ['biz33', 'daily', 'insured', 'none'];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function summarize(data, year) {
    if (typeof year !== 'number' || !isFinite(year) || Math.floor(year) !== year || year < 1900 || year > 2200) {
      throw new RangeError('연도는 1900~2200 사이의 정수여야 해요.');
    }
    var byType = {};
    TYPES.forEach(function (t) { byType[t] = { gross: 0, national: 0, local: 0, unconfirmed: false }; });
    var nationalUnconfirmed = false, localUnconfirmed = false;
    var excluded = {}, excludedCount = 0;
    var months = [];

    for (var m = 1; m <= 12; m++) {
      var ym = year + '-' + pad2(m);
      var s = payroll.summarize(data, ym);
      if (s.byJob.length > 0) months.push(ym);
      s.errors.forEach(function (e, i) {
        var key = (e.shiftId === undefined || e.shiftId === null) ? ym + '#' + i : String(e.shiftId);
        if (!excluded[key]) { excluded[key] = true; excludedCount += 1; }
      });
      s.byJob.forEach(function (j) {
        var t = byType[j.incomeType];
        if (!t) return;
        var by = tax.sumByKind(j.result);
        t.gross += j.gross;
        t.national += by.national;
        t.local += by.local;
        j.result.items.forEach(function (it) {
          if (it.amount !== null) return;
          if (it.key === 'incomeTax') { t.unconfirmed = true; nationalUnconfirmed = true; }
          if (it.key === 'localTax') { t.unconfirmed = true; localUnconfirmed = true; }
        });
      });
    }

    var taxNational = 0, taxLocal = 0, upper = 0;
    TYPES.forEach(function (t) {
      taxNational += byType[t].national;
      taxLocal += byType[t].local;
      upper += byType[t].gross;
    });

    return {
      year: year,
      taxNational: taxNational,
      taxLocal: taxLocal,
      nationalUnconfirmed: nationalUnconfirmed,
      localUnconfirmed: localUnconfirmed,
      excludedShiftCount: excludedCount,
      byIncomeType: byType,
      incomeUpper: upper,
      monthsWithData: months
    };
  }

  var api = { summarize: summarize };
  Alba.yearly = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
