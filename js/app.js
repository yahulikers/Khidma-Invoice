(() => {
'use strict';
const $ = id => document.getElementById(id);
const K = { inv: 'khidma_invoice_history_v1', set: 'khidma_invoice_settings_v1' }; // kunci lama, hanya untuk impor

/* ---------- util ---------- */
const clone = v => JSON.parse(JSON.stringify(v));
function load(storage, key, fb) { try { const v = storage.getItem(key); return v ? JSON.parse(v) : clone(fb); } catch (e) { return clone(fb); } }
function save(storage, key, val) { try { storage.setItem(key, JSON.stringify(val)); return true; } catch (e) { toast('Penyimpanan penuh / tidak tersedia.'); return false; } }
const L = (k, fb) => load(localStorage, k, fb), S = (k, v) => save(localStorage, k, v);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
let toastT; function toast(m) { const e = $('toast'); e.textContent = m; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 3000); }
const MON_S = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MON_L = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function parts(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? { y: m[1], m: +m[2] - 1, d: m[3] } : null; }
const dShort = iso => { const p = parts(iso); return p ? `${p.d}-${MON_S[p.m]}-${p.y}` : ''; };      // 24-Des-2026
const dLong = iso => { const p = parts(iso); return p ? `${+p.d} ${MON_L[p.m]} ${p.y}` : ''; };      // 24 November 2026
const MON_SE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_LE = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dShortL = (iso, lg) => { const p = parts(iso); return p ? `${p.d}-${(lg === 'en' ? MON_SE : MON_S)[p.m]}-${p.y}` : ''; };
const dLongL = (iso, lg) => { const p = parts(iso); return p ? `${+p.d} ${(lg === 'en' ? MON_LE : MON_L)[p.m]} ${p.y}` : ''; };
const num = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const idr = n => 'IDR ' + num(n);

/* ---------- Supabase & auth ---------- */
const CFG = window.KHIDMA_CONFIG || {};
const configured = !!(window.supabase && CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && !/PASTE_/.test(CFG.SUPABASE_URL + CFG.SUPABASE_ANON_KEY));
const sb = configured ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const arrivedByRecovery = /type=recovery/.test(location.hash + location.search);
let me = null, role = 'staff', perms = {}, profile = null;
const isAdmin = () => role === 'admin';
const can = p => isAdmin() || !!perms[p];                       // hak akses ditentukan admin per pengguna
const LOGIN_DOMAIN = String(CFG.LOGIN_DOMAIN || 'khidma.app').toLowerCase();
const toEmail = v => { v = String(v || '').trim(); return v.includes('@') ? v : v.toLowerCase() + '@' + LOGIN_DOMAIN; };   // User ID → email internal
const uid = e => String(e || '').split('@')[0];
function errMsg(e) {
  const m = String((e && e.message) || e || '');
  if (/Invalid login/i.test(m)) return 'User ID atau password salah.';
  if (/banned|user is disabled/i.test(m)) return 'Akun Anda dinonaktifkan. Hubungi admin.';
  if (/Requested function was not found|Failed to send a request to the Edge Function|FunctionsFetchError/.test(m)) return 'Fungsi admin-users belum dipasang di Supabase. Ikuti PANDUAN.md bagian "Pasang fungsi admin-users".';
  if (/not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Hubungi admin.';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Tidak ada koneksi internet.';
  if (/schema cache|does not exist|42P01|PGRST205/i.test(m)) return 'Database belum disiapkan. Jalankan supabase/schema.sql di Supabase.';
  if (/same password|different from the old/i.test(m)) return 'Password baru harus berbeda dari yang lama.';
  if (/row-level security|permission denied/i.test(m)) return 'Anda tidak punya izin untuk tindakan ini.';
  return m || 'Terjadi kesalahan.';
}
function showAlert(id, msg, cls) { const e = $(id); e.textContent = msg; e.className = 'alert ' + (cls || 'err') + (msg ? '' : ' hidden'); }
function authPanel(which) { ['loginForm', 'forgotForm', 'resetForm', 'configMissing'].forEach(i => $(i).classList.toggle('hidden', i !== which)); }
const hideSplash = () => { const s = $('bootSplash'); if (s) s.remove(); };
function showAuth(which) { hideSplash(); $('authScreen').classList.remove('hidden'); $('appShell').classList.add('hidden'); authPanel(which); }
async function logout() {
  me = null;
  // 1) minta server mencabut sesi (maks. 3 detik), 2) APAPUN hasilnya hapus sesi yang tersimpan di browser
  try { await Promise.race([sb.auth.signOut(), new Promise(r => setTimeout(r, 3000))]); } catch (e) { }
  try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) { }
  try { Object.keys(sessionStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => sessionStorage.removeItem(k)); } catch (e) { }
  location.reload();
}

async function bootAuth() {
  setTimeout(() => { if ($('bootSplash') && $('appShell').classList.contains('hidden')) { if (me) return; showAuth(configured ? 'loginForm' : 'configMissing'); } }, 15000);
  document.querySelectorAll('[data-eye]').forEach(b => b.addEventListener('click', () => { const i = $(b.dataset.eye); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? 'Tutup' : 'Lihat'; }));
  if (!configured) return showAuth('configMissing');
  sb.auth.onAuthStateChange((ev) => {
    if (ev === 'PASSWORD_RECOVERY') showAuth('resetForm');
    if (ev === 'SIGNED_OUT' && me) location.reload();
  });
  let session = null;
  try { session = (await sb.auth.getSession()).data.session; } catch (e) { }
  if (arrivedByRecovery) return showAuth('resetForm');
  if (session) return enterApp(session.user);
  showAuth('loginForm');
}
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault(); const btn = $('loginBtn'); btn.disabled = true; showAlert('loginAlert', '');
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email: toEmail($('lUser').value), password: $('lPass').value });
    if (error) throw error; $('lPass').value = ''; await enterApp(data.user);
  } catch (err) { showAlert('loginAlert', errMsg(err)); }
  btn.disabled = false;
});
$('toForgot').addEventListener('click', () => authPanel('forgotForm'));
$('toLogin').addEventListener('click', () => authPanel('loginForm'));
$('resetForm').addEventListener('submit', async e => {
  e.preventDefault(); const n = $('rPass').value;
  if (n.length < 8) return showAlert('resetAlert', 'Password minimal 8 karakter.');
  try {
    const { data, error } = await sb.auth.updateUser({ password: n }); if (error) throw error;
    history.replaceState(null, '', location.pathname); $('rPass').value = ''; await enterApp(data.user);
  } catch (err) { showAlert('resetAlert', errMsg(err)); }
});

/* ---------- settings ---------- */
const DEF = {
  company: 'PT. KHIDMA GROUP WISATA', address: 'Jl. Lintas Selatan, Pracimantoro,\nGiritontro, Wonogiri.', phone: '081326984250', email: 'elanurismayahya.iw@gmail.com',
  bankName: 'Bank Mandiri', accounts: [{ bank: 'Bank Mandiri', name: 'PT KHIDMA GROUP WISATA', number: '1380028269434' }, { bank: 'Bank Mandiri', name: 'IRFANI WAKHID', number: '1380022284322' }],
  signer: 'IRFANI WAKHID', place: 'Wonogiri', note: 'Harga Tersebut Tidak Mengikat, Mengikuti Regulasi Maskapai.',
  logoData: '', signatureData: '', signatureAlign: 'start', template: 'klasik', lang: 'id'
};
let settings = clone(DEF); // dimuat dari database setelah login
const LOGO = () => settings.logoData || window.KHIDMA_LOGO;
const SIG = () => settings.signatureData || window.KHIDMA_SIG;

