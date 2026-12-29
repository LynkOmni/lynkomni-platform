/** Several people write one email: who is here, where they are writing, and everybody's words on every screen. The mailbox puts them in order (mail/src/together.ts); this side never holds anybody up. */
import { esc } from "./app.js";
import type { Along, Answer, Ask, Box, Draft, FileChip } from "./door.js";
import { placed, rowOf, Side, TAGS, type Writer } from "../src/together.js"; import type { Letter } from "../src/letter.js";
import { apart, cutLinks, linksOf } from "./net.js"; import { namedPictures, shownPictures } from "./pieces.js";
import type { Word } from "./words.js";

export interface AlongHost {
  t: (w: Word, x?: Record<string, string | number>) => string; i: (n: string) => string; pop(html: string | null): void; toast(text: string): void; trouble(a: Answer): void; root(): HTMLElement; ask: Ask | undefined; can(): boolean; box(id: string): string; boxes(): Box[];
  /** Saves the draft and gives back its name on the server. */ saved(d: Draft): Promise<string>;
  /** The open window of a draft, with what stands in it now, or null. */ win(id: string): { d: Draft; el: HTMLElement; small: boolean } | null; windows(): void; /** Takes the window away without keeping anything. */ shut(id: string): void; /** Closes it the usual way. */ close(id: string): void; write(d: Draft): void; known(address: string, name: string): void
}
type Head = Pick<Letter, "subject" | "to" | "cc" | "bcc">; type Synced = { rev: number; ops: (number | string)[][]; then: (number | string)[][]; head: Head; files: Letter["files"]; people: Writer[]; over: { how: string; by: string } | null };
type Opened = { rev: number; doc: string; letter: Head & { files: Letter["files"]; quote?: { html: string }; from: string; name: string }; people: Writer[]; over: { how: string; by: string } | null; id: string; box: string; address: string; name: string; ours: boolean; me: string };
interface Mate { id: string; name: string; address: string; ours: boolean }
interface One extends Along { id: string; me: string; side: Side; people: Writer[]; head: Head; pics: Map<string, string>; tail: string; late: number; busy: Promise<void> | null; stop: boolean; off: boolean; typed: number; /** Taken out a moment ago; an answer that is still on its way must not bring them back. */ cut: Map<string, number> }
const VOID = new Set(["br", "hr", "img"]), LISTS = ["to", "cc", "bcc"] as const, BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='80'%3E%3Crect width='120' height='80' rx='8' fill='%23888' opacity='.35'/%3E%3C/svg%3E";
/** One change, one name: sent twice after a line that broke, it counts once. */ const turnName = (): string => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
const points = (s: string): string[] => Array.from(s);

/** How many pieces stand before a cursor. */
export function countTo(area: HTMLElement, node: Node, offset: number): number {
  const r = document.createRange(); r.setStart(area, 0); r.setEnd(node, offset); const d = document.createElement("div"); d.append(r.cloneContents()); let deep = 0; for (let n: Node | null = node; n && n !== area; n = n.parentNode) if (n.nodeType === 1 && TAGS.has((n as Element).localName)) deep++; return Math.max(0, rowOf(namedPictures(d.innerHTML)).length - deep);
}
/** The place of a cursor that stands behind so many pieces. */
export function spotAt(area: HTMLElement, at: number): [Node, number] {
  let left = at, last: [Node, number] = [area, 0]; const go = (el: Node): [Node, number] | null => {
    for (let k = 0; k < el.childNodes.length; k++) { const n = el.childNodes[k]!; if (n.nodeType === 3) { const p = points(n.nodeValue ?? ""); if (left <= p.length) return [n, p.slice(0, left).join("").length]; left -= p.length; last = [n, (n.nodeValue ?? "").length]; } else if (n.nodeType === 1) { const name = (n as Element).localName, counts = TAGS.has(name); if (left <= 0) return [el, k]; if (counts) left--; if (VOID.has(name)) { last = [el, k + 1]; continue; } if (left === 0 && !n.childNodes.length) return [n, 0]; const x = go(n); if (x) return x; if (counts) left--; if (left < 0) return last; } }
    return null;
  }; return go(area) ?? last;
}
/** Puts new words into the page and touches only the paragraphs that changed, so nothing jumps where nobody wrote. */
export function morph(area: HTMLElement, html: string): boolean {
  const t = document.createElement("template"); t.innerHTML = html; const quote = [...area.children].find((c) => c.localName === "blockquote") ?? null, had = [...area.childNodes], old = quote ? had.slice(0, had.indexOf(quote)) : had, now = [...t.content.childNodes], say = (n: Node): string => n.nodeType === 1 ? rowOf(namedPictures((n as Element).outerHTML)).join("") : n.nodeValue ?? "";
  let s = 0, e = 0; while (s < old.length && s < now.length && say(old[s]!) === say(now[s]!)) s++; while (e < old.length - s && e < now.length - s && say(old[old.length - 1 - e]!) === say(now[now.length - 1 - e]!)) e++;
  const gone = old.slice(s, old.length - e), come = now.slice(s, now.length - e), next = old[old.length - e] ?? quote; for (const n of come) area.insertBefore(n, next); const a = document.getSelection()?.anchorNode ?? null, mine = !!a && (a === area || gone.some((g) => g.contains(a))); for (const g of gone) g.remove(); return mine;
}

