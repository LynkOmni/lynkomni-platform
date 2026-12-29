/** Small things people do with an email: a quick thumbs-up under it, saying that it was read, and taking one back. Also the list of names that comes up behind an @ while writing. */
import { standingHtml } from "./rungs.js"; import { lessonHtml, practiceNote } from "./practised.js"; import { esc } from "./app.js";
import type { Answer, Conv, Door, Msg, Trip, Who } from "./door.js";
import type { Word } from "./words.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
export interface NodsHost { t: T; i: (n: string) => string; door: Door; /** The conversation that is open. */ now(): Conv | null; pop(html: string | null, from?: HTMLElement | null): void; toast(text: string, undo?: (() => void) | null): void; trouble(a: Answer): void; reading(): void; /** The way of an email has changed. */ changed(msg: string): void }
/** The ones people use most, in that order. */
const FACES = ["👍", "❤️", "😂", "🎉", "🙏", "👏", "✅", "😮", "😢", "😊", "🔥", "👀", "💯", "🙌", "💪", "🤔", "👎", "☕", "⭐", "🚀", "💡", "📌", "😍", "😅"], MONTH = 30 * 86_400_000;
export type Back = { address: string; how: "back" | "read" | "outside" | "none" };

export class Nods {
  constructor(private h: NodsHost) {}
  /** A reaction goes to a person, never to a machine, a newsletter or somebody nobody could prove. */
  can(m: Msg): boolean { const c = this.h.now(); return !!this.h.door.nod && !!c && !["spam", "held", "trash", "door", "drafts", "scheduled", "sent"].includes(c.place) && !this.mine(m) && !m.auto && !m.stops && m.proven !== "no" && m.warn === ""; }
  mine(m: Msg): boolean { return m.from.email === this.h.door.me.email || this.h.door.boxes().some((b) => b.email === m.from.email); }
  private me(): string { const c = this.h.now(); return this.h.door.boxes().find((b) => b.id === c?.box)?.email ?? this.h.door.me.email; }
  private find(id: string): Msg | undefined { return this.h.now()?.msgs.find((m) => m.id === id); }
  /** The button beside Reply. */
  face(m: Msg): string { return this.can(m) ? `<button class="ib" data-act="nods" data-v="${esc(m.id)}" aria-haspopup="menu" aria-label="${this.h.t("nd_add")}" title="${this.h.t("nd_add")}">${this.h.i("smile")}</button>` : ""; }
  /** What people answered with one small picture, under the email. */
  html(m: Msg): string {
    if (!m.nods?.length) return ""; const by = new Map<string, NonNullable<Msg["nods"]>>(), me = this.me(), can = this.can(m); for (const n of m.nods) (by.get(n.emoji) ?? by.set(n.emoji, []).get(n.emoji)!).push(n);
    return `<div class="nods" role="group" aria-label="${this.h.t("nd_title")}">${[...by].map(([e, l]) => { const own = l.some((n) => n.address === me), who = l.map((n) => n.address === me ? this.h.t("nd_you") : n.name || n.address).join(", "); return `<button class="nod ${own ? "on" : ""}" data-act="${can ? "nod" : "nodwho"}" data-v="${esc(`${m.id} ${e}`)}" ${can ? `aria-pressed="${own}"` : ""} aria-label="${esc(`${e} ${who}`)}" title="${esc(who)}"><span>${e}</span>${l.length > 1 ? `<b>${l.length}</b>` : ""}</button>`; }).join("")}</div>`;
  }
  /** Somebody asked to know when it is read: nothing is told before the reader says so. */
  note(m: Msg): string { return (m.practice ? practiceNote(m.practice, m.id, this.h.t, this.h.i) : "") + this.must(m) + this.asked(m) + (m.standing ? standingHtml(m.standing, this.h.t, this.h.i.bind(this.h)) : ""); }
  /** A message of the company waits for one tap that says it was read. */
  private must(m: Msg): string { const x = m.must, t = this.h.t; if (!x?.mine) return ""; return x.read ? `<p class="note mustdone">${this.h.i("check")}<span>${t("mu_done", { t: new Date(x.read).toLocaleString([], { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) })}</span></p>` : x.over ? "" : `<div class="note mustread" role="group" aria-label="${t("mu_please")}">${this.h.i("read")}<span><b>${t("mu_please")}</b> ${t("mu_please_say", { x: esc(m.from.name || m.from.email) })}</span><button class="btn main" data-act="must_yes" data-v="${esc(m.id)}">${t("mu_yes")}</button></div>`; }
  private asked(m: Msg): string { return m.seen_ask && this.h.door.saw ? `<div class="note sawit" role="group">${this.h.i("read")}<span>${this.h.t("rr_ask", { x: esc(m.from.name || m.from.email) })}</span><button class="btn" data-act="saw" data-v="${esc(m.id)} 0">${this.h.t("rr_no")}</button><button class="btn main" data-act="saw" data-v="${esc(m.id)} 1">${this.h.t("rr_yes")}</button></div>` : ""; }
  /** What stands behind each person an email went to, beyond "arrived". */
  way(x: Trip, when: (at: number) => string): string { return `${x.back ? `<br>${this.h.t("rc_was", { t: when(x.back) })}` : ""}${x.seen ? `<br>${this.h.t("rr_was", { t: when(x.seen) })}` : ""}`; }
  /** The newest email of one's own that can still be taken back. */
  own(c: Conv): Msg | undefined { return this.h.door.recall && !["drafts", "scheduled"].includes(c.place) ? c.msgs.filter((m) => this.mine(m) && Date.now() - m.at < MONTH).at(-1) : undefined; }

