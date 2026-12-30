/** The address book of one mailbox: people, groups, joining doubles, and moving a whole book in or out. Every change can be taken back.
 * It lives in the mailbox's own database, so nobody else's book is ever beside it. */
import { ordered, one, pieces, marks, shape, type Row, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { isAddress, plain, type Person } from "./address.js";
import { empty, flat, joined, line, MOST, phoneKey, tidy, writeBook, type Card, type Contact, type Group, type Loose } from "./book.js";
import { randomName } from "./bytes.js";

/** Someone to send to while a name is typed: a person, or a group with everybody in it. */
export interface Hint { name: string; address: string; all?: string[]; /** Somebody another service of the business knows. */ there?: boolean }
export const UNDO_DAYS = 30 * 86_400_000;
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
const SHAPE = [[
  "CREATE TABLE contacts (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort TEXT NOT NULL, words TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE INDEX contacts_sort ON contacts (sort, id)",
  "CREATE TABLE contact_mail (address TEXT NOT NULL, contact TEXT NOT NULL, PRIMARY KEY (address, contact)) WITHOUT ROWID", "CREATE INDEX contact_mail_of ON contact_mail (contact)",
  "CREATE TABLE contact_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL)", "CREATE TABLE contact_in (grp TEXT NOT NULL, contact TEXT NOT NULL, PRIMARY KEY (grp, contact)) WITHOUT ROWID", "CREATE INDEX contact_in_of ON contact_in (contact)",
  "CREATE TABLE contact_apart (a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID",
  "CREATE TABLE contact_undo (token TEXT NOT NULL, part INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (token, part)) WITHOUT ROWID",
]];

export class Contacts {
  constructor(private s: Sql) { shape(s, "contacts", SHAPE); }
  private row = (r: Row): Contact => ({ id: r["id"] as string, ...JSON.parse(r["data"] as string) as Card });
  count(): number { return one<{ n: number }>(this.s, "SELECT count(*) n FROM contacts")!.n; }
  get(id: string): Contact | null { const r = one(this.s, "SELECT * FROM contacts WHERE id = ?", id); return r ? this.row(r) : null; }
  at(address: string): Contact | null { const r = one<{ contact: string }>(this.s, "SELECT contact FROM contact_mail WHERE address = ? ORDER BY contact LIMIT 1", plain(address)); return r ? this.get(r.contact) : null; }
  has(address: string): boolean { return !!one(this.s, "SELECT 1 FROM contact_mail WHERE address = ? LIMIT 1", plain(address)); }
  /** Under lock the database can neither look into a card nor put cards in order, so what the list needs is held here, opened once. */
  private near: { id: string; sort: string; words: string }[] | null = null;
  private book(): { id: string; sort: string; words: string }[] { return this.near ??= this.s.all<{ id: string; sort: string; words: string }>("SELECT id, sort, words FROM contacts ORDER BY id").sort(ordered("sort")); }
  private cards(ids: string[]): Row[] { const m = new Map<string, Row>(); for (const p of pieces(ids)) for (const r of this.s.all(`SELECT * FROM contacts WHERE id IN (${marks(p.length)})`, ...p)) m.set(r["id"] as string, r); return ids.map((x) => m.get(x)).filter((r) => r !== undefined); }
  /** A part of the list by name, or of a group, or of what matches every typed word. */
  list(o: { q?: string; group?: string; next?: string; limit?: number } = {}): { rows: Contact[]; next: string; count: number } {
    const words = flat(o.q ?? "").split(" ").filter(Boolean).slice(0, 8), n = Math.min(o.limit ?? 100, 500); if (this.s.hushed) { const mine = o.group ? new Set(this.s.all<{ contact: string }>("SELECT contact FROM contact_in WHERE grp = ?", o.group).map((r) => r.contact)) : null, all = this.book().filter((c) => (!mine || mine.has(c.id)) && words.every((x) => c.words.includes(x))), at = (o.next ?? "").lastIndexOf("|"), sort = (o.next ?? "").slice(0, Math.max(0, at)), id = (o.next ?? "").slice(at + 1), from = at < 0 ? 0 : all.findIndex((c) => c.sort > sort || c.sort === sort && c.id > id), l = from < 0 ? [] : all.slice(from, from + n), last = l.at(-1); return { rows: this.cards(l.map((c) => c.id)).map(this.row), next: last && from + n < all.length ? `${last.sort}|${last.id}` : "", count: all.length }; }
    const w = [...words.map(() => "instr(words, ?) > 0"), ...(o.group ? ["id IN (SELECT contact FROM contact_in WHERE grp = ?)"] : [])], v = [...words, ...(o.group ? [o.group] : [])], count = one<{ n: number }>(this.s, `SELECT count(*) n FROM contacts ${w.length ? `WHERE ${w.join(" AND ")}` : ""}`, ...v)!.n;
    const cut = (o.next ?? "").lastIndexOf("|"), sort = (o.next ?? "").slice(0, Math.max(0, cut)), id = (o.next ?? "").slice(cut + 1), l = this.s.all(`SELECT * FROM contacts WHERE ${[...w, "(sort > ? OR (sort = ? AND id > ?))"].join(" AND ")} ORDER BY sort, id LIMIT ?`, ...v, cut < 0 ? "" : sort, cut < 0 ? "" : sort, cut < 0 ? "" : id, n + 1), rows = l.slice(0, n), last = rows.at(-1);
    return { rows: rows.map(this.row), next: l.length > n && last ? `${last["sort"] as string}|${last["id"] as string}` : "", count };
  }
  private put(c: Contact, now: number): void {
    this.near = null; const name = c.name || c.company || c.emails[0]?.v || c.phones[0]?.v || "", { id, ...card } = c; this.s.run("INSERT INTO contacts (id, name, sort, words, data, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, sort = excluded.sort, words = excluded.words, data = excluded.data, at = excluded.at", id, name, flat(name), flat([c.name, c.company, c.role, ...c.emails.map((x) => x.v), ...c.phones.flatMap((x) => [x.v, x.v.replace(/\D+/g, "")])].join(" ")), JSON.stringify(card), now);
    this.s.run("DELETE FROM contact_mail WHERE contact = ?", id); for (const e of c.emails) this.s.run("INSERT OR IGNORE INTO contact_mail (address, contact) VALUES (?, ?)", e.v, id);
  }
  private off(id: string): void { this.near = null; for (const q of ["DELETE FROM contact_mail WHERE contact = ?", "DELETE FROM contact_in WHERE contact = ?", "DELETE FROM contacts WHERE id = ?"]) this.s.run(q, id); }
  private inGroups(id: string): string[] { return this.s.all<{ grp: string }>("SELECT grp FROM contact_in WHERE contact = ? ORDER BY grp", id).map((r) => r.grp); }
  private groupId(name: string): string { const f = flat(name), old = this.s.all<{ id: string; name: string }>("SELECT id, name FROM contact_groups").find((g) => flat(g.name) === f); if (old) return old.id; need(one<{ n: number }>(this.s, "SELECT count(*) n FROM contact_groups")!.n < 500, "groups_full"); const id = randomName(); this.s.run("INSERT INTO contact_groups (id, name) VALUES (?, ?)", id, name); return id; }
  /** Remembers how the cards were, so the whole step can be taken back. */
  private keep(token: string, part: { n: number }, id: string, now: number): void { const c = this.get(id); this.s.run("INSERT OR IGNORE INTO contact_undo (token, part, at, data) VALUES (?, ?, ?, ?)", token, part.n++, now, JSON.stringify({ id, card: c, groups: c ? this.inGroups(id) : [] })); }
  private step<T>(now: number, f: (keep: (id: string) => void) => T, more = ""): { undo: string; v: T } { const undo = more || randomName(), part = { n: one<{ n: number }>(this.s, "SELECT count(*) n FROM contact_undo WHERE token = ?", undo)!.n }; return this.s.tx(() => { this.s.run("DELETE FROM contact_undo WHERE at < ?", now - UNDO_DAYS); return { undo, v: f((id) => this.keep(undo, part, id, now)) }; }); }
  undo(token: string, now: number): number {
    return this.s.tx(() => { const l = this.s.all<{ data: string }>("SELECT data FROM contact_undo WHERE token = ? ORDER BY part DESC", token).map((r) => JSON.parse(r.data) as { id: string; card: Contact | null; groups: string[] }); need(l.length, "undo_over"); for (const x of l) { if (!x.card) this.off(x.id); else { this.put(x.card, now); this.s.run("DELETE FROM contact_in WHERE contact = ?", x.id); for (const g of x.groups) this.s.run("INSERT OR IGNORE INTO contact_in (grp, contact) SELECT id, ? FROM contact_groups WHERE id = ?", x.id, g); } } this.s.run("DELETE FROM contact_undo WHERE token = ?", token); return l.length; });
  }
  save(card: Partial<Card>, now: number, id = "", groups: string[] | null = null): { undo: string; v: string } {
    const c = tidy(card); need(!empty(c), "contact_empty"); for (const e of card.emails ?? []) need(!line(e.v, 320) || isAddress(line(e.v, 320)), "address_wrong", line(e.v, 320)); need(!id || this.get(id), "contact_unknown", id); need(id || this.count() < MOST, "contacts_full", String(MOST));
    return this.step(now, (keep) => { const at = id || randomName(); keep(at); this.put({ id: at, ...c }, now); if (groups) { this.s.run("DELETE FROM contact_in WHERE contact = ?", at); for (const g of groups.slice(0, 500)) this.s.run("INSERT OR IGNORE INTO contact_in (grp, contact) SELECT id, ? FROM contact_groups WHERE id = ?", at, g); } return at; });
  }
  drop(ids: string[], now: number): { undo: string; v: number } { return this.step(now, (keep) => { let n = 0; for (const id of new Set(ids)) if (this.get(id)) { keep(id); this.off(id); n++; } return n; }); }

  groups(): Group[] { const m = new Map<string, string[]>(); for (const r of this.s.all<{ grp: string; contact: string }>("SELECT grp, contact FROM contact_in ORDER BY contact")) (m.get(r.grp) ?? m.set(r.grp, []).get(r.grp)!).push(r.contact); return this.s.all<{ id: string; name: string }>("SELECT id, name FROM contact_groups").sort(ordered("name")).map((g) => ({ ...g, members: m.get(g.id) ?? [] })); }
  saveGroup(name: string, id = ""): string { const n = line(name, 100); need(n, "name_missing"); const same = this.s.all<{ id: string; name: string }>("SELECT id, name FROM contact_groups").find((g) => flat(g.name) === flat(n) && g.id !== id); need(!same, "group_exists", n); if (!id) return this.groupId(n); need(this.s.run("UPDATE contact_groups SET name = ? WHERE id = ?", n, id), "group_unknown", id); return id; }
  dropGroup(id: string): void { this.s.tx(() => { this.s.run("DELETE FROM contact_in WHERE grp = ?", id); this.s.run("DELETE FROM contact_groups WHERE id = ?", id); }); }
  inGroup(group: string, ids: string[], on: boolean): void { need(one(this.s, "SELECT 1 FROM contact_groups WHERE id = ?", group), "group_unknown", group); this.s.tx(() => { for (const id of ids) if (on) this.s.run("INSERT OR IGNORE INTO contact_in (grp, contact) SELECT ?, id FROM contacts WHERE id = ?", group, id); else this.s.run("DELETE FROM contact_in WHERE grp = ? AND contact = ?", group, id); }); }

  /** Cards that look like one person: the same address, the same phone with a matching name (a family may share a phone), or the same full name where nothing speaks against it. */
  doubles(): Contact[][] {
    const all = this.s.all<Row & { sort: string }>("SELECT * FROM contacts ORDER BY id").sort(ordered("sort")).map(this.row), by = new Map(all.map((c) => [c.id, c])), up = new Map<string, string>(), top = (x: string): string => { let t = x; while (up.has(t)) t = up.get(t)!; return t; }, apart = new Set(this.s.all<{ a: string; b: string }>("SELECT a, b FROM contact_apart").map((r) => `${r.a}|${r.b}`)), seen = new Map<string, string[]>();
    const look = (key: string, id: string, ok: (a: Contact, b: Contact) => boolean): void => { const l = seen.get(key) ?? seen.set(key, []).get(key)!; for (const o of l.slice(0, 20)) { const [a, b] = o < id ? [o, id] : [id, o]; if (!apart.has(`${a}|${b}`) && ok(by.get(o)!, by.get(id)!)) { const x = top(o), y = top(id); if (x !== y) up.set(y, x); } } l.push(id); }, bare = (c: Contact): string => flat(c.name).split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
    for (const c of all) { for (const e of c.emails) look(`e:${e.v}`, c.id, () => true); for (const p of c.phones) { const k = phoneKey(p.v); if (k) look(`p:${k}`, c.id, (a, b) => { const x = bare(a).split(" "), y = bare(b).split(" "), [few, many] = x.length < y.length ? [x, y] : [y, x]; return !a.name || !b.name || few.every((w) => many.includes(w)); }); } const n = bare(c); if (n.includes(" ")) look(`n:${n}`, c.id, (a, b) => !(a.birthday && b.birthday && a.birthday !== b.birthday) && !(a.company && b.company && flat(a.company) !== flat(b.company))); }
    const sets = new Map<string, Contact[]>(); for (const c of all) { const t = top(c.id); (sets.get(t) ?? sets.set(t, []).get(t)!).push(c); } return [...sets.values()].filter((l) => l.length > 1).slice(0, 500);
  }
  /** Joins cards of one person into the first. The others go, their groups come along, and it can be taken back. */
  join(ids: string[], now: number): { undo: string; v: string } { const l = [...new Set(ids)].map((id) => { const c = this.get(id); need(c, "contact_unknown", id); return c!; }); need(l.length > 1, "contacts_one"); return this.step(now, (keep) => { for (const c of l) keep(c.id); const first = l[0]!, all = l.slice(1).reduce<Card>((a, b) => joined(a, b), first), g = new Set(l.flatMap((c) => this.inGroups(c.id))); for (const c of l.slice(1)) this.off(c.id); this.put({ ...all, id: first.id }, now); for (const x of g) this.s.run("INSERT OR IGNORE INTO contact_in (grp, contact) VALUES (?, ?)", x, first.id); return first.id; }); }
  /** They are different people: never asked again. */
  apart(ids: string[]): void { this.s.tx(() => { const l = [...new Set(ids)].sort().slice(0, 50); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) this.s.run("INSERT OR IGNORE INTO contact_apart (a, b) VALUES (?, ?)", l[i]!, l[j]!); }); }

  /** Takes a whole book in, in as many parts as it needs. Somebody who is here already is completed, never put in twice, also when the same file comes again. */
  take(cards: Loose[], now: number, undo = ""): { undo: string; v: { added: number; joined: number; same: number; bad: number } } {
    need(!undo || one(this.s, "SELECT 1 FROM contact_undo WHERE token = ? LIMIT 1", undo), "undo_over"); return this.step(now, (keep) => { const v = { added: 0, joined: 0, same: 0, bad: 0 }, names = new Map(this.s.all<{ id: string; sort: string }>("SELECT id, sort FROM contacts").map((r) => [r.sort, r.id])), kept = new Set(undo ? this.s.all<{ data: string }>("SELECT data FROM contact_undo WHERE token = ?", undo).map((r) => (JSON.parse(r.data) as { id: string }).id) : []); let n = names.size ? this.count() : 0; for (const x of cards) {
      const card = tidy(x.card); if (empty(card)) { v.bad++; continue; } let old: string | undefined; for (const e of card.emails) old ??= one<{ contact: string }>(this.s, "SELECT contact FROM contact_mail WHERE address = ? ORDER BY contact LIMIT 1", e.v)?.contact; if (!old && !card.emails.length && card.name) { const id = names.get(flat(card.name)), c = id ? this.get(id) : null; if (c && (!card.phones.length || !c.phones.length || c.phones.some((p) => card.phones.some((q) => phoneKey(p.v) === phoneKey(q.v))))) old = c.id; }
      const was = old ? this.get(old) : null, id = was?.id ?? randomName(); need(was || n < MOST, "contacts_full", String(MOST)); if (!kept.has(id)) { keep(id); kept.add(id); }
      if (was) { const { id: _id, ...c } = was, both = joined(c, card); if (JSON.stringify(both) === JSON.stringify(c)) v.same++; else { v.joined++; this.put({ id, ...both }, now); } } else { v.added++; n++; this.put({ id, ...card }, now); names.set(flat(card.name || card.company || card.emails[0]?.v || card.phones[0]?.v || ""), id); }
      for (const g of new Set((x.groups ?? []).map((g) => line(g, 100)).filter(Boolean).slice(0, 50))) this.s.run("INSERT OR IGNORE INTO contact_in (grp, contact) VALUES (?, ?)", this.groupId(g), id);
    } return v; }, undo);
  }
  give(ids: string[] | null = null): string { const l = ids ? [...pieces(ids)].flatMap((p) => this.s.all(`SELECT * FROM contacts WHERE id IN (${marks(p.length)})`, ...p)) : this.s.all<Row & { sort: string }>("SELECT * FROM contacts ORDER BY id").sort(ordered("sort")); return writeBook(l.map(this.row), this.groups()); }

  /** Who a person most likely means while they type a name: the ones written to most first, then the book, then groups. */
  hints(q: string, most = 8): Hint[] {
    const words = flat(q).split(" ").filter(Boolean).slice(0, 5), out: Hint[] = [], had = new Set<string>(), add = (h: Hint): void => { if (!had.has(h.address)) { had.add(h.address); out.push(h); } }; if (!words.length) return [];
    for (const g of this.groups()) if (g.members.length && words.every((w) => flat(g.name).includes(w))) { const all = g.members.map((id) => this.get(id)?.emails[0]?.v ?? "").filter(Boolean); if (all.length) add({ name: g.name, address: `group:${g.id}`, all }); }
    if (this.s.hushed) {
      const l: (Hint & { n: number })[] = [], met = this.book().filter((c) => words.every((x) => c.words.includes(x))).slice(0, 2000).map((c) => c.id), went = new Map<string, { address: string; went: number; came: number }[]>(); for (const p of pieces(met)) for (const r of this.s.all<{ contact: string; address: string; went: number | null; came: number | null }>(`SELECT m.contact, m.address, k.went, k.came FROM contact_mail m LEFT JOIN known k ON k.address = m.address WHERE m.contact IN (${marks(p.length)})`, ...p)) (went.get(r.contact) ?? went.set(r.contact, []).get(r.contact)!).push({ address: r.address, went: r.went ?? 0, came: r.came ?? 0 });
      const top = met.flatMap((id, i) => (went.get(id) ?? []).map((r) => ({ ...r, id, i }))).sort((a, b) => b.went - a.went || a.i - b.i).slice(0, most * 2), names = new Map(this.cards([...new Set(top.map((t) => t.id))]).map((r) => [r["id"] as string, (JSON.parse(r["data"] as string) as Card).name])); for (const t of top) l.push({ name: names.get(t.id) ?? "", address: t.address, n: t.went * 3 + t.came + 2 });
      let k = 0; for (const r of this.s.all<{ address: string; name: string; went: number; came: number }>("SELECT address, name, went, came FROM known WHERE went > 0 AND state != 'blocked' ORDER BY went DESC, address LIMIT 20000")) { const x = r.name.toLowerCase(); if (!words.every((y) => r.address.includes(y) || x.includes(y))) continue; l.push({ name: r.name, address: r.address, n: r.went * 3 + r.came }); if (++k >= most * 2) break; }
      for (const h of l.sort((a, b) => b.n - a.n)) add({ name: h.name, address: h.address }); return out.slice(0, most);
    }
    const w = words.map(() => "instr(c.words, ?) > 0").join(" AND "), k = words.map(() => "(instr(address, ?) > 0 OR instr(lower(name), ?) > 0)").join(" AND ");
    const l: (Hint & { n: number })[] = this.s.all<{ data: string; address: string; went: number | null; came: number | null }>(`SELECT c.data, m.address, k.went, k.came FROM contacts c JOIN contact_mail m ON m.contact = c.id LEFT JOIN known k ON k.address = m.address WHERE ${w} ORDER BY coalesce(k.went, 0) DESC, c.sort LIMIT ?`, ...words, most * 2).map((r) => ({ name: (JSON.parse(r.data) as Card).name, address: r.address, n: (r.went ?? 0) * 3 + (r.came ?? 0) + 2 }));
    for (const r of this.s.all<{ address: string; name: string; went: number; came: number }>(`SELECT address, name, went, came FROM known WHERE went > 0 AND state != 'blocked' AND ${k} ORDER BY went DESC, address LIMIT ?`, ...words.flatMap((x) => [x, x]), most * 2)) l.push({ name: r.name, address: r.address, n: r.went * 3 + r.came });
    for (const h of l.sort((a, b) => b.n - a.n)) add({ name: h.name, address: h.address }); return out.slice(0, most);
  }
  /** People this mailbox wrote to who aren't in the book yet, offered to be kept. */
  others(most = 50): Person[] { return this.s.all<{ address: string; name: string }>("SELECT address, name FROM known WHERE went > 0 AND state != 'blocked' AND address NOT IN (SELECT address FROM contact_mail) ORDER BY went DESC, last DESC LIMIT ?", most).map((r) => ({ name: r.name, address: r.address })); }
}