/* ---------- invoice html ---------- */
const PAYLBL = (i, lg) => i === 0 ? 'DP' : i === 10 ? (lg === 'en' ? 'FULL PAYMENT' : 'PELUNASAN') : i < 10 ? 'Payment ' + i : '';
const TXT = {
  id: { no: 'No. Invoice', bill: 'Bill to', subj: 'Hal', prog: 'Program', dl: 'Deadline', payTo: 'Payment dapat dibayarkan ke :', acc: 'No. REK', an: 'a.n', note: 'Note :', total: 'TOTAL TAGIHAN :', pdet: 'Rincian Pembayaran :', tpay: 'TOTAL PAYMENT :', due: 'KURANG BAYAR :', over: 'LEBIH BAYAR :', status: 'STATUS :', paid: 'LUNAS' },
  en: { no: 'Invoice No.', bill: 'Bill to', subj: 'Subject', prog: 'Program', dl: 'Due date', payTo: 'Please make payment to :', acc: 'Account No.', an: 'a/n', note: 'Note :', total: 'TOTAL AMOUNT :', pdet: 'Payment Details :', tpay: 'TOTAL PAYMENT :', due: 'BALANCE DUE :', over: 'OVERPAID :', status: 'STATUS :', paid: 'PAID' }
};
const TPLS = ['klasik', 'modern', 'ringkas', 'elegan'];
function calc(d) {
  const total = d.items.reduce((s, i) => s + i.qty * i.price, 0), paid = d.payments.reduce((s, p) => s + p.amount, 0);
  return { total, paid, due: total - paid, status: paid > total ? 'over' : (paid === total && total > 0 ? 'paid' : 'unpaid') };
}
function invoiceHTML(d, st, number) {
  const c = calc(d), up = s => esc(String(s || '').toUpperCase());
  const lg = d.lang === 'en' ? 'en' : 'id', X = TXT[lg], tpl = TPLS.includes(d.template) ? d.template : 'klasik';
  const rows = Math.max(4, d.items.length); let it = '';
  for (let i = 0; i < rows; i++) {
    const x = d.items[i], has = x && (x.date || x.description || x.qty > 0 || x.price > 0);
    it += `<tr class="${i % 2 ? 'b' : ''}"><td>${has ? esc(dShortL(x.date, lg)) : ''}</td><td class="c2">${has ? esc(x.description) : ''}</td><td>${has && x.qty ? x.qty : ''}</td><td class="c4 mn">${has ? `<div class="inv-m"><span>IDR</span><span>${num(x.price)}</span></div>` : ''}</td><td class="mn last">${has ? `<div class="inv-m"><span>IDR</span><span>${num(x.qty * x.price)}</span></div>` : ''}</td></tr>`;
  }
  const pr = Math.max(11, d.payments.length); let pay = '';
  for (let i = 0; i < pr; i++) {
    const p = d.payments[i], has = p && (p.date || p.amount > 0 || p.description);
    pay += `<tr><td class="p1">${p && p.date ? esc(dShortL(p.date, lg)) : ''}</td><td class="p2">${esc((p && p.description) || PAYLBL(i, lg))}</td><td class="p3">${p && p.amount > 0 ? `<div class="inv-m"><span>IDR</span><span>${num(p.amount)}</span></div>` : ''}</td></tr>`;
  }
  const dueRow = c.due < 0 ? [X.over, `<span>IDR</span><span>${num(-c.due)}</span>`, ''] : (c.due === 0 && c.total > 0) ? [X.status, X.paid, ' txt'] : [X.due, `<span>IDR</span><span>${num(c.due)}</span>`, ''];
  const accs = (st.accounts || []).filter(a => a.name || a.number);
  const defBank = (st.bankName || 'Bank Mandiri').trim(), groups = [];            // kelompokkan rekening per bank
  accs.forEach(a => { const b = String(a.bank || defBank).trim() || defBank; let g = groups.find(x => x.b.toLowerCase() === b.toLowerCase()); if (!g) { g = { b, list: [] }; groups.push(g); } g.list.push(a); });
  const bankHTML = groups.map((g, gi) => `<div class="bk${gi ? ' gap' : ''}"><div class="r"><div class="n">${esc(g.b)}</div><div class="h">${X.acc}</div></div>${g.list.map(a => `<div class="r"><div class="n">${X.an} ${esc(a.name)}</div><div>: ${esc(a.number)}</div></div>`).join('')}</div>`).join('');
  const al = ['start', 'center', 'end'].includes(st.signatureAlign) ? st.signatureAlign : 'start';
  const logo = st.logoData || window.KHIDMA_LOGO, sig = st.signatureData || window.KHIDMA_SIG;
  const place = dLongL(d.invoiceDate || todayISO(), lg);
  return `<div class="inv${tpl === 'klasik' ? '' : ' t-' + tpl}">
<div class="inv-head"><div class="inv-logo"><img src="${logo}" alt=""></div><div class="inv-co">${esc(st.company)}</div><div class="inv-ct">${esc([st.address, st.phone, st.email].filter(Boolean).join('\n'))}</div></div>
<div class="inv-meta"><div class="l">${X.no}</div><div>: ${esc(number)}</div><div class="l">${X.bill}</div><div>: ${up(d.billTo)}</div><div class="l">${X.subj}</div><div>: ${up(d.subject)}</div><div class="l">${X.prog}</div><div>: ${up(d.program)}</div><div class="l">${X.dl}</div><div>: ${esc(dLongL(d.deadline, lg))}</div></div>
<table class="inv-tbl"><colgroup><col style="width:21%"><col style="width:33%"><col style="width:8%"><col style="width:19%"><col style="width:19%"></colgroup>
<thead><tr><th>DATE OF TRAVEL</th><th class="c2">DESCRIPTION</th><th>QTY</th><th class="c4">PRICE</th><th>TOTAL</th></tr></thead><tbody>${it}</tbody></table>
<div class="inv-bottom">
<div class="inv-left"><div class="inv-cap">${X.payTo}</div>
<div class="inv-bank">${bankHTML}</div>
<div class="inv-note">${X.note} ${esc(st.note)}</div>
<div class="inv-sign ${al === 'start' ? '' : al}"><div>${esc(st.place)}, ${esc(place)}</div><img src="${sig}" alt=""><div class="sn">${esc(st.signer)}</div></div></div>
<div class="inv-right"><div class="inv-tot"><span class="lb">${X.total}</span><span class="mm"><span>IDR</span><span>${num(c.total)}</span></span></div>
<div class="inv-pt">${X.pdet}</div>
<table class="inv-pay"><thead><tr><th>TF DATE</th><th>DESC</th><th>PAYMENT</th></tr></thead><tbody>${pay}</tbody></table>
<div class="inv-sum"><span class="lb">${X.tpay}</span><span class="mm"><span>IDR</span><span>${num(c.paid)}</span></span></div>
<div class="inv-sum due"><span class="lb">${dueRow[0]}</span><span class="mm${dueRow[2]}">${dueRow[1]}</span></div></div>
</div></div>`;
}

/* ---------- form ---------- */
let curId = null, curNo = null;
const pref = t => t === 'HJI' ? 'HJI' : t === 'LAIN' ? 'INV' : 'UMR';
const previewNo = (t, date) => `INV/${pref(t)}/${(date || todayISO()).slice(0, 4)}/###`; // nomor resmi dibuat server saat disimpan
let curUpdated = null, saving = false, dirty = false;

