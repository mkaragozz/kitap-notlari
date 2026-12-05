---
name: kitap-notlari-bakim
description: Kitap & Notlarım uygulamasında (mkaragozz.github.io/kitap-notlari, bu depo) değişiklik, yeni özellik, hata düzeltme, tasarım düzenlemesi ya da yayınlama yapılırken kullanılır — kullanıcı "uygulamaya şunu ekle", "şu düğmeyi taşı", "telefonda şu çalışmıyor", "ekran görüntüsündeki yeri değiştir", "yayınla", "sürüm", "güncelleme gelmedi" gibi bir şey dediğinde, bu depoda herhangi bir .js/.css/.html dosyasına dokunmadan önce MUTLAKA bu skill'i oku.
---

# Kitap & Notlarım: bakım ve geliştirme

Uygulama derleme adımı olmayan, saf JavaScript (ES modülleri) ile yazılmış, internetsiz çalışan bir PWA'dır.
GitHub Pages `main` dalından yayınlanır. Kullanıcı Türkçe konuşur, teknik terim bilmez, telefonda kullanır.

## Kullanıcıyla çalışma kuralları (neden önemli)

- **Türkçe, sade dil.** Kod, commit, dal adı gibi terimleri kullanıcıya açıklamadan kullanma.
- **Önce göster, sonra yayınla.** Her değişiklikten sonra telefon boyutunda (360×800, deviceScaleFactor 2)
  ekran görüntüsü al ve `SendUserFile` ile gönder. Kullanıcı açıkça **"yayınla"** demeden `main`e birleştirme.
  Kullanıcı, görmediği bir şeyin canlıya çıkmasını istemiyor.
- **Emin olmadığında sor.** Kullanıcı "tereddütte kaldığında bana soru sor" dedi. Ama bariz kararlar için
  soru sorup bekletme; önerini yap, ekran görüntüsünde göster, değiştirmek isterse söyler.
- Kullanıcı ekran görüntüsü üzerinde renkli kalemle işaret koyarak istek yapar ("kırmızıyla işaretlediğim yere…").
  Her işareti tek tek eşleştir, yanıtta her rengi ayrı madde olarak karşıla.
- Tasarım tercihi: **pratik, derli toplu, kalabalık olmayan.** Aynı işi yapan ikinci bir düğme ekleme.
- Sürüm numarası **üç haneli** (kullanıcının isteği, 27.11.2026): her güncelleme son haneyi artırır (3.5.1 → 3.5.2);
  çok büyük bir yenilikte orta hane artar ve son hane sıfırlanır (3.6.0). Ana dalda kullanılmış numarayı tekrar kullanma.

## Dosya haritası

