// 🔐 Şifreleme parolası, kurtarma kodu ve şifreli yedek akışları (Ayarlar → Şifreleme, Yedekleme).
import * as DB from './db.js?v=3.6.0';
import * as C from './crypto.js?v=3.6.0';
import * as Lock from './lock.js?v=3.6.0';
import { $, esc, toast, openSheet, closeSheet, rerender, copyText } from './ui.js?v=3.6.0';

export const cryptMeta = () => DB.getSettings().crypt || null;
const saveMeta = (meta) => DB.setSettings({ crypt: meta });

/** Kurtarma kodunu göster; "yazdım" işaretlenmeden kapanmaz */
function showCode(code, title = '🔑 Kurtarma kodunuz') {
  return new Promise((resolve) => {
    const s = openSheet({
      title, locked: true,
      body: `<p>Parolanızı unutursanız şifreli yedeklerinizi ve bölümlerinizi <b>yalnızca bu kodla</b> açabilirsiniz.</p>
        <div class="rec-code big">${esc(code)}</div>
        <div class="row-actions"><button type="button" class="btn sm" data-x="copy">📋 Kopyala</button></div>
        <div class="banner sun small txt">⚠️ Kodu kâğıda yazın ya da güvendiğiniz bir yere kaydedin. <b>Uygulamanın içine (ör. Özel Notlar'a) kaydetmeyin</b>: parolayı unutursanız oraya da ulaşamazsınız. Parola ve kod ikisi birden kaybolursa şifreli veriler açılamaz.</div>
        <label class="check"><input type="checkbox" id="cc-ok"> Kurtarma kodunu güvenli bir yere yazdım</label>`,
      foot: `<button class="btn primary" data-x="done" disabled>Tamam</button>`,
    });
    $('[data-x="copy"]', s).onclick = () => copyText(code);
    $('#cc-ok', s).onchange = (e) => { $('[data-x="done"]', s).disabled = !e.target.checked; };
    $('[data-x="done"]', s).onclick = async () => { await closeSheet(); resolve(); };
  });
}

/** Parola belirle (yeni kurulum) */
export function setupFlow(onDone) {
  const s = openSheet({
    title: '🔐 Şifreleme parolası belirle',
    body: `<p class="hint">Bu parola yedeklerinizi (ve isterseniz kilitli bölümleri) şifreler. PIN'den farklıdır ve daha uzundur. Ardından size bir <b>kurtarma kodu</b> verilecek.</p>
      <label class="field"><span>Parola (en az 8 karakter)</span><input id="cp-1" type="password" autocomplete="new-password"></label>
      <label class="field"><span>Parola (tekrar)</span><input id="cp-2" type="password" autocomplete="new-password"></label>
      <p class="small muted" id="cp-err"></p>`,
    foot: `<button class="btn" data-act="close-sheet">Vazgeç</button><button class="btn primary" data-x="ok">Devam</button>`,
  });
  $('[data-x="ok"]', s).onclick = async () => {
    const p1 = $('#cp-1', s).value, p2 = $('#cp-2', s).value;
    const prob = C.passwordProblem(p1);
    if (prob) { $('#cp-err', s).textContent = prob; return; }
    if (p1 !== p2) { $('#cp-err', s).textContent = 'İki parola aynı değil.'; return; }
    $('[data-x="ok"]', s).disabled = true; $('#cp-err', s).textContent = 'Hazırlanıyor…';
    const { meta, code } = await C.setupCrypt(p1);
    saveMeta(meta); await closeSheet();
    await showCode(code);
    toast('🔐 Şifreleme parolası belirlendi'); if (onDone) onDone(); else rerender();
  };
  setTimeout(() => { const x = $('#cp-1', s); if (x) x.focus(); }, 250);
}

