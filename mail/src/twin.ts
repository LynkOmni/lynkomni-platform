/** Addresses made to be mistaken for another: one letter changed (paypa1), a letter of another alphabet that looks the same, or "rn" for "m". Used for mail that comes in; writing out has its own questions. */
import { domainOf, localOf } from "./address.js";
import { apart } from "./letter.js";
/** Reads xn-- names back into letters. The other direction is done by the machine itself; this one is not offered anywhere. */
export function readable(label: string): string {
  if (!label.startsWith("xn--")) return label; const s = label.slice(4), cut = s.lastIndexOf("-"), out = cut > 0 ? [...s.slice(0, cut)] : []; let n = 128, i = 0, bias = 72;
  for (let p = cut > 0 ? cut + 1 : 0; p < s.length;) { const old = i; let w = 1; for (let k = 36; ; k += 36) { const c = s.charCodeAt(p++), d = c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? c - 22 : -1; if (d < 0) return label; i += d * w; if (i > 1e9) return label; const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (d < t) break; w *= 36 - t; }
    const l = out.length + 1; let e = old === 0 ? Math.floor((i - old) / 700) : Math.floor((i - old) / 2); e += Math.floor(e / l); let k = 0; for (; e > 455; k += 36) e = Math.floor(e / 35); bias = k + Math.floor((36 * e) / (e + 38)); n += Math.floor(i / l); i %= l; if (n > 0x10ffff || (n >= 0xd800 && n < 0xe000)) return label; out.splice(i++, 0, String.fromCodePoint(n)); }
  return out.join("");
}
const SAME: Record<string, string> = { а: "a", ɑ: "a", α: "a", в: "b", ь: "b", с: "c", ԁ: "d", ɗ: "d", е: "e", ё: "e", є: "e", ε: "e", ɡ: "g", һ: "h", і: "l", ї: "l", ı: "l", ι: "l", i: "l", "1": "l", "|": "l", ӏ: "l", ј: "j", к: "k", κ: "k", м: "m", п: "n", η: "n", о: "o", ο: "o", σ: "o", "0": "o", р: "p", ρ: "p", ԛ: "q", г: "r", ѕ: "s", "5": "s", т: "t", τ: "t", υ: "u", ս: "u", ν: "v", ѵ: "v", ԝ: "w", ω: "w", х: "x", χ: "x", у: "y", γ: "y", ᴢ: "z", "2": "z" };
/** How a name looks at a glance. */
export const looks = (name: string): string => [...name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()].map((c) => SAME[c] ?? c).join("").replace(/rn/g, "m").replace(/vv/g, "w").replace(/cl/g, "d");
const shown = (d: string): string => d.split(".").map(readable).join("."), OPEN = /^(gmail|googlemail|outlook|hotmail|live|yahoo|ymail|icloud|me|mac|aol|proton|protonmail|gmx|mail|yandex|qq|163|126)\./;
/** True when `a` could be mistaken for `b`, and is not it. Everyday free mail services are told apart by their whole name, so ymail is never "a false gmail". */
export function twin(a: string, b: string): boolean {
  if (a === b) return false; const x = shown(domainOf(a)), y = shown(domainOf(b)); if (!x || !y) return false;
  if (x === y) { if (!OPEN.test(x)) return false; const p = localOf(a), q = localOf(b); return looks(p) === looks(q) || (q.length >= 6 && apart(p, q) === 1 && !(/\d/.test(p) && /\d/.test(q) && p.replace(/\d/g, "") === q.replace(/\d/g, ""))); }                  // at a company the owner of the domain gives out the names, so only free mail is compared; ama1 and ama2 are two people
  if (Math.abs(x.length - y.length) > 3) return false; if (looks(x) === looks(y)) return true; if (OPEN.test(x) && OPEN.test(y)) return false; const p = x.slice(0, x.lastIndexOf(".")), q = y.slice(0, y.lastIndexOf(".")); return x.length >= 8 && q.length >= 5 && x.slice(p.length) === y.slice(q.length) && apart(looks(p), looks(q)) === 1;
}

/** The first of these addresses that `from` could be mistaken for. Outside the free mail services only the name of the house counts, so each house is looked at once, however many people of it one knows. */
export function twinAmong(from: string, known: Iterable<string>): string {
  const mine = domainOf(from), open = OPEN.test(mine), seen = new Set<string>(); for (const a of known) { const d = domainOf(a); if (!open || d !== mine) { if (d === mine && !open || seen.has(d)) continue; seen.add(d); } if (twin(from, a)) return a; } return "";
}
