import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { onLang } from './lang.js';

gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
root.classList.toggle('still', still);
let themed = null; // the section the header is sitting on
const inView = (el, margin = '0px') => { const s = { on: false }; new IntersectionObserver(([e]) => { s.on = e.isIntersecting; }, { rootMargin: margin }).observe(el); return s; };

/* ---------------- opening hours ---------------- */
{
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Belgrade' })); // Kosovo shares this clock
  const day = now.getDay(), h = now.getHours() + now.getMinutes() / 60, open = day !== 0 && h >= 9 && h < 18, el = $('#open');
  const soon = day !== 0 && h < 9, monday = day === 6 || day === 0;
  onLang((l) => {
    el.textContent = l === 'en'
      ? open ? 'Open now, until 18:00' : `Closed now. We open ${soon ? 'today' : monday ? 'on Monday' : 'tomorrow'} at 09:00`
      : open ? 'Hapur tani, deri në 18:00' : `Mbyllur tani. Hapemi ${soon ? 'sot' : monday ? 'të hënën' : 'nesër'} në 09:00`;
  });
  el.dataset.open = open; el.hidden = false;
}

/* ---------------- hero: logo reveal, then before/after ---------------- */
async function hero() {
  const sec = $('.hero'), range = $('#cmp'), tagL = $('.cmp-tag--l'), tagR = $('.cmp-tag--r');
  const small = innerWidth < 760;
  let gl;
  try {
    const { createHero } = await import('./hero.js');
    gl = createHero($('#hero-gl'), { wreckUrl: `${import.meta.env.BASE_URL}img/para${small ? '-m' : ''}.webp`, fixedUrl: `${import.meta.env.BASE_URL}img/pas${small ? '-m' : ''}.webp`, logoUrl: `${import.meta.env.BASE_URL}luani-reverse.svg` });
    await gl.ready;
  } catch (e) { console.warn('WebGL nuk është i disponueshëm', e); root.classList.add('no-gl', 'intro-done'); return; }
  root.classList.add('gl');

  const { u, pose } = gl, vis = inView(sec), bar = u.uBar.value;
  const ctl = { mode: 'intro', target: 50 }, wide = [0, 0];
  onLang(() => { wide[0] = tagL.offsetWidth; wide[1] = tagR.offsetWidth; });
  const spanX = (pct) => { const r = gl.rect, [W] = gl.size(), a = Math.max(24, r.x + r.z * 0.02), b = Math.min(W - 24, r.x + r.z * 0.97); return a + ((b - a) * pct) / 100; };
  const pctX = (x) => { const a = spanX(0), b = spanX(100); return gsap.utils.clamp(0, 100, ((x - a) / (b - a)) * 100); };
  const place = () => {
    const s = u.uSlant.value, n = Math.hypot(1, s), half = u.uLen.value / 2, x = bar.x - (half * s) / n, y = bar.y + half / n;
    tagL.style.transform = `translate(${x - 16}px, ${y - 30}px) translateX(-100%)`; tagR.style.transform = `translate(${x + 22}px, ${y - 30}px)`;
    // a label with no room left at the edge of the screen fades out
    tagL.style.opacity = gsap.utils.clamp(0, 1, (x - 16 - wide[0]) / 24); tagR.style.opacity = gsap.utils.clamp(0, 1, (gl.size()[0] - x - 22 - wide[1]) / 24);
  };
  gsap.ticker.add((t) => {
    if (!vis.on) return;
    if (ctl.mode === 'free') {
      bar.x += (spanX(ctl.target) - bar.x) * (still ? 1 : 0.11);
      const v = Math.round(ctl.target); if (+range.value !== v) range.value = v;
      place();
    }
    gl.render(t);
  });
  addEventListener('resize', () => { gl.resize(); });

  // the light travels over the car by itself; any touch takes it over, and it sets off again once left alone
  let auto = null, idle = null, held = false;
  const sweep = (to, wait = 0.9) => { auto = gsap.to(ctl, { target: to, delay: wait, duration: 0.9 + (Math.abs(to - ctl.target) / 100) * 3.2, ease: 'sine.inOut', onComplete: () => sweep(to > 50 ? 4 : 96) }); };
  const hold = () => { auto?.kill(); idle?.kill(); auto = idle = null; };
  const leave = (wait) => { hold(); if (!still && !held && ctl.mode === 'free') idle = gsap.delayedCall(wait, () => sweep(ctl.target > 50 ? 4 : 96, 0)); };
  const glow = (value) => gsap.to(u.uGlow, { value, duration: 0.25, overwrite: true });

  const follow = (e) => { hold(); ctl.target = pctX(e.clientX - (bar.y - e.clientY + sec.getBoundingClientRect().top) * u.uSlant.value); };
  sec.addEventListener('pointerdown', (e) => { if (ctl.mode !== 'free' || !e.isPrimary || e.button || e.target.closest('a')) return; held = true; glow(1.6); follow(e); });
  sec.addEventListener('pointermove', (e) => { if (ctl.mode !== 'free' || !e.isPrimary || !(held || e.pointerType === 'mouse')) return; follow(e); leave(2.2); });
  sec.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') leave(0.8); });
  const drop = () => { if (!held) return; held = false; glow(1); leave(2.2); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  range.addEventListener('focus', hold); range.addEventListener('blur', () => leave(0.8));
  range.addEventListener('input', () => { hold(); ctl.target = +range.value; });

  const free = () => { ctl.mode = 'free'; pose.on = false; u.uClip.value = 0; root.classList.add('intro-done'); if (!still) sweep(96, 0.5); };
  if (still || scrollY > innerHeight * 0.5) { u.uCar.value = 1; u.uGlow.value = 1; bar.x = spanX(50); free(); return; }

  const [W, H] = gl.size(), lw = Math.min(W * 0.82, H * 1.15, 860), home = $('#bar-logo').getBoundingClientRect();
  const rest = { y: bar.y, len: u.uLen.value }, reach = lw * 0.62 + H * 0.12;
  Object.assign(pose, { on: true, x: W / 2, y: H * 0.48, w: lw, ry: -0.5, rx: 0.12 });
  bar.set(W / 2 - reach, H * 0.48); u.uLen.value = Math.min(H * 0.74, lw * 0.72);

  const lines = $$('.hero-title .line > span'), wd = lines.map((el) => +getComputedStyle(el).getPropertyValue('--wd'));
  const tl = gsap.timeline({ onComplete: () => { free(); lines.forEach((el) => el.style.removeProperty('--wd')); } });
  tl.to(u.uGlow, { keyframes: [{ value: 0.7, duration: 0.05 }, { value: 0.08, duration: 0.07 }, { value: 0.85, duration: 0.05 }, { value: 0.25, duration: 0.09 }, { value: 1, duration: 0.12 }] }, 0.15)
    .to(bar, { x: W / 2 + reach, duration: 1.45, ease: 'power2.inOut' }, 0.55)
    .to(pose, { ry: 0, rx: 0, duration: 1.7, ease: 'power3.out' }, 0.6)
    .set(u.uClip, { value: 0 }, 2.02)
    .to(bar, { x: W / 2 - lw * 0.1, duration: 0.85, ease: 'power2.inOut' }, 2.05)
    .to(pose, { x: home.left + home.width / 2, y: home.top + home.height / 2, w: home.width, duration: 0.95, ease: 'power3.inOut' }, 2.4)
    .to(pose, { ry: 0.5, duration: 0.4, ease: 'power2.in' }, 2.4).to(pose, { ry: 0, duration: 0.55, ease: 'power3.out' }, 2.8)
    .to(bar, { x: () => spanX(99), y: rest.y, duration: 0.8, ease: 'power3.inOut' }, 2.55)
    .to(u.uLen, { value: rest.len, duration: 0.8, ease: 'power3.inOut' }, 2.55)
    .to(u.uCar, { value: 1, duration: 0.9, ease: 'power2.out' }, 2.75)
    .add(() => root.classList.add('intro-done'), 3.3)
    .to(u.uFade, { value: 0, duration: 0.25 }, 3.35)
    .to(bar, { x: () => spanX(50), duration: 1.5, ease: 'power2.inOut', onUpdate: place }, 3.35)
    .fromTo(lines[0], { '--wd': 150 }, { '--wd': wd[0], duration: 0.55, ease: 'power4.in' }, 3.0)
    .fromTo(lines[1], { '--wd': 60 }, { '--wd': wd[1], duration: 1.3, ease: 'power3.inOut' }, 3.5)
    .to(u.uHead, { keyframes: [{ value: 0.25, duration: 0.05 }, { value: 1.2, duration: 0.06 }, { value: 0.3, duration: 0.08 }, { value: 1, duration: 0.2 }] }, 4.0);
  if (import.meta.env.DEV) window.__hero = { tl, gl, ctl };
  const skip = () => { if (tl.progress() < 1) tl.timeScale(5); };
  ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'].forEach((e) => addEventListener(e, skip, { once: true, passive: true }));
}

/* ---------------- repair: one car, four stages, scrubbed by scroll ---------------- */
async function repair() {
  const sec = $('.proc'), steps = $$('.steps li'), state = { p: 0 };
  let gl = null;
  const near = inView(sec, '60% 0px');
  const sync = () => {
    const i = Math.min(3, Math.floor(state.p * 4));
    steps.forEach((s, k) => { s.classList.toggle('on', still || k === i); s.classList.toggle('done', k < i); });
    gl?.set(state.p);
  };
  if (still) state.p = 1;
  else gsap.to(state, { p: 1, ease: 'none', onUpdate: sync, scrollTrigger: { trigger: '.proc-pin', start: 'top top', end: () => `+=${innerHeight * (innerWidth < 760 ? 3.6 : 4.4)}`, pin: true, scrub: 0.5 } });
  sync();
  let asked = false;
  gsap.ticker.add(async () => {
    if (!near.on) return;
    if (!asked) {
      asked = true;
      try { const { createRepair } = await import('./repair.js'); gl = await createRepair($('#panel-gl'), { small: innerWidth < 760 }); addEventListener('resize', gl.resize); sync(); } catch (e) { console.warn(e); sec.classList.add('no-3d'); }
    }
    gl?.render();
  });
}

/* ---------------- the workshop: slanted bays on wide screens, one big photo at a time on phones ---------------- */
function shop() {
  const list = $('.bays'), bays = $$('li', list), n = bays.length, mod = (i) => (i + n) % n;
  const phone = matchMedia('(max-width: 700px), (max-width: 960px) and (max-aspect-ratio: 1/1)'); // same condition as styles.css
  let now = 0, to = 1, dir = 1, tw = null, landing = false, intro = null;

  // small photos under the big one, phones only
  const strip = document.createElement('div'); strip.className = 'thumbs'; strip.setAttribute('role', 'group');
  const thumbs = bays.map((b, i) => { const t = document.createElement('button'), im = $('img', b).cloneNode(); t.type = 'button'; im.alt = ''; im.removeAttribute('data-en-alt'); t.append(im); t.addEventListener('click', () => go(i, i > now ? 1 : -1)); strip.append(t); return t; });
  list.after(strip);
  onLang((l) => { strip.setAttribute('aria-label', l === 'en' ? 'Photos' : 'Fotot'); thumbs.forEach((t, i) => t.setAttribute('aria-label', $('span', bays[i]).textContent)); });

  const show = (i) => {
    now = mod(i);
    bays.forEach((b, k) => { b.classList.toggle('on', k === now); const btn = $('button', b); if (phone.matches) { btn.removeAttribute('aria-expanded'); b.toggleAttribute('aria-hidden', false); if (k !== now) b.setAttribute('aria-hidden', 'true'); } else { btn.setAttribute('aria-expanded', k === now); b.removeAttribute('aria-hidden'); } });
    thumbs.forEach((t, k) => t.setAttribute('aria-current', k === now));
  };

  /* phones: a slanted light crosses the photo and leaves the next one behind it.
     g.p is how far it has come; at rest it waits in the corner with the next photo showing. */
  const g = { p: 0 }, k = () => (list.clientHeight / 2) * 0.4722, rest = () => 78 / (list.clientWidth + 2 * k() + 48);
  const paint = () => { const W = list.clientWidth, a = W + k() + 24, b = -k() - 24; list.style.setProperty('--k', `${k()}px`); list.style.setProperty('--x', `${dir > 0 ? a + (b - a) * g.p : b + (a - b) * g.p}px`); };
  const aim = (i, d) => { to = mod(i); dir = d; bays.forEach((b, j) => b.classList.toggle('next', j === to)); list.classList.toggle('back', d < 0); };
  const wait = () => { landing = false; aim(now + 1, 1); g.p = 0; paint(); tw = gsap.to(g, { p: rest(), duration: still ? 0 : 0.5, ease: 'power2.out', onUpdate: paint }); };
  const settle = (done) => {
    landing = done;
    tw = gsap.to(g, { p: done ? 1 : dir > 0 ? rest() : 0, duration: still ? 0 : done ? 0.3 + 0.4 * (1 - g.p) : 0.35, ease: done && g.p < 0.2 ? 'power2.inOut' : 'power2.out', onUpdate: paint, onComplete: () => { if (done) show(to); if (done || dir < 0) wait(); } });
  };
  const flush = () => { intro?.progress(1); if (landing) tw.progress(1); gsap.killTweensOf(g); };
  const go = (i, d) => {
    if (!phone.matches) return show(i);
    flush(); if (mod(i) === now) return wait();
    aim(i, d); if (d < 0) g.p = 0; settle(true);
  };

  let x0 = null, y0 = 0, t0 = 0, drag = false, swiped = false;
  list.addEventListener('pointerdown', (e) => { swiped = false; if (!phone.matches || !e.isPrimary || e.button) return; x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp; drag = false; });
  list.addEventListener('pointermove', (e) => {
    if (x0 === null || !e.isPrimary) return;
    const dx = e.clientX - x0;
    if (!drag) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - y0)) return; drag = swiped = true; flush(); list.setPointerCapture(e.pointerId); }
    const d = dx < 0 ? 1 : -1; if (d !== dir || to !== mod(now + d)) aim(now + d, d);
    g.p = Math.min(1, (d > 0 ? rest() : 0) + Math.abs(dx) / (list.clientWidth * 0.95)); paint();
  });
  const drop = (e) => { if (drag) { const dx = Math.abs(e.clientX - x0); settle(e.type === 'pointerup' && (dx > list.clientWidth * 0.28 || (dx > 24 && dx / (e.timeStamp - t0) > 0.4))); } x0 = null; drag = false; };
  list.addEventListener('pointerup', drop); list.addEventListener('pointercancel', drop);
  list.addEventListener('dragstart', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    if (swiped) return void (swiped = false);
    if (!phone.matches) { const i = bays.indexOf(e.target.closest('li')); return void (i >= 0 && show(i)); }
    const back = e.detail && e.clientX < list.clientWidth * 0.3; go(now + (back ? -1 : 1), back ? -1 : 1);
  });

  bays.forEach((b, i) => {
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !phone.matches) show(i); });
    $('button', b).addEventListener('focus', () => { if (!phone.matches) show(i); });
  });
  $$('.shop-nav button').forEach((b) => b.addEventListener('click', () => show(now + +b.dataset.step)));

  const mode = () => { intro?.progress(1); gsap.killTweensOf(g); x0 = null; bays.forEach((b) => { b.classList.remove('next'); $('button', b).tabIndex = phone.matches ? -1 : 0; }); show(now); if (phone.matches) wait(); };
  mode(); phone.addEventListener('change', mode);
  new ResizeObserver(() => { if (phone.matches && !landing && !drag) { gsap.killTweensOf(g); aim(now + 1, 1); g.p = rest(); paint(); } }).observe(list);
  if (still) return;
  const strike = { keyframes: [{ opacity: 1, duration: 0.05 }, { opacity: 0.25, duration: 0.09 }, { opacity: 1, duration: 0.06 }, { opacity: 0.6, duration: 0.08 }, { opacity: 1, duration: 0.3 }], clearProps: 'opacity' };
  intro = gsap.timeline({ scrollTrigger: { trigger: list, start: 'top 78%', once: true }, onComplete: () => { intro = null; } });
  // phones: the lights strike. Wide screens: the bays roll up like workshop doors first.
  if (phone.matches) intro.fromTo([list, strip], { opacity: 0.12 }, { ...strike, stagger: 0.18 });
  else intro.fromTo(bays, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease: 'power3.out', stagger: 0.07, clearProps: 'clipPath' }, 0).fromTo($$('img', list), { opacity: 0.12 }, { ...strike, stagger: 0.07 }, 0.35);
}

