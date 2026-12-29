/** Is this email really from who it says? Our own server asks the three questions the world agreed on: may this machine send for that
 * domain (SPF, RFC 7208), is the seal whole (DKIM), and does one of the two belong to the address a person sees (DMARC). */
import { asciiDomain, domainOf } from "./address.js";
import { checkSeals, tags } from "./dkim.js";
import { NotNow, inRange, ipBytes, type Dns } from "./dns.js";
import { NO_PROOF, type Proof, type Verdict } from "./parcel.js";
import { readMail } from "./mime.js";

export type Spf = Verdict | "neutral";
interface Asked { dns: Dns; ip: number[]; ipText: string; sender: string; helo: string; lookups: number; empty: number }
class TooMany extends Error {}
const count = (q: Asked): void => { if (++q.lookups > 10) throw new TooMany(); };                       // RFC 7208 4.6.4: more would let a stranger keep us busy
const looked = <T>(q: Asked, r: T[]): T[] => { if (!r.length && ++q.empty > 2) throw new TooMany(); return r; };
/** The small language inside SPF records: %{i} is the machine's address, %{d} the domain, %{s} the sender. */
export function fill(text: string, q: Pick<Asked, "ip" | "ipText" | "sender" | "helo">, domain: string): string {
  const at = q.sender.lastIndexOf("@"), v6 = q.ip.length === 16;
  const v: Record<string, string> = { s: q.sender, l: q.sender.slice(0, at), o: q.sender.slice(at + 1), d: domain, i: v6 ? q.ip.flatMap((b) => [b >> 4, b & 15]).map((n) => n.toString(16)).join(".") : q.ip.join("."), p: "unknown", v: v6 ? "ip6" : "in-addr", h: q.helo };
  return text.replace(/%(?:\{([a-z])(\d{0,3})(r?)([.+,/_=-]*)\}|([%_-]))/gi, (_x, k?: string, n?: string, r?: string, by?: string, c?: string) => {
    if (c) return c === "%" ? "%" : c === "_" ? " " : "%20";
    let p = (v[k!.toLowerCase()] ?? "").split(by ? new RegExp(`[${by.replace(/[-\]\\^/]/g, "\\$&")}]`) : "."); if (r) p = p.reverse(); if (Number(n) > 0) p = p.slice(-Number(n));
    const s = p.join("."); return k! >= "A" && k! <= "Z" ? encodeURIComponent(s) : s;
  });
}
async function record(q: Asked, domain: string): Promise<string | null | "error"> { const l = (await q.dns.txt(domain)).filter((t) => /^v=spf1(\s|$)/i.test(t)); return l.length > 1 ? "error" : l[0] ?? null; }
async function look(q: Asked, domain: string, depth: number): Promise<Spf> {
  if (depth > 10) throw new TooMany(); const rec = await record(q, domain); if (rec === "error") return "error"; if (rec === null) return "none";
  const words = rec.split(/\s+/).slice(1).filter(Boolean), v4 = q.ip.length === 4; let redirect = "";
  for (const w of words) {
    const eq = /^([a-z][a-z0-9_.-]*)=(.*)$/i.exec(w); if (eq) { if (eq[1]!.toLowerCase() === "redirect") redirect = eq[2]!; continue; }
    const m = /^([+?~-]?)(all|include|a|mx|ptr|ip4|ip6|exists)(?::([^/]*(?:\/(?!\d|\/)[^/]*)*))?(?:\/(\d{1,3}))?(?:\/\/(\d{1,3}))?$/i.exec(w); if (!m) { const ip = /^([+?~-]?)(ip6):(.+?)(?:\/(\d{1,3}))?$/i.exec(w); if (!ip) return "error"; }
    const [, sign = "", kind = "", arg = "", c4, c6] = m ?? /^([+?~-]?)(ip6):(.+?)(?:\/(\d{1,3}))?$/i.exec(w)!, what = kind.toLowerCase(), to = arg ? asciiDomain(fill(arg, q, domain)) : domain, bits = v4 ? Number(c4 ?? 32) : Number(c6 ?? 128);
    const holds = async (host: string): Promise<boolean> => (v4 ? await q.dns.a(host) : await q.dns.aaaa(host)).slice(0, 50).some((x) => inRange(q.ip, x, bits)); let hit = false;
    switch (what) {
      case "all": hit = true; break;
      case "ip4": hit = v4 && inRange(q.ip, arg, Number(c4 ?? 32)); break;
      case "ip6": hit = !v4 && inRange(q.ip, arg, Number(c4 ?? 128)); break;
      case "include": { count(q); if (!to) return "error"; const r = await look(q, to, depth + 1); if (r === "none" || r === "error") return "error"; hit = r === "pass"; break; }
      case "a": count(q); if (to) { const l = looked(q, v4 ? await q.dns.a(to) : await q.dns.aaaa(to)); hit = l.slice(0, 50).some((x) => inRange(q.ip, x, bits)); } break;
      case "mx": count(q); if (to) { const l = looked(q, await q.dns.mx(to)); if (l.length > 10) return "error"; for (const x of l) if (await holds(x.host)) { hit = true; break; } } break;
      case "exists": count(q); if (to) hit = looked(q, await q.dns.a(fill(arg, q, domain))).length > 0; break;
      case "ptr": count(q); break;                                                                       // the standard says not to use it: it never matches here
    }
    if (hit) return sign === "-" ? "fail" : sign === "~" ? "softfail" : sign === "?" ? "neutral" : "pass";
  }
  if (redirect) { count(q); const to = asciiDomain(fill(redirect, q, domain)); if (!to) return "error"; const r = await look(q, to, depth + 1); return r === "none" ? "error" : r; }
  return "neutral";
}
/** May this machine send for this sender? An email with no sender (a returned one) is asked about the machine's own name. */
export async function spf(dns: Dns, ip: string, from: string, helo: string): Promise<{ says: Spf; domain: string }> {
  const b = ipBytes(ip), domain = from.includes("@") ? domainOf(from) : asciiDomain(helo); if (!b || !domain) return { says: "none", domain };
  try { return { says: await look({ dns, ip: b, ipText: ip, sender: from.includes("@") ? from : `postmaster@${domain}`, helo, lookups: 0, empty: 0 }, domain, 0), domain }; }
  catch (e) { if (e instanceof TooMany) return { says: "error", domain }; throw e; }
}