function addItem(x = {}) {
  const r = document.createElement('div'); r.className = 'row item';
  r.innerHTML = `<div class="tag">Item tagihan</div><button type="button" class="rm" aria-label="Hapus">×</button>
<div><label>Tgl. Travel</label><input type="date" class="i-date" value="${esc(x.date || '')}"></div>
<div><label>Qty</label><input type="number" inputmode="numeric" class="i-qty" min="1" step="1" value="${esc(x.qty ?? 1)}"></div>
<div class="full"><label>Description *</label><input class="i-desc" placeholder="Contoh: Lion Air Jakarta - Jeddah" value="${esc(x.description || '')}"></div>
<div class="full"><label>Price (IDR)</label><input type="number" inputmode="numeric" class="i-price" min="0" step="1000" placeholder="0" value="${esc(x.price ?? '')}"></div>`;
  wireRow(r); $('itemsList').appendChild(r); reTag();
}
function addPay(x = {}) {
  const r = document.createElement('div'); r.className = 'row pay';
  r.innerHTML = `<div class="tag">Pembayaran</div><button type="button" class="rm" aria-label="Hapus">×</button>
<div><label>Tanggal transfer</label><input type="date" class="p-date" value="${esc(x.date || '')}"></div>
<div><label>Payment (IDR)</label><input type="number" inputmode="numeric" class="p-amt" min="0" step="1000" placeholder="0" value="${esc(x.amount ?? '')}"></div>
<div style="grid-column:1/-1"><label>Desc (opsional)</label><input class="p-desc" placeholder="DP / Payment 1 / PELUNASAN" value="${esc(x.description || '')}"></div>`;
  wireRow(r); $('paysList').appendChild(r); reTag();
}
function wireRow(r) { r.querySelectorAll('input').forEach(i => i.addEventListener('input', update)); r.querySelector('.rm').addEventListener('click', () => { r.remove(); reTag(); update(); }); }
function reTag() {
  $('itemsList').querySelectorAll('.tag').forEach((t, i) => t.textContent = 'Item tagihan #' + (i + 1));
  $('paysList').querySelectorAll('.tag').forEach((t, i) => t.textContent = 'Pembayaran #' + (i + 1) + (PAYLBL(i) ? ' · ' + PAYLBL(i) : ''));
}
function read() {
  return {
    type: $('fType').value, invoiceDate: $('fDate').value, deadline: $('fDeadline').value, template: $('fTpl').value || 'klasik', lang: $('fLang').value || 'id', billTo: $('fBill').value.trim(), subject: $('fSubject').value.trim(), program: $('fProgram').value.trim(),
    items: [...$('itemsList').children].map(r => ({ date: r.querySelector('.i-date').value, description: r.querySelector('.i-desc').value.trim(), qty: Math.max(0, Number(r.querySelector('.i-qty').value) || 0), price: Math.max(0, Number(r.querySelector('.i-price').value) || 0) })),
    payments: [...$('paysList').children].map(r => ({ date: r.querySelector('.p-date').value, description: r.querySelector('.p-desc').value.trim(), amount: Math.max(0, Number(r.querySelector('.p-amt').value) || 0) }))
  };
}
function fit() {
  const box = $('pvBox'), sc = $('pvScale'), paper = $('pvPaper'); if (!box.clientWidth) return;
  const s = Math.min(1, box.clientWidth / 800);
  sc.style.transform = `scale(${s})`; sc.style.width = '800px'; box.style.height = Math.ceil(paper.offsetHeight * s) + 'px';
}
function update() {
  const d = read(), c = calc(d), no = curNo || previewNo(d.type, d.invoiceDate);
  $('fNumber').value = no;
  $('pvPaper').innerHTML = invoiceHTML(d, settings, no);
  $('tTotal').textContent = idr(c.total); $('tPaid').textContent = idr(c.paid);
  $('tDueL').textContent = c.due < 0 ? 'Lebih bayar' : (c.due === 0 && c.total > 0 ? 'Status' : 'Kurang bayar');
  $('tDue').textContent = c.due < 0 ? idr(-c.due) : (c.due === 0 && c.total > 0 ? 'LUNAS' : idr(c.due));
  requestAnimationFrame(fit);
}
function validate() {
  const d = read(); if (!d.invoiceDate) return toast('Tanggal invoice wajib diisi.'), $('fDate').focus(), false;
  if (!d.billTo) return toast('Nama pelanggan wajib diisi.'), $('fBill').focus(), false;
  if (!d.program) return toast('Program / paket wajib diisi.'), $('fProgram').focus(), false;
  if (!d.items.some(i => i.description && i.qty > 0)) return toast('Isi minimal satu item tagihan (description & qty).'), false;
  if (calc(d).due < 0) return toast('Total pembayaran melebihi total tagihan. Periksa nominal.'), false;
  return true;
}
function snapshotSettings() { const s = clone(settings); delete s.logoData; delete s.signatureData; return s; }
const mapRow = r => ({ id: r.id, number: r.number, createdAt: r.created_at, updatedAt: r.updated_at, createdBy: r.created_by_email, updatedBy: r.updated_by_email, data: r.data, settings: r.settings, calc: calc(r.data) });
async function saveInvoice() {
  if (saving || !validate()) return null;
  if (!curId && !can('create')) { toast('Anda tidak punya izin membuat invoice baru.'); return null; }
  if (curId && !can('edit')) { toast('Anda tidak punya izin mengoreksi invoice.'); return null; }
  saving = true; document.body.style.cursor = 'progress';
  const d = read(), c = calc(d);
  const row = { type: d.type, invoice_date: d.invoiceDate || null, bill_to: d.billTo, program: d.program, total: c.total, paid: c.paid, status: c.status, data: d, settings: snapshotSettings() };
  try {
    let r;
    if (!curId) { r = await sb.from('invoices').insert(row).select().single(); if (r.error) throw r.error; }
    else {
      r = await sb.from('invoices').update(row).eq('id', curId).eq('updated_at', curUpdated).select();
      if (r.error) throw r.error;
      if (!r.data.length) { toast('Invoice ini sudah diubah orang lain atau dihapus. Buka ulang dari Beranda untuk versi terbaru.'); return null; }
      r.data = r.data[0];
    }
    const rec = mapRow(r.data); curId = rec.id; curNo = rec.number; curUpdated = rec.updatedAt; dirty = false;
    $('pageTitle').textContent = 'Edit ' + curNo; update(); fetchInvoices().then(renderHist).catch(() => { }); return rec;
  } catch (e) { console.error(e); toast('Gagal menyimpan: ' + errMsg(e)); return null; }
  finally { saving = false; document.body.style.cursor = ''; }
}
function setTpl(t) { t = TPLS.includes(t) ? t : 'klasik'; $('fTpl').value = t; document.querySelectorAll('#tplPick .tp').forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
document.querySelectorAll('#tplPick .tp').forEach(b => b.addEventListener('click', () => { setTpl(b.dataset.t); dirty = true; update(); }));
function resetForm() {
  dirty = false;
  ['fBill', 'fProgram', 'fDeadline'].forEach(i => $(i).value = ''); $('fType').value = 'UMR'; $('fDate').value = todayISO(); $('fSubject').value = 'Invoice Pembayaran';
  setTpl('klasik'); $('fLang').value = 'id';
  $('itemsList').innerHTML = ''; $('paysList').innerHTML = ''; curId = null; curNo = null; curUpdated = null; $('pageTitle').textContent = 'Buat invoice baru';
  addItem(); addPay(); update();
}
function openInvoice(rec) {
  dirty = false;
  curId = rec.id; curNo = rec.number; curUpdated = rec.updatedAt; const d = rec.data;
  $('fType').value = d.type || 'UMR'; $('fDate').value = d.invoiceDate || todayISO(); $('fDeadline').value = d.deadline || ''; $('fBill').value = d.billTo || ''; $('fSubject').value = d.subject || ''; $('fProgram').value = d.program || ''; setTpl(d.template || 'klasik'); $('fLang').value = d.lang === 'en' ? 'en' : 'id';
  $('itemsList').innerHTML = ''; $('paysList').innerHTML = '';
  (d.items.length ? d.items : [{}]).forEach(addItem); (d.payments.length ? d.payments : [{}]).forEach(addPay);
  $('pageTitle').textContent = 'Edit ' + rec.number; update(); setView('create'); toast('Dimuat' + (rec.updatedBy ? ' · terakhir diubah oleh ' + uid(rec.updatedBy) : '') + '.');
}

/* ---------- PDF ---------- */
async function renderPdf(d, st, number) {
  const stage = $('pdfStage'); stage.innerHTML = invoiceHTML(d, st, number);
  try { await Promise.all(['400 12px KDejavu', '700 12px KDejavu', 'italic 400 12px KDejavu', '400 12px KArial', '700 12px KArial', '600 12px KPlayfair', '700 12px KPlayfair', 'italic 400 12px KPlayfair'].map(f => document.fonts.load(f))); await document.fonts.ready; } catch (e) { }
  await Promise.all([...stage.querySelectorAll('img')].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
  const el = stage.firstElementChild; const w = el.offsetWidth, h = el.offsetHeight;
  const scale = Math.min(3, Math.max(2, 7000 / w));
  const canvas = await html2canvas(el, { scale, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: 1000 });
  stage.innerHTML = '';
  const { jsPDF } = window.jspdf, M = 5, pw = 210, iw = pw - 2 * M, ih = iw * h / w;
  const pdf = new jsPDF({ unit: 'mm', format: [pw, ih + 2 * M], orientation: (ih + 2 * M) > pw ? 'p' : 'l', compress: true });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', M, M, iw, ih, undefined, 'FAST');
  pdf.setProperties({ title: number, author: st.company, creator: 'Khidma Invoice' });
  return pdf.output('blob');
}
const fname = (no, d) => `${no.replace(/\//g, '-')}_${(d.billTo || 'invoice').replace(/[^A-Za-z0-9]+/g, '_')}.pdf`;
let lastPdf = null;
function dlBlob(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function makePdf(d, st, no, quiet) {
  toast('Membuat PDF…'); lastPdf = null;
  try {
    const blob = await renderPdf(d, st, no); lastPdf = { blob, name: fname(no, d) };
    dlBlob(blob, lastPdf.name); showPdfModal(); toast('PDF dibuat.');
  } catch (e) { console.error(e); toast('Gagal membuat PDF: ' + (e.message || e)); }
}
function canShare() { try { if (!lastPdf || !navigator.canShare) return false; return navigator.canShare({ files: [new File([lastPdf.blob], lastPdf.name, { type: 'application/pdf' })] }); } catch (e) { return false; } }
async function sharePdf() {
  if (!lastPdf) return; try { await navigator.share({ files: [new File([lastPdf.blob], lastPdf.name, { type: 'application/pdf' })], title: lastPdf.name }); } catch (e) { }
}
function showPdfModal() { $('pdfName').textContent = lastPdf.name; $('pdfShare').classList.toggle('hidden', !canShare()); $('pdfModal').classList.add('open'); }
async function saveAndPdf() { const rec = await saveInvoice(); if (rec) await makePdf(rec.data, settings, rec.number); }

/* ---------- history (database bersama) ---------- */
let cache = [], histLoading = false;
async function fetchInvoices() {
  histLoading = true;
  try { const { data, error } = await sb.from('invoices').select('*').order('updated_at', { ascending: false }).limit(1000); if (error) throw error; cache = (data || []).map(mapRow); }
  finally { histLoading = false; }
}
function ago(iso) { const s = (Date.now() - new Date(iso)) / 1000; if (s < 60) return 'baru saja'; if (s < 3600) return Math.floor(s / 60) + ' mnt lalu'; if (s < 86400) return Math.floor(s / 3600) + ' jam lalu'; return dShort(String(iso).slice(0, 10)); }
let hFilt = 'all';
const stOf = i => i.calc.status === 'paid' ? 'paid' : i.calc.status === 'over' ? 'over' : 'unpaid';
function histCard(i) {
  const t = todayISO();
    const c = i.calc, k = stOf(i), s = k === 'paid' ? ['LUNAS', 'paid'] : k === 'over' ? ['LEBIH BAYAR', 'over'] : ['BELUM LUNAS', 'unpaid'];
    const edited = i.updatedBy && i.updatedAt && i.createdAt && (new Date(i.updatedAt) - new Date(i.createdAt)) > 60000;
    const who = `Dibuat oleh <b>${esc(uid(i.createdBy) || '—')}</b> · ${esc(ago(i.createdAt))}` + (edited ? `<br>Diedit oleh <b>${esc(uid(i.updatedBy))}</b> · ${esc(ago(i.updatedAt))}` : '');
    const dl = i.data?.deadline, late = k === 'unpaid' && dl && dl < t, p = c.total ? Math.min(100, Math.round(c.paid * 100 / c.total)) : 0;
    const dueCell = k === 'over' ? `<div class="m over"><small>Lebih bayar</small><b>${idr(-c.due)}</b></div>` : k === 'paid' ? `<div class="m ok"><small>Kurang bayar</small><b>IDR 0 ✓</b></div>` : `<div class="m due"><small>Kurang bayar</small><b>${idr(c.due)}</b></div>`;
    return `<div class="hcard hc2"><div class="hmain"><div class="hno">${esc(i.number)}</div><div class="hname">${esc(i.data?.billTo || 'Tanpa nama')}</div><div class="hmeta">${esc(i.data?.program || '—')} · ${esc(dShort(i.data?.invoiceDate))}${k === 'unpaid' && dl ? ` · <span class="${late ? 'late' : 'nodl'}">${late ? 'lewat tempo ' : 'tempo '}${esc(dShort(dl))}</span>` : ''}</div><div class="hmeta">${who}</div></div>
<div class="hmoney"><div class="m"><small>Tagihan</small><b>${idr(c.total)}</b></div><div class="m paid"><small>Dibayar</small><b>${idr(c.paid)}</b></div>${dueCell}</div>
<div class="hact"><span class="st ${s[1]}">${s[0]}</span><button class="sb" data-a="open" data-id="${esc(i.id)}">Buka</button><button class="sb" data-a="pdf" data-id="${esc(i.id)}">PDF</button>${can('delete') ? `<button class="sb del" data-a="del" data-id="${esc(i.id)}" aria-label="Hapus">✕</button>` : ''}</div>
<div class="hprog" title="${p}% terbayar"><i class="${k}" style="width:${p}%"></i></div></div>`;
}
function renderHist() {
  const q = ($('hSearch').value || '').toLowerCase().trim(), all = cache;
  const base = all.filter(i => `${i.number} ${i.data?.billTo || ''} ${i.data?.program || ''} ${i.createdBy || ''}`.toLowerCase().includes(q));
  const cnt = { all: base.length, unpaid: 0, paid: 0, over: 0 }; base.forEach(i => cnt[stOf(i)]++);
  document.querySelectorAll('#hFilter button').forEach(b => { b.classList.toggle('on', b.dataset.f === hFilt); b.querySelector('i').textContent = cnt[b.dataset.f]; });
  const f = hFilt === 'all' ? base : base.filter(i => stOf(i) === hFilt);
  const nm = profile && (profile.full_name || profile.user_id); $('homeHello').textContent = nm ? 'Halo, ' + nm : 'Beranda';
  let tt = 0, pd = 0, du = 0, ov = 0; all.forEach(i => { tt += i.calc.total; pd += i.calc.paid; du += Math.max(0, i.calc.due); if (i.calc.due < 0) ov++; });
  const pct = tt ? Math.min(100, Math.round(pd * 100 / tt)) : 0, nb = all.filter(i => stOf(i) === 'unpaid').length;
  $('hKpis').innerHTML = `<div class="kpi"><small>Total tagihan</small><b>${idr(tt)}</b><em>${all.length} invoice</em></div>
<div class="kpi"><small>Sudah dibayar</small><b>${idr(pd)}</b><em>${pct}% terkumpul</em><div class="kbar"><i style="width:${pct}%"></i></div></div>
<div class="kpi due"><small>Kurang bayar</small><b>${idr(du)}</b><em>${nb} invoice belum lunas${ov ? ' · ' + ov + ' lebih bayar' : ''}</em></div>`;
  $('hCount').textContent = f.length === all.length ? `${all.length} invoice · dibagikan ke seluruh tim` : `${f.length} dari ${all.length} invoice`;
  $('hRecent').innerHTML = all.length ? all.slice(0, 5).map(histCard).join('') : `<div class="empty"><div class="ic">▤</div><b>${histLoading ? 'Memuat…' : 'Belum ada invoice'}</b><div style="font-size:12px;margin-top:6px">Tekan “＋ Buat Invoice” untuk membuat invoice pertama.</div></div>`;
  if (!f.length) { $('hList').innerHTML = `<div class="empty"><div class="ic">▤</div><b>${all.length ? 'Invoice tidak ditemukan' : (histLoading ? 'Memuat…' : 'Belum ada invoice')}</b><div style="font-size:12px;margin-top:6px">${all.length ? 'Coba kata kunci atau filter lain.' : 'Tekan “＋ Buat Invoice” untuk membuat invoice pertama.'}</div></div>`; return; }
  $('hList').innerHTML = f.map(histCard).join('');
}
$('hFilter').addEventListener('click', e => { const b = e.target.closest('button[data-f]'); if (!b) return; hFilt = b.dataset.f; renderHist(); });
async function refreshHist(quiet) {
  renderHist();
  try { await fetchInvoices(); renderHist(); if (!quiet) toast('Daftar invoice diperbarui.'); } catch (e) { toast('Gagal memuat: ' + errMsg(e)); }
}
async function openById(id) {
  const { data, error } = await sb.from('invoices').select('*').eq('id', id).maybeSingle();
  if (error) return toast('Gagal membuka: ' + errMsg(error)); if (!data) { toast('Invoice sudah dihapus.'); return refreshHist(true); }
  openInvoice(mapRow(data));
}
['hList', 'hRecent'].forEach(id => $(id).addEventListener('click', async e => {
  const b = e.target.closest('button[data-a]'); if (!b) return; const rec = cache.find(x => x.id === b.dataset.id); if (!rec) return;
  if (b.dataset.a === 'open') openById(rec.id);
  if (b.dataset.a === 'pdf') makePdf(rec.data, { ...settings, ...rec.settings, logoData: settings.logoData, signatureData: settings.signatureData }, rec.number);
  if (b.dataset.a === 'del' && confirm(`Hapus ${rec.number} untuk SELURUH tim? Tindakan ini tidak bisa dibatalkan.`)) {
    const { data, error } = await sb.from('invoices').delete().eq('id', rec.id).select();
    if (error) return toast('Gagal menghapus: ' + errMsg(error)); if (!data.length) return toast('Anda tidak punya izin menghapus invoice.');
    if (curId === rec.id) { curId = null; curNo = null; curUpdated = null; }
    await refreshHist(true); toast('Invoice dihapus.');
  }
}));
$('exportBtn').addEventListener('click', () => { dlBlob(new Blob([JSON.stringify({ invoices: cache.map(i => ({ number: i.number, createdBy: i.createdBy, updatedAt: i.updatedAt, data: i.data })) }, null, 1)], { type: 'application/json' }), `cadangan-invoice-${todayISO()}.json`); });
$('refreshBtn').addEventListener('click', () => refreshHist(false));
document.addEventListener('visibilitychange', () => { if (!document.hidden && me && $('homeView').classList.contains('active')) refreshHist(true); });

/* ---------- settings modal ---------- */
let pAccs = [], pLogo = '', pSig = '';
function readAccs() { return [...$('sAccs').querySelectorAll('.acc')].map(r => ({ bank: r.querySelector('.ab').value.trim(), name: r.querySelector('.an').value.trim(), number: r.querySelector('.ac').value.trim() })); }
function drawAccs() { $('sAccs').innerHTML = pAccs.length ? pAccs.map((a, i) => `<div class="acc"><div class="acc-h"><b>Rekening ${i + 1}</b><button class="x" type="button" data-i="${i}">Hapus</button></div><div class="field"><label>Nama bank</label><input class="ab" list="bankList" placeholder="Contoh: Bank BCA" value="${esc(a.bank || '')}"></div><div class="field"><label>Atas nama</label><input class="an" placeholder="Nama pemilik rekening" value="${esc(a.name)}"></div><div class="field"><label>No. rekening</label><input class="ac" inputmode="numeric" placeholder="Nomor rekening" value="${esc(a.number)}"></div></div>`).join('') : '<p class="hint" style="margin:0 0 10px">Belum ada rekening.</p>'; }
function prevImg(k, url) { const im = $(k === 'l' ? 'sLogoPrev' : 'sSigPrev'), em = $(k === 'l' ? 'sLogoEmpty' : 'sSigEmpty'); if (url) { im.src = url; im.style.display = 'block'; em.style.display = 'none'; } else { im.removeAttribute('src'); im.style.display = 'none'; em.style.display = 'inline'; } }
function openSet() {
  $('sCompany').value = settings.company; $('sAddress').value = settings.address; $('sPhone').value = settings.phone; $('sEmail').value = settings.email;
  pAccs = clone(settings.accounts); drawAccs(); $('sSigner').value = settings.signer; $('sPlace').value = settings.place; $('sNote').value = settings.note; $('sSigAlign').value = settings.signatureAlign || 'start';
  pLogo = settings.logoData || ''; pSig = settings.signatureData || ''; prevImg('l', pLogo); prevImg('s', pSig); $('sLogoFile').value = ''; $('sSigFile').value = '';
  $('pwNew').value = ''; showAlert('pwAlert', ''); $('sWho').textContent = `${profile && profile.user_id ? profile.user_id : uid(me && me.email)}${profile && profile.full_name ? ' (' + profile.full_name + ')' : ''} · ${isAdmin() ? 'Admin' : 'Staf'}`;
  document.querySelectorAll('#settingsView [data-admin]').forEach(g => g.querySelectorAll('input,textarea,select,button').forEach(x => { x.disabled = !can('settings'); }));
  $('adminNote').classList.toggle('hidden', can('settings')); $('setSave').parentElement.classList.toggle('hidden', !can('settings')); $('setSaveTop').classList.toggle('hidden', !can('settings'));
  $('importBox').classList.toggle('hidden', !(isAdmin() && legacyInvoices().length));
}
const closeSet = () => {};
function compress(file, mw, mh) {
  return new Promise((res, rej) => {
    if (!file || !file.type.startsWith('image/')) return rej(new Error('Pilih file gambar.')); if (file.size > 10 * 1048576) return rej(new Error('Maksimal 10 MB.'));
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const r = Math.min(1, mw / im.naturalWidth, mh / im.naturalHeight), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * r); c.height = Math.round(im.naturalHeight * r); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/png')); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Gambar tidak terbaca.')); }; im.src = u;
  });
}
async function upload(k, f) { if (!f) return; try { const d = await compress(f, k === 'l' ? 800 : 900, k === 'l' ? 800 : 400); if (k === 'l') pLogo = d; else pSig = d; prevImg(k, d); toast('Gambar dimuat. Klik Simpan.'); } catch (e) { toast(e.message); } }
$('sLogoFile').addEventListener('change', e => upload('l', e.target.files[0])); $('sSigFile').addEventListener('change', e => upload('s', e.target.files[0]));
$('sLogoClr').addEventListener('click', () => { pLogo = ''; prevImg('l', ''); $('sLogoFile').value = ''; }); $('sSigClr').addEventListener('click', () => { pSig = ''; prevImg('s', ''); $('sSigFile').value = ''; });
$('sAddAcc').addEventListener('click', () => { pAccs = readAccs(); pAccs.push({ bank: (pAccs[pAccs.length - 1] || {}).bank || '', name: '', number: '' }); drawAccs(); });
$('sAccs').addEventListener('click', e => { const b = e.target.closest('.x'); if (!b) return; pAccs = readAccs(); pAccs.splice(+b.dataset.i, 1); drawAccs(); });
['setSave', 'setSaveTop'].forEach(id => $(id).addEventListener('click', async () => {
  if (!can('settings')) return toast('Anda tidak punya izin mengubah pengaturan.');
  const next = { company: $('sCompany').value.trim() || DEF.company, address: $('sAddress').value.trim(), phone: $('sPhone').value.trim(), email: $('sEmail').value.trim(), bankName: settings.bankName || DEF.bankName, accounts: readAccs().filter(a => a.name || a.number), signer: $('sSigner').value.trim(), place: $('sPlace').value.trim(), note: $('sNote').value.trim(), logoData: pLogo, signatureData: pSig, signatureAlign: $('sSigAlign').value, template: 'klasik', lang: 'id' };
  const { error } = await sb.from('app_settings').upsert({ id: 1, data: next });
  if (error) return toast('Gagal menyimpan: ' + errMsg(error));
  settings = next; update(); closeSet(); toast('Pengaturan disimpan untuk seluruh tim.');
}));
$('pwSave').addEventListener('click', async () => {
  const n = $('pwNew').value; if (n.length < 8) return showAlert('pwAlert', 'Password baru minimal 8 karakter.');
  const { error } = await sb.auth.updateUser({ password: n });
  if (error) return showAlert('pwAlert', errMsg(error)); $('pwNew').value = ''; showAlert('pwAlert', 'Password berhasil diganti.', 'ok');
});
/* ----- impor data lama (dari versi tanpa database) ----- */
const legacyInvoices = () => { const l = L(K.inv, []); return Array.isArray(l) ? l.filter(r => r && r.data && r.number) : []; };
$('importBtn').addEventListener('click', async () => {
  const list = legacyInvoices(); if (!list.length) return;
  if (!confirm(`Impor ${list.length} invoice dari perangkat ini ke database tim?`)) return;
  let ok = 0, dup = 0, fail = 0; const max = {};
  $('importBtn').disabled = true;
  for (const r of list.slice().reverse()) {
    const d = r.data, c = calc(d);
    const { error } = await sb.from('invoices').insert({ number: r.number, type: d.type || 'UMR', invoice_date: d.invoiceDate || null, bill_to: d.billTo || '', program: d.program || '', total: c.total, paid: c.paid, status: c.status, data: d, settings: r.settings || null });
    if (!error) ok++; else if (error.code === '23505') dup++; else fail++;
    const m = /^INV\/(UMR|HJI|INV)\/(\d{4})\/(\d+)$/.exec(r.number); if (m && !error) { const k = m[1] + '-' + m[2]; max[k] = Math.max(max[k] || 0, +m[3]); }
  }
  for (const k in max) await sb.rpc('bump_counter', { p_key: k, p_last: max[k] });
  const old = L(K.set, null); if (old && old.company && confirm('Pakai juga pengaturan perusahaan (rekening, logo, dll.) dari perangkat ini sebagai pengaturan tim?')) {
    const next = normSettings({ ...clone(DEF), ...old }); const { error } = await sb.from('app_settings').upsert({ id: 1, data: next }); if (!error) { settings = next; update(); }
  }
  $('importBtn').disabled = false; await refreshHist(true);
  toast(`Impor selesai: ${ok} berhasil, ${dup} dilewati (nomor sudah ada)${fail ? ', ' + fail + ' gagal' : ''}.`);
});
$('setLogout').addEventListener('click', logout); $('logoutBtn').addEventListener('click', () => { if (confirm('Keluar dari aplikasi?')) logout(); });


