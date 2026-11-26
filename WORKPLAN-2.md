# 알바 가계부 2단계 — 작업 배정서(WORKPLAN-2)

> 작성: 배정 역할 / 근거: WORKPLAN.md(1단계 계약), RESEARCH-2단계.md(혜택 사실, 확인일 2026-11-26), PRD.md 8~11장, 자문(opus) 결정 9개, 현재 코드(store.js, payroll.js, tax.js, calendar.js, app.js, settingsView.js, index.html)
> 이 문서는 구현-A(데이터·엔진·저장소·테스트)와 구현-B(화면)가 **서로 기다리지 않고 동시에** 일하기 위한 약속(계약)입니다. 형식과 규칙은 WORKPLAN.md를 그대로 이어받습니다.
> **계약 = 두 사람이 주고받는 함수의 이름·입력·출력 모양을 미리 못 박아 둔 것.** 이 문서와 코드가 다르면 **코드를 고칩니다.**
> 계약을 바꾸고 싶으면 파일을 임의로 고치지 말고, 최종 보고에 "계약 변경 요청: 무엇을/왜"로 적습니다(배정이 결정).
> **RESEARCH-2단계.md에 없는 법·제도 수치·날짜·URL은 절대 추가 금지**(A·B 모두). 필요하면 "미확인"으로 두고 보고합니다.

---

## 0. 공통 규칙 (A·B 모두)

1. WORKPLAN.md 0장 1~8번을 **그대로** 따른다(일반 `<script>` + `window.Alba` + `module.exports` 분기, 돈은 정수 원, `new Date('YYYY-MM-DD')` 금지, 화면 글자는 `textContent`, `innerHTML`·`localStorage` 직접 접근 금지, 쉬운 말, 외부 라이브러리 금지).
2. 새 모듈의 전역 이름: `Alba.yearly`, `Alba.benefitsData`, `Alba.benefits`. node에서는 `require('./x.js')`, 브라우저에서는 `Alba.x`(WORKPLAN.md 0장 틀 그대로).
3. **1단계 API·테스트는 하나도 깨지면 안 된다.** `node tests/tax.test.js`(31개)와 `node tests/payroll.test.js`(30개)는 전부 통과를 유지한다.
4. **수정 금지 파일**(아무도 고치지 않음): `js/tax.js`, `js/payroll.js`, `js/rates.js`, `tests/tax.test.js`, `tests/payroll.test.js`, `PRD.md`, `PROGRESS.md`, `.claude/launch.json`, `새 폴더/`. 작업 시작 시점 해시(앞 16자리, `sha256sum`)는 아래와 같다. 끝났을 때 같아야 한다.

   | 파일 | sha256 앞 16자리 |
   |---|---|
   | js/tax.js | d3a59939f8054ddf |
   | js/payroll.js | 457c55ed38eecc2f |
   | js/rates.js | 42229d66f217e93d |
   | tests/tax.test.js | e30da13bb8f7fa8a |
   | tests/payroll.test.js | 48c378398ea977d8 |

5. **표현 규칙(법적·신뢰 문제)**: 화면과 데이터의 모든 문구는 "가능성" 표현만 쓴다.
   - 금지어: `대상입니다`, `받을 수 있어요`, `환급됩니다`, `반드시`, `무조건`, `확실`. `확정`은 부정형(`미확정`, `확정 아님`, `확정이 아니라`, `확정은 아니`)에서만 허용.
   - 허용 표현 예: `해당될 수 있어요`, `기준을 확인해 보세요`, `가능성이 있어요`, `해당될 가능성이 낮아요`.
6. **상태 문구와 고정 안내문은 엔진(A)에서만 제공**하고, 화면(B)은 그대로 출력한다(B가 문구를 새로 만들거나 상태를 직접 판정하지 않음). B에는 소득 기준 금액, 나이 기준, 세율 같은 **숫자 기준이 한 줄도 없어야** 한다.

### 0-1. 자문 결정에 더해 배정이 정한 세부(구현자는 그대로 따를 것, 필요하면 최종 보고에서 변경 요청)

| # | 세부 결정 | 이유 |
|---|---|---|
| 1 | `profile.monthlyRent`는 **예/아니오/모름(true/false/null)** 값이다("월세로 사는가"). 금액은 받지 않는다. | 금액이 필요한 계산이 없고 수집 최소화 |
| 2 | `store.SCHEMA_VERSION`은 **1로 고정된 옛 상수로 남기고**(1단계 테스트 `payroll.test.js` 363행이 `=== 1`을 검사함), 새로 `store.CURRENT_SCHEMA = 2`를 추가한다. 화면·새 코드는 `CURRENT_SCHEMA`만 쓴다. | "기존 테스트 불변"과 "버전 2" 동시 충족. 통합 단계에서 메인이 테스트를 고치기로 하면 그때 옛 상수를 없앤다 |
| 3 | `sigungu`는 공백 정리 후 **한글과 공백만** 허용(숫자·영문·기호 거부), 20자 이하(공백 제외), 끝 글자가 `시`/`군`/`구`. `sido`가 null이면 `sigungu`는 null로 저장. 세종(`sejong`)은 시·군·구가 없으므로 `sigungu`는 항상 null(문자열을 주면 거부). | 상세주소(번지·건물명) 입력 방지 |
| 4 | `yearly.summarize` 반환에 `localUnconfirmed`와, `byIncomeType` 각 유형 안에 `unconfirmed`를 **추가**한다(자문 결정 5의 필드는 그대로 유지). | 4대보험 알바처의 소득세 `null`이면 지방소득세도 함께 `null`이라 둘 다 "미반영"으로 표시해야 하고, 유형별 표에서 "미반영"을 그리려면 유형별 표시가 필요 |
| 5 | `scheduleEvents(ym, today, hiddenIds)`처럼 **세 번째 인자**(숨긴 일정 id 배열)를 받는다. 엔진은 store를 모른다. | 엔진은 순수 함수 유지, 호출하는 화면이 `getProfile().hiddenSchedule`을 넘김 |
| 6 | 판정에 쓰는 소득 연도(`factsYear`)는 `evaluateAll`에서 **항상 `today`의 연도(올해 누적)**. 규칙의 `incomeYear`와 다르면 최대 `check`. 근로장려금 규칙만 `incomeYear: 2025`(RESEARCH 수치는 2026년 신청=2025년 소득 기준)라서 올해 기록으로는 `maybe`가 안 나오고 `check`가 된다 = 자문 결정의 "기준 연도 매핑 미확인이라 기본 check". | 결정을 데이터 구조 안에서 자연스럽게 구현 |
| 7 | 3.3% 환급 규칙은 RESEARCH §1 출처가 **비공식**(세무 서비스 도움말)이라 자문 결정 3의 "비공식이면 최대 check" 때문에 **화면에는 `check`까지만** 나온다(조건을 모두 통과해도). 공식 URL이 확인되면 `sourceType`만 바꾸면 된다. 구현자가 URL을 지어 넣지 말 것. | 두 결정이 부딪히는 부분, 안전한 쪽(비공식 우선) 선택 |
| 8 | `incomeUpper` 계산에는 **앱에 기록된 근무(shifts)만** 쓴다(txns의 수입 거래는 제외). 소득유형 `none`(용돈)도 합계에 넣는다(상한이므로 큰 쪽이 안전). | 한쪽 방향 판정(자문 결정 4)과 일관 |
| 9 | 일정(`scheduleEvents`)은 기간 항목도 **마감일 하루에만** 캘린더 점을 찍는다(시작일 표시는 목록·메모에만). 날짜 키는 `sys:<scheduleId>:<연도>`, scheduleId는 `biz33Refund`, `eitc`, `eitcLate`. | 자문 결정 6의 id 형식 유지, 항목당 이벤트 1개 |

---

## A. 최종 파일 목록과 소유권

폴더: `ledger-app/`

| 파일 | 소유 | 상태 | 역할 |
|---|---|---|---|
| `js/store.js` | **A** | 수정 | 스키마 2, `profile` 저장·검증, 마이그레이션 안전장치, `SIDO` 목록 |
| `js/yearly.js` | **A** | 신규 | 연간 세금·소득 집계(`payroll.summarize`를 12번 호출해 합산) |
| `js/benefitsData.js` | **A** | 신규 | 혜택 규칙·일정·프로필 입력 항목·고정 문구(순수 데이터, 코드 로직 없음) |
| `js/benefits.js` | **A** | 신규 | 규칙 판정 엔진(`evaluate`, `evaluateAll`), 일정 파생(`scheduleEvents`, `scheduleList`) |
| `tests/store.v2.test.js` | **A** | 신규 | 마이그레이션·프로필 검증·안전장치 |
| `tests/yearly.test.js` | **A** | 신규 | 연간 집계 |
| `tests/benefits.test.js` | **A** | 신규 | 판정표·금지어·출처·일정·순수성 |
| `index.html` | **B** | 수정 | 탭 6개, 스크립트 순서(B-0) |
| `style.css` | **B** | 수정 | 6탭 폭, 새 카드 스타일 |
| `js/app.js` | **B** | 수정 | 탭 라우팅에 `benefits` 추가, (선택) 홈에 "곧 마감" 배너 |
| `js/calendar.js` | **B** | 수정 | 화면에서만 합친 자동 일정 표시(저장 안 함) |
| `js/settingsView.js` | **B** | 수정 | **내 정보 섹션을 설정 탭 맨 위 카드로 포함**(결정), 내보내기 안내에 "내 정보 포함" 문장 추가 |
| `js/profileView.js` | **B** | 신규 | 내 정보 카드(`Alba.views.profile.card()`) |
| `js/taxView.js` | **B** | 신규 | 세금 내역 블록(`Alba.views.tax.block()`) |
| `js/benefitsView.js` | **B** | 신규 | 혜택 탭(`Alba.views.benefits.render(box)`): 세금 내역 + 혜택 카드 + 신고·신청 일정 |
| `js/_stub2.js` | **B(임시)** | 신규 | A 완성 전 개발용 가짜 모듈. **최종 제출 전 삭제 아님, 통합 때 메인이 삭제**(B-5) |

- A는 화면 파일을 만들지 않고, B는 세금·판정·검증 코드를 직접 짜지 않는다(소득 기준·세율을 B가 따로 비교하거나 계산하면 **계약 위반**).
- `js/payrollView.js`, `js/ledger.js`는 이번에 아무도 수정하지 않는다(소유 없음).
- 기존 파일 동작은 유지한다. 특히 `app.js`의 `Alba.ui` 공개 항목은 지우지 않고 추가만 한다.

### A-1. 탭 구성 (배정 결정)

**하단 탭 6개: 홈 · 캘린더 · 급여 · 가계부 · 혜택 · 설정** (`혜택`은 `data-tab="benefits"`, 가계부와 설정 사이).

- `혜택` 탭 하나 안에 **세금 내역 → 혜택 카드 → 신고·신청 일정** 순서(곧 마감인 일정이 있으면 맨 위에 한 줄 배너).
- **내 정보(프로필)는 설정 탭의 맨 위 카드**(알바처 카드 앞). 혜택 탭에서 입력이 필요하면 [내 정보 입력하기] 버튼 → `Alba.ui.state.focus = 'profile'`을 켜고 `goTab('settings')` → 설정 화면이 그려진 뒤 내 정보 카드로 스크롤하고 값을 지운다.
- **375px 폭 확인**: 6탭이면 한 칸이 약 62px. 가장 긴 라벨이 "캘린더"/"가계부" 3글자(14px 기준 약 42px)라 들어간다. 단 선택 시 굵은 글씨(800)로 넓어지므로 `.tab { padding: 0 2px; white-space: nowrap; }`, `@media (max-width: 400px) { .tab { font-size: 13px; } }`를 적용하고 **320px, 360px, 375px 세 폭 모두** 라벨이 잘리거나 두 줄이 되지 않는지 눈으로 확인(터치 높이는 기존 60px 유지).

### A-2. 로딩 순서 (B-0, 이 순서 고정)

```html
<script src="js/rates.js"></script>
<script src="js/tax.js"></script>
<script src="js/payroll.js"></script>
<script src="js/store.js"></script>
<script src="js/yearly.js"></script>
<script src="js/benefitsData.js"></script>
<script src="js/benefits.js"></script>
<!-- (통합 때 삭제) <script src="js/_stub2.js"></script> : benefits.js 바로 뒤, 뷰 앞 -->
<script src="js/calendar.js"></script>
<script src="js/payrollView.js"></script>
<script src="js/ledger.js"></script>
<script src="js/profileView.js"></script>
<script src="js/taxView.js"></script>
<script src="js/benefitsView.js"></script>
<script src="js/settingsView.js"></script>
<script src="js/app.js"></script>
```

