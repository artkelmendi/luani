// Albanian is the page as written; English sits beside it in data-en and data-en-<attribute>.
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const root = document.documentElement, ATTRS = ['alt', 'aria-label', 'title', 'content'], SLANT = 0.4722;
const texts = [...document.querySelectorAll('[data-en]')].map((el) => ({ el, sq: el.innerHTML, en: el.dataset.en }));
const attrs = ATTRS.flatMap((a) => [...document.querySelectorAll(`[data-en-${a}]`)].map((el) => ({ el, a, sq: el.getAttribute(a), en: el.getAttribute(`data-en-${a}`) })));
const buttons = [...document.querySelectorAll('.lang button')], listeners = [];
let lang = 'sq', busy = false, wanted = 'sq';

export const onLang = (fn) => { listeners.push(fn); fn(lang); };

function apply(next) {
  lang = next; root.lang = next;
  texts.forEach((t) => { t.el.innerHTML = t[next]; });
  attrs.forEach((t) => t.el.setAttribute(t.a, t[next]));
  buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === next));
  listeners.forEach((fn) => fn(next));
}

// text lengths change the page height, so hold on to the section being read
function swap(next) {
  const secs = [...document.querySelectorAll('main > section, .foot')], y = scrollY;
  const top = (s) => s.getBoundingClientRect().top + scrollY, at = secs.filter((s) => top(s) <= y + 1).pop() ?? secs[0], off = y - top(at);
  apply(next); ScrollTrigger.refresh();
  scrollTo({ top: top(at) + off, behavior: 'instant' }); ScrollTrigger.update();
}

// the workshop light crosses the screen; the new language is what it leaves behind
async function change(next) {
  wanted = next; if (next === lang || busy) return;
  try { localStorage.setItem('gjuha', next); } catch {}
  if (root.classList.contains('still') || !document.startViewTransition || document.hidden) return swap(next);
  busy = true; root.classList.add('sweeping');
  const vt = document.startViewTransition(() => swap(next));
  try {
    await vt.ready;
    const W = innerWidth, H = innerHeight, k = (H / 2) * SLANT, len = Math.hypot(H, H * SLANT) + 160, a = -k - 60, b = W + k + 60;
    const edge = (x) => `polygon(${-3 * k - 200}px 0px, ${x + k}px 0px, ${x - k}px ${H}px, ${-3 * k - 200}px ${H}px)`;
    const tube = (x) => `translate(${x - 4}px, ${H / 2 - len / 2}px) rotate(${Math.atan(SLANT)}rad)`;
    const t = { duration: Math.min(1250, 750 + W * 0.35), easing: 'cubic-bezier(.6, .05, .25, 1)', fill: 'both' };
    root.animate({ clipPath: [edge(a), edge(b)] }, { ...t, pseudoElement: '::view-transition-new(root)' });
    root.animate({ transform: [tube(a), tube(b)], width: ['8px', '8px'], height: [`${len}px`, `${len}px`] }, { ...t, pseudoElement: '::view-transition-group(sweep)' });
  } catch {}
  await vt.finished.catch(() => {});
  root.classList.remove('sweeping'); busy = false; change(wanted); // a click during the sweep still counts
}

buttons.forEach((b) => b.addEventListener('click', () => change(b.dataset.lang)));
let saved = null; try { saved = localStorage.getItem('gjuha'); } catch {}
const asked = new URLSearchParams(location.search).get('lang') ?? saved;
if (asked === 'en') apply('en');
