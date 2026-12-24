/** What each permission takes and gives, and the answers of a practice place: the port of core/api_fields.py (shared cases:
 *  contract/vectors/developers.v1.json fields; python3 tools/developers_vectors.py). One check for real and practice, whole numbers only. */
import { DEVELOPERS } from "./developers.generated.js";
import { shaHex, sha256 } from "./sha256.js";
import type { DevFields, DevPlace, DevRecord } from "./devplaces.js";

type Dict = Record<string, Record<string, string>>;
const RFX = DEVELOPERS.fields as unknown as { gives: Dict; takes: Dict; changes: Dict; answers: Dict; inside: Dict; choices: Record<string, readonly string[]>; moves: Record<string, readonly string[]>; samples: Record<string, DevFields>; open_leave: readonly string[]; added_taxes: readonly string[]; currency: string; allowed: Record<string, string | null>; blocked: readonly string[] };
const RFX_DAY = 86400, rfxObj = (v: unknown): v is DevFields => !!v && typeof v === "object" && !Array.isArray(v), rfxWhole = (v: unknown): v is number => Number.isSafeInteger(v), rfxOwn = <T>(d: Record<string, T>, k: string): T | undefined => (Object.hasOwn(d, k) ? d[k] : undefined);
const rfxDay = (v: unknown): boolean => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(Date.parse(v)).toISOString().slice(0, 10) === v;
const RFX_IS: Record<string, (v: unknown) => boolean> = { text: (v) => typeof v === "string", day: rfxDay, whole: rfxWhole, money: rfxWhole, list: Array.isArray, object: rfxObj }, RFX_A: Record<string, string> = { text: "text", day: "a day such as 2027-01-31", whole: "a whole number", money: "a whole number", list: "a list", object: "an object" };
/** A ready request body for a permission: what the documentation, the try page and the tools send, and what every practice shop accepts. */
export const devSample = (scope: string, changing = false): DevFields | null => rfxOwn(RFX.samples, changing ? `${scope} change` : scope) ?? null;
export const devTakes = (scope: string, changing = false): Record<string, string> | null => rfxOwn(changing ? RFX.changes : RFX.takes, scope) ?? null;
export const devLines = (name: string): Record<string, string> | null => rfxOwn(RFX.inside, name) ?? null;
export const devChoices = (name: string): readonly string[] | null => rfxOwn(RFX.choices, name) ?? null;

function rfxOf(want: Record<string, string>, body: DevFields, name: string): string[] {
  const out: string[] = [];
  for (const [k, kind] of Object.entries(want)) {
    const v = rfxOwn(body, k), t = kind.replace("?", ""), pick = devChoices(`${name} ${k}`);
    if (v === undefined || v === null || v === "") { if (!kind.endsWith("?")) out.push(`${k} is needed`); } else if (!RFX_IS[t]!(v)) out.push(`${k} is not ${RFX_A[t]}`); else if (pick && !pick.includes(v as string)) out.push(`${k} is one of ${pick.join(", ")}`);
  }
  return [...out, ...Object.keys(body).filter((k) => !Object.hasOwn(want, k)).sort().map((k) => `${k} is not known here`)];
}
/** Every wrong field of a request, each in a few words; empty when it fits, null when this permission has no list yet. */
export function devWrong(scope: string, body: unknown, changing = false): string[] | null {
  const want = devTakes(scope, changing); if (!want) return null; if (!rfxObj(body) || !Object.keys(body).length) return ["send an object with fields"];
  const out = rfxOf(want, body, scope);
  for (const k of Object.keys(want)) { const inside = devLines(`${scope} ${k}`), v = body[k]; if (!inside || !Array.isArray(v)) continue; if (!v.length && !want[k]!.endsWith("?")) out.push(`${k} is empty`); v.forEach((x, i) => out.push(...(rfxObj(x) ? rfxOf(inside, x, `${scope} ${k}`) : ["is not an object"]).map((w) => `${k} ${i + 1}: ${w}`))); }
  return out.slice(0, 20);
}

