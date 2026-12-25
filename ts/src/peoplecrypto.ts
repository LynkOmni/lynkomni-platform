/** The seal of LynkChat for people (CHAT step 2; rules in catalog/people-chats.v1.json): the published X3DH key agreement and Double Ratchet
 *  over P-256, HKDF-SHA-256 and AES-256-GCM, all done by the device's own Web Crypto, and sender keys for groups. Nothing here is invented and
 *  nothing here is opened to real people before the outside cryptography review. A failed opening changes nothing and says nothing about why. */
const pzS = (): SubtleCrypto => globalThis.crypto.subtle;
type PzB = Uint8Array<ArrayBuffer>;
const PZ_EC = { name: "ECDH", namedCurve: "P-256" } as const, PZ_SIG = { name: "ECDSA", namedCurve: "P-256" } as const, PZ_SIGN = { name: "ECDSA", hash: "SHA-256" } as const;
export const PZ_MAX_SKIP = 1000;
const pzText = new TextEncoder(), pzRead = new TextDecoder("utf-8", { fatal: true });
export const pzB64 = (b: Uint8Array): string => { let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
export const pzBytes = (s: string): PzB => { const t = atob(s), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; };
const pzJoin = (...p: Uint8Array[]): PzB => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

async function pzHkdf(ikm: Uint8Array, salt: Uint8Array, info: string, bytes: number): Promise<PzB> {
  const k = await pzS().importKey("raw", ikm as PzB, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await pzS().deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as PzB, info: pzText.encode(info) }, k, bytes * 8));
}
async function pzMac(key: Uint8Array, byte: number): Promise<PzB> { const k = await pzS().importKey("raw", key as PzB, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return new Uint8Array(await pzS().sign("HMAC", k, Uint8Array.of(byte))); }
const pzPub = async (k: CryptoKey): Promise<string> => pzB64(new Uint8Array(await pzS().exportKey("raw", k)));
const pzIn = (s: string): Promise<CryptoKey> => pzS().importKey("raw", pzBytes(s), PZ_EC, true, []);
const pzDh = async (mine: CryptoKey, theirs: string): Promise<PzB> => new Uint8Array(await pzS().deriveBits({ name: "ECDH", public: await pzIn(theirs) }, mine, 256));
export interface PzPair { priv: CryptoKey; pub: string }
/** A key whose secret half can never leave this device's Web Crypto. */
export async function pzPair(): Promise<PzPair> { const k = await pzS().generateKey(PZ_EC, false, ["deriveBits"]); return { priv: k.privateKey, pub: await pzPub(k.publicKey) }; }

// ---- who a device is: its lasting key, a signed key and a stock of one-time keys ----------------------------------------------------
export interface PzBundle { ik: string; sign: string; spk: string; sig: string; opk: { id: number; pub: string } | null }
export interface PzSelf { ik: PzPair; signer: CryptoKey; sign: string; spk: PzPair; sig: string; once: Map<number, PzPair> }
export async function pzSelf(stock = 100): Promise<PzSelf> {
  const ik = await pzPair(), s = await pzS().generateKey(PZ_SIG, false, ["sign", "verify"]), spk = await pzPair(), sign = await pzPub(s.publicKey), once = new Map<number, PzPair>();
  for (let i = 1; i <= stock; i++) once.set(i, await pzPair());
  return { ik, signer: s.privateKey, sign, spk, sig: pzB64(new Uint8Array(await pzS().sign(PZ_SIGN, s.privateKey, pzJoin(pzBytes(ik.pub), pzBytes(spk.pub))))), once };
}
export const pzBundle = (s: PzSelf, once: number | null): PzBundle => { const o = once === null ? undefined : s.once.get(once); return { ik: s.ik.pub, sign: s.sign, spk: s.spk.pub, sig: s.sig, opk: o ? { id: once!, pub: o.pub } : null }; };
async function pzVerify(pub: string, sig: string, data: Uint8Array): Promise<boolean> { const k = await pzS().importKey("raw", pzBytes(pub), PZ_SIG, false, ["verify"]); return pzS().verify(PZ_SIGN, k, pzBytes(sig), data as PzB); }

// ---- the Double Ratchet between two devices -----------------------------------------------------------------------------------------
export interface PzHead { dh: string; pn: number; n: number }
export interface PzSealed { head: PzHead; body: string; first?: { ik: string; sign: string; ek: string; opk: number | null } }
export interface PzSession { ad: Uint8Array; root: Uint8Array; mine: PzPair; theirs: string | null; send: Uint8Array | null; recv: Uint8Array | null; ns: number; nr: number; pn: number; skipped: Map<string, Uint8Array>; /** sent along until the other side has answered */ first: PzSealed["first"] | null; peer: string }
const pzRoot = async (root: Uint8Array, dh: Uint8Array): Promise<[PzB, PzB]> => { const o = await pzHkdf(dh, root, "lynkomni people-v1 root", 64); return [o.slice(0, 32), o.slice(32)]; };
const pzStep = async (chain: Uint8Array): Promise<[PzB, PzB]> => [await pzMac(chain, 2), await pzMac(chain, 1)];
async function pzAead(mk: Uint8Array, ad: Uint8Array): Promise<{ key: CryptoKey; opt: AesGcmParams }> { const o = await pzHkdf(mk, new Uint8Array(32), "lynkomni people-v1 message", 44); return { key: await pzS().importKey("raw", o.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]), opt: { name: "AES-GCM", iv: o.slice(32), additionalData: ad as PzB } }; }
const pzHeadAd = (ad: Uint8Array, h: PzHead): PzB => pzJoin(ad, pzText.encode(`|${h.dh}|${h.pn}|${h.n}`));
/** Lengths say a lot, so every text is filled up to the next step before it is sealed. */
const pzPad = (t: string): PzB => { const b = pzText.encode(t), o = new Uint8Array(Math.ceil((b.length + 1) / 160) * 160); o.set(b); o[b.length] = 128; return o; };
const pzUnpad = (b: Uint8Array): string => { let i = b.length - 1; while (i >= 0 && b[i] === 0) i--; if (b[i] !== 128) throw new Error("pad"); return pzRead.decode(b.slice(0, i)); };

