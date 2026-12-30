/** The marks inside a text of LynkBlog and LynkLetter, read in one place (catalog/blog.v1.json); a page that only shows saved posts carries this alone. */

/** The marks a writer may use inside a text: **bold**, *italic* and [words](address). Anything else is shown as typed. */
export type BlMark = { m: "text" | "bold" | "italic"; text: string } | { m: "link"; text: string; href: string };
const MARKS = new RegExp("\\[([^\\]]+)\\]\\((/[^)\\s]*|https://[^)\\s]+)\\)|\\*\\*([^*]+)\\*\\*|\\*([^*\\s][^*]*)\\*", "g");
export function blMarks(s: string): BlMark[] {
  const out: BlMark[] = []; let at = 0;
  for (const m of s.matchAll(MARKS)) { if (m.index > at) out.push({ m: "text", text: s.slice(at, m.index) }); out.push(m[1] !== undefined ? { m: "link", text: m[1], href: m[2]! } : m[3] !== undefined ? { m: "bold", text: m[3] } : { m: "italic", text: m[4]! }); at = m.index + m[0].length; }
  if (at < s.length || !out.length) out.push({ m: "text", text: s.slice(at) });
  return out;
}
/** A text without its marks, for reading time, answers, feeds and a saved copy. */
export const blPlain = (s: string): string => blMarks(s).map((x) => x.text).join("");
