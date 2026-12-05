// 3.6: Koleksiyonlar, Kelime defteri, Ezber kartları (Leitner), Etiket haritası, Alıntı kartı resmi,
// alıntıya sayfa fotoğrafı, Yıl karnesi. Hepsi cihazda çalışır; internet ve ücretli hizmet yok.
import * as DB from './db.js?v=3.6.2';
import * as EX from './export.js?v=3.6.2';
import * as Lock from './lock.js?v=3.6.2';
import { $, esc, view, toast, openSheet, closeSheet, confirmDialog, rerender, today, fmtDate, addDays, norm, pickFiles, loadImage } from './ui.js?v=3.6.2';
import { quoteCard, thoughtCard, thoughtTitle, thoughtText, allTags } from './cards.js?v=3.6.2';
import { noteCard, nbIsOpen } from './notes.js?v=3.6.2';

const back = '<button class="back" data-act="back" aria-label="Geri">‹</button>';

// ================= Koleksiyonlar =================
// { id, name, desc, items: [{ kind: 'quote'|'thought'|'note'|'book', id }] }
const KIND_ICON = { quote: '✍️', thought: '💡', note: '📝', book: '📘' };
function itemVisible(it) {
  if (it.kind === 'quote') return !!DB.getQuote(it.id) && !!DB.getBook((DB.getQuote(it.id) || {}).bookId);
  if (it.kind === 'thought') return !!DB.getThought(it.id);
  if (it.kind === 'note') { const n = DB.getNote(it.id); return !!n && !!DB.getNbook(n.nbId); }
  if (it.kind === 'book') return !!DB.getBook(it.id);
  return false;
}
const isLocked = (it) => (it.kind === 'thought' && !Lock.isOpen('thoughts')) || (it.kind === 'note' && !nbIsOpen((DB.getNote(it.id) || {}).nbId));

