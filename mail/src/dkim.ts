/** The seal on an email (DKIM, RFC 6376 and 8463): we sign what we send, and check the seal on what arrives. A sealed email cannot be
 * changed on its way, and nobody else can seal in our name. */
import { base64, fromLatin, latin, unbase64, utf8 } from "./bytes.js";
import { asciiDomain } from "./address.js";
import { NotNow, type Dns } from "./dns.js";

const bytesOf = (s: string): Uint8Array<ArrayBuffer> => fromLatin(s) as Uint8Array<ArrayBuffer>;
/** The top of an email in its fields, as they were written, and where the body begins. */
export function parts(raw: Uint8Array): { fields: { name: string; whole: string }[]; body: Uint8Array } {
  let end = raw.length, body = raw.length;
  for (let i = raw.indexOf(10); i >= 0; i = raw.indexOf(10, i + 1)) { if (raw[i + 1] === 13 && raw[i + 2] === 10) { end = i + 1; body = i + 3; break; } if (raw[i + 1] === 10) { end = i + 1; body = i + 2; break; } if (i > 2_000_000) break; }
  const fields: { name: string; whole: string }[] = [];
  for (const l of latin(raw, 0, end).split("\n")) { if (!l) continue; const line = l.endsWith("\r") ? l : l + "\r"; if (/^[ \t]/.test(line) && fields.length) fields[fields.length - 1]!.whole += line + "\n"; else fields.push({ name: line.slice(0, line.indexOf(":")).trim().toLowerCase(), whole: line + "\n" }); }
  return { fields, body: raw.subarray(body) };
}
export type Canon = "simple" | "relaxed";
export function canonField(whole: string, how: Canon): string {
  if (how === "simple") return whole; const c = whole.indexOf(":");
  return `${whole.slice(0, c).trim().toLowerCase()}:${whole.slice(c + 1).replace(/\r?\n/g, "").replace(/[ \t]+/g, " ").trim()}\r\n`;
}
/** Every step walks once over the text, so an email made of spaces costs no more than its length. */
export function canonBody(body: Uint8Array, how: Canon): Uint8Array<ArrayBuffer> {
  let s = latin(body); if (how === "relaxed") s = s.replace(/[ \t]+/g, " ").replace(/ \r\n/g, "\r\n").replace(/ $/, "");
  let n = s.length; while (n >= 4 && s.startsWith("\r\n\r\n", n - 4)) n -= 2; s = s.slice(0, n);
  if (s === "\r\n" || s === "") return bytesOf(how === "simple" ? "\r\n" : ""); return bytesOf(s.endsWith("\r\n") ? s : s + "\r\n");
}
export type Alg = "rsa-sha256" | "ed25519-sha256";
export interface Seal { domain: string; selector: string; alg: Alg; key: CryptoKey }
const how = (a: Alg): AlgorithmIdentifier | RsaHashedImportParams => a === "rsa-sha256" ? { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } : { name: "Ed25519" };
const hash = async (b: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await crypto.subtle.digest("SHA-256", b));
/** From, and what a reader sees, are named once more than they are there: then nobody can add a second one on the way. */
const SEALED = ["from", "from", "to", "to", "cc", "cc", "subject", "subject", "date", "date", "message-id", "message-id", "reply-to", "reply-to", "in-reply-to", "references", "mime-version", "content-type", "content-transfer-encoding", "auto-submitted", "list-unsubscribe", "list-unsubscribe-post"];

/** A new pair of keys. The private one stays with us; `record` is what goes in the domain's records under `selector._domainkey`. */
export async function newSeal(domain: string, selector: string, alg: Alg = "rsa-sha256"): Promise<{ seal: Seal; record: string; secret: string }> {
  const rsa: RsaHashedKeyGenParams = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
  const pair = (alg === "rsa-sha256" ? await crypto.subtle.generateKey(rsa, true, ["sign", "verify"]) : await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey(alg === "rsa-sha256" ? "spki" : "raw", pair.publicKey)), sec = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  return { seal: { domain: asciiDomain(domain), selector, alg, key: pair.privateKey }, record: `v=DKIM1; k=${alg === "rsa-sha256" ? "rsa" : "ed25519"}; p=${base64(pub)}`, secret: base64(sec) };
}
export async function openSeal(domain: string, selector: string, alg: Alg, secret: string): Promise<Seal> { return { domain: asciiDomain(domain), selector, alg, key: await crypto.subtle.importKey("pkcs8", unbase64(utf8(secret)) as Uint8Array<ArrayBuffer>, how(alg), false, ["sign"]) }; }

