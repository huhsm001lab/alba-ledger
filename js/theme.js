/* 테마(밝게/어둡게/시스템) 전환.
 * 예외 규칙: 다른 view 파일은 localStorage 를 직접 쓰지 않지만, 이 파일만은 테마 값 하나(별도 키
 * 'albaLedger_theme')를 저장하려고 localStorage 를 직접 사용해요. 가계부 데이터 키('albaLedger')·store 와는
 * 완전히 따로라서 내보내기 파일에 들어가지 않아요. 모든 읽기·쓰기는 try/catch 로 감싸 실패해도 앱은 정상 동작해요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  var KEY = 'albaLedger_theme';
  var ORDER = ['system', 'light', 'dark'];

  var LABELS = {
    system: '테마: 시스템 설정을 따라가요. 누르면 밝게로 바뀌어요',
    light: '테마: 밝게로 고정돼 있어요. 누르면 어둡게로 바뀌어요',
    dark: '테마: 어둡게로 고정돼 있어요. 누르면 시스템 설정으로 바뀌어요'
  };
  var ICONS = {
    system: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/><path d="M12 16v4"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.9 4.9l1.4 1.4"/><path d="M17.7 17.7l1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M4.9 19.1l1.4-1.4"/><path d="M17.7 6.3l1.4-1.4"/>',
    dark: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
  };

  // 저장소 접근은 이 두 함수에서만. 실패하면 조용히 무시.
  function readTheme() {
    try {
      var v = root.localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch (e) { return 'system'; }
  }
  function writeTheme(mode) {
    try {
      if (mode === 'light' || mode === 'dark') root.localStorage.setItem(KEY, mode);
      else root.localStorage.removeItem(KEY);
    } catch (e) { /* 저장 못 해도 이번 방문에서는 적용돼요 */ }
  }

  var current = readTheme();

  function applyToPage(mode) {
    if (typeof document === 'undefined') return;
    var el = document.documentElement;
    if (mode === 'light' || mode === 'dark') el.dataset.theme = mode;
    else el.removeAttribute('data-theme');
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.setAttribute('aria-label', LABELS[mode]);
      btn.setAttribute('title', LABELS[mode]);
      var svg = btn.querySelector('svg');
      if (svg) svg.innerHTML = ICONS[mode];
    }
  }

  function get() { return current; }
  function set(mode) {
    if (ORDER.indexOf(mode) < 0) return current;
    current = mode;
    writeTheme(mode);
    applyToPage(mode);
    return current;
  }
  function cycle() { return set(ORDER[(ORDER.indexOf(current) + 1) % ORDER.length]); }

  var api = { get: get, set: set, cycle: cycle, labels: LABELS };
  Alba.theme = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  if (typeof document !== 'undefined') {
    var init = function () {
      applyToPage(current);
      var btn = document.getElementById('theme-toggle');
      if (btn) btn.addEventListener('click', cycle);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
