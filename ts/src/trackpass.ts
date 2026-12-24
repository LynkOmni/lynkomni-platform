/** The open tracking pass: the port of core/tracking_pass.py (rules in catalog/tracking-pass.v1.json; shared cases in
 *  contract/vectors/tracking-pass.v1.json; python3 tools/tracking_pass_vectors.py after a change). It needs only the browser's or Node's own signing. */
import { TRACK_PASS } from "./trackpass.generated.js";
import { sha256, shaHex } from "./sha256.js";

export type PassLine = { n: number; step: string; at: string; by: { name: string; key: string }; prev: string; sig: string; country?: string; place?: string; to?: string; source?: string };
export type TrackPass = { format: string; id: string; goods: Record<string, number>; lines: PassLine[] };
export type PassReport = { result: "intact" | "look" | "broken"; why: [string, number][]; state: string | null; lines: number; holder: string | null; last: string | null };
type TpAny = Record<string, unknown>;
const TP_STEPS = TRACK_PASS.steps as unknown as Record<string, { epcis: [string, string]; ends: boolean }>, TP_LIM = TRACK_PASS.limits, TP_MUST = ["n", "step", "at", "by", "prev", "sig"], TP_MAY = ["country", "place", "to", "source"];
const tpObj = (v: unknown): v is TpAny => !!v && typeof v === "object" && !Array.isArray(v), tpHas = (o: object, k: string): boolean => Object.hasOwn(o, k), tpStep = (s: unknown): s is string => typeof s === "string" && tpHas(TP_STEPS, s);
const tpOrder = (a: string, b: string): number => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!; if (d) return d; } return x.length - y.length; };
/** The one way a line is written before it is sealed or signed: keys in order, no spaces, everything outside plain letters as \u codes. */
export function passText(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(passText).join(",")}]`;
  if (tpObj(v)) return `{${Object.keys(v).sort(tpOrder).map((k) => `${passText(k)}:${passText(v[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
const tpBytes = (s: string): Uint8Array => new TextEncoder().encode(s), tpB64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
export const passSeal = (v: unknown): string => shaHex(sha256(tpBytes(passText(v))));
function tpRaw(v: unknown, n: number): Uint8Array<ArrayBuffer> | null { if (typeof v !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(v) || v.length % 4) return null; const b = Uint8Array.from(atob(v), (c) => c.charCodeAt(0)); return b.length === n && tpB64(b) === v ? b : null; }
/** Seconds of a time written in UTC, or null when there is no such time. */
export function passWhen(at: unknown): number | null { if (typeof at !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(at) || at.startsWith("0000")) return null; const t = Date.parse(at); return Number.isNaN(t) || new Date(t).toISOString().slice(0, 19) !== at.slice(0, 19) ? null : t / 1000; }
const tpWords = (v: unknown, n: number): boolean => typeof v === "string" && v === v.trim() && v.length > 0 && [...v].length <= n && !/[\p{C}\p{Zl}\p{Zp}]|(?! )\p{Zs}/u.test(v.replace(/[\u200c\u200d]/g, "")), tpWhole = (v: unknown, lo: number, hi: number): boolean => Number.isSafeInteger(v) && (v as number) >= lo && (v as number) <= hi;
function tpGoods(g: unknown): boolean {
  if (!tpObj(g) || Object.keys(g).some((k) => !(TRACK_PASS.goods as readonly string[]).includes(k))) return false; const [lo, hi] = TP_LIM.tenths as unknown as [number, number];
  return Object.entries(g).every(([k, v]) => (k === "pieces" || k === "weight_g" ? tpWhole(v, 1, TP_LIM[k]) : tpWhole(v, lo, hi))) && tpHas(g, "cold_low_tenths") === tpHas(g, "cold_high_tenths") && ((g["cold_low_tenths"] as number) ?? 0) <= ((g["cold_high_tenths"] as number) ?? 0);
}
const tpId = (i: unknown): i is string => typeof i === "string" && i.length <= TP_LIM.id && /^(https:\/\/[a-z0-9.-]+\/|urn:[a-z0-9][a-z0-9-]*:)[!-~]+$/.test(i);
function tpLine(e: unknown, n: number): e is PassLine {
  if (!tpObj(e) || TP_MUST.some((k) => !tpHas(e, k)) || Object.keys(e).some((k) => !TP_MUST.includes(k) && !TP_MAY.includes(k)) || e["n"] !== n) return false;
  const by = e["by"], has = (k: string): boolean => tpHas(e, k);
  return tpStep(e["step"]) && passWhen(e["at"]) !== null && tpObj(by) && Object.keys(by).sort().join() === "key,name" && tpWords(by["name"], TP_LIM.name) && !!tpRaw(by["key"], 32) && !!tpRaw(e["sig"], 64)
    && (!has("country") || (typeof e["country"] === "string" && /^[A-Z]{2}$/.test(e["country"]))) && (!has("place") || tpWords(e["place"], TP_LIM.place)) && (!has("source") || e["source"] === "epcis") && has("to") === (e["step"] === "handed_over" && !has("source")) && (!has("to") || !!tpRaw(e["to"], 32));
}
async function tpSigned(e: PassLine): Promise<boolean> {
  const { sig, ...rest } = e;
  try { const k = await crypto.subtle.importKey("raw", tpRaw(e.by.key, 32)!, { name: "Ed25519" }, false, ["verify"]); return await crypto.subtle.verify({ name: "Ed25519" }, k, tpRaw(sig, 64)!, tpBytes(passText(rest)) as Uint8Array<ArrayBuffer>); } catch (e) { if ((e as Error).name === "NotSupportedError") throw e; return false; }
}
const tpHead = (p: TrackPass): TpAny => ({ format: p.format, id: p.id, goods: p.goods });

/** What anyone can say of a pass by itself: intact, look (a person should look) or broken; why and at which lines; and where the goods are. */
export async function passCheck(raw: unknown, now: number): Promise<PassReport> {
  const bad = (w: string, n = 0): PassReport => ({ result: "broken", why: [[w, n]], state: null, lines: n, holder: null, last: null });
  if (!tpObj(raw) || Object.keys(raw).sort().join() !== "format,goods,id,lines" || raw["format"] !== TRACK_PASS.format || !tpId(raw["id"]) || !tpGoods(raw["goods"]) || !Array.isArray(raw["lines"])) return bad("shape");
  const p = raw as unknown as TrackPass; if (p.lines.length < 1 || p.lines.length > TP_LIM.lines) return bad("long");
  let prev = passSeal(tpHead(p)), holder: string | null = null, lastT: number | null = null, ended = false, newest = p.lines[0]!, newestT = 0; const why: [string, number][] = [];
  for (let i = 0; i < p.lines.length; i++) {
    const n = i + 1, e: unknown = p.lines[i]; if (!tpLine(e, n)) return bad("line", n); if (e.prev !== prev) return bad("sealed", n); if (!(await tpSigned(e))) return bad("signature", n); if (ended) return bad("after_end", n);
    const t = passWhen(e.at)!; if (holder !== null && e.by.key !== holder) why.push(["gap", n]); if (!e.source && lastT !== null && t < lastT) why.push(["time_back", n]); if (t > now + TP_LIM.ahead_s) why.push(["ahead", n]); if (e.source) why.push(["reported", n]);
    prev = passSeal(e); holder = e.to ?? e.by.key; lastT = e.source ? lastT : t; ended = TP_STEPS[e.step]!.ends; if (t >= newestT || ended) { newest = e; newestT = t; }
  }
  const z = newest; return { result: why.some(([w]) => w !== "reported") ? "look" : "intact", why, state: z.step, lines: p.lines.length, holder, last: z.at };
}

/** A company's own signing key pair, made on its own computer; the private part never leaves it. */
export async function passKey(): Promise<{ sign: CryptoKey; key: string }> { const k = (await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"])) as CryptoKeyPair; return { sign: k.privateKey, key: tpB64(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))) }; }
export const passStart = (id: string, goods: Record<string, number>): TrackPass => ({ format: TRACK_PASS.format, id, goods, lines: [] });
/** The pass with one more line of this company; the pass that came in is not touched. */
export async function passAdd(p: TrackPass, k: { sign: CryptoKey; key: string }, name: string, step: string, at: string, more: { country?: string; place?: string; to?: string; source?: string } = {}): Promise<TrackPass> {
  const e = { n: p.lines.length + 1, step, at, by: { name, key: k.key }, prev: passSeal(p.lines.at(-1) ?? tpHead(p)), ...Object.fromEntries(Object.entries(more).filter(([, v]) => v !== undefined)) } as PassLine;
  e.sig = tpB64(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, k.sign, tpBytes(passText(e)) as Uint8Array<ArrayBuffer>)));
  if (!tpId(p.id) || !tpGoods(p.goods)) throw new Error("shape"); if (e.n > TP_LIM.lines) throw new Error("long"); if (!tpLine(e, e.n)) throw new Error("line"); if (p.lines.some((x) => TP_STEPS[x.step]!.ends)) throw new Error("after_end");
  return { ...p, lines: [...p.lines, e] };
}
/** The newer of two good copies of one pass, or where they part. */
export function passJoin(a: TrackPass, b: TrackPass): { pass: TrackPass } | { why: "other" | "split"; line: number } {
  if (passText(tpHead(a)) !== passText(tpHead(b))) return { why: "other", line: 0 };
  for (let i = 0; i < Math.min(a.lines.length, b.lines.length); i++) if (passText(a.lines[i]) !== passText(b.lines[i])) return { why: "split", line: i + 1 };
  return { pass: a.lines.length >= b.lines.length ? a : b };
}

// ---- EPCIS 2.0, the open standard other tracking systems use
export const passToEpcis = (p: TrackPass): TpAny => ({ "@context": [TRACK_PASS.epcis.context], type: "EPCISDocument", schemaVersion: TRACK_PASS.epcis.schema, creationDate: p.lines.at(-1)!.at, epcisBody: { eventList: p.lines.map((e) => ({ type: "ObjectEvent", eventTime: e.at, eventTimeZoneOffset: "+00:00", epcList: [p.id], action: e.n === 1 ? "ADD" : "OBSERVE", bizStep: TP_STEPS[e.step]!.epcis[0], disposition: TP_STEPS[e.step]!.epcis[1], [TRACK_PASS.epcis.ours]: e })) } });
const tpBare = (v: unknown): string => (typeof v === "string" ? v.split(/[:/]/).at(-1)!.replaceAll("BizStep-", "").replaceAll("Disp-", "") : "");
function tpUtc(v: unknown): string | null {
  const m = typeof v === "string" ? /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d{1,9})?(Z|[+-]\d\d:\d\d)$/.exec(v) : null, t = m ? passWhen(`${m[1]}Z`) : null; if (!m || t === null) return null;
  const z = m[2]!, h = z === "Z" ? 0 : Number(z.slice(1, 3)), mi = z === "Z" ? 0 : Number(z.slice(4, 6)); return h < 15 && mi < 60 ? `${new Date((t - (z[0] === "+" ? 1 : -1) * (h * 60 + mi) * 60) * 1000).toISOString().slice(0, 19)}Z` : null;
}
/** What another system says happened, for each thing it names, and how many events said nothing a pass can hold. Nothing is guessed. */
export function passFromEpcis(doc: unknown): { goods: Record<string, [string, string][]>; left: number } {
  const body = tpObj(doc) && doc["type"] === "EPCISDocument" ? doc["epcisBody"] : null, l = tpObj(body) ? body["eventList"] : null; if (!Array.isArray(l)) throw new Error("shape");
  const both = new Map<string, string>(), one = new Map<string, string>(); for (const [k, s] of Object.entries(TP_STEPS)) { both.set(s.epcis.join(), k); if (!one.has(s.epcis[0])) one.set(s.epcis[0], k); } for (const [k, v] of Object.entries(TRACK_PASS.epcis_also)) one.set(k, v); one.delete("other");
  const out = new Map<string, [string, string][]>(); let left = 0;
  for (const x of l as unknown[]) {
    const e = tpObj(x) ? x : {}, b = tpBare(e["bizStep"]), step = both.get(`${b},${tpBare(e["disposition"])}`) ?? one.get(b), at = tpUtc(e["eventTime"]), ids = Array.isArray(e["epcList"]) ? e["epcList"].filter(tpId) : [];
    if (e["type"] !== "ObjectEvent" || !step || at === null || !ids.length) { left++; continue; } for (const i of ids) out.set(i, [...(out.get(i) ?? []), [step, at]]);
  }
  return { goods: Object.fromEntries([...out].map(([i, v]) => [i, v.map((y, n) => [y, n] as const).sort(([a, n], [c, m]) => (a[1] < c[1] ? -1 : a[1] > c[1] ? 1 : n - m)).map(([y]) => y)])), left };
}