async function pzSecret(dhs: Uint8Array[]): Promise<PzB> { return pzHkdf(pzJoin(new Uint8Array(32).fill(255), ...dhs), new Uint8Array(32), "lynkomni people-v1 agreement", 32); }
/** Starts a session from the other device's published keys; refused when their signature does not fit. */
export async function pzStart(me: PzSelf, b: PzBundle): Promise<PzSession | null> {
  if (!(await pzVerify(b.sign, b.sig, pzJoin(pzBytes(b.ik), pzBytes(b.spk))).catch(() => false))) return null;
  const ek = await pzPair(), sk = await pzSecret([await pzDh(me.ik.priv, b.spk), await pzDh(ek.priv, b.ik), await pzDh(ek.priv, b.spk), ...(b.opk ? [await pzDh(ek.priv, b.opk.pub)] : [])]);
  const mine = await pzPair(), [root, send] = await pzRoot(sk, await pzDh(mine.priv, b.spk));
  return { ad: pzJoin(pzBytes(me.ik.pub), pzBytes(b.ik)), root, mine, theirs: b.spk, send, recv: null, ns: 0, nr: 0, pn: 0, skipped: new Map(), first: { ik: me.ik.pub, sign: me.sign, ek: ek.pub, opk: b.opk?.id ?? null }, peer: b.ik };
}
/** Answers a first message. A one-time key is used once and then gone for good. */
export async function pzAnswer(me: PzSelf, m: PzSealed): Promise<{ session: PzSession; text: string } | null> {
  const f = m.first; if (!f) return null; const o = f.opk === null ? undefined : me.once.get(f.opk); if (f.opk !== null && !o) return null;
  try {
    const sk = await pzSecret([await pzDh(me.spk.priv, f.ik), await pzDh(me.ik.priv, f.ek), await pzDh(me.spk.priv, f.ek), ...(o ? [await pzDh(o.priv, f.ek)] : [])]);
    const s: PzSession = { ad: pzJoin(pzBytes(f.ik), pzBytes(me.ik.pub)), root: sk, mine: me.spk, theirs: null, send: null, recv: null, ns: 0, nr: 0, pn: 0, skipped: new Map(), first: null, peer: f.ik };
    const text = await pzOpen(s, m); if (text === null) return null; if (f.opk !== null) me.once.delete(f.opk); return { session: s, text };
  } catch { return null; }
}
export async function pzSeal(s: PzSession, text: string): Promise<PzSealed> {
  if (!s.send) throw new Error("no chain"); const [next, mk] = await pzStep(s.send), head = { dh: s.mine.pub, pn: s.pn, n: s.ns }; s.send = next; s.ns += 1;
  const { key, opt } = await pzAead(mk, pzHeadAd(s.ad, head)); return { head, body: pzB64(new Uint8Array(await pzS().encrypt(opt, key, pzPad(text)))), ...(s.first ? { first: s.first } : {}) };
}
/** Opens one message, whatever order it came in; null when it is not for this session, was changed, or came before. */
export async function pzOpen(s: PzSession, m: PzSealed): Promise<string | null> {
  const w: PzSession = { ...s, skipped: new Map(s.skipped) }, h = m.head;
  const read = async (mk: Uint8Array): Promise<string> => { const { key, opt } = await pzAead(mk, pzHeadAd(s.ad, h)); return pzUnpad(new Uint8Array(await pzS().decrypt(opt, key, pzBytes(m.body)))); };
  const upTo = async (n: number): Promise<void> => {
    if (n - w.nr > PZ_MAX_SKIP) throw new Error("far"); if (!w.recv) return;
    while (w.nr < n) { const [next, mk] = await pzStep(w.recv); w.skipped.set(`${w.theirs}|${w.nr}`, mk); w.recv = next; w.nr += 1; while (w.skipped.size > PZ_MAX_SKIP) w.skipped.delete(w.skipped.keys().next().value!); }
  };
  try {
    if (![h.pn, h.n].every((x) => Number.isSafeInteger(x) && x >= 0)) return null;
    const k = `${h.dh}|${h.n}`, kept = w.skipped.get(k); let text: string;
    if (kept) { text = await read(kept); w.skipped.delete(k); }
    else {
      if (h.dh !== w.theirs) {
        await upTo(h.pn); w.pn = w.ns; w.ns = 0; w.nr = 0; w.theirs = h.dh; [w.root, w.recv] = await pzRoot(w.root, await pzDh(w.mine.priv, h.dh));
        w.mine = await pzPair(); [w.root, w.send] = await pzRoot(w.root, await pzDh(w.mine.priv, h.dh));
      }
      if (h.n < w.nr) return null; await upTo(h.n); const [next, mk] = await pzStep(w.recv!); w.recv = next; w.nr += 1; text = await read(mk);
    }
    w.first = null; Object.assign(s, w); return text;
  } catch { return null; }
}