export function renderCollections() {
  const cs = DB.collections();
  let h = `<div class="topbar">${back}<h1>🗂️ Koleksiyonlar</h1><button class="btn sm primary" data-act="coll-new">➕ Yeni</button></div>`;
  if (!cs.length) h += `<div class="empty"><div class="e">🗂️</div><h3>Henüz koleksiyon yok</h3><p>Farklı kitaplardan alıntıları, düşüncelerinizi ve notlarınızı bir konu altında toplayın (ör. “Konuşmam için”, “Tez – 2. bölüm”). Bir alıntının <b>⋯</b> düğmesinden “Koleksiyona ekle”yi seçin.</p><button class="btn primary" data-act="coll-new">➕ Koleksiyon oluştur</button></div>`;
  h += cs.map((c) => { const n = (c.items || []).filter(itemVisible).length; return `<a class="card coll-card" href="#/collection/${c.id}"><b>🗂️ ${esc(c.name)}</b>${c.desc ? `<div class="small muted">${esc(c.desc)}</div>` : ''}<div class="small muted">${n} öğe</div></a>`; }).join('');
  view.innerHTML = h;
}
export function renderCollection(id) {
  const c = DB.getCollection(id);
  if (!c) { view.innerHTML = `<div class="empty"><div class="e">🔍</div><h3>Koleksiyon bulunamadı</h3><a class="btn" href="#/collections">Koleksiyonlar</a></div>`; return; }
  const items = (c.items || []).filter(itemVisible);
  const locked = items.filter(isLocked).length;
  let h = `<div class="topbar">${back}<h1></h1><button class="btn sm" data-act="coll-edit" data-id="${c.id}">✏️</button></div>
    <h2 style="margin:4px 0">🗂️ ${esc(c.name)}</h2>${c.desc ? `<p class="muted">${esc(c.desc)}</p>` : ''}
    <div class="row-actions"><button class="btn sm" data-act="coll-pdf" data-id="${c.id}">🖨️ PDF / Yazdır</button></div>`;
  if (locked) h += `<div class="banner sun small txt">🔒 ${locked} öğe kilitli bölümde; görmek için ilgili bölümün kilidini açın.</div>`;
  if (!items.length) h += `<p class="muted">Bu koleksiyon boş. Alıntıların <b>⋯</b> menüsünden “Koleksiyona ekle”yi seçin.</p>`;
  items.forEach((it, i) => {
    if (isLocked(it)) return;
    const card = it.kind === 'quote' ? quoteCard(DB.getQuote(it.id), { showBook: true })
      : it.kind === 'thought' ? thoughtCard(DB.getThought(it.id))
        : it.kind === 'note' ? noteCard(DB.getNote(it.id), { showNb: true })
          : `<a class="card" href="#/book/${esc(it.id)}" style="display:block;color:inherit;text-decoration:none">📘 <b>${esc(DB.getBook(it.id).title)}</b> <span class="small muted">${esc(DB.getBook(it.id).author || '')}</span></a>`;
    h += `<div class="coll-item">${card}<div class="coll-tools"><button data-act="coll-move" data-id="${c.id}" data-i="${i}" data-d="-1" aria-label="Yukarı">▲</button><button data-act="coll-move" data-id="${c.id}" data-i="${i}" data-d="1" aria-label="Aşağı">▼</button><button data-act="coll-rm" data-id="${c.id}" data-kind="${esc(it.kind)}" data-item="${esc(it.id)}">✕ Çıkar</button></div></div>`;
  });
  view.innerHTML = h;
}
function editCollection(id = null, then = null) {
  const c = id ? DB.getCollection(id) : null;
  const s = openSheet({
    title: c ? '✏️ Koleksiyon' : '🗂️ Yeni koleksiyon',
    body: `<label class="field"><span>Ad</span><input id="co-n" value="${esc(c ? c.name : '')}" maxlength="80"></label><label class="field"><span>Açıklama (isteğe bağlı)</span><input id="co-d" value="${esc(c ? c.desc || '' : '')}" maxlength="200"></label>`,
    foot: `${c ? '<button class="btn danger" data-x="del" style="flex:0 0 auto">🗑️</button>' : ''}<button class="btn" data-act="close-sheet">Vazgeç</button><button class="btn primary" data-x="ok">💾 Kaydet</button>`,
  });
  $('[data-x="ok"]', s).onclick = async () => {
    const name = $('#co-n', s).value.trim(); if (!name) { toast('Bir ad yazın'); return; }
    const r = await DB.save('collections', { ...(c || { items: [] }), name, desc: $('#co-d', s).value.trim() });
    await closeSheet(); if (then) then(r); else rerender();
  };
  const d = $('[data-x="del"]', s);
  if (d) d.onclick = async () => { if (await confirmDialog('Koleksiyon silinsin mi? (İçindeki alıntı ve notlar silinmez.)', 'Sil')) { await DB.remove('collections', c.id); location.hash = '#/collections'; } };
  setTimeout(() => $('#co-n', s).focus(), 200);
}
export function addToCollection(kind, itemId) {
  const cs = DB.collections();
  const s = openSheet({
    title: '🗂️ Koleksiyona ekle',
    body: `${cs.length ? `<div class="more-list tight">${cs.map((c) => { const has = (c.items || []).some((x) => x.kind === kind && x.id === itemId); return `<button data-c="${c.id}"><span>${has ? '✅' : '🗂️'}</span><b>${esc(c.name)}</b><small class="cnt">${(c.items || []).length}</small></button>`; }).join('')}</div>` : '<p class="muted">Henüz koleksiyon yok.</p>'}
      <button class="btn block mt" data-x="new">➕ Yeni koleksiyon</button>`,
  });
  const put = async (c) => {
    const items = [...(c.items || [])];
    const i = items.findIndex((x) => x.kind === kind && x.id === itemId);
    if (i >= 0) { items.splice(i, 1); toast(`“${c.name}” koleksiyonundan çıkarıldı`); } else { items.push({ kind, id: itemId }); toast(`“${c.name}” koleksiyonuna eklendi ✓`); }
    await DB.save('collections', { ...c, items });
  };
  s.querySelectorAll('[data-c]').forEach((b) => { b.onclick = async () => { await put(DB.getCollection(b.dataset.c)); await closeSheet(); rerender(); }; });
  $('[data-x="new"]', s).onclick = async () => { await closeSheet(); editCollection(null, async (c) => { await put(c); rerender(); }); };
}
function collectionPrint(c) {
  const items = (c.items || []).filter(itemVisible).filter((it) => !isLocked(it));
  let h = `<article class="print-doc"><header class="pd-head"><h1>${esc(c.name)}</h1>${c.desc ? `<p class="pd-meta">${esc(c.desc)}</p>` : ''}</header>`;
  items.forEach((it) => {
    if (it.kind === 'quote') {
      const q = DB.getQuote(it.id), b = DB.getBook(q.bookId), pl = EX.pageLabel(q);
      h += `<div class="pd-q">${q.text ? `<blockquote>${esc(q.text).replace(/\n/g, "<br>")}</blockquote>` : ''}<p class="pd-ref">— ${esc(b.author || '')}, <i>${esc(b.title)}</i>${pl ? `, s. ${esc(pl)}` : ''}</p>${q.comment ? `<p class="pd-comment">💭 ${esc(q.comment)}</p>` : ''}</div>`;
    } else if (it.kind === 'thought') {
      const t = DB.getThought(it.id); h += `<div class="pd-thought"><h3>💡 ${esc(thoughtTitle(t))}</h3><p class="pd-part">${esc(thoughtText(t)).replace(/\n/g, '<br>')}</p></div>`;
    } else if (it.kind === 'note') {
      const n = DB.getNote(it.id); h += `<div class="pd-thought"><h3>📝 ${esc(n.title || 'Not')}</h3><p class="pd-part">${esc(n.text || '').replace(/\n/g, '<br>')}</p></div>`;
    } else { const b = DB.getBook(it.id); h += `<p>📘 <b>${esc(b.title)}</b> — ${esc(b.author || '')}</p>`; }
  });
  EX.printHtml(h + '</article>');
}

