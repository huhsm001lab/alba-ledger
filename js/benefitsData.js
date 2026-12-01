/*
 * benefitsData.js — 혜택 규칙·일정·내 정보 입력 항목·고정 문구 (순수 데이터, 판정 로직 없음)
 *
 * 근거: RESEARCH-2단계.md (확인일 2026-11-26). 이 문서에 없는 법·제도 수치, 날짜, 주소는 넣지 않습니다.
 * 법·제도는 매년 바뀌어요. 국세청·위택스·지자체 안내에서 다시 확인해야 합니다.
 *
 * 갱신 방법(해마다 한 번, 늦어도 각 규칙의 reviewBy 전에):
 *   1) 국세청 등 공식 안내에서 소득 기준·날짜·금액을 다시 확인한다.
 *   2) 바뀐 숫자는 conditions[].value, 일정은 SCHEDULE, 상세 문구는 toVerify/maxAmountText에서 고친다.
 *   3) checkedAt(확인한 날), baseYear(안내 기준 연도), reviewBy(다시 볼 기한)를 함께 고친다.
 *   4) 출처가 공식 기관이면 sourceType을 'official'로 바꾼다(비공식 자료는 판정이 '기준을 확인해 보세요'까지만 나옵니다).
 *
 * 월세 세액공제 소득 기준(70000000): 자료에는 총급여 8,000만원 이하와 종합소득금액 7,000만원 이하가
 * 함께 안내돼요. 앱은 근로·사업 소득을 구분하지 않고 합계만 보므로 둘 중 작은 쪽(7,000만원)을 씁니다.
 *
 * 금액·퍼센트 숫자는 title에 넣지 않습니다(카드 제목에 최대 금액 금지). 최대 금액은 maxAmountText에만 둡니다.
 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};

  var URL_NTS_EITC = 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7783&mi=2450';

  var RULES = [
    {
      id: 'biz33Refund',
      title: '3.3% 환급 신고(종합소득세)',
      plain: '3.3%로 미리 뗀 세금은 다음 해 5월 신고로 정산해요. 미리 낸 세금이 더 많으면 돌려받을 가능성이 있어요(신고하지 않으면 자동으로 돌려주지 않아요).',
      sourceUrls: [
        'https://help.3o3.co.kr/hc/ko/articles/10874882929561',
        'https://help.3o3.co.kr/hc/ko/articles/57287389232153'
      ],
      sourceType: 'unofficial',
      baseYear: 2026,
      incomeYear: 2026,
      checkedAt: '2026-11-26',
      reviewBy: '2027-03-31',
      conditions: [
        {
          fact: 'biz33National', op: 'gte', value: 1, onFail: 'unlikely',
          reasonPass: '앱 기록에 3.3%로 미리 뗀 세금이 있어요.',
          reasonFail: '앱 기록에 3.3%로 미리 뗀 세금이 없어요.',
          missingText: '올해 근무를 기록하면 3.3% 세금을 알 수 있어요.'
        },
        {
          fact: 'hasWageIncome', op: 'eq', value: false, onFail: 'check',
          reasonPass: '근로소득(일용직·4대보험 알바)은 기록에 없어요.',
          reasonFail: '근로소득도 있어서 합산해 신고하는지 확인이 필요해요.',
          missingText: '올해 근무를 기록하면 근로소득이 있는지 알 수 있어요.'
        }
      ],
      toVerify: [
        '최종 금액은 기본공제·경비율 등에 따라 달라서 앱은 금액을 계산하지 않아요.',
        '홈택스 모의 계산으로 직접 확인해 보세요.',
        '이 카드의 출처는 공식 기관이 아니라서 국세청 원문 확인이 필요해요.'
      ],
      applyInfo: '다음 해 5월 종합소득세 신고 기간에 신고해요(신고 방법은 홈택스에서 확인). 2025년 소득분은 2026년 5월 1일~6월 1일로 안내돼요(국세청 공지 확인).',
      maxAmountText: null
    },
    {
      id: 'eitc',
      title: '근로장려금(단독가구)',
      plain: '일은 했지만 소득이 적은 가구에 국가가 지원금을 주는 제도예요. 이 앱은 단독가구 기준만 살펴봐요.',
      sourceUrls: [
        URL_NTS_EITC,
        'https://www.korea.kr/news/policyNewsView.do?newsId=148963769',
        'https://www.gov.kr/portal/service/serviceInfo/105100000001'
      ],
      sourceType: 'official',
      baseYear: 2026,
      incomeYear: 2025,
      checkedAt: '2026-11-26',
      reviewBy: '2027-03-31',
      conditions: [
        {
          fact: 'singleHousehold', op: 'eq', value: true, onFail: 'check',
          reasonPass: '혼자 사는 단독가구라고 입력했어요.',
          reasonFail: '이 앱은 단독가구 기준만 살펴봐요. 다른 가구 형태는 홈택스에서 확인해 주세요.',
          missingText: '혼자 사는 단독가구인지 알려 주세요.'
        },
        {
          fact: 'incomeUpper', op: 'lt', value: 22000000, onFail: 'check',
          reasonPass: '입력된 정보로는 확인해 볼 수 있는 범위예요(기준 2,200만원 미만). 앱 밖 소득·비과세·경비·기준 연도(2025년 소득)는 직접 확인해야 해요.',
          reasonFail: '앱 기록 합계가 기준(2,200만원 미만) 이상이에요. 경비를 빼면 확인해 볼 수 있는 범위일 수도 있어요.',
          missingText: '올해 근무를 기록하면 소득 기준을 살펴볼 수 있어요.',
          then: [
            {
              fact: 'hasOtherIncome', op: 'eq', value: false, onFail: 'check',
              reasonPass: '앱에 기록하지 않은 다른 소득은 없다고 입력했어요.',
              reasonFail: '다른 소득이 있어 합산하면 기준을 넘을 수 있어요.',
              missingText: '앱 사용 전·앱 밖에서 번 소득이 있는지 알려 주세요.'
            }
          ]
        }
      ],
      toVerify: [
        '단독가구는 배우자, 18세 미만 부양자녀, 70세 이상 직계존속이 모두 없는 가구예요.',
        '재산 합계가 2억 4천만원 미만이어야 해요(기준일 2025년 6월 1일). 1억 7천만원 이상~2억 4천만원 미만은 산정액의 50%가 지급돼요.',
        '소득은 전년도 연간 총소득 기준이에요. 지금 신청하는 건 2025년 소득 기준이고, 앱의 올해 기록은 내년 신청용이에요.',
        '신청 구분: 정기 신청은 5월, 기한 후 신청(6월 2일~12월 1일)은 산정액의 95%만 지급돼요. 9월 반기 신청은 근로소득만 있는 가구가 대상이에요.',
        '매년 기준이 바뀔 수 있어요. 국세청 공지를 확인해 주세요.'
      ],
      applyInfo: '정기 신청은 5월(2026년은 6월 1일까지로 안내, 일부 자료는 5월 31일이라 국세청 공지 확인), 기한 후 신청은 6월 2일~12월 1일이에요.',
      maxAmountText: '단독가구는 최대 165만원, 최소 3만원이에요. 소득·재산에 따라 달라져요.'
    },
    {
      id: 'rentCredit',
      title: '월세 세액공제',
      plain: '무주택 세대의 세대주가 낸 월세의 일부를 내 세금에서 빼 주는 제도예요.',
      sourceUrls: ['https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=40613&cntntsId=239025'],
      sourceType: 'official',
      baseYear: 2026,
      incomeYear: 2026,
      checkedAt: '2026-11-26',
      reviewBy: '2027-03-31',
      conditions: [
        {
          fact: 'monthlyRent', op: 'eq', value: true, onFail: 'unlikely',
          reasonPass: '월세로 산다고 입력했어요.',
          reasonFail: '월세로 살지 않는다고 입력했어요.',
          missingText: '월세로 사는지 알려 주세요.'
        },
        {
          fact: 'homelessHead', op: 'eq', value: true, onFail: 'check',
          reasonPass: '무주택 세대의 세대주라고 입력했어요.',
          reasonFail: '세대원이어도 세대주가 주택자금 공제를 받지 않으면 가능한 경우가 있어요. 확인이 필요해요.',
          missingText: '무주택 세대의 세대주인지 알려 주세요.'
        },
        {
          fact: 'incomeUpper', op: 'lt', value: 70000000, onFail: 'check',
          reasonPass: '입력된 정보로는 확인해 볼 수 있는 범위예요(총급여 8,000만원 이하·종합소득금액 7,000만원 이하 중 앱은 작은 쪽 사용). 앱 밖 소득·비과세·경비·기준 연도(2026년 소득)는 직접 확인해야 해요.',
          reasonFail: '앱 기록 합계가 기준(종합소득금액 7,000만원) 이상이에요. 경비를 빼면 확인해 볼 수 있는 범위일 수도 있어요.',
          missingText: '올해 근무를 기록하면 소득 기준을 살펴볼 수 있어요.',
          then: [
            {
              fact: 'hasOtherIncome', op: 'eq', value: false, onFail: 'check',
              reasonPass: '앱에 기록하지 않은 다른 소득은 없다고 입력했어요.',
              reasonFail: '다른 소득이 있어 합산하면 기준을 넘을 수 있어요.',
              missingText: '앱 사용 전·앱 밖에서 번 소득이 있는지 알려 주세요.'
            }
          ]
        },
        {
          fact: 'hasWageIncome', op: 'eq', value: true, onFail: 'check',
          reasonPass: '근로소득(일용직·4대보험 알바) 기록이 있어요.',
          reasonFail: '3.3%(사업소득) 알바만 기록돼 있어요. 이 경우 적용 여부는 확인이 필요해요.',
          missingText: '올해 근무를 기록하면 근로소득이 있는지 알 수 있어요.'
        }
      ],
      toVerify: [
        '세대 구성과 주택 보유 여부를 확인해 주세요.',
        '월세를 낸 증빙이 필요해요.',
        '일용직·3.3% 소득만 있을 때 어떻게 적용되는지는 홈택스에서 확인해 주세요.',
        '낸 세금에서 빼 주는 방식이라 낸 세금 범위 안에서 받는 방식으로 알려져 있어요(홈택스에서 확인해 주세요).'
      ],
      applyInfo: '신청 방법과 시기는 홈택스에서 확인해 주세요.',
      maxAmountText: '낸 월세(1년에 최대 1,000만원까지)의 15~17%를 세금에서 빼 줘요(최대 170만원 또는 150만원). 예시: 1년에 월세 600만원을 냈고 17% 구간이면 600만원의 17%인 102만원이에요(참고용 계산).',
      maxAmountDetail: '구간 기준: 총급여 5,500만원 이하는 17%, 8,000만원 이하는 15%예요. 정확한 구간은 국세청 안내에서 확인해 주세요.'
    },
    {
      id: 'smeYouth',
      title: '중소기업 취업 청년 소득세 감면',
      plain: '중소기업에 취업한 청년의 근로소득세를 줄여 주는 제도예요.',
      sourceUrls: ['https://call.nts.go.kr/call/qna/selectQnaInfo.do?ctgId=CTG11902&mi=1318'],
      sourceType: 'official',
      baseYear: 2026,
      incomeYear: 2026,
      checkedAt: '2026-11-26',
      reviewBy: '2026-12-31',
      conditions: [
        {
          fact: 'smeEmployee', op: 'eq', value: true, onFail: 'unlikely',
          reasonPass: '중소기업에 다닌다고 입력했어요.',
          reasonFail: '중소기업에 다니지 않는다고 입력했어요.',
          missingText: '중소기업에 다니는지 알려 주세요.'
        },
        {
          fact: 'ageBand', op: 'in', value: ['15_29', '30_34', '35p'], onFail: 'unlikely',
          reasonPass: '입력한 나이대는 청년 기준(만 15~34세) 안에 들 수 있어요. 정확한 나이는 확인해야 해요.',
          reasonFail: '15세 미만이라 이 감면 기준과 맞지 않을 가능성이 높아요.',
          missingText: '나이대를 알려 주세요.'
        },
        {
          fact: 'ageBand', op: 'in', value: ['15_29', '30_34'], onFail: 'check',
          reasonPass: '입력한 나이대가 청년 기준(만 15~34세) 안이에요. 정확한 나이는 확인해야 해요.',
          reasonFail: '35세 이상은 병역 이행 기간만큼 나이 상한이 늘 수 있어요. 확인이 필요해요.',
          missingText: '나이대를 알려 주세요.'
        },
        {
          fact: 'dailyOnly', op: 'eq', value: false, onFail: 'unlikely',
          reasonPass: '일용직 소득만 있지는 않아요.',
          reasonFail: '일용근로자는 감면에서 빠져요.',
          missingText: '올해 근무를 기록하면 소득 종류를 알 수 있어요.'
        },
        {
          fact: 'hasInsuredIncome', op: 'eq', value: true, onFail: 'check',
          reasonPass: '4대보험이 적용되는 근로소득 기록이 있어요.',
          reasonFail: '앱에는 4대보험 적용 근로소득 기록이 없어요. 확인이 필요해요.',
          missingText: '올해 근무를 기록하면 4대보험 적용 소득이 있는지 알 수 있어요.'
        }
      ],
      toVerify: [
        '취업 시기 확인: 법 조문(조세특례제한법 제30조)상 취업 기한이 2026년 12월 31일로 나와 있고, 그 이후 연장 여부는 확인되지 않았어요.',
        '감면에서 제외되는 업종이 있어요.',
        '병역 이행 기간만큼 나이 상한이 늘 수 있어요.',
        '신청은 회사(원천징수의무자)를 통해 감면신청서를 내요.'
      ],
      applyInfo: '회사(원천징수의무자)를 통해 감면신청서를 내요. 회사 담당자에게 문의해 보세요.',
      maxAmountText: '소득세의 90%를 취업일부터 5년간 줄여 줘요. 한 해 한도는 200만원이에요.'
    }
  ];

  var SCHEDULE = [
    {
      id: 'biz33Refund', ruleId: 'biz33Refund', year: 2026, incomeYear: 2025,
      title: '종합소득세 신고', deadlineTitle: '종합소득세 신고 마감',
      start: '2026-05-01', end: '2026-06-01',
      endText: '6월 1일까지(안내 자료 기준, 국세청 공지 확인)',
      note: '3.3% 소득이 있었다면 5월에 신고하는 날이에요.',
      sourceType: 'unofficial', sourceUrls: ['https://help.3o3.co.kr/hc/ko/articles/10874882929561']
    },
    {
      id: 'eitc', ruleId: 'eitc', year: 2026, incomeYear: 2025,
      title: '근로장려금 정기 신청', deadlineTitle: '근로장려금 정기 신청 마감',
      start: '2026-05-01', startText: '5월 시작(정확한 날짜는 공지 확인)', end: '2026-06-01',
      endText: '6월 1일까지(일부 자료 5월 31일, 국세청 공지 확인)',
      note: '소득이 적은 단독가구라면 5월에 신청하는 기간이에요.',
      sourceType: 'official', sourceUrls: [URL_NTS_EITC]
    },
    {
      id: 'eitcLate', ruleId: 'eitc', year: 2026, incomeYear: 2025,
      title: '근로장려금 기한 후 신청', deadlineTitle: '근로장려금 기한 후 신청 마감',
      start: '2026-06-02', end: '2026-12-01',
      endText: '12월 1일까지(산정액의 95%만 지급)',
      note: '정기 신청 기간을 놓쳤을 때 신청하는 기간이에요. 지급액이 줄어요.',
      sourceType: 'official', sourceUrls: [URL_NTS_EITC]
    }
  ];

  var PROFILE_FIELDS = [
    { key: 'sido', label: '사는 곳(시·도)', type: 'sido', visible: true,
      reason: '사는 곳은 지방세가 어디로 가는지 설명하는 데만 써요.' },
    { key: 'sigungu', label: '시·군·구 (예: 강남구, 수원시)', type: 'sigungu', visible: true,
      reason: '사는 곳은 지방세가 어디로 가는지 설명하는 데만 써요. 상세 주소는 입력하지 마세요.' },
    { key: 'ageBand', label: '나이대', type: 'choice', visible: true,
      options: [
        { value: 'u15', label: '15세 미만' },
        { value: '15_29', label: '15~29세' },
        { value: '30_34', label: '30~34세' },
        { value: '35p', label: '35세 이상' }
      ],
      reason: '나이 기준이 있는 혜택을 살펴보는 데 써요.' },
    { key: 'singleHousehold', label: '혼자 사는 단독가구인가요?', type: 'yesno', visible: true,
      reason: '근로장려금 단독가구 기준을 살펴보는 데 써요.',
      help: '배우자, 18세 미만 부양자녀, 70세 이상 직계존속이 모두 없는 가구예요.' },
    { key: 'monthlyRent', label: '월세로 사나요?', type: 'yesno', visible: true,
      reason: '월세 세액공제를 살펴보는 데 써요.' },
    { key: 'homelessHead', label: '무주택 세대의 세대주인가요?', type: 'yesno', visible: true,
      reason: '월세 세액공제 기준을 살펴보는 데 써요.' },
    { key: 'smeEmployee', label: '중소기업에 다니나요?', type: 'yesno', visible: true,
      reason: '중소기업 취업 청년 소득세 감면을 살펴보는 데 써요.' },
    { key: 'hasOtherIncome', label: '앱에 기록하지 않은 다른 소득이 있나요?', type: 'yesno', visible: true,
      reason: '앱 기록만으로는 한 해 소득을 다 알 수 없어서 소득 기준을 볼 때 써요.',
      help: '앱을 쓰기 전이나 앱 밖에서 번 소득도 포함해요.' },
    // 저장 칸만 있고 지금은 어떤 판단에도 쓰지 않아서 입력칸을 숨겨요(쓰는 규칙이 생기면 visible만 true로).
    { key: 'isStudent', label: '학생인가요?', type: 'yesno', visible: false,
      reason: '지금은 어떤 판단에도 쓰지 않아요.' }
  ];

  // ---------- 2027년 달라지는 점 (참고용 안내, 판정·계산에는 쓰지 않아요) ----------
  // 2026-12-01에 공식 자료(고용노동부·보건복지부·기획재정부·국세청·정책브리핑)로 다시 확인한 내용이에요.
  // status: law=고시·법으로 정해짐 / report=보도 기준(고시 원문 미확인) / proposal=정부안(국회 통과 미확인) / unknown=확인 못 함
  // 정부안(proposal) 숫자는 RULES(판정 규칙)에 절대 넣지 않아요. 국회에서 확정된 걸 확인한 뒤에 RULES 를 고쳐요.
  var UPCOMING_CHECKED = '2026-12-01';
  var UPCOMING_STATUS = {
    law: { icon: '●', label: '고시·법으로 정해졌어요' },
    report: { icon: '◐', label: '보도 기준이에요 (고시 원문은 확인 못 함)' },
    proposal: { icon: '▲', label: '정부안이에요 (국회 통과는 확인 못 함)' },
    unknown: { icon: '?', label: '확인하지 못했어요' }
  };
  var UPCOMING = [
    { id: 'minWage2027', title: '2027년 최저임금', status: 'law', effective: '2027년 1월 1일부터',
      plain: '시간당 10,700원이에요. 2026년(10,320원)보다 3.7% 올랐어요. 한 주 40시간(월 209시간) 기준으로 월급으로 바꾸면 2,236,300원이에요.',
      appUse: '앱은 시급을 직접 입력받아서 이 금액을 계산에 쓰지 않아요.', sourceType: 'official',
      sourceUrls: ['https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=19744', 'https://www.korea.kr/news/policyNewsView.do?newsId=148969730'] },
    { id: 'pension2027', title: '국민연금 보험료율', status: 'law', effective: '2027년 1월 1일부터',
      plain: '2026년 9.5%에서 2027년 10%로 올라요. 해마다 0.5%p씩 올라 2033년에 13%가 돼요. 회사와 반반 내는 직장인이면 내 몫은 4.75%에서 5% 정도로 올라요.',
      appUse: '앱의 4대보험 계산은 아직 2026년 요율(국민연금 4.75%)이에요.', sourceType: 'official',
      sourceUrls: ['https://www.korea.kr/news/policyNewsView.do?newsId=148957270', 'https://mohw.go.kr/board.es?act=view&bid=0027&list_no=1485039&mid=a10503010100&nPage=1'] },
    { id: 'health2027', title: '건강보험료율', status: 'report', effective: '2027년',
      plain: '2027년에도 7.19%로 그대로라고 보도됐어요. 고시 원문은 아직 확인하지 못했어요.',
      appUse: '앱은 2026년 요율(내 몫 3.595%)로 계산해요.', sourceType: 'official',
      sourceUrls: ['https://www.korea.kr/news/policyNewsView.do?newsId=148971715'] },
    { id: 'insurance2027', title: '고용보험 · 장기요양보험', status: 'unknown', effective: '2027년',
      plain: '2027년 요율은 확인하지 못했어요. 장기요양보험은 2026년 요율이 0.9448%로 안내되지만, 어디에 곱하는지(건강보험료인지 월급인지) 확인하지 못해서 앱은 계산하지 않고 "미반영"으로 보여 줘요.',
      appUse: '고용보험은 2026년 요율(내 몫 0.9%)로 계산해요.', sourceType: 'official',
      sourceUrls: ['https://www.4insure.or.kr/pbiz/ntcn/inscSmlCalcView.do'] },
    { id: 'eitc2027', title: '근로장려금 기준 변경안', status: 'proposal', effective: '2027년 9월 신청분부터 적용하는 안',
      plain: '단독가구 소득 기준이 2,200만원 미만에서 2,600만원 미만으로, 최대 지급액이 165만원에서 180만원으로 오르는 안이에요. 국회에서 통과됐는지는 확인하지 못했어요.',
      appUse: '앱의 근로장려금 안내는 지금 제도(2,200만원 · 165만원) 기준 그대로예요.', sourceType: 'official',
      sourceUrls: ['https://www.korea.kr/multi/visualNewsView.do?newsId=148969661', 'https://www.korea.kr/news/policyNewsView.do?newsId=148969870'] },
    { id: 'rent2027', title: '월세 세액공제 변경안', status: 'proposal', effective: '2027년 이후 적용하는 안',
      plain: '공제 대상 월세 한도를 1년에 1,000만원에서 1,200만원으로 늘리고, 15~34세 청년에게는 소득과 관계없이 17%를 적용하는 안이 들어 있어요. 국회 통과 여부와 자세한 조건은 확인하지 못했어요.',
      appUse: '앱의 월세 세액공제 안내는 지금 제도(한도 1,000만원) 기준 그대로예요.', sourceType: 'official',
      sourceUrls: ['https://www.korea.kr/news/policyNewsView.do?newsId=148969870'] },
    { id: 'sme2027', title: '중소기업 취업 청년 소득세 감면', status: 'unknown', effective: '취업 기한 2026년 12월 31일 (조문 기준)',
      plain: '조문에는 2026년 12월 31일까지 취업한 경우가 대상으로 적혀 있어요. 그 뒤에 연장되는지는 확인하지 못했어요. 2025년 2월 28일 이후 취업분부터는 감면에서 빠진 업종도 있어요.',
      appUse: '앱은 취업 시기를 직접 확인하라는 안내만 보여 줘요.', sourceType: 'official',
      sourceUrls: ['https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=40632&cntntsId=239023', 'https://www.law.go.kr/LSW//lsLawLinkInfo.do?chrClsCd=010202&lsJoLnkSeq=1000852480&lsId=001584&print=print'] }
  ];
  var RATE_NOTICE = {
    fromYm: '2027-01',
    text: '2027년부터 최저임금과 국민연금 요율이 바뀌어요. 이 앱은 아직 2026년 요율로 계산하니, 2027년 달의 4대보험·세금 결과는 실제와 다를 수 있어요.'
  };

  var benefitsData = {
    UPCOMING: UPCOMING,
    UPCOMING_STATUS: UPCOMING_STATUS,
    UPCOMING_CHECKED: UPCOMING_CHECKED,
    RATE_NOTICE: RATE_NOTICE,
    RULES: RULES,
    SCHEDULE: SCHEDULE,
    PROFILE_FIELDS: PROFILE_FIELDS,
    STATUS_LABEL: {
      maybe: '해당될 수 있어요 (확인 필요)',
      check: '기준을 확인해 보세요',
      unknown: '정보를 더 입력하면 알 수 있어요',
      unlikely: '해당될 가능성이 낮아요'
    },
    STATUS_ORDER: ['maybe', 'check', 'unknown', 'unlikely'],
    FOOTER: '참고용이에요. 최종 확인은 국세청·지자체에서 해 주세요.',
    INCOME_LIMIT_NOTE: '앱에 기록한 근무만 합산해요. 앱을 쓰기 전이나 앱 밖에서 번 소득은 들어 있지 않아요.',
    LOCAL_SUPPORT_NOTE: '사는 곳 시·군·구청의 청년 지원 안내를 확인해 보세요.',
    NEXT_YEAR_NOTE: '내년 일정은 공지가 나온 뒤 갱신돼요.',
    AMOUNT_NOTE: '실제 금액은 심사 결과에 따라 달라요.',
    SOURCE_LABEL: { official: '공식 자료', unofficial: '비공식 자료(참고용)' },
    // 문구 규칙: 단정하는 표현은 쓰지 않고 가능성 표현만 써요.
    TAX_DISCLAIMER: '미리 떼인 세금(예상)이에요. 확정이 아니라 일한 날 기준 예상치예요.'
  };

  Alba.benefitsData = benefitsData;
  if (typeof module !== 'undefined' && module.exports) module.exports = benefitsData;
})(typeof window !== 'undefined' ? window : globalThis);