/* ---------------- 1984 → 2026 ---------------- */
function years() {
  if (still) return;
  const sec = $('.years'), pin = $('.years-pin'), fresh = $('.yr--new'), edge = $('.yr-edge'), nums = $$('.yr-num'), s = { p: 0 };
  const draw = () => {
    const W = pin.clientWidth, H = pin.clientHeight, k = (H / 2) * 0.4722, q = gsap.utils.clamp(0, 1, (s.p - 0.12) / 0.74), x = W + k + 30 - q * (W + 2 * k + 60);
    fresh.style.clipPath = `polygon(${x + k}px 0, ${W + 2}px 0, ${W + 2}px 100%, ${x - k}px 100%)`;
    if (x - k > W) fresh.style.clipPath = 'polygon(0 0, 0 0, 0 0)';
    edge.style.transform = `translateX(${x}px) skewX(-25.28deg)`;
    sec.dataset.theme = q > 0.94 ? 'light' : 'dark'; if (themed === sec) $('.bar').dataset.on = sec.dataset.theme;
    const y = String(Math.round(1984 + 42 * q)); nums.forEach((n) => { if (n.textContent !== y) n.textContent = y; });
  };
  gsap.to(s, { p: 1, ease: 'none', onUpdate: draw, scrollTrigger: { trigger: pin, start: 'top top', end: () => `+=${innerHeight * 2.2}`, pin: true, scrub: 0.4, onRefresh: draw } });
  draw();
}

