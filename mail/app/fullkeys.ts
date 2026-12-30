/** The full lock on the person's own side. Their secret key is made here, lies on this device under a key that can't leave the browser, and goes to the mail service only as a box that opens with a code the person keeps. Locking and opening an email happens here too: the service carries what comes out and can read none of it. */
import { base64, join, unbase64, utf8 } from "../src/bytes.js"; import { buildMail, type Draft as Whole } from "../src/build.js"; import { headerOf, readMail, withParams, type Mail } from "../src/mime.js"; import { plain } from "../src/address.js"; import { MailError } from "../src/wrong.js";
import { addName, addressesOf, armor, certOf, checkBeside, importOwn, lockFor, makeOwn, openWith, readCert, type B, type Cert, type Opened, type Own } from "../src/pgp.js";
import { lockPaper, openPaper, openPaperFile, openSigned, paperOf, readPapers, signPaper, type OwnPaper } from "../src/cms.js";
import type { KeyKind, KnownKey, OwnKey } from "../src/keys.js"; import type { Answer, Ask } from "./door.js"; import type { Drawer } from "./kept.js";
/** Everything secret of one person. The older keys stay, because older emails open only with them. */
export interface Secrets { now: Own; old: Own[]; papers: OwnPaper[] }
export interface Mine { on: boolean; key: OwnKey | null; name: string; addresses: string[] }
/** What came out of a locked email. */
export interface Inside { mail: Mail; signed: Opened["signed"]; /** Who made the certificate it was signed with. */ maker: string }
const un = (s: string): B => unbase64(utf8(s)) as B, rnd = (n: number): B => crypto.getRandomValues(new Uint8Array(n)), LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", GROUPS = 7;
/** 140 bits nobody can guess, without the letters and digits people mix up. */
export const newCode = (): string => Array.from({ length: GROUPS }, () => [...rnd(4)].map((x) => LETTERS[x & 31]).join("")).join("-");
/** What the person typed, however they set it out; empty when it can't be one. */
export const tidyCode = (s: string): string => { const x = s.toUpperCase().replace(/[^A-Z0-9]/g, ""); return x.length === GROUPS * 4 && [...x].every((c) => LETTERS.includes(c)) ? x : ""; };
const doorKey = async (code: string, salt: B): Promise<CryptoKey> => crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: utf8("mail full lock 1") as B }, await crypto.subtle.importKey("raw", utf8(tidyCode(code)) as B, "HKDF", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
export async function shutBox(s: Secrets, code: string): Promise<string> { const salt = rnd(16), iv = rnd(12); return base64(join([Uint8Array.of(1), salt, iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await doorKey(code, salt), utf8(JSON.stringify(s)) as B))])); }
export async function openBox(box: string, code: string): Promise<Secrets | null> { if (!tidyCode(code)) return null; const b = un(box); if (b[0] !== 1) return null; try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(17, 29) }, await doorKey(code, b.slice(1, 17)), b.slice(29)))) as Secrets; } catch { return null; } }
/** The names an own key carries: every address emails to this person can go to. */
export async function allNames(o: Own, name: string, addresses: string[], now: number): Promise<Own> { let x = o; for (const a of addresses) x = await addName(x, name, a, now); return x; }

