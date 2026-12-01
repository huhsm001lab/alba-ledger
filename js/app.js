/* 시작·탭 이동·홈 화면·공통 도우미(Alba.ui)
   규칙: 글자는 textContent/createTextNode 로만 넣고, 세금·급여 계산은 Alba.tax / Alba.payroll 이 해요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  var U = function () { return Alba.payroll.util; };

  // ---------- 용어 풀이 (PRD 7-0 범위 안에서만) ----------
  var GLOSSARY = [
    ['원천징수', '돈을 주는 사람(사장님)이 내 몫의 세금을 미리 떼서 대신 나라에 내는 것이에요.'],
    ['국세', '나라가 걷는 세금이에요. 소득세가 여기에 들어요.'],
    ['지방세', '내가 사는 시·군·구가 걷는 세금이에요. 지방소득세가 여기에 들어요.'],
    ['소득세', '번 돈에 붙는 국세예요.'],
    ['지방소득세', '소득세의 10%를 지방에 내는 세금이에요.'],
    ['소액부징수', '세금이 1,000원 미만이면 안 떼요. (계산한 소득세가 1,000원 미만이면 세금을 떼지 않는 규칙이에요.)'],
    ['산출세액', '세율을 곱해서 처음 나온 세금 금액이에요. 여기서 공제를 빼면 실제로 떼는 소득세가 돼요.'],
    ['간이세액표', '월급을 줄 때 소득세를 얼마 뗄지 월급 구간별로 정해 둔 표예요. 이 앱은 아직 반영하지 못했어요.'],
    ['4대보험', '국민연금·건강보험·고용보험처럼 보험료를 내는 제도예요. 이 앱은 내가 내는 몫만 계산해요.'],
    ['3.3%(사업소득)', '소득세 3%와 지방소득세 0.3%를 미리 떼는 방식이에요. 다음 해 5월 종합소득세 신고로 최종 정산돼요.'],
    ['일용직', '일당으로 받는 근로소득이에요. 하루 일당마다 세금을 따로 계산해요.'],
    ['세전/세후(실수령)', '세전은 세금을 떼기 전 금액, 세후(실수령)는 세금과 보험료를 뗀 뒤 실제로 받는 금액이에요.']
  ];
  var TYPE_LABEL = { biz33: '3.3% 떼는 알바(사업소득)', daily: '일용직(일당제)', insured: '4대보험(월급제)', none: '세금 없음' };
  var TYPE_DESC = {
    biz33: '3.3% 떼는 알바(사업소득): 프리랜서처럼 지급액에서 3.3%를 미리 떼고 받아요.',
    daily: '일용직(일당제): 일당마다 세금을 따로 계산해요.',
    insured: '4대보험(월급제): 국민연금·건강보험·고용보험 등을 월급에서 떼요.',
    none: '세금 없음: 직접 입력·용돈처럼 받은 금액 그대로 계산해요.'
  };
  var DISCLAIMER = '예상치예요. 실제 급여명세서·입금액과 다를 수 있어요.';
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  // ---------- 요소 만들기 ----------
  function appendKids(el, kids) {
    kids.forEach(function (k) {
      if (k == null || k === false) return;
      if (Array.isArray(k)) appendKids(el, k);
      else if (k instanceof Node) el.appendChild(k);
      else el.appendChild(document.createTextNode(String(k)));
    });
  }
  function h(tag, attrs) {
    var el = document.createElement(tag), after = [];
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden') after.push([k, v]);
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { el.style[s] = v[s]; });
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    appendKids(el, Array.prototype.slice.call(arguments, 2));
    after.forEach(function (p) { el[p[0]] = (p[0] === 'value') ? p[1] : !!p[1]; });
    return el;
  }
  function el(id) { return document.getElementById(id); }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // ---------- 숫자·글자 표시 ----------
  function fmt(n) { return String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function won(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '미반영';
    return (n < 0 ? '−' : '') + fmt(n) + '원';
  }
  function shortWon(n) {            // 캘린더 칸용 줄임 표기(표시 전용)
    if (n < 10000) return fmt(n);
    var m = Math.round(n / 1000) / 10;
    return (m % 1 === 0 ? String(m) : m.toFixed(1)) + '만';
  }
  function fmtMin(m) {
    var hh = Math.floor(m / 60), mm = m % 60;
    return (hh ? hh + '시간' : '') + (hh && mm ? ' ' : '') + (mm ? mm + '분' : (hh ? '' : '0분'));
  }
  function ymLabel(ym) { return ym.slice(0, 4) + '년 ' + Number(ym.slice(5, 7)) + '월'; }
  function dateLabel(ds) {
    var p = U().parseDate(ds); if (!p) return ds;
    return p.m + '월 ' + p.d + '일 (' + WEEK[U().weekday(p.y, p.m, p.d)] + ')';
  }

  // ---------- 알림/확인 ----------
  var toastTimer = null;
  function toast(msg, bad) {
    var t = el('toast'); if (!t) return;
    t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast'; }, bad ? 5000 : 3000);
  }
  function clearToast() {
    var t = el('toast'); clearTimeout(toastTimer);
    if (t) { t.className = 'toast'; t.textContent = ''; }
  }
  function confirmBox(msg) { return root.confirm(msg); }
  function showError(res, fallback) {   // store 가 준 쉬운 말 오류 보여주기
    toast((res && res.error && res.error.text) || fallback || '저장하지 못했어요. 잠시 뒤 다시 해 보세요.', true);
  }

  // ---------- 시트(아래에서 올라오는 창) ----------
  var current = null;
  function closeSheet() { if (current) current.close(); }
  function sheet(title, build) {
    closeSheet();
    var prev = document.activeElement;
    var body = h('div', { class: 'sheet-body' });
    var overlay = h('div', { class: 'overlay' });
    var panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
      h('div', { class: 'sheet-head' }, h('h2', { text: title }),
        h('button', { type: 'button', class: 'btn ghost', text: '닫기', 'aria-label': title + ' 닫기', onclick: function () { close(); } })),
      body);
    overlay.appendChild(panel);
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) close(); });
    function onKey(e) {
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab') return;
      var f = panel.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])');
      var list = Array.prototype.filter.call(f, function (n) { return !n.disabled && n.offsetParent !== null; });
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    function close() {
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.body.classList.remove('noscroll');
      if (current && current.overlay === overlay) current = null;
      if (prev && prev.focus && document.body.contains(prev)) { try { prev.focus(); } catch (e) { /* 무시 */ } }
    }
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    document.body.classList.add('noscroll');
    current = { close: close, overlay: overlay };
    build(body, close);
    panel.focus();
    return { close: close, body: body };
  }

  // ---------- 폼 도우미 ----------
  var fieldN = 0;
  function field(label, input, opts) {
    opts = opts || {};
    var id = input.id || (input.id = 'f' + (++fieldN));
    var err = h('div', { class: 'err', id: id + '-err', role: 'alert' });
    input.setAttribute('aria-describedby', id + '-err');
    var control = opts.unit ? h('div', { class: 'inputrow' }, input, h('span', { class: 'unit', text: opts.unit })) : input;
    var wrap = h('div', { class: 'field' }, h('label', { for: id, text: label }),
      opts.hint ? h('div', { class: 'hint', text: opts.hint }) : null, control, err);
    wrap.setError = function (t) {
      err.textContent = t || '';
      if (t) clearToast();
      if (t) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    };
    wrap.input = input;
    return wrap;
  }
  function parseAmount(str, opts) {     // 금액: 쉼표 제거 후 정수만. 반환 {ok, value, text}
    opts = opts || {};
    var min = opts.min == null ? 1 : opts.min, max = opts.max == null ? 1000000000 : opts.max;
    var s = String(str == null ? '' : str).replace(/[,\s]/g, '');
    if (s === '') return { ok: false, text: '금액을 입력해 주세요.' };
    if (!/^\d+$/.test(s)) return { ok: false, text: '숫자만 입력해 주세요. 소수점이나 글자, 마이너스는 쓸 수 없어요.' };
    var v = Number(s);
    if (v < min) return { ok: false, text: min === 0 ? '0 이상으로 입력해 주세요.' : fmt(min) + '원 이상으로 입력해 주세요.' };
    if (v > max) return { ok: false, text: fmt(max) + '원 이하로 입력해 주세요.' };
    return { ok: true, value: v };
  }
  function amountInput(value) {
    return h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: value == null ? '' : String(value) });
  }

  // ---------- 월 이동 ----------
  var state = { tab: 'home', ym: null, focus: null, section: null };
  function monthNav(ym, onChange) {
    var nowYm = U().ymOf(U().todayStr());
    return h('div', { class: 'monthnav' },
      h('button', { type: 'button', class: 'btn ghost', 'aria-label': '이전 달', text: '◀', onclick: function () { onChange(U().addMonths(ym, -1)); } }),
      h('div', { class: 'label', 'aria-live': 'polite', text: ymLabel(ym) }),
      h('button', { type: 'button', class: 'btn ghost', 'aria-label': '다음 달', text: '▶', onclick: function () { onChange(U().addMonths(ym, 1)); } }),
      ym !== nowYm ? h('button', { type: 'button', class: 'btn secondary small', text: '이번 달', onclick: function () { onChange(nowYm); } }) : null);
  }

  // ---------- 작은 부품 ----------
  function badge(text, cls) { return h('span', { class: 'badge' + (cls ? ' ' + cls : ''), text: text }); }
  function typeBadge(t) { return badge(TYPE_LABEL[t] || t, 'type'); }
  function disclaimer() { return h('p', { class: 'disclaimer', text: DISCLAIMER }); }
  function lowerBadge() { return badge('이보다 적을 수 있어요', 'warn'); }
  function chip(color, name) { return h('span', { class: 'chip', style: { background: color || '#888' }, role: 'img', 'aria-label': (name || '알바처') + ' 색' }); }

  function notesList(notes) {
    var seen = {}, items = [];
    (notes || []).forEach(function (n) {
      if (seen[n.code]) return; seen[n.code] = 1;
      var strong = n.code === 'INSURED_UNDER_60H' || n.code === 'NET_MAY_BE_LOWER';
      items.push(h('li', { class: 'notice' + (strong ? ' warn strong' : '') }, (strong ? '확인해 주세요: ' : ''), n.text));
    });
    return items.length ? h('ul', { class: 'notes' }, items) : null;
  }

  function taxBar(gross, national, local, insurance, net, unconfirmed) {   // 가로 막대(표시 전용)
    var parts = [['s-national', '국세', national], ['s-local', '지방세', local], ['s-insurance', '4대보험', insurance], ['s-net', '실수령', net]];
    var bar = h('div', { class: 'bar', role: 'img', 'aria-label': '세전 ' + won(gross) + '의 나뉨: ' + parts.map(function (p) {
      return p[1] + ' ' + ((unconfirmed && (p[0] === 's-national' || p[0] === 's-local')) ? '−' + won(p[2]) + ' (일부 미반영)' : won(p[2]));
    }).join(', ') });
    parts.forEach(function (p) {
      if (!gross || !p[2] || p[2] <= 0) return;
      bar.appendChild(h('span', { class: p[0], style: { width: (p[2] * 100 / gross) + '%' }, title: p[1] + ' ' + won(p[2]) }));
    });
    var legend = h('div', { class: 'legend' }, parts.map(function (p) {
      return h('span', {}, h('span', { class: 'sw ' + p[0] }), p[1]);
    }));
    return h('div', {}, bar, legend);
  }

  var KIND_TAG = { national: '국세', local: '지방세', insurance: '4대보험' };
  function dedupNotes(ex) {   // 단계 풀이에 이미 같은 말이 있는 '미반영' 안내는 한 번만
    var skip = { LTC_UNCONFIRMED: 'longTermCare', INCOME_TAX_UNCONFIRMED: 'incomeTax' };
    return (ex.notes || []).filter(function (n) {
      var k = skip[n.code]; if (!k) return true;
      return !ex.steps.some(function (s) { return s.key === k && s.amount == null; });
    });
  }
  function explainBlock(ex) {
    var ol = h('ol', {});
    ex.steps.forEach(function (s) {
      ol.appendChild(h('li', { class: s.kind ? 'k-' + s.kind : '' },
        h('div', { class: 'head' }, h('span', {}, s.mark + ' ' + s.label + (s.kind ? ' (' + KIND_TAG[s.kind] + ')' : '')),
          h('span', { class: 'amt' + (s.amount == null ? ' unconf' : '') }, won(s.amount))),
        s.expr ? h('div', { class: 'expr', text: s.expr }) : null,
        h('div', { class: 'plain', text: s.plain })));
    });
    return h('div', { class: 'explain' }, h('h3', { text: ex.title }), ol, notesList(dedupNotes(ex)), disclaimer());
  }

  function glossaryBlock(keys) {
    var list = GLOSSARY.filter(function (g) { return !keys || keys.indexOf(g[0]) >= 0; });
    return h('details', { class: 'card' }, h('summary', {}, h('h2', { text: '용어 풀이' })),
      h('ul', { class: 'plain' }, list.map(function (g) { return h('li', {}, h('strong', { text: g[0] + ': ' }), g[1]); })));
  }

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: filename });
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  // ---------- 화면 다시 그리기 ----------
  var pending = false;
  function render() {
    var box = el('view'); if (!box) return;
    var st = Alba.store.status();
    var y = root.scrollY;
    clear(box);
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      if (b.getAttribute('data-tab') === state.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    try {
      if (!st.ok) renderFatal(box, st);
      else if (state.tab === 'home') renderHome(box);
      else if (Alba.views[state.tab]) Alba.views[state.tab].render(box);
    } catch (e) {
      if (root.console) root.console.error(e);
      clear(box);
      box.appendChild(h('div', { class: 'card' }, h('h2', { text: '화면을 그리다 문제가 생겼어요' }),
        h('p', { text: '새로고침(F5)을 해 보세요. 저장된 데이터는 지워지지 않았어요.' }),
        h('p', { class: 'muted small', text: '계속 그러면 설정 탭의 [데이터 내보내기]로 백업해 두세요.' })));
    }
    root.scrollTo(0, y);
  }
  function scheduleRender() {
    if (pending) return; pending = true;
    setTimeout(function () { pending = false; render(); }, 0);
  }
  // goTab(탭 이름, { section: '설정 구역 id' }) — 홈 메뉴 등에서 설정의 특정 구역을 열 때 써요
  function goTab(name, opts) {
    closeSheet(); state.tab = name; state.section = (opts && opts.section) || null; render(); root.scrollTo(0, 0);
    var v = el('view'); if (v) v.focus({ preventScroll: true });
  }

  function renderFatal(box, st) {
    box.appendChild(h('div', { class: 'card' },
      h('h2', { text: '저장된 데이터를 읽지 못했어요' }),
      h('div', { class: 'notice danger strong', text: (st.error && st.error.text) || '저장된 데이터가 손상됐거나 이 앱보다 새로운 형식이에요.' }),
      h('p', { class: 'strong', text: '브라우저 데이터를 지우지 마세요. 지금은 데이터를 덮어쓰지 않도록 읽기만 가능해요.' }),
      h('p', { text: '아래 버튼으로 원본을 파일로 저장해 두면 나중에 복구할 수 있어요.' }),
      h('div', { class: 'btn-row' }, h('button', {
        type: 'button', class: 'btn', text: '원본 내보내기',
        onclick: function () { download('alba-ledger-raw-' + U().todayStr() + '.json', Alba.store.exportRaw() || ''); }
      }))));
  }

  // ---------- 홈 ----------
  function renderHome(box) {
    var data = Alba.store.getData(), ym = U().ymOf(U().todayStr());
    box.appendChild(h('h1', { class: 'page-title', text: ymLabel(ym) + ' 한눈에' }));
    var deadline = Alba.views.benefits && Alba.views.benefits.banner ? Alba.views.benefits.banner() : null;
    if (deadline) box.appendChild(deadline);

    if (!data.jobs.length) {
      box.appendChild(h('div', { class: 'card' }, h('h2', { text: '처음이시군요! 3단계로 시작해요' }),
        h('ol', { class: 'plain' },
          h('li', { text: '설정에서 알바처를 등록해요 (시급, 소득 유형)' }),
          h('li', { text: '캘린더에서 일한 날을 눌러요' }),
          h('li', { text: '급여 탭에서 세금과 실수령액(예상)을 확인해요' })),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn', text: '알바처 추가', onclick: function () { goTab('settings'); Alba.views.settings.openJobForm(); } }),
          h('button', { type: 'button', class: 'btn secondary', text: '지출 먼저 적어 보기', onclick: function () { Alba.views.ledger.openTxnForm('expense', U().todayStr()); } }))));
    }

    if (Alba.views.menu) box.appendChild(Alba.views.menu.card());   // 모든 기능으로 들어가는 바로가기 목록
    box.appendChild(Alba.views.ledger.summaryCard(data, ym));
    if (Alba.views.charts) box.appendChild(Alba.views.charts.card(data, ym));   // 홈 그래프 3종(막대·도넛·흐름 곡선)

    var sum = Alba.ledger.summarizeMonth(data, ym).payrollSummary;
    if (sum && sum.byJob.length) {
      var card = h('div', { class: 'card' }, h('h2', { text: '이번 달 알바 예상 실수령' }));
      sum.byJob.forEach(function (j) {
        var job = data.jobs.filter(function (x) { return x.id === j.jobId; })[0] || {};
        var unc = Alba.tax.sumByKind(j.result).unconfirmed;
        card.appendChild(h('div', { class: 'item' },
          h('div', { class: 'row' }, chip(job.color, job.name), h('span', { class: 't grow wrap-text', text: job.name || '(삭제된 알바처)' }), typeBadge(j.incomeType)),
          h('div', { class: 'row between' }, h('span', { class: 'small muted', text: '세전 ' + won(j.gross) }),
            h('span', { class: 't' }, '예상 실수령 ' + won(j.netAfterExtra != null ? j.netAfterExtra : j.result.net) + (j.extra && j.extra.items.length ? ' (추가 보험료 반영)' : ''), unc ? ' ' : null, unc ? lowerBadge() : null))));
      });
      card.appendChild(disclaimer());
      card.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn secondary', text: '급여 자세히 보기', onclick: function () { goTab('payroll'); } })));
      box.appendChild(card);
    }

    box.appendChild(h('div', { class: 'card' }, h('h2', { text: '빠른 입력' }),
      h('div', { class: 'btn-row' },
        h('button', {
          type: 'button', class: 'btn', text: '근무 추가', onclick: function () {
            if (!Alba.store.getAll('jobs').length) { toast('먼저 설정에서 알바처를 등록해 주세요.', true); goTab('settings'); return; }
            Alba.views.calendar.openShiftForm(U().todayStr());
          }
        }),
        h('button', { type: 'button', class: 'btn secondary', text: '지출 추가', onclick: function () { Alba.views.ledger.openTxnForm('expense', U().todayStr()); } }))));

    if (data.goals.length) box.appendChild(Alba.views.ledger.goalsBlock(data, { max: 2 }));
  }
  Alba.views.home = { render: renderHome };

  // ---------- 공개 ----------
  Alba.ui = {
    h: h, el: el, clear: clear, won: won, fmt: fmt, shortWon: shortWon, fmtMin: fmtMin, ymLabel: ymLabel, dateLabel: dateLabel,
    toast: toast, clearToast: clearToast, confirm: confirmBox, showError: showError, sheet: sheet, closeSheet: closeSheet,
    field: field, parseAmount: parseAmount, amountInput: amountInput, monthNav: monthNav,
    badge: badge, typeBadge: typeBadge, disclaimer: disclaimer, lowerBadge: lowerBadge, chip: chip,
    notesList: notesList, taxBar: taxBar, explainBlock: explainBlock, glossaryBlock: glossaryBlock, download: download,
    goTab: goTab, rerender: render, state: state,
    GLOSSARY: GLOSSARY, TYPE_LABEL: TYPE_LABEL, TYPE_DESC: TYPE_DESC, DISCLAIMER: DISCLAIMER, WEEK: WEEK, KIND_TAG: KIND_TAG
  };

  // ---------- 시작 ----------
  function start() {
    state.ym = U().ymOf(U().todayStr());
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () { goTab(b.getAttribute('data-tab')); });
    });
    Alba.store.subscribe(function () { scheduleRender(); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
