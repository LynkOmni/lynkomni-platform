/** Searching the cameras in a person's own words (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvement 11): "white van, not a
 *  taxi, after 20:00" in every interface language, with no internet and no AI model. The words are catalog/camera-words.v1.json. What was
 *  understood is always given back, so the person sees it before the results; what a picture cannot tell is said, never guessed. */
import { CAMERA_WORDS } from "./camwords.generated.js";

export type CkKind = "person" | "vehicle" | "bicycle" | "animal" | "bag";
export type CkSub = "car" | "van" | "truck" | "bus" | "motorcycle";
export type CkCannot = (typeof CAMERA_WORDS.cannot)[number];
export interface CkThing { kind: CkKind | null; sub: CkSub | null; colour: string | null }
/** any: one of these; not: none of these. after and before are minutes of the day; night: the night hours; day: today or yesterday. */
export interface CkQuery { any: CkThing[]; not: CkThing[]; after: number | null; before: number | null; day: "today" | "yesterday" | null; night: boolean; cannot: CkCannot[] }
export interface CkSeen { kind: string; sub?: string | null; colour: string | null; from: number; to: number }
type Word = keyof (typeof CAMERA_WORDS.words)["en"];
type Tok = { k: Word } | { k: "time"; min: number; half: boolean } | { k: "sep" };

