/* 홈 바로가기 목록 (Alba.views.menu.card()) — 앱의 모든 기능으로 한 번에 들어가는 목록 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }
  function today() { return Alba.payroll.util.todayStr(); }

  function addShift() {
    if (!Alba.store.getAll('jobs').length) { ui().toast('먼저 알바처를 등록해 주세요.', true); ui().goTab('settings', { section: 'sec-income' }); return; }
    Alba.views.calendar.openShiftForm(today());
  }
  function csv() { if (Alba.views.importCsv) Alba.views.importCsv.open(); }

  // 묶음 → [이름, 설명, 실행]
  function groups() {
    var L = Alba.views.ledger;
    return [
      ['기록하기', [
        ['근무 추가', '일한 시간 적기', addShift],
        ['지출 추가', '눌러서 빠르게', function () { L.openTxnForm('expense', today()); }],
        ['수입·용돈 받음', '받은 돈 적기', function () { L.openTxnForm('income', today()); }],
        ['저축 추가', '모은 돈 적기', function () { L.openTxnForm('saving', today()); }],
        ['내역 파일 가져오기', '은행·카드 CSV', csv]
      ]],
      ['보기', [
        ['캘린더', '근무·일정 달력', function () { ui().goTab('calendar'); }],
        ['이번 달 가계부', '내역·카테고리 합계', function () { ui().goTab('ledger'); }],
        ['급여·세금 계산', '실수령·풀이', function () { ui().goTab('payroll'); }],
        ['저축 목표', '목표 진행', function () { ui().goTab('ledger'); }]
      ]],
      ['혜택·일정', [
        ['혜택 확인', '환급·지원 후보', function () { ui().goTab('benefits'); }],
        ['신고·신청 일정', '마감일 알림', function () { ui().goTab('benefits'); }],
        ['연간 세금 내역', '국세·지방세', function () { ui().goTab('benefits'); }]
      ]],
      ['도구·설정', [
        ['알바처', '시급·소득 유형·추가 보험료', function () { ui().goTab('settings', { section: 'sec-income' }); }],
        ['용돈', '매월·매주 용돈', function () { ui().goTab('settings', { section: 'sec-income' }); }],
        ['내 정보', '사는 곳·혜택용', function () { ui().goTab('settings', { section: 'sec-profile' }); }],
        ['화면 모양', '밝게·어둡게', function () { ui().goTab('settings', { section: 'sec-screen' }); }],
        ['데이터 백업', '내보내기·가져오기', function () { ui().goTab('settings', { section: 'sec-data' }); }],
        ['요율·반올림', '고급 설정', function () { ui().goTab('settings', { section: 'sec-advanced' }); }],
        ['개인정보 안내', '꼭 읽어 주세요', function () { ui().goTab('settings', { section: 'sec-privacy' }); }]
      ]]
    ];
  }

  // 묶음은 접고 펼 수 있어요(처음에는 '기록하기'만 펼침). 화면이 다시 그려져도 열림 상태를 기억해요.
  var openGroups = { '기록하기': true };

  function card() {
    var box = h('section', { class: 'card homemenu', 'aria-label': '바로가기' }, h('h2', { text: '바로가기' }));
    groups().forEach(function (g) {
      var grid = h('div', { class: 'menugrid' });
      g[1].forEach(function (it) {
        grid.appendChild(h('button', { type: 'button', class: 'menubtn', onclick: it[2] },
          h('span', { class: 't', text: it[0] }), h('span', { class: 'small muted', text: it[1] })));
      });
      var d = h('details', { class: 'menugroup' },
        h('summary', {}, h('span', { class: 't', text: g[0] }), h('span', { class: 'small muted', text: g[1].length + '개' })));
      if (openGroups[g[0]]) d.setAttribute('open', '');
      d.addEventListener('toggle', function () { openGroups[g[0]] = d.open; });
      d.appendChild(grid);
      box.appendChild(d);
    });
    return box;
  }

  Alba.views.menu = { card: card, groups: groups };
})(typeof window !== 'undefined' ? window : globalThis);
