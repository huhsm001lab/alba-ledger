# 알바 가계부 1단계 — 작업 배정서(WORKPLAN)

> 작성: 배정 역할 / 근거: PRD.md 6~7장, 제작 계획(1-4-bright-noodle.md), 자문(opus) 결정 10개
> 이 문서는 구현-A(엔진·저장소)와 구현-B(화면)가 **서로 기다리지 않고 동시에** 일하기 위한 약속(계약)입니다.
> **계약 = 두 사람이 주고받는 함수의 이름·입력·출력 모양**을 미리 못 박아 둔 것. 이 문서와 코드가 다르면 **코드를 고칩니다.**
> 계약을 바꾸고 싶으면 파일을 임의로 고치지 말고, 최종 보고에 "계약 변경 요청: 무엇을/왜"로 적습니다(배정이 결정).

---

## 0. 공통 규칙 (A·B 모두)

1. 순수 JS(HTML/CSS/JS). 서버·npm 설치·빌드 도구 없음. `<script>` 일반 태그로 불러옴(ES module `import/export` 금지).
2. 모든 모듈은 전역 `window.Alba` 아래에 붙인다. node 테스트에서도 쓰도록 아래 틀을 **그대로** 쓴다.

```js
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  // node에서는 require로 의존 모듈을 가져오고, 브라우저에서는 Alba.* 를 쓴다.
  var rates = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./rates.js') : Alba.rates;
  var api = { /* 공개 함수들 */ };
  Alba.tax = api;                                   // 모듈 이름에 맞게
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
```

3. **돈은 항상 정수 원.** 요율은 분모 100000 기준 정수 분자(4.75% = `4750`, 3.595% = `3595`). 소수(부동소수점) 곱셈으로 돈을 계산하면 안 됨. 나눗셈은 아래 `roundDiv`(정수 연산)만 사용.
4. 날짜는 로컬 기준 `'YYYY-MM-DD'` 문자열을 직접 조립. `new Date('YYYY-MM-DD')` 금지(시간대 때문에 하루가 밀림). 시각은 `'HH:MM'`.
5. 화면에 넣는 글자는 `textContent`(또는 `createTextNode`)만 사용 → HTML 주입 방지. `innerHTML`에 사용자 입력·저장 데이터를 넣지 않는다.
6. 확인되지 않은 세금 수치(장기요양보험 요율, 월급제 소득세 간이세액표 등)는 **지어내지 않는다.** `null`(미확인)로 두고 화면에 "미반영"으로 표시.
7. 각자 맡은 파일만 만들고 고친다. 상대 파일은 읽기만. `PRD.md`, `PROGRESS.md`, `.claude/launch.json`은 아무도 건드리지 않는다(통합 담당 소유).
8. 코드 주석·화면 문구는 한국어, 쉬운 말. 코드 식별자는 영어.

---

## A. 최종 파일 목록과 소유권

폴더: `ledger-app/`

| 파일 | 소유 | 역할 |
|---|---|---|
| `js/rates.js` | **A** | 요율·반올림 기본값, 설정 병합/검증, 퍼센트↔정수 변환, 설정 화면용 필드 목록 |
| `js/tax.js` | **A** | 세금 계산(금액 하나 → 세금), 풀이(`explain`) 문장 생성 |
| `js/payroll.js` | **A** | 근무기록 → 하루/월 집계(`summarize`), 근무 검증, 날짜 헬퍼 |
| `js/store.js` | **A** | localStorage 저장소, 마이그레이션, 내보내기/가져오기 |
| `tests/tax.test.js` | **A** | 계산 검증(PRD 7장 숫자 + 경계값) |
| `tests/payroll.test.js` | **A** | 집계 검증 + 저장소 최소 점검 |
| `index.html` | **B** | 뼈대, 탭 5개, 스크립트 로딩 순서(아래 B-1) |
| `style.css` | **B** | 모바일 우선 스타일 |
| `js/app.js` | **B** | 시작·탭 라우팅·홈 화면·공통 도우미(`Alba.ui`) |
| `js/calendar.js` | **B** | 캘린더 탭, 날짜 클릭 → 근무/일정 등록 |
| `js/payrollView.js` | **B** | 급여 탭, [왜 빠졌나요?] 풀이 표시 |
| `js/ledger.js` | **B** | 가계부 탭, 월 요약·지난달 비교 계산 |
| `js/settingsView.js` | **B** | 설정 탭(알바처, 요율·반올림, 내보내기/가져오기) |
| `js/_stub.js` | **B(임시)** | A 완성 전 개발용 가짜 `Alba`. **최종 제출 전 삭제**하고 `index.html`에서도 제거 |

- `.bat`/`icon` 등 그 외 파일은 만들지 않는다. 기존 `새 폴더/`(메모앱)는 수정 금지, 코드 복사 금지.
- A는 화면 파일을 만들지 않고, B는 계산·저장 코드를 직접 짜지 않는다(세금 숫자를 B가 따로 계산하면 **계약 위반**).

---

## B. 계약 (인터페이스)

### B-1. 로딩 순서와 전역 이름

`index.html`의 스크립트 순서(이 순서 고정):

```html
<script src="js/rates.js"></script>
<script src="js/tax.js"></script>
<script src="js/payroll.js"></script>
<script src="js/store.js"></script>
<!-- (개발 중에만) <script src="js/_stub.js"></script> : 위 4개 뒤, 아래 뷰 앞 -->
<script src="js/calendar.js"></script>
<script src="js/payrollView.js"></script>
<script src="js/ledger.js"></script>
<script src="js/settingsView.js"></script>
<script src="js/app.js"></script>
```

전역: `Alba.rates`, `Alba.tax`, `Alba.payroll`, `Alba.store` (A) / `Alba.ui`, `Alba.views`, `Alba.ledger` (B).

### B-2. 공통 데이터 모양

**저장 데이터 전체**(localStorage 키 하나: `albaLedger`):

```json
{
  "schemaVersion": 1,
  "jobs":   [],
  "shifts": [],
  "events": [],
  "txns":   [],
  "goals":  [],
  "settings": { "rates": {}, "rounding": {} }
}
```

| 컬렉션 | 필드 |
|---|---|
| jobs | `{id, name, hourlyWage(정수 원, 1 이상), incomeType:'biz33'\|'daily'\|'insured'\|'none', payDay(정수 1~31, 화면 표시용·계산에 안 씀), color:'#RRGGBB'}` |
| shifts | `{id, jobId, date:'YYYY-MM-DD', start:'HH:MM', end:'HH:MM', breakMin(정수 분, 0 이상), wageSnapshot(정수 원)}` |
| events | `{id, title, date:'YYYY-MM-DD', start:'HH:MM'\|'', end:'HH:MM'\|'', memo:''}` (종일이면 start·end 빈 문자열) |
| txns | `{id, date:'YYYY-MM-DD', kind:'income'\|'expense'\|'saving', category:'문자열', amount(정수 원, 1 이상), memo:'', source:'manual'\|'payroll', ref:''}` |
| goals | `{id, name, targetAmount(정수 원), deadline:'YYYY-MM-DD'\|''}` |
| settings | `{rates: {…덮어쓴 값만}, rounding: {…덮어쓴 값만}}` (키가 없으면 기본값 사용) |

- `wageSnapshot`: 근무를 등록하는 순간의 시급을 **B가** 채운다(`job.hourlyWage`). 나중에 알바처 시급을 바꿔도 과거 근무 금액은 그대로. 값이 없거나 숫자가 아니면 payroll이 `job.hourlyWage`로 대신 쓴다.
- txns의 `ref`: `source:'payroll'`이면 `"{jobId}:{YYYY-MM}"`, 저축이면 목표 연결용 `goal.id`(없으면 `''`).
- **알바비 수입은 shifts에서 그때그때 계산해 "보여주기만" 한다. txns에 알바비를 자동 저장하지 않는다**(중복 방지). 옵션 [이번 달 확정] 버튼을 만들면 `source:'payroll'` 1건만 저장(C-4 규칙 참고).
- id는 `crypto.randomUUID()`, 없으면 `Date.now().toString(36)+랜덤` 대체(store가 생성: `Alba.store.uid()`).

**돈 결과 모양**(tax·payroll 공통):

```json
{
  "gross": 1000000,
  "items": [
    {"key":"incomeTax","label":"소득세","amount":30000,"kind":"national"},
    {"key":"localTax","label":"지방소득세","amount":3000,"kind":"local"}
  ],
  "net": 967000,
  "notes": [{"code":"BIZ33_PREPAID","text":"..."}]
}
```

- `kind`는 영문 고정 `'national'|'local'|'insurance'`(색 구분·합산용). 한글은 `label`에만.
- `amount: null` = **미확인(미반영)**. 합계·실수령 계산에서는 0으로 취급하되, `notes`에 `NET_MAY_BE_LOWER`가 반드시 포함된다.
- `net = gross − (amount가 null이 아닌 항목들의 합)`.
- 항목 키(key) 고정 목록: `incomeTax`, `localTax`, `pension`, `health`, `employment`, `longTermCare`.
  라벨: 소득세 / 지방소득세 / 국민연금 / 건강보험 / 고용보험 / 장기요양보험. kind: incomeTax→national, localTax→local, 나머지→insurance.
