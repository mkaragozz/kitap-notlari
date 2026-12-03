// 🔐 Şifreleme (tarayıcının kendi Web Crypto API'si; ek kütüphane yok, internet gerekmez).
//
// Yapı: rastgele 256 bit "ana anahtar" (MK) verileri AES-GCM ile şifreler. MK iki ayrı kilitle saklanır:
//   1) şifreleme parolasından türetilen anahtarla (PBKDF2-SHA-256, 600.000 tur, rastgele tuz)
//   2) kurtarma kodundan türetilen anahtarla (aynı yöntem, ayrı tuz)
// Böylece parola unutulursa kurtarma koduyla açılır ve yeni parola belirlenir. Parola da kod da hiçbir yerde
// saklanmaz; İKİSİ BİRDEN kaybolursa şifreli veri AÇILAMAZ (kullanıcıya her seferinde söylenir).
const te = new TextEncoder(), td = new TextDecoder();
export const KDF_ITER = 600000;
export function b64(u8) { let s = ''; const a = new Uint8Array(u8); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(s) { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

async function kek(secret, salt, iter = KDF_ITER) {
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const importMk = (raw) => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
/** Baytları şifrele → { iv, data } (base64) */
export async function sealBytes(key, bytes) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv: b64(iv), data: b64(new Uint8Array(ct)) };
}
export async function openBytes(key, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data))); }
export async function sealJson(key, obj) { return sealBytes(key, te.encode(JSON.stringify(obj))); }
export async function openJson(key, box) { return JSON.parse(td.decode(await openBytes(key, box))); }

// ---- Kurtarma kodu: 20 karakter (100 bit), karışmayan harfler ----
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRecoveryCode() {
  const a = randomBytes(20); const s = [...a].map((x) => CODE_CHARS[x % 32]).join('');
  return s.match(/.{4}/g).join('-');
}
export const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const looksLikeCode = (s) => cleanCode(s).length === 20 && /^[A-Z0-9-\s]+$/i.test(String(s).trim());

/** Parola gücü: en az 8 karakter; çok kolay olanları reddet */
export function passwordProblem(p) {
  if (!p || p.length < 8) return 'Parola en az 8 karakter olmalı.';
  if (/^(.)\1+$|^12345678|^password|^parola|^qwerty/i.test(p)) return 'Bu parola çok kolay tahmin edilir.';
  return '';
}

/** Yeni şifreleme kurulumu: { meta (saklanır), code (bir kez gösterilir), mk (bellekte kullanılır) } */
export async function setupCrypt(pass) {
  const raw = randomBytes(32), code = newRecoveryCode();
  const pwSalt = randomBytes(16), recSalt = randomBytes(16);
  const meta = {
    v: 1, kid: b64(randomBytes(9)), iter: KDF_ITER, pwSalt: b64(pwSalt), recSalt: b64(recSalt),
    pw: await sealBytes(await kek(pass, pwSalt), raw),
    rec: await sealBytes(await kek(cleanCode(code), recSalt), raw),
  };
  return { meta, code, mk: await importMk(raw) };
}
/** Parola ya da kurtarma koduyla ana anahtarı aç. Yanlışsa hata. { mk, raw, via } */
export async function unlockMk(meta, secret) {
  const tryOpen = async (s, salt, box) => { try { return await openBytes(await kek(s, unb64(salt), meta.iter || KDF_ITER), box); } catch (e) { return null; } };
  let raw = await tryOpen(secret, meta.pwSalt, meta.pw), via = 'pw';
  if (!raw && looksLikeCode(secret)) { raw = await tryOpen(cleanCode(secret), meta.recSalt, meta.rec); via = 'code'; }
  if (!raw) throw new Error('Parola ya da kurtarma kodu yanlış.');
  return { mk: await importMk(raw), raw, via };
}
/** Parolayı değiştir (ana anahtar aynı kalır; şifreli veriler yeniden şifrelenmez) */
export async function rewrapPassword(meta, raw, newPass) {
  const pwSalt = randomBytes(16);
  return { ...meta, pwSalt: b64(pwSalt), pw: await sealBytes(await kek(newPass, pwSalt), raw) };
}
/** Yeni kurtarma kodu üret (eskisi geçersiz olur) */
export async function rewrapCode(meta, raw) {
  const code = newRecoveryCode(), recSalt = randomBytes(16);
  return { meta: { ...meta, recSalt: b64(recSalt), rec: await sealBytes(await kek(cleanCode(code), recSalt), raw) }, code };
}

// ---- Şifreli yedek dosyası: ana anahtarla şifrelenir; açmak için parola ya da kurtarma kodu yeter ----
export const isEncryptedBackup = (d) => !!(d && d.app === 'kitap-notlari' && d.enc === 'AES-GCM-256' && d.box && d.keys);
export async function encryptBackup(obj, mk, meta) {
  const box = await sealJson(mk, obj);
  return { app: 'kitap-notlari', enc: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', keys: meta, box, exportedAt: obj.exportedAt,
    note: 'Şifreli yedek. Açmak için Kitap & Notlarım → Ayarlar → Yedekleme → Yedeği içe aktar; şifreleme parolanız ya da kurtarma kodunuz gerekir.' };
}
export async function decryptBackup(file, secret) {
  const { mk } = await unlockMk(file.keys, secret);
  try { return await openJson(mk, file.box); } catch (e) { throw new Error('Dosya bozuk ya da değiştirilmiş.'); }
}
