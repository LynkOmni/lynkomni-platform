/** Stop leaks: looks into an email before it leaves the company, into its words and into every file, also into files packed inside files. It finds card numbers, numbers of identity papers, keys and passwords, papers that call themselves secret, long lists of people and the
 * company's own words. A number only counts when it checks itself or stands beside a word that names it, so an order number stays an order number. What it found is kept as a few signs, never as the number. */
import { BESIDE, NUMBERS, type Num } from "./identity.generated.js";
import { charsetText, latin } from "./bytes.js";
import { mustBe as need } from "./deeds.js";
import { addressesIn, type Letter } from "./letter.js"; import { htmlWords, readMail, unescapeHtml } from "./mime.js";
import { asciiDomain, domainOf, isAddress, plain } from "./address.js";
import { readUpTo } from "./outside.js";
import { Packed, seeInto } from "./see.js";

export const LEAKS = ["cards", "ids", "banks", "keys", "secret", "lists", "words", "closed"] as const; export type Leak = (typeof LEAKS)[number];
/** What happens then: nothing, the writer is asked, somebody looks at it first, or it stays here. */
export const LEAK_DOES = ["off", "ask", "check", "stop"] as const; export type LeakDo = (typeof LEAK_DOES)[number];
export interface LeakRules { on: boolean; does: Record<Leak, LeakDo>; /** The company's own words: the name of a plan, a customer, a project. */ words: string[]; /** Whoever of these people looks; nobody: the owners of the mail. */ who: string[]; /** Domains and addresses outside where such things may go. */ fine: string[]; /** Also between colleagues. */ inside: boolean }
export const LEAK_START: LeakRules = { on: false, does: { cards: "check", ids: "check", banks: "ask", keys: "stop", secret: "check", lists: "ask", words: "check", closed: "off" }, words: [], who: [], fine: [], inside: false };
export interface LeakFound { what: Leak; /** The file, with the way into it when it is packed; empty: the words of the email. */ where: string; /** A few signs of it, never the whole. */ said: string; n: number }
/** What was found in one version of a letter, so nothing is read twice. */
export interface LeakSeen { v: number; rules: string; found: LeakFound[]; does: Exclude<LeakDo, "off"> | "" }
/** Reads the words in a picture; nothing when it can't. */
export type Eyes = (p: { bytes: Uint8Array; type: string }) => Promise<string | null>;

export function leakRules(x: LeakRules, now: LeakRules = LEAK_START): LeakRules {
  const does = { ...now.does }; for (const k of LEAKS) { const d = x.does?.[k]; if (d !== undefined) { need(LEAK_DOES.includes(d), "asked_wrong", "does"); does[k] = d; } }
  need(Array.isArray(x.words) && Array.isArray(x.fine) && Array.isArray(x.who), "asked_wrong", "words"); const words = [...new Set(x.words.map((w) => String(w).replace(/\s+/g, " ").trim()).filter(Boolean))]; need(words.length <= 500 && words.every((w) => w.length >= 3 && w.length <= 100), "leak_word", words.find((w) => w.length < 3 || w.length > 100) ?? "");
  const fine = [...new Set(x.fine.map((f) => String(f).trim()).filter(Boolean).map((f) => { const a = f.includes("@") && !f.startsWith("@") ? plain(f) : asciiDomain(f.replace(/^(https?:\/\/)?(www\.)?@?/i, "").split("/")[0]!); need(a && (a.includes("@") ? isAddress(a) : isAddress(`x@${a}`)), "address_wrong", f); return a; }))]; need(fine.length <= 500, "rules_full");
  return { on: x.on === true, does, words, who: [...new Set(x.who.map(String))].slice(0, 20), fine, inside: x.inside === true };
}
/** Does this email concern the rules at all? Not when everybody it goes to is a colleague or somebody the company named. */
export function leakMatters(r: LeakRules, to: string[], ours: string[]): boolean { const own = new Set(ours.map(asciiDomain)); return r.on && LEAKS.some((k) => r.does[k] !== "off") && to.some((a) => { const d = domainOf(a); return own.has(d) ? r.inside : !r.fine.some((f) => f === a || f === d || !f.includes("@") && d.endsWith(`.${f}`)); }); }
export const worst = (l: LeakFound[], r: LeakRules): LeakSeen["does"] => l.reduce<LeakSeen["does"]>((w, f) => { const d = r.does[f.what]; return d !== "off" && LEAK_DOES.indexOf(d) > LEAK_DOES.indexOf(w || "off") ? d : w; }, "");

