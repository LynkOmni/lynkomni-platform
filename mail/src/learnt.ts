/** Answers that learn: a team answers the same question again and again. Somebody approves one good answer, and it is suggested when that question comes in again, with the reason why. It works without a language model and without anybody outside: questions are compared by the words that are rare in this mailbox, so it understands every language people write to it in. It never answers by itself: a person reads it, changes it and sends it. */
import { mustBe as need } from "./deeds.js"; import { freshWords } from "./promise.js"; import { one, shape, type Row, type Sql } from "./store.js";
export interface Learnt { id: string; name: string; text: string; html: string; /** Who approved it, by name. */ by: string; at: number; used: number; last: number; /** From how many questions it learned. */ asked: number }
export interface Fits extends Learnt { /** The words both questions share, the rarest first. */ why: string[] }
/** Answers one mailbox keeps, questions each one learns from, and how alike two questions have to be. */
export const LEARNT_MOST = 500; const EXAMPLES = 40, ALIKE = 0.28, WORDS = 90, DAY = 86_400_000;
const SOLID = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
/** The words of a question that say what it is about: no greeting-length bits, no figures, nothing quoted from an older email. */
export function gist(subject: string, words: string): string[] {
  const own = freshWords(words).slice(0, 3000), s = `${subject.replace(/^\s*(?:(?:re|fwd?|aw|wg|tr|rv|sv|vs|antw|odp|ynt|rif)\s*:\s*)+/iu, "")} ${own}`.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase(), out = new Set<string>();
  for (const m of s.matchAll(/[\p{L}\p{N}]+/gu)) { const w = m[0]; if (/\p{N}/u.test(w)) continue; if (SOLID.test(w)) { const c = [...w]; for (let i = 0; i + 1 < c.length; i++) out.add(c[i]! + c[i + 1]!); } else if (w.length > 2) out.add(/^[a-z]+$/.test(w) ? (w.length > 4 ? w.replace(/(?:ing|e?s)$/, "") : w).slice(0, 6) : w); if (out.size >= WORDS) break; } return [...out];
}
/** How many of the same words two texts are made of, from 0 to 1. For an answer written nearly the same way again. */
export const sameWords = (a: string[], b: string[]): number => { if (!a.length || !b.length) return 0; const s = new Set(b), n = a.filter((w) => s.has(w)).length; return 2 * n / (a.length + b.length); };
/** Turns an answer to one person into one for everybody: their name and what is only theirs become empty places to fill. */
export function forAll(html: string, x: { name: string; asked: string }): { html: string; places: number } {
  const names = x.name.split(/[\s,]+/).filter((n) => [...n].length > 1), own = new Set([...x.asked.matchAll(/[\p{L}\p{N}/-]*\p{Nd}[\p{L}\p{N}/.-]*/gu)].map((m) => m[0].replace(/[.-]+$/, "")).filter((f) => f.length > 3)); let places = 0;
  const put = (w: string): string => { places++; return `{{${w}}}`; }; const safe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); const out = html.split(/(<[^>]*>)/).map((p) => { if (p.startsWith("<")) return p; let s = p; if (names.length) s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(safe).join("|")})(?:\\s+(?:${names.map(safe).join("|")}))*(?![\\p{L}\\p{N}])`, "gu"), () => put("name")); for (const f of own) s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}])${safe(f)}(?![\\p{L}\\p{N}])`, "gu"), () => put("number")); return s; }).join(""); return { html: out, places };
}
export class LearntBook {
  constructor(private s: Sql) {
    shape(s, "learnt", [["CREATE TABLE learnt (id TEXT PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, html TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID",
      "CREATE TABLE learnt_from (answer TEXT NOT NULL, family TEXT NOT NULL, fits INTEGER NOT NULL, words TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (answer, family)) WITHOUT ROWID", "CREATE TABLE learnt_words (word TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID", "CREATE TABLE learnt_read (family TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID",
      "CREATE TABLE learnt_sent (family TEXT PRIMARY KEY, at INTEGER NOT NULL, words TEXT NOT NULL) WITHOUT ROWID"]]);
  }
  /** Which words are ordinary here is learned from every question that is looked at, each once. */
  private read(family: string, words: string[], now: number): void { if (!family || !this.s.run("INSERT OR IGNORE INTO learnt_read (family, at) VALUES (?, ?)", family, now)) return; for (const w of words) this.s.run("INSERT INTO learnt_words (word, n) VALUES (?, 1) ON CONFLICT (word) DO UPDATE SET n = n + 1", w); }
  private row = (r: Row): Learnt => ({ id: r["id"] as string, name: r["name"] as string, text: r["text"] as string, html: r["html"] as string, by: r["by"] as string, at: r["at"] as number, used: r["used"] as number, last: r["last"] as number, asked: one<{ n: number }>(this.s, "SELECT count(*) n FROM learnt_from WHERE answer = ? AND fits = 1", r["id"] as string)!.n });
  any(): boolean { return !!one(this.s, "SELECT 1 FROM learnt LIMIT 1"); }
  all(): Learnt[] { return this.s.all("SELECT * FROM learnt ORDER BY id").map(this.row).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0); }
  get(id: string): Learnt | null { const r = one<Row>(this.s, "SELECT * FROM learnt WHERE id = ?", id); return r ? this.row(r) : null; }
  save(id: string, x: { name: string; text: string; html: string }, by: string, now: number): void {
    const name = x.name.replace(/\s+/g, " ").trim().slice(0, 120), text = x.text.trim(); need(name, "name_missing"); need(text, "words_missing"); need(text.length <= 50_000 && x.html.length <= 200_000, "letter_too_long");
    if (this.s.run("UPDATE learnt SET name = ?, text = ?, html = ?, by = ?, at = ? WHERE id = ?", name, text, x.html, by, now, id)) return; need(one<{ n: number }>(this.s, "SELECT count(*) n FROM learnt")!.n < LEARNT_MOST, "learnt_full", String(LEARNT_MOST)); this.s.run("INSERT INTO learnt (id, name, text, html, by, at) VALUES (?, ?, ?, ?, ?, ?)", id, name, text, x.html, by, now);
  }
  drop(id: string): void { this.s.run("DELETE FROM learnt_from WHERE answer = ?", id); this.s.run("DELETE FROM learnt WHERE id = ?", id); }
  /** This question fits that answer, or doesn't. The newest word counts, and only the newest examples stay. */
  teach(id: string, family: string, words: string[], fits: boolean, now: number): void {
    need(one(this.s, "SELECT 1 FROM learnt WHERE id = ?", id), "learnt_unknown", id); need(words.length, "words_missing"); this.read(family, words, now); this.s.run("INSERT INTO learnt_from (answer, family, fits, words, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (answer, family) DO UPDATE SET fits = excluded.fits, words = excluded.words, at = excluded.at", id, family, fits ? 1 : 0, JSON.stringify(words), now);
    this.s.run("DELETE FROM learnt_from WHERE answer = ? AND fits = ? AND family NOT IN (SELECT family FROM learnt_from WHERE answer = ? AND fits = ? ORDER BY at DESC LIMIT ?)", id, fits ? 1 : 0, id, fits ? 1 : 0, EXAMPLES); if (fits) this.s.run("UPDATE learnt SET used = used + 1, last = ? WHERE id = ?", now, id);
  }
  /** The approved answers for a question, the best first, at most two. Nothing is said when nothing fits well: a wrong suggestion costs more than none. */
  for(family: string, words: string[], now: number): Fits[] {
    if (!words.length || !this.any()) return []; this.read(family, words, now); const l = this.s.all<{ answer: string; fits: number; words: string }>("SELECT answer, fits, words FROM learnt_from"); if (!l.length) return [];
    const all = Math.max(1, one<{ n: number }>(this.s, "SELECT count(*) n FROM learnt_read")!.n), rare = new Map<string, number>(), weigh = (w: string): number => { let v = rare.get(w); if (v === undefined) rare.set(w, v = Math.log(1 + all / (1 + (one<{ n: number }>(this.s, "SELECT n FROM learnt_words WHERE word = ?", w)?.n ?? 0)))); return v; };
    const q = new Set(words), size = (x: Iterable<string>): number => { let n = 0; for (const w of x) n += weigh(w) ** 2; return Math.sqrt(n); }, mine = size(q), best = new Map<string, { yes: number; no: number; why: string[] }>();
    for (const r of l) { const w = JSON.parse(r.words) as string[], both = w.filter((x) => q.has(x)), n = both.reduce((t, x) => t + weigh(x) ** 2, 0) / (mine * size(w) || 1), b = best.get(r.answer) ?? { yes: 0, no: 0, why: [] }, few = Math.min(q.size, w.length) < 6; if (r.fits && n > b.yes && both.length >= (few ? 2 : 3) && n >= (few ? 0.55 : ALIKE)) { b.yes = n; b.why = both.sort((x, y) => weigh(y) - weigh(x)).slice(0, 4); } if (!r.fits) b.no = Math.max(b.no, n); best.set(r.answer, b); }
    return [...best].filter(([, b]) => b.yes > 0 && b.no < b.yes - 0.05).sort((a, b) => b[1].yes - a[1].yes).slice(0, 2).flatMap(([id, b]) => { const a = this.get(id); return a ? [{ ...a, why: b.why }] : []; });
  }
  /** An answer left the house. Says how often nearly the same was written lately, this time included. */
  sent(family: string, words: string[], now: number): void { if (words.length < 8) return; this.s.run("INSERT OR REPLACE INTO learnt_sent (family, at, words) VALUES (?, ?, ?)", family, now, JSON.stringify(words)); this.s.run("DELETE FROM learnt_sent WHERE family NOT IN (SELECT family FROM learnt_sent ORDER BY at DESC LIMIT 300)"); }
  again(family: string, now: number): number {
    const me = one<{ words: string; at: number }>(this.s, "SELECT words, at FROM learnt_sent WHERE family = ?", family); if (!me || me.at < now - 14 * DAY) return 0; const w = JSON.parse(me.words) as string[]; if (this.s.all<{ text: string }>("SELECT text FROM learnt").some((a) => sameWords(w, gist("", a.text)) >= 0.7)) return 0;
    return this.s.all<{ words: string }>("SELECT words FROM learnt_sent").filter((r) => sameWords(w, JSON.parse(r.words) as string[]) >= 0.8).length;
  }
}
