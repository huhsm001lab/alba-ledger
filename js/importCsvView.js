/* 내역 파일(CSV) 가져오기 화면 (Alba.views.importCsv.open())
   파일은 이 기기 안에서만 읽어요. 미리보기에서 가져올 줄과 카테고리를 고른 뒤에만 저장해요. */
(function (root) {
  'use strict';
  var Alba = root.Alba = root.Alba || {};
  Alba.views = Alba.views || {};
  if (typeof document === 'undefined') return;

  function ui() { return Alba.ui; }
  function h() { return Alba.ui.h.apply(null, arguments); }

  function open() {
    ui().sheet('은행·카드 내역 파일(CSV) 가져오기', function (body, close) {
      body.appendChild(h('div', { class: 'notice', text: '은행·카드 앱에서 내가 직접 내려받은 CSV 파일을 읽어요. 파일은 이 기기 안에서만 읽고 서버로 보내지 않아요. 계좌번호·잔액·승인번호 칸은 읽지 않고, 가게 이름 속 긴 숫자는 지워요. 엑셀(.xlsx)은 엑셀에서 "CSV로 저장"한 뒤 골라 주세요.' }));
      var file = h('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', id: 'csv-file' });
      var msg = h('div', { class: 'hint', role: 'status', 'aria-live': 'polite' });
      var out = h('div', { class: 'csvout' });
      body.appendChild(ui().field('파일 고르기 (.csv)', file));
      body.appendChild(msg); body.appendChild(out);

      var text = null, mode = 'auto';

      function renderPreview() {
        ui().clear(out); msg.textContent = '';
        var res = Alba.importCsv.parseFile(text, Alba.store.getAll('txns'), { mode: mode });
        if (!res.ok) { msg.textContent = res.text; return; }
        var rows = res.items.map(function (it) { return { it: it, on: !it.duplicate, category: it.category }; });
        var dups = res.items.filter(function (i) { return i.duplicate; }).length;

        if (res.amountOnly) {
          var sel = h('select', { 'aria-label': '금액만 있는 파일을 어떻게 볼까요' }, h('option', { value: 'auto', text: '지출로 볼게요(카드 내역)' }), h('option', { value: 'income', text: '전부 수입으로 볼게요' }));
          sel.value = mode;
          sel.addEventListener('change', function () { mode = sel.value; renderPreview(); });
          out.appendChild(ui().field('금액 칸이 하나뿐인 파일이에요', sel));
        }
        out.appendChild(h('p', { class: 'small', text: res.items.length + '건을 찾았어요' + (dups ? ' · 이미 있는 것 ' + dups + '건은 기본으로 뺐어요' : '') + (res.skipped.length ? ' · 건너뛴 줄 ' + res.skipped.length + '건' : '') + '.' }));
        if (res.truncated) out.appendChild(h('div', { class: 'notice warn', text: '한 번에 ' + Alba.importCsv.MAX_ROWS + '건까지만 보여요. 나머지는 파일을 나눠서 다시 가져와 주세요.' }));
        if (res.skipped.length) {
          out.appendChild(h('details', { class: 'chart-details' }, h('summary', { text: '건너뛴 줄 보기(' + res.skipped.length + ')' }),
            h('ul', { class: 'plain' }, res.skipped.slice(0, 20).map(function (s) { return h('li', { class: 'small', text: s.line + '번째 줄: ' + s.reason }); }))));
        }
        if (!rows.length) { out.appendChild(h('p', { class: 'empty', text: '가져올 내역이 없어요.' })); return; }

        var btn = h('button', { type: 'button', class: 'btn block', onclick: doImport });
        function refresh() {
          var n = rows.filter(function (r) { return r.on; }).length;
          btn.textContent = '선택한 ' + n + '건 가져오기'; btn.disabled = n === 0;
        }
        var list = h('div', { class: 'csvlist' });
        rows.forEach(function (r, i) {
          var it = r.it, id = 'csvrow-' + i;
          var cb = h('input', { type: 'checkbox', id: id, checked: r.on, 'aria-label': it.date + ' ' + (it.memo || '내용 없음') + ' ' + ui().won(it.amount) });
          cb.addEventListener('change', function () { r.on = cb.checked; refresh(); });
          var catSel = h('select', { 'aria-label': (it.memo || '이 내역') + ' 카테고리' });
          (it.kind === 'expense' ? Alba.categories.EXPENSE : Alba.categories.INCOME).forEach(function (c) { catSel.appendChild(h('option', { value: c, text: c })); });
          catSel.value = r.category;
          catSel.addEventListener('change', function () { r.category = catSel.value; });
          list.appendChild(h('div', { class: 'csvrow' + (it.duplicate ? ' dup' : '') },
            h('div', { class: 'row' }, cb,
              h('label', { for: id, class: 'grow wrap-text' }, h('span', { class: 't', text: it.memo || '(내용 없음)' }), h('div', { class: 'small muted', text: it.date })),
              h('span', { class: 't amt', text: (it.kind === 'income' ? '+' : '−') + ui().won(it.amount) })),
            h('div', { class: 'row' }, catSel,
              it.duplicate ? ui().badge('이미 있어요') : (it.repeatInFile ? ui().badge('같은 줄이 또 있어요') : null))));
        });
        out.appendChild(list); out.appendChild(btn); refresh();

        function doImport() {
          var chosen = rows.filter(function (r) { return r.on; });
          if (!chosen.length) return;
          var done = 0, lastYm = null;
          for (var i = 0; i < chosen.length; i++) {
            var it = chosen[i].it;
            var r = Alba.store.upsert('txns', { date: it.date, kind: it.kind, category: chosen[i].category, amount: it.amount, memo: it.memo, ref: '', source: 'import' });
            if (!r.ok) { ui().showError(r); if (done) ui().toast(done + '건까지 가져왔어요.'); return; }
            done++; if (!lastYm || it.date > lastYm) lastYm = it.date;
          }
          if (lastYm) ui().state.ym = Alba.payroll.util.ymOf(lastYm);
          ui().toast(done + '건을 가져왔어요.'); close();
        }
      }

      file.addEventListener('change', function () {
        var f = file.files && file.files[0]; text = null; ui().clear(out); msg.textContent = '';
        if (!f) return;
        if (/\.xlsx?$/i.test(f.name)) { msg.textContent = '엑셀 파일은 읽을 수 없어요. 엑셀에서 "다른 이름으로 저장 > CSV"로 저장한 파일을 골라 주세요.'; file.value = ''; return; }
        if (f.size > Alba.importCsv.MAX_BYTES) { msg.textContent = '파일이 너무 커요(2MB 이하만 가져와요). 기간을 줄여서 다시 내려받아 주세요.'; file.value = ''; return; }
        var reader = new FileReader();
        reader.onload = function () {
          try { text = Alba.importCsv.decodeBuffer(reader.result); } catch (e) { msg.textContent = '파일 글자를 읽지 못했어요.'; return; }
          renderPreview();
        };
        reader.onerror = function () { msg.textContent = '파일을 읽지 못했어요.'; };
        reader.readAsArrayBuffer(f);
      });
    });
  }

  Alba.views.importCsv = { open: open };
})(typeof window !== 'undefined' ? window : globalThis);