- 의존: `yearly.js`는 `payroll`·`tax` 필요, `benefits.js`는 `benefitsData`·`yearly`·`payroll.util` 필요. node에서는 `require('./yearly.js')` 식으로 가져온다.
- **`benefitsData.js`와 `benefits.js`와 `yearly.js`는 `Alba.store`를 읽지도 쓰지도 않는다**(순수). 데이터는 인자로 받는다.
- A의 파일이 아직 없을 때 `index.html`에서 404 콘솔 메시지가 나는 것은 정상이다(스텁이 대신함).

---

## B. 계약 (인터페이스)

### B-1. `Alba.store` v2 (A: js/store.js)

1단계 B-6의 모든 API는 **그대로 유지**한다. 아래는 추가·변경분만.

#### 저장 데이터 모양 (schemaVersion 2)

```json
{
  "schemaVersion": 2,
  "jobs": [], "shifts": [], "events": [], "txns": [], "goals": [],
  "settings": { "rates": {}, "rounding": {} },
  "profile": {
    "sido": null, "sigungu": null, "ageBand": null, "isStudent": null,
    "singleHousehold": null, "monthlyRent": null, "homelessHead": null,
    "smeEmployee": null, "hasOtherIncome": null,
    "hiddenSchedule": [], "updatedAt": null
  }
}
```

- `profile`은 **컬렉션(COLLECTIONS)이 아닌 최상위 객체**다. `getAll('profile')`·`upsert('profile', …)`·`remove('profile', …)`는 `BAD_COLLECTION`.
- `getData()`는 `profile`을 포함한다(깊은 복사본). `exportJSON()`에도 포함된다.
- 값 규칙(검증 기준):

| 키 | 허용 값 |
|---|---|
| `sido` | `null` 또는 17개 시·도 코드 중 하나(아래 `SIDO`) |
| `sigungu` | `null` 또는 §0-1 #3 규칙을 통과한 문자열(저장 전 앞뒤 공백 제거, 안쪽 연속 공백은 한 칸) |
| `ageBand` | `null` 또는 `'u15'`(15세 미만) / `'15_29'` / `'30_34'` / `'35p'`(35세 이상) |
| `isStudent`, `singleHousehold`, `monthlyRent`, `homelessHead`, `smeEmployee`, `hasOtherIncome` | `true` / `false` / `null`(모름). 이 외(문자열 `"true"`, 숫자 등)는 거부 |
| `hiddenSchedule` | 문자열 배열, 중복 없음, 최대 20개, 각 원소가 `/^sys:[A-Za-z0-9]+:\d{4}$/` |
| `updatedAt` | **store만 쓴다.** `setProfile`이 성공할 때 ISO 문자열로 갱신. 기본 `null`. patch에 넣으면 거부 |

`SIDO`(A가 `store.js`에서 공개, 화면의 선택 목록이 그대로 사용): 코드 순서 고정.

```json
[
 {"code":"seoul","name":"서울특별시","short":"서울"},
 {"code":"busan","name":"부산광역시","short":"부산"},
 {"code":"daegu","name":"대구광역시","short":"대구"},
 {"code":"incheon","name":"인천광역시","short":"인천"},
 {"code":"gwangju","name":"광주광역시","short":"광주"},
 {"code":"daejeon","name":"대전광역시","short":"대전"},
 {"code":"ulsan","name":"울산광역시","short":"울산"},
 {"code":"sejong","name":"세종특별자치시","short":"세종"},
 {"code":"gyeonggi","name":"경기도","short":"경기"},
 {"code":"gangwon","name":"강원특별자치도","short":"강원"},
 {"code":"chungbuk","name":"충청북도","short":"충북"},
 {"code":"chungnam","name":"충청남도","short":"충남"},
 {"code":"jeonbuk","name":"전북특별자치도","short":"전북"},
 {"code":"jeonnam","name":"전라남도","short":"전남"},
 {"code":"gyeongbuk","name":"경상북도","short":"경북"},
 {"code":"gyeongnam","name":"경상남도","short":"경남"},
 {"code":"jeju","name":"제주특별자치도","short":"제주"}
]
```

`AGE_BANDS`: `[{"value":"u15","label":"15세 미만"},{"value":"15_29","label":"15~29세"},{"value":"30_34","label":"30~34세"},{"value":"35p","label":"35세 이상"}]`

#### 새 함수

```js
Alba.store.getProfile()        // → profile 깊은 복사본(위 모양, 항상 모든 키가 있음)
Alba.store.setProfile(patch)   // → { ok:true, value:profile } | { ok:false, error:{code, text, field?} }
Alba.store.clearProfile()      // → { ok:true } | { ok:false, error }   (profile 전체를 기본값으로. hiddenSchedule도 [] 로)
Alba.store.defaultProfile()    // → 기본 profile 새 객체
Alba.store.SIDO                // 위 목록
Alba.store.AGE_BANDS           // 위 목록
Alba.store.CURRENT_SCHEMA      // 2
Alba.store.SCHEMA_VERSION      // 1  (옛 상수, §0-1 #2. 새 코드에서 쓰지 말 것)
Alba.store.createStore(storageLike, opts)  // opts는 선택: { now: () => 'ISO문자열', migrations: {2: fn} }  (테스트용)
```

- `setProfile(patch)`: patch는 `profile`의 **일부 키만** 담은 객체. 현재 값과 **얕게 병합**한 결과 전체를 검증하고, 하나라도 틀리면 **아무것도 저장하지 않는다**(원자적). 모르는 키(`updatedAt` 포함)가 있으면 `INVALID_PROFILE`.
  - `sido`를 현재와 다른 값으로 바꾸는 patch에 `sigungu`가 없으면 `sigungu`는 `null`로 초기화.
  - 오류 `{code:'INVALID_PROFILE', text:'쉬운 한국어 한 문장', field:'sigungu'}` — `field`는 화면이 그 입력칸 아래에 오류를 붙이는 데 쓴다.
  - 읽기 전용이면 `STORE_READONLY`, 저장 실패면 `STORAGE_WRITE_FAILED`(메모리 불변).
  - 성공하면 알림 `{type:'profile', collection:'profile', id:''}`.
- `clearProfile()`도 같은 알림. 지운 뒤 `getProfile()`은 `defaultProfile()`과 같다(`updatedAt: null`).
- 새 오류 코드: `INVALID_PROFILE`, `MIGRATION_FAILED`.

#### 마이그레이션 안전장치 (1→2)

```js
migrations[2] = function (d) { d.profile = defaultProfile(); return d; };   // 필드 추가만. 기존 컬렉션·settings·모르는 필드는 그대로
```

현재 코드는 `migrateData` 안에서 `fn(data)`가 오류를 던져도 잡지 못해 앱 시작이 멈춘다. **load()와 importJSON() 모두 아래 순서를 지킨다.**

1. 버전 확인: 숫자 정수가 아니거나 1 미만 → 읽기 실패, `CURRENT_SCHEMA`보다 크면 `IMPORT_TOO_NEW`(읽기 전용, 원본 유지).
2. `schemaVersion < CURRENT_SCHEMA`이면 **먼저 원본 문자열을 `albaLedger_backup_v{원래버전}`(예: `albaLedger_backup_v1`)에 쓴다. 쓰기가 실패하면 읽기 전용**(원본 유지, 화면에 이유 한 문장).
3. 마이그레이션 함수는 **깊은 복사본을 받아** 처리한다. 각 단계를 `try/catch`로 감싼다. 던지거나, 객체가 아닌 값을 돌려주거나, 필수 배열 5개가 배열이 아니게 되면 `MIGRATION_FAILED` → **읽기 전용 + 원본 유지**(load), `{ok:false, error:{code:'MIGRATION_FAILED'}}`(importJSON, 현재 데이터 그대로).
4. 성공했을 때만 `normalize`(+profile 정리) 후 메모리에 반영. **저장소의 원본은 첫 쓰기 때 비로소 버전 2로 바뀐다**(지금 방식 유지, 읽기만 한 사용자의 원본은 건드리지 않음).
5. `importJSON`은 기존 순서(JSON 파싱 → 모양 검사 → 마이그레이션 → `albaLedger_backup_beforeImport` 백업 → 교체)를 유지하되 3번의 안전장치를 적용한다. 파일에 `profile`이 있으면 **필드별로 검사해서 틀린 필드만 `null`**(`hiddenSchedule`이 틀리면 `[]`, `profile` 자체가 객체가 아니면 기본값), 모르는 키는 버린다. `sigungu`는 `sido`가 null이거나 세종이면 null. **파일 전체를 거부하지 않는다.**
6. `counts`는 기존 5개 컬렉션만(`profile` 없음).

**1단계 테스트 호환 점검(A가 직접 확인):** `payroll.test.js`의 store 테스트 중 아래가 그대로 통과해야 한다 — 가져오기 결과 `counts` 모양, `albaLedger_backup_beforeImport`, `extraField` 보존, 더 높은 버전(99) 거부, `{"schemaVersion":1,"jobs":[]}`는 `IMPORT_BAD_SHAPE`(모양 검사가 마이그레이션보다 먼저), 내보내기→가져오기 왕복 `getData()` 동일, `store.SCHEMA_VERSION === 1`.

---

### B-2. `Alba.yearly` (A: js/yearly.js) — 연간 집계

`tax.js`·`payroll.js`는 수정하지 않고, `payroll.summarize(data, 'YYYY-MM')`를 1~12월 12번 호출해 합산한다.

```js
Alba.yearly.summarize(data, year)
// data = Alba.store.getData() 결과(또는 jobs, shifts, settings가 있는 같은 모양 객체), year = 정수 (예: 2026)
// year가 정수가 아니거나 1900~2200 밖이면 RangeError
```

반환:

```json
{
  "year": 2026,
  "taxNational": 4350,
  "taxLocal": 435,
  "nationalUnconfirmed": true,
  "localUnconfirmed": true,
  "excludedShiftCount": 0,
  "byIncomeType": {
    "biz33":   { "gross": 100000, "national": 3000, "local": 300, "unconfirmed": false },
    "daily":   { "gross": 200000, "national": 1350, "local": 135, "unconfirmed": false },
    "insured": { "gross": 100000, "national": 0,    "local": 0,   "unconfirmed": true  },
    "none":    { "gross": 0,      "national": 0,    "local": 0,   "unconfirmed": false }
  },
  "incomeUpper": 400000,
  "monthsWithData": ["2026-03", "2026-04"]
}
```

규칙:
- **국세·지방세만** 합산한다. `kind:'insurance'`(4대보험 등)는 제외. 월별 결과는 `tax.sumByKind`로 읽는다.
- `taxNational` = 유형별 `national` 합, `taxLocal` = 유형별 `local` 합.
- **미반영 판정**: 월별 `byJob[].result.items`에서 `key === 'incomeTax' && amount === null`이면 그 알바처 유형의 `unconfirmed`와 `nationalUnconfirmed`를 true로, `key === 'localTax' && amount === null`이면 `unconfirmed`와 `localUnconfirmed`를 true로. 장기요양(`longTermCare`)이 `null`인 것만으로는 켜지지 않는다. 미반영은 **0원이 아니라 '미반영'**으로 표시해야 하므로(화면), 숫자는 null 항목을 0으로 더한 값이다.
- `excludedShiftCount` = 12개월 `errors[].shiftId`의 **서로 다른 근무 수**(한 근무에 오류가 2개여도 1건).
- `incomeUpper` = 기록된 귀속연도 **세전 합계(모든 소득유형 `gross` 합)**. 근무 기록이 하나도 없으면 `0`.
- `monthsWithData` = 그 달에 `byJob`이 1개 이상 있는 `'YYYY-MM'`(오름차순).
- 귀속은 payroll과 같이 **근무 시작일 기준**. 화면은 "일한 날 기준 예상치"로 표기한다. 이 세금은 확정이 아니라 **미리 떼인 세금(예상)**이다.
- 결과 객체는 입력 `data`를 수정하지 않는다.

---

### B-3. `Alba.benefitsData` (A: js/benefitsData.js) — 순수 데이터

로직 없이 데이터와 문구 상수만 둔다(파일 맨 위 주석: 근거는 RESEARCH-2단계.md, 확인일 2026-11-26, "법·제도는 매년 바뀜, 국세청·위택스·지자체에서 재확인", 갱신 방법).