/* ---------- pengguna (khusus admin) ---------- */
async function callAdmin(body, retry = true) {
  const { data, error } = await sb.functions.invoke('admin-users', { body });
  if (error && retry && error.context && error.context.status === 401) {     // sesi kedaluwarsa? perbarui sesi lalu coba sekali lagi
    const r = await sb.auth.refreshSession(); if (!r.error) return callAdmin(body, false);
  }
  if (error) { let msg = error.message; try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { } throw new Error(msg); }
  if (data && data.error) throw new Error(data.error); return data;
}
let usersCache = [];
const PERM_LBL = { create: 'Buat invoice', edit: 'Koreksi invoice', delete: 'Hapus invoice', settings: 'Ubah pengaturan' };
async function loadUsers() {
  $('uList').innerHTML = '<div class="empty"><b>Memuat…</b></div>';
  try { usersCache = (await callAdmin({ action: 'list' })).users || []; renderUsers(); }
  catch (e) { $('uList').innerHTML = `<div class="alert err">${esc(errMsg(e))}</div>`; }
}
function renderUsers() {
  $('uCount').textContent = `${usersCache.length} pengguna`;
  $('uList').innerHTML = usersCache.map(u => {
    const chips = u.role === 'admin' ? '<span class="chip on">Semua hak akses</span>' : Object.keys(PERM_LBL).map(k => `<span class="chip ${u.perms && u.perms[k] ? 'on' : ''}">${u.perms && u.perms[k] ? '✓' : '✕'} ${PERM_LBL[k]}</span>`).join('');
    return `<div class="hcard ${u.active ? '' : 'off'}"><div class="hmain"><div class="hno">${esc(u.user_id)} ${u.id === me.id ? '<span class="st paid">Anda</span>' : ''}${u.active ? '' : ' <span class="st over">NONAKTIF</span>'}</div><div class="hname">${esc(u.full_name || '—')}</div><div class="hmeta"><span class="st ${u.role === 'admin' ? 'paid' : 'unpaid'}" style="margin:0">${u.role === 'admin' ? 'ADMIN' : 'STAF'}</span></div><div class="chips">${chips}</div></div><div class="hright"><div class="hact"><button class="sb" data-u="${esc(u.id)}">Atur</button></div></div></div>`;
  }).join('') || '<div class="empty"><b>Belum ada pengguna</b></div>';
}
const genPw = () => { const al = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const r = new Uint8Array(10); crypto.getRandomValues(r); return [...r].map(x => al[x % al.length]).join(''); };
let editingUser = null;
function permBoxes(on) { ['Create', 'Edit', 'Delete', 'Settings'].forEach(k => { $('up' + k).disabled = on; if (on) $('up' + k).checked = true; }); }
function openUser(u) {
  editingUser = u || null; const isNew = !u, self = u && u.id === me.id;
  $('uTitle').textContent = isNew ? 'Tambah pengguna' : 'Atur pengguna: ' + u.user_id; showAlert('uAlert', '');
  $('uId').value = isNew ? '' : u.user_id; $('uId').disabled = !isNew; $('uName').value = isNew ? '' : (u.full_name || '');
  $('uPass').value = isNew ? genPw() : ''; $('uPassLbl').textContent = isNew ? 'Password awal (catat & berikan ke pengguna)' : 'Reset password (kosongkan jika tidak diubah)';
  $('uRole').value = isNew ? 'staff' : u.role; $('uRole').disabled = !!self;
  const pr = isNew ? { create: true, edit: true, delete: false, settings: false } : (u.perms || {});
  $('upCreate').checked = !!pr.create; $('upEdit').checked = !!pr.edit; $('upDelete').checked = !!pr.delete; $('upSettings').checked = !!pr.settings;
  permBoxes($('uRole').value === 'admin');
  $('uActive').checked = isNew ? true : u.active; $('uActiveBox').classList.toggle('hidden', isNew || !!self);
  $('uDelete').classList.toggle('hidden', isNew || !!self); $('uModal').classList.add('open');
}
$('uRole').addEventListener('change', () => permBoxes($('uRole').value === 'admin'));
$('uGen').addEventListener('click', () => { $('uPass').value = genPw(); });
$('uAdd').addEventListener('click', () => openUser(null));
$('uList').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) openUser(usersCache.find(x => x.id === b.dataset.u)); });
$('uClose').addEventListener('click', () => $('uModal').classList.remove('open')); $('uCancel').addEventListener('click', () => $('uModal').classList.remove('open'));
$('uSave').addEventListener('click', async () => {
  const permObj = { create: $('upCreate').checked, edit: $('upEdit').checked, delete: $('upDelete').checked, settings: $('upSettings').checked };
  const btn = $('uSave'); btn.disabled = true; showAlert('uAlert', '');
  try {
    if (!editingUser) {
      const idv = $('uId').value.trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(idv)) throw new Error('User ID 3–30 karakter: huruf kecil, angka, titik, strip, atau garis bawah (tanpa spasi).');
      if ($('uPass').value.length < 8) throw new Error('Password minimal 8 karakter.');
      await callAdmin({ action: 'create', user_id: $('uId').value.trim().toLowerCase(), full_name: $('uName').value.trim(), password: $('uPass').value, role: $('uRole').value, perms: permObj });
      toast('Pengguna dibuat. Berikan User ID & password ke yang bersangkutan.');
    } else {
      const self = editingUser.id === me.id;
      await callAdmin({ action: 'update', id: editingUser.id, full_name: $('uName').value.trim(), ...(self ? {} : { role: $('uRole').value, active: $('uActive').checked }), perms: permObj });
      if ($('uPass').value) await callAdmin({ action: 'reset_password', id: editingUser.id, password: $('uPass').value });
      toast('Perubahan disimpan.');
    }
    $('uModal').classList.remove('open'); await loadUsers();
  } catch (e) { showAlert('uAlert', errMsg(e)); }
  btn.disabled = false;
});
$('uDelete').addEventListener('click', async () => {
  if (!editingUser || !confirm(`Hapus pengguna ${editingUser.user_id}? Invoice buatannya tetap ada.`)) return;
  try { await callAdmin({ action: 'delete', id: editingUser.id }); $('uModal').classList.remove('open'); toast('Pengguna dihapus.'); await loadUsers(); } catch (e) { showAlert('uAlert', errMsg(e)); }
});

