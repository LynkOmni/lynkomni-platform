/** A press is never lost. When the screen is drawn again while a mouse button or a pen is down (an answer that arrives, a box that is left), the pressed button is replaced by its own copy and the browser drops the click; Firefox does so most. The same button that stands there now gets it, once; and when the page moved a little under a hand that kept still, the same button beside it. When only something else is there, or the hand went elsewhere, nothing is pressed for the person. A finger needs no help: its tap is placed when it lifts. */
const PRESS = "button, a, summary, [data-act]", same = (e: HTMLElement): string => [e.tagName, e.id, ...Object.entries(e.dataset).sort().map((x) => x.join("=")), e.getAttribute("href") ?? "", (e.querySelector?.(":scope > b, :scope > span > b")?.textContent ?? e.textContent ?? "").replace(/\s+/g, " ").trim()].join("|");
/* a row with a title and a line under it is the same row when that line has just been filled in */
export function keepPresses(doc: Document): void {
  let was: HTMLElement | null = null, sign = "", owed: HTMLElement | null = null, x = 0, y = 0; const near = (n: EventTarget | Element | null): HTMLElement | null => (n as Element | null)?.closest?.<HTMLElement>(PRESS) ?? null, fits = (b: HTMLElement | null): b is HTMLElement => !!b && !(b as HTMLButtonElement).disabled && same(b) === sign;
  const now = (px: number, py: number): HTMLElement | null => { const here = near(doc.elementFromPoint(px, py)); if (fits(here)) return here; if (Math.hypot(px - x, py - y) > 4) return null; const l = [...doc.querySelectorAll<HTMLElement>(PRESS)].filter(fits); return l.length === 1 ? l[0]! : null; };
  doc.addEventListener("pointerdown", (e) => { was = e.isPrimary && e.button === 0 && e.pointerType !== "touch" ? near(e.target) : null; sign = was ? same(was) : ""; owed = null; x = e.clientX; y = e.clientY; }, true);
  doc.addEventListener("pointercancel", () => { was = null; }, true);
  doc.addEventListener("pointerup", (e) => {
    const old = was; was = null; if (!old || old.isConnected) return; const { clientX: px, clientY: py } = e; owed = now(px, py); if (!owed) return;
    setTimeout(() => { let b = owed; owed = null; if (b && !b.isConnected) b = now(px, py); b?.click(); });                    // it may have been drawn once more in between
  }, true);
  doc.addEventListener("click", (e) => { if (!owed) return; if (owed.contains(e.target as Node)) owed = null; else { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // the browser's own click for this press: the right button got it, or it fell on what lies behind
}
if (typeof document !== "undefined") keepPresses(document);
