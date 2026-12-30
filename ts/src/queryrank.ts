/** LynkQuery's own rankings and what moved them (improvements 40 to 55; tasks QRY-25 to QRY-33): positions kept apart for every website,
 *  share of voice, why visits fell, proof that a fix worked, a search engine's update against your own change, the map of a branch, what
 *  AI assistants say, and server logs. When the figures cannot tell, the answer is "not sure". */
import { QUERY_REG } from "./query.generated.js";
import { qyRound } from "./querywords.js";
import { qyParts100 } from "./queryrivals.js";

// ---- positions, each website in its own drawer
export type QyDevice = "phone" | "computer";
export interface QyPosition { word: string; device: QyDevice; day: string; position_x10: number | null; shows: number; clicks: number }
export class QyRankBook {
  private by = new Map<string, Map<string, QyPosition>>(); rows = 0;
  /** A repeat of the same word, device and day replaces the figure; it is never counted twice. */
  add(site: string, p: QyPosition): void { const d = this.by.get(site) ?? this.by.set(site, new Map()).get(site)!, k = `${p.day}|${p.device}|${p.word}`; if (!d.has(k)) this.rows++; d.set(k, { ...p }); }
  read(site: string, day?: string): QyPosition[] { return [...(this.by.get(site)?.values() ?? [])].filter((p) => !day || p.day === day).map((p) => ({ ...p })); }
  count(day: string): number { let n = 0; for (const d of this.by.values()) for (const p of d.values()) if (p.day === day) n++; return n; }
  forget(site: string): number { const n = this.by.get(site)?.size ?? 0; this.by.delete(site); this.rows -= n; return n; }
}
/** Share of voice: your visits from the words you follow, out of all of them. 10,000 parts are the whole. */
export function qyVoice(rows: { word: string; mine: number; all: number; /** Holds the business's own name. */ own?: boolean }[]): { bp: number; mine: number; all: number; working: string } | null {
  const mine = rows.reduce((s, r) => s + r.mine, 0), all = rows.reduce((s, r) => s + r.all, 0); if (!all) return null;
  return { bp: qyRound(mine * 10_000, all), mine, all, working: rows.length > 20 ? `${mine} / ${all}` : `(${rows.map((r) => r.mine).join(" + ")}) / (${rows.map((r) => r.all).join(" + ")}) = ${mine} / ${all}` };
}

// ---- why visits fell
export type QyCause = "page_broken" | "hidden" | "counter_broken" | "position" | "demand" | "fewer_clicks" | "not_known";
export interface QySide { shows: number; clicks: number; position_x10: number; counted: number | null }
export interface QyDropRow { page: string; before: QySide; after: QySide; status: number; hidden: boolean; /** What changed on this page in the days compared, the newest first (services/query_check.py own_changes). */ changed?: { what: string; day: string }[] }
export function qyDrop(rows: QyDropRow[]): { lost: number; causes: { cause: QyCause; lost: number; share_bp: number; pages: string[] }[] } {
  const R = QUERY_REG.drops, by = new Map<QyCause, { lost: number; pages: string[] }>(), down = (a: number, b: number, pct: number): boolean => b * 100 <= a * (100 - pct);
  for (const r of rows) {
    const seen = (s: QySide): number => s.counted ?? s.clicks, lost = seen(r.before) - seen(r.after); if (lost <= 0) continue;
    const b = r.before, a = r.after, cause: QyCause = r.status === 0 || r.status >= 400 ? "page_broken" : r.hidden ? "hidden" : a.counted !== null && b.counted !== null && !down(b.clicks, a.clicks, R.clicks_down_pct) ? "counter_broken" : a.position_x10 - b.position_x10 >= R.position_worse * 10 ? "position" : down(b.shows, a.shows, R.shows_down_pct) ? "demand" : down(b.clicks, a.clicks, R.clicks_down_pct) ? "fewer_clicks" : "not_known";
    const x = by.get(cause) ?? { lost: 0, pages: [] }; x.lost += lost; x.pages.push(r.page); by.set(cause, x);
  }
  const l = [...by].map(([cause, x]) => ({ cause, ...x })).sort((a, b) => b.lost - a.lost || (a.cause < b.cause ? -1 : 1)), p = qyParts100(l.map((x) => x.lost)); return { lost: l.reduce((s, x) => s + x.lost, 0), causes: l.map((x, i) => ({ ...x, share_bp: p[i]! })) };
}

