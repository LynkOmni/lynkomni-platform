/** Puts LynkQuery's page on a screen for every host (Business app, a browser, the emulator): the reading place, the menu and the control in use
 *  stay where they were, and what happened is said to whoever listens to the screen instead of looking at it. */
import type { QueryView } from "./queryview.js";

interface QpFocus { act: string | undefined; id: string; card: string; at: number; from: number | null; to: number | null }
const CAN = "button:not([disabled]), input, select, textarea, a[href]";

export class QyPut {
  private shown = ""; private said = "";
  /** say: one quiet part of the page that is never drawn again; a part drawn anew is not read out by every screen reader. */
  constructor(private say: () => HTMLElement | null) {}

  private where(el: HTMLElement): QpFocus | null {
    const a = document.activeElement as HTMLElement | null; if (!a || !el.contains(a)) return null; const card = a.closest(".qv-card"), i = a as HTMLInputElement; let from: number | null = null, to: number | null = null;
    try { from = i.selectionStart; to = i.selectionEnd; } catch { /* a control without a caret */ }
    return { act: a.dataset["qy"], id: a.id, card: card?.querySelector("h2")?.textContent ?? "", at: card ? [...card.querySelectorAll(CAN)].indexOf(a) : -1, from, to };
  }
  /** The same control; when it is gone, such as a fix that was just approved, the next one of its card; at last the card's title. Never the start of the page. */
  private back(el: HTMLElement, w: QpFocus): void {
    const same = w.act !== undefined ? [...el.querySelectorAll<HTMLElement>("[data-qy]")].find((x) => x.dataset["qy"] === w.act && !x.hasAttribute("disabled")) : w.id ? el.querySelector<HTMLElement>(`[id="${w.id}"]`) : null;
    if (same) { same.focus({ preventScroll: true }); if (w.from !== null) try { (same as HTMLInputElement).setSelectionRange(w.from, w.to); } catch { /* no caret here */ } return; }
    const cards = [...el.querySelectorAll<HTMLElement>(".qv-card")], card = cards.find((x) => x.querySelector("h2")?.textContent === w.card), l = card ? [...card.querySelectorAll<HTMLElement>(CAN)] : [], next = l[Math.min(w.at, l.length - 1)], title = card?.querySelector("h2") ?? el.querySelector<HTMLElement>("h1, [role=heading]");
    if (next) next.focus({ preventScroll: true }); else if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }
  put(el: HTMLElement, v: QueryView): void {
    const menu = el.querySelector(".qv-nav")?.scrollLeft ?? 0, fresh = this.shown !== v.page, down = fresh ? 0 : el.querySelector(".qscroll")?.scrollTop ?? 0, w = this.where(el), told = fresh ? [] : [...el.querySelectorAll("details")].filter((x) => x.open).map((x) => x.querySelector("summary")?.textContent), first = !this.shown;
    el.innerHTML = `<div class="qscroll" data-wait-area data-shape="list">${v.draw()}</div>`; this.shown = v.page;
    for (const x of el.querySelectorAll("details")) if (told.includes(x.querySelector("summary")?.textContent)) x.open = true; const nav = el.querySelector<HTMLElement>(".qv-nav"), now = nav?.querySelector<HTMLElement>("[aria-current]"), box = el.querySelector<HTMLElement>(".qscroll");
    if (nav && now) { nav.scrollLeft = menu; const n = nav.getBoundingClientRect(), x = now.getBoundingClientRect(); if (x.left < n.left) nav.scrollLeft += x.left - n.left - 12; else if (x.right > n.right) nav.scrollLeft += x.right - n.right + 12; }
    if (box) box.scrollTop = down; if (w) this.back(el, w);
    const text = v.note?.text ?? "", what = text || (fresh && !first ? now?.textContent ?? "" : ""), place = this.say(); if (place && what && (what !== this.said || w)) place.textContent = what === place.textContent ? `${what}\u00a0` : what; this.said = text;
  }
}
