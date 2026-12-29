/** LynkRian Zap on a business's own records: "How much is rice?", "Is A-1 still in stock?", "What does Contoso owe?" answered on the device, offline
 *  and with no AI, with the figure that stands in the records at that moment. The port of core/rian_records.py; cases:
 *  contract/vectors/rian-records.v1.json (python3 tools/rian_records_vectors.py). */
import { RIAN_DIGEST } from "./riandigest.generated.js";
import { rgNamed } from "./riandigest.js";
import { RIAN } from "./rian.generated.js";
import { RIAN_FIND } from "./rianfind.generated.js";
import { RZ_NUMBER, rzUnspaced, rzWords } from "./rianfind.js";
import { rpBeside, rpLike } from "./rianplans.js";
import { RIAN_ZAP } from "./rianzap.generated.js";
import type { RkRecords } from "./riantaskview.js";
import type { T } from "./shell.js";

export type RqWhat = "price" | "stock" | "owes" | "where";
/** One thing the person may read: what it is, its key and the name people use for it. */
export type RqRecord = readonly [kind: "item" | "customer" | "invoice" | "track", id: string, name: string];
const RQ_LINES = 5, RQ_TAIL = 3, RQ_KINDS: readonly RqWhat[] = ["price", "stock", "owes", "where"];
const RQ_OF: Readonly<Record<RqRecord[0], readonly RqWhat[]>> = { item: ["price", "stock"], customer: ["owes"], invoice: ["owes"], track: ["where"] };
/** Who may ask for the sales and costs of a day: the same people as the week in short. */
const RQ_OWNER = RIAN_ZAP.tasks.ready.find((x) => x.id === "week_summary")!.roles;
/** Who may ask how many of an item were sold (Plan tomorrow's stock), and what a customer owes (Chase late payers): the same people as the one-tap task. */
const RQ_SOLD = RIAN_ZAP.tasks.ready.find((x) => x.id === "tomorrow_stock")!.roles;
const RQ_MONEY = RIAN_ZAP.tasks.ready.find((x) => x.id === "chase_late")!.roles;
const rqPlain = (x: string): string => x.normalize("NFC").toLowerCase().trim().split(/\s+/u).join(" "), rqSize = (x: string): number => Array.from(x).length;
/** Whether a name may end here: at a space, a mark, another script, or in writing without spaces. */
const rqFree = (near: string | undefined, edge: string): boolean => !near || !/[\p{L}\p{M}\p{N}]/u.test(near) || rzUnspaced(near) || rzUnspaced(edge) || (near < "\u0250") !== (edge < "\u0250");
/** The question without this name, or null when the whole name does not stand in it. */
function rqCut(text: string, name: string): string | null {
  const last = Array.from(name).pop()!, first = Array.from(name)[0]!;
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) {
    const j = i + name.length, tail = /^[\uac00-\ud7af]/.test(last) || last < "\u0250" ? /^[\uac00-\ud7af]*/.exec(text.slice(j))![0] : "";
    if (rqFree(Array.from(text.slice(0, i)).pop(), first) && (rqFree(Array.from(text.slice(j))[0], last) || tail) && tail.length <= RQ_TAIL) return `${text.slice(0, i)} ${text.slice(j + tail.length)}`;
  }
  return null;
}
/** What is asked about which record, or null when it is no such question: at most five answers, and never a guess. */
export function rqFind(question: string, t: T, records: readonly RqRecord[]): [RqWhat, string][] | null {
  const text = rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join("")), said = rzWords(text);
  if (!said.length || t("rn_rq_not").split(", ").some((x) => { const p = rzWords(x), one = [...p].sort().join(" "); return p.length > 0 && said.some((_, i) => said.slice(i, i + p.length).sort().join(" ") === one); })) return null;
  const small = new Set(rzWords(t("rn_rq_small"))), tell = (x: string): string[] => rzWords(x).filter((a) => !small.has(a)), asks = { price: tell(t("rn_rq_price")), stock: tell(t("rn_rq_stock")), owes: tell(t("rn_rq_owes")), where: tell(t("rn_rq_where")) }, name = " ";
  const of = (...ks: string[]): string[] => ks.flatMap((k) => tell(t(`rn_rq_${k}`).normalize("NFC"))), state = of("late", "paid", "due").filter((x) => !asks.price.includes(x) && !asks.stock.includes(x)), bills = of("all"); asks.owes.push(...state);   // "Is INV-1007 overdue?", "Is it paid?" and "When is it due?" are answered with what is open and the day it is due; "invoice" asks nothing by itself
  const known = [...new Set([...small, ...asks.price, ...asks.stock, ...asks.owes, ...asks.where, ...[t("rn_rx_price", { name }), t("rn_rx_stock", { name }), t("rn_rx_owes", { name })].flatMap(rzWords)])];
  const rest = (x: string): [string[], RqWhat[]] => {
    const ws = rzWords(x), here = ws.some((a) => !small.has(a) && state.some((b) => rpLike(a, b))) ? [...known, ...bills] : known, ok = new Set(ws.filter((a) => here.some((b) => rpLike(a, b)))), beside = rpBeside(ws, ok);
    return [ws.filter((a) => !ok.has(a) && !beside.has(a) && (rqSize(a) > 1 || RZ_NUMBER.test(a))), RQ_KINDS.filter((k) => ws.some((a) => !small.has(a) && asks[k].some((b) => rpLike(a, b))))];
  };
  const whole = records.flatMap((r) => { const n = rqPlain(r[2]), cut = n && rzWords(n).length ? rqCut(text, n) : null; return cut === null ? [] : [{ size: rqSize(n), r, cut }]; });
  let found: RqRecord[], what: RqWhat[], left: string[];
  if (whole.length) {
    const top = Math.max(...whole.map((x) => x.size)), named = whole.filter((x) => x.size === top); [left, what] = rest(named[0]!.cut);
    if (left.length || new Set(named.map((x) => x.cut)).size > 1) return null;                                           // something else is said, or two names of one length stand in it
    found = named.map((x) => x.r);
  } else {
    [left, what] = rest(text); if (left.every((x) => RZ_NUMBER.test(x))) return null; const all = left;
    found = records.filter((r) => { const n = rzWords(r[2].normalize("NFC")); return r[0] !== "invoice" && all.every((x) => n.some((y) => rpLike(x, y))); });
  }
  const out = found.flatMap((r) => (what.length ? what : RQ_KINDS).filter((k) => RQ_OF[r[0]].includes(k)).map((k): [RqWhat, string] => [k, r[1]]));
  return out.length && out.length <= RQ_LINES ? out : null;
}
const RQ_TIMES = ["yesterday", "today", "this_week", "last_week", "this_month", "last_month"] as const;
type RqWhen = (typeof RQ_TIMES)[number] | readonly ["day" | "month", number];
/** The first and the last day of a time that was asked for; what is not over yet ends today. A week starts on Monday; the days always stand beside the answer. */
function rqSpan(when: RqWhen, today: string): [string, string] {
  const now = Date.parse(`${today}T00:00:00Z`), d = new Date(now), y = d.getUTCFullYear(), m = d.getUTCMonth(), dow = (d.getUTCDay() + 6) % 7, iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10), back = (n: number): string => iso(now - n * 864e5);
  if (typeof when !== "string") {
    const [kind, n] = when; if (kind === "day") { const b = back(((dow - n - 1 + 7) % 7) + 1); return [b, b]; }   // the last one before today
    const year = y - (n > m ? 1 : 0); return [iso(Date.UTC(year, n, 1)), iso(Math.min(now, Date.UTC(year, n + 1, 0)))];   // a month by its name: the one that is running, or the last one
  }
  const spans: Record<(typeof RQ_TIMES)[number], [string, string]> = { yesterday: [back(1), back(1)], today: [today, today], this_week: [back(dow), today], last_week: [back(dow + 7), back(dow + 1)], this_month: [iso(Date.UTC(y, m, 1)), today], last_month: [iso(Date.UTC(y, m - 1, 1)), iso(Date.UTC(y, m, 0))] };
  return spans[when];
}
/** "How much did we sell yesterday?", "sales on Monday", "costs last month", "sales in November", or null. what: null when neither is said; left: the words that say something else. */
function rqAsked(question: string, t: T, today: string): { when: RqWhen; what: "sales" | "costs" | null; from: string; to: string; left: string[] } | null {
  const text = rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join("")), said = rzWords(text), small = new Set(rzWords(`${t("rn_rq_small")} ${t("rn_rq_did")}`)), own = (k: string): string[] => rzWords(t(k)).filter((x) => !small.has(x));
  const phrases: Record<(typeof RQ_TIMES)[number], string> = { yesterday: t("rn_rq_yesterday"), today: t("rn_rq_today"), this_week: t("rn_rq_this_week"), last_week: t("rn_rq_last_week"), this_month: t("rn_rq_this_month"), last_month: t("rn_rq_last_month") };
  const all = RQ_TIMES.flatMap((k) => phrases[k].split(", ").map((p) => ({ k, p, ws: rzWords(p) }))).filter((x) => x.ws.length > 0 && x.ws.every((y) => said.includes(y))), most = Math.max(0, ...all.map((x) => x.ws.length)), times = all.filter((x) => x.ws.length === most);   // the longest one: "kunan" alone is no "kunan punchaw"
  if (new Set(times.map((x) => x.k)).size > 1) return null; let when: RqWhen, day: Set<string>;
  if (times.length) {
    const { k, p, ws } = times[0]!; when = k; day = new Set(ws); if (rgNamed(text.includes(p) ? text.split(p).join(" ") : said.filter((x) => !ws.includes(x)).join(" ")).some((x) => x.length)) return null;   // the word for week is Sunday elsewhere
  } else {
    const [days, months] = rgNamed(text); if (days.length + months.length !== 1) return null; const n = days.length ? days[0]! : months[0]! - 7; when = [days.length ? "day" : "month", n];
    const names: readonly string[] = days.length ? RIAN_DIGEST.day_words[n]! : RIAN.crux.month_words[n]!; day = new Set(said.filter((x) => names.some((d) => rzWords(d).includes(x))));
  }
  const like = (x: string, ys: readonly string[]): boolean => ys.some((y) => rpLike(x, y)), rest = said.filter((x) => !day.has(x));   // a phrase ("tau o le faʻatau") counts only whole
  const what = (["sales", "costs"] as const).filter((k) => t(k === "sales" ? "rn_rq_sold" : "rn_rq_costs").split(", ").some((p) => { const ws = rzWords(p).filter((x) => !small.has(x)); return ws.length > 0 && ws.every((x) => like(x, rest)); }));
  const known = [...small, ...own("rn_rq_sold"), ...own("rn_rq_costs")], ok = new Set(said.filter((x) => day.has(x) || like(x, known))), beside = rpBeside(said, ok);
  if (what.length > 1) return null;
  const [from, to] = rqSpan(when, today); return { when, what: what[0] ?? null, from, to, left: said.filter((x) => !ok.has(x) && !beside.has(x) && (rqSize(x) > 1 || RZ_NUMBER.test(x))) };
}
/** The same, only when nothing else is said. */
export function rqDay(question: string, t: T, today: string): { what: "sales" | "costs"; from: string; to: string } | null { const r = rqAsked(question, t, today); return r?.what && !r.left.length ? { what: r.what, from: r.from, to: r.to } : null; }
/** "How much does everyone owe us together?", "Which invoices are late?" Nothing about one customer, and nothing about what the business itself owes. */
export function rqOwed(question: string, t: T): boolean {
  const said = rzWords(rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join(""))), of = (x: string): string[] => rzWords(x.normalize("NFC"));
  if (t("rn_rq_not").split(", ").some((x) => { const p = rzWords(x), one = [...p].sort().join(" "); return p.length > 0 && said.some((_, i) => said.slice(i, i + p.length).sort().join(" ") === one); })) return false;
  const small = of(`${t("rn_rq_small")} ${t("rn_rq_did")}`), tell = of(`${t("rn_rq_owes")} ${t("rn_rq_late")}`).filter((y) => !small.includes(y)), all = of(t("rn_rq_all")), whom = all.filter((y) => !small.includes(y)), like = (x: string, ys: readonly string[]): boolean => ys.some((y) => rpLike(x, y));
  const ok = new Set(said.filter((x) => like(x, [...small, ...tell, ...all]))), beside = rpBeside(said, ok); return said.some((x) => like(x, tell)) && said.some((x) => like(x, whom)) && said.every((x) => ok.has(x) || beside.has(x) || (rqSize(x) < 2 && !RZ_NUMBER.test(x)));
}
/** The days of a question about what is due: a week and a month whole, a day or a month by its name the next one. */
function rqAhead(r: { when: RqWhen; from: string; to: string }, today: string): { from: string; to: string } {
  const now = Date.parse(`${today}T00:00:00Z`), d = new Date(now), iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10), end = (y: number, m: number): string => iso(Date.UTC(y, m + 1, 0));
  if (r.when === "this_week") return { from: r.from, to: iso(Date.parse(`${r.from}T00:00:00Z`) + 6 * 864e5) }; if (r.when === "this_month") return { from: r.from, to: end(d.getUTCFullYear(), d.getUTCMonth()) }; if (typeof r.when === "string") return { from: r.from, to: r.to };
  const [kind, n] = r.when; if (kind === "day") { const day = iso(now + ((n - (d.getUTCDay() + 6) % 7 + 7) % 7) * 864e5); return { from: day, to: day }; }
  const y = d.getUTCFullYear() + (n < d.getUTCMonth() ? 1 : 0); return { from: iso(Date.UTC(y, n, 1)), to: end(y, n) };
}
/** "Who is on leave today?", "Is anyone off on Friday?", "staff on holiday this week"; today when no time is said. null for anything else, for why somebody is away, and for one
 *  person by name: that goes to the chat. */
