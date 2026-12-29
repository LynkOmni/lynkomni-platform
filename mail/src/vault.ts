/** Our own lock on everything that is stored: every email and every file is encrypted before the storage sees it, with a key that belongs to one company alone. The company's key lies beside its mail, itself locked with the master key, which only the running program knows. So
 * whoever holds the storage, a copy of it or a safety copy reads nothing, one company's key opens nobody else's mail, and when a company's key is thrown away its mail is gone from every copy at once. */
import { base64, unbase64, utf8 } from "./bytes.js";
import type { Blobs } from "./store.js";

type B = Uint8Array<ArrayBuffer>; const MARK = utf8("LKB1"), GCM = "AES-GCM", NAME = "/vault-key", text = (b: Uint8Array): string => new TextDecoder().decode(b);
const once = (n: number): B => crypto.getRandomValues(new Uint8Array(n)), keyOf = (b: Uint8Array): Promise<CryptoKey> => crypto.subtle.importKey("raw", b as B, GCM, false, ["encrypt", "decrypt"]);
/** The master keys, by name. `now` is the one new things are locked with; the older ones stay until everything was locked anew. As text: {"now": "k2", "k1": "32 bytes as base64", "k2": "..."}. */
export interface Ring { now: string; keys: Map<string, CryptoKey> }
export async function openRing(s: string): Promise<Ring> {
  const j = JSON.parse(s) as Record<string, string>, now = j["now"] ?? "", keys = new Map<string, CryptoKey>(); for (const [k, v] of Object.entries(j)) if (k !== "now") { const b = unbase64(utf8(v)); if (b.length !== 32) throw new Error("vault_key_wrong"); keys.set(k, await keyOf(b)); }
  if (!keys.has(now)) throw new Error("vault_key_wrong"); return { now, keys };
}
/** A new master key, for the first set-up and for changing it. */
export const freshKey = (): string => base64(once(32));
const lock = async (k: CryptoKey, bytes: Uint8Array, at: string): Promise<B> => { const iv = once(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: GCM, iv, additionalData: utf8(at) as B }, k, bytes as B)), out = new Uint8Array(16 + c.length); out.set(MARK); out.set(iv, 4); out.set(c, 16); return out; };
const isLocked = (b: Uint8Array): boolean => b.length >= 32 && MARK.every((x, i) => b[i] === x);
const open = async (k: CryptoKey, b: Uint8Array, at: string): Promise<B> => { try { return new Uint8Array(await crypto.subtle.decrypt({ name: GCM, iv: b.slice(4, 16), additionalData: utf8(at) as B }, k, b.slice(16))); } catch { throw new Error("vault_broken"); } };
/** One short secret, locked with the master key for one place alone. A text locked with an older master key still opens. */
export const lockText = async (ring: Ring, secret: string, at: string): Promise<string> => `${ring.now}:${base64(await lock(ring.keys.get(ring.now)!, utf8(secret), at))}`;
export async function openText(ring: Ring, kept: string, at: string): Promise<string> { const i = kept.indexOf(":"), k = ring.keys.get(kept.slice(0, i)); if (!k) throw new Error("vault_key_unknown"); return text(await open(k, unbase64(utf8(kept.slice(i + 1))), at)); }
/** Whose key locks this: that of the company it lies under, else that of the system itself. */
const houseOf = (key: string): string => /^co\/[^/]+(?=\/)/.exec(key)?.[0] ?? "all";

export class LockedBlobs implements Blobs {
  private had = new Map<string, Promise<CryptoKey>>();
  constructor(private b: Blobs, private ring: Promise<Ring>) { this.ring.catch(() => undefined); }
  private key(house: string): Promise<CryptoKey> { let k = this.had.get(house); if (!k) { k = this.fetch(house); this.had.set(house, k); k.catch(() => this.had.delete(house)); if (this.had.size > 500) this.had.delete(this.had.keys().next().value!); } return k; }
  /** The company's key, made the first time it is needed. Two at once make one, because what is there first stays. */
  private async fetch(house: string): Promise<CryptoKey> {
    const at = house + NAME, ring = await this.ring, wrap = async (raw: Uint8Array): Promise<Uint8Array> => utf8(JSON.stringify({ with: ring.now, key: base64(await lock(ring.keys.get(ring.now)!, raw, at)) })); let kept = await this.b.get(at);
    if (!kept) { await this.b.putNew(at, await wrap(once(32))); kept = await this.b.get(at); if (!kept) throw new Error("vault_no_key"); }
    const j = JSON.parse(text(kept)) as { with: string; key: string }, master = ring.keys.get(j.with); if (!master) throw new Error("vault_key_unknown"); const raw = await open(master, unbase64(utf8(j.key)), at); if (j.with !== ring.now) await this.b.put(at, await wrap(raw)); return keyOf(raw);
  }
  async put(key: string, bytes: Uint8Array): Promise<void> { await this.b.put(key, await lock(await this.key(houseOf(key)), bytes, key)); }
  async putNew(key: string, bytes: Uint8Array): Promise<void> { await this.b.putNew(key, await lock(await this.key(houseOf(key)), bytes, key)); }
  /** What was stored before the lock was switched on is still read as it is. Something moved to another name doesn't open. */
  async get(key: string): Promise<Uint8Array | null> { const b = await this.b.get(key); return b && isLocked(b) ? open(await this.key(houseOf(key)), b, key) : b; }
  del(key: string): Promise<void> { return this.b.del(key); }
  async list(prefix: string, limit?: number): Promise<string[]> { return (await this.b.list(prefix, limit)).filter((k) => !k.endsWith(NAME)); }
  /** Throws a company's key away. Everything of theirs, in every copy, can never be read again. */
  async forget(company: string): Promise<void> { await this.b.del(`co/${company}${NAME}`); this.had.delete(`co/${company}`); }
}
