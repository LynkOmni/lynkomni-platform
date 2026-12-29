/** Moving to LynkSupport from another help desk (SUPPORT, 2026-12-29), the TypeScript of core/own_move.py: the file is read, its columns are found by their names, each row
 *  is checked before anything joins, and old tickets stand in a list of their own. contract/vectors/own-move.v1.json decides (python3 tools/own_move_vectors.py). */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { spLimit } from "./supportplan.js";
import type { SpTier } from "./supportplan.js";
import type { OhRes, OwnHelpDesk } from "./ownhelp.js";

const OM = SUPPORT_PLANS.desk.move;
export type OmKind = keyof typeof OM.kinds;
export interface OmArticle { title: string; text: string; section: string; lang: string }
export interface OmPerson { username: string; name: string; team: string; lang: string; role: string }
export interface OmTicket { number: string; title: string; text: string; answer: string; name: string; done: boolean; made: number | null; solved: number | null; labels: string[] }
export interface OmBad { row: number; field: string; why: "column" | "rows" | "empty" | "username" | "date" | "old" | "twice" }
export interface OmReport<T> { good: T[]; bad: OmBad[]; count: number }
const omMail = (): RegExp => /[^\s<>()[\],;:"']+@[^\s<>()[\],;:"']+\.[A-Za-z]{2,}/g, omPhone = (): RegExp => /\+[0-9][0-9 ().-]{6,}[0-9]/g;
const omKey = (x: string): string => x.toLowerCase().replace(/[^a-z0-9]/g, "");
export const omFields = (kind: OmKind): string[] => Object.keys(OM.kinds[kind].fields);
export const omMust = (kind: OmKind): readonly string[] => OM.kinds[kind].must;

/** How many days this desk keeps a solved ticket: its own rule or its plan's history, the shorter one; 0 keeps all. */
export function omKept(tier: SpTier, own: number): number { const m = spLimit(tier, "history_months"), x = [own, m ? m * 31 : 0].filter(Boolean); return x.length ? Math.min(...x) : 0; }
/** The rows of a file; a cell in quotes may hold the separator, quotes and several lines. */
export function omRows(raw: string): string[][] {
  const text = raw.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n"), head = text.replace(/"[^"]*"/g, "").split("\n")[0]!, many = (c: string): number => head.split(c).length - 1, sep = ["\t", ";", ","].reduce((a, b) => (many(b) > many(a) ? b : a));
  const out: string[][] = []; let row: string[] = [], cur = "", q = false; const end = (): void => { row.push(cur.trim()); cur = ""; if (row.some(Boolean)) out.push(row); row = []; };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]!;
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i += 1; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"' && !cur.trim()) { q = true; cur = ""; } else if (c === sep) { row.push(cur.trim()); cur = ""; } else if (c === "\n") end(); else cur += c;
  }
  end(); return out;
}
/** Which column is which, by its name; -1 where none was found. No column is used twice. */
export function omMatch(kind: OmKind, header: readonly string[]): Record<string, number> {
  const names = header.map(omKey), used = new Set<number>(), out: Record<string, number> = {};
  for (const [f, words] of Object.entries(OM.kinds[kind].fields)) { const w = (words as readonly string[]).find((x) => names.includes(x) && !used.has(names.indexOf(x))), n = w === undefined ? -1 : names.indexOf(w); out[f] = n; if (n >= 0) used.add(n); }
  return out;
}
const OM_NAMED: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", copy: "©", euro: "€", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", uuml: "ü", ouml: "ö", auml: "ä", szlig: "ß", ntilde: "ñ" };
const omUnescape = (s: string): string => s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (all, x: string) => { if (x[0] !== "#") return OM_NAMED[x] ?? all; const n = x[1] === "x" ? parseInt(x.slice(2), 16) : Number(x.slice(1)); return n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ""; });
/** The words of a web page with the signs of our own articles: headings, points, bold and links; everything else of the page falls away. */
export function omSigns(text: string): string {
  if (!/<\/?[a-zA-Z][^>]*>/.test(text)) return text.trim();
  let t = text.replace(/<(script|style)\b[^]*?<\/\1\s*>/gi, "").replace(/\s*\n\s*/g, " ");
  t = t.replace(/<a\b[^>]*?href=["'](https:\/\/[^"'\s]+)["'][^>]*>(.*?)<\/a>/gi, (_, to: string, w: string) => `[${w.replace(/<[^>]*>/g, "").trim() || to}](${to})`).replace(/<(b|strong)\b[^>]*>\s*(.*?)\s*<\/\1>/gi, (_, _b, w: string) => (w ? `**${w}**` : "")).replace(/<h[1-6]\b[^>]*>/gi, "\n\n## ").replace(/<li\b[^>]*>/gi, "\n- ");
  t = omUnescape(t.replace(/<br\s*\/?>|<\/(li|tr)>/gi, "\n").replace(/<\/?(p|div|h[1-6]|ul|ol|table)\b[^>]*>/gi, "\n\n").replace(/<[^>]*>/g, "")).replace(/\u00a0/g, " ");
  const out: string[] = []; for (const x of t.split("\n").map((y) => y.replace(/[ \t]+/g, " ").trim())) if (x !== "-" && x !== "##" && (x || out.at(-1))) out.push(x);
  return out.join("\n").trim().replace(/\n\n(?=- )/g, "\n");
}
/** Minutes since 1970 of a written moment, or null when it is no real day: 2026-01-31 with or without a time and a zone, or 31/01/2026 the way the person said. */
export function omMoment(text: string, dayFirst = false): number | null {
  let y: number, mo: number, d: number, h: number, mi: number, z = ""; const a = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)? ?(Z|UTC|[+-]\d{2}:?\d{2})?$/.exec(text.trim());
  if (a) { [y, mo, d, h, mi] = [Number(a[1]), Number(a[2]), Number(a[3]), Number(a[4] ?? 0), Number(a[5] ?? 0)]; z = a[6] ?? ""; }
  else { const b = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::\d{2})?)?$/.exec(text.trim()); if (!b) return null; [y, h, mi] = [Number(b[3]), Number(b[4] ?? 0), Number(b[5] ?? 0)]; [d, mo] = dayFirst ? [Number(b[1]), Number(b[2])] : [Number(b[2]), Number(b[1])]; }
  if (y < 1970 || y > 2100 || mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59) return null; const day = Date.UTC(y, mo - 1, d), D = new Date(day); if (D.getUTCMonth() !== mo - 1 || D.getUTCDate() !== d) return null;
  return day / 60_000 + h * 60 + mi - (/^[+-]/.test(z) ? (Number(z.slice(1, 3)) * 60 + Number(z.slice(-2))) * (z[0] === "-" ? -1 : 1) : 0);
}
const omBare = (s: string): string => s.replace(omMail(), "…").replace(omPhone(), "…"), omLine = (s: string): string => s.replace(/\s+/g, " ").trim(), omCut = (s: string, n: number): string => [...s].slice(0, n).join("");
const omOwn = (x: OmTicket): string => x.number || `${x.made ?? "None"}:${x.title.toLowerCase()}:${omCut(x.text.toLowerCase(), 80)}`;
export interface OmKinds { articles: OmArticle; people: OmPerson; tickets: OmTicket }
/** Each row of the file: what may join, and what is wrong in which row. known: what the desk has already; it never joins twice. keepDays: older tickets are left out, 0 keeps all. */
export function omCheck<K extends OmKind>(kind: K, table: readonly (readonly string[])[], cols: Readonly<Record<string, number>>, dayFirst = false, known: readonly string[] = [], at = 0, keepDays = 0): OmReport<OmKinds[K]> {
  const body = table.slice(1), good: unknown[] = [], bad: OmBad[] = [], seen = new Set(known.map((k) => (kind === "people" ? omKey(k) : k.trim().toLowerCase()))), must = omMust(kind), done = (): OmReport<OmKinds[K]> => ({ good: good as OmKinds[K][], bad, count: body.length });
  const miss = must.find((f) => (cols[f] ?? -1) < 0); if (miss) { bad.push({ row: 0, field: miss, why: "column" }); return done(); } if (body.length > OM.rows) { bad.push({ row: 0, field: "", why: "rows" }); return done(); }
  body.forEach((r, i) => {
    const v = Object.fromEntries(omFields(kind).map((f) => [f, (r[cols[f] ?? -1] ?? "").trim()])) as Record<string, string>, no = (field: string, why: OmBad["why"]): void => { bad.push({ row: i + 2, field, why }); }, e = must.find((f) => !v[f]); if (e) return no(e, "empty"); let x: unknown, k: string;
    if (kind === "articles") {
      const y: OmArticle = { title: omBare(omLine(omSigns(v["title"]!))), text: omCut(omSigns(v["text"]!), OM.words_max).trim(), section: v["section"]!.replace(/\s+/g, " "), lang: v["lang"]!.toLowerCase().replace(/_/g, "-").split("-")[0]! }; if (!y.title || !y.text) return no("text", "empty"); x = y; k = y.title.toLowerCase();
    } else if (kind === "people") {
      const y: OmPerson = { username: v["username"]!.replace(/^@+/, "").toLowerCase(), name: v["name"]!, team: v["team"]!.split(/[,;|]/)[0]!.trim(), lang: v["lang"]!.toLowerCase().split(/[,;|_-]/)[0]!.trim(), role: (OM.roles as Readonly<Record<string, string>>)[omKey(v["role"]!)] ?? "helper" }; if (!/^[a-z0-9](?:[a-z0-9_]|\.(?!\.)){1,28}[a-z0-9]$/.test(y.username)) return no("username", "username"); x = y; k = omKey(y.username);
    } else {
      const made = v["made"] ? omMoment(v["made"]!, dayFirst) : null, solved = v["solved"] ? omMoment(v["solved"]!, dayFirst) : null; if (v["made"] && made === null) return no("made", "date"); if (v["solved"] && solved === null) return no("solved", "date");
      const over = (OM.solved_words as readonly string[]).includes(omKey(v["step"]!)) || (!v["step"] && solved !== null), l = v["labels"]!;
      const y: OmTicket = { number: omCut(omBare(v["number"]!), 40), title: omCut(omBare(omLine(omSigns(v["title"]!))), 300), text: omCut(omBare(omSigns(v["text"]!)), OM.words_max).trim(), answer: omCut(omBare(omSigns(v["answer"]!)), OM.words_max).trim(), name: omMail().test(v["name"]!) ? "" : omCut(omBare(v["name"]!), 100), done: over, made, solved: over ? solved : null, labels: [...new Set((/[,;|]/.test(l) ? l.split(/[,;|]/) : l.split(/\s+/)).map((z) => z.trim()).filter(Boolean))].sort().slice(0, 20) };
      const last = y.solved ?? y.made; if (keepDays && last !== null && at - last > keepDays * 1440) return no(y.solved !== null ? "solved" : "made", "old"); x = y; k = omOwn(y).toLowerCase();
    }
    if (seen.has(k)) return no(kind === "tickets" ? "number" : must[0]!, "twice"); seen.add(k); good.push(x);
  });
  return done();
}
export interface OmLeft { name: string; why: string }
/** What the report let through joins the desk by the desk's own steps: articles hidden and in their sections, people with an account of their own in the team of the same name
 *  or the chosen one. The first full plan stops the rest. */
