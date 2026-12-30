/** The name at the top of an email, as a person reads it: the same name in capitals, turned round, with a title, with letters of another alphabet that look the same or with something behind it is still the same name.
 * Used to notice a stranger who signs as somebody here, or as a business one knows. A name with another word in it is another name: Omar Farouk Hassan is not Omar Farouk. */
import { looks } from "./twin.js";
/** Words beside a name that don't make it another one, as `looks` shows them. */
let beside: Set<string> | null = null; const isBeside = (w: string): boolean => (beside ??= new Set("dr mr mrs ms miss mx prof professor eng sir rev herr frau mme monsieur madame señor señora phd mba ceo cfo coo cto director manager president chairman chairwoman chair owner founder boss chief officer executive head directeur direktor finance accounts accounting billing payments hr office desk mobile private personal work new phone via from the of and for admin team ltd limited inc llc gmbh plc corp company co".split(" ").map((x) => looks(x)))).has(w);
/** A name in letters of a script that writes without spaces. */
const DENSE = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{3,12}$/u;
function one(s: string): string {
  const l = s.normalize("NFKC").replace(/\p{Cf}/gu, "").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean); if (l.length === 1 && DENSE.test(l[0]!)) return l[0]!;
  const long = l.filter((w) => !/^\p{L}$/u.test(w)).map(looks)      /* a first letter in the middle says nothing, a number does */, own = long.filter((w) => !isBeside(w)), w = own.length > 1 ? own : long; return w.length > 1 && w.length < 9 && w.join("").length > 4 ? [...w].sort().join(" ") : "";
}
/** How a name is remembered. "" when it is too short to belong to one person. */
export const faceOf = (name: string): string => one(name);
/** What the name at the top of an email may be read as: the whole of it, and each part between marks, such as "Ama Mensah | Shop" or "Shop (Ama Mensah)". */
export function facesOf(name: string): string[] { const n = name.slice(0, 300), parts = n.split(/[|()[\]{}<>/\\:;"“”«»•·–—]+|\s-\s/u); return [...new Set([n, ...(parts.length > 1 ? parts : [])].map(one).filter(Boolean))].slice(0, 6); }
