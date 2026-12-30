/** The second look at an email from a stranger: signs of a trick in how it is made, and words this mailbox has seen before in what its owner called spam or good. All of it stays in the mailbox: nothing is sent to an outside service, nobody reads along,
 * and what one customer reports never changes another's mail. One sign alone never decides, and people one knows are never judged. */
import { lower } from "./bytes.js";
import { asciiDomain, domainOf, plain, type Person } from "./address.js";
import { plainText } from "./clean.js";
export type Sign = "false_link" | "number_link" | "only_picture" | "shouting" | "no_proof" | "not_to_you" | "other_name" | "answer_elsewhere" | "words";
export interface Made { html: string; words: string; subject: string; from: Person; replyTo: Person[] }
export const PLACE = /^(?:https?:\/\/)?((?:[\p{L}\p{N}-]{1,63}\.)+\p{L}{2,24})(?=[/:?#\s]|$)/iu, FREE_MAIL = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "ymail.com", "icloud.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "gmx.de", "mail.com", "mail.ru", "yandex.ru", "yandex.com", "qq.com", "163.com", "126.com", "zohomail.com"]);
/** The last two or three names of a place, so www.shop.example and mail.shop.example count as one. */
const home = (d: string): string => { const p = d.toLowerCase().split("."); return p.slice(p.length > 2 && p[p.length - 1]!.length === 2 && /^(com?|net|org|gov|gob|gouv|edu|ac|or|ne|go|nom|mil|asso|info|biz|sch|ltd|plc)$/.test(p[p.length - 2]!) ? -3 : -2).join("."); };
/** What the email itself shows, worked out once when it arrives. Reads each piece of the page once, however long or broken it is. */
export function signsOf(m: Made): Sign[] {
  const out = new Set<Sign>(), html = m.html.slice(0, 1_000_000), low = lower(html); let i = 0, n = 0;
  while (n++ < 300 && (i = low.indexOf("<a", i)) >= 0) {
    if (!/[\s/]/.test(low[i + 2] ?? "")) { i += 2; continue; } const gt = low.indexOf(">", i); if (gt < 0) break; const tag = html.slice(i, Math.min(gt, i + 4000)), end = low.indexOf("</a", gt), href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag); i = gt; if (!href) continue;
    let to: URL; try { to = new URL((href[1] ?? href[2] ?? href[3] ?? "").replace(/&amp;/gi, "&").trim()); } catch { continue; } if (!/^https?:$/.test(to.protocol)) continue; if (/^(\d{1,3}\.){3}\d{1,3}$|^\[/.test(to.hostname)) out.add("number_link");
    const said = end > gt && end - gt < 2000 ? PLACE.exec(plainText(html.slice(gt + 1, end).replace(/<[^<>]*>/g, " ")).trim())?.[1] : undefined; if (said && home(asciiDomain(said)) !== home(to.hostname)) out.add("false_link");
  }
  if (/<img[\s/]/.test(low) && m.words.replace(/\s+/g, "").length < 40) out.add("only_picture");
  const big = m.subject.replace(/[^\p{Lu}\p{Ll}]/gu, ""); if ((big.length >= 10 && big.replace(/\p{Ll}/gu, "").length / big.length > 0.8) || /[!?]{3}|[$€£]{2}/.test(m.subject)) out.add("shouting");
  const inName = /[^\s<>"'(),;:@]+@[^\s<>"'(),;:@]+\.[a-z]{2,}/i.exec(m.from.name)?.[0]; if (inName && home(domainOf(plain(inName) || inName)) !== home(domainOf(m.from.address))) out.add("other_name");
  const back = domainOf(m.replyTo[0]?.address ?? ""); if (back && FREE_MAIL.has(back) && home(back) !== home(domainOf(m.from.address))) out.add("answer_elsewhere"); return [...out];
}
const WEIGHT: Record<Sign, number> = { false_link: 2, number_link: 2.5, only_picture: 1.5, shouting: 1, no_proof: 1.5, not_to_you: 1, other_name: 2.5, answer_elsewhere: 1.5, words: 0 };
/** From here on it goes to spam. Never one sign alone: the heaviest weighs less than this. */
export const ENOUGH = 4;
/** `learned` is what the words say, from -4 (like good mail) to 4 (like spam). */
export function weigh(signs: Sign[], learned: number): { spam: boolean; signs: Sign[] } { const n = signs.reduce((s, x) => s + WEIGHT[x], 0) + learned; return { spam: n >= ENOUGH || learned >= 3.5, signs: [...signs, ...(learned >= 1 ? ["words" as const] : [])] }; }
/** The words an email is remembered by: each once, at most 400, with pairs of signs in languages that write without spaces. Numbers and addresses are left out, so what is kept says nothing about a person. */
export function marksOf(subject: string, words: string): string[] {
  const out = new Set<string>(), take = (text: string, front: string): void => { for (const m of text.normalize("NFKC").toLocaleLowerCase().matchAll(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]+|[\p{L}\p{M}]{3,24}/gu)) { if (out.size >= 400) return; const w = m[0]; if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u.test(w)) { const c = [...w]; for (let k = 0; k + 1 < c.length && out.size < 400; k++) out.add(front + c[k]! + c[k + 1]!); } else out.add(front + w); } };
  take(subject.slice(0, 500), "s:"); take(words.slice(0, 20_000).replace(/\S+@\S+|https?:\S+/g, " "), ""); return [...out];
}
/** How much the words look like spam (above 0) or good mail (below 0). It keeps quiet until it has seen enough of both. */
export function like(seen: { bad: number; good: number }[], bad: number, good: number): number {
  if (bad < 5 || good < 5) return 0; const odds = seen.filter((w) => w.bad + w.good >= 2).map((w) => { const n = w.bad + w.good, p = (w.bad / bad) / (w.bad / bad + w.good / good), f = (0.5 + n * p) / (1 + n); return Math.log(f / (1 - f)); }).sort((a, b) => Math.abs(b) - Math.abs(a)).slice(0, 15); if (odds.length < 3) return 0; const s = odds.reduce((x, y) => x + y, 0) / 2.5; return Math.max(-4, Math.min(4, s));
}
