/* 설정 탭: 알바처 등록·수정, 요율·반올림, 내보내기/가져오기 */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }
  function U() { return Alba.payroll.util; }

  var PALETTE = [['#e11d48', '빨강'], ['#ea580c', '주황'], ['#ca8a04', '노랑'], ['#16a34a', '초록'], ['#0891b2', '청록'], ['#2563eb', '파랑'], ['#7c3aed', '보라'], ['#db2777', '분홍']];
  var TYPES = ['biz33', 'daily', 'insured', 'none'];

  // ---------- 알바처 ----------
  function openJobForm(job) {
    var editing = !!job;
    ui().sheet(editing ? '알바처 수정' : '알바처 추가', function (body, close) {
      var name = h('input', { type: 'text', maxlength: '20', autocomplete: 'off', value: editing ? job.name : '' });
      var wage = ui().amountInput(editing ? job.hourlyWage : '');
      var payDay = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: editing ? String(job.payDay) : '10' });
      var color = editing ? job.color : PALETTE[0][0], type = editing ? job.incomeType : 'biz33';
      var fName = ui().field('알바처 이름 (1~20자)', name, { hint: '주민등록번호·계좌번호·비밀번호는 입력하지 마세요.' });
      var fWage = ui().field('시급', wage, { unit: '원' });
      var fPay = ui().field('급여 지급일 (매달)', payDay, { unit: '일', hint: '1~31 사이의 숫자. 달력에 표시만 해요.' });
      body.appendChild(fName); body.appendChild(fWage); body.appendChild(fPay);

      var pal = h('div', { class: 'palette', role: 'group', 'aria-label': '색 고르기' });
      function drawPal() {
        ui().clear(pal);
        PALETTE.forEach(function (p) {
          pal.appendChild(h('button', {
            type: 'button', style: { background: p[0] }, 'aria-label': p[1], 'aria-pressed': p[0] === color ? 'true' : 'false', text: p[0] === color ? '✓' : '',
            onclick: function () { color = p[0]; drawPal(); }
          }));
        });
      }
      drawPal();
      body.appendChild(h('div', { class: 'field' }, h('div', { class: 'label-strong', text: '색 (캘린더 점 색)' }), pal));

      var fs = h('fieldset', {}, h('legend', { text: '소득 유형 (세금 계산 방식이 달라져요)' }));
      var radios = [];
      function sel() { radios.forEach(function (r) { r.lab.className = 'choice' + (r.inp.checked ? ' sel' : ''); }); }
      TYPES.forEach(function (t) {
        var inp = h('input', { type: 'radio', name: 'incomeType', value: t, checked: t === type, id: 'type-' + t, 'aria-label': ui().TYPE_LABEL[t] });
        inp.addEventListener('change', function () { if (inp.checked) type = t; sel(); });
        var lab = h('label', { class: 'choice', for: 'type-' + t }, inp, h('span', {}, h('span', { class: 't', text: ui().TYPE_LABEL[t] }), h('div', { class: 'small muted', text: ui().TYPE_DESC[t].split(': ')[1] || ui().TYPE_DESC[t] })));
        radios.push({ inp: inp, lab: lab }); fs.appendChild(lab);
      });
      sel();
      fs.appendChild(h('div', { class: 'notice', text: '모르겠다면: 급여명세서나 근로계약서에서 \'3.3%\', \'4대보험\'이 있는지 확인하세요.' }));
      body.appendChild(fs);
      if (editing) body.appendChild(h('div', { class: 'notice warn', text: '소득 유형을 바꾸면 지난 달 계산도 함께 바뀌어요. (요율을 바꿀 때도 마찬가지예요)' }));

      // 추가 보험료(직접 입력): 앱이 모르는 공제를 사용자가 직접 적어요. 요율을 앱이 정해 주지 않아요.
      var extraRows = (editing && Array.isArray(job.extraDeductions) ? job.extraDeductions : []).map(function (x) {
        return { id: x.id, label: x.label || '', mode: x.mode === 'fixed' ? 'fixed' : 'rate', value: x.value == null ? '' : String(x.value) };
      });
      var extraBox = h('div', { class: 'extrabox' });
      var extraErr = h('div', { class: 'err', role: 'alert' });
      function drawExtras() {
        ui().clear(extraBox);
        extraRows.forEach(function (row, i) {
          var lab = h('input', { type: 'text', maxlength: '20', autocomplete: 'off', value: row.label, 'aria-label': '추가 보험료 ' + (i + 1) + ' 이름', placeholder: '예: 고용보험' });
          var mode = h('select', { 'aria-label': '추가 보험료 ' + (i + 1) + ' 방식' }, h('option', { value: 'rate', text: '퍼센트(%)' }), h('option', { value: 'fixed', text: '매달 금액(원)' }));
          mode.value = row.mode;
          var val = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: row.value, 'aria-label': '추가 보험료 ' + (i + 1) + ' 값', placeholder: row.mode === 'rate' ? '예: 0.9' : '예: 5000' });
          lab.addEventListener('input', function () { row.label = lab.value; });
          val.addEventListener('input', function () { row.value = val.value; });
          mode.addEventListener('change', function () { row.mode = mode.value; val.placeholder = row.mode === 'rate' ? '예: 0.9' : '예: 5000'; });
          extraBox.appendChild(h('div', { class: 'extrarow' }, lab, mode, val,
            h('button', { type: 'button', class: 'btn ghost small', text: '지우기', 'aria-label': '추가 보험료 ' + (i + 1) + ' 지우기', onclick: function () { extraRows.splice(i, 1); drawExtras(); } })));
        });
        extraBox.appendChild(h('button', {
          type: 'button', class: 'btn secondary small', text: '추가 보험료 항목 추가', disabled: extraRows.length >= Alba.extras.MAX_EXTRAS,
          onclick: function () { extraRows.push({ id: null, label: '', mode: 'rate', value: '' }); drawExtras(); }
        }));
      }
      drawExtras();
      var fsx = h('fieldset', {}, h('legend', { text: '추가로 빠지는 보험료 (직접 입력, 선택)' }),
        h('p', { class: 'small muted', text: '예: 3.3%인데 고용보험이 따로 빠지거나, 국민연금 고지서를 따로 받는 경우예요. 앱은 요율을 알지 못해서 여기에 적은 값을 그대로 계산하고 "사용자 입력"으로 표시해요. 최대 ' + Alba.extras.MAX_EXTRAS + '개. 퍼센트는 월 세전 금액에 곱하고 원 단위는 버려요.' }),
        extraBox, extraErr);
      body.appendChild(fsx);

      var applyOld = h('input', { type: 'checkbox', id: 'apply-old' });
      if (editing) {
        body.appendChild(h('label', { class: 'choice', for: 'apply-old' }, applyOld, h('span', {}, h('span', { class: 't', text: '이전 근무에도 새 시급 적용' }),
          h('div', { class: 'small muted', text: '끄면 이미 등록한 근무는 등록 당시 시급으로 계산돼요. (기본: 꺼짐)' }))));
      }
      var fType = h('div', { class: 'err', role: 'alert' });
      body.appendChild(fType);

      body.appendChild(h('div', { class: 'btn-row' },
        h('button', {
          type: 'button', class: 'btn', text: '저장', onclick: function () {
            var ok = true; fName.setError(''); fWage.setError(''); fPay.setError('');
            var n = name.value.trim();
            if (n.length < 1 || n.length > 20) { fName.setError('이름은 1~20자로 적어 주세요.'); ok = false; }
            var w = ui().parseAmount(wage.value); if (!w.ok) { fWage.setError(w.text); ok = false; }
            var ps = payDay.value.replace(/\s/g, ''), pd = Number(ps);
            if (!/^\d+$/.test(ps) || pd < 1 || pd > 31) { fPay.setError('1~31 사이의 숫자로 입력해 주세요.'); ok = false; }
            // 추가 보험료: 완전히 빈 줄은 건너뛰고, 나머지는 검증해서 첫 오류를 칸 아래에 보여요
            extraErr.textContent = '';
            var extras = [];
            extraRows.forEach(function (row, i) {
              if (!row.label.trim() && !String(row.value).trim()) return;
              var cand = { label: row.label, mode: row.mode, value: row.value };
              var vr = Alba.extras.validateExtra(cand);
              if (!vr.ok) { if (!extraErr.textContent) extraErr.textContent = (i + 1) + '번째 항목: ' + vr.text; ok = false; return; }
              extras.push({
                id: row.id || Alba.store.uid(), label: row.label.trim(), mode: row.mode,
                value: row.mode === 'rate' ? Number(String(row.value).trim()) : Number(String(row.value).replace(/,/g, '').trim())
              });
            });
            if (!ok) return;
            var wageChanged = editing && job.hourlyWage !== w.value;
            var doOld = editing && applyOld.checked && wageChanged;
            if (doOld && !ui().confirm('이 알바처의 이전 근무 금액이 모두 새 시급(' + ui().won(w.value) + ')으로 바뀌어요. 계속할까요?')) return;
            var obj = Object.assign({}, job || {}, { name: n, hourlyWage: w.value, incomeType: type, payDay: pd, color: color, extraDeductions: extras });
            var r = Alba.store.upsert('jobs', obj);
            if (!r.ok) { ui().showError(r); return; }
            if (doOld) {
              var list = Alba.store.getAll('shifts').filter(function (s) { return s.jobId === job.id; });
              for (var i = 0; i < list.length; i++) {
                var rr = Alba.store.upsert('shifts', Object.assign({}, list[i], { wageSnapshot: w.value }));
                if (!rr.ok) { ui().showError(rr); return; }
              }
            }
            ui().toast('저장했어요.'); close();
          }
        }),
        h('button', { type: 'button', class: 'btn ghost', text: '취소', onclick: close })));
    });
  }

  function deleteJob(job) {
    var count = Alba.store.getAll('shifts').filter(function (s) { return s.jobId === job.id; }).length;
    var msg = count ? '"' + job.name + '"의 근무기록 ' + count + '건도 함께 삭제됩니다. 되돌릴 수 없어요. 삭제할까요?' : '"' + job.name + '" 알바처를 삭제할까요? 되돌릴 수 없어요.';
    if (!ui().confirm(msg)) return;
    var r = Alba.store.remove('jobs', job.id, { cascade: count > 0 });
    if (!r.ok) { ui().showError(r); return; }
    ui().toast('삭제했어요.');
  }

  function jobsCard(data) {
    var card = h('section', { class: 'card', 'aria-label': '알바처' }, h('h2', { text: '알바처' }));
    if (!data.jobs.length) card.appendChild(h('p', { class: 'muted', text: '아직 등록한 알바처가 없어요. 아래 버튼으로 첫 알바처를 추가해 보세요.' }));
    data.jobs.forEach(function (j) {
      card.appendChild(h('div', { class: 'item' },
        h('div', { class: 'row' }, ui().chip(j.color, j.name), h('span', { class: 't grow wrap-text', text: j.name }), ui().typeBadge(j.incomeType)),
        h('div', { class: 'small muted', text: '시급 ' + ui().won(j.hourlyWage) + ' · 매달 ' + j.payDay + '일 지급' + (Array.isArray(j.extraDeductions) && j.extraDeductions.length ? ' · 추가 보험료 ' + j.extraDeductions.length + '개(직접 입력)' : '') }),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn secondary small', text: '수정', 'aria-label': j.name + ' 수정', onclick: function () { openJobForm(j); } }),
          h('button', { type: 'button', class: 'btn danger small', text: '삭제', 'aria-label': j.name + ' 삭제', onclick: function () { deleteJob(j); } }))));
    });
    card.appendChild(h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', text: '알바처 추가', onclick: function () { openJobForm(null); } })));
    return card;
  }

  // ---------- 용돈 (알바처와 별개인 소득원, 세금 계산 대상 아님) ----------
  var WEEK_FULL = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

  function saveAllowanceList(list, fields, close) {
    var r = Alba.store.setAllowances(list);
    if (!r.ok) {
      var f = r.error && fields && fields[r.error.field];
      if (f) f.setError(r.error.text); else ui().showError(r);
      return false;
    }
    ui().toast('저장했어요.'); if (close) close();
    return true;
  }

  function openAllowanceForm(item) {
    var editing = !!item;
    ui().sheet(editing ? '용돈 수정' : '용돈 추가', function (body, close) {
      var name = h('input', { type: 'text', maxlength: '20', autocomplete: 'off', value: editing ? item.name : '용돈' });
      var amount = ui().amountInput(editing ? item.amount : '');
      var cycle = h('select', {}, h('option', { value: 'monthly', text: '매월' }), h('option', { value: 'weekly', text: '매주' }), h('option', { value: 'once', text: '한 번만' }));
      cycle.value = editing ? item.cycle : 'monthly';
      var day = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: editing && item.day ? String(item.day) : '5' });
      var weekday = h('select', {}, WEEK_FULL.map(function (w, i) { return h('option', { value: String(i), text: w }); }));
      weekday.value = String(editing && item.weekday != null ? item.weekday : 1);
      var date = h('input', { type: 'date', value: editing && item.date ? item.date : U().todayStr() });
      var fName = ui().field('이름 (1~20자)', name, { hint: '주민등록번호·계좌번호는 입력하지 마세요.' });
      var fAmt = ui().field('금액', amount, { unit: '원' });
      var fCycle = ui().field('받는 주기', cycle);
      var fDay = ui().field('받는 날 (매월)', day, { unit: '일', hint: '31일처럼 없는 달이 있으면 그 달의 마지막 날로 계산해요.' });
      var fWeek = ui().field('받는 요일 (매주)', weekday);
      var fDate = ui().field('받는 날짜 (한 번만)', date);
      var active = h('input', { type: 'checkbox', id: 'al-active', checked: !editing || item.active !== false });
      function sync() { fDay.hidden = cycle.value !== 'monthly'; fWeek.hidden = cycle.value !== 'weekly'; fDate.hidden = cycle.value !== 'once'; }
      cycle.addEventListener('change', sync); sync();
      [fName, fAmt, fCycle, fDay, fWeek, fDate].forEach(function (f) { body.appendChild(f); });
      body.appendChild(h('label', { class: 'choice', for: 'al-active' }, active, h('span', {}, h('span', { class: 't', text: '받고 있어요' }),
        h('div', { class: 'small muted', text: '끄면 "쉬는 중"이라 받은 돈에 들어가지 않아요. 안 받는 달에 꺼 주세요.' }))));
      body.appendChild(h('div', { class: 'notice', text: '용돈은 세금 계산에 넣지 않아요(법적 판단은 아니에요). 오늘까지 들어온 용돈만 "받은 돈"에 합쳐져요.' }));
      body.appendChild(h('div', { class: 'btn-row' },
        h('button', {
          type: 'button', class: 'btn', text: '저장', onclick: function () {
            [fName, fAmt, fDay, fWeek, fDate].forEach(function (f) { f.setError(''); });
            var a = ui().parseAmount(amount.value);
            if (!a.ok) { fAmt.setError(a.text); return; }
            var ds = day.value.replace(/\s/g, '');
            var obj = { id: editing ? item.id : undefined, name: name.value, amount: a.value, cycle: cycle.value, active: active.checked };
            if (cycle.value === 'monthly') { if (!/^\d+$/.test(ds)) { fDay.setError('1~31 사이의 숫자로 입력해 주세요.'); return; } obj.day = Number(ds); }
            if (cycle.value === 'weekly') obj.weekday = Number(weekday.value);
            if (cycle.value === 'once') obj.date = date.value;
            var list = Alba.store.getAllowances();
            if (editing) list = list.map(function (x) { return x.id === item.id ? obj : x; }); else list.push(obj);
            saveAllowanceList(list, { name: fName, amount: fAmt, day: fDay, weekday: fWeek, date: fDate }, close);
          }
        }),
        h('button', { type: 'button', class: 'btn ghost', text: '취소', onclick: close })));
    });
  }

  function allowanceCard() {
    var list = Alba.store.getAllowances();
    var card = h('section', { class: 'card', 'aria-label': '용돈' }, h('h2', { text: '용돈' }));
    card.appendChild(h('p', { class: 'small muted', text: '알바와 함께 쓸 수 있어요(학생이 아니어도 돼요). 시급·근무 기록 없이 금액과 받는 날만 적으면 "받은 돈"에 합쳐져요. 세금 계산·혜택 판정의 소득에는 넣지 않아요.' }));
    if (!list.length) card.appendChild(h('p', { class: 'muted', text: '아직 등록한 용돈이 없어요. 부모님께 받는 용돈이나 정기적으로 받는 돈을 적어 보세요.' }));
    list.forEach(function (a) {
      card.appendChild(h('div', { class: 'item' },
        h('div', { class: 'row between' }, h('span', { class: 't wrap-text', text: a.name }), h('span', { class: 't', text: ui().won(a.amount) })),
        h('div', { class: 'small muted', text: Alba.allowance.cycleText(a) + (a.active === false ? ' · 쉬는 중(받은 돈에 안 들어가요)' : '') }),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn secondary small', text: '수정', 'aria-label': a.name + ' 수정', onclick: function () { openAllowanceForm(a); } }),
          h('button', {
            type: 'button', class: 'btn secondary small', text: a.active === false ? '다시 받기' : '쉬기', 'aria-label': a.name + (a.active === false ? ' 다시 받기' : ' 쉬기'),
            onclick: function () { saveAllowanceList(list.map(function (x) { return x.id === a.id ? Object.assign({}, x, { active: x.active === false }) : x; })); }
          }),
          h('button', {
            type: 'button', class: 'btn danger small', text: '삭제', 'aria-label': a.name + ' 삭제',
            onclick: function () { if (!ui().confirm('"' + a.name + '" 용돈을 삭제할까요? 되돌릴 수 없어요.')) return; saveAllowanceList(list.filter(function (x) { return x.id !== a.id; })); }
          }))));
    });
    card.appendChild(h('div', { class: 'btn-row' }, h('button', {
      type: 'button', class: 'btn', text: '용돈 추가', disabled: list.length >= Alba.allowance.MAX_ALLOWANCES, onclick: function () { openAllowanceForm(null); }
    })));
    return card;
  }

  // ---------- 요율 ----------
  function getPath(obj, path) { return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj); }
  function setPath(obj, path, val) {
    var ks = path.split('.'); var o = obj;
    for (var i = 0; i < ks.length - 1; i++) { o[ks[i]] = o[ks[i]] || {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = val;
  }
  // 화면에 보이는 이름·도움말만 쉬운 말로 보강(rates.js 값은 그대로 읽기만 해요)
  var FIELD_TEXT = {
    'biz33.incomeTax': { label: '3.3% 떼는 알바 소득세율', help: '소득세 3% (지방소득세 0.3%는 아래 칸에서 따로 → 합쳐서 3.3%). 여기에는 3을 넣어요. 3.3을 넣지 마세요.' },
    'localOfIncomeTax': { label: '지방소득세율(소득세 기준)', help: '소득세의 10%예요. 소득세 3%의 10%가 0.3%라서, 합치면 3.3%가 돼요.' },
    'daily.employment': { help: '지금은 0%로 둬요(부과 여부 미확인)' },
    'insured.incomeTaxRate': { help: '간이세액표(월급 구간별 소득세 표)는 아직 없어요. 비워 두면 미반영' }
  };
  function unitOf(f) { return f.type === 'rate' ? '%' : f.type === 'hours' ? '시간' : '원'; }

  function ratesCard(data) {
    var R = Alba.rates, cur = R.resolve(data.settings), def = R.resolve({});
    var card = h('details', { class: 'card' }, h('summary', {}, h('h2', { text: '요율 수정' })));
    card.appendChild(h('div', { class: 'notice warn strong', text: '요율은 해마다 바뀌어요. 국세청 홈택스·국민연금공단에서 확인하세요.' }));
    card.appendChild(h('p', { class: 'small muted', text: '기준연도 ' + R.defaults.baseYear + ' · 기본값 버전 ' + R.defaults.version + ' · 바꾸면 지난 달 계산도 함께 바뀌어요.' }));
    var inputs = [];
    R.fields.forEach(function (f) {
      var v = getPath(cur.rates, f.path), dv = getPath(def.rates, f.path);
      var shown = v == null ? '' : (f.type === 'rate' ? R.rateToPercent(v) : String(v));
      var inp = h('input', { type: 'text', inputmode: f.type === 'rate' ? 'decimal' : 'numeric', autocomplete: 'off', value: shown });
      var ft = FIELD_TEXT[f.path] || {};
      var hint = (ft.help || f.help || '') + (f.nullable ? ' (비우면 미반영)' : '') + (f.type === 'rate' ? ' 소수 셋째 자리까지 쓸 수 있어요.' : '');
      var fld = ui().field(ft.label || f.label, inp, { unit: unitOf(f), hint: hint.trim() });
      if (v !== dv) fld.insertBefore(h('div', {}, ui().badge('수정됨', 'mod'), ' ', h('span', { class: 'small muted', text: '기본값은 ' + (dv == null ? '미반영' : (f.type === 'rate' ? R.rateToPercent(dv) + '%' : dv + unitOf(f))) })), fld.firstChild.nextSibling);
      inputs.push({ f: f, inp: inp, fld: fld, def: dv });
      card.appendChild(fld);
    });
    var gen = h('div', { class: 'err', role: 'alert' });
    card.appendChild(gen);
    card.appendChild(h('div', { class: 'btn-row' },
      h('button', {
        type: 'button', class: 'btn', text: '요율 저장', onclick: function () {
          var ok = true, over = {}; gen.textContent = '';
          inputs.forEach(function (it) {
            it.fld.setError('');
            var s = it.inp.value.trim().replace(/,/g, ''), val;
            if (s === '') {
              if (it.f.nullable) val = null; else { it.fld.setError('비워 둘 수 없어요.'); ok = false; return; }
            } else if (it.f.type === 'rate') {
              val = R.percentToRate(s);
              if (val === undefined) { it.fld.setError('0 이상의 숫자로, 소수 셋째 자리까지만 입력해 주세요. 예: 4.75'); ok = false; return; }
            } else {
              if (!/^\d+$/.test(s)) { it.fld.setError('0 이상의 정수로 입력해 주세요.'); ok = false; return; }
              val = Number(s);
            }
            if (val !== it.def) setPath(over, it.f.path, val);
          });
          if (!ok) { gen.textContent = '입력을 다시 확인해 주세요.'; ui().clearToast(); return; }
          var st = Alba.store.getSettings();
          var v = R.validate({ rates: over, rounding: st.rounding });
          if (!v.ok) {
            v.errors.forEach(function (e) {
              var hit = inputs.filter(function (it) { var p = String(e.path || ''); return p === it.f.path || p === 'rates.' + it.f.path || p.slice(-it.f.path.length) === it.f.path; })[0];
              if (hit) hit.fld.setError(e.text); else gen.textContent = (gen.textContent ? gen.textContent + ' ' : '') + e.text;
            });
            ui().clearToast();
            return;
          }
          var r = Alba.store.setSettings({ rates: over, rounding: st.rounding });
          if (!r.ok) { ui().showError(r); return; }
          ui().toast('요율을 저장했어요.');
        }
      }),
      h('button', {
        type: 'button', class: 'btn ghost', text: '기본값으로 되돌리기', onclick: function () {
          if (!ui().confirm('요율을 모두 기본값으로 되돌릴까요? 지난 달 계산도 함께 바뀌어요.')) return;
          var st = Alba.store.getSettings();
          var r = Alba.store.setSettings({ rates: {}, rounding: st.rounding });
          if (!r.ok) ui().showError(r); else ui().toast('기본값으로 되돌렸어요.');
        }
      })));
    return card;
  }

  // ---------- 반올림 ----------
  function roundingCard(data) {
    var R = Alba.rates, cur = R.resolve(data.settings).rounding, def = R.defaultRounding;
    var card = h('details', { class: 'card' }, h('summary', {}, h('h2', { text: '반올림 수정' })));
    card.appendChild(h('p', { class: 'small muted', text: '내 급여명세서와 비교해서 맞춰 보세요. 항목마다 한 번만 반올림해요.' }));
    var rows = [];
    R.roundingFields.forEach(function (f) {
      var c = cur[f.key] || def[f.key], d = def[f.key];
      var mode = h('select', {}, h('option', { value: 'round', text: '반올림' }), h('option', { value: 'floor', text: '버림' }));
      var unit = h('select', {}, h('option', { value: '1', text: '1원 단위' }), h('option', { value: '10', text: '10원 단위' }));
      mode.value = c.mode; unit.value = String(c.unit);
      var changed = c.mode !== d.mode || c.unit !== d.unit;
      card.appendChild(h('div', { class: 'field' },
        h('div', { class: 'label-strong' }, f.label, ' ', changed ? ui().badge('수정됨', 'mod') : null),
        h('div', { class: 'row' },
          h('div', { class: 'grow' }, h('label', { class: 'small muted', for: (mode.id = 'rm-' + f.key), text: f.label + ' 방식' }), mode),
          h('div', { class: 'grow' }, h('label', { class: 'small muted', for: (unit.id = 'ru-' + f.key), text: f.label + ' 단위' }), unit))));
      rows.push({ key: f.key, mode: mode, unit: unit });
    });
    card.appendChild(h('div', { class: 'btn-row' },
      h('button', {
        type: 'button', class: 'btn', text: '반올림 저장', onclick: function () {
          var over = {};
          rows.forEach(function (r) {
            var m = r.mode.value, u = Number(r.unit.value), d = def[r.key];
            if (m !== d.mode || u !== d.unit) over[r.key] = { mode: m, unit: u };
          });
          var st = Alba.store.getSettings();
          var v = R.validate({ rates: st.rates, rounding: over });
          if (!v.ok) { ui().toast(v.errors[0].text, true); return; }
          var res = Alba.store.setSettings({ rates: st.rates, rounding: over });
          if (!res.ok) ui().showError(res); else ui().toast('반올림 설정을 저장했어요.');
        }
      }),
      h('button', {
        type: 'button', class: 'btn ghost', text: '기본값으로 되돌리기', onclick: function () {
          if (!ui().confirm('반올림을 모두 기본값(반올림·1원 단위)으로 되돌릴까요?')) return;
          var st = Alba.store.getSettings();
          var r = Alba.store.setSettings({ rates: st.rates, rounding: {} });
          if (!r.ok) ui().showError(r); else ui().toast('기본값으로 되돌렸어요.');
        }
      })));
    return card;
  }

  // ---------- 백업 ----------
  function backupCard() {
    var card = h('section', { class: 'card', 'aria-label': '백업' }, h('h2', { text: '내보내기 / 가져오기' }));
    card.appendChild(h('div', { class: 'notice strong', text: '이 앱의 데이터는 이 기기·이 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지니 가끔 내보내기로 백업하세요.' }));
    card.appendChild(h('p', { class: 'small', text: '내보내기 파일에 내 정보(거주지 등)가 포함돼요. 파일을 다른 사람에게 보낼 때 주의하세요.' }));
    card.appendChild(h('div', { class: 'btn-row' }, h('button', {
      type: 'button', class: 'btn', text: '데이터 내보내기', onclick: function () {
        ui().download('alba-ledger-' + U().todayStr() + '.json', Alba.store.exportJSON());
        ui().toast('파일로 저장했어요.');
      }
    })));
    var file = h('input', { type: 'file', accept: '.json,application/json', id: 'import-file' });
    var msg = h('div', { class: 'hint', 'aria-live': 'polite' });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; msg.textContent = '';
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        if (!ui().confirm('현재 데이터가 가져온 파일로 바뀝니다. (바꾸기 직전에 자동으로 백업해 둬요) 계속할까요?')) { file.value = ''; return; }
        var r = Alba.store.importJSON(String(reader.result));
        file.value = '';
        if (!r.ok) { msg.textContent = (r.error && r.error.text) || '가져오지 못했어요. 이 앱에서 내보낸 파일인지 확인해 주세요.'; ui().showError(r); return; }
        var c = r.counts || {};
        msg.textContent = '가져왔어요: 알바처 ' + c.jobs + '곳, 근무 ' + c.shifts + '건, 일정 ' + c.events + '건, 가계부 ' + c.txns + '건, 목표 ' + c.goals + '개';
        ui().toast('가져왔어요.');
      };
      reader.onerror = function () { msg.textContent = '파일을 읽지 못했어요.'; };
      reader.readAsText(f);
    });
    card.appendChild(ui().field('가져올 파일 선택 (.json)', file));
    card.appendChild(msg);
    return card;
  }

  // ---------- 화면 모양(테마) ----------
  function screenCard() {
    var cur = Alba.theme ? Alba.theme.get() : 'system';
    var card = h('section', { class: 'card', 'aria-label': '화면 모양' }, h('h2', { text: '화면 모양' }));
    card.appendChild(h('p', { class: 'small muted', text: '기기 설정을 따라가거나 밝게·어둡게 직접 고를 수 있어요. 위쪽 오른쪽 버튼으로도 바꿀 수 있어요.' }));
    var grp = h('div', { class: 'seg-group', role: 'group', 'aria-label': '테마 고르기' });
    [['system', '기기 설정 따라가기'], ['light', '밝게'], ['dark', '어둡게']].forEach(function (p) {
      grp.appendChild(h('button', { type: 'button', text: p[1], 'aria-pressed': cur === p[0] ? 'true' : 'false', onclick: function () { if (Alba.theme) Alba.theme.set(p[0]); ui().rerender(); } }));
    });
    card.appendChild(grp);
    return card;
  }

  function csvCard() {
    var card = h('section', { class: 'card', 'aria-label': '내역 파일 가져오기' }, h('h2', { text: '은행·카드 내역 파일 가져오기' }));
    card.appendChild(h('p', { class: 'small muted', text: '은행·카드 앱에서 내가 직접 내려받은 CSV 파일을 읽어서 지출·수입으로 넣어요. 계좌를 연결하지 않고, 파일은 이 기기 안에서만 읽어요.' }));
    card.appendChild(h('div', { class: 'btn-row' }, h('button', {
      type: 'button', class: 'btn secondary', text: '내역 파일(CSV) 가져오기', onclick: function () {
        if (Alba.views.importCsv) Alba.views.importCsv.open(); else ui().toast('이 기능을 불러오지 못했어요. 새로고침해 주세요.', true);
      }
    })));
    return card;
  }

  // ---------- 구역(접고 펴는 묶음). 화면이 다시 그려져도 열림 상태를 기억해요 ----------
  var openSecs = { 'sec-income': true };
  function sec(id, title, status, kids) {
    var d = h('details', { class: 'setsec', id: id },
      h('summary', {}, h('span', { class: 'sectitle', text: title }), h('span', { class: 'small muted secstatus', text: status })));
    if (openSecs[id]) d.setAttribute('open', '');
    d.addEventListener('toggle', function () { openSecs[id] = d.open; });
    kids.forEach(function (k) { d.appendChild(k); });
    return d;
  }
  function openSection(id) {
    openSecs[id] = true;
    var d = document.getElementById(id);
    if (!d) return;
    d.setAttribute('open', '');
    d.scrollIntoView({ block: 'start' });
    var s = d.querySelector('summary'); if (s) s.focus({ preventScroll: true });
  }

  function render(box) {
    var data = Alba.store.getData();
    var want = ui().state.section;
    if (ui().state.focus === 'profile') openSecs['sec-profile'] = true;   // 혜택 탭의 [내 정보 입력하기]
    if (want) openSecs[want] = true;

    var prof = Alba.store.getProfile();
    var sido = Alba.store.SIDO.filter(function (s) { return s.code === prof.sido; })[0];
    var themeNames = { system: '기기 설정 따라가기', light: '밝게', dark: '어둡게' };
    var allowances = Alba.store.getAllowances();

    box.appendChild(h('h1', { class: 'page-title', text: '설정' }));
    var chips = h('nav', { class: 'chipnav', 'aria-label': '설정 구역 바로가기' });
    [['sec-income', '알바·용돈'], ['sec-profile', '내 정보'], ['sec-screen', '화면'], ['sec-data', '데이터'], ['sec-advanced', '고급'], ['sec-privacy', '개인정보']].forEach(function (c) {
      chips.appendChild(h('button', { type: 'button', class: 'btn ghost small', text: c[1], onclick: function () { openSection(c[0]); } }));
    });
    box.appendChild(chips);

    box.appendChild(sec('sec-income', '알바·용돈', '알바처 ' + data.jobs.length + '곳 · 용돈 ' + allowances.length + '개', [jobsCard(data), allowanceCard()]));
    box.appendChild(sec('sec-profile', '내 정보 (혜택 추천용)', sido ? sido.short + ' · 입력됨' : '선택 안 함', [Alba.views.profile.card()]));
    box.appendChild(sec('sec-screen', '화면', themeNames[Alba.theme ? Alba.theme.get() : 'system'], [screenCard()]));
    box.appendChild(sec('sec-data', '데이터', '내보내기 · 가져오기', [backupCard(), csvCard()]));
    box.appendChild(sec('sec-advanced', '고급 (요율·반올림)', '잘 모르면 그대로 두세요', [ratesCard(data), roundingCard(data)]));
    box.appendChild(sec('sec-privacy', '개인정보 안내', '꼭 읽어 주세요', [h('section', { class: 'card' }, h('h2', { text: '개인정보 안내' }),
      h('p', { class: 'small', text: '메모와 이름 칸에 주민등록번호·계좌번호·비밀번호는 입력하지 마세요. 이 앱은 입력한 데이터를 서버로 보내지 않고, 데이터는 내 브라우저에만 저장돼요. 다만 글꼴을 구글 서버(Google Fonts)에서 불러오기 때문에 이 사이트에 접속하면 구글 서버에도 접속 기록이 남을 수 있어요.' }))]));

    if (want) {
      ui().state.section = null;
      setTimeout(function () { openSection(want); }, 0);
    }
  }

  Alba.views.settings = { render: render, openJobForm: openJobForm, openAllowanceForm: openAllowanceForm, openSection: openSection };
})(typeof window !== 'undefined' ? window : globalThis);
