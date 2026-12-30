/** Delivery doctor: why emails come back or are not trusted, in a few causes a person can do something about, and the one thing to press for each. It works with sums for each mail service, never with who wrote to whom. */
import { type Sql, one } from "./store.js"; import { asciiDomain, isAddress, plain } from "./address.js"; import type { Cause } from "./cause.js"; import { headerOf, readHeadersOf, type Mail } from "./mime.js";
const DAY = 86_400_000, KEEP = 100;
/** One line of the sums of a mailbox: `cause` is empty for what arrived. `late` lines say how it stands now, not how much there was. */
export interface WentRow { day: number; domain: string; cause: Cause | ""; n: number; words: string }
/** What another service said, without anybody's address in it. */
export const unnamed = (s: string): string => s.replace(/<?[^\s<>()"',;:]{1,64}@[^\s<>()"',;]{1,255}>?/g, "…").replace(/\s+/g, " ").trim().slice(0, 300);
export const DOCTOR_STEP = ["CREATE TABLE went (lane TEXT NOT NULL, day INTEGER NOT NULL, domain TEXT NOT NULL, cause TEXT NOT NULL, n INTEGER NOT NULL, words TEXT NOT NULL, PRIMARY KEY (lane, day, domain, cause)) WITHOUT ROWID", "CREATE INDEX went_day ON went (day)", "CREATE TABLE moans (org TEXT NOT NULL, id TEXT NOT NULL, domain TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (org, id)) WITHOUT ROWID", "CREATE INDEX moans_at ON moans (domain, at)", "CREATE TABLE moans_told (domain TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID"];
export interface Service { domain: string; there: number; back: number; late: number; causes: { cause: Cause; n: number; last: number; words: string }[] }
export interface Health { days: number; there: number; back: number; late: number; services: Service[]; more: number; causes: { cause: Cause; n: number; services: string[] }[]; /** People who pressed "this is spam" at a service that tells us. */ complaints: { org: string; n: number }[]; moaned: number }

export class Doctor {
  constructor(private s: Sql) {}
  /** The sums of one mailbox. A line that was here is replaced, so telling twice counts once. */
  went(lane: string, rows: WentRow[], now: number): void {
    this.s.tx(() => { this.s.run("DELETE FROM went WHERE lane = ? AND day = 0", lane); for (const r of rows) this.s.run("INSERT INTO went (lane, day, domain, cause, n, words) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (lane, day, domain, cause) DO UPDATE SET n = excluded.n, words = excluded.words", lane, r.day, r.domain, r.cause, r.n, unnamed(r.words)); this.s.run("DELETE FROM went WHERE day > 0 AND day < ?", Math.floor(now / DAY) - KEEP); });
  }
  /** Somebody pressed "this is spam". The same report again counts once. True when so many did that whoever runs the mail should hear of it now. */
  moan(org: string, id: string, domain: string, now: number): { fresh: boolean; tell: number } {
    return this.s.tx(() => {
      if (!this.s.run("INSERT OR IGNORE INTO moans (org, id, domain, at) VALUES (?, ?, ?, ?)", org, id, domain, now)) return { fresh: false, tell: 0 }; this.s.run("DELETE FROM moans WHERE at < ?", now - KEEP * DAY); const n = one<{ n: number }>(this.s, "SELECT count(*) n FROM moans WHERE domain = ? AND at > ?", domain, now - 7 * DAY)!.n, told = one<{ at: number }>(this.s, "SELECT at FROM moans_told WHERE domain = ?", domain)?.at ?? 0;
      if (n < 5 || told > now - 7 * DAY) return { fresh: true, tell: 0 }; this.s.run("INSERT INTO moans_told (domain, at) VALUES (?, ?) ON CONFLICT (domain) DO UPDATE SET at = excluded.at", domain, now); return { fresh: true, tell: n };
    });
  }
  /** One day in three sums, for sending that grows. Late ones aren't counted: they still travel. */
  dayWent(day: number): { there: number; back: number; moans: number } { const n = (q: string): number => one<{ n: number | null }>(this.s, q, day)!.n ?? 0; return { there: n("SELECT sum(n) n FROM went WHERE day = ? AND cause = ''"), back: n("SELECT sum(n) n FROM went WHERE day = ? AND cause IN ('nobody', 'spam', 'blocked')"), moans: n(`SELECT count(*) n FROM moans WHERE at / ${DAY} = ?`) }; }
  health(days: number, now: number, most = 40): Health {
    const from = Math.floor(now / DAY) - days, l = this.s.all<{ domain: string; cause: Cause | ""; day: number; n: number; words: string }>("SELECT domain, cause, max(day) day, sum(n) n, words FROM went WHERE day = 0 OR day > ? GROUP BY domain, cause, day = 0 ORDER BY day DESC", from), by = new Map<string, Service>(), all = new Map<Cause, { n: number; on: Map<string, number> }>(); let there = 0, back = 0, late = 0;
    for (const r of l) {
      if (r.n <= 0) continue; const s = by.get(r.domain) ?? { domain: r.domain, there: 0, back: 0, late: 0, causes: [] }; by.set(r.domain, s); if (r.cause === "") { s.there += r.n; there += r.n; continue; } if (r.day === 0) { s.late += r.n; late += r.n; } else { s.back += r.n; back += r.n; }
      const c = s.causes.find((x) => x.cause === r.cause); if (c) { c.n += r.n; c.words ||= r.words; c.last = Math.max(c.last, r.day * DAY); } else s.causes.push({ cause: r.cause, n: r.n, last: r.day * DAY, words: r.words }); const a = all.get(r.cause) ?? { n: 0, on: new Map() }; all.set(r.cause, a); a.n += r.n; a.on.set(r.domain, (a.on.get(r.domain) ?? 0) + r.n);
    }
    const bad = [...by.values()].filter((s) => s.causes.length).sort((a, b) => b.back + b.late - a.back - a.late || a.domain.localeCompare(b.domain)); for (const s of bad) s.causes.sort((a, b) => b.n - a.n); const complaints = this.s.all<{ org: string; n: number }>("SELECT org, count(*) n FROM moans WHERE at > ? GROUP BY org ORDER BY n DESC, org LIMIT 20", now - days * DAY).map((x) => ({ ...x }));
    return { days, there, back, late, services: bad.slice(0, most), more: Math.max(0, bad.length - most), causes: [...all].map(([cause, a]) => ({ cause, n: a.n, services: [...a.on].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([d]) => d).slice(0, 20) })).sort((a, b) => b.n - a.n), complaints, moaned: one<{ n: number }>(this.s, "SELECT count(*) n FROM moans WHERE at > ?", now - days * DAY)!.n };
  }
  forget(domain: string): void { this.s.run("DELETE FROM moans WHERE domain = ?", domain); this.s.run("DELETE FROM moans_told WHERE domain = ?", domain); }
}

/** An email that says another one came back after all (RFC 3464): of which email, for whom, and why. Only a final no counts. */
export interface CameBack { mid: string; gone: { address: string; code: number; words: string }[] }
const midOf = (s: string): string => /<\s*([^<>\s]{1,900})\s*>/.exec(s)?.[1] ?? "", first = (t: string, n: string): string => new RegExp(`^${n}:[ \\t]*((?:.*)(?:\\r?\\n[ \\t]+.*)*)`, "im").exec(t)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
/** The headers of the email a report speaks about, whether it brings all of it or only its head. */
const about = (m: Mail): [string, string][] => { const f = m.files.find((x) => /^(message\/rfc822(-headers)?|text\/rfc822-headers|message\/global(-headers)?)$/i.test(x.type)); return f ? readHeadersOf(f.bytes) : []; };
export function backIn(m: Mail): CameBack | null {
  const f = m.files.find((x) => /^message\/(global-)?delivery-status$/i.test(x.type)); if (!f || f.bytes.length > 200_000) return null; const mid = midOf(headerOf(about(m), "message-id")) || midOf(headerOf(m.headers, "in-reply-to")) || m.refs.at(-1) || ""; if (!mid) return null; const gone: CameBack["gone"] = [];
  for (const t of new TextDecoder().decode(f.bytes).split(/\r?\n[ \t]*\r?\n/)) { const who = plain((first(t, "Original-Recipient") || first(t, "Final-Recipient")).replace(/^[^;]*;/, "").trim()), end = plain(first(t, "Final-Recipient").replace(/^[^;]*;/, "").trim()); if (!/^failed\b/i.test(first(t, "Action"))) continue; const said = first(t, "Diagnostic-Code").replace(/^[^;]{0,40};\s*/, ""), status = /^[245]\.\d{1,3}\.\d{1,3}/.exec(first(t, "Status"))?.[0] ?? "", code = Number(/^\D{0,3}([45]\d\d)\b/.exec(said)?.[1] ?? 0) || 550, words = (/\b[45]\.\d{1,3}\.\d{1,3}\b/.test(said) ? said : `${status} ${said}`).trim().slice(0, 500); for (const a of new Set([who, end])) if (isAddress(a) && gone.length < 200) gone.push({ address: a, code, words }); }
  return gone.length ? { mid, gone } : null;
}
/** Somebody pressed "this is spam" and their service tells us (RFC 5965): in the name of which domain it came, and our own "stop" link when the email had one. Whoever a report merely names is never stopped by it: anybody can write a name. */
export interface Moan { domain: string; id: string; link: string }
export function moanIn(m: Mail): Moan | null {
  const f = m.files.find((x) => /^message\/feedback-report$/i.test(x.type)); if (!f || f.bytes.length > 200_000) return null; const t = new TextDecoder().decode(f.bytes), kind = first(t, "Feedback-Type").toLowerCase(); if (kind !== "abuse" && kind !== "complaint" && kind !== "opt-out") return null; const h = about(m), from = plain(/([^\s<>",;]+@[^\s<>",;]+)/.exec(headerOf(h, "from"))?.[1] ?? ""), domain = asciiDomain(from.split("@")[1] ?? ""); if (!domain.includes(".")) return null;
  const who = plain((first(t, "Original-Rcpt-To") || first(t, "Removal-Recipient")).replace(/^[^;<]*;/, "").replace(/[<>]/g, "").trim()); return { domain, id: (midOf(headerOf(h, "message-id")) + " " + who).trim().slice(0, 1000) || m.mid, link: /[?&#]l=([0-9a-f]{32})\b/.exec(headerOf(h, "list-unsubscribe"))?.[1] ?? /stop=([0-9a-f]{32})\b/.exec(headerOf(h, "list-unsubscribe"))?.[1] ?? "" };
}

/** One thing the doctor says. `now`: it keeps emails from arriving. `soon`: worth doing. `good`: it needs nobody. */
export type Finding = { what: "records" | "protect" | "proof" | "moans" | "spam" | "refused" | "nobody" | "fast" | "large" | "full" | "late" | "other"; level: "now" | "soon" | "good"; domain: string; /** Which records, or which services. */ names: string[]; n: number };
/** How one of our own domains stands: the records that aren't right, and the next step of its name protection. */
export interface Standing { domain: string; wrong: string[]; step: string }
/** What to do, the most urgent first. Nothing is said about a handful of emails: one wrong address is no illness. */
export function advise(h: Health, own: Standing[]): Finding[] {
  const out: Finding[] = [], all = h.there + h.back, of = (c: Cause): Health["causes"][0] => h.causes.find((x) => x.cause === c) ?? { cause: c, n: 0, services: [] }, say = (what: Finding["what"], level: Finding["level"], n = 0, names: string[] = [], domain = ""): void => { out.push({ what, level, domain, names, n }); };
  for (const d of own) if (d.wrong.length) say("records", "now", d.wrong.length, d.wrong, d.domain); const proof = of("proof"); if (proof.n && !own.some((d) => d.wrong.length)) say("proof", "now", proof.n, proof.services);
  if (h.moaned >= 5 || h.moaned && all && h.moaned / all > .001) say("moans", h.moaned / Math.max(all, 1) > .003 || h.moaned >= 50 ? "now" : "soon", h.moaned, h.complaints.map((x) => x.org)); const spam = of("spam"); if (spam.n) say("spam", spam.n >= 3 ? "now" : "soon", spam.n, spam.services); const nobody = of("nobody"); if (nobody.n >= 5 && nobody.n / Math.max(all, 1) >= .02) say("nobody", "soon", nobody.n, nobody.services);
  const refused = of("blocked"); if (refused.n) say("refused", "soon", refused.n, refused.services); for (const d of own) if (!d.wrong.length && ["start", "ask", "one", "repair", "sort"].includes(d.step)) say("protect", "soon", 0, [], d.domain);
  for (const [c, w] of [["fast", "fast"], ["large", "large"], ["full", "full"], ["late", "late"], ["other", "other"]] as const) { const x = of(c); if (x.n) say(w, "good", x.n, x.services); } const rank = { now: 0, soon: 1, good: 2 }; return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