// ---- groups: each person's own sender key, handed to the others inside their sealed chats -------------------------------------------
export interface PzSender { id: string; chain: Uint8Array; n: number; sign: string; signer: CryptoKey | null; skipped: Map<number, Uint8Array> }
export interface PzGroupSealed { key: string; n: number; body: string; sig: string }
export async function pzSender(): Promise<PzSender> { const k = await pzS().generateKey(PZ_SIG, false, ["sign", "verify"]), r = globalThis.crypto.getRandomValues(new Uint8Array(48)); return { id: pzB64(r.slice(32)), chain: r.slice(0, 32), n: 0, sign: await pzPub(k.publicKey), signer: k.privateKey, skipped: new Map() }; }
/** What the others get to read from now on: never anything written before. */
export const pzShare = (k: PzSender): string => JSON.stringify({ id: k.id, chain: pzB64(k.chain), n: k.n, sign: k.sign });
export function pzTake(s: string): PzSender | null { try { const x = JSON.parse(s) as { id: string; chain: string; n: number; sign: string }, chain = pzBytes(x.chain); return typeof x.id === "string" && chain.length === 32 && Number.isSafeInteger(x.n) && x.n >= 0 && typeof x.sign === "string" ? { id: x.id, chain, n: x.n, sign: x.sign, signer: null, skipped: new Map() } : null; } catch { return null; } }
const pzGroupAd = (group: string, key: string, n: number): PzB => pzText.encode(`lynkomni people-v1 group|${group}|${key}|${n}`);
export async function pzSealGroup(k: PzSender, group: string, text: string): Promise<PzGroupSealed> {
  if (!k.signer) throw new Error("not mine"); const [next, mk] = await pzStep(k.chain), n = k.n; k.chain = next; k.n += 1; const ad = pzGroupAd(group, k.id, n), { key, opt } = await pzAead(mk, ad), body = new Uint8Array(await pzS().encrypt(opt, key, pzPad(text)));
  return { key: k.id, n, body: pzB64(body), sig: pzB64(new Uint8Array(await pzS().sign(PZ_SIGN, k.signer, pzJoin(ad, body)))) };
}
export async function pzOpenGroup(k: PzSender, group: string, m: PzGroupSealed): Promise<string | null> {
  try {
    if (m.key !== k.id || !Number.isSafeInteger(m.n) || m.n < 0 || m.n - k.n > PZ_MAX_SKIP) return null; const ad = pzGroupAd(group, k.id, m.n), body = pzBytes(m.body); if (!(await pzVerify(k.sign, m.sig, pzJoin(ad, body)))) return null;
    let chain = k.chain, n = k.n; const skipped = new Map(k.skipped); let mk = skipped.get(m.n);
    if (m.n < n && !mk) return null; if (mk) skipped.delete(m.n); else { for (;;) { const [next, one] = await pzStep(chain); chain = next; n += 1; if (n - 1 === m.n) { mk = one; break; } skipped.set(n - 1, one); } while (skipped.size > PZ_MAX_SKIP) skipped.delete(skipped.keys().next().value!); }
    const { key, opt } = await pzAead(mk!, ad), text = pzUnpad(new Uint8Array(await pzS().decrypt(opt, key, body))); k.chain = chain; k.n = n; k.skipped = skipped; return text;
  } catch { return null; }
}