  act(a: string, v: string, el: HTMLElement): boolean {
    const [id = "", x = ""] = v.split(" "), t = this.h.t;
    switch (a) {
      case "lesson": { const m = this.find(id); if (m?.practice) this.h.pop(lessonHtml(m.practice, t, this.h.i)); return true; }
      case "nods": this.h.pop(`<div class="menu faces" role="dialog" aria-label="${t("nd_add")}"><h2>${t("nd_add")}</h2><div class="grid6" data-order="fixed" data-why="most_used">${FACES.map((e) => `<button data-act="nod" data-v="${esc(`${id} ${e}`)}">${e}</button>`).join("")}</div><form class="ownface"><label for="nd_own">${t("nd_other")}</label><input id="nd_own" autocomplete="off" maxlength="16" placeholder="${t("nd_hint")}" data-v="${esc(id)}"><button class="btn" type="button" data-act="nodown">${t("nd_send")}</button></form></div>`, el); return true;
      case "nodown": { const i = el.closest(".faces")!.querySelector<HTMLInputElement>("#nd_own")!, e = i.value.trim(); if (!e || /[\p{L}\p{N}<>&"]/u.test(e.replace(/[\u20e3\ufe0f]/g, "").replace(/^[\d#*](?=\u20e3)/, "")) || e.length > 16) { i.setAttribute("aria-invalid", "true"); i.value = ""; i.focus(); return true; } void this.nod(i.dataset["v"]!, e); return true; }
      case "nod": void this.nod(id, x); return true;
      case "nodwho": { const m = this.find(id), l = m?.nods?.filter((n) => n.emoji === x) ?? []; this.h.pop(`<div class="menu" role="dialog" aria-label="${t("nd_title")}"><h2>${x} ${t("nd_title")}</h2><ul class="whos" data-order="alpha">${l.map((n) => ({ ...n, name: n.name || n.address })).sort((p, q) => p.name.localeCompare(q.name)).map((n) => `<li><b>${esc(n.name)}</b>${n.name === n.address ? "" : `<small dir="ltr">${esc(n.address)}</small>`}</li>`).join("")}</ul></div>`, el); return true; }
      case "must_yes": { const m = this.find(id); if (!m?.must) return true; (el as HTMLButtonElement).disabled = true; void this.h.door.confirm!(m.must.id).then((r) => { if (r.error) this.h.trouble(r); else { m.must!.read = r.v as number; this.h.toast(t("mu_thanks")); } this.h.reading(); }); return true; }
      case "saw": { const m = this.find(id); if (!m) return true; const yes = x === "1"; delete m.seen_ask; this.h.reading(); void this.h.door.saw!(id, yes).then((r) => { if (r.error) { m.seen_ask = true; this.h.reading(); this.h.trouble(r); } else this.h.toast(t(yes ? "rr_told" : "rr_kept", { x: esc(m.from.name || m.from.email) })); }); return true; }
      case "recall": { const m = this.find(id); if (!m) return true; this.h.pop(`<div class="menu sheet" role="alertdialog" aria-label="${t("rc_ask")}"><h2>${t("rc_ask")}</h2><p>${t("rc_say")}</p><p>${t("rc_say2")}</p><div class="feet"><button class="btn" data-act="shut">${t("cancel")}</button><button class="btn danger" data-act="recall_go" data-v="${esc(id)}">${t("rc_go")}</button></div></div>`); return true; }
      case "recall_go": { const b = el as HTMLButtonElement; b.disabled = true; void this.h.door.recall!(id).then((r) => { if (r.error) { this.h.pop(null); this.h.trouble(r); return; } this.h.changed(id); this.h.pop(this.result(r.v as Back[])); }); return true; }
    } return false;
  }
  /** Puts one's own small picture under an email, or takes it away again. It leaves after a few seconds, so a slip costs nothing. */
  private async nod(id: string, emoji: string): Promise<void> {
    const m = this.find(id), me = this.me(), t = this.h.t; if (!m) return; const had = m.nods?.some((n) => n.emoji === emoji && n.address === me) ?? false, was = m.nods ?? [], name = this.h.door.me.name; this.h.pop(null);
    m.nods = had ? was.filter((n) => !(n.emoji === emoji && n.address === me)) : [...was, { emoji, address: me, name }]; this.h.reading(); const r = await this.h.door.nod!(id, emoji, !had, t("nd_say", { x: name, e: emoji }));
    if (r.error || (had && (r.v as { back?: boolean } | undefined)?.back === false)) { m.nods = was; this.h.reading(); if (r.error) this.h.trouble(r); else this.h.toast(t("nd_gone")); return; }
    if (!had) this.h.toast(t("nd_did", { e: emoji }), () => void this.nod(id, emoji));
  }
  private result(l: Back[]): string {
    const t = this.h.t, icon = { back: "check", read: "read", outside: "arrow-up", none: "info" }, word = { back: "rc_back", read: "rc_read", outside: "rc_out", none: "rc_none" } as const, n = l.filter((x) => x.how === "back").length;
    return `<div class="menu sheet" role="dialog" aria-label="${t("rc_title")}"><h2>${n === l.length && n ? t("rc_all") : n ? t("rc_some", { n, m: l.length }) : t("rc_nobody")}</h2><ul class="whos">${[...l].sort((a, b) => a.address.localeCompare(b.address)).map((x) => `<li class="${x.how}">${this.h.i(icon[x.how])}<span><b dir="ltr">${esc(x.address)}</b><small>${t(word[x.how])}</small></span></li>`).join("")}</ul>${n < l.length ? `<p>${t("rc_then")}</p>` : ""}<div class="feet"><button class="btn main" data-act="shut">${t("done")}</button></div></div>`;
  }
}

/** The names that come up behind an @: whoever is chosen stands in the words with a link, and gets the email. */
export class Names {
  private at: { node: Text; from: number; to: number } | null = null; private l: Who[] = []; private k = 0; private area: HTMLElement | null = null;
  constructor(private people: () => Who[], private chosen: (area: HTMLElement, w: Who) => void, private label: () => string) {}
  get open(): boolean { return !!this.at; }
  /** Looks at the word under the cursor after each key. */
  look(area: HTMLElement): void {
    const s = document.getSelection(), n = s?.anchorNode; this.shut(); if (!s?.isCollapsed || !(n instanceof Text) || !area.contains(n) || n.parentElement?.closest("a, blockquote")) return; const before = n.data.slice(0, s.anchorOffset), m = /(?:^|[\s(])@([\p{L}\p{M}\d.'’_-]{0,30}(?: [\p{L}\p{M}'’-]{1,20})?)$/u.exec(before); if (!m) return;
    const q = m[1]!.toLowerCase(), l = this.people().filter((w) => [w.email, ...w.name.split(/\s+/), w.name].some((x) => x.toLowerCase().startsWith(q))).slice(0, 5); if (!l.length) return; this.at = { node: n, from: s.anchorOffset - m[1]!.length - 1, to: s.anchorOffset }; this.l = l; this.k = 0; this.area = area; this.paint();
  }
  private paint(): void {
    const win = this.area!.closest<HTMLElement>(".win")!, box = win.querySelector<HTMLElement>(".ats") ?? win.appendChild(Object.assign(document.createElement("div"), { className: "ats" })); box.setAttribute("role", "listbox"); box.setAttribute("aria-label", this.label()); box.innerHTML = this.l.map((w, i) => `<button type="button" role="option" tabindex="-1" aria-selected="${i === this.k}" data-act="at" data-v="${i}"><b>${esc(w.name || w.email)}</b><small dir="ltr">${esc(w.email)}</small></button>`).join("");
    const r = document.createRange(); r.setStart(this.at!.node, this.at!.from); r.setEnd(this.at!.node, this.at!.to); const c = r.getBoundingClientRect?.(), o = win.getBoundingClientRect(), z = o.width / win.offsetWidth || 1; if (!c || !win.offsetWidth) return; const under = (c.bottom - o.top) / z + 6, tall = box.offsetHeight; box.style.left = `${Math.max(8, Math.min((c.left - o.left) / z, win.offsetWidth - box.offsetWidth - 8))}px`; box.style.top = `${under + tall > win.offsetHeight - 8 ? Math.max(8, (c.top - o.top) / z - tall - 6) : under}px`;
  }
  /** The window was drawn again around the words: the list stands where it stood. */
  again(): void { if (!this.at) return; if (this.area?.isConnected && this.area.contains(this.at.node)) this.paint(); else this.at = null; }
  shut(): void { this.area?.closest(".win")?.querySelector(".ats")?.remove(); this.at = null; }
  /** Up, down, Enter, Tab and Escape belong to the list while it is open. */
  key(e: KeyboardEvent): boolean { if (!this.at) return false; const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (d) { this.k = (this.k + d + this.l.length) % this.l.length; this.paint(); } else if (e.key === "Enter" || e.key === "Tab") this.take(this.k); else if (e.key === "Escape") this.shut(); else return false; e.preventDefault(); return true; }
  take(i: number): void {
    const a = this.at, w = this.l[i], area = this.area; if (!a || !w || !area?.contains(a.node)) { this.shut(); return; } const r = document.createRange(); r.setStart(a.node, a.from); r.setEnd(a.node, Math.min(a.to, a.node.length)); r.deleteContents(); const x = document.createElement("a"), gap = document.createTextNode("\u00a0"); x.href = `mailto:${w.email}`; x.textContent = `@${w.name || w.email}`; r.insertNode(gap); r.insertNode(x);
    const s = document.getSelection()!; s.removeAllRanges(); const c = document.createRange(); c.setStart(gap, 1); c.collapse(true); s.addRange(c); this.shut(); area.focus({ preventScroll: true }); this.chosen(area, w);
  }
}
