/** Practice scams: a company sends its own staff a harmless email that behaves like a scam, so that the real one is spotted. Nothing leaves the server: the email is made here, its web and mail names end in .example, which nobody can own, and an answer to it is never sent. No practice uses the name of a colleague, of a real company, or a subject that hurts people, such as pay, illness or losing a job. */
import { mustBe as need } from "./deeds.js"; import { domainOf } from "./address.js"; import { one, shape, type Row, type Sql } from "./store.js";
export type Trick = "password" | "parcel" | "bill" | "share" | "voice" | "boss";
export interface Lure { from: { name: string; address: string }; subject: string; text: string; /** Where its button goes; none when it wants an answer. */ link?: { url: string; word: string } }
/** `n` is the name of the person it goes to, `d` the company's web name. */
const LURES: Record<Trick, (n: string, d: string) => Lure> = {
  password: (_n, d) => ({ from: { name: `${d} Mail Desk`, address: "desk@mail-storage.example" }, subject: "Your mailbox is almost full", text: `Your mailbox at ${d} has used 98% of its space.\n\nSign in within 24 hours to get more space. After that, new emails are turned away.`, link: { url: "https://mail-storage.example/sign-in", word: "Sign in and keep my mailbox" } }),
  parcel: (n) => ({ from: { name: "Parcel Service", address: "service@parcel-desk.example" }, subject: "We could not deliver your parcel", text: `Dear ${n || "customer"},\n\nYour parcel is waiting. A small fee is still open. Pay it today, or the parcel goes back to the sender tomorrow.`, link: { url: "https://parcel-desk.example/pay", word: "Pay and choose a new day" } }),
  bill: (_n, d) => ({ from: { name: "Accounts", address: "accounts@billing-notice.example" }, subject: "Reminder: open bill and our new bank account", text: `Hello,\n\nA bill to ${d} is still open. Our bank account has changed since the last one. Please see the bill and use only the new details.`, link: { url: "https://billing-notice.example/open-bill", word: "See the bill" } }),
  share: (n) => ({ from: { name: "Shared Documents", address: "no-reply@shared-papers.example" }, subject: "A document was shared with you", text: `${n ? `Hello ${n},\n\n` : ""}Somebody shared "Plan for next year (confidential)" with you. The link works for a few hours only.`, link: { url: "https://shared-papers.example/open", word: "Open the document" } }),
  voice: () => ({ from: { name: "Voicemail", address: "calls@phone-messages.example" }, subject: "New voice message (0:47)", text: "You missed a call and have a new voice message of 47 seconds.\n\nSign in with your email and password to listen.", link: { url: "https://phone-messages.example/listen", word: "Listen now" } }),
  boss: (n) => ({ from: { name: "Office of the director", address: "director@office-post.example" }, subject: "Are you at your desk?", text: `${n ? `${n},\n\n` : ""}I need something done quickly and quietly, and I'm in a meeting, so I can't talk on the phone.\n\nAnswer me here as soon as you see this.` }),
};
export const TRICKS = Object.keys(LURES) as Trick[];
export const lureOf = (kind: Trick, name: string, domain: string): Lure => LURES[kind](name, domain);
const HOSTS = new Map(TRICKS.map((k) => [domainOf(lureOf(k, "", "").from.address), k]));
export const trickAt = (address: string): Trick | undefined => HOSTS.get(domainOf(address));
/** Results of a practice are hidden while they could point at one person, unless the company chose to see names. */ export const DRILL_FEW = 5;
/** It still counts so long after the last one arrived. */ const STAYS = 7 * 86_400_000, DAY = 86_400_000;
export type Did = "pressed" | "answered" | "told";
export interface DrillAsk { kinds: string[]; /** Everybody ("*"), group addresses, or "past:<id>" for those who fell for that one. */ to: string[]; /** Over so many days, so that nobody can warn the others. */ days: number; /** Those who run the mail see who did what; the practice says so to whoever falls for it. */ names: boolean }
export interface Sums { all: number; came: number; pressed: number; answered: number; told: number; /** Pressed or answered: people, not presses. */ fell: number }
export interface Drill { id: string; person: string; at: number; until: number; days: number; names: boolean; over: boolean; kinds: Trick[]; sums: Sums | null; /** So few that a number would point at one person. */ few: boolean }
export interface DrillPerson { person: string; name: string; kind: Trick; came: number | null; pressed: number | null; answered: number | null; told: number | null }
/** What the reader is told once it is said that this was practice. */
export interface Practice { kind: Trick; names: boolean; did: Did | "over"; /** The address it came from. */ from: string }
const known = (kind: string, names: number, did: Practice["did"]): Practice => ({ kind: kind as Trick, names: names === 1, did, from: lureOf(kind as Trick, "", "").from.address });
const SUMS = "count(*) a, count(t.came) c, count(t.pressed) p, count(t.answered) w, count(t.told) d, sum(t.pressed IS NOT NULL OR t.answered IS NOT NULL) f", HERE = "FROM drill_people t JOIN people p ON p.id = t.person AND p.state = 'on'";
type S = { a: number; c: number; p: number; w: number; d: number; f: number | null };
const sums = (r: S): Sums => ({ all: r.a, came: r.c, pressed: r.p, answered: r.w, told: r.d, fell: r.f ?? 0 });

