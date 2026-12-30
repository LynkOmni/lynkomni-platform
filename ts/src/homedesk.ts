/** Between a business and the people of its homes (build section 9B; catalog/property.v1.json desk), on LynkProperty's own agreements:
 *  asking to change a home, the papers of a house, and an association's meetings. A no always says why; a second person looks at what
 *  everybody will read. */
import type { LiveTogether } from "./propertycare.js";
import { PROPERTY } from "./property.generated.js";
import type { LetRes, LiveProperty } from "./propertylive.js";

const HDR = PROPERTY.desk, hdNo = (why: string): LetRes => ({ ok: false, why });
export interface HdWish { id: string; lease: string; person: string; day: string; what: string; state: "asked" | "yes" | "no" | "back"; by: string | null; words: string; answered: string | null }
export interface HdFile { name: string; type: string; data: Uint8Array }
export interface HdPaper { id: string; place: string; title: string; text: string; file: HdFile | null; day: string; by: string; ok: string | null; ended: boolean }
export interface HdMeeting { id: string; place: string; what: string; where: string; at: number; agenda: string[]; by: string; here: string[]; notes: { text: string; by: string; ok: string | null } | null }

/** The kind of a file is read from its own bytes, never from its name. */
export function hdType(b: Uint8Array): string | null {
  const at = (s: string, i = 0): boolean => [...s].every((c, k) => b[i + k] === c.charCodeAt(0)); return at("%PDF-") ? "application/pdf" : b[0] === 0x89 && at("PNG", 1) ? "image/png" : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : at("RIFF") && at("WEBP", 8) ? "image/webp" : null;
}

export class LiveHomeDesk {
  wishes: HdWish[] = []; papers: HdPaper[] = []; meetings: HdMeeting[] = []; private n = 0;
  constructor(readonly h: LiveProperty, private now: () => number) {}
  private can(by: string): boolean { return this.h.can(by, HDR.set); }
  private lives(person: string, place: string): boolean { return this.h.leases.some((l) => l.tenants.includes(person) && !!l.signed[person] && this.h.state(l) !== "ended" && this.h.placeOf(l).id === place); }

  // ---- asking to change a home ----
  ask(person: string, lease: string, what: string): LetRes {
    const l = this.h.lease(lease), w = what.trim(); if (!l?.tenants.includes(person) || !l.signed[person] || this.h.state(l) === "ended") return hdNo("not_allowed"); if (!w) return hdNo("what"); if (w.length > HDR.words_most) return hdNo("too_long"); if (this.wishes.filter((x) => x.lease === lease && x.state === "asked").length >= HDR.open_most) return hdNo("limit");
    const id = `w${++this.n}`; this.wishes.push({ id, lease, person, day: this.h.today(), what: w, state: "asked", by: null, words: "", answered: null }); return { ok: true, id };
  }
  takeBack(person: string, id: string): LetRes { const w = this.wishes.find((x) => x.id === id); if (!w || w.person !== person || w.state !== "asked") return hdNo("nothing_waiting"); w.state = "back"; return { ok: true }; }
  /** Yes, with what has to be kept to, or no with the reason. The answer never changes; a new wish may be asked. */
  answer(by: string, id: string, yes: boolean, words = ""): LetRes {
    const w = this.wishes.find((x) => x.id === id), s = words.trim(); if (!this.can(by)) return hdNo("not_allowed"); if (!w || w.state !== "asked") return hdNo("nothing_waiting"); if (w.person === by) return hdNo("own_work"); if (!yes && !s) return hdNo("reason"); if (s.length > HDR.words_most) return hdNo("too_long");
    w.state = yes ? "yes" : "no"; w.by = by; w.words = s; w.answered = this.h.today(); return { ok: true };
  }
  /** Everybody who shares a home sees what was asked for it. */
  wishesOf(person: string, lease: string): HdWish[] { return this.h.lease(lease)?.tenants.includes(person) ? this.wishes.filter((x) => x.lease === lease && x.state !== "back").reverse() : []; }
  wishesAt(place: string): HdWish[] { return this.wishes.filter((x) => x.state !== "back" && this.h.placeOf(this.h.lease(x.lease)!).id === place).reverse(); }

