/** What a person types in the search bar, turned into one question to the mailbox's own index. The words people know from Gmail work:
 * from: to: subject: has: filename: label: in: is: before: after: older_than: newer_than: larger: smaller: "whole phrases", -not, and OR. */
import type { Value } from "./store.js";

/** Languages that write without spaces are indexed letter by letter and asked for as a phrase, so 会議 is found inside a sentence. */
const TIGHT = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\u{20000}-\u{2fa1f}]\p{M}*/gu;
export const spaced = (s: string): string => s.normalize("NFKC").replace(TIGHT, " $& ");
export const WORDS_TABLE = `CREATE VIRTUAL TABLE words USING fts5(subject, sender, people, body, files, tokenize = "unicode61 remove_diacritics 2 categories 'L* N* Co M*'")`;

export interface Query { sql: string; values: Value[]; empty: boolean; wrong: string[]; files: string; /** No email before this moment, and none from that one on, can be meant. */ from: number | null; to: number | null }
interface Term { field: string; text: string; not: boolean; or: boolean }

export function terms(q: string): Term[] {
  const out: Term[] = []; let or = false;
  for (const m of q.slice(0, 1000).matchAll(/(-)?(?:([a-z_]+):)?(?:"([^"]*)"?|(\S+))/giu)) {
    const known = m[2] && FIELDS.has(m[2].toLowerCase());
    const text = m[3] ?? m[4] ?? "", field = known ? m[2]!.toLowerCase() : "";
    if (!field && !m[1] && text === "OR" && m[3] === undefined) { or = out.length > 0; continue; }
    const t = known ? text : (m[2] ? m[2] + ":" : "") + text;
    if (t.trim()) out.push({ field, text: t.trim(), not: m[1] === "-", or });
    or = false;
    if (out.length >= 40) break;
  }
  return out;
}
const FIELDS = new Set(["from", "to", "cc", "subject", "has", "filename", "label", "in", "is", "before", "after", "older", "newer", "older_than", "newer_than", "larger", "smaller", "size"]);
const phrase = (s: string): string => { const t = spaced(s).replace(/"/g, " ").replace(/\s+/g, " ").trim(); return /[\p{L}\p{N}]/u.test(t) ? `"${t}"` : ""; };
/** A last * asks for the beginning of a word: invo* finds invoice. */
const ask = (s: string): string => { const star = /\*$/.test(s), p = phrase(s.replace(/\*+$/, "")); return p ? p + (star ? "*" : "") : ""; };

/** The first moment of a day where the person lives. */
export function dayStart(day: string, zone: string): number | null {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(day); if (!m) return null;
  const guess = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!); if (new Date(guess).getUTCDate() !== +m[3]! || new Date(guess).getUTCMonth() !== +m[2]! - 1) return null;
  const off = (t: number): number => { try { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(t).map((x) => [x.type, x.value])) as Record<string, string>; return Date.UTC(+p["year"]!, +p["month"]! - 1, +p["day"]!, +p["hour"]!, +p["minute"]!, +p["second"]!) - Math.floor(t / 1000) * 1000; } catch { return 0; } };
  return guess - off(guess - off(guess));
}
const SIZE: Record<string, number> = { "": 1, k: 1024, kb: 1024, m: 1048576, mb: 1048576, g: 1073741824, gb: 1073741824 };
const AGE: Record<string, number> = { d: 86_400_000, w: 7 * 86_400_000, m: 30 * 86_400_000, y: 365 * 86_400_000 };
export const PLACES = ["inbox", "archive", "snoozed", "sent", "drafts", "scheduled", "trash", "spam", "held", "door"] as const;
const FILES: Record<string, string> = { pdf: "%.pdf", word: "%.doc%", document: "%.doc%", excel: "%.xls%", spreadsheet: "%.xls%", presentation: "%.ppt%", zip: "%.zip" };

