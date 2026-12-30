/** Names nobody can open on an address ending that belongs to everybody: names that sound like the people who run the service (support, billing, postmaster) and names with one of its brands in them.
 *  They are compared the way an eye reads them, so dots, numbers, doubled letters and lookalike letters don't help. The brands are a list of their own (Registry.brands) and grow at any time.
 *  On a domain of their own, customers use these names freely. */
import { looks } from "./twin.js"; import { shape, type Sql } from "./store.js";
/** Names that people take for the ones who run a mail service. */
const LADDER = "abuse accessibility account accountant accountants accounting accounts admin administrator admins alert alerts appeals assistance auditor auth authentication billing bills board boss business care careers ceo certificate cfo chairman compliance contact copyright cto customercare customers customerservice cybersecurity delivery dev developer developers director dmarc dmarcreports dns domain domains dpo dsar email emails enterprise finance fraud founder ftp gdpr guard hello help helpdesk helpline host hostmaster hr imap info inquiries invoice invoices investor investors it jobs law lawenforcement legal letters login mail mailer mailerdaemon mailbox management manager marketing media member membership moderator monitoring network news newsletter noc noreply donotreply notification notifications notify office official operations operator order orders owner partner partners passkey password passwords payment payments payroll phishing policy pop postmaster press president privacy receipts recovery refund refunds registrar registration renewal report reports reset risk root safety sales scam secure security service services signin signup smtp spam ssl staff status subscription subscriptions suppliers support supportdesk sysadmin sysop system team techsupport terms trust trustandsafety unsubscribe update updates usenet uucp validation verification verify warning webmail webmaster welcome www".split(" ");
/** Words that don't make such a name an ordinary one: support-team and mysupport sound just as official. */
const BESIDE = "team desk center centre dept department group online official real the our my your us we contact center24 mail email inc ltd app web net tech live chat line care agent agents staff head chief hq global main central new now here only true verified desk1 dep unit".split(" ");
const DIGITS: Record<string, string> = { "3": "e", "4": "a", "6": "g", "7": "t", "8": "b", "9": "g" };
const once = (s: string): string => s.replace(/(.)\1+/g, "$1"), key = (w: string): string => once(looks(w));
/** Made when the first name is asked for: this file and the ones it reads from load each other. Words of two letters (it, hr) count only alone or beside another whole word, never glued to one. */
let sets: { LAD: Set<string>; NEAR: Set<string>; GLUED: Set<string> } | null = null;
const lists = (): NonNullable<typeof sets> => { if (sets) return sets; const LAD = new Set(LADDER.map(key)), NEAR = new Set([...LAD, ...BESIDE.map(key)]), GLUED = new Set([...LADDER, ...BESIDE].filter((w) => w.length >= 3 || w === "my").map(key)); return sets = { LAD, NEAR, GLUED }; };
/** Every way the name can be read: its numbers as letters, and without its numbers. */
function readings(name: string): string[] { const n = name.normalize("NFKC").toLowerCase(), l = looks(n); return [...new Set([l, looks(once(n)), [...n].map((c) => DIGITS[c] ?? c).join("")].flatMap((x) => [x, x.replace(/[0-9]/g, "")]).concat(n.replace(/[0-9]/g, "")).map(looks))]; }
/** Is this whole word made of such names, one after the other, with at least one that sounds official? A doubled letter counts once, so two words may share the one between them (support-team). */
function made(w: string, words: Set<string>): boolean { const at: (0 | 1 | 2)[] = [1, ...new Array<0>(w.length).fill(0)]; for (let i = 0; i < w.length; i++) if (at[i]) for (const from of i ? [i, i - 1] : [i]) for (let j = i + 2; j <= w.length && j - i <= 24; j++) { const p = w.slice(from, j); if (words.has(p)) { const v = at[i] === 2 || lists().LAD.has(p) ? 2 : 1; if (v > at[j]!) at[j] = v; } } return at[w.length] === 2; }
export type Why = "" | "official" | "brand";
/** Why this name can't be opened, or nothing when it can. */
export function whyNot(local: string, brands: readonly string[]): Why {
  const all = readings(local), solid = [...new Set(all.map((r) => r.replace(/[^\p{L}\p{N}]/gu, "")).flatMap((r) => [once(r), once(looks(r))]))], known = brands.map((b) => key(b.replace(/[^\p{L}\p{N}]/gu, ""))).filter((b) => b.length >= 3);
  if (solid.some((s) => known.some((b) => s.includes(b)))) return "brand"; if (solid.some((s) => lists().LAD.has(s) || made(s, lists().GLUED))) return "official";
  return all.some((r) => { const p = r.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(once); return p.length > 1 && p.every((x) => lists().NEAR.has(x) || /^\d+$/.test(x)) && p.some((x) => lists().LAD.has(x)); }) ? "official" : "";
}
/** The brands, as many as there are, in one place for every server. A new one counts from the moment it is written down, before anybody outside hears of it. */
export class Brands {
  constructor(private s: Sql) { shape(s, "brands", [["CREATE TABLE brands (name TEXT PRIMARY KEY, at INTEGER NOT NULL)"]]); }
  all(): string[] { return this.s.all<{ name: string }>("SELECT name FROM brands ORDER BY name").map((r) => r.name); }
  add(names: string[], now: number): void { for (const n of names) { const b = n.normalize("NFKC").trim().toLowerCase(); if (b.replace(/[^\p{L}\p{N}]/gu, "").length >= 3) this.s.run("INSERT INTO brands (name, at) VALUES (?, ?) ON CONFLICT (name) DO NOTHING", b, now); } }
}
