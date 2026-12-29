/** Made-up mail, kept in the page: every person, company and address is invented. It answers like the engine does, so the screens can be tried. */
import { clean, EVERY, snippet } from "./door.js";
export { snippet };
import type { Act, Answer, Box, Conv, Door, Draft, FileChip, Msg, News, Trip, Who } from "./door.js";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, KB = 1024, MB = 1024 * KB;
const who = (name: string, email: string): Who => ({ name, email });
const P = { ama: who("Ama Mensah", "ama@group.example"), kofi: who("Kofi Boateng", "kofi@group.example"), lena: who("Lena Hoffmann", "lena@group.example"), tunde: who("Tunde Adeyemi", "tunde@group.example"), team: who("Sales", "sales@group.example"), info: who("Info", "info@group.example"),
  nadia: who("Nadia Rahman", "nadia@harbourfoods.example"), carlos: who("Carlos Vega", "carlos@vegaprint.example"), mei: who("Mei Tanaka", "mei@northbay.example"), press: who("Eastline Weekly", "editor@eastline.example"), air: who("Bluewing Air", "trips@bluewing.example"), bank: who("Marlow Bank", "statements@marlowbank.example"), fake: who("Marlow Bank", "secure@marlow-bank-login.example"), build: who("Site checks", "checks@builds.example"), ivo: who("Ivo Petrov", "ivo@lakeside.example"), zoe: who("Zoe Martin", "zoe@studiomartin.example"), sara: who("Sara Lindqvist", "sara@nordfrakt.example"), post: who("Parcel Post", "track@parcelpost.example"), hall: who("Riverside Hall", "events@riversidehall.example"), greta: who("Greta Olsen", "greta@olsenlaw.example") };
const ways = (...x: string[]): string => x.map((l) => `<p>${l}</p>`).join("");
const file = (name: string, size: number, kind: FileChip["kind"], link?: string): FileChip => ({ name, size, kind, ...(link ? { link } : {}) });
/** A designed email the way the engine hands it over: cleaned, on its own light paper, with its pictures waiting. */
const paper = (color: string, ink: string, head: string, sub: string, body: string, button: string): string => `<div style="font-family:Arial,sans-serif;color:#1b1b1f;background:#fff;max-width:600px;margin:0 auto"><div style="background:${color};color:${ink};padding:28px 24px"><div style="font-size:26px;font-weight:700;line-height:1.2">${head}</div><div style="font-size:15px;margin-top:6px">${sub}</div></div><div data-picture style="height:150px"></div><div style="padding:20px 24px;font-size:15px;line-height:1.6">${body}<p style="margin:20px 0 4px"><span style="display:inline-block;background:${color};color:${ink};padding:12px 20px;border-radius:8px;font-weight:700">${button}</span></p></div></div>`;
let n = 0;
interface Bit { f: Who; ago: number; html: string; to?: Who[]; cc?: Who[]; files?: FileChip[]; more?: Partial<Msg> }
const conv = (now: number, subject: string, bits: Bit[], x: Partial<Conv> = {}): Conv => ({ id: `c${++n}`, box: "me", subject, place: "inbox", labels: [], star: false, unread: false, muted: false, until: 0, way: [], holder: "", answered: "", draft: "", msgs: bits.map((b, i) => ({ id: `m${n}-${i}`, from: b.f, to: b.to ?? [P.ama], cc: b.cc ?? [], at: now - b.ago, html: b.html, designed: false, pictures: 0, files: b.files ?? [], proven: b.f.email.endsWith("group.example") ? "own" : "yes", warn: "", auto: false, ...b.more })), ...x });