// ================= Ezber kartları (Leitner) =================
// Kutu 1..5; doğru bilinen kart bir üst kutuya geçer ve daha seyrek sorulur, bilinmeyen 1. kutuya döner.
const GAP = [0, 1, 3, 7, 14, 30];
const due = (x) => x && x.box && (!x.due || x.due <= today());
export function leitnerQuotes() { return DB.allQuotes().filter((q) => q.leitner && q.leitner.box); }
export function leitnerDueCount() { return leitnerQuotes().filter((q) => due(q.leitner)).length + DB.words().filter((w) => due(w.leitner)).length; }
async function grade(store, rec, ok) {
  const l = rec.leitner || { box: 1 };
  const box = ok ? Math.min(5, (l.box || 1) + 1) : 1;
  rec.leitner = { box, due: addDays(today(), GAP[box]), seen: (l.seen || 0) + 1 };
  await DB.save(store, rec);
}
export function toggleLeitner(qid) {
  const q = DB.getQuote(qid); if (!q) return;
  if (q.leitner && q.leitner.box) { delete q.leitner; toast('Ezber kartlarından çıkarıldı'); } else { q.leitner = { box: 1, due: today() }; toast('🧠 Ezber kartlarına eklendi'); }
  DB.saveQuote(q).then(rerender);
}
export function leitnerCardHtml() {
  const qs = leitnerQuotes(), ws = DB.words().filter((w) => w.leitner);
  const n = qs.filter((q) => due(q.leitner)).length, nw = ws.filter((w) => due(w.leitner)).length;
  return `<div class="card leit"><b>🧠 Ezber kartları</b>
    <p class="hint">Önemli alıntılarınızı ve kelimelerinizi aralıklı tekrarla pekiştirin: bildiğiniz kart daha seyrek, bilmediğiniz daha sık sorulur.</p>
    <div class="row-actions"><button class="btn primary" data-act="leit-start" data-k="quote" ${n ? '' : 'disabled'} style="flex:1">✍️ Alıntılar (${n}/${qs.length})</button><button class="btn" data-act="leit-start" data-k="word" ${nw ? '' : 'disabled'} style="flex:1">📒 Kelimeler (${nw}/${ws.length})</button></div>
    ${!qs.length ? `<button class="btn sm ghost mt" data-act="leit-add3">⭐⭐⭐ alıntıların hepsini ekle</button>` : ''}</div>`;
}
export function addAllThreeStar() {
  const list = DB.allQuotes().filter((q) => q.stars === 3 && q.text && !(q.leitner && q.leitner.box));
  if (!list.length) { toast('3 yıldızlı alıntı bulunamadı'); return; }
  Promise.all(list.map((q) => { q.leitner = { box: 1, due: today() }; return DB.saveQuote(q); })).then(() => { toast(`${list.length} alıntı eklendi ✓`); rerender(); });
}
export function startLeitner(kind) {
  const deck = (kind === 'word' ? DB.words().filter((w) => due(w.leitner)) : leitnerQuotes().filter((q) => due(q.leitner))).sort(() => Math.random() - 0.5);
  if (!deck.length) { toast('Bugün sorulacak kart yok 🎉'); return; }
  let i = 0, right = 0;
  const s = openSheet({ title: kind === 'word' ? '📒 Kelime kartları' : '🧠 Alıntı kartları', body: '<div id="lk"></div>' });
  const paint = (open = false) => {
    const box = $('#lk', s); if (!box) return;
    if (i >= deck.length) { box.innerHTML = `<div class="empty"><div class="e">🎉</div><h3>Bitti</h3><p>${right} / ${deck.length} kartı bildiniz.</p><button class="btn primary" data-act="close-sheet">Kapat</button></div>`; return; }
    const x = deck[i];
    let front, backSide;
    if (kind === 'word') { front = `<div class="lk-word">${esc(x.word)}</div>`; backSide = `<div class="lk-ans">${esc(x.meaning || '(anlam yazılmamış)')}</div>${x.example ? `<p class="small muted">“${esc(x.example)}”</p>` : ''}`; }
    else { const b = DB.getBook(x.bookId); front = `<div class="lk-q serif">“${esc(x.text.length > 500 ? x.text.slice(0, 500) + '…' : x.text)}”</div><p class="small muted">Hangi kitaptan? Ne anlatıyor?</p>`; backSide = `<div class="lk-ans">📘 ${esc(b.title)} — ${esc(b.author || '')}${EX.pageLabel(x) ? ` · s. ${esc(EX.pageLabel(x))}` : ''}</div>${x.comment ? `<p class="small">💭 ${esc(x.comment)}</p>` : ''}`; }
    box.innerHTML = `<p class="small muted">${i + 1} / ${deck.length} · ${x.leitner.box}. kutu</p><div class="lk-card">${front}${open ? `<hr>${backSide}` : ''}</div>
      ${open ? `<div class="row-actions"><button class="btn" data-g="0" style="flex:1">❌ Bilemedim</button><button class="btn primary" data-g="1" style="flex:1">✅ Bildim</button></div>` : `<button class="btn primary block" data-g="show">👁️ Cevabı göster</button>`}`;
    box.querySelectorAll('[data-g]').forEach((b) => { b.onclick = async () => {
      if (b.dataset.g === 'show') { paint(true); return; }
      const ok = b.dataset.g === '1'; if (ok) right++;
      await grade(kind === 'word' ? 'words' : 'quotes', deck[i], ok); i++; paint(false);
    }; });
  };
  paint(false);
}

