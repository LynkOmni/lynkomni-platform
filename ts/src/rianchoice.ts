/** Which LynkRian model answers: the port of core/rian_choice.py. The smallest that can, on the customer's own machines first; what
 *  counts, the meter, the owner's controls, the ceiling and the off switches; and the check of every figure before it is shown. Rules:
 *  catalog/rian-choice.v1.json; cases: contract/vectors/rian-choice.v1.json (python3 tools/rian_choice_vectors.py). */
import { RIAN_CHOICE } from "./rianchoice.generated.js";
import { riDigits, riFrac, riMarks, riNumber, riNumbersIn, riPercentsIn, riPlain, riSame, riShown, riSpaces, riUnclear, riUnsure, riWorkOut, riWrittenIn } from "./rian.js";
import type { RiFrac } from "./rian.js";

export type RcPlan = keyof typeof RIAN_CHOICE.plans;
export type RcModel = (typeof RIAN_CHOICE.models)[number];
export type RcKind = keyof typeof RIAN_CHOICE.kinds;
export interface RcAsk { zap: string; kind: RcKind; pages: number; lang: string; country: string; clear: boolean; asked_back: boolean; unsure: readonly string[]; crux: boolean }
export interface RcRules { on?: boolean; person_day?: number | null; roles_off?: string[]; subjects_off?: string[]; branches_off?: string[] }
export interface RcPerson { role: string; branch: string; today: number }
export interface RcNow { plan: RcPlan; off: readonly string[]; rules: RcRules; person: RcPerson; only_here: boolean; online: boolean; flex: readonly string[]; volt: readonly string[]; own: Readonly<Record<string, readonly string[]>>; server: readonly string[]; used: { volt_day: number; crux_month: number }; pack: number; ceiling: { limit: number | null; used: number } }
export interface RcChoice { do: "answer" | "ask_back" | "stop"; model: RcModel | null; place: string | null; counts: boolean; why: string | null }
export interface RcMeter { day: string | null; volt_day: number; month: string | null; crux_month: number; pack: number; seen: string[] }
export interface RcRow { what: "volt" | "crux" | "crux_extra"; used: number | null; limit: number | null; left: number; renews: "day" | "month" | null; notice: boolean }
export interface RcFound { value: string; from: string[] }
export interface RcCheck { show: string | null; state: "checked" | "not_checked" | "held"; yours: boolean; figures: RcFound[]; quotes: RcFound[]; /** What was worked out, and its result. */ sums: [string, string][] }
const RCP = RIAN_CHOICE.plans, rcHolds = (plan: RcPlan, name: string): boolean => (RCP[plan].controls as readonly string[]).includes(name);