// ---- numbers that check themselves
const DIGIT = (s: string): number[] => [...s].map(Number);
export function luhn(s: string): boolean { let t = 0; for (let i = s.length - 1, k = 0; i >= 0; i--, k++) { let d = s.charCodeAt(i) - 48; if (k % 2) { d *= 2; if (d > 9) d -= 9; } t += d; } return t % 10 === 0; }
const between = (s: string, n: number, a: number, z: number): boolean => { const x = Number(s.slice(0, n)); return x >= a && x <= z; };
/** A card number: the beginning and the length some card has, and the last sign fits the others. */
export function isCard(s: string): boolean {
  const n = s.length; if (!/^\d{13,19}$/.test(s) || /^(\d)\1+$/.test(s) || !luhn(s)) return false; const sixteen = n === 16;
  return s[0] === "4" && (n === 13 || sixteen || n === 19) || sixteen && (between(s, 2, 51, 55) || between(s, 4, 2221, 2720) || between(s, 4, 2200, 2204) || between(s, 4, 9792, 9792) || between(s, 2, 81, 82)) || n === 15 && (between(s, 2, 34, 34) || between(s, 2, 37, 37)) || n >= 16 && (between(s, 4, 6011, 6011) || between(s, 3, 644, 659) || between(s, 4, 3528, 3589) || between(s, 2, 62, 62) || between(s, 4, 5060, 5061) || between(s, 2, 60, 60)) || n === 14 && (between(s, 3, 300, 305) || between(s, 2, 36, 36) || between(s, 2, 38, 39)) || sixteen && (between(s, 2, 50, 50) || between(s, 2, 56, 58) || between(s, 2, 63, 63) || between(s, 2, 67, 67));
}
export function isIban(s: string): boolean { if (!/^[A-Z]{2}\d{2}[A-Z\d]{11,30}$/.test(s)) return false; let r = 0; for (const c of s.slice(4) + s.slice(0, 4)) { const v = c <= "9" ? c : String(c.charCodeAt(0) - 55); r = Number(`${r}${v}`) % 97; } return r === 1; }
const V_D = ["0123456789", "1234067895", "2340178956", "3401289567", "4012395678", "5987604321", "6598710432", "7659821043", "8765932104", "9876543210"], V_P = ["0123456789", "1576283094", "5803796142", "8916043527", "9453126870", "4286573901", "2793806415", "7046913258"];
const verhoeff = (s: string): boolean => { let c = 0; [...s].reverse().forEach((x, i) => { c = Number(V_D[c]![Number(V_P[i % 8]![Number(x)]!)]!); }); return c === 0; };
const ODD = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
const mod97 = (s: string): number => { let r = 0; for (const c of s) r = (r * 10 + Number(c)) % 97; return r; };
const WAYS: Record<string, (s: string) => boolean> = {
  luhn, luhn10: (s) => luhn(s.slice(-10)), verhoeff,
  odd_even: (s) => { let t = 0; for (let i = 0; i < 15; i++) { const c = s.charCodeAt(i), v = c < 58 ? c - 48 : c - 65; t += i % 2 ? v : ODD[v]!; } return s[15] === String.fromCharCode(65 + t % 26); },
  keep97: (s) => { const b = s.slice(0, 13).replace("2A", "19").replace("2B", "18"); return 97 - mod97(b) === Number(s.slice(13)); },
  keep97b: (s) => { const b = s.slice(0, 9), k = Number(s.slice(9)); return 97 - mod97(b) === k || 97 - mod97(`2${b}`) === k; },
  iso11_10: (s) => { let p = 10; for (let i = 0; i < 10; i++) { let x = (Number(s[i]) + p) % 10; if (!x) x = 10; p = x * 2 % 11; } return (11 - p) % 10 === Number(s[10]); },
  tail23: (s) => { const t = DIGIT(s.slice(0, 7)).reduce((a, d, i) => a + d * (8 - i), 0) + (s[8] ? (s.charCodeAt(8) - 64) * 9 : 0); return "WABCDEFGHIJKLMNOPQRSTUV"[t % 23] === s[7]; },
  nric: (s) => { const t = DIGIT(s.slice(1, 8)).reduce((a, d, i) => a + d * [2, 7, 6, 5, 4, 3, 2][i]!, s[0] === "T" ? 4 : 0); return "JZIHGFEDCBA"[t % 11] === s[8]; },
  hkid: (s) => { const b = s.slice(0, -1).padStart(8, " "); let t = 0; [...b].forEach((c, i) => { t += (c === " " ? 36 : c <= "9" ? Number(c) : c.charCodeAt(0) - 55) * (9 - i); }); return "0A987654321"[t % 11] === s.at(-1); },
  letters36: (s) => { const v = "ABCDEFGHJKLMNPQRSTUVXYWZIO".indexOf(s[0]!) + 10, d = DIGIT(s.slice(1)); return (Math.floor(v / 10) + v % 10 * 9 + d.reduce((a, x, i) => a + x * (i === 8 ? 1 : 8 - i), 0)) % 10 === 0; },
  sum101: (s) => DIGIT(s.slice(0, 9)).reduce((a, d, i) => a + d * (9 - i), 0) % 101 % 100 === Number(s.slice(9)),
};
/** Is it a day of the calendar? Some papers add 20, 40, 50 or 70 to a part of it. */
function dayIn(s: string, at: number, how: string): boolean {
  const p = (at < 0 ? s.slice(at) : s.slice(at)).slice(0, how.length), of = (k: string): number => Number([...how].map((c, i) => c === k ? p[i] : "").join("")); let d = of("D"), m = of("M"); if (d > 60) d -= 60; if (d > 40) d -= 40; for (const x of [80, 70, 50, 40, 20]) if (m > x) { m -= x; break; } return d >= 1 && d <= 31 && m >= 1 && m <= 12 && (m !== 2 || d <= 29);
}
function fits(n: Num, raw: string): boolean {
  const s = raw.replace(/[^A-Z\d]/g, "");
  if (n.digits && (s.match(/\d/g)?.length ?? 0) < n.digits || /^(\d)\1+$/.test(s)) return false; if (n.date && !dayIn(s, n.date[0], n.date[1])) return false;
  if (!n.check) return true; const last = n.check.length; return n.check.every((c, k) => {
    if (c.way) return WAYS[c.way]!(s); if (c.rest) { let b = s.slice(0, -1); for (const [x, y] of Object.entries(c.as ?? {})) if (b.startsWith(x)) b = y + b.slice(1); return c.is![Number(b.replace(/\D/g, "")) % c.rest] === s.at(-1); }
    const at = s.length - last + k, t = c.w!.reduce((a, w, i) => a + w * Number(s[i]), 0); return c.is![((t % c.mod!) + c.mod!) % c.mod!] === s[at];
  });
}

