// AMN playground. Uses window.AMN from /amn.js (parse, lint, render, print, toMermaid, toDrawio).
(function () {
  'use strict';
  var AMN = window.AMN;
  var $ = function (id) { return document.getElementById(id); };
  var text = $('pg-text'), gutter = $('pg-gutter'), viewer = $('pg-viewer'), right = $('pg-right');
  var problems = $('pg-problems'), count = $('pg-count'), select = $('pg-example');
  var examples = JSON.parse($('pg-examples').textContent);
  var STORE = 'amn-playground-text';
  var model = null, lastGood = '', badLine = 0, timer = null;
  var keep = true; // false while showing someone else's link, so it never replaces your saved draft

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function escHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---- share links: #z=<deflate, base64url> (or #t=<utf-8, base64url> where CompressionStream is missing)
  function b64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // A tiny link can unpack to gigabytes, so stop reading well past any real diagram.
  var MAX_SHARED = 256 * 1024;
  function unpack(bytes) {
    var reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    var dec = new TextDecoder(), out = '', size = 0;
    return (function next() {
      return reader.read().then(function (r) {
        if (r.done) return out + dec.decode();
        size += r.value.length;
        if (size > MAX_SHARED) { reader.cancel(); throw new Error('shared diagram is too large'); }
        out += dec.decode(r.value, { stream: true });
        return next();
      });
    })();
  }
  function pipe(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function encode(str) {
    var bytes = new TextEncoder().encode(str);
    if (typeof CompressionStream === 'undefined') return Promise.resolve('t=' + b64url(bytes));
    return pipe(bytes, new CompressionStream('deflate-raw')).then(function (z) { return 'z=' + b64url(z); });
  }
  function decode(hash) {
    var m = /^#?(z|t)=(.+)$/.exec(hash);
    if (!m) return Promise.resolve(null);
    var tag = m[1], data = m[2];
    return Promise.resolve().then(function () { // a malformed link rejects instead of throwing
      if (data.length > 2 * MAX_SHARED) throw new Error('shared diagram is too large');
      var bytes = unb64url(data);
      return tag === 't' ? new TextDecoder().decode(bytes) : unpack(bytes);
    });
  }

  // ---- editor
  function updateGutter() {
    var n = text.value.split('\n').length, out = [];
    for (var i = 1; i <= n; i++) out.push(i === badLine ? '<span class="bad">' + i + '</span>' : String(i));
    gutter.innerHTML = out.join('\n');
    text.style.height = 'auto';
    text.style.height = text.scrollHeight + 'px';
  }
  function jumpTo(line, col) {
    var lines = text.value.split('\n'), pos = 0;
    for (var i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    pos += Math.max(0, (col || 1) - 1);
    text.focus();
    text.setSelectionRange(pos, pos);
    var lh = parseFloat(getComputedStyle(text).lineHeight) || 21;
    $('pg-editor').scrollTop = Math.max(0, (line - 4) * lh);
  }

  function currentView() {
    try { return typeof viewer._currentView === 'function' ? viewer._currentView() : null; } catch (e) { return null; }
  }

  function showProblems(err, findings) {
    var items = [];
    if (err) {
      var where = err.line ? 'line ' + err.line + (err.column ? ', column ' + err.column : '') : '';
      items.push('<li><span class="sev error">syntax</span><button data-line="' + (err.line || 0) + '" data-col="' + (err.column || 1) + '">' +
        escHtml(err.reason || err.message) + (where ? ' <span class="muted">(' + where + ')</span>' : '') + '</button></li>');
    }
    (findings || []).forEach(function (f) {
      items.push('<li><span class="sev ' + escHtml(f.severity) + '">' + escHtml(f.severity) + '</span>' +
        '<a class="rule" href="/symbols#' + escHtml(String(f.rule).toLowerCase()) + '" target="_blank" rel="noopener" title="What this rule checks">' + escHtml(f.rule) + '</a>' +
        '<span>' + escHtml(f.message) + '</span></li>');
    });
    var errs = (err ? 1 : 0) + (findings || []).filter(function (f) { return f.severity === 'error'; }).length;
    var warns = (findings || []).filter(function (f) { return f.severity === 'warning'; }).length;
    count.textContent = items.length ? '· ' + errs + ' error' + (errs === 1 ? '' : 's') + ', ' + warns + ' warning' + (warns === 1 ? '' : 's') : '';
    problems.innerHTML = items.length ? '<ul>' + items.join('') + '</ul>' : '<div class="ok">No problems. The diagram passes every lint rule.</div>';
  }

  function refresh() {
    var src = text.value;
    if (keep) try { localStorage.setItem(STORE, src); } catch (e) { /* private mode */ }
    if (!src.trim()) { badLine = 0; updateGutter(); showProblems(null, []); return; }
    var parsed;
    try {
      parsed = AMN.load(src);
    } catch (err) {
      badLine = err.line || 0;
      updateGutter();
      showProblems(err, null);
      right.classList.toggle('is-stale', !!model);
      return;
    }
    badLine = 0;
    updateGutter();
    right.classList.remove('is-stale');
    var findings = [];
    try { findings = AMN.lint(parsed); } catch (e) { findings = [{ rule: 'lint', severity: 'error', message: String(e.message || e) }]; }
    showProblems(null, findings);
    if (src === lastGood) return;
    lastGood = src;
    var view = currentView();
    model = parsed;
    viewer.model = parsed;
    if (view) viewer.setAttribute('view', view);
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(refresh, 220); }

  function setText(src) {
    text.value = src;
    lastGood = '';
    viewer.removeAttribute('view');
    updateGutter();
    refresh();
  }

  text.addEventListener('input', function () { keep = true; updateGutter(); schedule(); });
  text.addEventListener('keydown', function (ev) {
    if (ev.key === 'Tab' && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey) {
      ev.preventDefault();
      if (!document.execCommand || !document.execCommand('insertText', false, '  ')) {
        var s = text.selectionStart;
        text.setRangeText('  ', s, text.selectionEnd, 'end');
        updateGutter(); schedule();
      }
    }
  });
  problems.addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-line]');
    if (b && Number(b.getAttribute('data-line'))) jumpTo(Number(b.getAttribute('data-line')), Number(b.getAttribute('data-col')));
  });
  select.addEventListener('change', function () {
    var ex = examples.filter(function (e) { return e.slug === select.value; })[0];
    if (!ex) return;
    keep = true;
    setText(ex.text);
    history.replaceState(null, '', '/play?example=' + encodeURIComponent(ex.slug));
  });

  // ---- share and export
  function download(name, content, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function copy(str, msg) {
    if (!navigator.clipboard) { toast('Copying is not available here'); return; }
    navigator.clipboard.writeText(str).then(function () { toast(msg); }, function () { toast('Could not copy'); });
  }
  function fileBase() {
    var t = model && model.meta && model.meta.title;
    return (t || 'amn-diagram').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'amn-diagram';
  }
  $('pg-share').addEventListener('click', function () {
    encode(text.value).then(function (h) {
      var url = location.origin + '/play#' + h;
      history.replaceState(null, '', '/play#' + h);
      copy(url, 'Link copied');
    });
  });
  var menuBtn = $('pg-export'), menu = $('pg-export-menu');
  menuBtn.addEventListener('click', function (ev) {
    ev.stopPropagation();
    var open = menu.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.addEventListener('click', function () { menu.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); });
  menu.addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'amn') return download(fileBase() + '.amn', text.value, 'text/plain');
    if (!model) { toast('Fix the syntax error first'); return; }
    var view = currentView() || undefined, collapsed = !!viewer.collapsed;
    try {
      if (act === 'svg') download(fileBase() + '.svg', AMN.render(model, { view: view, collapsed: collapsed }), 'image/svg+xml');
      else if (act === 'svg-dark') download(fileBase() + '-dark.svg', AMN.render(model, { view: view, collapsed: collapsed, theme: 'dark' }), 'image/svg+xml');
      else if (act === 'drawio') download(fileBase() + '.drawio', AMN.toDrawio(model, { view: view, collapsed: collapsed }), 'application/xml');
      else if (act === 'json') download(fileBase() + '.json', JSON.stringify(model, null, 2) + '\n', 'application/json');
      else if (act === 'mermaid') copy(AMN.toMermaid(model, { view: view }), 'Mermaid copied');
      else if (act === 'embed') {
        copy('<script src="' + location.origin + '/amn.js"></script>\n<amn-viewer' + (collapsed ? ' collapsed' : '') + '>\n<script type="text/amn">\n' +
          text.value.replace(/<\/script/gi, '<\\/script') + '\n</script>\n</amn-viewer>\n', 'Embed HTML copied');
      } else if (act === 'format') {
        if (badLine || right.classList.contains('is-stale')) { toast('Fix the syntax error first'); return; }
        setText(AMN.print(model));
        toast('Formatted');
      }
    } catch (e) { toast('Export failed: ' + (e.message || e)); }
  });

  // ---- initial text: share link, then ?example=, then the last session, then the first example
  var params = new URLSearchParams(location.search);
  decode(location.hash).catch(function () { toast('That share link could not be read'); return null; }).then(function (shared) {
    var exSlug = params.get('example');
    var ex = exSlug && examples.filter(function (e) { return e.slug === exSlug; })[0];
    var saved = null;
    try { saved = localStorage.getItem(STORE); } catch (e) { /* ignore */ }
    if (ex) select.value = ex.slug;
    keep = shared == null;
    setText(shared != null ? shared : ex ? ex.text : saved && saved.trim() ? saved : examples[0].text);
  });
})();