/** off: ["all", "model:volt", "lang:sw", "country:RW", "skill:document"]. Zap is never off. */
export const rcOff = (off: readonly string[], model: string, a: { lang: string; country: string; kind: string }): boolean => model !== "zap" && ["all", `model:${model}`, `lang:${a.lang}`, `country:${a.country}`, `skill:${a.kind}`].some((x) => off.includes(x));
/** The owner sets one control, only where the plan holds it. */
export function rcControl(rules: RcRules, plan: RcPlan, role: string, name: string, value: unknown): { ok: true } | { ok: false; why: string } {
  if (role !== "owner") return { ok: false, why: "role" }; if (!rcHolds("max", name)) return { ok: false, why: "unknown" }; if (!rcHolds(plan, name)) return { ok: false, why: "plan" };
  const fits = name === "on" ? typeof value === "boolean" : name === "person_day" ? value === null || Number.isInteger(value) && (value as number) >= 0 : Array.isArray(value) && value.every((v) => typeof v === "string");
  if (!fits) return { ok: false, why: "value" }; (rules as Record<string, unknown>)[name] = value; return { ok: true };
}
/** Why the owner's controls refuse this person this subject, or null. */
export function rcControlled(rules: RcRules, plan: RcPlan, p: RcPerson, kind: string): string | null {
  const has = (n: string): boolean => rcHolds(plan, n);
  if (has("on") && rules.on === false) return "off_by_owner"; if (p.role === "owner") return null;
  if (has("roles_off") && rules.roles_off?.includes(p.role) || has("branches_off") && rules.branches_off?.includes(p.branch)) return "not_for_you";
  if (has("subjects_off") && rules.subjects_off?.includes(kind)) return "not_this_subject";
  return has("person_day") && rules.person_day != null && p.today >= rules.person_day ? "your_day_is_used" : null;
}
/** Who answers, where, and whether it counts; on "stop" Zap's next steps are shown with why. */
export function rcChoose(a: RcAsk, n: RcNow): RcChoice {
  const out = (d: RcChoice["do"], model: RcModel | null = null, place: string | null = null, counts = false, why: string | null = null): RcChoice => ({ do: d, model, place, counts, why }), stop = (why: string): RcChoice => out("stop", null, null, false, why);
  if (a.zap === "sure" && !a.crux) return out("answer", "zap", "device");
  const plan = RCP[n.plan], why = rcControlled(n.rules, n.plan, n.person, a.kind); if (why) return stop(why); if (a.pages > plan.pages) return stop("too_long");
  if (!a.crux && RIAN_CHOICE.kinds[a.kind] === "flex" && !a.unsure.includes("flex") && a.pages <= RIAN_CHOICE.flex_pages_max && n.flex.includes(a.lang) && !rcOff(n.off, "flex", a)) return out("answer", "flex", "device");
  const model: RcModel = a.crux ? "crux" : "volt";
  if (n.only_here) return stop("only_here"); if (rcOff(n.off, model, a)) return stop("paused"); if (!n.volt.includes(a.lang)) return stop("language"); if (a.unsure.includes(model)) return stop("unsure");
  const place = RIAN_CHOICE.own_places.find((p) => n.own[p]?.includes(model) && plan.own_computers !== 0); if (place) return out("answer", model, place);
  if (!n.online) return stop("offline"); if (!n.server.includes(model)) return stop("busy");
  if (model === "volt" && n.used.volt_day >= plan.volt_day) return stop("day_used");
  if (model === "crux" && n.used.crux_month >= plan.crux_month && n.pack < 1) return stop(plan.crux_month ? "month_used" : "plan");
  if (n.plan === "free" && (n.ceiling.limit === null || n.ceiling.used >= n.ceiling.limit)) return stop("free_paused");
  return !a.clear && !a.asked_back ? out("ask_back", model, "lynkomni_server") : out("answer", model, "lynkomni_server", true);
}
// ---- the meter ----
export const rcNewMeter = (): RcMeter => ({ day: null, volt_day: 0, month: null, crux_month: 0, pack: 0, seen: [] });
function rcRoll(m: RcMeter, day: string): void { if (m.day === null || day > m.day) { m.day = day; m.volt_day = 0; } if (m.month === null || day.slice(0, 7) > m.month) { m.month = day.slice(0, 7); m.crux_month = 0; } }
/** Counts one answered question on LynkOmni's server, once; Crux takes the plan's own first, then the extra ones. */
export function rcCount(m: RcMeter, plan: RcPlan, id: string, model: string, answered: boolean, day: string): boolean {
  rcRoll(m, day); if (!answered || m.seen.includes(id) || model !== "volt" && model !== "crux") return false;
  m.seen = [...m.seen, id].slice(-RIAN_CHOICE.meter.seen_max);
  if (model === "volt") m.volt_day++; else if (m.crux_month < RCP[plan].crux_month) m.crux_month++; else m.pack = Math.max(0, m.pack - 1);
  return true;
}
export function rcMeter(m: RcMeter, plan: RcPlan, day: string): RcRow[] {
  rcRoll(m, day); const row = (what: "volt" | "crux", used: number, limit: number, renews: "day" | "month"): RcRow => ({ what, used, limit, left: Math.max(0, limit - used), renews, notice: used * 10000 >= limit * RIAN_CHOICE.meter.notice_bp });
  return [row("volt", m.volt_day, RCP[plan].volt_day, "day"), ...(RCP[plan].crux_month ? [row("crux", m.crux_month, RCP[plan].crux_month, "month")] : []), ...(m.pack ? [{ what: "crux_extra" as const, used: null, limit: null, left: m.pack, renews: null, notice: false }] : [])];
}
// ---- every figure, before it is shown ----
/** What a model wrote between the braces: a clean sum, or one with its thousands marks, its currency or its own result after "=" still in it. */
function rcSumIn(text: string, known: Readonly<Record<string, RiFrac>>, allowed: readonly RiFrac[], decimal: string): { v: RiFrac; unit: string } | null {
  text = riDigits(text); const thousands = decimal === "," && /(?<![0-9.,])[1-9][0-9]{0,2}\.[0-9]{3}(?![0-9])/.test(text) || riUnsure(text, decimal).length > 0, clean = thousands ? null : riWorkOut(text, known, allowed); if (clean) return { v: clean, unit: "" };   // there 1.000 is a thousand, or nobody knows
  const RS = /[$\u00a2-\u00a5\u058f\u060b\u09f2\u09f3\u0e3f\u17db\u20a0-\u20cf]|(?:[\u0621-\u064a]\.){1,2}[\u0621-\u064a]\.?/g; text = text.replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, ""); const signs = (text.split("=")[0]!.match(RS) ?? []).map((x) => x.replace(/\.+$/, "")); text = text.replace(RS, " ");
  let t = text.split("=")[0]!.replace(/(?<=[0-9\s)])[xX×](?=[0-9\s(])/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-"); const W = /\p{L}+/gu;
  const names = (t.replace(/F[0-9]+/g, " ").match(W) ?? []).filter((w) => w !== "up" && w !== "down").concat(signs); if (new Set(names).size > 1) return null;   // two sorts of money are never added
  t = t.replace(W, (w) => (["up", "down", "F"].includes(w) ? w : " ")).replace(/[0-9](?:[0-9.,'’\u00a0\u202f ]*[0-9])?/g, (m) => { const n = riNumber(m, decimal); return riUnclear(m, decimal) ? "?" : n ? riPlain(n) : m; });
  const v = riWorkOut(t.trim(), known, allowed); return v ? { v, unit: names[0] ?? "" } : null;
}
/** A worked-out figure written the way the sources write theirs: 1176000 as 1,176,000 beside 28,000. */
export function rcWritten(v: RiFrac, sources: readonly { text: string }[], decimal = "."): string {
  const [whole, part] = riShown(v).text.split(".") as [string, string?]; let mark = "";
  for (const s of sources) for (const m of s.text.matchAll(/(?<![0-9.,])[0-9]{1,3}([,.'\u2019\u00a0\u202f ])[0-9]{3}(?![0-9])/g)) if (!mark && m[1] !== decimal) mark = m[1]!;
  const other = mark ? new RegExp(`[0-9][${mark}][0-9]{2}[${mark}][0-9]{3}`) : null, group = mark && whole.replace("-", "").length > 3 && !sources.some((s) => other!.test(s.text));
  return (group ? whole.replace(/(?<=[0-9])(?=(?:[0-9]{3})+$)/g, mark) : whole) + (part ? decimal + part : "");
}
/** What a percent standing in a text is as a factor: 10% is 0.1, 1.1 and 0.9. Good only inside a sum. */
function rcPercents(text: string, decimal: string): RiFrac[] {
  return riPercentsIn(text, decimal, 1000).flatMap((v) => { const h = v.d * 100n; return [riFrac(v.n, h), riFrac(h + v.n, h), riFrac(h - v.n, h)]; });
}
/** The one simple sum of two figures that gives a figure the model worked out by itself: "186500 - 142000". null when there is none, when several do, or when chance alone could. */
export function rcFoundSum(value: RiFrac, amounts: readonly RiFrac[], asked: readonly RiFrac[]): string | null {
  const F = RIAN_CHOICE.check.found, less = (a: RiFrac, b: RiFrac): number => { const x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0; };
  const every = amounts.filter((a, i) => amounts.findIndex((b) => riSame(a, b)) === i).sort(less);
  if (value.n <= 0n || every.length > F.figures_max || riPlain(value).replace(".", "").replace(/^0+|0+$/g, "").length < F.digits_min) return null;
  const big = every.filter((a) => a.n > 0n), out: [RiFrac, string, RiFrac][] = [], is = (v: RiFrac): boolean => riSame(v, value);
  big.forEach((a, i) => big.slice(i + 1).forEach((b) => { if (is(riFrac(a.n * b.d + b.n * a.d, a.d * b.d))) out.push([a, "+", b]); }));
  for (const a of big) for (const b of big) if (is(riFrac(a.n * b.d - b.n * a.d, a.d * b.d))) out.push([a, "-", b]);
  for (const n of asked.filter((x, i) => x.d === 1n && x.n > 1n && x.n <= BigInt(F.counts_max) && asked.findIndex((y) => riSame(x, y)) === i).sort(less)) for (const a of big) if (!riSame(a, n)) {
    if (is(riFrac(a.n * n.n, a.d))) out.push([n, "*", a]); if (is(riFrac(a.n, a.d * n.n))) out.push([a, "/", n]);
  }
  return out.length === 1 ? `${riPlain(out[0]![0])} ${out[0]![1]} ${riPlain(out[0]![2])}` : null;
}
/** Works out the sums a model wrote between double braces and looks up every other figure and quote in the sources the answer stands on. */
export function rcCheck(text: string, sources: readonly { name: string; text: string }[], subject: string, known: Readonly<Record<string, RiFrac>> = {}, decimal = "."): RcCheck {
  const stands = sources.map((s) => ({ name: s.name, has: riNumbersIn(s.text, decimal), flat: riMarks(riSpaces(s.text)) })), allowed = stands.flatMap((s) => s.has), SUM = /\{\{([^{}]*)\}\}/g, parts = sources.flatMap((s) => rcPercents(s.text, decimal)); let bad = false, given = false, end = -1; const worked: RiFrac[] = [], sums: [string, string][] = [];
  const has = (vs: readonly RiFrac[], v: RiFrac) => vs.some((x) => riSame(x, v)), mine = stands.filter((s) => s.name === "you").flatMap((s) => s.has), theirs = stands.filter((s) => s.name !== "you").flatMap((s) => s.has);
  const look = sources.some((s) => !["you", "earlier", "answer", "calendar"].includes(s.name)), yours = (vs: readonly RiFrac[]): boolean => look && vs.some((v) => has(mine, v) && !has(theirs, v) && !has(worked, v));
  const show = text.replace(SUM, (m: string, s: string, at: number) => {
    const step = end >= 0 && text.slice(end, at).trim() === "=" && worked.length > 0, last = worked[worked.length - 1]; end = at + m.length; let r = rcSumIn(s, known, [...allowed, ...worked, ...parts], decimal);
    // the same sum written out once more, a step further ("= {{186500 - 18650}}"): good only when it comes to what was just worked out
    if (step) { const v = (r ?? rcSumIn(s, known, [...allowed, ...worked, ...parts, ...riNumbersIn(s, decimal)], decimal))?.v; if (v && riSame(v, last!)) return "\0"; }
    let how: string | null = s.split("=")[0]!.trim().replace(/\s+/g, " "); const alone = !r && mine.length && !/[^0-9.,'\u2019\u00a0\u202f ]/.test(how) ? riNumbersIn(how, decimal) : [];
    if (alone.length === 1) { how = rcFoundSum(alone[0]!, allowed, mine); if (how) r = { v: alone[0]!, unit: "" }; }   // only the result stands between the braces
    if (!r) { bad = true; return ""; } given ||= yours(riNumbersIn(how!, alone.length ? "." : decimal)); worked.push(r.v); sums.push([how!, riShown(r.v).text]); return rcWritten(r.v, sources, decimal) + (r.unit && !text.slice(0, at).trimEnd().endsWith(r.unit) && !text.slice(end).trimStart().startsWith(r.unit) ? " " + r.unit : "");
  }).replace(/\s*=\s*\0/g, "");
  const left = text.replace(SUM, " ").replace(/^\s*[0-9]{1,2}[.)]\s+/gm, "");
  const figures = riNumbersIn(left, decimal).map((v) => ({ value: riShown(v).text, from: [...stands.filter((s) => s.has.some((x) => riSame(x, v))).map((s) => s.name), ...(worked.some((x) => riSame(x, v)) ? ["sum"] : [])] }));
  // one that nobody can read for sure counts only when it stands there written the same way
  const odd = [...new Set(riWrittenIn(left).filter((x) => riUnclear(x, decimal)))].sort(), clear = figures.length; for (const x of odd) figures.push({ value: x, from: sources.filter((s) => riWrittenIn(s.text).includes(x)).map((s) => s.name) });
  if (mine.length && !bad && clear) riNumbersIn(left, decimal).forEach((v, i) => {   // a right sum without its braces is looked for before the answer is held back
    const f = figures[i]!, how = f.from.length ? null : rcFoundSum(v, allowed, mine); if (how) { f.from = ["sum"]; given ||= yours(riNumbersIn(how, ".")); worked.push(v); sums.push([how, f.value]); }
  });
  const quotes = [...left.matchAll(/"([^"]{3,})"|“([^”]{3,})”|«([^»]{3,})»/g)].map((m) => { const q = riMarks(riSpaces((m[1] ?? m[2] ?? m[3])!)).replace(/^[ .,;:]+|[ .,;:]+$/g, ""); return { value: q, from: stands.filter((s) => s.flat.includes(q)).map((s) => s.name) }; });
  const loose = [...figures, ...quotes].some((x) => !x.from.length);
  given ||= yours(riNumbersIn(left, decimal));
  if (bad || loose && (RIAN_CHOICE.check.strict as readonly string[]).includes(subject)) return { show: null, state: "held", yours: given, figures, quotes, sums };
  return { show, state: loose ? "not_checked" : "checked", yours: given, figures, quotes, sums };
}
