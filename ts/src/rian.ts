/** LynkRian Crux: the port of core/rian.py. An open model points at figures and words in a person's own documents and writes the sum; this
 *  checks that each one stands there, works the sum out exactly and wants several separate tries to agree. A job is plain data, saved after
 *  every step. Rules: catalog/rian.v1.json; cases: contract/vectors/rian.v1.json (python3 tools/rian_vectors.py). */
import { RIAN } from "./rian.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
/** Digits of any script as 0 to 9 (as ts/src/mapask.ts reads them; kept here so a page without the map does not carry it). */
export const riDigits = (s: string): string => s.replace(/\p{Nd}/gu, (d) => { const c = d.codePointAt(0)!; let z = c; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && c - z < 9) z--; return c < 128 ? d : String((c - z) % 10); }).replace(/\u066b/g, ".").replace(/\u066c/g, ",").replace(/(?<=[0-9])\$(?=[0-9]{2}(?![0-9]))/g, ".");

const RIR = RIAN.crux, RN = /[0-9](?:[0-9.,\u0027’\u00a0\u202f ]*[0-9])?/g;
export interface RiFrac { n: bigint; d: bigint }
export interface RiPassage { n: number; doc: string; text: string }
export interface RiTry { key: string; sum?: string; unit?: string; quote?: string; say?: string }
export interface RiAsk { ask: string; kind: "number" | "words"; tries: RiTry[]; outcome: string | null; why?: string | null; sides?: (string[] | null)[]; rest?: string[]; first?: RiTry[]; choose?: string[]; again?: boolean; apart?: boolean; step?: string; stepped?: boolean; spell?: string; spelled?: number; chosen?: string; back?: boolean[] }
export interface RiFact { name: string; value: string; passage: number }
export interface RiJob { ok: true; state: string; question: string; decimal: string; passages: RiPassage[]; left_out: number[]; place: string; kept: boolean; read_to: number; calls: number; ms: number; facts: RiFact[]; asks: RiAsk[] | null; settled?: boolean }
export interface RiKept { print: string; facts: RiFact[] }
export interface RiPack { id: string; questions: number; used: number; running: number }
export interface RiPrompt { kind: string; try: number; careful: boolean; system: string; user: string }
export interface RiRow { ask: string; outcome: string; why: string | null; agreed: number; tries: number; value?: string; unit?: string; rounded?: boolean; sum?: string; facts?: (RiFact & { id: string })[]; passages?: number[]; quote?: string; say?: string }

const riAbs = (a: bigint): bigint => (a < 0n ? -a : a);
const riGcd = (a: bigint, b: bigint): bigint => { a = riAbs(a); b = riAbs(b); while (b) [a, b] = [b, a % b]; return a || 1n; };
export const riFrac = (n: bigint, d = 1n): RiFrac => { const g = riGcd(n, d) * (d < 0n ? -1n : 1n); return { n: n / g, d: d / g }; };
export const riSame = (a: RiFrac, b: RiFrac): boolean => a.n === b.n && a.d === b.d;
export const riSpaces = (s: string): string => s.replace(/\s+/g, " ").trim();
export const riParse = (s: string): RiFrac => { if (s.includes("/")) { const [a, b] = s.split("/"); return riFrac(BigInt(a!), BigInt(b!)); } const neg = s[0] === "-", [w, p = ""] = s.replace("-", "").split("."); const v = riFrac(BigInt(w! + p), 10n ** BigInt(p.length)); return neg ? riFrac(-v.n, v.d) : v; };

