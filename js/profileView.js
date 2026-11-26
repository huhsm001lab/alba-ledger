/* 내 정보 카드(설정 탭 맨 위). 값 검사는 Alba.store.setProfile 이 하고, 입력 항목·이유 문구는 Alba.benefits.PROFILE_FIELDS 를 그대로 써요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }

  var YESNO = [['true', '예'], ['false', '아니오'], ['null', '선택 안 함']];

  function toVal(s) { return s === 'true' ? true : (s === 'false' ? false : null); }
  function fromVal(v) { return v === true ? 'true' : (v === false ? 'false' : 'null'); }

  function card() {
    var prof = Alba.store.getProfile();
    var fields = Alba.benefits.PROFILE_FIELDS.filter(function (f) { return f.visible !== false; });
    var wrap = h('section', { class: 'card', id: 'profile-card', 'aria-label': '내 정보' }, h('h2', { text: '내 정보' }));
    wrap.appendChild(h('div', { class: 'notice' },
      h('p', { text: '모두 선택 입력이에요. 모르면 \'선택 안 함\'으로 두세요.' }),
      h('p', { text: '주민등록번호·계좌번호·상세 주소는 입력하지 마세요.' }),
      h('p', { class: 'strong', text: '이 정보는 이 기기·이 브라우저에만 저장돼요. 데이터 내보내기 파일에도 내 정보가 포함돼요.' })));

    var ctl = {};      // key -> { get(): 값, wrap, setError(text), focus() }
    var sigungWrap = null, sejongNote = null;
    var baseSido = prof.sido || null;   // 마지막으로 저장된 시·도
    var sigunguTouched = false;         // 시·도를 바꾼 뒤 시·군·구 칸을 직접 건드렸는지

    fields.forEach(function (f) {
      var id = 'pf-' + f.key, errEl = h('div', { class: 'err', id: id + '-err', role: 'alert' });
      var reason = h('div', { class: 'hint', id: id + '-why', text: f.reason });
      var help = f.help ? h('div', { class: 'hint', text: f.help }) : null;
      var box = h('div', { class: 'field' });
      var c = {};
      if (f.type === 'sido') {
        var sel = h('select', { id: id, 'aria-describedby': id + '-why ' + id + '-err' }, h('option', { value: '', text: '선택 안 함' }));
        Alba.store.SIDO.forEach(function (s) { sel.appendChild(h('option', { value: s.code, text: s.name })); });
        sel.value = prof.sido || '';
        box.appendChild(h('label', { for: id, text: f.label })); box.appendChild(sel);
        c.get = function () { return sel.value || null; };
        c.input = sel;
        sel.addEventListener('change', function () {
          if (ctl.sigungu && ctl.sigungu.input) { ctl.sigungu.input.value = ''; ctl.sigungu.setError(''); }
          sigunguTouched = false;
          syncSigungu();
        });
      } else if (f.type === 'sigungu') {
        var inp = h('input', { type: 'text', id: id, maxlength: '30', autocomplete: 'off', value: prof.sigungu || '', 'aria-describedby': id + '-why ' + id + '-err' });
        box.appendChild(h('label', { for: id, text: f.label }));
        box.appendChild(h('div', { class: 'hint', text: '상세 주소(동·번지·건물)는 입력하지 마세요.' }));
        box.appendChild(inp);
        c.get = function () { var t = inp.value.trim(); return t === '' ? null : t; };
        inp.addEventListener('input', function () { sigunguTouched = true; });
        c.input = inp; sigungWrap = box;
      } else if (f.type === 'choice') {
        var cs = h('select', { id: id, 'aria-describedby': id + '-why ' + id + '-err' }, h('option', { value: '', text: '선택 안 함' }));
        Alba.store.AGE_BANDS.forEach(function (a) { cs.appendChild(h('option', { value: a.value, text: a.label })); });
        cs.value = prof[f.key] || '';
        box.appendChild(h('label', { for: id, text: f.label })); box.appendChild(cs);
        c.get = function () { return cs.value || null; };
        c.input = cs;
      } else {   // yesno
        var fs = h('fieldset', { 'aria-describedby': id + '-why ' + id + '-err' }, h('legend', { text: f.label }));
        if (help) fs.appendChild(help);
        var cur = fromVal(prof[f.key]), radios = [], row = h('div', { class: 'yn-row' });
        YESNO.forEach(function (o) {
          var rid = id + '-' + o[0];
          var r = h('input', { type: 'radio', name: id, id: rid, value: o[0], checked: o[0] === cur, 'aria-label': o[1] });
          radios.push(r);
          row.appendChild(h('label', { class: 'yn', for: rid }, r, h('span', { text: o[1] })));
        });
        fs.appendChild(row);
        box.appendChild(fs);
        help = null;
        c.get = function () { var on = radios.filter(function (r) { return r.checked; })[0]; return toVal(on ? on.value : 'null'); };
        c.input = radios[0];
      }
      if (help) box.appendChild(help);
      box.appendChild(reason); box.appendChild(errEl);
      c.wrap = box;
      c.setError = function (t) {
        errEl.textContent = t || '';
        if (c.input) { if (t) c.input.setAttribute('aria-invalid', 'true'); else c.input.removeAttribute('aria-invalid'); }
      };
      ctl[f.key] = c;
      wrap.appendChild(box);
    });

    function syncSigungu() {     // 시·도가 없거나 세종이면 시·군·구 칸을 숨김(값은 저장 때 null)
      if (!sigungWrap || !ctl.sido) return;
      var sj = (ctl.sido.get() === 'sejong');
      sigungWrap.hidden = sj;
      if (sejongNote) sejongNote.hidden = !sj;
    }
    if (sigungWrap) {
      sejongNote = h('div', { class: 'hint', id: 'pf-sejong-note', role: 'status', text: '세종은 시·군·구 입력이 필요 없어요.' });
      wrap.insertBefore(sejongNote, sigungWrap.nextSibling);
    }
    syncSigungu();

    var general = h('div', { class: 'err', role: 'alert' });
    wrap.appendChild(general);
    wrap.appendChild(h('div', { class: 'btn-row' },
      h('button', {
        type: 'button', class: 'btn', text: '저장', onclick: function () {
          var patch = {};
          general.textContent = '';
          Object.keys(ctl).forEach(function (k) { ctl[k].setError(''); patch[k] = ctl[k].get(); });
          if (ctl.sigungu && ctl.sido) {
            var sd = ctl.sido.get();
            if (sd === 'sejong') patch.sigungu = null;                                  // 세종은 시·군·구 없음
            else if (sd !== baseSido && !sigunguTouched) delete patch.sigungu;          // 시·도만 바꿨으면 store가 초기화
          }
          var r = Alba.store.setProfile(patch);
          if (!r.ok) {
            var e = r.error || {};
            if (e.field && ctl[e.field]) { ctl[e.field].setError(e.text); if (ctl[e.field].input) ctl[e.field].input.focus(); ui().clearToast(); }
            else ui().showError(r);
            return;
          }
          baseSido = ctl.sido ? ctl.sido.get() : baseSido;
          sigunguTouched = false;
          ui().toast('저장했어요.');
        }
      }),
      h('button', {
        type: 'button', class: 'btn danger', text: '내 정보 지우기', onclick: function () {
          if (!ui().confirm('내 정보(거주지·프로필)와 숨긴 일정 설정만 지워요. 알바처·근무·가계부 기록은 그대로 남아요. 되돌릴 수 없어요.')) return;
          var r = Alba.store.clearProfile();
          if (!r.ok) { ui().showError(r); return; }
          ui().toast('내 정보를 지웠어요.');
        }
      })));

    // 혜택 탭에서 [내 정보 입력하기]로 온 경우: 이 카드로 스크롤
    if (ui().state.focus === 'profile') {
      ui().state.focus = null;
      setTimeout(function () {
        try { wrap.scrollIntoView({ block: 'start' }); } catch (e) { /* 무시 */ }
        var first = fields.length && ctl[fields[0].key] && ctl[fields[0].key].input;
        if (first) first.focus({ preventScroll: true });
      }, 0);
    }
    return wrap;
  }

  Alba.views.profile = { card: card };
})(typeof window !== 'undefined' ? window : globalThis);
