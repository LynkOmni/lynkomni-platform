/** Starting quickly in LynkVote (every option on screen, piece 1): ready examples, a copy of an older vote, and voters from a file. Pure:
 *  voteorgview.ts draws it. A copy never takes the voters, the trustees, a key part, a sheet or a result with it. */
import { vgKey } from "./votedesk.js";
import type { VgElection, VgRow, VgSetup } from "./voteorg.js";

/** What associations, cooperatives, schools, companies and unions vote on most. The names of people are left for the organiser to write. */
export const VS_EXAMPLES = ["chair", "board", "bylaws", "works", "speaker", "agreement"] as const;
export type VsExample = (typeof VS_EXAMPLES)[number];
const VS_YES = ["yes", "no", "abstain"];
export function vsExample(id: VsExample, t: (k: string) => string): Omit<VgSetup, "opens" | "closes"> {
  const base = { title: t(`vg_ex_${id}`), choices: [], seats: 1, blank: true, again: true, pressure: false, majority: "simple", quorum_bp: 5000 as number | null, phones: false };
  if (id === "board") return { ...base, method: "stv", seats: 3 }; if (id === "bylaws") return { ...base, method: "yes_no", choices: [...VS_YES], majority: "two_thirds" }; if (id === "agreement") return { ...base, method: "yes_no", choices: [...VS_YES], majority: "absolute", pressure: true };
  if (id === "works") return { ...base, method: "approval", choices: [t("vg_x_hall"), t("vg_x_library"), t("vg_x_garden")], least: 1, most: 2, quorum_bp: null }; if (id === "speaker") return { ...base, method: "irv", quorum_bp: null }; return { ...base, method: "plurality" };
}
/** Everything a ballot asks and shows, and the rules; the days move to the same length from a new start. */
export function vsCopy(v: VgElection, opens: number, title: string): VgSetup {
  const { method, choices, seats, blank, again, pressure, majority, quorum_bp, phones, least, most, points, top, costs, budget_total, more, show, only, own_sign_in, written, comment, room, paper } = v;
  return { title, method, choices: [...choices], seats, blank, again, pressure, majority, quorum_bp, phones, own_sign_in: own_sign_in ?? false, least: least ?? null, most: most ?? null, points: points ?? null, top: top ?? null, costs: costs ?? null, budget_total: budget_total ?? null, only: only ? [...only] : null, written: written ?? 0, comment: comment ?? false, room: room ?? false, paper: paper ?? false, more: structuredClone(more ?? []), show: structuredClone(show ?? []), opens, closes: opens + (v.closes - v.opens) };
}
/** The second vote when nobody has more than half: the two who go on, on the same rules, counted by most votes. */
export const vsSecond = (v: VgElection, two: readonly string[], opens: number, title: string): VgSetup => ({ ...vsCopy(v, opens, title), method: "plurality", choices: [...two], more: [], show: v.show?.[0]?.names ? [{ ...v.show[0], names: two.map((n) => v.show![0]!.names![v.choices.indexOf(n)] ?? {}) }] : [] });

export const VS_FIELDS = ["ref", "name", "contact", "group", "weight"] as const;
export type VsField = (typeof VS_FIELDS)[number];
export interface VsFile { name: string; head: string[]; rows: string[][]; map: Record<VsField, number> }
const VS_WORDS: Record<VsField, RegExp> = { ref: /ref|number|num|n[°ºo]\b|id\b|member|matric/i, name: /name|nom|nombre|nome|naam|voter/i, contact: /mail|phone|tel|contact|mobile|courriel|correo/i, group: /group|class|branch|section|ward|dep|unit|region|groupe|grupo/i, weight: /weight|share|vote|poids|acci|peso/i };
const vsMail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), vsPhone = (s: string): boolean => /^\+?[\d\s().-]{8,20}$/.test(s) && s.replace(/\D/g, "").length >= 8;
/** The rows of a file with which column is what, first by its heading and then by what stands in it. The person looks and corrects. */
export function vsRead(name: string, table: readonly (readonly string[])[], labels: Partial<Record<VsField, string>> = {}): VsFile | null {
  const all = table.map((r) => r.map((c) => String(c ?? "").trim())).filter((r) => r.some(Boolean)); if (!all.length) return null;
  const width = Math.max(...all.map((r) => r.length)), first = all[0]!, body = all.slice(1), col = (i: number, rows: readonly string[][]): string[] => rows.map((r) => r[i] ?? "").filter(Boolean);
  const headed = body.length > 0 && !first.some((c) => vsMail(c) || vsPhone(c)) && first.some((c) => VS_FIELDS.some((f) => VS_WORDS[f].test(c) || (labels[f] && vgKey(labels[f]) === vgKey(c)))), rows = headed ? body : all, head = Array.from({ length: width }, (_, i) => (headed ? first[i] ?? "" : "")), used = new Set<number>(), map: Record<VsField, number> = { ref: -1, name: -1, contact: -1, group: -1, weight: -1 };
  const take = (f: VsField, i: number): void => { if (i >= 0 && map[f] < 0) { map[f] = i; used.add(i); } }, find = (fn: (i: number) => boolean): number => Array.from({ length: width }, (_, i) => i).findIndex((i) => !used.has(i) && fn(i));
  if (headed) { for (const f of VS_FIELDS) take(f, find((i) => !!labels[f] && vgKey(labels[f]) === vgKey(head[i]))); for (const f of ["contact", "ref", "weight", "group", "name"] as const) take(f, find((i) => VS_WORDS[f].test(head[i]!))); }
  const most = (i: number, fn: (s: string) => boolean): boolean => { const c = col(i, rows); return c.length > 0 && c.filter(fn).length * 2 > c.length; };
  take("contact", find((i) => most(i, (s) => vsMail(s) || vsPhone(s)))); take("name", find((i) => most(i, (s) => /\p{L}{2,}/u.test(s) && !/\d/.test(s)))); take("ref", find((i) => { const c = col(i, rows); return c.length === rows.length && new Set(c.map(vgKey)).size === c.length; }));
  return { name, head, rows, map };
}
/** The voters of a file as it is mapped now. With no column of numbers each line gets the next free one, and an empty weight is one vote. */
export function vsVoters(f: VsFile, have: ReadonlySet<string> = new Set()): VgRow[] {
  const at = (r: readonly string[], k: VsField): string => (f.map[k] < 0 ? "" : r[f.map[k]] ?? ""); let n = 0; const next = (): string => { let s = ""; do s = `M${++n}`; while (have.has(vgKey(s))); return s; };
  return f.rows.map((r) => { const w = at(r, "weight"); return { ref: f.map.ref < 0 ? next() : at(r, "ref"), name: at(r, "name"), contact: at(r, "contact"), group: at(r, "group"), weight: w === "" ? 1 : /^\d{1,9}$/.test(w) ? Number(w) : NaN }; });
}
