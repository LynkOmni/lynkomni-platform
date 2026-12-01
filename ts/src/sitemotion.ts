/**
 * Movement on the website (build section 5; catalog/site.v1.json design "rich but calm"). Pages from ts/src/site.ts are complete and
 * readable without this file; it only adds movement where the visitor allows it: sections reveal as they come into view, counters
 * count up to the register's number, the group slider moves by its buttons and keys, and a product's walkthrough changes device by
 * itself until the visitor takes over. Under reduced motion and in Lite mode everything is shown still at once and nothing plays.
 * Nothing waits for an animation: every link and button works from the first moment.
 */
export interface MotionHost { root: HTMLElement; scroller: HTMLElement; still: () => boolean; locale: () => string; onDemoTick?: () => void;
  /** The same page drawn again (a choice on it changed): everything already seen stays shown, with no second reveal. */
  again?: boolean }

/** True when the visitor (or the device's own setting) asks for less movement. */
export function prefersStill(): boolean {
  try { return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}
function countUp(el: HTMLElement, locale: string): void {
  const end = Number(el.dataset["count"] ?? "0"); if (!end) return;
  const fmt = (n: number): string => { try { return new Intl.NumberFormat(locale).format(n); } catch { return String(n); } };
  const t0 = performance.now(), ms = 1200;
  const step = (now: number): void => { const k = Math.min(1, (now - t0) / ms); el.textContent = fmt(Math.round(end * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
/** The label that pops up beside a product mark in the network ("Linking everything"): the Lynk name and its plain word, shown while
 *  the mark is pointed at or focused, and on a touch screen after the first tap (the second tap opens the product). One label for
 *  the whole network, placed inside it on the side facing its centre, so it never leaves the network or covers another label. While
 *  it shows, the rings stay still (class ws-tipping). Returns a function that removes every listener. */
export function wireNetTips(root: HTMLElement): () => void {
  const offs: (() => void)[] = [];
  root.querySelectorAll<HTMLElement>(".ws-net").forEach((net) => {
    const tip = net.querySelector<HTMLElement>(".ws-ntip"); if (!tip) return;
    let shownFor: HTMLElement | null = null, tapped: HTMLElement | null = null, touch = false;   // tapped: shown by a first tap
    const hide = (): void => { tip.hidden = true; shownFor = null; tapped = null; net.classList.remove("ws-tipping"); };
    const show = (a: HTMLElement): void => {
      const name = tip.querySelector("strong"), plain = tip.querySelector("span");
      if (name) name.textContent = a.dataset["tipName"] ?? ""; if (plain) plain.textContent = a.dataset["tipPlain"] ?? "";
      net.classList.add("ws-tipping"); tip.hidden = false; shownFor = a;
      const n = net.getBoundingClientRect(), m = a.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 8, edge = 4;
      const cx = m.left + m.width / 2 - n.left, cy = m.top + m.height / 2 - n.top;
      const below = cy < n.height / 2;                                  // the side facing the centre
      const x = Math.min(Math.max(cx - w / 2, edge), Math.max(edge, n.width - w - edge));
      const y = below ? cy + m.height / 2 + gap : cy - m.height / 2 - gap - h;
      tip.style.left = `${Math.round(x)}px`; tip.style.top = `${Math.round(Math.min(Math.max(y, edge), Math.max(edge, n.height - h - edge)))}px`;
      tip.classList.toggle("below", below);
    };
    const linkOf = (e: Event): HTMLElement | null => (e.target as HTMLElement).closest<HTMLElement>(".ws-nlink");
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, capture = false): void => {
      net.addEventListener(type, fn as EventListener, capture); offs.push(() => net.removeEventListener(type, fn as EventListener, capture));
    };
    on("pointerdown", (e) => { touch = e.pointerType === "touch" || e.pointerType === "pen"; });
    on("pointerover", (e) => { if (e.pointerType !== "mouse") return; const a = linkOf(e); if (a && a !== shownFor) show(a); });
    on("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
    on("focusin", (e) => { const a = linkOf(e); if (a && a !== shownFor) { tapped = null; show(a); } });
    on("focusout", (e) => { if (!net.contains(e.relatedTarget as Node | null)) hide(); });
    on("keydown", (e) => { if (e.key === "Escape" && shownFor) { e.stopPropagation(); hide(); } });
    on("click", (e) => {                                                // on a touch screen the first tap shows the name, the second opens it
      const a = linkOf(e); if (!a || !touch) return;
      if (tapped !== a) { e.preventDefault(); e.stopPropagation(); show(a); tapped = a; }   // focus on the press may already show it
    }, true);
    const away = (e: Event): void => { if (shownFor && !net.contains(e.target as Node)) hide(); };
    document.addEventListener("pointerdown", away, true); offs.push(() => document.removeEventListener("pointerdown", away, true));
    const scrolled = (): void => { if (shownFor) hide(); };
    document.addEventListener("scroll", scrolled, true); offs.push(() => document.removeEventListener("scroll", scrolled, true));
  });
  return () => offs.forEach((off) => off());
}
/** Wires one drawn page. Returns a function that stops everything (call it before the next draw). */
export function wireSiteMotion(h: MotionHost): () => void {
  const still = h.still() || prefersStill();
  h.root.classList.toggle("ws-still", still);
  const items = Array.from(h.root.querySelectorAll<HTMLElement>(".ws-reveal"));
  let io: IntersectionObserver | null = null;
  if (still || h.again || typeof IntersectionObserver !== "function") items.forEach((el) => el.classList.add("in"));
  else {
    io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) {
        const el = e.target as HTMLElement; el.classList.add("in");
        el.querySelectorAll<HTMLElement>("[data-count]").forEach((c) => countUp(c, h.locale()));
        io?.unobserve(el);
      }
    }, { root: h.scroller, threshold: 0, rootMargin: "0px 0px -8% 0px" });
    items.forEach((el) => io?.observe(el));
  }
  const timer = !still && h.onDemoTick && h.root.querySelector(".ws-demo.auto") ? window.setInterval(() => {   // the walkthrough rests while the visitor is on it or the page is not shown
    const demo = h.root.querySelector(".ws-demo.auto");
    if (document.hidden || !demo || demo.matches(":hover, :focus-within")) return;
    h.onDemoTick?.();
  }, 3500) : 0;
  const tips = wireNetTips(h.root);
  return () => { io?.disconnect(); if (timer) window.clearInterval(timer); tips(); };
}
