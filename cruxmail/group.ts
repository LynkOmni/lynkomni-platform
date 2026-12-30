/** What only the group's own mail knows about its company: its products and how a new one is opened, the ladder they share, the accounts it has with others, the addresses nobody outside may see, its own desks, and what is being tried. All of it stands in the company's own database, under the same lock as the rest. */
import { Company, NO_LIMITS, type Limits } from "../mail/src/company.js"; import { LOCKED } from "../mail/src/hush.js"; import { one, shape, type Sql } from "../mail/src/store.js"; import { MailError } from "../mail/src/wrong.js"; import { asciiDomain, domainOf, isAddress, plain } from "../mail/src/address.js"; import type { Flow } from "../mail/src/house.js"; import type { MailboxInfo } from "../mail/src/company.js"; import type { Told } from "./rescue.js"; import { FUNCTIONS } from "../mail/src/plan.generated.js";

const DAY = 86_400_000, need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
Object.assign(LOCKED, { g_products: { data: "all" }, g_rungs: { data: "all" }, g_accounts: { data: "all" }, g_private: { data: "all" }, g_tried: { data: "all" }, g_one: { data: "all" } });
const STEP = ["CREATE TABLE g_products (id TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL)", "CREATE TABLE g_rungs (id TEXT PRIMARY KEY, sort INTEGER NOT NULL, data TEXT NOT NULL)", "CREATE TABLE g_accounts (id TEXT PRIMARY KEY, renews TEXT NOT NULL, data TEXT NOT NULL)", "CREATE TABLE g_private (address TEXT PRIMARY KEY, data TEXT NOT NULL)",
  "CREATE TABLE g_desks (product TEXT NOT NULL, kind TEXT NOT NULL, mailbox TEXT NOT NULL, hours INTEGER NOT NULL, PRIMARY KEY (product, kind))", "CREATE TABLE g_tried (fn TEXT PRIMARY KEY, state TEXT NOT NULL, since INTEGER NOT NULL, data TEXT NOT NULL)", "CREATE TABLE g_one (name TEXT PRIMARY KEY, data TEXT NOT NULL)"];

// ---- the products
export interface Named { /** What stands before the @. */ local: string; name: string; kind: "shared" | "desk" | "machine"; /** Empty for a mailbox; for a group address, who is in it. */ team?: string[] }
interface Kept { name: string; /** The group itself: where every ladder ends. */ top?: boolean; /** What still has to be opened, as soon as the domain is proven. */ wish?: { domain: string; like: string; names: Named[] } }
export interface Product { id: string; name: string; top: boolean; at: number; domains: { name: string; state: string }[]; boxes: string[]; /** Its domain still waits for its records. */ waits: string }
export interface Line { address: string; name: string; kind: Named["kind"] | "team"; state: "new" | "there" }
// ---- the ladder
export interface RungDef { id: string; name: string; /** What stands before the @ at each product: billing, accounts. */ first: string[]; /** Whole addresses, from the first above the products to the last. */ to: string[] }
export interface RungLine { rung: string; from: string; box: string; to: string; state: "right" | "missing" | "no_box" | "no_next" }
// ---- the book of outside accounts
export const EVERY = ["", "month", "quarter", "year"] as const; export type Every = typeof EVERY[number];
export interface Account { id: string; service: string; /** Its web name, so that its people may know the address used there. */ site: string; address: string; person: string; /** The day it renews or ends, 2027-03-31. Empty: never. */ renews: string; every: Every; note: string; /** Signing in there asks for a second step. */ two: boolean }
export interface AccountSeen extends Account { /** How many days are left; below nothing: it is over. */ left: number | null; /** Whoever holds it has left, or nobody was ever named. */ nobody: boolean; /** The address isn't open here any more. */ lost: boolean }
// ---- our own desks
export const DESKS = { help: ["support", "help", "helpdesk"], security: ["security"], privacy: ["privacy", "dpo", "dataprotection"], press: ["press", "media"], investors: ["investors", "investor", "ir"], law: ["lawenforcement", "law-enforcement", "legal"], copyright: ["copyright", "dmca"], abuse: ["abuse"] } as const; export type Desk = keyof typeof DESKS; export const DESK_KINDS = Object.keys(DESKS) as Desk[];
/** In how many hours somebody should have an answer, as long as nobody says otherwise. */ export const HOURS: Record<Desk, number> = { help: 4, security: 4, privacy: 72, press: 8, investors: 24, law: 24, copyright: 48, abuse: 24 };
export interface DeskSet { product: string; kind: Desk; mailbox: string; hours: number; /** Nobody chose it; its name says so. */ found: boolean }
// ---- tried here first
export type Trial = "trying" | "good" | "bad"; export interface Tried { fn: string; state: Trial | ""; since: number; note: string; by: string } export const TRY_DAYS = 14;

