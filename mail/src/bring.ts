/** Emails that come from another mail service. This part only reads: it cuts a saved file into its emails, however large the file is, and says for
 * each where it lay, whether it was read, had a star and which labels it wore. The screens use it too, so a large file is cut on the person's own device. */
import { join, latin } from "./bytes.js";
import { headersOf, headerOf, readHead, words } from "./mime.js";

export const BRING_MOST = 40 * 1024 * 1024;
export type OldPlace = "inbox" | "archive" | "sent" | "trash" | "spam";
export interface Marks { place: OldPlace; read: boolean; star: boolean; /** Folders inside folders are written as a way: Clients/Orders. */ labels: string[] }
const FOLDERS: [OldPlace | "all" | "drafts" | "star" | "none", string][] = [
  ["inbox", "inbox|posteingang|boite de reception|bandeja de entrada|recibidos|entrada|caixa de entrada|posta in arrivo|in arrivo|postvak in|inkorgen|innboks|indbakke"],
  ["sent", "sent|sent mail|sent items|sent messages|gesendet|gesendete objekte|gesendete elemente|messages envoyes|envoyes|elements envoyes|enviados|elementos enviados|correo enviado|itens enviados|posta inviata|inviati|verzonden|verzonden items|skickat|sendt"],
  ["trash", "trash|deleted items|deleted messages|deleted|bin|papierkorb|geloschte elemente|corbeille|elements supprimes|papelera|eliminados|elementos eliminados|lixeira|itens excluidos|cestino|posta eliminata|prullenbak|verwijderde items"],
  ["spam", "spam|junk|junk email|junk e-mail|bulk mail|bulk|courrier indesirable|indesirables|spamverdacht|correo no deseado|lixo eletronico|posta indesiderata|ongewenste e-mail"],
  ["archive", "archive|archived|archiv|archives|archivo|arquivo|archivio|archief"], ["all", "all mail|alle nachrichten|tous les messages|todos|todo el correo|todos os e-mails|tutti i messaggi|alle berichten"],
  ["drafts", "drafts|draft|entwurfe|brouillons|borradores|rascunhos|bozze|concepten"], ["star", "starred|flagged|markiert|messages suivis|destacados|com estrela|speciali|met ster"],
  ["none", "important|wichtig|opened|geoffnet|chats|outbox|postausgang|notes|sync issues|conversation history|category (?:updates|promotions|social|forums|personal|primary|purchases|reservations)|kategorie .*|archived"]];
