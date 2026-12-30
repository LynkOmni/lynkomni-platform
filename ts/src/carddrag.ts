/** Dragging a card with the mouse from one column to another (LynkProj's board). It only presses what a button does: the column says its
 *  act (data-drop), the card its id (data-drag), and the page's own act runs with the same checks. Every card keeps its buttons. */
export function wireCardDrag(root: HTMLElement, act: (a: string) => void): void {
  let id = "", over: HTMLElement | null = null;
  const col = (e: Event): HTMLElement | null => (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-drop]") ?? null, light = (el: HTMLElement | null): void => { over?.classList.remove("tv-over"); over = el; over?.classList.add("tv-over"); };
  root.addEventListener("dragstart", (e) => { const c = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-drag]"); id = c?.dataset["drag"] ?? ""; if (id) e.dataTransfer?.setData("text/plain", c!.textContent?.trim().slice(0, 80) ?? ""); });
  root.addEventListener("dragover", (e) => { const c = id ? col(e) : null; if (c) e.preventDefault(); if (c !== over) light(c); });
  root.addEventListener("drop", (e) => { const c = id ? col(e) : null, x = id; id = ""; light(null); if (c && x) { e.preventDefault(); act(`${c.dataset["drop"]}:${x}`); } });
  root.addEventListener("dragend", () => { id = ""; light(null); });
}