/** What the seal covers: the named fields, taken from the bottom up, and the seal's own field with an empty b=. */
function covered(fields: { name: string; whole: string }[], names: string[], own: string, c: Canon): Uint8Array<ArrayBuffer> {
  const left = new Map<string, string[]>(); for (const f of fields) left.set(f.name, [...(left.get(f.name) ?? []), f.whole]);
  let s = ""; for (const n of names) { const w = left.get(n)?.pop(); if (w !== undefined) s += canonField(w, c); }
  return bytesOf(s + canonField(own, c).replace(/\r\n$/, ""));
}
export async function sign(raw: Uint8Array, seals: Seal[], at: number): Promise<Uint8Array> {
  const { fields, body } = parts(raw), bh = base64(await hash(canonBody(body, "relaxed"))); let top = "";
  for (const s of seals) {
    const own = `DKIM-Signature: v=1; a=${s.alg}; c=relaxed/relaxed; d=${s.domain}; s=${s.selector};\r\n t=${Math.floor(at / 1000)}; h=${SEALED.join(":").replace(/(.{40,60}:)(?=.)/g, "$1\r\n  ")};\r\n bh=${bh};\r\n b=`;
    const what = covered(fields, SEALED, own + "\r\n", "relaxed"), b = base64(new Uint8Array(await crypto.subtle.sign(how(s.alg) as AlgorithmIdentifier, s.key, s.alg === "rsa-sha256" ? what : await hash(what))));
    top += own + (b.match(/.{1,70}/g) ?? []).join("\r\n  ") + "\r\n";
  }
  const out = new Uint8Array(top.length + raw.length); out.set(bytesOf(top)); out.set(raw, top.length); return out;
}
export const tags = (s: string): Map<string, string> => { const m = new Map<string, string>(); for (const t of s.split(";")) { const i = t.indexOf("="); if (i > 0) { const k = t.slice(0, i).trim(); if (!m.has(k)) m.set(k, t.slice(i + 1).trim()); } } return m; };
export interface Checked { domain: string; ok: boolean; why: string }
const no = (domain: string, why: string): Checked => ({ domain, ok: false, why });
/** Checks every seal on an email (the first eight). `again` is true when the answer could not be found just now. */
export async function checkSeals(raw: Uint8Array, dns: Dns, at: number): Promise<{ seals: Checked[]; again: boolean }> {
  const { fields, body } = parts(raw), seals: Checked[] = [], bodies = new Map<Canon, string>(); let again = false;
  for (const f of fields.filter((x) => x.name === "dkim-signature").slice(0, 8)) {
    const t = tags(f.whole.slice(f.whole.indexOf(":") + 1).replace(/\r?\n/g, "")), flat = (k: string): string => (t.get(k) ?? "").replace(/\s+/g, ""), d = asciiDomain(flat("d")), sel = flat("s"), alg = flat("a").toLowerCase() as Alg;
    try {
      if (flat("v") !== "1" || !d || !/^[a-z0-9_.-]{1,200}$/i.test(sel) || !t.get("b") || !t.get("bh")) { seals.push(no(d, "written_wrong")); continue; }
      if (alg !== "rsa-sha256" && alg !== "ed25519-sha256") { seals.push(no(d, "too_old")); continue; }
      const names = flat("h").toLowerCase().split(":"), who = asciiDomain(flat("i").split("@").pop() || d); if (!names.includes("from")) { seals.push(no(d, "from_not_sealed")); continue; }
      if (who !== d && !who.endsWith("." + d)) { seals.push(no(d, "written_wrong")); continue; }
      if (t.has("x") && Number(flat("x")) * 1000 < at) { seals.push(no(d, "too_late")); continue; }
      const [ch, cb = "simple"] = (flat("c") || "simple/simple").toLowerCase().split("/") as [Canon, Canon?]; if (![ch, cb].every((c) => c === "simple" || c === "relaxed")) { seals.push(no(d, "written_wrong")); continue; }
      const full = bodies.get(cb) ?? base64(await hash(canonBody(body, cb))); bodies.set(cb, full);
      if (full !== flat("bh")) { seals.push(no(d, t.has("l") ? "body_added" : "body_changed")); continue; }          // l= would let anyone add words below: only a whole body counts
      const rec = tags((await dns.txt(`${sel}._domainkey.${d}`)).find((r) => /(^|;)\s*p\s*=/.test(r)) ?? ""), p = (rec.get("p") ?? "").replace(/\s+/g, ""), k = rec.get("k") ?? "rsa";
      if (!rec.has("p")) { seals.push(no(d, "no_key")); continue; } if (!p) { seals.push(no(d, "key_withdrawn")); continue; }
      if ((k === "rsa") !== (alg === "rsa-sha256") || (rec.has("h") && !rec.get("h")!.split(":").some((x) => x.trim() === "sha256"))) { seals.push(no(d, "key_wrong")); continue; }
      const pub = unbase64(utf8(p)) as Uint8Array<ArrayBuffer>, key = await crypto.subtle.importKey(k === "rsa" ? "spki" : "raw", pub, how(alg), false, ["verify"]);
      if (k === "rsa" && ((key.algorithm as RsaHashedKeyAlgorithm).modulusLength ?? 0) < 1024) { seals.push(no(d, "key_weak")); continue; }
      const own = f.whole.replace(/((?:^|[:;])\s*b\s*=)[^;]*/, (x, a: string) => a + (/\r\n$/.test(x) ? "\r\n" : "")), i = fields.indexOf(f), what = covered(fields.filter((_x, n) => n !== i), names, own, ch);
      const ok = await crypto.subtle.verify(how(alg) as AlgorithmIdentifier, key, unbase64(utf8(flat("b"))) as Uint8Array<ArrayBuffer>, alg === "rsa-sha256" ? what : await hash(what));
      seals.push(ok ? { domain: d, ok: true, why: "" } : no(d, "seal_broken"));
    } catch (e) { if (e instanceof NotNow) again = true; seals.push(no(d, e instanceof NotNow ? "no_answer" : "key_wrong")); }
  }
  return { seals, again };
}