export function omJoin(D: OwnHelpDesk, by: string, kind: "articles" | "people", good: readonly (OmArticle | OmPerson)[], at: number, team = "", lang = "en", account: (name: string) => string = (n) => n): { done: number; left: OmLeft[] } {
  let done = 0; const left: OmLeft[] = [], name = (x: OmArticle | OmPerson): string => ("title" in x ? x.title : x.username);
  for (const [i, x] of good.entries()) {
    let r: OhRes | { ok: false; why: "account" };
    if ("title" in x) {
      const l = x.lang || lang; r = D.addArticle(by, { title: { [l]: x.title }, text: { [l]: x.text }, live: false }, at);
      if (r.ok && x.section) { const c = D.sections.find((y) => Object.values(y.name).some((v) => v.toLowerCase() === x.section.toLowerCase()))?.id ?? D.setSection(by, "", { [l]: x.section }, at).id; if (c) D.fileArticle(by, r.id!, c, at); }
    } else { const who = account(x.username), t = D.teams.find((y) => y.name.toLowerCase() === x.team.toLowerCase())?.id ?? (team || D.teams[0]!.id); r = who ? D.addPerson(by, { id: who, name: x.name, role: x.role, teams: [t], langs: [x.lang || lang] }, at) : { ok: false, why: "account" }; }
    if (r.ok) { done += 1; continue; } left.push({ name: name(x), why: r.why ?? "step" }); if (r.why === "limit" || r.why === "rights") { left.push(...good.slice(i + 1).map((y) => ({ name: name(y), why: r.why! }))); break; }
  }
  return { done, left };
}
/** The tickets of the help desk before this one: read and searched by whoever leads the desk, never answered, never in a figure. */
export class OldTickets {
  list: OmTicket[];
  constructor(state: readonly OmTicket[] = []) { this.list = state.map((x) => ({ ...x })); }
  bring(good: readonly OmTicket[], clean: (s: string) => string = (s) => s): number { let n = 0; for (const x of good) { if (this.list.length >= OM.tickets_max) break; this.list.push({ ...x, title: clean(x.title), text: clean(x.text), answer: clean(x.answer) }); n += 1; } return n; }
  known(): string[] { return this.list.map(omOwn); }
  /** Every word must be there: in the number, the name, a label, the title or the words. The newest first. */
  search(words: string, most = 50): OmTicket[] {
    const w = words.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return [];
    return this.list.filter((x) => { const s = [x.number, x.name, ...x.labels, x.title, x.text, x.answer].join(" ").toLowerCase(); return w.every((y) => s.includes(y)); }).sort((a, b) => (b.made ?? 0) - (a.made ?? 0) || (a.number < b.number ? -1 : a.number > b.number ? 1 : 0)).slice(0, most);
  }
  drop(number: string): number { const had = this.list.length; this.list = this.list.filter((x) => x.number !== number); return had - this.list.length; }
  /** Gone when the business's own time for keeping tickets is over; one without a day stays until the business removes it. */
  clear(at: number, keepDays: number): number { const had = this.list.length; if (keepDays) this.list = this.list.filter((x) => { const e = x.solved ?? x.made; return e === null || at - e <= keepDays * 1440; }); return had - this.list.length; }
}
