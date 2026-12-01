// contrast.test.js — 라이트/다크 색 대비 자동 검사 (node tests/contrast.test.js)
// style.css 의 변수 블록을 읽어 WCAG 2.x 대비비율을 계산해요. 글자는 4.5:1, 테두리·차트색은 3:1 이상이어야 통과.
'use strict';
var fs = require('fs');
var path = require('path');
var css = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('통과  ' + name); }
  catch (e) { fail++; console.log('실패  ' + name + '\n      ' + e.message.split('\n')[0]); }
}

// ---------- 파싱 ----------
function blockAfter(marker, from) {
  var i = css.indexOf(marker, from || 0);
  if (i < 0) throw new Error('style.css 에서 찾지 못함: ' + marker);
  var open = css.indexOf('{', i), depth = 0, j = open;
  for (; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}') { depth--; if (depth === 0) break; }
  }
  return css.slice(open + 1, j);
}
function parseVars(text) {
  var out = {}, re = /(--[\w-]+)\s*:\s*([^;]+);/g, m;
  while ((m = re.exec(text))) out[m[1]] = m[2].trim();
  return out;
}
var lightBlock = blockAfter(':root {');
var mediaBlock = blockAfter('@media (prefers-color-scheme: dark)');
var darkMedia = blockAfter(':root:not([data-theme="light"])', css.indexOf('@media (prefers-color-scheme: dark)'));
var darkAttr = blockAfter(':root[data-theme="dark"] {');
var light = parseVars(lightBlock);
var darkA = parseVars(darkMedia);
var darkB = parseVars(darkAttr);
var dark = Object.assign({}, light, darkB); // 다크에서 안 바뀐 변수는 라이트 값 사용(예: 반지름·글꼴)