export class AlongMany {
  private all = new Map<string, One>(); private pick = new Set<string>(); private list: Mate[] = []; private q = ""; private aim = "";
  constructor(private h: AlongHost) {
    document.addEventListener("selectionchange", () => { for (const o of this.all.values()) if (this.others(o)) this.soon(o, 700); }); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") for (const o of this.all.values()) this.soon(o, 0); }); addEventListener("resize", () => this.carets());
  }
  on(id: string): boolean { return this.all.has(id); }
  button(d: Draft): string { return this.h.ask && this.h.can() && !d.crowd && !d.lock && !d.full && !d.with ? `<button class="ib" data-act="al_open" aria-haspopup="dialog" aria-label="${this.h.t("al_open")}" title="${this.h.t("al_open")}">${this.h.i("user-plus")}</button>` : ""; }
  private others(o: One): boolean { return o.people.some((p) => p.here && p.person !== o.me); }
  strip(d: Draft): string { const o = this.all.get(d.id); return o ? `<div class="along" data-along="${esc(d.id)}">${this.inner(o)}</div>` : ""; }
  private inner(o: One): string {
    const { t, i } = this.h, l = o.people.filter((p) => p.person !== o.me), short = (n: string): string => esc(n.split(" ")[0] || n); return `<span class="chips" data-order="fixed" data-why="most_used">${l.map((p, k) => `<span class="chip soft w-${this.colour(o, p.person)} ${p.here ? "here" : ""}"><span class="dot3" aria-hidden="true"></span><span title="${esc(p.address)}">${short(p.name)}${p.here ? "" : ` <small>${t("al_not_here")}</small>`}</span>${o.ours && p.asked ? `<button data-act="al_out" data-v="${esc(p.person)}" aria-label="${esc(t("al_out", { x: p.name }))}">${i("close")}</button>` : ""}</span>`).join("")}</span><span class="say" role="status">${o.off ? t("al_off") : !o.ours ? t("al_theirs", { x: esc(o.name || o.address) }) : !l.length ? t("al_alone") : ""}</span>${o.ours ? `<button class="btn plain" data-act="al_open">${i("user-plus")}${t("al_ask")}</button>` : ""}`;
  }
  /** Each writer keeps one colour while they are here; their name always stands beside it. */
  private colour(o: One, person: string): number { return Math.max(0, o.people.filter((p) => p.person !== o.me).findIndex((p) => p.person === person)) % 6; }

