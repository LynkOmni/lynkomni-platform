/** One company on the system: its domains, mailboxes, addresses, people, and who forwards to whom. Every company has a database of its
 * own, so nothing here can answer a question about another one. The map from a domain to its company is `Registry`, kept apart. */
import { below } from "./bytes.js"; import { Rooms, type Room, type RoomName, type RoomUse } from "./meet.js"; import type { Taken } from "./suits.js";
import { BYE_STEP, ByeBook, type ByeState } from "./closing.js"; import { Checks, type Check, type CheckAsk, type Checker } from "./check.js";
import { LINK_STEP, LinkBook, houseOf, type PlaceMark, type PlaceRow, type PlaceSaid } from "./links.js"; import { LOOK_STEP, OwnLook, type HostState, type Mode, type OwnHost } from "./ownlook.js"; import { Doors, type Door, type Scoped } from "./doors.js"; import { Linked, type MoneyFor, type Off, type StaffRow } from "./linked.js"; import type { Picture } from "./picture.js";
import { keyFor, Keys, type KeyHow, type KeyKind, type KnownKey, type OwnKey, type ReadKey } from "./keys.js"; import type { LeakDay, LeakRules } from "./leaks.js"; import type { MarkRules } from "./secrecy.js"; import { SafeBook, type SafeRule } from "./safebook.js"; import { TargetBook, type Target } from "./target.js"; import { AlikeBook, namesLike, type AlikeHow, type AlikeSays, type AlikeSeen, type AlikeState } from "./alike.js"; import { DrillBook, type Did, type Drill, type DrillAsk, type DrillPerson, type Practice, type Sums, type Trick } from "./drill.js"; import { FenceBook, fencesOf, outside, type FenceDevice, type Fences, type FenceWhy, type Hours, type Stand } from "./fences.js"; import { aboutWhom, Twos, type TwoAsk, type TwoRow, type TwoRules } from "./two.js"; import { Doctor, DOCTOR_STEP, type Health, type WentRow } from "./doctor.js"; import { Trusts, type TrustMail } from "./trust.js"; import { Shield, SHIELD_STEP, type NameReport, type ShieldSum } from "./shield.js"; import { NAMED_STEP, Named, type Auto, type AutoSet } from "./named.js"; import { FILED_STEP, Files, type Filed } from "./filed.js"; import { MARK_STEP, Marks, type Mark, type Paper } from "./mark.js"; import type { Shown } from "./drawing.js"; import { Works, WORK_STEP } from "./works.js"; import type { WorkMade } from "./work.js";
import type { Turn } from "./turn.js"; import { Cases, type Case, type CaseAsk, type Hunt, type Span } from "./cases.js";
import { Stops, STOP_STEP, type StopChange } from "./stops.js";
import { pushOk, type PushTo, type Ringer } from "./push.js";
import { ordered, marks, one, pieces, shape, type Sql } from "./store.js";
import { checkDesign, type Design, type Details, type Signature } from "./signature.js";
import { Deeds, type Deed, type DeedAsk, type Doneness, type Onward, type SealAt, SealsApart, type Whole } from "./deeds.js";
import { OldMoves, type HouseMove, type HouseState, type HouseTold, type OldSeenHere } from "./oldmoves.js"; import type { FirmKind } from "./oldfirm.js"; import { domainIn, inside, Roles, RUNS, type Duty, type Role, type Touch } from "./roles.js";
import { faceOf, facesOf } from "./faces.js"; import { Smarts, type SmartState } from "./smart.js"; import { Shut, type Missed, type ShutBox } from "./shut.js"; import { Musts, type Must, type MustAsk, type MustReader } from "./must.js"; import { HouseRules, type Figures, type Flow, type Keep, type Report, type LineRule } from "./house.js";
import { asciiDomain, domainOf, isAddress, localOf, plain, withoutPlus } from "./address.js";

export type MailboxKind = "person" | "shared" | "desk" | "machine";
/** desk: a help desk gives the one answer (support@); machine: only programs read it (postmaster@, dmarc-reports@). */
export interface MailboxInfo { id: string; address: string; name: string; kind: MailboxKind; state: "on" | "paused" | "closed"; secret: boolean; branch: string }
/** When an email climbs: all of it, only bills from services, or only when a person sends it up. */
export type When = "all" | "bills" | "person";
export interface Step { from: string; to: string; when: When; /** So many minutes after an email came in and nobody opened it, the next ones are called; 0 is never. */ within?: number }
/** One step of the ladder as the map shows it: which mailboxes it reaches, and which addresses outside. */
export interface Rung extends Step { within: number; boxes: string[]; outside: string[] }
const CALL_MOST = 14 * 1440;
export type Right = "read" | "answer" | "manage";
const RIGHTS: Right[] = ["read", "answer", "manage"];
import { MailError } from "./wrong.js"; import { GrowBook, type GrowSays } from "./grow.js"; import { Allowance, type DayUsed } from "./allowance.js"; import { FigureBook, type Figure, type Figures as DaySums } from "./figures.js"; import { RingBook, type Ring, type Sign } from "./rings.js"; import { limitsOfPlan, PlanBook, type PlanPrices, type PlanSaid, type PlanWish } from "./plans.js"; import { Brands, whyNot, type Why } from "./official.js"; import { CheckBook } from "./checked.js"; import { RegionBook, type RegionState } from "./region.js"; import { SsoBook, type ListRow, type ScimSeen, type ScimWant, type SsoRules, type SsoSeen, placeText } from "./sso.js"; import { SIGN_STEP, SignRules, landOk, type SignRule } from "./signs.js"; export { MailError };
const need = (ok: unknown, code: string, detail = ""): void => { if (!ok) throw new MailError(code, detail); };

const SHAPE = [[
  "CREATE TABLE domains (name TEXT PRIMARY KEY, branch TEXT NOT NULL, catch_all TEXT, state TEXT NOT NULL DEFAULT 'on')",
  "CREATE TABLE mailboxes (id TEXT PRIMARY KEY, address TEXT NOT NULL UNIQUE, name TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'on', secret INTEGER NOT NULL DEFAULT 0, branch TEXT NOT NULL)",
  "CREATE TABLE addresses (address TEXT PRIMARY KEY, mailbox TEXT, team TEXT)",
  "CREATE INDEX addresses_mailbox ON addresses (mailbox)",
  "CREATE TABLE teams (id TEXT PRIMARY KEY, address TEXT NOT NULL UNIQUE, name TEXT NOT NULL)",
  "CREATE TABLE team_members (team TEXT NOT NULL, member TEXT NOT NULL, PRIMARY KEY (team, member))",
  "CREATE TABLE steps (from_box TEXT NOT NULL, to_address TEXT NOT NULL, climbs TEXT NOT NULL, PRIMARY KEY (from_box, to_address))",
  "CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'on')",
  "CREATE TABLE access (person TEXT NOT NULL, mailbox TEXT NOT NULL, may TEXT NOT NULL, PRIMARY KEY (person, mailbox))",
  "CREATE INDEX access_mailbox ON access (mailbox)",
  "CREATE TABLE claims (name TEXT PRIMARY KEY, mailbox TEXT NOT NULL, at INTEGER NOT NULL)",
], [
  "CREATE TABLE details (person TEXT PRIMARY KEY, data TEXT NOT NULL)",
  "CREATE TABLE photos (owner TEXT PRIMARY KEY, picture TEXT NOT NULL)",
  "CREATE TABLE masters (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL)",
  "CREATE TABLE master_of (address TEXT PRIMARY KEY, master TEXT NOT NULL, person TEXT)",
], ["CREATE TABLE admins (person TEXT PRIMARY KEY, kind TEXT NOT NULL)"], ["CREATE TABLE looks (person TEXT PRIMARY KEY, data TEXT NOT NULL)"], ["CREATE TABLE owners (mailbox TEXT PRIMARY KEY, person TEXT NOT NULL)"], ["ALTER TABLE people ADD COLUMN login TEXT NOT NULL DEFAULT ''", "ALTER TABLE domains ADD COLUMN proof TEXT NOT NULL DEFAULT ''"], ["CREATE TABLE pushes (endpoint TEXT PRIMARY KEY, person TEXT NOT NULL, session TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE INDEX pushes_person ON pushes (person, at)"], ["CREATE TABLE ready (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL)"], [
  "CREATE TABLE hidden (address TEXT PRIMARY KEY, mailbox TEXT NOT NULL, label TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'on', made INTEGER NOT NULL)", "CREATE INDEX hidden_mailbox ON hidden (mailbox)",
  "CREATE TABLE stops (address TEXT PRIMARY KEY, at INTEGER NOT NULL, mailbox TEXT NOT NULL)",
], [
  "CREATE TABLE cal_shares (home TEXT NOT NULL, cal TEXT NOT NULL, mailbox TEXT NOT NULL, may TEXT NOT NULL, PRIMARY KEY (home, cal, mailbox))", "CREATE INDEX cal_shares_to ON cal_shares (mailbox)",
], [
  "ALTER TABLE access ADD COLUMN until INTEGER", "ALTER TABLE access ADD COLUMN by_person TEXT NOT NULL DEFAULT ''", "CREATE INDEX access_until ON access (until) WHERE until IS NOT NULL",
  "CREATE TABLE hands (mailbox TEXT PRIMARY KEY, person TEXT NOT NULL, to_person TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER, note TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)",
], ["ALTER TABLE steps ADD COLUMN within INTEGER NOT NULL DEFAULT 0"], ["CREATE TABLE keys (name TEXT PRIMARY KEY, key TEXT NOT NULL, at INTEGER NOT NULL)"], STOP_STEP, WORK_STEP, SIGN_STEP, SHIELD_STEP, LOOK_STEP, LINK_STEP, DOCTOR_STEP, MARK_STEP, FILED_STEP, NAMED_STEP, ["ALTER TABLE mailboxes ADD COLUMN face TEXT", "CREATE INDEX mailboxes_face ON mailboxes (face)"]];
/** Somebody who helps in another person's mailbox, on that person's word. */
export interface Helper { person: string; name: string; may: Right; until: number | null }
/** A mailbox that went from one person to the next, for good or for some days. */
export interface Hand { from: string; to: string; at: number; until: number | null; note: string }
/** Words for addresses that say nothing about anybody. */
const QUIET = "amber brave calm clear cool dawn early easy fair fresh gentle golden green happy jolly kind light lucky mellow merry misty noble open plain proud quick quiet rapid royal silver simple smooth soft steady still sunny swift tidy warm wise".split(" "), THINGS = "apple arrow bay bell bird boat book breeze bridge brook canyon cedar cloud coral creek delta drum field forest garden harbor hill island lake lantern leaf maple meadow moon ocean palm pebble pine reef river sail shore stone tree wave".split(" ");
/** An address that belongs to one mailbox but not to a name: given to one shop or one page, and stopped at any time. */
export interface Hidden { address: string; label: string; on: boolean; made: number }
const FILLED = /^work:([^@\n]{0,200})$/i;
export type CalMay = "busy" | "see" | "edit";
export interface Limits { mailboxes: number | null; domains: number | null; levels: number | null; teams: number | null; catch_all: boolean; masters: number | null }
export const NO_LIMITS: Limits = { mailboxes: null, domains: null, levels: null, teams: null, catch_all: true, masters: null };

export class Company {
  private olds: OldMoves; private shut: Shut; private keys: Keys; private sso: SsoBook; private plan: PlanBook; private grow: GrowBook; private deeds: Deeds; private roles: Roles; private house: HouseRules; private cases: Cases; private checks: Checks; private twos: Twos; private fences: FenceBook; private safe: SafeBook; private aims: TargetBook; private drill: DrillBook; private alikes: AlikeBook; private stoppedAt = new Map<string, number>(); private places: Rooms; private must: Musts; private smart: Smarts; private list: Stops; private made: Works; private signs: SignRules; private names: Shield; private marks: Marks; private filed: Files; private auto: Named; private doctor: Doctor; private trusts: Trusts; private own: OwnLook; private linked: Linked; private doors: Doors; private webs: LinkBook;
  constructor(private s: Sql, readonly id: string, public limits: Limits = NO_LIMITS) { shape(s, "company", SHAPE); shape(s, "bye", [BYE_STEP]); this.olds = new OldMoves(s); this.shut = new Shut(s); this.deeds = new Deeds(s); this.keys = new Keys(s); this.sso = new SsoBook(s); this.plan = new PlanBook(s); this.grow = new GrowBook(s); shape(s, "shared_own", [["CREATE TABLE shared_own (address TEXT PRIMARY KEY)"]]); this.marks = new Marks(s); this.filed = new Files(s); this.auto = new Named(s); this.cases = new Cases(s); this.checks = new Checks(s); this.twos = new Twos(s); this.fences = new FenceBook(s); this.safe = new SafeBook(s); this.aims = new TargetBook(s); this.drill = new DrillBook(s); this.alikes = new AlikeBook(s); this.places = new Rooms(s); this.roles = new Roles(s); this.list = new Stops(s); this.signs = new SignRules(s); this.names = new Shield(s); this.doctor = new Doctor(s); this.trusts = new Trusts(s); this.own = new OwnLook(s); this.linked = new Linked(s); this.doors = new Doors(s); this.webs = new LinkBook(s); this.made = new Works(s); this.house = new HouseRules(s); this.must = new Musts(s); this.smart = new Smarts(s); }
  private count = (sql: string, ...p: string[]): number => one<{ n: number }>(this.s, sql, ...p)!.n;

