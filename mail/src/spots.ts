/** What in an email has a place to open: a number of LynkOmni opens its tracker or its record, an address opens on the map. Only read out of the
 *  words, never out of a link the sender wrote, and the way there is always one of LynkOmni's own pages, never one from the email. */
import { SPOTS } from "./spots.generated.js";
export interface Spot { kind: "number" | "place"; /** As it stands in the email. */ said: string; link: string; /** The number's own page, not only the page of its service. */ own?: boolean }
export const SPOTS_MOST = 6, MAP_AT = "https://app.lynkomni.com/map";
/** The last figure of a number tells whether it was typed right (core/ids.py luhn_ok). */
const right = (n: string): boolean => { let s = 0; for (let i = 0; i < n.length; i++) { const d = Number(n[n.length - 1 - i]) * (i % 2 ? 2 : 1); s += d > 9 ? d - 9 : d; } return s % 10 === 0; };
export function numbersIn(text: string, side: "" | "/e" = ""): Spot[] {
  const out = new Map<string, Spot>(); for (const m of text.slice(0, 200_000).matchAll(/(?<![\p{L}\p{N}-])LO([A-Z]{2,4})-(\d{4})-(\d{4})-(\d{4})(?![\p{L}\p{N}]|-\d)/giu)) {
    const kind = m[1]!.toUpperCase(), at = Object.hasOwn(SPOTS, kind) ? SPOTS[kind]! : null, said = m[0].toUpperCase(); if (!at || out.has(said) || !right(`${m[2]}${m[3]}${m[4]}`)) continue; const u = new URL(at.at); if (side && at.e) u.pathname = side + u.pathname;
    out.set(said, { kind: "number", said, link: `${u.href}${at.own ? said : ""}`, own: at.own }); if (out.size === SPOTS_MOST) break;
  } return [...out.values()];
}
/** The word that stands before an address, in the languages people write in most. */
const LABEL = "address|delivery address|venue|location|where|adresse|lieu|anschrift|lieferadresse|ort|treffpunkt|dirección|direccion|lugar|endereço|endereco|morada|local|indirizzo|luogo|adres|locatie|plaats|adresa|adress|plats|sted|osoite|miejsce|cím|cim|helyszín|διεύθυνση|адрес|адреса|место|anwani|mahali|alamat|lokasi|địa chỉ|adresi|konum|العنوان|عنوان|المكان|آدرس|پتہ|כתובת|पता|ঠিকানা|முகவரி|ที่อยู่|地址|地點|地点|住所|場所|주소|장소";
const LINE = new RegExp(`^[\\s>*•-]*(?:${LABEL})\\s*[:：]\\s*(.{6,200})$`, "iu");
/** A street with its house number, read word by word, so that no text can make it slow. */
const list = (x: string): Set<string> => new Set(x.split(" ")), AFTER = list("street st road rd avenue ave lane ln drive dr boulevard blvd square sq close crescent terrace highway hwy way place"), FRENCH = list("rue avenue boulevard place chemin allée quai impasse"), BEFORE = list("calle avenida av plaza carrera paseo rua travessa praça via viale piazza corso ul ulica улица ул вулиця вул проспект");
const NEEDS_BIG = list("via viale corso plaza carrera paseo piazza av"), SMALL = list("de del della delle dei di do da dos das la las los el den der");
const WELDED = /(?:straße|strasse|str\.|allee|weg|platz|gasse|straat|laan|plein|gatan|vägen|gata|veien|vej)$/iu, HOUSE = /^\d{1,5}[a-z]?$/iu, bare = (w: string): string => w.replace(/^[("“„«]+|[,;:!?)"”“»]+$/gu, ""), low = (w: string): string => bare(w).replace(/\.$/, "").toLowerCase(), big = (w: string): boolean => /^[\p{Lu}\p{N}]/u.test(bare(w));
function streetIn(line: string): string {
  const w = line.slice(0, 600).trim().split(/\s+/).slice(0, 80);
  for (let i = 0; i < w.length; i++) {
    const k = low(w[i]!); let from = -1, to = -1;
    if (AFTER.has(k) && big(w[i]!)) { let n = i - 1; while (n >= 0 && i - n <= 4 && big(w[n]!) && !HOUSE.test(bare(w[n]!)) && !/[,;:!?]$/.test(w[n]!)) n--; if (n >= 0 && n < i - 1 && HOUSE.test(bare(w[n]!))) { from = n; to = i; } }
    if (to < 0 && FRENCH.has(k)) { let n = i - 1; if (n > 0 && /^(?:bis|ter)$/i.test(bare(w[n]!))) n--; if (n >= 0 && HOUSE.test(bare(w[n]!))) { let e = i + 1; while (e < w.length - 1 && e - i < 6 && !/[,.;:!?]$/.test(w[e]!)) e++; if (e < w.length) { from = n; to = e; } } }
    if (to < 0 && WELDED.test(bare(w[i]!)) && big(w[i - (i && WELDED.exec(bare(w[i]!))![0].length === bare(w[i]!).length ? 1 : 0)]!) && i + 1 < w.length && HOUSE.test(bare(w[i + 1]!).replace(/\.$/, ""))) { from = i && WELDED.exec(bare(w[i]!))![0].length === bare(w[i]!).length ? i - 1 : i; to = i + 1; }
    if (to < 0 && BEFORE.has(k) && i + 1 < w.length && (big(w[i]!) || !NEEDS_BIG.has(k)) && big(w[SMALL.has(low(w[i + 1]!)) && i + 2 < w.length ? i + 2 : i + 1]!)) for (let e = i + 2; e < w.length && e - i <= 6; e++) { if (HOUSE.test(bare(w[e]!).replace(/\.$/, ""))) { from = i; to = e; break; } if (/[;:!?]$/.test(w[e]!)) break; }
    if (to < 0) continue; let end = to;                                                  // the town after it: only words that start big, up to three parts between commas
    for (let parts = 0; parts < 3 && /,$/.test(w[end]!) && end + 1 < w.length && big(w[end + 1]!);) { let e = end + 1; while (e - end < 4 && !/[,.;:!?]$/.test(w[e]!) && e + 1 < w.length && big(w[e + 1]!)) e++; end = e; parts++; } return w.slice(from, end + 1).join(" ");
  } return "";
}
const neat = (s: string): string => s.replace(/<?https?:\/\/\S+>?/g, "").replace(/\s+/g, " ").replace(/[\s,;.!?]+$/u, "").trim();
/** A place is a street, a building, a town: something with letters, and with a figure or a comma, so that "Location: tomorrow" or a page on the web is none. */
const place = (s: string): boolean => s.length >= 6 && s.length <= 160 && /\p{L}{2}/u.test(s) && (/\p{N}/u.test(s) || /[,，、]/u.test(s) || /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/u.test(s)) && !/@|:\/\/|www\.|\d{1,2}[:.]\d{2}\s*(?:am|pm|h|uhr)?$/iu.test(s) && s.split(" ").length <= 22;
export const onMap = (said: string, side: "" | "/e" = ""): string => { const u = new URL(MAP_AT); if (side) u.pathname = side + u.pathname; return `${u.href}#find=${encodeURIComponent(said)}`; };
export function placesIn(text: string, side: "" | "/e" = "", most = 3): Spot[] {
  const out: string[] = [], add = (raw: string): void => { const s = neat(raw); if (place(s) && !out.some((o) => o.toLowerCase().includes(s.toLowerCase()))) out.push(s); };
  for (const l of text.slice(0, 100_000).split(/\r?\n/)) { if (out.length >= most) break; if (/^\s*>/.test(l)) continue; const line = l.length <= 400 ? LINE.exec(l) : null; if (line) { add(line[1]!); continue; } const s = streetIn(l); if (s) add(s); }
  return out.slice(0, most).map((said) => ({ kind: "place", said, link: onMap(said, side) }));
}
export const spotsIn = (subject: string, text: string, side: "" | "/e" = ""): Spot[] => [...numbersIn(`${subject}\n${text}`, side), ...placesIn(text, side)];