  // ---- asking
  private async open(d: Draft): Promise<void> { const id = await this.h.saved(d); if (!id) return; const a = await this.h.ask!("with", { box: this.h.box(d.box), id }); if (a.error) { this.h.trouble(a); return; } this.list = (a.v as { people: Mate[] }).people; this.pick.clear(); this.q = ""; this.aim = d.id; this.sheet(); }
  private rows(): string { const o = this.all.get(this.aim), q = this.q.toLowerCase(), l = this.list.filter((p) => !q || `${p.name} ${p.address}`.toLowerCase().includes(q)); return l.length ? l.slice(0, 60).map((p) => { const had = o?.people.some((x) => x.person === p.id && x.asked); return `<button type="button" class="tickb" role="checkbox" aria-checked="${had || this.pick.has(p.id)}" data-act="al_pick" data-v="${esc(p.id)}" ${had ? "disabled" : ""}><span class="tk">${had || this.pick.has(p.id) ? this.h.i("check") : ""}</span><span><b>${esc(p.name)}</b> <small>${esc(p.address)}</small></span></button>`; }).join("") : `<p class="hint">${this.h.t(this.list.length ? "al_nobody" : "al_no_people")}</p>`; }
  private sheet(): void { const t = this.h.t; this.h.pop(`<div class="menu sheet alongbox" role="dialog" aria-label="${t("al_open")}"><h2>${t("al_open")}</h2><p>${t("al_say")}</p>${this.list.length > 6 ? `<label class="choice"><span>${t("al_find")}</span><input id="al_q" type="search" autocomplete="off" placeholder="${esc(t("hint_name"))}" value="${esc(this.q)}"></label>` : ""}<div class="ticks" data-order="alpha">${this.rows()}</div><div class="feet"><button class="btn" data-act="shut">${t("cancel")}</button><button class="btn main" data-act="al_go" disabled>${t("al_go")}</button></div></div>`); }
  typed(e: Event): boolean { const i = e.target as HTMLInputElement; if (i.id === "al_q") { this.q = i.value.trim(); i.closest(".alongbox")!.querySelector(".ticks")!.innerHTML = this.rows(); return true; } const w = i.closest?.<HTMLElement>(".win"); if (w) for (const o of this.all.values()) if (this.h.win(o.id)?.el === w) { o.typed = Date.now(); this.soon(o, this.others(o) ? 350 : 1500); } return false; }
  act(a: string, v: string, el: HTMLElement): boolean {
    if (!a.startsWith("al_")) return false; const id = el.closest<HTMLElement>("[data-along]")?.dataset["along"] ?? "", own = [...this.h.root().querySelectorAll<HTMLElement>(".win")].find((w) => w.contains(el)), d = own ? this.drawn(own) : null;
    if (a === "al_open" && d) void this.open(d); else if (a === "al_pick") { if (!this.pick.delete(v)) this.pick.add(v); el.setAttribute("aria-checked", String(this.pick.has(v))); el.querySelector(".tk")!.innerHTML = this.pick.has(v) ? this.h.i("check") : ""; const go = this.h.root().querySelector<HTMLButtonElement>("[data-act=al_go]"); if (go) go.disabled = !this.pick.size; }
    else if (a === "al_go") void this.invite(el as HTMLButtonElement); else if (a === "al_out") { const o = this.all.get(id); if (o) { o.cut.set(v, Date.now() + 5000); o.people = o.people.filter((p) => p.person !== v); this.show(o); void this.h.ask!("with.out", { box: o.at.split(".")[0], id: o.at.split(".")[1], person: v }); } }
    else if (a === "al_leave" && d) this.h.close(d.id); return true;
  }
  private drawn(el: HTMLElement): Draft | null { return this.h.win(el.dataset["d"] ?? "")?.d ?? null; }
  private async invite(b: HTMLButtonElement): Promise<void> {
    const w = this.h.win(this.aim); if (!w || !this.pick.size) return; b.disabled = true; const id = await this.h.saved(w.d), box = this.h.box(w.d.box), n = this.pick.size, a = await this.h.ask!("with.ask", { box, id, people: [...this.pick] }); for (const p of this.pick) this.all.get(w.d.id)?.cut.delete(p); if (a.error) { this.h.pop(null); this.h.trouble(a); return; } this.h.pop(null); this.h.toast(this.h.t(n === 1 ? "al_asked_one" : "al_asked", { n, x: this.list.find((p) => this.pick.has(p.id))?.name ?? "" })); if (!this.all.has(w.d.id)) await this.join(w.d, `${box}.${id}`); else this.soon(this.all.get(w.d.id)!, 0);
  }