// ---- proof
export interface QyPair { before: number; after: number }
const qyChangeOf = (l: QyPair[]): { n: number; mean: number; v: number } => { const c = l.filter((p) => p.before > 0).map((p) => ((p.after - p.before) * 100) / p.before), n = c.length, mean = n ? c.reduce((a, b) => a + b, 0) / n : 0; return { n, mean, v: n > 1 ? c.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1) : 0 }; };
export interface QyProof { answer: "worked" | "made_worse" | "not_sure"; why: "clear" | "too_few_pages" | "too_close"; changed: number; same: number; effect_pct: number; low_pct: number; high_pct: number }
/** Changed pages against similar pages nobody touched, in the same days. */
export function qyProve(changed: QyPair[], same: QyPair[]): QyProof {
  const a = qyChangeOf(changed), b = qyChangeOf(same), d = a.mean - b.mean, e = (Math.sqrt(a.v / Math.max(1, a.n) + b.v / Math.max(1, b.n)) * QUERY_REG.proof.sure_z100) / 100, base = { changed: a.n, same: b.n, effect_pct: Math.round(d), low_pct: Math.floor(d - e), high_pct: Math.ceil(d + e) };
  if (a.n < QUERY_REG.proof.min_pages || b.n < QUERY_REG.proof.min_pages) return { ...base, answer: "not_sure", why: "too_few_pages" };
  return d - e > 0 ? { ...base, answer: "worked", why: "clear" } : d + e < 0 ? { ...base, answer: "made_worse", why: "clear" } : { ...base, answer: "not_sure", why: "too_close" };
}
/** Alike pages shared into two halves with about the same visits: in the order of their visits, first, second, second, first. */
export function qyHalves(pages: readonly (readonly [string, number])[]): { change: string[]; leave: string[]; visits: [number, number] } {
  const l = [...pages].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), take = (one: boolean): (readonly [string, number])[] => l.slice(0, l.length - (l.length % 2)).filter((_, i) => (i % 4 === 0 || i % 4 === 3) === one), a = take(true), b = take(false), sum = (x: (readonly [string, number])[]): number => x.reduce((n, p) => n + p[1], 0);
  return { change: a.map((x) => x[0]), leave: b.map((x) => x[0]), visits: [sum(a), sum(b)] };
}
/** A search engine's update on the day you changed something: untouched pages show the update alone, the rest is your change. */
export function qySeparate(changed: QyPair[], same: QyPair[]): { state: "separated"; update_pct: number; change: QyProof } | { state: "cannot"; why: "no_untouched_pages" | "too_few_pages" } {
  const b = qyChangeOf(same), a = qyChangeOf(changed); if (!b.n) return { state: "cannot", why: "no_untouched_pages" }; if (a.n < QUERY_REG.proof.min_pages || b.n < QUERY_REG.proof.min_pages) return { state: "cannot", why: "too_few_pages" };
  return { state: "separated", update_pct: Math.round(b.mean), change: qyProve(changed, same) };
}