export function rqAway(question: string, t: T, today: string): { from: string; to: string } | null {
  const text = rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join("")), said = rzWords(text), of = (...ks: string[]): string[] => ks.flatMap((k) => rzWords(t(`rn_rq_${k}`).normalize("NFC"))), like = (x: string, ys: readonly string[]): boolean => ys.some((y) => rpLike(x, y));
  const small = of("small", "did"), away = of("away").filter((y) => !small.includes(y)), team = of("team"), r = rqAsked(question, t, today), ok = new Set(said.filter((x) => like(x, [...small, ...away, ...team, ...rzWords(t("rn_ow_away").normalize("NFC"))]))), beside = rpBeside(said, ok);
  if (r?.what || !said.some((x) => like(x, away)) || !(said.some((x) => like(x, team)) || t("rn_rq_team").split(", ").some((x) => rzUnspaced(x[0]!) && text.includes(x))) || !(r ? r.left : said).every((x) => ok.has(x) || beside.has(x) || (rqSize(x) < 2 && !RZ_NUMBER.test(x)))) return null;
  return r ? rqAhead(r, today) : { from: today, to: today };
}
/** "What bookings do we have today?", "appointments on Friday", "bookings this week", or null. A time must stand in it, and nothing else may: never for whom. */
export function rqBooked(question: string, t: T, today: string): { from: string; to: string } | null {
  const r = rqAsked(question, t, today); if (!r || r.what) return null; const said = rzWords(rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join(""))), of = (...ks: string[]): string[] => ks.flatMap((k) => rzWords(t(`rn_rq_${k}`).normalize("NFC"))), like = (x: string, ys: readonly string[]): boolean => ys.some((y) => rpLike(x, y));
  const small = of("small", "did"), booked = of("booked").filter((y) => !small.includes(y)), ok = new Set(said.filter((x) => like(x, [...small, ...booked, ...of("all")]))), beside = rpBeside(said, ok), money = of("cash", "owes", "late").filter((y) => !small.includes(y) && !like(y, booked));
  return said.some((x) => like(x, booked)) && !said.some((x) => like(x, money)) && r.left.every((x) => ok.has(x) || beside.has(x)) ? rqAhead(r, today) : null;
}
/** "How much money do we have?", "What is in the bank today?", "bank balance". Only the present: what stood there at another time goes to the chat, and any word that says something else. */
export function rqCash(question: string, t: T, today: string): boolean {
  const said = rzWords(rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join(""))), of = (...ks: string[]): string[] => ks.flatMap((k) => rzWords(t(`rn_rq_${k}`).normalize("NFC"))), like = (x: string, ys: readonly string[]): boolean => ys.some((y) => rpLike(x, y));
  if (t("rn_rq_not").split(", ").some((x) => { const p = rzWords(x), one = [...p].sort().join(" "); return p.length > 0 && said.some((_, i) => said.slice(i, i + p.length).sort().join(" ") === one); })) return false;
  const small = of("small", "did"), cash = of("cash").filter((y) => !small.includes(y)), ok = new Set(said.filter((x) => like(x, [...small, ...cash]))), r = rqAsked(question, t, today); if (r && (r.what || r.when !== "today")) return false;
  const beside = rpBeside(said, ok); return said.some((x) => like(x, cash)) && (r ? r.left : said).every((x) => ok.has(x) || beside.has(x) || (rqSize(x) < 2 && !RZ_NUMBER.test(x)));
}
/** "What is due this week?", "Which invoices are due in January?", "due on Friday", or null. A week and a month count whole here, and a day or a month by its name is the next one,
 *  because what is due mostly lies ahead. */