/* ---------- dashboard laporan ---------- */
let dPeriod = 'year', dType = '';
const pad2 = n => String(n).padStart(2, '0');
const invDate = i => (i.data && i.data.invoiceDate) || String(i.createdAt || '').slice(0, 10);
const TYPE_L = { UMR: 'Umroh', HJI: 'Haji', LAIN: 'Lainnya' };
const PERIOD_L = { month: 'Bulan ini', '3m': '3 bulan terakhir', year: 'Tahun ini', '12m': '12 bulan terakhir', all: 'Semua periode' };
function periodFrom(p) {
  const t = todayISO(), y = +t.slice(0, 4), m = +t.slice(5, 7);
  if (p === 'month') return `${y}-${pad2(m)}-01`;
  if (p === '3m') { const d = new Date(y, m - 3, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`; }
  if (p === '12m') { const d = new Date(y, m - 12, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`; }
  if (p === 'year') return `${y}-01-01`;
  return '';
}
const inType = i => !dType || (i.data && i.data.type) === dType;
function dashList() { const f = periodFrom(dPeriod); return cache.filter(i => inType(i) && (!f || invDate(i) >= f)); }
const compact = n => n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(Math.round(n));
function monthKeys(list) {
  if (!list.length) return [];
  const ds = list.map(invDate).filter(Boolean).sort(); if (!ds.length) return [];
  const t = todayISO().slice(0, 7); let a = ds[0].slice(0, 7), b = ds[ds.length - 1].slice(0, 7); if (b < t) b = t;
  const f = periodFrom(dPeriod); if (f && f.slice(0, 7) < a) a = f.slice(0, 7);
  const out = []; let y = +a.slice(0, 4), m = +a.slice(5, 7);
  while ((`${y}-${pad2(m)}` <= b) && out.length < 60) { out.push(`${y}-${pad2(m)}`); if (++m > 12) { m = 1; y++; } }
  return out.length > 36 ? out.slice(-36) : out;
}
function aggregate(list) {
  const a = { n: list.length, total: 0, paid: 0, due: 0, lunas: 0, belum: 0, lebih: 0, byMonth: {}, byType: {}, byCust: {} };
  list.forEach(i => {
    const c = i.calc, due = Math.max(0, c.due), k = invDate(i).slice(0, 7), ty = (i.data && i.data.type) || 'LAIN', cu = String((i.data && i.data.billTo) || 'Tanpa nama').trim().toUpperCase();
    a.total += c.total; a.paid += c.paid; a.due += due;
    if (c.status === 'paid') a.lunas++; else if (c.status === 'over') a.lebih++; else a.belum++;
    const m = a.byMonth[k] = a.byMonth[k] || { n: 0, total: 0, paid: 0, due: 0 }; m.n++; m.total += c.total; m.paid += c.paid; m.due += due;
    const t = a.byType[ty] = a.byType[ty] || { n: 0, total: 0 }; t.n++; t.total += c.total;
    const u = a.byCust[cu] = a.byCust[cu] || { n: 0, due: 0, total: 0 }; u.n++; u.due += due; u.total += c.total;
  });
  return a;
}
function drawChart(a, list) {
  const box = $('dChart'), keys = monthKeys(list);
  if (!keys.length) { box.innerHTML = '<div class="dempty">Belum ada data pada periode ini.</div>'; return; }
  const W = Math.max(280, box.clientWidth || 600), H = 240, ml = 46, mr = 8, mt = 10, mb = 28, iw = W - ml - mr, ih = H - mt - mb;
  const vals = keys.map(k => a.byMonth[k] || { total: 0, paid: 0, n: 0 });
  let max = Math.max(1, ...vals.map(v => Math.max(v.total, v.paid)));
  const step = Math.pow(10, Math.floor(Math.log10(max))), nice = [1, 2, 2.5, 5, 10].map(x => x * step).find(x => x * 4 >= max) || max / 4; max = nice * 4;
  const gw = iw / keys.length, bw = Math.max(3, Math.min(22, gw * .34)), multiYear = keys[0].slice(0, 4) !== keys[keys.length - 1].slice(0, 4), every = Math.ceil(keys.length / Math.max(1, Math.floor(iw / 42)));
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = mt + ih - (ih * i / 4); g += `<line x1="${ml}" x2="${W - mr}" y1="${y}" y2="${y}" stroke="#e6e8f8"/><text x="${ml - 7}" y="${y + 4}" text-anchor="end">${compact(nice * i)}</text>`; }
  keys.forEach((k, i) => {
    const v = vals[i], cx = ml + gw * i + gw / 2, h1 = ih * v.total / max, h2 = ih * v.paid / max, mo = MON_S[+k.slice(5, 7) - 1] + (multiYear ? " '" + k.slice(2, 4) : '');
    g += `<g><title>${esc(MON_L[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4))}: ${v.n} invoice · Tagihan ${idr(v.total)} · Dibayar ${idr(v.paid)} · Piutang ${idr(v.due)}</title>
<rect x="${cx - bw - 1}" y="${mt + ih - h1}" width="${bw}" height="${Math.max(h1, v.total ? 1 : 0)}" rx="2" fill="#525fe1"/><rect x="${cx + 1}" y="${mt + ih - h2}" width="${bw}" height="${Math.max(h2, v.paid ? 1 : 0)}" rx="2" fill="#ffa31a"/>
<rect x="${cx - gw / 2}" y="${mt}" width="${gw}" height="${ih}" fill="transparent"/></g>`;
    if (i % every === 0) g += `<text x="${cx}" y="${H - 9}" text-anchor="middle">${esc(mo)}</text>`;
  });
  box.innerHTML = `<div class="dleg"><span><i class="a"></i>Tagihan</span><span><i class="b"></i>Dibayar</span></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik tagihan dan pembayaran per bulan">${g}</svg>`;
}
function renderDash() {
  const list = dashList(), a = aggregate(list), pct = a.total ? Math.min(100, Math.round(a.paid * 100 / a.total)) : 0;
  $('dKpis').innerHTML = `<div class="kpi"><small>Total tagihan</small><b>${idr(a.total)}</b><em>${PERIOD_L[dPeriod]}</em></div>
<div class="kpi"><small>Sudah dibayar</small><b>${idr(a.paid)}</b><em>${pct}% terkumpul</em><div class="kbar"><i style="width:${pct}%"></i></div></div>
<div class="kpi due"><small>Piutang (kurang bayar)</small><b>${idr(a.due)}</b><em>${a.belum} invoice belum lunas</em></div>
<div class="kpi"><small>Jumlah invoice</small><b>${a.n}</b><em>${a.lunas} lunas · ${a.belum} belum${a.lebih ? ' · ' + a.lebih + ' lebih bayar' : ''}</em></div>`;
  $('dChartSub').textContent = `${PERIOD_L[dPeriod]}${dType ? ' · ' + TYPE_L[dType] : ''}`;
  drawChart(a, list);
  // status & jenis
  const seg = [['Lunas', a.lunas, '#2bb673'], ['Belum lunas', a.belum, '#ffa31a'], ['Lebih bayar', a.lebih, '#e5566a']];
  const mx = Math.max(1, ...Object.values(a.byType).map(t => t.total));
  $('dMix').innerHTML = a.n ? `<div class="mixbar">${seg.map(s => s[1] ? `<i style="width:${s[1] * 100 / a.n}%;background:${s[2]}" title="${s[0]}: ${s[1]}"></i>` : '').join('')}</div>
<div class="mixlg">${seg.map(s => `<span><i style="background:${s[2]}"></i>${s[0]} ${s[1]}</span>`).join('')}</div>
${['UMR', 'HJI', 'LAIN'].filter(k => a.byType[k]).map(k => `<div class="brow"><div class="n">${TYPE_L[k]} · ${a.byType[k].n} invoice</div><div class="v">${idr(a.byType[k].total)}</div><div class="t"><i style="width:${a.byType[k].total * 100 / mx}%"></i></div></div>`).join('')}` : '<div class="dempty">Belum ada data.</div>';
  // piutang per pelanggan
  const cu = Object.entries(a.byCust).filter(x => x[1].due > 0).sort((x, y) => y[1].due - x[1].due).slice(0, 8), cm = cu.length ? cu[0][1].due : 1;
  $('dCust').innerHTML = cu.length ? cu.map(([n, u]) => `<div class="brow"><div class="n" title="${esc(n)}">${esc(n)}</div><div class="v">${idr(u.due)}</div><div class="t o"><i style="width:${u.due * 100 / cm}%"></i></div><small>${u.n} invoice</small></div>`).join('') : '<div class="dempty">Tidak ada piutang pada periode ini. 🎉</div>';
  // perlu ditagih (semua periode)
  const t = todayISO(), days = (a, b) => Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 864e5);
  const due = cache.filter(i => inType(i) && i.calc.due > 0).map(i => ({ i, dl: (i.data && i.data.deadline) || '' }))
    .sort((x, y) => { const xl = x.dl && x.dl < t, yl = y.dl && y.dl < t; if (xl !== yl) return xl ? -1 : 1; if (!x.dl !== !y.dl) return x.dl ? -1 : 1; return (x.dl || '').localeCompare(y.dl || ''); }).slice(0, 12);
  $('dDue').innerHTML = due.length ? due.map(({ i, dl }) => {
    const tag = !dl ? '<span class="nodl">tanpa deadline</span>' : dl < t ? `<span class="late">Terlambat ${days(t, dl)} hari</span>` : days(dl, t) <= 7 ? `<span class="soon">${days(dl, t) === 0 ? 'Jatuh tempo hari ini' : days(dl, t) + ' hari lagi'}</span>` : `<span class="nodl">deadline ${esc(dShort(dl))}</span>`;
    return `<div class="hcard"><div><div class="hno">${esc(i.number)}</div><div class="hname">${esc(i.data?.billTo || 'Tanpa nama')}</div><div class="hmeta">${esc(i.data?.program || '—')} · ${tag}</div></div>
<div class="hright"><div><div class="hamt">${idr(i.calc.due)}</div><div class="hmeta hmr">kurang bayar</div></div><div class="hact"><button class="sb" data-id="${esc(i.id)}">Buka</button></div></div></div>`;
  }).join('') : '<div class="dempty">Semua invoice sudah lunas. 🎉</div>';
  $('dNote').textContent = cache.length >= 1000 ? 'Catatan: yang dihitung adalah 1.000 invoice terbaru.' : '';
}
async function openDash() {
  renderDash();
  try { await fetchInvoices(); renderDash(); } catch (e) { toast('Gagal memuat: ' + errMsg(e)); }
}
$('dPeriod').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (!b) return; dPeriod = b.dataset.p; document.querySelectorAll('#dPeriod button').forEach(x => x.classList.toggle('on', x === b)); renderDash(); });
$('dType').addEventListener('change', e => { dType = e.target.value; renderDash(); });
$('dDue').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) openById(b.dataset.id); });
let dRz; window.addEventListener('resize', () => { clearTimeout(dRz); dRz = setTimeout(() => { if ($('dashView').classList.contains('active')) renderDash(); }, 150); });

