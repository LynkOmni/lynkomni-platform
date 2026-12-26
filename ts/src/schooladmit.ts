/** LynkSchool's admissions (build section 9B; blueprint 69.5 and 78.18; rules in catalog/school.v1.json admissions), on LiveSchool:
 *  one form for several children, the school's own published order, offers a named person makes, and the waiting list. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const SAD = SCHOOL.admissions;
export type SaReason = (typeof SAD.criteria)[number];
export type SaState = (typeof SAD.states)[number];
export interface SaRound { id: string; name: string; cls: string; places: number; from: string; to: string; order: SaReason[]; open: boolean }
export interface SaChild { id: string; round: string; form: string; name: string; adult: boolean; facts: { sibling: boolean; staff_child: boolean; special_need: boolean; distance_m: number | null; entrance_mark: number | null }; applied: number; state: SaState; until: string | null; steps: { t: number; by: string; what: SaState | "again" | "mark"; text: string }[]; learner: string | null }
const saNo = (why: string): ScRes => ({ ok: false, why });
const saAdd = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export class LiveAdmissions {
  rounds: SaRound[] = []; children: SaChild[] = [];
  private n = 0;
  constructor(public school: LiveSchool) {}
  round(id: string): SaRound | undefined { return this.rounds.find((r) => r.id === id); }
  child(id: string): SaChild | undefined { return this.children.find((c) => c.id === id); }
  private step(c: SaChild, by: string, what: SaChild["steps"][number]["what"], text = ""): void { c.steps.push({ t: this.school.now(), by, what, text }); if (what !== "again" && what !== "mark") c.state = what; }

  /** Opens a round with its places and the order of its reasons. From then on neither the order nor the days change. */
  open(by: string, d: { name: string; cls: string; places: number; from: string; to: string; order: readonly SaReason[] }): ScRes {
    if (!this.school.can(by, SAD.decide)) return saNo("not_allowed");
    if (!d.name.trim()) return saNo("name");
    if (!this.school.cls(d.cls)) return saNo("class");
    if (!Number.isSafeInteger(d.places) || d.places < 1) return saNo("places");
    if (!scDayOk(d.from) || !scDayOk(d.to) || d.to < d.from) return saNo("days");
    if (!d.order.length || new Set(d.order).size !== d.order.length || d.order.some((o) => !(SAD.criteria as readonly string[]).includes(o))) return saNo("order");
    const id = `a${++this.n}`; this.rounds.push({ id, name: d.name.trim(), cls: d.cls, places: d.places, from: d.from, to: d.to, order: [...d.order], open: true });
    return { ok: true, id };
  }
  /** One form from a guardian for several children. A child already in the round is not taken twice. */
  apply(round: string, form: string, kids: readonly { name: string; adult?: boolean; facts?: Partial<SaChild["facts"]> }[], t = this.school.now()): ScRes & { ids?: string[] } {
    const r = this.round(round), day = this.school.today();
    if (!r || !r.open || day < r.from || day > r.to) return saNo("not_open");
    if (!form.trim()) return saNo("guardian");
    if (kids.length < SAD.children_per_form[0] || kids.length > SAD.children_per_form[1]) return saNo("children");
    const names = kids.map((k) => k.name.trim().toLowerCase());
    if (names.some((x) => !x)) return saNo("name");
    if (new Set(names).size !== names.length || this.children.some((c) => c.round === round && c.form === form && names.includes(c.name.toLowerCase()) && !["withdrawn", "declined"].includes(c.state))) return saNo("already_applied");
    if (kids.some((k) => [k.facts?.distance_m, k.facts?.entrance_mark].some((x) => x !== undefined && x !== null && (!Number.isSafeInteger(x) || x < 0)))) return saNo("figure");
    const ids = kids.map((k) => { const id = `k${++this.n}`;
      const c: SaChild = { id, round, form, name: k.name.trim(), adult: k.adult ?? false, facts: { sibling: false, staff_child: false, special_need: false, distance_m: null, entrance_mark: null, ...k.facts }, applied: t, state: "applied", until: null, steps: [], learner: null };
      this.children.push(c); this.step(c, form, "applied"); return id; });
    return { ok: true, id: ids[0]!, ids };
  }
  /** The entrance test's mark, in basis points of the full marks. */
  entrance(by: string, child: string, bp: number): ScRes {
    const c = this.child(child);
    if (!this.school.can(by, SAD.take_in)) return saNo("not_allowed");
    if (!c || !["applied", "waiting"].includes(c.state)) return saNo("no_child");
    if (!Number.isSafeInteger(bp) || bp < 0 || bp > 10_000) return saNo("figure");
    c.facts.entrance_mark = bp; this.step(c, by, "mark", String(bp)); return { ok: true };
  }
  /** The list, from the published order alone, with what put each child where they are. Someone without a figure comes after those with one. */
  list(round: string): { child: SaChild; why: SaReason[] }[] {
    const r = this.round(round); if (!r) return [];
    const key = (c: SaChild, o: SaReason): number => {
      const f = c.facts;
      return o === "sibling" ? (f.sibling ? 0 : 1) : o === "staff_child" ? (f.staff_child ? 0 : 1) : o === "special_need" ? (f.special_need ? 0 : 1) : o === "distance" ? f.distance_m ?? Number.MAX_SAFE_INTEGER : o === "entrance_mark" ? (f.entrance_mark === null ? 1 : -f.entrance_mark) : c.applied;
    };
    const order = [...r.order.filter((o) => o !== "date_applied"), "date_applied" as const];
    const eff = r.order.includes("date_applied") ? r.order : order;
    return this.children.filter((c) => c.round === round && ["applied", "waiting"].includes(c.state))
      .sort((a, b) => { for (const o of [...eff, "date_applied" as const]) { const d = key(a, o) - key(b, o); if (d) return d; } return a.id < b.id ? -1 : 1; })
      .map((child) => ({ child, why: r.order.filter((o) => (o === "sibling" || o === "staff_child" || o === "special_need" ? child.facts[o] : o === "distance" ? child.facts.distance_m !== null : o === "entrance_mark" ? child.facts.entrance_mark !== null : true)) }));
  }
  /** Places nobody holds: neither taken nor offered. An offer whose day has passed no longer holds one. */
  free(round: string): number {
    const r = this.round(round); if (!r) return 0;
    this.lapse();
    return r.places - this.children.filter((c) => c.round === round && ["offered", "accepted"].includes(c.state)).length;
  }
  /** Offers nobody answered by their day are given up, and the place is free for the next one. */
  lapse(): number {
    const day = this.school.today(); let n = 0;
    for (const c of this.children) if (c.state === "offered" && c.until! < day) { this.step(c, "system", "declined", "no_answer"); c.until = null; n++; }
    return n;
  }
  /** A named person offers a place, in the order of the list or with a reason for passing someone by. */
  offer(by: string, child: string, days: number, reason = ""): ScRes {
    const c = this.child(child);
    if (!this.school.can(by, SAD.decide)) return saNo("not_allowed");
    if (!c || !["applied", "waiting"].includes(c.state)) return saNo("no_child");
    if (!Number.isSafeInteger(days) || days < SAD.offer_days[0] || days > SAD.offer_days[1]) return saNo("days");
    if (this.free(c.round) < 1) return saNo("no_place");
    if (this.list(c.round)[0]?.child.id !== child && !reason.trim()) return saNo("out_of_order");
    c.until = saAdd(this.school.today(), days); this.step(c, by, "offered", reason.trim());
    return { ok: true, id: c.id };
  }
  /** Those left over wait, told their number in the list. */
  wait(by: string, child: string): ScRes {
    const c = this.child(child);
    if (!this.school.can(by, SAD.decide)) return saNo("not_allowed");
    if (!c || c.state !== "applied") return saNo("no_child");
    this.step(c, by, "waiting"); return { ok: true };
  }
  number(child: string): number | null { const c = this.child(child); if (!c || c.state !== "waiting") return null; return this.list(c.round).filter((x) => x.child.state === "waiting").findIndex((x) => x.child.id === child) + 1; }
  refuse(by: string, child: string, reason: string): ScRes {
    const c = this.child(child);
    if (!this.school.can(by, SAD.decide)) return saNo("not_allowed");
    if (!c || !["applied", "waiting"].includes(c.state)) return saNo("no_child");
    if (!reason.trim()) return saNo("reason_missing");
    this.step(c, by, "refused", reason.trim()); return { ok: true };
  }
  /** The family asks for a refusal to be looked at again; someone else than the person who refused puts it back on the list or upholds it. */
  askAgain(form: string, child: string, text: string): ScRes {
    const c = this.child(child);
    if (!c || c.form !== form || c.state !== "refused") return saNo("no_child");
    if (c.steps.some((s) => s.what === "again")) return saNo("asked_already");
    if (!text.trim()) return saNo("reason_missing");
    this.step(c, form, "again", text.trim()); return { ok: true };
  }
  lookAgain(by: string, child: string, back: boolean, reason: string): ScRes {
    const c = this.child(child), first = c?.steps.find((s) => s.what === "refused"), asked = c?.steps.at(-1)?.what === "again";
    if (!this.school.can(by, SAD.decide)) return saNo("not_allowed");
    if (!c || !first || !asked) return saNo("nothing_waiting");
    if (first.by === by) return saNo("own_work");
    if (!reason.trim()) return saNo("reason_missing");
    this.step(c, by, back ? "waiting" : "refused", reason.trim()); return { ok: true };
  }
  /** The guardian's own answer. Accepting puts the learner on the school's roll, with their guardian, on the first day they start. */
  answer(form: string, child: string, yes: boolean, start = this.school.today()): ScRes {
    const c = this.child(child);
    this.lapse();
    if (!c || c.form !== form || c.state !== "offered") return saNo("no_child");
    if (!yes) { this.step(c, form, "declined"); c.until = null; return { ok: true }; }
    const by = c.steps.at(-1)!.by, r = this.school.enrol(by, { name: c.name, adult: c.adult, cls: this.round(c.round)!.cls, since: start });
    if (!r.ok) return r;
    c.learner = r.id!; c.until = null; this.step(c, form, "accepted");
    if (!c.adult) this.school.addGuardian(by, r.id!, form, form, "");
    return { ok: true, id: r.id! };
  }
  withdraw(form: string, child: string): ScRes {
    const c = this.child(child);
    if (!c || c.form !== form || !["applied", "waiting", "offered"].includes(c.state)) return saNo("no_child");
    this.step(c, form, "withdrawn"); c.until = null; return { ok: true };
  }
}