export function rqDue(question: string, t: T, today: string): { from: string; to: string } | null {
  const r = rqAsked(question, t, today); if (!r || r.what) return null; const said = rzWords(rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join(""))), of = (...ks: string[]): string[] => ks.flatMap((k) => rzWords(t(`rn_rq_${k}`).normalize("NFC")));
  if (t("rn_rq_not").split(", ").some((x) => { const p = rzWords(x), one = [...p].sort().join(" "); return p.length > 0 && said.some((_, i) => said.slice(i, i + p.length).sort().join(" ") === one); })) return null;
  const small = of("small", "did"), like = (x: string, ys: readonly string[]): boolean => ys.some((y) => rpLike(x, y)), due = of("due").filter((y) => !small.includes(y)), ok = new Set(said.filter((x) => like(x, [...due, ...of("late", "owes", "all")]))), beside = rpBeside(said, ok);
  if (!said.some((x) => like(x, due)) || !r.left.every((x) => ok.has(x) || beside.has(x))) return null;
  return rqAhead(r, today);
}
/** What the business itself owes: "What do we owe Kivu Paper?", "Which bills are due this week?". names: the suppliers it has; who: those the question names; late: only what is
 *  late. null unless "we owe" or a word for suppliers or their bills stands in it: in many languages a bill and an invoice are the same word, and then it is what customers owe. */
