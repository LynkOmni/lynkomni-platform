/** What a layout needs, out of a sentence or a whole event order somebody pasted (LynkLayout 22 and 23; section 8; blueprint 64.12.12): what it is for, how many people, how many at
 *  a table, and which things stand there. It knows only the words LynkLayout itself uses, in the reader's language. Nothing is kept or sent, and it is a draft: the person looks at it
 *  and confirms it. Times, dates, telephone numbers and amounts of money are never taken for people. */
export interface PoWords { kinds: readonly (readonly [string, string])[]; guests: readonly string[]; tables: string; wheel: string; things: readonly (readonly [string, string])[] }
export interface PoRead { kind: string; n: number; per: number; /** Wheelchair places, 0 when none are named. */ wheel: number; things: string[] }
const PO_MOST = 20000, PO_TABLE = 24;
/** Whether a text has a word: whole, or with another ending when it is long; in a script without spaces, anywhere. */
export function poHas(text: string, word: string): boolean {
  if (!word) return false; if (/[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/.test(word)) return word.length > 1 && text.includes(word);
  const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), size = [...word].length, stem = size >= 6 ? [...word].slice(0, -1).join("") : word; return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${esc(stem)}\\p{M}*${size >= 6 ? "[\\p{L}\\p{M}]{0,4}" : size === 5 ? "[\\p{L}\\p{M}]{0,2}" : "s?"}(?![\\p{L}\\p{M}\\p{N}])`, "u").test(text);
}
/** Only numbers that can be people or tables. */
function poClean(line: string): string {
  return line.replace(/\+?\d[\d ()/-]{7,}\d/g, (m) => (m.replace(/\D/g, "").length >= 8 ? " " : m)).replace(/\d{1,4}([./-])\d{1,2}(\1\d{1,4})?(?!\d)/g, (m) => (/^\d{1,3}[.]\d{3}$/.test(m) ? m : " ")).replace(/\d{1,2}[:h]\d{2}/g, " ").replace(/\d{1,2} ?([ap]\.?m\b\.?|uhr\b|時|点|點|시)/gi, " ").replace(/(\p{Sc}|\b[A-Z]{3}) ?\d[\d.,\u00a0 ]*|\d[\d.,\u00a0 ]*(\p{Sc}| ?(USD|EUR|GBP|RWF|CHF|JPY|KES|NGN)\b)/gu, " ").replace(/(\d)[.,\u00a0\u202f' ](?=\d{3}(?!\d))/g, "$1").replace(/\b(19|20)\d{2}\b(?=\D*$)/g, (m, _c, at: number, all: string) => (/\d/.test(all.slice(0, at)) || /\p{L}/u.test(all.slice(at + 4)) ? m : " "));
}
export function poRead(text: string, w: PoWords, lang = "en"): PoRead | null {
  const low = (s: string): string => s.toLocaleLowerCase(lang).normalize("NFC"), all = low(text), kind = w.kinds.map(([id, x]) => [id, low(x)] as const).sort((a, b) => b[1].length - a[1].length).find(([, x]) => poHas(all, x) || (x.length > 3 && all.includes(x)))?.[0]; if (!kind) return null;
  let n = 0, wheel = 0, most = 0; const tables: number[][] = [], loose: number[] = [];
  for (const raw of text.split(/[\n;•·]|[.,、。،](?!\d)/)) {
    const line = low(raw), nums = [...poClean(raw).matchAll(/\d+/g)].map((m) => Number(m[0])).filter((x) => x > 0 && x <= PO_MOST); if (!nums.length) continue;
    if (poHas(line, low(w.wheel))) { wheel = Math.max(wheel, Math.min(...nums)); continue; } const at = poHas(line, low(w.tables)); if (at) tables.push(nums); if (w.guests.some((g) => poHas(line, low(g)))) n = Math.max(n, ...(at && nums.length > 1 ? [Math.max(...nums)] : nums)); if (!at || nums.length === 1) loose.push(...nums); most = Math.max(most, ...nums);
  }
  if (!most) return null; let per = 0; const pair = tables.find((l) => l.length > 1 && l.some((x) => x <= PO_TABLE));
  if (pair) { const a = Math.min(...pair), b = Math.max(...pair); if (!n && a * b <= PO_MOST && !loose.some((x) => x > b)) n = b > a * 6 && b >= 40 ? b : a * b; per = pair.at(-1)! <= PO_TABLE ? pair.at(-1)! : a; }
  if (!n) n = Math.max(...(loose.length ? loose : [most]));
  if (!per) { const x = tables.flat().find((v) => v !== n); if (x) per = x <= 12 ? x : Math.ceil(n / x) <= PO_TABLE ? Math.ceil(n / x) : 0; else { const s = loose.filter((v) => v !== n && v > 1 && v <= PO_TABLE); if (s.length === 1) per = s[0]!; } }
  return { kind, n, per: per > 1 && per <= PO_TABLE ? per : 0, wheel: Math.min(wheel, n), things: w.things.filter(([, x]) => poHas(all, low(x))).map(([id]) => id) };
}
