/** The last small rules of LynkAds (core/ad_rest.py, catalog/ad-rest.v1.json; ADS piece 13): the book of rights to photos and videos, and the keys of a computer. */
import { AD_REST } from "./adrest.generated.js";
export type AdRightState = "over" | "soon" | "ok";
export interface AdRight { name: string; kind: string; made_by: string; until: number | null }
/** How a file's right stands. until: its last day, null when it never ends. */
export const adRight = (until: number | null, today: number): AdRightState => (until === null ? "ok" : today > until ? "over" : until - today < AD_REST.rights.soon ? "soon" : "ok");
/** The book: what needs a person first, then the soonest end, then the name. */
export function adRightsBook<T extends { name: string; until: number | null }>(rows: readonly T[], today: number): (T & { state: AdRightState })[] {
  const rank = { over: 0, soon: 1, ok: 2 }; return rows.map((r) => ({ ...r, state: adRight(r.until, today) })).sort((a, b) => rank[a.state] - rank[b.state] || (a.until ?? 1e9) - (b.until ?? 1e9) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
/** What a key does on a computer, or "": never while somebody types, never with Ctrl, Alt or the Windows or Command key. */
export const adKeyFor = (key: string, typing: boolean, held: boolean): string => (typing || held ? "" : AD_REST.keys.find(([k]) => k === key.toLowerCase())?.[1] ?? "");
