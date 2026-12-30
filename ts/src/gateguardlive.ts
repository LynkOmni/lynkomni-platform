/** What a guard does at a gate beside letting people in (GATE UPDATE, master blueprint 90; catalog/gate.v1.json "guarding"; the owner's
 *  rule of 29 December 2026, claude/lynkomni-options-lynkgate.md piece 3): finding a person or a vehicle, a visitor nobody expected,
 *  what happened with its pictures, and pictures of cars. It stands on LiveGate; the asking is LiveGateAsks. */
import { GATE_RULES } from "./gate.generated.js";
import type { GtAccount, GtRes, LiveGate } from "./gatelive.js";

const GUR = GATE_RULES.guarding, guNo = (why: string): GtRes => ({ ok: false, why });
export type GuKind = (typeof GUR.happened)[number];
export interface GuNote { id: string; site: string; t: number; by: string; kind: GuKind; text: string; pics: string[] }
export interface GuPic { id: string; site: string; t: number; by: string; /** The passage the car went through. */ passed: string; src: string }
export const guName = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();

export class LiveGateGuard {
  notes: GuNote[] = [];
  pics: GuPic[] = [];
  private n = 0;
  constructor(public g: LiveGate) {}
  private may(by: string, what: "booth" | "manage"): boolean { const r = this.g.people.find((p) => p.id === by)?.role; return !!r && (GATE_RULES.roles[what] as readonly string[]).includes(r); }
  /** By a part of the name, or by the whole plate or tag. Nothing typed finds nobody: a guard never scrolls through everybody. */
  find(site: string, text: string): { account: GtAccount; inside: boolean }[] {
    const q = guName(text), c = text.trim() ? this.g.codeOf(text) : null; if (q.length < 2) return [];
    return this.g.accounts.filter((a) => !a.closed && (a.site === null || a.site === site) && (guName(a.name).includes(q) || (!!c && (a.plates.includes(c) || a.tags.includes(c))))).slice(0, GUR.find_most).map((account) => ({ account, inside: this.g.inside(account.id, site) }));
  }
  /** A visitor nobody expected, let in by the guard's own decision: always with a reason, for one visit today. */
  write(site: string, x: { name: string; plate?: string; why: string }, by: string): GtRes & { qr?: string } {
    if (!this.may(by, "booth")) return guNo("not_allowed"); if (!x.name.trim()) return guNo("name_missing"); if (x.why.trim().length < GATE_RULES.remote.reasons_min) return guNo("reason_missing"); if (x.plate?.trim() && !this.g.codeOf(x.plate)) return guNo("plate");
    const g = this.g, end = (Math.floor((g.now() + g.offset) / 86_400) + 1) * 86_400 - g.offset; return g.invite({ kind: "visitor", site, name: x.name, from: g.now(), until: end, ...(x.plate?.trim() ? { plate: x.plate } : {}) }, by);
  }
  /** What happened, as the guard wrote it. It is never changed; a mistake is put right by another line. */
  happened(site: string, x: { kind: GuKind; text: string; pics: readonly string[] }, by: string): GtRes {
    if (!this.may(by, "booth")) return guNo("not_allowed"); if (!(GUR.happened as readonly string[]).includes(x.kind)) return guNo("types"); if (!x.text.trim()) return guNo("text_missing"); if (x.pics.length > GUR.pictures) return guNo("too_many");
    const id = `gu${++this.n}`; this.notes.push({ id, site, t: this.g.now(), by, kind: x.kind, text: x.text.trim().slice(0, GUR.text_max), pics: [...x.pics] }); return { ok: true, id };
  }
  /** A picture of the car that just went through. */
  picture(passed: string, src: string, by: string): GtRes { const p = this.g.passed.find((q) => q.id === passed); if (!p) return guNo("no_passage"); if (!this.may(by, "booth")) return guNo("not_allowed"); const id = `gp${++this.n}`; this.pics.push({ id, site: p.site, t: this.g.now(), by, passed, src }); return { ok: true, id }; }
  /** Pictures go by themselves after their days; what was written stays for its own time. */
  tick(): void { const t = this.g.now(); this.pics = this.pics.filter((p) => t < p.t + GUR.car_days * 86_400); this.notes = this.notes.filter((n) => t < n.t + GUR.happened_days * 86_400); }
  /** A guard sees that there is a picture; only a manager or the owner sees it. */
  seen(site: string, by: string): { notes: GuNote[]; pics: GuPic[]; open: boolean } { this.tick(); const open = this.may(by, "manage"); return { open, notes: this.notes.filter((n) => n.site === site).reverse(), pics: this.pics.filter((p) => p.site === site).reverse().map((p) => (open ? p : { ...p, src: "" })) }; }
}