- **notes 코드 목록**(A가 생성, B는 코드로 분기하거나 text를 그대로 표시):

| code | 언제 | 의미 |
|---|---|---|
| `BIZ33_PREPAID` | biz33 | 3.3%는 미리 낸 세금, 다음 해 5월 종합소득세 신고로 정산(신고 안 하면 자동 환급 안 됨) |
| `DAILY_SMALL_EXEMPT` | daily, 소액부징수로 0원 | 소득세가 1,000원 미만이면 안 뗌 |
| `DAILY_EMPLOYMENT_ZERO` | daily, 고용보험 요율 0일 때 | 1단계는 일용직 고용보험을 0원 처리(부과 여부 미확인) |
| `DAILY_3MONTHS` | daily 월 결과 | 같은 곳에서 3개월 이상 계속 일하면 일반 근로자 방식으로 바뀔 수 있음(안내만) |
| `LTC_UNCONFIRMED` | insured, 장기요양 요율 null | 장기요양보험 미반영 |
| `INCOME_TAX_UNCONFIRMED` | insured, 소득세 요율 null | 월급제 소득세(간이세액표) 미반영, 지방소득세도 함께 미반영 |
| `NET_MAY_BE_LOWER` | amount null 항목이 하나라도 있을 때 | "실제 받는 돈은 이보다 적을 수 있어요" |
| `INSURED_UNDER_60H` | insured, 그 달 근무시간 < `minHours`(기본 60) | "가입 대상이 아닐 수 있어요. 근로계약서·급여명세서를 확인하세요" (**계산은 그대로 하고 안내만. 자동으로 비가입 판정 금지**) |
| `NONE_TYPE` | none | 세금 없음으로 처리(직접 입력/용돈) |

---

### B-3. `Alba.rates` (A: js/rates.js)

요율·한도·반올림의 **기본값**과 설정 처리. 분모 `100000`.

```js
Alba.rates.DENOM            // 100000
Alba.rates.defaults         // 아래 JSON
Alba.rates.defaultRounding  // 아래 JSON
Alba.rates.resolve(settings) // → { rates, rounding }  (defaults 위에 settings.rates / settings.rounding 덮어쓰기, 깊은 병합. 원본 수정 안 함)
Alba.rates.validate(settings) // → { ok:boolean, errors:[{path, text}] }  (분자는 0~100000 정수 또는 nullable이면 null, 금액·시간은 0 이상 정수, mode는 'round'|'floor', unit은 1|10)
Alba.rates.percentToRate(str) // "4.75" → 4750, "3.595" → 3595, "" → null, 잘못된 값/소수 4자리 이상/음수 → undefined. 문자열 파싱으로 처리(4.75*1000 같은 곱셈 금지)
Alba.rates.rateToPercent(n)   // 4750 → "4.75", 3595 → "3.595", 3000 → "3", null → ""
Alba.rates.fields           // 설정 화면이 그대로 돌려 쓰는 목록(아래)
Alba.rates.roundingFields   // 반올림 설정 화면용 목록(아래)
```

`defaults` (기준연도·출처는 파일 맨 위 주석에 적고, "요율은 매년 바뀜, 홈택스·국민연금공단에서 재확인" 명시):

```json
{
  "version": "2026-draft-1",
  "baseYear": 2026,
  "biz33":   { "incomeTax": 3000 },
  "daily":   { "deduction": 150000, "taxRate": 6000, "creditKeepRate": 45000, "minTax": 1000, "employment": 0 },
  "localOfIncomeTax": 10000,
  "insured": { "pension": 4750, "health": 3595, "employment": 900,
               "longTermCare": null, "incomeTaxRate": null, "minHours": 60 }
}
```

- `biz33.incomeTax` 3000 = 3%. 지방소득세는 **반올림 끝난 소득세 × `localOfIncomeTax`(10%)** 로 계산(0.3% = `300`은 설명용 환산값일 뿐 계산에 쓰지 않음).
- `daily.creditKeepRate` 45000 = 산출세액에서 세액공제(55%)를 뺀 뒤 남는 비율. `deduction`(원)은 하루 공제액 150,000. `minTax`(원) = 소액부징수 기준 1,000.
- `daily.employment` = 일용직 고용보험 요율(분자). 1단계 기본 `0`.
- `insured.longTermCare` = **건강보험료 대비** 비율(분자). `null` = 미확인. `insured.incomeTaxRate` = **세전 월급 대비** 단순 비율(분자). `null` = 미반영(간이세액표는 구현하지 않음). `insured.minHours` = 안내 기준 시간.

`defaultRounding` (모두 기본 `{mode:'round', unit:1}`):

```json
{
  "dailyWage":    {"mode":"round","unit":1},
  "incomeTax":    {"mode":"round","unit":1},
  "localTax":     {"mode":"round","unit":1},
  "pension":      {"mode":"round","unit":1},
  "health":       {"mode":"round","unit":1},
  "employment":   {"mode":"round","unit":1},
  "longTermCare": {"mode":"round","unit":1}
}
```

`fields` 예시(설정 화면 B는 이 배열을 돌며 입력칸을 만든다. 경로가 바뀌면 안 됨):

```json
[
  {"path":"biz33.incomeTax","label":"3.3% 알바 소득세율","type":"rate","nullable":false,"help":"소득세(국세)율. 기본 3%"},
  {"path":"localOfIncomeTax","label":"지방소득세율(소득세 기준)","type":"rate","nullable":false,"help":"소득세의 10%"},
  {"path":"daily.deduction","label":"일용직 하루 공제액","type":"amount","nullable":false,"help":"일당에서 먼저 빼는 금액"},
  {"path":"daily.taxRate","label":"일용직 산출세율","type":"rate","nullable":false,"help":""},
  {"path":"daily.creditKeepRate","label":"세액공제 후 남는 비율","type":"rate","nullable":false,"help":"산출세액의 55%를 깎아 주므로 45%가 남아요"},
  {"path":"daily.minTax","label":"소액부징수 기준(원)","type":"amount","nullable":false,"help":"이 금액 미만이면 안 뗌"},
  {"path":"daily.employment","label":"일용직 고용보험율","type":"rate","nullable":false,"help":"1단계는 0%(부과 여부 미확인)"},
  {"path":"insured.pension","label":"국민연금(내 부담)","type":"rate","nullable":false,"help":""},
  {"path":"insured.health","label":"건강보험(내 부담)","type":"rate","nullable":false,"help":""},
  {"path":"insured.employment","label":"고용보험(내 부담)","type":"rate","nullable":false,"help":""},
  {"path":"insured.longTermCare","label":"장기요양보험(건강보험료 대비)","type":"rate","nullable":true,"help":"확인 전에는 비워 두세요(미반영)"},
  {"path":"insured.incomeTaxRate","label":"월급제 소득세(세전 대비 단순 비율)","type":"rate","nullable":true,"help":"간이세액표 미구현. 비워 두면 미반영"},
  {"path":"insured.minHours","label":"4대보험 안내 기준 시간(월)","type":"hours","nullable":false,"help":"이 시간 미만이면 가입 대상이 아닐 수 있다고 안내"}
]
```
`type`: `'rate'`(퍼센트로 보여주고 정수 분자로 저장), `'amount'`(원), `'hours'`(시간). `help` 문구는 A가 쉬운 말로 다듬어도 됨(키·경로·type은 고정).

`roundingFields`: `[{"key":"dailyWage","label":"하루 일당(시급×시간)"},{"key":"incomeTax","label":"소득세"},{"key":"localTax","label":"지방소득세"},{"key":"pension","label":"국민연금"},{"key":"health","label":"건강보험"},{"key":"employment","label":"고용보험"},{"key":"longTermCare","label":"장기요양보험"}]`

---

### B-4. `Alba.tax` (A: js/tax.js) — 금액 하나에 세금

화면·저장소를 모르는 순수 함수. **입력이 잘못되면(정수가 아님, 음수, 허용 밖 type) `throw new RangeError(...)`** — 사용자 입력 검증은 payroll/B가 먼저 한다.

**반올림 규칙 `roundDiv`:**

```js
Alba.tax.roundDiv(numerator, denominator, rule) // rule = {mode:'round'|'floor', unit:1|10}
// numerator ≥ 0 정수, denominator > 0 정수. 값 = numerator/denominator 를 unit 단위로 처리해 정수 원 반환.
//   floor: floor(값/unit)*unit      round(반올림, .5는 올림): floor((2*num + den*unit) / (2*den*unit)) * unit
// 정수 연산만 사용(필요하면 BigInt 사용 후 Number로 변환). Number.MAX_SAFE_INTEGER 넘는 곱셈 금지.
```

**일용직 — 일당 1건마다:**