export function sampleMail(now: number): Conv[] {
  n = 0; return [
    conv(now, "Shelf labels for the new shops", [
      { f: P.nadia, ago: 26 * HOUR, html: ways("Hello Ama,", "We open three shops in March and need about 4,000 shelf labels in two sizes. Could you send me a price and tell me how long it takes?", "The floor plans are attached so you can see the shelves.", "Kind regards,<br>Nadia"), files: [file("Floor plans.pdf", 2.4 * MB, "doc")] },
      { f: P.ama, ago: 22 * HOUR, to: [P.nadia], html: ways("Hello Nadia,", "Thank you, the plans help a lot. For 4,000 labels in two sizes we need eight working days. I will send the price tomorrow morning.", "Best,<br>Ama") },
      { f: P.nadia, ago: 18 * MIN, cc: [P.kofi], html: ways("Hello Ama,", "Eight days is fine. One change: can the small ones be <b>38 mm</b> wide instead of 40? Then they fit the old rails too.", "I have put the sizes in the sheet. If you can confirm by <b>Thursday</b>, we order the same day.", "Nadia"), files: [file("Label sizes.xlsx", 48 * KB, "sheet"), file("Old rail.jpg", 1.1 * MB, "picture")] }], { unread: true, star: true, labels: ["Customers"] }),
    conv(now, "Your trip on Friday: check in is open", [{ f: P.air, ago: 52 * MIN, html: paper("#0b3a53", "#ffffff", "You can check in now", "Friday, 9:40, window seat 14A", "<p>Hello Ama, your flight leaves in two days. Check in now and keep your boarding pass on your phone.</p><p>One bag of 23 kg is included.</p>", "Check in"), more: { designed: true, pictures: 2, cards: [{ kind: "trip", title: "BW 110", who: "Bluewing Air", number: "RX4B2K", state: "confirmed", total: null, from: `${new Date(now + 2 * 24 * HOUR).toISOString().slice(0, 10)}T09:40`, to: `${new Date(now + 2 * 24 * HOUR).toISOString().slice(0, 10)}T12:05`, place: "ACC Accra", goal: "NBO Nairobi", lines: [], more: 0 }] } }], { unread: true, labels: ["Travel"] }),
    conv(now, "Friday's plan", [
      { f: P.kofi, ago: 5 * HOUR, to: [P.ama, P.lena, P.tunde], html: ways("Morning all,", "Before Friday I still need: the final prices from Ama, the pictures from Lena, and the room from Tunde.") },
      { f: P.lena, ago: 4 * HOUR, to: [P.kofi, P.ama, P.tunde], html: ways("Pictures are in the shared folder now, 24 of them. I like number 7 best for the cover."), files: [file("Cover, number 7.png", 3.8 * MB, "picture")] },
      { f: P.tunde, ago: 75 * MIN, to: [P.kofi, P.ama, P.lena], html: ways("The room is booked from 9 to 12. There is a screen, but please bring your own adapter.") }], { unread: true, labels: ["Team"] }),
    conv(now, "Please confirm your account today", [{ f: P.fake, ago: 2 * HOUR, html: ways("Dear customer,", "We could not confirm your details. Open <a data-says=\"www.marlowbank.example\" data-goes=\"marlow-bank-login.example\">www.marlowbank.example</a> before midnight or your account will be closed."), more: { proven: "no", warn: "false_link" } }], { unread: true }),
    conv(now, "Interview questions for the May issue", [{ f: P.press, ago: 3 * HOUR, html: ways("Dear Ama,", "Thank you for agreeing to talk to us. Here are the five questions. Short answers are perfect, two or three sentences each.", "Could we have them by the 12th?", "The editors") }], { labels: ["Press"] }),
    conv(now, "Your January statement is ready", [{ f: P.bank, ago: 8 * HOUR, html: ways("Your statement for January is ready. Sign in on our own website to read it. We never ask for your password by email.") }], { labels: ["Money"] }),
    conv(now, "Film for the opening, 3.2 GB", [{ f: P.zoe, ago: 21 * HOUR, html: ways("Hi Ama,", "The film is finished! It is too big for an email, so here is the link. It works until the end of the month.", "Zoe"), files: [file("Opening film.mp4", 3.2 * 1024 * MB, "film", "30")] }], { star: true, labels: ["Team"] }),
    conv(now, "Lease for the second floor", [
      { f: P.greta, ago: 3 * DAY, html: ways("Dear Ama,", "I have read the lease. Two points need changing before anyone signs: the notice period (clause 9) and who pays for the lift (clause 14)."), files: [file("Lease, my notes.docx", 212 * KB, "doc")] },
      { f: P.ama, ago: 2 * DAY + 4 * HOUR, to: [P.greta], html: ways("Dear Greta,", "Agreed on both. Please send them our wording.") },
      { f: P.greta, ago: 26 * HOUR, html: ways("Done this afternoon. They promised an answer by Monday.") }], { labels: ["Contracts"] }),
    conv(now, "All checks passed", [{ f: P.build, ago: 28 * HOUR, html: ways("Every check passed. Nothing for you to do."), more: { auto: true } }]),
    conv(now, "Your parcel arrives tomorrow", [{ f: P.post, ago: 30 * HOUR, html: paper("#ffd447", "#1b1b1f", "Arriving tomorrow", "Between 10:00 and 12:00", "<p>Two parcels from Vega Print are on their way to the front desk.</p>", "Change the time").replace("max-width:600px", "width:640px"), more: { designed: true, pictures: 1, cards: [{ kind: "parcel", title: "City Post", who: "City Post", number: "CP 4471 0092 18", state: "sent", total: null, from: `${new Date(now + 24 * HOUR).toISOString().slice(0, 10)}T10:00`, to: `${new Date(now + 24 * HOUR).toISOString().slice(0, 10)}T12:00`, place: "Front desk, 14 Harbour Street", goal: "", lines: [{ name: "Shelf labels, 40 x 20 mm", n: "2,500", amount: "$300.00" }, { name: "Shelf labels, 80 x 40 mm", n: "1,500", amount: "$315.00" }], more: 0 }] } }], { labels: ["Orders"] }),
    conv(now, "Business cards: last check before printing", [{ f: P.carlos, ago: 2 * DAY, html: ways("Hola Ama,", "Please check the names one last time. When you say yes, we print in the evening.", "Carlos"), files: [file("Cards, both sides.pdf", 5.6 * MB, "doc"), file("Names.xlsx", 21 * KB, "sheet")] }], { labels: ["Orders"] }),
    conv(now, "Visit in April", [{ f: P.mei, ago: 3 * DAY, html: ways("Dear Ama,", "Two of us would like to visit your office in the second week of April. Which day suits you best?", "Mei") }], { labels: ["Customers"] }),
    conv(now, "Hall for 120 people", [{ f: P.hall, ago: 5 * DAY, html: ways("We are holding the large hall for you until the 20th. Please tell us if you still want it.") }], { labels: ["Orders"] }),
    conv(now, "Your sign-in code", [{ f: who("Paper House", "no-reply@paperhouse.example"), ago: 35 * MIN, html: ways("Hello,", "Your sign-in code is 482 913. It works for 10 minutes.", "Paper House"), more: { auto: true, code: "482 913" } }], { unread: true }),
    conv(now, "Invoice 2041", [{ f: P.sara, ago: 40 * MIN, to: [P.team], html: ways("Hello,", "Invoice 2041 shows two deliveries, but we only had one in December. Can you check?", "Sara Lindqvist"), files: [file("Invoice 2041.pdf", 96 * KB, "doc")] }], { box: "sales", unread: true, way: ["sales@group.example", "Kofi, Ama"], holder: "" }),
    conv(now, "Do you deliver on Saturdays?", [{ f: P.ivo, ago: 3 * HOUR, to: [P.team], html: ways("Good morning, do you also deliver on Saturdays? We are closed on Mondays.") }], { ticket: "LOCASE-9000-0004-1278", box: "sales", unread: true, way: ["info@group.example", "sales@group.example", "Kofi, Ama"], holder: "Kofi Boateng" }),
    conv(now, "Price list for 2027", [{ f: P.mei, ago: 26 * HOUR, to: [P.team], html: ways("Could you send us the new price list, please?") }, { f: P.kofi, ago: 25 * HOUR, to: [P.mei], html: ways("Dear Mei, here it is. The new prices start in February."), files: [file("Prices 2027.pdf", 340 * KB, "doc")] }], { box: "sales", way: ["sales@group.example", "Kofi, Ama"], holder: "Kofi Boateng", answered: "Kofi Boateng" }),
    conv(now, "Question about parking", [{ f: P.hall, ago: 6 * HOUR, to: [P.info], html: ways("Is there parking for a van in front of your office?") }], { box: "info", unread: true, way: ["info@group.example", "Lena, Ama"] }),
    conv(now, "Price for the labels", [{ f: P.ama, ago: 21 * HOUR, to: [P.nadia], html: ways("Hello Nadia,", "Here is the price as promised. It is good for 30 days.", "Ama"), files: [file("Price.pdf", 88 * KB, "doc")] }], { place: "sent" }),
    conv(now, "Thank you for yesterday", [{ f: P.ama, ago: 4 * DAY, to: [P.mei], html: ways("Dear Mei,", "Thank you for your time yesterday. I will come back to you with dates.") }], { place: "sent" }),
    conv(now, "Renew the insurance", [{ f: P.greta, ago: 6 * DAY, html: ways("The insurance ends on the 28th. Shall I ask for two offers?") }], { place: "snoozed", until: now + 2 * DAY, labels: ["Contracts"] }),
    conv(now, "Your hall on the 14th", [{ f: who("Ines Duarte", "ines@duarteevents.example"), ago: 3 * HOUR, html: "<p>Hello,</p><p>A friend gave me your address. Is the large hall free on the 14th, for about 80 people?</p><p>Best,<br>Ines</p>" }], { place: "door", unread: true }),
    conv(now, "You have won a phone!!!", [{ f: who("Lucky Prize", "win@prize-now.example"), ago: 9 * HOUR, html: ways("Open the file to get your prize."), files: [file("prize.pdf.exe", 900 * KB, "program")], more: { proven: "no", signs: ["shouting", "no_proof", "words"], warn: "not_who" } }], { place: "spam", unread: true }),
    conv(now, "Old newsletter", [{ f: P.press, ago: 12 * DAY, html: ways("Stories from last month.") }], { place: "trash" }),
    conv(now, "Minutes of the December meeting", [{ f: P.lena, ago: 16 * DAY, html: ways("The minutes are attached. Next meeting on the 14th."), files: [file("Minutes.docx", 64 * KB, "doc")] }], { place: "archive", labels: ["Team"] }),
  ];
}
const last = (c: Conv): number => c.msgs.at(-1)?.at ?? 0;

