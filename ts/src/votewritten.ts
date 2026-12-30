/** Names a voter writes and comments for the organiser (LynkVote, every option on screen, piece 4; catalog/vote.v1.json written). The port of
 *  core/vote_written.py, checked against contract/vectors/vote-written.v1.json. Words are only ever plain text. */
import { VOTE } from "./vote.generated.js";
import { textBytes } from "./votecrypto.js";

export const VWRITTEN = VOTE.written;
const wnBuiltIn = new Set(["constructor", "tostring", "valueof", "hasownproperty", "isprototypeof", "propertyisenumerable", "tolocalestring", "__proto__", "__definegetter__", "__definesetter__", "__lookupgetter__", "__lookupsetter__"]);
const wnBytes = (t: string): Uint8Array => new TextEncoder().encode(t);
const wnLong = (t: string): number => [...t].length;
const wnLetters = (t: string): number => (t.match(/\p{L}/gu) ?? []).length;
export const wnOrder = (a: string, b: string): number => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!; if (d) return d; } return x.length - y.length; };
export interface WnQuestion { method: string; candidates: readonly string[]; written?: number | null; weights?: boolean }

export const wnTidy = (text: unknown): string => String(text ?? "").normalize("NFC").replace(/\p{Cc}/gu, " ").replace(/(?![\u200c\u200d])\p{Cf}/gu, "").split(/[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/).join(" ").trim();
export const wnKey = (text: unknown): string => wnTidy(wnTidy(text).normalize("NFKC").replace(/[\u200c\u200d]/g, "")).toLowerCase();
/** How many names a voter may write on this question. */
export const wnAllowed = (q: WnQuestion): number => ((VWRITTEN.methods as readonly string[]).includes(q.method) && !q.weights ? q.written || 0 : 0);
export function wnAllowedProblem(q: WnQuestion): "kind" | "weight" | "number" | null {
  const n = q.written || 0; if (!n) return null; if (!(VWRITTEN.methods as readonly string[]).includes(q.method)) return "kind"; if (q.weights) return "weight";
  return Number.isInteger(n) && n >= 1 && n <= ((VOTE.methods as Record<string, { ballot: string }>)[q.method]!.ballot === "choose" ? 1 : VWRITTEN.most_names) ? null : "number";
}
export function wnNameProblem(text: string, listed: readonly string[], others: readonly string[] = []): "empty" | "long" | "listed" | "twice" | null {
  const t = wnTidy(text); if (wnLetters(t) < VWRITTEN.least_letters) return "empty"; if (wnLong(t) > VWRITTEN.name_longest || wnBytes(t).length > VWRITTEN.block_bytes) return "long";
  if (listed.some((x) => wnKey(x) === wnKey(t))) return "listed"; return others.some((x) => wnKey(x) === wnKey(t)) ? "twice" : null;
}
export const wnCommentTidy = (text: unknown): string => String(text ?? "").replace(/\r\n?/g, "\n").split("\n").map(wnTidy).join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
export const wnCommentProblem = (text: unknown): "long" | null => { const t = wnCommentTidy(text); return wnLong(t) > VWRITTEN.comment.longest || wnBytes(t).length > VWRITTEN.comment.blocks * VWRITTEN.block_bytes ? "long" : null; };
export const wnNameBlock = (text: unknown): Uint8Array => wnBytes(wnTidy(text));
export const wnCommentBlocks = (text: unknown): Uint8Array[] => { const raw = wnBytes(wnCommentTidy(text)), n = VWRITTEN.block_bytes; return Array.from({ length: VWRITTEN.comment.blocks }, (_, i) => raw.slice(i * n, (i + 1) * n)); };
const wnText = (raw: Uint8Array): string | null => { try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(raw); } catch { return null; } };
/** The name in one opened block, or "" where it holds none a voter's page would have sent. */
export function wnReadName(opened: bigint): string {
  const raw = textBytes(opened), t = raw?.length ? wnTidy(wnText(raw)) : ""; if (!t || wnLong(t) > VWRITTEN.name_longest || wnLetters(t) < VWRITTEN.least_letters) return "";
  return wnBuiltIn.has(wnKey(t)) ? `${t}.` : t;
}
export function wnReadComment(opened: readonly bigint[]): string {
  const raws = opened.map(textBytes); if (raws.some((r) => r === null)) return "";
  return [...wnCommentTidy(wnText(Uint8Array.from(raws.flatMap((r) => [...r!]))) ?? "")].slice(0, VWRITTEN.comment.longest).join("");
}