/** Parola ya da kurtarma kodu iste → { mk, raw, via } (vazgeçerse null) */
export function askSecret(title = '🔐 Parolanız', hint = '', meta = cryptMeta()) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet({
      title,
      body: `${hint ? `<p class="hint">${hint}</p>` : ''}<label class="field"><span>Şifreleme parolası <small class="muted">ya da kurtarma kodu</small></span><input id="sk-p" type="password" autocomplete="current-password"></label><p class="small muted" id="sk-err"></p>`,
      foot: `<button class="btn" data-x="no">Vazgeç</button><button class="btn primary" data-x="ok">Aç</button>`,
      onClose: () => { if (!done) resolve(null); },
    });
    const ok = async () => {
      $('[data-x="ok"]', s).disabled = true; $('#sk-err', s).textContent = 'Kontrol ediliyor…';
      try { const r = await C.unlockMk(meta, $('#sk-p', s).value); done = true; await closeSheet(); resolve(r); } catch (e) { $('#sk-err', s).textContent = e.message; $('[data-x="ok"]', s).disabled = false; }
    };
    $('[data-x="ok"]', s).onclick = ok;
    $('#sk-p', s).addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    $('[data-x="no"]', s).onclick = async () => { done = true; await closeSheet(); resolve(null); };
    setTimeout(() => { const x = $('#sk-p', s); if (x) x.focus(); }, 250);
  });
}

/** Kurtarma koduyla açıldıysa yeni parola belirlet */
export async function afterCodeUnlock(r) {
  if (!r || r.via !== 'code') return;
  return new Promise((resolve) => {
    const s = openSheet({
      title: '🔑 Kurtarma koduyla açıldı', locked: true,
      body: `<p>Yeni bir şifreleme parolası belirleyin.</p><label class="field"><span>Yeni parola</span><input id="np-1" type="password" autocomplete="new-password"></label><label class="field"><span>Tekrar</span><input id="np-2" type="password" autocomplete="new-password"></label><p class="small muted" id="np-err"></p>`,
      foot: `<button class="btn primary" data-x="ok">Kaydet</button>`,
    });
    $('[data-x="ok"]', s).onclick = async () => {
      const p1 = $('#np-1', s).value; const prob = C.passwordProblem(p1);
      if (prob) { $('#np-err', s).textContent = prob; return; }
      if (p1 !== $('#np-2', s).value) { $('#np-err', s).textContent = 'İki parola aynı değil.'; return; }
      saveMeta(await C.rewrapPassword(cryptMeta(), r.raw, p1)); await closeSheet(); toast('Yeni parola kaydedildi ✓'); resolve();
    };
  });
}