  addDomain(name: string, branch = "main"): string {
    const d = asciiDomain(name); need(d.includes("."), "domain_wrong", name);
    if (one(this.s, "SELECT 1 FROM domains WHERE name = ?", d)) return d;
    need(this.limits.domains === null || this.count("SELECT count(*) n FROM domains") < this.limits.domains, "domains_full", String(this.limits.domains));
    this.s.run("INSERT INTO domains (name, branch) VALUES (?, ?)", d, branch); return d;
  }
  /** Asks for a domain. It waits, and nothing works on it, until its owner's records hold the word given back here. */
  askDomain(name: string, word: string, branch = "main"): { name: string; state: string; proof: string } {
    const d = asciiDomain(name); need(d.includes("."), "domain_wrong", name); const r = one<{ state: string; proof: string }>(this.s, "SELECT state, proof FROM domains WHERE name = ?", d); if (r) return { name: d, ...r };
    need(this.limits.domains === null || this.count("SELECT count(*) n FROM domains") < this.limits.domains, "domains_full", String(this.limits.domains)); this.s.run("INSERT INTO domains (name, branch, state, proof) VALUES (?, ?, 'waiting', ?)", d, branch, word); return { name: d, state: "waiting", proof: word };
  }
  domainOn(name: string): void { need(this.s.run("UPDATE domains SET state = 'on' WHERE name = ?", asciiDomain(name)), "domain_unknown", name); }
  /** Only a domain nobody has an address on can go. */
  // the company look: a logo and a web address of the company's own
  setLogo(mode: Mode, p: Picture | null): void { this.own.setLogo(mode, p); }
  logo(): ReturnType<OwnLook["logo"]> { return this.own.logo(); }
  named(): string { return this.own.name(); }
  /** Who sees the days about money that come from the other services. */
  linkedMoney(): MoneyFor { return this.linked.money; }
  setLinkedMoney(v: MoneyFor): void { this.linked.setMoney(v); }
  /** The mailboxes whose emails may stand on a customer's page: only those that are open, each since its own yes. */
  crmPages(): { mailbox: string; address: string; since: number }[] { return this.linked.pages().flatMap((p) => { const r = one(this.s, "SELECT * FROM mailboxes WHERE id = ?", p.mailbox), b = r ? this.info(r) : null; return b?.state === "on" ? [{ ...p, address: b.address }] : []; }); }
  crmPage(mailbox: string, on: boolean, now: number): void { this.mailbox(mailbox); this.linked.setPage(mailbox, on, now); }
  /** Only a mailbox that several people answer together: never somebody's own, never a secret one. */
  chatBoxes(): string[] { return this.sharedOf(this.linked.beside()); }
  flowBoxes(): string[] { return this.sharedOf(this.linked.flowing()); }
  private sharedOf(l: string[]): string[] { const own = new Set(this.ownedBoxes()), on = new Set(l); return this.mailboxes().filter((b) => on.has(b.id) && b.state === "on" && !b.secret && !own.has(b.id)).map((b) => b.id); }
  private onlyShared(mailbox: string, on: boolean): void { const b = this.mailbox(mailbox); need(!on || !b.secret && b.kind !== "machine" && !this.ownedBoxes().includes(b.id), "shared_only", b.name); }
  chatBox(mailbox: string, on: boolean): void { this.onlyShared(mailbox, on); this.linked.setBeside(mailbox, on); }
  flowBox(mailbox: string, on: boolean): void { this.onlyShared(mailbox, on); this.linked.setFlowing(mailbox, on); }
  /** Who works here under this address, whether or not they have a mailbox of their own. */
  mateAt(address: string): { person: string; name: string } | null { const p = this.people().find((x) => x.state === "on" && plain(x.login) === plain(address)); return p ? { person: p.id, name: p.name } : null; }
  /** The person who signs in with this address and has a mailbox of their own, for a service that asks for exactly that person. */
  doorOwner(address: string): { person: string; box: string } | null { const p = this.people().find((x) => x.state === "on" && plain(x.login) === plain(address)), box = p ? this.ownBoxes(p.id)[0] : ""; return p && box ? { person: p.id, box } : null; }
  doorAsk(request: string, person: string, scope: Scoped, now: number): { ref: string; fresh: boolean } { return this.doors.ask(request, person, scope, now); }
  doorsOf(person: string, now: number): Door[] { return this.doors.all(person, now); }
  /** A yes that still counts: its person still works here and still has the mailbox. */
  doorAt(ref: string): (Door & { box: string }) | null { const d = this.doors.of(ref), box = d && this.person(d.person)?.state === "on" ? this.ownBoxes(d.person)[0] ?? "" : ""; return d && box ? { ...d, box } : null; }
  /** The people whose alert for this mailbox rings in LynkOmni's bell too: their own mailbox, or one they are called for by name. */
  bellsFor(mailbox: string, people: string[] | null): string[] { const l = this.doors.bells().filter((d) => this.person(d.person)?.state === "on"); return l.filter((d) => people ? people.includes(d.person) : this.ownBoxes(d.person).includes(mailbox)).map((d) => d.ref); }
  doorYes(ref: string, now: number): void { this.doors.yes(ref, now); }
  doorEnd(ref: string): void { this.doors.end(ref); }
  staffTies(): [string, string][] { return [...this.linked.staff()]; }
  staffTie(number: string, person: string): void { if (person) need(this.person(person)?.state === "on", "person_unknown", person); this.linked.tie(number, person); }
  staffOffs(rows: StaffRow[]): Off[] { return this.linked.offsAre(rows); }
  offNow(): Off[] { return this.linked.offs(); }
  setNamed(name: string): void { this.own.setName(name); }
  /** An email that somebody reported, or that was pulled back, led to these places. Our own are never among them. */
  tellPlaces(who: string, family: string, places: string[], now: number): void { const own = new Set(this.domains().map((d) => houseOf(d.name))); this.webs.tell(who, family, places.filter((p) => !own.has(p)), now); }
  untellPlaces(who: string, family: string): void { this.webs.untell(who, family); }
  placesSaid(places: string[], now: number): PlaceSaid[] { return this.webs.of(places, now); }
  markPlace(place: string, mark: PlaceMark, by: string, now: number): string { return this.webs.mark(place, mark, by, this.domains().map((d) => d.name), now); }
  placeList(now: number): PlaceRow[] { return this.webs.list(now); }
  webHost(): OwnHost | null { return this.own.host(); }
  askHost(host: string, now: number): string { return this.own.askHost(host, this.domains().filter((d) => d.state === "on").map((d) => d.name), now); }
  hostSays(host: string, state: HostState, now: number): void { this.own.hostSays(host, state, now); }
  dropHost(): string { return this.own.dropHost(); }
  // the logo beside the name in other mail services
  mark(domain: string): Mark | null { return this.marks.of(domain); }
  markDraw(domain: string, id: string, file: string | null, look: Shown, now: number): void { this.marks.draw(domain, id, file, this.named() || domain, look, now); }
  markSeal(domain: string, id: string, paper: Paper, now: number): void { this.marks.seal(domain, id, paper, now); }
  markUnseal(domain: string, now: number): string { return this.marks.unseal(domain, this.named() || domain, now); }
  markDrop(domain: string): string { return this.marks.drop(domain); }
  marksEnding(now: number): { domain: string; until: number }[] { return this.marks.ending(now); }
  hostBelow(domain: string): string { return this.own.below(domain); }
  dropDomain(name: string): void { const d = asciiDomain(name); need(!this.s.all<{ address: string }>("SELECT address FROM addresses").some((r) => domainOf(r.address) === d), "domain_used", d); this.s.run("DELETE FROM domains WHERE name = ?", d); this.signs.gone("domain", d); this.names.forget(d); this.doctor.forget(d); }
  domains(): { name: string; branch: string; catch_all: string | null; state: string; proof: string }[] { return this.s.all("SELECT name, branch, catch_all, state, proof FROM domains ORDER BY name"); }
  /** Mail to an address nobody has arrives in this mailbox; null sends it back to its sender instead. */
  setCatchAll(domain: string, mailbox: string | null): void {
    need(this.limits.catch_all || mailbox === null, "not_in_plan", "catch_all"); if (mailbox) this.mailbox(mailbox);
    need(this.s.run("UPDATE domains SET catch_all = ? WHERE name = ?", mailbox, asciiDomain(domain)), "domain_unknown", domain);
  }
  private ours(address: string): { address: string; branch: string } {
    const a = plain(address); need(a && isAddress(a), "address_wrong", address);
    need(!localOf(a).includes("+"), "address_plus", address);                          // name+shop@ works by itself and is nobody's own
    if (one(this.s, "SELECT 1 FROM shared_own WHERE address = ?", a)) return { address: a, branch: "main" }; const d = one<{ branch: string; state: string }>(this.s, "SELECT branch, state FROM domains WHERE name = ?", domainOf(a)); need(d, "domain_unknown", domainOf(a)); need(d!.state === "on", "domain_waiting", domainOf(a));
    return { address: a, branch: d!.branch };
  }
  addMailbox(id: string, address: string, name: string, opt: { kind?: MailboxKind; secret?: boolean } = {}): MailboxInfo {
    const o = this.ours(address);
    need(/^[a-z0-9][a-z0-9_-]{2,63}$/.test(id), "id_wrong", id); need(!this.isTaken(o.address), "address_taken", o.address);
    need(this.limits.mailboxes === null || this.count("SELECT count(*) n FROM mailboxes WHERE state != 'closed'") < this.limits.mailboxes, "mailboxes_full", String(this.limits.mailboxes));
    this.s.tx(() => {
      this.s.run("INSERT INTO mailboxes (id, address, name, kind, secret, branch) VALUES (?, ?, ?, ?, ?, ?)", id, o.address, name, opt.kind ?? "person", opt.secret ? 1 : 0, o.branch);
      this.s.run("INSERT INTO addresses (address, mailbox) VALUES (?, ?)", o.address, id);
    });
    return this.mailbox(id);
  }
  private info = (r: Record<string, unknown>): MailboxInfo => ({ id: r["id"] as string, address: r["address"] as string, name: r["name"] as string, kind: r["kind"] as MailboxKind, state: r["state"] as MailboxInfo["state"], secret: r["secret"] === 1, branch: r["branch"] as string });
  mailbox(id: string): MailboxInfo { const r = one(this.s, "SELECT * FROM mailboxes WHERE id = ?", id); need(r, "mailbox_unknown", id); return this.info(r!); }
  /** The addresses of the people here who carry this name, when the email does not come from one of them: a stranger who signs as the boss. */
  called(name: string, from: string): string[] {
    const l = facesOf(name); if (!l.length || one(this.s, "SELECT 1 FROM addresses WHERE address = ?", plain(from))) return [];
    if (one(this.s, "SELECT 1 FROM mailboxes WHERE face IS NULL LIMIT 1")) this.s.tx(() => { for (const r of this.s.all<{ id: string; name: string }>("SELECT id, name FROM mailboxes WHERE face IS NULL")) this.s.run("UPDATE mailboxes SET face = ? WHERE id = ?", faceOf(r.name), r.id); });      // a new or changed name is read the first time somebody asks
    return this.s.all<{ address: string }>(`SELECT address FROM mailboxes WHERE face IN (${marks(l.length)}) AND kind = 'person' AND state = 'on' LIMIT 5`, ...l).map((r) => r.address);
  }
  mailboxes(): MailboxInfo[] { return this.s.all("SELECT * FROM mailboxes ORDER BY address").map(this.info); }
  /** Closing takes nothing away: everything in it stays, and so do its names, its rights and its rooms, until it opens again. */
  setState(id: string, state: MailboxInfo["state"], now = Date.now()): void { const was = this.mailbox(id).state; if (was === "closed" && state !== "closed") { this.openAgain([id], now, state); return; } this.s.run("UPDATE mailboxes SET state = ? WHERE id = ?", state, id); if (state === "closed" && was !== "closed") this.shut.put(id, now); }
  /** Opens closed mailboxes, all of them or none. Answers with the meetings that lost their room to somebody else meanwhile. */
  openAgain(ids: string[], now: number, state: "on" | "paused" = "on", by?: { who: string; device: string }): { count: number; lost: { home: string; uid: string }[] } {
    return this.s.tx(() => {
      const l = [...new Set(ids)].filter((id) => this.mailbox(id).state === "closed"), open = this.count("SELECT count(*) n FROM mailboxes WHERE state != 'closed'"); need(this.limits.mailboxes === null || open + l.length <= this.limits.mailboxes, "mailboxes_full", String(this.limits.mailboxes));
      for (const id of l) { this.s.run("UPDATE mailboxes SET state = ? WHERE id = ?", state, id); this.shut.put(id, 0); if (by) this.deeds.note({ ...by, what: "run.box.state", about: { mailbox: id, state } }, now); } return { count: l.length, lost: l.flatMap((id) => this.places.back(id, now).map((uid) => ({ home: id, uid }))) };
    });
  }
  shutBoxes(): { rows: ShutBox[]; again: ReturnType<Shut["again"]> } { return { rows: this.shut.boxes(), again: this.shut.again() }; }
  shutAny(): boolean { return this.shut.any(); }
  /** Who wrote to a mailbox while it was closed, and which of it arrived after all. */
  missedIn(id: string, after = 0): { rows: Missed[]; next: number; missed: number; came: number } { this.mailbox(id); return this.shut.names(id, after); }
  shutSoft(ids: string[], now: number): boolean { return this.shut.soft(ids, now); }
  missed(ids: string[], family: string, sender: string, now: number): void { this.shut.miss(ids, family, sender, now); }
  cameAfter(id: string, family: string, now: number): void { this.shut.came(id, family, now); }
  addAlias(mailbox: string, address: string): string {
    const o = this.ours(address); this.mailbox(mailbox); need(!this.isTaken(o.address), "address_taken", o.address);
    this.s.run("INSERT INTO addresses (address, mailbox) VALUES (?, ?)", o.address, mailbox); return o.address;
  }
  dropAlias(address: string): void {
    const a = plain(address); need(!one(this.s, "SELECT 1 FROM mailboxes WHERE address = ?", a), "address_main", a);
    need(this.s.run("DELETE FROM addresses WHERE address = ? AND mailbox IS NOT NULL", a), "address_unknown", a);
  }
  addressesOf(mailbox: string): string[] { return this.s.all<{ address: string }>("SELECT address FROM addresses WHERE mailbox = ? ORDER BY address", mailbox).map((r) => r.address); }

  /** One address that reaches a team. A member is a mailbox of ours, another team, or an outside address. */
  addTeam(id: string, address: string, name: string, members: string[]): void {
    const o = this.ours(address); need(!this.isTaken(o.address), "address_taken", o.address);
    need(this.limits.teams === null || this.count("SELECT count(*) n FROM teams") < this.limits.teams, "teams_full", String(this.limits.teams));
    this.s.tx(() => { this.s.run("INSERT INTO teams (id, address, name) VALUES (?, ?, ?)", id, o.address, name); this.s.run("INSERT INTO addresses (address, team) VALUES (?, ?)", o.address, id); this.setMembers(id, members); });
  }
  /** A group can fill itself: "work:sales" is everybody whose work says Sales, "work:" is everybody. New people are in it from their first day, and leaving takes them out. */
  private filled(member: string): string[] { const w = FILLED.exec(member)?.[1]; if (w === undefined) return [member]; return this.people().filter((p) => p.state === "on" && (!w || p.role.trim().toLowerCase() === w)).map((p) => this.ownBox(p.id)?.address ?? "").filter(Boolean); }
  setMembers(team: string, members: string[]): void {
    const list = [...new Set(members.map((m) => { const w = FILLED.exec(m); if (w) return `work:${w[1]!.trim().toLowerCase()}`; const a = plain(m); need(a && isAddress(a), "address_wrong", m); return a; }))];
    this.s.tx(() => { this.s.run("DELETE FROM team_members WHERE team = ?", team); for (const m of list) this.s.run("INSERT INTO team_members (team, member) VALUES (?, ?)", team, m); });
  }