```js
Alba.tax.calcDaily({ gross, rates, rounding })   // → 돈 결과(B-2)
```
- 과세대상 `T = max(0, gross − rates.daily.deduction)`
- 소득세 정확값 = `T × taxRate × creditKeepRate / DENOM²` (정수 분수로 유지)
- **소액부징수 판정은 반올림 설정과 무관하게 '정확값'으로**: `T×taxRate×creditKeepRate < minTax×DENOM²` 이면 소득세 0 (+`DAILY_SMALL_EXEMPT` note, T>0일 때만). 아니면 `roundDiv(...)`로 `rounding.incomeTax` 적용. (이유: 반올림 단위를 바꿔도 "1,000원 미만" 기준선이 움직이지 않게. 기본값 기준 경계는 일당 187,037원까지 0, 187,038원부터 부과)
- 지방소득세 = `roundDiv(소득세(반올림 끝난 값) × localOfIncomeTax, DENOM, rounding.localTax)`
- 고용보험 = `roundDiv(gross × daily.employment, DENOM, rounding.employment)` (기본 0원 + `DAILY_EMPLOYMENT_ZERO` note)
- items 순서: incomeTax, localTax, employment. net = gross − 합.
- 안전 범위: `gross`는 0 이상 정수, **30,000,000 이하**(넘으면 RangeError).

**월 합계에 한 번:**

```js
Alba.tax.calcMonthly({ type, gross, hours, rates, rounding })
// type: 'biz33' | 'insured' | 'none'   ('daily'를 넣으면 RangeError: 일용직은 calcDaily 사용)
// hours: 그 달 총 근무시간(숫자, 소수 가능). insured의 60시간 안내 판정에만 사용.
```
- biz33: 소득세 `roundDiv(gross×biz33.incomeTax, DENOM, incomeTax)`, 지방소득세 = 반올림된 소득세의 10%. note `BIZ33_PREPAID`.
- insured: items 순서 pension, health, employment, longTermCare, incomeTax, localTax.
  - pension/health/employment = `roundDiv(gross×요율, DENOM, 각 rounding)`
  - longTermCare: 요율이 null이면 `amount:null`(+`LTC_UNCONFIRMED`), 아니면 `roundDiv(반올림된 health × 요율, DENOM, rounding.longTermCare)`
  - incomeTax: `incomeTaxRate`가 null이면 `amount:null`(+`INCOME_TAX_UNCONFIRMED`), 아니면 `roundDiv(gross×incomeTaxRate, DENOM, rounding.incomeTax)`
  - localTax: incomeTax가 null이면 null, 아니면 반올림된 소득세의 10%
  - null 항목이 있으면 `NET_MAY_BE_LOWER` 추가. `hours < insured.minHours`이면 `INSURED_UNDER_60H` 추가(계산은 계속).
- none: items `[]`, net = gross, note `NONE_TYPE`.

**풀이(단계별) 문장 — [왜 빠졌나요?]용. B는 이 결과를 그대로 그리기만 한다(식을 B가 따로 만들지 않음):**

```js
Alba.tax.explainDaily({ gross, rates, rounding })          // → { title, steps, notes }
Alba.tax.explain({ type, gross, hours, rates, rounding })  // type: biz33|insured|none → { title, steps, notes }
```

step 모양: `{ no:1, mark:'①', key, label, expr, amount, plain, kind }`
- `expr`: 숫자식 문자열(천 단위 콤마), `plain`: 쉬운 말 한 줄, `amount`: 정수 원 또는 `null`(미반영), `kind`: `'national'|'local'|'insurance'|null`.
- **일용직 단계 ①~⑥ 고정:** ① 과세 대상(`taxable`) ② 산출세액(`assessed`) ③ 세액공제(`credit`) ④ 소득세(`incomeTax`) ⑤ 지방소득세(`localTax`) ⑥ 실수령(`net`).
  - ② ③은 표시용 값: ② = 과세대상×산출세율을 1원 단위 반올림한 값, ③ = ② − (소액부징수 적용 전 소득세), ④는 `calcDaily`의 최종 소득세와 **반드시 같은 값**. 소액부징수면 ④의 `plain`에 "1,000원 미만이라 안 뗐어요" 포함.
- biz33: ① 소득세(`incomeTax`) ② 지방소득세(`localTax`) ③ 실수령(`net`) + 0.3%는 "소득세의 10%"로 설명.
- insured: 보험 항목 하나당 1단계(amount null이면 `plain`에 "아직 확인되지 않아 계산에서 뺐어요(미반영)") → 소계(`insuranceSubtotal`) → 보험료 제외 금액(`netAfterInsurance`) → 소득세·지방소득세(null이면 미반영 단계).
- none: 1단계 "세금 없음으로 처리했어요".
- `notes`는 `calc*`와 동일.

**보조 함수:**

```js
Alba.tax.sumResults(results)   // 돈 결과 배열 → 1개로 합침(일용직 하루들의 월 합계). gross·net 합, items는 key별 합(둘 다 null이면 null), notes는 code로 중복 제거 후 'DAILY_3MONTHS' 추가는 호출한 payroll이 함
Alba.tax.sumByKind(result)     // → { national, local, insurance, unconfirmed:boolean }  (null 항목은 0으로 더하고 unconfirmed=true)
Alba.tax.formatWon(n)          // 12345 → "12,345원" (null이면 "미반영")
```

**반환 예시 1 — 일용직 일당 200,000원 (`calcDaily`):**

```json
{
  "gross": 200000,
  "items": [
    {"key":"incomeTax","label":"소득세","amount":1350,"kind":"national"},
    {"key":"localTax","label":"지방소득세","amount":135,"kind":"local"},
    {"key":"employment","label":"고용보험","amount":0,"kind":"insurance"}
  ],
  "net": 198515,
  "notes": [{"code":"DAILY_EMPLOYMENT_ZERO","text":"일용직 고용보험은 1단계에서 0원으로 계산했어요(부과 여부는 확인이 필요해요)."}]
}
```

**반환 예시 2 — 4대보험 월 2,156,880원, 209시간 (`calcMonthly insured`):**

```json
{
  "gross": 2156880,
  "items": [
    {"key":"pension","label":"국민연금","amount":102452,"kind":"insurance"},
    {"key":"health","label":"건강보험","amount":77540,"kind":"insurance"},
    {"key":"employment","label":"고용보험","amount":19412,"kind":"insurance"},
    {"key":"longTermCare","label":"장기요양보험","amount":null,"kind":"insurance"},
    {"key":"incomeTax","label":"소득세","amount":null,"kind":"national"},
    {"key":"localTax","label":"지방소득세","amount":null,"kind":"local"}
  ],
  "net": 1957476,
  "notes": [
    {"code":"LTC_UNCONFIRMED","text":"장기요양보험은 아직 확인되지 않아 계산에서 뺐어요(미반영)."},
    {"code":"INCOME_TAX_UNCONFIRMED","text":"월급제 소득세(간이세액표)는 아직 반영하지 않았어요."},
    {"code":"NET_MAY_BE_LOWER","text":"실제 받는 돈은 이보다 적을 수 있어요."}
  ]
}
```
(`sumByKind` 결과: `{national:0, local:0, insurance:199404, unconfirmed:true}`)

**반환 예시 3 — 일용직 일당 200,000원의 `explainDaily` (steps만 발췌):**

```json
{ "title": "일용직 세금 계산 풀이",
  "steps": [
    {"no":1,"mark":"①","key":"taxable","label":"과세 대상","expr":"200,000원 − 150,000원","amount":50000,"plain":"하루 일당에서 15만 원을 먼저 빼요. 15만 원까지는 세금 계산에서 빠져요.","kind":null},
    {"no":2,"mark":"②","key":"assessed","label":"산출세액","expr":"50,000원 × 6%","amount":3000,"plain":"과세 대상에 6%를 곱해요.","kind":null},
    {"no":3,"mark":"③","key":"credit","label":"세액공제","expr":"3,000원 × 55%","amount":1650,"plain":"산출세액의 55%를 깎아 줘요.","kind":null},
    {"no":4,"mark":"④","key":"incomeTax","label":"소득세(국세)","expr":"3,000원 − 1,650원","amount":1350,"plain":"나라(국세)에 내는 세금이에요.","kind":"national"},
    {"no":5,"mark":"⑤","key":"localTax","label":"지방소득세(지방세)","expr":"1,350원 × 10%","amount":135,"plain":"내가 사는 지역(지방세)에 내는 세금, 소득세의 10%예요.","kind":"local"},
    {"no":6,"mark":"⑥","key":"net","label":"예상 실수령","expr":"200,000원 − 1,350원 − 135원","amount":198515,"plain":"실제 입금될 것으로 예상되는 금액이에요.","kind":null}
  ],
  "notes": [] }
```

---

### B-5. `Alba.payroll` (A: js/payroll.js) — 근무기록 → 집계