  // ---- coming in
  /** A draft of ours that is opened again: when others write in it, it goes on together. */
  async look(d: Draft, sid: string): Promise<void> { if (!this.h.ask || !this.h.can() || !sid || d.crowd || d.lock || d.full || d.with || this.all.has(d.id)) return; await this.join(d, `${this.h.box(d.box)}.${sid}`, true); }
  private async join(d: Draft, at: string, quiet = false): Promise<void> {
    const a = await this.h.ask!("with.open", { at }); if (a.error) { if (!quiet) this.h.trouble(a); return; } const o = a.v as Opened, w = this.h.win(d.id); if (!w || o.over) return; const tail = o.doc.slice(cutLinks(o.doc).html.length);
    const one: One = { id: d.id, at, ours: o.ours, name: o.name, address: o.address, me: o.me, side: new Side(o.rev, rowOf(o.doc), turnName), people: o.people, head: { subject: o.letter.subject, to: o.letter.to, cc: o.letter.cc, bcc: o.letter.bcc }, pics: new Map(), tail, late: 0, busy: null, stop: false, off: false, typed: Date.now(), cut: new Map() }; this.all.set(d.id, one); this.h.windows(); this.soon(one, 0);
  }
  /** Somebody asked us: their email opens here, and stays theirs. */
  async enter(at: string): Promise<void> {
    if (!this.h.ask) return; const had = [...this.all.values()].find((o) => o.at === at); if (had) { const w = this.h.win(had.id); if (w) this.h.write(w.d); return; } const a = await this.h.ask("with.open", { at }); if (a.error) { this.h.toast(this.h.t(a.error === "with_over" ? "al_over" : "x_offline")); if (a.error !== "with_over") this.h.trouble(a); return; } const o = a.v as Opened; if (o.over) { this.h.toast(this.over(o.over)); return; }
    for (const p of [...o.letter.to, ...o.letter.cc, ...o.letter.bcc]) if (p.name) this.h.known(p.address, p.name); const cut = cutLinks(o.doc), own = this.h.boxes().find((b) => this.h.box(b.id) === o.box), file = (f: { name: string; size: number; cid?: string }): FileChip => ({ name: f.name, size: f.size, kind: "doc", ...(f.cid ? { cid: f.cid } : {}) });
    const d: Draft = { id: `along-${at}`, box: own?.id ?? "", to: o.letter.to.map((p) => p.address), cc: o.letter.cc.map((p) => p.address), bcc: o.letter.bcc.map((p) => p.address), subject: o.letter.subject, html: shownPictures(cut.html || "<p><br></p>", () => BLANK) + (o.letter.quote?.html ?? ""), files: [...o.letter.files.map(file), ...cut.files], reply: "", at: Date.now(), with: { at, ours: false, name: o.name, address: o.address } };
    this.all.set(d.id, { id: d.id, at, ours: false, name: o.people.find((p) => !p.asked && p.person !== o.me)?.name || o.name, address: o.address, me: o.me, side: new Side(o.rev, rowOf(o.doc), turnName), people: o.people, head: { subject: o.letter.subject, to: o.letter.to, cc: o.letter.cc, bcc: o.letter.bcc }, pics: new Map(), tail: o.doc.slice(cut.html.length), late: 0, busy: null, stop: false, off: false, typed: Date.now(), cut: new Map() }); this.h.write(d); this.soon(this.all.get(d.id)!, 0);
  }
  private over(x: { how: string; by: string }, o?: One): string { const by = o?.people.find((p) => p.person === x.by)?.name ?? ""; return x.how === "sent" ? by ? this.h.t("al_sent_by", { x: by }) : this.h.t("al_sent") : this.h.t("al_dropped"); }
  /** The window closes: the others see that we are gone. */
  leave(id: string): void { const o = this.all.get(id); if (!o) return; clearTimeout(o.late); void this.flush(id).then(() => { o.stop = true; clearTimeout(o.late); return this.h.ask!("with.leave", { at: o.at }); }); this.all.delete(id); }
  /** Everything typed here is with the mailbox before the email goes. */
  async flush(id: string): Promise<void> { const o = this.all.get(id); if (!o) return; for (let k = 0; k < 3; k++) { await o.busy; if (!this.h.win(id)) return; await this.round(o); if (!o.off) return; } }
  stopped(id: string): void { const o = this.all.get(id); if (!o) return; o.stop = true; clearTimeout(o.late); this.all.delete(id); }

