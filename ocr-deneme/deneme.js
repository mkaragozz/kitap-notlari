// Sayfadan yazı okuma denemesi: Tesseract.js (Türkçe), tamamen telefonda. Uygulamadan bağımsızdır.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var img = null, sel = null, scale = 1, worker = null, initSec = null;
  var MAX = 2200; // okumadan önce fotoğrafın uzun kenarı (hız için)

  function show(id, on) { $(id).hidden = !on; }
  function loadImage(file) {
    return new Promise(function (ok, no) { var u = URL.createObjectURL(file); var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = u; });
  }
  function draw() {
    var cv = $('cv'), ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    if (sel) {
      var r = norm(sel);
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillRect(0, 0, cv.width, r.y); ctx.fillRect(0, r.y + r.h, cv.width, cv.height - r.y - r.h);
      ctx.fillRect(0, r.y, r.x, r.h); ctx.fillRect(r.x + r.w, r.y, cv.width - r.x - r.w, r.h);
      ctx.strokeStyle = '#7C5CFF'; ctx.lineWidth = Math.max(3, cv.width / 250); ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
  }
  function norm(s) { return { x: Math.min(s.x0, s.x1), y: Math.min(s.y0, s.y1), w: Math.abs(s.x1 - s.x0), h: Math.abs(s.y1 - s.y0) }; }
  async function pick(e) {
    var f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    img = await loadImage(f); sel = null;
    var cv = $('cv'); scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    draw(); show('pick', true); show('out', false);
  }
  $('cam').addEventListener('change', pick);
  $('gal').addEventListener('change', pick);
  // Parmakla çerçeve
  (function () {
    var cv = $('cv'), down = false;
    function pt(e) { var b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * cv.width / b.width, y: (e.clientY - b.top) * cv.height / b.height }; }
    cv.addEventListener('pointerdown', function (e) { down = true; cv.setPointerCapture(e.pointerId); var p = pt(e); sel = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; });
    cv.addEventListener('pointermove', function (e) { if (!down) return; var p = pt(e); sel.x1 = p.x; sel.y1 = p.y; draw(); });
    cv.addEventListener('pointerup', function () { down = false; if (sel) { var r = norm(sel); if (r.w < 20 || r.h < 20) sel = null; } draw(); });
  })();
  $('clear').addEventListener('click', function () { sel = null; draw(); });

  function cropped() {
    var r = sel ? norm(sel) : { x: 0, y: 0, w: $('cv').width, h: $('cv').height };
    var sx = r.x / scale, sy = r.y / scale, sw = r.w / scale, sh = r.h / scale;
    var k = Math.min(1, MAX / Math.max(sw, sh));
    var c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return new Promise(function (ok) { c.toBlob(function (b) { ok({ blob: b, w: c.width, h: c.height }); }, 'image/jpeg', 0.92); });
  }
  function progress(m) {
    var t = { 'loading tesseract core': 'Tanıma motoru yükleniyor…', 'initializing tesseract': 'Hazırlanıyor…', 'loading language traineddata': 'Türkçe tanıma verisi yükleniyor…', 'initializing api': 'Hazırlanıyor…', 'recognizing text': 'Yazı okunuyor…' }[m.status] || 'Çalışıyor…';
    $('busy-t').textContent = t + (m.progress ? ' %' + Math.round(m.progress * 100) : '');
    $('bar').style.width = Math.round((m.progress || 0) * 100) + '%';
  }
  $('go').addEventListener('click', async function () {
    show('pick', false); show('busy', true); show('out', false);
    try {
      if (!worker) {
        var t0 = performance.now();
        worker = await Tesseract.createWorker('tur', 1, { workerPath: 'worker.min.js?v=7.0.0', corePath: '.', langPath: '.', gzip: true, workerBlobURL: false, logger: progress });
        initSec = (performance.now() - t0) / 1000;
      }
      var im = await cropped();
      var t1 = performance.now();
      var res = await worker.recognize(im.blob);
      var recSec = (performance.now() - t1) / 1000;
      var d = res.data;
      $('txt').value = (d.text || '').replace(/-\n(?=\p{Ll})/gu, '').replace(/([^\n])\n(?!\n)/g, '$1 ').trim();
      $('stats').innerHTML = '';
      [['Okuma süresi', recSec.toFixed(1) + ' sn'], ['İlk hazırlık (bir kez)', initSec != null ? initSec.toFixed(1) + ' sn' : '—'],
        ['Tanıma güveni', Math.round(d.confidence || 0) + ' / 100'], ['Okunan alan', im.w + '×' + im.h]].forEach(function (x) {
        var el = document.createElement('div'); var b = document.createElement('b'); b.textContent = x[1]; el.textContent = x[0]; el.appendChild(b); $('stats').appendChild(el);
      });
      initSec = null; // ikinci okumada yeniden gösterilmesin
      show('out', true);
    } catch (err) {
      $('stats').textContent = '⚠️ Okunamadı: ' + (err && err.message ? err.message : err);
      show('out', true);
    } finally { show('busy', false); }
  });
  $('copy').addEventListener('click', function () { navigator.clipboard.writeText($('txt').value).then(function () { $('copy').textContent = '✓ Kopyalandı'; }, function () {}); });
  $('again').addEventListener('click', function () { show('out', false); $('cam').click(); });
})();