export function rqBills(question: string, t: T, today: string, names: readonly string[]): { who: string[]; from: string | null; to: string | null; late: boolean } | null {
  const text = rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join("")), all = rzWords(text), run = (p: readonly string[]): boolean => { const one = [...p].sort().join(" "); return p.length > 0 && all.some((_, i) => all.slice(i, i + p.length).sort().join(" ") === one); };
  const mine = t("rn_rq_not").split(", ").map((x) => rzWords(x)).filter(run).flat(), of = (...ks: string[]): string[] => ks.flatMap((k) => rzWords(t(`rn_rq_${k}`).normalize("NFC"))), like = (x: string, ys: readonly string[]): boolean => ys.some((y) => rpLike(x, y));
  const small = of("small", "did"), due = of("due"), bills = of("bills").filter((y) => !like(y, [...small, ...of("all")])), owes = of("owes").filter((y) => !small.includes(y)), late = of("late").filter((y) => !like(y, [...small, ...due, ...owes, ...mine]));   // "past due" also holds the word due
  const cuts = [...new Set(names.map(rqPlain))].filter((n) => n && rzWords(n).length).map((n) => ({ n, cut: rqCut(text, n) })).filter((x): x is { n: string; cut: string } => x.cut !== null).sort((a, b) => rqSize(b.n) - rqSize(a.n) || (a.n < b.n ? -1 : 1)), one = cuts[0];
  const rest = one ? one.cut : text, said = rzWords(rest); if (!mine.length && (said.some((x) => like(x, owes)) || !said.some((x) => like(x, bills)))) return null;
  const ok = new Set(said.filter((x) => like(x, [...small, ...due, ...bills, ...owes, ...mine, ...of("late", "all")]))), r = rqAsked(rest, t, today), dated = said.some((x) => like(x, due));
  if (r && (r.what || !dated && typeof r.when === "string" && ["yesterday", "last_week", "last_month"].includes(r.when)) || !mine.length && !dated && !said.some((x) => like(x, late))) return null;   // what was owed at another time is not known here, and a supplier's name alone asks nothing
  const beside = rpBeside(said, ok), left = (r ? r.left : said).filter((x) => !ok.has(x) && !beside.has(x) && (rqSize(x) > 1 || RZ_NUMBER.test(x))); let who = one ? names.filter((n) => rqPlain(n) === one.n) : [];
  if (left.length) { who = one ? [] : names.filter((n) => { const ws = rzWords(n.normalize("NFC")); return left.every((x) => ws.some((y) => rpLike(x, y))); }); if (!who.length || who.length > RQ_LINES) return null; }
  const span = r ? rqAhead(r, today) : { from: null, to: null }; return { who, ...span, late: said.some((x) => like(x, late)) };
}
/** "What profit did we make last week?", "How much did we earn yesterday?", or null. The sales, the costs and what is left then stand side by side, because people mean one or the other. */
export function rqGain(question: string, t: T, today: string): { from: string; to: string } | null {
  const r = rqAsked(question, t, today); if (!r) return null; const said = rzWords(rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join(""))), own = rzWords(`${t("rn_rq_gain")} ${t("rn_rq_made")}`.normalize("NFC"));
  const ok = new Set(said.filter((x) => own.some((y) => rpLike(x, y)))), beside = rpBeside(said, ok); return ok.size && r.left.every((x) => ok.has(x) || beside.has(x)) ? { from: r.from, to: r.to } : null;
}
/** "Did we sell more than last month?", "costs this week compared to last week", or null. Whatever the two times were, the present one, the one before and the one before that stand there
 *  with their days, so the person compares what was meant; LynkOmni says no yes or no. */
