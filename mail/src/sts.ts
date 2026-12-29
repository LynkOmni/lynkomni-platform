/** What other mail services promise about their own encryption (MTA-STS, RFC 8461): "email for us comes over a locked line, to these machines, and we can prove who we are". We keep to it: an email then goes that way or waits, so nobody on the way can make us send it open or to another machine.
 * A promise is remembered for as long as it was given, also when somebody hides it later. */
import { one, shape, type Sql } from "./store.js"; import type { Dns } from "./dns.js"; import { mayAsk, type Fetcher } from "./outside.js";
export interface Promised { mode: "enforce" | "testing" | "none"; mx: string[]; /** Seconds. */ keep: number }
const YEAR = 31_557_600, HOST = /^(\*\.)?(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
/** Reads the page a promise stands on. Anything that is not whole is no promise. */
export function readPromise(text: string): Promised | null {
  const got = new Map<string, string[]>(); for (const l of text.split(/\r?\n/)) { const m = /^\s*([a-z0-9][a-z0-9_.-]{0,31})\s*:\s*(.*?)\s*$/i.exec(l); if (m) got.set(m[1]!, [...(got.get(m[1]!) ?? []), m[2]!]); else if (l.trim()) return null; }
  const mode = got.get("mode")?.[0] ?? "", keep = got.get("max_age")?.[0] ?? "", mx = (got.get("mx") ?? []).map((x) => x.toLowerCase().replace(/\.$/, "")); if (got.get("version")?.[0] !== "STSv1" || !/^(enforce|testing|none)$/.test(mode) || !/^\d{1,10}$/.test(keep) || !mx.every((x) => HOST.test(x)) || mode !== "none" && !mx.length) return null;
  return { mode: mode as Promised["mode"], mx: mx.slice(0, 100), keep: Math.min(Number(keep), YEAR) };
}
/** `*.mail.example` stands for one word more, never for two or none. */
export const isPromised = (host: string, mx: string[]): boolean => { const h = host.toLowerCase().replace(/\.$/, ""); return mx.some((x) => x.startsWith("*.") ? h.endsWith(x.slice(1)) && !h.slice(0, -x.length + 1).includes(".") && h.length > x.length - 1 : x === h); };

export class Promises {
  constructor(private s: Sql, private o: { dns: Pick<Dns, "txt">; get: Fetcher; now(): number }) { shape(s, "promises", [["CREATE TABLE promised (domain TEXT PRIMARY KEY, id TEXT NOT NULL, data TEXT NOT NULL, until INTEGER NOT NULL, tried INTEGER NOT NULL DEFAULT 0)"]]); }
  private kept(d: string): { id: string; data: string; until: number; tried: number } | undefined { return one(this.s, "SELECT id, data, until, tried FROM promised WHERE domain = ?", d); }
  /** The machines an email for this domain has to go to over a locked line, or null when nothing is promised. */
  async of(domain: string): Promise<string[] | null> {
    const now = this.o.now(), had = this.kept(domain), live = had && had.until > now ? had : undefined, enforced = (data: string): string[] | null => { const p = JSON.parse(data) as Promised; return p.mode === "enforce" ? p.mx : null; };
    let id = ""; try { const t = (await this.o.dns.txt(`_mta-sts.${domain}`)).filter((x) => /^v=STSv1\s*;/.test(x)); if (t.length === 1) id = /;\s*id\s*=\s*([a-z0-9]{1,32})\s*(;|$)/i.exec(t[0]!)?.[1] ?? ""; } catch { /* no answer just now: what was promised before still holds */ }
    if (!id || live && live.id === id) return live ? enforced(live.data) : null; if (had && had.tried > now - 5 * 60_000 && had.id !== id) return live ? enforced(live.data) : null;
    let p: Promised | null = null; const at = `https://mta-sts.${domain}/.well-known/mta-sts.txt`; try { if (!mayAsk(at)) throw new Error("inside"); const r = await this.o.get(at, 65_536); if (r.status === 200) p = readPromise(new TextDecoder().decode(r.bytes)); } catch { /* asked again in five minutes */ }
    if (!p) { this.s.run("INSERT INTO promised (domain, id, data, until, tried) VALUES (?, '', ?, 0, ?) ON CONFLICT (domain) DO UPDATE SET tried = excluded.tried", domain, JSON.stringify({ mode: "none", mx: [], keep: 0 }), now); return live ? enforced(live.data) : null; }
    this.s.run("INSERT INTO promised (domain, id, data, until, tried) VALUES (?, ?, ?, ?, ?) ON CONFLICT (domain) DO UPDATE SET id = excluded.id, data = excluded.data, until = excluded.until, tried = excluded.tried", domain, id, JSON.stringify(p), now + p.keep * 1000, now); return p.mode === "enforce" ? p.mx : null;
  }
  tidy(now: number): void { this.s.run("DELETE FROM promised WHERE until < ? AND tried < ?", now, now - 86_400_000); }
}
