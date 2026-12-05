// 🔤 Fotoğraftan yazı okuma (deneme): Tesseract.js 7 + Türkçe tanıma verisi, tamamen telefonda çalışır.
// Hiçbir fotoğraf ya da yazı sunucuya gönderilmez. Dosyalar (~6 MB) ilk kullanımda bu siteden indirilir,
// sonra internetsiz de çalışır. Okunan satırlar gösterilir; kullanıcı hangisinin ad / yazar olduğunu seçer.
import { $, esc, toast, openSheet, pickFiles, loadImage } from './ui.js?v=3.6.4';

const BASE = () => new URL('lib/ocr/', location.href).href;
let libP = null, workerP = null;

function loadLib() {
  if (window.Tesseract) return Promise.resolve();
  if (!libP) libP = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = BASE() + 'tesseract.min.js?v=7.0.0';
    s.onload = () => ok(); s.onerror = () => { libP = null; no(new Error('Tanıma motoru indirilemedi. İnternet bağlantınızı kontrol edin.')); };
    document.head.appendChild(s);
  });
  return libP;
}
function getWorker(logger) {
  if (!workerP) workerP = loadLib().then(() => window.Tesseract.createWorker('tur', 1, {
    workerPath: BASE() + 'worker.min.js?v=7.0.0', corePath: BASE().replace(/\/$/, ''), langPath: BASE().replace(/\/$/, ''),
    gzip: true, workerBlobURL: false, logger: (m) => logger && logger(m),
  })).catch((e) => { workerP = null; throw e; });
  return workerP;
}
const STEP = { 'loading tesseract core': 'Tanıma motoru yükleniyor…', 'initializing tesseract': 'Hazırlanıyor…', 'loading language traineddata': 'Türkçe tanıma verisi yükleniyor…', 'initializing api': 'Hazırlanıyor…', 'recognizing text': 'Yazı okunuyor…' };