// ================= Kelime defteri =================
export function addWord(text = '', bookId = null, page = '') {
  const w0 = String(text || '').trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').slice(0, 60);
  const ex = String(text || '').trim();
  editWord(null, { word: w0, bookId, page, example: ex.length > w0.length + 3 ? ex.slice(0, 300) : '' });
}
function editWord(id = null, preset = {}) {
  const w = id ? DB.getWord(id) : null;
  const v = w || preset;
  const s = openSheet({
    title: w ? '✏️ Kelime' : '📒 Kelimelerime ekle',
    body: `<label class="field"><span>Kelime / terim</span><input id="w-w" value="${esc(v.word || '')}" maxlength="80"></label>
      <label class="field"><span>Anlamı (kendi cümlenizle)</span><textarea id="w-m" rows="3">${esc(v.meaning || '')}</textarea></label>
      <label class="field"><span>Geçtiği cümle (isteğe bağlı)</span><textarea id="w-e" rows="2">${esc(v.example || '')}</textarea></label>
      <label class="check"><input type="checkbox" id="w-l" ${!w || (w && w.leitner) ? 'checked' : ''}> 🧠 Ezber kartlarına ekle</label>`,
    foot: `${w ? '<button class="btn danger" data-x="del" style="flex:0 0 auto">🗑️</button>' : ''}<button class="btn" data-act="close-sheet">Vazgeç</button><button class="btn primary" data-x="ok">💾 Kaydet</button>`,
  });
  $('[data-x="ok"]', s).onclick = async () => {
    const word = $('#w-w', s).value.trim(); if (!word) { toast('Kelimeyi yazın'); return; }
    const rec = { ...(w || { bookId: v.bookId || null, page: v.page || '' }), word, meaning: $('#w-m', s).value.trim(), example: $('#w-e', s).value.trim() };
    if ($('#w-l', s).checked) rec.leitner = rec.leitner || { box: 1, due: today() }; else delete rec.leitner;
    await DB.save('words', rec); await closeSheet(); toast('Kaydedildi ✓'); if (location.hash.startsWith('#/words')) rerender();
  };
  const d = $('[data-x="del"]', s); if (d) d.onclick = async () => { if (await confirmDialog('Kelime silinsin mi?', 'Sil')) { await DB.remove('words', w.id); await closeSheet(); rerender(); } };
  setTimeout(() => { const x = $(v.word ? '#w-m' : '#w-w', s); if (x) x.focus(); }, 200);
}
let wordQ = '';
export function renderWords() {
  const all = DB.words().sort((a, b) => a.word.localeCompare(b.word, 'tr'));
  const list = wordQ ? all.filter((w) => norm([w.word, w.meaning, w.example].join(' ')).includes(norm(wordQ))) : all;
  const nDue = all.filter((w) => due(w.leitner)).length;
  let h = `<div class="topbar">${back}<h1>📒 Kelimelerim</h1><button class="btn sm primary" data-act="word-new">➕</button></div>
    <p class="hint">Okurken bir kelimeyi seçip <b>📒 Kelime</b>'ye basın ya da buradan ekleyin.</p>
    <div class="row-actions"><input id="w-q" class="grow" placeholder="Kelimelerde ara" value="${esc(wordQ)}" style="border:2px solid var(--line);border-radius:12px;padding:8px 10px;background:var(--card);color:var(--ink);font:inherit"><button class="btn" data-act="leit-start" data-k="word" ${nDue ? '' : 'disabled'}>🧠 Çalış (${nDue})</button></div>`;
  if (!all.length) h += `<div class="empty"><div class="e">📒</div><h3>Kelime defteriniz boş</h3><p>Okurken anlamını bilmediğiniz kelimeleri buraya toplayın.</p></div>`;
  h += list.map((w) => { const b = w.bookId ? DB.getBook(w.bookId) : null; return `<button class="card word-card" data-act="word-edit" data-id="${w.id}"><b>${esc(w.word)}</b>${w.leitner ? ` <span class="badge">🧠 ${w.leitner.box}</span>` : ''}<div>${esc(w.meaning || '')}</div>${b ? `<div class="small muted">📘 ${esc(b.title)}${w.page ? ` · s. ${esc(w.page)}` : ''}</div>` : ''}</button>`; }).join('');
  view.innerHTML = h;
  const q = $('#w-q'); q.oninput = () => { wordQ = q.value; const pos = q.selectionStart; renderWords(); const n = $('#w-q'); n.focus(); n.setSelectionRange(pos, pos); };
}

