/** Friends who choose their own places on one LynkLayout, each on their own phone (SEAT, owner 25 December 2026; section 8; blueprint 64.12.12): everybody sees what the
 *  others chose, nobody takes a friend's place, and who has not chosen gets the nearest free place. Choosing holds nothing: the places are held, once and all together,
 *  by the service that sells them. services/layouts.py keeps who chose what in the cloud, behind a link that ends. */
import type { PlacePlan, PpPlace } from "./placeplan.js";

export type PtDone = "ok" | "taken" | "friend" | "none";
export class PlanTogether {
  picks = new Map<string, string>();
  constructor(readonly who: readonly string[], private P: PlacePlan, private taken: () => ReadonlySet<string>) {}
  /** Places that may be chosen: free, open and for anybody. A companion's place goes only with the wheelchair beside it, so it is not here. */
  private free(): PpPlace[] { const t = this.taken(); return this.P.places().filter((x) => !["closed", "companion", "women"].includes(x.mark) && !t.has(x.id) && !this.P.sold.has(x.id)); }
  whose(id: string): string { return [...this.picks].find(([, i]) => i === id)?.[0] ?? ""; }
  /** One place each: another one changes it, the same one gives it back. */
  pick(who: string, id: string): PtDone {
    if (!this.who.includes(who)) return "none"; if (this.picks.get(who) === id) { this.picks.delete(who); return "ok"; }
    const by = this.whose(id); if (by) return "friend"; if (!this.free().some((x) => x.id === id)) return "taken"; this.picks.set(who, id); return "ok";
  }
  /** A place that was sold meanwhile is nobody's choice any more: whose it was. */
  lost(): string[] { const ok = new Set(this.free().map((x) => x.id)), out = [...this.picks].filter(([, i]) => !ok.has(i)).map(([w]) => w); for (const w of out) this.picks.delete(w); return out; }
  /** Everybody's place: who has not chosen gets the free place nearest to the others, in the same row where there is one; a wheelchair place is never given unasked. null when they do not all fit. */
  all(): Map<string, string> | null {
    const out = new Map(this.picks), places = new Map(this.P.places().map((x) => [x.id, x])), left = this.who.filter((w) => !out.has(w)); if (!left.length) return out;
    if (!out.size) { const l = this.P.best(this.who.length, this.taken()); if (l) return new Map(this.who.map((w, i) => [w, l[i]!])); }
    for (const w of left) {
      const used = new Set(out.values()), at = [...used].map((i) => places.get(i)!), near = (x: PpPlace): number => (at.length ? Math.min(...at.map((a) => Math.hypot(a.x - x.x, a.y - x.y) * (a.part === x.part && a.row === x.row ? 1 : 3))) : 0);
      const l = this.free().filter((x) => x.mark !== "wheelchair" && !used.has(x.id)), best = l.reduce<PpPlace | null>((b, x) => (!b || near(x) < near(b) ? x : b), null); if (!best) return null; out.set(w, best.id);
    }
    return out;
  }
}