/* ---------------- the drive from the roundabout, from their own drone film ---------------- */
function route() {
  const cv = $('#route'), c = cv.getContext('2d'), list = $('.stops'), stops = $$('.stops li'), N = 51, s = { p: still ? 1 : 0 }, imgs = [];
  // [scroll, frame]: quick along the open road, slow at every place you have to recognise
  const road = [[0, 0], [0.05, 0.4], [0.13, 4], [0.37, 19.4], [0.5, 22.4], [0.62, 31], [0.78, 40], [0.81, 41], [0.875, 41.6], [0.915, 45], [0.955, 45.2], [0.99, 50], [1, 50]];
  const from = [0, 0.14, 0.39, 0.62, 0.885]; // where each direction takes over
  const frameAt = (p) => { const i = Math.max(1, road.findIndex((k) => k[0] >= p)), [a, x] = road[i - 1], [b, y] = road[i]; return x + ((y - x) * (p - a)) / (b - a); };
  // where the sign stands in the drone frames, in the 421x746 picture
  const sign = { 32: [233, 370], 33: [225, 384], 34: [189, 397], 35: [146, 415], 36: [140, 443], 37: [144, 461], 38: [136, 462], 39: [145, 510], 40: [189, 505] };
  const vx = 0.48, vy = 0.39, zoom = (i, t) => (i > 2 && i < 40 ? 1 + t * 0.1 : 1 + t * 0.03);
  const put = (im, z, a) => { if (!im?.complete || !im.naturalWidth) return false; const w = cv.width * z, h = cv.height * z; c.globalAlpha = a; c.drawImage(im, (cv.width - w) * vx, (cv.height - h) * vy, w, h); return true; };
  const spot = (el, x, y, on) => { el.style.left = `${(x / 421) * 100}%`; el.style.top = `${(y / 746) * 100}%`; el.classList.toggle('on', on); };
  const place = () => {
    const k = Math.max(0, from.findLastIndex((v) => s.p >= v)), end = from[k + 1] ?? 1, q = (s.p - from[k]) / (end - from[k]);
    stops.forEach((el, j) => { el.classList.toggle('on', still || j <= k); el.classList.toggle('now', still || j === k); });
    const y0 = stops[k].offsetTop, y1 = stops[k + 1]?.offsetTop ?? list.offsetHeight;
    list.style.setProperty('--go', `${still ? list.offsetHeight : y0 + (y1 - y0) * q}px`);
  };
  const draw = () => {
    const f = frameAt(s.p), i = Math.min(N - 1, Math.floor(f)), t = f - i, z = zoom(i, t);
    let j = i; while (j > 0 && !imgs[j]?.naturalWidth) j--;
    put(imgs[j], z, 1); if (t > 0 && i < N - 1) put(imgs[i + 1], 1, gsap.parseEase('power1.inOut')(gsap.utils.clamp(0, 1, (t - 0.3) / 0.7)));
    c.globalAlpha = 1;
    if (!still) {
      const a = sign[i], b = sign[i + 1] ?? a;
      if (a) { const m = gsap.utils.interpolate(a, b, t); spot($('#spot-sign'), m[0], m[1], f < 40.3); } else $('#spot-sign').classList.remove('on');
      spot($('#spot-door'), 168, 430, f > 44.6 && f < 45.7);
    }
    place();
  };
  new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; o.disconnect(); for (let i = still ? N - 1 : 0; i < N; i++) { const im = new Image(); im.onload = draw; im.src = `${import.meta.env.BASE_URL}img/rruga/${String(i).padStart(2, '0')}.webp`; imgs[i] = im; } }, { rootMargin: '150% 0px' }).observe(cv);
  onLang(place);
  // the map speaks the page's language; taking it out first keeps the change out of the back button
  onLang((l) => { const m = $('.map'), u = m.src.replace(/hl=\w+/, `hl=${l}`), next = m.nextSibling, box = m.parentNode; if (u !== m.src) { m.remove(); m.src = u; box.insertBefore(m, next); } });
  if (still) return draw();
  gsap.to(s, { p: 1, ease: 'none', onUpdate: draw, scrollTrigger: { trigger: '.route-track', start: 'top top', end: 'bottom bottom', scrub: 0.8 } });
}

/* ---------------- header picks up the wall it sits on ---------------- */
function header() {
  const bar = $('.bar');
  $$('[data-theme]').forEach((el) => ScrollTrigger.create({ trigger: el, start: 'top 34px', end: 'bottom 34px', onToggle: (t) => { if (t.isActive) { themed = el; bar.dataset.on = el.dataset.theme; } } }));
  ScrollTrigger.create({ trigger: '.hero', start: 'bottom 70%', onEnter: () => root.classList.add('past'), onLeaveBack: () => root.classList.remove('past') });
}

if (import.meta.env.DEV) Object.assign(window, { gsap, ScrollTrigger });
hero(); repair(); shop(); years(); route(); header();
document.fonts.ready.then(() => ScrollTrigger.refresh());
