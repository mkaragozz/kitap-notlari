// 🖼️ Kitap görselleri: ön kapak dışında arka kapak ve istenen kadar ek görsel.
// Görseller dosya deposunda (kind: 'bimg', owner: kitap kimliği) durur; kitapta yalnızca liste tutulur:
// b.images = [{ id: dosya kimliği, label: 'arka' | '' }]
import * as DB from './db.js?v=3.6.2';
import { $, esc, toast, openSheet, pickFiles, loadImage } from './ui.js?v=3.6.2';

export const MAX_IMAGES = 12;
const urls = new Map(); // dosya kimliği → blob adresi
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const LABEL = { arka: 'Arka kapak', '': 'Görsel' };

export const imagesOf = (b) => (Array.isArray(b && b.images) ? b.images.filter((x) => x && typeof x.id === 'string') : []);

async function urlOf(id) {
  if (urls.has(id)) return urls.get(id);
  const f = await DB.getFile(id).catch(() => null);
  if (!f || !f.blob) return '';
  const u = URL.createObjectURL(f.blob); urls.set(id, u); return u;
}
/** Ekrandaki bekleyen kitap görsellerini yükle */
export async function hydrate(root = document) {
  for (const img of root.querySelectorAll('img[data-bimg]')) {
    const id = img.dataset.bimg; img.removeAttribute('data-bimg');
    const u = await urlOf(id); if (u) img.src = u; else img.closest('.bimg')?.classList.add('missing');
  }
}

/** Fotoğrafı küçült (yazılar okunabilsin diye uzun kenar 1600 px) */
async function shrink(file) {
  const img = await loadImage(file);
  const s = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((bl) => (bl ? ok(bl) : no(new Error('resim'))), 'image/jpeg', 0.85));
}

/** Kitap sayfasındaki görsel şeridi */
export function stripHtml(b) {
  const list = imagesOf(b);
  if (!list.length) return '';
  return `<div class="bimg-strip">${list.map((x, i) => `<button type="button" class="bimg" data-act="bimg-view" data-id="${esc(b.id)}" data-i="${i}" aria-label="${esc(LABEL[x.label] || 'Görsel')}"><img data-bimg="${esc(x.id)}" src="${BLANK}" alt="">${x.label === 'arka' ? '<small>Arka kapak</small>' : ''}</button>`).join('')}</div>`;
}

/** Büyük görünüm: önceki / sonraki, telefona kaydet */
export function view(b, i = 0) {
  const list = imagesOf(b); if (!list.length) return;
  let k = Math.max(0, Math.min(list.length - 1, i));
  const s = openSheet({
    title: '🖼️ ' + (b.title || 'Kitap'), wide: true,
    body: `<div class="bimg-full"><img alt=""></div><div class="small muted" style="text-align:center" data-x="cap"></div>`,
    foot: `${list.length > 1 ? '<button class="btn" data-x="prev">‹</button><button class="btn" data-x="next">›</button>' : ''}<button class="btn" data-act="close-sheet">Kapat</button><button class="btn primary" data-x="dl">⬇️ Kaydet</button>`,
  });
  const show = async () => {
    $('img', s).src = (await urlOf(list[k].id)) || BLANK;
    $('[data-x="cap"]', s).textContent = `${LABEL[list[k].label] || 'Görsel'} · ${k + 1} / ${list.length}`;
  };
  s.addEventListener('click', async (e) => {
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'prev') { k = (k - 1 + list.length) % list.length; show(); }
    if (x.dataset.x === 'next') { k = (k + 1) % list.length; show(); }
    if (x.dataset.x === 'dl') {
      const f = await DB.getFile(list[k].id).catch(() => null); if (!f || !f.blob) { toast('Görsel bulunamadı'); return; }
      const u = URL.createObjectURL(f.blob); const a = document.createElement('a');
      a.href = u; a.download = `${(b.title || 'kitap').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'kitap'}-${k + 1}.jpg`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    }
  });
  show();
}

/**
 * Kitap formundaki "Görseller" bölümü. Değişiklikler Kaydet'e basılınca yazılır.
 * box: bölümün kabı. Döner: { save(bookId) → yeni liste, blobs() → okuma için mevcut görseller }
 */