| Dosya | Ne var |
|---|---|
| `index.html` | Kabuk; açılış bekçisi (`window.__knStarted` gelmezse "🔄 Onar ve yeniden aç" = `window.__knRepair`) |
| `app.js` | Yönlendirme (`route()`, `NAV_OF`, `NAV_ITEMS`), ana sayfa (`renderHome`), kitap formu, alıntı editörü, Diğer (`renderMore`), Ayarlar alt sayfaları, açılış göçleri (migration) ve `APP_VERSION` |
| `db.js` | IndexedDB (`DB_VERSION`, `STORES`, `files` deposu), ayar varsayılanları (`DEFAULTS`), yedek al/içe aktar |
| `lists.js` | Kitap bölümleri: `LISTS`, `SECTION_ROUTES`, `PRIVATE_LOCK`, liste kartları, kategoriler, katalog PDF |
| `reader.js` | E-kitap okuyucu (PDF/Word/TXT/EPUB), vurgular, "Alıntılarıma aktar" |
| `cards.js`, `export.js` | Alıntı/düşünce kartları; PDF/Word/Excel dışa aktarma, kaynak satırı |
| `articles.js`, `blog.js`, `notes.js`, `thoughts.js`, `journal.js`, `reports.js` | Bölümler |
| `lock.js` | PIN, kurtarma kodu, bölüm kilitleri (`isOpen(section)`), `onLock` kancaları, `markOpen()` |
| `crypto.js` | Web Crypto: AES-GCM 256, PBKDF2-SHA-256 600.000 tur. Rastgele ana anahtar (MK) hem parolayla hem kurtarma koduyla sarılır (`setupCrypt`, `unlockMk`, `rewrapPassword`, `rewrapCode`); şifreli yedek (`encryptBackup`). Ek kütüphane yok |
| `secure.js` | Ayarlar → 🔐 Şifreleme; kurtarma kodu gösterimi; şifreli yedek akışları; 🗄️ kasa aç/kapat, kasa kilit ekranı (`renderVaultLock`), `prepareRestore` |
| `extras.js` | 3.6 hafif özellikler: yazar sayfası, bugünün alıntısı, kitap ayrıntıları (raf, seri, ödünç, öneren, fiyat), değerlendirme formu, bitirme hedefi, okuma hedefi + seri, kâğıt kitap zamanlayıcısı, yazı boyutu |
| `more.js` | 3.6: koleksiyonlar, kelime defteri, ezber kartları (Leitner, 5 kutu), etiket haritası (SVG), alıntı kartı resmi (canvas), alıntıya sayfa fotoğrafı, yıl karnesi, alıntı ⋯ menüsü |
| `scanner.js` | Tam ekran barkod okuyucu, ISBN hafızası, arama siteleri |
| `guide.js` | Uygulama içi kullanım kılavuzu: **arayüz değiştiyse burayı da güncelle** |
| `ui.js`, `styles.css` | Ortak yardımcılar; stiller (yeni stiller dosyanın sonuna `/* ---------- X.Y: … ---------- */` başlığıyla eklenir) |
| `sw.js` | Service worker: `V`, `MODS` listesi, önbellek |
| `privacy.html` | Gizlilik politikası (iletişim: kullanıcının verdiği e-posta) |
| `KULLANIM.md`, `YAPILACAKLAR.md` | Kullanıcıya yönelik notlar; ertelenen işler (Play Store yüklemesi gibi) |
| `lib/` | Yerel kopya kütüphaneler + LICENSE: html5-qrcode 2.3.8, pdf.js 4.10.38 legacy (ES modülü, `import()` ile; `isEvalSupported:false`; metin katmanı `new TextLayer(...).render()`), mammoth 1.13.0, jszip 3.10.1, docx 8.5.0. Excel (.xlsx) SheetJS olmadan `export.js` içindeki küçük yazıcıyla (JSZip) üretilir |

## Altın kural: sürüm eki