```js
Alba.payroll.validateShift(shift)
// → { ok:boolean, errors:[{code, text}] }   code: 'BAD_DATE'|'BAD_TIME'|'BAD_BREAK'|'NON_POSITIVE'|'BAD_JOB'|'BAD_WAGE'
//   date는 실제 달력에 있는 날짜('2026-02-30' 불가), 시각 'HH:MM'(00:00~23:59), breakMin 0 이상 정수,
//   (근무시간 − 휴게) 가 0 이하이면 'NON_POSITIVE'(입력 오류), wageSnapshot 0 이상 정수.

Alba.payroll.previewShift(shift, job)
// 근무 입력 폼의 "입력하자마자 미리보기"용. wageSnapshot이 없으면 job.hourlyWage 사용.
// → { ok:true, minutes:480, hours:8, gross:82560, crossesMidnight:false, errors:[] }
//   ok:false 이면 errors만 의미 있음. gross는 이 근무 1건만 반올림한 값(미리보기 전용, 월 집계와 다를 수 있음)

Alba.payroll.summarize(data, 'YYYY-MM')
// data = Alba.store.getData() 결과(또는 같은 모양 객체: jobs, shifts, settings 사용)
```

규칙:
- 근무 시간(분) = `(종료 − 시작) − breakMin`. **종료 ≤ 시작이면 종료에 24시간을 더함**(자정 넘김). 귀속일 = **시작일**. 귀속월 = 시작일의 `YYYY-MM`.
- 집계 기준 = **알바처 × 귀속월**. 알바처마다 따로 계산하고 합쳐서 세금 계산하지 않는다(같은 날 알바처 두 곳이 각각 10만 원이면 각각 판정).
- **하루 일당**: 같은 알바처·같은 날의 근무들을 모아 `roundDiv(Σ(wageSnapshot × minutes), 60, rounding.dailyWage)` — 시급×분/60은 **이 단계에서 딱 한 번만** 반올림. 월 세전 = 하루 일당(이미 반올림)의 합.
- 소득유형별: `daily` → 하루마다 `tax.calcDaily` 후 `tax.sumResults`로 월 결과 + `DAILY_3MONTHS` note. `biz33|insured|none` → 월 세전 합계로 `tax.calcMonthly` 한 번(`hours` = 그 달 알바처 총 분/60).
- 검증 실패 근무는 계산에서 **제외**하고 `errors`에 담는다(예외를 던지지 않음). 근무가 없는 알바처는 `byJob`에 넣지 않는다.
- 세율·반올림은 `Alba.rates.resolve(data.settings)`로 얻는다.

반환 모양:

```json
{
  "ym": "2026-03",
  "byJob": [
    {
      "jobId": "j-cafe", "incomeType": "biz33", "shiftCount": 2,
      "minutes": 600, "hours": 10, "gross": 103200,
      "result": { "gross":103200, "items":[ ... ], "net":99794, "notes":[ ... ] },
      "days": [
        {"date":"2026-03-02","minutes":300,"hours":5,"gross":51600},
        {"date":"2026-03-09","minutes":300,"hours":5,"gross":51600}
      ]
    }
  ],
  "total": { "gross":483200, "net":478309, "taxNational":4446, "taxLocal":445, "insurance":0, "unconfirmed":false },
  "errors": [ {"shiftId":"s9","code":"NON_POSITIVE","text":"휴게시간이 근무시간보다 길어요."} ]
}
```
- daily 알바처는 `days[i].result`(하루 `calcDaily` 결과)가 붙고 `byJob.result`는 그 합. 다른 유형은 `days[i].result` 없음.
- `hours`는 `minutes/60`(표시용, 소수 둘째 자리까지 반올림). **돈 계산에는 쓰지 않음.**
- `total`: `gross`=알바처 세전 합, `net`=알바처 net 합, `taxNational/taxLocal/insurance`=각 kind의 non-null 합, `unconfirmed`=어느 알바처든 null 항목이 있으면 true (true면 화면에 "이보다 적을 수 있어요").
- `byJob`은 알바처 등록 순서.

날짜 헬퍼 (B도 사용 — 날짜 문자열 직접 조립 오류 방지):

```js
Alba.payroll.util = {
  pad2(n),                    // 5 → "05"
  toDateStr(y, m, d),         // (2026,3,5) → "2026-03-05"
  parseDate(str),             // "2026-03-05" → {y:2026, m:3, d:5} (잘못되면 null)
  ymOf(dateStr),              // "2026-03-05" → "2026-03"
  addMonths(ym, n),           // ("2026-01", -1) → "2025-12"
  daysInMonth(y, m),          // (2026, 2) → 28
  weekday(y, m, d),           // 0(일)~6(토)
  todayStr(),                 // 오늘(로컬) "YYYY-MM-DD"
  timeToMin("HH:MM")          // "09:30" → 570 (잘못되면 NaN)
}
```

---

### B-6. `Alba.store` (A: js/store.js) — localStorage 저장소

화면 코드는 localStorage에 **직접 접근 금지**(`localStorage` 글자가 B 파일에 나오면 계약 위반).

```js
Alba.store.status()                // → { ok:boolean, error:null|{code,text}, readOnly:boolean }
                                   //   읽기 실패(JSON 깨짐, schemaVersion이 더 높음 등)면 ok:false, readOnly:true
Alba.store.getData()               // 전체 데이터의 깊은 복사본 { schemaVersion, jobs, shifts, events, txns, goals, settings }
Alba.store.getAll('jobs')          // 컬렉션 배열(깊은 복사본). collection ∈ jobs|shifts|events|txns|goals
Alba.store.upsert('jobs', obj)     // id 없으면 생성, 있으면 교체. → { ok:true, value:저장된객체 } | { ok:false, error:{code,text} }
Alba.store.remove('jobs', id, opts)// opts.cascade===true 이면 그 알바처의 shifts도 삭제.
                                   // cascade 없이 근무가 남아 있으면 { ok:false, error:{code:'JOB_HAS_SHIFTS'} }
                                   // → { ok:true } | { ok:false, error }
Alba.store.getSettings()           // settings 복사본 { rates:{}, rounding:{} }
Alba.store.setSettings(patch)      // 최상위 rates/rounding만 통째 교체. patch.rates 안의 값은 Alba.rates.validate 통과해야 함 → { ok, error? }
Alba.store.subscribe(fn)           // 저장·삭제·설정·가져오기마다 fn({type, collection, id}) 호출. 해제 함수를 반환.
                                   //   type: 'upsert'|'remove'|'settings'|'import'|'external'(다른 탭에서 바뀜: storage 이벤트)
Alba.store.exportJSON()            // → 보기 좋게 들여쓴 JSON 문자열(전체 데이터). 읽기 실패 상태면 원본 그대로(exportRaw)
Alba.store.exportRaw()             // → localStorage의 원본 문자열(읽기 실패 시 사용자가 백업할 수 있게)
Alba.store.importJSON(text)        // → { ok:true, counts:{jobs,shifts,events,txns,goals} } | { ok:false, error:{code,text} }
Alba.store.uid()                   // 새 id
Alba.store.SCHEMA_VERSION          // 1
Alba.store.createStore(storageLike)// 테스트용 팩토리(getItem/setItem/removeItem이 있는 객체를 받음). Alba.store 자체는 window.localStorage 사용
```

규칙:
- **오류는 던지지 않고** `{ok:false, error:{code, text}}`로 돌려준다. `text`는 사용자에게 그대로 보여줄 쉬운 한국어. 코드: `STORE_READONLY`, `JOB_HAS_SHIFTS`, `STORAGE_WRITE_FAILED`(용량 초과 등), `BAD_COLLECTION`, `NOT_FOUND`, `IMPORT_BAD_JSON`, `IMPORT_BAD_SHAPE`, `IMPORT_TOO_NEW`, `INVALID_SETTINGS`.
- **읽기 실패 시 덮어쓰지 않는다**: 원본 문자열을 건드리지 않고 `readOnly:true` 상태로 두며, 모든 쓰기는 `STORE_READONLY`. B는 `status().ok===false`이면 오류 화면(이유 + [원본 내보내기] 버튼 = `exportRaw`)을 보여준다.
- 저장 데이터가 아예 없으면(첫 실행) 빈 데이터로 시작하고 **첫 쓰기 때** 저장한다.
- **마이그레이션**: `migrations = { 2: fn, ... }` 형태로 `migrations[n]`은 (n−1) → n 변환. 현재 버전은 1이라 비어 있어도 되지만 틀(`while (v < CURRENT) v = migrate(v)`)은 만든다. **적용 전에** 원본을 `albaLedger_backup_v{이전버전}` 키에 복사. `schemaVersion`이 없거나 CURRENT보다 크면 읽기 실패 처리.
- **가져오기도 같은 마이그레이션을 통과**한다: 파싱 → 모양 검사(필수 배열 5개가 배열인지, 객체인지) → 마이그레이션 → 교체. 교체 직전에 현재 데이터를 `albaLedger_backup_beforeImport` 키에 백업.
- 저장은 쓰기 성공 후에만 메모리를 갱신한다(실패하면 화면과 저장본이 어긋나지 않게).
- 내보낼 때 모르는 필드는 그대로 보존한다(앞으로 버전이 올라가도 손실 없게).

---

### B-7. B 내부 규칙 + 가짜(스텁) 데이터