// ================= Ayarlar → Şifreleme =================
export function settingsHtml() {
  const m = cryptMeta();
  return `<div class="card"><b>🔐 Şifreleme parolası</b>
      <p class="hint">Yedek dosyalarınızı (ve isterseniz kilitli bölümleri) şifreler. Parola ya da <b>kurtarma kodu</b> olmadan şifreli veriler açılamaz; ikisi birden kaybolursa kurtarılamaz.</p>
      ${m ? `<p class="small">Durum: <b style="color:var(--teal)">Belirlendi</b></p>
        <div class="row-actions"><button class="btn" data-act="crypt-change" style="flex:1">🔁 Parolayı değiştir</button><button class="btn" data-act="crypt-code" style="flex:1">🔑 Yeni kurtarma kodu</button></div>`
      : `<button class="btn primary block" data-act="crypt-setup">🔐 Parola belirle</button>`}</div>
    ${m ? vaultCardHtml() : ''}`;
}
function vaultCardHtml() {
  const on = DB.vault.on();
  return `<div class="card"><b>🗄️ Kasa (gerçek şifreleme)</b>
    <p class="hint">Açarsanız <b>Günlük</b> (fotoğraflar dahil), <b>Düşünceler</b> ve <b>Özel Notlar</b> telefonda şifreli saklanır; PIN yerine şifreleme parolanızla (ya da kurtarma koduyla) açılır. Telefon başkasının eline geçse ve dosyalar okunmaya çalışılsa bile içerik görünmez.</p>
    ${on ? `<p class="small">Durum: <b style="color:var(--teal)">Açık</b> · ${DB.vault.open() ? '🔓 şu an çözülmüş' : '🔒 kilitli'}</p>
      <div class="row-actions">${DB.vault.open() ? '<button class="btn" data-act="vault-lock" style="flex:1">🔒 Şimdi kilitle</button>' : ''}<button class="btn ghost" data-act="vault-off" style="flex:1">Kasayı kapat</button></div>`
    : `<button class="btn block" data-act="vault-on">🗄️ Kasayı aç</button>`}</div>`;
}
/** Kasa kilitliyken gösterilen ekran */
export function renderVaultLock(container, name) {
  container.innerHTML = `<div class="lock-screen"><div class="lock-ico">🗄️</div><h2>${esc(name)} şifreli</h2>
    <p class="muted small">Şifreleme parolanızı ya da kurtarma kodunuzu yazın.</p>
    <input id="vl-p" type="password" autocomplete="current-password" class="vl-in" placeholder="Parola">
    <p class="small" id="vl-err" style="color:var(--danger)"></p>
    <button class="btn primary" id="vl-ok">🔓 Aç</button></div>`;
  const inp = $('#vl-p', container), err = $('#vl-err', container), btn = $('#vl-ok', container);
  const go = async () => {
    btn.disabled = true; err.textContent = 'Açılıyor…';
    try { const r = await C.unlockMk(cryptMeta(), inp.value); await DB.unlockVault(r.mk); Lock.markOpen(); inp.value = ''; await afterCodeUnlock(r); rerender(); }
    catch (e) { err.textContent = e.message; btn.disabled = false; }
  };
  btn.onclick = go; inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  setTimeout(() => inp.focus(), 100);
}
/** Kasa açık değilse parola iste. Açıldıysa true */
export async function ensureVaultOpen(why = 'Devam etmek için kasayı açın.') {
  if (!DB.vault.on() || DB.vault.open()) return true;
  const r = await askSecret('🗄️ Kasa', why); if (!r) return false;
  await DB.unlockVault(r.mk); Lock.markOpen(); await afterCodeUnlock(r); return true;
}
/** Yedekten geri yüklemeden önce: yedekteki şifreli kasa kayıtlarını çöz. Vazgeçilirse null */
export async function prepareRestore(data) {
  if (DB.backupHasVault(data)) {
    const local = cryptMeta();
    let mk = null;
    if (local && data.vault && local.kid && local.kid === data.vault.kid && DB.vault.open()) mk = DB.vault.mk;
    else {
      if (!data.vault) throw new Error('Yedekteki şifreli kayıtların anahtar bilgisi eksik.');
      const r = await askSecret('🗄️ Yedekteki kasa', 'Bu yedekte şifreli günlük / düşünce / özel not var. Yedeği aldığınız cihazdaki şifreleme parolasını ya da kurtarma kodunu yazın.', data.vault);
      if (!r) return null; mk = r.mk;
      if (local && local.kid && local.kid === data.vault.kid && !DB.vault.open()) { await DB.unlockVault(r.mk); Lock.markOpen(); }
      if (!local) { DB.setSettings({ crypt: data.vault, vault: true }); DB.vault.mk = r.mk; await afterCodeUnlock(r); }
    }
    await DB.openVaultBackup(data, mk);
  }
  if (!(await ensureVaultOpen('Yedeği birleştirmek için kasanızı açın.'))) return null;
  return data;
}
function vaultOnFlow() {
  const s = openSheet({
    title: '🗄️ Kasayı aç',
    body: `<div class="banner sun small txt">⚠️ <b>Önemli:</b> Kasa açıldıktan sonra Günlük, Düşünceler ve Özel Notlar <b>yalnızca</b> şifreleme parolanızla ya da kurtarma kodunuzla açılır. <b>İkisini birden kaybederseniz bu yazılar hiçbir şekilde kurtarılamaz</b> (biz de kurtaramayız).</div>
      <ul class="small"><li>Yedekleriniz bu bölümleri şifreli taşır; başka cihaza yüklerken aynı parola gerekir.</li><li>Kasa açıkken bu bölümler aramada yalnızca kasa çözülmüşken görünür.</li><li>İstediğiniz zaman Ayarlar'dan kapatabilirsiniz.</li></ul>
      <label class="check"><input type="checkbox" id="vo-ok"> Anladım; kurtarma kodum güvenli bir yerde yazılı</label>`,
    foot: `<button class="btn" data-act="close-sheet">Vazgeç</button><button class="btn primary" data-x="ok" disabled>Devam</button>`,
  });
  $('#vo-ok', s).onchange = (e) => { $('[data-x="ok"]', s).disabled = !e.target.checked; };
  $('[data-x="ok"]', s).onclick = async () => {
    await closeSheet();
    const r = await askSecret('🗄️ Kasayı aç', 'Şifreleme parolanızı yazın.'); if (!r) return;
    toast('Şifreleniyor…', 2000);
    try { await DB.setVault(true, r.mk); Lock.markOpen(); toast('🗄️ Kasa açıldı: bu bölümler artık şifreli', 3500); } catch (e) { toast('Hata: ' + e.message, 5000); }
    rerender();
  };
}
export const SECURE_ACTIONS = {
  'vault-on': () => vaultOnFlow(),
  'vault-lock': () => { DB.lockVault(); Lock.lock(); toast('Kilitlendi 🔒'); rerender(); },
  'vault-off': async () => {
    const r = await askSecret('Kasayı kapat', 'Kayıtlar şifresiz hâle getirilecek. Parolanızı yazın.'); if (!r) return;
    try { await DB.setVault(false, r.mk); toast('Kasa kapatıldı; kayıtlar şifresiz'); } catch (e) { toast('Hata: ' + e.message, 5000); }
    rerender();
  },
  'crypt-setup': () => setupFlow(),
  'crypt-change': async () => {
    const r = await askSecret('🔁 Parolayı değiştir', 'Önce şu anki parolanızı (ya da kurtarma kodunuzu) yazın.'); if (!r) return;
    await afterCodeUnlock({ ...r, via: 'code' });
  },
  'crypt-code': async () => {
    const r = await askSecret('🔑 Yeni kurtarma kodu', 'Eski kurtarma kodu geçersiz olacak. Parolanızı yazın.'); if (!r) return;
    const { meta, code } = await C.rewrapCode(cryptMeta(), r.raw); saveMeta(meta);
    await showCode(code, '🔑 Yeni kurtarma kodunuz'); toast('Yeni kurtarma kodu kaydedildi ✓');
  },
};

