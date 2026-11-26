/* 캘린더 탭: 날짜 클릭 → 근무·일정 등록. 날짜 계산은 Alba.payroll.util 만 사용해요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }
  function U() { return Alba.payroll.util; }

  function jobById(jobs, id) { return jobs.filter(function (j) { return j.id === id; })[0]; }

  function hiddenIds() { return Alba.store.getProfile().hiddenSchedule || []; }
  function derivedFor(ym) { return Alba.benefits.scheduleEvents(ym, U().todayStr(), hiddenIds()); }

  function render(box) {
    var data = Alba.store.getData(), ym = ui().state.ym, util = U();
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    var sum = Alba.payroll.summarize(data, ym);
    var today = util.todayStr();

    // 날짜별 세전 일당 합계(요약 결과 사용)
    var grossByDate = {}, workDates = {};
    sum.byJob.forEach(function (j) {
      j.days.forEach(function (d) { grossByDate[d.date] = (grossByDate[d.date] || 0) + d.gross; workDates[d.date] = 1; });
    });
    var shiftsByDate = {}, eventsByDate = {};
    data.shifts.forEach(function (s) { if (util.ymOf(s.date) === ym) (shiftsByDate[s.date] = shiftsByDate[s.date] || []).push(s); });
    data.events.forEach(function (e) { if (util.ymOf(e.date) === ym) (eventsByDate[e.date] = eventsByDate[e.date] || []).push(e); });
    // 신고·신청 자동 일정: 화면에서만 합쳐요(저장하지 않아요)
    var flagsByDate = {};
    derivedFor(ym).forEach(function (e) { (flagsByDate[e.date] = flagsByDate[e.date] || []).push(e); });

    box.appendChild(h('h1', { class: 'page-title', text: '캘린더' }));
    box.appendChild(ui().monthNav(ym, function (n) { ui().state.ym = n; ui().rerender(); }));

    var head = h('div', { class: 'cal-head', 'aria-hidden': 'true' });
    ui().WEEK.forEach(function (w, i) { head.appendChild(h('div', { class: i === 0 ? 'sun' : '', text: w })); });
    var grid = h('div', { class: 'cal-grid', role: 'group', 'aria-label': ui().ymLabel(ym) + ' 달력' });

    var first = util.weekday(y, m, 1), days = util.daysInMonth(y, m), i, d;
    for (i = 0; i < first; i++) grid.appendChild(h('div', { class: 'cell blank', 'aria-hidden': 'true' }));
    for (d = 1; d <= days; d++) {
      (function (day) {
        var ds = util.toDateStr(y, m, day), wd = util.weekday(y, m, day);
        var ss = shiftsByDate[ds] || [], es = eventsByDate[ds] || [];
        var dots = h('div', { class: 'dots' });
        var seen = {}, colors = [];
        ss.forEach(function (s) { if (!seen[s.jobId]) { seen[s.jobId] = 1; colors.push(jobById(data.jobs, s.jobId)); } });
        colors.slice(0, 3).forEach(function (j) { dots.appendChild(h('span', { class: 'dot', style: { background: (j && j.color) || '#888' } })); });
        if (colors.length > 3) dots.appendChild(h('span', { class: 'more', text: '+' + (colors.length - 3) }));
        if (es.length) dots.appendChild(h('span', { class: 'sq', title: '일정' }));
        var fl = flagsByDate[ds] || [];
        if (fl.length) dots.appendChild(h('span', { class: 'flag', title: '신고·신청 마감', 'aria-hidden': 'true', text: '▲' }));
        var payJobs = data.jobs.filter(function (j) { return j.payDay === day; });
        var gross = grossByDate[ds];
        var label = ui().dateLabel(ds) + (ss.length ? ', 근무 ' + ss.length + '건' : '') + (gross ? ', 세전 ' + ui().won(gross) : '') +
          (es.length ? ', 일정 ' + es.length + '건' : '') + (fl.length ? ', 신고·신청 마감 ' + fl.length + '건' : '') + (payJobs.length ? ', 급여일' : '');
        grid.appendChild(h('button', {
          type: 'button', class: 'cell' + (ds === today ? ' today' : '') + (wd === 0 ? ' sun' : ''), 'aria-label': label,
          'aria-current': ds === today ? 'date' : null, onclick: function () { openDay(ds); }
        },
          h('span', { class: 'num', text: String(day) }), dots,
          gross ? h('span', { class: 'amt', text: ui().shortWon(gross) }) : null,
          payJobs.length ? h('span', { class: 'pay', text: '급여' }) : null));
      })(d);
    }
    box.appendChild(h('div', { class: 'card' }, head, grid,
      h('div', { class: 'legend', style: { marginTop: '8px' } },
        h('span', {}, h('span', { class: 'dot', style: { background: '#888' } }), ' 동그라미 = 근무(알바처 색)'),
        h('span', {}, h('span', { class: 'sq' }), ' 네모 = 일정'),
        h('span', {}, h('span', { class: 'flag', 'aria-hidden': 'true', text: '▲' }), ' = 신고·신청 마감'),
        h('span', {}, '급여 = 급여일'))));

    var wc = Object.keys(workDates).length;
    var sl = h('div', { class: 'card sumline' });
    if (!data.jobs.length) {
      sl.appendChild(h('p', { text: '아직 알바처가 없어요. 설정에서 알바처를 먼저 등록해 주세요.' }));
      sl.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', text: '설정으로 이동', onclick: function () { ui().goTab('settings'); } })));
    } else {
      sl.appendChild(h('p', { class: 't', text: ui().ymLabel(ym) + ' 근무 ' + wc + '일 · 세전 합계 ' + ui().won(sum.total.gross) }));
      sl.appendChild(h('p', {}, '예상 실수령 ', h('strong', { text: ui().won(sum.total.net) }), ' (예상치예요) ', sum.total.unconfirmed ? ui().lowerBadge() : null));
      sl.appendChild(h('p', { class: 'hint', text: '날짜를 누르면 근무와 일정을 등록할 수 있어요.' }));
    }
    box.appendChild(sl);
  }

  // ---------- 날짜 시트 ----------
  function openDay(ds) {
    var data = Alba.store.getData();
    ui().sheet(ui().dateLabel(ds), function (body, close) {
      var jobs = data.jobs;
      var payJobs = jobs.filter(function (j) { return j.payDay === U().parseDate(ds).d; });
      payJobs.forEach(function (j) { body.appendChild(h('div', { class: 'notice warn' }, '급여일: ' + j.name + ' (매달 ' + j.payDay + '일)')); });

      var shifts = data.shifts.filter(function (s) { return s.date === ds; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
      var events = data.events.filter(function (e) { return e.date === ds; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });

      body.appendChild(h('h3', { text: '근무' }));
      if (!shifts.length) body.appendChild(h('p', { class: 'muted', text: '이 날 등록된 근무가 없어요.' }));
      shifts.forEach(function (s) {
        var job = jobById(jobs, s.jobId), pv = job ? Alba.payroll.previewShift(s, job, data.settings) : { ok: false, errors: [{ text: '알바처 정보가 없어요.' }] };
        body.appendChild(h('div', { class: 'item' },
          h('div', { class: 'row' }, ui().chip(job && job.color, job && job.name), h('span', { class: 't grow wrap-text', text: job ? job.name : '(삭제된 알바처)' })),
          h('div', { text: s.start + ' ~ ' + s.end + (pv.ok && pv.crossesMidnight ? ' (다음 날 새벽까지)' : '') + ' · 휴게 ' + s.breakMin + '분' }),
          h('div', { class: 'small muted', text: pv.ok ? ('근무 ' + ui().fmtMin(pv.minutes) + ' · 예상 일당(세전) ' + ui().won(pv.gross)) : ('계산할 수 없어요: ' + (pv.errors[0] && pv.errors[0].text)) }),
          h('div', { class: 'btn-row' },
            h('button', { type: 'button', class: 'btn secondary small', text: '수정', onclick: function () { openShiftForm(ds, s); } }),
            h('button', {
              type: 'button', class: 'btn danger small', text: '삭제', onclick: function () {
                if (!ui().confirm('이 근무를 삭제할까요? 되돌릴 수 없어요.')) return;
                var r = Alba.store.remove('shifts', s.id); if (!r.ok) { ui().showError(r); return; }
                ui().rerender(); ui().toast('삭제했어요.'); openDay(ds);
              }
            }))));
      });

      body.appendChild(h('h3', { text: '일정' }));
      if (!events.length) body.appendChild(h('p', { class: 'muted', text: '이 날 등록된 일정이 없어요.' }));
      events.forEach(function (e) {
        body.appendChild(h('div', { class: 'item' },
          h('div', { class: 'row' }, h('span', { class: 'sq', title: '일정' }), h('span', { class: 't grow wrap-text', text: e.title })),
          h('div', { class: 'small muted', text: e.start ? e.start + (e.end ? ' ~ ' + e.end : '') : '종일' }),
          e.memo ? h('div', { class: 'small wrap-text', text: e.memo }) : null,
          h('div', { class: 'btn-row' },
            h('button', { type: 'button', class: 'btn secondary small', text: '수정', onclick: function () { openEventForm(ds, e); } }),
            h('button', {
              type: 'button', class: 'btn danger small', text: '삭제', onclick: function () {
                if (!ui().confirm('이 일정을 삭제할까요? 되돌릴 수 없어요.')) return;
                var r = Alba.store.remove('events', e.id); if (!r.ok) { ui().showError(r); return; }
                ui().toast('삭제했어요.'); openDay(ds);
              }
            }))));
      });

      var derived = derivedFor(U().ymOf(ds)).filter(function (e) { return e.date === ds; });
      derived.forEach(function (e) {
        body.appendChild(h('div', { class: 'item auto-event' },
          h('div', { class: 'row' }, h('span', { class: 'flag', 'aria-hidden': 'true', text: '▲' }), h('span', { class: 't grow wrap-text', text: e.title }),
            ui().badge('자동 일정(수정 불가)', 'type')),
          h('div', { class: 'small', text: e.endText }),
          h('div', { class: 'small strong', text: e.daysText }),
          e.memo ? h('div', { class: 'small wrap-text', text: e.memo }) : null,
          h('div', { class: 'btn-row' }, h('button', {
            type: 'button', class: 'btn secondary small', text: '숨기기', 'aria-label': e.title + ' 숨기기', onclick: function () {
              var r = Alba.store.setProfile({ hiddenSchedule: hiddenIds().concat([e.id]) });
              if (!r.ok) { ui().showError(r); return; }
              ui().toast('숨겼어요. 혜택 탭에서 다시 보이게 할 수 있어요.'); openDay(ds);
            }
          }))));
      });

      if (!jobs.length) {
        body.appendChild(h('div', { class: 'notice warn' }, '설정에서 알바처를 먼저 등록하세요.'));
        body.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', text: '설정으로 이동', onclick: function () { close(); ui().goTab('settings'); } })));
      }
      body.appendChild(h('div', { class: 'btn-row' },
        jobs.length ? h('button', { type: 'button', class: 'btn', text: '근무 추가', onclick: function () { openShiftForm(ds); } }) : null,
        h('button', { type: 'button', class: 'btn secondary', text: '일정 추가', onclick: function () { openEventForm(ds); } })));
    });
  }

  // ---------- 근무 폼 ----------
  function openShiftForm(ds, shift) {
    var data = Alba.store.getData(), jobs = data.jobs;
    if (!jobs.length) { ui().toast('설정에서 알바처를 먼저 등록해 주세요.', true); ui().goTab('settings'); return; }
    ui().sheet(shift ? '근무 수정' : '근무 추가', function (body, close) {
      function back() { openDay(date.value && U().parseDate(date.value) ? date.value : ds); }
      var date = h('input', { type: 'date', value: shift ? shift.date : ds });
      var jobSel = h('select', {}, jobs.map(function (j) { return h('option', { value: j.id, text: j.name + ' (시급 ' + ui().fmt(j.hourlyWage) + '원)' }); }));
      jobSel.value = shift && jobById(jobs, shift.jobId) ? shift.jobId : jobs[0].id;
      var start = h('input', { type: 'time', value: shift ? shift.start : '09:00' });
      var end = h('input', { type: 'time', value: shift ? shift.end : '18:00' });
      var brk = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: shift ? String(shift.breakMin) : '0' });
      var fDate = ui().field('날짜', date), fJob = ui().field('알바처', jobSel), fStart = ui().field('시작 시간', start);
      var fEnd = ui().field('종료 시간', end, { hint: '종료가 시작보다 빠르거나 같으면 다음 날 새벽까지 일한 걸로 계산해요.' });
      var fBrk = ui().field('휴게시간', brk, { unit: '분', hint: '근무시간에서 빠져요. 없으면 0' });
      var pv = h('div', { class: 'previewbox', 'aria-live': 'polite' });

      function build() {          // 입력값 → 근무 객체 (오류는 칸 옆에 표시)
        var ok = true; fDate.setError(''); fStart.setError(''); fEnd.setError(''); fBrk.setError('');
        if (!U().parseDate(date.value)) { fDate.setError('날짜를 골라 주세요.'); ok = false; }
        if (!start.value) { fStart.setError('시작 시간을 입력해 주세요.'); ok = false; }
        if (!end.value) { fEnd.setError('종료 시간을 입력해 주세요.'); ok = false; }
        var bs = brk.value.replace(/\s/g, ''), bm = 0;
        if (bs === '') bm = 0; else if (!/^\d+$/.test(bs)) { fBrk.setError('휴게시간은 0 이상의 정수(분)로 입력해 주세요.'); ok = false; } else bm = Number(bs);
        var job = jobById(jobs, jobSel.value);
        var snap = (shift && shift.jobId === job.id && typeof shift.wageSnapshot === 'number') ? shift.wageSnapshot : job.hourlyWage;
        var obj = Object.assign({}, shift || {}, { jobId: job.id, date: date.value, start: start.value, end: end.value, breakMin: bm, wageSnapshot: snap });
        return { ok: ok, shift: obj, job: job };
      }
      function showPreview() {
        var b = build(); ui().clear(pv); pv.className = 'previewbox';
        if (!b.ok) { pv.className = 'previewbox bad'; pv.textContent = '입력을 확인하면 미리보기가 보여요.'; return; }
        var r = Alba.payroll.previewShift(b.shift, b.job, data.settings);
        if (!r.ok) { pv.className = 'previewbox bad'; pv.textContent = r.errors.map(function (e) { return e.text; }).join(' '); return; }
        pv.appendChild(document.createTextNode('근무 ' + ui().fmtMin(r.minutes) + ' · 예상 일당(세전) ' + ui().won(r.gross)));
        if (r.crossesMidnight) pv.appendChild(h('div', { class: 'small', text: '다음 날 새벽까지 일하는 근무예요. ' + ui().dateLabel(b.shift.date) + ' 근무로 기록돼요.' }));
        pv.appendChild(h('div', { class: 'small muted', text: '세금을 떼기 전 금액이에요. 세금은 급여 탭에서 확인해요.' }));
      }
      [date, jobSel, start, end, brk].forEach(function (n) { n.addEventListener('input', showPreview); n.addEventListener('change', showPreview); });

      body.appendChild(fDate); body.appendChild(fJob); body.appendChild(fStart); body.appendChild(fEnd); body.appendChild(fBrk);
      body.appendChild(pv); showPreview();
      body.appendChild(h('div', { class: 'btn-row' },
        h('button', {
          type: 'button', class: 'btn', text: '저장', onclick: function () {
            var b = build(); if (!b.ok) return;
            var v = Alba.payroll.validateShift(b.shift);
            if (!v.ok) { fEnd.setError(v.errors.map(function (e) { return e.text; }).join(' ')); return; }
            var dup = Alba.store.getAll('shifts').some(function (x) {   // 같은 날·같은 알바처 근무(수정 중인 자기 자신은 제외)
              return x.date === b.shift.date && x.jobId === b.shift.jobId && !(shift && x.id === shift.id);
            });
            if (dup && !ui().confirm('이 날 같은 알바처에 이미 근무가 있어요. 그래도 추가할까요?')) return;
            var r = Alba.store.upsert('shifts', b.shift);
            if (!r.ok) { ui().showError(r); return; }
            ui().state.ym = U().ymOf(b.shift.date);
            ui().rerender();                       // 뒤쪽 캘린더 요약(근무 N일·세전 합계)도 바로 갱신
            ui().toast('저장했어요.'); back();
          }
        }),
        h('button', { type: 'button', class: 'btn ghost', text: '취소', onclick: function () { back(); } })));
    });
  }

  // ---------- 일정 폼 ----------
  function openEventForm(ds, ev) {
    ui().sheet(ev ? '일정 수정' : '일정 추가', function (body, close) {
      function back() { openDay(date.value && U().parseDate(date.value) ? date.value : ds); }
      var date = h('input', { type: 'date', value: ev ? ev.date : ds });
      var title = h('input', { type: 'text', maxlength: '30', autocomplete: 'off', value: ev ? ev.title : '' });
      var allday = h('input', { type: 'checkbox', checked: ev ? !ev.start : true, id: 'ev-allday' });
      var start = h('input', { type: 'time', value: ev && ev.start ? ev.start : '09:00' });
      var end = h('input', { type: 'time', value: ev && ev.end ? ev.end : '10:00' });
      var memo = h('textarea', { maxlength: '100', value: ev ? ev.memo : '' });
      var fDate = ui().field('날짜', date), fTitle = ui().field('제목 (1~30자)', title);
      var fStart = ui().field('시작 시간', start), fEnd = ui().field('종료 시간', end);
      var fMemo = ui().field('메모 (선택)', memo, { hint: '주민등록번호·계좌번호·비밀번호는 입력하지 마세요.' });
      var timeBox = h('div', {}, fStart, fEnd);
      function sync() { timeBox.hidden = allday.checked; }
      allday.addEventListener('change', sync);
      body.appendChild(fDate); body.appendChild(fTitle);
      body.appendChild(h('label', { class: 'choice', for: 'ev-allday' }, allday, h('span', { class: 't', text: '종일 일정' })));
      body.appendChild(timeBox); sync(); body.appendChild(fMemo);
      body.appendChild(h('div', { class: 'btn-row' },
        h('button', {
          type: 'button', class: 'btn', text: '저장', onclick: function () {
            var ok = true; fDate.setError(''); fTitle.setError(''); fStart.setError(''); fEnd.setError('');
            var t = title.value.trim();
            if (!U().parseDate(date.value)) { fDate.setError('날짜를 골라 주세요.'); ok = false; }
            if (t.length < 1 || t.length > 30) { fTitle.setError('제목은 1~30자로 적어 주세요.'); ok = false; }
            if (!allday.checked) {
              if (!start.value) { fStart.setError('시작 시간을 입력해 주세요.'); ok = false; }
              if (!end.value) { fEnd.setError('종료 시간을 입력해 주세요.'); ok = false; }
            }
            if (!ok) return;
            var obj = Object.assign({}, ev || {}, { title: t, date: date.value, start: allday.checked ? '' : start.value, end: allday.checked ? '' : end.value, memo: memo.value.trim() });
            var r = Alba.store.upsert('events', obj);
            if (!r.ok) { ui().showError(r); return; }
            ui().state.ym = U().ymOf(obj.date);
            ui().toast('저장했어요.'); back();
          }
        }),
        h('button', { type: 'button', class: 'btn ghost', text: '취소', onclick: function () { back(); } })));
    });
  }

  Alba.views.calendar = { render: render, openDay: openDay, openShiftForm: openShiftForm, openEventForm: openEventForm };
})(typeof window !== 'undefined' ? window : globalThis);