export class SampleDoor implements Door {
  me = P.ama; all: Conv[]; private drafts = new Map<string, Draft>(); private made = 0;
  constructor(now: number, private changed: () => void = () => {}) { this.all = sampleMail(now); this.save({ id: "d-first", box: "me", to: ["mei@northbay.example"], cc: [], bcc: [], subject: "Re: Visit in April", html: "<p>Dear Mei,</p><p>The Wednesday would be best. We could start at</p>", files: [], reply: "", at: now - 5 * HOUR }); }
  boxes(): Box[] { return [{ id: "me", name: P.ama.name, email: P.ama.email, shared: false }, { id: "info", name: "Info", email: P.info.email, shared: true }, { id: "sales", name: "Sales", email: P.team.email, shared: true }]; }
  names = ["Contracts", "Customers", "Money", "Orders", "Press", "Team", "Travel"];
  labels(): string[] { return [...new Set(this.all.flatMap((c) => c.labels).concat(this.names))].sort((a, b) => a.localeCompare(b)); }
  /** A label with a new name, a new label ("" before) or one that is gone ("" after). */
  renamed(old: string, now: string): void { const to = (l: string[]): string[] => [...new Set(l.map((x) => x === old ? now : x).filter(Boolean))]; this.names = old ? to(this.names) : [...this.names, now]; if (old) for (const c of this.all) c.labels = to(c.labels); }
  people(): Who[] { const m = new Map<string, Who>(); for (const c of this.all) if (c.place !== "spam" && c.msgs.every((x) => x.proven !== "no")) for (const x of c.msgs) for (const w of [x.from, ...x.to, ...x.cc]) m.set(w.email, w); m.delete(this.me.email); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name)); }
  space(): { used: number; all: number } { return { used: 2.1 * 1024 * MB, all: 50 * 1024 * MB }; }
  async way(id: string): Promise<Trip[]> { const m = this.all.flatMap((c) => c.msgs).find((x) => x.id === id); return (m ? [...m.to, ...m.cc] : []).map((w, k) => k ? { address: w.email, state: "refused", why: "full", at: m!.at } : { address: w.email, state: "there", why: "", at: m!.at }); }
  async peek(f: FileChip): Promise<Answer> {
    const none = { cut: false, pages: 0 }; if (f.kind === "sheet") return { v: { ...none, kind: "table", blocks: [{ t: "table", name: "Labels", rows: [["Size", "Pieces", "Price each", "Total"], ["40 x 20 mm", "2,500", "$0.12", "$300.00"], ["80 x 40 mm", "1,500", "$0.21", "$315.00"], ["", "4,000", "", "$615.00"]] }, { t: "table", name: "Shops", rows: [["Shop", "Opens"], ["Riverside", "2 March"], ["Market Hall", "9 March"], ["Old Town", "16 March"]] }] } };
    if (f.kind === "film" || f.kind === "picture") return { v: { ...none, kind: "none", blocks: [] } }; return { v: { ...none, kind: "pages", pages: 2, blocks: [{ t: "h", s: "1" }, { t: "p", s: f.name.replace(/\.\w+$/, "") }, { t: "p", s: "This is a made-up file, so you can see how a letter opens here." }, { t: "li", s: "The words come first" }, { t: "li", s: "Nothing in a file can run" }, { t: "h", s: "2" }, { t: "p", s: "Second page." }] } };
  }
  async weigh(id: string): Promise<void> { for (const c of this.all) for (const m of c.msgs) if (m.id === id) m.weight = { n: Math.max(1, m.pictures), bytes: 1.4 * MB, more: false }; }
  one(id: string): Conv | null { return this.all.find((c) => c.id === id) ?? null; }
  unread(box: string, place: string): number { return place === "drafts" ? [...this.drafts.values()].filter((d) => d.box === box).length : this.list(box, place, "").filter((c) => c.unread).length; }
  list(box: string, place: string, query: string): Conv[] {
    const q = query.trim(); let l = this.all.filter((c) => box === EVERY || c.box === box);
    if (q) { const words = [...q.matchAll(/(-?)(?:(\w+):)?(?:"([^"]*)"|(\S+))/g)].map((m) => ({ no: m[1] === "-", key: (m[2] ?? "").toLowerCase(), v: (m[3] ?? m[4] ?? "").toLowerCase() })), wide = words.some((w) => w.key === "in"); l = l.filter((c) => (wide || !["spam", "trash"].includes(c.place)) && words.every((w) => this.fits(c, w.key, w.v) !== w.no)); }
    else if (place === "starred") l = l.filter((c) => c.star && !["spam", "trash"].includes(c.place)); else if (place === "all") l = l.filter((c) => !["spam", "trash", "drafts", "scheduled"].includes(c.place)); else if (place.startsWith("label:")) l = l.filter((c) => c.labels.includes(place.slice(6)) && !["spam", "trash"].includes(c.place));
    else if (place === "sent") l = l.filter((c) => c.place === "sent" || (c.place !== "trash" && c.msgs.some((m) => m.from.email === this.me.email))); else l = l.filter((c) => c.place === place);
    if (place === "drafts" && !q) return [...this.drafts.values()].filter((d) => d.box === box).sort((a, b) => b.at - a.at).map((d) => ({ id: d.id, box, subject: d.subject, place: "drafts" as const, labels: [], star: false, unread: false, muted: false, until: 0, way: [], holder: "", answered: "", draft: d.id, msgs: [{ id: d.id, from: this.me, to: d.to.map((e) => who(e, e)), cc: [], at: d.at, html: d.html, designed: false, pictures: 0, files: d.files, proven: "own" as const, warn: "" as const, auto: false }] }));
    return l.sort((a, b) => last(b) - last(a));
  }
  private fits(c: Conv, key: string, v: string): boolean {
    const people = (w: Who[]): boolean => w.some((x) => `${x.name} ${x.email}`.toLowerCase().includes(v)), text = `${c.subject} ${c.msgs.map((m) => `${clean(m.html)} ${m.from.name} ${m.from.email} ${m.files.map((f) => f.name).join(" ")}`).join(" ")}`.toLowerCase();
    switch (key) { case "from": return c.msgs.some((m) => people([m.from])); case "to": return c.msgs.some((m) => people([...m.to, ...m.cc])); case "subject": return c.subject.toLowerCase().includes(v); case "label": return c.labels.some((l) => l.toLowerCase() === v); case "in": return v === "anywhere" || c.place === v; case "has": return v === "attachment" ? c.msgs.some((m) => m.files.length) : false; case "is": return v === "unread" ? c.unread : v === "starred" ? c.star : v === "read" ? !c.unread : false; case "newer": return last(c) > Date.now() - Number(v) * DAY; case "": return text.includes(v); default: return text.includes(`${key}:${v}`); }
  }
  act(ids: string[], a: Act): () => void {
    const was = this.all.filter((c) => ids.includes(c.id)).map((c) => ({ c, old: { ...c, labels: [...c.labels] } }));
    for (const { c } of was) {
      if (typeof a === "object") { if ("snooze" in a) { c.place = "snoozed"; c.until = a.snooze; } else c.labels = a.on ? [...new Set([...c.labels, a.label])] : c.labels.filter((l) => l !== a.label); continue; }
      switch (a) { case "archive": case "trash": case "spam": case "inbox": c.place = a; c.until = 0; break; case "read": c.unread = false; break; case "unread": c.unread = true; break; case "star": c.star = true; break; case "unstar": c.star = false; break; case "mute": c.muted = true; c.place = "archive"; break; case "unmute": c.muted = false; break; case "take": c.holder = this.me.name; break; case "leave": c.holder = ""; break; }
    }
    this.changed(); return () => { for (const { c, old } of was) Object.assign(c, old); this.changed(); };
  }
  save(d: Draft): void { this.drafts.set(d.id, { ...d }); this.changed(); }
  draft(id: string): Draft | null { return this.drafts.get(id) ?? null; }
  drop(id: string): void { this.drafts.delete(id); this.changed(); }
  send(d: Draft, at: number, wait: number): () => Draft {
    const old = d.reply ? this.one(d.reply) : null, from = this.boxes().find((b) => b.id === d.box) ?? this.boxes()[0]!, people = this.people(), full = (e: string): Who => people.find((p) => p.email === e) ?? who(e, e);
    const msg: Msg = { id: `s${++this.made}`, from: d.box === "me" ? this.me : who(from.name, from.email), to: d.to.map(full), cc: d.cc.map(full), at: at || Date.now(), html: d.html, designed: false, pictures: 0, files: d.files, proven: "own", warn: "", auto: false }; void wait; this.drafts.delete(d.id);
    const c = old && !at ? old : { ...sampleOne(d.subject), id: `n${this.made}`, box: d.box, place: (at ? "scheduled" : "sent") as Conv["place"], until: at, msgs: [] as Msg[] }; const was = old?.answered ?? ""; c.msgs.push(msg); if (old && !at && old.box !== "me") old.answered = this.me.name; if (c !== old) this.all.push(c); this.changed();
    return () => { c.msgs = c.msgs.filter((m) => m !== msg); if (c !== old) this.all = this.all.filter((x) => x !== c); else if (old) old.answered = was; this.save(d); return d; };
  }
  private vips = new Set(["greta@olsenlaw.example"]); private tell: (n: News) => void = () => {};
  vip(email: string): boolean { return this.vips.has(email); }
  blocked = new Set<string>(); block(_box: string, email: string, on: boolean): void { if (on) this.blocked.add(email); else this.blocked.delete(email); }
  setVip(email: string, on: boolean): void { if (on) this.vips.add(email); else this.vips.delete(email); this.changed(); }
  news(tell: (n: News) => void): void { this.tell = tell; }
  /** Made-up things that happen while the page is open, so the alerts can be seen: an ordinary email, one from an important person, and one that could not be delivered. */
  happens(step: number, now = Date.now()): boolean {
    const one = [(): Conv => conv(now, "A question about lunch on Friday", [{ f: P.lena, ago: 0, html: ways("Hi Ama, shall we order lunch for twelve or for fifteen?") }], { unread: true, labels: ["Team"] }), (): Conv => conv(now, "The landlord has answered", [{ f: P.greta, ago: 0, html: ways("Dear Ama,", "They accept both changes. If you agree, I send you the final lease to sign today.") }], { unread: true, labels: ["Contracts"] })][step];
    if (one) { const c = one(); c.id = `live${step}-${now}`; this.all.push(c); this.changed(); this.tell({ kind: "mail", conv: c.id, who: c.msgs[0]!.from, title: c.subject, at: now }); return true; }
    if (step === 2) { this.tell({ kind: "failed", conv: "", who: who("", "old@northbay.example"), title: "Thank you for yesterday", at: now }); return true; } return false;
  }
  dump(): string { return JSON.stringify({ all: this.all, drafts: [...this.drafts.values()], made: this.made }); }
  load(x: string): void { const d = JSON.parse(x) as { all: Conv[]; drafts: Draft[]; made: number }; this.all = d.all; this.drafts = new Map(d.drafts.map((y) => [y.id, y])); this.made = d.made; }
}
const sampleOne = (subject: string): Conv => ({ id: "", box: "me", subject, place: "sent", labels: [], star: false, unread: false, muted: false, until: 0, msgs: [], way: [], holder: "", answered: "", draft: "" });