  // ---- the rounds
  private soon(o: One, ms: number): void { if (o.stop) return; clearTimeout(o.late); o.late = setTimeout(() => void this.round(o), ms) as unknown as number; }
  private row(o: One, w: { d: Draft; el: HTMLElement }): string[] { const area = w.el.querySelector<HTMLElement>(".area")!, own = apart(area.innerHTML).own; for (const m of area.querySelectorAll<HTMLImageElement>("img[data-cid]")) o.pics.set(m.dataset["cid"]!, m.src); if (o.ours) o.tail = linksOf(w.d.files); return rowOf(namedPictures(own) + o.tail); }
  private round(o: One): Promise<void> { if (o.busy) return o.busy; return o.busy = this.turn(o).catch(() => { o.off = true; this.show(o); this.soon(o, 4000); }).finally(() => { o.busy = null; }); }
  private async turn(o: One): Promise<void> {
    const w = this.h.win(o.id); if (o.stop) return; if (!w) { this.soon(o, 400); return; } const area = w.el.querySelector<HTMLElement>(".area")!, now = this.row(o, w), s = o.side.send(now), sel = document.getSelection(), pos = sel?.anchorNode && area.contains(sel.anchorNode) && document.hasFocus() ? countTo(area, sel.anchorNode, sel.anchorOffset) : -1;
    const names = new Map([...o.head.to, ...o.head.cc, ...o.head.bcc].map((p) => [p.address, p.name])), mine: Head = { subject: w.d.subject, to: [], cc: [], bcc: [] }; for (const f of LISTS) mine[f] = w.d[f].map((e) => ({ name: names.get(e) ?? "", address: e })); const same = (a: { address: string }[], b: { address: string }[]): boolean => a.map((p) => p.address).join() === b.map((p) => p.address).join(), head: Partial<Head> = {}; if (mine.subject !== o.head.subject) head.subject = mine.subject; for (const f of LISTS) if (!same(mine[f], o.head[f])) head[f] = mine[f];
    const a = await this.h.ask!("with.sync", { at: o.at, rev: s.rev, turn: s.turn, pos, ...(s.op ? { op: s.op } : {}), ...(Object.keys(head).length ? { head } : {}) }); if (o.stop) return;
    if (a.error === "with_lost") { const b = await this.h.ask!("with.open", { at: o.at }), v = b.v as Opened | undefined, w2 = this.h.win(o.id); if (v && !v.over && w2) this.put(o, w2, o.side.lost(v.rev, v.doc, this.row(o, w2))); this.soon(o, 500); return; }
    if (a.error === "with_over") { this.end(o, this.h.t("al_over")); return; } if (a.error) { if (!o.off) { o.off = true; this.show(o); } this.soon(o, 4000); return; }
    const r = a.v as Synced; if (r.over) { this.end(o, this.over(r.over, o)); return; } if (o.off) o.off = false; const w2 = this.h.win(o.id); o.people = r.people.filter((p) => (o.cut.get(p.person) ?? 0) < Date.now()); if (!w2) { this.soon(o, 1000); return; }
    const composing = this.composing(w2.el); if (composing) await new Promise<void>((done) => { w2.el.addEventListener("compositionend", () => setTimeout(done, 0), { once: true }); setTimeout(done, 15_000); }); const w3 = this.h.win(o.id); if (!w3 || o.stop) return;
    this.put(o, w3, o.side.got(r, this.row(o, w3))); this.heads(o, w3, r, mine); this.show(o); const quiet = Date.now() - o.typed > 60_000; this.soon(o, document.visibilityState === "hidden" ? 9000 : this.others(o) ? quiet ? 2500 : 900 : !quiet && (!o.ours || o.people.some((p) => p.asked && p.person !== o.me)) ? 1500 : 5000);
  }
  private writing = new WeakSet<HTMLElement>(); private composing(el: HTMLElement): boolean { return this.writing.has(el); }
  /** Letters that are put together from several keys (Japanese, accents) are never interrupted. */
  wire(root: HTMLElement): void { root.addEventListener("compositionstart", (e) => { const w = (e.target as HTMLElement).closest<HTMLElement>(".win"); if (w) this.writing.add(w); }); root.addEventListener("compositionend", (e) => { const w = (e.target as HTMLElement).closest<HTMLElement>(".win"); if (w) this.writing.delete(w); }); root.addEventListener("scroll", (e) => { if ((e.target as HTMLElement).classList?.contains("form")) this.carets(); }, true); }
  private put(o: One, w: { d: Draft; el: HTMLElement }, g: { row: string[]; over: (number | string)[][] } | null): void {
    if (!g) return; const area = w.el.querySelector<HTMLElement>(".area")!, sel = document.getSelection(), inside = !!sel?.anchorNode && area.contains(sel.anchorNode), at = (n: Node, k: number): number => g.over.reduce((x, c) => placed(x, c), countTo(area, n, k)), a = inside ? at(sel!.anchorNode!, sel!.anchorOffset) : 0, f = inside ? sel!.isCollapsed ? a : at(sel!.focusNode!, sel!.focusOffset) : 0, text = g.row.join(""), { html } = cutLinks(text); if (!o.ours) o.tail = text.slice(html.length);
    if (morph(area, shownPictures(html, (cid) => o.pics.get(cid) ?? BLANK)) && inside) { const [n, k] = spotAt(area, a), [m, j] = spotAt(area, f); try { sel!.setBaseAndExtent(n, k, m, j); } catch { /* the page lost its focus meanwhile */ } } w.d.html = area.innerHTML;
  }
  /** The lines above the words: whoever changed one last wins, unless we are typing in it at this moment. */
  private heads(o: One, w: { d: Draft; el: HTMLElement }, r: Synced, sent: Head): void {
    const list = (l: { address: string }[]): string => l.map((p) => p.address).join(), d = w.d; o.head = r.head; for (const f of LISTS) for (const p of r.head[f]) if (p.name) this.h.known(p.address, p.name); const i = w.el.querySelector<HTMLInputElement>("[data-field=subject]"); if (i && i.value === sent.subject && r.head.subject !== i.value) { i.value = r.head.subject; d.subject = r.head.subject; }
    let again = false; for (const f of LISTS) if (list(sent[f]) === d[f].join() && list(r.head[f]) !== d[f].join()) { d[f] = r.head[f].map((p) => p.address); again = true; } if (!o.ours) { const l = [...r.files.map((f) => f.name)].join(), had = d.files.filter((f) => !f.link).map((f) => f.name).join(); if (l !== had) { d.files = [...r.files.map((f): FileChip => ({ name: f.name, size: f.size, kind: "doc", ...(f.cid ? { cid: f.cid } : {}) })), ...d.files.filter((f) => f.link)]; again = true; } }
    if (again) { const a = w.el.querySelector<HTMLElement>(".area")!, sel = document.getSelection(), at = sel?.anchorNode && a.contains(sel.anchorNode) ? countTo(a, sel.anchorNode, sel.anchorOffset) : -1; this.h.windows(); const b = this.h.win(o.id)?.el.querySelector<HTMLElement>(".area"); if (at >= 0 && b) { b.focus({ preventScroll: true }); const [n, k] = spotAt(b, at); document.getSelection()?.collapse(n, k); } }
  }
  private end(o: One, say: string): void { this.stopped(o.id); if (o.ours) { this.h.toast(say); if (this.h.win(o.id)) this.h.shut(o.id); return; } this.h.shut(o.id); this.h.toast(say); }

