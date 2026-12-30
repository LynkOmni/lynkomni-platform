/** A domain before its mail works: what has to stand in its records, what stands there now, and what is still wrong, piece by piece.
 * Nobody can use a domain until its owner has put our word into it, so no company can write as another. This only looks; the owner changes the records. */
import { NotNow, type Dns } from "./dns.js"; import { asksOf } from "./proof.js";

/** Where a domain's mail arrives and how it is sealed. Given by the server that runs; an empty part is not asked for. */
export interface Home { mx: { host: string; order: number }[]; spf: string; keys: { selector: string; record: string; /** A name of ours that holds the key. The domain only points there, so we can change the key without asking the owner again. */ at?: string }[]; reports: string }
export type What = "own" | "mx" | "spf" | "dkim" | "dmarc";
/** `right`: nothing to do. `missing`: put it in. `other`: something else stands there, `value` says what it should be. `several`: there may be only one. `full`: the record asks more places than a mail service may be sent to, so nothing in it counts. `unknown`: no answer just now. */
export interface Line { what: What; type: "TXT" | "MX" | "CNAME"; name: string; value: string; order?: number; state: "right" | "missing" | "other" | "several" | "full" | "unknown"; /** How many places the record asks, when they are too many. */ asks?: number; seen: string[] }
export const NO_HOME: Home = { mx: [], spf: "", keys: [], reports: "" };
const low = (s: string): string => s.trim().toLowerCase().replace(/\.$/, ""), tight = (s: string): string => s.replace(/\s+/g, "");
export const proofLine = (proof: string): string => `mail-check=${proof}`;

const line = async (l: Omit<Line, "state" | "seen">, f: () => Promise<{ state: Line["state"]; seen: string[]; value?: string; asks?: number }>): Promise<Line> => { try { return { ...l, ...await f() }; } catch (e) { if (e instanceof NotNow) return { ...l, state: "unknown", seen: [] }; throw e; } };
/** What other services do with an email that only pretends to come from this domain. */
export const dmarcLine = (dns: Dns, domain: string, home: Home): Promise<Line> => line({ what: "dmarc", type: "TXT", name: `_dmarc.${domain}`, value: `v=DMARC1; p=none${home.reports ? `; rua=mailto:${home.reports}` : ""}` }, async () => { const t = (await dns.txt(`_dmarc.${domain}`)).filter((x) => /^v=DMARC1\s*;/i.test(x.trim())); return { state: t.length === 1 ? "right" : t.length ? "several" : "missing", seen: t }; });

export async function lookAt(dns: Dns, domain: string, proof: string, home: Home): Promise<Line[]> {
  const own = proofLine(proof), out: Promise<Line>[] = [];
  out.push(line({ what: "own", type: "TXT", name: `_mail.${domain}`, value: own }, async () => { const t = await dns.txt(`_mail.${domain}`); return { state: t.some((x) => x.trim() === own) ? "right" : t.length ? "other" : "missing", seen: t }; }));
  for (const m of home.mx) out.push(line({ what: "mx", type: "MX", name: domain, value: m.host, order: m.order }, async () => { const t = await dns.mx(domain), strange = t.filter((x) => !home.mx.some((y) => low(y.host) === low(x.host))); return { state: strange.length ? "other" : t.some((x) => low(x.host) === low(m.host)) ? "right" : "missing", seen: t.map((x) => `${x.order} ${low(x.host)}`) }; }));
  if (home.spf) out.push(line({ what: "spf", type: "TXT", name: domain, value: `v=spf1 ${home.spf} ~all` }, async () => {
    const t = (await dns.txt(domain)).filter((x) => /^v=spf1(\s|$)/i.test(x.trim())); if (!t.length) return { state: "missing", seen: [] };
    const parts = [...new Set(t.flatMap((x) => { const p = x.trim().split(/\s+/).slice(1), all = p.some((y) => /^[-~?+]?all$/i.test(y)); return p.flatMap((y) => /^redirect=/i.test(y) ? all ? [] : [`include:${y.slice(9)}`] : [y]); }))], end = parts.filter((x) => /^[-~?+]?all$/i.test(x)), rest = parts.filter((x) => !end.includes(x)), has = rest.some((x) => low(x) === low(home.spf)); const value = ["v=spf1", ...rest, ...(has ? [] : [home.spf]), end.at(-1) && !/^\+?all$/i.test(end.at(-1)!) ? end.at(-1)! : "~all"].join(" "), asks = await asksOf(dns, value).catch(() => 0);      // what they already allow stays allowed
    if (asks > 10) return { state: "full", seen: t, value, asks }; if (t.length === 1 && has) return { state: "right", seen: t };
    return { state: t.length > 1 ? "several" : "other", seen: t, value };
  }));
  for (const k of home.keys) if (k.at) out.push(line({ what: "dkim", type: "CNAME", name: `${k.selector}._domainkey.${domain}`, value: low(k.at) }, async () => {
    const n = `${k.selector}._domainkey.${domain}`, to = await dns.cname?.(n) ?? [], own = to.length ? [] : await dns.txt(n);      // a name that points on has nothing else beside it
    return { state: to.some((x) => low(x) === low(k.at!)) || own.some((x) => tight(x) === tight(k.record)) ? "right" : to.length || own.length ? "other" : "missing", seen: to.length ? to.map(low) : own };
  })); else out.push(line({ what: "dkim", type: "TXT", name: `${k.selector}._domainkey.${domain}`, value: k.record }, async () => { const t = await dns.txt(`${k.selector}._domainkey.${domain}`); return { state: t.some((x) => tight(x) === tight(k.record)) ? "right" : t.length ? "other" : "missing", seen: t }; }));
  out.push(dmarcLine(dns, domain, home));
  return Promise.all(out);
}