/** Sixty digits both people see alike when nobody stands between them; compared face to face or by voice. */
export async function pzSafety(a: { name: string; keys: readonly string[] }, b: { name: string; keys: readonly string[] }): Promise<string> {
  const half = async (x: { name: string; keys: readonly string[] }): Promise<string> => { let h = pzText.encode(`lynkomni people-v1 safety|${x.name}|${[...x.keys].sort().join("|")}`) as Uint8Array; for (let i = 0; i < 5200; i++) h = new Uint8Array(await pzS().digest("SHA-512", h as PzB)); let s = ""; for (let i = 0; i < 6; i++) { let n = 0; for (let j = 0; j < 5; j++) n = (n * 256 + h[i * 5 + j]!) % 100_000; s += String(n).padStart(5, "0"); } return s; };
  const all = [await half(a), await half(b)].sort().join(""); return all.match(/.{5}/g)!.join(" ");
}

// ---- travelling from phone to phone (piece 5) --------------------------------------------------------------------------------------------
/** A second wrapping for one device, so a phone that only carries it sees neither who wrote nor to whom: a one-time key, HKDF and AES-GCM. */
export interface PzWrapped { tag: string; ek: string; body: string }
/** What a device looks for on a day; it changes every day, and says nothing to somebody who does not know the device's key. */
export async function pzTag(ik: string, day: number): Promise<string> { return pzB64((await pzHkdf(pzBytes(ik), new Uint8Array(32), `lynkomni people-v1 near tag|${day}`, 12))); }
export async function pzWrap(ik: string, day: number, text: string): Promise<PzWrapped> { const one = await pzPair(), tag = await pzTag(ik, day), { key, opt } = await pzAead(await pzDh(one.priv, ik), pzText.encode(`near|${tag}|${one.pub}`)); return { tag, ek: one.pub, body: pzB64(new Uint8Array(await pzS().encrypt(opt, key, pzPad(text)))) }; }
export async function pzUnwrap(me: PzPair, w: PzWrapped): Promise<string | null> { try { const { key, opt } = await pzAead(await pzDh(me.priv, w.ek), pzText.encode(`near|${w.tag}|${w.ek}`)); return pzUnpad(new Uint8Array(await pzS().decrypt(opt, key, pzBytes(w.body)))); } catch { return null; } }