export function riMayRun(member: string, place: string, testing = false, pack: RiPack | null = null): { ok: boolean; why: string | null } {
  const p = (RIAN.places as Record<string, { paid_by: string; users: boolean }>)[place], m = (RIAN.members as Record<string, { runs_on: readonly string[] }>)[member];
  if (!p || !m) return { ok: false, why: "unknown" };
  if (!p.users) return testing ? { ok: true, why: null } : { ok: false, why: "tests_only" };
  if (!m.runs_on.includes(place)) return { ok: false, why: "too_weak" };
  return member === "crux" && p.paid_by === "lynkomni" && riLeft(pack) < 1 ? { ok: false, why: "pack_needed" } : { ok: true, why: null };
}
// ---- who pays ----
export function riEarns(pack: { questions: number; cents: number }): { price: number; server: number; payment: number; profit: number; margin_bp: number; ok: boolean } {
  const s = RIAN.selling, c = s.costs, price = pack.cents * 100;
  const server = Math.ceil(pack.questions * (100 + c.given_back_per_100) * s.server_seconds_max * c.server_cents_per_hour * 100 / 360000);
  const payment = Math.ceil(price * c.payment_bp / 10000) + c.payment_fixed_cents * 100, profit = price - server - payment, margin_bp = Math.floor(profit * 10000 / price);
  return { price, server, payment, profit, margin_bp, ok: margin_bp >= s.margin_min_bp };
}
export function riNewPack(id: string): RiPack { const p = RIAN.selling.packs.find((x) => x.id === id); if (!p || !riEarns(p).ok) throw new Error("this pack is not sold"); return { id: p.id, questions: p.questions, used: 0, running: 0 }; }
export const riLeft = (p: RiPack | null): number => (p ? p.questions - p.used - p.running : 0);
export function riSettlePack(pack: RiPack, job: RiJob): boolean {
  if (pack.running < 1 || !["done", "stopped"].includes(job.state) || job.settled) throw new Error("nothing to settle");
  job.settled = true; pack.running--;
  const counts = job.state === "stopped" || (job.asks ?? []).some((a) => a.outcome === "answered" || a.outcome === "not_in_documents");
  if (counts) pack.used++; return counts;
}
// ---- text and numbers ----
export function riPassages(docs: readonly { name: string; text: string }[]): RiPassage[] {
  const out: [string, string][] = [];
  for (const doc of docs) {
    let held = "";
    for (const raw of doc.text.replace(/\r/g, "").split("\n")) {
      let line = Array.from(riSpaces(raw));
      while (line.length) {
        const h = Array.from(held).length, room = RIR.passage_chars - (h ? h + 1 : 0);
        if (line.length <= room) { held = held ? held + "\n" + line.join("") : line.join(""); line = []; }
        else if (held) { out.push([doc.name, held]); held = ""; }
        else { let cut = room - 1; while (cut > 0 && line[cut] !== " ") cut--; if (cut <= 0) cut = room; out.push([doc.name, line.slice(0, cut).join("")]); line = Array.from(line.slice(cut).join("").trim()); }
      }
    }
    if (held) out.push([doc.name, held]);
  }
  return out.map(([doc, text], i) => ({ n: i + 1, doc, text }));
}
export const riOrdersIn = (text: string): boolean => { const t = text.toLowerCase().replace(/\s+/g, " "); return RIR.hidden_order_signs.some((s) => t.includes(s)); };
const RI_MILLS = ((): string => { const u = [...RIR.thousandths.units].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|"); return `(?:(?<!\\p{L})(?:${u})\\.?\\s?(?<![0-9.,])[0-9]{1,3}[.,][0-9]{3}|(?<![0-9.,])[0-9]{1,3}[.,][0-9]{3}\\s?(?:${u})(?!\\p{L}))(?![.,]?[0-9])`; })();
/** An amount like KWD 90.000 stands in the text: ninety with three decimals to most, ninety thousand to some. */
export const riInMills = (text: string): boolean => new RegExp(RI_MILLS, "u").test(riDigits(text));
/** The decimal sign a text uses itself: 1.250.000, 90.000 and 12,5 show a comma; 1,250,000 and 12.5 a full stop. The default when it shows neither or both. */
export const riHomeDecimal = (lang: string, country = ""): string => { const h = RIR.home_decimal, stop = (h.stop_in as Record<string, readonly string[]>)[lang]; return (h.comma as readonly string[]).includes(lang) && !stop?.includes(country) || (h.comma_in as Record<string, readonly string[]>)[lang]?.includes(country) ? "," : "."; };
export function riOwnDecimal(texts: readonly string[], base = "."): string {
  const t = texts.map(riDigits).join("\n").replace(new RegExp(RI_MILLS, "gu"), " "), comma = /(?<![0-9.,])(?:[0-9]{1,3}(?:\.[0-9]{3}){2,}|[1-9][0-9]{0,2}\.000|[0-9]+(?:\.[0-9]{3})*,[0-9]{1,2})(?![.,]?[0-9])/.test(t), stop = /(?<![0-9.,])(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+(?:,[0-9]{3})*\.[0-9]{1,2})(?![.,]?[0-9])/.test(t);
  return comma === stop ? base : comma ? "," : ".";
}
/** 90.000 is 90 thousand to some and 90 to others: never guessed. */
export const riUnclear = (text: string, decimal = "."): boolean => (decimal === "," ? /^[-\u2212]?\s*[1-9][0-9]{0,2},000$/ : /^[-\u2212]?\s*[1-9][0-9]{0,2}\.000$/).test(riDigits(text).trim());
/** The figures of a text nobody can read for sure, as they are written. */
export const riUnsure = (text: string, decimal = "."): string[] => riWrittenIn(text).filter((x) => riUnclear(x, decimal));
/** Whether a text holds a figure nobody can read for sure (90.000) that does not stand in the other text written the same way. */
export const riStrange = (text: string, stands: string, decimal = "."): boolean => { const there = riWrittenIn(stands); return riUnsure(text, decimal).some((x) => !there.includes(x)); };
/** A number that can only be read with the other decimal sign (300,00 or 1.250,00 in a text of full stops) is read so. */
export const riNumber = (text: string, decimal = "."): RiFrac | null => (riUnclear(text, decimal) ? null : riRead(text, decimal) ?? riRead(text, decimal === "," ? "." : ","));
/** Every written number of a text as it stands there. */
export const riWrittenIn = (text: string): string[] => riDigits(text).match(RN) ?? [];
function riRead(text: string, decimal: string): RiFrac | null {
  let t = riDigits(text).trim(); const neg = t[0] === "-" || t[0] === "−"; if (neg) t = t.slice(1).trim();
  if (!/^[0-9](?:[0-9.,'’\u00a0\u202f ]*[0-9])?$/.test(t)) return null;
  const at = t.indexOf(decimal), part = at < 0 ? "" : t.slice(at + 1); let whole = at < 0 ? t : t.slice(0, at);
  if (at >= 0 && !/^[0-9]+$/.test(part)) return null;
  const marks = new Set(whole.replace(/[0-9]/g, ""));
  if (marks.size) {
    const m = [...marks][0]!; if (marks.size > 1 || ![decimal === "," ? "." : ",", "'", "’", "\u00a0", "\u202f", " "].includes(m)) return null;
    const bits = whole.split(m), last = bits[bits.length - 1]!;
    if (bits[0]!.length < 1 || bits[0]!.length > 3 || last.length !== 3 || bits.slice(1, -1).some((b) => b.length !== 2 && b.length !== 3)) return null;
    whole = bits.join("");
  }
  if (!whole) return null;
  const v = riFrac(BigInt(whole + part), 10n ** BigInt(part.length)); return neg ? riFrac(-v.n, v.d) : v;
}
export function riNumbersIn(text: string, decimal = "."): RiFrac[] {
  const out: RiFrac[] = [];
  for (const m of riDigits(text).match(RN) ?? []) for (const bit of riNumber(m, decimal) ? [m] : m.split(/[ \u00a0\u202f]+/)) { const v = riNumber(bit.replace(/^[.,'’]+|[.,'’]+$/g, ""), decimal); if (v) out.push(v); }
  return out;
}
// ---- the exact sum ----
export function riWorkOut(sum: unknown, known: Readonly<Record<string, RiFrac>>, allowed: readonly RiFrac[] = []): RiFrac | null {
  if (typeof sum !== "string" || Array.from(sum).length > RIR.sum_chars) return null;
  const parts = sum.match(/[A-Z][0-9]+|up|down|[0-9]+(?:\.[0-9]+)?|[-+*/()]/g) ?? [];
  if (!parts.length || parts.join("") !== sum.replace(/\s+/g, "") || /[0-9.]\s+[0-9.]/.test(sum) && !sum.trim().split(/\s+/).join("|").split("|").every((w) => (w.match(/[A-Z][0-9]+|up|down|[0-9]+(?:\.[0-9]+)?|[-+*/()]/g) ?? []).join("") === w)) return null;
  const ok = [...RIR.constants.map((c) => riFrac(BigInt(c))), ...RIR.halves.map(riParse), ...allowed]; let at = 0; const BAD = new Error("bad");
  const atom = (): RiFrac => {
    const t = parts[at++]; if (t === undefined) throw BAD;
    if (t === "-") { const v = atom(); return riFrac(-v.n, v.d); }
    if (t === "(") { const v = plus(); if (parts[at++] !== ")") throw BAD; return v; }
    if (t === "up" || t === "down") { if (parts[at] !== "(") throw BAD; const v = atom(), low = v.n >= 0n || v.n % v.d === 0n ? v.n / v.d : v.n / v.d - 1n; return riFrac(t === "up" && low * v.d !== v.n ? low + 1n : low); }
    if (Object.hasOwn(known, t)) return known[t]!;
    if (/^[0-9]/.test(t)) { const v = riParse(t); if (ok.some((o) => riSame(o, v))) return v; }
    throw BAD;
  };
  const times = (): RiFrac => { let v = atom(); while (parts[at] === "*" || parts[at] === "/") { const op = parts[at++], w = atom(); if (op === "/" && w.n === 0n) throw BAD; v = op === "*" ? riFrac(v.n * w.n, v.d * w.d) : riFrac(v.n * w.d, v.d * w.n); } return v; };
  const plus = (): RiFrac => { let v = times(); while (parts[at] === "+" || parts[at] === "-") { const s = parts[at++] === "+" ? 1n : -1n, w = times(); v = riFrac(v.n * w.d + s * w.n * v.d, v.d * w.d); } return v; };
  try { const v = plus(); return at === parts.length ? v : null; } catch (e) { if (e === BAD) return null; throw e; }
}
export function riShown(v: RiFrac, places: number = RIR.places_shown): { text: string; rounded: boolean } {
  const p = 10n ** BigInt(places), a = riAbs(v.n), q = (2n * a * p + v.d) / (2n * v.d), whole = q / p;
  const text = v.d === 1n || !places ? String(whole) : `${whole}.${String(q % p).padStart(places, "0")}`;
  return { text: (v.n < 0n && q ? "-" : "") + text, rounded: q * v.d !== a * p };
}
/** The fingerprint of documents: one changed letter gives another. */
const riPrint = (ps: readonly RiPassage[], decimal: string): string => shaHex(sha256(shaUtf8([decimal, ...ps.map((p) => p.doc + "\n" + p.text)].join("\x00"))));
/** Read once: the checked figures of these documents, to hand to riStart for the next question about them. */
export function riKeep(job: RiJob, kept: RiKept | null = null): RiKept {
  const print = riPrint(job.passages, job.decimal), facts = kept && kept.print === print ? [...kept.facts] : [];
  for (const f of job.facts) if (!facts.some((x) => x.name === f.name && x.value === f.value && x.passage === f.passage)) facts.push(f);
  return { print, facts: facts.slice(0, RIR.facts_max) };
}
// ---- the job ----
export function riStart(question: string, docs: readonly { name: string; text: string }[], place: string, o: { member?: string; decimal?: string; testing?: boolean; pack?: RiPack | null; kept?: RiKept | null; home?: string } = {}): RiJob | { ok: false; why: string } {
  const member = o.member ?? "crux", may = riMayRun(member, place, o.testing, o.pack ?? null); if (!may.ok) return { ok: false, why: may.why! };
  if (!question.trim()) return { ok: false, why: "question_needed" };
  const ps = riPassages(docs); if (!ps.length) return { ok: false, why: "documents_needed" }; if (ps.length > RIR.passages_max) return { ok: false, why: "too_long" };
  if (place === "lynkomni_server" && member === "crux") o.pack!.running++;
  const decimal = o.decimal ?? riOwnDecimal([question, ...ps.map((p) => p.text)], o.home), kept = !!o.kept?.facts.length && o.kept.print === riPrint(ps, decimal);
  return { ok: true, state: "reading", question: question.trim(), decimal, passages: ps, left_out: ps.filter((p) => riOrdersIn(p.text)).map((p) => p.n), place, kept, read_to: 0, calls: 0, ms: 0, facts: kept ? o.kept!.facts.map((f) => ({ ...f })) : [], asks: null };
}
export function riJson(text: string): Record<string, unknown> {                       // the last whole object; notes may stand before it
  const j = text.lastIndexOf("}");
  for (let i = j < 0 ? -1 : text.lastIndexOf("{", j); i >= 0; i = i ? text.lastIndexOf("{", i - 1) : -1) { try { const v: unknown = JSON.parse(text.slice(i, j + 1)); return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {}; } catch { /* not a whole object yet */ } }
  return {};
}
/** See before you use: what Crux would do, before anything starts or counts. */
export function riPreview(question: string, docs: readonly { name: string; text: string }[], place: string, pack: RiPack | null = null): { ok: boolean; why: string | null; uses: number; left_after: number | null; documents: number; passages: number; left_out: number[]; flex: boolean } {
  const trial = pack ? { ...pack } : null, job = riStart(question, docs, place, { pack: trial }), paid = place === "lynkomni_server";
  return { ok: job.ok, why: job.ok ? null : job.why, uses: job.ok && paid ? 1 : 0, left_after: paid ? riLeft(trial) : null, documents: docs.length, passages: job.ok ? job.passages.length : 0, left_out: job.ok ? job.left_out : [], flex: true };
}
const riOpen = (job: RiJob): RiPassage[] => job.passages.filter((p) => !job.left_out.includes(p.n));
const riShow = (ps: readonly RiPassage[]): string => ps.map((p) => `[${p.n}] ${p.text}`).join("\n");
const riWords = (s: string): Set<string> => new Set(s.toLowerCase().match(/[\p{L}\p{N}_]{4,}/gu) ?? []);
const riFill = (t: string, v: Record<string, string | number>): string => t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
function riNear(job: RiJob, a: { ask: string }): RiPassage[] {
  let ps = riOpen(job);
  if (ps.length > RIR.chunk_passages) { const want = riWords(a.ask + " " + job.question), hits = new Map(ps.map((p) => [p.n, [...riWords(p.text)].filter((w) => want.has(w)).length])); ps = [...ps].sort((x, y) => hits.get(y.n)! - hits.get(x.n)! || x.n - y.n).slice(0, RIR.chunk_passages).sort((x, y) => x.n - y.n); }
  return ps;
}
/** The passage a reply names; a wrong number is put right only when exactly one passage holds what was given. */
export function riNamed<P extends { n: number; text: string }>(ps: readonly P[], n: unknown, holds: (p: P) => boolean): P | null {
  const want = typeof n === "string" && /^[0-9]{1,6}$/.test(n) ? Number(n) : n, p = ps.find((x) => x.n === want); if (p && holds(p)) return p;
  const found = ps.filter(holds); return found.length === 1 ? found[0]! : null;
}
/** The passages shown with a thing asked that hold both a buying and a selling price. */
function riTwoPrices(job: RiJob, a: { ask: string }): RiPassage[] {
  const has = (p: RiPassage, words: readonly string[]): boolean => words.some((w) => new RegExp(riWordAt(w), "u").test(p.text.toLowerCase()));
  return riNear(job, a).filter((p) => has(p, RIR.buy_words) && has(p, RIR.sell_words) && new Set(riNumbersIn(p.text, job.decimal).map((v) => `${v.n}/${v.d}`)).size > 1);
}
export const riMarks = (t: string): string => t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
export function riAskModel(job: RiJob): RiPrompt | null {
  if (job.state === "done" || job.state === "stopped") return null;
  const T = RIAN.prompts, say = (kind: "plan" | "read" | "sum" | "words" | "side" | "side_shop" | "rest" | "choose" | "back", n: number, v: Record<string, string | number>): RiPrompt => { const slow = (kind === "sum" || kind === "words") && n >= RIR.quick; return { kind, try: n, careful: slow, system: T.system, user: riFill(T[kind], { question: job.question, ...v }) + (slow ? T.careful : "") }; };
  if (!job.asks) return say("plan", 0, { asks_max: RIR.asks_max });
  if (job.state === "reading") return say("read", 0, { passages: riShow(riOpen(job).slice(job.read_to, job.read_to + RIR.chunk_passages)) });
  const a = job.asks.find((x) => x.outcome === null)!;
  const two = a.kind === "number" && riTwoPrices(job, a).length > 0, sided = a.sides?.length ?? 0;
  const same = (x: string[] | null, y: string[] | null): boolean => JSON.stringify(x) === JSON.stringify(y);
  if (two && (sided < RIR.sides || sided === RIR.sides && !same(a.sides![0]!, a.sides![1]!))) return { ...say(sided < RIR.sides ? "side" : "side_shop", sided, { ask: a.ask, passages: riShow(riNear(job, a)) }), careful: sided > 0 };
  if (a.back) { const best = riBestTries(a), unit = riAgreedUnit(best); return { ...say("back", a.back.length, { ask: a.ask, passages: riShow(riNear(job, a)), ways: riTurned(job, a).map((k, i) => `${"ABCD"[i]}: ${riShown(riParse(k)).text}${unit ? ` ${unit}` : ""}`).join("\n") }), careful: true }; }
  if (a.rest) return { ...say("rest", a.rest.length, { ask: a.ask, passages: riShow(riNear(job, a)), facts: job.facts.map((f, i) => `F${i + 1} = ${f.value} (${f.name})`).join("\n"), sum: riBestTries(a)[0]!.sum!, rest: riRest(job, a).map(([v, line]) => `${v} (${line})`).join("; ") }), careful: !a.rest.length };
  if (a.choose) {
    const two = riTwoSums(a)!, [one, other] = a.choose.length ? [two[1]!, two[0]!] : [two[0]!, two[1]!], u = riUsed(job, [one]), v = riUsed(job, [other]);
    const apart = [...u].filter((x) => !v.has(x)).concat([...v].filter((x) => !u.has(x))).sort((x, y) => { const p = riParse(x), q = riParse(y), d = p.n * q.d - q.n * p.d; return d < 0n ? -1 : d > 0n ? 1 : x < y ? -1 : 1; }).filter((x) => x !== "1" && x !== "100").map((x) => { const f = job.facts.find((y) => y.value === x); return f ? `${x} (${f.name})` : x; });
    const p = say("choose", a.choose.length + (a.again ? 2 : 0), { ask: a.ask, passages: riShow(riNear(job, a)), facts: job.facts.map((f, i) => `F${i + 1} = ${f.value} (${f.name})`).join("\n"), a: one.sum!, b: other.sum!, differ: apart.join("; ") || "nothing: they put the same figures together in another way" }); return { ...p, user: p.user + riMonthsNote(job, a), careful: a.choose.length > 0 };
  }
  if (a.kind === "number") { const p = say("sum", a.tries.length, { ask: a.ask, passages: riShow(riNear(job, a)), facts: job.facts.flatMap((f, i) => (riOtherPrice(job, a, f) ? [] : [`F${i + 1} = ${f.value} (${f.name}, passage ${f.passage})`])).join("\n") || "(none)" }); const known = riAgreedPrices(a); return { ...p, user: p.user + (!two ? "" : known.length ? T.counts.replace("{{prices}}", known.join(" and ")) : T.two_prices) + riMonthsNote(job, a) + (a.step ? T.step.replaceAll("{{step}}", () => a.step!) : "") + (a.spell ? T.spell.replaceAll("{{loose}}", () => a.spell!) : "") }; }
  return say("words", a.tries.length, { ask: a.ask, passages: riShow(riNear(job, a)) });
}
export const riPlain = (v: RiFrac): string => { let k = 0n; while ((v.n * 10n ** k) % v.d) k++; const n = riAbs(v.n * 10n ** k / v.d), p = 10n ** k; return (v.n < 0n ? "-" : "") + (k ? `${n / p}.${String(n % p).padStart(Number(k), "0")}` : String(n)); };
/** Whether a passage says this whole number from two to twelve as a word of any finished language ("four stones"). */
function riSaidInWords(v: RiFrac, text: string): boolean {
  if (v.d !== 1n || v.n < 2n || v.n > 12n) return false; const low = riMarks(text.toLowerCase());
  return RIR.number_words[Number(v.n) - 2]!.some((w) => new RegExp(riWordAt(riMarks(w)) + (/[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? "" : "(?![\\p{L}\\p{N}_])"), "u").test(low));
}
export function riOneNumber(text: string, decimal: string): RiFrac | null { const v = riNumber(text, decimal), found = v ? [] : riNumbersIn(text, decimal); return v ?? (found.length === 1 ? found[0]! : null); }
/** When the model read no figure at all: every number of the passages, named by the line it stands in. */
function riOwnReading(job: RiJob): RiFact[] {
  const out: RiFact[] = [];
  for (const p of riNear(job, { ask: "" })) for (const line of p.text.split("\n")) for (const v of riNumbersIn(line, job.decimal)) {
    const f = { name: Array.from(line).slice(0, 120).join(""), value: riPlain(v), passage: p.n };
    if (out.length < RIR.facts_max && !out.some((x) => x.name === f.name && x.value === f.value && x.passage === f.passage)) out.push(f);
  }
  return out;
}
/** The unit a try names, only when it stands as a whole word in the question or the passages shown with it; otherwise "". */
function riUnit(job: RiJob, r: Record<string, unknown>): string {
  const u = typeof r.unit === "string" ? riSpaces(r.unit) : "", own = Array.from(u), L = /^\p{L}$/u;
  if (!u || own.length > RIR.unit_chars || /[0-9]/.test(riDigits(u))) return "";
  for (const raw of [job.question, ...riNear(job, job.asks!.find((x) => x.outcome === null)!).map((p) => p.text)]) {
    const t = riSpaces(raw);
    for (let at = t.indexOf(u); at >= 0; at = t.indexOf(u, at + 1)) {
      const before = Array.from(t.slice(Math.max(0, at - 2), at)).pop() ?? "", after = Array.from(t.slice(at + u.length, at + u.length + 2))[0] ?? "";
      if (!(L.test(before) && L.test(own[0]!)) && !((L.test(after) || /^[0-9²³]$/.test(after)) && L.test(own[own.length - 1]!))) return u;
    }
  }
  return "";
}
/** At least unit_tries of the agreeing tries name it and none names another; a doubt shows no unit. */
function riAgreedUnit(tries: readonly RiTry[]): string { const named = tries.map((t) => t.unit).filter((u): u is string => !!u); return named.length >= RIR.unit_tries && new Set(named).size === 1 ? named[0]! : ""; }
/** A sum that multiplies by a figure read as a percent and has no 100 anywhere: 18 percent taken as 18 times. */
function riBarePercent(job: RiJob, s: string): boolean {
  const names = [...s.matchAll(/F([0-9]+)/g)].map((m) => job.facts[Number(m[1]) - 1]?.name.toLowerCase() ?? "");
  return s.includes("*") && !/(?<![A-Z0-9.])100(?![0-9.])/.test(s) && names.some((n) => RIR.percent_words.some((w) => n.includes(w)));
}
/** Whether the number standing at a to b is a percent: "10%", "10 percent", and "%10" or "asilimia 10" as some languages write it. */
function riPercentHere(t: string, a: number, b: number): boolean {
  const after = t.slice(b).replace(/^[ \u00a0\u202f\u200e\u200f\u061c]+/, ""); if (RIR.percent_words.some((w) => after.startsWith(w))) return true;
  const before = t.slice(0, a).replace(/[ \u00a0\u202f\u200e\u200f\u061c]+$/, ""), word = RIR.percent_first.find((w) => before.endsWith(w));
  return !!word && !/[0-9][ \u00a0\u202f]*$/.test(before.slice(0, before.length - word.length));   // in "10% 20 bags" the sign belongs to the 10
}
/** The percents standing in a text, each once and in their order. */
export function riPercentsIn(text: string, decimal = ".", most = 100): RiFrac[] {
  const t = riDigits(text).toLowerCase(), out: RiFrac[] = [];
  for (const m of t.matchAll(RN)) { const v = riPercentHere(t, m.index, m.index + m[0].length) ? riNumber(m[0], decimal) ?? riNumber(m[0], decimal === "." ? "," : ".") : null; if (v && v.n <= BigInt(most) * v.d && !out.some((x) => riSame(x, v))) out.push(v); }   // "2,5 %" is never anything but two and a half
  return out;
}
/** What a percent standing in a text may be written as in a sum: 5 percent as 0.05, 1.05 and 0.95. */
function riPercents(text: string, decimal: string): RiFrac[] {
  return riPercentsIn(text, decimal).flatMap((v) => { const d = v.d * 100n; return [riFrac(v.n, d), riFrac(d + v.n, d), riFrac(d - v.n, d)]; }).concat(RI_PARTS.flatMap(([n, re]) => (n !== 3 && re.test(riMarks(text.toLowerCase())) ? (n === 2 ? [riFrac(50n)] : [riFrac(25n), riFrac(75n), riFrac(1n, 4n), riFrac(3n, 4n), riFrac(5n, 4n)]) : [])));   // "a quarter more" may be written as 1.25 or 25%
}
/** 900 minus 15 percent written as 900 - 15/100: a share taken from a price as if it were money. Cents beside euros (5 + 50/100) stay. */
function riPercentOffAPrice(job: RiJob, s: string): boolean {
  const share = (n: number): boolean => {
    const f = job.facts[n - 1]; if (!f) return false; const t = riDigits(job.passages.find((p) => p.n === f.passage)!.text).toLowerCase();
    const ends = [...t.matchAll(RN)].filter((m) => { const v = riNumber(m[0].replace(/[.,'’]+$/, ""), job.decimal); return v && riPlain(v) === f.value; }).map((m) => riPercentHere(t, m.index, m.index + m[0].length));
    return ends.length > 0 && ends.every(Boolean);
  };
  return [...s.replace(/\s/g, "").matchAll(/(?<!\/)F([0-9]+)[-+]\(?F([0-9]+)\/100(?![0-9.]|\)*\*)/g)].some((m) => share(Number(m[2])) && !share(Number(m[1])));
}
/** A sum as models often write it: thousands marked with commas, a percent sign, printed signs, and its own result after an equals sign. */
function riIsSum(s: string): boolean { return /^[F0-9+*/().,%\s\u00d7\u00f7\u2212\u2013-]+(?:(?:up|down)[F0-9+*/().,%\s\u00d7\u00f7\u2212\u2013-]*)*$/.test(s) && s.includes("F"); }
function riTidy(sum: string): string {
  const signs: Readonly<Record<string, string>> = { "\u00d7": "*", "\u00f7": "/", "\u2212": "-", "\u2013": "-" }, s = riDigits(sum).replace(/[\u00d7\u00f7\u2212\u2013]/g, (c) => signs[c]!).split("=")[0]!.trim();
  return s.replace(/(?<![0-9.,A-Z])[0-9]{1,3}(?:,[0-9]{3})+(?![0-9,])/g, (m) => m.replace(/,/g, "")).replace(/(F[0-9]+|(?<![0-9.A-Z])[0-9]+(?:\.[0-9]+)?)\s*%/g, "($1/100)");
}
const RI_CLOCK = [
  "(?<![0-9.,])([0-9]{1,3})\\s*(?:H)(?!\\p{L})\\.?\\s*(?:\\p{L}{1,6}\\s*|[,\u060c]\\s*)?([0-9]{1,2})\\s*(?:M)(?!\\p{L})",
  "(?<![0-9.,])([0-9]{1,3})\\s*(?:H)([0-9]{1,2})\\s*(?:M)",
  "(?<!\\p{L})(?:H)\\s*([0-9]{1,3})\\s*(?:\\p{L}{1,6}['\u2019\\s]\\s*|[,\u060c]\\s*)?(?:M)\\s*([0-9]{1,2})(?![0-9])",
].map((x) => { const any = (l: readonly string[]): string => l.map((w) => w.replace(/[.*+?^$()|[\]\\]/g, (c) => "\\" + c)).join("|"); return new RegExp(x.replace("(?:H)", `(?:${any(RIR.hour_words)})`).replace("(?:M)", `(?:${any(RIR.minute_words)})`), "gu"); });
/** A word starts there; in writing without spaces it may stand anywhere. */
export const riWordAt = (w: string): string => (/[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? "" : "(?<![\\p{L}\\p{N}_])") + w;
export const RI_MONTHS = new Map(RIR.month_words.flatMap((words, i) => words.map((w) => [w, i] as [string, number])));
export const RI_MONTH = new RegExp([...RI_MONTHS.keys()].sort((a, b) => Array.from(b).length - Array.from(a).length || (a < b ? -1 : 1)).map((w) => riWordAt(w) + (/[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? "" : Array.from(w).length > 5 ? "(?![0-9])" : "(?![\\p{L}\\p{N}_])")).join("|"), "gu");
/** Each two months named one after the other in a sentence, both included, with the numbers of the months; not when days or two different years stand beside them. */
export function riMonthsBetween(text: string): [string, string, number[]][] {
  const out: [string, string, number[]][] = [];
  for (const t of text.split(/[.!?;\n\u3002\u061f\u0964\u1362]/)) {
    const low = Array.from(t).map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join(""), found = [...low.matchAll(RI_MONTH)].filter((m) => !((RIR.month_capital as readonly string[]).includes(m[0]) && t[m.index] !== t[m.index]!.toUpperCase()));
    for (let k = 0; k + 1 < found.length; k++) {
      const a = found[k]!, b = found[k + 1]!, i = RI_MONTHS.get(a[0])!, j = RI_MONTHS.get(b[0])!, ea = a.index + a[0].length, eb = b.index + b[0].length;
      const beside = riDigits(`${t.slice(Math.max(0, a.index - 4), a.index)} ${t.slice(ea, b.index)} ${t.slice(eb, eb + 6)}`).match(/[0-9]+/g) ?? [];
      if (i !== j && beside.every((x) => x.length === 4) && new Set(beside).size <= 1) out.push([t.slice(a.index, ea), t.slice(b.index, eb), Array.from({ length: (j - i + 12) % 12 + 1 }, (_, n) => (i + n) % 12)]);
    }
  }
  return out;
}
const riDay = (year: string, m: number, d: string): string | null => { const y = Number(year) > 2400 && Number(year) < 2700 ? Number(year) - 543 : Number(year); if (y < 1800 || y >= 2400) return null; const s = `${y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`, t = Date.parse(`${s}T00:00:00Z`); return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s ? s : null; };
/** How many days lie between two days ("2026-12-29"). */
export const riDaysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
/** A day written without its year is the one nearest to today. */
function riNearestDay(month: number, day: string, today: string): string | null {
  const y = Number(today.slice(0, 4)), days = [1, 0, -1].map((k) => riDay(String(y + k), month, day)).filter((d): d is string => !!d);
  return days.sort((a, b) => Math.abs(riDaysBetween(today, a)) - Math.abs(riDaysBetween(today, b)))[0] ?? null;
}
const RI_SHORTS = new Map(RIR.month_short.flatMap((words, i) => words.map((w) => [w, i + 1] as [string, number]))), RI_SHORT = `(${[...RI_SHORTS.keys()].sort((a, b) => Array.from(b).length - Array.from(a).length || (a < b ? -1 : 1)).map((w) => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})(?!\\p{L})[.\u0970\u05f3]?`, RI_GAP = "[\\s,\u060c\u200e\u200f\u061c]";   // the short names count only inside a whole day with its year
const RI_SHORT_DAY: readonly (readonly [RegExp, number, number, number])[] = [[new RegExp(`(?<![0-9.,/-])([0-9]{1,2})[.\\s-]+(?:de\\s+|\u05d1)?${RI_SHORT}(?:-|${RI_GAP}*)(?:de\\s+)?([0-9]{4})(?![0-9])`, "gu"), 3, 2, 1], [new RegExp(`(?<!\\p{L})${RI_SHORT}\\s+([0-9]{1,2})${RI_GAP}+([0-9]{4})(?![0-9])`, "gu"), 3, 1, 2], [new RegExp(`(?<![0-9])([0-9]{4})[.\\s]+${RI_SHORT}\\s+([0-9]{1,2})(?![0-9])`, "gu"), 1, 2, 3]];
/** Every calendar day written in a text. 03/04/2027 can be two days, so it is none. With today, also days without a year: the one nearest to today. */
export function riDays(text: string, today?: string): string[] {
  const t = riDigits(text), low = Array.from(t).map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join(""), out: (string | null)[] = [];
  for (const m of t.matchAll(/(?<![0-9])([0-9]{4})\s*[-/.\u5e74\ub144]\s*([0-9]{1,2})\s*[-/.\u6708\uc6d4]\s*([0-9]{1,2})(?![0-9])/g)) out.push(riDay(m[1]!, Number(m[2]), m[3]!));
  for (const m of t.matchAll(/(?<![0-9.,/-])([0-9]{1,2})[\s\u200e\u200f\u061c]*([-/.])\s*([0-9]{1,2})[\s\u200e\u200f\u061c]*\2\s*([0-9]{4})(?![0-9])/g)) {
    const a = Number(m[1]), b = Number(m[3]); out.push(a > 12 || a === b || m[2] === "." ? riDay(m[4]!, b, m[1]!) : b > 12 ? riDay(m[4]!, a, m[3]!) : null);
  }
  for (const m of low.matchAll(RI_MONTH)) {
    if (/^[0-9]/.test(m[0])) continue;
    const month = RI_MONTHS.get(m[0])! + 1, end = m.index + m[0].length, after = low.slice(end, end + 24);
    const before = /(?<![0-9])([0-9]{1,2})(?:er|re|st|nd|rd|th|\u00ba|\u00aa|\u06cc)?[.\s,-]*(?:\p{L}{1,3}\s+)?$/u.exec(low.slice(Math.max(0, m.index - 12), m.index)), y = /^(?:-|[\p{L}\p{N}_]{0,6}[.,\u060c\s]*)(?:[\p{L}\p{N}_]{1,3}\s+)?([0-9]{4})(?![0-9])/u.exec(after);
    const first = (t[m.index] === t[m.index]!.toLowerCase() && t[m.index] !== t[m.index]!.toUpperCase() ? /(?<![0-9])([0-9]{4})\.?\s+$/ : /(?<![0-9])([0-9]{4})\s+$/).exec(low.slice(Math.max(0, m.index - 12), m.index)), last = /^\s+([0-9]{1,2})(?![0-9]|[.,][0-9])/.exec(after); if (first && last) { out.push(riDay(first[1]!, month, last[1]!)); continue; }   // "2026 Ukuboza 28", as Kinyarwanda, Pashto and Sindhi write it
    if (before && y) { out.push(riDay(y[1]!, month, before[1]!)); continue; }
    const x = /^[\p{L}\p{N}_]{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?[.,\s]+([0-9]{4})(?![0-9])/u.exec(after); if (x) { out.push(riDay(x[2]!, month, x[1]!)); continue; }
    const alone = today ? before ?? /^[\p{L}\p{N}_]{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?\s*(?=$|[.,;:!?)\u2013-]|(?:to|until|till|through)\b)/u.exec(after) : null; if (alone) out.push(riNearestDay(month, alone[1]!, today!));
  }
  for (const [shape, y, k, d] of RI_SHORT_DAY) for (const m of low.matchAll(shape)) out.push(riDay(m[y]!, RI_SHORTS.get(m[k]!)!, m[d]!));
  if (today) for (const m of t.matchAll(/(?<![0-9\u5e74\ub144])(?<![\u5e74\ub144]\s)([0-9]{1,2})\s*[\u6708\uc6d4]\s*([0-9]{1,2})\s*[\u65e5\uc77c]/g)) out.push(riNearestDay(Number(m[1]), m[2]!, today));
  return [...new Set(out.filter((d): d is string => !!d))];
}
const RI_ESC = (w: string): string => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), RI_TO = `(?:\\s*[-\u2013\u2014]\\s*|\\s+(?:${[...RIR.to_words].sort((a, b) => Array.from(b).length - Array.from(a).length || (a < b ? -1 : 1)).map(RI_ESC).join("|")})\\s+)`, RI_NTH = "\\.|er|st|nd|rd|th";
const RI_SPREAD = [new RegExp(`(?<![0-9.,:/-])([0-9]{1,2})(${RI_NTH})?(${RI_TO})([0-9]{1,2})(?:${RI_NTH})?\\s+(?:\\p{L}{1,3}\\s+)?(${RI_MONTH.source})`, "giu"), new RegExp(`(${RI_MONTH.source})\\s+([0-9]{1,2})(${RI_TO})([0-9]{1,2})(?![0-9:.,]?[0-9])`, "giu")] as const;
/** "3 to 12 March" as "3 March to 12 March", and "March 3-12" as "March 3 - March 12": then both days can be read. */
function riSpread(text: string): string {
  return riDigits(text).replace(RI_SPREAD[0], (all, a: string, nth: string | undefined, to: string, b: string, month: string) => (Number(a) < Number(b) ? `${a} ${month}${all.slice(a.length + (nth ?? "").length)}` : all))
    .replace(RI_SPREAD[1], (all, month: string, a: string, to: string, b: string) => (Number(a) < Number(b) ? `${all.slice(0, all.length - b.length)}${month} ${b}` : all));
}
export type RiDayName = readonly [year: number | null, month: number, day: number];
/** The earlier day, the later day and the days between them that a sum may need: from a day of the question to the days of the passages, and between two days of one
 *  sentence. Without any year the count must be the same in every year, or it is left out. */
export function riDayGaps(question: string, passages: readonly string[]): [RiDayName, RiDayName, number][] {
  const texts = [question, ...passages].map(riSpread), full = texts.flatMap((t) => riDays(t)), sentences = texts.flatMap((t) => t.split(/[!?;\n\u3002\u061f\u0964\u1362]|(?<!\s[0-9])(?<!\s[0-9]{2})\.(?=\s+(?![0-9_a-z])[\p{L}\p{N}_])/u));
  const counted = (full.length ? full.slice(0, 1) : ["2027-07-01", "2028-07-01"]).map((anchor) => {
    const base = full.length ? anchor : texts.flatMap((t) => riDays(t, anchor))[0] ?? anchor, rows: [RiDayName, RiDayName, number][] = [];
    const pairs = [...riDays(texts[0]!, base).flatMap((a) => texts.slice(1).flatMap((t) => riDays(t, base).map((b) => [a, b]))), ...sentences.map((x) => riDays(x, base)).filter((d) => d.length === 2)];
    const say = (d: string): RiDayName => [full.length ? Number(d.slice(0, 4)) : null, Number(d.slice(5, 7)), Number(d.slice(8))];
    for (const pair of pairs) { const [one, two] = [...pair].sort() as [string, string], n = riDaysBetween(one, two), row: [RiDayName, RiDayName, number] = [say(one), say(two), n]; if (n && !rows.some((r) => String(r) === String(row))) rows.push(row); }
    return rows;
  });
  return counted[0]!.filter((r) => counted.every((x) => x.some((y) => String(y) === String(r)))).slice(0, RIR.days_max);
}
const riJobGaps = (job: RiJob, a: RiAsk): [RiDayName, RiDayName, number][] => riDayGaps(job.question, riNear(job, a).map((p) => p.text));
const RI_HALVES = new Map<string, string>(Object.entries(RIR.day_halves).flatMap(([k, ws]) => (ws as readonly string[]).map((w): [string, string] => [w, k]))), RI_HALF = [...RI_HALVES.keys()].sort((a, b) => Array.from(b).length - Array.from(a).length || (a < b ? -1 : 1)).map((w) => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|");   // before or after noon, in every language, before the time or after it
const RI_CLOCK_TIME = `(?:(${RI_HALF})\\s?)?([0-9]{1,2})(?:([:h])([0-9]{2}))?[\\s\u200e\u200f\u061c]?(${RI_HALF}|uhr|h)?(?![\\p{L}\\p{N}_%])`, RI_SPAN = new RegExp(`(?<![0-9:.,\\p{L}\\p{N}_])(${RI_CLOCK_TIME})([^0-9.;!?,\\n]{1,12}?)(?<![\\p{L}\\p{N}_])(${RI_CLOCK_TIME})`, "gu");
/** Two clock times named one after the other: as they stand there, the first, the second and the hours between them, over midnight when the second is earlier. Only times that show they are times. */
export function riClockSpans(text: string): [string, string, string, RiFrac][] {
  const out: [string, string, string, RiFrac][] = [], low = Array.from(riDigits(text)).map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join("");
  const minute = (first: string | undefined, hour: string, min: string | undefined, mark: string | undefined): number | null => { const h = Number(hour), m = Number(min ?? 0), half = RI_HALVES.get(first ?? mark ?? ""), twelve = half !== undefined; return h > 24 || m > 59 || h === 24 && m || twelve && !(h >= 1 && h <= 12) ? null : (twelve ? h % 12 + (half === "pm" ? 12 : 0) : h) * 60 + m; };
  for (const g of low.matchAll(RI_SPAN)) {
    if (!((g[2] || g[4] || g[6]) && (g[9] || g[11] || g[13]) || g[13] === "uhr")) continue; const one = minute(g[2], g[3]!, g[5], g[6]), two = minute(g[9], g[10]!, g[12], g[13]); if (one === null || two === null || (one - two) % 1440 === 0) continue;
    const at = g.index, first = at + g[1]!.length, second = first + g[7]!.length, end = at + g[0].length;
    out.push([text.slice(at, end), text.slice(at, first).trim(), text.slice(second, end).trim(), riFrac(BigInt(((two - one) % 1440 + 1440) % 1440), 60n)]);
  }
  return out;
}
function riMonthsNote(job: RiJob, a: RiAsk): string {
  const seen = new Map<string, [string, string, number[]]>(); for (const t of [job.question, ...riNear(job, a).map((p) => p.text)]) for (const r of riMonthsBetween(t)) { const k = `${r[2][0]}-${r[2][r[2].length - 1]}`; if (!seen.has(k)) seen.set(k, r); }
  const list = (m: readonly number[]): string => m.map((k) => RIR.months[k]!).join(", ");
  return [...seen.values()].slice(0, 2).map(([x, y, m]) => {
    const change = new Map<number, string>(); for (const p of riNear(job, a)) for (const [at, k, end] of riMonthsIn(p.text)) if (m.slice(1, -1).includes(k)) change.set(k, p.text.slice(at, end));
    const [one] = change, n = one ? m.indexOf(one[0]) : 0;                                                          // "from May it rises": how many months lie on each side of it
    return riFill(RIAN.prompts.months, { from: x, to: y, n: m.length, list: list(m) }) + (change.size === 1 ? riFill(RIAN.prompts.months_split, { from: x, change: one![1], before: n, after: m.length - n, first: list(m.slice(0, n)), then: list(m.slice(n)) }) : "");
  }).join("") + [...new Map([job.question, ...riNear(job, a).map((p) => p.text)].flatMap(riClockSpans).filter((s) => [1n, 2n, 4n].includes(s[3].d)).map(([, x, y, h]) => [`${x}\n${y}\n${riPlain(h)}`, { from: x, to: y, n: riPlain(h) }])).values()].slice(0, 2).map((v) => riFill(RIAN.prompts.hours, v)).join("") + riJobGaps(job, a).map(([x, y, n]) => { const name = (d: RiDayName): string => `${d[2]} ${RIR.months[d[1] - 1]}${d[0] ? ` ${d[0]}` : ""}`; return riFill(RIAN.prompts.days, { from: name(x), to: name(y), n, both: n + 1 }); }).join("") + riParts(job, a).slice(0, 2).map(([w, n]) => RIAN.prompts.parts.replace("{{word}}", () => w).replace("{{how}}", n === 2 ? "/ 2" : `/ ${n}, times how many of these parts are meant`)).join("");
}
/** "How many", "how much": a number is asked for, whatever the plan calls it. */
const RI_AMOUNT = new RegExp(RIR.amount_words.map((w) => riWordAt(riMarks(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) + (/[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? "" : "(?![\\p{L}\\p{N}_])")).join("|"), "u");
/** Whether a text asks "how many" or "how much", in any finished language. */
export const riAsksAmount = (text: string): boolean => RI_AMOUNT.test(riMarks(text.toLowerCase()));
const RI_PARTS = ([2, 3, 4] as const).map((n) => [n, new RegExp(RIR.part_words[String(n) as "2" | "3" | "4"].map((w) => riWordAt(riMarks(w.toLowerCase()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) + (/[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? "" : "(?![\\p{L}\\p{N}_])")).join("|"), "u")] as const);
/** Half, a third, a quarter said as words in the passages nearest to what is asked: the word as it stands there, 2, 3 or 4, and its line. */
function riParts(job: RiJob, a: RiAsk): [string, number, string][] {
  const out: [string, number, string][] = [];
  for (const p of riNear(job, a)) for (const line of p.text.split("\n")) { const low = riMarks(line.toLowerCase()); for (const [n, re] of RI_PARTS) { const m = re.exec(low); if (m && !out.some((x) => x[1] === n)) out.push([low.length === line.length ? line.slice(m.index, m.index + m[0].length) : m[0], n, Array.from(line.trim()).slice(0, 120).join("")]); } }
  return out;
}
/** Whether a sum takes a half, a third or a quarter of something, whatever way it is written. */
function riTakesPart(job: RiJob, sum: string, n: number): boolean {
  const s = sum.replace(/\s/g, "").replace(/F([0-9]+)/g, (m, x: string) => job.facts[Number(x) - 1]?.value ?? m);
  return (n === 2 ? /\/2(?![0-9.])|(?<![0-9.])0?\.50?(?![0-9])|(?<![0-9.])50(?:\.0+)?\/100/ : n === 3 ? /\/3(?![0-9.])|\.33|\.66|\.67|(?<![0-9.])(?:33|66|67)/ : /\/4(?![0-9.])|\.25|\.75|(?<![0-9.])(?:25|75)\/100/).test(s);
}
/** [start, number of the month, end] for every month a text names, letter for letter in its own places. */
export function riMonthsIn(text: string): [number, number, number][] {
  const low = Array.from(text).map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join("");
  return [...low.matchAll(RI_MONTH)].filter((m) => !((RIR.month_capital as readonly string[]).includes(m[0]) && text[m.index] !== text[m.index]!.toUpperCase())).map((m) => [m.index, RI_MONTHS.get(m[0])!, m.index + m[0].length]);
}
/** Hours to minutes for each time written as hours and minutes, when that number of hours stands only once in the text. */
export function riMinutesBeside(text: string): Map<string, number> {
  const t = riDigits(text).toLowerCase(), out = new Map<string, number>();
  for (const c of RI_CLOCK) for (const m of t.matchAll(c)) { const hours = Number(m[1]), minutes = Number(m[2]); if (minutes > 0 && minutes < 60 && [...t.matchAll(/(?<![0-9.,])([0-9]+)(?![0-9]|[.,][0-9])/g)].filter((x) => Number(x[1]) === hours).length === 1) out.set(String(hours), minutes); }
  return out;
}
/** The sum with the minutes beside its hours: 7 hours and 20 minutes is never counted as 7 hours. A sum that uses the minutes stays. */
function riWithMinutes(job: RiJob, s: string): string {
  const used = riUsed(job, [{ key: "", sum: s }]);
  return s.replace(/F([0-9]+)/g, (all, n: string) => { const f = job.facts[Number(n) - 1], minutes = f && riMinutesBeside(job.passages.find((p) => p.n === f.passage)!.text).get(f.value); return minutes === undefined || used.has(String(minutes)) ? all : `(${all} + ${minutes}/60)`; });
}
/** 7.9 days and 7 full days are one answer: a try that forgot to round joins the rounded result, once a quick and a careful try both rounded it and none rounded the other way. */
function riSameButRounded(a: RiAsk): void {
  const parts = [a.tries.slice(0, RIR.quick), a.tries.slice(RIR.quick)];
  for (const t of a.tries) {
    if (t.sum === undefined || !t.key.includes("/")) continue; const [n, d] = t.key.split("/").map(BigInt) as [bigint, bigint]; if (d === 1n) continue;
    const low = n / d, whole = [low, low + 1n].map((x) => `${x}/1`), found = whole.filter((k) => parts.every((p) => p.some((u) => u.key === k && /(?:up|down|ceil|floor)\(/.test(u.sum ?? ""))));
    if (found.length === 1 && !a.tries.some((u) => whole.includes(u.key) && u.key !== found[0])) { const u = a.tries.find((x) => x.key === found[0])!; t.key = u.key; t.sum = u.sum; }
  }
}
const riWorker = (job: RiJob) => (x: string): RiFrac | null => riWorkOut(x, Object.fromEntries(job.facts.map((f, i) => [`F${i + 1}`, riParse(f.value)])), [job.question, ...riNear(job, job.asks!.find((x) => x.outcome === null)!).map((p) => p.text)].flatMap((t) => [...riNumbersIn(t, job.decimal), ...riPercents(t, job.decimal), ...riClockSpans(t).map((s) => s[3])]).concat(RIR.counts.map((n) => riFrac(BigInt(n))), riJobGaps(job, job.asks!.find((x) => x.outcome === null)!).flatMap(([, , n]) => [riFrac(BigInt(n)), riFrac(BigInt(n + 1))])));
/** The numbers of a sum that stand nowhere, because the model worked them out in its head ("880", or "172.8 + 7.5"). Empty when it is no sum at all. */
function riLoose(job: RiJob, r: Record<string, unknown>): string[] {
  const s = typeof r.sum === "string" ? riTidy(r.sum) : "", work = riWorker(job); if (s.replace(/up|down|F[0-9]+|[0-9.\s+*/()-]/g, "") || work(s)) return [];
  return [...new Set(s.match(/(?<![F0-9.])[0-9]+(?:\.[0-9]+)?(?![0-9.])/g) ?? [])].filter((n) => !work(n));
}
function riTrySum(job: RiJob, r: Record<string, unknown>): RiTry {
  let s = typeof r.sum === "string" ? riTidy(r.sum) : ""; if (!s) return { key: typeof r.missing === "string" && r.missing.trim() ? "missing" : "bad" };
  const work = riWorker(job); if (work(s)) s = riWithMinutes(job, s); const v = riBarePercent(job, s) || riPercentOffAPrice(job, s) ? null : work(s);
  return v && v.n >= 0n ? { key: `${v.n}/${v.d}`, sum: s, unit: riUnit(job, r) } : { key: "bad" };
}
function riTryWords(job: RiJob, r: Record<string, unknown>): RiTry {
  let q = typeof r.quote === "string" ? riSpaces(r.quote).replace(/^[ .,;:…"'“”‘’]+|[ .,;:…"'“”‘’]+$/g, "") : ""; if (!q) return { key: "quote" in r ? "missing" : "bad" };
  const p = riNamed(riNear(job, job.asks!.find((x) => x.outcome === null)!), r.passage, (x) => riMarks(riSpaces(x.text)).includes(riMarks(q))); if (!p) return { key: "bad" };
  const whole = riSpaces(p.text), at = riMarks(whole).indexOf(riMarks(q)); q = whole.slice(at, at + q.length);
  let say = typeof r.say === "string" ? riSpaces(r.say) : ""; const stands = riNumbersIn(p.text, job.decimal);
  if (riNumbersIn(say, job.decimal).some((v) => !stands.some((s) => riSame(s, v)))) say = "";
  return { key: `p${p.n}`, quote: q, say };
}
/** A sum without spaces and without a pair of brackets around the whole of it. */
function riBare(sum: string): string {
  let s = sum.replace(/\s/g, "");
  while (s.startsWith("(") && s.endsWith(")")) { let deep = 0, i = 0; for (; i < s.length; i++) { deep += s[i] === "(" ? 1 : s[i] === ")" ? -1 : 0; if (!deep) break; } if (i < s.length - 1) break; s = s.slice(1, -1); }
  return s;
}
/** Whether a careful sum is nothing but one step of a sum another try wrote: that model is asked once more for the whole sum, and what it then writes counts. */
function riOnlyAStep(a: RiAsk, t: RiTry): boolean {
  if (a.stepped || a.tries.length < RIR.quick || t.sum === undefined || ["bad", "side", "missing"].includes(t.key)) return false;
  const part = riBare(t.sum), near = part.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"); if (!/[+*/-]/.test(part)) return false;
  const flat = !/[+-]/.test(part.replace(/\([^()]*\)/g, ""));
  return a.tries.some((u) => { if (u.key === "side" || u.key === t.key || u.sum === undefined) return false; const w = riBare(u.sum); return w.includes(`(${part})`) || new RegExp(`^${near}[+-]`).test(w) || flat && new RegExp(`(?:^|[+(-])${near}(?:[+)-]|$)`).test(w); });
}
/** A careful try counts double. */
const riWeight = (i: number): number => (i < RIR.quick ? 1 : RIR.careful_counts);
function riCount(a: RiAsk): Map<string, number> { const c = new Map<string, number>(); a.tries.forEach((t, i) => { if (t.key !== "bad" && t.key !== "side") c.set(t.key, (c.get(t.key) ?? 0) + riWeight(i)); }); return c; }
const riBest = (c: Map<string, number>): string | null => { let b: string | null = null; for (const [k, n] of c) if (b === null || n > c.get(b)!) b = k; return b; };
/** The result that counts most, or the one both models chose when two sums stood against each other. */
const riTop = (a: RiAsk): string | null => a.chosen ?? riBest(riCount(a));
/** The two results that count most when the tries differ, the stronger one first; null when none was reached at least choose_min times. */
function riTwoSums(a: RiAsk): RiTry[] | null {
  const c = [...riCount(a)].filter(([k]) => k !== "missing"), times = (k: string): number => a.tries.filter((t) => t.key === k).length;
  if (a.kind !== "number" || c.length < 2 || Math.max(...c.map(([k]) => times(k))) < RIR.choose_min) return null;
  return c.sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => a.tries.find((t) => t.key === k)!);
}
/** Both models were asked what sets two sums apart: only when both now write the same one of the two, reached at least choose_min times before, is it the answer. */
/** 12.5 crates and 13 full crates are one answer: a check that forgot to round means the rounded result, when the sum it looks at rounds that way. */
function riRoundedLike(tries: readonly RiTry[], key: string): string {
  if (!key.includes("/")) return key; const [n, d] = key.split("/").map(BigInt) as [bigint, bigint]; if (d === 1n) return key; const low = n / d;
  return tries.find((t) => t.key === `${low + 1n}/1` && /up\(|ceil\(/.test(t.sum ?? "") || t.key === `${low}/1` && /down\(|floor\(/.test(t.sum ?? ""))?.key ?? key;
}
function riChoose(job: RiJob, a: RiAsk, key: string): void {
  if (key === "bad" && !a.again) { a.again = true; return; }                                                         // a reply that cannot be read says nothing: that model is asked once more
  key = riRoundedLike(riTwoSums(a)!, key); a.choose!.push(key); if (a.choose!.length < 2 && riTwoSums(a)!.some((t) => t.key === key)) return;
  if (a.choose!.length === 2 && a.choose![0] === key && a.tries.filter((t) => t.key === key).length >= RIR.choose_min) { a.outcome = "answered"; a.why = null; a.chosen = key; riLookAgain(job, a); } else { a.outcome = "unsure"; a.why = "tries_differ"; }
}
/** The result of a reply that may give its sum under a name of its own; two different ones say nothing. */
function riOneSum(job: RiJob, r: Record<string, unknown>): string {
  const said = r.sum && typeof r.sum === "object" && !Array.isArray(r.sum) ? r.sum as Record<string, unknown> : r, keys = new Set((typeof said.sum === "string" ? [said] : Object.values(said).filter((v): v is string => typeof v === "string" && riIsSum(v)).map((sum) => ({ sum }))).map((x) => riTrySum(job, x).key));
  return keys.size === 1 ? [...keys][0]! : "bad";
}
/** The agreed result and what it would be with one of its divisions a multiplication instead, the smallest first, so that its place tells nothing; at most four. */
function riTurned(job: RiJob, a: RiAsk): string[] {
  const own = riTop(a)!, less = (x: string, y: string): number => { const [p, q] = [riParse(x), riParse(y)], d = p.n * q.d - q.n * p.d; return d < 0n ? -1 : d > 0n ? 1 : 0; };
  const far = (k: string): RiFrac => { const p = riParse(k), q = riParse(own), n = p.n * q.d - q.n * p.d; return { n: n < 0n ? -n : n, d: p.d * q.d }; };
  for (const t of riBestTries(a)) {
    const s = t.sum!.replace(/\s/g, ""), others = new Set([...s.matchAll(/\/(?!(?:100|60)(?![0-9.]))/g)].map((m) => riTrySum(job, { sum: `${s.slice(0, m.index)}*${s.slice(m.index! + 1)}` }).key));
    for (const x of [own, "bad", "missing"]) others.delete(x);
    if (others.size) return [own, ...[...others].sort((x, y) => { const p = far(x), q = far(y), d = p.n * q.d - q.n * p.d; return d < 0n ? -1 : d > 0n ? 1 : less(x, y); }).slice(0, 3)].sort(less);
  }
  return [own];
}
/** Every model may turn a relation round in the same way: when an agreed sum divides, the second model is shown both ways round and says which one the text gives. */
function riPutBack(job: RiJob, a: RiAsk): void {
  if (a.kind === "number" && a.outcome === "answered" && !a.back && riTop(a) !== "missing" ) { a.outcome = null; if (riTurned(job, a).length > 1) { a.why = null; a.back = []; } else a.outcome = "answered"; }
}
/** What an agreed result still has to pass before it is shown: the right prices, and one more look at the numbers it leaves out. */
function riLookAgain(job: RiJob, a: RiAsk): void {
  if (a.outcome === "answered" && a.sides?.length && !riRightPrices(job, a)) { a.outcome = "unsure"; a.why = "rate_side"; }
  else if (a.outcome === "answered" && a.kind === "number" && riRest(job, a).length) { a.outcome = null; a.why = null; a.rest = []; }
}
function riSettle(a: RiAsk): void {
  const c = riCount(a), b = riBest(c), n = a.tries.length, top = b === null ? 0 : c.get(b)!, both = [a.tries.slice(0, RIR.quick), a.tries.slice(RIR.quick).filter((_, i) => RIR.careful_by.split(", ")[i] === "second")].every((p) => p.some((t) => t.key === b)), hopeless = n >= RIR.quick && a.tries.slice(0, RIR.quick).every((t) => t.key === "bad" || t.key === "side");
  let every = 0, left = 0; const agree = a.tries.filter((t) => t.key === b).length; for (let i = 0; i < RIR.quick + RIR.careful; i++) { if (i < n) every += a.tries[i]!.key === "side" || a.tries[i]!.key === "bad" ? 0 : riWeight(i); else left += riWeight(i); }
  if (both && 2 * top - every >= RIR.lead && agree >= RIR.agree_min) { a.outcome = b === "missing" ? "not_in_documents" : "answered"; a.why = b === "missing" ? "missing" : null; }
  else if (hopeless || !left || (2 * top - every + left < RIR.lead && 2 * left - (every + left) < RIR.lead)) { a.outcome = "unsure"; a.why = a.tries.some((t) => t.key === "side") ? "rate_side" : "tries_differ"; }
}
/** The words that name a thing. */
const riThings = (text: string): Set<string> => new Set((text.match(/\p{L}{3,}|[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]{2}/gu) ?? []).map((w) => w.toLowerCase()).filter((w) => !(RIR.plain_words as readonly string[]).includes(w)));
/** The one thing a price line is about when its name has only two letters: "Or : achat 52 000" is about "or". */
function riShortName(line: string): string[] { const names = line.includes(":") ? line.split(":")[0]!.match(/\p{L}{2,}/gu) ?? [] : []; return names.length === 1 && Array.from(names[0]!).length === 2 ? [names[0]!.toLowerCase()] : []; }
function riShares(one: Set<string>, other: Set<string>): boolean {
  return [...one].some((a) => [...other].some((b) => { const [x, y] = [Array.from(a).length, Array.from(b).length]; return a === b || Math.min(x, y) >= 4 && Math.abs(x - y) <= 2 && (a.startsWith(b) || b.startsWith(a)); }));
}
/** Each line that holds a buying and a selling price: its words without the prices' units, then both prices (the first number after each word). */
function riPriceLines(job: RiJob, a: { ask: string }): { words: Set<string>; buy: RiFrac; sell: RiFrac }[] {
  const out: { words: Set<string>; buy: RiFrac; sell: RiFrac }[] = [];
  for (const p of riTwoPrices(job, a)) for (const line of p.text.split(/\n|(?<=[.;])\s/)) {
    const t = line.toLowerCase(), units = new Set<string>(), found = [RIR.buy_words, RIR.sell_words].map((words) => {
      const ends = words.flatMap((w) => [...t.matchAll(new RegExp(riWordAt(w), "gu"))].map((m) => m.index! + m[0].length)); if (!ends.length) return null;
      const at = Math.min(...ends), m = /[0-9](?:[0-9.,'’\u00a0\u202f ]*[0-9])?/.exec(riDigits(line).slice(at)); if (!m) return null;
      for (const u of riThings(line.slice(at + m.index + m[0].length).trim().split(/\s+/)[0] ?? "")) units.add(u); return riNumber(m[0].replace(/[.,'’]+$/, ""), job.decimal);
    });
    const [buy, sell] = found; if (buy && sell && !riSame(buy, sell)) out.push({ words: new Set([...riShortName(line), ...[...riThings(line)].filter((w) => !units.has(w) && ![...RIR.buy_words, ...RIR.sell_words].some((x) => w.startsWith(x)))]), buy, sell });
  }
  return out;
}
/** One reply on what the customer gives and gets: whoever wrote the list buys what the customer gives and sells what the customer gets. */
function riSide(job: RiJob, a: RiAsk, r: Record<string, unknown>): void {
  const sides = (a.sides ??= []); if (typeof r.gives !== "string" || typeof r.gets !== "string") { sides.push(null); return; }
  const gives = riThings(r.gives), gets = riThings(r.gets); if (!gives.size && !gets.size) { sides.push([]); return; }
  const lines = riPriceLines(job, a); for (const [one, said] of [[gives, r.gives], [gets, r.gets]] as const) for (const w of said.match(/(?<!\p{L})\p{L}{2}(?!\p{L})/gu) ?? []) if (lines.some((l) => l.words.has(w.toLowerCase()))) one.add(w.toLowerCase());
  const prices = [...new Set([...lines.filter((l) => riShares(gives, l.words)).map((l) => riPlain(l.buy)), ...lines.filter((l) => riShares(gets, l.words)).map((l) => riPlain(l.sell))])]; sides.push(prices.length ? prices : null);
}
function riAgreedPrices(a: RiAsk): string[] { const s = (a.sides ?? []).filter((x): x is string[] => !!x?.length), first = s[0]; return first && s.length >= RIR.sides && s.every((x) => x.join() === first.join()) ? first : []; }
/** The figures the sums of these tries use. */
/** A price that does not count in this case, once every reply on what changes hands leads to the other one of its line: not shown for the sum. */
function riOtherPrice(job: RiJob, a: RiAsk, fact: RiFact): boolean {
  const known = riAgreedPrices(a); if (!known.length || known.includes(fact.value) || !riTwoPrices(job, a).some((p) => p.n === fact.passage)) return false;
  return riPriceLines(job, a).some(({ buy, sell }) => { const b = riPlain(buy), s = riPlain(sell); return known.includes(b) !== known.includes(s) && (fact.value === b || fact.value === s); });
}
const riUsed = (job: RiJob, tries: readonly RiTry[]): Set<string> => new Set(tries.flatMap((x) => [...[...x.sum!.matchAll(/F([0-9]+)/g)].map((m) => job.facts[Number(m[1]) - 1]!.value), ...[...x.sum!.matchAll(/(?<![A-Z0-9.])[0-9]+(?:\.[0-9]+)?/g)].map((m) => riPlain(riParse(m[0])))]));
/** Whether every sum takes a buying price from the selling price of the same line: a question about the gain needs both. */
function riGain(job: RiJob, a: RiAsk, tries: readonly RiTry[]): boolean {
  const lines = riPriceLines(job, a), value = (x: string): string => (x[0] === "F" ? job.facts[Number(x.slice(1)) - 1]!.value : riPlain(riParse(x)));
  return tries.every((t) => [...t.sum!.replace(/\s/g, "").matchAll(/(F[0-9]+|[0-9]+(?:\.[0-9]+)?)-\(?(F[0-9]+|[0-9]+(?:\.[0-9]+)?)/g)].some((m) => lines.some((l) => riPlain(l.sell) === value(m[1]!) && riPlain(l.buy) === value(m[2]!))));
}
const riBestTries = (a: RiAsk): RiTry[] => { const b = riTop(a); return a.tries.filter((t) => t.key === b); };
/** 200 bought, 25 withered, 175 sold: a sum that uses 200 and 175 has the 25 in it already. held: the numbers of the passage every sum uses. */
function riToldTwice(v: string, held: readonly string[]): boolean {
  const whole = held.filter((x) => /^[0-9]+$/.test(x)).map(BigInt), n = /^[0-9]+$/.test(v) ? BigInt(v) : 0n;
  return n > 1n && whole.some((a) => a >= BigInt(RIR.told_twice_from) && whole.some((b) => a > b && (n === a - b || n === a + b)));
}
/** The numbers of the passages that an agreed sum leaves out, each with its line. A price known not to count is not one of them, nor a count the
 *  used ones tell already. */
function riRest(job: RiJob, a: RiAsk): [string, string][] {
  const tries = riBestTries(a); if (tries[0]!.key === "missing") return []; const sets = tries.map((t) => riUsed(job, [t])), out: [string, string][] = [], seen = new Set<string>();
  const dated = riJobGaps(job, a).filter(([, , n]) => [n, n + 1].some((x) => sets.every((q) => q.has(String(x))))).flatMap(([x, y]) => [x, y].flatMap((d) => [d[0], d[2]])).filter((x) => x).map(String);   // 12 to 18 June, used as 6 days
  for (const p of riNear(job, a)) { const held = riNumbersIn(p.text, job.decimal).map(riPlain).filter((v) => sets.every((s) => s.has(v)));
    for (const line of p.text.split("\n")) { const clock = riClockSpans(line).filter((c) => sets.every((s) => s.has(riPlain(c[3])))).flatMap((c) => riNumbersIn(c[0], job.decimal).map(riPlain));   // 7 pm to 6 am, used as 11 hours
      for (const v of riNumbersIn(line, job.decimal).map(riPlain)) if (!clock.includes(v) && !(dated.includes(v) && riDays(line, "2027-07-01").length) && !sets.every((s) => s.has(v)) && !seen.has(v) && !riToldTwice(v, held) && !riOtherPrice(job, a, { name: "", value: v, passage: p.n })) { seen.add(v); out.push([v, Array.from(line.trim()).slice(0, 120).join("")]); } } }
  for (const [w, n, line] of riParts(job, a)) if (!tries.every((t) => riTakesPart(job, t.sum!, n))) out.push([w, line]);
  return out.slice(0, RIR.rest_max);
}
/** Whether a reply that keeps the agreed sum says something about every number that sum leaves out. */
function riWeighed(job: RiJob, a: RiAsk, r: Record<string, unknown>): boolean {
  if (!Array.isArray(r.changes) || r.changes.length) return false;   // it names one that counts and still keeps the sum, or does not say
  const why = r.why, text = why ? riMarks(JSON.stringify(why).toLowerCase()) : "", said = new Set([...riNumbersIn(text, job.decimal).map(riPlain), ...(typeof r.sum === "string" ? riUsed(job, [{ key: "", sum: r.sum }]) : [])]);
  return riRest(job, a).every(([v]) => said.has(v) || text.includes(riMarks(v.toLowerCase())) || /^[0-9]/.test(v) && riSaidInWords(riParse(v), text));
}
function riRightPrices(job: RiJob, a: RiAsk): boolean {
  const b = riTop(a), tries = a.tries.filter((x) => x.key === b), used = riUsed(job, tries), gain = riGain(job, a, tries);
  let s = a.sides!; const third = s[2]; if (third !== undefined && s.slice(0, 2).some((x) => JSON.stringify(x) === JSON.stringify(third)) && a.tries.every((t) => t.key === b)) s = [third];
  const named = s.filter((x): x is string[] => !!x?.length);   // a reply that names nothing of the list says nothing against the others
  return named.length ? named.every((x) => x.every((v) => used.has(v))) : gain || !s.includes(null);
}
/** Two things asked that end on the same value from the same figures: the model answered one of them twice, and nobody can tell which. */
function riTwice(job: RiJob, a: RiAsk): void {
  const end = (x: RiAsk): string => { const b = riTop(x); return b + " " + [...new Set(x.tries.filter((t) => t.key === b).flatMap((t) => t.sum!.match(/F[0-9]+/g) ?? []))].sort().join(); };
  if (a.kind !== "number" || a.outcome !== "answered") return;
  if (a.first && job.asks!.some((o) => o !== a && o.kind === "number" && o.outcome === "answered" && end(o) === end(a))) { a.outcome = "unsure"; riWordsBack(job, a); return; }   // the other question already holds this sum
  for (const o of job.asks!) if (o !== a && o.kind === "number" && o.outcome === "answered" && end(o) === end(a)) { o.outcome = a.outcome = "unsure"; o.why = a.why = "same_answer"; return; }
}
/** A question taken for one about words, answered with a passage that holds a rule of several numbers: it is tried once as a sum. The words are kept. */
function riRuleFirst(job: RiJob, a: RiAsk): void {
  if (a.kind === "words" && a.outcome === "unsure" && !a.first && a.tries.every((t) => t.key === "bad") && new Set(riNear(job, a).flatMap((p) => riNumbersIn(p.text, job.decimal).map((v) => `${v.n}/${v.d}`))).size >= RIR.rule_numbers) {
    a.kind = "number"; a.tries = []; a.outcome = null; a.why = null; if (!job.facts.length) { job.state = "reading"; job.read_to = 0; } return;   // no words could be found for it, and the passages hold numbers: perhaps a sum after all
  }
  const apart = a.outcome === "unsure" && a.why === "tries_differ" ? a.tries.filter((t) => t.key[0] === "p").map((t) => Number(t.key.slice(1))) : [];
  if (a.kind !== "words" || a.outcome !== "answered" && !apart.length || a.first) return; const which = apart.length ? apart : [Number(riTop(a)!.slice(1))];
  if (!job.passages.some((p) => which.includes(p.n) && new Set(riNumbersIn(p.text, job.decimal).map((v) => `${v.n}/${v.d}`)).size >= RIR.rule_numbers)) return;
  if (apart.length) a.apart = true;                                                                                  // the passages found differ: without an agreed sum it stays unsure
  a.first = a.tries; a.kind = "number"; a.tries = []; a.outcome = null; a.why = null; if (!job.facts.length) { job.state = "reading"; job.read_to = 0; }
}
/** The words again, when the sum was not agreed or works nothing out. */
function riWordsBack(job: RiJob, a: RiAsk): void {
  if (!a.first || a.kind !== "number" || a.outcome === null) return;
  if (a.outcome === "answered" && riBestTries(a).every((t) => { const s = (t.sum ?? "").replace(/\((F[0-9]+) \+ [0-9]+\/60\)/g, "$1"); return /[-+*/]/.test(s) && riUsed(job, [{ key: "", sum: s }]).size >= 2; })) return;
  a.kind = "words"; a.tries = a.first; a.outcome = a.apart ? "unsure" : "answered"; a.why = a.apart ? "tries_differ" : null; delete a.rest; delete a.sides;
}
export function riTake(job: RiJob, reply: string, ms = 0): RiJob {
  const want = riAskModel(job); if (!want) return job; job.calls++; job.ms += ms; const r = riJson(reply);
  if (want.kind === "plan") {
    let asks = (Array.isArray(r.asks) ? r.asks : []).filter((x): x is { ask: string; kind?: unknown } => !!x && typeof x === "object" && typeof (x as { ask?: unknown }).ask === "string" && !!(x as { ask: string }).ask.trim()).slice(0, RIR.asks_max);
    if (!asks.length) asks = [{ ask: job.question, kind: "words" }];
    job.asks = asks.map((x) => ({ ask: x.ask.trim(), kind: x.kind === "number" || RI_AMOUNT.test(riMarks(x.ask.toLowerCase())) ? "number" : "words", tries: [], outcome: null }));
    if (job.kept || !job.asks.some((a) => a.kind === "number") || !riOpen(job).length) job.state = "working";
  } else if (want.kind === "read") {
    const chunk = riOpen(job).slice(job.read_to, job.read_to + RIR.chunk_passages);
    for (const f of (Array.isArray(r.facts) ? r.facts : []) as { name?: unknown; value?: unknown; passage?: unknown }[]) {
      if (job.facts.length >= RIR.facts_max || !f || typeof f !== "object" || typeof f.name !== "string") continue;
      const v = typeof f.value === "string" || typeof f.value === "number" ? riOneNumber(String(f.value), job.decimal) : null, p = v ? riNamed(chunk, f.passage, (x) => riNumbersIn(x.text, job.decimal).some((s) => riSame(s, v)) || riSaidInWords(v, x.text)) : null;
      if (!v || !p) continue;
      const fact = { name: Array.from(riSpaces(f.name)).slice(0, 120).join(""), value: riPlain(v), passage: p.n };
      if (!job.facts.some((x) => x.name === fact.name && x.value === fact.value && x.passage === fact.passage)) job.facts.push(fact);
    }
    job.read_to += RIR.chunk_passages; if (job.read_to >= riOpen(job).length) { job.state = "working"; if (!job.facts.length) job.facts = riOwnReading(job); }
  } else { const a = job.asks!.find((x) => x.outcome === null)!; 
    if (want.kind === "side" || want.kind === "side_shop") riSide(job, a, r);
    else if (want.kind === "choose") riChoose(job, a, riOneSum(job, r));
    else if (want.kind === "back") { const said = String(r.right ?? "").trim().toUpperCase(), read = /^[^A-Z]*([ABCD])(?![A-Z])/.exec(said), fits = !!read && riTurned(job, a)["ABCD".indexOf(read[1]!)] === riTop(a); a.back!.push(fits); if (read || a.back!.length > 1) { a.outcome = fits ? "answered" : "unsure"; a.why = fits ? null : "tries_differ"; } }
    else if (want.kind === "rest") { let key = riRoundedLike(riBestTries(a), riOneSum(job, r)); if (key === riBestTries(a)[0]!.key && !riWeighed(job, a, r)) key = "bad";   // "nothing is missing" without a word about each number says nothing
      a.rest!.push(key); if (key === riBestTries(a)[0]!.key) { a.outcome = "answered"; a.why = null; } else if (key !== "bad" || a.rest!.length > 1) { a.outcome = "unsure"; a.why = "left_out"; } }
    else { const t = a.kind === "number" ? riTrySum(job, r) : riTryWords(job, r); if (t.sum !== undefined) { const used = riUsed(job, [t]); if (!riAgreedPrices(a).every((x) => used.has(x))) { t.key = "side"; t.unit = ""; } } const step = riOnlyAStep(a, t), loose = a.kind === "number" && t.key === "bad" && (a.spelled ?? 0) < RIR.spell_max ? riLoose(job, r) : []; delete a.step; delete a.spell; if (loose.length) { a.spell = loose.join(" and "); a.spelled = (a.spelled ?? 0) + 1; } else if (step) { a.step = t.sum!; a.stepped = true; } else { a.tries.push(t); riSameButRounded(a); riSettle(a); } riLookAgain(job, a); if ((a.outcome as string | null) === "unsure" && a.why === "tries_differ" && !job.kept && riTwoSums(a)) { a.outcome = null; a.why = null; a.choose = []; } }
    riPutBack(job, a); riRuleFirst(job, a); riWordsBack(job, a); riTwice(job, a);
    if (job.kept && a.kind === "number" && (a.outcome === "unsure" || a.outcome === "not_in_documents")) { job.kept = false; job.state = "reading"; job.read_to = 0; a.outcome = null; a.why = null; a.tries = []; delete a.rest; }
  }
  if (job.calls >= RIR.calls_max || job.place === "lynkomni_server" && job.ms >= RIAN.selling.server_seconds_max * 1000) {
    job.asks ??= [{ ask: job.question, kind: "words", tries: [], outcome: null }];
    for (const a of job.asks) if (a.outcome === null) { a.outcome = "unsure"; a.why = "budget"; riWordsBack(job, a); }
  }
  if (job.asks?.every((a) => a.outcome)) job.state = "done";
  return job;
}
export function riStop(job: RiJob): RiJob { if (job.state !== "done") { for (const a of job.asks ?? []) if (a.outcome === null) { a.outcome = "unsure"; a.why = "stopped"; riWordsBack(job, a); } job.state = "stopped"; } return job; }
/** The passages that hold a number the sum wrote out itself; plain constants such as 100 need none. */
function riWrittenOut(job: RiJob, s: string): number[] {
  const own = [...s.matchAll(/(?<![A-Z0-9.])[0-9]+(?:\.[0-9]+)?/g)].map((m) => riParse(m[0])).filter((v) => !(v.d === 1n && (RIR.constants as readonly number[]).includes(Number(v.n))));
  return riOpen(job).filter((p) => { const has = riNumbersIn(p.text, job.decimal); return own.some((v) => has.some((h) => riSame(h, v))); }).map((p) => p.n);
}
export function riAnswer(job: RiJob): { state: string; asks: RiRow[]; left_out: number[]; calls: number } {
  const asks = (job.asks ?? []).map((a): RiRow => {
    const row: RiRow = { ask: a.ask, outcome: a.outcome ?? "unsure", why: a.why ?? null, agreed: 0, tries: a.tries.length }; if (a.outcome !== "answered") return row;
    const b = riTop(a)!, same = a.tries.filter((t) => t.key === b); row.agreed = same.length + (a.chosen ? a.choose!.length : 0);
    if (a.kind === "number") {
      const t = same[0]!, s = riShown(riParse(b)), used = [...new Set([...t.sum!.matchAll(/F([0-9]+)/g)].map((m) => Number(m[1])))].sort((x, y) => x - y), facts = used.map((i) => ({ ...job.facts[i - 1]!, id: `F${i}` }));
      return { ...row, value: s.text, unit: riAgreedUnit(same), rounded: s.rounded, sum: t.sum!, facts, passages: [...new Set([...facts.map((f) => f.passage), ...riWrittenOut(job, t.sum!)])].sort((x, y) => x - y) };
    }
    const t = same.find((x) => x.say) ?? same[0]!; return { ...row, quote: t.quote!, say: t.say!, passages: [Number(b.slice(1))] };
  });
  return { state: job.state, asks, left_out: job.left_out, calls: job.calls };
}