const SUBS: readonly string[] = ["car", "van", "truck", "bus", "motorcycle"], KINDS: readonly string[] = ["person", "vehicle", "bicycle", "animal", "bag"], COLOURS: readonly string[] = ["white", "black", "grey", "red", "blue", "green", "yellow"], LOGIC: readonly string[] = ["not", "or", "after", "before"];
const DIGITS = ["٠", "۰", "०", "০", "௦", "๐"].map((z) => z.codePointAt(0)!);
/** Small letters, no accents, and one kind of digit, so people may type as they like. */
export function ckFold(s: string): string {
  const plain = s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u0640]/g, "").replace(/[’ʻʼ`]/g, "'").normalize("NFC");
  return [...plain].map((c) => { const n = c.codePointAt(0)!, z = DIGITS.find((d) => n >= d && n < d + 10); return z === undefined ? c : String(n - z); }).join("");
}
const letter = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{M}\p{N}']/u.test(c);
const STEMS = new Map<string, [stem: string, word: Word][]>();
function stems(lang: string): [string, Word][] {
  const id = lang === "sr-Latn" ? "bs" : lang in CAMERA_WORDS.words ? lang : "en"; let L = STEMS.get(id);
  if (!L) { L = Object.entries(CAMERA_WORDS.words[id as "en"]).flatMap(([w, all]) => (all as readonly string[]).map((x): [string, Word] => [ckFold(x), w as Word])).sort((a, b) => b[0].length - a[0].length); STEMS.set(id, L); }
  return L;
}
/** Small words some scripts write onto the next one: "and the", "in the". */
const BEFORE = /^(?:وال|بال|فال|كال|لل|ال|و|ب|ה|ו|ב|ל|וה|ב?ה|ከ|የ|በ|n'|l'|d'|dell'|un'|i|ama|e|ye|we|le)$/u;

function tokens(text: string, lang: string): Tok[] {
  const s = ckFold(text), L = stems(lang), joined = (CAMERA_WORDS.joined as readonly string[]).includes(lang), out: Tok[] = []; let i = 0, word = 0;
  while (i < s.length) {
    if (!letter(s[i])) { if (/[,;،؛、，;.。፣]/u.test(s[i]!) && !/\d/.test(s[i + 1] ?? "")) out.push({ k: "sep" }); i += 1; word = i; continue; }
    const m = /^(\d{1,2})(?:[:.](\d{2}))?\s?(a\.?m|p\.?m|uhr|h(?:s|eures?)?(?![a-z])|時半|時|时|点半|点|點|시|น\.|ч(?![а-я]))?(\d{2})?/u.exec(s.slice(i));
    if (m && !/\d/.test(s[i - 1] ?? "")) {
      const mark = m[3] ?? "", mins = Number(m[2] ?? (mark.startsWith("h") ? m[4] : undefined) ?? (mark.endsWith("半") ? 30 : 0)); let h = Number(m[1]); if (/^p/.test(mark) && h < 12) h += 12; if (/^a/.test(mark) && h === 12) h = 0;
      if ((m[2] || mark) && h < 24 && mins < 60) { out.push({ k: "time", min: h * 60 + mins, half: h < 12 && !/^a/.test(mark) && !m[1]!.startsWith("0") }); i += m[0].length; word = i; continue; }
      while (/\d/.test(s[i] ?? "")) i += 1; continue;
    }
    const lead = s.slice(word, i), starts = joined || i === word || BEFORE.test(lead), hit = starts ? L.find(([x, w]) => { if (!s.startsWith(x, i)) return false; if (joined) return true; let end = i + x.length; while (letter(s[end])) end += 1; const rest = end - i - x.length; return LOGIC.includes(w) ? rest === 0 || (lang === "ko" && rest <= 2) : rest <= (x.length <= 3 ? 2 : 6); }) : undefined;
    if (hit) { out.push({ k: hit[1] }); i += hit[0].length; if (!joined) while (letter(s[i])) i += 1; word = i; } else if (joined || word === i || lead.length < 4) i += 1; else { while (letter(s[i])) i += 1; }
  }
  return out;
}

/** The colours in what a person wrote about their own clothes: "a yellow raincoat and a red bag" is yellow and red. */
export const ckColours = (text: string, lang: string): string[] => [...new Set(tokens(text, lang).map((x) => x.k as string).filter((k) => COLOURS.includes(k)))];

export function ckRead(text: string, lang: string): CkQuery {
  const T = tokens(text, lang), Q: CkQuery = { any: [], not: [], after: null, before: null, day: null, night: false, cannot: [] }, after = (CAMERA_WORDS.not_after as readonly string[]).includes(lang), isThing = (t: Tok): boolean => SUBS.includes(t.k) || KINDS.includes(t.k) || COLOURS.includes(t.k) || (CAMERA_WORDS.cannot as readonly string[]).includes(t.k);
  Q.night = T.some((t) => t.k === "night"); if (T.some((t) => t.k === "yesterday")) Q.day = "yesterday"; else if (T.some((t) => t.k === "today")) Q.day = "today";
  // times: each takes the nearest "after" or "before" with no thing between them; alone it means around that time
  const used = new Set<number>();
  T.forEach((t, i) => {
    if (t.k !== "time") return; const near = [i - 1, i + 1, i - 2, i + 2].find((j) => { const w = T[j]; return w && !used.has(j) && (w.k === "after" || w.k === "before") && !T.slice(Math.min(i, j) + 1, Math.max(i, j)).some((x) => isThing(x) || x.k === "time"); });
    const min = t.half && Q.night ? t.min + 720 : t.min; if (near !== undefined) { used.add(near); if (T[near]!.k === "after") Q.after = min; else Q.before = min; } else { Q.after = Math.max(0, min - CAMERA_WORDS.around_min); Q.before = Math.min(1439, min + CAMERA_WORDS.around_min); }
  });
  // things: "not" takes what follows it up to the next comma (in some languages what comes before it), "or" begins another one
  const no = new Array<boolean>(T.length).fill(false);
  T.forEach((t, i) => {
    if (t.k !== "not") return;
    if (!after) { for (let j = i + 1; j < T.length && T[j]!.k !== "sep" && T[j]!.k !== "time" && T[j]!.k !== "or"; j += 1) no[j] = true; return; }
    let j = i - 1; const back: number[] = []; while (j >= 0 && T[j]!.k !== "sep" && T[j]!.k !== "time" && T[j]!.k !== "or" && !no[j]) { if (isThing(T[j]!)) back.push(j); j -= 1; }
    for (const x of T[j]?.k === "sep" ? back : back.slice(0, 1)) no[x] = true;
  });
  const put = (into: CkThing[], group: Tok[]): void => {
    const x: CkThing = { kind: null, sub: null, colour: null };
    for (const t of group) { if (SUBS.includes(t.k)) { x.kind = "vehicle"; x.sub = t.k as CkSub; } else if (KINDS.includes(t.k)) x.kind ??= t.k as CkKind; else if (COLOURS.includes(t.k)) x.colour = t.k; }
    if (x.kind || x.colour) into.push(x);
  };
  let group: Tok[] = [], bad: Tok[] = [];
  const close = (): void => { put(Q.any, group); put(Q.not, bad); group = []; bad = []; };
  T.forEach((t, i) => {
    if ((CAMERA_WORDS.cannot as readonly string[]).includes(t.k)) { if (!Q.cannot.includes(t.k as CkCannot)) Q.cannot.push(t.k as CkCannot); if (t.k !== "taxi" && !no[i]) group.push({ k: "person" }); else if (!no[i]) group.push({ k: "vehicle" }); return; }
    if (t.k === "or") { close(); return; } if (no[i] && isThing(t)) { bad.push(t); return; } if (bad.length && t.k === "sep") { put(Q.not, bad); bad = []; return; }
    if (isThing(t)) { const kindy = !COLOURS.includes(t.k); if (kindy && group.some((g) => !COLOURS.includes(g.k) && g.k !== t.k && g.k !== "vehicle") && t.k !== "vehicle") close(); group.push(t); }
  });
  close();
  Q.any.forEach((x, i) => { if (!x.kind && x.colour) x.kind = Q.any.slice(i + 1).find((y) => y.kind)?.kind ?? null; if (x.kind === "vehicle" && !x.sub && x.colour) x.sub = Q.any.slice(i + 1).find((y) => y.kind === "vehicle")?.sub ?? null; });      // "a red or blue car"
  return Q;
}
/** Whether something seen fits. What the camera was not sure of (its kind of vehicle, its colour) is never left out because of a "not": the person decides. */
export function ckFits(Q: CkQuery, s: CkSeen, now: number, offset: number): boolean {
  const local = s.from + offset, min = Math.floor((((local % 86_400) + 86_400) % 86_400) / 60), day = Math.floor(local / 86_400), today = Math.floor((now + offset) / 86_400), [from, until] = CAMERA_WORDS.night;
  if (Q.day && day !== today - (Q.day === "yesterday" ? 1 : 0)) return false; if (Q.night && !(min >= from || min < until)) return false;
  if (Q.after !== null && Q.before !== null && Q.after > Q.before ? min < Q.after && min >= Q.before : (Q.after !== null && min < Q.after) || (Q.before !== null && min >= Q.before)) return false;
  const like = (x: CkThing): boolean => (!x.kind || x.kind === s.kind) && (!x.sub || !s.sub || x.sub === s.sub) && (!x.colour || !s.colour || x.colour === s.colour), is = (x: CkThing): boolean => (!x.kind || x.kind === s.kind) && (!x.sub || x.sub === s.sub) && (!x.colour || x.colour === s.colour);
  return (!Q.any.length || Q.any.some(like)) && !Q.not.some(is);
}
export const ckEmpty = (Q: CkQuery): boolean => !Q.any.length && !Q.not.length && Q.after === null && Q.before === null && !Q.day && !Q.night;
