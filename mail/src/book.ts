/** The cards of an address book, and the files other services keep them in: read here, written here. It runs on the server and in the app alike. */
import { isAddress, plain } from "./address.js";

export type Kind = "" | "home" | "work" | "mobile";
export interface Reach { v: string; kind: Kind }
export interface Card { name: string; emails: Reach[]; phones: Reach[]; company: string; role: string; address: string; birthday: string; note: string }
export interface Contact extends Card { id: string }
export interface Group { id: string; name: string; members: string[] }
export const MOST = 25_000;
/** One form for finding and comparing: without accents and capitals, so "Zoë" is found with "zoe". */
export const flat = (s: string): string => s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export const line = (s: unknown, most: number): string => typeof s === "string" ? s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, most) : "";
const KINDS: Kind[] = ["", "home", "work", "mobile"];
export const phoneKey = (s: string): string => { const d = s.replace(/\D+/g, ""); return d.length >= 7 ? d.slice(-9) : ""; };
/** The day in one form: 1990-04-23, or --04-23 when the year isn't known. */
const dayOf = (s: string): string => { const m = /^(\d{4}|-)-?(\d\d)-?(\d\d)/.exec(s.trim()); if (!m) return ""; const mo = Number(m[2]), d = Number(m[3]); return mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(2000, mo, 0)).getUTCDate() ? `${m[1]}-${m[2]}-${m[3]}` : ""; };
/** Only what belongs in a card, in a form that can be trusted. */
export function tidy(c: Partial<Card>): Card {
  const reach = (l: unknown, ok: (v: string) => string, most: number): Reach[] => { const out: Reach[] = []; for (const x of Array.isArray(l) ? l.slice(0, 100) as Partial<Reach>[] : []) { const v = ok(line(x?.v, 320)); if (v && !out.some((y) => y.v === v)) out.push({ v, kind: KINDS.includes(x.kind as Kind) ? x.kind as Kind : "" }); } return out.slice(0, most); };
  return { name: line(c.name, 200), emails: reach(c.emails, (v) => isAddress(v) ? plain(v) : "", 20), phones: reach(c.phones, (v) => /\d/.test(v) ? v.replace(/[^\d+()*#.,;\-\s/xX]/g, "").trim().slice(0, 60) : "", 20), company: line(c.company, 200), role: line(c.role, 200), address: typeof c.address === "string" ? c.address.replace(/\r\n?/g, "\n").replace(/[\x00-\x09\x0b-\x1f\x7f]+/g, " ").trim().slice(0, 1000) : "", birthday: dayOf(typeof c.birthday === "string" ? c.birthday : ""), note: typeof c.note === "string" ? c.note.replace(/\r\n?/g, "\n").replace(/[\x00-\x08\x0b-\x1f\x7f]+/g, " ").trim().slice(0, 5000) : "" };
}
export const empty = (c: Card): boolean => !c.name && !c.emails.length && !c.phones.length && !c.company;
/** Two cards of one person as one: nothing either of them holds is lost. */
export function joined(a: Card, b: Card): Card {
  const both = (x: Reach[], y: Reach[], key: (s: string) => string): Reach[] => { const out = [...x]; for (const r of y) { const i = out.findIndex((o) => key(o.v) === key(r.v)); if (i < 0) out.push(r); else if (!out[i]!.kind) out[i] = { ...out[i]!, kind: r.kind }; } return out; }, more = (x: string, y: string): string => !y || flat(x).includes(flat(y)) ? x : x ? `${x}\n${y}` : y;
  let note = more(a.note, b.note); for (const [x, y] of [[a.company, b.company], [a.role, b.role], [a.name, b.name], [a.birthday, b.birthday]] as const) if (x && y && flat(x) !== flat(y)) note = more(note, y);
  return tidy({ name: a.name || b.name, emails: both(a.emails, b.emails, (s) => s), phones: both(a.phones, b.phones, (s) => phoneKey(s) || s), company: a.company || b.company, role: a.role || b.role, address: more(a.address, b.address), birthday: a.birthday || b.birthday, note });
}

/** Reads a file of contacts from another service: vCard (Apple, Outlook, phones) or a table with a first line of names (Gmail, Outlook, anything else). */
export function readBook(text: string): { cards: { card: Card; groups: string[] }[]; bad: number } {
  const t = text.replace(/^\ufeff/, ""), got = /^\s*BEGIN:VCARD/im.test(t) ? vcards(t) : table(t), cards = got.map((x) => ({ card: tidy(x.card), groups: x.groups.map((g) => line(g, 100)).filter(Boolean).slice(0, 50) })); const good = cards.filter((x) => !empty(x.card)); return { cards: good.slice(0, MOST), bad: cards.length - good.length };
}
export type Loose = { card: Partial<Card>; groups: string[] };
function vcards(t: string): Loose[] {
  const out: Loose[] = []; let now: Loose | null = null; const un = (s: string): string => s.replace(/\\([nN,;:\\])/g, (_m, c: string) => c === "n" || c === "N" ? "\n" : c), parts = (s: string, by: string): string[] => { const l: string[] = [""]; for (let i = 0; i < s.length; i++) { if (s[i] === "\\" && i + 1 < s.length) l[l.length - 1] += s[i]! + s[++i]!; else if (s[i] === by) l.push(""); else l[l.length - 1] += s[i]!; } return l.map(un).map((x) => x.trim()); };
  const quoted = (s: string): string => { const b: number[] = []; for (let i = 0; i < s.length; i++) { const m = s[i] === "=" ? /^[0-9a-f]{2}/i.exec(s.slice(i + 1, i + 3)) : null; if (m) { b.push(parseInt(m[0], 16)); i += 2; } else b.push(...new TextEncoder().encode(s[i]!)); } return new TextDecoder().decode(new Uint8Array(b)); };
  for (const raw of t.replace(/=\r?\n/g, "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    const m = /^(?:[\w-]+\.)?([\w-]+)((?:;(?:"[^"]*"|[^":;])*)*):(.*)$/.exec(raw); if (!m) continue; const name = m[1]!.toUpperCase(), about = m[2]!.toUpperCase(), value = /ENCODING=QUOTED-PRINTABLE/.test(about) ? quoted(m[3]!) : m[3]!;
    if (name === "BEGIN") { now = { card: { emails: [], phones: [] }, groups: [] }; continue; } if (!now) continue; if (name === "END") { out.push(now); now = null; if (out.length > MOST) break; continue; }
    const c = now.card, kind: Kind = /CELL|MOBILE|IPHONE/.test(about) ? "mobile" : /WORK/.test(about) ? "work" : /HOME/.test(about) ? "home" : "";
    if (name === "FN") c.name = un(value); else if (name === "N" && !c.name) { const [last = "", first = "", middle = "", before = "", after = ""] = parts(value, ";"); c.name = [before, first, middle, last, after].filter(Boolean).join(" "); }
    else if (name === "EMAIL") c.emails!.push({ v: un(value).replace(/^mailto:/i, ""), kind }); else if (name === "TEL") c.phones!.push({ v: un(value).replace(/^tel:/i, ""), kind }); else if (name === "ORG") c.company = parts(value, ";").filter(Boolean).join(", "); else if (name === "TITLE" || (name === "ROLE" && !c.role)) c.role = un(value);
    else if (name === "ADR" && !c.address) c.address = parts(value, ";").filter(Boolean).join("\n"); else if (name === "BDAY") c.birthday = value.replace(/^--(?=\d)/, "--"); else if (name === "NOTE") c.note = un(value); else if (name === "CATEGORIES") now.groups.push(...parts(value, ","));
  }
  return out;
}
/** A table: commas, semicolons or tabs between, quotes around what holds them. */
export function rows(t: string): string[][] {
  const head = t.slice(0, t.search(/\r?\n|$/)), by = [",", ";", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0]!, out: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]!; if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell) q = true; else if (c === by) { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) out.push(row); row = []; if (out.length > MOST + 1) return out; } else cell += c; }
  row.push(cell); if (row.some((x) => x.trim())) out.push(row); return out;
}
function table(t: string): Loose[] {
  const [head, ...rest] = rows(t); if (!head) return []; const names = head.map((h) => flat(h).replace(/[^a-z0-9@ ]+/g, " ").replace(/\s+/g, " ").trim()), kindOf = (h: string): Kind => /mobile|cell/.test(h) ? "mobile" : /work|business|company/.test(h) ? "work" : /home|other/.test(h) ? "home" : "";
  // A list without a first line of names: whatever holds an @ is the address, the first of the others the name.
  if (!names.some((h) => /mail|name|phone/.test(h)) && head.some((h) => h.includes("@"))) return [head, ...rest].map((r) => ({ card: { name: r.find((x) => x.trim() && !x.includes("@")) ?? "", emails: r.filter((x) => x.includes("@")).map((v) => ({ v, kind: "" as Kind })), phones: [] }, groups: [] }));
  return rest.map((r) => {
    const at = (...w: RegExp[]): string => { for (const x of w) { const i = names.findIndex((h, k) => x.test(h) && r[k]?.trim()); if (i >= 0) return r[i]!.trim(); } return ""; }, whole = at(/^(name|full name|display name|formatted name)$/), made = [at(/^(first|given) name$/), at(/^(middle|additional) name$/), at(/^(last|family) name$/, /^surname$/)].filter(Boolean).join(" "), many = (h: RegExp, not: RegExp, label: string): Reach[] => names.flatMap((n, k) => { if (!h.test(n) || not.test(n) || !r[k]?.trim()) return []; const no = /\d+/.exec(n)?.[0], l = names.findIndex((x) => /label|type/.test(x) && x.includes(label) && (!no || x.includes(no))), kind = kindOf(l >= 0 && r[l] ? flat(r[l]!) : n); return r[k]!.split(/\s*:::\s*/).map((v) => ({ v, kind })); });
    return { card: { name: whole || made, emails: many(/e ?mail/, /label|type|display|name/, "mail"), phones: many(/phone|mobile|pager|^tel/, /label|type/, "phone"), company: at(/^(company|organi[sz]ation|organi[sz]ation( 1)? name|company name)$/), role: at(/^(job title|title|organi[sz]ation( 1)? title|role)$/), address: at(/^address( 1)? formatted$/, /^(home |business |other )?address$/, /^(home|business|other) street$/), birthday: at(/^birthday$/), note: at(/^notes?$/) }, groups: at(/^(labels|group membership|categories|groups)$/).split(/\s*:::\s*|;/).map((g) => g.replace(/^\*\s*/, "").trim()).filter((g) => g && !/^my ?contacts$/i.test(g)) };
  });
}
/** The whole book in the form every phone and mail service reads. */
export function writeBook(l: Contact[], groups: Group[]): string {
  const e = (s: string): string => s.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n"), fold = (s: string): string => { const b = new TextEncoder().encode(s); if (b.length <= 75) return s; const out: string[] = []; let cut = "", n = 0; for (const ch of s) { const w = new TextEncoder().encode(ch).length; if (n + w > 74) { out.push(cut); cut = ""; n = 0; } cut += ch; n += w; } out.push(cut); return out.join("\r\n "); }, type = (k: Kind): string => k === "mobile" ? ";TYPE=CELL" : k ? `;TYPE=${k.toUpperCase()}` : "";
  return l.map((c) => { const cut = c.name.lastIndexOf(" "), g = groups.filter((x) => x.members.includes(c.id)).map((x) => e(x.name)); return ["BEGIN:VCARD", "VERSION:3.0", `N:${e(c.name.slice(cut + 1))};${e(cut > 0 ? c.name.slice(0, cut) : "")};;;`, `FN:${e(c.name || c.emails[0]?.v || c.company || c.phones[0]?.v || "")}`, ...c.emails.map((x) => `EMAIL${type(x.kind)}:${x.v}`), ...c.phones.map((x) => `TEL${type(x.kind)}:${e(x.v)}`), ...(c.company ? [`ORG:${e(c.company)}`] : []), ...(c.role ? [`TITLE:${e(c.role)}`] : []), ...(c.address ? [`ADR:;;${e(c.address)};;;;`] : []), ...(c.birthday ? [`BDAY:${c.birthday}`] : []), ...(c.note ? [`NOTE:${e(c.note)}`] : []), ...(g.length ? [`CATEGORIES:${g.join(",")}`] : []), "END:VCARD"].map(fold).join("\r\n") + "\r\n"; }).join("");
}
