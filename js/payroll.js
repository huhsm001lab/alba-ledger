/*
 * payroll.js — 근무기록 -> 하루/월 집계, 근무 검증, 날짜 도우미
 *
 * 요율 출처·기준연도는 rates.js 맨 위 주석 참고(재확인 필요).
 * 돈 계산에는 minutes(정수 분)만 쓰고, hours(소수)는 표시용입니다.
 * 날짜는 'YYYY-MM-DD' 문자열을 직접 다룹니다(new Date('YYYY-MM-DD') 사용 금지).
 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  var isNode = (typeof require === 'function' && typeof module !== 'undefined');
  var rates = isNode ? require('./rates.js') : Alba.rates;
  var tax = isNode ? require('./tax.js') : Alba.tax;
  var extras = isNode ? require('./extras.js') : Alba.extras;   // 알바처별 추가 보험료(직접 입력)

  // ---------- 날짜 도우미 ----------
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) { return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function toDateStr(y, m, d) {
    var ys = String(y);
    while (ys.length < 4) ys = '0' + ys;
    return ys + '-' + pad2(m) + '-' + pad2(d);
  }
  function parseDate(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }
  function ymOf(dateStr) {
    var p = parseDate(dateStr);
    return p ? toDateStr(p.y, p.m, 1).slice(0, 7) : null;
  }
  function addMonths(ym, n) {
    var m = /^(\d{4})-(\d{2})$/.exec(ym);
    if (!m) return null;
    var idx = parseInt(m[1], 10) * 12 + (parseInt(m[2], 10) - 1) + n;
    var y = Math.floor(idx / 12);
    return toDateStr(y, idx - y * 12 + 1, 1).slice(0, 7);
  }
  function weekday(y, m, d) { return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
  function todayStr() {
    var t = new Date();
    return toDateStr(t.getFullYear(), t.getMonth() + 1, t.getDate());
  }
  function timeToMin(s) {
    var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(typeof s === 'string' ? s : '');
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
  }

  var util = {
    pad2: pad2, toDateStr: toDateStr, parseDate: parseDate, ymOf: ymOf, addMonths: addMonths,
    daysInMonth: daysInMonth, weekday: weekday, todayStr: todayStr, timeToMin: timeToMin
  };

  // ---------- 검증 ----------
  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function hasVal(v) { return v !== undefined && v !== null && v !== ''; }

  // 근무 시간(분). 종료 <= 시작이면 다음 날로 봄. 시각이 잘못되면 NaN
  function shiftMinutes(shift) {
    var s = timeToMin(shift.start), e = timeToMin(shift.end);
    if (isNaN(s) || isNaN(e)) return NaN;
    if (e <= s) e += 1440;
    return e - s - shift.breakMin;
  }
  function crossesMidnight(shift) {
    var s = timeToMin(shift.start), e = timeToMin(shift.end);
    return !isNaN(s) && !isNaN(e) && e <= s;
  }

  function validateShift(shift) {
    var errors = [];
    var sh = shift || {};
    if (typeof sh.jobId !== 'string' || sh.jobId === '') errors.push({ code: 'BAD_JOB', text: '알바처를 골라 주세요.' });
    if (!parseDate(sh.date)) errors.push({ code: 'BAD_DATE', text: '날짜가 올바르지 않아요.' });
    var timeOk = !isNaN(timeToMin(sh.start)) && !isNaN(timeToMin(sh.end));
    if (!timeOk) errors.push({ code: 'BAD_TIME', text: '시작·종료 시각이 올바르지 않아요.' });
    var breakOk = isInt(sh.breakMin) && sh.breakMin >= 0;
    if (!breakOk) errors.push({ code: 'BAD_BREAK', text: '휴게시간은 0 이상의 정수(분)로 입력해 주세요.' });
    if (hasVal(sh.wageSnapshot) && !(isInt(sh.wageSnapshot) && sh.wageSnapshot >= 0)) {
      errors.push({ code: 'BAD_WAGE', text: '시급이 올바르지 않아요.' });
    }
    if (timeOk && breakOk && shiftMinutes(sh) <= 0) {
      errors.push({ code: 'NON_POSITIVE', text: '휴게시간이 근무시간보다 길어요.' });
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function round2(minutes) { return tax.roundDiv(minutes * 100, 60, { mode: 'round', unit: 1 }) / 100; }

  function wageOf(shift, job) {
    if (isInt(shift.wageSnapshot) && shift.wageSnapshot >= 0) return shift.wageSnapshot;
    return job ? job.hourlyWage : NaN;
  }

  function previewShift(shift, job, settings) {
    var sh = shift || {};
    var wage = wageOf(sh, job);
    var copy = {};
    Object.keys(sh).forEach(function (k) { copy[k] = sh[k]; });
    if (!copy.jobId && job) copy.jobId = job.id || 'preview';
    copy.wageSnapshot = isInt(wage) ? wage : copy.wageSnapshot;
    var v = validateShift(copy);
    if (!v.ok) return { ok: false, minutes: 0, hours: 0, gross: 0, crossesMidnight: false, errors: v.errors };
    if (!isInt(wage) || wage < 0) {
      return { ok: false, minutes: 0, hours: 0, gross: 0, crossesMidnight: false, errors: [{ code: 'BAD_WAGE', text: '시급이 올바르지 않아요.' }] };
    }
    var minutes = shiftMinutes(copy);
    var R = rates.resolve(settings);
    return {
      ok: true, minutes: minutes, hours: round2(minutes),
      gross: tax.roundDiv(BigInt(wage) * BigInt(minutes), 60, R.rounding.dailyWage),
      crossesMidnight: crossesMidnight(copy), errors: []
    };
  }

  // ---------- 월 집계 ----------
  function summarize(data, ym) {
    var d = data || {};
    var jobs = Array.isArray(d.jobs) ? d.jobs : [];
    var shifts = Array.isArray(d.shifts) ? d.shifts : [];
    var R = rates.resolve(d.settings);
    var errors = [];
    var byJob = [];
    var jobIds = {};
    jobs.forEach(function (j) { jobIds[j.id] = true; });

    // 이 달 근무를 알바처별로 분류(검증 실패는 제외)
    var perJob = {};
    shifts.forEach(function (s) {
      if (typeof s.date !== 'string' || s.date.slice(0, 7) !== ym) return;
      var job = null;
      for (var i = 0; i < jobs.length; i++) if (jobs[i].id === s.jobId) { job = jobs[i]; break; }
      var copy = {};
      Object.keys(s).forEach(function (k) { copy[k] = s[k]; });
      if (!(isInt(copy.wageSnapshot) && copy.wageSnapshot >= 0) && job) copy.wageSnapshot = job.hourlyWage; // 대체 규칙
      var v = validateShift(copy);
      if (v.ok && !job) v = { ok: false, errors: [{ code: 'BAD_JOB', text: '삭제되었거나 없는 알바처의 근무예요.' }] };
      if (!v.ok) {
        v.errors.forEach(function (e) { errors.push({ shiftId: s.id, code: e.code, text: e.text }); });
        return;
      }
      (perJob[s.jobId] = perJob[s.jobId] || []).push({ shift: copy, minutes: shiftMinutes(copy) });
    });

    // extra / netAfterExtra: 사용자가 직접 입력한 추가 보험료와 그것까지 뺀 실수령(세금 결과 result 에는 섞지 않아요)
    var total = { gross: 0, net: 0, taxNational: 0, taxLocal: 0, insurance: 0, unconfirmed: false, extra: 0, netAfterExtra: 0 };

    jobs.forEach(function (job) {
      var list = perJob[job.id];
      if (!list || list.length === 0) return;

      // 날짜별로 묶어 하루 일당을 한 번만 반올림
      var dayOrder = [], dayMap = {}, minutes = 0;
      list.forEach(function (x) {
        var dt = x.shift.date;
        if (!dayMap[dt]) { dayMap[dt] = { date: dt, minutes: 0, num: 0n }; dayOrder.push(dt); }
        dayMap[dt].minutes += x.minutes;
        dayMap[dt].num += BigInt(x.shift.wageSnapshot) * BigInt(x.minutes);
        minutes += x.minutes;
      });
      dayOrder.sort();
      var days = dayOrder.map(function (dt) {
        var o = dayMap[dt];
        return { date: dt, minutes: o.minutes, hours: round2(o.minutes), gross: tax.roundDiv(o.num, 60, R.rounding.dailyWage) };
      });

      var gross = 0;
      days.forEach(function (x) { gross += x.gross; });
      var result;

      if (job.incomeType === 'daily') {
        var results = [];
        var bad = false;
        days.forEach(function (x) {
          try {
            x.result = tax.calcDaily({ gross: x.gross, rates: R.rates, rounding: R.rounding });
            results.push(x.result);
          } catch (e) {
            bad = true;
          }
        });
        if (bad) {
          list.forEach(function (x) { errors.push({ shiftId: x.shift.id, code: 'TOO_LARGE', text: '하루 금액이 너무 커서 계산할 수 없어요.' }); });
          return;
        }
        result = tax.sumResults(results);
        result.notes.push(tax.makeNote('DAILY_3MONTHS'));
      } else {
        try {
          result = tax.calcMonthly({
            type: job.incomeType, gross: gross, hours: minutes / 60, rates: R.rates, rounding: R.rounding
          });
        } catch (e) {
          list.forEach(function (x) { errors.push({ shiftId: x.shift.id, code: 'BAD_JOB', text: '알바처의 소득유형이 올바르지 않아요.' }); });
          return;
        }
      }

      var by = tax.sumByKind(result);
      total.gross += gross;
      total.net += result.net;
      total.taxNational += by.national;
      total.taxLocal += by.local;
      total.insurance += by.insurance;
      if (by.unconfirmed) total.unconfirmed = true;
      var ex = extras.compute(job, gross);
      total.extra += ex.total;
      total.netAfterExtra += result.net - ex.total;

      byJob.push({
        jobId: job.id, incomeType: job.incomeType, shiftCount: list.length,
        minutes: minutes, hours: round2(minutes), gross: gross, result: result, days: days,
        extra: ex, netAfterExtra: result.net - ex.total
      });
    });

    return { ym: ym, byJob: byJob, total: total, errors: errors };
  }

  var api = {
    validateShift: validateShift,
    previewShift: previewShift,
    summarize: summarize,
    util: util
  };
  Alba.payroll = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
