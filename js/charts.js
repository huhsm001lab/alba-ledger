/* 홈 그래프 3종(Alba.views.charts): 월 수입·지출·저축 막대 / 카테고리 도넛 / 돈이 쓰이는 흐름 곡선.
   - 계산 부분(barsData, donutData, flowData, monotonePath)은 화면 없이 node 에서 테스트할 수 있어요.
   - 값은 Alba.ledger.summarizeMonth 결과와 txns 만 써요. 새로 세금·금액을 만들어 내지 않아요.
   - 색만으로 구분하지 않도록 값 글자, 선 모양(실선·점선), 직접 이름 라벨, 표 보기를 함께 둬요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};

  function P() {
    if (Alba.payroll) return Alba.payroll;
    if (typeof require === 'function' && typeof module !== 'undefined') return require('./payroll.js');
    throw new Error('payroll 모듈이 필요해요');
  }
  function L() {
    if (Alba.ledger) return Alba.ledger;
    if (typeof require === 'function' && typeof module !== 'undefined') return require('./ledger.js');
    throw new Error('ledger 모듈이 필요해요');
  }

  var MIN_FLOW_DAYS = 4;       // 지출을 쓴 날이 이보다 적으면 곡선 대신 숫자 카드(차트 가이드: 점 4개 미만은 통계 카드)
  var MAX_SLICES = 5;          // 도넛은 5조각 이하(그 밖은 '그 밖'으로 합침)

  // ---------- 1. 막대 ----------
  function barsData(sum) {
    var items = [
      { key: 'income', label: '받은 돈', sign: '+', amount: sum.income },
      { key: 'expense', label: '쓴 돈', sign: '−', amount: sum.expense },
      { key: 'saving', label: '저축', sign: '', amount: sum.saving }
    ];
    var max = 0; items.forEach(function (i) { if (i.amount > max) max = i.amount; });
    items.forEach(function (i) {
      i.pct = max > 0 && i.amount > 0 ? Math.max(3, Math.round(i.amount * 100 / max)) : 0;   // 값이 있으면 너무 얇아 안 보이지 않게 3% 이상
    });
    return items;
  }

  // ---------- 1-2. 돈 배터리 ----------
  // 받은 돈을 100%로 보고, 쓰고(빠지고) 저축하면(옮겨 가면) 줄어드는 '남은 돈'을 배터리로 보여 줘요.
  // 단계(level): good(60%~) / ok(30~59%) / low(10~29%) / critical(1~9%) / empty(0원) / deficit(적자) / none(받은 돈 없음)
  var BATTERY_MESSAGE = {
    none: '받은 돈을 먼저 적으면 배터리가 채워져요',
    good: '든든해요! 배터리가 넉넉해요',
    ok: '아직 여유 있어요',
    low: '슬슬 아껴 써야 해요',
    critical: '거의 방전이에요! 이번 달은 아껴 써요',
    empty: '방전됐어요. 남은 돈이 0원이에요',
    deficit: '방전이에요. 쓴 돈과 저축이 받은 돈보다 많아요'
  };
  function batteryData(sum) {
    var income = sum.income, remaining = sum.remaining;
    var b = { income: income, spent: sum.expense, saved: sum.saving, remaining: remaining, pct: 0, level: 'none', over: 0 };
    if (!(income > 0)) return b;                       // 받은 돈이 없으면 비율을 구할 수 없어요
    if (remaining < 0) { b.level = 'deficit'; b.over = -remaining; return b; }
    if (remaining === 0) { b.level = 'empty'; return b; }
    b.pct = Math.min(100, Math.max(1, Math.round(remaining * 100 / income)));   // 남아 있으면 최소 1%로 보여요
    b.level = b.pct >= 60 ? 'good' : b.pct >= 30 ? 'ok' : b.pct >= 10 ? 'low' : 'critical';
    return b;
  }

  // ---------- 2. 도넛 ----------
  // 지출만. 큰 순서로 4개 + '그 밖'. 비율은 합이 정확히 100이 되도록 큰 나머지 방식으로 정수 반올림.
  function donutData(sum) {
    var total = sum.expense;
    var cats = (sum.byCategory || []).filter(function (c) { return c.kind === 'expense' && c.amount > 0; })
      .sort(function (a, b) { return b.amount - a.amount; });
    if (!total || !cats.length) return { total: 0, slices: [] };
    var slices;
    if (cats.length <= MAX_SLICES) slices = cats.map(function (c) { return { label: c.category, amount: c.amount }; });
    else {
      slices = cats.slice(0, MAX_SLICES - 1).map(function (c) { return { label: c.category, amount: c.amount }; });
      var rest = 0; cats.slice(MAX_SLICES - 1).forEach(function (c) { rest += c.amount; });
      slices.push({ label: '그 밖', amount: rest });
    }
    var exact = slices.map(function (s) { return s.amount * 100 / total; });
    var floor = exact.map(Math.floor), left = 100 - floor.reduce(function (a, b) { return a + b; }, 0);
    exact.map(function (e, i) { return { i: i, r: e - Math.floor(e) }; })
      .sort(function (a, b) { return b.r - a.r || a.i - b.i; })
      .slice(0, left).forEach(function (o) { floor[o.i] += 1; });
    slices.forEach(function (s, i) { s.pct = floor[i]; });
    return { total: total, slices: slices };
  }

  // ---------- 3. 흐름 곡선 ----------
  // 일별 누적 쓴 돈과 '남은 돈'(= 받은 돈 − 누적 쓴 돈 − 누적 저축). 받은 돈은 월 요약과 같은 값(알바 예상 실수령 포함).
  function flowData(data, ym, today) {
    var U = P().util, y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    var dim = U.daysInMonth(y, m), todayYm = U.ymOf(today);
    var lastDay = ym === todayYm ? Number(today.slice(8, 10)) : (ym < todayYm ? dim : 0);
    var spend = {}, save = {}, spendDays = {};
    (data.txns || []).forEach(function (t) {
      if (String(t.date).slice(0, 7) !== ym) return;
      if (t.source === 'payroll' && t.kind === 'income') return;
      var d = Number(String(t.date).slice(8, 10));
      if (t.kind === 'expense') { spend[d] = (spend[d] || 0) + t.amount; spendDays[d] = true; }
      else if (t.kind === 'saving') save[d] = (save[d] || 0) + t.amount;
    });
    var income = L().summarizeMonth(data, ym).income;
    var points = [], cs = 0, cv = 0, d;
    for (d = 1; d <= lastDay; d++) {
      cs += spend[d] || 0; cv += save[d] || 0;
      points.push({ day: d, spend: cs, saving: cv, remaining: income - cs - cv, changed: !!((spend[d]) || (save[d])) });
    }
    return {
      ym: ym, dim: dim, lastDay: lastDay, income: income, points: points,
      totalSpend: cs, totalSaving: cv, remaining: income - cs - cv,
      distinctDays: Object.keys(spendDays).length, enough: Object.keys(spendDays).length >= MIN_FLOW_DAYS
    };
  }

  // 부드러운 곡선(단조 3차 보간: 값이 튀어 오르거나 꺼지지 않아요). 점은 [x, y] 목록, x는 증가.
  function r1(v) { return Math.round(v * 10) / 10; }
  function monotonePath(p) {
    var n = p.length;
    if (!n) return '';
    if (n === 1) return 'M' + r1(p[0][0]) + ' ' + r1(p[0][1]);
    var dx = [], m = [], t = [], i;
    for (i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (i = 1; i < n - 1; i++) t[i] = (m[i - 1] * m[i] <= 0) ? 0 : (m[i - 1] + m[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      var a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) { var tau = 3 / Math.sqrt(s); t[i] = tau * a * m[i]; t[i + 1] = tau * b * m[i]; }
    }
    var d = 'M' + r1(p[0][0]) + ' ' + r1(p[0][1]);
    for (i = 0; i < n - 1; i++) {
      d += ' C' + r1(p[i][0] + dx[i] / 3) + ' ' + r1(p[i][1] + t[i] * dx[i] / 3) + ' ' +
        r1(p[i + 1][0] - dx[i] / 3) + ' ' + r1(p[i + 1][1] - t[i + 1] * dx[i] / 3) + ' ' + r1(p[i + 1][0]) + ' ' + r1(p[i + 1][1]);
    }
    return d;
  }

  var api = { barsData: barsData, batteryData: batteryData, BATTERY_MESSAGE: BATTERY_MESSAGE, donutData: donutData, flowData: flowData, monotonePath: monotonePath, MIN_FLOW_DAYS: MIN_FLOW_DAYS, MAX_SLICES: MAX_SLICES };
  Alba.charts = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- 화면 ----------
  var NS = 'http://www.w3.org/2000/svg';
  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }
  function svg(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  var SLICE_VARS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5'];

  // 손으로 그린 듯한 돈 배터리. 남은 돈 %는 배터리 가운데 알약 모양 칸에 크게 보여 줘요(글자 대비 확보).
  function batteryBlock(sum) {
    var b = batteryData(sum);
    var box = h('div', { class: 'chart-block battery-block' }, h('h3', { text: '이번 달 돈 배터리' }));
    var IW = 230;                                                    // 안쪽 칸 너비(눈금 단위)
    var label = b.level === 'none' ? '돈 배터리: 아직 받은 돈이 없어요.'
      : '돈 배터리: ' + (b.level === 'deficit' ? '적자 ' + ui().won(b.over) : '남은 돈 ' + b.pct + '%') + '. ' +
        BATTERY_MESSAGE[b.level] + '. 받은 돈 ' + ui().won(b.income) + ', 쓴 돈 ' + ui().won(b.spent) + ', 저축 ' + ui().won(b.saved) + ', 남은 돈 ' + ui().won(b.remaining) + '.';
    var s = svg('svg', { viewBox: '0 0 300 116', role: 'img', class: 'battery lvl-' + b.level, 'aria-label': label });
    var defs = svg('defs'), f = svg('filter', { id: 'alba-sketch', x: '-10%', y: '-25%', width: '120%', height: '150%' });
    f.appendChild(svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.03', numOctaves: '2', seed: '4', result: 'n' }));
    f.appendChild(svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: '3', xChannelSelector: 'R', yChannelSelector: 'G' }));
    defs.appendChild(f); s.appendChild(defs);
    var sk = svg('g', { filter: 'url(#alba-sketch)' });
    sk.appendChild(svg('rect', { x: '18', y: '28', width: String(IW), height: '60', rx: '10', class: 'btrack' }));
    if (b.pct > 0) sk.appendChild(svg('rect', { x: '18', y: '28', width: '0', height: '60', rx: '10', class: 'bfill', style: 'width:' + r1(IW * b.pct / 100) + 'px' }));
    sk.appendChild(svg('rect', { x: '8', y: '18', width: '250', height: '80', rx: '18', class: 'bbody' }));      // 몸통 테두리
    sk.appendChild(svg('rect', { x: '262', y: '44', width: '20', height: '28', rx: '6', class: 'bcap' }));        // 배터리 머리
    s.appendChild(sk);
    s.appendChild(svg('rect', { x: '88', y: '44', width: '110', height: '30', rx: '15', class: 'bpill' }));
    s.appendChild(svg('text', { x: '143', y: '66', 'text-anchor': 'middle', class: 'bpct' }, b.level === 'none' ? '—' : b.level === 'deficit' ? '적자' : b.pct + '%'));
    box.appendChild(s);
    box.appendChild(h('p', { class: 'battery-msg lvl-' + b.level, text: BATTERY_MESSAGE[b.level] }));
    if (b.level !== 'none') {
      box.appendChild(h('div', { class: 'statrow stat3' },
        h('div', { class: 'stat' }, h('div', { class: 'small muted', text: '받은 돈' }), h('div', { class: 'big2', text: '+' + ui().won(b.income) })),
        h('div', { class: 'stat' }, h('div', { class: 'small muted', text: '쓴 돈' }), h('div', { class: 'big2', text: '−' + ui().won(b.spent) })),
        h('div', { class: 'stat' }, h('div', { class: 'small muted', text: '저축' }), h('div', { class: 'big2', text: ui().won(b.saved) })),
        h('div', { class: 'stat' }, h('div', { class: 'small muted', text: b.level === 'deficit' ? '모자란 돈' : '남은 돈' }), h('div', { class: 'big2', text: ui().won(b.level === 'deficit' ? b.over : b.remaining) }))));
    }
    return box;
  }

  function barsBlock(sum) {
    var box = h('div', { class: 'chart-block' }, h('h3', { text: '이번 달 받은 돈 · 쓴 돈 · 저축' }));
    barsData(sum).forEach(function (b) {
      var text = (b.sign ? b.sign : '') + ui().won(b.amount);
      box.appendChild(h('div', { class: 'barrow' },
        h('div', { class: 'bartop' }, h('span', { text: b.label }), h('span', { class: 'val', text: text })),
        h('div', { class: 'track', 'aria-hidden': 'true' }, h('span', { class: 'fill ' + b.key, style: { width: b.pct + '%' } }))));
    });
    return box;
  }

  function donutBlock(sum) {
    var d = donutData(sum);
    var box = h('div', { class: 'chart-block' }, h('h3', { text: '쓴 돈은 어디에 썼을까요?' }));
    if (!d.slices.length) { box.appendChild(h('p', { class: 'muted', text: '이번 달 지출을 적으면 카테고리별 비율이 보여요.' })); return box; }
    var R = 15.9155, C = 2 * Math.PI * R, off = 0;   // 둘레가 100이 되는 반지름: 조각 길이 = 비율
    var label = '카테고리별 지출 비율: ' + d.slices.map(function (s) { return s.label + ' ' + s.pct + '%'; }).join(', ');
    var g = svg('svg', { viewBox: '0 0 42 42', role: 'img', 'aria-label': label, class: 'donut' });
    g.appendChild(svg('circle', { cx: '21', cy: '21', r: String(R), fill: 'none', 'stroke-width': '6', class: 'donut-bg' }));
    d.slices.forEach(function (s, i) {
      var len = Math.max(0, s.pct - 0.8);   // 조각 사이 작은 틈
      g.appendChild(svg('circle', {
        cx: '21', cy: '21', r: String(R), fill: 'none', 'stroke-width': '6', class: 'slice',
        stroke: 'var(' + SLICE_VARS[i % SLICE_VARS.length] + ')',
        'stroke-dasharray': r1(len) + ' ' + r1(100 - len), 'stroke-dashoffset': r1(25 - off),
        transform: 'rotate(0 21 21)', pathLength: '100'
      }));
      off += s.pct;
    });
    // pathLength=100 이라 둘레 대신 100 단위로 계산
    var ul = h('ul', { class: 'legend' });
    d.slices.forEach(function (s, i) {
      ul.appendChild(h('li', {},
        h('span', { class: 'sw', 'aria-hidden': 'true', style: { background: 'var(' + SLICE_VARS[i % SLICE_VARS.length] + ')' } }),
        h('span', { class: 'grow wrap-text', text: s.label }),
        h('span', { class: 'pct', text: s.pct + '%' }),
        h('span', { class: 'muted amt', text: ui().won(s.amount) })));
    });
    box.appendChild(h('div', { class: 'donut-wrap' }, g, ul));
    return box;
  }

  function flowBlock(data, ym) {
    var f = flowData(data, ym, P().util.todayStr());
    var box = h('div', { class: 'chart-block flow' }, h('h3', { text: '돈이 쓰이는 흐름' }));
    if (!f.enough) {
      box.appendChild(h('p', { class: 'muted', text: '지출을 쓴 날이 ' + MIN_FLOW_DAYS + '일 이상 쌓이면 곡선으로 보여 드려요. (지금 ' + f.distinctDays + '일)' }));
      box.appendChild(h('div', { class: 'statrow' },
        h('div', { class: 'stat' }, h('div', { class: 'small muted', text: '지금까지 쓴 돈' }), h('div', { class: 'big2', text: ui().won(f.totalSpend) })),
        h('div', { class: 'stat' }, h('div', { class: 'small muted', text: '남은 돈' }), h('div', { class: 'big2', text: ui().won(f.remaining) }))));
      return box;
    }
    var W = 340, H = 190, ml = 10, mr = 74, mt = 14, mb = 28;     // 오른쪽은 직접 이름 라벨 자리
    var pw = W - ml - mr, ph = H - mt - mb;
    var ymax = Math.max(f.income, f.totalSpend, 1), ymin = Math.min(0, f.points.reduce(function (a, p) { return Math.min(a, p.remaining); }, 0));
    function X(day) { return ml + (f.lastDay === 1 ? 0 : (day - 1) * pw / (f.lastDay - 1)); }
    function Y(v) { return mt + ph - (v - ymin) * ph / (ymax - ymin || 1); }
    var spendPts = f.points.map(function (p) { return [X(p.day), Y(p.spend)]; });
    var remPts = f.points.map(function (p) { return [X(p.day), Y(p.remaining)]; });
    var last = f.points[f.points.length - 1];
    var s = svg('svg', {
      viewBox: '0 0 ' + W + ' ' + H, role: 'img', class: 'flowsvg',
      'aria-label': '1일부터 ' + f.lastDay + '일까지 돈이 쓰이는 흐름. 지금까지 쓴 돈 ' + ui().won(last.spend) + ', 남은 돈 ' + ui().won(last.remaining) + '. 아래 표로도 볼 수 있어요.'
    });
    s.appendChild(svg('line', { x1: ml, x2: ml + pw, y1: r1(Y(0)), y2: r1(Y(0)), class: 'zero' }));
    s.appendChild(svg('path', { d: monotonePath(spendPts) + ' L' + r1(X(last.day)) + ' ' + r1(Y(0)) + ' L' + r1(X(1)) + ' ' + r1(Y(0)) + ' Z', class: 'area' }));
    s.appendChild(svg('path', { d: monotonePath(remPts), class: 'line rem' }));
    s.appendChild(svg('path', { d: monotonePath(spendPts), class: 'line spend' }));
    [1, Math.round((1 + f.lastDay) / 2), f.lastDay].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (day) {
      s.appendChild(svg('text', { x: r1(X(day)), y: H - 8, 'text-anchor': day === 1 ? 'start' : (day === f.lastDay ? 'end' : 'middle'), class: 'tick' }, day + '일'));
    });
    var yS = Y(last.spend), yR = Y(last.remaining);
    if (Math.abs(yS - yR) < 14) { if (yS <= yR) { yS -= 7; yR += 7; } else { yS += 7; yR -= 7; } }   // 끝 라벨이 겹치지 않게
    s.appendChild(svg('circle', { cx: r1(X(last.day)), cy: r1(Y(last.spend)), r: '3.5', class: 'dot spend' }));
    s.appendChild(svg('circle', { cx: r1(X(last.day)), cy: r1(Y(last.remaining)), r: '3.5', class: 'dot rem' }));
    s.appendChild(svg('text', { x: r1(X(last.day) + 8), y: r1(yS + 4), class: 'endlabel spend' }, '쓴 돈'));
    s.appendChild(svg('text', { x: r1(X(last.day) + 8), y: r1(yR + 4), class: 'endlabel rem' }, '남은 돈'));
    box.appendChild(s);

    box.appendChild(h('div', { class: 'legend2' },
      h('span', {}, svgSample('spend'), ' 쓴 돈(누적, 실선) ' + ui().won(last.spend)),
      h('span', {}, svgSample('rem'), ' 남은 돈(점선) ' + ui().won(last.remaining))));

    var rows = f.points.filter(function (p) { return p.changed || p.day === f.lastDay; });
    var table = h('table', { class: 'chart-table' }, h('caption', { class: 'small muted', text: '일별 누적 값(기록이 있는 날과 마지막 날)' }),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: '날짜' }), h('th', { scope: 'col', text: '쓴 돈(누적)' }), h('th', { scope: 'col', text: '남은 돈' }))));
    var tb = h('tbody', {});
    rows.forEach(function (p) { tb.appendChild(h('tr', {}, h('td', { text: p.day + '일' }), h('td', { text: ui().won(p.spend) }), h('td', { text: ui().won(p.remaining) }))); });
    table.appendChild(tb);
    box.appendChild(h('details', { class: 'chart-details' }, h('summary', { text: '표로 보기' }), table));
    return box;
  }
  function svgSample(kind) {
    var s = svg('svg', { viewBox: '0 0 28 8', width: '28', height: '8', 'aria-hidden': 'true', class: 'sample' });
    s.appendChild(svg('line', { x1: '1', x2: '27', y1: '4', y2: '4', class: 'line ' + kind }));
    return s;
  }

  function card(data, ym) {
    var sum = L().summarizeMonth(data, ym);
    var box = h('div', { class: 'card charts' }, h('h2', { text: '한눈에 보는 돈 흐름' }));
    if (!sum.income && !sum.expense && !sum.saving) {
      box.appendChild(h('p', { class: 'empty', text: '수입·지출·저축을 적으면 그래프가 여기에 나타나요.' }));
      return box;
    }
    box.appendChild(batteryBlock(sum));
    box.appendChild(donutBlock(sum));
    box.appendChild(flowBlock(data, ym));
    var foot = '남은 돈 = 받은 돈 − 쓴 돈 − 저축. 알바 부분은 일한 달 기준 예상치예요.';
    box.appendChild(h('p', { class: 'hint', text: foot }));
    if (sum.unconfirmed && ui().lowerBadge) box.appendChild(h('p', {}, ui().lowerBadge(), ' 일부 세금이 미반영이라 받은 돈이 실제보다 많게 보일 수 있어요.'));
    return box;
  }

  Alba.views.charts = { card: card };
})(typeof window !== 'undefined' ? window : globalThis);