  /** A new address for one use. It never belonged to anybody else, and never will: a stopped one is kept, so nobody can take it over and get the mail of the person before. */
  hide(mailbox: string, domain: string, label: string, now: number, max: number | null = null): Hidden {
    this.mailbox(mailbox); need(max === null || this.count("SELECT count(*) n FROM hidden WHERE mailbox = ?", mailbox) < max, "hidden_full", String(max)); const pick = (l: string[]): string => l[below(l.length)]!;
    for (let i = 0; i < 50; i++) { const { address } = this.ours(`${pick(QUIET)}-${pick(THINGS)}-${100 + below(900)}@${domain}`); if (this.isTaken(address)) continue; this.s.tx(() => { this.s.run("INSERT INTO hidden (address, mailbox, label, made) VALUES (?, ?, ?, ?)", address, mailbox, label.trim().slice(0, 100), now); this.s.run("INSERT INTO addresses (address, mailbox) VALUES (?, ?)", address, mailbox); }); return { address, label: label.trim().slice(0, 100), on: true, made: now }; }
    throw new MailError("address_taken", domain);
  }
  // ---- calendars several mailboxes share -----------------------------------------------------------------------------------------------
  /** `cal` lies in the mailbox `home`; "" as `may` ends it. busy: only that the time is taken. */
  shareCal(home: string, cal: string, mailbox: string, may: CalMay | ""): void { this.mailbox(home); this.mailbox(mailbox); need(home !== mailbox, "share_with_itself"); if (!may) { this.s.run("DELETE FROM cal_shares WHERE home = ? AND cal = ? AND mailbox = ?", home, cal, mailbox); return; } need(["busy", "see", "edit"].includes(may), "asked_wrong", "may"); this.s.run("INSERT INTO cal_shares (home, cal, mailbox, may) VALUES (?, ?, ?, ?) ON CONFLICT (home, cal, mailbox) DO UPDATE SET may = excluded.may", home, cal, mailbox, may); }
  endCal(home: string, cal: string): void { this.s.run("DELETE FROM cal_shares WHERE home = ? AND cal = ?", home, cal); }
  calWith(home: string, cal = ""): { cal: string; mailbox: string; name: string; address: string; may: CalMay }[] { return this.s.all(`SELECT c.cal, c.mailbox, c.may, m.name, m.address FROM cal_shares c JOIN mailboxes m ON m.id = c.mailbox WHERE c.home = ? ${cal ? "AND c.cal = ?" : ""} AND m.state != 'closed' ORDER BY m.name, m.address`, home, ...(cal ? [cal] : [])).map((r) => ({ cal: r["cal"] as string, mailbox: r["mailbox"] as string, name: r["name"] as string, address: r["address"] as string, may: r["may"] as CalMay })); }
  /** The calendars of other mailboxes this one may look into. */
  calFor(mailbox: string): { home: string; cal: string; may: CalMay; name: string; address: string }[] { return this.s.all("SELECT c.home, c.cal, c.may, m.name, m.address FROM cal_shares c JOIN mailboxes m ON m.id = c.home WHERE c.mailbox = ? AND m.state != 'closed' ORDER BY m.name, c.cal LIMIT 200", mailbox).map((r) => ({ home: r["home"] as string, cal: r["cal"] as string, may: r["may"] as CalMay, name: r["name"] as string, address: r["address"] as string })); }
  hiddenOf(mailbox: string): Hidden[] { return this.s.all("SELECT address, label, state, made FROM hidden WHERE mailbox = ? ORDER BY made DESC, address", mailbox).map((r) => ({ address: r["address"] as string, label: r["label"] as string, on: r["state"] === "on", made: r["made"] as number })); }
  /** Stopped, its mail is refused like that of an address nobody has. */
  setHidden(mailbox: string, address: string, to: { on?: boolean; label?: string }): void {
    const a = plain(address); need(one(this.s, "SELECT 1 FROM hidden WHERE address = ? AND mailbox = ?", a, mailbox), "address_unknown", a);
    this.s.tx(() => { if (to.label !== undefined) this.s.run("UPDATE hidden SET label = ? WHERE address = ?", to.label.trim().slice(0, 100), a); if (to.on !== undefined) { this.s.run("UPDATE hidden SET state = ? WHERE address = ?", to.on ? "on" : "off", a); if (to.on) this.s.run("INSERT OR IGNORE INTO addresses (address, mailbox) VALUES (?, ?)", a, mailbox); else this.s.run("DELETE FROM addresses WHERE address = ?", a); } });
  }
  isHidden(address: string): boolean { return one(this.s, "SELECT 1 FROM hidden WHERE address = ?", plain(address)) !== undefined; }
  private isTaken(a: string): boolean { return one(this.s, "SELECT 1 FROM addresses WHERE address = ? UNION SELECT 1 FROM hidden WHERE address = ?", a, a) !== undefined; }
  /** People who asked not to get offers any more, from any mailbox of this company. Bills, answers and everything they asked for still reach them. */
  stop(address: string, mailbox: string, now: number): void { this.list.stop(address, mailbox, now); }
  unstop(address: string, now: number): void { this.list.unstop(address, now); }
  stopped(addresses: string[]): string[] { return this.list.which(addresses); }
  stops(): ReturnType<Stops["all"]> { return this.list.all(); }
  stopsOut(): ReturnType<Stops["out"]> { return this.list.out(); }
  stopsTraded(sent: StopChange[], got: StopChange[], next: string): { more: boolean } { return this.list.traded(sent, got, next); }

  /** Where an email to this address goes: the mailboxes of ours, and outside addresses a team holds. `found` false means that nobody gets it; `via` "" that nobody has it. `closed`: mailboxes it would have reached that are closed now. `waits`: one of these mailboxes still waits for an email that came while it was closed. */
  route(address: string): { found: boolean; boxes: MailboxInfo[]; outside: string[]; closed: string[]; waits: boolean; via: "address" | "plus" | "team" | "catch_all" | "" } {
    const boxes = new Map<string, MailboxInfo>(), outside = new Set<string>(), closed = new Set<string>(), seen = new Set<string>();
    let via: "address" | "plus" | "team" | "catch_all" | "" = "";
    const visit = (addr: string, top: boolean): void => {
      if (seen.has(addr) || seen.size > 20_000) return; seen.add(addr);                 // a team inside itself ends here
      if (one(this.s, "SELECT 1 FROM hidden WHERE address IN (?, ?) AND state = 'off'", addr, withoutPlus(addr).address)) return;
      let r = one<{ mailbox: string | null; team: string | null }>(this.s, "SELECT mailbox, team FROM addresses WHERE address = ?", addr);
      if (r && top) via = r.team ? "team" : "address";
      if (!r) { const p = withoutPlus(addr); if (p.tag) { r = one(this.s, "SELECT mailbox, team FROM addresses WHERE address = ?", p.address); if (r && top) via = "plus"; } }
      const dom = one<{ catch_all: string | null }>(this.s, "SELECT catch_all FROM domains WHERE name = ?", domainOf(addr));
      if (!r && dom?.catch_all) { r = { mailbox: dom.catch_all, team: null }; if (top) via = "catch_all"; }
      if (r?.team) { for (const m of this.s.all<{ member: string }>("SELECT member FROM team_members WHERE team = ? ORDER BY member", r.team)) for (const to of this.filled(m.member)) visit(to, false); return; }
      if (r?.mailbox) { const m = this.mailbox(r.mailbox); if (m.state !== "closed") { boxes.set(m.id, m); return; } closed.add(m.id); const c = dom?.catch_all ? this.mailbox(dom.catch_all) : null; if (c && c.state !== "closed") { boxes.set(c.id, c); if (top) via = "catch_all"; } return; }
      if (!dom && !top) outside.add(addr);
    };
    visit(plain(address), true);
    return { found: boxes.size + outside.size > 0, boxes: [...boxes.values()], outside: [...outside], closed: [...closed], waits: [...boxes.keys()].some((id) => this.shut.awaits(id)), via };
  }

  /** Forwarding goes in levels: billing@ of a product to billing@ of the company, then finance@. Every level keeps its copy. */
  addStep(from: string, to: string, when: When = "all", within = 0): void {
    const m = this.mailbox(from), t = plain(to); need(t && isAddress(t), "address_wrong", to); need(!this.addressesOf(from).includes(t), "step_to_itself", m.address); need(within === 0 || Number.isInteger(within) && within >= 5 && within <= CALL_MOST, "time_wrong");
    this.s.tx(() => {
      this.s.run("INSERT INTO steps (from_box, to_address, climbs, within) VALUES (?, ?, ?, ?) ON CONFLICT (from_box, to_address) DO UPDATE SET climbs = excluded.climbs, within = excluded.within", from, t, when, within);
      const n = this.levels(this.root(from)); need(this.limits.levels === null || n <= this.limits.levels, "levels_full", String(this.limits.levels));
    });
  }
  dropStep(from: string, to: string): void { this.s.run("DELETE FROM steps WHERE from_box = ? AND to_address = ?", from, plain(to)); }
  stepsFrom(id: string): Step[] { return this.s.all<Step>("SELECT from_box AS \"from\", to_address AS \"to\", climbs AS \"when\", within FROM steps WHERE from_box = ? ORDER BY to_address", id); }
  steps(): Step[] { return this.s.all<Step>("SELECT from_box AS \"from\", to_address AS \"to\", climbs AS \"when\", within FROM steps ORDER BY from_box, to_address"); }
  /** Who passes on to whom, with the mailboxes each step really reaches: a group is opened up. */
  ladder(): Rung[] { return this.steps().map((x) => { const r = this.route(x.to); return { ...x, within: x.within ?? 0, boxes: r.boxes.map((b) => b.id), outside: r.outside }; }); }
  private root(id: string): string[] {
    const into = new Map<string, string[]>(); for (const x of this.steps()) for (const b of this.route(x.to).boxes) into.set(b.id, [...(into.get(b.id) ?? []), x.from]);
    const seen = new Set([id]), open = [id]; while (open.length) for (const p of into.get(open.pop()!) ?? []) if (!seen.has(p)) { seen.add(p); open.push(p); }
    return [...seen];
  }
  /** The longest way up from any of these mailboxes, in levels. A circle counts each mailbox once. */
  levels(from: string[]): number {
    const far = (id: string, seen: Set<string>): number => {
      if (seen.size > 60) return 0;
      let best = 0; for (const x of this.stepsFrom(id)) { const r = this.route(x.to); if (!r.boxes.length) best = Math.max(best, 1); for (const b of r.boxes) if (!seen.has(b.id)) best = Math.max(best, 1 + far(b.id, new Set([...seen, b.id]))); }
      return best;
    };
    return Math.max(0, ...from.map((id) => far(id, new Set([id]))));
  }