// ---- counting them
/** Two spellings of one person; where the second is empty that person does not stand, and the name is set aside. */
export type WnJoin = readonly [string, string];
/** Every written name under its form for comparing, with the spelling used most and how many wrote it. */
export function wnSpellings(names: readonly string[]): Map<string, [string, number]> {
  const seen = new Map<string, Map<string, number>>(); for (const t of names) { if (!t) continue; const k = wnKey(t), m = seen.get(k) ?? new Map<string, number>(); m.set(t, (m.get(t) ?? 0) + 1); seen.set(k, m); }
  return new Map([...seen].map(([k, m]) => { const l = [...m].sort((a, b) => b[1] - a[1] || wnOrder(a[0], b[0])); return [k, [l[0]![0], l.reduce((s, x) => s + x[1], 0)]]; }));
}
export function wnJoined(k: string, joins: readonly WnJoin[] = []): string { const to = new Map(joins.map(([a, b]) => [wnKey(a), wnKey(b)])), been = new Set<string>(); while (to.has(k) && !been.has(k)) { been.add(k); k = to.get(k)!; } return k; }
export function wnJoinProblem(pairs: readonly WnJoin[], a: string, b: string, names: readonly string[], listed: readonly string[]): "unknown" | "same" | "again" | "circle" | null {
  const have = new Set(names.map(wnKey)), on = new Set(listed.map(wnKey)), ka = wnKey(a), kb = wnKey(b);
  if (!have.has(ka) || (kb && !have.has(kb) && !on.has(kb))) return "unknown"; if (ka === kb || on.has(ka)) return "same"; if (pairs.some(([x]) => wnKey(x) === ka)) return "again";
  return wnJoined(kb, [...pairs, [a, b]]) === ka || wnJoined(kb, pairs) === ka ? "circle" : null;
}
export interface WnCounted { names: string[]; values: number[]; written: Record<string, number>; unnamed: number; on_ballot: number }
/** The question as if the written names had stood on the ballot (core/vote_written.py with_names). */
export function wnWithNames(q: { candidates: readonly string[] }, ballot: string, listedValues: readonly number[], rows: readonly (readonly [readonly number[], readonly string[]])[], joins: readonly WnJoin[] = []): WnCounted {
  const listed = q.candidates, n = listed.length, at = new Map(listed.map((c, i) => [wnKey(c), i])), show = wnSpellings(rows.flatMap(([, t]) => t));
  const keys = [...new Set([...show.keys()].map((k) => wnJoined(k, joins)))].filter((k) => k && !at.has(k)).sort(wnOrder), names = [...listed, ...keys.map((k) => show.get(k)?.[0] ?? joins.find(([, b]) => wnKey(b) === k)![1])];
  const place = new Map([...at, ...keys.map((k, i): [string, number] => [k, n + i])]), where = (t: string): number | null => (t ? place.get(wnJoined(wnKey(t), joins)) ?? null : null), votes = names.map(() => 0); let unnamed = 0, on_ballot = 0, values: number[] = [];
  if (ballot !== "rank") {
    listedValues.forEach((v, i) => { votes[i] = v; });
    for (const [marks, texts] of rows) { const had = new Set<number>(); marks.forEach((mark, k) => { if (!mark) return; const i = where(texts[k] ?? ""); if (i === null) unnamed++; else if (i < n && ballot === "approve") on_ballot++; else if (!had.has(i)) { had.add(i); votes[i]!++; } }); }
    values = votes;
  } else for (const [marks, texts] of rows) {
    const order = marks.filter((x) => x > 0).sort((a, b) => a - b); if (order.some((x, i) => x !== i + 1)) { values.push(...names.map((_, i) => (i ? 0 : 2))); continue; }
    const out = names.map(() => 0); let rank = 0;
    for (const i of marks.map((_, k) => k).filter((k) => marks[k]! > 0).sort((a, b) => marks[a]! - marks[b]!)) {
      const j = i < n ? i : where(texts[i - n] ?? ""); if (j === null) { unnamed++; continue; } if (j < n && i >= n && marks[j]) { on_ballot++; continue; } if (out[j]) continue; out[j] = ++rank;
    }
    for (let i = n; i < names.length; i++) votes[i]! += out[i] === 1 ? 1 : 0; values.push(...out);
  }
  return { names, values, written: Object.fromEntries(names.slice(n).map((x, i) => [x, votes[n + i]!])), unnamed, on_ballot };
}
/** One question's result as the page for everybody shows it (core/vote_written.py for_everybody). */
export function wnForEverybody<T extends object>(result: T, least: number = VOTE.small_group_min): Record<string, unknown> {
  const r = result as unknown as Record<string, unknown>; if (Array.isArray(r["questions"])) return { ...r, questions: (r["questions"] as object[]).map((q) => wnForEverybody(q, least)) }; if (!r["written"]) return r;
  const written = r["written"] as Record<string, number>, won = new Set([...((r["winners"] as string[] | undefined) ?? []), r["winner"] as string]), hide = new Set(Object.entries(written).filter(([n, v]) => v < least && !won.has(n)).map(([n]) => n));
  const out = (x: unknown): unknown => (Array.isArray(x) ? x.filter((v) => !(typeof v === "string" && hide.has(v))).map(out) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([k]) => !hide.has(k)).map(([k, v]) => [k, out(v)])) : x);
  const kept = out(Object.fromEntries(Object.entries(r).filter(([k]) => !["joined", "unnamed", "on_ballot"].includes(k)))) as Record<string, unknown>;
  return { ...kept, other_names: Object.entries(written).reduce((s, [n, v]) => s + (hide.has(n) ? v : 0), 0) + ((r["unnamed"] as number) ?? 0) + ((r["on_ballot"] as number) ?? 0) };
}
