/** LynkRian Zap on a business's own records: "How much is rice?", "Is A-1 still in stock?", "What does Contoso owe?" answered on the device, offline
 *  and with no AI, with the figure that stands in the records at that moment. The port of core/rian_records.py; cases:
 *  contract/vectors/rian-records.v1.json (python3 tools/rian_records_vectors.py). */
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
/** Who may ask what a customer owes: the same people as the one-tap task for late invoices. */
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
  const known = [...new Set([...small, ...asks.price, ...asks.stock, ...asks.owes, ...asks.where, ...[t("rn_rx_price", { name }), t("rn_rx_stock", { name }), t("rn_rx_owes", { name })].flatMap(rzWords)])];
  const rest = (x: string): [string[], RqWhat[]] => {
    const ws = rzWords(x), ok = new Set(ws.filter((a) => known.some((b) => rpLike(a, b)))), beside = rpBeside(ws, ok);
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
export interface RqCtx { t: T; money: (minor: number, currency: string) => string; count: (n: number) => string; day: (iso: string) => string; today: string; canRead: readonly string[]; role: string }
/** The answer in the reader's own language, or null. A cost is never told, and what is in dispute or on a payment plan is counted apart. */
export function rqTell(question: string, all: RkRecords, c: RqCtx): { q: string; a: string } | null {
  const t = c.t, may = (x: string): boolean => c.canRead.includes(x), prices = may("stock") ? all.prices ?? [] : [], items = may("stock") ? all.items ?? [] : [], open = may("invoices") && (RQ_MONEY as readonly string[]).includes(c.role) ? (all.invoices ?? []).filter((i) => i.left > 0) : [];
  const names = new Map([...prices, ...items].map((x) => [x.id, x.name])), f = rqFind(question, t, [...[...names].map(([id, n]): RqRecord => ["item", id, n]), ...[...new Set(open.map((i) => i.customer))].filter((x) => x).map((n): RqRecord => ["customer", n, n]), ...open.map((i): RqRecord => ["invoice", i.id, i.id])]);
  if (!f) return null;
  const late = (due: string): string => { const n = Math.round((Date.parse(c.today) - Date.parse(due)) / 864e5); return n > 0 ? t("rn_tk_late", { n: c.count(n) }) : c.day(due); };
  const rows = f.flatMap(([k, id]): { q: string; a: string[] }[] => {
    if (k === "price") { const p = prices.find((x) => x.id === id); return p ? [{ q: t("rn_rx_price", { name: p.name }), a: [c.money(p.price, p.currency)] }] : []; }
    if (k === "stock") { const i = items.find((x) => x.id === id); return i ? [{ q: t("rn_rx_stock", { name: i.name }), a: [c.count(i.on_hand / 1000)] }] : []; }
    const one = open.find((i) => i.id === id); if (one) return [{ q: `${one.id} · ${one.customer}`, a: [`${c.money(one.left, one.currency)} · ${one.held ? t("rn_tk_left_out", { n: c.count(1) }) : late(one.due)}`] }];
    const his = open.filter((i) => i.customer === id), held = his.filter((i) => i.held).length, due = his.filter((i) => !i.held).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), sums = new Map<string, number>(); for (const i of due) sums.set(i.currency, (sums.get(i.currency) ?? 0) + i.left);   // two currencies are never added together
    return [{ q: t("rn_rx_owes", { name: id }), a: [...[...sums].map(([cur, n]) => c.money(n, cur)), ...(due.length > 1 ? due.slice(0, RQ_LINES).map((i) => `• ${i.id}: ${c.money(i.left, i.currency)} · ${late(i.due)}`) : due.map((i) => `${i.id} · ${late(i.due)}`)), ...(held ? [t("rn_tk_left_out", { n: c.count(held) })] : [])] }];
  });
  if (!rows.length) return null; return rows.length === 1 ? { q: rows[0]!.q, a: rows[0]!.a.join("\n") } : { q: t("rn_from_records"), a: rows.map((r) => `${r.q}\n${r.a.join("\n")}`).join("\n\n") };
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