export function formSection(box, b) {
  let items = imagesOf(b).map((x) => ({ ...x })); // { id?, label, blob?, url? }
  const removed = [];
  const render = async () => {
    const hasBack = items.some((x) => x.label === 'arka');
    box.innerHTML = `<div class="bimg-strip">${items.map((x, i) => `<div class="bimg"><img ${x.url ? `src="${esc(x.url)}"` : `data-bimg="${esc(x.id)}" src="${BLANK}"`} alt=""><small>${esc(LABEL[x.label] || 'Görsel')}</small><button type="button" class="bimg-x" data-bx="del" data-i="${i}" aria-label="Görseli kaldır">✕</button>${x.label !== 'arka' && !hasBack ? `<button type="button" class="bimg-lbl" data-bx="back" data-i="${i}">Arka kapak yap</button>` : ''}</div>`).join('')}</div>
      <div class="row-actions" style="margin:8px 0 0">${hasBack ? '' : '<button type="button" class="btn sm" data-bx="add-back">📷 Arka kapak ekle</button>'}<button type="button" class="btn sm" data-bx="add">＋ Görsel ekle</button></div>
      ${items.length ? '' : '<p class="hint" style="margin:6px 0 0">Arka kapak, iç kapak, imza sayfası gibi görselleri ekleyebilirsiniz (en çok 12).</p>'}`;
    hydrate(box);
  };
  const add = async (label) => {
    const room = MAX_IMAGES - items.length;
    if (room <= 0) { toast(`En çok ${MAX_IMAGES} görsel eklenebilir`); return; }
    const files = (await pickFiles({ multiple: label !== 'arka' })).filter((f) => /^image\//.test(f.type || 'image/')).slice(0, room);
    for (const f of files) {
      try { const blob = await shrink(f); items.push({ label: label === 'arka' && !items.some((x) => x.label === 'arka') ? 'arka' : '', blob, url: URL.createObjectURL(blob) }); } catch (e) { toast('Bir resim açılamadı'); }
    }
    render();
  };
  box.addEventListener('click', (e) => {
    const x = e.target.closest('[data-bx]'); if (!x) return;
    e.preventDefault(); e.stopPropagation();
    const i = parseInt(x.dataset.i, 10);
    if (x.dataset.bx === 'add') add('');
    if (x.dataset.bx === 'add-back') add('arka');
    if (x.dataset.bx === 'back' && items[i]) { items.forEach((y) => { if (y.label === 'arka') y.label = ''; }); items[i].label = 'arka'; render(); }
    if (x.dataset.bx === 'del' && items[i]) { const [r] = items.splice(i, 1); if (r.id) removed.push(r.id); if (r.url) URL.revokeObjectURL(r.url); render(); }
  });
  render();
  return {
    async save(bookId) {
      for (const id of removed) { await DB.deleteFile(id); const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } }
      const out = [];
      for (const x of items) {
        if (x.blob) {
          const f = await DB.putFile({ id: 'bi-' + DB.uid(), name: 'kitap-gorsel.jpg', type: 'image/jpeg', size: x.blob.size, blob: x.blob, kind: 'bimg', owner: bookId });
          urls.set(f.id, x.url); out.push({ id: f.id, label: x.label });
        } else out.push({ id: x.id, label: x.label });
      }
      return out;
    },
    /** Yazı okuma için seçilebilecek görseller: [{ label, get: () => Blob }] */
    sources() {
      return items.map((x) => ({ label: LABEL[x.label] || 'Görsel', thumb: x.url || '', id: x.id, get: async () => x.blob || (await DB.getFile(x.id).catch(() => null))?.blob }));
    },
  };
}

/** Kitabı silinmiş ya da listeden çıkarılmış görsel dosyalarını temizle */
export async function sweep() {
  const used = new Set();
  for (const b of DB.S.books.values()) if (!b.deleted) imagesOf(b).forEach((x) => used.add(x.id));
  for (const f of await DB.allFiles()) if (f.kind === 'bimg' && !used.has(f.id)) await DB.deleteFile(f.id);
}