  addPerson(id: string, name: string, about: { role?: string; phone?: string } = {}): void { this.s.run("INSERT INTO people (id, name, role, phone) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, role = excluded.role, phone = excluded.phone", id, name, about.role ?? "", about.phone ?? ""); }
  setLogin(person: string, login: string): void { this.s.run("UPDATE people SET login = ? WHERE id = ?", login, person); }
  loginOf(person: string): string { return one<{ login: string }>(this.s, "SELECT login FROM people WHERE id = ?", person)?.login ?? ""; }
  people(): { id: string; name: string; role: string; state: string; login: string; land: string; admin: string }[] { return this.s.all("SELECT p.id, p.name, p.role, p.state, p.login, p.land, coalesce(a.kind, '') admin FROM people p LEFT JOIN admins a ON a.person = p.id ORDER BY p.name, p.id"); }
  given(): { person: string; mailbox: string; may: Right }[] { return this.s.all("SELECT person, mailbox, may FROM access ORDER BY mailbox, person"); }
  teams(): { id: string; address: string; name: string; members: string[] }[] { return this.s.all<{ id: string; address: string; name: string }>("SELECT id, address, name FROM teams ORDER BY address").map((t) => ({ ...t, members: this.s.all<{ member: string }>("SELECT member FROM team_members WHERE team = ? ORDER BY member", t.id).map((m) => m.member) })); }
  dropTeam(id: string): void { this.s.tx(() => { this.s.run("DELETE FROM team_members WHERE team = ?", id); this.s.run("DELETE FROM addresses WHERE team = ?", id); this.s.run("DELETE FROM teams WHERE id = ?", id); this.signs.gone("team", id); }); }
  /** Whether an address may still be given to someone; says why not. */
  freeAddress(address: string): string { const o = this.ours(address); need(!this.isTaken(o.address), "address_taken", o.address); return o.address; }
  person(id: string): { id: string; name: string; role: string; phone: string; state: string; land: string } | undefined { return one(this.s, "SELECT * FROM people WHERE id = ?", id); }
  setPersonState(id: string, state: "on" | "left"): void { if (state === "left" && this.admin(id)) this.setAdmin(id, ""); if (state === "left") { this.roles.give(id, "", []); this.cases.left(id); this.aims.off(id); } this.s.tx(() => { if ((this.person(id)?.state ?? state) !== state) this.must.moved(id, state === "on"); this.s.run("UPDATE people SET state = ? WHERE id = ?", state, id); if (state === "left") this.s.run("DELETE FROM access WHERE person = ?", id); }); }
  /** Who may run the company's mail. Running it never opens a mailbox: that is a right of its own. There is always one owner. */
  /** A device that wants to be told while the app is closed. Ten for each person; the oldest makes room. */
  setPush(person: string, session: string, d: PushTo & { zone: string; words: { fresh: string; vip: string } }, now: number): void {
    need(pushOk(d), "device_wrong"); const word = (x: unknown): string => { const t = typeof x === "string" ? x.replace(/[\x00-\x1f]+/g, " ").trim() : ""; need(t && t.length <= 80, "device_wrong"); return t; }, data = JSON.stringify({ p256dh: d.p256dh, auth: d.auth, zone: String(d.zone).slice(0, 60), words: { fresh: word(d.words?.fresh), vip: word(d.words?.vip) } });
    this.s.tx(() => { this.s.run("INSERT INTO pushes (endpoint, person, session, data, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET person = excluded.person, session = excluded.session, data = excluded.data, at = excluded.at", d.endpoint, person, session, data, now); this.s.run("DELETE FROM pushes WHERE person = ? AND endpoint NOT IN (SELECT endpoint FROM pushes WHERE person = ? ORDER BY at DESC, endpoint LIMIT 10)", person, person); });
  }
  /** One device, everything of one sign-in, or everything but one. */
  dropPush(person: string, x: { endpoint?: string; session?: string; but?: string }): number { return x.endpoint !== undefined ? this.s.run("DELETE FROM pushes WHERE person = ? AND endpoint = ?", person, x.endpoint) : x.session !== undefined ? this.s.run("DELETE FROM pushes WHERE person = ? AND session = ?", person, x.session) : this.s.run("DELETE FROM pushes WHERE person = ? AND session != ?", person, x.but ?? ""); }
  /** Everybody who may read this mailbox and asked to be told, with how they like it. */
  pushesFor(mailbox: string, now = 0): Ringer[] { if (now) this.over(now); return this.s.all<{ endpoint: string; person: string; data: string }>("SELECT x.endpoint, x.person, x.data FROM pushes x JOIN access a ON a.person = x.person AND a.mailbox = ? JOIN people p ON p.id = x.person AND p.state = 'on' ORDER BY x.person, x.at", mailbox).filter((r) => !now || !outside(this.fences.get(), this.asOne(r.person), { country: "", ip: "", device: "", now }, true, "hours")).map((r) => ({ ...(JSON.parse(r.data) as Omit<Ringer, "endpoint" | "person" | "look">), endpoint: r.endpoint, person: r.person, look: this.look(r.person) })); }
  /** How a person likes their mail to look, on every device they use. The screens decide what is in it. */
  look(person: string): Record<string, unknown> { return JSON.parse(one<{ data: string }>(this.s, "SELECT data FROM looks WHERE person = ?", person)?.data ?? "{}") as Record<string, unknown>; }
  setLook(person: string, look: Record<string, unknown>): void { const t = JSON.stringify(look); need(t.length <= 20_000, "too_large"); this.s.run("INSERT INTO looks (person, data) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET data = excluded.data", person, t); }
  admin(person: string): "" | "admin" | "owner" { return one<{ kind: "admin" | "owner" }>(this.s, "SELECT a.kind FROM admins a JOIN people p ON p.id = a.person AND p.state = 'on' WHERE a.person = ?", person)?.kind ?? ""; }
  admins(): { person: string; kind: string }[] { return this.s.all("SELECT person, kind FROM admins ORDER BY kind DESC, person"); }
  setAdmin(person: string, kind: "" | "admin" | "owner"): void { need(this.person(person)?.state === "on", "person_unknown", person); need(kind === "owner" || this.admin(person) !== "owner" || this.admins().filter((a) => a.kind === "owner").length > 1, "last_owner", person); if (kind) this.s.run("INSERT INTO admins (person, kind) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET kind = excluded.kind", person, kind); else this.s.run("DELETE FROM admins WHERE person = ?", person); }
  give(person: string, mailbox: string, may: Right): void { need(this.person(person)?.state === "on", "person_unknown", person); this.mailbox(mailbox); need(RIGHTS.includes(may), "right_unknown", may); this.s.run("INSERT INTO access (person, mailbox, may) VALUES (?, ?, ?) ON CONFLICT (person, mailbox) DO UPDATE SET may = excluded.may, until = NULL, by_person = ''", person, mailbox, may); if (may === "manage" && this.mailbox(mailbox).kind === "person") this.s.run("INSERT INTO owners (mailbox, person) VALUES (?, ?) ON CONFLICT (mailbox) DO NOTHING", mailbox, person); }
  /** Whose own mailbox this is: the first person who was given a personal mailbox. Others may help in it, but what is about the person themself goes only to the owner. */
  /** Every mailbox that is somebody's own. */
  ownedBoxes(): string[] { return this.s.all<{ mailbox: string }>("SELECT mailbox FROM owners ORDER BY mailbox").map((r) => r.mailbox); }
  ownBoxes(person: string): string[] { return this.s.all<{ mailbox: string }>("SELECT o.mailbox FROM owners o JOIN access a ON a.mailbox = o.mailbox AND a.person = o.person WHERE o.person = ? ORDER BY o.mailbox", person).map((r) => r.mailbox); }
  handOver(mailbox: string, person: string): void { /* the next person says yes for themselves */ this.linked.setPage(mailbox, false, 0); this.give(person, mailbox, "manage"); this.s.run("INSERT INTO owners (mailbox, person) VALUES (?, ?) ON CONFLICT (mailbox) DO UPDATE SET person = excluded.person", mailbox, person); }
  take(person: string, mailbox: string): void { this.s.run("DELETE FROM access WHERE person = ? AND mailbox = ?", person, mailbox); }
  /** Everybody who may open a mailbox, by name. */
  whoOpens(mailbox: string): { id: string; name: string; may: Right }[] { return this.s.all<{ id: string; name: string }>("SELECT p.id, p.name FROM access a JOIN people p ON p.id = a.person AND p.state = 'on' WHERE a.mailbox = ? ORDER BY p.name", mailbox).map((r) => ({ id: r.id, name: r.name, may: this.may(r.id, mailbox, "manage") ? "manage" : this.may(r.id, mailbox, "answer") ? "answer" : "read" })); }
  may(person: string, mailbox: string, what: Right): boolean {
    const r = one<{ may: Right }>(this.s, "SELECT a.may FROM access a JOIN people p ON p.id = a.person AND p.state = 'on' WHERE a.person = ? AND a.mailbox = ?", person, mailbox);
    return r !== undefined && RIGHTS.indexOf(r.may) >= RIGHTS.indexOf(what);
  }
  mailboxesOf(person: string): MailboxInfo[] { const ids = this.s.all<{ mailbox: string }>("SELECT a.mailbox FROM access a JOIN people p ON p.id = a.person AND p.state = 'on' WHERE a.person = ?", person).map((r) => r.mailbox); return [...pieces(ids)].flatMap((p) => this.s.all(`SELECT * FROM mailboxes WHERE id IN (${marks(p.length)})`, ...p).map(this.info)).sort((a, b) => a.address < b.address ? -1 : 1); }

  /** Ready answers for everybody in the company, next to the ones of each mailbox. */
  saveReady(id: string, name: string, t: { subject: string; text: string; html: string }): void { need(name.trim(), "name_missing"); need(JSON.stringify(t).length < 1_000_000, "letter_too_long"); this.s.run("INSERT INTO ready (id, name, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, data = excluded.data", id, name.trim(), JSON.stringify(t)); }
  ready(): { id: string; name: string; subject: string; text: string; html: string }[] { return this.s.all<{ id: string; name: string; data: string }>("SELECT id, name, data FROM ready ORDER BY id").sort(ordered("name")).map((r) => ({ id: r.id, name: r.name, ...(JSON.parse(r.data) as { subject: string; text: string; html: string }) })); }
  dropReady(id: string): void { this.s.run("DELETE FROM ready WHERE id = ?", id); }
  taken(addresses: string[]): string[] { return addresses.slice(0, 1000).map(plain).filter((a) => this.isTaken(a)); }

  // ---- the company's own signature ----------------------------------------------------------------------------------------------
  /** One design for the company. Changing it changes every signature made from it, from the next email on. */
  saveMaster(id: string, name: string, design: Design): void {
    checkDesign(design); const old = one(this.s, "SELECT 1 FROM masters WHERE id = ?", id); need(/^[a-z0-9_-]{1,64}$/.test(id), "id_wrong", id); need(old || this.limits.masters === null || this.count("SELECT count(*) n FROM masters") < this.limits.masters, "masters_full", String(this.limits.masters));
    this.s.run("INSERT INTO masters (id, name, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, data = excluded.data", id, name, JSON.stringify(design));
  }
  masters(): Signature[] { return this.s.all<{ id: string; name: string; data: string }>("SELECT id, name, data FROM masters").sort(ordered("name")).map((r) => ({ id: r.id, name: r.name, design: JSON.parse(r.data) as Design })); }
  dropMaster(id: string): void { this.s.tx(() => { this.s.run("DELETE FROM master_of WHERE master = ?", id); this.s.run("DELETE FROM masters WHERE id = ?", id); this.signs.gone("master", id); }); }
  /** An address, or "*" for every address without one of its own. `person` is whose details fill it; empty means whoever is sending. */
  giveMaster(address: string, master: string | null, person: string | null = null): void {
    const a = address === "*" ? "*" : plain(address); need(a === "*" || one(this.s, "SELECT 1 FROM addresses WHERE address = ?", a), "address_unknown", address); if (master === null) { this.s.run("DELETE FROM master_of WHERE address = ?", a); return; }
    need(one(this.s, "SELECT 1 FROM masters WHERE id = ?", master), "master_unknown", master); need(person === null || this.person(person), "person_unknown", person ?? ""); this.s.run("INSERT INTO master_of (address, master, person) VALUES (?, ?, ?) ON CONFLICT (address) DO UPDATE SET master = excluded.master, person = excluded.person", a, master, person);
  }
  /** Who gets which design. "*" is everybody without a line of their own. */
  mastersGiven(): { address: string; master: string; person: string | null }[] { return this.s.all("SELECT address, master, person FROM master_of ORDER BY address"); }
  /** The details a design is filled with for this person, and the address it would stand under. */
  seenAs(person: string): Details { return { email: this.ownBox(person)?.address ?? this.loginOf(person), ...this.known(person) }; }
  lockedDetails(): string[] { return [...new Set(this.masters().flatMap((m) => m.design.locked ?? []))]; }
  /** The details a design of the company really shows. */
  usedDetails(): string[] { return [...new Set(this.masters().flatMap((m) => [...JSON.stringify(m.design.columns).matchAll(/\{(\w{1,40})\}/g)].map((x) => x[1]!)))].filter((x) => x !== "photo" && x !== "email"); }
  details(person: string): Details { const r = one<{ data: string }>(this.s, "SELECT data FROM details WHERE person = ?", person); return r ? JSON.parse(r.data) as Details : {}; }
  /** A person changes their own details; the ones the company has locked in any of its designs only the company changes. */
  setDetails(person: string, d: Details, by: "company" | "self"): void {
    need(this.person(person), "person_unknown", person); const old = this.details(person), locked = new Set(by === "self" ? this.lockedDetails() : []);
    for (const [k, v] of Object.entries(d)) { need(/^\w{1,40}$/.test(k) && v.length <= 1000, "detail_wrong", k); need(!locked.has(k) || v === (this.known(person)[k] ?? ""), "detail_locked", k); old[k] = v; } this.s.run("INSERT INTO details (person, data) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET data = excluded.data", person, JSON.stringify(old)); for (const k of ["role", "phone"] as const) if (d[k] !== undefined) this.s.run(`UPDATE people SET ${k} = ? WHERE id = ?`, d[k], person);
  }
  /** The mailbox that is a person's own: the first one made for one person that they look after. */
  ownBox(person: string): MailboxInfo | undefined { const l = this.mailboxesOf(person).filter((b) => b.kind === "person" && this.may(person, b.id, "manage")); return l.find((b) => b.address === this.loginOf(person)) ?? l[0]; }
  private known(person: string): Details { const p = this.person(person), b = p && this.ownBox(person); return p ? { name: p.name, photo: this.photo("person", person) ?? (b ? this.photo("mailbox", b.id) : null) ?? "", ...this.details(person), role: p.role, phone: p.phone } : {}; }
  setPhoto(kind: "person" | "mailbox", id: string, picture: string | null): void { need(kind === "person" ? this.person(id) : this.mailbox(id), "person_unknown", id); if (picture === null) this.s.run("DELETE FROM photos WHERE owner = ?", `${kind}:${id}`); else this.s.run("INSERT INTO photos (owner, picture) VALUES (?, ?) ON CONFLICT (owner) DO UPDATE SET picture = excluded.picture", `${kind}:${id}`, picture); }
  photo(kind: "person" | "mailbox", id: string): string | null { return one<{ picture: string }>(this.s, "SELECT picture FROM photos WHERE owner = ?", `${kind}:${id}`)?.picture ?? null; }
  /** Another design for a domain, a group, a country or a language; the first rule that fits counts. */
  // ---- the full lock: public keys, and one's own as a box nobody here can open
  keyOwn(person: string): OwnKey | null { return this.keys.own(person); }
  keySetOwn(person: string, x: Omit<OwnKey, "at">, now: number): void { this.keys.setOwn(person, x, now); }
  keyDropOwn(person: string): boolean { return this.keys.dropOwn(person); }
  keyAllowed(): boolean { return this.keys.allowed(); }
  keyAllow(on: boolean): void { this.keys.allow(on); }
  /** What everybody may have of whoever reads at this address. */
  keyAt(address: string): { pub: string; papers: string[] } | null { const b = this.route(address).boxes; if (b.length !== 1 || b[0]!.kind !== "person" || !this.keys.allowed()) return null; const o = this.keys.own(this.holder(b[0]!.id)); return o && { pub: o.pub, papers: o.papers.slice(0, 1) }; }
  keyKnown(addresses: string[]): Record<string, KnownKey[]> { return Object.fromEntries(addresses.map((a) => [a, this.keys.known(a)])); }
  keyLearn(address: string, kind: KeyKind, x: ReadKey, how: KeyHow, now: number): void { this.keys.learn(address, kind, x, how, now); }
  /** A key that came with an email of a proven sender. What isn't right is passed over in silence. */
  async keySeen(address: string, x: { pgp?: string; smime?: string }, now: number): Promise<void> { for (const kind of ["pgp", "smime"] as const) if (x[kind]) { try { this.keys.learn(address, kind, await keyFor(kind, x[kind], address, now), "mail", now); } catch { /* not a key we can use */ } } }
  keyLook(address: string, now: number): boolean { return this.keys.look(address, now); }
  keySure(address: string, kind: KeyKind, fp: string, on: boolean): void { this.keys.sure(address, kind, fp, on); }
  keyNext(address: string, kind: KeyKind, now: number): Promise<void> { return this.keys.next(address, kind, now); }
  keyDrop(address: string, kind: KeyKind): void { this.keys.drop(address, kind); }
  // ---- a trusted person for a mailbox
  trustOf(mailbox: string): ReturnType<Trusts["of"]> { return this.trusts.of(mailbox); }
  trustSet(mailbox: string, owner: string, x: { address: string; name: string; days: number }, now: number): ReturnType<Trusts["set"]> { need(!this.addressesOf(mailbox).includes(plain(x.address)), "not_yourself"); return this.trusts.set(mailbox, owner, x, now); }
  trustDrop(mailbox: string): ReturnType<Trusts["drop"]> { const t = this.trusts.drop(mailbox); if (t?.guest) { this.take(t.guest, mailbox); } return t; }
  trustLook(id: string, code: string, now: number): ReturnType<Trusts["look"]> { return this.trusts.look(id, code, now); }
  trustId(mailbox: string): string { return this.trusts.id(mailbox); }
  trustYes(id: string, code: string): void { this.trusts.yes(id, code); }
  trustDigits(id: string, now: number): ReturnType<Trusts["digits"]> { return this.trusts.digits(id, now); }
  trustAsk(id: string, code: string, digits: string, now: number): ReturnType<Trusts["ask"]> { return this.trusts.ask(id, code, digits, now); }
  trustStop(mailbox: string): string { return this.trusts.stop(mailbox); }
  trustEnter(id: string, code: string, digits: string, now: number): ReturnType<Trusts["enter"]> { return this.trusts.enter(id, code, digits, now); }
  trustGuest(id: string, person: string, mailbox: string): void { this.give(person, mailbox, "read"); this.trusts.guest(id, person); }
  trustAbout(id: string, what: TrustMail, asked: number): ReturnType<Trusts["about"]> { return this.trusts.about(id, what, asked); }
  /** Name protection: the reports of the big services about a domain of ours, and who sends in its name. */
  nameReport(org: string, r: NameReport, now: number): { fresh: boolean; tell: number } { return this.domains().some((d) => d.name === r.domain && d.state === "on") ? this.names.take(org, r, now) : { fresh: false, tell: 0 }; }
  /** What became of the emails that left, handed on by each way out, and who called them spam. */
  went(lane: string, rows: WentRow[], now: number): void { this.doctor.went(lane, rows, now); }
  moan(org: string, id: string, domain: string, now: number): { fresh: boolean; tell: number } { return this.domains().some((d) => d.name === domain && d.state === "on") ? this.doctor.moan(org, id, domain, now) : { fresh: false, tell: 0 }; }
  health(days: number, now: number): Health { return this.doctor.health(days, now); }
  nameSum(domain: string, days: number, now: number): ShieldSum { return this.names.sum(domain, days, now); }
  nameSay(domain: string, source: string, ours: boolean | null, who: string, now: number): void { this.names.say(domain, source, ours, who, now); }
  signRules(): SignRule[] { return this.signs.all(); }
  setSignRules(l: SignRule[]): void { this.signs.set(l, { masters: this.masters().map((m) => m.id), domains: this.domains().map((d) => d.name), teams: this.teams().map((t) => t.id) }); }
  /** The country somebody works in, for the rules of the signature. */
  setLand(person: string, land: string): void { need(!land || landOk(land), "land_unknown", land); need(this.s.run("UPDATE people SET land = ? WHERE id = ?", land, person), "person_unknown", person); }
  private groupsOf(person: string): string[] { const at = new Set([this.ownBox(person)?.address ?? "", this.loginOf(person)].filter(Boolean)); return this.teams().filter((t) => t.members.some((m) => this.filled(m).some((a) => at.has(a)))).map((t) => t.id); }
  /** The company's signature for this address, filled in: its own line first, then the rules, then the one for everybody. Null when the company has none for it: then the mailbox's own one is used. */
  signatureFor(address: string, sender: string, language = ""): { design: Design; who: Details } | null {
    const a = plain(address), line = (x: string): { master: string; person: string | null } | undefined => one(this.s, "SELECT master, person FROM master_of WHERE address = ?", x), own = line(a), rule = own || !this.signs.all().length ? null : this.signs.fits({ domain: domainOf(a), teams: this.groupsOf(sender), land: this.person(sender)?.land ?? "", language }), r = own ?? (rule ? { master: rule, person: null } : line("*")); if (!r) return null;
    const m = this.masters().find((x) => x.id === r.master); return m ? { design: m.design, who: { email: a, ...this.known(r.person ?? sender) } } : null;
  }