// ================= Etiket haritası =================
export function tagMapHtml() {
  const tags = allTags().slice(0, 36); if (tags.length < 2) return '<p class="muted">Haritanın oluşması için en az iki etiket gerekir.</p>';
  const names = tags.map(([t]) => t), idx = new Map(names.map((t, i) => [t, i]));
  const recs = [...DB.allQuotes(), ...(Lock.isOpen('thoughts') ? DB.thoughts() : [])];
  const pair = new Map();
  recs.forEach((r) => { const ts = [...new Set(r.tags || [])].filter((t) => idx.has(t)); for (let a = 0; a < ts.length; a++) for (let b = a + 1; b < ts.length; b++) { const k = [idx.get(ts[a]), idx.get(ts[b])].sort((x, y) => x - y).join('-'); pair.set(k, (pair.get(k) || 0) + 1); } });
  const W = 400, H = 400, cx = 200, cy = 200, R = 150, max = tags[0][1];
  const pos = names.map((_, i) => { const a = (i / names.length) * Math.PI * 2 - Math.PI / 2; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  const maxW = Math.max(1, ...pair.values());
  let svg = `<svg class="tag-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Etiket haritası">`;
  for (const [k, w] of pair) { const [a, b] = k.split('-').map(Number); svg += `<line x1="${pos[a][0].toFixed(1)}" y1="${pos[a][1].toFixed(1)}" x2="${pos[b][0].toFixed(1)}" y2="${pos[b][1].toFixed(1)}" stroke-width="${(1 + 4 * w / maxW).toFixed(1)}" opacity="${(0.25 + 0.6 * w / maxW).toFixed(2)}"/>`; }
  tags.forEach(([t, n], i) => {
    const r = 5 + 9 * Math.sqrt(n / max), [x, y] = pos[i], right = x >= cx;
    svg += `<a href="#/tag/${encodeURIComponent(t)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/><text x="${(x + (right ? r + 3 : -r - 3)).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}">${esc(t.length > 14 ? t.slice(0, 13) + '…' : t)}</text></a>`;
  });
  return svg + `</svg><p class="hint">Çizgiler aynı alıntıda${Lock.isOpen('thoughts') ? ' ya da düşüncede' : ''} birlikte kullanılan etiketleri bağlar; kalın çizgi daha sık birlikte demektir. En çok kullanılan ${tags.length} etiket gösterilir.</p>`;
}

// ================= Alıntı kartı resmi =================
function wrapLines(ctx, text, maxW) {
  const out = [];
  String(text).split(/\n+/).forEach((para) => {
    let line = '';
    para.split(/\s+/).forEach((w) => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; });
    if (line) out.push(line);
  });
  return out;
}
const CARD_THEMES = [['#7C5CFF', '#FF5DA2', '#fff'], ['#10B8A6', '#2F9BFF', '#fff'], ['#FBF5E6', '#F1E4D6', '#2B2B2B'], ['#1b1826', '#3a3350', '#F3EFFF']];
async function drawQuoteCard(q, theme = 0) {
  const b = DB.getBook(q.bookId);
  const [c1, c2, fg] = CARD_THEMES[theme];
  const W = 1080, H = 1350, pad = 110;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, W, H);
  try { await document.fonts.load('48px Lora'); } catch (e) { /* yazı tipi yoksa sistem yazısı */ }
  const text = q.text || q.comment || '';
  let size = 64, lines;
  for (; size >= 30; size -= 4) { x.font = `${size}px Lora, Georgia, serif`; lines = wrapLines(x, text, W - pad * 2); if (lines.length * size * 1.45 < H - 520) break; }
  if (lines.length * size * 1.45 >= H - 520) { const max = Math.floor((H - 520) / (size * 1.45)); lines = lines.slice(0, max); lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, '') + '…'; }
  x.fillStyle = fg; x.globalAlpha = 0.25; x.font = '220px Georgia, serif'; x.fillText('“', pad - 20, 300); x.globalAlpha = 1;
  x.font = `${size}px Lora, Georgia, serif`;
  const blockH = lines.length * size * 1.45; let y = Math.max(340, (H - blockH) / 2 - 40);
  lines.forEach((l) => { x.fillText(l, pad, y); y += size * 1.45; });
  y += 30; x.font = '800 40px Nunito, system-ui, sans-serif';
  x.fillText(`— ${b.author || ''}`.trim(), pad, y);
  x.font = 'italic 38px Lora, Georgia, serif'; wrapLines(x, b.title + (EX.pageLabel(q) ? `, s. ${EX.pageLabel(q)}` : ''), W - pad * 2).slice(0, 2).forEach((l) => { y += 52; x.fillText(l, pad, y); });
  x.globalAlpha = 0.6; x.font = '700 28px Nunito, system-ui, sans-serif'; x.fillText('📚 Kitap & Notlarım', pad, H - 70); x.globalAlpha = 1;
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}
export async function openQuoteImage(qid) {
  const q = DB.getQuote(qid); if (!q) return;
  let theme = 0, blob = null, url = '';
  const s = openSheet({
    title: '🖼️ Alıntı kartı',
    body: `<img id="qi-img" class="qi-img" alt="Alıntı kartı önizleme"><div class="seg mt">${CARD_THEMES.map((t, i) => `<button type="button" data-t="${i}" class="${i ? '' : 'on'}" style="background:linear-gradient(130deg,${t[0]},${t[1]});color:${t[2]}">Aa</button>`).join('')}</div>
      <p class="hint">Uzun alıntılar karta sığacak kadar kısaltılır.</p>`,
    foot: `<button class="btn" data-x="dl">⬇️ Kaydet</button><button class="btn primary" data-x="share">📤 Paylaş</button>`,
    onClose: () => { if (url) URL.revokeObjectURL(url); },
  });
  const draw = async () => { blob = await drawQuoteCard(q, theme); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); const im = $('#qi-img', s); if (im) im.src = url; };
  s.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { theme = +b.dataset.t; s.querySelectorAll('[data-t]').forEach((z) => z.classList.toggle('on', z === b)); draw(); }; });
  const name = `alinti-${EX.safeName((DB.getBook(q.bookId) || {}).title || 'kart')}.png`;
  $('[data-x="dl"]', s).onclick = async () => { if (blob) { const r = await EX.saveFile(blob, name); if (r !== 'cancelled') toast('Resim kaydedildi ✓'); } };
  $('[data-x="share"]', s).onclick = async () => {
    if (!blob) return;
    const f = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { /* vazgeçildi */ } }
    else { const r = await EX.saveFile(blob, name); if (r !== 'cancelled') toast('Paylaşım desteklenmiyor; resim kaydedildi'); }
  };
  draw();
}

