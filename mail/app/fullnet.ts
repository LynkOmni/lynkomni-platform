/** The full lock on its way between the screens and the server: a draft is locked before it is saved, an email before it is sent, and what came is opened here. Nothing of it goes to the server in the clear, not even a file that was only just chosen. */
import { base64, join, unbase64, utf8 } from "../src/bytes.js"; import { clean, escapeText } from "../src/clean.js"; import { armor, certOf, lockFor, openWith, readCert, type B } from "../src/pgp.js"; import { seeInto } from "../src/see.js"; import { doubtsIn } from "../src/unsafe.js"; import { domainOf, plain } from "../src/address.js"; import type { Draft as Whole } from "../src/build.js";
import { openMail, sealMail, signedBy, wayFor, type FullKeys, type Inside, type Secrets } from "./fullkeys.js"; import { namedPictures, shownPictures } from "./pieces.js"; import type { Answer, Ask, Draft, FileChip, FullSeen } from "./door.js"; import type { KeyKind, KnownKey } from "../src/keys.js";
export interface FullHost { keys: FullKeys; ask: Ask; /** The bytes behind an address of our own server. */ get(href: string): Promise<Uint8Array | null>; put(path: string, b: Blob): Promise<Answer>; /** The subject everybody may read. */ outer: string; file(box: string, key: string): string; kind(f: { name: string; type: string }): FileChip["kind"]; plain(html: string): string }
/** All files together: locked they grow by more than half, and other mail services take 25 MB at most. */
export const FULL_MOST = 12 * 1024 * 1024;
interface Kept { subject: string; html: string; sign?: string; files: { name: string; type: string; cid?: string; data: string }[] }
/** What an opened email shows instead of its shell. */
export interface Unshut { subject: string; html: string; designed: boolean; files: FileChip[]; full: FullSeen }
const LOCAL = "local:", isLocal = (f: FileChip): boolean => !!f.link?.startsWith(LOCAL), bytesOf = async (b: Blob): Promise<B> => new Uint8Array(await b.arrayBuffer()), dataUrl = (type: string, b: Uint8Array): string => /^image\/(png|jpe?g|gif|webp|avif|bmp)$/i.test(type) ? `data:${type.toLowerCase()};base64,${base64(b)}` : "", codeOf = (e: unknown): Answer => ({ error: (e as { code?: string }).code ?? "pgp_broken", detail: (e as { detail?: string }).detail ?? "" });
const SHELL = { pgp: "multipart/encrypted", smime: "application/pkcs7-mime; smime-type=enveloped-data" };