  /** The first to ask gets it, everyone else hears no (and the first hears yes again after a broken line). This is how a sender gets one automatic answer from a whole ladder. */
  // the old mail of the whole company
  oldJoin(kind: FirmKind, who: string, box: string, now: number): void { this.olds.join(kind, who, box, now); }
  oldBox(): string { return this.olds.box(); }
  oldPart(): void { this.s.tx(() => { this.olds.part(); }); }
  oldSeen(): OldSeenHere { return this.olds.seen(); }
  oldRows(state: HouseState | "", after: string, most: number): HouseMove[] { return this.olds.rows(state, after, most); }
  oldOne(mailbox: string): HouseMove | null { return this.olds.one(mailbox); }
  oldPut(l: { mailbox: string; address: string }[], follow: boolean, now: number): number { return this.s.tx(() => this.olds.put(l, follow, now)); }
  oldOn(now: number): number { return this.olds.on(now); }
  oldStop(): void { this.olds.stop(); }
  oldNext(starter: string, lanes: number, now: number): { mailbox: string; address: string }[] { return this.s.tx(() => this.olds.next(starter, lanes, now)); }
  oldTold(mailbox: string, t: HouseTold, now: number): boolean { return this.olds.told(mailbox, t, now); }
  oldTidy(now: number): boolean { return this.olds.tidy(now); }
  /** The key of something that lies locked in a mailbox. */
  keepKey(name: string, key: string, now: number): void { this.s.run("INSERT OR REPLACE INTO keys (name, key, at) VALUES (?, ?, ?)", name, key, now); }
  keyOf(name: string): string { return one<{ key: string }>(this.s, "SELECT key FROM keys WHERE name = ?", name)?.key ?? ""; }
  dropKey(name: string): void { this.s.run("DELETE FROM keys WHERE name = ?", name); }
  claim(name: string, mailbox: string, now: number): boolean { this.s.run("INSERT OR IGNORE INTO claims (name, mailbox, at) VALUES (?, ?, ?)", name, mailbox, now); return one<{ mailbox: string }>(this.s, "SELECT mailbox FROM claims WHERE name = ?", name)!.mailbox === mailbox; }
  /** Once a day: what is over goes. `days` is how long the plan keeps the record of actions; null: always. */
  tidy(now: number, days: number | null = null): void { this.s.run("DELETE FROM claims WHERE at < ?", now - 30 * 86_400_000); this.over(now); this.s.run("DELETE FROM hands WHERE coalesce(until, at) < ?", now - 60 * 86_400_000); this.s.run("DELETE FROM keys WHERE at < ?", now - 20 * 86_400_000); this.shut.tidy(now); this.deeds.tidy(this.cases.any(now) ? null : days, now); }   // while a case is open the record of actions stays whole

  // ---- who did what -------------------------------------------------------------------------------------------------------------------
  private nameOf = (person: string): string => this.person(person)?.name ?? person;
  note(d: Doneness, now: number): number { return this.deeds.note(d, now); }
  record(o: DeedAsk): { rows: Deed[]; next: number } { return this.deeds.list(o, this.nameOf); }
  recordWhole(known: SealAt[] = []): Whole { return this.deeds.whole(known); }
  recordEnd(): SealAt { return this.deeds.last(); }
  sealsOf(mailbox: string): { n: number; seal: string }[] { return this.deeds.sealsOf(mailbox); }
  setOnward(url: string, secret: string): void { this.deeds.setOnward(url, secret); }
  onward(): Onward { return this.deeds.onward(); }
  toHand(now: number): ReturnType<Deeds["toHand"]> { return this.deeds.toHand(now, this.nameOf); }
  handed(upto: number, ok: boolean, wrong: string, now: number): void { this.deeds.handed(upto, ok, wrong, now); }

  // ---- roles --------------------------------------------------------------------------------------------------------------------------
  duty(person: string): Duty { const kind = this.admin(person); if (kind) return { kind, areas: [], only: [], role: "" }; const r = this.person(person)?.state === "on" ? this.roles.of(person) : null; return r ? { kind: "role", areas: r.role.areas, only: r.only, role: r.role.id } : { kind: "", areas: [], only: [], role: "" }; }
  roleList(): Role[] { return this.roles.all(); }
  rolesGiven(): { person: string; role: string; only: string[] }[] { return this.roles.given(); }
  saveRole(id: string, name: string, areas: string[]): void { this.roles.save(id, name, areas); }
  dropRole(id: string): void { this.roles.drop(id); }
  giveRole(person: string, role: string, only: string[]): void { need(this.person(person)?.state === "on", "person_unknown", person); need(!role || !this.admin(person), "role_admin", person); for (const d of only) need(this.domains().some((x) => x.name === asciiDomain(d)), "domain_unknown", d); this.roles.give(person, role, only); }
  /** Whether a person may make this call: "" or the short name of why not. Nobody changes what belongs to somebody above them, so no role can climb into the owner's mail. */
  whyNot(person: string, call: string, t: Touch): string {
    const d = this.duty(person), run = RUNS[call]; if (d.kind === "owner") return ""; if (!d.kind || !run || d.kind === "role" && run.area !== "" && !d.areas.includes(run.area)) return "owner_only"; if (run.far) return "";
    const holder = (box: string): string => one<{ person: string }>(this.s, "SELECT person FROM owners WHERE mailbox = ?", box)?.person ?? "", boxes = [...t.boxes, ...t.addresses.flatMap((a) => { const m = one<{ mailbox: string | null }>(this.s, "SELECT mailbox FROM addresses WHERE address = ?", a)?.mailbox; return m ? [m] : []; })], people = [...t.people, ...boxes.map(holder)].filter(Boolean);
    if (!run.look && call !== "run.follow") for (const p of people) { const k = this.duty(p).kind; if (p === person ? d.kind === "role" : k === "owner" || d.kind === "role" && k !== "") return p === person ? "not_yourself" : "above_you"; }
    if (!d.only.length) return "";
    const at = [...t.domains, ...t.addresses.map(domainIn), ...t.boxes.map((b) => domainOf(this.mailbox(b).address)), ...t.people.map((p) => domainOf(this.ownBox(p)?.address ?? this.loginOf(p))), ...t.teams.map((x) => domainOf(one<{ address: string }>(this.s, "SELECT address FROM teams WHERE id = ?", x)?.address ?? ""))];
    return inside(d.only, at) ? "" : "not_your_office";
  }

  // ---- helpers in one's own mailbox, and handing it on -----------------------------------------------------------------------------------
  /** Helpers whose time is over lose the way in. */
  over(now: number): number { return this.s.run("DELETE FROM access WHERE until IS NOT NULL AND until <= ?", now); }
  mayNow(person: string, mailbox: string, what: Right, now: number): boolean { this.over(now); return this.may(person, mailbox, what); }
  holder(mailbox: string): string { return one<{ person: string }>(this.s, "SELECT person FROM owners WHERE mailbox = ?", mailbox)?.person ?? ""; }
  helpers(mailbox: string): Helper[] { const own = this.holder(mailbox); return this.s.all<{ id: string; name: string; may: Right; until: number | null }>("SELECT p.id, p.name, a.may, a.until FROM access a JOIN people p ON p.id = a.person AND p.state = 'on' WHERE a.mailbox = ? AND a.person != ? ORDER BY p.name, p.id", mailbox, own).map((r) => ({ person: r.id, name: r.name, may: r.may, until: r.until })); }
  help(mailbox: string, person: string, may: Right, by: string, until: number | null, now: number): void { need(person !== by, "not_yourself"); need(may === "read" || may === "answer", "right_unknown", may); need(until === null || until > now, "time_past"); need(person !== this.holder(mailbox), "not_yourself"); this.give(person, mailbox, may); this.s.run("UPDATE access SET until = ?, by_person = ? WHERE person = ? AND mailbox = ?", until, by, person, mailbox); }
  noteHand(mailbox: string, h: Hand): void { this.s.run("INSERT INTO hands (mailbox, person, to_person, at, until, note) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (mailbox) DO UPDATE SET person = excluded.person, to_person = excluded.to_person, at = excluded.at, until = excluded.until, note = excluded.note, seen = 0", mailbox, h.from, h.to, h.at, h.until, h.note.slice(0, 5000)); }
  /** The mailboxes somebody handed to this person lately and whose list of open things they haven't put away yet. */
  handsTo(person: string, now: number): { mailbox: string; name: string }[] { return this.s.all<{ mailbox: string; person: string }>("SELECT mailbox, person FROM hands WHERE to_person = ? AND seen = 0 AND at > ?", person, now - 30 * 86_400_000).map((r) => ({ mailbox: r.mailbox, name: this.nameOf(r.person) })); }
  handSeen(mailbox: string, person: string): void { this.s.run("UPDATE hands SET seen = 1 WHERE mailbox = ? AND to_person = ?", mailbox, person); }
  hand(mailbox: string): (Hand & { fromName: string; toName: string }) | null { const r = one<{ person: string; to_person: string; at: number; until: number | null; note: string }>(this.s, "SELECT * FROM hands WHERE mailbox = ?", mailbox); return r ? { from: r.person, to: r.to_person, at: r.at, until: r.until, note: r.note, fromName: this.nameOf(r.person), toName: this.nameOf(r.to_person) } : null; }

