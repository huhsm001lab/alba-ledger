/* 가계부 탭 + 월 요약 계산(Alba.ledger).
   알바비는 payroll.summarize 결과를 '보여주기만' 하고 txns 에 저장하지 않아요.
   '받은 돈'은 일한 달(귀속월) 기준 예상치예요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};

  function P() {
    if (Alba.payroll) return Alba.payroll;
    if (typeof require === 'function' && typeof module !== 'undefined') return require('./payroll.js');
    throw new Error('payroll 모듈이 필요해요');
  }

  function AL() {
    if (Alba.allowance) return Alba.allowance;
    if (typeof require === 'function' && typeof module !== 'undefined') return require('./allowance.js');
    throw new Error('allowance 모듈이 필요해요');
  }

  var KIND_ORDER = { income: 0, expense: 1, saving: 2 };

  // ---------- 계산(합계·차이만) ----------
  // today 는 테스트에서 날짜를 고정하려고 있는 선택 인자예요(없으면 오늘).
  function summarizeMonth(data, ym, today) {
    var ps = P().summarize(data, ym);
    var income = 0, expense = 0, saving = 0, manualIncome = 0, confirmed = {}, cat = {};
    (data.txns || []).forEach(function (t) {
      if (t.source === 'payroll' && t.kind === 'income' && t.ref) {   // 귀속월은 date가 아니라 ref(jobId:YYYY-MM)의 월
        var rp = String(t.ref).split(':');
        if (rp.length === 2 && rp[1] === ym) confirmed[t.ref] = (confirmed[t.ref] || 0) + t.amount;
        return;
      }
      if (String(t.date).slice(0, 7) !== ym) return;
      if (t.kind === 'income') manualIncome += t.amount;
      else if (t.kind === 'expense') expense += t.amount;
      else if (t.kind === 'saving') saving += t.amount;
      else return;
      var key = t.kind + '|' + t.category;
      cat[key] = cat[key] || { kind: t.kind, category: t.category, amount: 0 };
      cat[key].amount += t.amount;
    });
    var payrollNet = 0;                       // 확정 거래가 있는 알바처·달은 계산값 대신 그 금액만 사용
    ps.byJob.forEach(function (j) {
      var ref = j.jobId + ':' + ym;
      // 확정 거래가 없으면 추가 보험료(직접 입력)까지 뺀 예상 실수령을 써요
      payrollNet += (confirmed[ref] != null) ? confirmed[ref] : (j.netAfterExtra != null ? j.netAfterExtra : j.result.net);
    });
    // 용돈: 오늘까지 들어온 것만 합산(예정은 따로). payroll.summarize 에는 넣지 않아서 세금·혜택 판정에는 안 섞여요.
    var al = AL().summarizeMonth((data.settings && data.settings.allowances) || [], ym, today || P().util.todayStr());
    income = payrollNet + manualIncome + al.received;
    var byCategory = Object.keys(cat).map(function (k) { return cat[k]; }).sort(function (a, b) {
      return (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) || (b.amount - a.amount);
    });
    return {
      ym: ym, income: income, expense: expense, saving: saving, remaining: income - expense - saving,
      parts: { payrollNet: payrollNet, manualIncome: manualIncome, allowance: al.received },
      allowancePlanned: al.planned, allowanceItems: al.items, extraTotal: ps.total.extra || 0, byCategory: byCategory,
      payrollSummary: ps, unconfirmed: !!ps.total.unconfirmed
    };
  }

  function compareMonths(cur, prev) {
    var hasPrev = !!prev && (prev.income !== 0 || prev.expense !== 0 || prev.saving !== 0);
    function d(k) { return { diff: hasPrev ? cur[k] - prev[k] : 0 }; }
    return { income: d('income'), expense: d('expense'), saving: d('saving'), remaining: d('remaining'), hasPrev: hasPrev };
  }

  var api = { summarizeMonth: summarizeMonth, compareMonths: compareMonths };
  Alba.ledger = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- 화면 ----------
  var KIND_NAME = { income: '수입', expense: '지출', saving: '저축' };
  // 카테고리 목록은 categories.js 에서 와요(빠른 입력·내역 파일 가져오기와 같이 써요). 옛 카테고리('취미','쇼핑')가 붙은 기존 내역은 그대로 보여요.
  var CATS = Alba.categories ? { income: Alba.categories.INCOME, expense: Alba.categories.EXPENSE } : { income: ['용돈', '기타'], expense: ['식비', '교통', '취미', '쇼핑', '기타'] };
  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }
  function todayStr() { return P().util.todayStr(); }

  function cmpText(diff, hasPrev) {
    if (!hasPrev) return '비교할 지난달 기록이 없어요';
    if (diff === 0) return '＝ 지난달과 같아요';
    return diff > 0 ? '▲ 지난달보다 ' + ui().won(diff) + ' 늘었어요' : '▼ 지난달보다 ' + ui().won(-diff) + ' 줄었어요';
  }

  function summaryCard(data, ym) {
    var cur = summarizeMonth(data, ym), prev = summarizeMonth(data, P().util.addMonths(ym, -1));
    var cmp = compareMonths(cur, prev);
    var rows = [
      ['받은 돈', cur.income, cmp.income.diff, '일한 달 기준 예상치 (알바 예상 실수령 ' + ui().won(cur.parts.payrollNet) + ' + 직접 입력 ' + ui().won(cur.parts.manualIncome) + ')'],
      ['쓴 돈', cur.expense, cmp.expense.diff, ''],
      ['저축', cur.saving, cmp.saving.diff, ''],
      ['남은 돈', cur.remaining, cmp.remaining.diff, '계산: 받은 돈 − 쓴 돈 − 저축' + (cur.remaining < 0 ? ' · 적자예요. 쓴 돈과 저축이 받은 돈보다 많아요.' : '')]
    ];
    var card = h('div', { class: 'card' }, h('h2', { text: ui().ymLabel(ym) + ' 요약' }));
    var grid = h('div', { class: 'sumgrid' });
    rows.forEach(function (r) {
      grid.appendChild(h('div', { class: 'sumrow' },
        h('div', { class: 'top' }, h('span', { text: r[0] }), h('span', {}, (r[0] === '남은 돈' && r[1] < 0 ? '적자 ' : '') + ui().won(r[1]), (r[0] === '받은 돈' && cur.unconfirmed) ? ' ' : null, (r[0] === '받은 돈' && cur.unconfirmed) ? ui().lowerBadge() : null)),
        r[3] ? h('div', { class: 'hint', text: r[3] }) : null,
        cmp.hasPrev ? h('div', { class: 'cmp', text: cmpText(r[2], cmp.hasPrev) }) : null));
    });
    card.appendChild(grid);
    if (!cmp.hasPrev) card.appendChild(h('p', { class: 'hint', text: '비교할 지난달 기록이 없어요.' }));
    if (cur.unconfirmed) card.appendChild(h('p', {}, ui().lowerBadge(), ' 일부 세금이 미반영이라 받은 돈이 실제보다 많게 보일 수 있어요.'));
    card.appendChild(h('p', { class: 'disclaimer', text: '알바 부분은 ' + ui().DISCLAIMER }));
    return card;
  }

  function goalSaved(data, g) {
    var s = 0; (data.txns || []).forEach(function (t) { if (t.kind === 'saving' && t.ref === g.id) s += t.amount; });
    return s;
  }

  function goalsBlock(data, opts) {
    opts = opts || {};
    var goals = data.goals.slice(0, opts.max || data.goals.length);
    var card = h('div', { class: 'card' }, h('h2', { text: '저축 목표' }));
    if (!goals.length) card.appendChild(h('p', { class: 'muted', text: '아직 목표가 없어요. 모으고 싶은 금액을 정해 보세요.' }));
    goals.forEach(function (g) {
      var saved = goalSaved(data, g), pct = g.targetAmount > 0 ? Math.floor(saved * 100 / g.targetAmount) : 0;
      var bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': g.name + ' 달성률', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.min(100, pct)) },
        h('span', { style: { width: Math.min(100, pct) + '%' } }));
      var item = h('div', { class: 'item' },
        h('div', { class: 'row between' }, h('span', { class: 't wrap-text', text: g.name }), h('span', { class: 't', text: '달성 ' + pct + '%' })),
        bar,
        h('div', { class: 'small muted', text: ui().won(saved) + ' / ' + ui().won(g.targetAmount) + (g.deadline ? ' · 기한 ' + g.deadline : '') + (pct >= 100 ? ' · 달성했어요!' : '') }));
      if (!opts.max) {
        item.appendChild(h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn secondary small', text: '수정', 'aria-label': g.name + ' 수정', onclick: function () { openGoalForm(g); } }),
          h('button', { type: 'button', class: 'btn danger small', text: '삭제', 'aria-label': g.name + ' 삭제', onclick: function () { deleteGoal(g); } })));
      }
      card.appendChild(item);
    });
    if (!opts.max) card.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', text: '목표 추가', onclick: function () { openGoalForm(null); } })));
    else card.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn secondary', text: '목표 자세히 보기', onclick: function () { ui().goTab('ledger'); } })));
    return card;
  }

  function deleteGoal(g) {
    if (!ui().confirm('"' + g.name + '" 목표를 삭제할까요? 이미 적은 저축 기록은 남아요. 되돌릴 수 없어요.')) return;
    var r = Alba.store.remove('goals', g.id); if (!r.ok) ui().showError(r); else ui().toast('삭제했어요.');
  }

  function openGoalForm(goal) {
    ui().sheet(goal ? '저축 목표 수정' : '저축 목표 추가', function (body, close) {
      var name = h('input', { type: 'text', maxlength: '20', value: goal ? goal.name : '' });
      var amount = ui().amountInput(goal ? goal.targetAmount : '');
      var dl = h('input', { type: 'date', value: goal ? goal.deadline : '' });
      var fName = ui().field('목표 이름 (1~20자)', name), fAmt = ui().field('목표 금액', amount, { unit: '원' });
      var fDl = ui().field('기한 (선택)', dl);
      body.appendChild(fName); body.appendChild(fAmt); body.appendChild(fDl);
      body.appendChild(h('div', { class: 'btn-row' },
        h('button', {
          type: 'button', class: 'btn', text: '저장', onclick: function () {
            var ok = true, n = name.value.trim();
            fName.setError(''); fAmt.setError(''); fDl.setError('');
            if (n.length < 1 || n.length > 20) { fName.setError('이름은 1~20자로 적어 주세요.'); ok = false; }
            var a = ui().parseAmount(amount.value); if (!a.ok) { fAmt.setError(a.text); ok = false; }
            if (dl.value && !P().util.parseDate(dl.value)) { fDl.setError('날짜 모양이 올바르지 않아요.'); ok = false; }
            if (!ok) return;
            var obj = Object.assign({}, goal || {}, { name: n, targetAmount: a.value, deadline: dl.value || '' });
            var r = Alba.store.upsert('goals', obj);
            if (!r.ok) { ui().showError(r); return; }
            ui().toast('저장했어요.'); close();
          }
        }),
        h('button', { type: 'button', class: 'btn ghost', text: '취소', onclick: close })));
    });
  }

  function openTxnForm(kind, dateStr, txn) {
    var data = Alba.store.getData();
    ui().sheet(txn ? '내역 수정' : '내역 추가', function (body, close) {
      var curKind = txn ? txn.kind : (kind || 'expense');
      var date = h('input', { type: 'date', value: txn ? txn.date : (dateStr || todayStr()) });
      var cat = h('select', {});
      var amount = ui().amountInput(txn ? txn.amount : '');
      var memo = h('input', { type: 'text', maxlength: '50', value: txn ? txn.memo : '', autocomplete: 'off' });
      var kindBtns = h('div', { class: 'seg-group', role: 'group', 'aria-label': '종류' });
      var fDate = ui().field('날짜', date), fCat = ui().field('카테고리', cat), fAmt = ui().field('금액', amount, { unit: '원' });
      var fMemo = ui().field('메모 (선택)', memo, { hint: '주민등록번호·계좌번호·비밀번호는 입력하지 마세요. 메모는 비워도 돼요.' });

      // ---- 빠른 선택 입력: 카테고리 칩(자주 쓴 순), 금액 더하기, 날짜 칩, 최근 내역 다시 넣기, 저장 전 요약 ----
      function addDays(ds, n) {
        var p = P().util.parseDate(ds); if (!p) return ds;
        var t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
        return P().util.toDateStr(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
      }
      var chipBox = h('div', { class: 'chips', role: 'group', 'aria-label': '카테고리 고르기' });
      var fChips = h('div', { class: 'field' }, h('div', { class: 'label-strong', text: '카테고리 (눌러서 고르기)' }), chipBox);
      function drawChips() {
        ui().clear(chipBox);
        var isSaving = curKind === 'saving';
        fChips.hidden = isSaving; fCat.hidden = !isSaving;      // 저축은 목표를 고르는 목록을 그대로 써요
        if (isSaving) return;
        Array.prototype.forEach.call(cat.options, function (o) {
          chipBox.appendChild(h('button', {
            type: 'button', class: 'chipbtn', text: o.value, 'aria-pressed': cat.value === o.value ? 'true' : 'false',
            onclick: function () { cat.value = o.value; drawChips(); updateSummary(); }
          }));
        });
      }
      var amtQuick = h('div', { class: 'quick', role: 'group', 'aria-label': '금액 빠르게 더하기' });
      [[1000, '+1천'], [3000, '+3천'], [5000, '+5천'], [10000, '+1만']].forEach(function (q) {
        amtQuick.appendChild(h('button', {
          type: 'button', class: 'chipbtn', text: q[1], 'aria-label': ui().won(q[0]) + ' 더하기',
          onclick: function () { var cur = ui().parseAmount(amount.value); amount.value = ui().fmt(((cur && cur.ok) ? cur.value : 0) + q[0]); updateSummary(); }
        }));
      });
      amtQuick.appendChild(h('button', { type: 'button', class: 'chipbtn ghost', text: '지우기', 'aria-label': '금액 지우기', onclick: function () { amount.value = ''; updateSummary(); } }));
      var dateQuick = h('div', { class: 'quick', role: 'group', 'aria-label': '날짜 빠르게 고르기' });
      [['오늘', 0], ['어제', -1], ['그저께', -2]].forEach(function (d) {
        dateQuick.appendChild(h('button', { type: 'button', class: 'chipbtn', text: d[0], onclick: function () { date.value = addDays(todayStr(), d[1]); updateSummary(); } }));
      });
      var recentBox = h('div', { class: 'quick', role: 'group', 'aria-label': '최근에 쓴 것 다시 넣기' });
      var fRecent = h('div', { class: 'field' }, h('div', { class: 'label-strong', text: '최근에 쓴 것 다시 넣기 (눌러서 채우기)' }), recentBox);
      function drawRecent() {
        ui().clear(recentBox);
        var seen = {}, list = [];
        data.txns.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).forEach(function (t) {
          if (t.kind !== curKind || curKind === 'saving' || t.source === 'payroll') return;
          var key = [t.category, t.amount, t.memo].join('|');
          if (seen[key] || list.length >= 5) return;
          seen[key] = true; list.push(t);
        });
        fRecent.hidden = !!txn || !list.length;
        list.forEach(function (t) {
          recentBox.appendChild(h('button', {
            type: 'button', class: 'chipbtn', text: t.category + ' · ' + ui().won(t.amount) + (t.memo ? ' · ' + t.memo : ''),
            onclick: function () {
              cat.value = t.category;
              if (cat.value !== t.category) { cat.appendChild(h('option', { value: t.category, text: t.category })); cat.value = t.category; }   // 목록에 없는 옛 카테고리
              amount.value = ui().fmt(t.amount); memo.value = t.memo || ''; date.value = todayStr();
              drawChips(); updateSummary();
            }
          }));
        });
      }
      var saveSum = h('p', { class: 'savesum small', 'aria-live': 'polite' });
      function updateSummary() {
        var a = ui().parseAmount(amount.value);
        var label = date.value === todayStr() ? '오늘' : (date.value === addDays(todayStr(), -1) ? '어제' : date.value);
        var opt = cat.options[cat.selectedIndex];
        var catName = curKind === 'saving' ? (opt ? opt.text : '') : cat.value;
        saveSum.textContent = a.ok ? label + ' · ' + KIND_NAME[curKind] + ' · ' + catName + ' · ' + ui().won(a.value) + ' 저장해요' : '금액을 넣으면 저장 전에 한 줄 요약을 보여 드려요';
      }
      [date, amount, memo].forEach(function (el) { el.addEventListener('input', updateSummary); el.addEventListener('change', updateSummary); });
      cat.addEventListener('change', function () { drawChips(); updateSummary(); });

      function fillCats() {
        ui().clear(cat);
        if (curKind === 'saving') {
          cat.appendChild(h('option', { value: '', text: '기타 저축' }));
          data.goals.forEach(function (g) { cat.appendChild(h('option', { value: g.id, text: '목표: ' + g.name })); });
          cat.value = txn && txn.ref ? txn.ref : '';
        } else {
          var list = CATS[curKind].slice();
          // 자주 쓴 카테고리가 앞에 오게(같으면 원래 순서)
          var cnt = {}; data.txns.forEach(function (t) { if (t.kind === curKind) cnt[t.category] = (cnt[t.category] || 0) + 1; });
          list = list.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) { return (cnt[b.c] || 0) - (cnt[a.c] || 0) || a.i - b.i; }).map(function (x) { return x.c; });
          if (txn && txn.kind === curKind && list.indexOf(txn.category) < 0) list.push(txn.category);
          list.forEach(function (c) { cat.appendChild(h('option', { value: c, text: c })); });
          cat.value = (txn && txn.kind === curKind) ? txn.category : list[0];
        }
        drawChips();
      }
      function drawKinds() {
        ui().clear(kindBtns);
        ['income', 'expense', 'saving'].forEach(function (k) {
          kindBtns.appendChild(h('button', {
            type: 'button', text: KIND_NAME[k], 'aria-pressed': k === curKind ? 'true' : 'false',
            onclick: function () { curKind = k; drawKinds(); fillCats(); drawRecent(); updateSummary(); }
          }));
        });
      }
      drawKinds(); fillCats(); drawRecent(); updateSummary();
      body.appendChild(h('div', { class: 'field' }, h('div', { class: 'label-strong', text: '종류' }), kindBtns));
      body.appendChild(fRecent);
      body.appendChild(fChips); body.appendChild(fCat);
      body.appendChild(fAmt); body.appendChild(amtQuick);
      body.appendChild(fDate); body.appendChild(dateQuick);
      body.appendChild(fMemo);
      body.appendChild(saveSum);
      body.appendChild(h('div', { class: 'btn-row' },
        h('button', {
          type: 'button', class: 'btn', text: '저장', onclick: function () {
            var ok = true; fDate.setError(''); fAmt.setError('');
            if (!P().util.parseDate(date.value)) { fDate.setError('날짜를 골라 주세요.'); ok = false; }
            var a = ui().parseAmount(amount.value); if (!a.ok) { fAmt.setError(a.text); ok = false; }
            if (!ok) return;
            var category, ref = '';
            if (curKind === 'saving') {
              ref = cat.value;
              var g = data.goals.filter(function (x) { return x.id === ref; })[0];
              category = g ? g.name : '기타 저축';
            } else category = cat.value;
            var obj = Object.assign({ source: 'manual' }, txn || {}, { date: date.value, kind: curKind, category: category, amount: a.value, memo: memo.value.trim(), ref: ref });
            var r = Alba.store.upsert('txns', obj);
            if (!r.ok) { ui().showError(r); return; }
            ui().state.ym = P().util.ymOf(date.value);
            ui().toast('저장했어요.'); close();
          }
        }),
        h('button', { type: 'button', class: 'btn ghost', text: '취소', onclick: close })));
    });
  }

  function deleteTxn(t) {
    if (!ui().confirm('이 내역을 삭제할까요? 되돌릴 수 없어요.')) return;
    var r = Alba.store.remove('txns', t.id); if (!r.ok) ui().showError(r); else ui().toast('삭제했어요.');
  }

  function render(box) {
    var data = Alba.store.getData(), ym = ui().state.ym;
    box.appendChild(h('h1', { class: 'page-title', text: '가계부' }));
    box.appendChild(ui().monthNav(ym, function (n) { ui().state.ym = n; ui().rerender(); }));
    box.appendChild(summaryCard(data, ym));

    box.appendChild(h('div', { class: 'btn-row', style: { margin: '0 0 12px' } },
      ['expense', 'income', 'saving'].map(function (k) {
        return h('button', { type: 'button', class: 'btn' + (k === 'expense' ? '' : ' secondary'), text: KIND_NAME[k] + ' 추가', onclick: function () { openTxnForm(k, ym === P().util.ymOf(todayStr()) ? todayStr() : ym + '-01'); } });
      })));

    var cur = summarizeMonth(data, ym);

    // 내역
    var list = h('div', { class: 'card' }, h('h2', { text: '내역' }));
    if (cur.payrollSummary.byJob.length) {
      list.appendChild(h('button', { type: 'button', class: 'item daybtn', onclick: function () { ui().goTab('payroll'); } },
        h('div', { class: 'l1', text: '알바비 (자동 계산, 세후 예상) +' + ui().won(cur.parts.payrollNet) }),
        h('div', { class: 'l2', text: '일한 달 기준 예상치예요. 눌러서 급여 탭에서 풀이를 볼 수 있어요.' })));
    }
    var txns = data.txns.filter(function (t) { return String(t.date).slice(0, 7) === ym && !(t.source === 'payroll' && t.kind === 'income'); })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    if (!txns.length) list.appendChild(h('p', { class: 'empty', text: '이 달에 적은 수입·지출·저축이 없어요.' }));
    var lastDate = null, group = null;
    txns.forEach(function (t) {
      if (t.date !== lastDate) { lastDate = t.date; group = h('div', { class: 'daygroup' }, h('h3', { text: ui().dateLabel(t.date) })); list.appendChild(group); }
      var sign = t.kind === 'income' ? '+' : t.kind === 'expense' ? '−' : '';
      group.appendChild(h('div', { class: 'txn' },
        h('div', { class: 'grow' },
          h('div', {}, ui().badge(KIND_NAME[t.kind] || t.kind), ' ', h('span', { class: 't wrap-text', text: t.category })),
          t.memo ? h('div', { class: 'small muted wrap-text', text: t.memo }) : null,
          h('div', { class: 'btns' },
            h('button', { type: 'button', class: 'btn ghost small', text: '수정', onclick: function () { openTxnForm(t.kind, t.date, t); } }),
            h('button', { type: 'button', class: 'btn ghost small', text: '삭제', onclick: function () { deleteTxn(t); } }))),
        h('div', { class: 'amt', text: sign + ui().won(t.amount) })));
    });
    box.appendChild(list);

    // 카테고리 합계
    if (cur.byCategory.length) {
      var cc = h('div', { class: 'card' }, h('h2', { text: '카테고리 합계' }));
      ['expense', 'income', 'saving'].forEach(function (k) {
        var rows = cur.byCategory.filter(function (c) { return c.kind === k; });
        if (!rows.length) return;
        var total = k === 'expense' ? cur.expense : k === 'saving' ? cur.saving : cur.parts.manualIncome;
        cc.appendChild(h('h3', { text: KIND_NAME[k] + (k === 'income' ? ' (직접 입력한 것만)' : '') }));
        rows.forEach(function (r) {
          cc.appendChild(h('div', { class: 'catrow' }, h('span', { class: 'wrap-text', text: r.category }), h('span', { text: ui().won(r.amount) })));
          cc.appendChild(h('div', { class: 'mini', 'aria-hidden': 'true' }, h('span', { style: { width: (total ? r.amount * 100 / total : 0) + '%' } })));
        });
      });
      box.appendChild(cc);
    }

    box.appendChild(goalsBlock(data, {}));
  }

  Alba.views.ledger = { render: render, summaryCard: summaryCard, goalsBlock: goalsBlock, openTxnForm: openTxnForm, openGoalForm: openGoalForm };
})(typeof window !== 'undefined' ? window : globalThis);