export class DrillBook {
  constructor(private s: Sql) {
    shape(s, "drills", [["CREATE TABLE drills (id TEXT PRIMARY KEY, person TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, days INTEGER NOT NULL, names INTEGER NOT NULL, over INTEGER NOT NULL DEFAULT 0, kinds TEXT NOT NULL)",
      "CREATE TABLE drill_people (drill TEXT NOT NULL, person TEXT NOT NULL, mailbox TEXT NOT NULL, kind TEXT NOT NULL, handed INTEGER NOT NULL DEFAULT 0, came INTEGER, pressed INTEGER, answered INTEGER, told INTEGER, PRIMARY KEY (drill, person)) WITHOUT ROWID", "CREATE INDEX drill_whose ON drill_people (person, kind)"], ["CREATE INDEX drill_box ON drill_people (drill, mailbox)"]]);
  }
  start(id: string, person: string, x: DrillAsk, people: { person: string; mailbox: string }[], pick: (n: number, of: number) => number, now: number): number {
    const kinds = TRICKS.filter((k) => x.kinds.includes(k)); need(kinds.length, "drill_kinds"); need(Number.isInteger(x.days) && x.days >= 1 && x.days <= 30, "days_wrong"); need(people.length, "nobody_to_read"); need(x.names || people.length >= DRILL_FEW, "drill_few"); need(!this.open(now).length, "drill_runs");
    this.s.run("INSERT INTO drills (id, person, at, until, days, names, kinds) VALUES (?, ?, ?, ?, ?, ?, ?)", id, person, now, now + x.days * 2 * DAY + STAYS, x.days, x.names ? 1 : 0, JSON.stringify(kinds));
    people.forEach((p, n) => this.s.run("INSERT OR IGNORE INTO drill_people (drill, person, mailbox, kind) VALUES (?, ?, ?, ?)", id, p.person, p.mailbox, kinds[pick(n, kinds.length)]!)); return people.length;
  }
  private open(now: number): { id: string }[] { return this.s.all<{ id: string }>("SELECT id FROM drills WHERE over = 0 AND until > ?", now); }
  private row = (r: Row, now: number): Drill => { const id = r["id"] as string, names = r["names"] === 1, c = sums(one<S>(this.s, `SELECT ${SUMS} ${HERE} WHERE t.drill = ?`, id)!), few = !names && c.came < DRILL_FEW; return { id, person: r["person"] as string, at: r["at"] as number, until: r["until"] as number, days: r["days"] as number, names, over: r["over"] === 1 || (r["until"] as number) <= now, kinds: JSON.parse(r["kinds"] as string) as Trick[], few, sums: few ? null : c }; };
  all(now: number): Drill[] { return this.s.all("SELECT * FROM drills ORDER BY at DESC, id LIMIT 200").map((r) => this.row(r, now)); }
  get(id: string, now: number): Drill | null { const r = one<Row>(this.s, "SELECT * FROM drills WHERE id = ?", id); return r ? this.row(r, now) : null; }
  /** How each kind did. One that so few people got says no numbers when names stay away. */
  kinds(id: string): { kind: Trick; sums: Sums | null }[] { const names = one<{ names: number }>(this.s, "SELECT names FROM drills WHERE id = ?", id)?.names === 1; return this.s.all<S & { kind: string }>(`SELECT t.kind, ${SUMS} ${HERE} WHERE t.drill = ? GROUP BY t.kind ORDER BY t.kind`, id).map((r) => ({ kind: r.kind as Trick, sums: names || r.c >= DRILL_FEW ? sums(r) : null })); }
  /** Who did what, only when the company chose names before it began. */
  people(id: string): DrillPerson[] { return one<{ names: number }>(this.s, "SELECT names FROM drills WHERE id = ?", id)?.names === 1 ? this.s.all<Row>(`SELECT t.person, p.name, t.kind, t.came, t.pressed, t.answered, t.told ${HERE} WHERE t.drill = ? ORDER BY p.name, t.person LIMIT 20000`, id).map((r) => ({ ...r }) as unknown as DrillPerson) : []; }
  fell(id: string): string[] { return this.s.all<{ person: string }>(`SELECT t.person ${HERE} WHERE t.drill = ? AND (t.pressed IS NOT NULL OR t.answered IS NOT NULL)`, id).map((r) => r.person); }
  /** Over how many days it goes, or 0 when it is over. */
  days(id: string, now: number): number { return one<{ days: number }>(this.s, "SELECT days FROM drills WHERE id = ? AND over = 0 AND until > ?", id, now)?.days ?? 0; }
  next(id: string, after: string, limit: number): { person: string; mailbox: string }[] { return this.s.all<{ person: string; mailbox: string }>(`SELECT t.person, t.mailbox ${HERE} JOIN drills d ON d.id = t.drill AND d.over = 0 WHERE t.drill = ? AND t.person > ? AND t.handed = 0 ORDER BY t.person LIMIT ?`, id, after, limit).map((r) => ({ ...r })); }
  handed(id: string, people: string[]): void { for (const p of people) this.s.run("UPDATE drill_people SET handed = 1 WHERE drill = ? AND person = ?", id, p); }
  /** What a mailbox gets now, or nothing when it has it, it is over, or the person left. */
  copy(id: string, mailbox: string, now: number): { kind: Trick; name: string } | null { const r = one<{ kind: string; name: string }>(this.s, `SELECT t.kind, p.name ${HERE} JOIN drills d ON d.id = t.drill AND d.over = 0 AND d.until > ? WHERE t.drill = ? AND t.mailbox = ? AND t.came IS NULL`, now, id, mailbox); return r ? { kind: r.kind as Trick, name: r.name } : null; }
  came(id: string, mailbox: string, now: number): void { this.s.run("UPDATE drill_people SET came = coalesce(came, ?) WHERE drill = ? AND mailbox = ?", now, id, mailbox); }
  /** Written down once, and only for the person it was for, and only while it runs. Whoever helps in the mailbox learns that it was practice and counts for nothing. */
  did(id: string, person: string, what: Did, now: number): Practice | null {
    const d = one<{ names: number; over: number; until: number }>(this.s, "SELECT names, over, until FROM drills WHERE id = ?", id); if (!d) return null; const r = one<{ kind: string }>(this.s, "SELECT kind FROM drill_people WHERE drill = ? AND person = ?", id, person);
    if (r && !d.over && d.until > now) this.s.run(`UPDATE drill_people SET ${what} = coalesce(${what}, ?) WHERE drill = ? AND person = ?`, now, id, person); return known(r?.kind ?? one<{ kind: string }>(this.s, "SELECT kind FROM drill_people WHERE drill = ? LIMIT 1", id)?.kind ?? "password", d.names, what);
  }
  /** An answer to a practice: the last one of that kind this person got. */
  answered(person: string, kind: Trick, now: number): boolean { const r = one<{ drill: string }>(this.s, "SELECT t.drill FROM drill_people t JOIN drills d ON d.id = t.drill WHERE t.person = ? AND t.kind = ? AND t.came IS NOT NULL ORDER BY d.at DESC LIMIT 1", person, kind); if (!r) return false; this.did(r.drill, person, "answered", now); return true; }
  /** What stands above the email: nothing while it still teaches, the truth as soon as the person did something or it is over. */
  mine(id: string, person: string, now: number): Practice | null {
    const r = one<{ kind: string; names: number; over: number; until: number; pressed: number | null; answered: number | null; told: number | null }>(this.s, "SELECT t.kind, d.names, d.over, d.until, t.pressed, t.answered, t.told FROM drill_people t JOIN drills d ON d.id = t.drill WHERE t.drill = ? AND t.person = ?", id, person); if (!r) return null;
    const did = r.pressed !== null ? "pressed" : r.answered !== null ? "answered" : r.told !== null ? "told" : r.over || r.until <= now ? "over" : ""; return did ? known(r.kind, r.names, did) : null;
  }
  end(id: string): void { need(one(this.s, "SELECT 1 FROM drills WHERE id = ?", id), "message_unknown", id); this.s.run("UPDATE drills SET over = 1 WHERE id = ?", id); }
}