/** Okunan metinden satırlar (boş, tek harfli ve gürültü satırları atılır) */
export function cleanLines(text) {
  return String(text || '').split(/\n+/).map((l) => l.replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}"“'(]+|[^\p{L}\p{N}.!?"”')]+$/gu, '').trim())
    .filter((l) => l.length >= 2 && (l.match(/[\p{L}\p{N}]/gu) || []).length >= Math.max(2, l.length * 0.6)).slice(0, 60);
}
/** Satır sonlarında bölünmüş paragrafı birleştir (tire ile bölünen kelimeler dahil) */
export function reflow(text) {
  return String(text || '').replace(/\r/g, '').replace(/-\n(?=\p{Ll})/gu, '').replace(/([^\n])\n(?!\n)/g, '$1 ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 5000);
}
export function findIsbn(text) {
  const m = String(text || '').replace(/[\s-]/g, '').match(/97[89]\d{10}/);
  return m ? m[0] : '';
}

/**
 * Yazı okuma penceresi.
 * sources: formdaki görseller [{ label, thumb, get() }]; onPick(alan, metin): 'title' | 'author' | 'publisher' | 'isbn'
 */
export function openOcr({ sources = [], onPick, text = '' }) {
  let img = null, sel = null, scale = 1;
  const s = openSheet({
    title: '🔤 Fotoğraftan ya da metinden doldur', wide: true,
    body: `<p class="hint" style="margin-top:0">Kapak ya da arka kapak fotoğrafı seçin. Parmağınızla <b>kitap adının olduğu satırı çerçeveleyip</b> <b>Oku</b>'ya basın; sonra yazar satırı için tekrarlayın. Satır satır çerçevelemek en iyi sonucu verir. Okunan satırlardan hangisinin kitap adı, hangisinin yazar olduğunu siz seçersiniz. Google Lens'ten kopyaladığınız metni de <b>📋 Metin yapıştır</b> ile ekleyebilirsiniz. Süslü kapak yazıları yanlış okunabilir; sonucu mutlaka kontrol edin.</p>
      <div class="row-actions" style="margin:0"><button type="button" class="btn sm" data-o="cam">📷 Fotoğraf çek</button><button type="button" class="btn sm" data-o="gal">🖼️ Galeriden</button><button type="button" class="btn sm" data-o="paste">📋 Metin yapıştır</button></div>
      <div data-o="pastebox" hidden><textarea class="input mt" rows="6" data-o="ptext" placeholder="Google Lens'te ya da başka bir yerde kopyaladığınız metni buraya yapıştırın (parmağınızı basılı tutun → Yapıştır)"></textarea><button type="button" class="btn sm primary mt" data-o="split">↓ Satırlara ayır</button></div>
      ${sources.length ? `<div class="small muted mt">ya da bu kitabın görsellerinden:</div><div class="bimg-strip">${sources.map((x, i) => `<button type="button" class="bimg" data-o="src" data-i="${i}"><img ${x.thumb ? `src="${esc(x.thumb)}"` : `data-bimg="${esc(x.id || '')}" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="`} alt=""><small>${esc(x.label)}</small></button>`).join('')}</div>` : ''}
      <div data-o="pick" hidden><div class="row-actions" style="margin:10px 0 0;align-items:center"><span class="small muted" style="flex:1">Parmağınızla yazının üstünde çerçeve çizin, sonra alttaki <b>🔤 Oku</b>'ya basın.</span><button type="button" class="btn sm ghost" data-o="clear">Çerçeveyi kaldır</button></div><canvas class="ocr-cv"></canvas></div>
      <div data-o="busy" hidden><div class="small" data-o="busy-t">Hazırlanıyor…</div><div class="progress"><i data-o="bar" style="width:0%"></i></div><div class="hint">İlk kullanımda tanıma dosyaları indirilir (yaklaşık 6 MB); sonraki okumalar internetsiz ve daha hızlıdır.</div></div>
      <div data-o="out" hidden></div>`,
    foot: '<button class="btn" data-act="close-sheet">Kapat</button><button class="btn primary" data-o="go" hidden>🔤 Oku</button>',
  });
  if (sources.length) import('./bookimg.js?v=3.6.4').then((m) => m.hydrate(s)).catch(() => {});
  const q = (k) => $(`[data-o="${k}"]`, s);
  const cv = q('pick').querySelector('canvas');
  const norm = (r) => ({ x: Math.min(r.x0, r.x1), y: Math.min(r.y0, r.y1), w: Math.abs(r.x1 - r.x0), h: Math.abs(r.y1 - r.y0) });
  const draw = () => {
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, cv.width, cv.height);
    if (!sel) return;
    const r = norm(sel);
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(0, 0, cv.width, r.y); ctx.fillRect(0, r.y + r.h, cv.width, cv.height - r.y - r.h);
    ctx.fillRect(0, r.y, r.x, r.h); ctx.fillRect(r.x + r.w, r.y, cv.width - r.x - r.w, r.h);
    ctx.strokeStyle = '#7C5CFF'; ctx.lineWidth = Math.max(3, cv.width / 250); ctx.strokeRect(r.x, r.y, r.w, r.h);
  };
  const useBlob = async (blob) => {
    if (!blob) { toast('Görsel açılamadı'); return; }
    try { img = await loadImage(blob); } catch (e) { toast('Görsel açılamadı'); return; }
    sel = null; scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    draw(); q('pick').hidden = false; q('out').hidden = true; q('go').hidden = false;
    q('pick').scrollIntoView({ block: 'nearest' });
  };
  let down = false;
  const pt = (e) => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * cv.width / b.width, y: (e.clientY - b.top) * cv.height / b.height }; };
  cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); const p = pt(e); sel = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; });
  cv.addEventListener('pointermove', (e) => { if (!down) return; const p = pt(e); sel.x1 = p.x; sel.y1 = p.y; draw(); });
  cv.addEventListener('pointerup', () => { down = false; if (sel) { const r = norm(sel); if (r.w < 20 || r.h < 20) sel = null; } draw(); });
  const cropped = () => {
    const r = sel ? norm(sel) : { x: 0, y: 0, w: cv.width, h: cv.height };
    const sx = r.x / scale, sy = r.y / scale, sw = r.w / scale, sh = r.h / scale;
    const k = Math.min(1, 2200 / Math.max(sw, sh));
    const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    const x = c.getContext('2d'); x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    // Çerçevelenmiş küçük alanda renkli zemin tanımayı bozuyor: griye çevir, karşıtlığı aç (denemede doğruluğu belirgin artırdı)
    if (sel) {
      const d = x.getImageData(0, 0, c.width, c.height), a = d.data; let mn = 255, mx = 0;
      for (let i = 0; i < a.length; i += 4) { const v = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; a[i] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
      const k2 = 255 / Math.max(1, mx - mn);
      let sum = 0; for (let i = 0; i < a.length; i += 4) sum += (a[i] - mn) * k2;
      const inv = sum / (a.length / 4) < 128; // koyu zemin üzerinde açık renk yazı: tersine çevir
      for (let i = 0; i < a.length; i += 4) { let v = (a[i] - mn) * k2; if (inv) v = 255 - v; a[i] = a[i + 1] = a[i + 2] = v; }
      x.putImageData(d, 0, 0);
    }
    return new Promise((ok) => c.toBlob((b) => ok(b), 'image/png'));
  };
  const progress = (m) => { q('busy-t').textContent = (STEP[m.status] || 'Çalışıyor…') + (m.progress ? ' %' + Math.round(m.progress * 100) : ''); q('bar').style.width = Math.round((m.progress || 0) * 100) + '%'; };
  let lastText = '';
  const showResult = (text) => {
    lastText = String(text || '');
    const lines = cleanLines(text), isbn = findIsbn(text);
    const out = q('out');
    out.innerHTML = lines.length || isbn
      ? `<div class="small muted mt">Okunan satırlar — doğru olanın yanındaki düğmeye dokunun (birden çok satır seçerseniz birleştirilir):</div>
        ${lines.length >= 3 ? '<button type="button" class="btn sm mt" data-f="description" data-t="">📖 Tüm metni “Tanıtım / arka kapak yazısı”na koy</button>' : ''}
        ${isbn ? `<div class="ocr-line"><span>ISBN ${esc(isbn)}</span><button type="button" class="btn sm" data-f="isbn" data-t="${esc(isbn)}">ISBN</button></div>` : ''}
        ${lines.map((l) => `<div class="ocr-line"><span>${esc(l)}</span><button type="button" class="btn sm" data-f="title" data-t="${esc(l)}">Ad</button><button type="button" class="btn sm" data-f="author" data-t="${esc(l)}">Yazar</button><button type="button" class="btn sm ghost" data-f="publisher" data-t="${esc(l)}">Yayınevi</button></div>`).join('')}`
      : '<div class="banner sun small mt txt">Okunabilir yazı bulunamadı. Yazının olduğu yeri parmağınızla çerçeveleyip yeniden deneyin ya da daha net, düz bir fotoğraf çekin.</div>';
    out.hidden = false; out.scrollIntoView({ block: 'nearest' });
  };
  const used = {};
  s.addEventListener('click', async (e) => {
    const f = e.target.closest('[data-f]');
    if (f) {
      const k = f.dataset.f, t = f.dataset.t;
      if (k === 'description') { onPick(k, reflow(lastText)); f.classList.add('primary'); toast('Tanıtım / arka kapak yazısına eklendi ✓'); return; }
      const val = used[k] && k !== 'isbn' ? `${used[k]} ${t}` : t;
      used[k] = val; onPick(k, val);
      f.classList.add('primary'); toast(`${{ title: 'Kitap adı', author: 'Yazar', publisher: 'Yayınevi', isbn: 'ISBN' }[k]}: ${val}`);
      return;
    }
    const x = e.target.closest('[data-o]'); if (!x) return;
    const o = x.dataset.o;
    if (o === 'cam' || o === 'gal') { const [file] = await pickFiles({ capture: o === 'cam' }); if (file) useBlob(file); }
    if (o === 'src') { const src = sources[parseInt(x.dataset.i, 10)]; if (src) useBlob(await src.get()); }
    if (o === 'clear') { sel = null; draw(); }
    if (o === 'paste') { q('pastebox').hidden = false; q('pick').hidden = true; q('go').hidden = true; q('ptext').focus(); }
    if (o === 'split') { const t = q('ptext').value.slice(0, 8000); if (!t.trim()) { toast('Önce metni yapıştırın'); return; } showResult(t); }
    if (o === 'go') {
      if (!img || x.disabled) return;
      x.disabled = true; q('pick').hidden = true; q('busy').hidden = false; q('out').hidden = true;
      try {
        const w = await getWorker(progress);
        const res = await w.recognize(await cropped());
        if (!document.body.contains(s)) return;
        showResult(res.data && res.data.text);
      } catch (err) {
        q('out').innerHTML = `<div class="banner coral small mt txt">⚠️ Okunamadı: ${esc(err && err.message ? err.message : String(err))}</div>`; q('out').hidden = false;
      } finally { q('busy').hidden = true; q('pick').hidden = false; x.disabled = false; }
    }
  });
  if (text) { q('pastebox').hidden = false; q('ptext').value = String(text).slice(0, 8000); showResult(q('ptext').value); }
  return s;
}

