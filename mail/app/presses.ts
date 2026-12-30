/** A press is never lost. When the screen is drawn again while a mouse button or a pen is down (an answer that arrives, a box that is left), the pressed button is replaced by its own copy and the browser drops the click; Firefox does so most. The same button that stands there now gets it, once. When something else stands there, nothing is pressed for the person. A finger needs no help: its tap is placed when it lifts. */
const PRESS = "button, a, summary, [data-act]", same = (e: HTMLElement): string => [e.tagName, e.id, ...Object.entries(e.dataset).sort().map((x) => x.join("=")), e.getAttribute("href") ?? "", (e.textContent ?? "").replace(/\s+/g, " ").trim()].join("|");
export function keepPresses(doc: Document): void {
  let was: HTMLElement | null = null, sign = "", owed: HTMLElement | null = null; const near = (n: EventTarget | Element | null): HTMLElement | null => (n as Element | null)?.closest?.<HTMLElement>(PRESS) ?? null;
  doc.addEventListener("pointerdown", (e) => { was = e.isPrimary && e.button === 0 && e.pointerType !== "touch" ? near(e.target) : null; sign = was ? same(was) : ""; owed = null; }, true);
  doc.addEventListener("pointercancel", () => { was = null; }, true);
  doc.addEventListener("pointerup", (e) => {
    const old = was; was = null; if (!old || old.isConnected) return;
    const now = near(doc.elementFromPoint(e.clientX, e.clientY)); if (!now || (now as HTMLButtonElement).disabled || same(now) !== sign) return;
    owed = now; setTimeout(() => { const b = owed; owed = null; if (b?.isConnected) b.click(); });
  }, true);
  doc.addEventListener("click", (e) => { if (!owed) return; if (owed.contains(e.target as Node)) owed = null; else { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // the browser's own click for this press: the right button got it, or it fell on what lies behind
}
if (typeof document !== "undefined") keepPresses(document);