  // ---- house rules and figures ------------------------------------------------------------------------------------------------------------
  // ---- messages everybody confirms they have read
  smartState(person: string, now: number): SmartState { return this.smart.state(person, now); }
  /** Turns the smart help on or off: for one person, or with "" for the whole company. */
  setSmart(person: string, on: boolean): void { this.smart.set(person, on); }
  smartTake(person: string, most: number | null, now: number): void { this.s.tx(() => this.smart.take(person, most, now)); }
  smartBack(person: string, now: number): void { this.smart.back(person, now); }
  musts(): Must[] { return this.must.all(); }
  mustGet(id: string): Must | null { return this.must.get(id); }
  mustReaders(id: string, read: boolean, after = "", limit = 200): { rows: MustReader[]; next: string } { return this.must.readers(id, read, after, limit); }
  /** Goes to everybody with a mailbox of their own, or to the people behind these group addresses; never to whoever sends it. */
  mustStart(id: string, mailbox: string, person: string, x: MustAsk, now: number): number {
    need(Array.isArray(x.to) && x.to.length > 0 && x.to.length <= 500, "nobody_to_read"); const teams = this.teams(), all = x.to.includes("*");
    const boxes = all ? null : new Set(x.to.flatMap((t) => { const g = teams.find((y) => y.id === t); need(g, "team_unknown", t); return this.route(g!.address).boxes.map((b) => this.holder(b.id)); })); return this.s.tx(() => this.must.start(id, mailbox, person, x, boxes, now));
  }
  // ---- names that look like ours
  private watched(): string[] { return this.domains().filter((d) => d.state === "on").map((d) => d.name); }
  alike(now: number): AlikeState & { may: boolean } { const d = this.watched(); return { ...this.alikes.state(d, now), may: this.alikes.may(d, now) }; }
  alikeNext(): { domain: string; names: { name: string; how: AlikeHow }[] } | null { return this.alikes.next(this.watched()); }
  alikeFound(domain: string, asked: { name: string; how: AlikeHow }[], seen: AlikeSeen[], now: number): void { this.s.tx(() => this.alikes.found(domain, asked, seen, namesLike(domain, this.watched()).length, now)); }
  /** Stopping a name also shuts its links, and taking that back opens them. */
  alikeSay(name: string, says: AlikeSays, who: string, now: number): void { this.s.tx(() => { const was = this.alikes.stops(name); this.alikes.say(name, says, who); if (says === "stop" || was) this.markPlace(name, says === "stop" ? "stop" : "", who, now); }); }
  alikeStops(domain: string): boolean { return this.alikes.stops(domain); }
  alikeNews(): { fresh: { name: string; domain: string; mail: boolean }[]; stood: { domain: string; count: number }[] } { return this.s.tx(() => ({ fresh: this.alikes.tell(), stood: this.alikes.stood(this.watched()) })); }
  // ---- practice scams
  drills(now: number): Drill[] { return this.drill.all(now); }
  drillOne(id: string, now: number): { one: Drill; kinds: { kind: Trick; sums: Sums | null }[]; people: DrillPerson[] } { const one = this.drill.get(id, now); need(one, "message_unknown", id); return { one: one!, kinds: one!.few ? [] : this.drill.kinds(id), people: this.drill.people(id) }; }
  /** Goes to the own mailbox of everybody, of the people behind these addresses, or of those who fell for an earlier one. Also to whoever starts it: they are a target too. */
  drillStart(id: string, person: string, x: DrillAsk, first: number, now: number): number {
    need(Array.isArray(x.to) && x.to.length > 0 && x.to.length <= 500, "nobody_to_read"); const past = x.to.filter((t) => t.startsWith("past:")), teams = this.teams(), own = this.s.all<{ person: string; mailbox: string }>("SELECT o.person, min(o.mailbox) mailbox FROM owners o JOIN people p ON p.id = o.person AND p.state = 'on' JOIN mailboxes m ON m.id = o.mailbox AND m.state = 'on' GROUP BY o.person ORDER BY o.person").map((r) => ({ ...r }));
    const some = new Set([...past.flatMap((t) => this.drill.fell(t.slice(5))), ...x.to.filter((t) => t !== "*" && !t.startsWith("past:")).flatMap((t) => { const g = teams.find((y) => y.id === t); need(g, "team_unknown", t); return this.route(g!.address).boxes.map((b) => this.holder(b.id)).filter((p): p is string => !!p); })]);
    return this.s.tx(() => this.drill.start(id, person, x, x.to.includes("*") ? own : own.filter((r) => some.has(r.person)), (n, of) => (n + first) % of, now));
  }
  drillNext(id: string, after: string, limit: number): { person: string; mailbox: string }[] { return this.drill.next(id, after, limit); }
  drillDays(id: string, now: number): number { return this.drill.days(id, now); }
  drillHanded(id: string, people: string[]): void { this.s.tx(() => this.drill.handed(id, people)); }
  drillCopy(id: string, mailbox: string, now: number): { kind: Trick; name: string } | null { return this.drill.copy(id, mailbox, now); }
  drillCame(id: string, mailbox: string, now: number): void { this.drill.came(id, mailbox, now); }
  drillDid(id: string, person: string, what: Did, now: number): Practice | null { return this.drill.did(id, person, what, now); }
  drillAnswered(person: string, kind: Trick, now: number): boolean { return this.drill.answered(person, kind, now); }
  drillMine(id: string, person: string, now: number): Practice | null { return this.drill.mine(id, person, now); }
  drillEnd(id: string): void { this.drill.end(id); }
  mustNext(id: string, after: string, limit: number): { person: string; mailbox: string }[] { return this.must.next(id, after, limit); }
  mustEveryone(id: string, after: string, limit: number): MustReader[] { return this.must.everyone(id, after, limit); }
  mustHanded(id: string, people: string[]): void { this.s.tx(() => this.must.handed(id, people)); }
  mustCopy(id: string, mailbox: string): Must | null { return this.must.copy(id, mailbox); }
  mustCame(id: string, mailbox: string, family: string, now: number): void { this.s.tx(() => this.must.came(id, mailbox, family, now)); }
  mustRead(id: string, person: string, now: number): number { return this.s.tx(() => this.must.read(id, person, now)); }
  mustMine(id: string, person: string): { mine: boolean; read: number | null; over: boolean } | null { return this.must.mine(id, person); }
  mustLate(id: string, by: number, after: string, limit: number): { person: string; mailbox: string; family: string }[] { return this.must.late(id, by, after, limit); }
  mustLateCount(id: string, by: number): number { return this.must.lateCount(id, by); }
  mustAsked(id: string, people: string[]): void { this.s.tx(() => this.must.asked(id, people)); }
  mustOver(id: string): void { this.must.over(id); }
  // ---- automatic emails in the business's own name
  /** Which of them go out from which mailbox. One whose mailbox is gone goes out in the name of the service again. */
  autos(): AutoSet[] { return this.auto.all().filter((x) => { const b = this.boxOr(x.mailbox); return b !== null && b.state !== "closed"; }); }
  private boxOr(id: string): MailboxInfo | null { try { return this.mailbox(id); } catch { return null; } }
  autoSet(x: AutoSet): void { const b = this.mailbox(x.mailbox); need(b.state === "on", "mailbox_unknown", x.mailbox); need(this.autoReady(b.address), "auto_domain", domainOf(b.address)); this.s.tx(() => this.auto.set({ ...x, name: x.name.replace(/[\x00-\x1f<>"]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || b.name })); }
  autoDrop(kind: Auto): void { this.auto.drop(kind); }
  /** Only a domain of the company's own that stands ready: others can prove that the email is real. */
  autoReady(address: string): boolean { const d = domainOf(address); return this.domains().some((x) => x.name === d && x.state === "on"); }
  autoTake(m: { key: string; kind: Auto; mid: string; about: string; link: string }, now: number, most: { day: number | null; month: number | null }): "new" | "had" | "full" { return this.s.tx(() => this.auto.take(m, now, most)); }
  autoBack(key: string): void { this.auto.back(key); }
  autoAbout(mids: string[]): { about: string; link: string } | null { return this.auto.about(mids); }
  autoCounts(since: number): Partial<Record<Auto, number>> { return this.auto.counts(since); }
  filedOf(family: string): Filed[] { return this.filed.of(family); }
  fileKeep(family: string, f: Filed): Filed { return this.filed.keep(family, f); }
  workOf(family: string): WorkMade[] { return this.made.of(family); }
  workKeep(family: string, m: WorkMade): WorkMade { return this.made.keep(family, m); }
  /** Where the alerts of the other services go. A mailbox that is gone takes none, so they arrive where they were written to. */
  turns(): ReturnType<HouseRules["turns"]> { const l = this.house.turns(); for (const [k, id] of Object.entries(l)) if (this.mailbox(id).state === "closed") delete l[k as Turn]; return l; }
  setTurn(kind: Turn, mailbox: string): void { if (mailbox) need(this.mailbox(mailbox).state !== "closed", "mailbox_unknown", mailbox); this.house.setTurn(kind, mailbox); }
  keeping(): Keep[] { return this.house.keeping(); }
  keepFor(mailbox: string): Keep[] { return this.house.keepFor(mailbox); }
  saveKeep(k: Keep): void { for (const b of k.boxes) this.mailbox(b); this.house.saveKeep(k); }
  dropKeep(id: string): void { this.house.dropKeep(id); }
  // ---- somebody looks at an email before it leaves
  private ownersOf(): string[] { return this.admins().filter((a) => a.kind === "owner").map((a) => a.person); }
  /** Who can look for these people: whoever is still here and has a mailbox of their own, but never who wrote it. */
  private lookers(l: string[], writer: string): string[] { return [...new Set(l)].filter((p) => p !== writer && this.person(p)?.state === "on" && this.ownBox(p)); }
  /** Begins a check, or finds the one that runs. Nothing when nobody but the writer could look: the owner who works alone isn't stopped. */
  checkAsk(x: CheckAsk, now: number): (Check & { names: string[] }) | null {
    const had = this.checks.get(x.id), names = (c: Check): Check & { names: string[] } => ({ ...c, names: c.people.map((p) => this.person(p.person)?.name ?? "") }); if (had) return names(had);
    const groups = x.groups.map((g) => { const l = this.lookers(g, x.writer); return l.length ? l : this.lookers(this.ownersOf(), x.writer); }).filter((g) => g.length), people = [...new Set(groups.flat())].map((person): Checker => ({ person, mailbox: this.ownBox(person)!.id, family: "", yes: false })); return groups.length ? names(this.checks.ask({ ...x, groups }, people, now)) : null;
  }
  /** Who would look at an email of this person. */
  checkWho(groups: string[][], writer: string): string[] { return [...new Set(groups.flatMap((g) => { const l = this.lookers(g, writer); return l.length ? l : this.lookers(this.ownersOf(), writer); }))].map((p) => this.person(p)?.name ?? ""); }
  checkGet(id: string): Check | null { return this.checks.get(id); }
  checkMailed(id: string, person: string, family: string): void { this.checks.mailed(id, person, family); }
  checkSay(id: string, person: string, yes: boolean, words: string, now: number): Check { return this.checks.say(id, person, yes, words, this.admin(person) === "owner", now); }
  /** Who decided, as the other side sees them. */ checker(person: string): { name: string; address: string } | null { const p = this.person(person); return p ? { name: p.name, address: this.ownBox(person)?.address ?? this.loginOf(person) } : null; }
  checkGone(id: string, now: number): void { this.checks.gone(id, now); }
  // ---- two people for big actions
  twoRules(): TwoRules { return this.twos.rules(); }
  /** Whoever is named must run a part of the mail, and somebody besides the one who switches it on must be there. */
  twoSet(x: TwoRules, person: string): TwoRules { return this.s.tx(() => { const r = this.twos.set(x); for (const p of r.who) need(this.duty(p).kind, "two_who", p); need(!r.on || this.twoWho(person, []).length, "two_alone"); return r; }); }
  twoWants(call: string, args: Record<string, unknown>): boolean { return this.twos.wants(call, args); }
  /** Who may allow what this person asks: never the person, nor anybody it is about. */
  twoWho(by: string, about: string[]): { person: string; mailbox: string }[] { const r = this.twos.rules().who.filter((p) => this.duty(p).kind), l = r.length ? r : this.admins().map((a) => a.person); return this.lookers(l, by).filter((p) => !about.includes(p)).map((person) => ({ person, mailbox: this.ownBox(person)!.id })); }
  twoBox(person: string): string { return this.ownBox(person)?.id ?? ""; }
  /** What it is about, in names people know. */
  twoAbout(a: Record<string, unknown>): string { const s = (k: string): string => typeof a[k] === "string" ? a[k] as string : "", box = (id: string): string => one<{ address: string }>(this.s, "SELECT address FROM mailboxes WHERE id = ?", id)?.address ?? id, name = (id: string): string => this.person(id)?.name || id, team = (id: string): string => one<{ address: string }>(this.s, "SELECT address FROM teams WHERE id = ?", id)?.address ?? id; return [s("person") ? name(s("person")) : "", s("mailbox") ? box(s("mailbox")) : "", s("from") ? `${box(s("from"))} → ${s("to")}` : "", s("domain"), s("name"), !s("person") && !s("mailbox") && !s("from") && !s("name") && s("id") ? team(s("id")) : ""].filter(Boolean).join(", ").slice(0, 200); }
  twoAsk(x: TwoAsk, now: number): { row: TwoRow; fresh: boolean } { return this.twos.ask(x, now); }
  twoGet(id: string): TwoRow | null { return this.twos.get(id); }
  twoDecide(id: string, state: "yes" | "no" | "back", who: string, words: string, now: number): TwoRow { return this.twos.decide(id, state, who, words, now); }
  twoFailed(id: string, why: string): void { this.twos.failed(id, why); }
  twoAnswer(id: string, v: string): void { this.twos.answer(id, v); }
  twoFetch(id: string, person: string): string { return this.twos.fetch(id, person); }
  /** How many wait for the yes of this person. */ twoOpen(person: string, now: number): number { return this.twos.list(now).filter((r) => r.state === "open" && this.twoWho(r.by.person, aboutWhom(r)).some((p) => p.person === person)).length; }
  twoList(now: number): TwoRow[] { return this.twos.list(now); }
  // ---- from where, on what and when the mail opens
  // ---- company sign-in, and people who come and go by themselves
  // ---- the plan, in the app that is sold
  planBorn(now: number): void { this.plan.born(now); this.grow.born(now); }
  // ---- sending that grows, in the app that is sold
  private paid(now: number): boolean { const p = this.plan.now(now); return !!p && p.tier > 0 && !p.trial; }
  growSays(now: number): GrowSays | null { return this.grow.says(now, this.paid(now), (d) => this.doctor.dayWent(d)); }
  growTake(key: string, n: number, now: number): number { return this.grow.take(key, n, now, this.paid(now), (d) => this.doctor.dayWent(d)); }
  pays(now: number): boolean { return this.paid(now); }
  growHold(on: boolean): void { this.grow.hold(on); }
  /** Yesterday in a few numbers, for the sums of everybody. Null for a company of our own. */
  figure(now: number): Figure | null { const p = this.plan.now(now); if (!p) return null; const d = this.doctor.dayWent(Math.floor(now / 86_400_000) - 1); return { tier: p.tier, trial: p.trial, boxes: this.openBoxes().length, domains: this.domains().filter((x) => x.state === "on").length, ...d, held: this.growSays(now)?.held === true }; }
  /** Whether what it shares with other new accounts is looked at: only while nobody pays, and only at the beginning. */
  ringYoung(now: number): boolean { return !this.paid(now) && this.grow.young(now); }
  /** The first person of a new customer, with everything they need to begin: all of it or nothing, and only once. */
  born(x: { id: string; person: string; address: string; issuer: string; sub: string }, now: number): void {
    if (this.sso.whose(x.issuer, x.sub)) return; this.s.tx(() => { this.planBorn(now); this.planTier(now); this.ownShared(x.address); this.addPerson(x.id, x.person); this.setAdmin(x.id, "owner"); this.addMailbox(x.id, x.address, x.person, { kind: "person" }); this.handOver(x.id, x.id); this.setLogin(x.id, x.address); this.sso.bind(x.issuer, x.sub, x.id, now); });
  }
  planSaid(now: number): { plan: PlanSaid; prices: PlanPrices | null; have: { boxes: number; domains: number }; waiting: string[]; open: { id: string; address: string; name: string }[] } | null { const plan = this.plan.now(now); if (!plan) return null; const open = this.openBoxes(); return { plan, prices: this.plan.prices(), have: { boxes: open.length, domains: this.count("SELECT count(*) n FROM domains") }, waiting: this.plan.waiting(open.map((b) => b.id), now), open }; }
  private openBoxes(): { id: string; address: string; name: string }[] { return this.s.all("SELECT id, address, name FROM mailboxes WHERE state != 'closed' ORDER BY rowid"); }
  planKeep(p: PlanSaid, prices: PlanPrices | null, now: number): void { this.plan.keep(p, prices, now); this.planTier(now); }
  // ---- closed for good
  /** The day everything goes, and the plan it had, which comes back when somebody thinks again. */
  bye(): { at: number; was: PlanWish | null } | null { const r = one<{ at: number; was: string }>(this.s, "SELECT at, was FROM bye"); return r ? { at: r.at, was: r.was ? JSON.parse(r.was) as PlanWish : null } : null; }
  byeSet(at: number, was: PlanWish | null): void { this.s.run("INSERT INTO bye (one, at, was) VALUES (1, ?, ?) ON CONFLICT (one) DO UPDATE SET at = excluded.at", at, was ? JSON.stringify(was) : ""); }
  byeDrop(): void { this.s.run("DELETE FROM bye"); }
  /** Whether a case keeps everything here. */
  byeHeld(now: number): boolean { return this.cases.any(now); }
  /** Everybody who ever had a way in, also who left. */
  byeLogins(): { login: string; person: string }[] { return this.people().filter((p) => p.login).map((p) => ({ login: p.login, person: p.id })); }
  planDue(now: number): boolean { return this.plan.due(now); }
  planChoose(boxes: string[], now: number): void { this.plan.choose(boxes, this.openBoxes().map((b) => b.id), now); }
  /** The plan that counts at this moment. The limits follow it. */
  planTier(now: number): 0 | 1 | 2 | 3 { const p = this.plan.now(now); if (p) this.limits = limitsOfPlan(p); return p?.tier ?? 0; }
  /** Whether this mailbox is over the plan and waits with sending. */
  planWaits(mailbox: string, now: number): boolean { return this.plan.waiting(this.openBoxes().map((b) => b.id), now).includes(mailbox); }
  /** An address under the ending that belongs to everybody. Only the one the registry gave to this company, so nobody can make themselves another person's. */
  ownShared(address: string): void { this.s.run("INSERT INTO shared_own (address) VALUES (?) ON CONFLICT (address) DO NOTHING", plain(address)); }
  ssoRules(): SsoRules { return this.sso.rules(); }
  ssoSeen(): SsoSeen { return this.sso.seen(); }
  ssoWho(): { person: string; name: string; at: number }[] { return this.sso.bound(); }
  ssoSecret(): string { return this.sso.secret(); }
  ssoSave(x: SsoRules, secret: string, now: number): SsoSeen { return this.s.tx(() => this.sso.save(x, secret, now)); }
  ssoWhose(issuer: string, sub: string): string { const p = this.sso.whose(issuer, sub); return p && this.person(p)?.state === "on" ? p : p ? "?" : ""; }
  ssoKnown(issuer: string, person: string): boolean { return this.sso.known(issuer, person); }
  ssoBind(issuer: string, sub: string, person: string, now: number): void { this.sso.bind(issuer, sub, person, now); }
  ssoForget(person: string): void { this.sso.forget(person); }
  /** Whose login or own mailbox has this address. Only on a domain of ours that is proven. */
  ssoPerson(address: string): string { const a = plain(address), d = domainOf(a); if (!this.domains().some((x) => x.name === d && x.state === "on")) return ""; return one<{ id: string }>(this.s, "SELECT p.id FROM people p LEFT JOIN scim_who k ON k.person = p.id WHERE p.state = 'on' AND p.login != '' AND (p.login = ? OR k.shown = ?)", a, a)?.id ?? ""; }
  /** Whether this person may come in only with the company's account. */
  ssoOnly(person: string): boolean { const r = this.sso.rules(); return r.on && r.only && this.admin(person) !== "owner"; }
  listSeen(): ScimSeen { return this.sso.list(); }
  async listKey(most: number, now: number): Promise<string> { return this.sso.listKey(this.id, most, now); }
  listMost(most: number): void { this.sso.listMost(most); }
  listOff(): void { this.sso.listOff(); }
  listFits(key: string, now: number): Promise<boolean> { return this.sso.listFits(key, now); }
  listRows(f: { by: "address" | "outside"; is: string } | null, from: number, many: number): { all: number; rows: ListRow[] } { return this.sso.rows(f, from, many); }
  listOne(person: string): ListRow | null { return this.sso.one(person); }
  listFind(address: string): (ListRow & { dropped: boolean }) | null { return this.sso.find(address); }
  listRoom(): boolean { return this.sso.room(); }
  listKeep(person: string, outside: string, added: boolean, now: number): void { this.sso.keep(person, outside, added, now); }
  listDrop(person: string, now: number): void { this.sso.drop(person, now); }
  listFull(now: number): void { this.sso.full(now); }
  /** What the company's list says is so, also over what somebody wrote about themselves earlier: their next email carries it. */
  listSay(person: string, w: ScimWant): void {
    const p = this.person(person); if (!p) return; this.s.tx(() => {
      this.s.run("UPDATE people SET name = ?, role = ?, phone = ? WHERE id = ?", w.name ?? p.name, w.role ?? p.role, w.phone ?? p.phone, person); if (w.name && w.name !== p.name) this.s.run("UPDATE mailboxes SET name = ?, face = NULL WHERE id = ? AND name = ?", w.name, person, p.name);
      const box = this.ownBoxes(person)[0] ?? person, on = new Set(this.domains().filter((d) => d.state === "on").map((d) => d.name)), more = w.more?.filter((a) => on.has(asciiDomain(domainOf(a)))); for (const a of more ?? []) { const at = one<{ mailbox: string }>(this.s, "SELECT mailbox FROM addresses WHERE address = ?", plain(a)); if (at) need(at.mailbox === box, "address_taken", a); else this.addAlias(box, a); }
      const place = this.sso.about(person, { ...w, ...(more ? { more } : {}) }), d: Details = this.details(person); for (const k of ["name", "role", "phone"] as const) if (w[k] !== undefined) delete d[k]; if (w.place) d["address"] = placeText(place); if (w.department !== undefined) d["department"] = w.department; if (w.mobile !== undefined) d["mobile"] = w.mobile; if (w.place?.country !== undefined && (!w.place.country || landOk(w.place.country.toUpperCase()))) this.setLand(person, w.place.country.toUpperCase());
      this.s.run("INSERT INTO details (person, data) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET data = excluded.data", person, JSON.stringify(d));
    });
  }
  /** A new address for somebody, for example after a wedding: the old one goes on working. */
  listAlso(person: string, address: string): void { this.s.tx(() => { const a = this.addAlias(this.ownBoxes(person)[0] ?? person, address); this.sso.shown(person, a); }); }
  listShown(person: string, address: string): void { this.sso.shown(person, address); }
  /** Somebody is back: the mailboxes that were theirs and that nobody took over are theirs again. */
  listBack(person: string): void { this.s.tx(() => { this.setPersonState(person, "on"); for (const r of this.s.all<{ mailbox: string }>("SELECT o.mailbox FROM owners o JOIN mailboxes m ON m.id = o.mailbox AND m.state != 'closed' WHERE o.person = ?", person)) this.give(person, r.mailbox, "manage"); }); }
  fenceRules(): Fences { return this.fences.get(); }
  /** Attack mode: who is under it, and who should think about it: owners, admins, everybody who runs a part and those who say yes to big actions. */
  targets(): Target[] { return this.aims.list().filter((t) => this.person(t.person)?.state === "on"); }
  target(person: string): Target | null { return this.aims.of(person); }
  targetHint(): string[] { return [...new Set([...this.admins().map((a) => a.person), ...this.roles.given().map((g) => g.person), ...this.twos.rules().who])].filter((p) => this.person(p)?.state === "on" && !this.aims.of(p)); }
  targetOn(person: string, by: string, now: number): void { need(this.person(person)?.state === "on" && (by === person || this.loginOf(person)), "person_unknown", person); this.aims.on(person, by, now); }
  targetOff(person: string): boolean { return this.aims.off(person); }
  /** Whether this mailbox belongs to somebody under Attack mode. */
  targetBox(mailbox: string): boolean { if (!this.aims.size()) return false; const who = this.holder(mailbox); return !!who && !!this.aims.of(who); }
  safeRule(): SafeRule { return this.safe.get(); }
  safePut(x: SafeRule): void { for (const p of Array.isArray(x?.who) ? x.who : []) need(this.person(p)?.state === "on", "person_unknown", p); this.safe.put(x); }
  private asOne(person: string): { person: string; owner: boolean } { return { person, owner: this.admin(person) === "owner" }; }
  /** What keeps this person out now. `fresh`: the first time in an hour, so the record is told once and not at every question. */
  here(person: string, s: Stand): { why: FenceWhy; name: string; fresh: boolean } | null { const o = outside(this.fences.get(), this.asOne(person), s, this.fences.knows(person, s.device)); if (!o) return null; const k = `${person}:${o.why}`, fresh = (this.stoppedAt.get(k) ?? 0) < s.now - 3_600_000; if (fresh) this.stoppedAt.set(k, s.now); return { ...o, fresh }; }
  hereSaid(person: string, name: string, s: Stand): { hours: Hours | null; asked: FenceDevice["state"] | "" } { return { hours: this.fences.get().list.find((x) => x.name === name)?.hours ?? null, asked: this.fences.devices().find((d) => d.person === person && d.code === s.device)?.state ?? "" }; }
  /** New limits never shut out whoever makes them. */
  fencePut(x: Fences, by: string, s: Stand, let_: { person: string; code: string; device: string }[]): Fences { return this.s.tx(() => { const f = fencesOf(x); for (const l of f.list) for (const p of l.people) need(this.person(p)?.state === "on", "person_unknown", p); for (const d of let_) this.fences.let(d.person, d.code, d.device, by, s.now); const no = outside(f, this.asOne(by), s, this.fences.knows(by, s.device)); need(!no, "fence_self", no?.name ?? ""); this.fences.put(f); return f; }); }
  fenceDevices(): (FenceDevice & { name: string })[] { return this.fences.devices().map((d) => ({ ...d, name: this.person(d.person)?.name ?? "" })); }
  fenceAsk(person: string, code: string, device: string, now: number): boolean { return this.fences.ask(person, code, device, now); }
  fenceSay(person: string, code: string, yes: boolean, by: string, now: number): FenceDevice { return this.fences.say(person, code, yes, by, now); }
  fenceForget(person: string, code: string): void { this.fences.forget(person, code); }
  /** Nobody is let in by this: it only says what would happen. */
  fenceTry(person: string, s: Stand, known: boolean): { why: FenceWhy; name: string } | null { return outside(this.fences.get(), this.asOne(person), s, known); }
  /** Who looks after the limits: a new device asks them. */
  fenceKeepers(but: string): { person: string; mailbox: string }[] { return this.lookers(this.admins().map((a) => a.person), but).map((person) => ({ person, mailbox: this.ownBox(person)!.id })); }
  // ---- the rooms people meet in
  /** The mailbox behind one of our addresses, or null: for a team, or for somebody outside. */
  boxAt(address: string): MailboxInfo | null { const r = one<{ mailbox: string | null }>(this.s, "SELECT mailbox FROM addresses WHERE address = ?", withoutPlus(plain(address)).address); return r?.mailbox ? this.mailbox(r.mailbox) : null; }
  rooms(): Room[] { return this.places.all(); }
  roomSave(x: Partial<Room>, id = ""): string { return this.places.save(x, id); }
  roomDrop(id: string): { home: string; uid: string }[] { return this.places.drop(id); }
  roomNames(ids: string[]): RoomName[] { return this.places.named(ids); }
  roomTaken(from: number, to: number, home = "", uids: string[] = []): { id: string; taken: Taken[] }[] { return [...this.places.taken(from, to, home ? { home, uids } : undefined)].map(([id, taken]) => ({ id, taken })); }
  roomNext(id: string, now: number): (ReturnType<Rooms["next"]>[number] & { name: string })[] { return this.places.next(id, now).map((x) => ({ ...x, name: one<{ name: string }>(this.s, "SELECT name FROM mailboxes WHERE id = ?", x.home)?.name ?? "" })); }
  roomKeep(home: string, l: { uid: string; uses: RoomUse[] }[], now: number, soft = false): string[] { return this.places.keep(home, l, now, soft); }
  roomFree(id: string, home: string, uid: string): void { this.places.free(id, home, uid); }
  // ---- cases before a court
  caseList(): Case[] { return this.cases.all(); }
  caseSave(c: CaseAsk, by: string, now: number): void { for (const b of c.boxes) this.mailbox(b); this.cases.save(c, by, now); }
  caseTrust(id: string, people: string[]): void { for (const p of people) need(this.person(p), "person_unknown", p); this.cases.trust(id, people); }
  caseEnd(id: string, by: string, why: string, now: number): void { this.cases.end(id, by, why, now); }
  caseBack(id: string, now: number): void { this.cases.back(id, now); }
  casesOf(person: string): Case[] { return this.cases.of(person); }
  caseInto(id: string, person: string): Case { return this.cases.into(id, person); }
  caseBoxes(id: string): MailboxInfo[] { const c = this.cases.get(id); return this.mailboxes().filter((b) => !c.boxes.length || c.boxes.includes(b.id)); }
  caseTicket(id: string, who: string, digest: string, ends: number, hunt: Hunt): void { this.cases.ticket(id, who, digest, ends, hunt); }
  caseTicketOf(id: string, who: string, digest: string, now: number): Hunt | null { return this.cases.ticketOf(id, who, digest, now); }
  heldFor(mailbox: string, now: number): Span[] { return this.cases.heldFor(mailbox, now); }
  secrecy(): MarkRules { return this.house.secrecy(); }
  setSecrecy(x: MarkRules): MarkRules { for (const p of x.who ?? []) need(this.person(p)?.state === "on", "person_unknown", p); return this.house.setSecrecy(x); }
  leaks(): LeakRules & { at: number } { return this.house.leaks(); }
  setLeaks(x: LeakRules, now: number): void { for (const p of x.who) need(this.person(p)?.state === "on", "person_unknown", p); this.house.setLeaks(x, now); }
  leaked(what: string[], did: string, now: number): void { this.house.leaked(what, did, now); }
  leakDays(from: number): LeakDay[] { return this.house.leakDays(from); }
  lines(domains: string[]): Record<string, boolean> { return this.house.lines(domains); }
  linesSeen(l: { domain: string; locked: boolean }[], now: number): void { this.s.tx(() => { for (const x of l) this.house.lineSeen(x.domain, x.locked, now); }); }
  openLines(): { domain: string; at: number }[] { return this.house.openLines(); }
  lineRule(): LineRule { return this.house.lineRule(); }
  setLineRule(x: LineRule): void { this.house.setLineRule(x); }
  flows(): Flow[] { return this.house.flows(); }
  /** The rules an email meets on its way out. An app of its own may have one more. */
  outFlows(_x: { from: string; to: string[]; words: string }): Flow[] { return this.flows().filter((f) => f.on && f.way === "out"); }
  /** What somebody has to hear today, once a day. An app of its own may have something to say here. */
  sayToday(_now: number): { mailbox: string; key: string; subject: string; text: string }[] { return []; }
  saveFlow(f: Flow): void { this.house.saveFlow(f, (a) => this.route(a).boxes.length > 0); }
  dropFlow(id: string): void { this.house.dropFlow(id); }
  told(mailbox: string, days: ({ day: number } & Figures)[], now: number): void { this.house.told(mailbox, days, now); }
  report(days: number, now: number): Report { return this.house.report(days, now); }
}

/** Which company a domain belongs to. For the shared domain of free addresses, which company one address belongs to. */
export class Registry {
  private regions: RegionBook; private parts: CheckBook; private names: Brands; private rings: RingBook; private day: Allowance; private figures: FigureBook; private seals: SealsApart; private byes: ByeBook; constructor(private s: Sql) { this.byes = new ByeBook(s);
    this.seals = new SealsApart(s);
    this.parts = new CheckBook(s); this.names = new Brands(s); this.rings = new RingBook(s); this.day = new Allowance(s); this.figures = new FigureBook(s); shape(s, "houses", [["CREATE TABLE houses (sub TEXT PRIMARY KEY, company TEXT NOT NULL, address TEXT NOT NULL)", "CREATE TABLE shared_bare (bare TEXT PRIMARY KEY)"]]);
    this.regions = new RegionBook(s); shape(s, "registry", [["CREATE TABLE domains (name TEXT PRIMARY KEY, company TEXT, shared INTEGER NOT NULL DEFAULT 0)", "CREATE TABLE shared_addresses (address TEXT PRIMARY KEY, company TEXT NOT NULL)"], ["CREATE TABLE links (id TEXT PRIMARY KEY, place TEXT NOT NULL, ends INTEGER NOT NULL)", "CREATE INDEX links_ends ON links (ends)"], ["CREATE TABLE hosts (host TEXT PRIMARY KEY, company TEXT NOT NULL UNIQUE)"], ["CREATE TABLE marks (id TEXT PRIMARY KEY, company TEXT NOT NULL, domain TEXT NOT NULL)"], ["CREATE TABLE old_keys (company TEXT PRIMARY KEY, key TEXT NOT NULL)"]]);
  }
  checkedAt(part: string): { text: string; got: number } | null { return this.parts.checkedAt(part); }
  checkedPut(part: string, text: string, at: number, got: number): boolean { return this.parts.checkedPut(part, text, at, got); }
  take(domain: string, company: string): void {
    const d = asciiDomain(domain); need(d.includes("."), "domain_wrong", domain);
    const r = one<{ company: string | null; shared: number }>(this.s, "SELECT company, shared FROM domains WHERE name = ?", d); need(!r || r.company === company, "domain_taken", d);
    if (!r) this.s.run("INSERT INTO domains (name, company) VALUES (?, ?)", d, company);
  }
  /** Where a file link leads, so its address tells a stranger nothing about the company or the mailbox. Forgotten three months after its end. */
  putLink(id: string, place: string, ends: number, now: number): void { this.s.run("INSERT INTO links (id, place, ends) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING", id, place, ends); this.s.run("DELETE FROM links WHERE id IN (SELECT id FROM links WHERE ends < ? LIMIT 50)", now - 90 * 86_400_000); }
  /** A web address that belongs to one company alone. */
  /** Half of what opens a company's old mail; the other half lies with the company. */
  oldKeyPut(company: string, key: string): void { this.s.run("INSERT INTO old_keys (company, key) VALUES (?, ?) ON CONFLICT (company) DO UPDATE SET key = excluded.key", company, key); }
  oldKey(company: string): string { return one<{ key: string }>(this.s, "SELECT key FROM old_keys WHERE company = ?", company)?.key ?? ""; }
  oldKeyDrop(company: string): void { this.s.run("DELETE FROM old_keys WHERE company = ?", company); }
  takeHost(host: string, company: string): void { const r = one<{ company: string }>(this.s, "SELECT company FROM hosts WHERE host = ?", host); need(!r || r.company === company, "host_taken", host); this.s.run("DELETE FROM hosts WHERE company = ?", company); this.s.run("INSERT INTO hosts (host, company) VALUES (?, ?)", host, company); }
  hostOf(host: string): string | null { return one<{ company: string }>(this.s, "SELECT company FROM hosts WHERE host = ?", host)?.company ?? null; }
  dropHost(host: string): void { this.s.run("DELETE FROM hosts WHERE host = ?", host); }
  /** The files of a logo: their address says nothing about whose they are. */
  putMark(id: string, company: string, domain: string): void { this.s.run("INSERT OR IGNORE INTO marks (id, company, domain) VALUES (?, ?, ?)", id, company, domain); }
  markAt(id: string): { company: string; domain: string } | null { return one<{ company: string; domain: string }>(this.s, "SELECT company, domain FROM marks WHERE id = ?", id) ?? null; }
  dropMark(id: string): void { this.s.run("DELETE FROM marks WHERE id = ?", id); }
  linkAt(id: string): string | null { return one<{ place: string }>(this.s, "SELECT place FROM links WHERE id = ?", id)?.place ?? null; }
  /** May an email of this company carry our seal in this domain's name? Only its own domains, and the ending that belongs to everybody. */
  ours(domain: string, company: string): boolean { let d = ""; try { d = asciiDomain(domain); } catch { return false; } return !!one(this.s, "SELECT 1 FROM domains WHERE name = ? AND (company = ? OR shared = 1)", d, company); }
  share(domain: string): void { this.s.run("INSERT INTO domains (name, shared) VALUES (?, 1)", asciiDomain(domain)); }
  /** Is this the ending that belongs to everybody? Nobody can ask for it as their own. */
  shared(domain: string): boolean { let d = ""; try { d = asciiDomain(domain.trim()); } catch { return false; } return !!one(this.s, "SELECT 1 FROM domains WHERE name = ? AND shared = 1", d); }
  takeAddress(address: string, company: string): void { const a = plain(address); need(one(this.s, "SELECT 1 FROM domains WHERE name = ? AND shared = 1", domainOf(a)), "domain_unknown", domainOf(a)); need(this.s.run("INSERT OR IGNORE INTO shared_addresses (address, company) VALUES (?, ?)", a, company) === 1, "address_taken", a); }
  figurePut(company: string, f: Figure, now: number): void { this.figures.put(company, f, now); }
  /** The end of a company's record, kept here so that nobody who gets at the record alone can write it again. */
  sealKeep(company: string, e: SealAt, now: number): void { this.seals.keep(company, e, now); }
  sealsKept(company: string): SealAt[] { return this.seals.of(company); }
  figureSums(now: number): DaySums { return this.figures.sums(now); }
  // ---- what the whole app may send in a day
  dayTake(n: number, now: number, most: number, pays: boolean, go: boolean): number { return this.day.take(n, now, most, pays, go); }
  dayUsed(now: number): DayUsed { return this.day.used(now); }
  // ---- one person with many free accounts
  ringSalt(): string { return this.rings.salt(); }
  ringNote(company: string, signs: Sign[], now: number): void { this.rings.note(company, signs, now); }
  ringSee(company: string, signs: Sign[], people: number, now: number): { held: boolean; fresh: string[] } { return this.rings.see(company, signs, people, now); }
  ringList(): Ring[] { return this.rings.list(); }
  ringDecide(id: string, state: "free" | "shut", by: string, now: number): string[] { return this.rings.decide(id, state, by, now); }
  /** The brands no address may carry. A new one counts at once. */
  brands(): string[] { return this.names.all(); }
  brandAdd(names: string[], now: number): void { this.names.add(names, now); }
  /** Whether somebody new can have this address under the ending that belongs to everybody, and what stands in the way. */
  addressFree(address: string): Why | "taken" | "wrong" { const a = plain(address), l = localOf(a); if (!isAddress(a) || !/^[a-z0-9](?:[a-z0-9._-]{1,28}[a-z0-9])$/.test(l) || /[._-]{2}/.test(l) || !one(this.s, "SELECT 1 FROM domains WHERE name = ? AND shared = 1", domainOf(a))) return "wrong"; return whyNot(l, this.brands()) || (this.sameTaken(a) ? "taken" : ""); }
  /** Dots and lines in a name make no other person: ama.mensah and amamensah would be one. */
  private sameTaken(a: string): boolean { return !!one(this.s, "SELECT 1 FROM shared_addresses WHERE address = ? UNION SELECT 1 FROM shared_bare WHERE bare = ?", a, Registry.bare(a)) || this.byes.had(Registry.bare(a)); }
  private static bare(a: string): string { return `${localOf(a).replace(/[._-]/g, "")}@${domainOf(a)}`; }
  /** The company somebody opened with their LynkOmni account. One account opens one. */
  houseOf(sub: string): { company: string; address: string } | null { return one<{ company: string; address: string }>(this.s, "SELECT company, address FROM houses WHERE sub = ?", sub) ?? null; }
  /** A new customer: the address and the account are taken in one go, or neither. Asked again for the same address, it says which company it was, so a sign-up that broke off half way goes on. */
  openHouse(sub: string, address: string, company: string): string { const had = this.houseOf(sub); if (had) { need(had.address === plain(address), "up_again"); return had.company; } this.s.tx(() => { const why = this.addressFree(address); need(!why, why === "taken" ? "address_taken" : `name_${why}`, plain(address)); this.takeAddress(address, company); this.s.run("INSERT INTO shared_bare (bare) VALUES (?)", Registry.bare(plain(address))); this.s.run("INSERT INTO houses (sub, company, address) VALUES (?, ?, ?)", sub, company, plain(address)); }); return company; }
  companies(): string[] { return this.s.all<{ company: string }>("SELECT company FROM domains WHERE company IS NOT NULL UNION SELECT company FROM shared_addresses ORDER BY 1").map((r) => r.company); }
  // ---- an account that is closed for good
  byeOf(company: string): ByeState | null { return this.byes.of(company); }
  byeAsk(company: string, now: number): ByeState { need(this.has(company), "company_unknown", company); need(!this.regions.of(company).phase, "region_moving"); return this.byes.ask(company, now); }
  byeStop(company: string): void { this.byes.stop(company); }
  byeSay(company: string, phase: "wait" | "held", wrong: string): void { this.byes.say(company, phase, wrong); }
  byeGo(company: string): boolean { return this.byes.go(company); }
  byeCount(): number { return this.byes.count(); }
  /** Takes everything out that says whose a company is or was, so nothing reaches it any more. Its names under the ending that belongs to everybody are never given to anybody else. Gives the web addresses of its own that have to be taken down. */
  leave(company: string): string[] {
    need(this.byes.of(company)?.phase === "going", "bye_not_asked"); return this.s.tx(() => {
      for (const { address } of this.s.all<{ address: string }>("SELECT address FROM shared_addresses WHERE company = ?", company)) { const b = Registry.bare(address); this.byes.keep(b); this.s.run("DELETE FROM shared_bare WHERE bare = ?", b); } const hosts = this.s.all<{ host: string }>("SELECT host FROM hosts WHERE company = ?", company).map((r) => r.host);
      for (const t of ["shared_addresses", "domains", "hosts", "marks", "houses", "figures", "seals_apart", "old_keys"]) this.s.run(`DELETE FROM ${t} WHERE company = ?`, company); this.s.run("DELETE FROM links WHERE substr(place, 1, ?) = ?", company.length + 1, `${company}/`); this.rings.leave(company); return hosts;
    });
  }
  /** Everything of it is empty now. */
  byeOver(company: string, now: number): void { this.regions.forget(company); this.byes.over(company, now); }
  // ---- in which region a company is kept
  regionOf(company: string): RegionState { return this.regions.of(company); }
  regionHome(to: string, now: number): void { this.regions.homeTo(to, this.companies(), now); }
  regionsOutside(house: string, n: number): { company: string; at: string; phase: string }[] { return this.regions.outside(house, n); }
  regionsInside(house: string): { in: number; all: number } { return this.regions.inside(house); }
  byesAll(): { company: string; at: number }[] { return this.byes.all(); }
  regionFirst(company: string, to: string, now: number): void { this.regions.first(company, to, now); }
  regionGo(company: string, to: string, now: number): RegionState { return this.regions.go(company, to, now); }
  regionLate(company: string): void { this.regions.late(company); }
  regionFlip(company: string): void { this.regions.flip(company); }
  regionOver(company: string, now: number): void { this.regions.over(company, now); }
  regionSay(company: string, x: { done: number; all: number; files: number; wrong: string }): void { this.regions.say(company, x); }
  has(company: string): boolean { return !!one(this.s, "SELECT 1 FROM domains WHERE company = ? UNION SELECT 1 FROM shared_addresses WHERE company = ? LIMIT 1", company, company); }
  companyOf(address: string): string | null {
    const a = plain(address), r = one<{ company: string | null; shared: number }>(this.s, "SELECT company, shared FROM domains WHERE name = ?", domainOf(a)); if (!r) return null;
    if (!r.shared) return r.company;
    return one<{ company: string }>(this.s, "SELECT company FROM shared_addresses WHERE address = ?", withoutPlus(a).address)?.company ?? null;
  }
}