// ================= Şifreli yedek =================
/** Yedek seçenekleri: şifreli mi? Dönüş: 'enc' | 'plain' | null (vazgeç) */
export function askBackupMode() {
  const m = cryptMeta();
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet({
      title: '📤 Yedek al',
      body: m ? `<label class="check"><input type="checkbox" id="bk-enc" checked> 🔐 <b>Şifreli yedek</b> (önerilir)</label>
          <p class="hint">Şifreli yedek, parolanız ya da kurtarma kodunuz olmadan açılamaz; günlüğünüz ve özel notlarınız dosyada okunamaz.</p>`
        : `<div class="banner sun small txt">Yedek dosyası <b>şifresiz</b> olacak: günlüğünüz ve özel notlarınız dosyada okunabilir. Şifrelemek için <a href="#/settings/secure" data-x="go">Ayarlar → 🔐 Şifreleme</a>'den parola belirleyin.</div>`,
      foot: `<button class="btn" data-x="no">Vazgeç</button><button class="btn primary" data-x="ok">📤 Yedek al</button>`,
      onClose: () => { if (!done) resolve(null); },
    });
    const g = $('[data-x="go"]', s); if (g) g.onclick = async () => { done = true; await closeSheet(); resolve(null); };
    $('[data-x="no"]', s).onclick = async () => { done = true; await closeSheet(); resolve(null); };
    $('[data-x="ok"]', s).onclick = async () => { done = true; const enc = m && $('#bk-enc', s).checked; await closeSheet(); resolve(enc ? 'enc' : 'plain'); };
  });
}
export async function encryptForBackup(data) {
  const r = await askSecret('🔐 Yedeği şifrele', 'Şifreleme parolanızı yazın.'); if (!r) return null;
  return C.encryptBackup(data, r.mk, cryptMeta());
}
/** Şifreli yedeği aç (içe aktarma) */
export async function decryptForRestore(file) {
  const r = await askSecret('🔐 Şifreli yedek', 'Bu yedek şifreli. Yedeği alırken kullandığınız şifreleme parolasını ya da kurtarma kodunu yazın.', file.keys);
  if (!r) return null;
  try { return await C.openJson(r.mk, file.box); } catch (e) { throw new Error('Dosya bozuk ya da değiştirilmiş.'); }
}
