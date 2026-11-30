(function () {
  // Character counters
  document.querySelectorAll('[data-count]').forEach(function (el) {
    var ideal = +el.getAttribute('data-count');
    var out = el.parentElement.querySelector('.counter');
    var upd = function () {
      var n = el.value.length;
      out.textContent = n + ' / ' + ideal;
      out.classList.toggle('over', n > ideal);
    };
    el.addEventListener('input', upd);
    upd();
  });

  // Markdown toolbar
  var ta = document.getElementById('body');
  var tb = document.querySelector('.editor-toolbar');
  if (ta && tb) {
    var insert = function (before, after, placeholder) {
      var s = ta.selectionStart, e = ta.selectionEnd;
      var sel = ta.value.slice(s, e) || placeholder || '';
      ta.setRangeText(before + sel + (after || ''), s, e, 'end');
      ta.focus();
    };
    tb.addEventListener('click', function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.md) {
        var s = ta.selectionStart;
        var lineStart = ta.value.lastIndexOf('\n', s - 1) + 1;
        ta.setRangeText(b.dataset.md, lineStart, lineStart, 'end');
        ta.focus();
      } else if (b.dataset.wrap) {
        insert(b.dataset.wrap, b.dataset.wrap, 'نص');
      } else if (b.hasAttribute('data-link')) {
        var url = window.prompt('الرابط (URL):', 'https://');
        if (url) insert('[', '](' + url + ')', 'نص الرابط');
      } else if (b.hasAttribute('data-img')) {
        var src = window.prompt('رابط الصورة:', 'https://');
        if (src) insert('![', '](' + src + ')', 'وصف الصورة');
      } else if (b.classList.contains('preview-btn')) {
        var pv = document.querySelector('.preview');
        if (!pv.hidden) { pv.hidden = true; ta.hidden = false; b.textContent = 'معاينة'; return; }
        fetch('/admin/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: ta.value }) })
          .then(function (r) { return r.text(); })
          .then(function (h) { pv.innerHTML = h; pv.hidden = false; ta.hidden = true; b.textContent = 'رجوع للتحرير'; });
      }
    });
  }

  // Confirm delete
  document.querySelectorAll('.del-form').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      if (!window.confirm('حذف هذا المقال نهائياً؟')) e.preventDefault();
    });
  });
})();
