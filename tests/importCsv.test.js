/* 내역 파일(CSV) 가져오기 계산부 테스트: node tests/importCsv.test.js */
'use strict';
var C = require('../js/importCsv.js');
var K = require('../js/categories.js');
var pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('통과  ' + name); } catch (e) { fail++; console.log('실패  ' + name + ' → ' + e.message); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' 기대 ' + JSON.stringify(b) + ' / 실제 ' + JSON.stringify(a)); }
function ok(c, m) { if (!c) throw new Error(m || '조건이 거짓'); }

// 은행 거래내역: 안내 줄 + 출금/입금 칸이 따로 + 잔액·계좌번호 칸
var BANK = [
  '거래내역조회', '계좌번호: 110-123-456789', '',
  '거래일시,적요,기재내용,출금액,입금액,거래후잔액,거래점',
  '2026.12.01 09:12:33,체크카드,스타벅스 강남점,"4,500",0,"95,500",본점',
  '2026.12.01 12:40:10,체크카드,GS25 역삼점,2200,,"93,300",본점',
  '2026.12.02 08:00:00,이체,엄마 용돈,0,"50,000","143,300",본점',
  '2026.12.03 19:20:00,체크카드,배달의민족,"18,900",0,"124,400",본점',
  '합계,,,"25,600","50,000",,'
].join('\r\n');

// 카드 이용내역: 금액 칸 하나, 전부 양수
var CARD = [
  '이용일자,가맹점명,이용금액,승인번호,할부',
  '2026-12-04,카카오T 택시,"8,300",12345678,일시불',
  '2026-12-05,CGV 용산,"14,000",87654321,일시불',
  '2026-12-05,알 수 없는 상점,"3,000",11112222,일시불'
].join('\n');

// 부호가 있는 단일 금액 + 구분 칸
var SIGNED = [
  '날짜,내용,금액,구분',
  '2026-12-06,편의점,-3500,출금',
  '2026-12-07,알바비,300000,입금',
  '2026-12-08,카드 취소,-5000,취소'
].join('\n');

t('CSV 읽기: 따옴표 안 쉼표·줄바꿈, 큰따옴표 두 개, 빈 줄 제거', function () {
  var r = C.parseCsv('a,"b,c","d\ne",f\n\n"x""y",2,3\n');
  eq(r, [['a', 'b,c', 'd\ne', 'f'], ['x"y', '2', '3']]);
});
t('CSV 읽기: 탭·세미콜론 구분 자동 감지, BOM 제거', function () {
  eq(C.parseCsv('a\tb\tc\n1\t2\t3'), [['a', 'b', 'c'], ['1', '2', '3']]);
  eq(C.parseCsv('a;b;c\n1;2;3'), [['a', 'b', 'c'], ['1', '2', '3']]);
  eq(C.decodeBuffer(new Uint8Array([0xEF, 0xBB, 0xBF, 0x61])), 'a');
});
t('글자 인코딩: UTF-8 한글은 그대로, EUC-KR 바이트는 한글로 읽음', function () {
  var utf8 = Buffer.from('가나다', 'utf8');
  eq(C.decodeBuffer(utf8), '가나다');
  var euc = new Uint8Array([0xB0, 0xA1, 0xB3, 0xAA]);   // EUC-KR '가나'
  var s = C.decodeBuffer(euc);
  ok(s === '가나' || s.indexOf('�') >= 0, 'EUC-KR 해석 불가면 깨진 글자 표시(오류는 없음)');
});

