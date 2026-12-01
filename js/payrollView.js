/* 급여 탭: 알바처별 세전 → 국세/지방세/4대보험 → 실수령, [왜 빠졌나요?] 풀이.
   세금 계산은 하지 않고 Alba.payroll / Alba.tax 가 준 결과만 보여줘요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }
  function U() { return Alba.payroll.util; }

  function row(label, value, opts) {
    opts = opts || {};
    return h('tr', { class: opts.total ? 'total' : '' },
      h('th', { scope: 'row' }, label, opts.tag ? h('div', { class: 'tag', text: opts.tag }) : null),
      h('td', { class: 'num' + (opts.unconf ? ' unconf' : '') }, value));
  }

  function safeExplain(fn) {
    try { return ui().explainBlock(fn()); } catch (e) {
      return h('div', { class: 'notice warn', text: '풀이를 만들 수 없어요. 금액이 너무 크거나 입력에 문제가 있을 수 있어요.' });
    }
  }

  function jobCard(j, data, R) {
    var job = data.jobs.filter(function (x) { return x.id === j.jobId; })[0] || { name: '(삭제된 알바처)', color: '#888' };
    var by = Alba.tax.sumByKind(j.result);
    var card = h('section', { class: 'card', 'aria-label': job.name + ' 급여' });
    card.appendChild(h('div', { class: 'row' }, ui().chip(job.color, job.name), h('h2', { class: 'grow wrap-text', text: job.name, style: { marginBottom: '0' } }), ui().typeBadge(j.incomeType)));
    card.appendChild(h('p', { class: 'muted small', text: '근무 ' + j.days.length + '일 · 총 ' + j.hours + '시간' }));

    var tbl = h('table', { class: 'kv' });
    var tb = h('tbody', {});
    tb.appendChild(row('세전', ui().won(j.gross)));
    j.result.items.forEach(function (it) {
      tb.appendChild(row(it.label, it.amount == null ? '미반영' : (it.amount === 0 ? ui().won(0) : '−' + ui().won(it.amount)), { tag: ui().KIND_TAG[it.kind], unconf: it.amount == null }));
    });
    tb.appendChild(row('예상 실수령', ui().won(j.result.net), { total: true }));
    // 사용자가 직접 입력한 추가 보험료(세금 결과와 따로 계산, 앱이 요율을 알지 못해요)
    if (j.extra && j.extra.items.length) {
      j.extra.items.forEach(function (it) {
        tb.appendChild(row(it.label || '(이름 없음)', it.amount == null ? '미입력' : (it.amount === 0 ? ui().won(0) : '−' + ui().won(it.amount)),
          { tag: '사용자 입력', unconf: it.amount == null }));
      });
      tb.appendChild(row('추가 보험료까지 뺀 실수령', ui().won(j.netAfterExtra), { total: true }));
    }
    tbl.appendChild(tb);
    if (j.extra && j.extra.exceedsGross) card.appendChild(h('div', { class: 'notice warn', text: '추가 보험료가 세전 금액보다 커요. 입력한 값이 맞는지 확인해 주세요. (앱은 입력값을 몰래 바꾸지 않아요)' }));
    if (j.extra && j.extra.invalid) card.appendChild(h('div', { class: 'notice warn', text: '값이 잘못된 추가 보험료 항목이 있어서 계산에서 뺐어요. 설정 > 알바처에서 고쳐 주세요.' }));
    card.appendChild(tbl);
    if (by.unconfirmed) card.appendChild(h('p', { class: 'unconf' }, ui().lowerBadge(), ' 미반영 항목이 있어서 실제 받는 돈은 이보다 적을 수 있어요.'));
    card.appendChild(ui().taxBar(j.gross, by.national, by.local, by.insurance, j.result.net, by.unconfirmed));
    var nl = ui().notesList(j.result.notes);
    if (nl) card.appendChild(nl);
    card.appendChild(ui().disclaimer());

    // [왜 빠졌나요?]
    var panel = h('div', { hidden: true, id: 'why-' + j.jobId });
    var built = false;
    var btn = h('button', {
      type: 'button', class: 'btn secondary block', text: '왜 빠졌나요?', 'aria-expanded': 'false', 'aria-controls': 'why-' + j.jobId,
      style: { marginTop: '10px' }, onclick: function () {
        var open = panel.hidden; panel.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? '풀이 접기' : '왜 빠졌나요?';
        if (open && !built) { built = true; buildWhy(panel, j, R); }
      }
    });
    card.appendChild(btn); card.appendChild(panel);
    return card;
  }

  function buildWhy(panel, j, R) {
    if (j.incomeType === 'daily') {
      panel.appendChild(h('p', { class: 'hint', text: '일용직은 하루 일당마다 세금을 따로 계산해요. 날짜를 눌러 보세요.' }));
      var ul = h('ul', { class: 'daylist' });
      j.days.forEach(function (d, idx) {
        var exempt = d.result && d.result.notes.some(function (n) { return n.code === 'DAILY_SMALL_EXEMPT'; });
        var box = h('div', { hidden: true, id: 'day-' + j.jobId + '-' + idx });
        var done = false;
        var b = h('button', {
          type: 'button', class: 'daybtn', 'aria-expanded': 'false', 'aria-controls': 'day-' + j.jobId + '-' + idx, onclick: function () {
            var open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false');
            if (open && !done) { done = true; box.appendChild(safeExplain(function () { return Alba.tax.explainDaily({ gross: d.gross, rates: R.rates, rounding: R.rounding }); })); }
          }
        },
          h('div', { class: 'l1', text: ui().dateLabel(d.date) + ' · ' + ui().fmtMin(d.minutes) }),
          h('div', { class: 'l2', text: '일당 ' + ui().won(d.gross) + (d.result ? ' → 실수령 ' + ui().won(d.result.net) : '') + (exempt ? ' · 소득세가 1,000원 미만이라 안 뗐어요' : '') }));
        ul.appendChild(h('li', {}, b, box));
      });
      panel.appendChild(ul);
    } else {
      panel.appendChild(safeExplain(function () {
        return Alba.tax.explain({ type: j.incomeType, gross: j.gross, hours: j.hours, rates: R.rates, rounding: R.rounding });
      }));
    }
  }

  function render(box) {
    var data = Alba.store.getData(), ym = ui().state.ym;
    var sum = Alba.payroll.summarize(data, ym);
    var R = Alba.rates.resolve(data.settings);
    box.appendChild(h('h1', { class: 'page-title', text: '급여' }));
    box.appendChild(ui().monthNav(ym, function (n) { ui().state.ym = n; ui().rerender(); }));
    // 2027년 달을 보면 아직 2026년 요율로 계산한다는 안내(요율이 바뀌는 시점은 benefitsData.RATE_NOTICE)
    var rn = Alba.benefitsData && Alba.benefitsData.RATE_NOTICE;
    if (rn && ym >= rn.fromYm) box.appendChild(h('div', { class: 'notice warn', role: 'status', text: rn.text }));

    if (sum.errors && sum.errors.length) {
      var eb = h('div', { class: 'card' }, h('h2', { text: '계산에서 빠진 근무 ' + sum.errors.length + '건' }),
        h('p', { class: 'muted small', text: '입력에 문제가 있어서 아래 근무는 계산하지 않았어요. 날짜로 이동해서 고쳐 주세요.' }));
      sum.errors.forEach(function (e) {
        var s = data.shifts.filter(function (x) { return x.id === e.shiftId; })[0];
        eb.appendChild(h('div', { class: 'item' },
          h('div', { class: 't', text: s ? ui().dateLabel(s.date) : '(날짜를 알 수 없는 근무)' }),
          h('div', { class: 'small', text: e.text }),
          s ? h('div', { class: 'btn-row' }, h('button', {
            type: 'button', class: 'btn secondary small', text: '이 날짜로 이동', onclick: function () {
              ui().state.ym = U().ymOf(s.date); ui().goTab('calendar'); Alba.views.calendar.openDay(s.date);
            }
          })) : null));
      });
      box.appendChild(eb);
    }

    if (!sum.byJob.length) {
      box.appendChild(h('div', { class: 'card' }, h('p', { class: 'empty', text: ui().ymLabel(ym) + '에 등록된 근무가 없어요. 캘린더에서 일한 날을 눌러 보세요.' }),
        h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', text: '캘린더로 이동', onclick: function () { ui().goTab('calendar'); } }))));
      box.appendChild(ui().glossaryBlock());
      return;
    }

    // 합계 카드
    var t = sum.total;
    var tc = h('section', { class: 'card', 'aria-label': '월 합계' }, h('h2', { text: ui().ymLabel(ym) + ' 합계' }));
    var tbl = h('table', { class: 'kv' }), tb = h('tbody', {});
    tb.appendChild(row('세전 합계', ui().won(t.gross)));
    var uncTxt = t.unconfirmed ? ' (일부 미반영)' : '';
    tb.appendChild(row('국세(소득세)', '−' + ui().won(t.taxNational) + uncTxt));
    tb.appendChild(row('지방세(지방소득세)', '−' + ui().won(t.taxLocal) + uncTxt));
    tb.appendChild(row('4대보험', '−' + ui().won(t.insurance)));
    tb.appendChild(row('예상 실수령', ui().won(t.net), { total: true }));
    if (t.extra > 0) {   // 직접 입력한 추가 보험료가 있으면 알바처 카드와 같은 숫자로 맞춰 보여요
      tb.appendChild(row('추가 보험료(직접 입력)', '−' + ui().won(t.extra), { tag: '사용자 입력' }));
      tb.appendChild(row('추가 보험료까지 뺀 실수령', ui().won(t.netAfterExtra), { total: true }));
    }
    tbl.appendChild(tb); tc.appendChild(tbl);
    if (t.unconfirmed) tc.appendChild(h('p', { class: 'unconf' }, ui().lowerBadge(), ' 아직 반영하지 못한 항목이 있어요. 실제 받는 돈은 이보다 적을 수 있어요.'));
    tc.appendChild(ui().taxBar(t.gross, t.taxNational, t.taxLocal, t.insurance, t.net, t.unconfirmed));
    tc.appendChild(ui().disclaimer());

    // 내 급여명세서와 비교(저장하지 않음)
    var inp = ui().amountInput(''); var res = h('div', { class: 'hint', 'aria-live': 'polite' });
    var cmpField = ui().field('실제로 입금된 금액', inp, { unit: '원', hint: '입력한 값은 저장하지 않아요. 앱 예상과 얼마나 다른지만 보여줘요.' });
    inp.addEventListener('input', function () {
      cmpField.setError(''); res.textContent = '';
      if (inp.value.trim() === '') return;
      var a = ui().parseAmount(inp.value, { min: 0 });
      if (!a.ok) { cmpField.setError(a.text); return; }
      var diff = a.value - (t.extra > 0 ? t.netAfterExtra : t.net);   // 추가 보험료가 있으면 그것까지 뺀 값과 비교
      res.textContent = diff === 0 ? '앱 예상 실수령과 같아요.' : (diff > 0 ? '앱 예상보다 ' + ui().won(diff) + ' 많아요.' : '앱 예상보다 ' + ui().won(-diff) + ' 적어요.') +
        ' 차이가 크면 설정 탭의 요율·반올림을 급여명세서와 맞춰 보세요.';
    });
    tc.appendChild(h('details', { style: { marginTop: '10px' } }, h('summary', { text: '내 급여명세서와 비교' }), cmpField, res));
    box.appendChild(tc);

    sum.byJob.forEach(function (j) { box.appendChild(jobCard(j, data, R)); });
    box.appendChild(ui().glossaryBlock());
  }

  Alba.views.payroll = { render: render };
})(typeof window !== 'undefined' ? window : globalThis);