```js
Alba.benefitsData = {
  RULES: [ /* 아래 규칙 4개 */ ],
  SCHEDULE: [ /* 아래 일정 3개 */ ],
  PROFILE_FIELDS: [ /* 내 정보 입력 항목 */ ],
  STATUS_LABEL, STATUS_ORDER, FOOTER, INCOME_LIMIT_NOTE, LOCAL_SUPPORT_NOTE,
  NEXT_YEAR_NOTE, AMOUNT_NOTE, SOURCE_LABEL, TAX_DISCLAIMER
};
```

#### 규칙 한 개의 모양

```json
{
  "id": "rentCredit",
  "title": "월세 세액공제",
  "plain": "무주택 세대의 세대주가 낸 월세의 일부를 내 세금에서 빼 주는 제도예요.",
  "sourceUrls": ["https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=40613&cntntsId=239025"],
  "sourceType": "official",
  "baseYear": 2026,
  "incomeYear": 2026,
  "checkedAt": "2026-11-26",
  "reviewBy": "2027-03-31",
  "conditions": [
    { "fact": "monthlyRent", "op": "eq", "value": true, "onFail": "unlikely",
      "reasonPass": "월세로 산다고 입력했어요.",
      "reasonFail": "월세로 살지 않는다고 입력했어요.",
      "missingText": "월세로 사는지 알려 주세요." }
  ],
  "toVerify": ["..."],
  "applyInfo": "...",
  "maxAmountText": "..."
}
```

필드 규칙:
- `conditions[]`는 **AND만**. 각 조건: `{fact, op, value, onFail:'unlikely'|'check', reasonPass, reasonFail, missingText, then?:[조건…]}`. `then`은 **그 조건이 통과했을 때만** 이어서 검사하는 하위 조건(AND).
- `op` 6개만: `eq`(`===`), `lt`, `lte`, `gte`(숫자 비교), `in`(`value`가 배열이고 포함 여부), `hasIncomeType`(사실값이 문자열 배열일 때 `value`가 들어 있는지).
- `title`에는 **금액·퍼센트 숫자를 넣지 않는다**(카드 제목에 최대 금액 금지). `maxAmountText`는 상세 화면에서만 쓴다.
- `toVerify[]` = 앱이 모으지 않는 조건(재산, 취업일, 감면 제외 업종, 부양가족 등). **판정(status)에는 영향 없음.**
- `sourceUrls`는 반드시 RESEARCH-2단계.md에 적힌 URL만. **빈 배열이면 화면에 노출하지 않는다**(PRD 9-2).
- 모든 날짜는 `'YYYY-MM-DD'`.

#### 사실값(facts) 이름 — 조건의 `fact`는 아래만 쓴다

| fact | 타입 | 출처 |
|---|---|---|
| `ageBand`, `isStudent`, `singleHousehold`, `monthlyRent`, `homelessHead`, `smeEmployee`, `hasOtherIncome` | profile 값 그대로(null=모름) | `profile` |
| `incomeYear` | 정수 | 판정에 쓴 소득 연도(올해) |
| `incomeUpper` | 정수 또는 null | `yearly.incomeUpper` (기록 없으면 null) |
| `incomeTypes` | 문자열 배열 또는 null | 그해 `gross > 0`인 유형들(`biz33`,`daily`,`insured`,`none` 순서) |
| `biz33National` | 정수 또는 null | `yearly.byIncomeType.biz33.national` |
| `hasWageIncome` | true/false/null | `daily` 또는 `insured`의 `gross > 0` |
| `hasInsuredIncome` | true/false/null | `insured`의 `gross > 0` |
| `dailyOnly` | true/false/null | `incomeTypes`가 비어 있지 않고 전부 `daily` |

그해 근무 기록이 없으면(`monthsWithData`가 빔) 소득 관련 사실값(`incomeUpper`~`dailyOnly`)은 **전부 null**(=판단 불가, `missing`으로 처리).

#### 규칙 4개 — 조건표 (A는 문구를 쉬운 말로 다듬어도 되지만 fact/op/value/onFail과 id는 고정)

소득 기준 비교의 공통 형태(자문 결정 4): `incomeUpper lt <기준>` 조건에 `onFail:'check'`, `reasonFail`에 **"경비를 빼면 기준 아래일 수도 있어요"** 문구를 포함, 그리고 이 조건의 `then`으로 `hasOtherIncome eq false`(`onFail:'check'`, 틀리면 "다른 소득이 있어 합산하면 기준을 넘을 수 있어요", 모름이면 `missingText`에 "앱 사용 전·앱 밖에서 번 소득이 있는지 알려 주세요")를 건다. 기준 이상이라고 `unlikely`로 가지 않는다.