**B 내부 약속(검수용):** 각 뷰 파일은 `Alba.views.calendar|payroll|ledger|settings = { render(container) }`, `app.js`가 홈을 직접 그리고 탭 전환 시 `render`를 호출. 공통 도우미는 `Alba.ui = { h(tag, attrs, ...children), won(n), toast(msg), confirm(msg), el(id) }` — `h`는 문자열 자식을 `createTextNode`로만 넣는다. `store.subscribe`로 현재 탭을 다시 그린다.

**`js/_stub.js`(B가 만들고 마지막에 삭제):** 실제 모듈이 없을 때만 설치되도록 가드.

```js
(function (root) {
  var Alba = root.Alba = root.Alba || {};
  if (Alba.payroll && Alba.store && Alba.tax && Alba.rates) return;   // 진짜가 있으면 아무것도 안 함
  // 1) Alba.rates: defaults/defaultRounding/fields/roundingFields/resolve 를 계약 모양대로 최소 구현(고정 객체 반환)
  // 2) Alba.store: 메모리 배열로 getData/getAll/upsert/remove/subscribe/getSettings/setSettings/exportJSON/importJSON/status/uid
  //    (status는 항상 {ok:true,error:null,readOnly:false})
  // 3) Alba.tax: calcDaily/calcMonthly/explain/explainDaily/sumByKind/formatWon 은 아래 고정 JSON을 돌려주는 가짜
  // 4) Alba.payroll: util(진짜 간단 구현), validateShift(ok:true), previewShift(고정), summarize(아래 고정 JSON)
})(window);
```

스텁이 돌려줄 `summarize(data,'2026-03')` 고정 예시(숫자는 실제 계산과 일치하게 맞춰 둠). 알바처 2곳: 카페(3.3%, 시급 10,320, 3/2·3/9 09:00~14:00 휴게 0) / 행사(일용직, 시급 20,000, 3/14 10:00~20:00 휴게 60, 3/21 09:00~19:00 휴게 0):

```json
{
  "ym": "2026-03",
  "byJob": [
    {
      "jobId": "j-cafe", "incomeType": "biz33", "shiftCount": 2, "minutes": 600, "hours": 10, "gross": 103200,
      "result": {
        "gross": 103200,
        "items": [
          {"key":"incomeTax","label":"소득세","amount":3096,"kind":"national"},
          {"key":"localTax","label":"지방소득세","amount":310,"kind":"local"}
        ],
        "net": 99794,
        "notes": [{"code":"BIZ33_PREPAID","text":"3.3%는 미리 낸 세금이에요. 다음 해 5월 종합소득세 신고로 정산해요."}]
      },
      "days": [
        {"date":"2026-03-02","minutes":300,"hours":5,"gross":51600},
        {"date":"2026-03-09","minutes":300,"hours":5,"gross":51600}
      ]
    },
    {
      "jobId": "j-event", "incomeType": "daily", "shiftCount": 2, "minutes": 1140, "hours": 19, "gross": 380000,
      "result": {
        "gross": 380000,
        "items": [
          {"key":"incomeTax","label":"소득세","amount":1350,"kind":"national"},
          {"key":"localTax","label":"지방소득세","amount":135,"kind":"local"},
          {"key":"employment","label":"고용보험","amount":0,"kind":"insurance"}
        ],
        "net": 378515,
        "notes": [
          {"code":"DAILY_EMPLOYMENT_ZERO","text":"일용직 고용보험은 1단계에서 0원으로 계산했어요(부과 여부는 확인이 필요해요)."},
          {"code":"DAILY_3MONTHS","text":"같은 곳에서 3개월 이상 계속 일하면 계산 방식이 달라질 수 있어요."}
        ]
      },
      "days": [
        {"date":"2026-03-14","minutes":540,"hours":9,"gross":180000,
         "result":{"gross":180000,"items":[
           {"key":"incomeTax","label":"소득세","amount":0,"kind":"national"},
           {"key":"localTax","label":"지방소득세","amount":0,"kind":"local"},
           {"key":"employment","label":"고용보험","amount":0,"kind":"insurance"}],
           "net":180000,"notes":[{"code":"DAILY_SMALL_EXEMPT","text":"소득세가 1,000원 미만이라 세금을 떼지 않아요."}]}},
        {"date":"2026-03-21","minutes":600,"hours":10,"gross":200000,
         "result":{"gross":200000,"items":[
           {"key":"incomeTax","label":"소득세","amount":1350,"kind":"national"},
           {"key":"localTax","label":"지방소득세","amount":135,"kind":"local"},
           {"key":"employment","label":"고용보험","amount":0,"kind":"insurance"}],
           "net":198515,"notes":[]}}
      ]
    }
  ],
  "total": { "gross": 483200, "net": 478309, "taxNational": 4446, "taxLocal": 445, "insurance": 0, "unconfirmed": false },
  "errors": []
}
```

4대보험 화면 확인용 스텁은 위 B-4 "반환 예시 2"를 `result`로 쓰는 알바처 1곳(`incomeType:'insured'`, `gross:2156880`, `hours:209`)을 `?stub=insured` 같은 조건 없이 **스텁 안에서 알바처 id `j-office`가 있으면 추가로 돌려주는 방식**으로 구현해도 됨(자유).

**호출 방식 예(B가 쓰는 모양):**

```js
var data = Alba.store.getData();
var sum  = Alba.payroll.summarize(data, '2026-03');
sum.byJob.forEach(function (j) {
  var by = Alba.tax.sumByKind(j.result);          // {national, local, insurance, unconfirmed}
  // 세전 j.gross → 국세 by.national → 지방세 by.local → 4대보험 by.insurance → 실수령 j.result.net
});
var why = (j.incomeType === 'daily')
  ? Alba.tax.explainDaily({ gross: day.gross, rates: R.rates, rounding: R.rounding })
  : Alba.tax.explain({ type: j.incomeType, gross: j.gross, hours: j.hours, rates: R.rates, rounding: R.rounding });
// R = Alba.rates.resolve(Alba.store.getSettings())
```

---

## C. 화면 요구사항 (PRD 6장) — 구현-B

### C-0. 공통
- **탭 5개**(하단 고정 탭바): 홈 · 캘린더 · 급여 · 가계부 · 설정. 아이콘이 없어도 글자 라벨 필수. 선택된 탭은 색+굵기로 구분(색만으로 구분 금지).
- **모바일 우선**: 375px 폭에서 **가로 스크롤 없음**(`document.documentElement.scrollWidth <= window.innerWidth`). 터치 영역 44px 이상. 데스크톱은 가운데 최대폭 약 480~720px 정도로 모아 보여줘도 됨.
- **쉬운 말**: 세금 용어는 처음 나올 때 한 줄 설명을 붙인다. 필수 용어: 원천징수, 국세/지방세, 소득세, 지방소득세, 소액부징수, 4대보험, 3.3%(사업소득), 일용직, 세전/세후(실수령). B가 `GLOSSARY` 상수로 정리(용어당 한 줄, 숫자·제도 내용을 새로 지어내지 않고 PRD 7-0 범위 안에서).
- **모든 세금 결과 옆에 "예상치예요. 실제 급여명세서·입금액과 다를 수 있어요." 문구**(급여 화면, 홈의 예상 실수령 표시, 캘린더의 세후 표시 모두). 미반영 항목이 있으면(`total.unconfirmed` 또는 `NET_MAY_BE_LOWER`) 실수령 숫자 바로 옆에 "이보다 적을 수 있어요" 표시.
- 글자는 `textContent`로만. 오류·빈 화면·로딩 문구 포함. 에러는 쉬운 말 toast/배너(스택 트레이스·원문 에러 노출 금지).
- 저장 쓰기가 `{ok:false}`이면 `error.text`를 그대로 보여준다. `store.status().ok===false`이면 **다른 화면 대신** 오류 화면(원인 한 문장 + [원본 내보내기] 버튼 + "브라우저 데이터를 지우지 마세요" 안내).
- 개인정보: 메모/이름 입력칸 근처에 "주민등록번호·계좌번호·비밀번호는 입력하지 마세요" 안내. 데이터는 이 기기·브라우저에만 저장된다는 안내(설정 탭).
- 금액 입력: `inputmode="numeric"`, 쉼표 제거 후 정수만 허용, 1 이상, 상한 1,000,000,000. 잘못되면 칸 아래에 쉬운 말 오류.
- 삭제는 `confirm`(되돌릴 수 없다는 문구) 후 실행.

### C-1. 설정 탭 — 알바처 등록 (소득유형 4종)
- 목록(이름·시급·소득유형 배지·지급일·색), [알바처 추가], 수정, 삭제(근무기록이 있으면 "근무기록도 함께 삭제됩니다" 확인 → `remove(..., {cascade:true})`).
- 입력: 이름, 시급(원), 급여 지급일(1~31), 색(미리 정한 팔레트에서 선택), **소득유형 4종 라디오**, 각각 한 줄 설명:
  1. 3.3% 떼는 알바(사업소득, 프리랜서형) 2. 일용직(일당제 근로소득) 3. 4대보험 적용(월급제 근로자) 4. 세금 없음(직접 입력/용돈)