/* ---------- ekspor Excel (.xlsx) ---------- */
function loadExcelJS() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = () => res(window.ExcelJS); s.onerror = () => rej(new Error('Modul Excel gagal dimuat (cek koneksi internet).')); document.head.appendChild(s); });
}
const xDate = iso => { const p = parts(iso); return p ? new Date(Date.UTC(+p.y, p.m, +p.d)) : null; };
async function exportXlsx(list, label) {
  if (!list.length) return toast('Tidak ada invoice untuk diekspor.');
  toast('Menyiapkan Excel…');
  try {
    const ExcelJS = await loadExcelJS(), wb = new ExcelJS.Workbook(); wb.creator = 'Khidma Invoice'; wb.created = new Date();
    const IND = 'FF525FE1', head = ws => { const r = ws.getRow(1); r.height = 22; r.eachCell(c => { c.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: IND } }; c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; }); ws.views = [{ state: 'frozen', ySplit: 1 }]; };
    const sorted = list.slice().sort((x, y) => invDate(y).localeCompare(invDate(x)) || String(y.number).localeCompare(String(x.number)));
    const MONEY = '#,##0', DATE = 'dd-mmm-yyyy';
    const a = aggregate(sorted), last = sorted.length + 1;
    // --- Ringkasan (rumus ke sheet Invoice)
    const ws = wb.addWorksheet('Ringkasan', { views: [{ showGridLines: false }] }); ws.columns = [{ width: 30 }, { width: 24 }];
    const put = (r, l, v, fmt, bold) => { const row = ws.getRow(r); row.getCell(1).value = l; row.getCell(2).value = v; row.getCell(1).font = { name: 'Arial', size: 10, bold: !!bold }; row.getCell(2).font = { name: 'Arial', size: 10, bold: !!bold }; if (fmt) row.getCell(2).numFmt = fmt; row.getCell(2).alignment = { horizontal: 'right' }; };
    ws.getCell('A1').value = 'LAPORAN INVOICE — ' + (settings.company || 'Khidma'); ws.getCell('A1').font = { name: 'Arial', size: 14, bold: true, color: { argb: IND } };
    put(2, 'Periode', label); put(3, 'Diekspor', dLong(todayISO()));
    put(5, 'Jumlah invoice', { formula: `COUNTA(Invoice!A2:A${last})`, result: a.n }, '0', true);
    put(6, 'Total tagihan (IDR)', { formula: `SUM(Invoice!F2:F${last})`, result: a.total }, MONEY, true);
    put(7, 'Sudah dibayar (IDR)', { formula: `SUM(Invoice!G2:G${last})`, result: a.paid }, MONEY, true);
    put(8, 'Piutang / kurang bayar (IDR)', { formula: `SUMIF(Invoice!H2:H${last},">0")`, result: a.due }, MONEY, true);
    put(9, '% terkumpul', { formula: 'IF(B6=0,0,B7/B6)', result: a.total ? a.paid / a.total : 0 }, '0.0%');
    put(11, 'Lunas', { formula: `COUNTIF(Invoice!I2:I${last},"Lunas")`, result: a.lunas }, '0');
    put(12, 'Belum lunas', { formula: `COUNTIF(Invoice!I2:I${last},"Belum lunas")`, result: a.belum }, '0');
    put(13, 'Lebih bayar', { formula: `COUNTIF(Invoice!I2:I${last},"Lebih bayar")`, result: a.lebih }, '0');
    // --- Invoice
    const wi = wb.addWorksheet('Invoice');
    wi.columns = [{ header: 'No. Invoice', width: 22 }, { header: 'Tanggal', width: 13 }, { header: 'Pelanggan', width: 28 }, { header: 'Program', width: 30 }, { header: 'Jenis', width: 10 }, { header: 'Total Tagihan (IDR)', width: 18 }, { header: 'Dibayar (IDR)', width: 16 }, { header: 'Sisa / Kurang Bayar (IDR)', width: 20 }, { header: 'Status', width: 14 }, { header: 'Deadline', width: 13 }, { header: 'Dibuat oleh', width: 16 }, { header: 'Diubah terakhir', width: 17 }];
    sorted.forEach((i, k) => {
      const c = i.calc, r = k + 2, d = i.data || {};
      const row = wi.addRow([i.number, xDate(invDate(i)), d.billTo || '', d.program || '', TYPE_L[d.type] || 'Lainnya', c.total, c.paid, { formula: `F${r}-G${r}`, result: c.due }, c.status === 'paid' ? 'Lunas' : c.status === 'over' ? 'Lebih bayar' : 'Belum lunas', xDate(d.deadline), uid(i.createdBy), xDate(String(i.updatedAt || '').slice(0, 10))]);
      row.font = { name: 'Arial', size: 10 };
      row.getCell(2).numFmt = DATE; row.getCell(10).numFmt = DATE; row.getCell(12).numFmt = DATE; [6, 7, 8].forEach(n => row.getCell(n).numFmt = MONEY);
    });
    head(wi); wi.autoFilter = { from: 'A1', to: { row: sorted.length + 1, column: 12 } };
    // --- Rincian item
    const wd = wb.addWorksheet('Rincian Item');
    wd.columns = [{ header: 'No. Invoice', width: 22 }, { header: 'Pelanggan', width: 28 }, { header: 'Tgl. Travel', width: 13 }, { header: 'Deskripsi', width: 50 }, { header: 'Qty', width: 7 }, { header: 'Harga (IDR)', width: 16 }, { header: 'Total (IDR)', width: 18 }];
    let rr = 1;
    sorted.forEach(i => (i.data.items || []).filter(x => x.description || x.qty > 0 || x.price > 0).forEach(x => {
      rr++; const row = wd.addRow([i.number, (i.data && i.data.billTo) || '', xDate(x.date), x.description, x.qty, x.price, { formula: `E${rr}*F${rr}`, result: x.qty * x.price }]);
      row.font = { name: 'Arial', size: 10 }; row.getCell(3).numFmt = DATE; row.getCell(6).numFmt = MONEY; row.getCell(7).numFmt = MONEY; row.getCell(4).alignment = { wrapText: true, vertical: 'top' };
    }));
    head(wd); wd.autoFilter = { from: 'A1', to: { row: Math.max(rr, 2), column: 7 } };
    // --- Per bulan
    const wm = wb.addWorksheet('Per Bulan');
    wm.columns = [{ header: 'Bulan', width: 18 }, { header: 'Jumlah Invoice', width: 15 }, { header: 'Tagihan (IDR)', width: 18 }, { header: 'Dibayar (IDR)', width: 18 }, { header: 'Piutang (IDR)', width: 18 }];
    Object.keys(a.byMonth).sort().forEach(k => { const m = a.byMonth[k], row = wm.addRow([MON_L[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4), m.n, m.total, m.paid, m.due]); row.font = { name: 'Arial', size: 10 };[3, 4, 5].forEach(n => row.getCell(n).numFmt = MONEY); });
    head(wm);
    const buf = await wb.xlsx.writeBuffer();
    dlBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `laporan-invoice-${todayISO()}.xlsx`); toast('Excel dibuat: ' + list.length + ' invoice.');
  } catch (e) { console.error(e); toast('Gagal membuat Excel: ' + (e.message || e)); }
}
$('dExport').addEventListener('click', () => exportXlsx(dashList(), PERIOD_L[dPeriod] + (dType ? ' · ' + TYPE_L[dType] : '')));
$('xlsxBtn').addEventListener('click', () => { const q = ($('hSearch').value || '').toLowerCase().trim(); exportXlsx(cache.filter(i => `${i.number} ${i.data?.billTo || ''} ${i.data?.program || ''} ${i.createdBy || ''}`.toLowerCase().includes(q)), q ? 'Hasil pencarian: ' + q : 'Semua invoice'); });

