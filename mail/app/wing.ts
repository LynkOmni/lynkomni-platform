/** What stands beside the mail: a narrow bar at the side with the calendar, contacts, tasks and notes, and the panel it opens. On a phone or a tablet they fill the screen. */
import type { Bag } from "./app.js"; import type { Answer, Box, Conv, Msg, Who } from "./door.js"; import type { Word } from "./words.js";
import { Agenda, type AgendaHost } from "./agenda.js"; import { Cals } from "./cals.js"; import { Day } from "./day.js"; import { Chores, type ChoresHost } from "./chores.js"; import { EventSheet, letterOf, type CalRow, type First } from "./event.js"; import { dayOf, myZone, type Say } from "./dates.js";
export type Kind = "" | "cal" | "day" | "tasks" | "jots";
export interface WingHost { t: Say; i(name: string): string; bag: Bag; root: HTMLElement; size(): "phone" | "tablet" | "computer"; pop(html: string | null, from?: HTMLElement | null): void; toast(text: string, undo?: (() => void) | null): void; trouble(a: Answer): void; boxes(): Box[]; home(): string; goTo(at: string): void; place(place: string, box: string): void; reading(): void; away(link: string): void; shared(): boolean; contacts(): void }
const ITEMS: [string, string, Word][] = [["cal", "calendar", "ca_calendar"], ["contacts", "people", "cn_title"], ["day", "day", "ca_today"], ["tasks", "task", "tk_tasks"], ["jots", "note", "nt_notes"]];

