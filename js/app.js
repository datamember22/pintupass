/* PintuPass app */
(function () {
  const { sb, C, svg, esc, safeUrl, fmt, fmtD, av, logoHtml, toast, cardHtml, drawQr, loadScript, cardPng, cardLink } = window.PP;
  const $ = s => document.querySelector(s);
  const S = { user: null, prof: null, brand: {}, lok: [], tempat: '', members: null, scanner: null, lastCode: '', lastAt: 0 };
  const isAdmin = () => S.prof && ['super_admin', 'admin'].includes(S.prof.role);
  const roleName = r => ({ super_admin: 'Super Admin', admin: 'Admin', petugas: 'Petugas', pending: 'Menunggu' }[r] || r);
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const dayStart = (o = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - o); return d; };
  const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data; };
  const errMsg = e => (e && (e.message || e.error_description)) || 'Terjadi kesalahan';
  const waNum = hp => { let d = String(hp || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return d; };

  /* ---------- modal ---------- */
  const ov = $('#ov'), box = $('#box');
  const close = () => { ov.hidden = true; box.innerHTML = ''; box.className = 'box'; };
  const open = (html, wide) => { box.className = 'box' + (wide ? ' wide' : ''); box.innerHTML = html; ov.hidden = false; };
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !ov.hidden) close(); });
  const mhead = t => `<div class="mh"><h2>${esc(t)}</h2><button class="x" data-close aria-label="Tutup">${svg('x')}</button></div>`;
  function confirmBox(title, text, okLabel, danger) {
    return new Promise(res => {
      open(`${mhead(title)}<p>${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn sec" data-no>Batal</button><button class="btn ${danger ? 'danger' : ''}" data-yes>${esc(okLabel)}</button></div>`);
      box.querySelector('[data-yes]').onclick = () => { close(); res(true); };
      box.querySelector('[data-no]').onclick = () => { close(); res(false); };
    });
  }

  /* ---------- images ---------- */
  function loadImg(f) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(f); }); }
  async function shrink(f, size = 360, square = true) {
    const img = await loadImg(f); const w = img.naturalWidth, h = img.naturalHeight; const cv = document.createElement('canvas');
    if (square) { const s = Math.min(w, h); cv.width = cv.height = size; cv.getContext('2d').drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size); }
    else { const k = Math.min(1, size / Math.max(w, h)); cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); }
    return new Promise(ok => cv.toBlob(ok, square ? 'image/jpeg' : 'image/png', .82));
  }
  async function upload(blob, folder, ext) {
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from('foto').upload(path, blob, { contentType: blob.type, upsert: false });
    if (error) throw error;
    return sb.storage.from('foto').getPublicUrl(path).data.publicUrl;
  }

  /* ---------- auth screens ---------- */
  function authShell(inner) {
    const b = S.brand;
    $('#root').innerHTML = `<div class="auth"><div class="art"><div class="brand" style="padding:0">${logoHtml(b)}<span>${esc(b.nama || 'PintuPass')}</span></div>
      <div style="display:grid;gap:14px"><h2>Data anggota rapi, pintu masuk tertib.</h2><p>Setiap anggota punya satu kartu QR. Petugas cukup scan, foto anggota langsung muncul untuk dicocokkan, dan setiap kunjungan tercatat otomatis.</p></div>
      <p style="font-size:13px">© ${new Date().getFullYear()} ${esc(b.nama || 'PintuPass')}</p></div><div class="pane">${inner}</div></div>`;
  }
  function showLogin(msg) {
    authShell(`<form id="lf" novalidate><h1>Masuk</h1><p class="mut">Gunakan email dan password yang diberikan admin.</p>
      ${msg ? `<div class="note green">${esc(msg)}</div>` : ''}<div id="lerr"></div>
      <label>Email<input id="le" type="email" autocomplete="username" required></label>
      <label>Password<input id="lp" type="password" autocomplete="current-password" required></label>
      <button class="btn">Masuk</button><a class="mut" style="font-size:13px;text-align:center" href="privasi.html">Kebijakan privasi</a></form>`);
    $('#lf').onsubmit = async e => {
      e.preventDefault(); const b = e.submitter || $('#lf button'); b.disabled = true; b.textContent = 'Memproses…';
      const { error } = await sb.auth.signInWithPassword({ email: $('#le').value.trim(), password: $('#lp').value });
      if (error) { $('#lerr').innerHTML = `<div class="note red">${/invalid/i.test(error.message) ? 'Email atau password salah.' : esc(error.message)}</div>`; b.disabled = false; b.textContent = 'Masuk'; return; }
      boot();
    };
  }
  function showSetup() {
    authShell(`<form id="sf" novalidate><h1>Setup pertama</h1><p class="mut">Buat akun Super Admin. Halaman ini hanya muncul sekali, sebelum ada akun apa pun.</p><div id="serr"></div>
      <label>Nama lengkap<input id="sn" autocomplete="name"></label>
      <label>Email<input id="se" type="email" autocomplete="username"></label>
      <label>Password <small>Minimal 8 karakter</small><input id="sp" type="password" autocomplete="new-password"></label>
      <button class="btn">Buat akun Super Admin</button></form>`);
    $('#sf').onsubmit = async e => {
      e.preventDefault(); const b = $('#sf button'); b.disabled = true; b.textContent = 'Membuat akun…';
      const body = { nama: $('#sn').value.trim(), email: $('#se').value.trim(), password: $('#sp').value };
      try {
        const r = await fetch(C.url + '/functions/v1/setup-awal', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key }, body: JSON.stringify(body) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Gagal');
        await sb.auth.signInWithPassword({ email: body.email, password: body.password }); boot();
      } catch (x) { $('#serr').innerHTML = `<div class="note red">${esc(errMsg(x))}</div>`; b.disabled = false; b.textContent = 'Buat akun Super Admin'; }
    };
  }

  /* ---------- boot ---------- */
  async function loadBrand() { try { S.brand = (await rpc('public_brand')) || {}; } catch (e) { S.brand = {}; } document.title = S.brand.nama || 'PintuPass'; }
  async function loadLok() { const { data } = await sb.from('lokasi').select('id,nama,aktif').order('created_at'); S.lok = data || []; }
  async function boot() {
    stopScanner();
    await loadBrand();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { let need = false; try { need = await rpc('setup_needed'); } catch (e) {} return need ? showSetup() : showLogin(); }
    S.user = session.user;
    const { data: prof } = await sb.from('profiles').select('*').eq('id', S.user.id).single();
    S.prof = prof;
    if (!prof || !prof.aktif || prof.role === 'pending') {
      authShell(`<div style="display:grid;gap:14px;width:min(400px,100%)"><h1>Akun belum aktif</h1><p class="mut">Akun ${esc(S.user.email)} belum diberi akses. Hubungi admin.</p><button class="btn sec" id="lo">Keluar</button></div>`);
      $('#lo').onclick = () => sb.auth.signOut().then(boot); return;
    }
    const { data: st } = await sb.from('settings').select('*').eq('id', 1).single();
    if (st) S.brand = st;
    await loadLok();
    const act = S.lok.filter(l => l.aktif);
    S.tempat = store.get('pp_tempat', '') ;
    if (!act.some(l => l.id === S.tempat)) S.tempat = (act.find(l => l.id === prof.lokasi_id) || act[0] || {}).id || '';
    shell(); route();
  }
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') { S.prof = null; boot(); } });

  /* ---------- shell & routing ---------- */
  const NAV = [
    ['dashboard', 'home', 'Dashboard', 'Ringkasan anggota dan kunjungan', 'a'],
    ['scan', 'scan', 'Scan masuk', 'Catat anggota yang masuk', 's'],
    ['member', 'users', 'Data member', 'Semua anggota terdaftar', 'a'],
    ['riwayat', 'clock', 'Riwayat', 'Catatan setiap scan', 'a'],
    ['lokasi', 'pin', 'Lokasi', 'Tempat yang memakai aplikasi', 'a'],
    ['pengguna', 'userplus', 'Pengguna', 'Akun admin dan petugas', 'a'],
    ['pengaturan', 'gear', 'Pengaturan', 'Identitas asosiasi dan kartu', 'a'],
    ['akun', 'user', 'Akun saya', 'Password dan keluar', 's'],
    ['lainnya', 'more', 'Lainnya', 'Menu lainnya', 'm']
  ];
  const allowed = r => { const n = NAV.find(x => x[0] === r); if (!n) return false; return isAdmin() || n[4] === 's'; };
  function shell() {
    const b = S.brand, p = S.prof;
    const side = NAV.filter(n => n[4] !== 'm' && allowed(n[0])).map(n => `<a href="#${n[0]}" data-r="${n[0]}" data-tip="${n[2]}">${svg(n[1])}${n[2]}</a>`).join('');
    const bn = isAdmin()
      ? `<a href="#dashboard" data-r="dashboard">${svg('home')}Beranda</a><a href="#member" data-r="member">${svg('users')}Member</a><a href="#scan" data-r="scan" class="fab"><span>${svg('scan')}</span>Scan</a><a href="#riwayat" data-r="riwayat">${svg('clock')}Riwayat</a><a href="#lainnya" data-r="lainnya">${svg('more')}Lainnya</a>`
      : `<a href="#scan" data-r="scan">${svg('scan')}Scan</a><a href="#scan" data-act="daftar-quick" ${S.brand.petugas_boleh_daftar ? '' : 'hidden'}>${svg('plus')}Daftar</a><a href="#akun" data-r="akun">${svg('user')}Akun</a>`;
    $('#root').innerHTML = `<div class="app"><aside class="side"><div class="brand">${logoHtml(b)}<span>${esc(b.nama || 'PintuPass')}</span></div>${side}
      <div class="who"><b>${esc(p.nama || p.email)}</b><span>${esc(roleName(p.role))}</span></div></aside>
      <div class="main"><div class="bar"><div class="mbrand">${logoHtml(b)}<span>${esc(b.nama || 'PintuPass')}</span></div><div><h1 id="pt"></h1><div class="sub" id="ps"></div></div>
      <label class="locsel" title="Lokasi pintu">${svg('pin')}<select id="tempat" aria-label="Lokasi pintu"></select></label></div>
      <main class="content" id="view"></main></div></div><nav class="bnav ${isAdmin() ? '' : 'n3'}">${bn}</nav>`;
    fillTempat();
    $('#tempat').onchange = e => { S.tempat = e.target.value; store.set('pp_tempat', S.tempat); toast('Lokasi pintu: ' + (S.lok.find(l => l.id === S.tempat) || {}).nama); };
    const q = document.querySelector('[data-act="daftar-quick"]'); if (q) q.onclick = e => { e.preventDefault(); regForm(); };
  }
  function fillTempat() {
    const act = S.lok.filter(l => l.aktif); const sel = $('#tempat'); if (!sel) return;
    sel.innerHTML = act.length ? act.map(l => `<option value="${esc(l.id)}">${esc(l.nama)}</option>`).join('') : '<option value="">Belum ada lokasi</option>';
    sel.value = S.tempat;
  }
  async function route() {
    if (!S.prof) return;
    let r = location.hash.slice(1); if (!allowed(r)) r = isAdmin() ? 'dashboard' : 'scan';
    if (r !== 'scan') stopScanner();
    const n = NAV.find(x => x[0] === r);
    $('#pt').textContent = n[2]; $('#ps').textContent = n[3];
    document.querySelectorAll('[data-r]').forEach(a => a.classList.toggle('on', a.dataset.r === r));
    const v = $('#view'); v.innerHTML = '<div class="loading">Memuat…</div>';
    try { await VIEWS[r](v); } catch (e) { v.innerHTML = `<div class="note red">${esc(errMsg(e))}</div>`; }
    v.classList.remove('view-in'); void v.offsetWidth; v.classList.add('view-in'); animate(v); scrollTo({ top: 0, behavior: 'smooth' });
  }
  /* ---------- motion helpers ---------- */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function stagger(root) {
    [...root.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 12)));
    ['.kpi', '.col', '.hb', '.feed li', 'tbody tr', '.tl li', '.loc'].forEach(sel => root.querySelectorAll(sel).forEach((el, i) => el.style.setProperty('--i', Math.min(i, 20))));
    root.querySelectorAll('.col .b').forEach((el, i) => el.style.setProperty('--i', i));
  }
  function countUp(root) {
    if (reduce) return;
    root.querySelectorAll('.kpi b, .loc .s b').forEach(el => {
      const end = parseInt(el.textContent, 10); if (!(end > 0)) return; const t0 = performance.now(), d = 900;
      const step = t => { const p = Math.min(1, (t - t0) / d); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
      el.textContent = '0'; requestAnimationFrame(step);
    });
  }
  function animate(root) { stagger(root); countUp(root); }
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.id !== 'view') stagger(n.parentElement || n); }).observe(document.getElementById('root'), { childList: true, subtree: true });
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn'); if (!b || reduce) return; const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height);
    const sp = document.createElement('span'); sp.className = 'rp'; sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(sp); setTimeout(() => sp.remove(), 650);
  });
  addEventListener('hashchange', route);

  /* ---------- dashboard ---------- */
  const VIEWS = {};
  VIEWS.dashboard = async v => {
    const d = await rpc('dashboard_stats', { p_tz: C.tz });
    const k = [['users', 'Member aktif', d.members, 'Anggota terdaftar'], ['scan', 'Masuk hari ini', d.today, `Kemarin ${d.yesterday}`], ['user', 'Orang berbeda', d.unique_today, 'Hari ini'], ['new', 'Member baru', d.new_week, '7 hari terakhir']];
    const mx = Math.max(1, ...d.days.map(x => x.n)), pm = Math.max(1, ...d.per_lokasi.map(x => x.n));
    v.innerHTML = `<div class="phead"><div><h2 style="font-size:clamp(22px,3vw,28px)">Halo, ${esc((S.prof.nama || '').split(' ')[0] || 'Admin')}</h2><div class="mut" style="font-size:14px">${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
      <div class="row"><button class="btn sec" data-act="new">${svg('plus')}Member baru</button><a class="btn" href="#scan">${svg('scan')}Scan masuk</a></div></div>
      ${S.lok.length ? '' : `<div class="note blue">Mulai dengan menambahkan lokasi pintu di menu <a href="#lokasi">Lokasi</a>, lalu daftarkan atau impor member.</div>`}
      <div class="kpis">${k.map(([i, l, n, s]) => `<div class="card kpi"><div class="l"><i>${svg(i)}</i>${l}</div><b>${n}</b><small>${esc(s)}</small></div>`).join('')}</div>
      <div class="grid2"><div class="card pane"><h2>Kunjungan 7 hari terakhir</h2><div class="chart">${d.days.map((x, i) => `<div class="col${i === 6 ? ' today' : ''}"><span class="v">${x.n}</span><div class="tr"><div class="b" style="height:${x.n / mx * 100}%"></div></div><span>${i === 6 ? 'Hari ini' : new Date(x.d + 'T00:00').toLocaleDateString('id-ID', { weekday: 'short' })}</span></div>`).join('')}</div></div>
      <div class="card pane"><div class="phead"><h2>Per lokasi hari ini</h2><a href="#lokasi">Kelola</a></div>${d.per_lokasi.length ? d.per_lokasi.map(p => `<div class="hb"><div><span>${esc(p.nama)}</span><span>${p.n}</span></div><div class="t"><span style="width:${p.n / pm * 100}%"></span></div></div>`).join('') : '<p class="mut">Belum ada lokasi.</p>'}</div></div>
      <div class="card pane"><div class="phead"><h2>Aktivitas terbaru</h2><a href="#riwayat">Lihat semua</a></div><ul class="feed">${d.recent.length ? d.recent.map(c => `<li>${av(c, 38)}<div class="m"><b>${esc(c.nama)}</b><span>${c.status === 'ok' ? 'Masuk' : 'Ditolak (nonaktif)'} di ${esc(c.lokasi || '-')}</span></div><time>${esc(fmt(c.waktu))}</time></li>`).join('') : '<li class="mut">Belum ada aktivitas.</li>'}</ul></div>`;
    v.querySelector('[data-act="new"]').onclick = () => regForm();
  };

  /* ---------- scan ---------- */
  VIEWS.scan = async v => {
    v.innerHTML = `<div class="scanwrap"><div class="scanner"><div><h2>Scan kartu anggota</h2><p>Arahkan kamera ke QR di kartu anggota. Data dibaca dan dicatat otomatis di lokasi pintu ini.</p></div>
      <div class="vf off" id="vf"><span class="cn c1"></span><span class="cn c2"></span><span class="cn c3"></span><span class="cn c4"></span><span class="ln"></span><div id="reader"></div>
        <button class="start" id="startcam"><i>${svg('camera')}</i>Nyalakan kamera</button></div>
      <div class="sctl"><button class="btn sec sm" id="stopcam" hidden>${svg('x')}Matikan kamera</button><button class="btn sec sm" id="torch" hidden>${svg('flash')}Senter</button>
        ${isAdmin() || S.brand.petugas_boleh_daftar ? `<button class="btn sec sm" id="regq">${svg('plus')}Daftar member</button>` : ''}</div>
      <form id="manual" class="man"><input id="mid" placeholder="Atau ketik ID, mis. M-7KQ2PX" autocomplete="off" aria-label="ID anggota"><button class="btn">Cek</button></form></div>
      <div id="result" class="card res empty-r"><div><i>${svg('qr')}</i><strong style="color:var(--ink)">Siap memindai</strong><br>Hasil scan, foto, dan riwayat anggota tampil di sini.</div></div></div>`;
    $('#startcam').onclick = startScanner; $('#stopcam').onclick = stopScanner;
    $('#torch').onclick = toggleTorch;
    const rq = $('#regq'); if (rq) rq.onclick = () => regForm();
    $('#manual').onsubmit = e => { e.preventDefault(); const c = $('#mid').value; $('#mid').value = ''; doScan(c, true); };
  };
  let torchOn = false;
  async function startScanner() {
    const btn = $('#startcam'); btn.innerHTML = 'Menyiapkan kamera…';
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js');
      S.scanner = new window.Html5Qrcode('reader', { verbose: false });
      await S.scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: (w, h) => { const s = Math.floor(Math.min(w, h) * .7); return { width: s, height: s }; }, aspectRatio: 1 }, c => doScan(c), () => {});
      btn.hidden = true; $('#vf').classList.remove('off'); $('#stopcam').hidden = false;
      try { const caps = S.scanner.getRunningTrackCapabilities(); if (caps && caps.torch) $('#torch').hidden = false; } catch (e) {}
    } catch (e) {
      btn.innerHTML = `<i>${svg('camera')}</i>Coba lagi`;
      showRes(`<div class="verdict v-bad">${svg('alert')}<div>Kamera tidak bisa dibuka<small>Izinkan akses kamera di browser, lalu coba lagi. Bisa juga ketik ID anggota.</small></div></div>`);
    }
  }
  function stopScanner() {
    const s = S.scanner; S.scanner = null; torchOn = false;
    if (s) { s.stop().then(() => s.clear()).catch(() => {}); }
    const b = $('#startcam'); if (b) { b.hidden = false; b.innerHTML = `<i>${svg('camera')}</i>Nyalakan kamera`; }
    const vf = $('#vf'); if (vf) vf.classList.add('off'); const sc = $('#stopcam'); if (sc) sc.hidden = true; const t = $('#torch'); if (t) t.hidden = true;
  }
  async function toggleTorch() { try { torchOn = !torchOn; await S.scanner.applyVideoConstraints({ advanced: [{ torch: torchOn }] }); } catch (e) { toast('Senter tidak didukung'); } }
  let actx;
  function beep(ok) {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = ok ? 880 : 220; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(.15, actx.currentTime); o.start(); o.stop(actx.currentTime + (ok ? .12 : .35)); } catch (e) {}
    try { navigator.vibrate && navigator.vibrate(ok ? 60 : [80, 60, 80]); } catch (e) {}
  }
  const showRes = (h, empty) => { const r = $('#result'); if (!r) return; r.className = 'card res' + (empty ? ' empty-r' : ''); r.innerHTML = h; };
  let busy = false;
  async function doScan(code, manual) {
    code = String(code || '').trim().toUpperCase();
    const m = code.match(/M-[A-Z0-9]{6}/); if (m) code = m[0];
    if (!code || busy) return;
    if (!manual && code === S.lastCode && Date.now() - S.lastAt < 5000) return;
    S.lastCode = code; S.lastAt = Date.now();
    if (!S.tempat) { toast('Pilih lokasi pintu dulu'); return; }
    busy = true; showRes(`<div>${svg('repeat')}<br>Mengecek ${esc(code)}…</div>`, true);
    try {
      const r = await rpc('scan_member', { p_code: code, p_lokasi: S.tempat });
      if (r.result === 'not_found') { beep(false); return showRes(`<div class="verdict v-bad">${svg('x')}<div>Tidak terdaftar<small>Kode “${esc(r.code)}” tidak ada di data anggota</small></div></div><div class="rbody"><div class="note red">Jangan izinkan masuk sebelum dicek ke admin.</div></div>`); }
      if (r.result === 'forbidden') return showRes(`<div class="verdict v-bad">${svg('x')}<div>Akses ditolak</div></div>`);
      const mm = r.member, prev = r.prev, quick = prev && Date.now() - new Date(prev.waktu).getTime() < 6e5;
      const inactive = r.result === 'inactive';
      beep(!inactive);
      const cls = inactive ? 'v-bad' : r.total > 1 ? 'v-again' : 'v-ok';
      const title = inactive ? 'Member nonaktif' : r.total > 1 ? `Tercatat · kunjungan ke-${r.total}` : 'Tercatat · kunjungan pertama';
      showRes(`<div class="verdict ${cls}">${svg(inactive ? 'x' : r.total > 1 ? 'repeat' : 'check')}<div>${title}<small>${esc(r.lokasi || '-')} · ${esc(fmt(r.waktu))}</small></div></div>
        <div class="rbody"><div class="whob">${av(mm, 96)}<div><h3>${esc(mm.nama)}</h3><div class="id">${esc(mm.id)}</div></div></div>
        ${inactive ? '<div class="note red">Keanggotaan nonaktif. Jangan izinkan masuk sebelum dicek ke admin.</div>' : ''}
        <div class="facts"><div>Total kunjungan<b>${r.total}x</b></div><div>Sebelumnya<b>${prev ? esc(fmt(prev.waktu)) : '—'}</b></div><div>Lokasi sebelumnya<b>${prev ? esc(prev.lokasi || '-') : '—'}</b></div></div>
        ${quick && !inactive ? '<div class="note red">Kartu ini dipakai kurang dari 10 menit lalu. Pastikan orangnya sama.</div>' : ''}
        <div class="note">Cocokkan wajah orang di depan Anda dengan foto ini.</div>
        ${r.recent && r.recent.length ? `<ul class="tl">${r.recent.map(h => `<li><span>${esc(h.lokasi || '-')}</span><time>${esc(fmt(h.waktu))}</time></li>`).join('')}</ul>` : ''}</div>`);
    } catch (e) { beep(false); showRes(`<div class="verdict v-bad">${svg('alert')}<div>Gagal mencatat<small>${esc(errMsg(e))}</small></div></div>`); }
    finally { busy = false; }
  }

  /* ---------- register ---------- */
  function lokOpts(sel, any) { return (any ? `<option value="">${esc(any)}</option>` : '') + S.lok.filter(l => l.aktif || l.id === sel).map(l => `<option value="${esc(l.id)}"${l.id === sel ? ' selected' : ''}>${esc(l.nama)}</option>`).join(''); }
  function regForm() {
    let foto = null;
    open(`${mhead('Daftarkan member baru')}<form id="reg" class="fm" novalidate>
      <div class="ph"><span id="prev">${av({ nama: '?' }, 64)}</span><div style="display:grid;gap:6px"><b style="font-size:14px">Foto wajah</b><label class="btn sec sm">${svg('camera')}Ambil / pilih foto<input id="rf" type="file" accept="image/*" capture="user" hidden></label></div></div>
      <label>Nama lengkap<input id="rn" autocomplete="off"></label>
      <div class="two"><label>No. HP / WhatsApp<input id="rh" inputmode="tel" autocomplete="off" placeholder="08xxxxxxxxxx"></label><label>No. KTP / Anggota<input id="ri" inputmode="numeric" autocomplete="off"></label></div>
      <label>Lokasi daftar<select id="rl">${lokOpts(S.tempat, 'Tanpa lokasi')}</select></label>
      <label class="chk"><input type="checkbox" id="rc"> Member setuju datanya disimpan untuk keperluan keanggotaan</label>
      <div id="rerr"></div><button class="btn">Simpan & buat kartu</button>
      <small class="mut" style="text-align:center">Nomor HP dan No. KTP/Anggota dicek otomatis supaya tidak ada data ganda.</small></form>`);
    $('#rf').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { foto = await shrink(f); $('#prev').innerHTML = `<img class="av" src="${URL.createObjectURL(foto)}" alt="Foto" style="width:64px;height:64px">`; } catch (x) { toast('Foto tidak bisa dibuka'); } };
    $('#reg').onsubmit = async e => {
      e.preventDefault(); const b = $('#reg > button'), err = $('#rerr'); err.innerHTML = '';
      if (!$('#rc').checked) { err.innerHTML = '<div class="note red">Centang persetujuan penyimpanan data dulu.</div>'; return; }
      b.disabled = true; b.textContent = 'Menyimpan…';
      try {
        const url = foto ? await upload(foto, 'members', 'jpg') : null;
        const r = await rpc('register_member', { p_nama: $('#rn').value, p_hp: $('#rh').value, p_idn: $('#ri').value, p_lokasi: $('#rl').value || null, p_foto: url, p_consent: true });
        if (!r.ok) {
          err.innerHTML = r.duplicate ? `<div class="note red">${r.by === 'hp' ? 'Nomor HP' : 'No. KTP/Anggota'} ini sudah terdaftar atas nama <b>${esc(r.member_nama)}</b> (${esc(r.member_id)}). Satu orang hanya boleh punya satu kartu.</div>` : `<div class="note red">${esc(r.error)}</div>`;
          b.disabled = false; b.textContent = 'Simpan & buat kartu'; return;
        }
        S.members = null;
        showCardDone(r.member);
      } catch (x) { err.innerHTML = `<div class="note red">${esc(errMsg(x))}</div>`; b.disabled = false; b.textContent = 'Simpan & buat kartu'; }
    };
  }
  function waText(m) {
    const t = S.brand.wa_template || '{link}';
    return t.replace(/\{nama\}/g, m.nama).replace(/\{id\}/g, m.id).replace(/\{link\}/g, cardLink(m.card_token)).replace(/\{asosiasi\}/g, S.brand.nama || 'PintuPass');
  }
  const waHref = m => `https://wa.me/${m.hp ? waNum(m.hp) : ''}?text=${encodeURIComponent(waText(m))}`;
  function markSent(id) { const s = store.get('pp_sent', {}); s[id] = Date.now(); store.set('pp_sent', s); }
  function cardActions(m) {
    return `<div class="row"><a class="btn wa" href="${esc(waHref(m))}" target="_blank" rel="noopener" data-sent="${esc(m.id)}">${svg('wa')}Kirim ke WhatsApp</a>
      <button class="btn sec" data-act="copy">${svg('link')}Salin link</button><button class="btn sec" data-act="png">${svg('download')}Unduh kartu</button></div>`;
  }
  function bindCardActions(m) {
    box.querySelector('[data-sent]').onclick = () => markSent(m.id);
    box.querySelector('[data-act="copy"]').onclick = async () => { try { await navigator.clipboard.writeText(cardLink(m.card_token)); toast('Link kartu disalin'); } catch (e) { toast(cardLink(m.card_token)); } };
    box.querySelector('[data-act="png"]').onclick = async () => { try { await cardPng(box.querySelector('.idc'), 'kartu-' + m.id); } catch (e) { toast('Gagal membuat gambar'); } };
  }
  function showCardDone(m) {
    open(`${mhead('Member terdaftar')}<div class="note green">Kartu anggota siap. Kirim link kartunya ke WhatsApp member.</div>
      <div style="display:grid;justify-items:center">${cardHtml(m, S.brand)}</div>${cardActions(m)}
      <div class="row" style="justify-content:space-between"><button class="btn sec" id="again">${svg('plus')}Daftarkan lagi</button><button class="btn" data-close>Selesai</button></div>`);
    drawQr(box); bindCardActions(m); $('#again').onclick = regForm;
  }

  /* ---------- members ---------- */
  let mTab = 'semua';
  async function getMembers(force) { if (!S.members || force) S.members = await rpc('member_list'); return S.members; }
  VIEWS.member = async v => {
    await getMembers(true);
    v.innerHTML = `<div class="phead"><div class="seg" id="mtab"><button data-t="semua">Semua member</button><button data-t="kirim">Kirim kartu</button><button data-t="impor">Impor Excel</button></div>
      <div class="row"><button class="btn sec" id="cetak">${svg('printer')}Cetak kartu</button><button class="btn" id="addm">${svg('plus')}Member baru</button></div></div><div id="mbody" class="stackg"></div>`;
    $('#addm').onclick = () => regForm(); $('#cetak').onclick = printForm;
    $('#mtab').onclick = e => { const b = e.target.closest('button'); if (!b) return; mTab = b.dataset.t; renderMTab(); };
    renderMTab();
  };
  function renderMTab() {
    document.querySelectorAll('#mtab button').forEach(b => b.classList.toggle('on', b.dataset.t === mTab));
    ({ semua: tabAll, kirim: tabSend, impor: tabImport })[mTab]($('#mbody'));
  }
  function tabAll(el) {
    el.innerHTML = `<div class="row"><label class="search">${svg('search')}<input id="mq" placeholder="Cari nama, ID, atau nomor HP" aria-label="Cari member"></label>
      <select id="mst" style="max-width:170px" aria-label="Filter status"><option value="">Semua status</option><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option><option value="nofoto">Belum ada foto</option></select>
      <select id="mlk" style="max-width:200px" aria-label="Filter lokasi">${lokOpts('', 'Semua lokasi')}</select><span class="chip m" id="mcount"></span></div><div class="card tbl" id="mlist"></div>`;
    const draw = () => {
      const q = $('#mq').value.trim().toLowerCase(), st = $('#mst').value, lk = $('#mlk').value, t0 = dayStart();
      const list = S.members.filter(m => (!q || [m.nama, m.id, m.hp].some(x => String(x || '').toLowerCase().includes(q))) && (!st || (st === 'nofoto' ? !m.foto_url : m.status === st)) && (!lk || m.lokasi_id === lk));
      $('#mcount').textContent = `${list.length} dari ${S.members.length} member`;
      $('#mlist').innerHTML = list.length ? `<table class="stack"><thead><tr><th>Member</th><th>No. HP</th><th>KTP/Anggota</th><th>Lokasi</th><th class="n">Kunjungan</th><th>Status</th><th></th></tr></thead><tbody>${list.slice(0, 500).map(m => {
        const stc = m.status === 'nonaktif' ? '<span class="chip bad">Nonaktif</span>' : m.terakhir && new Date(m.terakhir) >= t0 ? '<span class="chip ok">Masuk hari ini</span>' : m.terakhir ? `<span class="chip m">Terakhir ${esc(new Date(m.terakhir).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }))}</span>` : '<span class="chip pri">Belum pernah</span>';
        return `<tr><td class="first"><div class="nm">${av(m, 40)}<div><b>${esc(m.nama)}</b><span>${esc(m.id)}</span></div></div></td><td class="nw">${esc(m.hp)}</td><td class="nw">•••• ${esc(String(m.idn).slice(-4))}</td><td>${esc(m.lokasi || '-')}</td><td class="n">${m.kunjungan}x</td><td>${stc}</td><td style="text-align:right"><button class="lnk" data-open="${esc(m.id)}">Detail</button></td></tr>`;
      }).join('')}</tbody></table>${list.length > 500 ? '<p class="mut" style="padding:12px 16px">Menampilkan 500 pertama, gunakan pencarian.</p>' : ''}` : `<div class="empty"><b>${S.members.length ? 'Tidak ada yang cocok' : 'Belum ada member'}</b>${S.members.length ? 'Ubah kata kunci atau filter.' : 'Ketuk “Member baru” atau impor dari Excel.'}</div>`;
      labelCells();
    };
    ['mq', 'mst', 'mlk'].forEach(id => $('#' + id).addEventListener('input', draw)); draw();
    $('#mlist').onclick = e => { const b = e.target.closest('[data-open]'); if (b) detail(b.dataset.open); };
  }
  function labelCells() { document.querySelectorAll('.stack').forEach(t => { const hs = [...t.querySelectorAll('thead th')].map(h => h.textContent); t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => td.dataset.l = hs[i] || '')); }); }

  async function detail(id) {
    const m = S.members.find(x => x.id === id); if (!m) return;
    open(`${mhead('Detail member')}<div class="loading">Memuat…</div>`, true);
    let h = []; try { h = await rpc('member_history', { p_id: id }); } catch (e) {}
    open(`${mhead('Detail member')}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px;align-items:start">
      <div style="display:grid;gap:14px;justify-items:center">${cardHtml(m, S.brand)}${cardActions(m)}</div>
      <div style="display:grid;gap:14px"><div class="facts" style="grid-template-columns:1fr 1fr"><div>No. HP<b>${esc(m.hp)}</b></div><div>KTP / Anggota<b>${esc(m.idn)}</b></div><div>Lokasi daftar<b>${esc(m.lokasi || '-')}</b></div><div>Terdaftar<b>${esc(fmtD(m.created_at))}</b></div><div>Status<b>${m.status === 'aktif' ? 'Aktif' : 'Nonaktif'}</b></div><div>Kunjungan<b>${m.kunjungan}x</b></div></div>
      <h3 style="font-size:16px">Riwayat kunjungan</h3>${h.length ? `<ul class="tl">${h.slice(0, 15).map(c => `<li><span>${esc(c.lokasi || '-')}${c.status === 'nonaktif' ? ' · <b style="color:var(--bad)">ditolak</b>' : ''}</span><time>${esc(fmt(c.waktu))}</time></li>`).join('')}</ul>` : '<p class="mut">Belum pernah masuk.</p>'}
      <div class="row"><label class="btn sec sm">${svg('camera')}Ganti foto<input type="file" accept="image/*" capture="user" hidden id="dfoto"></label><button class="btn sec sm" data-d="edit">${svg('edit')}Ubah data</button>
        <button class="btn sec sm" data-d="status">${m.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan lagi'}</button><button class="btn sec sm" data-d="regen">${svg('repeat')}Buat ulang link</button>
        <button class="btn sec sm" data-d="del" style="color:var(--bad)">${svg('trash')}Hapus</button></div></div></div>`, true);
    drawQr(box); bindCardActions(m);
    $('#dfoto').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { toast('Mengunggah foto…'); const url = await upload(await shrink(f), 'members', 'jpg'); const { error } = await sb.from('members').update({ foto_url: url }).eq('id', id); if (error) throw error; m.foto_url = url; toast('Foto diperbarui'); detail(id); } catch (x) { toast(errMsg(x)); } };
    box.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
      const a = b.dataset.d;
      if (a === 'edit') return editMember(m);
      if (a === 'status') { const ns = m.status === 'aktif' ? 'nonaktif' : 'aktif'; const { error } = await sb.from('members').update({ status: ns }).eq('id', id); if (error) return toast(errMsg(error)); m.status = ns; toast(ns === 'aktif' ? 'Member diaktifkan' : 'Member dinonaktifkan'); return detail(id); }
      if (a === 'regen') { if (!await confirmBox('Buat ulang link kartu?', 'Link kartu lama tidak bisa dipakai lagi. Kirim link baru ke member setelah ini.', 'Buat ulang')) return detail(id); try { m.card_token = await rpc('regen_card', { p_id: id }); toast('Link kartu baru dibuat'); } catch (x) { toast(errMsg(x)); } return detail(id); }
      if (a === 'del') { if (!await confirmBox('Hapus member?', `${m.nama} (${m.id}) beserta seluruh riwayat kunjungannya akan dihapus permanen.`, 'Hapus permanen', true)) return detail(id); const { error } = await sb.from('members').delete().eq('id', id); if (error) return toast(errMsg(error)); S.members = S.members.filter(x => x.id !== id); toast('Member dihapus'); route(); }
    });
  }
  function editMember(m) {
    open(`${mhead('Ubah data member')}<form id="ef" class="fm" novalidate><label>Nama lengkap<input id="en" value="${esc(m.nama)}"></label>
      <div class="two"><label>No. HP<input id="eh" inputmode="tel" value="${esc(m.hp)}"></label><label>No. KTP / Anggota<input id="ei" value="${esc(m.idn)}"></label></div>
      <label>Lokasi daftar<select id="el">${lokOpts(m.lokasi_id, 'Tanpa lokasi')}</select></label><div id="eerr"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn sec" id="eback">Batal</button><button class="btn">Simpan</button></div></form>`);
    $('#eback').onclick = () => detail(m.id);
    $('#ef').onsubmit = async e => {
      e.preventDefault();
      let hp = $('#eh').value.replace(/\D/g, ''); if (hp.startsWith('62')) hp = '0' + hp.slice(2);
      const patch = { nama: $('#en').value.trim().replace(/\s+/g, ' '), hp, idn: $('#ei').value.replace(/\s/g, '').toUpperCase(), lokasi_id: $('#el').value || null };
      if (patch.nama.length < 3 || hp.length < 10 || patch.idn.length < 5) { $('#eerr').innerHTML = '<div class="note red">Lengkapi nama, nomor HP, dan No. KTP/Anggota dengan benar.</div>'; return; }
      const { error } = await sb.from('members').update(patch).eq('id', m.id);
      if (error) { $('#eerr').innerHTML = `<div class="note red">${error.code === '23505' ? 'Nomor HP atau No. KTP/Anggota itu sudah dipakai member lain.' : esc(error.message)}</div>`; return; }
      Object.assign(m, patch, { lokasi: (S.lok.find(l => l.id === patch.lokasi_id) || {}).nama || null }); toast('Data diperbarui'); detail(m.id);
    };
  }

  function tabSend(el) {
    const sent = store.get('pp_sent', {});
    el.innerHTML = `<div class="note blue">Ketuk “Kirim” untuk membuka WhatsApp dengan pesan + link kartu member. Tanda “Terkirim” tersimpan di perangkat ini.</div>
      <div class="row"><label class="search">${svg('search')}<input id="sq" placeholder="Cari member" aria-label="Cari member"></label><select id="sf" style="max-width:200px" aria-label="Filter"><option value="belum">Belum dikirim</option><option value="">Semua</option><option value="sudah">Sudah dikirim</option></select><span class="chip m" id="scount"></span></div><div class="card tbl" id="slist"></div>`;
    const draw = () => {
      const q = $('#sq').value.trim().toLowerCase(), f = $('#sf').value;
      const list = S.members.filter(m => m.status === 'aktif' && (!q || [m.nama, m.id, m.hp].some(x => String(x).toLowerCase().includes(q))) && (!f || (f === 'sudah') === !!sent[m.id]));
      $('#scount').textContent = `${Object.keys(sent).filter(k => S.members.some(m => m.id === k)).length} dari ${S.members.filter(m => m.status === 'aktif').length} sudah dikirim`;
      $('#slist').innerHTML = list.length ? `<table class="stack"><thead><tr><th>Member</th><th>No. HP</th><th>Status</th><th></th></tr></thead><tbody>${list.slice(0, 300).map(m => `<tr><td class="first"><div class="nm">${av(m, 36)}<div><b>${esc(m.nama)}</b><span>${esc(m.id)}</span></div></div></td><td class="nw">${esc(m.hp)}</td><td>${sent[m.id] ? `<span class="chip ok">Terkirim ${esc(new Date(sent[m.id]).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }))}</span>` : '<span class="chip m">Belum</span>'}</td><td style="text-align:right"><a class="btn wa sm" href="${esc(waHref(m))}" target="_blank" rel="noopener" data-s="${esc(m.id)}">${svg('wa')}Kirim</a></td></tr>`).join('')}</tbody></table>` : '<div class="empty"><b>Tidak ada member di daftar ini</b></div>';
      labelCells();
    };
    $('#sq').oninput = draw; $('#sf').onchange = draw; draw();
    $('#slist').onclick = e => { const a = e.target.closest('[data-s]'); if (!a) return; markSent(a.dataset.s); sent[a.dataset.s] = Date.now(); setTimeout(draw, 400); };
  }

  function tabImport(el) {
    el.innerHTML = `<div class="card pane"><h2>Impor member dari Excel / CSV</h2>
      <p class="mut">Kolom yang dibaca: <b>nama</b>, <b>no_hp</b>, <b>no_ktp_anggota</b>, <b>lokasi</b>. Lokasi yang belum ada akan dibuat otomatis. Foto bisa ditambahkan belakangan dari detail member.</p>
      <div class="row"><button class="btn sec" id="tpl">${svg('download')}Unduh template</button><label class="btn">${svg('upload')}Pilih file<input type="file" id="imf" accept=".xlsx,.xls,.csv" hidden></label></div></div><div id="imres" class="stackg"></div>`;
    $('#tpl').onclick = () => dl('template-impor-member.csv', 'nama,no_hp,no_ktp_anggota,lokasi\nBudi Santoso,081234567890,3579010101900001,Cabang Kota Batu\n');
    $('#imf').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return; const res = $('#imres'); res.innerHTML = '<div class="loading">Membaca file…</div>';
      try {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array', raw: false });
        const raw = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
        const key = k => String(k).toLowerCase().trim().replace(/[^a-z]/g, '');
        const pick = (r, names) => { for (const k in r) if (names.includes(key(k))) return String(r[k]).trim(); return ''; };
        const rows = raw.map(r => ({ nama: pick(r, ['nama', 'namalengkap', 'name']), no_hp: pick(r, ['nohp', 'hp', 'nomorhp', 'nowa', 'whatsapp', 'telepon']), no_ktp_anggota: pick(r, ['noktpanggota', 'noktp', 'ktp', 'nik', 'noanggota', 'nomoranggota']), lokasi: pick(r, ['lokasi', 'cabang', 'tempat']) })).filter(r => r.nama || r.no_hp);
        const seenH = new Set(), seenI = new Set();
        rows.forEach(r => { const h = r.no_hp.replace(/\D/g, '').replace(/^62/, '0'), i = r.no_ktp_anggota.replace(/\s/g, '').toUpperCase(); r.ok = r.nama.length >= 3 && h.length >= 10 && i.length >= 5; r.dup = seenH.has(h) || seenI.has(i); seenH.add(h); seenI.add(i); });
        const good = rows.filter(r => r.ok && !r.dup);
        res.innerHTML = `<div class="card pane"><div class="phead"><h2>Pratinjau: ${rows.length} baris</h2><div class="row"><span class="chip ok">${good.length} siap</span><span class="chip warn">${rows.filter(r => r.dup).length} ganda di file</span><span class="chip bad">${rows.filter(r => !r.ok).length} tidak lengkap</span></div></div>
          <div class="tbl" style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:12px"><table><thead><tr><th>Nama</th><th>No. HP</th><th>KTP/Anggota</th><th>Lokasi</th><th>Cek</th></tr></thead><tbody>${rows.slice(0, 300).map(r => `<tr><td>${esc(r.nama)}</td><td class="nw">${esc(r.no_hp)}</td><td class="nw">${esc(r.no_ktp_anggota)}</td><td>${esc(r.lokasi)}</td><td>${!r.ok ? '<span class="chip bad">Tidak lengkap</span>' : r.dup ? '<span class="chip warn">Ganda</span>' : '<span class="chip ok">OK</span>'}</td></tr>`).join('')}</tbody></table></div>
          <button class="btn" id="doimp" ${good.length ? '' : 'disabled'}>${svg('upload')}Impor ${good.length} member</button></div>`;
        $('#doimp').onclick = async () => {
          const b = $('#doimp'); b.disabled = true; let imported = 0; const out = [];
          for (let i = 0; i < good.length; i += 200) {
            b.textContent = `Mengimpor ${Math.min(i + 200, good.length)} / ${good.length}…`;
            const r = await rpc('import_members', { p_rows: good.slice(i, i + 200).map(({ nama, no_hp, no_ktp_anggota, lokasi }) => ({ nama, no_hp, no_ktp_anggota, lokasi })) });
            imported += r.imported; out.push(...r.rows.map(x => ({ ...x, baris: x.baris + i })));
          }
          await loadLok(); fillTempat(); await getMembers(true);
          res.innerHTML = `<div class="card pane"><div class="note green">${imported} member berhasil diimpor.</div>${out.length ? `<h2>${out.length} baris dilewati</h2><div class="tbl" style="border:1px solid var(--line);border-radius:12px"><table><thead><tr><th>Baris</th><th>Nama</th><th>Keterangan</th></tr></thead><tbody>${out.map(o => `<tr><td>${o.baris}</td><td>${esc(o.nama)}</td><td>${esc(o.ket)}</td></tr>`).join('')}</tbody></table></div>` : ''}
            <div class="row"><button class="btn" id="tosend">${svg('wa')}Lanjut kirim kartu</button></div></div>`;
          $('#tosend').onclick = () => { mTab = 'kirim'; renderMTab(); };
        };
      } catch (x) { res.innerHTML = `<div class="note red">File tidak bisa dibaca: ${esc(errMsg(x))}</div>`; }
    };
  }
  function dl(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  const csv = rows => rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');

  function printForm() {
    open(`${mhead('Cetak kartu')}<p class="mut">Kartu ukuran KTP (85,6 × 54 mm), 10 kartu per halaman A4. Pilih member yang mau dicetak.</p>
      <label class="fm">Lokasi<select id="pl">${lokOpts('', 'Semua lokasi')}</select></label>
      <label class="chk"><input type="checkbox" id="pfoto"> Hanya member yang sudah ada fotonya</label>
      <button class="btn" id="pgo">${svg('printer')}Siapkan & cetak</button>`);
    $('#pgo').onclick = () => {
      const lk = $('#pl').value, of = $('#pfoto').checked, b = S.brand;
      const list = S.members.filter(m => m.status === 'aktif' && (!lk || m.lokasi_id === lk) && (!of || m.foto_url));
      if (!list.length) return toast('Tidak ada member untuk dicetak');
      $('#print').innerHTML = list.map(m => `<div class="pc"><div class="l"><div class="t">${esc(b.nama || 'PintuPass')}<span>${esc(b.tagline || 'Kartu Anggota')}</span></div><div class="pf">${av(m, 50)}<div class="n">${esc(m.nama)}</div></div><div class="i">${esc(m.id)}</div></div><div class="q" data-qr="${esc(m.id)}"></div></div>`).join('');
      drawQr($('#print'), 256); close(); setTimeout(() => window.print(), 600);
    };
  }

  /* ---------- history ---------- */
  let hRange = 'today';
  VIEWS.riwayat = async v => {
    v.innerHTML = `<div class="row"><div class="seg" id="hr"><button data-v="today">Hari ini</button><button data-v="7">7 hari</button><button data-v="30">30 hari</button><button data-v="range">Rentang</button></div>
      <span id="hrg" class="row" hidden><input type="date" id="hf" style="max-width:170px" aria-label="Dari"><input type="date" id="ht" style="max-width:170px" aria-label="Sampai"></span></div>
      <div class="row"><label class="search">${svg('search')}<input id="hq" placeholder="Cari nama atau ID" aria-label="Cari"></label><select id="hl" style="max-width:200px" aria-label="Lokasi">${lokOpts('', 'Semua lokasi')}</select><span class="chip m" id="hc"></span><button class="btn sec" id="hx">${svg('download')}Ekspor CSV</button></div>
      <div class="card tbl" id="hlist"><div class="loading">Memuat…</div></div>`;
    const today = new Date().toISOString().slice(0, 10) && new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    $('#hf').value = today; $('#ht').value = today;
    let rows = [];
    const load = async () => {
      document.querySelectorAll('#hr button').forEach(b => b.classList.toggle('on', b.dataset.v === hRange)); $('#hrg').hidden = hRange !== 'range';
      let from = dayStart(0), to = new Date(dayStart(0).getTime() + 864e5);
      if (hRange === '7') from = dayStart(6); if (hRange === '30') from = dayStart(29);
      if (hRange === 'range') { from = new Date($('#hf').value + 'T00:00'); to = new Date(new Date($('#ht').value + 'T00:00').getTime() + 864e5); }
      $('#hlist').innerHTML = '<div class="loading">Memuat…</div>';
      rows = await rpc('history', { p_from: from.toISOString(), p_to: to.toISOString(), p_lokasi: $('#hl').value || null, p_q: $('#hq').value.trim() || null });
      $('#hc').textContent = `${rows.length} scan`;
      $('#hlist').innerHTML = rows.length ? `<table class="stack"><thead><tr><th>Member</th><th>Lokasi</th><th>Petugas</th><th>Waktu</th><th>Status</th></tr></thead><tbody>${rows.map(c => `<tr><td class="first"><div class="nm">${av(c, 34)}<div><b>${esc(c.nama)}</b><span>${esc(c.member_id)}</span></div></div></td><td>${esc(c.lokasi || '-')}</td><td>${esc(c.petugas || '-')}</td><td><time>${esc(fmt(c.waktu))}</time></td><td>${c.status === 'ok' ? '<span class="chip ok">Masuk</span>' : '<span class="chip bad">Nonaktif</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty"><b>Belum ada scan</b>Tidak ada catatan untuk filter ini.</div>';
      labelCells();
    };
    $('#hr').onclick = e => { const b = e.target.closest('button'); if (!b) return; hRange = b.dataset.v; load(); };
    let t; $('#hq').oninput = () => { clearTimeout(t); t = setTimeout(load, 350); };
    ['hl', 'hf', 'ht'].forEach(id => $('#' + id).onchange = load);
    $('#hx').onclick = () => { if (!rows.length) return toast('Tidak ada data'); dl(`riwayat-${new Date().toISOString().slice(0, 10)}.csv`, csv([['Waktu', 'ID', 'Nama', 'Lokasi', 'Petugas', 'Status'], ...rows.map(r => [fmt(r.waktu), r.member_id, r.nama, r.lokasi, r.petugas, r.status === 'ok' ? 'Masuk' : 'Nonaktif'])])); };
    await load();
  };

  /* ---------- locations ---------- */
  VIEWS.lokasi = async v => {
    const L = await rpc('lokasi_stats', { p_tz: C.tz });
    v.innerHTML = `<form id="lf2" class="card row" style="padding:14px"><input id="ln" placeholder="Nama lokasi baru, mis. Cabang Kota Batu" aria-label="Nama lokasi" style="flex:1;min-width:200px;max-width:440px"><button class="btn">${svg('plus')}Tambah lokasi</button></form>
      <div class="locs">${L.length ? L.map(l => `<div class="card loc" style="${l.aktif ? '' : 'opacity:.6'}"><div class="row" style="justify-content:space-between"><div class="ic">${svg('pin')}</div>${l.aktif ? '<span class="chip ok">Aktif</span>' : '<span class="chip m">Nonaktif</span>'}</div><h3>${esc(l.nama)}</h3>
        <div class="s"><span><b>${l.today}</b>hari ini</span><span><b>${l.total}</b>total scan</span><span><b>${l.members}</b>member</span></div>
        <div class="row"><button class="lnk" data-l="ren" data-id="${esc(l.id)}">Ubah nama</button><button class="lnk" data-l="tog" data-id="${esc(l.id)}">${l.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button><button class="lnk" style="color:var(--bad)" data-l="del" data-id="${esc(l.id)}">Hapus</button></div></div>`).join('') : '<div class="card empty"><b>Belum ada lokasi</b>Tambahkan minimal satu supaya petugas bisa scan.</div>'}</div>`;
    const reload = async () => { await loadLok(); const act = S.lok.filter(l => l.aktif); if (!act.some(l => l.id === S.tempat)) { S.tempat = (act[0] || {}).id || ''; store.set('pp_tempat', S.tempat); } fillTempat(); route(); };
    $('#lf2').onsubmit = async e => { e.preventDefault(); const n = $('#ln').value.trim(); if (!n) return; const { error } = await sb.from('lokasi').insert({ nama: n }); if (error) return toast(error.code === '23505' ? 'Lokasi itu sudah ada' : errMsg(error)); toast('Lokasi ditambahkan'); reload(); };
    v.querySelector('.locs').onclick = async e => {
      const b = e.target.closest('[data-l]'); if (!b) return; const l = L.find(x => x.id === b.dataset.id);
      if (b.dataset.l === 'tog') { const { error } = await sb.from('lokasi').update({ aktif: !l.aktif }).eq('id', l.id); if (error) return toast(errMsg(error)); return reload(); }
      if (b.dataset.l === 'del') { if (!await confirmBox('Hapus lokasi?', `Lokasi “${l.nama}” dihapus. Riwayat scan tetap ada tanpa nama lokasi. Lebih aman pilih Nonaktifkan.`, 'Hapus', true)) return; const { error } = await sb.from('lokasi').delete().eq('id', l.id); if (error) return toast(errMsg(error)); return reload(); }
      open(`${mhead('Ubah nama lokasi')}<form id="rf2" class="fm"><label>Nama lokasi<input id="rn2" value="${esc(l.nama)}"></label><button class="btn">Simpan</button></form>`);
      $('#rf2').onsubmit = async ev => { ev.preventDefault(); const { error } = await sb.from('lokasi').update({ nama: $('#rn2').value.trim() }).eq('id', l.id); if (error) return toast(errMsg(error)); close(); reload(); };
    };
  };

  /* ---------- users ---------- */
  async function fn(body) {
    const { data, error } = await sb.functions.invoke('kelola-pengguna', { body });
    if (error) { let m = error.message; try { const j = await error.context.json(); m = j.error || m; } catch (e) {} throw new Error(m); }
    if (data && data.error) throw new Error(data.error); return data;
  }
  VIEWS.pengguna = async v => {
    const { data: P, error } = await sb.from('profiles').select('*').order('created_at'); if (error) throw error;
    const roles = S.prof.role === 'super_admin' ? [['petugas', 'Petugas (hanya scan)'], ['admin', 'Admin (semua data)']] : [['petugas', 'Petugas (hanya scan)']];
    v.innerHTML = `<div class="phead"><p class="mut">Admin bisa melihat semua data. Petugas hanya bisa scan${S.brand.petugas_boleh_daftar ? ' dan mendaftarkan member' : ''}.</p><button class="btn" id="addu">${svg('userplus')}Tambah pengguna</button></div>
      <div class="card tbl"><table class="stack"><thead><tr><th>Pengguna</th><th>Peran</th><th>Lokasi utama</th><th>Status</th><th></th></tr></thead><tbody>${P.map(p => `<tr><td class="first"><div class="nm">${av(p, 36)}<div><b>${esc(p.nama || '-')}${p.id === S.user.id ? ' (Anda)' : ''}</b><span>${esc(p.email || '')}</span></div></div></td>
        <td><span class="chip ${p.role === 'petugas' ? 'm' : p.role === 'pending' ? 'warn' : 'pri'}">${esc(roleName(p.role))}</span></td><td>${esc((S.lok.find(l => l.id === p.lokasi_id) || {}).nama || '-')}</td>
        <td>${p.aktif ? '<span class="chip ok">Aktif</span>' : '<span class="chip bad">Nonaktif</span>'}</td><td style="text-align:right">${p.id !== S.user.id && p.role !== 'super_admin' && !(p.role === 'admin' && S.prof.role !== 'super_admin') ? `<button class="lnk" data-u="${esc(p.id)}">Kelola</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    labelCells();
    const ropts = sel => roles.map(([k, n]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${n}</option>`).join('');
    $('#addu').onclick = () => {
      open(`${mhead('Tambah pengguna')}<form id="uf" class="fm" novalidate><label>Nama<input id="un"></label><label>Email (untuk login)<input id="ue" type="email" autocomplete="off"></label>
        <label>Password awal <small>Minimal 8 karakter, berikan ke pengguna</small><input id="up" type="text" autocomplete="off"></label>
        <div class="two"><label>Peran<select id="ur">${ropts('petugas')}</select></label><label>Lokasi utama<select id="ul">${lokOpts('', 'Bebas')}</select></label></div><div id="uerr"></div><button class="btn">Buat akun</button></form>`);
      $('#uf').onsubmit = async e => { e.preventDefault(); const b = $('#uf > button'); b.disabled = true; try { await fn({ action: 'create', nama: $('#un').value, email: $('#ue').value, password: $('#up').value, role: $('#ur').value, lokasi_id: $('#ul').value || null }); close(); toast('Akun dibuat'); route(); } catch (x) { $('#uerr').innerHTML = `<div class="note red">${esc(x.message)}</div>`; b.disabled = false; } };
    };
    v.querySelector('tbody').onclick = e => {
      const b = e.target.closest('[data-u]'); if (!b) return; const p = P.find(x => x.id === b.dataset.u);
      open(`${mhead('Kelola ' + (p.nama || p.email))}<form id="kf" class="fm"><label>Nama<input id="kn" value="${esc(p.nama)}"></label>
        <div class="two"><label>Peran<select id="kr">${ropts(p.role === 'pending' ? 'petugas' : p.role)}</select></label><label>Lokasi utama<select id="kl">${lokOpts(p.lokasi_id, 'Bebas')}</select></label></div>
        <label class="chk"><input type="checkbox" id="ka" ${p.aktif ? 'checked' : ''}> Akun aktif (bisa login)</label><div id="kerr"></div><button class="btn">Simpan</button></form>
        <form id="pf" class="fm card" style="padding:14px"><label>Reset password <input id="pp" type="text" placeholder="Password baru (min. 8 karakter)" autocomplete="off"></label><button class="btn sec">${svg('key')}Ganti password</button></form>
        <button class="btn sec" id="kdel" style="color:var(--bad)">${svg('trash')}Hapus akun</button>`);
      $('#kf').onsubmit = async e2 => { e2.preventDefault(); try { await fn({ action: 'update', id: p.id, nama: $('#kn').value, role: $('#kr').value, lokasi_id: $('#kl').value || null, aktif: $('#ka').checked }); close(); toast('Tersimpan'); route(); } catch (x) { $('#kerr').innerHTML = `<div class="note red">${esc(x.message)}</div>`; } };
      $('#pf').onsubmit = async e2 => { e2.preventDefault(); try { await fn({ action: 'password', id: p.id, password: $('#pp').value }); toast('Password diganti'); $('#pp').value = ''; } catch (x) { toast(x.message); } };
      $('#kdel').onclick = async () => { if (!await confirmBox('Hapus akun?', `${p.email} tidak bisa login lagi. Riwayat scan tetap tersimpan.`, 'Hapus akun', true)) return; try { await fn({ action: 'delete', id: p.id }); toast('Akun dihapus'); route(); } catch (x) { toast(x.message); } };
    };
  };

  /* ---------- settings ---------- */
  VIEWS.pengaturan = async v => {
    const b = S.brand; let logo = undefined;
    v.innerHTML = `<form id="stf" class="card pane fm" style="max-width:720px" novalidate><h2>Identitas asosiasi</h2>
      <div class="ph"><span id="lgp">${logoHtml(b)}</span><div style="display:grid;gap:6px"><b style="font-size:14px">Logo</b><div class="row"><label class="btn sec sm">${svg('upload')}Pilih logo<input type="file" id="lgf" accept="image/*" hidden></label>${b.logo_url ? '<button type="button" class="btn sec sm" id="lgx">Hapus logo</button>' : ''}</div></div></div>
      <div class="two"><label>Nama asosiasi<input id="sn" value="${esc(b.nama)}"></label><label>Tagline kartu<input id="stg" value="${esc(b.tagline)}"></label></div>
      <label>No. WhatsApp admin <small>Untuk bantuan, ditampilkan di halaman kartu member</small><input id="swa" inputmode="tel" value="${esc(b.wa_admin || '')}"></label>
      <label>Template pesan WhatsApp kirim kartu <small>Kode otomatis: {nama} {id} {link} {asosiasi}</small><textarea id="stpl">${esc(b.wa_template)}</textarea></label>
      <label class="chk"><input type="checkbox" id="spd" ${b.petugas_boleh_daftar ? 'checked' : ''}> Petugas boleh mendaftarkan member baru</label>
      <div class="card" style="padding:14px;background:var(--bg)"><b style="font-size:13px">Contoh pesan</b><p id="sprev" style="white-space:pre-wrap;font-size:14px;margin-top:6px"></p></div>
      <button class="btn">Simpan pengaturan</button></form>`;
    const prev = () => { $('#sprev').textContent = $('#stpl').value.replace(/\{nama\}/g, 'Budi Santoso').replace(/\{id\}/g, 'M-7KQ2PX').replace(/\{link\}/g, cardLink('contoh')).replace(/\{asosiasi\}/g, $('#sn').value); };
    $('#stpl').oninput = prev; $('#sn').oninput = prev; prev();
    $('#lgf').onchange = async e => { const f = e.target.files[0]; if (!f) return; logo = await shrink(f, 256, false); $('#lgp').innerHTML = `<span class="logo"><img src="${URL.createObjectURL(logo)}" alt=""></span>`; };
    const lx = $('#lgx'); if (lx) lx.onclick = () => { logo = null; $('#lgp').innerHTML = logoHtml({}); };
    $('#stf').onsubmit = async e => {
      e.preventDefault(); const btn = $('#stf > button'); btn.disabled = true;
      try {
        const patch = { nama: $('#sn').value.trim() || 'PintuPass', tagline: $('#stg').value.trim(), wa_admin: $('#swa').value.trim() || null, wa_template: $('#stpl').value, petugas_boleh_daftar: $('#spd').checked, updated_at: new Date().toISOString() };
        if (logo) patch.logo_url = await upload(logo, 'brand', 'png'); else if (logo === null) patch.logo_url = null;
        const { error } = await sb.from('settings').update(patch).eq('id', 1); if (error) throw error;
        Object.assign(S.brand, patch); toast('Pengaturan disimpan'); shell(); route();
      } catch (x) { toast(errMsg(x)); btn.disabled = false; }
    };
  };

  /* ---------- account & more ---------- */
  VIEWS.akun = async v => {
    const p = S.prof;
    v.innerHTML = `<div class="card pane" style="max-width:560px"><div class="nm">${av(p, 52)}<div><b style="font-size:18px">${esc(p.nama || '-')}</b><span>${esc(p.email)} · ${esc(roleName(p.role))}</span></div></div></div>
      <form id="cpf" class="card pane fm" style="max-width:560px"><h2>Ganti password</h2><label>Password baru<input id="np" type="password" autocomplete="new-password"></label><label>Ulangi password baru<input id="np2" type="password" autocomplete="new-password"></label><button class="btn">${svg('key')}Simpan password</button></form>
      <div class="row"><button class="btn sec" id="lo">${svg('logout')}Keluar</button><a class="mut" href="privasi.html" style="font-size:14px">Kebijakan privasi</a></div>`;
    $('#cpf').onsubmit = async e => { e.preventDefault(); const a = $('#np').value; if (a.length < 8) return toast('Password minimal 8 karakter'); if (a !== $('#np2').value) return toast('Password tidak sama'); const { error } = await sb.auth.updateUser({ password: a }); if (error) return toast(errMsg(error)); toast('Password diganti'); e.target.reset(); };
    $('#lo').onclick = async () => { await sb.auth.signOut(); };
  };
  VIEWS.lainnya = async v => {
    v.innerHTML = `<div class="card" style="overflow:hidden">${NAV.filter(n => ['lokasi', 'pengguna', 'pengaturan', 'akun'].includes(n[0])).map(n => `<a href="#${n[0]}" class="row" style="padding:16px 18px;border-bottom:1px solid var(--line);color:inherit;text-decoration:none;font-weight:700"><span style="width:22px;height:22px;color:var(--pri)">${svg(n[1])}</span><span class="grow">${n[2]}<br><small class="mut" style="font-weight:500">${n[3]}</small></span></a>`).join('')}</div>`;
  };

  boot();
})();
