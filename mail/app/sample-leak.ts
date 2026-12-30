/** Stop leaks in the made-up mail: a short look for the plainest signs, so that writing, trying and the settings can be seen. The real look is in the engine. */
import type { Answer } from "./door.js"; import type { LeakDo, LeakFound, LeakRules } from "../src/leaks.js";
export const LEAKY: { rules: LeakRules } = { rules: { on: true, does: { cards: "check", ids: "check", banks: "ask", keys: "stop", secret: "check", lists: "ask", words: "check", closed: "off" }, words: ["Project Heron"], who: ["kofi"], fine: ["harbour-office.example"], inside: false } };
const ORDER: LeakDo[] = ["off", "ask", "check", "stop"];
export function sampleFinds(text: string, files: string[]): { found: LeakFound[]; does: Exclude<LeakDo, "off"> | "" } {
  const r = LEAKY.rules, out: LeakFound[] = [], add = (what: LeakFound["what"], said: string, where = "", n = 1): void => { if (r.does[what] !== "off") out.push({ what, said, where, n }); }, luhn = (s: string): boolean => [...s].reverse().reduce((t, c, i) => t + (i % 2 ? (Number(c) * 2 > 9 ? Number(c) * 2 - 9 : Number(c) * 2) : Number(c)), 0) % 10 === 0;
  const cards = [...text.matchAll(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g)].map((m) => m[0].replace(/\D/g, "")).filter(luhn); if (cards.length) add("cards", cards.slice(0, 3).map((c) => `…${c.slice(-4)}`).join(", "), "", cards.length);
  const bank = /\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){2,7}(?: ?[A-Z\d]{1,3})?\b/.exec(text); if (bank) add("banks", `…${bank[0].replace(/ /g, "").slice(-4)}`); const key = /\bpass(?:word|phrase)\s*[:=]\s*(\S{6,})/i.exec(text); if (key) add("keys", `…${key[1]!.slice(-2)}`);
  for (const w of r.words) if (text.toLowerCase().includes(w.toLowerCase())) add("words", w); for (const f of files) if (/secret|confidential/i.test(f)) add("secret", "", f); else if (/\.(pem|key|p12|kdbx)$/i.test(f)) add("keys", "", f);
  out.sort((a, b) => ORDER.indexOf(r.does[b.what]) - ORDER.indexOf(r.does[a.what])); return { found: out, does: out.length ? r.does[out[0]!.what] as "ask" : "" };
}
export function sampleLeak(): (name: string, a: Record<string, unknown>) => Answer | null {
  const day = Math.floor(Date.now() / 86_400_000), days = [{ day: day - 2, what: "cards", did: "check", n: 3 }, { day: day - 6, what: "keys", did: "stop", n: 1 }, { day: day - 9, what: "banks", did: "ask", n: 12 }, { day: day - 20, what: "words", did: "check", n: 2 }];
  return (name, a) => { switch (name) {
    case "run.leaks": return { v: structuredClone({ rules: LEAKY.rules, sees: true, days }) }; case "run.leaks.set": LEAKY.rules = structuredClone(a["rules"] as LeakRules); return { v: null };
    case "run.leaks.try": return { v: sampleFinds(String(a["text"] ?? ""), a["name"] ? [String(a["name"])] : []) }; default: return null;
  } };
}