const plainName = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/["']/g, "").replace(/\s+/g, " ").trim();
const LOOK = FOLDERS.map(([k, l]) => [k, new RegExp(`^(?:${l})$`)] as const);
export function kindOf(name: string): OldPlace | "all" | "drafts" | "star" | "none" | "" { const n = plainName(name); return LOOK.find(([, r]) => r.test(n))?.[0] ?? ""; }
/** The way through the folders as a label here. The part that only says "this is the mail" is left out. */
export const wayOf = (parts: string[]): string => parts.map((p) => p.replace(/[/\x00-\x1f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100)).filter((p, i) => p && !(i === 0 && parts.length > 1 && (kindOf(p) === "inbox" || /^\[?(gmail|google mail)\]?$/i.test(p)))).slice(0, 8).join("/");

/** What a folder says about the emails in it. `use` is what the old server itself calls the folder. */
export function folderMarks(parts: string[], use = ""): Marks {
  const u = use.replace(/^\\/, "").toLowerCase(), last = parts.at(-1) ?? "", k = u === "junk" ? "spam" : u === "sent" || u === "trash" || u === "archive" || u === "drafts" || u === "all" ? u : u === "flagged" ? "star" : parts.length <= 2 && (parts.length === 1 || /^\[?(gmail|google mail|inbox)\]?$/i.test(parts[0]!)) ? kindOf(last) : "";
  const m: Marks = { place: "archive", read: true, star: k === "star", labels: [] }; if (k === "inbox" || k === "sent" || k === "trash" || k === "spam" || k === "archive") m.place = k; else if (k === "" || k === "none" || k === "drafts") { const w = wayOf(parts); if (w) m.labels = [w]; } return m;
}
/** The labels of a saved Gmail file, or of its server: some are places, some are marks, the rest are the person's own. */
export function labelMarks(l: string[], read: boolean | null): Marks {
  const m: Marks = { place: "archive", read: read ?? true, star: false, labels: [] }; let rank = 0; const at = (p: OldPlace, r: number): void => { if (r > rank) { rank = r; m.place = p; } };
  for (const x of l) { const s = x.trim(); if (!s) continue; const k = s.startsWith("\\") ? kindOf(s.slice(1) === "Junk" ? "spam" : s.slice(1)) || "none" : kindOf(s), n = plainName(s); if (read === null && /^(unread|ungelesen|non lus?|no leidos?|nao lidos?|da leggere|non letti|ongelezen)$/.test(n)) { m.read = false; continue; } if (k === "inbox") at(k, 2); else if (k === "sent") at(k, 1); else if (k === "spam" || k === "trash") at(k, 3); else if (k === "star") m.star = true; else if (k === "" || k === "drafts") { const w = wayOf(s.replace(/^\\/, "").split("/")); if (w && !m.labels.includes(w)) m.labels.push(w); } }
  return m;
}
/** What an email in a saved file says about itself: the ways Gmail, Thunderbird, Apple Mail and others write it down. Without any of them, the name of the file decides. */
export function marksIn(raw: Uint8Array, folder: string[]): Marks | null {
  const h = readHead(raw), g = headersOf(h, "x-gmail-labels"), m = g.length ? labelMarks(words(g.join(",")).split(",").map((x) => x.replace(/^"|"$/g, "")), null) : folderMarks(folder), moz = headerOf(h, "x-mozilla-status"), st = headerOf(h, "status"), xs = headerOf(h, "x-status"), flags = moz ? parseInt(moz, 16) || 0 : -1;
  if (flags >= 0) { if (flags & 8) return null; m.read = (flags & 1) > 0; m.star ||= (flags & 4) > 0; } else if (st || xs) { m.read = /r/i.test(st + xs); m.star ||= /f/i.test(xs); if (/d/i.test(xs)) return null; }
  const keys = headerOf(h, "x-mozilla-keys"); if (keys) for (const k of keys.split(/\s+/)) if (/^[\w-]{2,60}$/.test(k) && !/^(\$label\d|junk|nonjunk|\$forwarded|\$mdnsent)$/i.test(k)) m.labels.push(k); return m;
}

const FROM = [70, 114, 111, 109, 32];                                          // "From " at the start of a line opens the next email
/** Cuts a saved mailbox (mbox) into its emails while it is read, holding never more than one of them. One that is larger than an email can be comes as null. */
export async function* letters(src: AsyncIterable<Uint8Array>, most = BRING_MOST): AsyncGenerator<Uint8Array | null> {
  let begun = false, big = false, size = 0, before = true, parts: Uint8Array[] = []; let rest: Uint8Array = new Uint8Array(0);
  const isFrom = (b: Uint8Array): boolean => b.length > 5 && FROM.every((c, i) => b[i] === c) && /\d{4}\s*$|\d\d:\d\d/.test(latin(b.subarray(0, 300)));
  const give = (): Uint8Array | null | undefined => { const p = parts, was = big; parts = []; size = 0; big = false; if (was) return null; while (p.length && (p[p.length - 1]!.length === 1 && p[p.length - 1]![0] === 10 || p[p.length - 1]!.length === 2 && p[p.length - 1]![0] === 13)) p.pop(); if (!p.length) return undefined; return join(p); };
  const eat = (l: Uint8Array): Uint8Array | null | undefined => { let out: Uint8Array | null | undefined; if (before && isFrom(l)) { if (begun) out = give(); begun = true; before = false; return out; } before = l.length === 1 || l.length === 2 && l[0] === 13; if (!begun) { if (before) return undefined; begun = true; } let q = 0; while (l[q] === 62) q++; if (q && FROM.every((c, i) => l[q + i] === c)) l = l.subarray(1); size += l.length; if (size > most) { big = true; parts = []; } else parts.push(l); return undefined; };
  for await (const c of src) {
    const b = rest.length ? join([rest, c]) : c; let from = 0;
    for (let i = b.indexOf(10); i >= 0; i = b.indexOf(10, from)) { const g = eat(b.slice(from, i + 1)); from = i + 1; if (g !== undefined) yield g; }
    rest = b.slice(from); if (rest.length > 4_000_000) { const g = eat(rest); rest = new Uint8Array(0); if (g !== undefined) yield g; }
  }
  if (rest.length) { const g = eat(rest); if (g !== undefined) yield g; } const g = give(); if (g !== undefined) yield g;
}

/** Several emails travel together: how many, then what each is, then the emails themselves one after the other. */
export interface Piece { size: number; marks: Marks }
export function packed(l: { raw: Uint8Array; marks: Marks }[]): Uint8Array {
  const head = new TextEncoder().encode(JSON.stringify(l.map((x): Piece => ({ size: x.raw.length, marks: x.marks })))), out = new Uint8Array(4 + head.length + l.reduce((n, x) => n + x.raw.length, 0)); new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4); let at = 4 + head.length; for (const x of l) { out.set(x.raw, at); at += x.raw.length; } return out;
}
const PLACES: OldPlace[] = ["inbox", "archive", "sent", "trash", "spam"];
export const goodMarks = (m: unknown): Marks | null => { const x = m as Marks | null; return x && typeof x === "object" && PLACES.includes(x.place) && typeof x.read === "boolean" && typeof x.star === "boolean" && Array.isArray(x.labels) && x.labels.length <= 100 && x.labels.every((s) => typeof s === "string" && s.length <= 900) ? { place: x.place, read: x.read, star: x.star, labels: x.labels.map((s) => wayOf(s.split("/"))).filter(Boolean) } : null; };
export function unpacked(b: Uint8Array, most = 200): { raw: Uint8Array; marks: Marks }[] | null {
  if (b.length < 6) return null; const n = new DataView(b.buffer, b.byteOffset).getUint32(0); if (n > 2_000_000 || 4 + n > b.length) return null; let l: unknown; try { l = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))); } catch { return null; } if (!Array.isArray(l) || l.length > most) return null;
  let at = 4 + n; const out: { raw: Uint8Array; marks: Marks }[] = []; for (const p of l as Piece[]) { const marks = goodMarks(p?.marks); if (!marks || !Number.isSafeInteger(p.size) || p.size < 1 || at + p.size > b.length) return null; out.push({ raw: b.subarray(at, at + p.size), marks }); at += p.size; } return at === b.length ? out : null;
}