- "모르겠다면" 안내: "급여명세서나 근로계약서에서 '3.3%', '4대보험'이 있는지 확인하세요".
- 소득유형을 바꾸면 **과거 달 계산에도 바뀐 유형이 적용된다**는 경고 문구(F-2 참고).
- 시급·유형 검증: 시급 정수 1 이상, 이름 1~20자.

### C-2. 캘린더 탭 — 날짜 클릭 → 근무 등록
- 월간 격자(일~토), ◀ ▶ 로 달 이동, [오늘]. 날짜 계산은 `Alba.payroll.util`만 사용.
- 날짜 칸: 근무한 알바처 색 점(최대 3개 + "+N"), 그날 **세전 일당 합계**를 작은 글자로(칸이 좁으면 "12만" 같은 줄임 표기 허용, 접근성용 전체 금액은 `aria-label`), 일정(events)은 알바와 **다른 모양/색**(예: 회색 네모).
- 날짜 클릭 → 아래에서 올라오는 시트/모달: 그날의 근무 목록(알바처·시간·예상 일당·수정·삭제) + 일정 목록 + **[근무 추가]**, **[일정 추가]**.
- 근무 폼: 알바처 선택(없으면 "설정에서 알바처를 먼저 등록하세요" + 이동 버튼), 시작·종료(`<input type="time">`), 휴게시간(분), **미리보기**(입력할 때마다 `previewShift`로 "근무 8시간 · 예상 일당(세전) 82,560원", 자정 넘김이면 "다음 날 새벽까지" 표시, 오류면 `errors[].text`), 저장 시 `wageSnapshot = job.hourlyWage` 채움, `validateShift` 통과해야 저장.
- 일정 폼: 제목, 종일 또는 시간, 메모.
- 지급일(`payDay`)을 달력에 작은 "급여일" 표시로 보여줘도 됨(선택).
- 월 하단 요약 한 줄: "이번 달 근무 N일 · 세전 합계 / 예상 실수령(예상치예요)".

### C-3. 급여 탭 — 계산 결과와 [왜 빠졌나요?]
- 월 선택(◀ ▶). 맨 위 합계 카드: 세전 합계 → 세금(국세/지방세/4대보험) → **예상 실수령**, 예상치 문구, `unconfirmed`면 "이보다 적을 수 있어요".
- 알바처별 카드: 이름·색·소득유형 배지, 근무일수·총 시간, `세전 → 국세 → 지방세 → 4대보험 → 실수령` **가로 막대 + 표**(항목명·금액을 글자로도 표시. 색만으로 구분 금지. `amount:null` 항목은 막대 없이 "미반영" 글자).
- 각 카드의 **[왜 빠졌나요?]** 버튼 → 단계별 풀이 펼침(`tax.explain*` 결과의 `mark label / expr / amount / plain`을 순서대로, `kind`에 따라 국세·지방세 색 표시):
  - **일용직**: 알바처 카드 안에 날짜별 목록(날짜·시간·일당·그날 실수령), 날짜를 누르면 그날의 **①~⑥ 풀이**. 소액부징수로 0원인 날은 "소득세가 1,000원 미만이라 안 뗐어요" 표시.
  - **3.3%**: 소득세 3% + 지방소득세(소득세의 10%) 3단계, "미리 낸 세금이며 다음 해 5월 종합소득세 신고로 정산, 신고하지 않으면 자동 환급되지 않아요" 안내.
  - **4대보험(월급제)**: 보험별 단계 → 보험료 소계 → 보험료 제외 금액, 미반영 항목(장기요양·소득세)은 "미반영"과 이유, `INSURED_UNDER_60H` note는 눈에 띄게 표시.
  - 세금 없음: "세금 없이 입력한 금액 그대로예요".
- `notes`는 모두 카드 안에 표시(코드 순서대로, 중복 없이).
- 입력 오류로 제외된 근무(`errors`)가 있으면 상단에 "계산에서 빠진 근무 N건" + 이유 + 해당 날짜로 이동.
- 근무가 한 건도 없으면 빈 화면 안내("캘린더에서 일한 날을 눌러 보세요" + 이동 버튼).
- (선택·여유 있을 때) "내 급여명세서와 비교": 실제 입금액을 입력하면 앱 예상 실수령과의 차이(원)를 표시. 저장하지 않음(화면 입력만).

### C-4. 가계부 탭 — 입력, 월 요약, 지난달 비교
- 월 선택. **월 요약 카드**: 받은 돈 / 쓴 돈 / 저축 / 남은 돈. **지난달 비교**: 각 항목의 전월 대비 증감(원, 증가/감소 글자+기호). 전월 값이 0이면 "비교할 지난달 기록이 없어요".
- 계산(`Alba.ledger.summarizeMonth(data, 'YYYY-MM')`, `js/ledger.js`에 구현):
  - **받은 돈** = (알바 예상 실수령 합 `payroll.summarize(...).total.net`) + (`kind:'income'` 거래 합). **귀속월(일한 달) 기준**이며 화면에 "일한 달 기준 예상치"라고 표시.
  - **쓴 돈** = `kind:'expense'` 합. **저축** = `kind:'saving'` 합. **남은 돈** = 받은 돈 − 쓴 돈 − 저축(음수 가능, 음수면 "적자" 글자).
  - (옵션) [이번 달 확정] 버튼을 구현하는 경우: `source:'payroll'`, `ref:'{jobId}:{YYYY-MM}'` 거래 1건을 저장하고, 그 알바처·그 달은 계산 알바비 대신 이 거래 금액만 쓴다(같은 달 중복 합산 금지). 구현하지 않으면 건드리지 않음.
  - 반환: `{ ym, income, expense, saving, remaining, parts:{payrollNet, manualIncome}, byCategory:[{kind,category,amount}] }`, 비교는 `Alba.ledger.compareMonths(cur, prev)` → `{income:{diff}, expense:{diff}, saving:{diff}, remaining:{diff}, hasPrev:boolean}` (diff = 이번 − 지난달, 정수 원).
- 거래 입력 폼: 종류(수입/지출/저축), 날짜, 카테고리(수입: 용돈·기타 / 지출: 식비·교통·취미·쇼핑·기타 / 저축: 목표 선택 또는 "기타 저축" → `ref`에 goal.id), 금액, 메모(선택). 수정·삭제 가능.
- 내역은 날짜별 묶음, 알바비는 "알바비(자동 계산, 세후 예상)" 읽기 전용 줄로 따로 표시(탭하면 급여 탭).
- **저축 목표**: 이름·목표금액·(선택) 기한 등록/수정/삭제, 달성률 막대 = `ref===goal.id`인 저축 거래 누적 합 ÷ 목표금액(100% 초과는 100%로 막대만 제한하고 숫자는 실제값).
- 월 요약·알바비는 `store.subscribe`로 갱신.

### C-5. 홈 탭 (`app.js`)
- 이번 달 월 요약(받은/쓴/저축/남은) + 지난달 비교(한 줄씩), 이번 달 알바 예상 실수령(알바처별 한 줄, 예상치 문구), 빠른 버튼 [근무 추가] [지출 추가], 저축 목표 진행 1~2개.
- 첫 실행(알바처 없음)일 때: 3단계 안내("① 설정에서 알바처 등록 ② 캘린더에서 일한 날 누르기 ③ 급여 탭에서 세금 확인") + 이동 버튼.

### C-6. 설정 탭 — 요율·반올림, 내보내기/가져오기
- **요율 수정**: `Alba.rates.fields`를 돌며 입력칸 생성. `rate`는 퍼센트 문자열(`rateToPercent`로 표시, `percentToRate`로 저장; 소수 3자리까지), `amount`는 원, `hours`는 시간. `nullable` 항목은 비워 두면 `null`(미반영)로 저장하고 "비우면 미반영" 안내. 저장 전 `Alba.rates.validate`, 실패하면 항목별 오류. 기본값과 다른 항목은 "수정됨" 표시, [기본값으로 되돌리기](확인창). "요율은 해마다 바뀌어요. 국세청 홈택스·국민연금공단에서 확인하세요" 안내 상시 표시. 현재 기준연도(`rates.defaults.baseYear`)·버전 표시.
- **반올림 수정**: `roundingFields`마다 방식(반올림/버림)과 단위(1원/10원) 선택. "급여명세서와 비교해서 맞춰 보세요" 안내. [기본값으로 되돌리기].
- **내보내기**: [데이터 내보내기] → `exportJSON()`을 Blob으로 만들어 `alba-ledger-YYYY-MM-DD.json` 다운로드.
- **가져오기**: 파일 선택 → `importJSON(text)`. 실행 전 "현재 데이터가 가져온 파일로 바뀝니다(바꾸기 직전 자동 백업)" 확인. 실패하면 `error.text`를 쉬운 말로. 성공하면 건수 표시.
- 상시 안내: "이 앱의 데이터는 이 기기·이 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지니 가끔 내보내기로 백업하세요."

---

## D. 완료 기준과 검증 명령