**① `biz33Refund` — 3.3% 환급 신고 (종합소득세 5월 신고)**
- `sourceType:'unofficial'`, `sourceUrls`: help.3o3.co.kr 2개(RESEARCH §1), `baseYear:2026`, `incomeYear:2026`, `reviewBy:'2027-03-31'`
- 조건: (1) `biz33National gte 1` onFail `unlikely` / (2) `hasWageIncome eq false` onFail `check`("근로소득도 있어서 합산해 신고하는지 확인이 필요해요")
- `plain`: 3.3%로 미리 뗀 세금은 다음 해 5월 신고로 정산하고, 미리 낸 세금이 더 많으면 돌려받을 가능성이 있어요(신고하지 않으면 자동으로 돌려주지 않아요).
- `toVerify`: 최종 금액은 기본공제·경비율 등에 따라 달라 **앱은 금액을 계산하지 않아요** / 홈택스 모의 계산으로 확인 / 이 카드의 출처는 공식 기관이 아니라 국세청 원문 확인이 필요해요
- `maxAmountText`: `null`(금액 계산 안 함)
- 결과: 모두 통과해도 비공식 출처 때문에 `check`(§0-1 #7)

**② `eitc` — 근로장려금 (단독가구)**
- `sourceType:'official'`, `sourceUrls`: nts.go.kr(cntntsId=7783), korea.kr(newsId=148963769), gov.kr(105100000001) — RESEARCH §2 그대로, `baseYear:2026`, **`incomeYear:2025`**, `reviewBy:'2027-03-31'`
- 조건: (1) `singleHousehold eq true` onFail `check`("이 앱은 단독가구 기준만 살펴봐요. 다른 가구 형태는 홈택스에서 확인해 주세요") / (2) `incomeUpper lt 22000000` onFail `check` + `then:[hasOtherIncome eq false]`
- `toVerify`: 단독가구 정의(배우자·18세 미만 부양자녀·70세 이상 직계존속이 모두 없는 가구), 재산 합계 2억 4천만원 미만(기준일 2025년 6월 1일, 1억 7천만원 이상~2억 4천만원 미만은 산정액의 50% 지급), 소득은 전년도 연간 총소득 기준 — "지금 신청하는 건 2025년 소득 기준이고 앱의 올해 기록은 내년 신청용이에요", 신청 구분(정기 5월, 기한 후 6월 2일~12월 1일은 산정액의 95%만 지급, 9월 반기 신청은 근로소득만 있는 가구 대상), 매년 기준이 바뀔 수 있어요(국세청 공지 확인)
- `maxAmountText`: "단독가구 최대 165만원, 최소 3만원" (+ 화면이 `AMOUNT_NOTE`를 함께 보여 줌)
- `applyInfo`: 정기 신청 5월(2026년은 6월 1일까지로 안내, 일부 자료는 5월 31일 — 국세청 공지 확인), 기한 후 신청 6월 2일~12월 1일
- 결과: 올해(2026) 기록과 `incomeYear`가 달라 모두 통과해도 최대 `check`
- **미확정 개정안(2027년 귀속분부터 2,600만원·180만원)은 어디에도 쓰지 않는다.**

**③ `rentCredit` — 월세 세액공제**
- `sourceType:'official'`, `sourceUrls`: nts.go.kr(mi=40613&cntntsId=239025), `baseYear:2026`, `incomeYear:2026`, `reviewBy:'2027-03-31'`
- 조건: (1) `monthlyRent eq true` onFail `unlikely` / (2) `homelessHead eq true` onFail `check`("세대원이어도 세대주가 주택자금 공제를 받지 않으면 가능한 경우가 있어요") / (3) `incomeUpper lt 70000000` onFail `check` + `then:[hasOtherIncome eq false]`(기준 7,000만원은 총급여 8,000만원 이하·종합소득금액 7,000만원 이하 중 작은 쪽, 이유를 데이터 주석에 적음) / (4) `hasWageIncome eq true` onFail `check`("3.3%(사업소득)나 일용직만 기록돼 있어요. 이 경우 적용 여부는 확인이 필요해요")
- `plain`에 공제율 17%(총급여 5,500만원 이하)/15%(5,500만원 초과~8,000만원 이하)와 낸 세금 범위 안에서 빼 준다는 설명은 **상세(`maxAmountText`/`toVerify`)에만** 쓴다. 한도: 공제 대상 월세액 연 1,000만원까지 → 최대 공제액 170만원(17%) 또는 150만원(15%).
- `toVerify`: 세대 구성·주택 보유 여부, 월세 지급 증빙, 일용직·3.3% 소득만 있을 때 어떻게 적용되는지는 홈택스에서 확인, 정확한 적용은 홈택스 확인
- **미확정 개정안(한도 1,200만원)은 쓰지 않는다. 청년월세 특별지원(국토교통부)은 미확인이라 카드로 만들지 않는다.**

**④ `smeYouth` — 중소기업 취업 청년 소득세 감면**
- `sourceType:'official'`, `sourceUrls`: call.nts.go.kr(ctgId=CTG11902&mi=1318), `baseYear:2026`, `incomeYear:2026`, **`reviewBy:'2026-12-31'`**(= 2027-01-01부터 `stale`)
- 조건: (1) `smeEmployee eq true` onFail `unlikely` / (2) `ageBand in ['15_29','30_34','35p']` onFail `unlikely`(15세 미만) / (3) `ageBand in ['15_29','30_34']` onFail `check`("35세 이상은 병역 이행 기간만큼 나이 상한이 늘 수 있어요. 확인이 필요해요") / (4) `dailyOnly eq false` onFail `unlikely`("일용근로자는 감면에서 빠져요") / (5) `hasInsuredIncome eq true` onFail `check`("앱에는 4대보험 적용 근로소득 기록이 없어요")
- `toVerify`(항상 표시): **취업 시기 확인** — "법 조문(조세특례제한법 제30조)상 취업 기한이 2026년 12월 31일로 나와 있고, 그 이후 연장 여부는 확인되지 않았어요" / 감면 제외 업종이 있어요 / 병역 이행 기간만큼 나이 상한이 늘 수 있어요 / 신청은 회사(원천징수의무자)를 통해 감면신청서를 내요
- `maxAmountText`: "소득세의 90%, 취업일부터 5년, 과세기간별 200만원 한도"

#### 일정 `SCHEDULE` (날짜는 RESEARCH에 있는 것만, 3개)

```json
[
  { "id":"biz33Refund","ruleId":"biz33Refund","year":2026,"incomeYear":2025,
    "title":"종합소득세 신고","deadlineTitle":"종합소득세 신고 마감",
    "start":"2026-05-01","end":"2026-06-01",
    "endText":"6월 1일까지(안내 자료 기준, 국세청 공지 확인)",
    "note":"3.3% 소득이 있었다면 5월에 신고하는 날이에요.",
    "sourceType":"unofficial","sourceUrls":["https://help.3o3.co.kr/hc/ko/articles/10874882929561"] },
  { "id":"eitc","ruleId":"eitc","year":2026,"incomeYear":2025,
    "title":"근로장려금 정기 신청","deadlineTitle":"근로장려금 정기 신청 마감",
    "start":"2026-05-01","end":"2026-06-01",
    "endText":"6월 1일까지(일부 자료 5월 31일, 국세청 공지 확인)",
    "note":"...","sourceType":"official","sourceUrls":["https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7783&mi=2450"] },
  { "id":"eitcLate","ruleId":"eitc","year":2026,"incomeYear":2025,
    "title":"근로장려금 기한 후 신청","deadlineTitle":"근로장려금 기한 후 신청 마감",
    "start":"2026-06-02","end":"2026-12-01",
    "endText":"12월 1일까지(산정액의 95%만 지급)",
    "note":"정기 신청 기간을 놓쳤을 때 신청하는 기간이에요. 지급액이 줄어요.",
    "sourceType":"official","sourceUrls":["https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7783&mi=2450"] }
]
```

- **2027년 이후 날짜는 만들지 않는다**(추정 금지). 대신 `NEXT_YEAR_NOTE = '내년 일정은 공지가 나온 뒤 갱신돼요.'`를 목록 아래에 항상 보여 준다.
- 9월 반기 신청은 날짜가 RESEARCH에 없으므로 일정에 넣지 않고 `eitc.toVerify`에 글로만 적는다.
- 일정 id: `sys:<scheduleId>:<year>` (예: `sys:eitcLate:2026`).

#### 상수

| 상수 | 값 |
|---|---|
| `STATUS_LABEL` | `{maybe:'해당될 수 있어요', check:'기준을 확인해 보세요', unknown:'정보를 더 입력하면 알 수 있어요', unlikely:'해당될 가능성이 낮아요'}` |
| `STATUS_ORDER` | `['maybe','check','unknown','unlikely']` (카드 정렬 순서) |
| `FOOTER` | `'참고용이에요. 최종 확인은 국세청·지자체에서 해 주세요.'` |
| `INCOME_LIMIT_NOTE` | `'앱에 기록한 근무만 합산해요. 앱을 쓰기 전이나 앱 밖에서 번 소득은 들어 있지 않아요.'` |
| `LOCAL_SUPPORT_NOTE` | `'사는 곳 시·군·구청의 청년 지원 안내를 확인해 보세요.'` (카드 아님, 금액·추천 없음) |
| `NEXT_YEAR_NOTE` | 위 일정 항목 참고 |
| `AMOUNT_NOTE` | `'실제 금액은 심사 결과에 따라 달라요.'` |
| `SOURCE_LABEL` | `{official:'공식 자료', unofficial:'비공식 자료(참고용)'}` |
| `TAX_DISCLAIMER` | `'미리 떼인 세금(예상)이에요. 확정된 세금이 아니고, 일한 날 기준 예상치예요.'` |

#### 내 정보 입력 항목 `PROFILE_FIELDS` (화면이 그대로 돌려 쓰는 목록, B는 문구를 새로 만들지 않음)

각 항목 `{key, label, type, reason, help?, visible}`. `type`: `'sido'`(선택 목록은 `Alba.store.SIDO`), `'sigungu'`(글자 입력), `'choice'`(`options` 포함, `Alba.store.AGE_BANDS` 값), `'yesno'`(예/아니오/선택 안 함). **모든 항목은 선택 입력**이며 `'선택 안 함'`이 있다. 항목마다 `reason`은 한 줄.

| key | label(예) | reason(예) | visible |
|---|---|---|---|
| `sido` | 사는 곳(시·도) | 사는 곳은 지방세가 어디로 가는지 설명하는 데만 써요. | true |
| `sigungu` | 시·군·구 (예: 강남구, 수원시) | 사는 곳은 지방세가 어디로 가는지 설명하는 데만 써요. 상세 주소는 입력하지 마세요. | true |
| `ageBand` | 나이대 | 나이 기준이 있는 혜택을 살펴보는 데 써요. | true |
| `singleHousehold` | 혼자 사는 단독가구인가요? | 근로장려금 단독가구 기준을 살펴보는 데 써요. (help: 배우자, 18세 미만 부양자녀, 70세 이상 직계존속이 모두 없는 가구) | true |
| `monthlyRent` | 월세로 사나요? | 월세 세액공제를 살펴보는 데 써요. | true |
| `homelessHead` | 무주택 세대의 세대주인가요? | 월세 세액공제 기준을 살펴보는 데 써요. | true |
| `smeEmployee` | 중소기업에 다니나요? | 중소기업 취업 청년 소득세 감면을 살펴보는 데 써요. | true |
| `hasOtherIncome` | 앱에 기록하지 않은 다른 소득이 있나요? | 앱 기록만으로는 한 해 소득을 다 알 수 없어서 소득 기준을 볼 때 써요. (앱 사용 전·앱 밖 소득 포함) | true |
| `isStudent` | 학생인가요? | (지금은 어떤 판단에도 쓰지 않아요) | **false** — 스키마에는 있되 입력칸을 숨김(열린 질문 3) |

---

### B-4. `Alba.benefits` (A: js/benefits.js) — 판정 엔진

화면·저장소를 모르는 순수 함수. 데이터는 `Alba.benefitsData`에서만 읽는다.

```js
Alba.benefits.STATUS_LABEL / STATUS_ORDER / FOOTER / INCOME_LIMIT_NOTE / LOCAL_SUPPORT_NOTE / NEXT_YEAR_NOTE / AMOUNT_NOTE / SOURCE_LABEL / TAX_DISCLAIMER   // benefitsData 값을 그대로 다시 내보냄
Alba.benefits.PROFILE_FIELDS                                                   // 〃
Alba.benefits.buildFacts(data, profile, year)  // → facts 객체(B-3 사실값 표). profile이 null이면 기본값(모두 null)로 취급
Alba.benefits.evaluate(rule, facts, today)     // → 결과 1개(아래)
Alba.benefits.evaluateAll(data, profile, today)// → { year, today, cards[], footer, incomeLimitNote, localSupportNote, facts }
Alba.benefits.scheduleEvents(ym, today, hiddenIds)   // → 그 달 캘린더에 얹을 파생 이벤트 배열
Alba.benefits.scheduleList(today, hiddenIds)         // → 목록용 전체 일정 배열
Alba.benefits.localTaxText(profile)            // → 지방세 설명 문구 한 줄
Alba.benefits.daysBetween(fromDateStr, toDateStr) // → 정수 일수(to - from). 'YYYY-MM-DD' 두 개. 잘못된 날짜면 NaN
Alba.benefits.validateRules(rules)             // → { ok, errors:[{id,text}] }  (데이터 점검용, 테스트가 사용)
```

`today`는 항상 `'YYYY-MM-DD'` 문자열(없으면 `Alba.payroll.util.todayStr()`).

#### `evaluate(rule, facts, today)` 결과

```json
{
  "id": "rentCredit",
  "status": "check",
  "reasons": [
    { "ok": true,  "text": "월세로 산다고 입력했어요." },
    { "ok": false, "text": "앱 기록 합계가 기준 이상이에요. 경비를 빼면 기준 아래일 수도 있어요." }
  ],
  "missing": [ { "fact": "homelessHead", "text": "무주택 세대의 세대주인지 알려 주세요." } ],
  "toVerify": ["세대 구성·주택 보유 여부를 확인해 주세요."],
  "stale": false,
  "sourceType": "official",
  "caps": []
}
```

판정 순서(정확히 이대로):
1. `conditions`를 **순서대로** 검사. 사실값이 `null`/`undefined`이면 `missing`에 `{fact, text:missingText}` 추가(같은 `text`는 한 번만). 아니면 `op`로 비교해서 통과하면 `reasons`에 `{ok:true, text:reasonPass}`, 실패하면 `{ok:false, text:reasonFail}` + 그 조건의 `onFail`을 기록. 통과한 조건에 `then`이 있으면 하위 조건도 같은 방식으로 이어서 검사.
2. 상태(우선순위 **unlikely > unknown > check > maybe**): 실패한 조건 중 `onFail:'unlikely'`가 하나라도 있으면 `unlikely` / 아니면 `missing`이 하나라도 있으면 `unknown`(필수값 null) / 아니면 실패한 `onFail:'check'`가 있으면 `check` / 모두 통과하면 `maybe`.
3. **상한(cap)**: 위 결과가 `maybe`일 때만 적용. 아래 중 하나라도 해당되면 `check`로 낮추고 `caps`에 그 이름(`'unofficial'`, `'stale'`, `'year'`)을 넣고 `reasons`에 `{ok:false, text:...}`를 덧붙인다. `unlikely`·`unknown`·`check`는 낮추지 않는다.
   - `rule.sourceType === 'unofficial'` → `'unofficial'`("공식 기관 자료가 아니어서 공식 자료로 확인이 필요해요")
   - `stale`(아래) → `'stale'`("자료 확인 기한이 지나 최신 기준과 다를 수 있어요")
   - `facts.incomeYear !== rule.incomeYear` → `'year'`("이 기준은 ○○년 소득 기준이라 앱의 ○○년 기록과 연도가 달라요")
4. `toVerify` = `rule.toVerify` 복사본(항상 전부).
5. `stale` = `today > rule.reviewBy`(문자열 비교, **reviewBy 당일까지는 유효**, 다음 날부터 오래됨). 이건 상태와 별개로 항상 계산.

`evaluateAll(data, profile, today)`:
- `year = Number(today.slice(0,4))`, `summary = Alba.yearly.summarize(data, year)`, `facts = buildFacts(data, profile, year)`.
- `sourceUrls`가 비어 있는 규칙은 **건너뜀**(노출 금지).
- `cards[]` 순서: `STATUS_ORDER` 순, 같은 상태 안에서는 `RULES` 순서.
- 카드 한 장 = `evaluate` 결과 + 규칙 메타를 **평평하게** 합친 객체:

```json
{
  "id": "eitc", "title": "근로장려금(단독가구)", "plain": "...",
  "status": "check", "statusLabel": "기준을 확인해 보세요",
  "reasons": [ {"ok":true,"text":"..."} ], "missing": [], "toVerify": ["..."],
  "stale": false, "caps": ["year"],
  "sourceType": "official", "sourceLabel": "공식 자료",
  "sourceUrls": ["https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7783&mi=2450"],
  "baseYear": 2026, "incomeYear": 2025, "checkedAt": "2026-11-26", "reviewBy": "2027-03-31",
  "applyInfo": "...", "maxAmountText": "단독가구 최대 165만원, 최소 3만원", "amountNote": "실제 금액은 심사 결과에 따라 달라요."
}
```

- `facts`는 디버그·테스트용. B는 읽지 않는다.

#### `scheduleEvents(ym, today, hiddenIds)` / `scheduleList(today, hiddenIds)`

- 둘 다 **파생 데이터**다. 어디에도 저장하지 않고(엔진은 store를 모름) 호출할 때마다 새로 만든다.
- `scheduleEvents('2026-12', '2026-11-26', [])` → `end`가 그 달인 일정 중 `hiddenIds`에 없는 것:

```json
[
  {
    "id": "sys:eitcLate:2026", "readonly": true, "derived": true,
    "title": "근로장려금 기한 후 신청 마감",
    "date": "2026-12-01", "start": "", "end": "", "memo": "정기 신청 기간을 놓쳤을 때 신청하는 기간이에요. 지급액이 줄어요.",
    "scheduleId": "eitcLate", "ruleId": "eitc",
    "periodText": "6월 2일~12월 1일", "endText": "12월 1일까지(산정액의 95%만 지급)",
    "daysLeft": 5, "state": "open", "daysText": "마감까지 5일 남았어요",
    "sourceType": "official", "sourceUrls": ["https://..."]
  }
]
```
  (calendar의 일반 이벤트 필드 `id,title,date,start,end,memo`와 호환되고 `readonly:true`가 붙는다.)
- `scheduleList(today, hiddenIds)` → 전체 일정(각 항목 위와 같은 필드 + `hidden:boolean`, `year`). 정렬: 진행 중·예정(마감일 빠른 순) → 지난 일정(최근 순). 숨긴 항목도 `hidden:true`로 포함(화면이 흐리게 + [다시 보이기]).
- `state`: `today < start` → `'upcoming'`, `start ≤ today ≤ end` → `'open'`, `today > end` → `'closed'`.
- `daysLeft = daysBetween(today, end)`. `daysText`: `0` → "오늘이 마감일이에요", 양수 → "마감까지 N일 남았어요", 음수 → "마감이 지났어요".
- **`today = '2026-11-26'` 이면 `eitcLate`의 `daysLeft`는 5, `state`는 `'open'`.**

#### `localTaxText(profile)`

- `profile.sigungu`가 있으면 `원칙적으로 ${sigungu}${조사}가 가요(회사 소재지로 처리되는 경우도 있어요)` — 조사는 끝 글자가 `군`이면 `으로`, 아니면 `로`(예: `강남구` → "원칙적으로 강남구로 가요(회사 소재지로 처리되는 경우도 있어요)", `고성군` → "…고성군으로 가요(…)").
- `sigungu`가 없고 `sido`가 있으면 시·도 이름(`SIDO[].name`)으로 같은 문장(`세종특별자치시로`, `경기도로`).
- 둘 다 없으면 `'사는 곳을 입력하면 지방세가 어디로 가는지 알려 드려요. 원칙적으로 사는 곳 지자체로 가요(회사 소재지로 처리되는 경우도 있어요).'`
- 시·군·구는 **이 문구에만** 쓴다(지원금 추천 등 다른 판단에 쓰지 않음).

#### 추천하지 않는 것 (RESEARCH §6)
청년월세 특별지원, 청년도약계좌 등 금융·주거 지원 상품, 지자체별 청년 지원금은 **카드를 만들지 않는다.** 지자체는 `LOCAL_SUPPORT_NOTE` 한 줄만.

---

### B-5. B의 스텁 계획 — `js/_stub2.js`

B는 A가 끝나기 전에도 개발하도록 `js/_stub2.js`를 만든다. **이미 있는 진짜 모듈은 절대 덮어쓰지 않는다**(각각 가드).

```js
(function (root) {
  var Alba = root.Alba = root.Alba || {};
  // 1) yearly   : if (!Alba.yearly)       → summarize 가 아래 '고정 예시'를 돌려줌(year 만 인자로 바꿔 채움)
  // 2) benefits : if (!Alba.benefits)     → 상수, evaluateAll(고정 카드 4장), scheduleEvents/scheduleList(고정 일정), localTaxText, daysBetween 간단 구현
  //               if (!Alba.benefitsData) → PROFILE_FIELDS 만이라도 채움
  // 3) store    : if (Alba.store && !Alba.store.getProfile) → 메모리 프로필(getProfile/setProfile/clearProfile/defaultProfile/SIDO/AGE_BANDS)
  //               setProfile 은 계약의 값 규칙을 최소한만 검사(허용 키, sido 목록, sigungu 끝 글자)하고,
  //               성공하면 stub 이 가진 구독자 목록에 {type:'profile'} 알림(= Alba.store.subscribe 를 감싸서 stub 구독자도 받게 함)
})(typeof window !== 'undefined' ? window : globalThis);
```

스텁이 돌려줄 **`yearly.summarize(data, 2026)` 고정 예시**: B-2의 JSON 그대로(편의점 3.3% 100,000원, 행사 일용직 200,000원, 카페 4대보험 100,000원).

스텁이 돌려줄 **카드 4장**(상태 4종 + 오래됨/비공식/연도 상한 사례를 한 번씩은 보이게):

| id | status | 보여줄 것 |
|---|---|---|
| `biz33Refund` | `check` | `caps:['unofficial']`, `sourceType:'unofficial'`(비공식 표시) |
| `eitc` | `check` | `caps:['year']`, 최대금액 상세 |
| `rentCredit` | `unknown` | `missing` 2개(무주택 세대주, 다른 소득) → [내 정보 입력하기] |
| `smeYouth` | `unlikely` 또는 `maybe` 한 장 + `stale:true` 한 장 | 오래됨 표시 확인용(둘 중 B가 편한 쪽, 최소 한 카드는 `stale:true`) |

스텁 일정: `sys:eitcLate:2026`(daysLeft 5, 2026-12), `sys:eitc:2026`(closed), `sys:biz33Refund:2026`(closed).

**통합 때 메인이 할 일(B 보고에 적기):** `_stub2.js` 삭제 + `index.html`의 해당 `<script>` 제거 + `grep -rn "stub" index.html js`로 흔적 확인. `_stub2.js`는 진짜 모듈이 모두 있으면 아무것도 하지 않는다.

---

## C. 화면 요구사항 (PRD 8장) — 구현-B

### C-0. 공통
- **탭 6개**(A-1). 아이콘 없이 글자 라벨 필수, 선택 탭은 색+굵기. 375px에서 **가로 스크롤 없음**, 터치 영역 44px 이상.
- **모든 문구는 엔진이 준 문자열을 `textContent`로 그대로 출력**. 새 판정 문구·소득 기준·세율을 B가 만들지 않는다.
- 상태는 **색만으로 구분 금지**: 라벨 글자(`statusLabel`) + 모양 기호(예: `●` 해당될 수 있어요 / `▲` 확인 / `?` 정보 필요 / `–` 가능성 낮음)를 같이 쓴다.
- 외부 링크는 `https://`로 시작하는 `sourceUrls`만 `<a>`로 만들고 `target="_blank"` + `rel="noopener noreferrer"`. 링크 글자는 "출처 보기(국세청)" 식 쉬운 말 + 공식/비공식 표시.
- 하단 고정 문구(혜택 탭 맨 아래, 카드가 몇 장이든 항상): `benefits.FOOTER`.

### C-1. 내 정보 (설정 탭 맨 위 카드, `profileView.js`)
- `PROFILE_FIELDS`를 돌며 입력칸 생성(`visible:false`는 건너뜀). 항목마다 **이유 한 줄**(`reason`)을 입력칸 바로 아래에 상시 표시.
- 모든 항목이 선택 입력: 시·도 선택은 `<select>`에 `'선택 안 함'` + `Alba.store.SIDO` 17개, 예/아니오는 `예 · 아니오 · 선택 안 함` 3개 라디오(또는 select), 나이대는 `Alba.store.AGE_BANDS` + `선택 안 함`.
- 시·군·구는 글자 입력(`maxlength` 넉넉히). **세종 선택 시 시·군·구 입력칸은 숨기고** 값을 `null`로. 입력 옆에 "상세 주소(동·번지·건물)는 입력하지 마세요".
- [저장] → `Alba.store.setProfile(patch)`. 실패하면 `error.field`가 있는 칸 아래에 `error.text`를 그대로 표시하고 포커스 이동, 성공하면 "저장했어요." toast.
- **[내 정보 지우기]** 버튼 → 확인창("거주지·나이대 같은 입력값과 숨긴 일정 설정이 모두 지워져요. 되돌릴 수 없어요.") → `Alba.store.clearProfile()`.
- 카드 상단 고정 안내 3줄: "모두 선택 입력이에요. 모르면 '선택 안 함'으로 두세요." / "주민등록번호·계좌번호·상세 주소는 입력하지 마세요." / "이 정보는 이 기기·이 브라우저에만 저장돼요. **데이터 내보내기 파일에도 내 정보가 포함돼요.**"
- 설정 탭의 [내보내기/가져오기] 카드(`settingsView.js` `backupCard`)에도 같은 "내보내기 파일에 내 정보(거주지 등)가 포함돼요" 문장을 추가.
- 값은 `Alba.store.getProfile()`로만 읽는다(`getData().profile` 직접 접근 금지, 스텁 호환).

### C-2. 세금 내역 (`taxView.js`, 혜택 탭 안)
- 제목 "올해(2026년) 세금 내역 — 일한 날 기준 예상치예요". 연도는 `Number(today.slice(0,4))`(올해 누적).
- 데이터: `Alba.yearly.summarize(Alba.store.getData(), year)`.
- **국세(소득세)**와 **지방세(지방소득세)**를 따로 큰 글씨로. 표기 규칙:
  - `nationalUnconfirmed === false` → `Alba.ui.won(taxNational)`
  - `nationalUnconfirmed === true` 이고 `taxNational === 0` → **`미반영`**(0원이라고 쓰지 않음)
  - `nationalUnconfirmed === true` 이고 `taxNational > 0` → `N원` + "일부는 미반영" 배지
  - 지방세도 같은 방식(`localUnconfirmed`).
- 지방세 바로 아래 `benefits.localTaxText(profile)` 한 줄.
- **소득유형별 표**: 행 = 3.3% 알바 / 일용직 / 4대보험 적용 / 세금 없음(`Alba.ui.TYPE_LABEL` 재사용), 열 = 세전·국세·지방세. `gross === 0`인 유형은 행을 숨김. 유형의 `unconfirmed`가 true이면 국세·지방세 칸에 "미반영"(글자).
- `excludedShiftCount > 0`이면 "계산에서 빠진 근무 N건" + [급여 탭에서 확인](`goTab('payroll')`).
- 항상 표시: `benefits.TAX_DISCLAIMER` + "4대보험료는 세금이 아니라서 여기에 넣지 않았어요." + `benefits.INCOME_LIMIT_NOTE`(**앱 밖·사용 전 소득 한계**).
- **빈 상태**: `monthsWithData`가 비면 숫자 대신 "올해 기록된 근무가 아직 없어요. 캘린더에서 일한 날을 눌러 근무를 기록해 보세요." + [캘린더로 이동].
- 용어 풀이: 국세/지방세/원천징수는 기존 `Alba.ui.glossaryBlock([...])` 재사용.

### C-3. 혜택 카드 (`benefitsView.js`)
- 데이터: `Alba.benefits.evaluateAll(Alba.store.getData(), Alba.store.getProfile(), Alba.payroll.util.todayStr())`의 `cards[]`를 순서 그대로.
- **카드 접힌 상태(제목 줄)**: 모양 기호 + `title`(금액 없음) + `statusLabel` 배지 + `plain` 한 줄 + (해당되면) 배지 `비공식 자료` / `오래된 정보일 수 있어요(확인 기한 지남)`. **최대 금액은 이 영역에 절대 쓰지 않는다.**
- **펼친 상태**(`<details>`): 
  1. 판정 이유: `reasons[]`를 `ok:true`는 "✓", `ok:false`는 "!" 기호 + 글자로(색만으로 구분 금지).
  2. 알려 주면 더 정확해져요: `missing[]` 글자 목록 + [내 정보 입력하기](A-1 이동 방법).
  3. 직접 확인할 것: `toVerify[]`.
  4. 신청 방법: `applyInfo`.
  5. 최대 금액(있을 때만, 별도 접이식): `maxAmountText` + `amountNote`.
  6. 출처: `sourceLabel`(공식/비공식 글자 배지) + 링크들, "○○년 안내 기준 · ○○ 확인"(`baseYear`, `checkedAt`), `stale`이면 "확인 기한(`reviewBy`)이 지났어요".
- `caps`가 있으면 이유 목록 안에 엔진이 넣어 둔 사유 문장이 이미 있으므로 B는 추가 설명을 만들지 않는다.
- 카드 목록 위 한 줄: `benefits.INCOME_LIMIT_NOTE`. 목록 아래: `benefits.LOCAL_SUPPORT_NOTE`(카드 아님) → 맨 아래 `benefits.FOOTER`.
- **빈 상태**: 
  - 내 정보가 전부 `null`이면 맨 위 파란 안내 "내 정보를 입력하면 더 정확해져요(모두 선택 사항이에요)" + [내 정보 입력하기]. 카드는 그대로 보여 준다(`unknown` 중심).
  - 올해 근무 기록이 없으면 "올해 기록된 근무가 없어서 소득 기준은 판단할 수 없어요" + [캘린더로 이동]. 카드의 소득 조건은 엔진이 `unknown`/`missing`으로 처리한다.
  - `Alba.store.status().ok === false`이면 기존처럼 앱이 오류 화면을 보여 주므로 B는 따로 처리하지 않는다.

### C-4. 신고·신청 일정 (캘린더 파생 이벤트 + 목록)
- **캘린더(`calendar.js`)**: 월 화면에서 `Alba.benefits.scheduleEvents(ym, todayStr, hiddenIds)`를 호출해 **화면에서만** `eventsByDate`와 합친다(`Alba.store.upsert`·`remove`에 넘기지 않음, store에 쓰지 않음). `hiddenIds = Alba.store.getProfile().hiddenSchedule`.
  - 자동 일정은 일반 일정(회색 네모)과 **다른 모양**(예: 깃발 `▲` 글자)과 `aria-label`에 "신고·신청 마감" 포함.
  - 날짜 시트(`openDay`)에서는 자동 일정을 "자동 일정(수정 불가)" 배지와 함께 **읽기 전용**으로 보여 주고(수정·삭제 버튼 없음) `endText`, `daysText`, [숨기기]를 둔다. [숨기기] → `setProfile({hiddenSchedule: 현재배열 + [id]})`.
- **목록(혜택 탭 아래 섹션 "신고·신청 일정")**: `scheduleList(todayStr, hiddenIds)`. 각 줄: 제목, 기간(`periodText`), `endText`, `daysText`(진행 중이면 강조, 마감 5일 이내면 경고 스타일 + 글자 "곧 마감"), 출처 링크·공식/비공식 표시, 숨긴 항목은 흐리게 + [다시 보이기](`hiddenSchedule`에서 제거). 맨 아래 `NEXT_YEAR_NOTE`.
- 혜택 탭 맨 위: 숨기지 않은 일정 중 `state==='open'`이고 `daysLeft <= 30`인 것이 있으면 한 줄 배너("근로장려금 기한 후 신청 마감까지 5일 남았어요"). (선택, 여유 있을 때) 홈 화면에도 같은 배너.
- 일정은 **캘린더에서 사용자가 만든 일정과 섞어 저장하지 않는다**. `exportJSON()`에 `sys:` 문자열은 `profile.hiddenSchedule` 안에만 나타나야 한다.

---

## D. 완료 기준과 검증 명령

### D-1. 구현-A 체크리스트
- [ ] `store.js`가 B-1을 지킨다: 스키마 2, `profile` 최상위, `getProfile/setProfile/clearProfile/defaultProfile`, `SIDO/AGE_BANDS/CURRENT_SCHEMA`, `SCHEMA_VERSION`은 1로 유지, 알림 `type:'profile'`.
- [ ] 마이그레이션이 던져도 앱이 멈추지 않고 읽기 전용 + 원본 유지, 백업이 **먼저** 쓰이고 백업 실패도 읽기 전용, 마이그레이션 함수는 복사본을 받는다.
- [ ] `yearly.js`가 B-2 모양과 규칙을 지킨다(4대보험 제외, 미반영 판정, 제외 근무 수, 귀속은 시작일).
- [ ] `benefitsData.js`: 규칙 4개·일정 3개·`PROFILE_FIELDS`·상수가 B-3대로 있다. **RESEARCH에 없는 수치·날짜·URL 없음.** 제목에 금액 없음. 미확정 개정안 흔적 없음.
- [ ] `benefits.js`: 판정 순서·상한·일정 파생이 B-4대로. `Alba.store`·`localStorage`를 쓰지 않는다.
- [ ] 새 테스트 3개 + 기존 2개 모두 통과, 기존 5개 파일 해시 불변(§0 표).
- [ ] 금지어 없음, 날짜 문자열 `new Date('…')` 없음.

**A가 마지막에 실행(작업 폴더: `ledger-app`)** — 모두 오류 없이 끝나고 실패 0이어야 한다. 통과 개수를 최종 보고에 붙인다.

```bash
node --check js/store.js && node --check js/yearly.js && node --check js/benefitsData.js && node --check js/benefits.js
node tests/store.v2.test.js
node tests/yearly.test.js
node tests/benefits.test.js
node tests/tax.test.js        # 31개 통과 유지
node tests/payroll.test.js    # 30개 통과 유지
sha256sum js/tax.js js/payroll.js js/rates.js tests/tax.test.js tests/payroll.test.js   # §0 표와 앞 16자리 동일
grep -nE "대상입니다|받을 수 있어요|환급됩니다|반드시|무조건|확실" js/benefitsData.js js/benefits.js js/yearly.js     # 출력 없어야 함
grep -n "확정" js/benefitsData.js js/benefits.js                                                                   # 나오면 모두 부정형(미확정/확정 아님/확정이 아니라/확정은 아니)인지 눈으로 확인
grep -n "localStorage\|innerHTML\|Alba\.store" js/benefitsData.js js/benefits.js js/yearly.js                      # 출력 없어야 함(순수)
grep -n "new Date(" js/benefits.js js/yearly.js                                                                    # 나오면 숫자 인자(Date.UTC)뿐이어야 함
```

### D-2. 구현-B 체크리스트
- [ ] 탭 6개 전환, 새로고침해도 입력한 내 정보 유지, 첫 실행(값 전부 비어 있음) 안내.
- [ ] 내 정보 카드: 항목별 이유 한 줄, 선택 안 함, 세종이면 시·군·구 숨김, 잘못된 시·군·구는 칸 아래 오류, [내 정보 지우기], "내보내기 파일에 포함" 안내.
- [ ] 세금 내역: 국세/지방세 분리, 미반영은 0원이 아니라 "미반영", 제외 근무 N건, 예상치 문구, 앱 밖 소득 한계 문구, 빈 상태.
- [ ] 혜택 카드: 상태 라벨+기호, 이유(✓/!), 알려 주면 좋은 것, 직접 확인할 것, 신청 방법, 출처 링크·공식/비공식, 기준연도·확인일, 오래됨 표시, 최대 금액은 펼친 안쪽에만, 하단 고정 문구.
- [ ] 일정: 캘린더 자동 일정(읽기 전용·숨기기), 목록, 5일 남음 표시, 내년 일정 안내. **자동 일정이 store에 저장되지 않음.**
- [ ] 375px(그리고 320·360px)에서 가로 스크롤 없음, 탭 라벨 안 잘림, 터치 44px.
- [ ] **B 코드에 소득 기준 금액(22000000, 70000000 등)·세율·판정 비교(`status ===`로 분기해 문구를 만드는 것 포함)가 없음**(스타일 클래스 매핑 제외).
- [ ] `localStorage`·`innerHTML` 없음, 금지어 없음, 콘솔 오류 없음.
- [ ] `_stub2.js`로 A 없이도 화면이 그려지고, 진짜 모듈이 있으면 스텁이 아무것도 안 함.

**B가 마지막에 실행(작업 폴더: `ledger-app`):**

```bash
node --check js/app.js && node --check js/calendar.js && node --check js/settingsView.js && node --check js/profileView.js && node --check js/taxView.js && node --check js/benefitsView.js && node --check js/_stub2.js
grep -n "localStorage" js/app.js js/calendar.js js/settingsView.js js/profileView.js js/taxView.js js/benefitsView.js
grep -n "innerHTML" js/app.js js/calendar.js js/settingsView.js js/profileView.js js/taxView.js js/benefitsView.js
grep -nE "대상입니다|받을 수 있어요|환급됩니다|반드시|무조건|확실" js/app.js js/calendar.js js/settingsView.js js/profileView.js js/taxView.js js/benefitsView.js
grep -n "확정" js/profileView.js js/taxView.js js/benefitsView.js js/calendar.js
grep -nE "22000000|22,000,000|70000000|70,000,000|2,200만|7,000만|1,650,000|3000\b" js/profileView.js js/taxView.js js/benefitsView.js js/calendar.js
grep -n "getData()\.profile" js/profileView.js js/taxView.js js/benefitsView.js js/calendar.js
```
- `node --check`는 오류 없음. 앞의 `grep`들은 **출력이 없어야** 함(`확정`은 부정형만 허용, 불가피한 출력은 이유를 보고에 적기).
- 눈으로 확인(로컬 서버): `ledger-app` 폴더에서 `python -m http.server 5001` → `http://localhost:5001` (폴더를 잠깐 웹으로 보여 줄 뿐 파일을 바꾸지 않음). `.claude/launch.json`은 만들지 않는다.

---

## E. 통합 점검 목록 (계약 불일치 찾기용, 메인이 수행)

| # | 확인 항목 | 확인 방법 |
|---|---|---|
| 1 | `index.html` 스크립트 순서가 A-2와 같고 `_stub2.js`가 없음, 탭이 6개 | `index.html` 읽기, `grep -rn "stub" index.html js` |
| 2 | 수정 금지 5개 파일 해시 불변 | `sha256sum`을 §0 표와 비교 |
| 3 | 1단계 테스트 그대로 통과(31 / 30개) | `node tests/tax.test.js`, `node tests/payroll.test.js` |
| 4 | B가 호출하는 `Alba.store/yearly/benefits` 함수 이름이 B-1~B-4와 일치 | `grep -n "Alba\.\(store\|yearly\|benefits\)\.[a-zA-Z]*" js/*View.js js/calendar.js js/app.js`와 대조 |
| 5 | `store.SCHEMA_VERSION`(옛 1)을 새 코드가 쓰지 않고 `CURRENT_SCHEMA`를 씀 | `grep -rn "SCHEMA_VERSION" js tests` |
| 6 | v1 데이터가 들어 있는 브라우저에서 앱을 열면 정상 시작, `albaLedger_backup_v1` 생성, 원본 키는 첫 쓰기 전까지 v1 | 브라우저 개발자도구 Application(저장소)에 1단계 데이터를 넣고 새로고침 |
| 7 | 마이그레이션이 실패하는 경우(테스트가 오류를 주입)에 읽기 전용이 되고 원본이 유지되는지, 화면에서는 오류 화면과 [원본 내보내기]가 나오는지 | `tests/store.v2.test.js` 결과 + 필요하면 화면 확인 |
| 8 | `setProfile` 오류의 `field`가 B의 입력칸과 매칭되어 칸 아래에 `error.text` 표시 | 시·군·구에 `강남구 12번지`, `abc`, `테헤란로` 입력 |
| 9 | 세종 선택 시 시·군·구 숨김, 저장값 `sigungu:null` | 내 정보 저장 후 `exportJSON()` 확인 |
| 10 | `getProfile()`만 사용(`getData().profile` 직접 접근 없음) | D-2의 grep |
| 11 | 내보낸 JSON에 `profile`이 있고 화면에 "내보내기에 내 정보 포함" 문구가 있음, 가져오기 후 그대로 복원 | 설정 탭에서 내보내기→수정→가져오기 |
| 12 | 가져오기 파일에 틀린 profile 값이 있어도 파일 전체가 거부되지 않고 그 필드만 비어 있음 | 파일을 손으로 고쳐 가져오기 |
| 13 | 연간 세금 숫자가 급여 탭 월별 합과 맞음: 국세 = Σ 월 `taxNational`, 4대보험은 세금 내역에 안 들어감 | 월 3~4개에 근무를 넣고 급여 탭·혜택 탭 비교 |
| 14 | 4대보험 알바처만 있을 때 세금 내역이 "0원"이 아니라 "미반영"으로 나옴(국세·지방세 모두) | 알바처 `4대보험`만 등록하고 근무 입력 |
| 15 | 근무 입력이 오류인 건(`NON_POSITIVE` 등)이 "계산에서 빠진 근무 N건"으로 나옴 | 휴게시간이 근무시간보다 긴 근무 저장 시도/가져오기 |
| 16 | 카드 문구가 전부 엔진 문자열이고 B가 새 판정 문구를 만들지 않음 | `benefitsView.js` 읽기, 데이터 문구를 바꿨을 때 화면이 따라 바뀌는지 |
| 17 | 카드 제목·접힌 영역에 금액 없음, 최대 금액은 펼친 안쪽에서 `amountNote`와 함께만 | 화면 확인 |
| 18 | 모든 카드에 기준연도·확인일·출처 링크·공식/비공식 표시, 비공식 카드(3.3%)가 `check` 이하, 오래됨 표시(`stale`) | 시스템 날짜를 2027-01-02로 바꿔 보거나 테스트 `today`로 확인 |
| 19 | 자동 일정이 store에 저장되지 않음: `getAll('events')`에 `sys:` 없음, `exportJSON()`의 `sys:`는 `hiddenSchedule`에만 | 콘솔에서 확인 |
| 20 | 오늘 11/26 기준 근로장려금 기한 후 신청 마감(12/1)이 "5일 남았어요"로 목록·배너·12월 캘린더에 나옴, 숨기기/다시 보이기 동작 | 화면 확인(`scheduleEvents('2026-12','2026-11-26',[])` 테스트와 대조) |
| 21 | 2027년 이후 일정이 만들어지지 않고 "내년 일정은 공지가 나온 뒤 갱신돼요" 안내가 있음 | `scheduleList('2027-03-01', [])` 결과 확인 |
| 22 | 금지어·미확정 개정안(2,600만원·180만원·1,200만원)·청년월세 특별지원·청년도약계좌 흔적 없음 | `grep -rnE "2,600|2600만|180만원|1,200만|청년월세|청년도약" js` |
| 23 | 375/360/320px에서 탭 6개 라벨 안 잘림, 가로 스크롤 없음 | 개발자도구 반응형 + `document.documentElement.scrollWidth` |
| 24 | 사용자가 입력한 시·군·구에 `<script>`가 들어와도 글자 그대로 보이거나 거부됨 | 직접 입력(검증이 한글만 허용하므로 거부) |
| 25 | `innerHTML`·`localStorage` 직접 접근이 B 파일에 없음, 콘솔 오류 없음 | D-2 명령, 콘솔 확인 |

---

## F. 필수 테스트 기대값

**테스트 형식:** WORKPLAN.md D-1과 동일(npm 없이 node 내장 `assert`만, 케이스마다 이름과 통과/실패 출력, 마지막에 `통과 N / 실패 M`, 실패가 있으면 `process.exit(1)`). 메모리 저장소(`memStorage`)는 `payroll.test.js`의 것과 같은 모양을 각 파일에 직접 둔다(기존 테스트 파일을 수정·import하지 않음).

### F-1. `tests/store.v2.test.js`

| 케이스 | 기대 |
|---|---|
| v1 데이터 읽기(모든 컬렉션에 값, `settings` 값, 최상위 `extraField` 포함)를 `createStore`로 열면 | `getData()` 깊은 비교(`deepStrictEqual`) = 원본에 `schemaVersion:2`와 `profile:defaultProfile()`만 더한 것(컬렉션·settings·`extraField` 보존) |
| 위 상황에서 첫 쓰기 전 `mem.getItem('albaLedger')` | **원본 문자열 그대로**(v1) |
| 위 상황의 `mem.getItem('albaLedger_backup_v1')` | 원본 문자열과 동일 |
| 첫 쓰기(`upsert`) 후 저장본 | `schemaVersion === 2`, `profile` 있음, 백업 키는 그대로 원본 |
| v2 데이터 읽기 | `albaLedger_backup_v1`·`_v2` 키가 **생기지 않음** |
| 백업이 마이그레이션보다 먼저 | 주입한 `migrations[2]` 안에서 `mem.getItem('albaLedger_backup_v1') !== null` 이 참 |
| 마이그레이션이 오류를 던짐(`opts.migrations`로 주입) | 앱이 멈추지 않음, `status().ok===false`, `readOnly===true`, `mem.getItem('albaLedger')`는 원본 그대로, `upsert`는 `STORE_READONLY` |
| 마이그레이션이 객체가 아닌 값 / `jobs`가 배열이 아닌 객체를 돌려줌 | 위와 같이 읽기 전용 |
| 마이그레이션 함수가 받은 인자를 바꾼 뒤 던짐 | 저장본·원본 문자열 불변 |
| 백업 쓰기 실패(`setItem`이 키에 `backup`이 들어갈 때만 throw) | 읽기 전용, 원본 불변, 마이그레이션 함수는 호출되지 않음 |
| `importJSON(v1 파일)` | `ok:true`, `counts`는 5개 컬렉션만, `getProfile()`은 기본값, 가져오기 전 백업 `albaLedger_backup_beforeImport` 생성 |
| `importJSON`에서 마이그레이션이 던짐 | `{ok:false, error:{code:'MIGRATION_FAILED'}}`, 현재 데이터 불변 |
| `importJSON(v2 파일, profile 일부가 틀림)`: `sido:'mars'`, `ageBand:'99'`, `smeEmployee:'yes'`, 유효한 `singleHousehold:true`, `monthlyRent:false` | `ok:true`, 틀린 3개만 `null`, 유효한 값은 유지(**파일 전체 거부 아님**) |
| 가져온 profile: `sido:'seoul'`, `sigungu:'강남구 12번지'` | `sido:'seoul'`, `sigungu:null` |
| 가져온 profile: `sido:'sejong'`, `sigungu:'세종시'` | `sigungu:null` |
| 가져온 profile이 `"문자열"` / `[]` | 기본 profile |
| 가져온 profile에 모르는 키 `foo:1`, `updatedAt:123` | `foo` 없음, `updatedAt:null` |
| 스키마 3 / 99 | `IMPORT_TOO_NEW`, 읽기 전용, 원본 불변 |
| `schemaVersion` 없음·0·`"2"` | 읽기 전용(로드) / `IMPORT_BAD_SHAPE`(가져오기) |
| `setProfile({sido:'seoul', sigungu:'강남구', ageBand:'15_29', singleHousehold:true})` | `ok:true`, `getProfile()`에 반영, `updatedAt`은 주입한 `now()` 값, 알림 `{type:'profile'}` 1회 |
| `setProfile({sido:'mars'})` / `{ageBand:'20대'}` / `{isStudent:'true'}` / `{foo:1}` / `{updatedAt:'x'}` | 각각 `ok:false`, `INVALID_PROFILE`, 저장·알림 없음(원자적: 같은 patch에 유효한 키가 있어도 하나도 반영 안 됨) |
| 시·군·구 거부: `'강남구 12번지'`, `'서울 1구'`(숫자), `'gangnam'`(영문), `'테헤란로'`(끝 글자), `'가나다라마바사아자차카타파하가나다라마바사구'`(공백 제외 20자 초과), `'<script>구'` | 전부 `INVALID_PROFILE`, `field:'sigungu'` |
| 시·군·구 허용: `'강남구'`, `'수원시 영통구'`(안쪽 공백), `' 고성군 '`(앞뒤 공백 제거되어 `'고성군'`), `''`(→ `null`) | `ok:true` |
| `sido:'sejong'`에 `sigungu:'세종시'` | `INVALID_PROFILE`(세종은 `sigungu`가 null만) |
| `sigungu`를 주는데 `sido`가 null | `INVALID_PROFILE` |
| `sido`를 `seoul`→`busan`으로 바꾸는 patch(`sigungu` 없음) | `sigungu`가 `null`로 초기화 |
| `hiddenSchedule`: 정상 `['sys:eitcLate:2026']` | 통과 |
| `hiddenSchedule`: 문자열이 아닌 원소 / 형식 불일치(`'eitcLate'`) / 중복 / 21개 | `INVALID_PROFILE` |
| `clearProfile()` | `getProfile()` = `defaultProfile()`(`updatedAt:null`, `hiddenSchedule:[]`), 알림 `{type:'profile'}` |
| 읽기 전용 상태에서 `setProfile`·`clearProfile` | `STORE_READONLY` |
| 쓰기 실패(`setItem` throw) 후 `setProfile` | `STORAGE_WRITE_FAILED`, 메모리 불변 |
| `getAll('profile')` → `[]`, `upsert('profile',{})`·`remove('profile','x')` | `[]`, `BAD_COLLECTION` |
| `exportJSON()` → 새 저장소에 `importJSON` | `getData()` 동일(profile 포함 왕복) |
| 상수 | `CURRENT_SCHEMA === 2`, `SCHEMA_VERSION === 1`, `SIDO.length === 17`, 코드 중복 없음, `AGE_BANDS.length === 4` |

### F-2. `tests/yearly.test.js` — 1단계 숫자를 재사용

공통 데이터(`data`): 알바처 3곳(모두 `payDay:5`), 설정은 기본값.
- 편의점 `cvs`: `biz33`, 시급 10,000 / 행사 `ev`: `daily`, 시급 20,000 / 카페 `cafe`: `insured`, 시급 10,000
- 근무: `cvs` 2026-03-02 09:00~19:00 휴게 0(= 100,000원), `ev` 2026-03-10 09:00~19:00 휴게 0(= 200,000원), `cafe` 2026-04-06 09:00~19:00 휴게 0(= 100,000원)

| 케이스 | 기대 |
|---|---|
| `summarize(data, 2026)` 기본 | `byIncomeType.biz33` = `{gross:100000, national:3000, local:300, unconfirmed:false}`, `daily` = `{200000, 1350, 135, false}`(하루 200,000원 → 1,350·135), `insured` = `{100000, 0, 0, true}`(**국세 null=미반영**), `none` = `{0,0,0,false}`, `taxNational:4350`, `taxLocal:435`, `nationalUnconfirmed:true`, `localUnconfirmed:true`, `incomeUpper:400000`, `monthsWithData:['2026-03','2026-04']`, `excludedShiftCount:0` |
| 4대보험(`cafe`) 제외 | 위 `taxNational`에 카페 보험료(4,750·3,595·900)가 **들어 있지 않음** |
| 카페만 있는 데이터 | `taxNational:0`, `nationalUnconfirmed:true`(0원이 아니라 미반영 표시 대상) |
| 카페에 테스트용 가짜 값 `settings.rates.insured.incomeTaxRate:3000` 설정(**실제 요율 아님**) | `insured.national:3000`, `local:300`, `nationalUnconfirmed:false`, `localUnconfirmed:false`(장기요양이 `null`이어도 영향 없음) |
| 편의점만 있는 데이터 | `nationalUnconfirmed:false`, `localUnconfirmed:false` |
| 귀속연도 분리: 2025-12-31 22:00~02:00 근무 | 2025에만 집계, `summarize(data, 2026)`에는 없음. 2026-01-31 22:00~02:00 근무는 1월(`'2026-01'`)에만 |
| 오류 근무: 2026-02-30(`BAD_DATE`) 1건 + 휴게가 근무보다 긴 근무(`NON_POSITIVE`) 1건 | `excludedShiftCount:2`, 나머지 숫자는 영향 없음 |
| 한 근무에 오류 코드가 2개(예: 날짜·시각 모두 틀림) | `excludedShiftCount`는 1건으로 셈 |
| 근무 없는 해(2027) | 모든 숫자 0, `monthsWithData:[]`, `incomeUpper:0`, 미반영 플래그 false |
| 반올림 설정 반영 | `settings.rounding.incomeTax = {mode:'floor',unit:10}` 일 때 해당 월 `payroll.summarize`와 같은 값(월 합과 연 합 일치) |
| 합 일치 | 임의 데이터에서 `Σ(12개월 payroll.summarize(...).total.taxNational) === taxNational`, 지방세도 동일 |
| 입력 불변 | 호출 전후 `JSON.stringify(data)` 동일 |
| 잘못된 `year` | `'2026'`(문자열), 2026.5, NaN, 1800 → `RangeError` |

### F-3. `tests/benefits.test.js`

**공통:** 모든 판정 케이스의 `today = '2026-11-26'`(따로 적은 것 제외).

**사실값(facts) 기준 판정표 — `evaluate(rule, facts, today)` 직접 호출.** 기본 facts `F0` = `{ageBand:'15_29', isStudent:null, singleHousehold:true, monthlyRent:true, homelessHead:true, smeEmployee:true, hasOtherIncome:false, incomeYear:2026, incomeUpper:12000000, incomeTypes:['insured'], biz33National:0, hasWageIncome:true, hasInsuredIncome:true, dailyOnly:false}`. 아래는 `F0`에서 바꾼 값만 적는다.

| # | 규칙 | 바꾼 값 | 기대 `status` | 확인할 것 |
|---|---|---|---|---|
| 1 | `rentCredit` | (없음) | `maybe` | `reasons`가 모두 `ok:true`, `missing` 비어 있음, `caps:[]` |
| 2 | `rentCredit` | `monthlyRent:false` | `unlikely` | |
| 3 | `rentCredit` | `monthlyRent:null` | `unknown` | `missing[0].fact==='monthlyRent'` |
| 4 | `rentCredit` | `incomeUpper:80000000` | **`check`** (`unlikely` 아님) | 이유 중 하나에 "경비를 빼면 기준 아래일 수도 있어요", `then`은 검사 안 함(`hasOtherIncome` 이유 없음) |
| 5 | `rentCredit` | `incomeUpper:69999999` | `maybe` | 경계: 7,000만원 미만 통과 |
| 6 | `rentCredit` | `incomeUpper:70000000` | `check` | 경계: 이상은 통과 못 함 |
| 7 | `rentCredit` | `hasOtherIncome:null` | `unknown` | `missing`에 `hasOtherIncome` |
| 8 | `rentCredit` | `hasOtherIncome:true` | `check` | 이유에 다른 소득 합산 문구 |
| 9 | `rentCredit` | `incomeTypes:['biz33']`, `hasWageIncome:false` | `check` | 3.3%만 있어 적용 여부 확인 필요 이유 |
| 10 | `rentCredit` | `incomeUpper:null`, 소득 사실값 전부 null | `unknown` | |
| 11 | `rentCredit` | `monthlyRent:false`, `homelessHead:null` | `unlikely` | **unlikely가 unknown보다 우선** |
| 12 | `rentCredit` | `homelessHead:false`, `hasOtherIncome:null` | `unknown` | **unknown이 check보다 우선** |
| 13 | `eitc` | `F0` + `incomeYear:2025` | `maybe` | 판정 로직 자체는 통과 시 maybe(연도 일치) |
| 14 | `eitc` | `F0`(`incomeYear:2026`) | **`check`** | `caps:['year']`, 이유에 연도가 다르다는 문장 |
| 15 | `eitc` | `incomeYear:2025`, `incomeUpper:21999999` | `maybe` | 경계 통과 |
| 16 | `eitc` | `incomeYear:2025`, `incomeUpper:22000000` | `check` | 경계: 2,200만원 이상은 통과 못 함(`unlikely` 아님) |
| 17 | `eitc` | `incomeYear:2025`, `singleHousehold:false` | `check` | 단독가구 기준만 본다는 이유 |
| 18 | `eitc` | `incomeYear:2025`, `singleHousehold:null` | `unknown` | |
| 19 | `smeYouth` | (없음) | `maybe` | `stale:false`(today ≤ 2026-12-31) |
| 20 | `smeYouth` | (없음), `today:'2026-12-31'` | `maybe` | `stale:false`(reviewBy 당일까지 유효) |
| 21 | `smeYouth` | (없음), `today:'2027-01-01'` | **`check`** | `stale:true`, `caps:['stale']` |
| 22 | `smeYouth` | `incomeTypes:['daily']`, `dailyOnly:true`, `hasWageIncome:true`, `hasInsuredIncome:false` | `unlikely` | 일용직만 있으면 가능성 낮음 |
| 23 | `smeYouth` | `ageBand:'35p'` | `check` | 병역 이행 기간 안내 이유 |
| 24 | `smeYouth` | `ageBand:'u15'` | `unlikely` | |
| 25 | `smeYouth` | `smeEmployee:false` | `unlikely` | |
| 26 | `smeYouth` | `smeEmployee:null` | `unknown` | |
| 27 | `smeYouth` | `ageBand:null` | `unknown` | `missing`에 `ageBand`(중복 문구는 한 번만) |
| 28 | `smeYouth` | `hasInsuredIncome:false`, `dailyOnly:false`, `incomeTypes:['biz33']`, `hasWageIncome:false` | `check` | |
| 29 | `smeYouth` | 모든 경우 | — | `toVerify`에 "취업 기한 2026년 12월 31일 이후 연장 여부는 확인되지 않았어요" 취지 문장이 **항상** 포함 |
| 30 | `biz33Refund` | `biz33National:3000`, `hasWageIncome:false`, `incomeTypes:['biz33']` | **`check`** | `caps:['unofficial']`(조건을 모두 통과해도 비공식이라 `maybe` 불가) |
| 31 | `biz33Refund` | `biz33National:3000`, `hasWageIncome:true` | `check` | 근로소득도 있다는 이유 |
| 32 | `biz33Refund` | `biz33National:0`, `incomeTypes:['insured']` | `unlikely` | |
| 33 | `biz33Refund` | 소득 사실값 전부 null | `unknown` | |
| 34 | `biz33Refund` | 위 #30의 규칙을 `sourceType:'official'`로 복제해서 평가 | `maybe` | 상한이 `sourceType`만 보고 걸리는지 확인(규칙 객체 복제는 테스트 안에서만) |

**`buildFacts`/`evaluateAll` 통합(F-2의 `data` 사용, `today='2026-11-26'`):**

| 케이스 | 기대 |
|---|---|
| `buildFacts(data, null, 2026)` | `incomeUpper:400000`, `incomeTypes:['biz33','daily','insured']`, `biz33National:3000`, `hasWageIncome:true`, `hasInsuredIncome:true`, `dailyOnly:false`, `incomeYear:2026`, profile 값은 전부 null |
| 근무 기록이 없는 데이터 | 소득 사실값 전부 `null` |
| 일용직 근무만 있는 데이터 | `dailyOnly:true`, `hasWageIncome:true`, `hasInsuredIncome:false` |
| `evaluateAll(data, 모두 null profile, today)` | `cards.length === 4`, 카드 순서가 `STATUS_ORDER` 기준(`maybe`→`check`→`unknown`→`unlikely`), 모든 카드에 `title,plain,statusLabel,sourceUrls,sourceLabel,baseYear,checkedAt,reviewBy,amountNote`가 있음 |
| 같은 호출의 `rentCredit` | `monthlyRent` 등이 null이라 `unknown`, `missing`이 있음 |
| `profile`에 `monthlyRent:true, homelessHead:true, hasOtherIncome:false`와 위 `data`(3.3%·일용직·4대보험 혼합, 기록 40만원) | `rentCredit.status === 'maybe'`, `eitc.status`는 `singleHousehold:true` 추가 시 `check`(`caps:['year']`) |
| 소득 40만원 데이터에서 `smeYouth`(`smeEmployee:true`, `ageBand:'15_29'`) | `maybe`(일용직과 4대보험이 섞여 `dailyOnly:false`) |
| `sourceUrls`가 빈 규칙을 `RULES`에 임시로 넣은 복제 데이터 | 그 규칙은 `cards`에 **없음**(노출 금지) — 테스트에서 `evaluateAll`이 내부 `RULES`를 참조하므로, 별도 내부 함수(`evaluateRules(rules,…)`)를 노출하거나 `validateRules`로 대신 점검 가능. A가 택하고 보고 |
| 입력 불변 | `data`·`profile`을 호출 전후 `JSON.stringify` 비교 동일 |

**고정 문구·금지어·출처·순수성 테스트:**

| 케이스 | 기대 |
|---|---|
| `STATUS_LABEL` 4개 값 | `해당될 수 있어요` / `기준을 확인해 보세요` / `정보를 더 입력하면 알 수 있어요` / `해당될 가능성이 낮아요` |
| `FOOTER` | `참고용이에요. 최종 확인은 국세청·지자체에서 해 주세요.` |
| 금지어 | `RULES`, `SCHEDULE`, `PROFILE_FIELDS`, 상수들, `evaluateAll`(여러 profile 조합 결과)이 만든 **모든 문자열 값**에 `대상입니다`, `받을 수 있어요`, `환급됩니다`, `반드시`, `무조건`, `확실`이 없음. `확정`은 `미확정`·`확정 아님`·`확정이 아니`·`확정은 아니`를 지운 뒤 남지 않음 |
| 카드 제목에 최대 금액 금지 | 모든 `title`이 `/\d+\s*만?\s*원/`·`/최대/`와 불일치(예: "근로장려금(단독가구)"는 통과) |
| 최대 금액 위치 | `eitc.maxAmountText`에 `165만원` 포함, `rentCredit.maxAmountText`에 `170만원`·`150만원` 포함, `smeYouth.maxAmountText`에 `200만원` 포함, `biz33Refund.maxAmountText === null`. 카드 `title`·`plain`에는 이 금액이 없음 |
| 출처 화이트리스트 | `RESEARCH-2단계.md` 파일을 읽어 모든 `sourceUrls`(규칙·일정)가 그 문서에 **글자 그대로 들어 있음**(문서가 없으면 이 케이스만 "건너뜀"으로 출력) |
| `validateRules(RULES)` | `ok:true` — 필수 필드, `https://`, 날짜 형식, `op`·`onFail` 값, `fact` 이름이 허용 목록, `sourceUrls` 비어 있지 않음, 규칙 id 중복 없음 |
| 미확정 개정안 | `RULES` 전체 문자열 어디에도 `2,600`, `2600`, `180만원`, `1,200만원`, `청년월세`, `청년도약`이 없음 |
| 지자체·금융 상품 카드 없음 | `cards`의 id가 정확히 `biz33Refund, eitc, rentCredit, smeYouth` 4개 |
| 순수성 | `benefits.js`·`benefitsData.js`·`yearly.js` 파일 텍스트에 `localStorage`, `Alba.store`가 없음(테스트가 `fs.readFileSync`로 검사) |
| `localTaxText` | `{sigungu:'강남구'}` → `원칙적으로 강남구로 가요(회사 소재지로 처리되는 경우도 있어요)` / `{sigungu:'고성군'}` → `…고성군으로 가요(…)` / `{sido:'sejong'}` → `…세종특별자치시로 가요(…)` / 모두 null → 입력 유도 문장(`원칙적으로`·`회사 소재지` 포함) |

**일정 테스트:**

| 케이스 | 기대 |
|---|---|
| `daysBetween('2026-11-26','2026-12-01')` | `5` (달 경계), `('2026-12-31','2027-01-01')` → `1`, 윤년 `('2028-02-28','2028-03-01')` → `2`, 같은 날 `0`, 과거 → 음수 |
| `scheduleEvents('2026-12','2026-11-26',[])` | 길이 1, `id:'sys:eitcLate:2026'`, `date:'2026-12-01'`, `readonly:true`, `derived:true`, `daysLeft:5`, `daysText:'마감까지 5일 남았어요'`, `state:'open'`, `endText`에 `95%` |
| `scheduleEvents('2026-06','2026-11-26',[])` | `sys:biz33Refund:2026`, `sys:eitc:2026` 두 개(둘 다 `date:'2026-06-01'`), `state:'closed'`, `daysText:'마감이 지났어요'`. `eitc`의 `endText`에 `일부 자료 5월 31일` 포함 |
| `scheduleEvents('2026-05','2026-11-26',[])` | `[]`(마감일 기준이므로 5월에는 없음) |
| `scheduleEvents('2026-12','2026-11-26',['sys:eitcLate:2026'])` | `[]` |
| `scheduleEvents('2027-05','2027-04-01',[])`, `('2027-12',…)` | `[]`(2027년 날짜는 만들지 않음) |
| `scheduleList('2026-11-26',[])` | 3개, 첫 줄이 `eitcLate`(진행 중·마감 가장 가까움), 지난 일정 2개가 뒤, 모두 `hidden:false`. `today:'2026-05-10'`이면 `biz33Refund`·`eitc`가 `state:'open'`, `eitcLate`가 `'upcoming'` |
| `scheduleList('2026-11-26',['sys:eitcLate:2026'])` | 3개 그대로, `eitcLate.hidden === true` |
| `today:'2026-12-01'` | `eitcLate.daysLeft:0`, `daysText:'오늘이 마감일이에요'`, `state:'open'`. `'2026-12-02'` → `state:'closed'` |
| 일정에 근로장려금 반기 신청(9월) 항목이 **없음**, 일정 id가 `/^sys:[A-Za-z0-9]+:\d{4}$/` | 통과 |
| 일정 데이터에 RESEARCH에 없는 날짜가 없음 | 날짜 집합이 `{2026-05-01, 2026-06-01, 2026-06-02, 2026-12-01}`뿐 |
| 저장하지 않음 | 호출 전후 입력(`hiddenIds`) 불변, 반환 객체를 바꿔도 다음 호출 결과에 영향 없음(매번 새 객체) |

---

## G. 열린 질문 (3개)

1. **`store.SCHEMA_VERSION`(1단계 상수)을 어떻게 할까?**
   - 상황: 스키마를 2로 올리면 1단계 테스트 `tests/payroll.test.js` 363행(`store.SCHEMA_VERSION === 1`)이 깨진다. 그러나 이 파일은 수정 금지이고 "기존 테스트 불변"이 조건이다.
   - 추천: 지금은 **`SCHEMA_VERSION`을 1로 남기고 `CURRENT_SCHEMA = 2`를 새로 추가**(§0-1 #2). 통합 때 메인이 363행을 `CURRENT_SCHEMA === 2` 검사로 바꾸고 옛 상수를 없애기로 하면 그때 정리.
2. **3.3% 환급 카드가 비공식 출처라 항상 `check`까지만 나와도 괜찮은가?**
   - 상황: 자문 결정 3은 "biz33 원천징수 국세>0이면 maybe"인데, 같은 결정의 "비공식 출처면 최대 check"와 부딪힌다(RESEARCH §1 출처는 세무 서비스 도움말이라 공식 URL이 없음).
   - 추천: **안전한 쪽(비공식 우선, 최대 `check`)으로 구현**하고 URL을 지어 넣지 않는다. 국세청 공식 안내 URL을 메인이 확인해 데이터(`sourceType`, `sourceUrls`)만 바꾸면 `maybe`가 나온다(테스트 #34가 이 경로를 보장).
3. **`isStudent`(학생 여부) 입력칸을 화면에 보일까?**
   - 상황: 자문 결정 2의 스키마에는 있지만, 현재 4개 규칙은 이 값을 쓰지 않는다(PRD 8-1은 학생 여부를 입력 항목으로 적음). 쓰지 않는 개인정보를 받으면 수집 최소화 원칙에 어긋난다.
   - 추천: **스키마와 검증에는 남기되 입력칸은 숨김**(`PROFILE_FIELDS.visible:false`). 학생을 쓰는 규칙이 생길 때 `visible:true`만 켜면 된다.

> 배정이 계약 안에서 스스로 정한 세부 결정(구현자는 그대로 따를 것): §0-1의 9개 표 + ① 일정은 마감일 하루에만 캘린더에 표시 ② `evaluate` 결과의 `reasons`는 `{ok,text}` 객체 배열, `missing`은 `{fact,text}` 객체 배열 ③ 카드는 상태순 정렬 ④ 월세 공제 소득 기준은 보수적으로 작은 쪽(7,000만원)을 쓰고 이유를 데이터 주석에 남김 ⑤ 판정 소득 연도는 항상 올해(올해 누적).