/* ---------- navigasi ---------- */
function setView(v) {
  if (v === 'history') v = 'hist'; if (v === 'users' && !isAdmin()) v = 'home';
  $('createView').classList.toggle('active', v === 'create'); $('homeView').classList.toggle('active', v === 'home'); $('histView').classList.toggle('active', v === 'hist'); $('usersView').classList.toggle('active', v === 'users'); $('settingsView').classList.toggle('active', v === 'settings'); $('dashView').classList.toggle('active', v === 'dash');
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === (v === 'create' ? 'home' : v)));
  if (v === 'home' || v === 'hist') refreshHist(true); if (v === 'users') loadUsers(); if (v === 'dash') openDash(); if (v === 'settings') openSet(); window.scrollTo({ top: 0 }); if (v === 'create') requestAnimationFrame(fit);
}
document.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => setView(b.dataset.nav)));
function setTab(t) { $('workspace').dataset.tab = t; document.querySelectorAll('#seg button').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); window.scrollTo({ top: 0 }); requestAnimationFrame(fit); }
document.querySelectorAll('#seg button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

['addItem', 'addItem2'].forEach(i => $(i).addEventListener('click', () => { addItem(); update(); })); ['addPay', 'addPay2'].forEach(i => $(i).addEventListener('click', () => { addPay({ date: todayISO() }); update(); }));
$('resetBtn').addEventListener('click', () => { if (confirm('Bersihkan formulir dan mulai invoice baru?')) resetForm(); });
$('newInvoice').addEventListener('click', () => { resetForm(); setView('create'); }); $('newFromHist').addEventListener('click', () => { resetForm(); setView('create'); }); $('goHist').addEventListener('click', () => setView('hist')); $('newFromRiwayat').addEventListener('click', () => { resetForm(); setView('create'); }); $('fabNew').addEventListener('click', () => { resetForm(); setView('create'); }); $('backHome').addEventListener('click', () => setView('home'));
$('saveBtn').addEventListener('click', async () => { if (await saveInvoice()) toast('Invoice tersimpan & dibagikan ke tim.'); });
$('savePdfBtn').addEventListener('click', saveAndPdf); $('pdfBtn2').addEventListener('click', saveAndPdf);
$('shareBtn').addEventListener('click', sharePdf); $('pdfShare').addEventListener('click', sharePdf);
$('pdfClose').addEventListener('click', () => $('pdfModal').classList.remove('open'));
$('pdfDl').addEventListener('click', () => lastPdf && dlBlob(lastPdf.blob, lastPdf.name));
$('pdfOpen').addEventListener('click', () => { if (lastPdf) { const u = URL.createObjectURL(lastPdf.blob); window.open(u, '_blank') || (location.href = u); } });
$('hSearch').addEventListener('input', renderHist);
['fType', 'fDate'].forEach(i => $(i).addEventListener('change', () => { if (!curId) curNo = null; update(); }));
$('invForm').addEventListener('input', () => { dirty = true; update(); });
window.addEventListener('resize', fit);

function normSettings(st) {
  if (!Array.isArray(st.accounts)) st.accounts = clone(DEF.accounts);
  const fb = st.bankName || 'Bank Mandiri'; st.accounts = st.accounts.map(a => ({ ...a, bank: a.bank || fb })); return st;
}
let appStarted = false;
async function loadProfile() {
  const { data, error } = await sb.from('profiles').select('role,perms,active,full_name,user_id').eq('id', me.id).maybeSingle(); if (error) throw error;
  profile = data; role = data && data.role === 'admin' ? 'admin' : 'staff'; perms = (data && data.perms) || {};
}
async function loadSettings() {
  const { data, error } = await sb.from('app_settings').select('data').eq('id', 1).maybeSingle(); if (error) throw error;
  if (!data && isAdmin()) await sb.from('app_settings').upsert({ id: 1, data: clone(DEF) });   // admin pertama: isi default
  settings = normSettings({ ...clone(DEF), ...((data && data.data) || {}) });
}
function applyPerms() {
  const w = can('create') || can('edit');
  ['saveBtn', 'savePdfBtn', 'pdfBtn2'].forEach(i => $(i).classList.toggle('hidden', !w));
  $('newInvoice').classList.toggle('hidden', !can('create')); $('newFromHist').classList.toggle('hidden', !can('create')); $('fabNew').classList.toggle('hidden', !can('create'));
  document.querySelectorAll('[data-nav=users]').forEach(b => b.classList.toggle('hidden', !isAdmin()));
  $('bnav').style.gridTemplateColumns = `repeat(${isAdmin() ? 5 : 4},1fr)`;
}
async function enterApp(user) {
  me = user;
  try { await loadProfile(); } catch (e) { console.error(e); toast(errMsg(e)); }
  if (profile && profile.active === false) { try { await sb.auth.signOut(); } catch (e) { } me = null; showAuth('loginForm'); return showAlert('loginAlert', 'Akun Anda dinonaktifkan. Hubungi admin.'); }
  try { await loadSettings(); } catch (e) { console.error(e); toast(errMsg(e)); }
  applyPerms();
  hideSplash(); $('authScreen').classList.add('hidden'); $('appShell').classList.remove('hidden');
  if (!appStarted) { appStarted = true; resetForm(); }
  requestAnimationFrame(() => { update(); fit(); });
  setView('home');
}

/* ---------- pemberitahuan pembaruan aplikasi ---------- */
// Memantau berkas inti di server. Jika ada yang berubah (mis. setelah Anda unggah versi baru ke GitHub/Vercel),
// muncul pop-up "Pembaruan tersedia". Tidak perlu menaikkan nomor versi apa pun.
const APP_VERSION = '3.5';
const WATCH = ['index.html', 'js/app.js', 'css/app.css', 'css/invoice.css', 'sw.js'];
let baseSig = null, updReady = false, lastChk = 0;
async function sigNow() {
  const out = [];
  for (const u of WATCH) {
    const r = await fetch(u, { method: 'HEAD', cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    out.push([r.headers.get('etag'), r.headers.get('last-modified'), r.headers.get('content-length')].join('|'));
  }
  return out.join('#');
}
function showUpd() {
  $('updWarn').classList.toggle('hidden', !dirty);
  $('updBar').classList.remove('hidden'); $('updModal').classList.add('open');
}
async function checkUpdate(manual) {
  if (!/^https?:/.test(location.protocol)) return false;
  if (updReady) { if (manual) showUpd(); return true; }
  if (!manual && Date.now() - lastChk < 30000) return false;
  lastChk = Date.now();
  try {
    const sg = await sigNow();
    if (baseSig === null) { baseSig = sg; if (manual) toast('Sudah versi terbaru (v' + APP_VERSION + ').'); return false; }
    if (sg !== baseSig) { updReady = true; showUpd(); return true; }
    if (manual) toast('Sudah versi terbaru (v' + APP_VERSION + ').');
  } catch (e) { if (manual) toast('Tidak bisa memeriksa pembaruan. Cek koneksi internet.'); }
  return false;
}
async function applyUpd() {
  if (dirty && !confirm('Ada perubahan invoice yang belum disimpan dan akan hilang. Tetap perbarui?')) return;
  $('updGo').disabled = true; $('updGo').textContent = 'Memperbarui…';
  try { const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('khidma-invoice')).map(k => caches.delete(k))); } catch (e) { }
  try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (e) { }
  location.reload();
}
$('updGo').addEventListener('click', applyUpd); $('updBarGo').addEventListener('click', applyUpd);
$('updLater').addEventListener('click', () => $('updModal').classList.remove('open'));
$('checkUpd').addEventListener('click', () => checkUpdate(true));
$('appVer').textContent = 'v' + APP_VERSION;
setTimeout(() => checkUpdate(false), 2000);
setInterval(() => checkUpdate(false), 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false); });
window.addEventListener('online', () => checkUpdate(false));

bootAuth();
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });
window.__khidma = { renderPdf, invoiceHTML, DEF, checkUpdate };
})();