const iso = (t: number): string => new Date(t).toISOString().slice(0, 10), dayOf = (s: string): number => Date.parse(`${s}T00:00:00Z`);
export const slug = (s: string): string => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
/** One step on in the calendar: the 31st of a month becomes the last day of a shorter one. */
export function nextRenewal(day: string, every: Every): string { if (!every) return day; const [y, m, d] = day.split("-").map(Number) as [number, number, number], add = every === "month" ? 1 : every === "quarter" ? 3 : 12, n = m - 1 + add, year = y + Math.floor(n / 12), month = n % 12, last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); return iso(Date.UTC(year, month, Math.min(d, last))); }
/** A password, a code or a card number never stands in this book. */
export function secretIn(s: string): boolean { if (/\b(?:pass(?:word|wort|code|phrase)?|passwd|pwd|pin|secret|token|api[ _-]?key|recovery code|mot de passe|contraseña)\b\s*(?:is|=|:|-)/i.test(s) || /\b(?:sk|pk|ghp|xox[bap])[-_][A-Za-z0-9_-]{12,}/.test(s)) return true; for (const m of s.matchAll(/\d(?:[ -]?\d){12,18}/g)) { const d = [...m[0].replace(/\D/g, "")].map(Number).reverse(), sum = d.reduce((t, x, i) => t + (i % 2 ? x * 2 > 9 ? x * 2 - 9 : x * 2 : x), 0); if (sum % 10 === 0) return true; } return false; }

export class GroupCompany extends Company {
  constructor(private g: Sql, id: string, limits: Limits = NO_LIMITS) { super(g, id, limits); shape(g, "group", [STEP]); }
  private get<T>(name: string, start: T): T { const r = one<{ data: string }>(this.g, "SELECT data FROM g_one WHERE name = ?", name); return r ? JSON.parse(r.data) as T : start; }
  private put(name: string, x: unknown): void { this.g.run("INSERT INTO g_one (name, data) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET data = excluded.data", name, JSON.stringify(x)); }

