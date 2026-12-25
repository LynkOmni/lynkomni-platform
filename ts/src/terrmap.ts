/** LynkCRM's customer map (section 7B on the location core; catalog/forecast.v1.json territories; leader gap map_design). Where a
 *  customer is comes only from a person who typed or pasted it, never from a guess; every change is written down without the place
 *  itself. Territories are shaped by choosing customers on the map (drawn by LynkMap's map part, ts/src/fleetmap.ts): they become named customers of one territory of
 *  a model still in planning, so the engine's own rules (simulate, then someone else puts it live) stay as they are. Places are
 *  whole micro-degrees; a customer's place is a business address, never where a person or a vehicle is now. */
import { fcSubtree } from "./forecastlive.js";
import type { FcRes, LiveForecast, TerritoryModel } from "./forecastlive.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

export interface TmPlace { at: LocPlace; by: string; day: string }
/** One customer on the map: where it is and the territory it belongs to. */
export interface TmDot { account: string; territory: string | null; at: LocPlace }

/** "-1.9441, 30.0619" as any map app gives it, in any script's digits, as whole micro-degrees; null when it is not two numbers on the earth. */
export function tmPlace(text: string): LocPlace | null {
  const s = text.normalize("NFKC").replace(/[\u2212\u2012\u2013]/g, "-").replace(/[\u200e\u200f\u061c]/g, "").replace(/\p{Nd}/gu, (d) => { let c = d.codePointAt(0)!; const at = c; while (/\p{Nd}/u.test(String.fromCodePoint(c - 1)) && at - c < 9) c--; return String(at - c); });
  const m = /^\s*\(?\s*([+-]?)(\d{1,2})(?:\.(\d{1,15}))?\s*[,;\s]\s*([+-]?)(\d{1,3})(?:\.(\d{1,15}))?\s*\)?\s*$/.exec(s);
  if (!m) return null;
  const micro = (sign: string, whole: string, part = ""): number => { const v = Number(whole) * 1_000_000 + Number(part.slice(0, 6).padEnd(6, "0")) + (Number(part[6] ?? "0") >= 5 ? 1 : 0); return sign === "-" && v ? -v : v; };
  const lat = micro(m[1]!, m[2]!, m[3]), lon = micro(m[4]!, m[5]!, m[6]);
  return Math.abs(lat) <= 90_000_000 && Math.abs(lon) <= 180_000_000 ? [lat, lon] : null;
}

export class LiveTerrMap {
  places = new Map<string, TmPlace>();
  log: { at: string; who: string; kind: "place_set" | "place_cleared" | "given"; ref: string }[] = [];
  constructor(public X: LiveForecast) {}
  private person(who: string): boolean { return this.X.crm.people.some((p) => p.id === who); }
  /** A customer's place, also after two records of the same customer were merged. */
  placeOf(account: string): TmPlace | null {
    return this.places.get(account) ?? this.X.crm.accounts.filter((a) => a.gone === account).map((a) => this.places.get(a.id)).find((p) => p) ?? null;
  }
  set(account: string, at: LocPlace | null, who: string): FcRes {
    if (!this.person(who)) return { ok: false, why: "fc_why_person" };
    if (!this.X.crm.account(account)) return { ok: false, why: "fc_why_account" };
    if (!at) return { ok: false, why: "fcm_why_place" };
    this.places.set(account, { at: [...at], by: who, day: this.X.today() });
    this.log.push({ at: this.X.today(), who, kind: "place_set", ref: account });
    return { ok: true, id: account };
  }
  clear(account: string, who: string): FcRes {
    if (!this.person(who)) return { ok: false, why: "fc_why_person" };
    if (!this.places.delete(account)) return { ok: false, why: "fc_why_missing" };
    this.log.push({ at: this.X.today(), who, kind: "place_cleared", ref: account });
    return { ok: true, id: account };
  }
  missing(): string[] { return this.X.crm.liveAccounts().filter((a) => !this.placeOf(a.id)).map((a) => a.id); }
  /** Where an account belongs: in the model being planned, or as it is today. */
  territoryIn(m: TerritoryModel | undefined, account: string): string | null {
    const a = this.X.crm.account(account);
    return !m || !a ? null : m.state === "planning" ? this.X.matchIn(m, a) : this.X.territoryOf(account);
  }

  /** Every customer someone placed, in the order of the customer list. */
  dots(m: TerritoryModel | undefined): TmDot[] {
    return this.X.crm.liveAccounts().flatMap((a) => { const p = this.placeOf(a.id); return p ? [{ account: a.id, territory: this.territoryIn(m, a.id), at: p.at }] : []; });
  }

  /** The chosen customers become named customers of one territory of a model in planning, and leave every other one's own list. */
  give(modelId: string, code: string, accounts: readonly string[], who: string): FcRes {
    const m = this.X.model(modelId), to = m?.territories.find((t) => t.code === code);
    if (!m || !to) return { ok: false, why: "fc_why_territory" };
    if (to.kind === "overlay") return { ok: false, why: "fc_why_territory" };
    if (!accounts.length) return { ok: false, why: "fcm_why_none" };
    const mine = [...new Set(accounts)], left = (t: { accounts: string[] }): string[] => t.accounts.filter((a) => !mine.includes(a));
    // Without countries, having a list of its own or not decides what a territory takes (everything left over, or its industry):
    // so a choice on the map never starts or empties such a list by the way.
    if (m.territories.some((t) => t.kind !== "overlay" && !t.countries.length && (t.code === code ? !t.accounts.length : t.accounts.length > 0 && !left(t).length))) return { ok: false, why: "fcm_why_rest" };
    const keep = m.territories.map((t) => ({ ...t, accounts: [...t.accounts] })), first = this.X.setTerritory(m.id, { ...to, accounts: [...to.accounts, ...mine] }, who);
    if (!first.ok) return first;
    for (const t of keep) if (t.code !== code && t.kind !== "overlay" && t.accounts.some((a) => mine.includes(a))) {
      const r = this.X.setTerritory(m.id, { ...t, accounts: left(t) }, who);
      if (!r.ok) { m.territories = keep; return r; }
    }
    this.log.push({ at: this.X.today(), who, kind: "given", ref: `${m.id}/${code}` });
    return { ok: true, id: code, value: mine.length };
  }

  /** Each territory with everything below it: its customers, those not on the map, and the longest straight way between two of them. */
  balance(m: TerritoryModel): { territory: string; customers: number; unplaced: number; across_m: number | null }[] {
    const geo = m.territories.filter((t) => t.kind !== "overlay"), all = this.X.crm.liveAccounts().map((a) => ({ id: a.id, t: this.territoryIn(m, a.id) }));
    return geo.map((t) => {
      const under = fcSubtree(geo, t.code), mine = all.filter((a) => a.t !== null && under.includes(a.t)), at = mine.map((a) => this.placeOf(a.id)?.at).filter((p): p is LocPlace => !!p);
      let across = 0;
      at.forEach((p, i) => { for (const q of at.slice(i + 1)) across = Math.max(across, locDistanceM(p, q)); });
      return { territory: t.code, customers: mine.length, unplaced: mine.length - at.length, across_m: at.length > 1 ? across : null };
    });
  }
}
