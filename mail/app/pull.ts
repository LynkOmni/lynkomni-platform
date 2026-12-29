/** What a finger expects on a phone: a panel that came up from the bottom is pulled down to close it, and the list is pulled down to look for new email.
 *  Nothing here is the only way: a tap beside the panel, Back and Escape close it too, and new email also comes by itself. */
export interface PullHost { phone: () => boolean; close: () => void; fresh: () => Promise<unknown>; icon: () => string; say: () => string }
const FAR = 72, STILL = 8;
/** A list, a picture or a slider inside the panel keeps its own movement, until it stands at its top. */
const atTop = (from: HTMLElement, card: HTMLElement): boolean => { for (let e: HTMLElement | null = from; e; e = e.parentElement) { if (e.scrollTop > 0) return false; if (e === card) return true; } return true; };
export function wirePulls(root: HTMLElement, h: PullHost): void {
  let card: HTMLElement | null = null, rows: HTMLElement | null = null, disc: HTMLElement | null = null, x = 0, y = 0, at = 0, dy = 0, on = false, busy = false;
  const back = (): HTMLElement | null => card?.parentElement?.querySelector<HTMLElement>(":scope > .shut") ?? null;
  const start = (to: HTMLElement, cx: number, cy: number): void => {
    card = rows = null; on = false; dy = 0; x = cx; y = cy; at = Date.now(); if (!h.phone() || to.closest("input[type=range], textarea, [contenteditable], .crop, .lo-pop, .lf-ccpop, canvas")) return;
    const c = to.closest<HTMLElement>(".pop > .menu, .pop > .holds"), l = to.closest<HTMLElement>(".list .rows"); if (c && atTop(to, c)) card = c; else if (l && l.scrollTop <= 0 && !busy) rows = l;
  };
  /** True while the finger is ours, so the page under it stays still. */
  const move = (cx: number, cy: number): boolean => {
    if (!card && !rows) return false; dy = cy - y; if (!on) { if (Math.abs(cx - x) > STILL && Math.abs(cx - x) >= Math.abs(dy) || dy < -STILL) { card = rows = null; return false; } if (dy < STILL) return false; on = true; card?.classList.add("pulled"); }
    if (card) { card.style.transform = `translateY(${Math.max(0, dy)}px)`; const b = back(); if (b) b.style.opacity = String(Math.max(0.2, 1 - Math.max(0, dy) / card.offsetHeight)); }
    else { if (!disc) { disc = document.createElement("div"); disc.className = "renew"; disc.setAttribute("aria-hidden", "true"); disc.innerHTML = h.icon(); rows!.parentElement!.append(disc); disc.style.top = `${rows!.offsetTop}px`; } const d = Math.min(Math.max(0, dy) / 2, FAR); disc.style.transform = `translateY(${d - 44}px) rotate(${d * 3}deg)`; disc.classList.toggle("far", d >= FAR * 0.8); }
    return true;
  };
  const end = (off = false): void => {
    const c = card, d = disc, was = on; card = rows = null; on = false; if (!was) return;
    if (c) { const b = c.parentElement?.querySelector<HTMLElement>(":scope > .shut"), fast = dy > 40 && dy / Math.max(1, Date.now() - at) > 0.6; c.classList.remove("pulled"); if (!off && (fast || dy > Math.min(140, c.offsetHeight / 3))) { h.close(); if (!c.isConnected) return; } c.style.transform = ""; if (b) b.style.opacity = ""; return; }
    if (!d) return; const gone = (): void => { d.remove(); if (disc === d) disc = null; busy = false; }; if (off || !d.classList.contains("far")) { gone(); return; }
    busy = true; d.style.transform = ""; d.classList.add("on"); d.removeAttribute("aria-hidden"); d.setAttribute("role", "status"); d.setAttribute("aria-label", h.say()); void Promise.all([h.fresh().catch(() => 0), new Promise((r) => setTimeout(r, 600))]).then(gone);
  };
  root.addEventListener("touchstart", (e) => { if (e.touches.length === 1) start(e.target as HTMLElement, e.touches[0]!.clientX, e.touches[0]!.clientY); else end(true); }, { passive: true });
  root.addEventListener("touchmove", (e) => { const t = e.touches[0]!; if (move(t.clientX, t.clientY) && e.cancelable) e.preventDefault(); }, { passive: false });
  root.addEventListener("touchend", () => end()); root.addEventListener("touchcancel", () => end(true));
  /* A mouse or a pen takes the panel by its handle only, so that text and fields inside it still work as they always do. */
  let mouse = false; root.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" || e.button) return; const c = (e.target as HTMLElement).closest<HTMLElement>(".pop > .menu, .pop > .holds"); if (!c || e.clientY - c.getBoundingClientRect().top > 24) return; start(e.target as HTMLElement, e.clientX, e.clientY); mouse = !!card; });
  addEventListener("pointermove", (e) => { if (mouse && move(e.clientX, e.clientY)) e.preventDefault(); }); addEventListener("pointerup", () => { if (mouse) { mouse = false; end(); } }); addEventListener("pointercancel", () => { if (mouse) { mouse = false; end(true); } });
}
