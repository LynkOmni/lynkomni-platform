/** Puts LynkQuery's page on a screen for every host (Business app, a browser, the emulator): the reading place, the menu and the control in use
 *  stay where they were, and what happened is said to whoever listens to the screen instead of looking at it. */
import { noticeHtml } from "./errorbox.js";
import { sendMarks } from "./sendcheck.js";
import type { QueryView } from "./queryview.js";

/** READY TO SEND: each button that sends, with the boxes it cannot do without. What each means is the engine's own rule; this only says it before. */
const QP_SENDS: Record<string, string> = { ask: "ask", boardkeep: "boname", lookonce: "lookurl", wish: "wishurl", daily: "dypage", watching: "wtnum", yrule: "yltag", datago: "jdpage", mark: "nttext", notepage: "pgnote", rule: "rlwords", bunch: "bnname bnin", viewkeep: "vwname_", sharelink: "snname", looks: "vstitle", plandone: "wppage", pagedata: "jdname", mayread: "mrfile", asidego: "sawhy", keepsheet: "rpfor", read: "html", sum: "budget sales", mckeep: "mcword mckinds", mcread: "mcfrom", result: "lrclicks lrcost lrorders", themes: "reviews", ideas: "idseed", table: "tbin", plan: "ppfrom", text: "mytext", passnew: "txname mytext", remark: "rmtext", tag: "tglabel", clean: "words", near: "nearword", hand: "hpplace", rival: "rival", watch: "watch", letters: "ltto lttext", links: "lkrows", ai: "aimost", look: "look_", tone: "tnword", qadd: "aiq", nadd: "ainame", note: "anwho anq", listing: "listing", fact: "fcname fcval", copied: "cpa cpb", mv: "mvold mvnew", pv: "pva pvb", ss: "ssin", site: "site", follow: "follow", limit: "limit", history: "hstool hsrows", rows: "rows", client: "client", siteout: "lvsite" };
/** What cannot be brought back is asked once more. */
const QP_FOR_GOOD = new Set(["gtend", "gend", "lgend", "historyout", "linksout", "clout", "passend"]);

interface QpFocus { act: string | undefined; id: string; card: string; at: number; from: number | null; to: number | null }
const CAN = "button:not([disabled]), input, select, textarea, a[href]";

export class QyPut {
  private shown = ""; private said = "";
  /** say: one quiet part of the page that is never drawn again; a part drawn anew is not read out by every screen reader. */
  constructor(private say: () => HTMLElement | null, private t?: (k: string, v?: Record<string, string | number>) => string) {}

