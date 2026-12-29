/** Where the reader is after a page is drawn again (section 8, task HTL-12; WCAG 2.4.3). A redraw replaces the button that was pressed, and the place of a keyboard or a screen reader would be lost: a
 *  person who cannot see would hear nothing and start again from the top. So the place goes back to the same control when it is still there, and to the page's first heading when a new page came, which a
 *  screen reader then reads out. Only for who works with keys or a screen reader: nothing moves for a mouse or a finger. Every page runs it through ts/src/names.ts watchNames. */
const FB_HEADS = "h1, h2, [role=heading]";
const fbWord = (e: Element | null | undefined): string => (e?.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
/** The part that was drawn again: the device's screen, an open pop-up, or the page. */
const fbBox = (el: Element): string => { const b = el.closest("[role=dialog][id], #screen, main[id]"); return b ? `#${CSS.escape(b.id)}` : "body"; };

export function watchFocus(root: Element): () => void {
  const doc = root.ownerDocument, view = doc.defaultView as (Window & typeof globalThis) | null; if (!view?.MutationObserver || !doc.addEventListener) return () => undefined;
  let last: HTMLElement | null = null, box = "body", head = "", keys = false, due = false;
  const headOf = (): HTMLElement | null => [...((doc.querySelector(box) ?? root).querySelectorAll<HTMLElement>(FB_HEADS))].find((h) => h.getClientRects().length > 0 && !h.classList.contains("sr") && fbWord(h) !== "") ?? null;
  const same = (el: HTMLElement): HTMLElement | null => {
    const at = doc.querySelector(box) ?? root, by = (a: string): HTMLElement | null => { const v = el.getAttribute(a); return v ? at.querySelector<HTMLElement>(`[${a}="${CSS.escape(v)}"]`) : null; };
    // the choices of one question share a name: the place goes back to the choice itself
    const one = (x: HTMLElement): HTMLElement | null => { const i = x as HTMLInputElement; return i.type === "radio" && i.name ? at.querySelector<HTMLElement>(`input[type="radio"][name="${CSS.escape(i.name)}"][value="${CSS.escape(i.value)}"]`) : null; };
    const l = (el.id ? doc.getElementById(el.id) : null) ?? by("data-act") ?? one(el) ?? by("data-in"); return l && l.getClientRects().length > 0 && !(l as HTMLButtonElement).disabled ? l : null;
  };
  const back = (): void => {
    due = false; const now = doc.activeElement; if (!last || last.isConnected || !keys || (now && now !== doc.body)) return;
    const h = headOf(), was = same(last); if (was && fbWord(h) === head) { was.focus({ preventScroll: true }); return; } if (!h) { was?.focus(); return; }
    if (!h.hasAttribute("tabindex")) { h.tabIndex = -1; h.style.outline = "none"; } h.focus({ preventScroll: fbWord(h) === head });
  };
  const seen = (e: Event): void => { const el = e.target as HTMLElement | null; if (!el || el === doc.body || !el.closest) return; last = el; box = fbBox(el); head = fbWord(headOf()); };
  const key = (): void => { keys = true; }, point = (): void => { keys = false; }, click = (e: MouseEvent): void => { if (e.isTrusted && e.detail === 0) { keys = true; } };       // a screen reader presses without a pointer
  doc.addEventListener("focusin", seen, true); doc.addEventListener("keydown", key, true); doc.addEventListener("pointerdown", point, true); doc.addEventListener("click", click, true);
  const mo = new view.MutationObserver(() => { if (due || !last || last.isConnected || !keys) return; due = true; view.setTimeout(back, 0); }); mo.observe(root, { childList: true, subtree: true });
  return () => { mo.disconnect(); doc.removeEventListener("focusin", seen, true); doc.removeEventListener("keydown", key, true); doc.removeEventListener("pointerdown", point, true); doc.removeEventListener("click", click, true); };
}
