/* 혜택 탭: 세금 내역 → 혜택 카드 → 신고·신청 일정.
   판정·문구는 모두 Alba.benefits 가 준 값을 그대로 보여 줘요(여기서 새로 판정하지 않아요). */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }

  // 상태 → 모양 기호·스타일 이름 (색만으로 구분하지 않으려고 기호+글자를 같이 써요)
  var SYMBOL = { maybe: '●', check: '▲', unknown: '?', unlikely: '–' };

  function todayStr() { return Alba.payroll.util.todayStr(); }
  function hiddenIds() { return Alba.store.getProfile().hiddenSchedule || []; }

  function goProfile() { ui().state.focus = 'profile'; ui().goTab('settings'); }

  function profileEmpty(p) {
    return Object.keys(p).every(function (k) {
      if (k === 'hiddenSchedule') return true;
      if (k === 'updatedAt') return true;
      return p[k] === null || p[k] === undefined;
    });
  }

  function sourceLinks(urls, type) {
    var box = h('div', { class: 'srclinks' });
    var seen = {}, list = [], hostCount = {};
    (urls || []).forEach(function (u) {
      if (typeof u !== 'string' || u.indexOf('https://') !== 0 || seen[u]) return;
      seen[u] = true;
      var host = '';
      try { host = new URL(u).hostname; } catch (e) { host = ''; }
      list.push({ u: u, host: host });
      hostCount[host] = (hostCount[host] || 0) + 1;
    });
    var hostIdx = {};
    list.forEach(function (it, i) {
      var label = it.host ? ' (' + it.host + ')' : ' ' + (i + 1);
      if (it.host && hostCount[it.host] > 1) { hostIdx[it.host] = (hostIdx[it.host] || 0) + 1; label = ' (' + it.host + ' · ' + hostIdx[it.host] + ')'; }
      box.appendChild(h('a', { href: it.u, target: '_blank', rel: 'noopener noreferrer', class: 'srclink' },
        '출처 보기' + label, h('span', { class: 'sr-only', text: ' (새 탭에서 열려요)' })));
    });
    return box.firstChild ? box : null;
  }

  // ---------- 혜택 카드 ----------
  function cardView(c) {
    var summary = h('summary', { class: 'bsum' },
      h('span', { class: 'bsym st-' + c.status, 'aria-hidden': 'true', text: SYMBOL[c.status] || '?' }),
      h('span', { class: 'bmain' },
        h('span', { class: 'btitle', text: c.title }),
        h('span', { class: 'bbadges' },
          h('span', { class: 'badge st-' + c.status, text: (SYMBOL[c.status] || '?') + ' ' + c.statusLabel }),
          c.sourceType === 'unofficial' ? ui().badge(c.sourceLabel, 'warn') : null,
          c.stale ? ui().badge('오래된 정보일 수 있어요(확인 기한 지남)', 'warn') : null),
        h('span', { class: 'bplain', text: c.plain })));
    var det = h('details', { class: 'card bcard' }, summary);

    det.appendChild(h('p', { class: 'small strong', text: '아래 \'확인할 것\'을 모두 확인해야 알 수 있어요' }));
    if (c.reasons && c.reasons.length) {
      det.appendChild(h('h3', { text: '살펴본 결과' }));
      det.appendChild(h('ul', { class: 'reasons' }, c.reasons.map(function (r) {
        return h('li', { class: r.ok ? 'ok' : 'no' }, h('span', { class: 'rmark', 'aria-hidden': 'true', text: r.ok ? '·' : '!' }),
          h('span', { class: 'sr-only', text: r.ok ? '참고: ' : '확인 필요: ' }), h('span', { text: r.text }));
      })));
    }
    if (c.missing && c.missing.length) {
      det.appendChild(h('h3', { text: '알려 주면 더 정확해져요' }));
      det.appendChild(h('ul', { class: 'plain' }, c.missing.map(function (m) { return h('li', { text: m.text }); })));
      det.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn secondary', text: '내 정보 입력하기', onclick: goProfile })));
    }
    if (c.toVerify && c.toVerify.length) {
      det.appendChild(h('h3', { text: '직접 확인할 것' }));
      det.appendChild(h('ul', { class: 'plain' }, c.toVerify.map(function (t) { return h('li', { text: t }); })));
    }
    if (c.applyInfo) {
      det.appendChild(h('h3', { text: '신청 방법' }));
      det.appendChild(h('p', { text: c.applyInfo }));
    }
    if (c.maxAmountText) {
      det.appendChild(h('details', { class: 'amount' }, h('summary', { text: '최대 금액 보기' }),
        h('p', { class: 'wrap-text', text: c.maxAmountText }),
        c.maxAmountDetail ? h('details', { class: 'amount-detail' }, h('summary', { text: '자세히 보기' }), h('p', { class: 'wrap-text small', text: c.maxAmountDetail })) : null,
        h('p', { class: 'small muted', text: c.amountNote })));
    }
    det.appendChild(h('h3', { text: '출처' }));
    det.appendChild(h('div', { class: 'row' }, ui().badge(c.sourceLabel, c.sourceType === 'unofficial' ? 'warn' : 'type')));
    var links = sourceLinks(c.sourceUrls, c.sourceType);
    if (links) det.appendChild(links);
    det.appendChild(h('p', { class: 'small muted', text: '자료 조사일 ' + c.checkedAt + ' · 기준: ' + c.baseYear + '년 안내 · 최종 확인은 국세청 공지에서' }));
    if (c.stale) det.appendChild(h('p', { class: 'small unconf', text: '확인 기한(' + c.reviewBy + ')이 지났어요. 최신 기준과 다를 수 있어요.' }));
    return det;
  }

  function cardsSection() {
    var data = Alba.store.getData(), profile = Alba.store.getProfile();
    var res = Alba.benefits.evaluateAll(data, profile, todayStr());
    var sec = h('section', { 'aria-label': '혜택 카드' });
    sec.appendChild(h('h2', { class: 'sec-title', text: '내게 해당될 수 있는 혜택' }));
    if (profileEmpty(profile)) {
      sec.appendChild(h('div', { class: 'notice' }, h('p', { class: 'strong', text: '내 정보를 입력하면 더 정확해져요(모두 선택 사항이에요)' }),
        h('button', { type: 'button', class: 'btn secondary small', text: '내 정보 입력하기', onclick: goProfile })));
    }
    var year = Number(todayStr().slice(0, 4));
    var ysum = Alba.yearly.summarize(data, year);
    if (ysum.excludedShiftCount > 0) {
      sec.appendChild(h('div', { class: 'notice warn' }, h('p', { text: '계산에서 빠진 근무가 ' + ysum.excludedShiftCount + '건 있어서 소득이 실제보다 작게 잡혔을 수 있어요' }),
        h('button', { type: 'button', class: 'btn secondary small', text: '급여 탭에서 확인', onclick: function () { ui().goTab('payroll'); } })));
    }
    if (!ysum.monthsWithData.length) {
      sec.appendChild(h('div', { class: 'notice warn' }, h('p', { text: ysum.excludedShiftCount > 0 ? '올해 계산에 쓸 근무가 없어서 소득 기준은 판단할 수 없어요. 빠진 근무가 있어요.' : '올해 기록된 근무가 없어서 소득 기준은 판단할 수 없어요' }),
        h('button', { type: 'button', class: 'btn secondary small', text: '캘린더로 이동', onclick: function () { ui().goTab('calendar'); } })));
    }
    sec.appendChild(h('p', { class: 'small muted', text: res.incomeLimitNote }));
    res.cards.forEach(function (c) { sec.appendChild(cardView(c)); });
    sec.appendChild(h('p', { class: 'small muted', text: res.localSupportNote }));
    return sec;
  }

  // ---------- 일정 ----------
  function setHidden(id, hide) {
    var cur = hiddenIds().slice(), i = cur.indexOf(id);
    if (hide && i < 0) cur.push(id);
    if (!hide && i >= 0) cur.splice(i, 1);
    var r = Alba.store.setProfile({ hiddenSchedule: cur });
    if (!r.ok) ui().showError(r);
    return r.ok;
  }

  function scheduleSection() {
    var list = Alba.benefits.scheduleList(todayStr(), hiddenIds());
    var sec = h('section', { class: 'card', 'aria-label': '신고·신청 일정' }, h('h2', { text: '신고·신청 일정' }));
    list.forEach(function (s) {
      var soon = !s.hidden && s.state === 'open' && s.daysLeft <= 5;
      var row = h('div', { class: 'item sched' + (s.hidden ? ' dim' : '') + (soon ? ' soon' : '') },
        h('div', { class: 't wrap-text', text: s.title }),
        h('div', { class: 'small', text: s.periodText }),
        h('div', { class: 'small', text: s.endText }),
        h('div', { class: 'row' },
          h('span', { class: 'days' + (s.state === 'open' ? ' open' : ''), text: s.daysText }),
          soon ? ui().badge('▲ 곧 마감', 'warn') : null,
          ui().badge(Alba.benefits.SOURCE_LABEL[s.sourceType] || s.sourceType, s.sourceType === 'unofficial' ? 'warn' : 'type'),
          s.hidden ? ui().badge('숨김', '') : null),
        sourceLinks(s.sourceUrls, s.sourceType),
        h('div', { class: 'btn-row' }, h('button', {
          type: 'button', class: 'btn secondary small', text: s.hidden ? '다시 보이기' : '숨기기',
          'aria-label': s.title + (s.hidden ? ' 다시 보이기' : ' 숨기기'),
          onclick: function () { setHidden(s.id, !s.hidden); }
        })));
      sec.appendChild(row);
    });
    sec.appendChild(h('p', { class: 'small muted', text: Alba.benefits.NEXT_YEAR_NOTE }));
    return sec;
  }

  // ---------- 2027년 달라지는 점 (참고용, 계산·판단에는 안 쓰여요) ----------
  function upcomingSection() {
    var D = Alba.benefitsData, sec = h('details', { class: 'card', open: '' }, h('summary', {}, h('h2', { text: '2027년 달라지는 점' })));
    sec.appendChild(h('p', { class: 'small muted', text: '참고용이에요. 이 안내는 앱의 계산과 혜택 판단에는 아직 들어가지 않아요(지금은 2026년 기준). 확정 수준을 꼭 같이 확인해 주세요.' }));
    D.UPCOMING.forEach(function (u) {
      var st = D.UPCOMING_STATUS[u.status] || D.UPCOMING_STATUS.unknown;
      var item = h('div', { class: 'item' },
        h('h3', { class: 'wrap-text', text: u.title }),
        h('div', { class: 'small' }, h('span', { class: 'badge', text: st.icon + ' ' + st.label }), ' ', h('span', { class: 'muted', text: u.effective })),
        h('p', { class: 'wrap-text', text: u.plain }),
        h('p', { class: 'small muted wrap-text', text: '이 앱에서는: ' + u.appUse }));
      var links = sourceLinks(u.sourceUrls, u.sourceType); if (links) item.appendChild(links);
      item.appendChild(h('div', { class: 'small muted', text: '자료 조사일 ' + D.UPCOMING_CHECKED + ' · ' + (D.SOURCE_LABEL[u.sourceType] || '') }));
      sec.appendChild(item);
    });
    return sec;
  }

  // 곧 마감 배너(숨기지 않은 일정 중 진행 중이고 30일 이내) — 혜택 탭 맨 위와 홈에서 같이 써요
  function banner() {
    var hit = Alba.benefits.scheduleList(todayStr(), hiddenIds()).filter(function (s) {
      return !s.hidden && s.state === 'open' && s.daysLeft <= 30;
    })[0];
    if (!hit) return null;
    return h('div', { class: 'notice warn deadline', role: 'status' }, h('span', { class: 'strong', text: '▲ ' + hit.title + ': ' + hit.daysText }));
  }

  function render(box) {
    box.appendChild(h('h1', { class: 'page-title', text: '혜택' }));
    var b = banner(); if (b) box.appendChild(b);
    box.appendChild(Alba.views.tax.block());
    box.appendChild(cardsSection());
    box.appendChild(scheduleSection());
    box.appendChild(upcomingSection());
    box.appendChild(Alba.views.tax.glossary());
    box.appendChild(h('p', { class: 'footer-note', text: Alba.benefits.FOOTER }));
  }

  Alba.views.benefits = { render: render, banner: banner };
})(typeof window !== 'undefined' ? window : globalThis);