### D-1. 구현-A 체크리스트
- [ ] `js/rates.js` `js/tax.js` `js/payroll.js` `js/store.js` 모두 B-3~B-6 시그니처·반환 모양과 일치.
- [ ] 모든 파일이 UMD 비슷한 틀(전역 `Alba` + `module.exports`)을 따르고, **브라우저·node 양쪽에서 불러옴**.
- [ ] `defaults`·계산 경로에 소수(부동소수점) 요율·곱셈 없음(요율은 전부 정수 또는 null).
- [ ] `tests/tax.test.js` 통과 — 아래 필수 케이스 전부.
- [ ] `tests/payroll.test.js` 통과 — 아래 필수 케이스 전부.
- [ ] 미확인 값(장기요양·월급제 소득세)은 `null`/`amount:null`, 지어낸 숫자 없음.
- [ ] 파일 맨 위 주석에 요율 출처(PRD 7장, 웹 검색 기반이라 재확인 필요)와 기준연도 명시.

**필수 테스트 숫자 — `tests/tax.test.js`** (기본 설정: 모두 round/1):

| 구분 | 입력 | 기대 |
|---|---|---|
| 3.3% | 월 1,000,000 | 소득세 30,000 · 지방 3,000 · 실수령 967,000 |
| 3.3% | 월 1,234,567 | 소득세 37,037 · 지방 3,704 · 실수령 1,193,826 |
| 3.3% (floor/1) | 월 1,234,567 | 소득세 37,037 · 지방 3,703 · 실수령 1,193,827 |
| 일용직 | 일당 80,000 / 150,000 | 소득세 0 · 지방 0 · 실수령 그대로 |
| 일용직 | 일당 200,000 | 소득세 1,350 · 지방 135 · 실수령 198,515 |
| 일용직 | 일당 300,000 | 소득세 4,050 · 지방 405 · 실수령 295,545 |
| 소액부징수 경계 | 150,001 | 소득세 0 · 실수령 150,001 |
| 〃 | 186,000 | 소득세 0 (정확값 972) |
| 〃 | 187,000 | 소득세 0 (정확값 999) |
| 〃 | 187,037 | 소득세 0 (정확값 999.999 → 소액부징수), `DAILY_SMALL_EXEMPT` note |
| 〃 | 187,038 | 소득세 1,000 · 지방 100 · 실수령 185,938 |
| 〃 | 187,100 | 소득세 1,002 · 지방 100 · 실수령 185,998 |
| 일용직 floor/1 | 187,100 | 소득세 1,001 · 지방 100 · 실수령 185,999 |
| 일용직 round/10 | 187,037 | 소득세 0 (반올림 단위를 바꿔도 경계가 움직이지 않음) |
| 4대보험 | 월 2,156,880, 209시간 | 국민연금 102,452 · 건강 77,540 · 고용 19,412 · (보험 소계 199,404) · 실수령(보험료 제외 금액) 1,957,476 · 장기요양·소득세·지방소득세 `amount:null` · note에 `LTC_UNCONFIRMED`·`INCOME_TAX_UNCONFIRMED`·`NET_MAY_BE_LOWER` |
| 4대보험 (floor/10) | 월 2,156,880 | 국민연금 102,450 · 건강 77,530 · 고용 19,410 · 소계 199,390 · 실수령 1,957,490 |
| 4대보험 + 장기요양 테스트값 | `longTermCare:10000`(**테스트용 가짜 값**, 실제 요율 아님) | 장기요양 7,754 · 실수령 1,949,722 · `LTC_UNCONFIRMED` 없음 · 소득세는 여전히 null |
| 4대보험 60시간 | hours 59 / 60 | 59 → `INSURED_UNDER_60H` 있음(계산은 그대로) / 60 → 없음 |
| 세금 없음 | 500,000 | items `[]`, 실수령 500,000, `NONE_TYPE` |
| 풀이 | `explainDaily` 200,000 | 단계 ①~⑥ 금액 50,000 / 3,000 / 1,650 / 1,350 / 135 / 198,515, ④가 `calcDaily`와 일치 |
| 풀이 | `explain` biz33·insured·none | steps 존재, insured의 null 항목 step `amount:null` |
| 합산 | 일당 200,000 × 2일 `sumResults` | 소득세 2,700 · 지방 270 · 실수령 397,030 |
| 오류 | gross 소수/음수/문자, 30,000,001, `calcMonthly({type:'daily'})` | `RangeError` |
| 불변 | `roundDiv` 몇 가지, `rates.defaults`의 모든 숫자가 `Number.isInteger` 또는 `null` | 통과 |
| 변환 | `percentToRate("4.75")=4750`, `("3.595")=3595`, `("")=null`, `("4.7500")`(0 포함 소수 4자리)·`("-1")`·`("abc")`=undefined, `rateToPercent(4750)="4.75"` | 통과 |

**필수 테스트 숫자 — `tests/payroll.test.js`:**
- 근무 시간: 09:00~18:00 휴게 60 → 480분 / **22:00~02:00 휴게 0 → 240분, 귀속일 = 시작일** / 종료=시작(09:00~09:00)은 24시간 처리 / 휴게가 근무시간 이상이면 `NON_POSITIVE` / `2026-02-30` → `BAD_DATE` / `breakMin` 음수·소수 → `BAD_BREAK`.
- 하루 일당 반올림 **1번만**: 시급 10,030 × 100분 → round 16,717 / floor 16,716. 같은 날 같은 알바처 근무 2건(시급 다름 포함)은 합친 분자로 한 번만 반올림.
- 귀속월: 2026-01-31 22:00~02:00 근무는 `'2026-01'`에만 집계되고 `'2026-02'`에는 없음.
- **알바처 분리**: 같은 날 일용직 알바처 2곳이 각각 100,000원 → 각각 세금 0(합쳐 판정하지 않음). 한 알바처만 200,000이면 1,350/135.
- 일용직 월: 하루 200,000 × 2일 → 월 소득세 2,700 · 지방 270, 하루 결과들의 합과 `byJob.result`가 일치, `days[i].result` 존재.
- 월급형: biz33은 하루 일당(반올림 후)의 합으로 월 한 번 계산(`days[i].result` 없음). insured 총 59시간 → `INSURED_UNDER_60H`, 60시간 → 없음. `total.unconfirmed === true`(insured).
- 입력 오류 근무는 제외되고 `errors`에 들어가며, 나머지는 정상 집계. 근무 없는 알바처는 `byJob`에 없음.
- `wageSnapshot` 없으면 `job.hourlyWage` 사용. 알바처 시급을 바꿔도 `wageSnapshot`이 있는 과거 근무 금액 불변.
- `settings.rounding` 덮어쓰기가 `summarize`에 반영됨.
- **저장소 최소 점검**(`createStore`에 메모리 객체 사용): upsert→getAll 복사본(수정해도 저장본 불변) / `JOB_HAS_SHIFTS`와 cascade 삭제 / 깨진 JSON이 들어 있으면 `status().ok===false`이고 원본 문자열 그대로 + 쓰기는 `STORE_READONLY` / 더 높은 `schemaVersion` 거부 / `importJSON` 모양 오류 거부 및 성공 시 백업 키 생성 / `exportJSON` → `importJSON` 왕복 동일 / 쓰기 실패 시(setItem이 throw) `STORAGE_WRITE_FAILED`이고 메모리 불변 / `subscribe` 호출·해제.

**테스트 형식:** npm 패키지 없이 node 내장 `assert`만 사용. 케이스마다 이름과 통과/실패 출력, 마지막에 `통과 N / 실패 M`, 실패가 하나라도 있으면 `process.exit(1)`.

**A가 마지막에 실행(작업 폴더: `ledger-app`):**

```bash
node --check js/rates.js && node --check js/tax.js && node --check js/payroll.js && node --check js/store.js
node tests/tax.test.js
node tests/payroll.test.js
```
세 줄 모두 오류 없이 끝나고 실패 0이어야 완료. 결과(통과 개수)를 최종 보고에 붙인다.

### D-2. 구현-B 체크리스트
- [ ] 탭 5개 전환, 새로고침해도 현재 데이터 유지, 첫 실행 빈 상태 안내.
- [ ] 알바처 소득유형 4종 등록/수정/삭제, 캘린더 날짜 클릭 → 근무 등록(미리보기 포함) → 급여 화면에 반영.
- [ ] 일용직 ①~⑥, 3.3%, 4대보험 [왜 빠졌나요?] 풀이, 미반영 항목 표시, "예상치" 문구와 "이보다 적을 수 있어요".
- [ ] 가계부 입력(수입·지출·저축), 월 요약 4개 값, 지난달 비교, 저축 목표.
- [ ] 설정: 요율·반올림 수정/되돌리기, 내보내기/가져오기, 오류 화면.
- [ ] **375px 폭에서 가로 스크롤 없음**, 터치 44px, 글자 겹침 없음.
- [ ] **B 코드에 세금·금액 계산식이 없음**(합계·차이 표시 외). 세금은 전부 `Alba.tax/payroll` 호출.
- [ ] `localStorage`·`innerHTML` 사용 없음(아래 검사 통과).
- [ ] `_stub.js` 삭제, `index.html`에서 제거, 진짜 모듈로 동작 확인(A가 완료된 뒤 통합 단계에서).
- [ ] 콘솔 오류 없음.