// ---- one email
/** The email inside: what stands in it is set out like any other, and its true subject travels in there. */
const innerOf = (d: Whole): B => { const t = new TextDecoder().decode(buildMail(d)); return utf8(t.replace(/\r\nContent-Type: ([^\r\n;]+)/, "\r\nContent-Type: $1; protected-headers=\"v1\"")) as B; };
export async function sealMail(kind: KeyKind, d: Whole, to: string[], hidden: string[], own: Secrets, now: number): Promise<B> {
  const data = innerOf(d); if (kind === "pgp") return utf8(armor("MESSAGE", await lockFor(data, [...await Promise.all(to.map((k) => readCert(un(k), now))), await readCert(certOf(own.now), now)], own.now, now, await Promise.all(hidden.map((k) => readCert(un(k), now)))))) as B;
  const me = own.papers[0]; if (!me) throw new MailError("cms_no_key"); if (hidden.length) throw new MailError("full_hidden"); const papers = await Promise.all(to.map(async (k) => (await readPapers(un(k)))[0]!)), signed = await signPaper(data, me, now);
  return lockPaper(utf8(`Content-Type: application/pkcs7-mime; smime-type=signed-data; name="smime.p7m"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="smime.p7m"\r\n\r\n${base64(signed, true)}\r\n`), [...papers, await paperOf(me)], now);
}
/** The words that were signed, exactly as they travelled, and the signature beside them. */
function besideIn(raw: Uint8Array, line: string): { data: B; sig: Uint8Array } | null {
  const mark = withParams(line).params["boundary"]; if (!mark) return null; const find = (what: string, from: number): number => { const w = utf8(what); outer: for (let i = from; i <= raw.length - w.length; i++) { for (let j = 0; j < w.length; j++) if (raw[i + j] !== w[j]) continue outer; return i; } return -1; };
  const a = find(`--${mark}\r\n`, 0); if (a < 0) return null; const from = a + mark.length + 4, to = find(`\r\n--${mark}`, from), sig = readMail(raw).files.find((f) => /pgp-signature|pkcs7-signature/i.test(f.type) || /\.(asc|p7s)$/i.test(f.name)); return to < 0 || !sig ? null : { data: raw.slice(from, to) as B, sig: sig.bytes };
}
const typeOf = (m: Mail): string => headerOf(m.headers, "content-type").trim().toLowerCase(), NOBODY: Opened["signed"] = { state: "none", id: "", fp: "", at: 0 };
/** Opens what came. Only what stood under the lock is given back; anything around it was not locked and is left out. */
export async function openMail(raw: Uint8Array, own: Secrets | null, from: string[], now: number): Promise<Inside> {
  const m = readMail(raw), t = typeOf(m), certs: Cert[] = []; for (const k of from) { try { certs.push(await readCert(un(k), now)); } catch { /* over, or not readable: then nobody can say who signed */ } } if (own) certs.push(await readCert(certOf(own.now), now));
  if (/^application\/(x-)?pkcs7-mime/.test(t)) { const b = m.files[0]?.bytes; if (!b) throw new MailError("cms_cut"); if (/signed-data/.test(t)) return signedIn(b, now); if (!own?.papers.length) throw new MailError(own ? "cms_no_key" : "full_no_key"); return deeper(await openPaper(b, own.papers), certs, now); }
  if (!own) throw new MailError("full_no_key"); const part = m.files.find((f) => /octet-stream|pgp/i.test(f.type) && !/pgp-encrypted/i.test(f.type)) ?? m.files.find((f) => /\.(asc|pgp|gpg)$/i.test(f.name)), inline = /-----BEGIN PGP MESSAGE-----[\s\S]*?-----END PGP MESSAGE-----/.exec(m.text)?.[0], o = await openWith(/^multipart\/encrypted/.test(t) && part ? part.bytes : inline ?? part?.bytes ?? "", [own.now, ...own.old], certs, now);
  if (inline && !/^multipart\/encrypted/.test(t)) return { mail: readMail(join([utf8("Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n"), o.data])), signed: o.signed, maker: "" };
  const x = await deeper(o.data, certs, now); return o.signed.state === "none" ? x : { ...x, signed: o.signed };
}
async function signedIn(b: Uint8Array, now: number, beside?: Uint8Array): Promise<Inside> { const s = await openSigned(b, now, beside); return { mail: readMail(s.data), signed: s.signed, maker: s.by?.maker ?? "", ...(s.by ? { by: s.by.addresses } : {}) } as Inside; }
async function deeper(raw: Uint8Array, certs: Cert[], now: number): Promise<Inside> {
  const mail = readMail(raw), t = typeOf(mail); if (/^application\/(x-)?pkcs7-mime/.test(t) && mail.files[0]) return signedIn(mail.files[0].bytes, now);
  if (/^multipart\/signed/.test(t)) { const x = besideIn(raw, headerOf(mail.headers, "content-type")); if (x) { const inner = readMail(x.data); if (/pkcs7/.test(t)) return { ...await signedIn(x.sig, now, x.data), mail: { ...inner, subject: inner.subject || mail.subject } }; return { mail: { ...inner, subject: inner.subject || mail.subject }, signed: await checkBeside(x.data, x.sig, certs, now), maker: "" }; } }
  return { mail, signed: NOBODY, maker: "" };
}
/** Whether whoever signed is the one the email says it is from. */
export async function signedBy(i: Inside, from: string, keys: string[], now: number): Promise<boolean> { if (i.signed.state !== "good") return false; const a = plain(from), by = (i as Inside & { by?: string[] }).by; if (by) return by.includes(a); for (const k of keys) { try { const c = await readCert(un(k), now); if (c.fp === i.signed.fp) return addressesOf(c).includes(a); } catch { /* the next one */ } } return false; }