interface Policy { domain: string; tags: Map<string, string> }
/** Walks up from a name to find who sets the rules for it. No list of country endings is needed, so nothing here grows old. */
async function rulers(dns: Dns, name: string): Promise<Policy[]> {
  let l = name.split("."); const out: Policy[] = [];
  for (let i = 0; i < 8 && l.length; i++) {
    const d = l.join("."), r = (await dns.txt(`_dmarc.${d}`)).filter((t) => /^v=DMARC1\s*(;|$)/.test(t)); if (r.length === 1) out.push({ domain: d, tags: tags(r[0]!) });
    l = i === 0 && l.length > 8 ? l.slice(-7) : l.slice(1);
  }
  return out;
}
function homeOf(name: string, l: Policy[]): string {
  for (const p of l) { const s = p.tags.get("psd"); if (s === "n") return p.domain; if (s === "y" && p.domain !== name) { const n = name.split("."); return n.slice(-(p.domain.split(".").length + 1)).join("."); } }
  return l.length ? l[l.length - 1]!.domain : name;
}
const KINDS = ["none", "quarantine", "reject"];
export async function dmarc(dns: Dns, from: string, spfOk: string, seals: string[]): Promise<{ says: Verdict; policy: Proof["policy"] }> {
  const d = asciiDomain(from); if (!d) return { says: "none", policy: "none" }; const l = await rulers(dns, d), home = homeOf(d, l), rule = l.find((p) => p.domain === d) ?? l.find((p) => p.domain === home); if (!rule) return { says: "none", policy: "none" };
  const ask = (rule.domain === d ? undefined : rule.tags.get("sp")) ?? rule.tags.get("p") ?? "none"; let n = Math.max(0, KINDS.indexOf(ask.toLowerCase())); if (rule.tags.get("t") === "y" && n) n--;
  const near = async (other: string, strict: boolean): Promise<boolean> => { if (!other) return false; if (other === d) return true; if (strict) return false; if (!other.endsWith("." + home) && other !== home) return false; return homeOf(other, await rulers(dns, other)) === home; };
  let ok = await near(spfOk, rule.tags.get("aspf") === "s"); for (const s of seals) if (!ok) ok = await near(s, rule.tags.get("adkim") === "s");
  return { says: ok ? "pass" : "fail", policy: KINDS[n] as Proof["policy"] };
}
/** All three questions together. When the address book does not answer, the email is not called false: its sender is asked to try again. */
export async function prove(raw: Uint8Array, c: { ip: string; helo: string; from: string }, dns: Dns, at: number): Promise<Proof> {
  const got: Proof = { ...NO_PROOF, ip: c.ip }, from = domainOf(readMail(raw).from[0]?.address ?? ""); let quiet = false;
  const ask = async <T>(f: () => Promise<T>, other: T): Promise<T> => { try { return await f(); } catch (e) { if (!(e instanceof NotNow)) throw e; quiet = true; return other; } };
  const [s, k] = await Promise.all([ask(() => spf(dns, c.ip, c.from, c.helo), { says: "error" as Spf, domain: "" }), ask(() => checkSeals(raw, dns, at), { seals: [], again: true })]);
  got.spf = s.says === "neutral" ? "none" : s.says; got.seals = [...new Set(k.seals.filter((x) => x.ok).map((x) => x.domain))]; got.dkim = k.seals.some((x) => x.ok) ? "pass" : k.again ? "error" : k.seals.length ? "fail" : "none";
  const m = from ? await ask(() => dmarc(dns, from, s.says === "pass" ? s.domain : "", k.seals.filter((x) => x.ok).map((x) => x.domain)), { says: "error" as Verdict, policy: "none" as const }) : { says: "none" as Verdict, policy: "none" as const };
  got.dmarc = m.says === "fail" && (quiet || k.again) ? "error" : m.says; got.policy = m.policy; return got;
}
/** How many other places a mail service has to ask for this record. The standard allows ten; one more, and every email of the domain counts as unproven. Stops counting at 30. */
export async function asksOf(dns: Pick<Dns, "txt">, record: string, had = new Set<string>()): Promise<number> {
  let n = 0; for (const w of record.trim().split(/\s+/).slice(1)) { const m = /^[+?~-]?(include|a|mx|ptr|exists)(?=[:/]|$)(?::([^/]+))?/i.exec(w) ?? /^(redirect)=(.+)$/i.exec(w); if (!m) continue; n++; const to = /^(include|redirect)$/i.test(m[1]!) ? asciiDomain(m[2] ?? "") : ""; if (!to || had.has(to) || n > 30 || had.size > 30) continue; const r = (await dns.txt(to)).find((t) => /^v=spf1(\s|$)/i.test(t)); if (r) n += await asksOf(dns, r, new Set([...had, to])); }
  return n;
}
