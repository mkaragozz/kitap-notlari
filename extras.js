// 3.6 eklentileri: yazar sayfası, bugünün alıntısı, kitap ayrıntıları (ödünç, raf, seri/cilt, öneren, fiyat),
// kitap bitince değerlendirme, bitirme tarihi hesaplayıcı, okuma hedefi + seri, kâğıt kitap zamanlayıcısı.
// Hepsi telefonda, internetsiz; ücret gerektiren hiçbir şey yok.
import * as DB from './db.js?v=3.6.7';
import { $, esc, view, toast, openSheet, closeSheet, go, rerender, today, fmtDate, parseDate, addDays, norm, highlight, starsBadge } from './ui.js?v=3.6.7';

const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);
const tl = (n) => (n == null || n === '' || isNaN(n) ? '' : Number(n).toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' ₺');

// ================= Yazar sayfası =================
export const authorHref = (name) => '#/author/' + encodeURIComponent(name);
/** "Ahmet Ümit, Ayşe Kulin" → ayrı yazarlar */
export const authorsOf = (s) => String(s || '').split(/\s*[,;&]\s*|\s+ve\s+/i).map((x) => x.trim()).filter(Boolean);
export function authorLinks(s) { return authorsOf(s).map((a) => `<a class="author-link" href="${authorHref(a)}">${esc(a)}</a>`).join(', '); }
export function renderAuthor(name, quoteCard) {
  const key = norm(name);
  const all = [...DB.books(), ...DB.articles()].filter((b) => authorsOf(b.author).some((a) => norm(a) === key));
  const qs = DB.allQuotes().filter((q) => all.some((b) => b.id === q.bookId)).sort((a, b) => (b.stars || 0) - (a.stars || 0) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const read = all.filter((b) => b.status === 'bitti').length;
  const pages = all.filter((b) => b.status === 'bitti').reduce((t, b) => t + (parseInt(b.pages, 10) || 0), 0);
  let h = `<div class="topbar"><button class="back" data-act="back" aria-label="Geri">‹</button><h1>✍️ ${esc(name)}</h1></div>
    <div class="counters"><a><b>${all.length}</b><span>📚 Kitap</span></a><a><b>${read}</b><span>✅ Okudum</span></a><a><b>${qs.length}</b><span>✍️ Alıntı</span></a></div>`;
  if (pages) h += `<p class="hint" style="text-align:center">Bu yazardan okuduğunuz toplam ${pages.toLocaleString('tr-TR')} sayfa.</p>`;
  if (!all.length) h += '<div class="empty small"><h3>Bu yazarın kitabı yok</h3></div>';
  h += `<div class="section-title">📚 Kitapları</div><div class="author-books">${all.sort((a, b) => String(a.year || '').localeCompare(String(b.year || ''))).map((b) => `<a class="card author-book" href="#/book/${b.id}"><b>${esc(b.title)}</b><span class="small muted">${esc([b.year, b.publisher].filter(Boolean).join(' · '))}</span><span class="small">${b.status === 'bitti' ? '✅ Okudum' : b.status === 'okunuyor' ? '📖 Okuyorum' : ''} ${b.rating ? '⭐'.repeat(b.rating) : ''} · ✍️ ${DB.quotesOf(b.id).length}</span></a>`).join('')}</div>`;
  if (qs.length) h += `<div class="section-title">✍️ Alıntılar <span class="count">${qs.length}</span></div>${qs.slice(0, 60).map((q) => quoteCard(q, { showBook: true })).join('')}`;
  view.innerHTML = h;
}

// ================= Bugünün alıntısı =================
let dailyOffset = 0;
export function dailyQuoteHtml(quoteCard) {
  const qs = DB.allQuotes().filter((q) => (q.text || '').trim().length > 8);
  if (!qs.length) return '';
  // ⭐ verilenler daha sık: her alıntı (yıldız + 1) kez listeye girer; gün + kaydırma ile seçilir
  const pool = []; qs.sort((a, b) => a.id.localeCompare(b.id)).forEach((q) => { for (let i = 0; i <= (q.stars || 0); i++) pool.push(q); });
  let h = 0; for (const c of today()) h = (h * 31 + c.charCodeAt(0)) | 0;
  const q = pool[(Math.abs(h) + dailyOffset * 7919) % pool.length];
  return `<div class="daily-q"><div class="dq-head"><b>💬 Bugünün alıntısı</b><button class="btn sm ghost" data-act="daily-next" title="Başka bir alıntı">↻</button></div>${quoteCard(q, { showBook: true })}</div>`;
}
export function dailyNext() { dailyOffset++; rerender(); }

// ================= Kitap ayrıntıları =================
export function bookExtrasCard(b) {
  const rows = [];
  if (b.loan && !b.loan.back) rows.push(`<div class="xrow warn">🤝 <b>${esc(b.loan.to)}</b>'de · ${fmtDate(b.loan.date)}'den beri (${daysBetween(b.loan.date, today())} gün) <button class="btn sm" data-act="loan-back" data-id="${b.id}">↩️ Geri geldi</button></div>`);
  if (b.shelf) rows.push(`<div class="xrow">📍 Raf: <b>${esc(b.shelf)}</b></div>`);
  if (b.series && b.series.name) {
    const others = DB.books().filter((x) => x.id !== b.id && x.series && norm(x.series.name) === norm(b.series.name)).sort((x, y) => (x.series.no || 0) - (y.series.no || 0));
    const next = others.find((x) => (x.series.no || 0) > (b.series.no || 0));
    rows.push(`<div class="xrow">📚 Seri: <b>${esc(b.series.name)}</b>${b.series.no ? ` · ${esc(b.series.no)}${b.series.total ? '/' + esc(b.series.total) : ''}. cilt` : ''}${next ? ` · Sıradaki: <a href="#/book/${next.id}">${esc(next.title)}</a>` : ''}</div>`);
  }
  if (b.recBy) rows.push(`<div class="xrow">🗣️ Öneren: <b>${esc(b.recBy)}</b></div>`);
  if (b.price) rows.push(`<div class="xrow">💰 Fiyat: <b>${tl(b.price)}</b>${b.buyDate ? ` · ${fmtDate(b.buyDate)}` : ''}</div>`);
  if (b.loanLog && b.loanLog.length) rows.push(`<div class="xrow small muted">Ödünç geçmişi: ${b.loanLog.slice(-3).map((l) => `${esc(l.to)} (${fmtDate(l.date)}–${fmtDate(l.back)})`).join(', ')}</div>`);
  return `<div class="card"><div class="xhead"><b>🗂️ Kitap ayrıntıları</b><button class="btn sm" data-act="book-extras" data-id="${b.id}">✏️ Düzenle</button></div>
    ${rows.length ? rows.join('') : '<p class="hint">Ödünç, raf yeri, seri/cilt, öneren kişi ve fiyat bilgisi ekleyebilirsiniz.</p>'}
    ${!b.loan || b.loan.back ? `<button class="btn sm mt" data-act="loan-out" data-id="${b.id}">🤝 Ödünç verdim</button>` : ''}</div>`;
}
export function openBookExtras(id) {
  const b = DB.getBook(id); if (!b) return;
  const s = openSheet({
    title: '🗂️ Kitap ayrıntıları',
    body: `<label class="field"><span>📍 Raf yeri</span><input id="x-shelf" value="${esc(b.shelf || '')}" placeholder="ör. Salon, 2. raf"></label>
      <div class="grid2"><label class="field"><span>📚 Seri adı</span><input id="x-sname" value="${esc((b.series && b.series.name) || '')}" placeholder="ör. Yüzüklerin Efendisi"></label>
      <div class="grid2"><label class="field"><span>Cilt</span><input id="x-sno" inputmode="numeric" value="${esc((b.series && b.series.no) || '')}"></label><label class="field"><span>Toplam</span><input id="x-stot" inputmode="numeric" value="${esc((b.series && b.series.total) || '')}"></label></div></div>
      <label class="field"><span>🗣️ Kim önerdi?</span><input id="x-rec" value="${esc(b.recBy || '')}" placeholder="ör. Ahmet"></label>
      <div class="grid2"><label class="field"><span>💰 Fiyat (₺)</span><input id="x-price" inputmode="decimal" value="${esc(b.price || '')}" placeholder="ör. 245"></label>
      <label class="field"><span>Satın alma tarihi</span><input id="x-buy" type="date" value="${esc(b.buyDate || '')}"></label></div>`,
    foot: `<button class="btn" data-act="close-sheet">Vazgeç</button><button class="btn primary" data-x="save">💾 Kaydet</button>`,
  });
  $('[data-x="save"]', s).onclick = async () => {
    const num = (v) => { const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.')); return isNaN(n) ? '' : n; };
    b.shelf = $('#x-shelf', s).value.trim();
    const sname = $('#x-sname', s).value.trim();
    b.series = sname ? { name: sname, no: parseInt($('#x-sno', s).value, 10) || '', total: parseInt($('#x-stot', s).value, 10) || '' } : null;
    b.recBy = $('#x-rec', s).value.trim();
    b.price = num($('#x-price', s).value); b.buyDate = $('#x-buy', s).value;
    await DB.saveBook(b); await closeSheet(); toast('Kaydedildi ✓'); rerender();
  };
}
export function openLoan(id) {
  const b = DB.getBook(id); if (!b) return;
  const s = openSheet({
    title: '🤝 Ödünç verdim',
    body: `<label class="field"><span>Kime?</span><input id="l-to" placeholder="ör. Ayşe"></label><label class="field"><span>Ne zaman?</span><input id="l-date" type="date" value="${today()}"></label>`,
    foot: `<button class="btn" data-act="close-sheet">Vazgeç</button><button class="btn primary" data-x="save">💾 Kaydet</button>`,
  });
  $('[data-x="save"]', s).onclick = async () => {
    const to = $('#l-to', s).value.trim(); if (!to) { toast('Kime verdiğinizi yazın'); return; }
    b.loan = { to, date: $('#l-date', s).value || today(), back: '' };
    await DB.saveBook(b); await closeSheet(); toast(`🤝 ${to}'e ödünç verildi`); rerender();
  };
  setTimeout(() => { const x = $('#l-to', s); if (x) x.focus(); }, 250);
}
export async function loanBack(id) {
  const b = DB.getBook(id); if (!b || !b.loan) return;
  b.loanLog = [...(b.loanLog || []), { ...b.loan, back: today() }];
  b.loan = null; await DB.saveBook(b); toast('↩️ Kitap geri geldi'); rerender();
}
/** Liste kartlarında küçük işaretler */
export function bookBadges(b) {
  return `${b.loan && !b.loan.back ? `<span class="badge loan" title="${esc(b.loan.to)}'de">🤝 ${esc(b.loan.to)}</span>` : ''}${b.series && b.series.no ? `<span class="badge">📚 ${esc(b.series.no)}${b.series.total ? '/' + esc(b.series.total) : ''}</span>` : ''}${b.shelf ? `<span class="badge">📍 ${esc(b.shelf)}</span>` : ''}`;
}

// ================= Kitap bitince değerlendirme =================
export function reviewHtml(b) {
  const r = b.review; if (!r) return '';
  const row = (l, v) => (v ? `<p><b>${l}</b><br>${esc(v).replace(/\n/g, '<br>')}</p>` : '');
  return `<div class="card review"><div class="xhead"><b>📝 Değerlendirmem</b><button class="btn sm" data-act="book-review" data-id="${b.id}">✏️</button></div>
    ${row('Ne öğrendim?', r.learned)}${row('En sevdiğim bölüm / an', r.fav)}${row('Kime öneririm?', r.recTo)}${row('Genel düşüncem', r.note)}</div>`;
}
export function openReview(id) {
  const b = DB.getBook(id); if (!b) return;
  const r = b.review || {};
  const s = openSheet({
    title: `📝 ${b.title}: değerlendirmem`,
    body: `<p class="hint">Hepsi isteğe bağlı; yalnızca istediğiniz kutuları doldurun.</p>
      <label class="field"><span>Ne öğrendim?</span><textarea id="r-l" rows="3">${esc(r.learned || '')}</textarea></label>
      <label class="field"><span>En sevdiğim bölüm / an</span><textarea id="r-f" rows="2">${esc(r.fav || '')}</textarea></label>
      <label class="field"><span>Kime öneririm?</span><input id="r-t" value="${esc(r.recTo || '')}"></label>
      <label class="field"><span>Genel düşüncem</span><textarea id="r-n" rows="3">${esc(r.note || '')}</textarea></label>
      <span class="small muted" style="font-weight:800">Puanım</span><div class="stars" id="r-stars">${[1, 2, 3, 4, 5].map((i) => `<button type="button" class="${(b.rating || 0) >= i ? 'on' : ''}" data-r="${i}">⭐</button>`).join('')}</div>`,
    foot: `<button class="btn" data-act="close-sheet">Sonra</button><button class="btn primary" data-x="save">💾 Kaydet</button>`,
  });
  let rating = b.rating || 0;
  $('#r-stars', s).onclick = (e) => { const x = e.target.closest('[data-r]'); if (!x) return; const n = +x.dataset.r; rating = rating === n ? 0 : n; $('#r-stars', s).querySelectorAll('button').forEach((y) => y.classList.toggle('on', +y.dataset.r <= rating)); };
  $('[data-x="save"]', s).onclick = async () => {
    const v = (id2) => $(id2, s).value.trim();
    const rv = { learned: v('#r-l'), fav: v('#r-f'), recTo: v('#r-t'), note: v('#r-n'), at: new Date().toISOString() };
    b.review = Object.values(rv).slice(0, 4).some(Boolean) ? rv : null; b.rating = rating;
    await DB.saveBook(b); await closeSheet(); toast('Kaydedildi ✓'); rerender();
  };
}

// ================= Bitirme tarihi hesaplayıcı =================
export function targetHtml(b) {
  const total = parseInt(b.pages, 10) || 0, cur = parseInt(b.currentPage, 10) || 0;
  if (b.status === 'bitti') return '';
  let txt = '';
  if (b.targetDate && total) {
    const left = Math.max(0, total - cur), days = daysBetween(today(), b.targetDate);
    txt = days < 0 ? `Hedef tarih (${fmtDate(b.targetDate)}) geçti; ${left} sayfa kaldı.`
      : days === 0 ? `Hedef bugün: ${left} sayfa kaldı.`
      : `<b>Günde ${Math.ceil(left / (days + 1))} sayfa</b> okursanız ${fmtDate(b.targetDate)} tarihinde bitirirsiniz (${days + 1} gün, ${left} sayfa).`;
  } else if (b.targetDate) txt = 'Hesap için toplam sayfa sayısını yazın.';
  return `<div class="target"><label class="field" style="margin:0"><span>📅 Bitirme hedefi</span><input type="date" id="t-date" value="${esc(b.targetDate || '')}" min="${today()}"></label>${txt ? `<p class="small" style="margin:6px 0 0">${txt}</p>` : ''}</div>`;
}
export function bindTarget(b) {
  const el = $('#t-date'); if (!el) return;
  el.onchange = async () => { b.targetDate = el.value; await DB.saveBook(b); rerender(); };
}

// ================= Okuma hedefi ve seri =================
export function goals() { const g = DB.getSettings().goals || {}; return { books: Math.max(0, parseInt(g.books, 10) || 0), minutes: Math.max(0, parseInt(g.minutes, 10) || 0) }; }
/** Okunan günler (okuyucu + zamanlayıcı kayıtları) */
function readDays() { const set = new Set(); DB.readlog().forEach((l) => { if ((l.minutes || 0) > 0 || (l.pages || 0) > 0) set.add(l.date); }); return set; }
export function streak() {
  const set = readDays(); let d = today(), n = 0;
  if (!set.has(d)) d = addDays(d, -1); // bugün henüz okunmadıysa seri dünden sayılır
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
export function goalHtml() {
  const g = goals(); const y = today().slice(0, 4);
  const done = DB.books().filter((b) => b.status === 'bitti' && (b.endDate || '').startsWith(y)).length;
  const min = DB.readlog().filter((l) => l.date === today()).reduce((t, l) => t + (l.minutes || 0), 0);
  const st = streak();
  if (!g.books && !g.minutes && !st) return '';
  const bar = (v, max) => `<div class="progress"><i style="width:${Math.min(100, Math.round((v / max) * 100))}%"></i></div>`;
  return `<a class="card goal" href="#/settings/goals">
    ${g.books ? `<div><b>🎯 ${y} hedefi: ${done} / ${g.books} kitap</b>${bar(done, g.books)}</div>` : ''}
    ${g.minutes ? `<div class="mt-s"><b>⏱️ Bugün: ${min} / ${g.minutes} dk</b>${bar(min, g.minutes)}</div>` : ''}
    ${st ? `<div class="mt-s small"><b>🔥 ${st} gündür</b> okuyorsunuz${readDays().has(today()) ? '' : ' (bugün okursanız seri sürer)'}</div>` : ''}</a>`;
}
export function goalsSettingsHtml() {
  const g = goals();
  return `<div class="card"><b>🎯 Okuma hedefi</b><p class="hint">Ana sayfada ilerleme çubuğu ve okuma seriniz (🔥 art arda okuduğunuz gün sayısı) görünür. Seri; e-kitap okuyucusundaki süreden ve kâğıt kitap zamanlayıcısından hesaplanır. 0 = hedef yok.</p>
    <div class="grid2"><label class="field"><span>Bu yıl kaç kitap?</span><input id="g-books" type="number" min="0" inputmode="numeric" value="${g.books || ''}" placeholder="ör. 24"></label>
    <label class="field"><span>Günde kaç dakika?</span><input id="g-min" type="number" min="0" inputmode="numeric" value="${g.minutes || ''}" placeholder="ör. 20"></label></div></div>`;
}
export function bindGoalsSettings() {
  const set = () => { DB.setSettings({ goals: { books: parseInt($('#g-books').value, 10) || 0, minutes: parseInt($('#g-min').value, 10) || 0 } }); toast('Kaydedildi ✓'); };
  ['#g-books', '#g-min'].forEach((s) => { const el = $(s); if (el) el.onchange = set; });
}

// ================= Kâğıt kitap zamanlayıcısı =================
export const timer = () => DB.getSettings().timer || null;
export function timerBannerHtml() {
  const t = timer(); if (!t) return '';
  const b = DB.getBook(t.bookId); if (!b) return '';
  const m = Math.max(0, Math.round((Date.now() - t.start) / 60000));
  return `<div class="banner teal timer-banner"><span style="font-size:22px">⏱️</span><span class="grow">Okuyorsunuz: <b>${esc(b.title)}</b> · ${m} dk</span><button class="btn sm" data-act="timer-stop">⏹ Bitir</button></div>`;
}
export function timerStart(bookId) {
  if (timer()) { toast('Zaten bir okuma süresi tutuluyor'); return; }
  DB.setSettings({ timer: { bookId, start: Date.now() } });
  toast('⏱️ Süre tutuluyor. Bitirince “⏹ Bitir”e basın.', 3500); rerender();
}
export function timerStop() {
  const t = timer(); if (!t) return;
  const b = DB.getBook(t.bookId);
  const min = Math.max(1, Math.round((Date.now() - t.start) / 60000));
  if (!b) { DB.setSettings({ timer: null }); rerender(); return; }
  const s = openSheet({
    title: `⏱️ ${min} dakika okudunuz`,
    body: `<p><b>${esc(b.title)}</b></p><label class="field"><span>Şu an kaçıncı sayfadasınız?</span><input id="tm-page" type="number" inputmode="numeric" min="0" value="${esc(b.currentPage || '')}"></label>`,
    foot: `<button class="btn" data-x="cancel">Kaydetmeden kapat</button><button class="btn primary" data-x="save">💾 Kaydet</button>`,
  });
  $('[data-x="cancel"]', s).onclick = async () => { DB.setSettings({ timer: null }); await closeSheet(); rerender(); };
  $('[data-x="save"]', s).onclick = async () => {
    const page = parseInt($('#tm-page', s).value, 10) || 0;
    const prev = parseInt(b.currentPage, 10) || 0;
    const id = `${today()}_${b.id}`;
    const cur = DB.S.readlog.get(id);
    const rec = cur && !cur.deleted ? cur : { id, date: today(), bookId: b.id, minutes: 0, pages: 0 };
    rec.minutes = (rec.minutes || 0) + min; rec.pages = (rec.pages || 0) + Math.max(0, page - prev); rec.paper = true;
    await DB.save('readlog', rec);
    if (page) { b.currentPage = page; if (['okunacak', 'none'].includes(b.status || 'okunacak')) { b.status = 'okunuyor'; b.startDate = b.startDate || today(); b.hideHome = false; } }
    b.lastReadAt = new Date().toISOString();
    await DB.saveBook(b);
    DB.setSettings({ timer: null }); await closeSheet(); toast(`Kaydedildi ✓ ${min} dk${page > prev ? `, ${page - prev} sayfa` : ''}`); rerender();
  };
}

// ================= Yazı boyutu (bütün uygulama) =================
export function applyUiZoom() {
  const z = DB.getSettings().uiZoom || 100;
  document.documentElement.style.setProperty('--ui-zoom', String(z / 100));
  const s = DB.getSettings(), pct = (v, ok) => (ok.includes(v) ? v : 100) / 100;
  document.documentElement.style.setProperty('--nav-fs', String(pct(s.navFs, [100, 115, 130])));
  document.documentElement.style.setProperty('--nav-is', String(pct(s.navIs, [100, 125, 150])));
}
