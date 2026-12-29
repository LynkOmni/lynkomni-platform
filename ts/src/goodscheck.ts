/** LynkMarket's own checks for fake goods (build section 12; leaders register market: fake_goods). Every new or changed offer of goods is looked at
 *  by itself. Signs never prove anything: enough of them open a case in LynkSafety, the offer stays as it is, and people decide on the safety desk
 *  (ts/src/safetydesk.ts, two people against an offer called a copy). Rules: catalog/goods-checks.v1.json. Times are whole minutes since 1970 (UTC). */
import { GOODS_CHECKS } from "./goodschecks.generated.js";
import { MARKET } from "./market.generated.js";
import { saMiddle } from "./safetylive.js";
import type { SafetyDesk } from "./safetydesk.js";

const GC = GOODS_CHECKS, GC_DAY = 1440;
export type GcSign = keyof typeof GC.signs;
/** One offer as the market holds it. price: whole minor units; picture: the fingerprint of its main picture; at: when it was put up or changed. */
export interface GcOffer { id: string; shop: string; handle: string; name: string; text: string; category: string; price: number; currency: string; code: string; picture: string; at: number; live: boolean; lang: string }
/** A brand its owner proved to be theirs. words: how its name is written; sellers: the handles its owner named. */
export interface GcBrand { id: string; name: string; words: string[]; sellers: string[]; proof: string; until: number; by: string; yes: string; stopped: boolean }
export interface GcSeen { signs: GcSign[]; points: number; brand: string; middle: number | null }
export interface GcRes { ok: boolean; why?: string; id?: string }

const gcPlain = (s: string): string => s.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
/** A whole word or phrase, never a part of a longer word, in any script. */
export function gcSays(text: string, word: string): boolean {
  const t = gcPlain(text), w = gcPlain(word); if (!w) return false;
  for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (!/[\p{L}\p{N}]$/u.test(t.slice(0, i)) && !/^[\p{L}\p{N}]/u.test(t.slice(i + w.length))) return true;
  return false;
}
const gcGoods = (category: string): boolean => (MARKET.categories as Readonly<Record<string, { kind: string }>>)[category]?.kind === "goods";

export class GoodsCheck {
  readonly brands: GcBrand[] = [];
  /** case -> what was seen when it was opened, for the desk alone. */
  readonly seen = new Map<string, GcSeen>();
  private readonly looked = new Map<string, Set<string>>();                              // offer -> the signs already shown to people
  constructor(readonly desk: SafetyDesk) {}

  /** A lead enters a brand with its owner's proof; it protects nothing until another person approves it. */
  addBrand(who: string, x: { name: string; words: readonly string[]; sellers: readonly string[]; proof: string; days: number }, at: number): GcRes {
    const name = x.name.trim(), words = [...new Set([name, ...x.words].map(gcPlain).filter(Boolean))];
    if (!this.desk.lead(who)) return { ok: false, why: "role" }; if (!name || Array.from(name).length > GC.brands.longest_name) return { ok: false, why: "name" };
    if (words.length > GC.brands.most_words) return { ok: false, why: "words" }; if (!x.proof.trim()) return { ok: false, why: "proof" };
    if (!Number.isInteger(x.days) || x.days < 1 || x.days > GC.brands.most_days) return { ok: false, why: "days" };
    if (this.brands.some((b) => !b.stopped && b.until > at && gcPlain(b.name) === gcPlain(name))) return { ok: false, why: "twice" };
    const b: GcBrand = { id: `brand${this.brands.length + 1}`, name, words, sellers: [...new Set(x.sellers.map((s) => gcPlain(s).replace(/^@/, "")).filter(Boolean))], proof: x.proof.trim(), until: at + x.days * GC_DAY, by: who, yes: "", stopped: false };
    this.brands.push(b); return { ok: true, id: b.id };
  }
  approveBrand(who: string, id: string): GcRes {
    const b = this.brands.find((y) => y.id === id); if (!b || b.yes || b.stopped) return { ok: false, why: "unknown" }; if (!this.desk.desks(who).length) return { ok: false, why: "role" };
    if (b.by === who) return { ok: false, why: "same_person" }; b.yes = who; return { ok: true, id };
  }
  stopBrand(who: string, id: string): GcRes { const b = this.brands.find((y) => y.id === id); if (!b || b.stopped) return { ok: false, why: "unknown" }; if (!this.desk.lead(who)) return { ok: false, why: "role" }; b.stopped = true; return { ok: true, id }; }
  protects(b: GcBrand, at: number): boolean { return b.yes !== "" && !b.stopped && at < b.until; }

  /** What was removed as a copy and still counts: decided within the year and not changed by another look. */
  private removed(shop: string, at: number): string[] {
    return this.desk.live.cases.filter((c) => c.target.owner === shop && c.decided?.decision === "remove" && c.statement?.rule === GC.decisions.reason && c.appeal?.answer !== "restored" && at - c.decided.at < GC.removed_days * GC_DAY).map((c) => c.target.ref);
  }
  /** Every sign on one offer. all: the market's offers, the removed ones too. */
  look(x: GcOffer, all: readonly GcOffer[], at: number): GcSeen {
    const says = `${x.name}\n${x.text}`, others = all.filter((y) => y.shop !== x.shop && y.live), signs: GcSign[] = [];
    const brand = this.brands.find((b) => this.protects(b, at) && !b.sellers.includes(gcPlain(x.handle)) && b.words.some((w) => gcSays(says, w)));
    if (brand) signs.push("brand"); if (GC.copy_words.some((w) => gcSays(says, w))) signs.push("says_copy");
    const gone = this.removed(x.shop, at), old = all.filter((y) => y.id !== x.id && gone.includes(y.id));
    if (old.some((y) => (x.code !== "" && y.code === x.code) || gcPlain(y.name) === gcPlain(x.name))) signs.push("back_again");
    const byShop = new Map<string, number>(); if (x.code !== "") for (const y of others) if (y.code === x.code && y.currency === x.currency) byShop.set(y.shop, Math.min(byShop.get(y.shop) ?? y.price, y.price));
    const middle = byShop.size >= GC.far_below.shops ? saMiddle([...byShop.values()]) : null;
    if (middle !== null && x.price * 10_000 < middle * GC.far_below.bp) signs.push("far_below");
    if (x.picture !== "" && others.some((y) => y.picture === x.picture && y.at < x.at)) signs.push("same_picture");
    if (gone.some((ref) => ref !== x.id)) signs.push("removed_before");
    return { signs, points: signs.reduce((n, s) => n + GC.signs[s], 0), brand: brand?.name ?? "", middle };
  }
  /** Automation goods-check: looks at the offers that are on now and opens a case where the signs are enough. It never hides, tells or decides. */
  run(all: readonly GcOffer[], at: number): string[] {
    const opened: string[] = [];
    for (const x of all) {
      if (!x.live || !gcGoods(x.category)) continue; const s = this.look(x, all, at); if (s.points < GC.opens_at) continue;
      const known = this.looked.get(x.id); if (known && s.signs.every((k) => known.has(k))) continue;
      const r = this.desk.live.ownCheck({ kind: "offer", ref: x.id, label: x.name, owner: x.shop, lang: x.lang }, GC.decisions.reason, at); if (!r.ok) continue;
      this.looked.set(x.id, new Set([...(known ?? []), ...s.signs])); this.seen.set(r.id!, s); opened.push(r.id!);
    }
    if (opened.length) this.desk.triage(at); return opened;
  }
}