// ---------- 색 계산 ----------
function parseColor(v) {
  var m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), 1];
  m = /^rgba?\(([^)]+)\)$/i.exec(v);
  if (m) { var p = m[1].split(',').map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  throw new Error('색을 해석할 수 없음: ' + v);
}
function over(top, bottom) { // top(알파 포함)을 bottom(불투명) 위에 얹은 색
  var a = top[3];
  return [0, 1, 2].map(function (i) { return top[i] * a + bottom[i] * (1 - a); }).concat([1]);
}
function lum(c) {
  var f = c.slice(0, 3).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
}
function ratio(a, b) {
  var la = lum(a), lb = lum(b), hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
function hex(c) { return '#' + c.slice(0, 3).map(function (x) { return ('0' + Math.round(x).toString(16)).slice(-2); }).join('').toUpperCase(); }

// 유리 카드 뒤 배경의 '최악 지점':
//  라이트 — 지시값 rgba(255,255,255,.62) 를 #cdd5f2 위에 얹은 색 (236,239,250) 을 그대로 사용.
//  다크  — body 번짐 3개(--bleed-1~3)가 서로 겹치는 가장 밝은 경우를 가정해 --bg 위에 알파를 전부 쌓음
//          (실제로는 중심이 달라 이렇게까지 겹치지 않으므로 보수적인 값). 그 위에 카드(--glass-bg)를 얹음.
function glassBase(mode) {
  if (mode === 'light') return over(parseColor('rgba(255,255,255,.62)'), [0xcd, 0xd5, 0xf2, 1]);
  var v = dark, c = parseColor(v['--bg']);
  ['--bleed-1', '--bleed-2', '--bleed-3'].forEach(function (k) { c = over(parseColor(v[k]), c); });
  return over(parseColor(v['--glass-bg']), c);
}

var rows = [];
function check(mode, label, fg, bg, min) {
  var r = ratio(fg, bg);
  rows.push([mode, label, r.toFixed(2), '>=' + min, r >= min ? 'OK' : 'FAIL']);
  test(mode + ' ' + label + ' 대비 ' + r.toFixed(2) + ':1 (기준 ' + min + ')', function () {
    if (r < min) throw new Error('대비 부족: ' + r.toFixed(2) + ' < ' + min + '  (' + hex(fg) + ' / ' + hex(bg) + ')');
  });
}

// ---------- 다크 두 블록 동일 ----------
test('다크 변수 블록 두 곳(media / data-theme)의 내용이 같음', function () {
  var ka = Object.keys(darkA).sort(), kb = Object.keys(darkB).sort();
  if (ka.length !== kb.length) throw new Error('변수 개수 다름: ' + ka.length + ' vs ' + kb.length);
  ka.forEach(function (k, i) {
    if (k !== kb[i]) throw new Error('변수 이름 다름: ' + k + ' / ' + kb[i]);
    if (darkA[k] !== darkB[k]) throw new Error(k + ' 값 다름: ' + darkA[k] + ' / ' + darkB[k]);
  });
});
test('다크 블록이 라이트의 색 변수를 빠짐없이 대체함', function () {
  var skip = /^--(radius|tabbar-h|r-|font-|glass-blur)/;
  var missing = Object.keys(light).filter(function (k) { return !skip.test(k) && !(k in darkB) && light[k].indexOf('var(') < 0; });
  if (missing.length) throw new Error('다크 값 없음: ' + missing.join(', '));
});
test('순수 #000000 / #FFFFFF 글자색 변수가 없음', function () {
  ['--text', '--ink', '--muted', '--on-primary', '--toast-text', '--swatch-text', '--money-in', '--money-out', '--danger', '--warn'].forEach(function (k) {
    [light[k], darkB[k]].forEach(function (v) {
      if (v && /^#(000000|ffffff)$/i.test(v)) throw new Error(k + ' 가 순수 흑백: ' + v);
    });
  });
});

// ---------- 대비 ----------
['light', 'dark'].forEach(function (mode) {
  var v = mode === 'light' ? light : dark;
  var C = function (k) { return parseColor(v[k]); };
  var glass = glassBase(mode);
  var bgc = C('--bg'), surf = C('--surface');
  rows.push([mode, '유리 합성색(최악 지점)', hex(glass), '', '']);

  check(mode, '--text / --bg', C('--text'), bgc, 4.5);
  check(mode, '--text / 유리 합성', C('--text'), glass, 4.5);
  check(mode, '--muted / --bg', C('--muted'), bgc, 4.5);
  check(mode, '--muted / 유리 합성', C('--muted'), glass, 4.5);
  check(mode, '--money-in / --surface', C('--money-in'), surf, 4.5);
  check(mode, '--money-out / --surface', C('--money-out'), surf, 4.5);
  check(mode, '--money-in / 유리 합성', C('--money-in'), glass, 4.5);
  check(mode, '--money-out / 유리 합성', C('--money-out'), glass, 4.5);
  check(mode, '--on-primary / --primary', C('--on-primary'), C('--primary'), 4.5);
  check(mode, '--danger / --danger-soft', C('--danger'), C('--danger-soft'), 4.5);
  check(mode, '--warn / --warn-soft', C('--warn'), C('--warn-soft'), 4.5);
  check(mode, '--text / --primary-soft', C('--text'), C('--primary-soft'), 4.5);
  check(mode, '--text / --ok-soft', C('--text'), C('--ok-soft'), 4.5);
  check(mode, '--toast-text / --toast-bg', C('--toast-text'), C('--toast-bg'), 4.5);
  check(mode, '--toast-text / --toast-bad-bg', C('--toast-text'), C('--toast-bad-bg'), 4.5);
  check(mode, '--field / --surface (입력칸 테두리)', C('--field'), surf, 3);
  for (var i = 1; i <= 5; i++) check(mode, '--chart-' + i + ' / --surface', C('--chart-' + i), surf, 3);
});

console.log('\n계산 표 (모드 / 쌍 / 대비 / 기준 / 결과)');
rows.forEach(function (r) { console.log('  ' + r.join(' | ')); });
console.log('\n통과 ' + pass + ' / 실패 ' + fail);
if (fail > 0) process.exit(1);
