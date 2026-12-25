/** The rarer appointments of a guest in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json): an office with one place for each person, a day in several steps,
 *  a nurse who comes home, a vaccine whose second dose is kept, a talk at an hour that is day for everyone, who may see a child's visit, and a person or a place that changes.
 *  On ts/src/apptlive.ts; drawn inside ts/src/bookcare.ts. Words bc_q_ (web/bookcust). */
import { AmDoses, AmLeaves, AmPublic, amFirst, amMay, amReplace, amRound, amShared, amWrongDoor } from "./apptlive.js";
import { bkDate, bkDay } from "./booklive.js";
import type { MpHost, MpOrder } from "./bookmore.js";
import { VsPlan } from "./visitlive.js";

export type QcId = "office" | "spa" | "home" | "jab" | "talk";
export type QcChange = "leaves" | "stand" | "moved";
/** The pieces of screen that the page lends. */
export interface QcPage { locale: string; t: (w: string, v?: Record<string, string | number>) => string; e: (s: string) => string; num: (n: number) => string; money: (n: number) => string; clock: (s: number) => string; when: (s: number) => string; date: (d: string) => string; at: (day: string, minute: number) => number; info: (text: string, level?: "info" | "warning" | "success", more?: object) => string; facts: (l: readonly string[]) => string; h2: (s: string) => string; sub: (s: string) => string; btn: (act: string, word: string, kind?: "primary" | "secondary", net?: boolean) => string; acts: (...b: string[]) => string; pick: (id: string, label: string, value: string, list: readonly [string, string][], order?: string) => string; ticks: (...l: string[]) => string; tick: (id: string, on: boolean, word: string) => string; box: (title: string, body: string, acts: string) => string }
interface QcAdult { may: Set<string>; until: number | null }
const QC_STEPS = [{ id: "massage", min: 60, gap: 15 }, { id: "steam", min: 30, gap: 15 }, { id: "tea", min: 30, gap: 0 }] as const, QC_ALL = QC_STEPS.reduce((n, s) => n + s.min + s.gap, 0), QC_WINDOWS = [480, 600, 840] as const, QC_WAY = 900, QC_SECOND: readonly [number, number] = [21, 42], QC_STREETS = { old: "4 Harbour Street", now: "12 Lake Road" };
export class ClinicPart {
  /** Forty places on the days that are open, ten of them kept for people who come to the desk. */
  office = new AmPublic(40, 10);
  doses = new AmDoses(20, 5, QC_SECOND);
  rooms = new VsPlan();
  second = 28;
  sees = new Map<string, Map<"parent" | "grand", QcAdult>>();
  seconds = new Map<string, number>();
  behind = new Map<string, number>();
  leaving = new Map<string, AmLeaves>();
  moved_by = "";
  constructor(private h: MpHost, private p: () => QcPage) { for (const s of QC_STEPS) for (const n of s.id === "tea" ? [1, 2, 3] : [1, 2]) this.rooms.add({ id: `${s.id}${n}`, kind: s.id, after: 600 }); }
  static is(id: string): id is QcId { return ["office", "spa", "home", "jab", "talk"].includes(id); }
  /** The steps with a room for each, or nothing at all. */
  private walk(by: string, at: number): { at: number; units: string[][] } | null { return amFirst(this.rooms, by, QC_STEPS.map((s) => ({ needs: [{ kind: s.id }], min: s.min, gap: s.gap })), at, at + QC_ALL * 60, QC_ALL * 60); }
  /** The first half hour that is free for all three, each in their own zone. */
  talk(): number | null { const today = bkDate(this.h.now(), this.h.zone()), of = (zone: string, from: number, to: number): { zone: string; free: { day: string; from: number; to: number }[] } => ({ zone, free: [1, 2, 3].map((d) => ({ day: bkDay(today, d), from, to })) }); return amShared([of(this.h.zone(), 420, 1320), of("Europe/London", 480, 1260), of("America/New_York", 420, 1260)], 30); }
  slots(id: QcId, day: string, mine: boolean): number[] {
    const p = this.p(), now = this.h.now(), good = (l: number[]): number[] => l.filter((m) => p.at(day, m) > now); if (id === "office") return mine ? [] : good([480, 510, 540, 600, 660, 720, 840, 900]);
    if (id === "home") return good([...QC_WINDOWS]); if (id === "jab") return good([540, 570, 600, 660, 720, 840]); if (id === "talk") { const t = this.talk(); return t === null ? [] : [Math.round((t - p.at(day, 0)) / 60)]; }
    return good([540, 600, 660, 720, 780, 840, 900]).filter((m) => { const r = this.walk("look", p.at(day, m)); this.rooms.leave("look"); return !!r; });
  }
  /** The talk sets its own day. */
  day(id: QcId, day: string): string { const t = id === "talk" ? this.talk() : null; return t === null ? day : bkDate(t, this.h.zone()); }
  label(id: QcId, at: number): string { const p = this.p(); return id === "home" ? this.between(at) : p.clock(at); }
  private between(at: number): string { const p = this.p(); return p.t("bc_q_between", { a: p.clock(at), b: p.clock(at + 7200) }); }
  /** What stands above the price, before booking. */
  about(id: QcId, at: number, mine: boolean): string {
    const p = this.p(); if (id === "office") return `${mine ? p.info(p.t("bc_q_limit"), "warning") : ""}${p.facts([p.t("bc_q_one"), p.t("bc_q_desk", { n: p.num(10) })])}`; if (!at) return "";
    if (id === "spa") return this.steps(at); if (id === "home") return p.facts([p.t("bc_q_home_how")]); if (id === "talk") return this.hours(at);
    return `${p.pick("second", p.t("bc_q_second"), String(this.second), this.later(at, QC_SECOND[0], QC_SECOND[1]))}${p.facts([p.t("bc_q_range", { a: p.num(QC_SECOND[0]), b: p.num(QC_SECOND[1]) })])}`;
  }
  private later(first: number, a: number, b: number): [string, string][] { const p = this.p(), d = bkDate(first, this.h.zone()); return Array.from({ length: Math.floor((b - a) / 7) + 1 }, (_, i): [string, string] => [String(a + i * 7), p.date(bkDay(d, a + i * 7))]); }
  private steps(at: number): string { const p = this.p(); let t = at; const l = QC_STEPS.map((s) => { const w = `${p.clock(t)}–${p.clock(t + s.min * 60)} ${p.t(`bc_q_${s.id}`)}`; t += (s.min + s.gap) * 60; return w; }); return `${p.h2(p.t("bc_q_steps"))}${p.facts([...l, p.t("bc_q_quiet", { n: p.num(QC_STEPS[0].gap) })])}`; }
  private hours(at: number): string { const p = this.p(), c = (zone: string): string => new Intl.DateTimeFormat(p.locale, { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(at * 1000); return `${p.info(p.t("bc_q_talk_how"))}${p.facts([`Leo: ${c("Europe/London")}`, `Nia: ${c("America/New_York")}`])}`; }
  /** The nurse's own round of that day: when she stands at this door, and whether that is after the promised hours. */
  round(o: MpOrder): { at: number; late: boolean } {
    const p = this.p(), day = bkDate(o.at, this.h.zone()), at = (m: number): number => p.at(day, m), l = [{ id: "me", from: o.at, to: o.at + 7200, min: 30 }, { id: "a", from: at(480), to: at(600), min: 40 }, { id: "b", from: at(600), to: at(720), min: 45 }, { id: "c", from: at(840), to: at(960), min: 30 }], start = at(480) + (this.behind.get(o.id) ?? 0) * 60, r = amRound("clinic", start, l, () => QC_WAY);
    let t = start; for (const id of r.order) { const v = l.find((x) => x.id === id)!, come = Math.max(t + QC_WAY, v.from); if (id === "me") return { at: come, late: r.late.includes("me") }; t = come + v.min * 60; } return { at: o.at, late: false };
  }
  /** Places, rooms and doses together with the booking; a code says what is wrong. */
  hold(id: QcId, key: string, day: string, at: number): number[] | string { if (at <= this.h.now()) return "bo_why_full"; if (id === "spa") return this.walk(key, at) ? [at] : "bo_why_full"; if (id === "jab") return [at, this.p().at(bkDay(day, this.second), Math.round((at - this.p().at(day, 0)) / 60))]; return [at]; }
  booked(id: QcId, o: MpOrder, child: boolean): boolean {
    if (id === "office" && this.office.take(bkDate(o.at, this.h.zone()), this.h.me, "online") !== "ok") return false; if (id === "jab") { if (!this.doses.first()) return false; this.seconds.set(o.id, this.second); }
    if (child) this.sees.set(o.id, new Map([["parent", { may: new Set(["see", "book", "cancel"]), until: null }], ["grand", { may: new Set(["see"]), until: o.at + 86400 }]])); return true;
  }
  drop(id: QcId, key: string, o: MpOrder): void { if (id === "spa") this.rooms.leave(key); if (o.state !== "booked") return; if (id === "office") this.office.leave(bkDate(o.at, this.h.zone()), this.h.me, "online"); if (id === "jab") this.doses.gives_back(); }
  child(o: MpOrder): boolean { return this.sees.has(o.id); }
  /** What stands on the booking. */
  order(id: string, o: MpOrder): string { const p = this.p(); if (id === "spa") return this.steps(o.at); if (id === "talk") return this.hours(o.at); if (id === "jab") return p.info(p.t("bc_q_kept"), "success"); if (id !== "home") return ""; const r = this.round(o); return r.late ? p.info(p.t("bc_q_late", { time: p.clock(r.at) }), "warning") : p.info(p.t("bc_q_about", { time: p.clock(r.at) })); }
  /** A nurse who comes after the promised hours can be cancelled for nothing. */
  free(id: string, o: MpOrder): boolean { return id === "home" && this.round(o).late; }
  /** Another day for the second dose: outside the right days a nurse decides. */
  secondBox(o: MpOrder, n: string): string { const p = this.p(), at = o.at, w = this.doses.when(0, Number(n)); return p.box(p.t("bc_q_move"), `${p.pick("second_to", p.t("bc_q_second"), n, this.later(at, 14, 56))}${w === "ok" ? "" : p.info(p.t(w === "too_soon" ? "bc_q_soon" : "bc_q_far"), "warning", { how: p.t("bc_q_nurse") })}`, w === "ok" ? p.btn("second", p.t("bc_q_move"), "primary") : ""); }
  moveSecond(o: MpOrder, n: string, days: number[]): boolean { if (this.doses.when(0, Number(n)) !== "ok") return false; const d = bkDate(o.at, this.h.zone()), p = this.p(); days[1] = p.at(bkDay(d, Number(n)), Math.round((o.at - p.at(d, 0)) / 60)); this.seconds.set(o.id, Number(n)); return true; }
  whoBox(o: MpOrder): string {
    const p = this.p(), m = this.sees.get(o.id)!, now = this.h.now(), may = (id: "parent" | "grand", what: "see" | "cancel"): boolean => { const a = m.get(id)!; return amMay({ id, as: id === "parent" ? "parent" : "guardian", may: [...a.may], until: a.until }, { private: false }, what, now); };
    return p.box(p.t("bc_q_who"), `${p.sub(p.t("bc_q_who_how"))}${(["parent", "grand"] as const).map((id) => `${p.h2(p.t(`bc_q_${id}`))}${m.get(id)!.until !== null ? p.sub(p.t("bc_v_until", { date: p.when(m.get(id)!.until!) })) : ""}${p.ticks(p.tick(`may_see_${id}`, may(id, "see"), p.t("bc_q_see")), p.tick(`may_cancel_${id}`, may(id, "cancel"), p.t("bc_q_cancel")))}`).join("")}`, "");
  }
  setMay(o: MpOrder, f: string, on: boolean): void { const [, what, id] = f.split("_") as [string, string, "parent" | "grand"], a = this.sees.get(o.id)?.get(id); if (!a) return; if (on) { a.may.add(what); a.may.add("see"); } else { a.may.delete(what); if (what === "see") a.may.clear(); } }
  /** A person who leaves, somebody who stands in, or a place that moved: said on the booking, and only the guest chooses. */
  change(c: QcChange, o: MpOrder): string {
    const p = this.p(); if (c === "leaves") return `<section class="bc-ask">${p.info(p.t("bc_q_leaves"), "warning")}${p.acts(p.btn("choose:other", p.t("bc_q_other"), "primary"), p.btn("choose:keep", p.t("bc_q_wait")), p.btn("choose:money", p.t("bc_l_back")))}</section>`;
    if (c === "moved") return p.info(p.t("bc_q_moved", { address: QC_STREETS.now }), "warning"); const r = amReplace(o.at, 45, this.h.now(), [{ id: "b", has: ["nurse"], free: true }], ["nurse"]); return r.by ? p.info(p.t("bc_q_stand")) : "";
  }
  /** Which word says what happens now. */
  says(o: MpOrder, x: "other" | "wait" | "cancel"): string { const L = this.leaving.get(o.id) ?? new AmLeaves([{ id: o.id, customer: this.h.me, paid: o.paid }]); this.leaving.set(o.id, L); L.say(this.h.me, x); return x === "other" ? "bc_q_other_did" : "bc_q_wait_did"; }
  /** A fee for not coming, taken from someone who was sent the old address. */
  fee(o: MpOrder): number { return amWrongDoor({ address: QC_STREETS.old, t: o.at - 86400 * 3 }, [{ address: QC_STREETS.old, from: 0 }, { address: QC_STREETS.now, from: o.at - 86400 * 2 }], o.at, false, o.paid).back; }
}