/** A person's keys on this device. Signing out takes them away; the code brings them back. */
export class FullKeys {
  private have: Secrets | null = null; private mine: Mine | null = null; private read: Promise<void> | null = null; private known = new Map<string, KnownKey[]>();
  constructor(private d: Drawer, private net: Ask, private now: () => number = () => Date.now()) {}
  /** Every question passes here, so that signing out empties the drawer as well. */
  ask: Ask = async (n, a) => { const r = await this.net(n, a); if (n === "me.out" && !r.error || r.error === "signed_out" && r.detail === "empty") await this.forget(); return r; };
  async forget(): Promise<void> { this.have = null; this.mine = null; this.read = null; this.known.clear(); try { await this.d.clear(); } catch { /* a browser that keeps nothing */ } }
  /** Told when the key comes to this device or leaves it, so that emails on the screen open and close with it. */
  turned: ((here: boolean) => void) | null = null;
  /** Leaves the device, but not the person's own list: another device still opens their emails. */
  async leave(): Promise<void> { const m = this.mine; await this.forget(); this.mine = m; this.turned?.(false); }
  async me(fresh = false): Promise<Answer> { if (this.mine && !fresh) return { v: this.mine }; const a = await this.net("full.me"); if (a.error) return a; this.mine = a.v as Mine; return { v: this.mine }; }
  /** The secret keys, when they lie here and still belong to the person who is signed in. */
  async secrets(): Promise<Secrets | null> {
    if (this.have) return this.have; await (this.read ??= (async () => { try { const k = await this.d.get("key") as CryptoKey | undefined, x = await this.d.get("own") as { iv: B; data: ArrayBuffer; fp: string } | undefined; if (!k || !x) return; const m = await this.me(); if (m.error) { if (m.error !== "offline") return; } else if ((m.v as Mine).key?.fp !== x.fp) return; this.have = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, k, x.data))) as Secrets; } catch { /* nothing readable lies here */ } })()); this.read = null; return this.have;
  }
  private async lay(s: Secrets, fp: string): Promise<void> { this.have = s; try { const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]), iv = rnd(12), data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, utf8(JSON.stringify(s)) as B); await this.d.clear(); await this.d.put("key", k); await this.d.put("own", { iv, data, fp }); } catch { /* it stays open until the page closes */ } this.turned?.(true); }
  /** A new key for all the person's addresses. An older one goes to the older ones. */
  async make(): Promise<Secrets> { const m = this.mine!, at = this.now(), old = await this.secrets(), first = m.addresses[0] ?? ""; return { now: await allNames(await makeOwn(m.name, first, at), m.name, m.addresses, at), old: old ? [old.now, ...old.old] : [], papers: old?.papers ?? [] }; }
  /** A key or a certificate the person brings as a file. */
  async bring(file: Uint8Array, name: string, pass: string): Promise<Secrets> {
    const m = this.mine!, at = this.now(), have = await this.secrets(); if (/\.(p12|pfx)$/i.test(name) || file[0] === 0x30) { const p = await openPaperFile(file, pass), a = (await paperOf(p)).addresses; if (!a.some((x) => m.addresses.map(plain).includes(x))) throw new MailError("key_not_theirs", m.addresses[0] ?? ""); const s = have ?? await this.make(); return { ...s, papers: [p, ...s.papers.filter((x) => x.cert !== p.cert)].slice(0, 10) }; }
    const o = await allNames(await importOwn(file, pass, at), m.name, m.addresses, at); return { now: o, old: have ? [have.now, ...have.old].filter((x) => x.parts[0]?.fp !== o.parts[0]?.fp) : [], papers: have?.papers ?? [] };
  }
  /** Gives the service the open side and the box, and keeps the key here. */
  async save(s: Secrets, code: string): Promise<Answer> { const a = await this.net("full.me.set", { pub: s.now.cert, papers: s.papers.map((p) => p.cert), box: await shutBox(s, code) }); if (a.error) return a; await this.lay(s, (a.v as { fp: string }).fp); await this.me(true); return a; }
  /** On another device: the code opens the box that lies with the service. */
  async open(code: string): Promise<Answer> { const m = await this.me(true); if (m.error) return m; const k = (m.v as Mine).key; if (!k) return { error: "full_no_key" }; const s = await openBox(k.box, code); if (!s) return { error: "full_code" }; await this.lay(s, k.fp); return { v: true }; }
  async end(): Promise<Answer> { const a = await this.net("full.me.drop"); if (!a.error) { await this.forget(); this.turned?.(false); } return a; }

  async papersOf(s: Secrets): Promise<{ name: string; ends: number }[]> { return Promise.all(s.papers.map(async (p) => { const x = await paperOf(p); return { name: x.maker || x.name, ends: x.until }; })); }
  /** The keys of other people. What was asked for once is remembered for a while. */
  async of(box: string, to: string[], fresh = false): Promise<Record<string, KnownKey[]>> { const l = [...new Set(to.map(plain))], need = l.filter((x) => fresh || !this.known.has(x)); if (need.length) { const a = await this.net("full.keys", { box, to: need }); if (!a.error) for (const [x, k] of Object.entries(a.v as Record<string, KnownKey[]>)) this.known.set(x, k); } return Object.fromEntries(l.map((x) => [x, this.known.get(x) ?? []])); }
  unknow(address: string): void { this.known.delete(plain(address)); }
}
/** Which standard all of them can open, or who has no key at all. The writer's own certificate decides whether the second one is possible. */
export function wayFor(keys: Record<string, KnownKey[]>, papers: boolean, now: number): { kind: KeyKind | null; lack: string[] } {
  const all = Object.keys(keys), good = (a: string, k: KeyKind): boolean => keys[a]!.some((x) => x.kind === k && (!x.ends || x.ends > now)), lackOf = (k: KeyKind): string[] => all.filter((a) => !good(a, k)); const p = lackOf("pgp"); if (!p.length) return { kind: "pgp", lack: [] }; const s = lackOf("smime"); if (papers && !s.length) return { kind: "smime", lack: [] }; return { kind: null, lack: p.filter((a) => !papers || s.includes(a)).length ? p.filter((a) => !papers || s.includes(a)) : p };
}
