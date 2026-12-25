/** Every demo page keeps its links in the page (section 4 step D2b, found by the fit guard's raw-word walk on CI): a link the
 *  screen handles itself carries data-act, so the browser never follows its href (a real address kept for hosted pages, screen
 *  readers and "open in new tab"); the screen's own click handler still runs. Added to every emulator by web/build.mjs. */
export function keepLinksInPage(doc: Document): void {
  doc.addEventListener("click", (e) => {
    const t = e.target as Element | null;
    const a = t && typeof t.closest === "function" ? t.closest("a[data-act]") : null;
    if (a && !(e as MouseEvent).ctrlKey && !(e as MouseEvent).metaKey && !(e as MouseEvent).shiftKey) e.preventDefault();
  }, true);
}
/** A press is never lost (found by GitHub's screen check, 25 December 2026): when the page is drawn again while a mouse button or pen is
 *  down (a message that goes by itself, an answer that arrives), the browser drops the click, because the pressed button was replaced.
 *  The button that stands there now, with the same act, gets it, once. A finger needs no help: its tap is placed when it lifts. */
export function keepPresses(doc: Document): void {
  let el: Element | null = null, owed: HTMLElement | null = null;
  const act = (n: Element | null): Element | null => n?.closest?.("[data-act]") ?? null;
  doc.addEventListener("pointerdown", (e) => { el = e.isPrimary && e.button === 0 && e.pointerType !== "touch" ? act(e.target as Element | null) : null; owed = null; }, true);
  doc.addEventListener("pointercancel", () => { el = null; }, true);
  doc.addEventListener("pointerup", (e) => {
    const was = el; el = null; if (!was || was.isConnected) return;
    const now = act(doc.elementFromPoint(e.clientX, e.clientY)) as HTMLElement | null;
    if (!now || now.tagName !== was.tagName || now.dataset["act"] !== (was as HTMLElement).dataset["act"]) return;   // something else stands there now: nothing is pressed for the person
    owed = now; setTimeout(() => { const b = owed; owed = null; if (b?.isConnected) b.click(); });
  }, true);
  doc.addEventListener("click", (e) => {                                  // the browser's own click for this press: the right button got it, or it fell on whatever lies behind
    if (!owed) return;
    if (owed.contains(e.target as Node)) owed = null; else { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}
if (typeof document !== "undefined") { keepPresses(document); keepLinksInPage(document); }