/** The words inside the files, beside the words of the emails. One line for each file: its number is the email's number times 20, and which file it is. */
export const INSIDE_TABLE = `CREATE VIRTUAL TABLE inside USING fts5(name UNINDEXED, body, tokenize = "unicode61 remove_diacritics 2 categories 'L* N* Co M*'")`;
/** `inside` also looks at the words in the files: then `files` is the question that says in which file they stood. */
/** The same question asked of emails that were deleted for good: their files stand in what was written down about them. */
export const ofGone = (sql: string): string => sql.replaceAll("EXISTS (SELECT 1 FROM files f WHERE f.message = m.n AND f.name LIKE ?)", "EXISTS (SELECT 1 FROM json_each(m.info, '$.files') f WHERE json_extract(f.value, '$.name') LIKE ?)");
export function compile(q: string, now: number, zone: string, labelId: (name: string) => number | null, inside = false): Query {
  const where: string[] = [], values: Value[] = [], wrong: string[] = [], all = terms(q); let place = false;
  let text: string[] = []; const anywhere: string[] = [];                                                                     // the questions for the word index, joined with AND
  const add = (sql: string, not: boolean, ...v: Value[]): void => { where.push(not ? `NOT (${sql})` : `(${sql})`); values.push(...v); };
  let from: number | null = null, to: number | null = null;
  const when = (before: boolean, not: boolean, at: number): void => { add(before ? "m.at < ?" : "m.at >= ?", not, at); if (before !== not) to = Math.min(to ?? at, at); else from = Math.max(from ?? at, at); };
  const word = (t: Term, col: string): void => {
    const p = ask(t.text); if (!p) { wrong.push(t.text); return; }
    const m = col ? `{${col}} : ${p}` : p; if (inside && !col && !t.not) { if (t.or && anywhere.length) anywhere[anywhere.length - 1] += ` OR ${p}`; else anywhere.push(p); return; }
    if (t.not) { add("m.n IN (SELECT rowid FROM words WHERE words MATCH ?)", true, m); return; }
    if (t.or && text.length) text[text.length - 1] = `(${text[text.length - 1]} OR ${m})`; else text.push(m);
  };
  for (const t of all) {
    const v = t.text.toLowerCase();
    switch (t.field) {
      case "": word(t, ""); break;
      case "from": word(t, "sender"); break;
      case "to": case "cc": word(t, "people"); break;
      case "subject": word(t, "subject"); break;
      case "filename": word(t, "files"); break;
      case "has":
        if (/^(attachment|file|files)$/.test(v)) add("m.files > 0", t.not);
        else if (FILES[v]) add("EXISTS (SELECT 1 FROM files f WHERE f.message = m.n AND f.name LIKE ?)", t.not, FILES[v]!);
        else if (v === "label") add("EXISTS (SELECT 1 FROM message_labels l WHERE l.message = m.n)", t.not);
        else wrong.push(`has:${t.text}`); break;
      case "label": { const id = labelId(t.text); if (id === null) wrong.push(`label:${t.text}`); add("EXISTS (SELECT 1 FROM message_labels l WHERE l.message = m.n AND l.label = ?)", t.not, id ?? -1); break; }
      case "in":
        if (v === "anywhere") { place = true; break; }
        if (v === "sent") { add("m.mine = 1 AND m.place NOT IN ('trash','drafts','scheduled')", t.not); if (!t.not) place = true; break; }
        if ((PLACES as readonly string[]).includes(v)) { add("m.place = ?", t.not, v); if (!t.not) place = true; } else wrong.push(`in:${t.text}`); break;
      case "is": {
        const c: Record<string, string> = { unread: "m.read = 0", read: "m.read = 1", starred: "m.star = 1", pinned: "m.pin = 1", snoozed: "m.place = 'snoozed'", muted: "EXISTS (SELECT 1 FROM threads t WHERE t.n = m.thread AND t.muted = 1)", answered: "m.answered = 1", internal: "json_extract(m.info, '$.secrecy') = 'internal'", secret: "json_extract(m.info, '$.secrecy') = 'secret'" };
        if (c[v]) add(c[v]!, t.not); else wrong.push(`is:${t.text}`); break;
      }
      case "before": case "older": case "after": case "newer": {
        const at = dayStart(v, zone); if (at === null) { wrong.push(`${t.field}:${t.text}`); break; }
        when(t.field === "before" || t.field === "older", t.not, at); break;
      }
      case "older_than": case "newer_than": { const m = /^(\d{1,5})([dwmy])$/.exec(v); if (!m) { wrong.push(`${t.field}:${t.text}`); break; } when(t.field === "older_than", t.not, now - Number(m[1]) * AGE[m[2]!]!); break; }
      case "larger": case "size": case "smaller": { const m = /^(\d{1,9})(k|kb|m|mb|g|gb)?$/.exec(v); if (!m) { wrong.push(`${t.field}:${t.text}`); break; } add(t.field === "smaller" ? "m.size < ?" : "m.size >= ?", t.not, Number(m[1]) * SIZE[m[2] ?? ""]!); break; }
    }
  }
  if (text.length) { where.unshift("m.n IN (SELECT rowid FROM words WHERE words MATCH ?)"); values.unshift(text.join(" AND ")); }
  for (const m of anywhere.reverse()) { where.unshift("m.n IN (SELECT rowid FROM words WHERE words MATCH ? UNION SELECT rowid / 20 FROM inside WHERE inside MATCH ?)"); values.unshift(m, m); }
  const empty = where.length === 0;                                                            // in:anywhere alone is a question without words
  if (!place) where.push("m.place NOT IN ('trash','spam','held','door')");
  return { sql: where.join(" AND ") || "1", values, empty: empty && !place, wrong, files: anywhere.map((m) => `(${m})`).join(" OR "), from, to };
}