// ================= Alıntıya sayfa fotoğrafı =================
export async function attachQuotePhoto(qid) {
  const q = DB.getQuote(qid); if (!q) return;
  const [file] = await pickFiles({ capture: false }); if (!file) return;
  try {
    const img = await loadImage(file); const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
    const old = q.photoId;
    const f = await DB.putFile({ id: 'qp-' + DB.uid(), name: 'sayfa.jpg', type: 'image/jpeg', size: blob.size, blob, kind: 'qphoto', owner: q.id });
    q.photoId = f.id; await DB.saveQuote(q);
    if (old) await DB.deleteFile(old);
    toast('📷 Sayfa fotoğrafı eklendi'); rerender();
  } catch (e) { toast('Fotoğraf açılamadı'); }
}
export async function viewQuotePhoto(qid) {
  const q = DB.getQuote(qid); if (!q || !q.photoId) return;
  const f = await DB.getFile(q.photoId); if (!f || !f.blob) { toast('Fotoğraf bulunamadı'); return; }
  const url = URL.createObjectURL(f.blob);
  const s = openSheet({
    title: '📷 Sayfa fotoğrafı', wide: true, body: `<img class="photo-full" src="${url}" alt="">`,
    foot: `<button class="btn danger" data-x="rm" style="flex:0 0 auto">🗑️</button><button class="btn" data-x="new">🔁 Değiştir</button><button class="btn primary" data-x="dl">⬇️ Kaydet</button>`,
    onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000),
  });
  $('[data-x="dl"]', s).onclick = () => EX.saveFile(f.blob, 'alinti-sayfa.jpg');
  $('[data-x="new"]', s).onclick = async () => { await closeSheet(); attachQuotePhoto(qid); };
  $('[data-x="rm"]', s).onclick = async () => { if (!(await confirmDialog('Sayfa fotoğrafı kaldırılsın mı?', 'Kaldır'))) return; await DB.deleteFile(q.photoId); delete q.photoId; await DB.saveQuote(q); rerender(); };
}

