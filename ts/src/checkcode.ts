/** LynkCheck's check codes on a device (CHECK UPDATE, blueprint 117; the port of core/checkcodes.py; shared cases contract/vectors/checkcodes.v1.json).
 *  A code is checked with no internet by its signature, with the browser's own cryptography; what happened to it since it was issued comes
 *  as news, and an answer made offline says how old its news is. A person's name is never in a code: it is compared, not shown. */
import { CHECK_CODES } from "./checkcode.generated.js";
import { checkOutcome } from "./checks.js";
import type { CheckResult } from "./checks.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export type CcFacts = Record<string, string | number>;
export interface CcPayload { v: number; code: string; what: string; by: string; name: string; at: number; facts?: CcFacts; file?: string; holder?: string; until?: number; place?: string; day?: string; k?: string }
export interface CcUse { at: number; device: string; where?: string }
export interface CcNews { state?: "cancelled" | "replaced"; reason?: string; to?: string; used?: CcUse; recalled?: string; too_often?: boolean; at?: number }
export interface CcSeen { facts?: CcFacts; name?: string; file?: string }
export interface CcAnswer { result: CheckResult; native: string; person_decides: boolean; code: CcPayload | null; news: CcNews; differs: string[]; /** How old this device's news is, in whole days; null when it was checked with the cloud. */ news_days: number | null; stale: boolean }

const CC_ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", CC_KIND = CHECK_CODES.kind as Record<string, string>;
const ccBytes = (s: string): Uint8Array<ArrayBuffer> => { const b = new TextEncoder().encode(s), o = new Uint8Array(new ArrayBuffer(b.length)); o.set(b); return o; };
const ccB64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** Bytes of base64url text; refused when the same bytes could be written another way. */
function ccUnb64(s: string): Uint8Array<ArrayBuffer> {
  const t = atob(s.replace(/-/g, "+").replace(/_/g, "/")), o = new Uint8Array(new ArrayBuffer(t.length)); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i);
  if (ccB64(o) !== s) throw new Error("not one way to write it"); return o;
}
const ccJoin = (a: string, b: Uint8Array): Uint8Array<ArrayBuffer> => { const h = ccBytes(a), o = new Uint8Array(new ArrayBuffer(h.length + b.length)); o.set(h); o.set(b, h.length); return o; };

/** The code a person typed or read out, in its one form; null when it cannot be one. */
export function ccTidy(text: unknown): string | null {
  const { groups: g, length: k } = CHECK_CODES.shape, s = String(text ?? "").normalize("NFKC").toUpperCase().replace(/[ \-_.·–—\t\n]/g, "");
  return s.length === g * k && [...s].every((c) => CC_ABC.includes(c)) ? Array.from({ length: g }, (_, i) => s.slice(i * k, i * k + k)).join("-") : null;
}
export function ccHolder(code: string, name: unknown): string | null { const s = String(name ?? "").normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean).join(" "); return s ? shaHex(sha256(shaUtf8(`lynkcheck-holder|${code}|${s}`))).slice(0, 32) : null; }

async function ccGood(pub: string, body: Uint8Array<ArrayBuffer>, sig: string): Promise<boolean> {
  try {
    const raw = ccUnb64(sig); if (raw.length !== 64) return false;
    const key = await crypto.subtle.importKey("raw", ccUnb64(pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw, body);
  } catch { return false; }
}
async function ccAny(pubs: readonly string[], body: Uint8Array<ArrayBuffer>, sig: string): Promise<boolean> { for (const p of pubs) if (await ccGood(p, body, sig)) return true; return false; }

/** The payload of a token whose signature is good, or null. `roots` are LynkOmni's own public keys; nothing else is believed. */
export async function ccRead(text: unknown, roots: readonly string[]): Promise<CcPayload | null> {
  const parts = String(text ?? "").split("#").pop()!.trim().split("."); if (parts.length !== 2 && parts.length !== 4) return null;
  try {
    const body = ccUnb64(parts[0]!), p = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)) as CcPayload; let keys = roots;
    if (parts.length === 4) {
      const paper = ccUnb64(parts[2]!), d = JSON.parse(new TextDecoder().decode(paper)) as { pub: string; by: string; since: number; until: number };
      if (!(await ccAny(roots, ccJoin("lynkcheck-device|", paper), parts[3]!)) || d.by !== p.by || !(d.since <= p.at && p.at < d.until)) return null; keys = [d.pub];
    }
    if (!(await ccAny(keys, ccJoin("lynkcheck|", body), parts[1]!))) return null;
    return p.v === 1 && ccTidy(p.code) === p.code && CC_KIND[p.what] ? p : null;
  } catch { return null; }
}

/** True when a well written code was signed with a key this device has not heard of: it needs the internet, and is not called false. */
export function ccUnknownKey(text: unknown, roots: readonly string[]): boolean {
  const parts = String(text ?? "").split("#").pop()!.trim().split("."); if (parts.length !== 2 && parts.length !== 4) return false;
  try { const k = (JSON.parse(new TextDecoder().decode(ccUnb64(parts[parts.length === 4 ? 2 : 0]!))) as { k?: unknown }).k; return typeof k === "string" && !roots.some((r) => shaHex(sha256(shaUtf8(r))).slice(0, 8) === k); } catch { return false; }
}

