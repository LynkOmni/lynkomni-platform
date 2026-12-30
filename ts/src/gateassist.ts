/** LynkAssist in LynkGate (GATE UPDATE 90; the actions and their "never" lines are in catalog/assist.v1.json). Each skill only reads the
 *  gates' own records and gives back facts, each with the record it came from; the screen puts them into words. Nothing here changes a
 *  record. Never here: opening a gate, a price, who somebody is, whether a charge is right, or a word against a driver. */
import type { GtFlag, LiveGate } from "./gatelive.js";

export type GaWhat = "emergency" | "wrong_charge" | "please_check" | "drawer_open" | "lane_closed" | "pass_waiting";
export interface GaFact { what: GaWhat; /** The lane or site it is about. */ about: string; /** How many, or how many whole days it has waited. */ n: number; signs: GtFlag[]; source: string }
const GA_ORDER: readonly GaWhat[] = ["emergency", "wrong_charge", "please_check", "drawer_open", "lane_closed", "pass_waiting"], GA_DAY = 86_400;

/** What needs a person at the gates now, the most pressing first. A sign is something to look at, never an accusation. */
export function gaToday(G: LiveGate): GaFact[] {
  const t = G.now(), lane = (id: string): string => G.lane(id)?.name ?? "", site = (id: string): string => G.site(id)?.name ?? "", out: GaFact[] = [];
  for (const l of G.lanes) {
    if (l.urgent) out.push({ what: "emergency", about: l.name, n: 1, signs: [], source: l.id });
    else if (!G.isOpen(l.id)) out.push({ what: "lane_closed", about: l.name, n: 1, signs: [], source: l.id });
  }
  for (const d of G.disputes) if (d.state === "open") out.push({ what: "wrong_charge", about: lane(G.passed.find((p) => p.id === d.passed)?.lane ?? ""), n: Math.floor((t - d.t) / GA_DAY), signs: [], source: d.id });
  const looked = new Map<string, { n: number; signs: Set<GtFlag>; last: string }>();
  for (const p of G.passed) if (p.flags.length && t - p.t < GA_DAY) { const x = looked.get(p.lane) ?? { n: 0, signs: new Set<GtFlag>(), last: p.id }; x.n++; p.flags.forEach((f) => x.signs.add(f)); x.last = p.id; looked.set(p.lane, x); }
  for (const [id, x] of looked) out.push({ what: "please_check", about: lane(id), n: x.n, signs: [...x.signs].sort(), source: x.last });
  for (const d of G.drawers) if (d.closed === null && t - d.opened >= GA_DAY) out.push({ what: "drawer_open", about: site(d.site), n: Math.floor((t - d.opened) / GA_DAY), signs: [], source: d.id });
  for (const s of G.sites) { const k = G.passes.filter((p) => p.site === s.id && !p.cancelled && !p.used.length && t >= p.from && t < p.until); if (k.length) out.push({ what: "pass_waiting", about: s.name, n: k.length, signs: [], source: k[0]!.id }); }
  return out.sort((a, b) => GA_ORDER.indexOf(a.what) - GA_ORDER.indexOf(b.what) || b.n - a.n || (a.source < b.source ? -1 : 1));
}

export interface GaAnswer { passage: string; lane: string; t: number; opened_by: string; price: number; paid: number; /** Other charges for the same driver within a day of it. */ near: { id: string; t: number; price: number }[]; signs: GtFlag[]; words: string }
/** The facts for answering a driver who says a charge is wrong. It never says who is right: a person decides, and not the one who charged it. */
export function gaAnswer(G: LiveGate, dispute: string): GaAnswer | null {
  const d = G.disputes.find((x) => x.id === dispute), p = d && G.passed.find((x) => x.id === d.passed);
  if (!d || !p || d.state !== "open") return null;
  const near = p.who === null ? [] : G.passed.filter((x) => x.id !== p.id && x.who === p.who && x.price > 0 && Math.abs(x.t - p.t) < GA_DAY).map((x) => ({ id: x.id, t: x.t, price: x.price })).sort((a, b) => a.t - b.t);
  return { passage: p.id, lane: G.lane(p.lane)?.name ?? "", t: p.t, opened_by: p.how, price: p.price, paid: p.paid, near, signs: [...p.flags], words: d.text };
}
