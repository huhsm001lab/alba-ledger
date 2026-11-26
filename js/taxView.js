/* 세금 내역 블록(혜택 탭 안). 숫자는 Alba.yearly 가, 안내 문구는 Alba.benefits 가 줘요. 여기서는 그대로 보여 주기만 해요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }

  // 미반영이면 0원이라고 쓰지 않고 '미반영'(일부만 미반영이면 금액 + 배지)
  function amountNodes(n, unconfirmed) {
    if (unconfirmed && !n) return [h('span', { class: 'unconf', text: '미반영' })];
    var out = [ui().won(n)];
    if (unconfirmed) { out.push(' '); out.push(ui().badge('일부는 미반영', 'warn')); }
    return out;
  }

  function block() {
    var today = Alba.payroll.util.todayStr();
    var year = Number(today.slice(0, 4));
    var sum = Alba.yearly.summarize(Alba.store.getData(), year);
    var card = h('section', { class: 'card', 'aria-label': '세금 내역' },
      h('h2', { text: '올해(' + year + '년) 세금 내역 — 일한 날 기준 예상치예요' }));

    if (!sum.monthsWithData.length) {
      card.appendChild(h('p', { class: 'muted', text: '올해 계산에 쓸 근무가 아직 없어요.' + (sum.excludedShiftCount > 0 ? ' 빠진 근무가 있어요(아래 확인).' : ' 캘린더에서 일한 날을 눌러 근무를 기록해 보세요.') }));
      card.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', text: '캘린더로 이동', onclick: function () { ui().goTab('calendar'); } })));
    } else {
      card.appendChild(h('div', { class: 'taxbig' },
        h('div', { class: 'taxbox' }, h('div', { class: 'small muted', text: '국세(소득세)' }), h('div', { class: 'big' }, amountNodes(sum.taxNational, sum.nationalUnconfirmed))),
        h('div', { class: 'taxbox' }, h('div', { class: 'small muted', text: '지방세(지방소득세)' }), h('div', { class: 'big' }, amountNodes(sum.taxLocal, sum.localUnconfirmed)))));
      card.appendChild(h('p', { class: 'small', text: Alba.benefits.localTaxText(Alba.store.getProfile()) }));

      var tbl = h('table', { class: 'kv' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: '소득 유형' }), h('th', { scope: 'col', class: 'num', text: '세전' }),
          h('th', { scope: 'col', class: 'num', text: '국세' }), h('th', { scope: 'col', class: 'num', text: '지방세' }))));
      var body = h('tbody', {});
      ['biz33', 'daily', 'insured', 'none'].forEach(function (t) {
        var r = sum.byIncomeType[t];
        if (!r || !r.gross) return;
        body.appendChild(h('tr', {},
          h('th', { scope: 'row', text: ui().TYPE_LABEL[t] }),
          h('td', { class: 'num', text: ui().won(r.gross) }),
          h('td', { class: 'num' }, r.unconfirmed ? h('span', { class: 'unconf', text: '미반영' }) : ui().won(r.national)),
          h('td', { class: 'num' }, r.unconfirmed ? h('span', { class: 'unconf', text: '미반영' }) : ui().won(r.local))));
      });
      body.appendChild(h('tr', {},
        h('th', { scope: 'row', text: '앱에 기록된 세전 소득 합계' }),
        h('td', { class: 'num', colspan: '3' }, ui().won(Math.round(sum.incomeUpper)), h('div', { class: 'small muted', text: '앱에 기록된 것만 포함' }))));
      tbl.appendChild(body);
      card.appendChild(h('div', { class: 'tablewrap' }, tbl));
    }

    if (sum.excludedShiftCount > 0) {
      card.appendChild(h('div', { class: 'notice warn' },
        h('p', { class: 'strong', text: '계산에서 빠진 근무 ' + sum.excludedShiftCount + '건' }),
        h('button', { type: 'button', class: 'btn secondary small', text: '급여 탭에서 확인', onclick: function () { ui().goTab('payroll'); } })));
    }

    card.appendChild(h('p', { class: 'disclaimer', text: Alba.benefits.TAX_DISCLAIMER }));
    card.appendChild(h('p', { class: 'disclaimer', text: '4대보험료는 세금이 아니라서 여기에 넣지 않았어요.' }));
    card.appendChild(h('p', { class: 'disclaimer', text: Alba.benefits.INCOME_LIMIT_NOTE }));
    return card;
  }

  function glossary() { return ui().glossaryBlock(['국세', '지방세', '원천징수']); }

  Alba.views.tax = { block: block, glossary: glossary };
})(typeof window !== 'undefined' ? window : globalThis);
