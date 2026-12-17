'use strict';
// Carping admin website, styled like the app. Talks to /api/auth (sign in) and /api/admin (data). No build step, no third-party code.
(() => {
  const $ = (id) => document.getElementById(id);
  const TOKEN_KEY = 'carping.admin.token';
  const THEME_KEY = 'carping.admin.theme';
  let token = sessionStorage.getItem(TOKEN_KEY);
  let me = null;

  // Everything from the server goes through esc() before it reaches innerHTML.
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Icons from the app's own icon fonts (MaterialCommunityIcons and Ionicons).
  const MDI = {
    users: 'f000f', group: 'f0b58', check: 'f05e1', car: 'f14ed', qr: 'f0432', chat: 'f036a', phone: 'f0df0',
    back: 'f004d', lock: 'f0341', block: 'f073a', trash: 'f0a7a', pin: 'f07d9', mail: 'f01f0',
    in: 'f03f7', out: 'f03fb', missed: 'f03fa',
  };
  const icon = (name) => `<i class="mdi" aria-hidden="true">&#x${MDI[name]};</i>`;
  const fmtNum = (n) => Number(n || 0).toLocaleString('en-IN');
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
  const fmtDay = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const ago = (d) => {
    if (!d) return 'Never';
    const s = (Date.now() - new Date(d).getTime()) / 1000;
    if (s < 60) return 'Just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
    return fmtDate(d);
  };
  const initials = (name, email) => (name || email || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const avatar = (u, cls = '') => (u.avatarUrl && u.avatarUrl.startsWith('/uploads/')
    ? `<img class="avatar ${cls}" src="${esc(u.avatarUrl)}" alt="">`
    : `<span class="avatar ${cls}" aria-hidden="true">${esc(initials(u.name, u.email))}</span>`);
  const status = (active) => (active ? '<span class="pill good">Active</span>' : '<span class="pill bad">Blocked</span>');

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401 && token) { signOut(); throw new Error('Your session ended. Please sign in again.'); }
    if (!res.ok) { const e = new Error(body.message || 'Something went wrong'); e.status = res.status; throw e; }
    return body;
  }

  // ---------- Appearance: System / Light / Dark, like My Profile in the app ----------
  const media = window.matchMedia('(prefers-color-scheme: light)');
  let mode = localStorage.getItem(THEME_KEY) || 'system';
  function applyTheme() {
    const scheme = mode === 'system' ? (media.matches ? 'light' : 'dark') : mode;
    document.documentElement.dataset.theme = $('shell').hidden ? 'dark' : scheme; // sign-in is always dark, as in the app
    document.querySelectorAll('.theme-seg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  }
  media.addEventListener('change', applyTheme);
  document.querySelectorAll('.theme-seg button').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.mode;
    localStorage.setItem(THEME_KEY, mode);
    applyTheme();
  }));

  // ---------- Welcome story: a straight port of ScanStory in app/src/components/WelcomeMotion.tsx ----------
  const story = (() => {
    const VEHICLES = [['f07ab', 128], ['f037c', 116], ['f07a0', 130], ['f15bb', 116], ['f053d', 128], ['f15bd', 108], ['f07fa', 128], ['f07a8', 126]];
    const D = 7600, H = 214, BOX = 130, GROUND = 26, DASH = 56, SWAP_AT = 0.85;
    const BOX_TOP = H - GROUND - BOX;
    const STICKER_Y = BOX_TOP + BOX / 2 - 8;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = (t, input, output) => {
      if (t <= input[0]) return output[0];
      for (let i = 1; i < input.length; i++) {
        if (t <= input[i]) return output[i - 1] + ((t - input[i - 1]) / (input[i] - input[i - 1] || 1)) * (output[i] - output[i - 1]);
      }
      return output[output.length - 1];
    };
    const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" rx="1.4" fill="#0B1120"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" rx="1" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx=".6" fill="#0B1120"/>`;
    const mods = [[9, 1], [11, 2], [9, 4], [10, 6], [12, 5], [1, 9], [3, 10], [5, 9], [8, 9], [10, 10], [12, 9], [14, 9], [16, 10], [18, 9], [9, 12], [11, 13], [9, 15], [12, 16], [10, 18], [14, 13], [16, 15], [18, 14], [15, 18], [18, 18], [13, 11]];
    const qr = `<svg viewBox="0 0 21 21">${finder(0, 0)}${finder(14, 0)}${finder(0, 14)}${mods.map(([x, y]) => `<rect x="${x}" y="${y}" width="1.6" height="1.6" rx=".3" fill="#0B1120"/>`).join('')}</svg>`;

    const stage = $('story');
    const lines = document.querySelectorAll('.headline .step');
    let el = {}, w = 0, raf = 0, t0 = 0, lastIdx = -1, lastAct;

    // The story is drawn at phone size (214px tall) and scaled up as one piece on wider screens, so every part keeps
    // the app's proportions and timing. w is the width in story units.
    let scale = 1, lastW = 0;
    function build() {
      const W = stage.clientWidth;
      lastW = W;
      // Grows with the width, but never so tall that the headline and form are pushed off a laptop screen.
      scale = Math.max(1, Math.min(2.2, W / 560, (window.innerHeight - 480) / H));
      w = W / scale;
      stage.style.height = `${H * scale}px`;
      const parkX = w * 0.3, ownerX = w * 0.79, lineX = parkX + 26, lineW = Math.max(0, ownerX - 38 - lineX);
      const dashCount = Math.ceil((w + DASH * 15) / DASH);
      stage.innerHTML = `<div class="story-inner" style="width:${w}px;transform:scale(${scale})">
        <div class="spot"></div>
        <div class="road"><div class="dashes" style="width:${dashCount * DASH}px">${'<i class="dash"></i>'.repeat(dashCount)}</div></div>
        <div class="line-wrap" style="left:${lineX}px;top:${STICKER_Y - 1}px;width:${lineW}px"><div class="line-dashes">${'<i class="line-dash"></i>'.repeat(Math.ceil(lineW / 10))}</div></div>
        ${[0.46, 0.5, 0.54].map(() => `<div class="pulse" style="left:${lineX - 5}px;top:${STICKER_Y - 5}px"></div>`).join('')}
        <div class="lock" style="left:${lineX + lineW / 2 - 15}px;top:${STICKER_Y - 15}px"><i class="ion">&#xf3c7;</i></div>
        <div class="owner" style="left:${ownerX - 32}px;top:${STICKER_Y - 32}px">
          <div class="owner-ring"></div><div class="owner-ring"></div>
          <div class="owner-face"><i class="ion">&#xf4a5;</i><div class="call-badge"><i class="ion">&#xf1d8;</i></div></div>
          <div class="owner-label">Owner</div>
        </div>
        <div class="box" style="left:${parkX - BOX / 2}px;top:${BOX_TOP}px">
          <div class="streaks"><i class="streak" style="width:46px"></i><i class="streak" style="width:30px;margin-left:16px"></i><i class="streak" style="width:40px;margin-left:6px"></i></div>
          <i class="mdi vehicle"></i>
          <div class="sticker">${qr}</div>
        </div>
        <div class="finder" style="left:${parkX - 34}px;top:${STICKER_Y - 34}px"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i><div class="laser"></div></div>
        <div class="tick" style="left:${parkX + 22}px;top:${STICKER_Y - 46}px"><i class="ion">&#xf21d;</i></div></div>`;
      const q = (s) => stage.querySelector(s);
      el = {
        dashes: q('.dashes'), lineWrap: q('.line-wrap'), lineDashes: q('.line-dashes'), pulses: stage.querySelectorAll('.pulse'),
        lock: q('.lock'), owner: q('.owner'), rings: stage.querySelectorAll('.owner-ring'), badge: q('.call-badge'),
        box: q('.box'), vehicle: q('.vehicle'), sticker: q('.sticker'), streaks: q('.streaks'),
        finder: q('.finder'), laser: q('.laser'), tick: q('.tick'), lineW,
      };
      lastIdx = -1;
    }

    function setAct(act) {
      if (act === lastAct) return;
      lastAct = act;
      document.querySelector('.headline').classList.toggle('acting', act != null);
      lines.forEach((l, i) => l.classList.toggle('on', act === i));
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      const e = now - t0;
      let t, idx, act = null;
      const intro = D * (1 - SWAP_AT);
      if (e < 0) { t = SWAP_AT; idx = 0; }
      else if (e < intro) { t = SWAP_AT + e / D; idx = 0; }
      else {
        const c = Math.floor((e - intro) / D);
        t = ((e - intro) % D) / D;
        idx = (t < SWAP_AT ? c : c + 1) % VEHICLES.length;
        act = t < 0.33 ? 0 : t < 0.66 ? 1 : 2;
      }
      if (reduce) { t = 0.2; idx = 0; act = null; }
      render(t, idx, now);
      setAct(act);
    }

    function render(t, idx, now) {
      const { lineW } = el;
      if (idx !== lastIdx) { lastIdx = idx; el.vehicle.innerHTML = `&#x${VEHICLES[idx][0]};`; el.vehicle.style.fontSize = `${VEHICLES[idx][1]}px`; }
      const bump = reduce ? 0 : -2.5 * (1 - Math.cos((2 * Math.PI * now) / 920)) / 2;
      const carX = at(t, [0, 0.7, 0.735, 0.77, 0.8, 0.84, 0.845, 0.86, 0.9, 0.94, 0.97, 1], [0, 0, -6, 18, 90, w, -w * 0.8, -w * 0.8, -w * 0.18, -10, 3, 0]);
      const tilt = at(t, [0, 0.7, 0.735, 0.77, 0.84, 0.9, 0.94, 0.97, 1], [0, 0, -1, -4, -2, -2, 2.5, -0.6, 0]);
      el.box.style.transform = `translate(${carX}px, ${bump}px) rotate(${tilt}deg)`;
      el.sticker.style.opacity = at(t, [0, 0.04, 0.84, 0.85, 1], [0, 1, 1, 0, 0]);
      el.streaks.style.opacity = at(t, [0, 0.74, 0.77, 0.83, 0.845, 1], [0, 0, 0.7, 0.7, 0, 0]);
      el.streaks.style.transform = `scaleX(${at(t, [0, 0.74, 0.8, 1], [0.2, 0.2, 1, 1])})`;
      // Scan
      el.finder.style.opacity = at(t, [0, 0.03, 0.08, 0.29, 0.32, 1], [0, 0, 1, 1, 0, 0]);
      el.finder.style.transform = `scale(${at(t, [0, 0.03, 0.1, 0.26, 0.275, 0.29, 0.32, 1], [1.9, 1.9, 1, 1, 0.84, 0.92, 1.25, 1.25])})`;
      el.laser.style.opacity = at(t, [0, 0.095, 0.105, 0.255, 0.265, 1], [0, 0, 1, 1, 0, 0]);
      el.laser.style.transform = `translateY(${at(t, [0, 0.1, 0.16, 0.22, 0.26, 1], [-22, -22, 22, -22, 22, 22])}px)`;
      el.tick.style.transform = `scale(${at(t, [0, 0.27, 0.3, 0.32, 0.36, 0.4, 1], [0, 0, 1.25, 1, 1, 0, 0])})`;
      // Connect
      el.lineWrap.style.opacity = at(t, [0, 0.33, 0.34, 0.66, 0.7, 1], [0, 0, 1, 1, 0, 0]);
      el.lineDashes.style.transform = `translateX(${at(t, [0, 0.34, 0.44, 1], [-lineW, -lineW, 0, 0])}px)`;
      el.lock.style.transform = `scale(${at(t, [0, 0.43, 0.46, 0.48, 0.66, 0.7, 1], [0, 0, 1.3, 1, 1, 0, 0])})`;
      el.owner.style.opacity = at(t, [0, 0.4, 0.43, 0.66, 0.7, 1], [0, 0, 1, 1, 0, 0]);
      el.owner.style.transform = `scale(${at(t, [0, 0.4, 0.45, 0.48, 0.66, 0.7, 1], [0, 0, 1.15, 1, 1, 0.6, 0.6])})`;
      [0.48, 0.55].forEach((s0, i) => {
        el.rings[i].style.opacity = at(t, [0, s0, s0 + 0.01, s0 + 0.11, 1], [0, 0, 0.55, 0, 0]);
        el.rings[i].style.transform = `scale(${at(t, [0, s0, s0 + 0.11, 1], [1, 1, 2, 2])})`;
      });
      el.badge.style.transform = `rotate(${at(t, [0, 0.5, 0.52, 0.54, 0.56, 0.58, 0.6, 0.62, 1], [0, 0, -16, 16, -16, 16, -10, 0, 0])}deg)`;
      [0.46, 0.5, 0.54].forEach((s0, i) => {
        el.pulses[i].style.opacity = at(t, [0, s0, s0 + 0.005, s0 + 0.075, s0 + 0.08, 1], [0, 0, 1, 1, 0, 0]);
        el.pulses[i].style.transform = `translateX(${at(t, [0, s0, s0 + 0.08, 1], [0, 0, lineW, lineW])}px)`;
      });
      // Road rushes past only while the vehicle drives away; 14 dash periods per loop keeps it seamless.
      el.dashes.style.transform = `translateX(${at(t, [0, 0.7, 0.86, 1], [0, 0, -DASH * 14, -DASH * 14])}px)`;
    }

    let resizeTimer;
    window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (raf) build(); }, 150); });
    return {
      start() { if (raf) return; build(); t0 = performance.now() + 350; raf = requestAnimationFrame(frame); },
      stop() { cancelAnimationFrame(raf); raf = 0; },
    };
  })();

  // ---------- Sign in ----------
  let loginEmail = '';
  const showLoginError = (msg) => {
    $('loginError').textContent = msg;
    $('loginError').hidden = !msg;
    ($('codeWrap').hidden ? $('emailWrap') : $('codeWrap')).classList.toggle('err', !!msg);
  };
  function loginStep(step) {
    const code = step === 'code';
    $('emailWrap').hidden = code;
    $('codeWrap').hidden = !code;
    $('backBtn').hidden = !code;
    $('loginSub').textContent = code
      ? `Enter the 6-digit code sent to ${loginEmail}. Didn't get it? Check your spam folder.`
      : 'Admin console. Sign in with your admin email to see analytics and manage users.';
    $('loginBtn').textContent = code ? 'Verify code' : 'Get code';
    showLoginError('');
    (code ? $('code') : $('email')).focus();
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('loginBtn');
    btn.disabled = true;
    showLoginError('');
    try {
      if ($('codeWrap').hidden) {
        loginEmail = $('email').value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) throw new Error('Please enter a valid email address.');
        await api('/api/auth/request-otp', { method: 'POST', body: JSON.stringify({ email: loginEmail }) });
        $('code').value = '';
        loginStep('code');
      } else {
        const otp = $('code').value.trim();
        if (!/^\d{6}$/.test(otp)) throw new Error('Enter the 6-digit code.');
        const r = await api('/api/auth/verify-otp', { method: 'POST', body: JSON.stringify({ email: loginEmail, otp }) });
        token = r.token;
        try {
          await enter();
          sessionStorage.setItem(TOKEN_KEY, token);
        } catch (err) {
          token = null;
          throw err.status === 403 ? new Error('This email does not have admin access.') : err;
        }
      }
    } catch (err) {
      showLoginError(err.message);
    } finally {
      btn.disabled = false;
    }
  });
  $('code').addEventListener('input', () => { $('code').value = $('code').value.replace(/\D/g, '').slice(0, 6); });
  $('email').addEventListener('input', () => showLoginError(''));
  $('backBtn').addEventListener('click', () => loginStep('email'));
  $('logout').addEventListener('click', signOut);

  function signOut() {
    token = null; me = null;
    sessionStorage.removeItem(TOKEN_KEY);
    $('shell').hidden = true;
    $('login').hidden = false;
    applyTheme();
    story.start();
    loginStep('email');
  }

  async function enter() {
    const r = await api('/api/auth/me');
    await api('/api/admin/stats?days=7'); // 403 here if the email isn't an admin
    me = r.user || r;
    $('whoEmail').textContent = me.email || '';
    story.stop();
    $('login').hidden = true;
    $('shell').hidden = false;
    applyTheme();
    if (!location.hash || location.hash === '#') location.hash = '#/analytics';
    route();
  }

  // ---------- Routing ----------
  function show(page) {
    for (const id of ['analytics', 'users', 'user', 'orders']) $(id).hidden = id !== page;
    const tab = page === 'user' ? 'users' : page;
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    window.scrollTo(0, 0);
  }
  function route() {
    if (!token || $('shell').hidden) return;
    const h = location.hash;
    const m = /^#\/users\/(\d+)$/.exec(h);
    if (m) { show('user'); loadUser(m[1]); } else if (h.startsWith('#/users')) { show('users'); loadUsers(); }
    else if (h.startsWith('#/orders')) { show('orders'); loadOrders(); } else { show('analytics'); loadStats(); }
  }
  window.addEventListener('hashchange', route);

  // ---------- Shop orders ----------
  const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const STYLE_NAMES = { classic: 'Classic', monster: 'Monster Face', neon: 'Game Over Neon' };
  const STATUS = { placed: ['Placed', 'warn'], printed: ['Printed', 'info'], shipped: ['Shipped', 'info'], delivered: ['Delivered', 'good'], cancelled: ['Cancelled', 'bad'] };
  // What the team can do next with an order (mirrors the server's allowed moves).
  const NEXT = { placed: [['printed', 'Mark printed'], ['cancelled', 'Cancel']], printed: [['shipped', 'Mark shipped'], ['cancelled', 'Cancel']], shipped: [['delivered', 'Mark delivered']], delivered: [], cancelled: [] };
  let orderStatus = '';
  let orderQuery = '';
  document.querySelectorAll('.status-seg button').forEach((b) => b.addEventListener('click', () => { orderStatus = b.dataset.status; loadOrders(); }));
  $('orderSearchForm').addEventListener('submit', (e) => { e.preventDefault(); orderQuery = $('orderSearch').value.trim(); loadOrders(); });

  async function loadOrders() {
    document.querySelectorAll('.status-seg button').forEach((b) => b.classList.toggle('on', b.dataset.status === orderStatus));
    const list = $('orderList');
    let r;
    try { r = await api(`/api/admin/orders?status=${encodeURIComponent(orderStatus)}&q=${encodeURIComponent(orderQuery)}`); } catch (e) { list.innerHTML = `<p class="error-box">${esc(e.message)}</p>`; return; }
    document.querySelectorAll('.status-seg button').forEach((b) => {
      const n = b.dataset.status ? r.counts[b.dataset.status] || 0 : Object.values(r.counts).reduce((a, x) => a + x, 0);
      b.textContent = `${b.textContent.replace(/\s·\s\d+$/, '')} · ${n}`;
    });
    if (!r.orders.length) { list.innerHTML = `<div class="card empty">${orderQuery || orderStatus ? 'No orders match.' : 'No orders yet. They appear here when customers check out in the Shop.'}</div>`; return; }
    list.innerHTML = r.orders.map((o) => {
      const [label, tone] = STATUS[o.status] || [o.status, 'neutral'];
      const copies = o.items.reduce((n, i) => n + i.quantity, 0);
      const items = o.items.map((i) => `
        <div class="o-item">
          <span class="o-swatch" style="background:${esc(i.background)};border-color:${esc(i.accent)}" title="Background ${esc(i.background)} · accent ${esc(i.accent)}"></span>
          <div><b>${i.quantity} × ${i.kind === 'vehicle' ? `<span class="plate">${esc(i.registration)}</span>` : 'Blank'}</b> <span class="pill plain neutral">${esc(STYLE_NAMES[i.style] || 'Classic')}</span>
          <div class="muted mono small">${esc(i.kind === 'vehicle' ? i.code : i.codes.join(', '))}</div></div>
          <span class="muted">${rupees(i.unitPrice * i.quantity)}</span>
        </div>`).join('');
      const actions = NEXT[o.status].map(([to, text]) => `<button type="button" class="soft-btn ${to === 'cancelled' ? 'danger' : ''}" data-to="${to}">${esc(text)}</button>`).join('');
      return `
      <article class="card order" data-id="${esc(o.id)}" data-number="${esc(o.number)}">
        <div class="o-head">
          <div><div class="o-no mono">${esc(o.number)}</div><div class="muted small">${esc(fmtDateTime(o.createdAt))} · ${copies} sticker${copies === 1 ? '' : 's'}</div></div>
          <span class="pill ${tone}">${esc(label)}</span>
        </div>
        <div class="o-body">
          <div class="o-items">${items}</div>
          <div class="o-ship">
            <div><b>${esc(o.address.name)}</b> · <span class="mono">+91 ${esc(o.address.phone)}</span></div>
            <div class="muted">${esc(o.address.line1)}, ${esc(o.address.city)}, ${esc(o.address.state)} ${esc(o.address.pincode)}</div>
            ${o.customer ? `<div class="muted small">Account: ${esc(o.customer.name || '')} ${esc(o.customer.email || '')}</div>` : ''}
            <div class="o-total">Collect <b>${rupees(o.total)}</b> <span class="muted small">(${rupees(o.subtotal)} + ${o.delivery ? rupees(o.delivery) : 'free'} delivery)</span></div>
          </div>
        </div>
        <div class="o-actions">
          ${o.status === 'cancelled' ? '' : '<button type="button" class="soft-btn" data-print><i class="mdi" aria-hidden="true">&#xf042a;</i>Print stickers</button>'}
          ${actions}
        </div>
      </article>`;
    }).join('');
    list.querySelectorAll('.order').forEach((card) => {
      card.querySelector('[data-print]')?.addEventListener('click', () => printOrder(card.dataset.id, card.dataset.number));
      card.querySelectorAll('[data-to]').forEach((btn) => btn.addEventListener('click', async () => {
        const to = btn.dataset.to;
        if (to === 'cancelled' && !confirm(`Cancel order ${card.dataset.number}? The customer is notified and its blank sticker codes are released.`)) return;
        card.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try { await api(`/api/admin/orders/${card.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ status: to }) }); loadOrders(); }
        catch (err) { alert(err.message); card.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
      }));
    });
  }

  // Opens a printable A4 sheet of the order's stickers (50 x 70 mm each, vector). Print it, or "Save as PDF" for the printer.
  async function printOrder(id, number) {
    const w = window.open('', '_blank'); // opened straight away so the browser doesn't block it as a pop-up
    if (!w) { alert('Please allow pop-ups for this site to print stickers.'); return; }
    w.document.write('<p style="font:16px sans-serif;padding:20px">Preparing stickers…</p>');
    let r;
    try { r = await api(`/api/admin/orders/${id}/print`); } catch (e) { w.document.body.textContent = e.message; return; }
    w.document.open();
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(number)} stickers</title><style>
      @page { size: A4; margin: 10mm; }
      body { margin: 0; font-family: system-ui, sans-serif; color: #141B2D; }
      .bar { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid #ddd; }
      .bar button { font: 600 14px system-ui; padding: 8px 16px; border-radius: 999px; border: 0; background: #1B2F5B; color: #fff; cursor: pointer; }
      .sheet { display: flex; flex-wrap: wrap; gap: 4mm; padding: 6mm; }
      .sheet svg { width: 50mm; height: 70mm; break-inside: avoid; }
      @media print { .bar { display: none; } .sheet { padding: 0; } }
    </style></head><body><div class="bar"><b>${esc(number)}</b><span>${r.stickers.length} sticker${r.stickers.length === 1 ? '' : 's'} · 50 × 70 mm</span><button id="p" type="button">Print</button></div>
    <div class="sheet">${r.stickers.join('')}</div></body></html>`);
    w.document.close();
    w.document.getElementById('p').addEventListener('click', () => w.print());
  }

  // ---------- Analytics ----------
  let days = 30;
  document.querySelectorAll('.range-seg button').forEach((b) => b.addEventListener('click', () => { days = Number(b.dataset.days); loadStats(); }));

  async function loadStats() {
    document.querySelectorAll('.range-seg button').forEach((b) => b.classList.toggle('on', Number(b.dataset.days) === days));
    let r;
    try { r = await api(`/api/admin/stats?days=${days}`); } catch (e) { $('tiles').innerHTML = `<p class="error-box">${esc(e.message)}</p>`; return; }
    const t = r.totals;
    const answerRate = t.calls ? Math.round((t.calls_answered / t.calls) * 100) : 0;
    const tiles = [
      ['users', '', 'Total users', t.users, `${fmtNum(t.new_users)} new in ${days} days`],
      ['group', '', 'Active this week', t.active_7d, 'Signed in during the last 7 days'],
      ['check', '', 'Profiles completed', t.profiles, t.blocked ? `${fmtNum(t.blocked)} blocked` : 'No blocked accounts'],
      ['car', '', 'Vehicles', t.vehicles, 'Registered by owners'],
      ['qr', 'warm', 'Active eTags', t.etags_active, `${fmtNum(t.etags_inactive)} not activated yet`],
      ['chat', '', 'Chats', t.conversations, `${fmtNum(t.messages)} messages`],
      ['phone', '', 'Calls', t.calls, t.calls ? `${answerRate}% answered` : 'No calls yet'],
    ];
    $('tiles').innerHTML = tiles.map(([ic, tone, label, v, sub]) => `
      <div class="tile">
        <div class="tile-top"><span class="well ${tone}">${icon(ic)}</span><span class="label">${esc(label)}</span></div>
        <div class="value">${fmtNum(v)}</div>
        <div class="sub">${esc(sub)}</div>
      </div>`).join('');

    const charts = [
      ['New sign-ups', r.series.signups, 'sign-up', 'sign-ups'],
      ['eTags activated', r.series.activations, 'activation', 'activations'],
      ['Messages sent', r.series.messages, 'message', 'messages'],
      ['Calls made', r.series.calls, 'call', 'calls'],
    ];
    $('charts').innerHTML = charts.map(([title, rows, one, many], i) => chartCard(i, title, rows, one, many)).join('');
    bindChartHover();

    const max = Math.max(1, ...r.cities.map((c) => c.n));
    $('cities').innerHTML = r.cities.length ? r.cities.map((c) =>
      `<div class="hbar"><span>${esc(c.city)}</span><div class="track"><div class="fill" data-w="${(c.n / max) * 100}"></div></div><span class="n">${fmtNum(c.n)}</span></div>`).join('')
      : '<p class="muted">No users yet.</p>';
    $('cities').querySelectorAll('.fill').forEach((el) => { el.style.width = `${el.dataset.w}%`; });
  }

  // Single-series column chart: one hue, thin bars with 2px gaps, rounded tops on the baseline, hover tooltip, table view.
  const chartData = [];
  function chartCard(idx, title, rows, one, many) {
    const W = 600, H = 180, L = 34, B = 22, T = 8;
    const total = rows.reduce((s, r) => s + r.n, 0);
    const peak = Math.max(...rows.map((r) => r.n));
    const top = niceMax(peak);
    const plotW = W - L, plotH = H - B - T;
    const step = plotW / rows.length;
    const gap = Math.min(2, step * 0.3);
    const bw = Math.max(1, step - gap);
    const y = (v) => T + plotH - (v / top) * plotH;
    let svg = [0, top / 2, top].map((v) => `<line class="gridline" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${fmtNum(v)}</text>`).join('');
    const labelAt = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
    rows.forEach((r, i) => {
      const x = L + i * step + gap / 2;
      const h = (r.n / top) * plotH;
      svg += `<rect class="hit" x="${L + i * step}" y="${T}" width="${step}" height="${plotH}" data-c="${idx}" data-i="${i}"/>`;
      if (h > 0) svg += `<path class="bar" d="${barPath(x, T + plotH - h, bw, h)}" data-c="${idx}" data-i="${i}"/>`;
      if (labelAt.has(i)) svg += `<text class="axis" x="${x + bw / 2}" y="${H - 4}" text-anchor="${i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'}">${esc(fmtDay(r.day))}</text>`;
    });
    chartData[idx] = { rows, one, many };
    const desc = `${title}: ${fmtNum(total)} in ${rows.length} days, peak ${fmtNum(peak)} in a day.`;
    const table = rows.slice().reverse().map((r) => `<tr><td>${esc(fmtDay(r.day))}</td><td class="num">${fmtNum(r.n)}</td></tr>`).join('');
    return `<div class="card chart">
      <div class="chart-head"><h2>${esc(title)}</h2><span class="chart-total">${fmtNum(total)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(desc)}">${svg}</svg>
      <details><summary>View as table</summary><table class="table"><thead><tr><th>Day</th><th class="num">${esc(many[0].toUpperCase() + many.slice(1))}</th></tr></thead><tbody>${table}</tbody></table></details>
    </div>`;
  }
  // Rounded y-axis top whose half is a whole number, so the middle gridline label never shows a fraction.
  function niceMax(v) {
    if (v <= 4) return 4;
    const mag = 10 ** Math.floor(Math.log10(v));
    for (const m of [2, 4, 6, 8, 10]) if (m * mag >= v) return m * mag;
    return 20 * mag;
  }
  function barPath(x, y, w, h) {
    const r = Math.min(4, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  function bindChartHover() {
    const tip = $('tooltip');
    document.querySelectorAll('#charts .hit').forEach((el) => {
      const c = Number(el.dataset.c), i = Number(el.dataset.i);
      const bar = el.parentNode.querySelector(`.bar[data-c="${c}"][data-i="${i}"]`);
      el.addEventListener('mousemove', (e) => {
        const { rows, one, many } = chartData[c];
        const r = rows[i];
        tip.innerHTML = `${esc(fmtDay(r.day))} · <b>${fmtNum(r.n)}</b> ${esc(r.n === 1 ? one : many)}`;
        tip.hidden = false;
        tip.style.left = `${Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8)}px`;
        tip.style.top = `${e.clientY - 40}px`;
        bar?.classList.add('hl');
      });
      el.addEventListener('mouseleave', () => { tip.hidden = true; bar?.classList.remove('hl'); });
    });
  }

  // ---------- Users ----------
  let page = 1, query = '';
  $('searchForm').addEventListener('submit', (e) => { e.preventDefault(); query = $('search').value.trim(); page = 1; loadUsers(); });
  let searchTimer;
  $('search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { query = $('search').value.trim(); page = 1; loadUsers(); }, 300); });
  $('prev').addEventListener('click', () => { if (page > 1) { page--; loadUsers(); } });
  $('next').addEventListener('click', () => { page++; loadUsers(); });

  async function loadUsers() {
    const tbody = $('userRows');
    let r;
    try { r = await api(`/api/admin/users?page=${page}&q=${encodeURIComponent(query)}`); } catch (e) { tbody.innerHTML = `<tr><td colspan="8" class="empty">${esc(e.message)}</td></tr>`; return; }
    const pages = Math.max(1, Math.ceil(r.total / r.limit));
    if (page > pages) { page = pages; return loadUsers(); }
    tbody.innerHTML = r.users.length ? r.users.map((u) => `
      <tr class="click" data-id="${u.id}" tabindex="0">
        <td><div class="person">${avatar(u)}<div><div><b>${esc(u.name || 'No name yet')}</b></div><div class="sub-id">#${u.id}</div></div></div></td>
        <td><div>${esc(u.email || '—')}</div>${u.mobile ? `<div class="muted mono">${esc(u.mobile)}</div>` : ''}</td>
        <td>${esc(u.city || '—')}</td>
        <td class="num">${fmtNum(u.vehicles)}</td>
        <td class="num">${fmtNum(u.etags)}</td>
        <td>${esc(fmtDate(u.createdAt))}</td>
        <td>${esc(ago(u.lastLoginAt))}</td>
        <td>${status(u.isActive)}</td>
      </tr>`).join('') : `<tr><td colspan="8" class="empty">${query ? 'No users match your search.' : 'No users yet.'}</td></tr>`;
    tbody.querySelectorAll('tr.click').forEach((tr) => {
      const open = () => { location.hash = `#/users/${tr.dataset.id}`; };
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    });
    $('pageInfo').textContent = `${fmtNum(r.total)} users · page ${page} of ${pages}`;
    $('prev').disabled = page <= 1;
    $('next').disabled = page >= pages;
  }

  async function loadUser(id) {
    const el = $('user');
    const back = `<a class="back" href="#/users"><span class="circle">${icon('back')}</span>All users</a>`;
    el.innerHTML = `${back}<p class="muted">Loading…</p>`;
    let r;
    try { r = await api(`/api/admin/users/${id}`); } catch (e) { el.innerHTML = `${back}<p class="error-box">${esc(e.message)}</p>`; return; }
    const u = r.user, s = r.usage;
    const isMe = me && String(me.id) === String(u.id);
    const vehicles = r.vehicles.length ? r.vehicles.map((v) => `
      <div class="vrow">
        <span class="well">${icon('car')}</span>
        <div class="grow"><div class="plate">${esc(v.registration)}</div><div class="model">${esc([v.make, v.model].filter(Boolean).join(' ') || 'Make and model not set')} · added ${esc(fmtDate(v.createdAt))}</div></div>
        <div>${v.etags.length ? v.etags.map((t) => `<span class="pill plain mono ${t.status === 'active' ? 'good' : 'neutral'}" title="${t.status === 'active' ? 'Active' : 'Not activated'}">${esc(t.code)}</span>`).join(' ') : '<span class="pill plain neutral">No eTag</span>'}</div>
      </div>`).join('') : '<p class="muted">No vehicles.</p>';
    const callIcon = (c) => icon(c.status === 'missed' ? 'missed' : c.direction === 'outgoing' ? 'out' : 'in');
    const calls = r.recentCalls.length ? `<table class="table"><thead><tr><th>When</th><th>Type</th><th>Vehicle</th><th>Result</th></tr></thead><tbody>${r.recentCalls.map((c) => `
      <tr><td>${esc(fmtDateTime(c.at))}</td><td><span class="person">${callIcon(c)} ${c.direction === 'outgoing' ? 'Made' : 'Received'}</span></td><td class="plate">${esc(c.registration || '—')}</td>
      <td>${c.status === 'answered' ? '<span class="pill good">Answered</span>' : '<span class="pill warm">Missed</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">No calls yet.</p>';
    const row = (k, v, cls = '') => `<div class="row"><span class="k">${k}</span><span class="v ${cls}">${esc(v || '—')}</span></div>`;

    el.innerHTML = `
      ${back}
      <div class="card profile">
        ${avatar(u, 'lg')}
        <div class="grow">
          <h1>${esc(u.name || 'No name yet')} ${status(u.isActive)}</h1>
          <div class="meta">${esc(u.email || u.mobile || '')}</div>
          <div class="meta"><span class="mono">#${u.id}</span> · joined ${esc(fmtDate(u.createdAt))} · last login ${esc(ago(u.lastLoginAt))}</div>
        </div>
        ${isMe ? '' : `<div class="actions">
          <button id="toggleBlock" class="${u.isActive ? 'danger-btn' : 'ok-btn'}" type="button">${icon(u.isActive ? 'block' : 'check')}${u.isActive ? 'Block user' : 'Unblock user'}</button>
          <button id="removeUser" class="danger-btn solid" type="button">${icon('trash')}Remove user</button>
        </div>`}
      </div>
      <div class="tiles">
        <div class="tile"><div class="tile-top"><span class="well">${icon('car')}</span><span class="label">Vehicles</span></div><div class="value">${fmtNum(u.vehicles)}</div><div class="sub">${fmtNum(u.etags)} active eTag${u.etags === 1 ? '' : 's'}</div></div>
        <div class="tile"><div class="tile-top"><span class="well warm">${icon('out')}</span><span class="label">Calls made</span></div><div class="value">${fmtNum(s.calls_made)}</div><div class="sub">${s.call_limit != null ? `${fmtNum(s.call_used)} of ${fmtNum(s.call_limit)} allowance used` : 'Allowance not started'}</div></div>
        <div class="tile"><div class="tile-top"><span class="well">${icon('in')}</span><span class="label">Calls received</span></div><div class="value">${fmtNum(s.calls_received)}</div><div class="sub">${fmtNum(s.calls_missed)} missed overall</div></div>
        <div class="tile"><div class="tile-top"><span class="well">${icon('chat')}</span><span class="label">Messages sent</span></div><div class="value">${fmtNum(s.messages_sent)}</div><div class="sub">in ${fmtNum(s.conversations)} chat${s.conversations === 1 ? '' : 's'}</div></div>
      </div>
      <div class="grid2">
        <div class="card"><h2>Details</h2><div class="rows">
          ${row('Email', u.email)}${row('Mobile', u.mobile, 'mono')}${row('Address', u.address)}${row('City', u.city)}${row('State', u.state)}${row('Pincode', u.pincode, 'mono')}${row('Verified', u.isVerified ? 'Yes' : 'No')}
        </div></div>
        <div class="card"><h2>Vehicles &amp; eTags</h2>${vehicles}</div>
      </div>
      <div class="card flush"><h2 class="flush-title">Recent calls</h2>${calls}</div>
      <p class="privacy">${icon('lock')}Message contents are private and are not shown here.</p>`;

    $('toggleBlock')?.addEventListener('click', async (e) => {
      const block = u.isActive;
      if (!confirm(block ? `Block ${u.name || u.email}? They will be signed out and can't sign in until unblocked.` : `Unblock ${u.name || u.email}?`)) return;
      e.currentTarget.disabled = true;
      try { await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !block }) }); loadUser(u.id); } catch (err) { alert(err.message); loadUser(u.id); }
    });

    $('removeUser')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const who = u.name || u.email || `user #${u.id}`;
      const typed = prompt(`Permanently remove ${who}?\n\nThis deletes their account, vehicles, chats, calls and notifications. Their QR stickers go back to "not activated". This cannot be undone.\n\nType REMOVE to confirm.`);
      if (typed === null) return;
      if (typed.trim().toUpperCase() !== 'REMOVE') { alert('Not removed. You must type REMOVE to confirm.'); return; }
      btn.disabled = true;
      try { await api(`/api/admin/users/${u.id}`, { method: 'DELETE' }); location.hash = '#/users'; } catch (err) { alert(err.message); btn.disabled = false; }
    });
  }

  // ---------- Start ----------
  applyTheme();
  if (token) enter().catch(() => signOut()); else signOut();
})();