// ---- a branch on the map
export interface QyPoint { lat_e6: number; lng_e6: number; position: number | null }
export type QyQuarter = "north_east" | "north_west" | "south_east" | "south_west";
/** The places around a branch where a ranking is asked: a square of points, so many metres apart. */
export function qyGridPoints(lat_e6: number, lng_e6: number, step_m: number): { lat_e6: number; lng_e6: number }[] {
  const side = Math.round(Math.sqrt(QUERY_REG.grid.points)), h = (side - 1) / 2, out: { lat_e6: number; lng_e6: number }[] = [], dl = (step_m * 1_000_000) / 111_320, dg = dl / Math.max(0.01, Math.cos((lat_e6 / 1e6) * Math.PI / 180));
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) out.push({ lat_e6: Math.round(lat_e6 + (h - r) * dl), lng_e6: Math.round(lng_e6 + (c - h) * dg) }); return out;
}
export function qyBranch(at: { lat_e6: number; lng_e6: number }, points: QyPoint[]): { asked: number; good: number; middle: number; weak: number; not_found: number; weak_areas: QyQuarter[] } {
  const G = QUERY_REG.grid, o = { asked: points.length, good: 0, middle: 0, weak: 0, not_found: 0, weak_areas: [] as QyQuarter[] }, q = new Map<QyQuarter, [number, number]>();
  for (const p of points) {
    const bad = p.position === null || p.position > G.weak; if (p.position === null) o.not_found++; else if (p.position <= G.good) o.good++; else if (bad) o.weak++; else o.middle++;
    if (p.lat_e6 === at.lat_e6 && p.lng_e6 === at.lng_e6) continue; const k = `${p.lat_e6 >= at.lat_e6 ? "north" : "south"}_${p.lng_e6 >= at.lng_e6 ? "east" : "west"}` as QyQuarter, x = q.get(k) ?? [0, 0]; x[0]++; if (bad) x[1]++; q.set(k, x);
  }
  o.weak_areas = [...q].filter(([, [n, b]]) => b * 2 > n).sort((a, b) => b[1][1] * a[1][0] - a[1][1] * b[1][0]).map(([k]) => k); return o;
}

/** The same from a list of places, row by row from the north-west; 0 where the branch is not among the first ones shown. */
export function qyBranchSpots(spots: readonly number[]): ReturnType<typeof qyBranch> {
  const side = Math.round(Math.sqrt(QUERY_REG.grid.points)), h = (side - 1) / 2;
  return qyBranch({ lat_e6: 0, lng_e6: 0 }, spots.map((p, i) => ({ lat_e6: h - Math.floor(i / side), lng_e6: (i % side) - h, position: p || null })));
}

// ---- what AI assistants answer
export interface QyAnswer { question: string; assistant: string; time: number; named: boolean; cited: string[]; says: Record<string, string>; paid_by: "customer" }
/** How often an assistant names you: lowest and highest over the times it was asked, never one figure pretending to be exact. */
export function qyAnswers(rows: QyAnswer[]): { answers: number; assistants: { assistant: string; asked: number; low_bp: number | null; high_bp: number | null; sources: { site: string; n: number }[] }[] } {
  const by = new Map<string, Map<number, [number, number]>>(), src = new Map<string, Map<string, number>>();
  for (const r of rows) { const t = by.get(r.assistant) ?? by.set(r.assistant, new Map()).get(r.assistant)!, x = t.get(r.time) ?? [0, 0]; x[0]++; if (r.named) x[1]++; t.set(r.time, x); const s = src.get(r.assistant) ?? src.set(r.assistant, new Map()).get(r.assistant)!; for (const c of r.cited) s.set(c, (s.get(c) ?? 0) + 1); }
  return { answers: rows.length, assistants: [...by].map(([assistant, t]) => { const v = [...t.values()].map(([n, y]) => qyRound(y * 10_000, n)), ok = v.length >= QUERY_REG.answers.repeat_min; return { assistant, asked: [...t.values()].reduce((s, [n]) => s + n, 0), low_bp: ok ? Math.min(...v) : null, high_bp: ok ? Math.max(...v) : null, sources: [...src.get(assistant)!].map(([site, n]) => ({ site, n })).sort((a, b) => b.n - a.n || (a.site < b.site ? -1 : 1)).slice(0, 10) }; }).sort((a, b) => (a.assistant < b.assistant ? -1 : 1)) };
}
export interface QyWrong { question: string; assistant: string; fact: string; said: string; right: string; found_on: string[]; draft: string; state: "draft" | "sent" | "right_now" | "still_wrong"; check_again: string }
/** Answers that differ from your own facts page, with the page that carries the wrong value. The correction is a draft. */
export function qyWrongs(rows: QyAnswer[], truth: Record<string, string>, pages: { address: string; text: string }[], today: string): QyWrong[] {
  const out: QyWrong[] = [], again = new Date(Date.parse(`${today}T00:00:00Z`) + 14 * 86_400_000).toISOString().slice(0, 10), seen = new Set<string>(), same = (a: string, b: string): boolean => a.replace(/[\s,]/g, "").toLowerCase() === b.replace(/[\s,]/g, "").toLowerCase();
  for (const r of rows) for (const [fact, said] of Object.entries(r.says)) { const right = truth[fact]; if (right === undefined || same(said, right)) continue; const k = `${r.assistant}|${fact}|${said}`; if (seen.has(k)) continue; seen.add(k);
    const found = pages.filter((p) => p.text.includes(said)), cited = new Set(r.cited), order = [...found].sort((a, b) => Number(cited.has(new URL(b.address).hostname)) - Number(cited.has(new URL(a.address).hostname))).map((p) => p.address);
    out.push({ question: r.question, assistant: r.assistant, fact, said, right, found_on: order, draft: `${fact}: ${said} -> ${right}`, state: "draft", check_again: again }); }
  return out;
}
export const qyCheckAgain = (w: QyWrong, now: QyAnswer): QyWrong => ({ ...w, state: now.says[w.fact] === undefined ? w.state : now.says[w.fact] === w.right ? "right_now" : "still_wrong" });