  // ---- what is seen
  private show(o: One): void { const w = this.h.win(o.id), el = w?.el.querySelector<HTMLElement>(".along"); if (el) { const html = this.inner(o); if (el.dataset["was"] !== html) { el.innerHTML = html; el.dataset["was"] = html; } } this.carets(); }
  private carets(): void {
    for (const o of this.all.values()) {
      const w = this.h.win(o.id), form = w?.el.querySelector<HTMLElement>(".form"), area = form?.querySelector<HTMLElement>(".area"); if (!form || !area) continue; let layer = form.querySelector<HTMLElement>(".carets"); if (!layer) { layer = document.createElement("div"); layer.className = "carets"; layer.setAttribute("aria-hidden", "true"); form.append(layer); } const home = layer.getBoundingClientRect();
      layer.innerHTML = o.people.filter((p) => p.here && p.pos >= 0 && p.person !== o.me).map((p) => { const [n, k] = spotAt(area, p.pos), r = document.createRange(); try { r.setStart(n, k); } catch { return ""; } r.collapse(true); const c = r.getClientRects?.()[0] ?? (n.nodeType === 1 ? (n.childNodes[k] as Element | undefined)?.getBoundingClientRect?.() ?? (n as Element).getBoundingClientRect() : null); return c ? `<i class="w-${this.colour(o, p.person)} ${c.left - home.left > home.width / 2 ? "back" : ""}" style="left:${Math.round(c.left - home.left)}px;top:${Math.round(c.top - home.top)}px;height:${Math.max(16, Math.min(40, Math.round(c.height || 20)))}px"><b>${esc(p.name.split(" ")[0] || p.name)}</b></i>` : ""; }).join("");
    }
  }
}