/** Which of the figures on the paper differ from what was signed. */
export function ccAltered(p: CcPayload, seen: CcSeen): string[] {
  const out = Object.entries(seen.facts ?? {}).filter(([k, v]) => String(p.facts?.[k] ?? "") !== String(v)).map(([k]) => k);
  if (seen.name !== undefined && (p.holder ?? null) !== ccHolder(p.code, seen.name)) out.push("name"); if (seen.file !== undefined && p.file !== seen.file) out.push("file"); return out.sort();
}
export function ccState(p: CcPayload, n: CcNews = {}, o: { now?: number; seen?: CcSeen; here?: string; today?: string } = {}): string {
  const kind = CC_KIND[p.what], late = !!p.until && o.now !== undefined && o.now >= p.until;
  if (n.state === "cancelled") return kind === "thing.label" ? "recalled" : "cancelled";
  if (kind === "thing.label") return n.recalled ? "recalled" : late ? "expired" : n.too_often ? "scanned_too_often" : "genuine";
  if (kind === "ticket.used_once") return p.place && o.here !== undefined && o.here !== p.place ? "wrong_place" : p.day && o.today !== undefined && o.today !== p.day ? "wrong_day" : n.used ? "used" : "first_use";
  return n.state === "replaced" ? "replaced" : o.seen && ccAltered(p, o.seen).length ? "altered" : late ? "expired" : "real";
}
/** Which use stands when sites were offline: the earliest, then the device's name so that every site says the same. */
export const ccFirstUse = <U extends CcUse>(uses: readonly U[]): U | null => uses.reduce<U | null>((a, b) => (!a || b.at < a.at || (b.at === a.at && b.device < a.device) ? b : a), null);
export const ccTooOften = (scans: number, devices: number): boolean => scans > CHECK_CODES.label.most_scans && devices >= CHECK_CODES.label.places_least;

/** A scanner's own keeper: it knows LynkOmni's keys and the news up to the last time it heard, and works with no internet from then on. */
export class CcKeeper {
  private news = new Map<string, CcNews>(); private uses: (CcUse & { code: string })[] = []; seq = 0;
  constructor(readonly device: string, private roots: readonly string[], private heard: number) {}
  /** The changes since the last time; a batch of labels is told by the first four letters of its codes. */
  hear(seq: number, rows: readonly { code: string; news: CcNews }[], now: number, roots: readonly string[] = this.roots): void { for (const r of rows) this.news.set(r.code, { ...this.news.get(r.code), ...r.news }); this.seq = seq; this.heard = now; this.roots = roots; }
  private of(code: string): CcNews { const mine = this.uses.filter((u) => u.code === code), n = { ...this.news.get(code.slice(0, 4)), ...this.news.get(code) }, first = ccFirstUse([...mine, ...(n.used ? [n.used] : [])]); return first ? { ...n, used: first } : n; }
  private say(native: string, p: CcPayload | null, news: CcNews, now: number, seen?: CcSeen): CcAnswer {
    const x = checkOutcome(p ? CC_KIND[p.what]! : "document.code", native), days = Math.max(0, Math.floor((now - this.heard) / 86400));
    return { result: x.result, native, person_decides: x.person_decides, code: p, news, differs: p && seen && native === "altered" ? ccAltered(p, seen) : [], news_days: days, stale: days >= CHECK_CODES.news_days };
  }
  async check(text: string, now: number, o: { seen?: CcSeen; here?: string; today?: string } = {}): Promise<CcAnswer> {
    const p = await ccRead(text, this.roots); if (!p) return this.say(ccUnknownKey(text, this.roots) ? "needs_internet" : "not_real", null, {}, now);
    const n = this.of(p.code); return this.say(ccState(p, n, { ...o, now }), p, n, now, o.seen);
  }
  /** One scan at a gate; what this device let in is sent to the cloud when it is back. The same scan twice within two seconds is one. */
  async use(text: string, where: string, now: number, today?: string): Promise<CcAnswer> {
    const a = await this.check(text, now, { here: where, ...(today ? { today } : {}) }); if (!a.code || a.native === "used" && a.news.used?.device === this.device && now - a.news.used.at <= 2) return a.code ? { ...a, ...this.say("first_use", a.code, a.news, now) } : a;
    if (a.native === "first_use" && CC_KIND[a.code.what] === "ticket.used_once") this.uses.push({ code: a.code.code, at: now, device: this.device, where }); return a;
  }
  /** What waits to be sent, and what is let go once the cloud has it. */
  waiting(): readonly (CcUse & { code: string })[] { return this.uses; }
  sent(n: number): void { for (const u of this.uses.splice(0, n)) this.news.set(u.code, { ...this.news.get(u.code), used: ccFirstUse([u, ...(this.news.get(u.code)?.used ? [this.news.get(u.code)!.used!] : [])])! }); }
}