const rfxRound = (a: number, b: number, d: number): number => { const n = BigInt(a) * BigInt(b), m = BigInt(d), q = (2n * (n < 0n ? -n : n) + m) / (2n * m); return Number(n < 0n ? -q : q); };
const rfxInt = (v: unknown): number => (rfxWhole(v) ? v : 0), rfxNo = (id: string): number => Number(id.split("-")[1]);
function rfxInvoice(p: DevPlace, r: DevRecord, now: number): DevFields {
  const f = r.fields, lines = (f["lines"] ?? []) as Record<string, number>[], taxes = (f["taxes"] ?? []) as { kind: string; rate_bp: number }[], nets = lines.map((l) => rfxRound(l["quantity_thousandths"]!, l["unit_minor"]!, 1000) - (l["discount_minor"] || 0)), net = nets.length ? nets.reduce((a, b) => a + b, 0) : rfxInt(f["total_minor"]);
  const each = (kinds: readonly string[]): number => (nets.length ? nets : [net]).reduce((a, n) => a + taxes.filter((x) => kinds.includes(x.kind)).reduce((b, x) => b + rfxRound(n, x.rate_bp, 10000), 0), 0), tax = each(RFX.added_taxes), held = each(["withholding"]);
  const credited = p.records.filter((x) => x.kind === "invoicing.credit_notes" && x.fields["invoice"] === r.id).reduce((a, x) => a + rfxInt(x.fields["amount_minor"]), 0), owed = net + tax - held - credited, due = r.at + (rfxInt(f["due_days"]) || 14) * RFX_DAY;
  return { number: `P${1 + p.records.filter((x) => x.kind === r.kind && rfxNo(x.id) < rfxNo(r.id)).length}`, state: owed === 0 && credited ? "credited" : now > due ? "overdue" : "issued", net_minor: net, tax_minor: tax, total_minor: net + tax, paid_minor: 0, credited_minor: credited, owed_minor: owed, issued_at: r.at, due_at: due };
}
const RFX_WORKS: Record<string, (p: DevPlace, r: DevRecord, now: number) => DevFields> = {
  "invoicing.invoices": rfxInvoice, "documents.files": () => ({ version: 1 }), "stock.stock": (_, r) => ({ below_nothing: rfxInt(r.fields["quantity_thousandths"]) < 0 }), "projects.projects": (_, r) => ({ method: r.fields["method"] || "list" }), "pos.catalog": (_, r) => ({ unit: r.fields["unit"] || "each", tracks_stock: r.fields["tracks_stock"] ?? true }),
  "checkout.paylinks": (_, r, now) => { const ends = r.at + (rfxInt(r.fields["days"]) || 30) * RFX_DAY; return { total_minor: r.fields["amount_minor"] ?? null, made_at: r.at, ends_at: ends, state: r.fields["state"] || (now >= ends ? "ended" : "open") }; },
  "pos.sales": (_, r) => { const f = r.fields, q = f["quantity_thousandths"], total = rfxInt(f["total_minor"]); return Array.isArray(f["lines"]) && f["lines"].length ? {} : { lines: f["product"] && rfxWhole(q) && q > 0 ? [{ product: f["product"], quantity_thousandths: q, unit_minor: rfxRound(total, 1000, q), total_minor: total }] : [] }; },
  "hr.leave": (_, r) => ({ kind: RFX.open_leave.includes(r.fields["kind"] as string) ? r.fields["kind"] : "other", state: r.fields["state"] || "asked" }), "projects.tasks": (_, r) => ({ state: r.fields["state"] || "todo", priority: r.fields["priority"] || "normal", days: r.fields["days"] ?? 1 }),
};
const RFX_EMPTY: Record<string, unknown> = { text: "", money: 0, whole: 0, yesno: false, list: [], object: {} };
/** A practice record as a real business's API gives it: exactly the published fields. Null when this kind has no list yet. */
export function devLike(p: DevPlace, r: DevRecord, now: number): DevFields | null {
  const gives = rfxOwn(RFX.gives, `${r.kind.replace(".", ":")}.read`); if (!gives) return null;
  const have: DevFields = { currency: p.currency || RFX.currency, ...Object.fromEntries(Object.entries(r.fields).filter(([, v]) => v !== null)), made_at: r.at, changed_at: r.history.at(-1)!.at, id: r.id, ...RFX_WORKS[r.kind]?.(p, r, now) };
  return Object.fromEntries(Object.entries(gives).map(([k, t]) => [k, rfxOwn(have, k) ?? (t.endsWith("?") ? null : t === "time" ? r.at : t === "day" ? new Date(r.at * 1000).toISOString().slice(0, 10) : RFX_EMPTY[t])]));
}
function rfxBytes(s: unknown): Uint8Array | null { if (typeof s !== "string" || s.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return null; const b = atob(s); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
function rfxType(b: Uint8Array): string | null {
  const head = shaHex(b.slice(0, 16)); if (RFX.blocked.some((x) => head.startsWith(x))) return null; for (const [n, m] of Object.entries(RFX.allowed)) if (m && head.startsWith(m)) return n;
  try { return [...new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b)].every((c) => "\t\n\r".includes(c) || (c >= " " && c !== "\x7f")) ? "text" : null; } catch { return null; }
}
/** What a real service would refuse although every field is right, in its own words. */
export function devRefuses(p: DevPlace, scope: string, body: DevFields, id: string | null): { status: 404 | 422; why: string } | null {
  const find = (kind: string, i: unknown): DevRecord | undefined => p.records.find((x) => x.kind === kind && x.id === i), no = (status: 404 | 422, why: string): { status: 404 | 422; why: string } => ({ status, why });
  if (scope === "invoicing:credit_notes.write") { const v = find("invoicing.invoices", body["invoice"]); if (!v) return no(404, "there is no such invoice"); const n = body["amount_minor"] as number; if (n <= 0 || n > (devLike(p, v, v.at)!["owed_minor"] as number)) return no(422, "a credit note cannot exceed what is still owed"); }
  if (scope === "accounting:journal.draft") { const l = body["lines"] as { debit_minor: number; credit_minor: number }[]; if (l.reduce((a, x) => a + x.debit_minor - x.credit_minor, 0) || l.some((x) => x.debit_minor < 0 || x.credit_minor < 0 || !!x.debit_minor === !!x.credit_minor)) return no(422, "a journal must balance and name real accounts"); }
  if (scope === "projects:tasks.write") { if (!id) { if (!find("projects.projects", body["project"])) return no(404, "there is no such project"); } else if (!RFX.moves[(find("projects.tasks", id)?.fields["state"] as string) || "todo"]!.includes(body["state"] as string)) return no(422, "a task cannot move that way"); }
  if (scope === "hr:leave.write" && !find("hr.staff", body["staff"])) return no(404, "there is no such person");
  if (scope === "documents:files.write") { const b = rfxBytes(body["data"]); if (!b) return no(422, "data is the file in base64"); if (!rfxType(b)) return no(422, "this type of file is not kept"); }
  if (scope === "checkout:paylinks.write" && !id) { const d = (body["days"] ?? 30) as number; if ((body["kind"] === "pay_link" && rfxInt(body["amount_minor"]) <= 0) || d < 1 || d > 90) return no(422, "a link needs an amount above nothing and lasts 1 to 90 days"); }
  return null;
}
/** An answer's plain reason with what is wrong in it: the named fields, or the service's own words. The same sentence as the cloud's. */
export function devReason(m: string, e: { code: string; message?: string; fields?: readonly string[] }): string { return e.fields?.length ? `${m} ${e.fields.join("; ")}.` : e.code === "refused" && e.message ? `${e.message[0]!.toUpperCase()}${e.message.slice(1)}.` : m; }
/** What a practice place keeps: a file's mark, size and type, never the file. */
export function devKept(scope: string, body: DevFields): DevFields { if (scope !== "documents:files.write") return body; const { data, ...rest } = body, b = rfxBytes(data)!; return { ...rest, type: rfxType(b), size: b.length, sha256: shaHex(sha256(b)) }; }
/** What a request that made or changed something gets back. */
export function devReply(p: DevPlace, scope: string, r: DevRecord, now: number): DevFields | null {
  const want = rfxOwn(RFX.answers, scope), x = devLike(p, r, now); if (!want) return x; if (scope === "checkout:paylinks.write") return r.history.length === 1 ? { ...x, url: `https://pay.lynkomni.com/link#practice-${r.id}` } : x;
  const have: DevFields = { ...r.fields, id: r.id, state: "awaiting_approval" }; if (scope === "invoicing:credit_notes.write") have["owed_minor"] = devLike(p, p.records.find((y) => y.id === r.fields["invoice"])!, r.at)!["owed_minor"];
  return Object.fromEntries(Object.keys(want).map((k) => [k, have[k]]));
}