// ---- words beside a number
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), LETTERED = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{N}]/u;
const oneOf = (l: readonly string[]): string => { const by = [...l].sort((a, b) => b.length - a.length), alone = by.filter((w) => LETTERED.test(w)).map((w) => esc(w).replace(/ /g, "\\s+")), free = by.filter((w) => !LETTERED.test(w)).map(esc); return [alone.length ? `(?<![\\p{L}\\p{N}])(?:${alone.join("|")})(?![\\p{L}\\p{N}])` : "", ...free].filter(Boolean).join("|"); };
const rx = new Map<string, RegExp>(), words = (k: keyof typeof BESIDE, flags = "iu"): RegExp => { const at = `${k}/${flags}`, had = rx.get(at); if (had) { had.lastIndex = 0; return had; } const r = new RegExp(oneOf(BESIDE[k]), flags); rx.set(at, r); return r; };
/** `~` in a shape is a space, a dot, a dash, a stroke or nothing. */
const shapes = NUMBERS.map((n) => ({ n, re: new RegExp(`(?<![A-Z\\d])(?<!\\d[.-])${n.shape.replace(/~\??/g, "[ .\\-/]?")}(?![A-Z\\d])(?![.-]\\d)`, "g") }));
const made = (at: string, how: () => string): RegExp => { let r = rx.get(at); if (!r) rx.set(at, r = new RegExp(how(), "iu")); return r; }, signs = (): string => BESIDE.number.map(esc).sort((a, b) => b.length - a.length).join("|");
/** "Passport number: " and then the number; "order " and then the number; and a word a few words before it in the same sentence. */
const named = (before: string): boolean => made("named", () => `(?:${oneOf(BESIDE.id)})[^\\S\\n]*(?:(?:${signs()})[^\\S\\n]*){1,4}$`).test(before), another = (before: string): boolean => made("another", () => `(?:${oneOf(BESIDE.other)})[^\\S\\n]*(?:(?:${signs()})[^\\S\\n]*){0,4}$`).test(before);
const spoken = (before: string, after: string): boolean => made("spoken", () => `(?:${oneOf(BESIDE.id)})[^\\n.,;!?+\\d]{0,30}$`).test(before) || made("after", () => `^[^\\S\\n]?[(-]?[^\\S\\n]?(?:${oneOf(BESIDE.id)})`).test(after);
/** The line it stands in, and the one before, near the number. */
const beside = (t: string, at: number, end: number): string => t.slice(Math.max(0, at - 60), at) + " \u0001 " + t.slice(end, end + 30).split("\n")[0]!;
const hide = (s: string): string => { const x = s.replace(/[^\p{L}\p{N}]/gu, ""); return x.length > 8 ? `…${x.slice(-4)}` : `…${x.slice(-2)}`; };
/** Every kind of digit and space people and machines write, as the plain ones; signs nobody sees are taken out. */
const evened = (s: string): string => s.replace(/[\u00ad\u200b-\u200f\u2060-\u2064\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ").replace(/[\u2010-\u2015\u2212\ufe63\uff0d]/g, "-").replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/(?![0-9])\p{Nd}/gu, (c) => { let z = c.codePointAt(0)!, n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) { z--; n++; } return String(n); });

const KEYS = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----|\b(?:AKIA|ASIA)[A-Z\d]{16}\b|\bgh[pousr]_[A-Za-z\d]{36,}\b|\bgithub_pat_\w{50,}|\bglpat-[\w-]{20,}|\b[sr]k_live_[A-Za-z\d]{16,}|\bxox[abpr]-[\dA-Za-z-]{20,}|\bAIza[\w-]{35}\b|\bSG\.[\w-]{20,}\.[\w-]{30,}|\bPuTTY-User-Key-File-\d|"private_key"\s*:\s*"/g;
const KEY_FILE = /\.(pfx|p12|kdbx?|ppk|jks|keystore|1pif|agilekeychain|ovpn)$/i;
const CARD_AT = new RegExp(String.raw`(?<!\d)(?<!\d[.,])(?<!\d{4}[ -])(?<![A-Z]{2}\d{2}[ -]?)(?:\d{13,19}|\d{4}([ .\-_/]{1,3})\d{4}\1\d{4}\1\d{4}(?:\1\d{3})?|\d{4}([ .\-_/]{1,3})\d{6}\2\d{4,5}|(?:\d ){12,18}\d)(?!\d)(?![ -]\d{4}(?!\d))`, "g");
const PASS_LINE = /(?<![A-Z\d<])([A-Z\d<]{9})(\d)[A-Z<]{3}(\d{6})(\d)[MFX<](\d{6})(\d)[A-Z\d<]{14}[\d<]\d(?![A-Z\d<])/g, CARD_LINE = /(?<![A-Z\d<])[IAC][A-Z\d<][A-Z<]{3}([A-Z\d<]{9})(\d)[A-Z\d<]{15}(?![A-Z\d<])/g;
const machine = (s: string, k: string): boolean => [...s].reduce((t, c, i) => t + (c === "<" ? 0 : c <= "9" ? Number(c) : c.charCodeAt(0) - 55) * [7, 3, 1][i % 3]!, 0) % 10 === Number(k);
const LIST = 100, SEVERAL = 5;

/** What one text holds. */
export function leaksIn(text: string, own: string[] = [], /** Words of the email itself: a footer that calls every email confidential says nothing. */ letter = false): Omit<LeakFound, "where">[] {
  const t = evened(text), T = t.toUpperCase(), out: Omit<LeakFound, "where">[] = [], add = (what: Leak, l: Iterable<string>, show: (s: string) => string = hide): void => { const s = new Set(l); if (s.size) out.push({ what, said: [...s].slice(0, 3).map(show).join(", "), n: s.size }); };
  // cards
  const cards = new Set<string>(), bare: { s: string; ok: boolean; sure: boolean }[] = [], low = t.toLocaleLowerCase(); for (const m of t.matchAll(CARD_AT)) {
    const s = m[0].replace(/\D/g, ""), ok = isCard(s) && !another(low.slice(Math.max(0, m.index - 40), m.index)); if (/\D/.test(m[0])) { if (ok) cards.add(s); } else if (bare.length < 200_000) bare.push({ s, ok, sure: ok && words("card").test(beside(low, m.index, m.index + m[0].length)) });
  }
  const good = bare.filter((b) => b.ok), trust = bare.length < SEVERAL || good.length >= bare.length * 0.6; for (const b of good) if (trust || b.sure) cards.add(b.s); add("cards", cards);
  // identity papers
  const ids = new Set<string>(), near = words("id"), inAll = near.test(low); for (const { n, re } of shapes) {
    if (n.near && !inAll) continue; const loose = new Set<string>(); let seen = 0; re.lastIndex = 0; for (const m of T.matchAll(re)) {
      if (++seen > 100_000) break; const end = m.index + m[0].length; if (cards.has(m[0].replace(/\D/g, "")) || !fits(n, m[0])) continue; if (n.near) { if (named(low.slice(Math.max(0, m.index - 60), m.index))) ids.add(m[0].replace(/[^A-Z\d]/g, "")); continue; }
      if (n.alone || inAll && spoken(low.slice(Math.max(0, m.index - 60), m.index), low.slice(end, end + 30))) ids.add(m[0].replace(/[^A-Z\d]/g, "")); else if (inAll) loose.add(m[0].replace(/[^A-Z\d]/g, ""));
    } if (n.check && loose.size >= SEVERAL && loose.size >= seen * 0.6) for (const x of loose) ids.add(x);
  }
  if (inAll) for (const x of columns(t)) ids.add(x);
  for (const m of T.matchAll(PASS_LINE)) if (machine(m[1]!, m[2]!) && machine(m[3]!, m[4]!) && machine(m[5]!, m[6]!)) ids.add(m[1]!.replace(/</g, "")); for (const m of T.matchAll(CARD_LINE)) if (/\d/.test(m[1]!) && machine(m[1]!, m[2]!) && /^[IAC]/.test(m[0])) { const after = T.slice(m.index + 30, m.index + 70); if (/^\s*\d{6}\d[MFX<]\d{6}\d/.test(after)) ids.add(m[1]!.replace(/</g, "")); } add("ids", ids);
  // accounts: one stands on every bill, several are a list
  const banks = new Set<string>(); for (const m of T.matchAll(/(?<![A-Z\d])[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){2,7}(?: ?[A-Z\d]{1,3})?(?![A-Z\d])/g)) { let s = m[0].replace(/ /g, ""); for (; s.length >= 15 && !isIban(s); s = s.slice(0, -1)); if (s.length >= 15) banks.add(s); } if (banks.size >= SEVERAL) add("banks", banks);
  add("keys", [...t.matchAll(KEYS)].map((m) => m[0]), (s) => s.startsWith("-----") ? s.replace(/-/g, "").replace("BEGIN ", "").trim().toLowerCase() : `${s.slice(0, 4)}…`);
  if (!letter) { const said = new Set<string>(), r = words("secret"); for (const line of t.slice(0, 400_000).split("\n")) { const s = line.trim(); if (s.length < 4 || s.length > 90) continue; const m = r.exec(s); if (m && m[0].length >= s.length * 0.4) said.add(m[0].toLocaleLowerCase()); if (said.size > 5) break; } add("secret", said, (s) => s); }
  const people = new Set<string>(); for (const m of low.matchAll(/[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){1,4}/gu)) { people.add(m[0]); if (people.size > 100_000) break; } if (people.size >= LIST) out.push({ what: "lists", said: "", n: people.size });
  const mine = own.filter((w) => new RegExp(oneOf([w]), "iu").test(t)); add("words", mine, (s) => s); return out;
}
/** A table whose heading names an identity paper: the column under it. */
function columns(t: string): string[] {
  const rows = t.split("\n").slice(0, 20_000), out: string[] = []; for (const by of ["\t", ";", ",", "|"]) for (let h = 0; h < Math.min(rows.length, 30); h++) {
    const head = rows[h]!.split(by); if (head.length < 2 || head.length > 200 || head.some((c) => c.length > 60 || /\d{2}/.test(c))) continue; const at = head.flatMap((c, i) => c.length <= 60 && words("id").test(c) && !/\d{4}/.test(c) ? [i] : []); if (!at.length) continue; let n = 0; const got: string[] = [];
    for (const r of rows.slice(h + 1)) { const c = r.split(by); if (Math.abs(c.length - head.length) > (by === "," ? 0 : 1)) break; for (const i of at) { const v = (c[i] ?? "").replace(/["'\s.\-/]/g, "").toUpperCase(); if (!v) continue; n++; if (/^[A-Z\d]{6,20}$/.test(v) && (v.match(/\d/g)?.length ?? 0) >= 5) got.push(v); } } if (got.length && got.length >= n * 0.6) { out.push(...got); return out; }
  } return out;
}

// ---- into the files
const DEEP = 4, FILES = 300, MOST = 24 * 1024 * 1024, PICTURES = 12;
const inPlace = (a: string, b: string): string => a ? `${a} / ${b}` : b;
/** The words of an XML part, a line for every paragraph, a tab for every cell. */
const xmlWords = (x: string): string => unescapeHtml(x.replace(/<\/(?:\w+:)?(?:p|h|si|row|table-row|tr|comment|sst)>|<(?:\w+:)?(?:br|cr|line-break)\b[^>]*>/g, "\n").replace(/<\/(?:\w+:)?(?:c|tc|table-cell)>|<(?:\w+:)?(?:tab|s)\/>/g, "\t").replace(/<[^>]*>/g, ""));
/** What kinds of archive there are that nobody can open here. */
const SHUT = /^(Rar!|7z\xbc\xaf|\xfd7zXZ|BZh|MSCF|LZIP|\x28\xb5\x2f\xfd)/;
interface Look { texts: { where: string; t: string }[]; closed: string[]; pictures: { where: string; bytes: Uint8Array; type: string }[]; keys: string[]; left: { files: number; bytes: number } }
async function into(l: Look, b: Uint8Array, name: string, type: string, where: string, deep: number): Promise<void> {
  if (l.left.files-- <= 0 || l.left.bytes <= 0) return; l.left.bytes -= b.length; const head = latin(b, 0, 16), text = (t: string): void => { if (t.trim()) l.texts.push({ where, t }); }; if (KEY_FILE.test(name)) l.keys.push(where); const shut = (): void => { l.closed.push(where); };
  if (/^(\x89PNG|\xff\xd8|GIF8|RIFF....WEBP|II\*\0|MM\0\*)/s.test(head)) { if (b.length > 8000) l.pictures.push({ where, bytes: b, type: head.startsWith("\x89") ? "image/png" : head.startsWith("\xff") ? "image/jpeg" : head.startsWith("GIF") ? "image/gif" : head.startsWith("RIFF") ? "image/webp" : "image/tiff" }); return; }
  if (/^\x00\x00\x00.ftyp/s.test(head) || /^(ID3|OggS|fLaC|\xff\xfb|\x1aE\xdf\xa3)/.test(head) || /^(audio|video|font)\//.test(type)) return; if (SHUT.test(head)) return shut();
  if (latin(b, 0, 1024).includes("%PDF-")) { const s = await seeInto(b, name, type, 3_000_000); if (s.kind === "locked") return shut(); text(s.blocks.map((x) => x.t === "table" ? x.rows.map((r) => r.join("\t")).join("\n") : x.s).join("\n")); if (!s.blocks.length || s.pages <= 20) for (const p of photos(b)) l.pictures.push({ where, bytes: p, type: "image/jpeg" }); return; }
  if (head.startsWith("PK\x03\x04")) {
    if (deep >= DEEP) return shut(); let z: Packed; try { z = new Packed(b); } catch { return shut(); } const names = z.names(), office = names.some((n) => /^(\[Content_Types\]\.xml|mimetype)$/.test(n)); if (z.locked && office) return shut(); let all = "";
    for (const n of names) {
      if (n.endsWith("/") || l.left.files <= 0) continue; const media = /\.(png|jpe?g|gif|webp|tiff?|emf|wmf|bin|ttf|odttf|rels)$/i.test(n); if (office && media && !/\.(png|jpe?g|gif|webp)$/i.test(n) && !/embeddings\//.test(n)) continue; let c: Uint8Array | null; try { c = await z.bytes(n); } catch { shut(); break; } if (!c) { shut(); continue; } if (!c.length) continue;
      if (office && /\.xml$/i.test(n)) { if (/(^|\/)(theme|styles|settings|webSettings|fontTable|numbering|calcChain)\d*\.xml$|^\[Content/i.test(n)) continue; const x = charsetText(c, "utf-8"); for (const m of x.matchAll(/MSIP_Label_[^"]+_Name"[^>]*>\s*<[^>]*>([^<]{1,80})</g)) all += `\n${unescapeHtml(m[1]!)}\n`; all += `\n${xmlWords(x)}\n`; } else await into(l, c, n.split("/").pop()!, "", office ? where : inPlace(where, n), deep + 1);
    } text(all); return;
  }
  if (b[0] === 0x1f && b[1] === 0x8b) { if (deep >= DEEP) return shut(); let c: Uint8Array; try { c = await readUpTo(new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("gzip")) as ReadableStream<Uint8Array>, Math.min(MOST, l.left.bytes)); } catch { return shut(); } return into(l, c, name.replace(/\.t?gz$/i, (x) => /^\.tgz$/i.test(x) ? ".tar" : ""), "", where, deep + 1); }
  if (b.length > 512 && latin(b, 257, 262) === "ustar") { for (let i = 0; i + 512 <= b.length && l.left.files > 0;) { const n = latin(b, i, i + 100).split("\0")[0]!, size = parseInt(latin(b, i + 124, i + 136).replace(/[^0-7]/g, "") || "0", 8); if (!n) break; if (/[0\0]/.test(String.fromCharCode(b[i + 156]!)) && size) await into(l, b.subarray(i + 512, i + 512 + size), n.split("/").pop()!, "", inPlace(where, n), deep + 1); i += 512 + Math.ceil(size / 512) * 512; } return; }
  if (/^message\/rfc822/.test(type) || /\.eml$/i.test(name)) { if (deep >= DEEP) return shut(); const m = readMail(b); text(`${m.text}\n${htmlWords(m.html)}`); for (const f of m.files) await into(l, f.bytes, f.name, f.type, inPlace(where, f.name || "-"), deep + 1); return; }
  if (head.startsWith("\xd0\xcf\x11\xe0")) { if (latin(b).includes("E\0n\0c\0r\0y\0p\0t\0e\0d\0P\0a\0c\0k\0a\0g\0e")) return shut(); text(`${runs(latin(b))}\n${runs(charsetText(b.subarray(0, b.length & ~1), "utf-16le"))}\n${runs(charsetText(b.subarray(1, 1 + ((b.length - 1) & ~1)), "utf-16le"))}`); return; }       // the old office kinds: the words lie in them in one of two ways
  if (/^\{\\rtf/.test(head)) { text(latin(b).replace(/\\'([0-9a-f]{2})/gi, (_x, h: string) => charsetText(new Uint8Array([parseInt(h, 16)]), "windows-1252")).replace(/\\u(-?\d+)\s?\??/g, (_x, n: string) => String.fromCharCode((Number(n) + 65536) % 65536)).replace(/\\(par|line|row)\b ?/g, "\n").replace(/\\(tab|cell)\b ?/g, "\t").replace(/\\[a-z]+-?\d* ?|[{}]/gi, "")); return; }
  const wide = /^\xff\xfe/.test(head) ? "utf-16le" : /^\xfe\xff/.test(head) ? "utf-16be" : ""; if (!wide && b.subarray(0, 4096).includes(0)) { text(runs(latin(b))); return; } const s = charsetText(b, wide || "utf-8"), t = !wide && s.includes("\ufffd") ? charsetText(b, "windows-1252") : s; text(/^text\/html|\.html?$/i.test(`${type}${name}`) || /^\s*<(!doctype html|html)/i.test(t.slice(0, 200)) ? htmlWords(t) : t);
}
/** Pieces of readable words in a file nobody knows. */
const runs = (s: string): string => (s.match(/[\x20-\x7e\u00a0-\u024f\t]{6,}/g) ?? []).join("\n").slice(0, MOST);
/** The photos in a scanned paper. */
function photos(b: Uint8Array): Uint8Array[] { const out: Uint8Array[] = []; for (let i = 0; i + 3 < b.length && out.length < PICTURES;) { i = b.indexOf(0xff, i); if (i < 0) break; if (b[i + 1] !== 0xd8 || b[i + 2] !== 0xff) { i++; continue; } let e = i + 3; for (;;) { e = b.indexOf(0xff, e); if (e < 0) { e = b.length; break; } if (b[e + 1] === 0xd9 && /^\s*(endstream)?/.test(latin(b, e + 2, e + 14)) && latin(b, e + 2, e + 14).includes("endst")) { e += 2; break; } e++; } if (e - i > 8000) out.push(b.subarray(i, e)); i = e; } return out; }

/** Everything that may not simply leave, in the words and in every file. `eyes` read a photo of a paper, when there are any. */
export async function findLeaks(l: { subject: string; text: string; html: string; files: { name: string; type: string; inline?: boolean; bytes: () => Promise<Uint8Array | null> }[] }, r: LeakRules, eyes?: Eyes): Promise<LeakFound[]> {
  const on = new Set(LEAKS.filter((k) => r.does[k] !== "off")), all: LeakFound[] = [], take = (where: string, x: Omit<LeakFound, "where">[]): void => { for (const f of x) if (on.has(f.what)) all.push({ ...f, where }); }, own = on.has("words") ? r.words : []; const html = htmlWords(l.html); take("", leaksIn([l.subject, l.text, html === l.text ? "" : html].join("\n"), own, true));
  for (const f of l.files) {
    const b = await f.bytes(); if (!b) continue; const look: Look = { texts: [], closed: [], pictures: [], keys: [], left: { files: FILES, bytes: 200 * 1024 * 1024 } }; try { await into(look, b, f.name, f.type, f.name || "-", 0); } catch { look.closed.push(f.name); }
    if (own.length) { const by = leaksIn(f.name.replace(/[_.-]+/g, " "), own, true).filter((x) => x.what === "words"); take(f.name, by); } for (const x of look.texts) take(x.where, leaksIn(x.t, own)); if (look.keys.length) take(look.keys[0]!, [{ what: "keys", said: "", n: look.keys.length }]); if (look.closed.length) take(look.closed[0]!, [{ what: "closed", said: "", n: new Set(look.closed).size }]);
    if (eyes) for (const p of look.pictures.filter((x) => !f.inline || x.bytes.length > 40_000).slice(0, PICTURES)) { const t = await eyes(p); if (t) take(p.where, leaksIn(t, own)); }
  }
  const one = new Map<string, LeakFound>(); for (const f of all) { const k = `${f.what} ${f.where}`, had = one.get(k); if (!had) one.set(k, { ...f, where: f.where.slice(0, 200), said: f.said.slice(0, 200) }); else { had.n += f.n; } } return [...one.values()].sort((a, b) => LEAK_DOES.indexOf(r.does[b.what]) - LEAK_DOES.indexOf(r.does[a.what])).slice(0, 40);
}

// ---- one letter
const had = new Map<string, LeakFound[]>(), KEPT = 300;
export const linkedIn = (html: string): string[] => [...new Set([...html.matchAll(/#file=([0-9a-f]{32})\./g)].map((m) => m[1]!))].slice(0, 20);
/** Looks into a letter once for every version of it. Null: the rules don't speak about it. A file that goes to thousands is read once. */
export async function leakLook(x: { rules: LeakRules & { at: number }; ours: string[]; letter: Letter; version: number; read: (key: string) => Promise<Uint8Array | null>; eyes?: Eyes; /** The large files behind the links in it. */ linked?: () => Promise<{ name: string; type: string; id: string; bytes: () => Promise<Uint8Array | null> }[]> }): Promise<LeakSeen | null> {
  const { rules, letter: l } = x, stamp = String(rules.at); if (!leakMatters(rules, addressesIn(l), x.ours)) return null; if (l.leak?.v === x.version && l.leak.rules === stamp) return l.leak;
  if (l.full) { const does = rules.does.closed, found: LeakFound[] = does === "off" ? [] : [{ what: "closed", where: "", said: "", n: 1 }]; return { v: x.version, rules: stamp, found, does: found.length && does !== "off" ? does : "" }; }                     // nobody but the reader can look inside
  const quote = l.quote ? `${l.quote.text}\n${htmlWords(l.quote.html)}` : "", found = await findLeaks({ subject: l.subject, text: `${l.text}\n${quote}`, html: l.html, files: [] }, rules);
  const files = [...l.files.map((f) => ({ id: f.key, name: f.name, type: f.type, inline: f.cid !== undefined, bytes: () => x.read(f.key) })), ...(await x.linked?.() ?? []).map((f) => ({ ...f, inline: false }))];
  for (const f of files) { const k = `${f.id} ${f.name} ${stamp} ${x.eyes ? 1 : 0}`; let g = had.get(k); if (!g) { g = await findLeaks({ subject: "", text: "", html: "", files: [f] }, rules, x.eyes); had.set(k, g); if (had.size > KEPT) had.delete(had.keys().next().value!); } found.push(...g); }
  return { v: x.version, rules: stamp, found: found.slice(0, 40), does: worst(found, rules) };
}
export const kindsOf = (l: LeakFound[]): string => [...new Set(l.map((f) => f.what))].sort().join(", ");
/** One day's count, for whoever runs the mail: how often it happened and what became of it. */
export interface LeakDay { day: number; what: Leak; did: "ask" | "check" | "stop"; n: number }
export const LEAK_STEP = ["CREATE TABLE leaks (one INTEGER PRIMARY KEY CHECK (one = 1), at INTEGER NOT NULL, data TEXT NOT NULL)", "CREATE TABLE leaked (day INTEGER NOT NULL, what TEXT NOT NULL, did TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what, did)) WITHOUT ROWID"];