export function rqThan(question: string, t: T, today: string): { what: "sales" | "costs"; spans: [string, string][] } | null {
  const said = rzWords(rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join(""))), than = t("rn_rq_than").split(", ").map((p) => rzWords(p.normalize("NFC"))).filter((p) => p.length > 0 && said.some((_, i) => p.every((x, k) => said[i + k] === x))); if (!than.length) return null;
  const phrases: Record<(typeof RQ_TIMES)[number], [string, "day" | "week" | "month"]> = { yesterday: [t("rn_rq_yesterday"), "day"], today: [t("rn_rq_today"), "day"], this_week: [t("rn_rq_this_week"), "week"], last_week: [t("rn_rq_last_week"), "week"], this_month: [t("rn_rq_this_month"), "month"], last_month: [t("rn_rq_last_month"), "month"] };
  const used = new Set<string>(), units = new Set<string>();
  for (const { unit, ws } of RQ_TIMES.flatMap((k) => phrases[k][0].split(", ").map((p) => ({ unit: phrases[k][1], ws: rzWords(p) }))).sort((a, b) => b.ws.length - a.ws.length)) if (ws.length && ws.every((x) => said.includes(x)) && !ws.every((x) => used.has(x))) { ws.forEach((x) => used.add(x)); units.add(unit); }   // a shorter phrase inside a longer one says nothing more
  if (units.size !== 1) return null; const unit = [...units][0]!, small = rzWords(`${t("rn_rq_small")} ${t("rn_rq_did")}`), tell = (x: string): string[] => rzWords(x).filter((y) => !small.includes(y)), own = { sales: tell(t("rn_rq_sold")), costs: tell(t("rn_rq_costs")) }, more = new Set(than.flat());
  const rest = said.filter((x) => !used.has(x) && !more.has(x)), what = (["sales", "costs"] as const).filter((k) => rest.some((x) => own[k].some((y) => rpLike(x, y)))), known = [...small, ...own.sales, ...own.costs], ok = new Set([...used, ...more, ...rest.filter((x) => known.some((y) => rpLike(x, y)))]), beside = rpBeside(said, ok);
  if (what.length !== 1 || rest.some((x) => !ok.has(x) && !beside.has(x) && (rqSize(x) > 1 || RZ_NUMBER.test(x)))) return null;
  const now = new Date(`${today}T00:00:00Z`), y = now.getUTCFullYear(), m = now.getUTCMonth(), d = now.getUTCDate(), w = d - ((now.getUTCDay() + 6) % 7), at = (a: number, b: number): string => new Date(Date.UTC(y, a, b)).toISOString().slice(0, 10);
  return { what: what[0]!, spans: [0, 1, 2].map((n): [string, string] => (unit === "day" ? [at(m, d - n), at(m, d - n)] : unit === "week" ? [at(m, w - 7 * n), n ? at(m, w - 7 * n + 6) : today] : [at(m - n, 1), n ? at(m - n + 1, 0) : today])) };
}
/** "What did we sell most last week?", "best selling products this month", or null. A word such as most must stand there, and nothing but words for goods beside it. */
export function rqTop(question: string, t: T, today: string): { from: string; to: string } | null {
  const r = rqAsked(question, t, today); if (!r || r.what === "costs" || !r.left.length) return null;
  const said = rzWords(rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join(""))), top = rzWords(t("rn_rq_top").normalize("NFC")), goods = rzWords(t("rn_rq_goods").normalize("NFC")), most = said.filter((x) => top.some((y) => rpLike(x, y)));
  const named = r.left.filter((x) => goods.some((y) => rpLike(x, y))), ok = new Set([...most, ...named]), beside = rpBeside(said, ok); return most.length > 0 && (r.what !== null || named.length > 0) && r.left.every((x) => ok.has(x) || beside.has(x)) ? { from: r.from, to: r.to } : null;
}
/** "How much rice did we sell last week?", or null. A name counts whole first; otherwise every word that is left over must stand in it. At most five items. */
export function rqSold(question: string, t: T, today: string, items: readonly (readonly [id: string, name: string])[]): { items: string[]; from: string; to: string } | null {
  const text = rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join("")), whole = items.flatMap(([id, n]) => { const name = rqPlain(n), cut = name && rzWords(name).length ? rqCut(text, name) : null; return cut === null ? [] : [{ size: rqSize(name), id, cut }]; });
  const top = Math.max(0, ...whole.map((x) => x.size)), named = whole.filter((x) => x.size === top); if (new Set(named.map((x) => x.cut)).size > 1) return null;
  const r = rqAsked(named[0]?.cut ?? question, t, today); if (!r || r.what !== "sales" || r.left.length > 0 === named.length > 0 || (!named.length && r.left.every((x) => RZ_NUMBER.test(x)))) return null;
  const found = named.length ? named.map((x) => x.id) : items.filter(([, n]) => { const ws = rzWords(n.normalize("NFC")); return r.left.every((x) => ws.some((y) => rpLike(x, y))); }).map(([id]) => id);
  return found.length > 0 && found.length <= RQ_LINES ? { items: found, from: r.from, to: r.to } : null;
}
export interface RqCtx { t: T; money: (minor: number, currency: string) => string; count: (n: number) => string; day: (iso: string) => string; today: string; canRead: readonly string[]; role: string }
/** The answer in the reader's own language, or null. A cost is never told, and what is in dispute or on a payment plan is counted apart. */
export function rqTell(question: string, all: RkRecords, c: RqCtx): { q: string; a: string } | null {
  const t = c.t, may = (x: string): boolean => c.canRead.includes(x), span = (a: { from: string; to: string }): string => (a.from === a.to ? c.day(a.from) : `${c.day(a.from)} – ${c.day(a.to)}`), owner = (RQ_OWNER as readonly string[]).includes(c.role);
  const added = (rows: readonly { day: string; amount: number; currency: string }[], a: { from: string; to: string }): Map<string, number> => { const m = new Map<string, number>(); for (const r of rows) m.set(r.currency, (m.get(r.currency) ?? 0) + (r.day >= a.from && r.day <= a.to ? r.amount : 0)); return m; };
  const than = owner ? rqThan(question, t, c.today) : null, gain = owner && !than ? rqGain(question, t, c.today) : null, asked = than || gain ? null : rqDay(question, t, c.today);
  if (than) {   // two or three times side by side; a time before the records begin is not there, and never a zero
    const rows = all[than.what] ?? [], spans = than.spans.filter(([, to]) => rows.some((r) => r.day <= to)); if (!may(than.what) || spans.length < 2) return null;
    return { q: t(than.what === "sales" ? "rn_tk_sales" : "rn_tk_costs"), a: spans.map(([from, to]) => `${span({ from, to })}: ${[...added(rows, { from, to })].map(([cur, n]) => c.money(n, cur)).join(" · ")}`).join("\n") };
  }
  if (gain) {   // never a profit when a side of it is missing
    const sales = all.sales ?? [], costs = all.costs ?? []; if (!may("sales") || !may("costs") || ![sales, costs].every((x) => x.some((r) => r.day <= gain.to))) return null;
    const a = added(sales, gain), b = added(costs, gain), curs = [...new Set([...a.keys(), ...b.keys()])], line = (k: string, n: (cur: string) => number): string => `${k}: ${curs.map((cur) => c.money(n(cur), cur)).join(" · ")}`;
    return { q: span(gain), a: [line(t("rn_tk_sales"), (x) => a.get(x) ?? 0), line(t("rn_tk_costs"), (x) => b.get(x) ?? 0), line(t("rn_tk_left"), (x) => (a.get(x) ?? 0) - (b.get(x) ?? 0))].join("\n") };
  }
  if (asked) {
    const rows = all[asked.what] ?? []; if (!rows.length || !may(asked.what) || !(RQ_OWNER as readonly string[]).includes(c.role) || rows.every((r) => r.day > asked.to)) return null;   // nothing that far back: that is not a zero
    const sums = new Map<string, number>(); for (const r of rows) sums.set(r.currency, (sums.get(r.currency) ?? 0) + (r.day >= asked.from && r.day <= asked.to ? r.amount : 0));
    return { q: `${t(asked.what === "sales" ? "rn_tk_sales" : "rn_tk_costs")} · ${span(asked)}`, a: [...sums].map(([cur, n]) => c.money(n, cur)).join("\n") };
  }
  const sold = may("stock") && may("sales") && (RQ_SOLD as readonly string[]).includes(c.role) ? all.sold ?? [] : [], of = sold.length ? rqSold(question, t, c.today, (all.items ?? []).map((i) => [i.id, i.name] as const)) : null;
  const top = sold.length && !of ? rqTop(question, t, c.today) : null, names_ = new Map((all.items ?? []).map((i) => [i.id, i.name]));
  if (top) {   // the five sold most, by quantity; the same quantity by name
    const sums = new Map<string, number>(); for (const r of sold) if (r.day >= top.from && r.day <= top.to && names_.has(r.item)) sums.set(r.item, (sums.get(r.item) ?? 0) + r.quantity);
    const rows = [...sums].filter(([, n]) => n > 0).map(([id, n]) => ({ name: names_.get(id)!, n })).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1)).slice(0, RQ_LINES);
    return rows.length ? { q: `${t("rn_tk_sales")} · ${span(top)}`, a: rows.map((x, i) => `${c.count(i + 1)}. ${x.name}: ${c.count(x.n / 1000)}`).join("\n") } : null;
  }
  if (of) {
    if (sold.every((r) => r.day > of.to)) return null; const many = (id: string): string => c.count(sold.reduce((n, r) => n + (r.item === id && r.day >= of.from && r.day <= of.to ? r.quantity : 0), 0) / 1000), name = (id: string): string => all.items!.find((i) => i.id === id)!.name;
    return of.items.length === 1 ? { q: `${name(of.items[0]!)} · ${t("rn_tk_sales")} · ${span(of)}`, a: many(of.items[0]!) } : { q: `${t("rn_tk_sales")} · ${span(of)}`, a: of.items.map((id) => `${name(id)}: ${many(id)}`).join("\n") };
  }
  const prices = may("stock") ? all.prices ?? [] : [], items = may("stock") ? all.items ?? [] : [], open = may("invoices") && (RQ_MONEY as readonly string[]).includes(c.role) ? (all.invoices ?? []).filter((i) => i.left > 0) : [], paid = may("invoices") && (RQ_MONEY as readonly string[]).includes(c.role) ? (all.invoices ?? []).filter((i) => i.left === 0 && i.paid !== undefined).sort((a, b) => (a.paid! > b.paid! ? -1 : a.paid! < b.paid! ? 1 : 0)) : [];
  const bills = may("invoices") && (RQ_MONEY as readonly string[]).includes(c.role) ? all.bills : undefined, owe = bills ? rqBills(question, t, c.today, [...new Set(bills.map((b) => b.supplier))]) : null;
  if (owe) {   // what the business owes its suppliers, the earliest first; a bill nobody has approved yet, or one that is held, is only counted
    const his = bills!.filter((b) => (!owe.who.length || owe.who.includes(b.supplier)) && (owe.from === null || b.due >= owe.from && b.due <= owe.to!) && (!owe.late || b.due < c.today)), due = his.filter((b) => !b.held && b.left > 0).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), held = his.filter((b) => b.held).length;
    const m = new Map<string, number>(); for (const b of due) m.set(b.currency, (m.get(b.currency) ?? 0) + b.left); const n = (d: string): string => { const days = Math.round((Date.parse(c.today) - Date.parse(d)) / 864e5); return days > 0 ? t("rn_tk_late", { n: c.count(days) }) : c.day(d); };
    return { q: [t("rn_ow_bills"), ...(owe.who.length ? [owe.who.join(", ")] : []), ...(owe.from === null ? [] : [span({ from: owe.from, to: owe.to! })])].join(" · "), a: [`${[...m].map(([cur, x]) => c.money(x, cur)).join(" · ") || c.count(0)} (${c.count(due.length)})`, ...due.slice(0, RQ_LINES).map((b) => `• ${b.id} · ${b.supplier}: ${c.money(b.left, b.currency)} · ${n(b.due)}`), ...(held ? [t("rn_ow_held", { n: c.count(held) })] : [])].join("\n") };
  }
  const off = all.away ? rqAway(question, t, c.today) : null;
  if (off) {   // only whom this person may see, and never why
    const rows = all.away!(off.from, off.to); return { q: `${t("rn_ow_away")} · ${span(off)}`, a: rows.length ? rows.slice(0, 20).map((x) => `• ${x.name}${x.from && x.to ? `: ${span({ from: x.from, to: x.to })}` : ""}`).join("\n") + (rows.length > 20 ? `\n… ${c.count(rows.length)}` : "") : t("rn_ow_nobody") };
  }
  const booked = all.booked && may("bookings") ? rqBooked(question, t, c.today) : null;
  if (booked) {   // what is booked and which place, never for whom
    const rows = all.booked!(booked.from, booked.to), at = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, one = booked.from === booked.to, max = 10;
    return { q: `${t("rn_from_records")} · ${span(booked)}`, a: [`${t("rn_w_booking")}: ${c.count(rows.length)}`, ...rows.slice(0, max).map((x) => `• ${one ? "" : `${c.day(x.day)} · `}${at(x.start)} – ${at(x.end)} · ${x.with}`), ...(rows.length > max ? ["…"] : [])].join("\n") };
  }
  if (all.cash?.length && may("invoices") && (RQ_MONEY as readonly string[]).includes(c.role) && rqCash(question, t, c.today)) {   // by the business's own books; two currencies are never added together
    const m = new Map<string, number>(); for (const x of all.cash) m.set(x.currency, (m.get(x.currency) ?? 0) + x.amount);
    return { q: `${t("rn_from_records")} · ${c.day(c.today)}`, a: [[...m].map(([cur, n]) => c.money(n, cur)).join(" · "), ...(all.cash.length > 1 ? all.cash.map((x) => `• ${x.name}: ${c.money(x.amount, x.currency)}`) : [])].join("\n") };
  }
  const soon = open.length + paid.length ? rqDue(question, t, c.today) : null;
  if (soon) {   // what customers have to pay in that time, the earliest first
    const due = open.filter((i) => !i.held && i.due >= soon.from && i.due <= soon.to).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), m = new Map<string, number>(); for (const i of due) m.set(i.currency, (m.get(i.currency) ?? 0) + i.left);
    return { q: `${t("rn_ow_total")} · ${span(soon)}`, a: [`${[...m].map(([cur, n]) => c.money(n, cur)).join(" · ") || c.count(0)} (${c.count(due.length)})`, ...due.slice(0, RQ_LINES).map((i) => `• ${i.id} · ${i.customer}: ${c.money(i.left, i.currency)} · ${c.day(i.due)}`)].join("\n") };
  }
  if (open.length + paid.length && rqOwed(question, t)) {   // everything that is still open, and what of it is late; the longest late first
    const due = open.filter((i) => !i.held), late = due.filter((i) => i.due < c.today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), held = open.length - due.length, sum = (xs: readonly { currency: string; left: number }[]): string => { const m = new Map<string, number>(); for (const i of xs) m.set(i.currency, (m.get(i.currency) ?? 0) + i.left); return [...m].map(([cur, n]) => c.money(n, cur)).join(" · "); };
    const days = (d: string): string => t("rn_tk_late", { n: c.count(Math.round((Date.parse(c.today) - Date.parse(d)) / 864e5)) });
    return { q: t("rn_from_records"), a: [`${t("rn_ow_total")}: ${sum(due) || c.count(0)} (${c.count(due.length)})`, `${t("rn_ow_late")}: ${sum(late) || c.count(0)} (${c.count(late.length)})`, ...late.slice(0, RQ_LINES).map((i) => `• ${i.id} · ${i.customer}: ${c.money(i.left, i.currency)} · ${days(i.due)}`), ...(held ? [t("rn_tk_left_out", { n: c.count(held) })] : [])].join("\n") };
  }
  const names = new Map([...prices, ...items].map((x) => [x.id, x.name])), f = rqFind(question, t, [...[...names].map(([id, n]): RqRecord => ["item", id, n]), ...[...new Set([...open, ...paid].map((i) => i.customer))].filter((x) => x).map((n): RqRecord => ["customer", n, n]), ...[...open, ...paid].map((i): RqRecord => ["invoice", i.id, i.id])]);
  if (!f) return null;
  const settled = (day: string): string => t("rn_ow_paid") + (day ? ` · ${c.day(day)}` : "");
  const late = (due: string): string => { const n = Math.round((Date.parse(c.today) - Date.parse(due)) / 864e5); return n > 0 ? t("rn_tk_late", { n: c.count(n) }) : c.day(due); };
  const rows = f.flatMap(([k, id]): { q: string; a: string[] }[] => {
    if (k === "price") { const p = prices.find((x) => x.id === id); return p ? [{ q: t("rn_rx_price", { name: p.name }), a: [c.money(p.price, p.currency)] }] : []; }
    if (k === "stock") { const i = items.find((x) => x.id === id); return i ? [{ q: t("rn_rx_stock", { name: i.name }), a: [c.count(i.on_hand / 1000)] }] : []; }
    const one = open.find((i) => i.id === id); if (one) return [{ q: `${one.id} · ${one.customer}`, a: [`${c.money(one.left, one.currency)} · ${one.held ? t("rn_tk_left_out", { n: c.count(1) }) : late(one.due)}`] }];
    const done = paid.find((i) => i.id === id); if (done) return [{ q: `${done.id} · ${done.customer}`, a: [settled(done.paid!)] }];
    const gone = open.some((i) => i.customer === id) ? [] : paid.filter((i) => i.customer === id); if (gone.length) return [{ q: t("rn_rx_owes", { name: id }), a: [[...new Set(gone.map((i) => i.currency))].map((cur) => c.money(0, cur)).join(" · "), ...gone.slice(0, 3).map((i) => `${i.id} · ${settled(i.paid!)}`)] }];   // nothing is open any more: the last three that were paid
    const his = open.filter((i) => i.customer === id), held = his.filter((i) => i.held).length, due = his.filter((i) => !i.held).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), sums = new Map<string, number>(); for (const i of due) sums.set(i.currency, (sums.get(i.currency) ?? 0) + i.left);   // two currencies are never added together
    return [{ q: t("rn_rx_owes", { name: id }), a: [...[...sums].map(([cur, n]) => c.money(n, cur)), ...(due.length > 1 ? due.slice(0, RQ_LINES).map((i) => `• ${i.id}: ${c.money(i.left, i.currency)} · ${late(i.due)}`) : due.map((i) => `${i.id} · ${late(i.due)}`)), ...(held ? [t("rn_tk_left_out", { n: c.count(held) })] : [])] }];
  });
  if (!rows.length) return null; return rows.length === 1 ? { q: rows[0]!.q, a: rows[0]!.a.join("\n") } : { q: t("rn_from_records"), a: rows.map((r) => `${r.q}\n${r.a.join("\n")}`).join("\n\n") };
}
const RQ_MOST = 12, RQ_BACK = 14;
/** The lines of the business's own records that belong to a question, for the AI model to answer from (a letter to late payers, "Which product should I order first?"). The same people see
 *  the same things as in rqTell: never a cost price, never for whom a booking is, never why somebody is away. A list that is cut says how long it is, and its totals are worked out here.
 *  before: the question before this one; who or what it named stands first when this one names nobody ("Write them a kind message about the invoice"). */
