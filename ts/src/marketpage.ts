/** An item's own page on LynkMarket: details, a longer page in parts, words drafted only from what the shop filled in, and two versions
 *  compared by totals only. The same rules as core/market_page.py; contract/vectors/market.v1.json (page) proves both agree. */
import { MARKET } from "./market.generated.js";
import { mkReviewProblem } from "./market.js";

export const MPG = MARKET.page;
export type MpgDetail = (typeof MARKET.page.details)[number];
export type MpgDetails = Partial<Record<string, string>>;
export interface MpgPart { head: string; text: string; picture: string | null }
export interface MpgCount { seen: number; orders: number }
export interface MpgVersion { what: string; name?: string; picture?: string }
const mpgLen = (s: string): number => [...s].length;
export function mpgAsked(category: string): MpgDetail[] { const c = (MARKET.categories as Record<string, { group: string }>)[category]; return c ? [...(MPG.ask as unknown as Record<string, readonly MpgDetail[]>)[c.group]!] : []; }
export const mpgMissing = (category: string, d: MpgDetails): MpgDetail[] => mpgAsked(category).filter((k) => !(d[k] ?? "").trim());
function mpgBad(text: string | undefined, longest: number): "long" | "contact" | null {
  const v = (text ?? "").trim(); if (mpgLen(v) > longest) return "long";
  return v && mkReviewProblem(1, [...v].slice(0, MARKET.reviews.longest_text).join("")) === "contact_details" ? "contact" : null;
}
/** [where, why]: where is a detail's name or part:n. */
export function mpgProblems(d: MpgDetails, parts: readonly MpgPart[], pictures: readonly string[]): [string, string][] {
  const known = MPG.details as readonly string[], out: [string, string][] = Object.keys(d).filter((k) => !known.includes(k)).map((k) => [k, "kind"]);
  for (const k of MPG.details) { const b = mpgBad(d[k], MPG.longest_detail); if (b) out.push([k, b]); }
  parts.forEach((p, n) => { const b = mpgBad(p.head, MPG.longest_head) ?? mpgBad(p.text, MPG.longest_part) ?? (!p.head.trim() || !(p.text.trim() || p.picture) ? "empty" : p.picture && !pictures.includes(p.picture) ? "picture" : null); if (b) out.push([`part:${n}`, b]); });
  if (parts.length > MPG.most_parts) out.push(["parts", "many"]); return out;
}
/** Words made only from what the shop filled in: the name and one line for each detail. */
export function mpgDraft(name: string, d: MpgDetails, labels: Record<string, string>): { text: string; used: string[] } {
  const used = MPG.details.filter((k) => (d[k] ?? "").trim()); if (!used.length || !name.trim()) return { text: "", used: [] };
  const lines = [name.trim()]; for (const k of used) { const l = `${labels[k]}: ${d[k]!.trim().split(/\s+/).join(" ")}`; if (mpgLen([...lines, l].join("\n")) > MARKET.items.longest_text) break; lines.push(l); }
  return { text: lines.join("\n"), used: used.slice(0, lines.length - 1) };
}
/** Why this cannot be compared: never a price, everybody pays the same. */
export function mpgVersionProblem(v: MpgVersion, name: string, pictures: readonly string[]): "what" | "name" | "picture" | null {
  if (!(MPG.versions.what as readonly string[]).includes(v.what)) return "what"; if (v.what === "picture") return pictures.slice(1).includes(v.picture ?? "") ? null : "picture";
  const n = (v.name ?? "").trim().split(/\s+/).join(" "); return !n || n === name || mpgLen(n) > MARKET.items.longest_name || mpgBad(n, 9999) ? "name" : null;
}
/** Which one everybody sees in this hour; each hour of the day has both. */
export function mpgTurn(started: number, now: number): "a" | "b" { const h = Math.floor(now / 3600) - Math.floor(started / 3600); return h >= 0 && (h + Math.floor(h / 24)) % 2 ? "b" : "a"; }
/** better is null while the difference could be chance. */
export function mpgCompare(a: MpgCount, b: MpgCount): { enough: boolean; better: "a" | "b" | null } {
  const V = MPG.versions; if (Math.min(a.seen, b.seen) < V.visits_least) return { enough: false, better: null };
  const x = BigInt(Math.min(a.orders, a.seen)), y = BigInt(Math.min(b.orders, b.seen)), n = BigInt(a.seen), k = BigInt(b.seen), both = x + y, gap = x * k - y * n, top = gap * gap * (n + k) * 100n, low = n * k * both * (n + k - both);
  return { enough: true, better: low && top >= BigInt(V.sure) * low ? (gap > 0n ? "a" : "b") : null };
}