export class Wing {
  kind: Kind = ""; private full = false; private agenda: Agenda | null = null; private chores: Chores | null = null; private busy = ""; /** The menu made itself small so the mail keeps its room. */ private slim = false;
  /** The page for today, and the promises above an open email. */ readonly day: Day;
  constructor(private h: WingHost) { this.day = new Day({ t: h.t, i: h.i, ask: (n, a) => h.bag.ask!(n, a), trouble: h.trouble, toast: h.toast, pop: h.pop, mail: (f, b) => this.mail(f, b), event: (id, b) => void this.open(b, id), task: (id, b) => void this.task(id, b), place: (p, b) => { if (h.size() !== "computer") this.show(""); h.place(p, b); }, shut: () => this.shut(), reading: h.reading }); }
  /** The bar at the right of a computer. */
  railHtml(): string { return `<div data-order="alpha">${[...ITEMS].sort((a, b) => this.h.t(a[2]).localeCompare(this.h.t(b[2]))).map(([k, i, w]) => `<button type="button" class="ib" data-act="wing" data-v="${k}" aria-pressed="${this.kind === k}" aria-label="${this.h.t(w)}" title="${this.h.t(w)}">${this.h.i(i)}</button>`).join("")}</div>`; }
  /** The same doors in the menu, where there is no bar. */
  sideHtml(): string { return ITEMS.filter(([k]) => k !== "contacts").sort((a, b) => this.h.t(a[2]).localeCompare(this.h.t(b[2]))).map(([k, i, w]) => `<button class="go wgo" data-act="wing" data-v="${k}" ${this.kind === k ? 'aria-current="page"' : ""}>${this.h.i(i)}<span>${this.h.t(w)}</span></button>`).join(""); }
  private at(s: string): HTMLElement { return this.h.root.querySelector<HTMLElement>(s)!; }
  private box(id = ""): Box { const l = this.h.boxes(); return l.find((b) => b.id === (id || this.h.home())) ?? l[0]!; }
  private clear(): void { this.agenda?.stop(); this.chores?.stop(); this.day.stop(); this.agenda = null; this.chores = null; }
  show(kind: Kind, o: { box?: string; day?: number; full?: boolean; first?: { title: string; text?: string; family?: string; thread?: number | null } } = {}): void {
    this.clear(); this.kind = kind; const small = kind === "cal" && this.h.size() === "computer" && !(o.full ?? false); this.full = kind === "cal" && !small; this.h.root.dataset["wing"] = kind ? this.full ? "full" : kind : ""; const at = this.at(this.full ? ".full" : ".wing"), narrow = this.h.size() === "computer" && !!kind && !this.full && this.h.root.clientWidth < 1500; if (narrow && !this.h.root.classList.contains("slim")) { this.h.root.classList.add("slim"); this.slim = true; } else if (!narrow && this.slim) { this.h.root.classList.remove("slim"); this.slim = false; } this.at(".full").hidden = !this.full; this.at(".wing").hidden = !kind || this.full; this.at(".rail").innerHTML = this.railHtml(); if (!kind) return;
    if (kind === "cal") this.agenda = new Agenda(at, this.h.bag, this.h.bag.ask!, this.h.boxes(), this.box(o.box), small, this.dates(), o.day ?? dayOf(Date.now())); else if (kind === "day") this.day.show(at, this.h.boxes(), this.box(o.box)); else this.chores = new Chores(at, this.h.bag, this.h.boxes(), this.box(o.box), kind, this.works(), o.first); if (this.h.size() !== "computer") at.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }
  shut(): void { const k = this.kind; if (this.full && this.h.size() === "computer") { this.show(""); } else this.show(""); this.h.root.querySelector<HTMLElement>(`.rail [data-v="${k}"]`)?.focus({ preventScroll: true }); }
  /** The window changed its size: the panel takes the form that fits. */
  fit(): void { if (!this.h.bag.ask) return; if (!this.kind) { this.at(".rail").innerHTML = this.railHtml(); return; } const day = this.agenda?.at; if (this.kind === "cal") this.show("cal", day === undefined ? {} : { day }); }
  private hold(): HTMLElement { this.h.pop(`<div class="holds"></div>`); return this.at(".pop .holds"); }
  private mail(family: string, box: string): void { this.h.pop(null); if (this.h.size() !== "computer" || this.full) this.show(""); this.h.goTo(`${box}/${family}`); }
  private dates(): AgendaHost { const h = this.h; return { t: h.t, i: h.i, pop: h.pop, trouble: h.trouble, toast: h.toast, size: h.size, shut: () => this.shut(), full: (day) => this.show("cal", { day, full: true }), task: (id) => void this.task(id), event: (f, cals, box) => this.event(f, cals, box), manage: (cals, box) => { new Cals(this.hold(), h.bag, h.bag.ask!, box, cals, { done: () => h.pop(null), changed: () => void this.agenda?.load(true), colleagues: h.shared() }); } }; }
  private works(): ChoresHost { const h = this.h; return { t: h.t, i: h.i, ask: h.bag.ask!, trouble: h.trouble, toast: h.toast, pop: h.pop, hold: () => this.at(".pop .holds"), mail: (f, b) => this.mail(f, b), shut: () => this.shut(), changed: () => {} }; }
  private event(f: First, cals: CalRow[], box: Box): void {
    const h = this.h; new EventSheet(this.hold(), h.bag, h.bag.ask!, box, cals, f, { done: () => h.pop(null), mail: (family) => this.mail(family, box.id), go: (u) => h.away(u), changed: (say, undo) => { void this.agenda?.load(); h.toast(say, undo?.undo ? () => void h.bag.ask!("cal.undo", { box: box.id, home: undo.home || box.id, undo: undo.undo }).then((a) => { if (a.error) h.trouble(a); void this.agenda?.load(); }) : null); } });
  }
  private async task(id: string, box = ""): Promise<void> { const c = new Chores(document.createElement("div"), this.h.bag, this.h.boxes(), this.box(box), "tasks", { ...this.works(), changed: () => { void this.agenda?.load(); if (this.kind === "day") void this.day.load(); } }); await c.show(id); }
  /** A reminder, or the card above an email, leads to one event. */
  async open(box: string, id: string, day = 0): Promise<void> { const b = this.box(box), q = { box: b.id }, [e, c] = await Promise.all([this.h.bag.ask!("cal.open", { ...q, id }), this.h.bag.ask!("cal", q)]); if (e.error) { this.h.trouble(e); return; } const s = { ...e.v as NonNullable<First["seen"]>, at: null }; this.show("cal", { box: b.id, day: day || (s.day ? s.start : dayOf(s.start)) }); this.event({ seen: s }, (c.v as { cals: CalRow[] } | undefined)?.cals ?? [], b); }
  /** From an open email: an event with the people in it, a task, or a note. */
  async from(kind: "event" | "task" | "note", c: Conv, thread: number, box: Box, me: string): Promise<void> {
    const title = c.subject.replace(/^((re|fwd?|aw|wg|tr|sv|vs)\s*:\s*)+/i, ""), family = c.msgs.at(-1)?.id ?? "", first = { title, family, thread: thread || null }; if (kind === "note") { this.show("jots", { box: box.id, first }); return; }
    if (kind === "task") { const p = new Chores(document.createElement("div"), this.h.bag, this.h.boxes(), box, "tasks", { ...this.works(), changed: () => void this.chores?.load() }); await p.load(); p.sheet(first); return; } const a = await this.h.bag.ask!("cal", { box: box.id }); if (a.error) { this.h.trouble(a); return; } const all = new Map<string, Who>(); for (const m of c.msgs) for (const w of [m.from, ...m.to, ...m.cc]) if (w.email !== me && w.email !== box.email) all.set(w.email, w); this.event({ title, family, guests: [...all.values()].slice(0, 30) }, (a.v as { cals: CalRow[] }).cals, box);
  }
  waits(mail: string): string { return this.busy.endsWith(`:${mail}`) ? this.busy.split(":")[0]! : ""; }
  /** The answer given on the card above an email. */
  async invited(act: string, v: string, m: Msg, box: Box): Promise<void> {
    const x = m.invite; if (!x || this.busy) return; const ask = this.h.bag.ask!, says = act === "invite" ? v.split(":")[0] as "yes" | "maybe" | "no" : ""; this.busy = `${says || "take"}:${m.id}`; this.h.reading(); const e = { ...x.event, start: x.start, end: x.end, zone: x.event.zone || myZone(), repeat: x.event.repeat };
    const a = says ? await ask("cal.answer", { box: box.id, email: m.id, says, say: { REPLY: letterOf("REPLY", e, this.h.t, says === "yes" ? "an_yes" : says === "no" ? "an_no" : "an_maybe", box.name) } }) : await ask("cal.take", { box: box.id, email: m.id }); this.busy = ""; if (a.error) { this.h.reading(); this.h.trouble(a); return; }
    x.how = "here"; x.id = (a.v as { id?: string } | null)?.id || x.id; if (says) x.mine = says; this.h.reading(); void this.agenda?.load(); this.h.toast(this.h.t(says ? "an_sent" : "in_took")); this.h.root.querySelector<HTMLElement>(`[data-act="${act}"][data-v="${CSS.escape(v)}"], [data-act=inshow]`)?.focus({ preventScroll: true });
  }
  chose(a: string): void { this.chores?.menu(a); }
}