// ---- server logs
const qyIp4 = (s: string): number | null => { let v = 0, n = 0, p = 0, d = 0; for (let i = 0; i <= s.length; i++) { const c = s.charCodeAt(i); if (i === s.length || c === 46) { if (!d || v > 255) return null; p = p * 256 + v; v = 0; d = 0; n++; } else if (c >= 48 && c <= 57) { v = v * 10 + c - 48; d++; } else return null; } return n === 4 ? p : null; };
const qyIp6 = (s: string): bigint | null => { if (!s.includes(":") || /[^0-9a-f:]/i.test(s)) return null; const [a, b, ...x] = s.split("::"); if (x.length) return null; const h = (t: string | undefined): string[] => (t ? t.split(":") : []), l = h(a), r = h(b), gap = 8 - l.length - r.length; if (b === undefined ? l.length !== 8 : gap < 1) return null; return [...l, ...Array<string>(b === undefined ? 0 : gap).fill("0"), ...r].reduce((v, t) => (v << 16n) | BigInt(`0x${t || "0"}`), 0n); };
/** The address ranges a search engine publishes for its own robots. */
export class QyRanges {
  private v4: [number, number][] = []; private v6: [bigint, bigint][] = [];
  constructor(list: string[]) { for (const r of list) { const [ip, m] = r.split("/"), a = qyIp4(ip!); if (a !== null) { const size = 2 ** (32 - Number(m ?? 32)), from = Math.floor(a / size) * size; this.v4.push([from, from + size - 1]); continue; } const b = qyIp6(ip!); if (b !== null) { const w = BigInt(128 - Number(m ?? 128)), from = (b >> w) << w; this.v6.push([from, from + (1n << w) - 1n]); } } this.v4.sort((a, b) => a[0] - b[0]); }
  has(ip: string): boolean { const a = qyIp4(ip); if (a !== null) { let l = 0, h = this.v4.length - 1; while (l <= h) { const m = (l + h) >> 1, r = this.v4[m]!; if (a < r[0]) h = m - 1; else if (a > r[1]) l = m + 1; else return true; } return false; } const b = qyIp6(ip); return b !== null && this.v6.some(([f, t]) => b >= f && b <= t); }
}
export interface QyLogSum { lines: number; broken: number; people: number; robots: Record<string, { /** Counted by name only, because the owner's address ranges were not at hand. */ unchecked: number; real: number; fake: number; wasted: Record<string, number>; pages: Record<string, number> }> }
export interface QyLogVisit { ip: string; day: string | null; path: string; extra: boolean; status: number; agent: string }
const QL_MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec", QL_WHEN = /\[?(\d{2})\/([A-Z][a-z]{2})\/(\d{4})/, QL_BALANCER = /^(?:(?:https?|h2|grpcs|wss?) )?(\d{4}-\d{2}-\d{2})T\S+ \S+ (\S+) /, QL_V4 = /^\d{1,3}(?:\.\d{1,3}){3}$/, QL_V6 = /^(?=(?:[^:]*:){2})[0-9A-Fa-f:.]+$/;
const qlIsIp = (x: string): boolean => QL_V4.test(x) || QL_V6.test(x), qlMonth = (m: RegExpExecArray | null): string | null => { const n = m ? QL_MONTHS.indexOf(m[2]!) : -1; return n < 0 || n % 3 ? null : `${m![3]}-${String(n / 3 + 1).padStart(2, "0")}-${m![1]}`; };
const qlDay = (x: unknown): string | null => { if (x === undefined) return null; const v = String(x); if (/^\d{9,19}(\.\d+)?$/.test(v)) { const n = Number(v.split(".")[0]!); return new Date(Math.floor(n / (n > 1e17 ? 1e9 : n > 1e14 ? 1e6 : n > 1e11 ? 1e3 : 1)) * 1000).toISOString().slice(0, 10); } return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : qlMonth(QL_WHEN.exec(v)); };
/** ask: a path, an address, or the whole first line of a request. */
function qlVisit(ip: string, day: string | null, ask: string, query: unknown, status: string, agent: string): QyLogVisit | null {
  if (!/^\d{3}$/.test(status)) return null; const p = ask.split(" "), path = (p.length > 1 && /^[A-Z]{3,20}$/.test(p[0]!) ? p[1]! : p[0]!).replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^/?#]*/, "") || "/", full = path.startsWith("/") ? path : `/${path}`; let at = ip.replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, "$1"); if (/^::ffff:.*\./i.test(at)) at = at.slice(7);
  for (let i = 0; i < 2 && agent.includes("%"); i++) try { agent = decodeURIComponent(agent); } catch { break; }                             // CloudFront writes it encoded, in older files twice
  return { ip: at, day, path: full.split("?")[0]!, extra: path.includes("?") || !(query === undefined || query === "" || query === "-"), status: Number(status), agent };
}
/** One line of a server's log in the forms servers write, recognised by themselves; the same reading as services/query_logs.py LogForm, both held to
 *  contract/vectors/query-logs.v1.json: Apache and nginx, W3C with its #Fields line (IIS, CloudFront), AWS load balancers, one JSON object on a line. */