**B가 마지막에 실행(작업 폴더: `ledger-app`):**

```bash
node --check js/app.js && node --check js/calendar.js && node --check js/payrollView.js && node --check js/ledger.js && node --check js/settingsView.js
grep -n "localStorage" js/app.js js/calendar.js js/payrollView.js js/ledger.js js/settingsView.js
grep -n "innerHTML" js/app.js js/calendar.js js/payrollView.js js/ledger.js js/settingsView.js
```
- `node --check`는 오류 없음. 두 `grep`은 **아무것도 출력하지 않아야** 함(출력이 있으면 고치고, 불가피하면 이유를 최종 보고에 적기).
- 눈으로 확인(로컬 서버): `ledger-app` 폴더에서 `python -m http.server 5001` 실행 → 브라우저 `http://localhost:5001` (이 명령은 폴더를 웹으로 잠깐 보여주는 것뿐이며 파일을 바꾸지 않음). 통합 담당이 `launch.json`을 따로 설정하므로 B는 `.claude/launch.json`을 만들지 않는다.
- `ledger.js`의 `summarizeMonth`/`compareMonths`는 `module.exports` 분기도 두어 node에서 불러올 수 있게 해 두면 좋음(필수 아님).

---

## E. 통합 점검 목록 (계약 불일치 찾기용)

| # | 확인 항목 | 확인 방법 |
|---|---|---|
| 1 | `index.html`의 스크립트 순서가 B-1과 같고 `_stub.js`가 없음 | `index.html` 읽기 |
| 2 | 각 모듈이 전역에 붙는 이름(`Alba.rates/tax/payroll/store`)과 B가 호출하는 이름 일치 | `grep -n "Alba\.\(rates\|tax\|payroll\|store\)\.[a-zA-Z]*" js/*.js` 로 호출 목록 뽑아 B-3~B-6와 대조 |
| 3 | 돈 결과의 `items[].key` 6개, `kind`가 영문 `national/local/insurance`(한글 `국세` 등이 코드 분기에 쓰이지 않음) | `grep -n "'국세'\|'지방세'\|'4대보험'" js/*.js` — 분기 조건에 있으면 불일치 |
| 4 | `amount:null` 처리: B가 `null`을 0으로 그리거나 NaN을 만들지 않고 "미반영" 표시 | 4대보험 스텁/실데이터로 급여 탭 확인, `tax.formatWon(null)` 사용 여부 |
| 5 | `notes[].code` 목록(B-2)과 A가 생성하는 코드·B가 분기하는 코드 일치(`INSURED_UNDER_60H`, `NET_MAY_BE_LOWER` 등) | A의 note 상수 vs B의 코드 문자열 비교 |
| 6 | `summarize` 반환 필드(`byJob[].days[].result`, `total.unconfirmed`, `errors[]`)를 B가 그대로 읽는지(이름 오타) | B의 필드 접근과 B-5 JSON 대조 |
| 7 | `store` 반환 규약 `{ok, value/error}`를 B가 확인하는지(`upsert` 결과 무시 금지), `status().ok===false` 오류 화면 | B의 `upsert/remove/importJSON` 호출부 전수 확인 |
| 8 | 설정 화면 경로(`fields[].path`)로 저장한 값이 `rates.resolve`에서 같은 경로로 읽히는지, `null` 저장 동작 | 요율 수정 → 급여 숫자 변화, 장기요양에 값 입력 시 풀이 변화 |
| 9 | `percentToRate`/`rateToPercent`를 B가 사용(직접 `*1000` 곱셈 없음) | `grep -n "\* *1000\|/ *1000\|parseFloat" js/settingsView.js` |
| 10 | 소수 4자리·음수·문자 입력 시 설정 저장 거부 | 설정 화면에서 직접 입력 |
| 11 | `wageSnapshot`을 B가 채우는지, 알바처 시급 변경 후 과거 근무 금액 불변 | 시급 수정 전후 급여 비교 |
| 12 | 자정 넘김 근무(22:00~02:00)가 시작일에 표시·집계, 달 경계(1/31 → 2/1) 귀속월 | 캘린더·급여 탭 |
| 13 | 같은 날 서로 다른 알바처 일용직이 합쳐 판정되지 않음 | 일용직 알바처 2곳에 각 10만 원 등록 → 세금 0 |
| 14 | 가계부 `받은 돈`에서 알바비 중복 합산 없음(`source:'payroll'` 거래가 있는 달만 대체) | 확정 버튼 구현 시 확인, 없으면 txns에 알바비가 저장되지 않는지 `exportJSON` 확인 |
| 15 | 날짜 처리에 `new Date('YYYY-MM-DD')` 없음 | `grep -n "new Date(" js/*.js` 후 문자열 인자 사용처 점검 |
| 16 | `innerHTML`·`localStorage` 직접 접근이 B 파일에 없음(D-2 명령) | grep 결과 0줄 |
| 17 | 사용자가 만든 문자열(알바처 이름, 메모, 일정 제목)에 `<script>`·`<b>`를 넣어도 글자 그대로 보임 | 화면 직접 확인 |
| 18 | 내보내기→(데이터 변경)→가져오기로 복원, 깨진 파일 거부, 가져오기 전 백업 키 생성 | 설정 화면 + 개발자도구 Application(저장소) 확인 |
| 19 | 375px에서 가로 스크롤 없음, 모든 세금 결과 옆 "예상치" 문구 | 화면 확인 + 콘솔 `document.documentElement.scrollWidth` |
| 20 | PRD 7장 숫자가 화면에 그대로 나옴: 3.3% 100만→967,000 / 일용직 20만→198,515 / 4대보험 2,156,880→1,957,476 | 알바처 3종 등록 후 근무 입력(월 합계를 맞추기 어려우면 시급·시간 조정) |
| 21 | 4대보험 알바처가 월 60시간 미만일 때 안내 note만 추가되고 계산은 유지됨(자동 비가입 판정 없음) | 급여 탭 확인 |
| 22 | 소수 부동소수점: `rates.defaults`, `tax.js` 계산 경로에 `0.0`·`Math.round(x*y)` 같은 식 없음 | `grep -n "Math.round\|toFixed\|\* *0\.\|parseFloat" js/tax.js js/payroll.js` |
| 23 | 세 개의 `hours` 사용: 돈 계산에 `hours`(소수)를 쓰지 않고 `minutes`만 씀 | payroll.js 읽기 |
| 24 | `settings.rounding` 변경이 하루 일당·세금 항목에 즉시 반영, 항목별 한 번만 반올림 | 반올림을 floor/10으로 바꿔 숫자 비교 |
| 25 | 콘솔 오류 없음, `_stub.js` 흔적(`Alba.__stub` 등) 없음 | 콘솔 확인, `grep -rn "stub" index.html js` |

---

## F. 열린 질문 (구현 중 결정이 필요할 수 있는 3가지)

1. **가계부 '받은 돈'을 일한 달 기준으로 볼까, 지급일(실제 입금일) 기준으로 볼까?**
   - 추천: **일한 달(귀속월) 기준**으로 표시하고 화면에 "일한 달 기준 예상치"라고 적는다. 세금 집계 기준과 일치하고 구현이 단순함. 지급일 기준은 2단계 이후 [이번 달 확정] 거래로 보완.
2. **알바처의 소득유형·세율 설정을 바꾸면 과거 달 계산도 같이 바뀌어도 되는가?**
   - 추천: **1단계는 과거 달에도 소급 적용**(저장 구조 단순). 대신 설정 화면에서 바꿀 때 "지난 달 계산도 함께 바뀌어요" 경고를 표시. 달별 스냅샷은 필요해지면 도입.
3. **알바처 시급을 올렸을 때 이미 등록한 근무의 금액을 어떻게 할까?**
   - 추천: **과거 근무는 `wageSnapshot` 그대로 유지**(기본), 알바처 시급 수정 화면에 "이전 근무에도 새 시급 적용" 체크박스(기본 꺼짐)를 두고, 켜면 해당 알바처 shifts의 `wageSnapshot`을 일괄 갱신(확인창 후). 체크박스를 이번에 구현하기 부담되면 생략하고 "과거 근무는 등록 당시 시급으로 계산돼요" 안내문만 넣는다.

> 배정이 계약 안에서 스스로 정한 세부 결정(구현자는 그대로 따를 것): ① 소액부징수는 반올림 전 정확값으로 판정 ② 4대보험 60시간 미만은 계산은 그대로 두고 안내만 추가 ③ `store`에 `getData/getSettings/setSettings/exportRaw/status/createStore`를 보조 함수로 추가 ④ `tax`에 `explain/explainDaily/sumResults/sumByKind/formatWon/roundDiv`, `rates`에 `resolve/validate/percentToRate/rateToPercent/fields/roundingFields`, `payroll`에 `validateShift/previewShift/util`을 추가(B가 세금·날짜를 직접 계산하지 않게 하려는 목적).
