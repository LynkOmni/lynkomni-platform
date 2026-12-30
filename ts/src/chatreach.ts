/** LynkChat reaches everyone (CHAT, locked 25 December 2026; improvements 1 to 8, 25, 38, 50 and 72; rules in catalog/chat-world.v1.json
 *  reach). One link and one QR code for each place of a business; guests who write without an account; the same order by text message
 *  or voice menu on a basic phone; words only on a weak network; answers written with no internet and settled when it returns; a
 *  business found by what a person needs, where nobody can buy a better place. It works on LynkChat's inbox (ts/src/inboxlive.ts)
 *  with no other product; prices and stock come through a door. Times are whole minutes since 1970 (UTC), money whole minor units.
 *  No log line holds a customer's words, number or email address. */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { CVI, cvGreetWhy, cvHost, cvNoticeWhy, cvPage } from "./chatvisit.js";
import type { CvGreet, CvNotice } from "./chatvisit.js";
import type { InFile, LiveInbox } from "./inboxlive.js";

const RE = CHAT_WORLD.reach;
export type CwPlan = keyof typeof CHAT_WORLD.plans;
export type RePlace = (typeof RE.link_places)[number];
export interface CwRes { ok: boolean; why?: string; id?: string }
export interface ReLink { id: string; place: RePlace; name: string; group: string | null; branch: string | null; hello: Record<string, string>; /** Words that wait in the visitor's box; they change them or send them. */ first: string; on: boolean; uses: number }
/** The chat button on a website and what a visitor is asked. */
export interface GcSite { picture: "sign" | "logo"; side: "right" | "left"; size: "small" | "medium" | "large"; words: string; closed: string; askName: boolean; askCompany: boolean; askPrivacy: boolean; /** Left out while closed, and only on pages that begin so. */ hideClosed: boolean; pages: string[]; /** The business's own websites. */ hosts: string[]; /** May a visitor send photos and files. */ files: boolean; /** May a visitor search the approved answers. */ find: boolean; notice: CvNotice | null; about: string; address: string; /** The one message shown first. */ greet: CvGreet | null }
export const GC_SITE: GcSite = { picture: "sign", side: "right", size: "medium", words: "", closed: "", askName: false, askCompany: false, askPrivacy: false, hideClosed: false, pages: [], hosts: [], files: true, find: true, notice: null, about: "", address: "", greet: null };
const RE_SITE = RE.site;
export interface ReGuest { /** What they chose to say of themselves, and when they said yes to the privacy note. */ name: string; company: string; yes: number | null; id: string; link: string; lang: string; /** The chat they are in now, and each matter they opened, oldest first. */ conv: string | null; matters: { conv: string; subject: string }[]; /** What the next chat is about. */ next: string; contact: { kind: "email" | "phone"; ref: string } | null; at: number; last: number; writes: number[] }
export interface ReItem { id: string; name: string; price: number; currency: string; per: string }
export interface ReOrder { id: string; phone: string; item: string; quantity: number; total: number; currency: string; place: string; at: number }
export interface ReCall { phone: string; way: "text" | "voice"; step: (typeof RE.phone_steps)[number]; item: string | null; quantity: number; price: number; currency: string; place: string; at: number; lastRef: string; lastOut: ReSay }
/** What a basic phone hears or reads: a word key, its values, and the numbered choices, each with a picture and a colour name for people who do not read. */
export interface ReSay { say: string; vars: Record<string, string | number>; choices: { key: string; label: string; picture: string; colour: string }[] }

const RE_COLOURS = ["green", "yellow", "blue", "orange", "violet", "red", "grey", "brown", "white"] as const;