Her `import` satırı ve `index.html`deki her yerel dosya `?v=X.Y` ekiyle yüklenir. `sw.js` içindeki `V` ve
`app.js` içindeki `APP_VERSION` aynı sayıyı taşır. **Herhangi bir uygulama dosyası değiştiğinde üçü birlikte
yükseltilmeli.** Atlanırsa telefonda eski ve yeni dosyalar karışır ve boş sayfa açılır (2.1'de yaşandı).

```bash
python3 .claude/skills/kitap-notlari-bakim/scripts/bump_version.py 3.3   # hepsini birden yükseltir ve doğrular
```

Yeni bir `.js` modülü eklersen `sw.js` içindeki `MODS` listesine de ekle; yoksa internetsiz açılmaz.
`lib/` kütüphanelerinin kendi sürüm ekleri vardır (`pdf.min.js?v=3.11.174`); bunlara elle `sed` uygulama — eski bir
toplu değiştirme bunları `3.31.174` yapmıştı. Betik yalnızca tam eşleşen eki değiştirir.
`sw.js` `/vadeli/` yolunu bilerek atlar (aynı sitede ayrı uygulama vardı); bu satırı kaldırma.

## Veri değişiklikleri

- Silme = mezar taşı (`deleted: true`, `updatedAt`). Yedek birleştirme `updatedAt`e göre yapılır; kaydı gerçekten silme.
- Yeni depo gerekiyorsa `STORES`a ekle ve `DB_VERSION`ı artır (3.6: 7; `collections`, `words`).
- **Fotoğraflar** (günlük, alıntı sayfa fotoğrafı) `files` deposunda (`kind: 'photo' | 'qphoto'`) durur, kayıtta yalnızca `fileId`;
  ekranda `hydratePhotos()` ile yüklenir. 3.6 öncesi satır içi (dataURL) fotoğrafları `migratePhotos()` açılıştan 1,5 sn sonra taşır
  (100 fotoğrafla açılış 220 ms → 3 ms). Bu fotoğraflar yedeğe **her zaman** girer; e-kitap dosyaları yalnızca seçenekle.
- **Kasa** (`DB.vault`): açıksa `moments`, `thoughts` ve `nb-private` notları diskte `{id, createdAt, updatedAt, vbox}`;
  fotoğraflar `ebox`. Kilitliyken düz metin `S`'te yoktur; bu bölümlere yazan kod kasa açıkken çalışmalı (`putMany` kilitliyken hata verir).
  Kasa kilitliyken sahipsiz dosya temizliği yapma (yazılar görünmez → hepsi sahipsiz sanılır).
- **Yedekten gelen kimlikler** `SAFE_ID` (`[A-Za-z0-9._:@-]`) ile doğrulanır: kimlikler HTML özniteliklerine yazıldığı için
  bozuk kimlik HTML enjeksiyonuna yol açar (3.6 testinde bulundu). Yeni bir başvuru alanı (`xxxId`) eklersen `REF_KEYS`e ekle.
- Mevcut kullanıcıların verisini/ayarını değiştiren her şey **tek seferlik göç** olarak yazılır: `app.js`
  açılışında `if (!st0.<bayrak>) { …; DB.setSettings({ <bayrak>: true }) }`. Örnek: `nav32` alt menüye Blog'u ekledi.
  `db.js` `DEFAULTS` yalnızca yeni kurulumları etkiler; eski kurulumlar için göç şart.
- Özel (kilitli) kayıtlar `DB.visibility.hidePrivate` ile her listeden gizlenir; yeni liste yazarken `DB.books()`/
  `DB.articles()` kullan (filtreli), `getBookRaw` yalnızca kilit ekranı kararı için.

## İş akışı

1. Önce `git fetch origin main` ve ana daldaki yeni commit'leri çalışma dalına birleştir: kullanıcı başka oturumlarda da
   bu depoda çalışıyor (ör. aynı siteye ayrı bir uygulama eklenip taşındı, sürüm yükseltildi). Ana dalda kullanılmış
   bir sürüm numarasını tekrar kullanma; bir üstüne çık.
2. İsteği maddelere ayır; belirsiz olanı sor.
3. Kodu değiştir. Bash güvenlik kontrolü `$$` ve `rm` içeren heredoc'ları engeller: çok satırlı düzenlemeler için
   betiği Write ile scratchpad'e yaz, `python3 betik.py` ile çalıştır (her `old` metnin varlığını `assert` et).
4. Sürümü yükselt (`bump_version.py`).
5. Yerel sunucu + duman testi:
   ```bash
   (curl -s -o /dev/null http://localhost:8765/ || (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)); sleep 1
   node .claude/skills/kitap-notlari-bakim/scripts/smoke_test.js <çıktı-klasörü>
   ```
   Tüm rotaları gezer, sayfa hatalarını yazar, ana sayfa ve Diğer'in ekran görüntüsünü alır. Değiştirdiğin
   ekranı ayrıca Playwright ile örnek veri girerek test et (Chromium hazır; `playwright install` çalıştırma).
   Kamera ile barkod ve dokunarak metin seçme yalnızca gerçek telefonda denenebilir; bunu kullanıcıya söyle.
6. **Güvenlik:** `python3 .claude/skills/cevrimdisi-pwa-uygulama/scripts/guvenlik_tarama.py .` (YÜKSEK = 0 olmalı;
   ORTA bulgular 3.5'te tek tek incelendi, hepsi kaçışlanmış ya da sayısal), lib/ sürümleri değiştiyse
   `bash .claude/skills/cevrimdisi-pwa-uygulama/scripts/bagimlilik_denetimi.sh pdfjs-dist@4.10.38 mammoth@1.13.0 jszip@3.10.1 html5-qrcode@2.3.8 docx@8.5.0` (28.11.2026: bilinen danışma yok).
   Güvenilmeyen HTML yalnızca etkisiz belgede (`INERT`) çözülür; yeni alanlar `esc()`/`safeSrc()` ile basılır;
   `index.html`deki satır içi betik değişirse CSP özetini güncelle. Ayrıntı: `cevrimdisi-pwa-uygulama/references/guvenlik.md`.
7. Ekran görüntülerini gönder, değişiklikleri madde madde (kullanıcının diliyle) anlat, "yayınla" de diye bekle.
8. Çalışma dalına commit + push (commit iletisi sonuna oturumun istediği atıf satırları).
9. Kullanıcı **"yayınla"** deyince: PR aç (`main` ← çalışma dalı), birleştir, sonra canlıyı doğrula:
   ```bash
   curl -s "https://mkaragozz.github.io/kitap-notlari/sw.js?t=$RANDOM" | grep -o "const V = '[0-9.]*'"
   ```
   Pages 1-3 dk gecikir; 30 sn arayla tekrar dene. Yeni sürüm görününce kullanıcıya: "Uygulamayı tamamen kapatıp
   açın; '✨ Uygulama güncellendi (sürüm X.Y)' bildirimi çıkar" de.

## Kaldırılan özellikler (tekrar önerme)

- **Sesli okuma (3.5.1–3.5.3, 3.5.4'te tamamen kaldırıldı):** Telefonun sesi tek ve "robot gibi", "yanlış okuyor";
  indirilebilir sinir ağı sesleri (Piper/MMS) telefonda 23/77 sn gecikti. Kullanıcı "ses özelliği koymadan önceki
  versiyona dön" dedi. Kullanıcı açıkça istemedikçe yeniden önerme.
- **Fotoğraftan yazı okuma (OCR) — 3.5.7'de yalnızca ayrı deneme sayfası olarak denendi, kaldırıldı:** Tesseract.js +
  Türkçe veri (~6 MB). Kullanıcının telefonunda çerçeveli paragraf 3,9 sn'de okundu ama ~55 kelimede 4–5 hata çıktı;
  tam sayfa 23 sn sürdü ve tamamen bozuktu. Kullanıcı "yine de baştan okuyup düzeltmek gerekiyor" deyip kaldırttı.
  Alternatif: Google Lens ile kopyalayıp alıntı kutusuna yapıştırmak (uygulama değişikliği gerekmez). İstemedikçe önerme.
  **3.6.2'de kullanıcı isteğiyle kitap formuna geri geldi: "🔤 Fotoğraftan oku (deneme)"** (`ocr.js`, dosyalar `lib/ocr/`,
  SW'de ayrı `kn-ocr-7.0.0` önbelleği — sürüm değişince yeniden indirilmez). Okunan satırlar gösterilir, kullanıcı Ad/Yazar/
  Yayınevi'ne dokunarak seçer; otomatik alan doldurma YOK. Ölçüm (kullanıcının arka kapak fotoğrafı): renkli çerçeve
  "kenan" gibi çöp verdi; **griye çevirip karşıtlık açınca** "KENDİNİ UNUTMA" %96 güvenle okundu. **Beyaz kenar (padding)
  eklemek tanımayı tamamen bozdu** — ekleme. Soluk kırmızı yazar adı "MALIŞ AYÖĞMÜR" çıktı; süslü ön kapak çöp. CSP
  gevşetilmedi (wasm yalnızca worker'da; `wasm-unsafe-eval` gerekmedi).
- **Kitap görselleri (3.6.2, `bookimg.js`):** `b.images = [{id, label: 'arka'|''}]`, dosyalar `kind: 'bimg'`, `owner` kitap.
  En çok 12. Yedeğe her zaman girer; içe aktarmada `safeRec` listeyi süzer. `deleteBook` dosyaları siler, açılışta `BI.sweep()`
  sahipsizleri temizler. Ön kapak hâlâ `b.cover` (480 px veri adresi).
- **Emoji dersi:** `🕮` (U+1F56E) kullanıcının Android'inde boş kutu (▯) görünüyordu → `🔖`. Yeni Unicode / nadir emojileri
  kullanma; yaygın emojilerle sınırlı kal.
- **Yapay zekâ özellikleri (2.0'da kaldırıldı):** API anahtarı/ücret istemiyor.

## Sık sorulanlar

- **"Güncelleme gelmedi / sürüm eski"**: Uygulamayı kapatıp iki kez açmasını iste. Açılmazsa "🔄 Onar ve yeniden aç"
  düğmesi yalnızca dosyaları yeniler, verileri silmez.
- **Türkçe kitap ISBN'i bulunamıyor**: Open Library/Google Books Türk yayınlarını az kapsar; Kitapyurdu vb. tarayıcıdan
  erişime kapalı (CORS/Cloudflare). Çözüm: bulunamayınca arama düğmeleri + ISBN hafızası (zaten var).
- **Bilgisayarda kullanım / cihazlar arası aktarım**: Chrome/Edge ⊕ Yükle; veriler Ayarlar → Yedekleme ile taşınır.
- **Play Store**: Kullanıcı erteledi; o istemeden başlama (bkz. `YAPILACAKLAR.md`).