export function rqPassages(question: string, all: RkRecords, c: RqCtx, before = ""): { name: string; text: string }[] {
  const now = rqLines(question, all, c, false); if (!now.length) return before ? rqLines(before, all, c, false) : [];   // "Write to the first one" goes on with the list before it
  const old = before ? rqLines(before, all, c, true) : []; if (!old.length || rqLines(question, all, c, true).length) return now;
  const keys = new Set(old.map((x) => `${x.name}\n${x.text}`)); return [...old, ...now.filter((x) => !keys.has(`${x.name}\n${x.text}`))];
}
/** only: just the lines about somebody or something the question names. */
function rqLines(question: string, all: RkRecords, c: RqCtx, only: boolean): { name: string; text: string }[] {
  const t = c.t, may = (x: string): boolean => c.canRead.includes(x), role = (xs: readonly string[]): boolean => xs.includes(c.role), text = rqPlain(Array.from(question).slice(0, RIAN_FIND.question_chars).join("")), said = rzWords(text), out: { name: string; text: string }[] = [];
  const small = new Set(rzWords(`${t("rn_rq_small")} ${t("rn_rq_did")}`.normalize("NFC"))), about = (...ks: string[]): boolean => !only && ks.some((k) => t(k).split(", ").some((p) => { const ws = rzWords(p.normalize("NFC").toLowerCase()), own = ws.filter((x) => !small.has(x)); return own.length > 0 && (ws.some((x) => rzUnspaced(x[0]!)) ? text.includes(p.toLowerCase()) : own.every((x) => said.some((y) => rpLike(y, x)))); }));
  const named = (...xs: string[]): boolean => xs.some((x) => x.trim() !== "" && rqCut(text, rqPlain(x)) !== null), day = (n: number): string => new Date(Date.parse(`${c.today}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10), since = (d: string): number => Math.round((Date.parse(c.today) - Date.parse(d)) / 864e5);
  const sum = (xs: readonly { currency: string; left: number }[]): string => { const m = new Map<string, number>(); for (const x of xs) m.set(x.currency, (m.get(x.currency) ?? 0) + x.left); return [...m].map(([cur, n]) => c.money(n, cur)).join(" + ") || c.count(0); };
  const put = (name: string, head: readonly string[], rows: readonly string[], full = rows.length): void => { if (rows.length || head.length) out.push({ name, text: [...head, ...rows.slice(0, RQ_MOST), ...(full > RQ_MOST ? [`\u2026 ${c.count(RQ_MOST)} / ${c.count(full)}`] : [])].join("\n") }); };
  const due = (d: string): string => `${t("rn_f_due")}: ${c.day(d)}${since(d) > 0 ? ` \u00b7 ${t("rn_tk_late", { n: c.count(since(d)) })}` : ""}`;
  if (may("invoices") && role(RQ_MONEY)) {
    const inv = all.invoices ?? [], his = inv.filter((i) => named(i.id, i.customer)), ask = about("rn_rq_owes", "rn_rq_late", "rn_rq_due", "rn_rq_paid", "rn_w_invoice", "rn_w_customer"), bills = all.bills ?? [], theirs = bills.filter((b) => named(b.id, b.supplier)), owe = about("rn_rq_bills", "rn_w_supplier") || !only && t("rn_rq_not").split(", ").some((x) => { const p = rzWords(x), one = [...p].sort().join(" "); return p.length > 0 && said.some((_, i) => said.slice(i, i + p.length).sort().join(" ") === one); });
    if (his.length || ask && inv.length && !theirs.length && !(owe && !about("rn_w_customer", "rn_w_invoice"))) {
      const of = his.length ? his : inv, open = of.filter((i) => i.left > 0 && !i.held).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), late = open.filter((i) => i.due < c.today), held = of.filter((i) => i.left > 0 && i.held), paid = of.filter((i) => i.left === 0).sort((a, b) => ((a.paid ?? "") > (b.paid ?? "") ? -1 : 1)), line = (i: (typeof inv)[number], more: string): string => `${t("rn_w_invoice")} ${i.id} \u00b7 ${i.customer} \u00b7 ${more}`;
      const whom = his.length ? ` \u00b7 ${[...new Set(his.map((i) => i.customer))].join(", ")}` : "";
      put(`${t("rn_ow_total")}${whom}`, his.length && !open.length ? [] : [`${t("rn_ow_total")}${whom}: ${sum(open)} (${c.count(open.length)})`, `${t("rn_ow_late")}${whom}: ${sum(late)} (${c.count(late.length)})`],
        [...open.map((i) => line(i, `${c.money(i.left, i.currency)} \u00b7 ${due(i.due)}`)), ...(his.length ? held : []).map((i) => line(i, `${c.money(i.left, i.currency)} \u00b7 ${t("rn_tk_left_out", { n: c.count(1) })}`)), ...(his.length || about("rn_rq_paid") ? paid : []).map((i) => line(i, `${t("rn_ow_paid")}${i.paid ? ` \u00b7 ${c.day(i.paid)}` : ""}`))]);
    }
    if (theirs.length || owe && bills.length) {
      const of = (theirs.length ? theirs : bills).filter((b) => b.left > 0), sure = of.filter((b) => !b.held).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), held = of.length - sure.length;
      const whom = theirs.length ? ` \u00b7 ${[...new Set(theirs.map((b) => b.supplier))].join(", ")}` : "";
      put(`${t("rn_ow_bills")}${whom}`, [`${t("rn_ow_bills")}${whom}: ${sum(sure)} (${c.count(sure.length)})`, ...(held ? [t("rn_ow_held", { n: c.count(held) })] : [])], sure.map((b) => `${b.id} \u00b7 ${b.supplier} \u00b7 ${c.money(b.left, b.currency)} \u00b7 ${due(b.due)}`));
    }
    if (all.cash?.length && about("rn_rq_cash")) put(c.day(c.today), [], all.cash.map((x) => `${x.name}: ${c.money(x.amount, x.currency)}`));
  }
  const items = may("stock") ? all.items ?? [] : [], prices = may("stock") ? all.prices ?? [] : [], sold = may("stock") && may("sales") && role(RQ_SOLD) ? all.sold ?? [] : [], mine = (x: { name: string }): boolean => named(x.name), anyItem = items.some(mine) || prices.some(mine);
  if (items.length && (items.some(mine) || about("rn_rq_stock", "rn_w_stock_on_hand"))) { const of = items.some(mine) ? items.filter(mine) : [...items].sort((a, b) => a.on_hand - b.on_hand); put(t("rn_w_stock_on_hand"), [], of.map((i) => `${i.name}: ${c.count(i.on_hand / 1000)}`)); }
  if (prices.length && (prices.some(mine) || about("rn_rq_price") && !anyItem && !(about("rn_rq_costs") && about("rn_rq_sold", "rn_rq_gain")))) put(t("rn_f_price"), [], (prices.some(mine) ? prices.filter(mine) : prices).map((x) => `${x.name}: ${c.money(x.price, x.currency)}`));
  const names = new Map(items.map((i) => [i.id, i.name])), four = sold.filter((x) => names.has(x.item) && x.day >= day(28) && x.day < c.today);
  if (four.length && (anyItem || about("rn_rq_top") || about("rn_rq_goods") && about("rn_rq_sold") || about("rn_rq_stock"))) {
    const m = new Map<string, number>(); for (const x of four) m.set(x.item, (m.get(x.item) ?? 0) + x.quantity); const rows = [...m].map(([id, n]) => ({ name: names.get(id)!, n })).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1));
    const span = `${t("rn_tk_sales")} \u00b7 ${c.day(day(28))} \u2013 ${c.day(day(1))}`; put(span, [`${span}:`], (anyItem ? rows.filter(mine) : rows).map((x) => `${x.name}: ${c.count(x.n / 1000)}`));
  }
  if (role(RQ_OWNER)) for (const k of ["sales", "costs"] as const) {
    const rows = (all[k] ?? []).filter((r) => r.day >= day(RQ_BACK) && r.day <= c.today); if (!may(k) || !rows.length || !about(...(k === "sales" ? ["rn_rq_sold", "rn_rq_made", "rn_rq_than"] : ["rn_rq_costs"]), "rn_rq_gain")) continue;
    const m = new Map<string, number>(); for (const r of rows) m.set(`${r.day} ${r.currency}`, (m.get(`${r.day} ${r.currency}`) ?? 0) + r.amount);
    out.push({ name: t(k === "sales" ? "rn_tk_sales" : "rn_tk_costs"), text: [...m].sort((a, b) => (a[0] > b[0] ? -1 : 1)).map(([x, n]) => `${t(k === "sales" ? "rn_tk_sales" : "rn_tk_costs")} \u00b7 ${c.day(x.slice(0, 10))}: ${c.money(n, x.slice(11))}`).join("\n") });
  }
  if (all.booked && may("bookings") && about("rn_rq_booked", "rn_w_booking", "rn_w_appointment")) {
    const at = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; put(t("rn_w_booking"), [], all.booked(c.today, day(-6)).filter((x) => x.state !== "cancelled").map((x) => `${c.day(x.day)} \u00b7 ${at(x.start)} \u2013 ${at(x.end)} \u00b7 ${x.with}`));
  }
  if (all.away && about("rn_rq_away")) put(t("rn_ow_away"), [], all.away(c.today, day(-6)).map((x) => `${x.name}${x.from && x.to ? `: ${c.day(x.from)} \u2013 ${c.day(x.to)}` : ""}`));
  return out;
}
/** One thing a person waits for: its title on the Track page, what the page says about it now, and whether it has ended. more: other words people use for it. */
export interface RqTrack { title: string; says: string; ended: boolean; more?: boolean }
/** "Where is my order?" on a person's own page, from what the Track page knows, or null. What has ended is told only when nothing else fits. */
export function rqWaits(question: string, all: readonly RqTrack[], t: T): { q: string; a: string } | null {
  for (const rows of [all.filter((x) => !x.ended), all]) {
    const f = rqFind(question, t, rows.map((x, i): RqRecord => ["track", String(i), x.more ? `${x.title} ${t("rn_rq_parcel")}` : x.title])); if (!f) continue;
    const got = f.map(([, i]) => rows[Number(i)]!); return got.length === 1 ? { q: got[0]!.title, a: got[0]!.says } : { q: t("rn_from_records"), a: got.map((x) => `${x.title}\n${x.says}`).join("\n\n") };
  }
  return null;
}