export class LiveReach {
  links: ReLink[] = []; guests = new Map<string, ReGuest>(); orders: ReOrder[] = []; calls = new Map<string, ReCall>();
  site: GcSite = { ...GC_SITE };
  /** today as 2026-12-31: a notice needs a last day from today on. */
  setSite(s: GcSite, today: string): CwRes {
    if (![[s.picture, RE_SITE.pictures], [s.side, RE_SITE.sides], [s.size, Object.keys(RE_SITE.sizes)]].every(([v, l]) => (l as readonly string[]).includes(v as string))) return { ok: false, why: "choice" };
    if ([...s.words].length > RE_SITE.words_chars || [...s.closed].length > RE_SITE.closed_chars) return { ok: false, why: "long" };
    if ([...s.about].length > CVI.about_chars || [...s.address].length > CVI.about_chars) return { ok: false, why: "about" };
    const pages = [...new Set(s.pages.map(cvPage))], hosts = [...new Set(s.hosts.map(cvHost))]; if (pages.includes("") || pages.length > CVI.pages_max) return { ok: false, why: "page" }; if (hosts.includes("") || hosts.length > CVI.hosts_max) return { ok: false, why: "host" };
    const bad = s.notice ? cvNoticeWhy(s.notice.text, s.notice.ends, today) : ""; if (bad) return { ok: false, why: bad }; const no = s.greet ? cvGreetWhy(s.greet) : ""; if (no) return { ok: false, why: no };
    this.site = { ...s, words: s.words.trim(), closed: s.closed.trim(), about: s.about.trim(), address: s.address.trim(), pages, hosts, notice: s.notice?.text.trim() ? { text: s.notice.text.trim(), ends: s.notice.ends } : null, greet: s.greet?.text.trim() ? { text: s.greet.text.trim(), page: cvPage(s.greet.page), after: s.greet.after } : null }; return { ok: true };
  }
  /** What a visitor says of themself before writing. Both may be empty; a name is never an address, a number or one of LynkOmni's own. */
  details(guest: string, d: { name: string; company: string; yes: boolean }, at: number): CwRes {
    const g = this.guests.get(guest), name = d.name.trim(), company = d.company.trim(); if (!g) return { ok: false, why: "guest" };
    if ([...name].length > RE_SITE.name_chars || [...company].length > RE_SITE.company_chars || [name, company].some((x) => /@|:\/\/|www\.|\d(?:[\s().-]?\d){5}/i.test(x) || CHAT_WORLD.look.reserved.some((r) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").includes(r)))) return { ok: false, why: "name" };
    if (this.site.askPrivacy && !d.yes && g.yes === null) return { ok: false, why: "privacy" };
    g.name = name; g.company = company; if (d.yes && g.yes === null) g.yes = at; return { ok: true };
  }
  /** Their chat was deleted at their own ask: what they said of themself and the way to reach them go with it. */
  forget(customer: string): void { const g = this.guests.get(customer); if (g) { Object.assign(g, { name: "", company: "", yes: null, contact: null, next: "" }); for (const m of g.matters) m.subject = ""; } }
  /** The name of a guest as the team reads it, or "" when they left it out. */
  guestName(customer: string): string { const g = this.guests.get(customer); return g ? [g.name, g.company].filter(Boolean).join(" · ") : ""; }
  private byDevice = new Map<string, string>(); private byConv = new Map<string, string>(); private n = 0;
  constructor(private I: LiveInbox, public handle: string, public plan: CwPlan = "free", private items: () => readonly ReItem[] = () => []) {}
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }

  // ---- one link and one code ---------------------------------------------------------------------------------------------------
  addLink(o: { place: RePlace; name: string; group?: string | null; branch?: string | null; hello?: Record<string, string>; first?: string }): CwRes {
    if (!(RE.link_places as readonly string[]).includes(o.place)) return { ok: false, why: "place" };
    if (!o.name.trim()) return { ok: false, why: "empty" };
    if ([...(o.first ?? "").trim()].length > CVI.first_chars) return { ok: false, why: "first" };
    const max = CHAT_WORLD.plans[this.plan].links; if (max !== null && this.links.filter((l) => l.on).length >= max) return { ok: false, why: "plan" };
    const id = this.id("ln"); this.links.push({ id, place: o.place, name: o.name.trim(), group: o.group ?? null, branch: o.branch ?? null, hello: { ...(o.hello ?? {}) }, first: (o.first ?? "").trim(), on: true, uses: 0 }); return { ok: true, id };
  }
  /** The address behind the QR code (ts/src/qr.ts draws it): the business's own chat page, and which printed code it was. Never a customer's detail. */
  link(id: string): string | null { const l = this.links.find((x) => x.id === id); return l ? `https://shop.lynkomni.com/${this.handle}/chat?at=${l.id}` : null; }
  /** A person opens the link. The same phone on the same link goes on with the same chat; a code that was switched off still opens the business's chat. */
  scan(link: string, device: string, lang: string, at: number): CwRes & { guest?: string; hello?: string; first?: string } {
    const l = this.links.find((x) => x.id === link); if (!l) return { ok: false, why: "link" };
    const key = `${link}|${device}`, had = this.byDevice.get(key), g0 = had ? this.guests.get(had) : undefined;
    if (g0 && at - g0.last <= RE.guest_days * 1440) return { ok: true, guest: g0.id, hello: l.hello[lang] ?? l.hello["en"] ?? "", first: g0.conv ? "" : l.first };
    const id = this.id("gu"); this.guests.set(id, { id, link, lang, conv: null, matters: [], next: "", contact: null, at, last: at, writes: [], name: "", company: "", yes: null }); this.byDevice.set(key, id); l.uses++;
    return { ok: true, guest: id, hello: l.hello[lang] ?? l.hello["en"] ?? "", first: l.first };
  }
  /** A guest writes, with no account and nothing asked. ref is the phone's own number for the message, so a message sent twice on a weak network is kept once. */
  guestWrite(guest: string, text: string, at: number, ref: string, files: InFile[] = [], greeted = false): CwRes & { conv?: string } {
    const g = this.guests.get(guest); if (!g) return { ok: false, why: "guest" };
    if (this.site.askPrivacy && g.yes === null) return { ok: false, why: "privacy" };
    if (files.length && !this.site.files) return { ok: false, why: "no_files" };
    if (!text.trim() && !files.length) return { ok: false, why: "empty" };
    g.writes = g.writes.filter((t) => at - t < 1); if (g.writes.length >= RE.guest_writes_per_minute) return { ok: false, why: "slow_down" };
    const l = this.links.find((x) => x.id === g.link)!;
    if (!g.conv && !g.next && greeted) g.next = this.site.greet?.text ?? "";   // a first message they answered names the chat for both
    if (!g.conv) { g.conv = this.I.open("chat", g.id, l.branch ?? this.handle, g.lang, g.next, at, { group: l.group, tags: [`link:${l.id}`] }).id!; this.byConv.set(g.conv, g.id); g.matters.push({ conv: g.conv, subject: g.next }); g.next = ""; }
    const r = this.I.fromCustomer(g.conv, text, at, "chat", `${g.id}|${ref}`, files); if (!r.ok) return r;
    if (r.conv && r.conv !== g.conv) { const m = g.matters.find((x) => x.conv === g.conv); if (m) m.conv = r.conv; g.conv = r.conv; this.byConv.set(r.conv, g.id); }
    g.last = at; g.writes.push(at); return { ok: true, id: r.id!, conv: g.conv };
  }
  /** Another matter with the same business gets a chat of its own; it opens with its first message. A pause for hurtful words holds for all of them. */
  newMatter(guest: string, subject: string): CwRes {
    const g = this.guests.get(guest), s = subject.trim(); if (!g) return { ok: false, why: "guest" }; if (!g.conv) return { ok: false, why: "first_matter" };
    if (!s) return { ok: false, why: "empty" }; if ([...s].length > CVI.matter_chars) return { ok: false, why: "long" }; if (g.matters.filter((m) => this.I.conv(m.conv)?.state !== "closed").length >= CVI.matters_max) return { ok: false, why: "matters" };
    g.conv = null; g.next = s; return { ok: true };
  }
  /** Back to one of their own chats. */
  goMatter(guest: string, conv: string): CwRes { const g = this.guests.get(guest); if (!g?.matters.some((m) => m.conv === conv)) return { ok: false, why: "guest" }; g.conv = conv; g.next = ""; return { ok: true }; }
  /** Asked only when the answer must reach the guest later: something is still waiting and no way to reach them is known. */
  asksContact(guest: string): boolean { const g = this.guests.get(guest); return !!g && !!g.conv && !g.contact && this.I.unanswered(g.conv).length > 0; }
  /** Only the vault's reference is kept here, never the address or the number itself. */
  leaveContact(guest: string, kind: "email" | "phone", ref: string): CwRes { const g = this.guests.get(guest); if (!g) return { ok: false, why: "guest" }; if (!/^vault:/.test(ref)) return { ok: false, why: "vault" }; g.contact = { kind, ref }; return { ok: true }; }
  /** What a business sees of a person: a name and whether an answer can reach them, never the number, unless the person shares it. */
  seenBy(conv: string): { name: string; reach: boolean; contact: null } { const g = this.guests.get(this.byConv.get(conv) ?? ""); return { name: g ? g.name || "guest" : "", reach: !!g?.contact, contact: null }; }
  /** On a weak network only words travel: pictures and files become a line that says what they are and how big, and open when tapped. */
  light<M extends { text: string; file?: { kind: string; kb: number } }>(m: M): { text: string; waiting: { kind: string; kb: number } | null } { return { text: m.text, waiting: m.file ? { kind: m.file.kind, kb: m.file.kb } : null }; }

  // ---- basic phones: the same order by text message or by voice menu ------------------------------------------------------------
  private menu(step: ReCall["step"], c: ReCall): ReSay {
    const ch = (xs: { label: string; picture: string }[]): ReSay["choices"] => xs.map((x, i) => ({ key: String(i + 1), label: x.label, picture: x.picture, colour: RE_COLOURS[i % RE_COLOURS.length]! }));
    const it = this.items().find((x) => x.id === c.item);
    if (step === "hello" || step === "item") return { say: "cw_ph_item", vars: { business: this.handle }, choices: ch(this.items().slice(0, 9).map((x) => ({ label: x.name, picture: x.id }))) };
    if (step === "quantity") return { say: "cw_ph_quantity", vars: { item: it?.name ?? "", per: it?.per ?? "", price: c.price, currency: c.currency }, choices: [] };
    if (step === "place") return { say: "cw_ph_place", vars: {}, choices: [] };
    return { say: "cw_ph_confirm", vars: { item: it?.name ?? "", quantity: c.quantity, total: c.price * c.quantity, currency: c.currency, place: c.place }, choices: ch([{ label: "yes", picture: "yes" }, { label: "no", picture: "no" }]) };
  }
  /** One step of an order from a basic phone, known only by the vault's reference to its number. The price is fixed when the item is
   *  chosen, so the price read aloud is the price charged. A line that drops goes on where it stopped, by voice or by text; the same
   *  key press delivered twice counts once; a phone that comes back after the price has ended hears today's price again. */
  phone(phone: string, way: "text" | "voice", said: string, at: number, ref: string): ReSay & { order?: string } {
    let c = this.calls.get(phone);
    if (c && c.lastRef === ref) return c.lastOut;
    const out = (x: ReSay & { order?: string }): ReSay & { order?: string } => { c!.lastRef = ref; c!.lastOut = x; c!.at = at; c!.way = way; return x; };
    if (!c) { c = { phone, way, step: "item", item: null, quantity: 0, price: 0, currency: "", place: "", at, lastRef: "", lastOut: { say: "", vars: {}, choices: [] } }; this.calls.set(phone, c); return out(this.menu("item", c)); }
    if (c.item && at - c.at > RE.phone_quote_minutes) { const it = this.items().find((x) => x.id === c!.item); if (!it) { c.step = "item"; c.item = null; } else if (it.price !== c.price) { c.price = it.price; c.step = "quantity"; c.quantity = 0; } return out(this.menu(c.step, c)); }
    const v = said.normalize("NFKC").trim();
    if (!v) return out(this.menu(c.step, c));                                  // they rang again: the same step once more
    if (v === "0") { c.step = c.step === "confirm" ? "place" : c.step === "place" ? "quantity" : "item"; return out(this.menu(c.step, c)); }
    if (c.step === "item") {
      const it = this.items().slice(0, 9)[Number(v) - 1]; if (!it) return out(this.menu("item", c));
      c.item = it.id; c.price = it.price; c.currency = it.currency; c.step = "quantity"; return out(this.menu("quantity", c));
    }
    if (c.step === "quantity") { if (!/^[1-9]\d{0,3}$/.test(v)) return out(this.menu("quantity", c)); c.quantity = Number(v); c.step = "place"; return out(this.menu("place", c)); }
    if (c.step === "place") { c.place = v; c.step = "confirm"; return out(this.menu("confirm", c)); }
    if (v !== "1") { c.step = "item"; c.item = null; return out(this.menu("item", c)); }
    const id = this.id("po"); this.orders.push({ id, phone, item: c.item!, quantity: c.quantity, total: c.price * c.quantity, currency: c.currency, place: c.place, at });
    const conv = this.I.open(way === "voice" ? "phone" : "text", phone, this.handle, "en", id, at, { tags: ["order"] }).id!;
    this.I.fromCustomer(conv, `${id}: ${c.quantity} × ${this.items().find((x) => x.id === c!.item)?.name ?? c.item}`, at, undefined, id);
    const done: ReSay & { order?: string } = { say: "cw_ph_done", vars: { order: id, total: c.price * c.quantity, currency: c.currency }, choices: [], order: id };
    c.step = "item"; c.item = null; c.quantity = 0; c.place = ""; return out(done);
  }

  /** Cash handed over for an order: whole minor units; the change is worked out and an order is paid once. */
  cash(order: string, given: number): CwRes & { change?: number } { const o = this.orders.find((x) => x.id === order); if (!o) return { ok: false, why: "order" }; if (this.paid.has(order)) return { ok: false, why: "paid" }; if (!Number.isInteger(given) || given < o.total) return { ok: false, why: "not_enough" }; this.paid.set(order, o.total); return { ok: true, change: given - o.total }; }
  paid = new Map<string, number>();
  /** Something is wrong with an order: three pictures to choose from, no words needed. The order goes with it, straight to the group that puts it right. */
  problem(phone: string, order: string, picture: "wrong_item" | "broken" | "not_arrived", group: string, at: number, ref: string): CwRes & { conv?: string } {
    const o = this.orders.find((x) => x.id === order && x.phone === phone); if (!o) return { ok: false, why: "order" };
    const had = this.problems.get(`${order}|${picture}`); if (had) return { ok: true, conv: had };
    const conv = this.I.open("phone", phone, this.handle, "en", order, at, { group, priority: "high", tags: ["problem", picture] }).id!; this.problems.set(`${order}|${picture}`, conv); this.I.fromCustomer(conv, `${order}: ${picture}`, at, undefined, ref); return { ok: true, conv };
  }
  private problems = new Map<string, string>();

  // ---- which way an answer travels, and moving in ---------------------------------------------------------------------------------
  /** The way an answer reaches someone: LynkOmni's own chat first and free; a verified rich text, then a text, only through a partner, with its price shown before sending. */
  wayTo(p: { app: boolean; rich: boolean; phone: boolean }, partner: { rich: number | null; text: number | null }): { way: (typeof RE.ways)[number]; cents: number } | null {
    if (p.app) return { way: "app", cents: 0 };
    if (p.phone && p.rich && partner.rich !== null) return { way: "rich_text", cents: partner.rich };
    return p.phone && partner.text !== null ? { way: "text", cents: partner.text } : null;
  }
  /** A list brought from another tool: doubles are joined, and nobody on it has said yes to offers here, whatever the old tool says. */
  bring(rows: readonly { ref: string; name: string }[]): { kept: { ref: string; name: string; offers: false }[]; doubles: number; bad: number } {
    const seen = new Map<string, { ref: string; name: string; offers: false }>(); let doubles = 0, bad = 0;
    for (const r of rows) { if (!/^vault:/.test(r.ref) || !r.name.trim()) bad++; else if (seen.has(r.ref)) doubles++; else seen.set(r.ref, { ref: r.ref, name: r.name.trim(), offers: false }); }
    return { kept: [...seen.values()], doubles, bad };
  }
}

export interface ReBusiness { id: string; does: readonly string[]; metres: number; open: boolean; opensIn: number | null; replyMinutes: number | null; advert?: boolean }
/** A business found by need: open now first, then the nearest, then the quickest to answer. An advert never moves up: it stands apart, marked. */
export function findBusiness(need: string, list: readonly ReBusiness[], within: number = RE.find_radius_m): { found: ReBusiness[]; adverts: ReBusiness[] } {
  const w = need.trim().toLowerCase(), fit = list.filter((b) => b.metres <= within && b.does.some((d) => d.toLowerCase() === w || w.split(/\s+/).includes(d.toLowerCase())));
  const by = (a: ReBusiness, b: ReBusiness): number => Number(b.open) - Number(a.open) || (a.open ? 0 : (a.opensIn ?? 1e9) - (b.opensIn ?? 1e9)) || a.metres - b.metres || (a.replyMinutes ?? 1e9) - (b.replyMinutes ?? 1e9) || (a.id < b.id ? -1 : 1);
  return { found: [...fit].sort(by), adverts: fit.filter((b) => b.advert) };
}

/** Answers written while a shop has no internet. Each device keeps what it wrote, with what its writer had read; when the internet
 *  returns every answer goes in once, in the order it was written. If a colleague has answered meanwhile, the second answer is held
 *  for its writer and never sent by itself. */
export interface OfAnswer { ref: string; conv: string; person: string; text: string; at: number; /** The ref of the last customer message its writer had read. */ seen: string | undefined }
export interface OfHeard { ref: string; conv: string; text: string; at: number }
export class OfflineDesk {
  waiting: OfAnswer[] = []; heard: OfHeard[] = []; held: (OfAnswer & { why: string })[] = []; private sent = new Set<string>();
  write(a: OfAnswer): void { if (!this.sent.has(a.ref) && !this.waiting.some((x) => x.ref === a.ref)) this.waiting.push(a); }
  /** What this device keeps through a restart, one record for each answer (sealed by ts/src/storage.ts before it is written). */
  records(): { ref: string; text: string }[] { return [...this.waiting, ...this.held].map((a) => ({ ref: a.ref, text: JSON.stringify(a) })); }
  /** After a restart: each kept answer waits (or is held) again, as it was written. A record that is not whole is left out. */
  restore(records: readonly string[]): number {
    let n = 0; for (const r of records) {
      let a: Partial<OfAnswer & { why: string }> | null = null; try { a = JSON.parse(r) as Partial<OfAnswer & { why: string }>; } catch { continue; }
      if (!a || [a.ref, a.conv, a.person, a.text].some((x) => typeof x !== "string" || !x) || !Number.isInteger(a.at) || [...this.waiting, ...this.held].some((x) => x.ref === a.ref) || this.sent.has(a.ref!)) continue;
      const x: OfAnswer = { ref: a.ref!, conv: a.conv!, person: a.person!, text: a.text!, at: a.at!, seen: typeof a.seen === "string" ? a.seen : undefined };
      if (typeof a.why === "string") { this.held.push({ ...x, why: a.why }); this.sent.add(x.ref); } else this.waiting.push(x); n++;
    }
    this.waiting.sort((x, y) => x.at - y.at || (x.ref < y.ref ? -1 : 1)); return n;
  }
  /** The cloud's own word on an answer that travelled through nearby devices: it is in, or it is held for its writer. Never twice. */
  arrived(ref: string, ok: boolean): void { const a = this.waiting.find((x) => x.ref === ref); if (!a) return; this.waiting = this.waiting.filter((x) => x !== a); this.sent.add(ref); if (!ok) this.held.push({ ...a, why: "answered_meanwhile" }); }
  /** The writer read the colleague's answer and sends theirs anyway, or throws it away. */
  release(I: LiveInbox, ref: string, send: boolean, at: number): { ok: boolean; why?: string } {
    const a = this.held.find((x) => x.ref === ref); if (!a) return { ok: false, why: "missing" };
    const r = send ? I.write(a.conv, a.person, "public", a.text, at, true, undefined, a.ref) : { ok: true }; if (r.ok) this.held = this.held.filter((x) => x !== a); return r;
  }
  /** A customer's message that reached this device without internet; several devices may hear the same one. */
  hear(m: OfHeard): void { if (!this.heard.some((x) => x.ref === m.ref)) this.heard.push(m); }
  /** All the devices of a shop come back at once, or one after another, or twice: messages and answers go in once each, in the order they were written. */
  static settle(I: LiveInbox, desks: readonly OfflineDesk[], at: number): { messages: number; sent: number; held: number } {
    const all = [...desks.flatMap((d) => d.heard.map((m) => ({ d, m, a: null, at: m.at, ref: m.ref }))), ...desks.flatMap((d) => d.waiting.map((a) => ({ d, m: null, a, at: a.at, ref: a.ref })))].sort((x, y) => x.at - y.at || Number(!!x.a) - Number(!!y.a) || (x.ref < y.ref ? -1 : 1));
    let sent = 0, held = 0; const fresh = new Set<string>();
    for (const x of all) {
      if (x.m) { if (I.fromCustomer(x.m.conv, x.m.text, x.m.at, undefined, x.m.ref).ok) fresh.add(x.m.ref); continue; }
      const a = x.a, d = x.d; if (d.sent.has(a.ref)) continue; d.sent.add(a.ref);
      const list = I.of(a.conv), i = a.seen === undefined ? -1 : list.findIndex((m) => m.ref === a.seen || m.id === a.seen), read = list.filter((m, j) => m.fromCustomer && j <= i);
      const why = I.hasAnswer(a.ref) ? "" : !I.conv(a.conv) ? "conversation" : read.length > 0 && read.every((m) => m.answeredBy) ? "answered_meanwhile" : "", r = why ? { ok: false, why } : I.write(a.conv, a.person, "public", a.text, at, true, i < 0 ? undefined : list[i]!.id, a.ref);
      if (r.ok) sent += "again" in r && r.again ? 0 : 1; else { d.held.push({ ...a, why: r.why ?? "" }); held++; }
    }
    for (const d of desks) { d.waiting = []; d.heard = []; } return { messages: fresh.size, sent, held };
  }
}
