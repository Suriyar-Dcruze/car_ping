'use strict';
// Carping website. No libraries. The welcome story is a port of ScanStory in the app (app/src/components/WelcomeMotion.tsx).
(() => {
  const $ = (s) => document.querySelector(s);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Header turns solid once you scroll past the hero ----------
  const nav = $('#nav');
  const hero = $('.hero');
  const onScroll = () => nav.classList.toggle('solid', window.scrollY > hero.offsetHeight - 80);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---------- Reveal sections as they scroll in (siblings stagger) ----------
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const sibs = [...e.target.parentElement.children].filter((n) => n.classList.contains('reveal'));
      e.target.style.setProperty('--delay', `${Math.max(0, sibs.indexOf(e.target)) * 90}ms`);
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((n) => io.observe(n));

  $('#year').textContent = new Date().getFullYear();

  // ---------- Welcome story: Scan (viewfinder + laser + tick), Connect (line, lock, pulses, owner rings),
  // Move on (vehicle drives off, the next kind rolls in). Drawn at the app's size and scaled up as one piece. ----------
  const VEHICLES = [['f07ab', 128], ['f037c', 116], ['f07a0', 130], ['f15bb', 116], ['f053d', 128], ['f15bd', 108], ['f07fa', 128], ['f07a8', 126]];
  const D = 7600, H = 214, BOX = 130, GROUND = 26, DASH = 56, SWAP_AT = 0.85;
  const BOX_TOP = H - GROUND - BOX;
  const STICKER_Y = BOX_TOP + BOX / 2 - 8;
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

  const stage = $('#story');
  const headline = $('.headline');
  const lines = headline.querySelectorAll('.step');
  let el = {}, w = 0, scale = 1, lastW = 0, raf = 0, t0 = 0, lastIdx = -1, lastAct;

  function build() {
    const W = stage.clientWidth;
    lastW = W;
    // Grows with the page, but leaves room for the headline and buttons on a laptop screen.
    const room = window.innerWidth > 960 ? window.innerHeight - 470 : 360;
    scale = Math.max(1, Math.min(2.3, W / 560, room / H));
    w = W / scale;
    stage.style.height = `${H * scale}px`;
    const parkX = w * 0.3, ownerX = w * 0.79, lineX = parkX + 26, lineW = Math.max(0, ownerX - 38 - lineX);
    const dashCount = Math.ceil((w + DASH * 15) / DASH);
    stage.innerHTML = `<div class="story-inner" style="width:${w}px;transform:scale(${scale})">
      <div class="spot"></div>
      <div class="road"><div class="dashes" style="width:${dashCount * DASH}px">${'<i class="dash"></i>'.repeat(dashCount)}</div></div>
      <div class="line-wrap" style="left:${lineX}px;top:${STICKER_Y - 1}px;width:${lineW}px"><div class="line-dashes">${'<i class="line-dash"></i>'.repeat(Math.ceil(lineW / 10))}</div></div>
      ${[0, 1, 2].map(() => `<div class="pulse" style="left:${lineX - 5}px;top:${STICKER_Y - 5}px"></div>`).join('')}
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
    headline.classList.toggle('acting', act != null);
    lines.forEach((l, i) => l.classList.toggle('on', act === i));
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
    el.finder.style.opacity = at(t, [0, 0.03, 0.08, 0.29, 0.32, 1], [0, 0, 1, 1, 0, 0]);
    el.finder.style.transform = `scale(${at(t, [0, 0.03, 0.1, 0.26, 0.275, 0.29, 0.32, 1], [1.9, 1.9, 1, 1, 0.84, 0.92, 1.25, 1.25])})`;
    el.laser.style.opacity = at(t, [0, 0.095, 0.105, 0.255, 0.265, 1], [0, 0, 1, 1, 0, 0]);
    el.laser.style.transform = `translateY(${at(t, [0, 0.1, 0.16, 0.22, 0.26, 1], [-22, -22, 22, -22, 22, 22])}px)`;
    el.tick.style.transform = `scale(${at(t, [0, 0.27, 0.3, 0.32, 0.36, 0.4, 1], [0, 0, 1.25, 1, 1, 0, 0])})`;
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
    el.dashes.style.transform = `translateX(${at(t, [0, 0.7, 0.86, 1], [0, 0, -DASH * 14, -DASH * 14])}px)`;
  }

  // One clock: the first vehicle rolls in, then the story loops (a new kind of vehicle each time).
  let pausedAt = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const e = now - t0;
    const intro = D * (1 - SWAP_AT);
    let t, idx = 0, act = null;
    if (e < 0) t = SWAP_AT;
    else if (e < intro) t = SWAP_AT + e / D;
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
  const start = () => { if (raf) return; if (pausedAt) t0 += performance.now() - pausedAt; raf = requestAnimationFrame(frame); };
  const stop = () => { if (!raf) return; cancelAnimationFrame(raf); raf = 0; pausedAt = performance.now(); };

  build();
  t0 = performance.now() + 300;
  // Only animate while the hero is on screen.
  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop())).observe(hero);
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (stage.clientWidth !== lastW) build(); }, 150); });
})();
