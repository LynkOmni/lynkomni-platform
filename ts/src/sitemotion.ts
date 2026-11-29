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
  const onClick = (e: Event): void => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act^="site:slide:"]'); if (!b) return;
    const s = h.root.querySelector<HTMLElement>("[data-slider]"); if (!s) return;
    const dir = Number(b.dataset["act"]?.split(":")[2] ?? "1") * (getComputedStyle(s).direction === "rtl" ? -1 : 1);
    s.scrollBy({ left: dir * Math.max(240, s.clientWidth * 0.8), behavior: still ? "auto" : "smooth" });
  };
  h.root.addEventListener("click", onClick);
  const timer = !still && h.onDemoTick && h.root.querySelector(".ws-demo.auto") ? window.setInterval(() => {   // the walkthrough rests while the visitor is on it or the page is not shown
    const demo = h.root.querySelector(".ws-demo.auto");
    if (document.hidden || !demo || demo.matches(":hover, :focus-within")) return;
    h.onDemoTick?.();
  }, 3500) : 0;
  return () => { io?.disconnect(); h.root.removeEventListener("click", onClick); if (timer) window.clearInterval(timer); };
}