// ================= Alıntı ⋯ menüsü =================
export function quoteMenu(qid) {
  const q = DB.getQuote(qid); if (!q) return;
  const inL = q.leitner && q.leitner.box;
  const s = openSheet({
    title: 'Alıntı',
    body: `<div class="more-list tight">
      <button data-m="img"><span>🖼️</span><b>Alıntı kartı (resim)</b><em>›</em></button>
      <button data-m="thought"><span>💡</span><b>Bu alıntıdan düşünce yaz</b><em>›</em></button>
      <button data-m="coll"><span>🗂️</span><b>Koleksiyona ekle</b><em>›</em></button>
      <button data-m="photo"><span>📷</span><b>${q.photoId ? 'Sayfa fotoğrafını göster' : 'Sayfa fotoğrafı ekle'}</b><em>›</em></button>
      <button data-m="leit"><span>🧠</span><b>${inL ? 'Ezber kartlarından çıkar' : 'Ezber kartlarına ekle'}</b><em>›</em></button>
    </div>`,
  });
  s.querySelectorAll('[data-m]').forEach((b) => { b.onclick = async () => {
    const m = b.dataset.m; await closeSheet();
    if (m === 'img') openQuoteImage(qid);
    if (m === 'coll') addToCollection('quote', qid);
    if (m === 'photo') { if (q.photoId) viewQuotePhoto(qid); else attachQuotePhoto(qid); }
    if (m === 'leit') toggleLeitner(qid);
    if (m === 'thought') { const el = document.createElement('button'); el.dataset.id = qid; hooksMore.quoteThought && hooksMore.quoteThought(el); }
  }; });
}
export const hooksMore = { quoteThought: null };