  private where(el: HTMLElement): QpFocus | null {
    const a = document.activeElement as HTMLElement | null; if (!a || !el.contains(a)) return null; const card = a.closest(".qv-card"), i = a as HTMLInputElement; let from: number | null = null, to: number | null = null;
    try { from = i.selectionStart; to = i.selectionEnd; } catch { /* a control without a caret */ }
    return { act: a.dataset["qy"], id: a.id, card: card?.querySelector("h2")?.textContent ?? "", at: card ? [...card.querySelectorAll(CAN)].indexOf(a) : -1, from, to };
  }
  /** The same control; when it is gone, such as a fix that was just approved, the next one of its card that is not folded away; at last the card's title. Never the start of the page. */
  private back(el: HTMLElement, w: QpFocus): void {
    const same = w.act !== undefined ? [...el.querySelectorAll<HTMLElement>("[data-qy]")].find((x) => x.dataset["qy"] === w.act && !x.hasAttribute("disabled")) : w.id ? el.querySelector<HTMLElement>(`[id="${w.id}"]`) : null;
    if (same) { same.focus({ preventScroll: true }); if (w.from !== null) try { (same as HTMLInputElement).setSelectionRange(w.from, w.to); } catch { /* no caret here */ } return; }
    const cards = [...el.querySelectorAll<HTMLElement>(".qv-card")], card = cards.find((x) => x.querySelector("h2")?.textContent === w.card), l = card ? [...card.querySelectorAll<HTMLElement>(CAN)] : [], open = (x: HTMLElement): boolean => !x.closest("details:not([open])"), next = l.slice(Math.max(0, w.at)).find(open) ?? l.filter(open).pop(), title = card?.querySelector("h2") ?? el.querySelector<HTMLElement>("h1, [role=heading]");
    if (next) next.focus({ preventScroll: true }); else if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }
  /** What is required is said beforehand, what cannot be undone is asked once more, and a message stands beside the button it belongs to. */
  private ready(el: HTMLElement, v: QueryView): HTMLElement | undefined {
    const t = this.t; if (!t) return undefined; const all = [...el.querySelectorAll<HTMLButtonElement>("button[data-qy]")], of = (b: HTMLElement): string => b.dataset["qy"] ?? "", row = (b: HTMLElement, x: HTMLElement): void => { const r = b.closest(".qv-row"), l = b.closest(".qv-acts"); if (r) r.append(x); else (l ?? b).before(x); };
    for (const b of all) {
      const k = of(b).split(":")[0]!, must = of(b).startsWith("ask:") ? undefined : QP_SENDS[k], form = b.closest<HTMLElement>(".qv-fix, .qv-form, .qv-card"); if (!must || !form) continue;
      for (const id of must.split(" ")) { const f = form.querySelector<HTMLElement>(id.endsWith("_") ? `[id^="qin-${id}"]` : `#qin-${id}`); if (f) { f.dataset["must"] = ""; form.dataset["form"] = ""; b.dataset["send"] = ""; b.id = `qs-${of(b).replace(/\W/g, "-")}`; } }
    }
    for (const b of all) if (b.dataset["send"] !== undefined && !b.parentElement?.classList.contains("qv-acts")) { const r = document.createElement("div"); r.className = "qv-acts"; b.replaceWith(r); r.append(b); }   // the list of what is missing stands above the button's own row
    sendMarks(el, t);
    for (const b of all) if (QP_FOR_GOOD.has(of(b).split(":")[0]!)) {
      const act = of(b); if (v.sure !== act) { b.dataset["qy"] = `sure:${act}`; continue; }
      const name = (b.getAttribute("aria-label") ?? "").split(": ").slice(1).join(": ") || b.closest(".qv-card")?.querySelector("h2")?.textContent || "", box = document.createElement("div"), p = document.createElement("p"), no = document.createElement("button");
      box.className = "qv-sure"; box.setAttribute("role", "group"); p.textContent = t("qy_sure", { name }); no.type = "button"; no.className = "qv-btn soft"; no.dataset["qy"] = "sure:"; no.textContent = t("qy_an_n"); row(b, box); b.classList.replace("soft", "main"); box.append(p, b, no);
    }
    const note = el.querySelector<HTMLElement>(".qv > .qv-note"), b = v.last && v.note ? all.find((x) => of(x) === v.last && x.closest("#qv-page")) : undefined; if (!note || !v.note) return undefined;
    const box = document.createElement("div"); box.className = "qv-said"; box.innerHTML = noticeHtml(t, v.note.ok ? { level: "success", text: v.note.text } : { level: "error", text: v.note.text, how: "" });
    if (b) { note.remove(); row(b, box); } else note.replaceWith(box);
    if (v.note.ok || !b) return undefined;
    const boxes = [...(b.closest(".qv-fix, .qv-form, .qv-card")?.querySelectorAll<HTMLElement>("input:not([type=file]), textarea") ?? [])].filter((x) => !b.dataset["send"] || x.dataset["must"] !== undefined), f = v.note.box ? b.closest(".qv-fix, .qv-form, .qv-card")?.querySelector<HTMLElement>(`#qin-${v.note.box}`) ?? undefined : boxes.length === 1 ? boxes[0] : undefined;
    if (f) { f.setAttribute("aria-invalid", "true"); f.dataset["sfMarked"] = ""; }
    return f;
  }
  put(el: HTMLElement, v: QueryView): void {
    const menu = el.querySelector(".qv-nav")?.scrollLeft ?? 0, fresh = this.shown !== v.page, down = fresh ? 0 : el.querySelector(".qscroll")?.scrollTop ?? 0, w = this.where(el), told = fresh ? [] : [...el.querySelectorAll("details")].filter((x) => x.open).map((x) => x.querySelector("summary")?.textContent), first = !this.shown;
    el.innerHTML = `<div class="qscroll" data-wait-area data-shape="list">${v.draw()}</div>`; this.shown = v.page;
    const mend = this.ready(el, v); for (const x of el.querySelectorAll("details")) if (told.includes(x.querySelector("summary")?.textContent)) x.open = true; const nav = el.querySelector<HTMLElement>(".qv-nav"), now = nav?.querySelector<HTMLElement>("[aria-current]"), box = el.querySelector<HTMLElement>(".qscroll");
    if (nav && now) { nav.scrollLeft = menu; const n = nav.getBoundingClientRect(), x = now.getBoundingClientRect(); if (x.left < n.left) nav.scrollLeft += x.left - n.left - 12; else if (x.right > n.right) nav.scrollLeft += x.right - n.right + 12; }
    if (v.jumped) {                                            // the part somebody looked for by its name
      const h = [...el.querySelectorAll<HTMLElement>("#qv-page h2")].find((x) => x.textContent === v.jumped); v.jumped = "";
      if (h && box) { const d = h.closest("details"); if (d) d.open = true; h.tabIndex = -1; h.focus({ preventScroll: true }); box.scrollTop = Math.max(0, h.getBoundingClientRect().top - box.getBoundingClientRect().top - 16); this.said = ""; return; }
    }
    if (box) box.scrollTop = down; if (mend) mend.focus({ preventScroll: true }); else if (w) this.back(el, w);
    const text = v.note?.text ?? "", what = text || (fresh && !first ? now?.textContent ?? "" : ""), place = this.say(); if (place && what && (what !== this.said || w)) place.textContent = what === place.textContent ? `${what}\u00a0` : what; this.said = text;
  }
}
