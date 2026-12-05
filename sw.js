// Çevrimdışı çalışma için önbellek. Sürüm değişince eski önbellek silinir.
// Yeni sürüm hemen devreye girer; açık sayfa kendini yeniler ve "Uygulama güncellendi" der.
//
// SÜRÜM DEĞİŞTİRİRKEN: aşağıdaki V değerini ve tüm dosyalardaki "?v=..." eklerini birlikte değiştirin
// (index.html, *.js içindeki import satırları). Sürüm eki her dosyaya yeni bir adres verir; böylece
// GitHub'ın önbelleği eski dosyayı veremez ve eski/yeni dosyalar karışmaz.
const V = '3.6.3';
const VERSION = 'kn-v' + V;
const MODS = ['app', 'ui', 'db', 'cards', 'lock', 'scanner', 'thoughts', 'journal', 'export', 'notes', 'guide', 'lists', 'reader', 'articles', 'blog', 'reports', 'extras', 'crypto', 'secure', 'more', 'bookimg', 'ocr'].map((m) => `${m}.js?v=${V}`);
const SHELL = ['./', 'index.html', `styles.css?v=${V}`, ...MODS, 'lib/html5-qrcode.min.js?v=2.3.8', 'lib/pdf.min.js?v=4.10.38', 'lib/pdf.worker.min.js?v=4.10.38', 'lib/mammoth.browser.min.js?v=1.13.0', 'lib/jszip.min.js?v=3.10.1',
  'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png', 'privacy.html'];
const CDN = /^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== SHARE && k !== OCR).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Telefonun "Paylaş" menüsünden gelen kitap sayfası / kapak resmi: geçici olarak saklanır, uygulama açılınca forma eklenir
const SHARE = 'kn-share';
// Fotoğraftan yazı okuma dosyaları (~6 MB): ilk kullanımda indirilir, sürüm değişince yeniden indirilmesin diye ayrı önbellekte durur
const OCR = 'kn-ocr-7.0.0';
async function receiveShare(req) {
  try {
    const fd = await req.formData();
    const c = await caches.open(SHARE);
    const s = (k) => String(fd.get(k) || '').slice(0, k === 'text' ? 8000 : 2000);
    await c.put('share-data', new Response(JSON.stringify({ title: s('title'), text: s('text'), url: s('url'), at: Date.now() }), { headers: { 'Content-Type': 'application/json' } }));
    const img = fd.get('image');
    if (img && typeof img === 'object' && /^image\//.test(img.type || '') && img.size < 15 * 1048576) await c.put('share-image', new Response(img, { headers: { 'Content-Type': img.type } }));
    else await c.delete('share-image');
  } catch (err) { /* paylaşım okunamadı: uygulama yine açılır */ }
  return Response.redirect('./#/shared', 303);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) { e.respondWith(receiveShare(req)); return; }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Aynı sitedeki ayrı uygulama (Vadeli Tarayıcı, /vadeli/): kendi service worker'ı yönetir, burada hiç karışma.
  if (url.origin === location.origin && url.pathname.includes('/vadeli/')) return;
  if (url.origin === location.origin && url.pathname.includes('/lib/ocr/')) {
    e.respondWith(caches.open(OCR).then(async (c) => {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  // Uygulama dosyaları: bu sürümün önbelleğinden (hızlı ve internetsiz açılır).
  // Güncelleme: uygulama dosyaları değiştiğinde yukarıdaki VERSION değeri de değiştirilmelidir;
  // tarayıcı yeni sw.js'i görünce bütün dosyaları birlikte yeniden indirir.
  if (url.origin === location.origin) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const nav = req.mode === 'navigate';
        // Sayfa adresi "?r=..." gibi ekler taşıyabilir; uygulama dosyalarında ise sürüm eki birebir eşleşmeli.
        const hit = nav ? await c.match('index.html') : await c.match(req);
        if (hit) return hit;
        if (url.pathname.includes('/lib/')) { try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; } catch (err) { return Response.error(); } }
        try { return await fetch(req); } catch (err) { return nav ? c.match('index.html') : Response.error(); }
      })
    );
    return;
  }
  // Kütüphaneler ve yazı tipleri: önce önbellek
  if (CDN.test(req.url)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
  }
  // Diğerleri (ISBN servisleri) her zaman ağdan
});