// ================= Yıl karnesi =================
export function yearCard(year = today().slice(0, 4)) {
  const y = String(year);
  const finished = DB.books().filter((b) => b.status === 'bitti' && (b.endDate || '').startsWith(y));
  const log = DB.readlog().filter((r) => (r.date || '').startsWith(y));
  const minutes = log.reduce((s, r) => s + (r.minutes || 0), 0), pages = log.reduce((s, r) => s + (r.pages || 0), 0);
  const qs = DB.allQuotes().filter((q) => (q.createdAt || '').startsWith(y));
  const top = (arr) => { const m = new Map(); arr.forEach((k) => k && m.set(k, (m.get(k) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5); };
  const authors = top(finished.map((b) => (b.author || '').split(/[,;]/)[0].trim()));
  const tags = top(qs.flatMap((q) => q.tags || []));
  const days = [...new Set(log.filter((r) => r.minutes || r.pages).map((r) => r.date))].sort();
  let best = 0, run = 0, prev = null;
  days.forEach((d) => { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
  const fav = qs.filter((q) => q.stars === 3 && q.text).slice(0, 5);
  const g = (DB.getSettings().goals || {}).books || 0;
  let h = `<article class="print-doc"><header class="pd-head"><h1>📚 ${esc(y)} okuma karnem</h1><p class="pd-meta">Kitap & Notlarım · ${esc(fmtDate(today()))}</p></header>
    <table class="pd-table"><tr><td>✅ Bitirilen kitap</td><td><b>${finished.length}</b>${g ? ` / hedef ${g}` : ''}</td></tr>
    <tr><td>✍️ Kaydedilen alıntı</td><td><b>${qs.length}</b></td></tr>
    ${minutes ? `<tr><td>⏱️ Okuma süresi</td><td><b>${minutes >= 60 ? `${Math.floor(minutes / 60)} saat ` : ''}${minutes % 60} dk</b></td></tr>` : ''}
    ${pages ? `<tr><td>📄 Okunan sayfa (kayıtlı)</td><td><b>${pages}</b></td></tr>` : ''}
    ${best ? `<tr><td>🔥 En uzun okuma serisi</td><td><b>${best} gün</b></td></tr>` : ''}</table>`;
  if (finished.length) h += `<h2>Okuduğum kitaplar</h2><ol>${finished.sort((a, b) => (a.endDate || '').localeCompare(b.endDate || '')).map((b) => `<li><b>${esc(b.title)}</b> — ${esc(b.author || '')}${b.rating ? ` ${'★'.repeat(b.rating)}` : ''} <small>(${esc(fmtDate(b.endDate))})</small></li>`).join('')}</ol>`;
  if (authors.length) h += `<h2>En çok okuduğum yazarlar</h2><p>${authors.map(([a, n]) => `${esc(a)} (${n})`).join(', ')}</p>`;
  if (tags.length) h += `<h2>En çok not aldığım konular</h2><p>${tags.map(([t, n]) => `#${esc(t)} (${n})`).join(', ')}</p>`;
  if (fav.length) h += `<h2>Yılın alıntıları</h2>${fav.map((q) => { const b = DB.getBook(q.bookId); return `<div class="pd-q"><blockquote>${esc(q.text)}</blockquote><p class="pd-ref">— ${esc(b.author || '')}, <i>${esc(b.title)}</i></p></div>`; }).join('')}`;
  EX.printHtml(h + '</article>');
}

export const MORE_ACTIONS = {
  'coll-new': () => editCollection(),
  'coll-edit': (el) => editCollection(el.dataset.id),
  'coll-pdf': (el) => { const c = DB.getCollection(el.dataset.id); if (c) collectionPrint(c); },
  'coll-rm': async (el) => { const c = DB.getCollection(el.dataset.id); if (!c) return; await DB.save('collections', { ...c, items: c.items.filter((x) => !(x.kind === el.dataset.kind && x.id === el.dataset.item)) }); rerender(); },
  'coll-move': async (el) => {
    const c = DB.getCollection(el.dataset.id); if (!c) return;
    const vis = c.items.filter(itemVisible), i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= vis.length) return;
    [vis[i], vis[j]] = [vis[j], vis[i]];
    await DB.save('collections', { ...c, items: [...vis, ...c.items.filter((x) => !itemVisible(x))] }); rerender();
  },
  'quote-more': (el) => quoteMenu(el.dataset.id),
  'quote-photo': (el) => viewQuotePhoto(el.dataset.id),
  'leit-start': (el) => startLeitner(el.dataset.k),
  'leit-add3': () => addAllThreeStar(),
  'word-new': () => editWord(),
  'word-edit': (el) => editWord(el.dataset.id),
  'year-card': (el) => yearCard(el.dataset.y),
};