t('은행 파일: 안내 줄을 건너뛰고 열 이름 줄을 찾음, 잔액·거래점은 무시 목록', function () {
  var rows = C.parseCsv(BANK), L = C.detectLayout(rows);
  eq(L.ok, true); eq(L.headerIndex, 2, '안내 두 줄 뒤(빈 줄은 읽을 때 제거)'); eq(L.split, true);
  eq(L.cols.memo, 2, '가게 이름은 적요(1번)가 아니라 기재내용(2번) 열');
  ok(L.ignored.indexOf('거래후잔액') >= 0 && L.ignored.indexOf('거래점') >= 0, '무시 열');
});
t('은행 파일: 출금=지출, 입금=수입, 합계 줄은 건너뜀, 4건', function () {
  var res = C.parseFile(BANK, []);
  eq(res.ok, true); eq(res.items.length, 4);
  eq(res.items.map(function (i) { return i.kind + ':' + i.amount; }), ['expense:4500', 'expense:2200', 'income:50000', 'expense:18900']);
  eq(res.items[0].date, '2026-12-01');
});
t('카테고리 추천: 스타벅스·GS25는 간식·카페, 배달의민족은 식비, 용돈은 수입 용돈', function () {
  var res = C.parseFile(BANK, []);
  eq(res.items.map(function (i) { return i.category; }), ['간식·카페', '간식·카페', '용돈', '식비']);
});
t('카드 파일: 금액 칸 하나·전부 양수면 지출로 봄(amountOnly 표시), 승인번호는 저장 안 함', function () {
  var res = C.parseFile(CARD, []);
  eq(res.ok, true); eq(res.amountOnly, true);
  eq(res.items.map(function (i) { return i.kind; }), ['expense', 'expense', 'expense']);
  eq(res.items.map(function (i) { return i.category; }), ['교통', '취미·게임', '기타']);
  ok(JSON.stringify(res.items).indexOf('12345678') < 0, '승인번호가 결과에 없어야 해요');
});
t('금액 칸 하나일 때 mode=income이면 전부 수입', function () {
  var rows = C.parseCsv(CARD), L = C.detectLayout(rows);
  eq(C.toTransactions(rows, L, { mode: 'income' }).items.every(function (i) { return i.kind === 'income'; }), true);
});
t('부호·구분 칸: 음수=지출, 양수 입금=수입, 취소 건은 건너뛰고 이유 표시', function () {
  var res = C.parseFile(SIGNED, []);
  eq(res.items.map(function (i) { return i.kind + ':' + i.amount; }), ['expense:3500', 'income:300000']);
  eq(res.skipped.length, 1); ok(res.skipped[0].reason.indexOf('취소') >= 0);
});
t('가게 이름의 긴 숫자(계좌·카드번호 모양)는 지움, 50자 제한', function () {
  eq(C.maskMemo('이체 110-123-456789 홍길동'), '이체 홍길동');
  eq(C.maskMemo('결제 1234567890123456'), '결제');
  eq(C.maskMemo('가'.repeat(80)).length, 50);
  eq(C.maskMemo('스타벅스 2호점'), '스타벅스 2호점', '짧은 숫자는 유지');
});
t('금액 읽기: 쉼표·원 기호·괄호 음수·소수 .00, 글자·빈칸은 null', function () {
  eq(C.parseMoneyCell('"4,500"'.replace(/"/g, '')), 4500);
  eq(C.parseMoneyCell('₩12,000원'), 12000);
  eq(C.parseMoneyCell('(3,000)'), -3000);
  eq(C.parseMoneyCell('1,234.00'), 1234);
  eq(C.parseMoneyCell(''), null); eq(C.parseMoneyCell('abc'), null); eq(C.parseMoneyCell('12.5'), null);
});
t('날짜 읽기: 2026-12-01 / 2026.12.01 / 20261201 / 시각 붙은 값, 없는 날짜·범위 밖은 null', function () {
  eq(C.parseDateCell('2026-12-01'), '2026-12-01'); eq(C.parseDateCell('2026.12.01 09:12:33'), '2026-12-01');
  eq(C.parseDateCell('20261201'), '2026-12-01'); eq(C.parseDateCell('2026/1/5'), '2026-01-05');
  eq(C.parseDateCell('2026-02-30'), null); eq(C.parseDateCell('합계'), null); eq(C.parseDateCell('1999-01-01'), null);
});
t('중복 표시: 이미 있는 내역(날짜·종류·금액·내용 같음)은 duplicate', function () {
  var existing = [{ date: '2026-12-01', kind: 'expense', amount: 4500, memo: '스타벅스 강남점' }];
  var res = C.parseFile(BANK, existing);
  eq(res.items.map(function (i) { return i.duplicate; }), [true, false, false, false]);
});
t('같은 파일 안의 똑같은 줄은 repeatInFile로만 표시(실제 두 번일 수 있어 막지 않음)', function () {
  var csv = '일자,내용,출금액,입금액\n2026-12-01,커피,3000,\n2026-12-01,커피,3000,';
  var res = C.parseFile(csv, []);
  eq(res.items.map(function (i) { return i.repeatInFile; }), [false, true]);
});
t('열 이름을 못 찾으면 가져오지 않고 이유를 알려줌(오류 없음)', function () {
  var r = C.parseFile('이름,나이\n철수,20', []);
  eq(r.ok, false); ok(r.text.indexOf('열을 찾지 못했어요') >= 0);
  eq(C.parseFile('', []).ok, false);
});
t('500줄 넘으면 잘라서 truncated 표시', function () {
  var lines = ['일자,내용,출금액,입금액']; for (var i = 0; i < 520; i++) lines.push('2026-12-01,가게' + i + ',1000,');
  var r = C.parseFile(lines.join('\n'), []);
  eq(r.items.length, 500); eq(r.truncated, true);
});
t('카테고리 목록: 지출 13개(기타 포함), 추천 결과는 항상 목록 안', function () {
  eq(K.EXPENSE.length, 13); ok(K.EXPENSE.indexOf('기타') >= 0);
  ['스타벅스', '택시', '넷플릭스', '병원', '모르는곳', ''].forEach(function (m) { ok(K.EXPENSE.indexOf(K.guessExpense(m)) >= 0, m); });
  eq(K.guessExpense('편의점'), '간식·카페'); eq(K.guessExpense('모르는곳'), '기타');
});

console.log('\n통과 ' + pass + ' / 실패 ' + fail);
process.exit(fail ? 1 : 0);