export class QyLogForm {
  private fields: string[] | null = null; private day: string | null = null;
  /** null when it cannot be read, false for a line that is no visit. */
  read(line: string): QyLogVisit | null | false {
    const s = line.trim(); if (s.startsWith("#")) { const i = s.indexOf(":"), k = s.slice(1, i), v = s.slice(i + 1).trim(); if (k === "Fields") this.fields = v.toLowerCase().split(/\s+/); else if (k === "Date") this.day = v.slice(0, 10); return false; }
    if (/^[[, ]*\{/.test(s)) return this.json(s.replace(/^[[, ]+/, "").replace(/[\], ]+$/, "")); if (this.fields) return this.w3c(s, this.fields);
    const q = [...s.matchAll(/"((?:[^"\\]|\\.)*)"/g)]; if (q.length < 2) return null; const head = s.slice(0, q[0]!.index), m = QL_BALANCER.exec(s), t = head.trim().split(/\s+/);
    if (m && m[0].length <= head.length) return qlVisit(m[2]!.replace(/:\d+$/, "").replace(/^\[|\]$/g, ""), m[1]!, q[0]![1]!, undefined, t.length > 8 ? t[t.length - 4]! : "", q[1]![1]!);
    if (!t[0]) return null; return qlVisit(t[1] && !qlIsIp(t[0]) && qlIsIp(t[1]) ? t[1] : t[0], qlMonth(QL_WHEN.exec(head)), q[0]![1]!, undefined, s.slice(q[0]!.index + q[0]![0].length).trim().split(/\s+/)[0]!, (q[2] ?? q[1]!)[1]!);
  }
  private w3c(s: string, f: string[]): QyLogVisit | null {
    const v = s.split(s.includes("\t") ? "\t" : " "), at = (n: string): string | undefined => { const i = f.indexOf(n); return i < 0 ? undefined : v[i]; }, path = at("cs-uri-stem") ?? at("cs-uri"), agent = at("cs(user-agent)");
    return v.length < f.length || path === undefined || agent === undefined ? null : qlVisit(at("c-ip") ?? "", at("date") ?? this.day, path, at("cs-uri-query"), at("sc-status") ?? "", agent.replaceAll("+", " "));
  }
  private json(s: string): QyLogVisit | null {
    let x: unknown; try { x = JSON.parse(s); } catch { return null; } const flat = new Map<string, string | number>(); let todo: unknown[] = [x];
    for (let i = 0; i < 4; i++) { const nxt: unknown[] = []; for (const d of todo) if (d && typeof d === "object" && !Array.isArray(d)) for (const [k, w] of Object.entries(d)) { const v: unknown = Array.isArray(w) && w.length ? w[0] : w; if (v && typeof v === "object" && !Array.isArray(v)) nxt.push(v); else if ((typeof v === "string" || typeof v === "number") && !flat.has(k.toLowerCase())) flat.set(k.toLowerCase(), v); } todo = nxt; }
    const J = QUERY_REG.logs.json, g = (l: readonly string[]): string | number | undefined => { const n = l.find((y) => flat.has(y)); return n === undefined ? undefined : flat.get(n); }, agent = g(J.agent), path = g(J.path), status = g(J.status);
    return agent === undefined || path === undefined || status === undefined ? null : qlVisit(String(g(J.ip) ?? ""), qlDay(g(J.time)), String(path), g(J.query), String(status), String(agent));
  }
}
/** Reads a server's log line by line and keeps totals only: no visitor's address stays. */
export class QyLogReader {
  sum: QyLogSum = { lines: 0, broken: 0, people: 0, robots: {} }; private waste = new Set<number>(QUERY_REG.logs.waste_status); private known = new Map<string, boolean>(); private form = new QyLogForm(); private names: RegExp;
  constructor(private robots: { name: string; ranges: QyRanges | null }[]) { this.names = new RegExp(robots.map((r) => r.name).join("|") || "(?!)"); for (const r of robots) this.sum.robots[r.name] = { unchecked: 0, real: 0, fake: 0, wasted: {}, pages: {} }; }
  line(s: string): void {
    // most lines are people's: a line in the most common form without a robot's name anywhere needs no closer look
    if (s.charCodeAt(s.length - 1) === 34 && s.charCodeAt(0) !== 123 && s.includes("] \"") && !this.names.test(s)) { this.sum.lines++; this.sum.people++; return; }
    const v = this.form.read(s); if (v === false) return; this.sum.lines++; if (!v) { this.sum.broken++; return; }
    const r = this.robots.find((x) => v.agent.includes(x.name)); if (!r) { this.sum.people++; return; }
    const ip = v.ip, o = this.sum.robots[r.name]!, k = `${r.name} ${ip}`; let real = this.known.get(k); if (r.ranges === null) real = true; else if (real === undefined) { real = r.ranges.has(ip); if (this.known.size > 100_000) this.known.clear(); this.known.set(k, real); }
    if (!real) { o.fake++; return; } if (r.ranges) o.real++; else o.unchecked++;
    const why = this.waste.has(v.status) ? ["status_", v.status].join("") : v.extra ? "address_with_extras" : null;
    if (why) o.wasted[why] = (o.wasted[why] ?? 0) + 1; const part = `/${v.path.split("/")[1] ?? ""}`; if (part in o.pages || Object.keys(o.pages).length < 200) o.pages[part] = (o.pages[part] ?? 0) + 1;
  }
}
/** Logs are read in parts on many machines; the parts add up to the whole. */
export function qyLogJoin(parts: QyLogSum[]): QyLogSum {
  const o: QyLogSum = { lines: 0, broken: 0, people: 0, robots: {} }, add = (a: Record<string, number>, b: Record<string, number>): void => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v; };
  for (const p of parts) { o.lines += p.lines; o.broken += p.broken; o.people += p.people; for (const [n, r] of Object.entries(p.robots)) { const x = (o.robots[n] ??= { unchecked: 0, real: 0, fake: 0, wasted: {}, pages: {} }); x.unchecked += r.unchecked; x.real += r.real; x.fake += r.fake; add(x.wasted, r.wasted); add(x.pages, r.pages); } } return o;
}
