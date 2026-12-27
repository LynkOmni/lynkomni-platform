/** Alerts on a phone or computer while the app is closed, by the open web standards (RFC 8030, 8291, 8292), so no app store and no outside company is needed beyond the maker of the browser, who only carries it. What travels is sealed for that one device and
 * says no name, subject or word of an email: only that something came. The device shows words it chose itself, in its own language. */
import { mayAsk } from "./outside.js";
import { join, utf8 } from "./bytes.js";
type B = Uint8Array<ArrayBuffer>;
export interface PushTo { endpoint: string; p256dh: string; auth: string }
/** Asks one address of a browser maker and says only how it went. */
export type PushAsk = (url: string, head: Record<string, string>, body: Uint8Array) => Promise<number>;
/** The makers whose browsers carry alerts. Only their addresses are ever called, so nobody can use this to reach another machine. */
const MAKERS = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com|wns\.windows\.com)$/;
const from64 = (s: string): B => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), to64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function pushOk(p: PushTo): boolean { try { const u = new URL(p.endpoint); return p.endpoint.length <= 1000 && u.protocol === "https:" && mayAsk(p.endpoint) && MAKERS.test(u.hostname) && from64(p.p256dh).length === 65 && from64(p.p256dh)[0] === 4 && from64(p.auth).length === 16; } catch { return false; } }
const EC = { name: "ECDH", namedCurve: "P-256" } as const, SIGN = { name: "ECDSA", namedCurve: "P-256" } as const;
const stretch = async (key: B, salt: B, info: Uint8Array, bytes: number): Promise<B> => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: info as B }, await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]), bytes * 8));
/** Seals a few words for one device, so that not even the maker of its browser can read them. `own` and `salt` are given only by a test. */
export async function sealFor(p: PushTo, words: string, own?: CryptoKeyPair, salt: B = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const pair = own ?? await crypto.subtle.generateKey(EC, true, ["deriveBits"]) as CryptoKeyPair, mine = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)), theirs = from64(p.p256dh), shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, EC, false, []) }, pair.privateKey, 256));
  const start = await stretch(shared, from64(p.auth), join([utf8("WebPush: info\u0000"), theirs, mine]), 32), key = await stretch(start, salt, utf8("Content-Encoding: aes128gcm\u0000"), 16), once = await stretch(start, salt, utf8("Content-Encoding: nonce\u0000"), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: once }, await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]), join([utf8(words), Uint8Array.of(2)]) as B)); return join([salt, Uint8Array.of(0, 0, 16, 0, mine.length), mine, body]);
}
/** The server's own key for alerts: a private one it keeps, and the public half every device is told. */
export class PushKey {
  private constructor(readonly open: string, private key: CryptoKey, private site: string) {}
  /** `kept` is the private key as text (JWK). It is a secret of the server and is made once with `PushKey.fresh`. */
  static async of(kept: string, site: string): Promise<PushKey> { const j = JSON.parse(kept) as JsonWebKey; if (j.crv !== "P-256" || !j.x || !j.y || !j.d) throw new Error("push_key_wrong"); return new PushKey(to64(join([Uint8Array.of(4), from64(j.x), from64(j.y)])), await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: j.x, y: j.y, d: j.d }, SIGN, false, ["sign"]), new URL(site).origin); }
  static async fresh(): Promise<string> { const j = await crypto.subtle.exportKey("jwk", (await crypto.subtle.generateKey(SIGN, true, ["sign", "verify"]) as CryptoKeyPair).privateKey); return JSON.stringify({ kty: "EC", crv: "P-256", x: j.x, y: j.y, d: j.d }); }
  async pass(endpoint: string, now: number): Promise<string> { const t = `${to64(utf8('{"typ":"JWT","alg":"ES256"}'))}.${to64(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43_200, sub: this.site })))}`; return `vapid t=${t}.${to64(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, this.key, utf8(t) as B)))}, k=${this.open}`; }
}
/** gone: this device doesn't want them any more; later: the maker's server is busy. */
export async function push(k: PushKey, p: PushTo, words: string, x: { now: number; high: boolean; topic: string; ask: PushAsk }): Promise<"ok" | "gone" | "later"> {
  if (!pushOk(p)) return "gone"; let s = 0; try { s = await x.ask(p.endpoint, { authorization: await k.pass(p.endpoint, x.now), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: x.high ? "high" : "normal", topic: x.topic.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) }, await sealFor(p, words)); } catch { return "later"; }
  return s >= 200 && s < 300 ? "ok" : s === 404 || s === 410 || s === 400 || s === 403 || s === 413 ? "gone" : "later";
}
/** Whether this person wants to be told now, by their own choice and the clock where they are. */
export function wants(look: Record<string, unknown>, zone: string, x: { now: number; vip: boolean }): boolean {
  if (look["alerts"] === "none" || (look["alerts"] === "vip" && !x.vip)) return false; if (x.vip || look["quiet"] !== true) return true; const from = Number(look["quiet_from"] ?? 21), to = Number(look["quiet_to"] ?? 7); let h: number; try { h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(x.now)); } catch { return true; }
  return !(from !== to && (from < to ? h >= from && h < to : h >= from || h < to));
}
/** One device of one person, and what it needs to be told in their own words. */
export interface Ringer { endpoint: string; p256dh: string; auth: string; person: string; zone: string; words: { fresh: string; vip: string; called?: string; soon?: string }; look: Record<string, unknown> }
export interface RingBook { pushesFor(mailbox: string, now?: number): Promise<Ringer[]>; claim(name: string, mailbox: string, now: number): Promise<boolean>; dropPush(person: string, x: { endpoint: string }): Promise<number> }
/** Tells everybody who reads this mailbox, on each device that asked for it. An email that lies in two mailboxes of one person rings once. */
export async function ring(co: RingBook, k: PushKey, x: { mailbox: string; family: string; vip: boolean; now: number; ask: PushAsk; /** Only these people, for something that concerns them alone: they were called, or were given it. */ only?: { people?: string[]; key: string; /** A reminder of the calendar. */ event?: boolean; task?: boolean; mail?: boolean; today?: boolean; fresh?: boolean } }): Promise<number> {
  let n = 0; const first = new Map<string, boolean>(); for (const r of await co.pushesFor(x.mailbox, x.now)) {
    if (x.only?.people && !x.only.people.includes(r.person)) continue; if (!wants(r.look, r.zone, x)) continue; if (!first.has(r.person)) first.set(r.person, await co.claim(x.only && !x.only.fresh ? `ring:${x.only.key}:${r.person}` : `ring:${x.family}:${r.person}`, x.mailbox, x.now)); if (!first.get(r.person)) continue;
    const how = await push(k, r, JSON.stringify({ title: x.only?.event ? r.words.soon ?? r.words.fresh : x.only && !x.only.fresh && r.words.called ? r.words.called : x.vip ? r.words.vip : r.words.fresh, tag: `m${x.family.slice(0, 20)}`, open: `${x.mailbox}/${x.only?.task ? "task/" : x.only?.event && !x.only.mail && !x.only.today ? "event/" : ""}${x.family}` }), { ...x, high: x.vip, topic: `m${x.family}` }); if (how === "ok") n++; else if (how === "gone") await co.dropPush(r.person, { endpoint: r.endpoint });
  }
  return n;
}