export class FullNet {
  private here = new Map<string, Blob>(); private n = 0; private read_ = new Map<string, Unshut>(); private urls: string[] = [];
  constructor(private h: FullHost) {}
  get keys(): FullKeys { return this.h.keys; }
  /** A file stays on this device until the email is locked. */
  keep(b: Blob): string { const k = `${LOCAL}${++this.n}`; this.here.set(k, b); return k; }
  room(d: Draft): number { return FULL_MOST - d.files.filter((f) => !f.going).reduce((n, f) => n + f.size, 0); }
  /** The lock was chosen with files there already: they come back to this device and the server's copies are no part of the email any more. */
  async take(d: Draft, box: string): Promise<Answer> { if (d.files.some((f) => /^https?:/.test(f.link ?? ""))) return { error: "full_links" }; if (this.room(d) < 0) return { error: "full_large" }; for (const f of d.files) if (f.link && !isLocal(f)) { const b = await this.h.get(/^(\/|blob:)/.test(f.link) ? f.link : this.h.file(box, f.link)); if (!b) return { error: "file_unknown" }; f.link = this.keep(new Blob([b as B], { type: f.type ?? "" })); } return { v: true }; }
  /** The lock was taken off again: the files go up like those of any other email. */
  async give(d: Draft, box: string): Promise<Answer> { for (const f of d.files) if (isLocal(f)) { const a = await this.h.put(`upload?box=${encodeURIComponent(box)}`, this.here.get(f.link!)!); if (a.error) return a; f.link = (a.v as { key: string }).key; } return { v: true }; }
  /** Whether everybody can open it, with which standard, and who has no key yet. */
  async way(d: Draft, box: string, fresh = false): Promise<{ kind: KeyKind | null; lack: string[]; keys: Record<string, KnownKey[]> }> { const own = await this.h.keys.secrets(), keys = await this.h.keys.of(box, [...d.to, ...d.cc, ...d.bcc], fresh); return { ...wayFor(keys, !!own?.papers.length, Date.now()), keys }; }
  private async signature(d: Draft, box: string, from: string): Promise<string> {
    const a = await this.h.ask("signatures.look", { box, address: from }), v = a.v as { firm: string | null; fresh: string; answer: string; all: { id: string; html: string }[] } | undefined; if (!v) return ""; const id = d.sign ?? (d.reply ? v.answer : v.fresh), html = v.firm ?? v.all.find((s) => s.id === id)?.html ?? ""; return html ? `<div>${clean(html, { pictures: "ask" }).html}</div>` : "";
  }
  /** Locks a draft for oneself, or an email for everybody it goes to. */
  async shut(d: Draft, x: { box: string; from: { name: string; address: string }; name(a: string): string; final: boolean; parts(html: string): { own: string; quote: string } }): Promise<Answer> {
    const s = await this.h.keys.secrets(), now = Date.now(); if (!s) return { error: "full_no_key" }; let kind: KeyKind = "pgp", out: B;
    try {
      const files = await Promise.all(d.files.filter((f) => isLocal(f) && (!f.cid || d.html.includes(`data-cid="${f.cid}"`))).map(async (f) => ({ name: f.name, type: f.type || "application/octet-stream", ...(f.cid ? { cid: f.cid } : {}), bytes: await bytesOf(this.here.get(f.link!)!) })));
      if (!x.final) out = utf8(armor("MESSAGE", await lockFor(utf8(JSON.stringify({ subject: d.subject, html: namedPictures(d.html), ...(d.sign === undefined ? {} : { sign: d.sign }), files: files.map(({ bytes, ...f }) => ({ ...f, data: base64(bytes) })) } satisfies Kept)), [await readCert(certOf(s.now), now)], s.now, now))) as B;
      else {
        const w = await this.way(d, x.box); if (!w.kind) return { error: "full_lack", detail: w.lack.join(", ") }; kind = w.kind; const key = (a: string): string => w.keys[plain(a)]!.find((k) => k.kind === kind)!.key, { own, quote } = x.parts(d.html), html = `${namedPictures(own)}${await this.signature(d, x.box, x.from.address)}${quote}`, people = (l: string[]): Whole["to"] => l.map((address) => ({ name: x.name(address), address }));
        out = await sealMail(kind, { from: x.from, to: people(d.to), cc: people(d.cc), subject: d.subject, text: this.h.plain(html), html, date: now, mid: `${crypto.randomUUID()}@${domainOf(x.from.address)}`, files }, [...d.to, ...d.cc].map(key), d.bcc.map(key), s, now);
      }
    } catch (e) { return codeOf(e); }
    const a = await this.h.put(`upload?box=${encodeURIComponent(x.box)}`, new Blob([out], { type: "application/octet-stream" })); return a.error ? a : { v: { key: (a.v as { key: string }).key, size: out.length, kind } };
  }
  /** A locked draft, or an email that was called back, is opened to be written on. */
  async reopen(d: Draft, kind: KeyKind, href: string): Promise<Answer> {
    const s = await this.h.keys.secrets(); if (!s) return { error: "full_no_key" }; const b = await this.h.get(href); if (!b) return { error: "offline" };
    try {
      let k: Kept | null = null; if (kind === "pgp") { const o = await openWith(b, [s.now, ...s.old], [], Date.now()); if (o.data[0] === 0x7b) k = JSON.parse(new TextDecoder().decode(o.data)) as Kept; }
      if (!k) { const m = (await openMail(shell(kind, b), s, [], Date.now())).mail; k = { subject: m.subject, html: m.html || `<p>${escapeText(m.text).replace(/\r?\n/g, "<br>")}</p>`, sign: "", files: m.files.map((f) => ({ name: f.name, type: f.type, ...(f.cid ? { cid: f.cid } : {}), data: base64(f.bytes) })) }; }
      const pics = new Map<string, string>(); d.files = k.files.map((f) => { const x = unbase64(utf8(f.data)) as B; if (f.cid) pics.set(f.cid, dataUrl(f.type, x)); return { name: f.name, type: f.type, size: x.length, kind: this.h.kind(f), link: this.keep(new Blob([x], { type: f.type })), ...(f.cid ? { cid: f.cid } : {}) }; });
      d.subject = k.subject; d.html = shownPictures(clean(k.html, { pictures: "ask", inside: (c) => `cid:${c}`, keepCid: true }).html, (c) => pics.get(c) ?? ""); if (k.sign !== undefined) d.sign = k.sign; delete d.sealed; return { v: true };
    } catch (e) { return codeOf(e); }
  }
  /** Opens an email that came. The picture of it stays in the page only as long as the page is open. */
  async open(id: string, kind: KeyKind, href: string, from: string, box: string): Promise<Unshut> {
    const had = this.read_.get(id); if (had) return { ...had, full: { ...had.full, ...await this.known(had.full, from, box) } }; const none = (state: FullSeen["state"], why = ""): Unshut => ({ subject: "", html: "", designed: false, files: [], full: { kind, state, signed: "none", fp: "", sure: false, maker: "", ...(why ? { why } : {}) } }), s: Secrets | null = await this.h.keys.secrets(); const raw = await this.h.get(href); if (!raw) return none("cant", "offline");
    let i: Inside; const keys = (await this.h.keys.of(box, [from]))[plain(from)] ?? []; try { i = await openMail(raw, s, keys.filter((k) => k.kind === "pgp").map((k) => k.key), Date.now()); } catch (e) { const c = codeOf(e).error!; return none(c === "full_no_key" ? "shut" : c === "pgp_not_for_you" || c === "cms_no_key" ? "not_mine" : "cant", c); }
    const m = i.mail, c = clean(m.html || `<div>${escapeText(m.text).replace(/\r?\n/g, "<br>")}</div>`, { pictures: "ask", inside: (cid) => { const f = m.files.find((x) => x.cid === cid); return f ? dataUrl(f.type, f.bytes) || null : null; } }), used = new Set(m.files.filter((f) => f.cid && m.html.includes(`cid:${f.cid}`)).map((f) => f.path)), lie = c.false_links[0], own = s && i.signed.fp && i.signed.fp === (await readCert(certOf(s.now), Date.now())).fp, good = i.signed.state === "good", right = own || await signedBy(i, from, keys.map((k) => k.key), Date.now());
    const full: FullSeen = { kind, state: "open", signed: own ? "own" : good && !right ? "other" : i.signed.state, fp: i.signed.fp, sure: false, maker: i.maker, hidden: c.pictures.length };
    const out: Unshut = { subject: m.subject, html: `${lie ? `<i hidden data-says="${escapeText(lie.shown).replace(/"/g, "&quot;")}" data-goes="${escapeText(lie.real).replace(/"/g, "&quot;")}"></i>` : ""}${c.html}`, designed: !!m.html, files: m.files.filter((f) => !used.has(f.path) && !/^application\/(pgp|pkcs7)-signature$/i.test(f.type)).map((f) => { const link = URL.createObjectURL(new Blob([f.bytes as B], { type: /^(image\/(png|jpeg|gif|webp)|audio\/|video\/)/i.test(f.type) ? f.type : "application/octet-stream" })); this.urls.push(link); return { name: f.name, size: f.size, type: f.type, kind: this.h.kind(f), link }; }), full }; this.read_.set(id, out); return { ...out, full: { ...full, ...await this.known(full, from, box) } };
  }
  /** Whether the number was compared with its owner, and whether the key is another than before. */
  private async known(f: FullSeen, from: string, box: string): Promise<Partial<FullSeen>> { if (f.signed !== "good") return {}; const k = ((await this.h.keys.of(box, [from]))[plain(from)] ?? []).find((x) => x.fp === f.fp); return { sure: !!k?.sure, changed: !!k?.was }; }
  /** Looks into a file on this device, without sending it anywhere. */
  async look(f: FileChip): Promise<Answer> { try { const b = await this.h.get(f.link!); if (!b) return { error: "file_unknown" }; const doubts = await doubtsIn(b, f.name, f.type ?? ""); return { v: { ...await seeInto(b, f.name, f.type ?? ""), ...(doubts.length ? { doubts, clean: false, held: false } : {}) } }; } catch (e) { return codeOf(e); } }
  /** After signing out nothing opened stays in the page. */
  clear(): void { for (const u of this.urls) URL.revokeObjectURL(u); this.urls = []; this.read_.clear(); this.here.clear(); }
  /** The key left this device: what it opened closes again. Files of an email in writing stay. */
  shutAll(): void { for (const x of this.read_.values()) for (const f of x.files) if (f.link?.startsWith("blob:")) URL.revokeObjectURL(f.link); this.read_.clear(); }
  again(id: string): void { this.read_.delete(id); }
}
const shell = (kind: KeyKind, b: Uint8Array): Uint8Array => kind === "pgp" ? join([utf8("Content-Type: application/octet-stream; name=\"encrypted.asc\"\r\nContent-Disposition: attachment; filename=\"encrypted.asc\"\r\n\r\n"), b]) : utf8(`Content-Type: ${SHELL.smime}; name="smime.p7m"\r\nContent-Transfer-Encoding: base64\r\n\r\n${base64(b, true)}`);