  // ---- products
  private keeps(): Map<string, Kept & { at: number }> { return new Map(this.g.all<{ id: string; at: number; data: string }>("SELECT id, at, data FROM g_products").map((r) => [r.id, { ...JSON.parse(r.data) as Kept, at: r.at }])); }
  private keep(id: string, k: Kept, now: number): void { this.g.run("INSERT INTO g_products (id, at, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data", id, now, JSON.stringify({ name: k.name, ...(k.top ? { top: true } : {}), ...(k.wish ? { wish: k.wish } : {}) })); }
  products(): Product[] {
    const k = this.keeps(), l = this.domains(), boxes = this.mailboxes().filter((b) => b.state !== "closed"), ids = new Set([...l.map((d) => d.branch), ...k.keys()]);
    return [...ids].map((id) => { const x = k.get(id); return { id, name: x?.name || id, top: x?.top === true, at: x?.at ?? 0, domains: l.filter((d) => d.branch === id).map((d) => ({ name: d.name, state: d.state })), boxes: boxes.filter((b) => b.branch === id).map((b) => b.id), waits: x?.wish?.domain ?? "" }; }).sort((a, b) => Number(b.top) - Number(a.top) || a.name.localeCompare(b.name));
  }
  private product(id: string): Product { const p = this.products().find((x) => x.id === id); need(p, "product_unknown", id); return p!; }
  productSet(id: string, x: { name?: string; top?: boolean }, now: number): void {
    const p = this.product(id), k = this.keeps(), name = x.name === undefined ? p.name : x.name.trim(); need(name, "name_missing"); need(!this.products().some((y) => y.id !== id && y.name.toLowerCase() === name.toLowerCase()), "product_there", name);
    this.g.tx(() => { if (x.top) for (const [i, y] of k) if (y.top && i !== id) this.keep(i, { ...y, top: false }, now); this.keep(id, { ...k.get(id), name, top: x.top ?? p.top }, now); });
  }
  /** The names of one product, to open another one with the same: its mailboxes and group addresses, but no person's own. */
  namesLike(like: string, name: string): Named[] {
    const p = this.product(like), first = p.domains[0]?.name ?? "", own = new RegExp(p.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), called = (s: string): string => name ? s.replace(own, name) : s, at = (a: string): string => domainOf(a) === first ? a.slice(0, a.lastIndexOf("@")) : "";
    const boxes = this.mailboxes().filter((b) => b.branch === like && b.kind !== "person" && b.state !== "closed").flatMap((b) => at(b.address) ? [{ local: at(b.address), name: called(b.name), kind: b.kind as Named["kind"] }] : []);
    return [...boxes, ...this.teams().filter((t) => at(t.address)).map((t) => ({ local: at(t.address), name: called(t.name), kind: "shared" as const, team: t.members }))].sort((a, b) => a.local.localeCompare(b.local));
  }
  /** What opening it would make, before anything is made. */
  productPlan(x: { domain: string; names: Named[] }): Line[] {
    const d = asciiDomain(x.domain); need(d.includes("."), "domain_wrong", x.domain); const had = this.domains().find((y) => y.name === d), seen = new Set<string>(); need(x.names.length <= 200, "asked_wrong", "names");
    return x.names.map((n) => { const local = n.local.trim().toLowerCase(), a = `${local}@${d}`; need(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(local) && isAddress(a), "address_wrong", a); need(n.name.trim(), "name_missing", a); need(!seen.has(a), "address_twice", a); seen.add(a); return { address: a, name: n.name.trim(), kind: n.team ? "team" : n.kind, state: had && this.taken([a]).length ? "there" : "new" }; });
  }
  /** Writes down what the new product is to have, and asks for its domain. Nothing opens before the domain is proven. */
  productNew(x: { name: string; domain: string; like: string; names: Named[] }, word: string, now: number): { id: string; domain: string; proof: string; state: string } {
    const name = x.name.trim(), id = slug(name), d = asciiDomain(x.domain); need(name && id.length > 1, "name_missing"); this.productPlan(x); const all = this.products(), same = all.find((p) => p.id === id), old = this.domains().find((y) => y.name === d); need(!same || same.waits === d, "product_there", name); need(!all.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase()), "product_there", name); need(!old || old.branch === id, "domain_taken", d); if (x.like) this.product(x.like);
    return this.g.tx(() => { const r = this.askDomain(d, word, id); this.keep(id, { name, wish: { domain: d, like: x.like, names: x.names.map((n) => ({ ...n, local: n.local.trim().toLowerCase(), name: n.name.trim() })) } }, now); return { id, domain: d, proof: r.proof, state: r.state }; });
  }
  /** Gives up one that isn't open yet. */
  productDrop(id: string): void { const k = this.keeps().get(id), p = this.product(id); need(k?.wish && !p.boxes.length, "product_open", p.name); this.g.tx(() => { this.g.run("DELETE FROM g_products WHERE id = ?", id); for (const d of p.domains) if (d.state !== "on") this.dropDomain(d.name); }); }
  /** Opens everything that is still missing. Asked twice it makes nothing twice. */
  productGo(id: string, now: number): { made: Line[]; steps: number; ready: boolean } {
    const k = this.keeps().get(id), w = k?.wish; if (!w) return { made: [], steps: 0, ready: true }; const d = this.domains().find((y) => y.name === w.domain); if (d?.state !== "on") return { made: [], steps: 0, ready: false };
    return this.g.tx(() => {
      const plan = this.productPlan(w), made = plan.filter((l) => l.state === "new"), from = w.like ? this.products().find((p) => p.id === w.like)?.domains[0]?.name ?? "" : "", twin = (a: string): string => from && domainOf(a) === from ? `${a.slice(0, a.lastIndexOf("@"))}@${w.domain}` : a, given = this.given(), looks = this.mastersGiven(), ids = new Set(this.mailboxes().map((b) => b.id));
      for (const l of made) if (l.kind !== "team") {
        let box = slug(`${id}-${l.address.slice(0, l.address.lastIndexOf("@"))}`).padEnd(3, "0"); for (let n = 2; ids.has(box); n++) box = `${box.replace(/-\d+$/, "")}-${n}`; ids.add(box); this.addMailbox(box, l.address, l.name, { kind: l.kind });
        const old = from ? this.route(`${l.address.slice(0, l.address.lastIndexOf("@"))}@${from}`).boxes[0]?.id : undefined; if (old) for (const g of given) if (g.mailbox === old && this.person(g.person)?.state === "on") this.give(g.person, box, g.may);       // the same people look after it
        const look = from ? looks.find((m) => m.address === `${l.address.slice(0, l.address.lastIndexOf("@"))}@${from}`) : undefined; if (look) this.giveMaster(l.address, look.master, look.person);
      }
      w.names.forEach((n, i) => { const l = plan[i]!; if (n.team && l.state === "new") this.addTeam(slug(`${id}-${n.local}`).padEnd(3, "0"), l.address, l.name, n.team.map(twin)); });
      const all = from ? this.domains().find((y) => y.name === from)?.catch_all : null, old = all ? this.mailbox(all) : null, now_ = old ? this.route(twin(old.address)).boxes[0] : undefined; if (now_) this.setCatchAll(w.domain, now_.id);
      const rules = this.signRules(); if (from && rules.some((r) => r.domain === from) && !rules.some((r) => r.domain === w.domain)) this.setSignRules(rules.flatMap((r) => r.domain === from ? [r, { ...r, domain: w.domain }] : [r]));
      for (const s of this.desks().filter((s) => s.product === w.like && !s.found)) { const b = this.route(twin(this.mailbox(s.mailbox).address)).boxes[0]; if (b && b.branch === id) this.deskSet(id, s.kind, b.id, s.hours); }
      const steps = this.ladderPut(id); this.keep(id, { name: k!.name }, now); return { made, steps, ready: true };
    });
  }

  // ---- the ladder of the group
  rungs(): RungDef[] { return this.g.all<{ id: string; data: string }>("SELECT id, data FROM g_rungs ORDER BY sort, id").map((r) => ({ id: r.id, ...JSON.parse(r.data) as Omit<RungDef, "id"> })); }
  rungSave(x: RungDef): string {
    const id = x.id || slug(x.name) || "rung", name = x.name.trim(), first = [...new Set(x.first.map((s) => s.trim().toLowerCase().replace(/@.*$/, "")).filter(Boolean))], to = x.to.map(plain).filter(Boolean); need(name, "name_missing"); need(first.length && to.length, "rung_empty"); need(first.length <= 20 && to.length <= 10, "asked_wrong", "to"); need(new Set(to).size === to.length, "step_circle", to.find((a, i) => to.indexOf(a) !== i)); for (const a of to) need(this.route(a).found, "address_unknown", a); need(!this.rungs().some((r) => r.id !== id && r.first.some((f) => first.includes(f))), "rung_twice", first.find((f) => this.rungs().some((r) => r.id !== id && r.first.includes(f))) ?? "");
    const n = one<{ n: number | null }>(this.g, "SELECT max(sort) n FROM g_rungs")!.n ?? 0; this.g.run("INSERT INTO g_rungs (id, sort, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data", id, n + 1, JSON.stringify({ name, first, to })); return id;
  }
  rungDrop(id: string): void { this.g.run("DELETE FROM g_rungs WHERE id = ?", id); }
  /** Each step the ladder asks for, and whether it stands. */
  ladderLines(product = ""): RungLine[] {
    const has = new Set(this.steps().filter((s) => s.when === "all").map((s) => `${s.from} ${plain(s.to)}`)), out: RungLine[] = [], l = this.products(), seen = new Set<string>(), put = (rung: string, from: string, to: string): void => { const b = this.route(from).via === "address" ? this.route(from).boxes[0] : undefined, key = `${b?.id ?? from} ${to}`; if (seen.has(key) || b && this.addressesOf(b.id).includes(to)) return; seen.add(key); out.push({ rung, from, box: b?.id ?? "", to, state: !b ? "no_box" : !this.route(to).found ? "no_next" : has.has(`${b.id} ${to}`) ? "right" : "missing" }); };
    for (const r of this.rungs()) { for (const p of l) if (!p.top && (!product || p.id === product)) for (const d of p.domains.filter((x) => x.state === "on")) for (const f of r.first) put(r.id, `${f}@${d.name}`, r.to[0]!); if (!product) r.to.slice(1).forEach((a, i) => put(r.id, r.to[i]!, a)); } return out;
  }
  /** Puts every step that is missing. Gives how many. */
  ladderPut(product = ""): number { const l = this.ladderLines(product).filter((x) => x.state === "missing"); for (const x of l) this.addStep(x.box, x.to, "all"); return l.length; }

  // ---- accounts with others
  accounts(now: number): AccountSeen[] {
    const on = new Set(this.people().filter((p) => p.state === "on").map((p) => p.id)); return this.g.all<{ id: string; renews: string; data: string }>("SELECT id, renews, data FROM g_accounts ORDER BY CASE renews WHEN '' THEN '9' ELSE renews END, id").map((r) => { const a = { id: r.id, renews: r.renews, ...JSON.parse(r.data) as Omit<Account, "id" | "renews"> }; return { ...a, left: a.renews ? Math.round((dayOf(a.renews) - dayOf(iso(now))) / DAY) : null, nobody: !on.has(a.person), lost: !this.route(a.address).found }; });
  }
  accountSave(x: Account, id: string): string {
    const service = x.service.trim(), address = plain(x.address), site = x.site.trim() ? asciiDomain(x.site.trim().replace(/^https?:\/\//i, "").replace(/[/?#].*$/, "").replace(/^www\./i, "")) : "", note = x.note.trim(), renews = x.renews.trim(); need(service, "name_missing"); need(isAddress(address) && this.route(address).found, "address_unknown", x.address); need(!site || site.includes("."), "domain_wrong", x.site); need(this.person(x.person)?.state === "on", "person_unknown", x.person); need(!renews || /^\d{4}-\d\d-\d\d$/.test(renews) && !Number.isNaN(dayOf(renews)) && iso(dayOf(renews)) === renews, "day_wrong", renews); need(EVERY.includes(x.every), "asked_wrong", "every"); need(!secretIn(note) && !secretIn(service), "account_secret");
    this.g.run("INSERT INTO g_accounts (id, renews, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET renews = excluded.renews, data = excluded.data", id, renews, JSON.stringify({ service, site, address, person: x.person, every: renews ? x.every : "", note, two: x.two === true })); return id;
  }
  accountDrop(id: string): void { need(this.g.run("DELETE FROM g_accounts WHERE id = ?", id), "account_unknown", id); }
  /** It was renewed: the day moves on, over every time that passed unseen. */
  accountRenewed(id: string, now: number): string { const a = this.accounts(now).find((x) => x.id === id); need(a, "account_unknown", id); need(a!.renews && a!.every, "account_no_end"); let d = nextRenewal(a!.renews, a!.every); while (dayOf(d) < dayOf(iso(now))) d = nextRenewal(d, a!.every); this.g.run("UPDATE g_accounts SET renews = ? WHERE id = ?", d, id); return d; }

  // ---- addresses nobody outside may see
  privates(): { address: string; instead: string; knows: string[] }[] { return this.g.all<{ address: string; data: string }>("SELECT address, data FROM g_private ORDER BY address").map((r) => ({ address: r.address, ...JSON.parse(r.data) as { instead: string; knows: string[] } })); }
  privateSet(address: string, x: { instead: string; knows: string[] } | null): void {
    const a = plain(address); if (!x) { this.g.run("DELETE FROM g_private WHERE address = ?", a); return; } need(this.route(a).found, "address_unknown", address); const instead = plain(x.instead); need(!instead || instead !== a && this.route(instead).found && !this.privates().some((p) => p.address === instead), "address_wrong", x.instead); const knows = [...new Set(x.knows.map((k) => k.trim().startsWith("@") ? `@${asciiDomain(k.trim().slice(1))}` : k.includes("@") ? plain(k) : `@${asciiDomain(k.trim())}`).filter((k) => k.length > 3))]; need(knows.length <= 500 && knows.every((k) => k.startsWith("@") ? k.includes(".") : isAddress(k)), "address_wrong", knows.find((k) => !k.includes(".")) ?? "");
    this.g.run("INSERT INTO g_private (address, data) VALUES (?, ?) ON CONFLICT (address) DO UPDATE SET data = excluded.data", a, JSON.stringify({ instead, knows }));
  }
  /** An email that would show one of them to somebody outside who doesn't know it doesn't leave. Whoever we have an account with at that address knows it. */
  override outFlows(x: { from: string; to: string[]; words: string }): Flow[] {
    const l = super.outFlows(x), all = this.privates(); if (!all.length) return l; const ours = new Set(this.domains().map((d) => d.name)), out = [...new Set(x.to.map(plain))].filter((a) => a && !ours.has(domainOf(a))); if (!out.length) return l; const words = x.words.toLowerCase(), from = plain(x.from), books = this.g.all<{ data: string }>("SELECT data FROM g_accounts").map((r) => JSON.parse(r.data) as Account);
    for (const p of all) { if (from !== p.address && !new RegExp(`(?<![\\w.+-])${p.address.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`).test(words)) continue; const sites = [...p.knows, ...books.filter((b) => b.site && plain(b.address) === p.address).map((b) => `@${b.site}`)], stranger = out.find((a) => !sites.some((k) => k === a || k.startsWith("@") && (domainOf(a) === k.slice(1) || domainOf(a).endsWith(`.${k.slice(1)}`))));
      if (stranger) return [{ id: "private", name: "Private address", way: "out", all: true, when: [], outside: false, endings: [], on: true, then: [{ do: "refuse", text: `${p.address} is private, and ${stranger} doesn't know it. ${from === p.address ? `Write from ${p.instead || "another address"}` : "Take it out of the email"}, or let them know it under Group, Private addresses.` }] }]; }
    return l;
  }

  // ---- our own desks
  desks(): DeskSet[] {
    const set = new Map(this.g.all<{ product: string; kind: Desk; mailbox: string; hours: number }>("SELECT product, kind, mailbox, hours FROM g_desks").map((r) => [`${r.product} ${r.kind}`, r])), on = new Map(this.mailboxes().filter((b) => b.state !== "closed" && b.kind !== "person").map((b) => [b.id, b])), out: DeskSet[] = [];
    for (const p of this.products()) for (const kind of DESK_KINDS) { const s = set.get(`${p.id} ${kind}`); if (s && (!s.mailbox || on.has(s.mailbox))) { if (s.mailbox) out.push({ product: p.id, kind, mailbox: s.mailbox, hours: s.hours, found: false }); continue; } let hit = ""; for (const w of DESKS[kind]) for (const d of p.domains) { const b = this.route(`${w}@${d.name}`), id = b.via === "address" ? b.boxes[0]?.id : ""; if (!hit && id && on.has(id)) hit = id; } if (hit) out.push({ product: p.id, kind, mailbox: hit, hours: HOURS[kind], found: true }); }
    return out;
  }
  /** Which mailbox it is, or none: then its name isn't looked for either. */
  deskSet(product: string, kind: Desk, mailbox: string, hours: number): void { this.product(product); need(DESK_KINDS.includes(kind), "asked_wrong", "kind"); if (mailbox) need(this.mailbox(mailbox).kind !== "person", "desk_person", this.mailbox(mailbox).name); this.g.run("INSERT INTO g_desks (product, kind, mailbox, hours) VALUES (?, ?, ?, ?) ON CONFLICT (product, kind) DO UPDATE SET mailbox = excluded.mailbox, hours = excluded.hours", product, kind, mailbox, hours); }

  // ---- first in line
  /** How much of what the whole account may send in a day is kept for the group's own mail, and how much of it went today. */
  share(now: number): { all: number; kept: number; today: number } { const s = this.get("share", { all: 0, kept: 0 }); return { ...s, today: one<{ n: number }>(this.g, "SELECT coalesce(sum(n), 0) n FROM went WHERE day = ?", Math.floor(now / DAY))!.n }; }
  shareSet(all: number, kept: number): void { need(kept <= all, "share_over", String(all)); this.put("share", { all, kept }); }

  // ---- tried here first
  trials(now: number): (Tried & { days: number; ready: boolean })[] {
    const had = new Map(this.g.all<{ fn: string; state: Trial; since: number; data: string }>("SELECT fn, state, since, data FROM g_tried").map((r) => [r.fn, r])); return Object.keys(FUNCTIONS).filter((f) => FUNCTIONS[f]!.for === "both").map((fn) => { const r = had.get(fn), d = r ? JSON.parse(r.data) as { note: string; by: string } : { note: "", by: "" }, days = r ? Math.floor((now - r.since) / DAY) : 0; return { fn, state: r?.state ?? "", since: r?.since ?? 0, ...d, days, ready: r?.state === "good" }; });
  }
  /** One that goes wrong starts its days again once it is put right. Good is said only after enough days of real use. */
  trialSet(fns: string[], state: Trial | "", x: { note: string; by: string }, now: number): void { need(fns.length && fns.length <= 500, "asked_wrong", "fns"); this.g.tx(() => { const was = new Map(this.trials(now).map((t) => [t.fn, t])); for (const fn of fns) { const w = was.get(fn); need(w, "function_unknown", fn); if (state === "good") need(w!.state === "trying" && w!.days >= TRY_DAYS, "trial_short", fn); if (!state) this.g.run("DELETE FROM g_tried WHERE fn = ?", fn); else this.g.run("INSERT INTO g_tried (fn, state, since, data) VALUES (?, ?, ?, ?) ON CONFLICT (fn) DO UPDATE SET state = excluded.state, since = excluded.since, data = excluded.data", fn, state, state === "trying" && w!.state === "trying" || state === "good" ? w!.since : now, JSON.stringify(x)); } }); }

  // ---- the emergency way in
  /** When each owner last proved that the address outside really reaches them. */ proven(): Record<string, { at: number; address: string }> { return this.get("proven", {}); }
  proveAsk(person: string, address: string, code: string, now: number): void { this.put("prove", { ...this.get<Record<string, object>>("prove", {}), [person]: { address, code, ends: now + 15 * 60_000, tries: 0 } }); }
  proveSay(person: string, code: string, now: number): void {
    const all = this.get<Record<string, { address: string; code: string; ends: number; tries: number }>>("prove", {}), p = all[person]; need(p && p.ends > now && p.tries < 5, "code_over"); if (p!.code !== code) { this.put("prove", { ...all, [person]: { ...p!, tries: p!.tries + 1 } }); throw new MailError("code_wrong"); }
    delete all[person]; this.put("prove", all); this.put("proven", { ...this.proven(), [person]: { at: now, address: p!.address } });
  }

  // ---- what the safety copies say
  rescued(x: Told): void { const t = x.tried, had = this.get<Told & { said?: number }>("rescue", { copied: 0, tried: null, wrong: "" }); this.put("rescue", { ...x, tried: t && { ...t, wrong: t.wrong.slice(0, 20) }, said: had.said ?? 0 }); }
  rescue(): Told { return this.get<Told>("rescue", { copied: 0, tried: null, wrong: "" }); }

  // ---- what has to be said today
  override sayToday(now: number): { mailbox: string; key: string; subject: string; text: string }[] {
    const out = super.sayToday(now), bosses = this.admins().filter((a) => a.kind === "owner").map((a) => a.person), to = (l: string[]): string[] => [...new Set(l.flatMap((p) => this.ownBoxes(p).slice(0, 1)))], told = this.get<Record<string, string>>("told", {}), next: Record<string, string> = {}, nice = (d: string): string => new Date(dayOf(d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    for (const a of this.accounts(now)) {
      if (a.nobody || a.lost) { const why = a.nobody ? "nobody" : "lost", key = `${a.id} ${why}`; next[key] = "1"; if (!told[key]) for (const m of to(bosses)) out.push({ mailbox: m, key: `account-${a.id}-${why}-${iso(now)}`, subject: a.nobody ? `Nobody holds the account at ${a.service}` : `The account at ${a.service} uses an address that is closed`, text: a.nobody ? `Whoever held our account at ${a.service} isn't here any more. Choose who holds it now, under Group, Outside accounts. Until then nobody hears when it renews.` : `Our account at ${a.service} is with ${a.address}, and that address isn't open here. Mail from there doesn't arrive, a new password neither. Open the address again, or change it at ${a.service} first and then under Group, Outside accounts.` }); }
      if (a.left === null) continue; const at = a.left < 0 ? -1 : a.left <= 1 ? 1 : a.left <= 7 ? 7 : a.left <= 30 ? 30 : 0; if (!at) continue; const key = `${a.id} ${a.renews}`, had = told[key] ? Number(told[key]) : 99; next[key] = String(Math.min(had, at)); if (at >= had) continue;
      const day = nice(a.renews), when = a.left < 0 ? `was due on ${day}` : a.left === 0 ? "is due today" : a.left === 1 ? "is due tomorrow" : `is due on ${day}`; for (const m of to([...(a.nobody ? [] : [a.person]), ...(at <= 1 || a.nobody ? bosses : [])])) out.push({ mailbox: m, key: `account-${a.id}-${a.renews}-${at}`, subject: `${a.service}: the renewal ${when}`, text: `Our account at ${a.service} (${a.address}) ${a.every ? "renews" : "ends"}: it ${when}.\n\nWhen that is done, press Renewed under Group, Outside accounts.` });
    }
    const owners = bosses.length, sure = this.proven(), month = iso(now).slice(0, 7); if (owners < 2 || bosses.some((b) => !sure[b] || now - sure[b].at > 183 * DAY)) { next["emergency"] = month; if (told["emergency"] !== month) for (const m of to(bosses)) out.push({ mailbox: m, key: `emergency-${month}`, subject: "The emergency way in isn't ready", text: owners < 2 ? "Only one person owns the group's mail. If that person can't get in one day, nobody can open it again. Choose a second owner under Group, Emergency way in." : "It is a while ago that somebody tried whether the address outside still reaches each owner. It takes a minute: Group, Emergency way in, Try it." }); }
    const s = this.share(now); if (s.kept && s.today >= s.kept * 0.8) for (const m of to(bosses)) out.push({ mailbox: m, key: `share-${iso(now)}`, subject: "Our own mail has almost used its share for today", text: `${s.today.toLocaleString("en")} of the ${s.kept.toLocaleString("en")} emails kept for our own mail have left today. Give our own mail a bigger part under Group, First in line.` });
    const r = this.get<Told & { said?: number }>("rescue", { copied: 0, tried: null, wrong: "" }), t = r.tried, late = r.copied && now - r.copied > 3 * DAY; if (late) for (const m of to(bosses)) out.push({ mailbox: m, key: `rescue-late-${r.copied}-${Math.floor((now - r.copied) / (7 * DAY))}`, subject: "No safety copy of our mail since " + nice(iso(r.copied)), text: `The safety copy of our mail should be made every night. The last one is from ${nice(iso(r.copied))}.${r.wrong ? ` What stopped it: ${r.wrong}.` : ""} Our mail itself works. Look under Group, Rescue practice.` });
    if (t && t.at !== r.said) { this.put("rescue", { ...r, said: t.at }); const n = (x: number, w: string): string => `${x.toLocaleString("en")} ${w}${x === 1 ? "" : w === "mailbox" ? "es" : "s"}`; for (const m of to(bosses)) out.push({ mailbox: m, key: `rescue-${t.at}`, subject: t.ok ? "Rescue practice: our safety copy opens, and nothing is missing" : "Rescue practice: our safety copy isn't complete", text: t.ok ? `We opened the safety copy from ${nice(iso(t.copy))} in an empty place and read it: ${n(t.boxes, "mailbox")} with ${n(t.emails, "email")}, every row the same as on the day it was made. ${n(t.files, "email")} picked out of it opened too. The next practice is in three months.` : `We opened the safety copy from ${nice(iso(t.copy))} in an empty place, and ${n(t.wrong.length, "part")} didn't open as it should: ${t.wrong.slice(0, 5).map((w) => w.name).join(", ")}. Our mail itself works and nothing is lost. A new copy is made tonight; try it again tomorrow under Group, Rescue practice.` }); }
    this.put("told", next); return out;
  }
  /** The mailboxes the group's own page looks into. */ groupBoxes(): MailboxInfo[] { return this.mailboxes().filter((b) => b.state !== "closed"); }
}