  // ---- the papers of a house ----
  addPaper(by: string, place: string, d: { title: string; text?: string; file?: { name: string; data: Uint8Array } | null }): LetRes {
    const title = d.title.trim(), text = (d.text ?? "").trim(), f = d.file ?? null, type = f ? hdType(f.data) : null; if (!this.can(by)) return hdNo("not_allowed"); if (!this.h.place(place)) return hdNo("place"); if (!title || (!text && !f)) return hdNo("what"); if (title.length > HDR.title_most || text.length > HDR.paper_most) return hdNo("too_long"); if (f && !type) return hdNo("file_kind"); if (f && f.data.length > HDR.file_bytes) return hdNo("file_big"); if (this.papersAt(place).length >= HDR.papers_most) return hdNo("limit");
    const id = `p${++this.n}`; this.papers.push({ id, place, title, text, file: f ? { name: f.name.slice(0, 120), type: type!, data: f.data } : null, day: this.h.today(), by, ok: null, ended: false }); return { ok: true, id };
  }
  okPaper(by: string, id: string): LetRes { const p = this.papers.find((x) => x.id === id); if (!this.can(by)) return hdNo("not_allowed"); if (!p || p.ok || p.ended) return hdNo("nothing_waiting"); if (p.by === by) return hdNo("own_work"); p.ok = by; return { ok: true }; }
  endPaper(by: string, id: string): LetRes { const p = this.papers.find((x) => x.id === id); if (!this.can(by)) return hdNo("not_allowed"); if (!p || p.ended) return hdNo("nothing_waiting"); p.ended = true; p.file = null; return { ok: true }; }
  papersAt(place: string): HdPaper[] { return this.papers.filter((x) => x.place === place && !x.ended).reverse(); }
  papersFor(person: string): HdPaper[] { return this.papers.filter((x) => x.ok && !x.ended && this.lives(person, x.place)).reverse(); }

  // ---- an association's meetings ----
  call(by: string, G: LiveTogether, d: { what: string; where: string; at: number; agenda: readonly string[] }): LetRes {
    const agenda = d.agenda.map((x) => x.trim()).filter(Boolean); if (!this.h.can(by, PROPERTY.together.set)) return hdNo("not_allowed"); if (!d.what.trim() || !d.where.trim() || !agenda.length) return hdNo("what"); if (agenda.length > HDR.agenda_most || [d.what, d.where, ...agenda].some((x) => x.length > HDR.title_most * 2)) return hdNo("too_long"); if (!Number.isSafeInteger(d.at) || d.at <= this.now()) return hdNo("days");
    const id = `m${++this.n}`; this.meetings.push({ id, place: G.place, what: d.what.trim(), where: d.where.trim(), at: d.at, agenda, by, here: [], notes: null }); return { ok: true, id };
  }
  private meet(id: string): HdMeeting | undefined { return this.meetings.find((x) => x.id === id); }
  drop(by: string, id: string): LetRes { const m = this.meet(id); if (!this.h.can(by, PROPERTY.together.set)) return hdNo("not_allowed"); if (!m || m.at <= this.now()) return hdNo("nothing_waiting"); this.meetings = this.meetings.filter((x) => x !== m); return { ok: true }; }
  /** Which homes were there: their weight counts, never who spoke. */
  here(by: string, id: string, unit: string, G: LiveTogether): LetRes { const m = this.meet(id); if (!this.h.can(by, PROPERTY.together.set)) return hdNo("not_allowed"); if (!m || m.notes?.ok || G.place !== m.place || !G.weights[unit]) return hdNo("nothing_waiting"); if (m.at > this.now()) return hdNo("not_ended"); m.here = m.here.includes(unit) ? m.here.filter((u) => u !== unit) : [...m.here, unit]; return { ok: true }; }
  /** The weight that was there, in basis points of all of it. */
  shareHere(m: HdMeeting, G: LiveTogether): number { const all = Object.values(G.weights).reduce((n, x) => n + x, 0); return all ? Math.floor((m.here.reduce((n, u) => n + (G.weights[u] ?? 0), 0) * 10_000) / all) : 0; }
  write(by: string, id: string, text: string): LetRes { const m = this.meet(id), s = text.trim(); if (!this.h.can(by, PROPERTY.together.set)) return hdNo("not_allowed"); if (!m || m.notes?.ok) return hdNo("nothing_waiting"); if (m.at > this.now()) return hdNo("not_ended"); if (!s) return hdNo("what"); if (s.length > HDR.paper_most) return hdNo("too_long"); m.notes = { text: s, by, ok: null }; return { ok: true }; }
  okNotes(by: string, id: string): LetRes { const m = this.meet(id); if (!this.h.can(by, PROPERTY.together.set)) return hdNo("not_allowed"); if (!m?.notes || m.notes.ok) return hdNo("nothing_waiting"); if (m.notes.by === by) return hdNo("own_work"); m.notes.ok = by; return { ok: true }; }
  /** For whoever speaks for a unit: the next meetings, and past ones with their notes once a second person agreed them. */
  meetingsFor(person: string, G: LiveTogether): (Omit<HdMeeting, "notes" | "here" | "by"> & { notes: string })[] { return Object.values(G.speaks).includes(person) ? this.meetings.filter((m) => m.place === G.place && (m.at > this.now() || m.notes?.ok)).sort((a, b) => b.at - a.at).map(({ id, place, what, where, at, agenda, notes }) => ({ id, place, what, where, at, agenda, notes: notes?.ok ? notes.text : "" })) : []; }
}
