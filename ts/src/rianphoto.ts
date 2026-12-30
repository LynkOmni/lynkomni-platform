// LynkRian reads photos and scans (owner, 25 December 2026): the port of core/rian_photo.py on catalog/rian-photo.v1.json. The picture is made
// even and straight and read twice; a figure counts only when both readings agree and are sure, when count x price = amount proves it, or when
// the person confirms it. Whole numbers only; the same cases as the Python reference (contract/vectors/rian-photo.v1.json).
import { RIAN_PHOTO } from "./rianphoto.generated.js";

export interface RpWord { text: string; sure: number; x: number; y: number; w: number; h: number; line: string }
export type RpWhy = "both" | "sum" | "word" | "check";
export interface RpPiece { text: string; why: RpWhy }
export type RpResult = { ok: true; rows: RpPiece[][] } | { ok: false; why: "unclear" };
const RP = RIAN_PHOTO, RP_PIC = RP.picture, rpFl = Math.floor, rpHasDigit = (s: string): boolean => /\p{Nd}/u.test(s);

/** The same light everywhere: each point is measured against the paper around it. */
export function rpEven(w: number, h: number, grey: ArrayLike<number>): Uint8Array {
  const b = Math.max(RP_PIC.block_min, rpFl(Math.max(w, h) / RP_PIC.blocks)), cols = rpFl((w + b - 1) / b), rows = rpFl((h + b - 1) / b), top = new Array<number>(cols * rows).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = rpFl(y / b) * cols + rpFl(x / b); if (grey[y * w + x]! > top[i]!) top[i] = grey[y * w + x]!; }
  const paper = top.map((_v, i) => { const r = rpFl(i / cols), c = i % cols; let n = 0, sum = 0; for (let y = Math.max(0, r - 1); y < Math.min(rows, r + 2); y++) for (let x = Math.max(0, c - 1); x < Math.min(cols, c + 2); x++) { n++; sum += top[y * cols + x]!; } return Math.max(1, rpFl(sum / n)); });
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = Math.min(255, rpFl(grey[y * w + x]! * RP_PIC.paper / paper[rpFl(y / b) * cols + rpFl(x / b)]!));
  return out;
}
/** How far the lines climb, in 1/256 of the width: the slope at which the ink falls into the clearest lines. */
export function rpTilt(w: number, h: number, grey: ArrayLike<number>): number {
  const f = Math.max(1, rpFl(Math.max(w, h) / RP_PIC.tilt_size)), W = rpFl(w / f), H = rpFl(h / f), ink: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) t += grey[(y * f + j) * w + x * f + i]!; if (t < RP_PIC.ink * f * f) ink.push([x - rpFl(W / 2), y]); }
  let best = 0, slope = 0;
  for (let step = 0; step <= 2 * RP_PIC.tilt_most; step++) {
    const s = rpFl((step + 1) / 2) * (step % 2 ? 1 : -1), lines = new Map<number, number>(); for (const [x, y] of ink) { const k = y - ((x * s) >> 8); lines.set(k, (lines.get(k) ?? 0) + 1); }
    let score = 0; for (const n of lines.values()) score += n * n; if (score > best) { best = score; slope = s === 0 ? 0 : s; }
  }
  return slope;
}
/** The picture with its lines level; what comes in from outside is paper. */
export function rpStraight(w: number, h: number, grey: ArrayLike<number>, s: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const yy = y + (((x - rpFl(w / 2)) * s) >> 8); out[y * w + x] = yy >= 0 && yy < h ? grey[yy * w + x]! : RP_PIC.paper; }
  return out;
}
/** Digits of any script as 0 to 9. */
const rpDigits = (word: string): string => Array.from(word).map((c) => { if (!/\p{Nd}/u.test(c)) return c; let z = c.codePointAt(0)!, n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) { z--; n++; } return String(n); }).join("");
/** A figure in hundredths, or null: 12,500 and 12.500 are thousands, 12.50 has cents. */
export function rpValue(word: string): number | null {
  const t = rpDigits(word).replace(/\u066c/g, ",").replace(/\u066b/g, ".").replace(/^[()[\]:;*=|]+|[()[\]:;*=|]+$/g, "");
  if (/^[0-9]{1,12}$/.test(t)) return Number(t) * 100;
  if (/^[0-9]{1,3}(?:,[0-9]{3}){1,4}$/.test(t) || /^[0-9]{1,3}(?:\.[0-9]{3}){1,4}$/.test(t) || /^[0-9]{1,3}(?:'[0-9]{3}){1,4}$/.test(t)) return Number(t.replace(/[^0-9]/g, "")) * 100;
  const m = /^([0-9]{1,12}|[0-9]{1,3}(?:,[0-9]{3}){1,4})\.([0-9]{2})$/.exec(t) ?? /^([0-9]{1,12}|[0-9]{1,3}(?:\.[0-9]{3}){1,4}),([0-9]{2})$/.exec(t);
  return m ? Number(m[1]!.replace(/[^0-9]/g, "")) * 100 + Number(m[2]) : null;
}
/** A figure cut in two at its comma is one figure again. */
function rpGlue(words: readonly RpWord[]): RpWord[] {
  const out: RpWord[] = [];
  for (const w of words) {
    const p = out[out.length - 1], beside = !!p && p.line === w.line && Math.abs(w.x - p.x - p.w) <= w.h;
    if (p && beside && ((/\p{Nd}[.,]$/u.test(p.text) && /^\p{Nd}{3}(?!\p{Nd})/u.test(w.text)) || (/\p{Nd}$/u.test(p.text) && /^[.,](?:\p{Nd}{3}(?!\p{Nd})|$)/u.test(w.text)))) { p.text += w.text; p.sure = Math.min(p.sure, w.sure); p.w = w.x + w.w - p.x; } else out.push({ ...w });
  }
  return out.filter((w) => /[\p{L}\p{N}]/u.test(w.text));
}
const rpTwin = (w: RpWord, others: readonly RpWord[]): RpWord | undefined => others.find((o) => Math.abs(2 * o.x + o.w - 2 * w.x - w.w) <= w.w + w.h && Math.abs(2 * o.y + o.h - 2 * w.y - w.h) <= w.h && o.text === w.text);
/** Two figures of the same length that differ in one or two digits: one of them is probably misread. */
function rpNear(a: number, b: number): boolean { const x = String(a), y = String(b); return a !== b && x.length === y.length && Array.from(x).filter((c, i) => c !== y[i]).length <= RP.proof.near_digits; }
/** The paper's own sums: count x price = amount proves the three; a sum that almost works out means a misread figure. A total that adds up proves nothing. */
function rpProve(rows: RpPiece[][]): void {
  type Fig = [number, number]; const least = RP.proof.least * 100, figures = rows.map((r) => r.flatMap((w, i): Fig[] => { const v = rpHasDigit(w.text) ? rpValue(w.text) : null; return v === null ? [] : [[i, v]]; })); let proved = 0;
  rows.forEach((r, n) => {
    const f = figures[n]!, found: [Fig, Fig, Fig][] = []; for (let a = 0; a < f.length; a++) for (let b = a + 1; b < f.length; b++) for (let c = b + 1; c < f.length; c++) if (f[a]![1] > 100 && f[b]![1] > 100 && f[c]![1] >= least) found.push([f[a]!, f[b]!, f[c]!]);
    const by = (t: [Fig, Fig, Fig]): bigint => BigInt(t[0][1]) * BigInt(t[1][1]), hit = found.find((t) => by(t) === BigInt(t[2][1]) * 100n), close = found.find((t) => by(t) % 100n === 0n && rpNear(Number(by(t) / 100n), t[2][1]));
    for (const one of hit ?? close ?? []) r[one[0]]!.why = hit ? "sum" : "check"; if (hit) proved++;
  });
  if (proved >= RP.proof.rows_for_doubt) rows.forEach((r, n) => { const f = figures[n]!; if (f.length >= 2 && f[f.length - 1]![1] >= least && f.every(([i]) => r[i]!.why !== "sum")) for (const [i] of f) r[i]!.why = "check"; });
  const ends = figures.flatMap((f, n): [number, Fig][] => f.length ? [[n, f[f.length - 1]!]] : []);
  ends.forEach(([, last], k) => {
    let total = 0, near = 0;
    for (let back = 1; back <= Math.min(k, RP.proof.sum_rows_most); back++) { total += ends[k - back]![1][1]; if (back >= RP.proof.sum_rows_least && total >= least) { if (total === last[1]) { near = 0; break; } if (!near && rpNear(total, last[1])) near = back; } }
    if (near) for (const [m, one] of ends.slice(k - near, k + 1)) if (rows[m]![one[0]]!.why !== "sum") rows[m]![one[0]]!.why = "check";
  });
}
/** Two readings of one picture. why: "both", "sum" (proved: count x price = amount), "word" (a word that may be wrong) or "check" (a figure the person must confirm). */
export function rpRead(first: readonly RpWord[], second: readonly RpWord[]): RpResult {
  const a = rpGlue(first), b = rpGlue(second), rows: RpPiece[][] = []; let line: string | null = null;
  for (const w of a) {
    if (w.line !== line) { rows.push([]); line = w.line; }
    const figure = rpHasDigit(w.text), o = rpTwin(w, b), bare = w.text.replace(/^[.,]+|[.,]+$/g, ""), odd = /[.,]/.test(w.text) && /^[\p{Nd}.,]+$/u.test(bare) && rpValue(bare) === null, good = !odd && !/^[.,]\p{Nd}/u.test(w.text) && !!o && Math.min(w.sure, o.sure) >= RP.sure[figure ? "figure" : "word"];
    rows[rows.length - 1]!.push({ text: w.text, why: good ? "both" : figure ? "check" : "word" });
  }
  rpProve(rows); const weak = rows.flat().filter((w) => w.why === "word" || w.why === "check").length;
  if (!a.length || weak * 100 > RP.unclear_over_percent * a.length) return { ok: false, why: "unclear" };
  const figures = rows.flat().filter((w) => rpHasDigit(w.text)); if (figures.filter((w) => w.why === "check").length * 100 > RP.poor.doubt_over_percent * figures.length) for (const w of figures) if (w.why !== "sum") w.why = "check";   // a poor picture: both readings can make the same mistake
  return { ok: true, rows };
}
/** The figures the person must look at: [row, place] in reading order. */
export const rpToCheck = (rows: readonly (readonly RpPiece[])[]): [number, number][] => rows.flatMap((row, r) => row.flatMap((w, i): [number, number][] => w.why === "check" ? [[r, i]] : []));
/** The text that may be used. An unconfirmed figure is never in it: [?] stands in its place. */
export const rpText = (rows: readonly (readonly RpPiece[])[], answers: Readonly<Record<string, string>>): string => rows.map((row, r) => row.map((w, i) => w.why !== "check" ? w.text : (answers[`${r}.${i}`] ?? "").trim() || RP.unread).join(" ")).join("\n");

/** The words of a file that holds real text, as rows for rpBill. Only 12 500 with an ordinary space may also be 12 pieces at 500: the person looks at it. */
export function rpRows(text: string): RpPiece[][] {
  return text.split("\n").flatMap((raw) => {
    const row: (RpPiece & { part?: boolean })[] = [], cells = raw.replace(/(?<=[0-9])[\u00a0\u202f](?=[0-9]{3}(?![0-9]))/g, "").trim().split(/ {2,}|\t/);   // the reader leaves two spaces between columns: one column holds one number
    for (const cell of cells) cell.split(/\s+/).filter(Boolean).forEach((w, i) => {
      const p = i ? row[row.length - 1] : undefined;
      if (p && (p.part ? /^[0-9]+$/ : /^[0-9]{1,3}$/).test(p.text) && /^[0-9]{3}(?:[.,][0-9]{2})?$/.test(w)) row[row.length - 1] = { text: p.text + w, why: cells.length > 1 ? "both" : "check", part: true }; else row.push({ text: w, why: "both" });
    });
    return row.length ? [row.map(({ text: t, why }) => ({ text: t, why }))] : [];
  });
}
/** The day a word names, and whether it can be read only one way. */
function rpDay(word: string): [string, boolean] | null {
  const t = rpDigits(word).replace(/^[()[\],;:]+|[()[\],;:]+$/g, ""), m = /^(20[0-9]{2})[-/.]([0-9]{1,2})[-/.]([0-9]{1,2})$/.exec(t), n = m ? null : /^([0-9]{1,2})([-/.])([0-9]{1,2})\2(20[0-9]{2})$/.exec(t); if (!m && !n) return null;
  const y = Number(m ? m[1] : n![4]), one = Number(n?.[1]), other = Number(n?.[3]), [a, b] = m ? [Number(m[2]), Number(m[3])] : other > 12 ? [one, other] : [other, one], two = !m && one <= 12 && other <= 12 && one !== other;
  if (a < 1 || a > 12 || b < 1 || b > new Date(Date.UTC(y, a, 0)).getUTCDate()) return null; return [`${y}-${String(a).padStart(2, "0")}-${String(b).padStart(2, "0")}`, !two];
}
export type RpBillField = "supplier" | "number" | "date" | "currency" | "net" | "tax_bp" | "total";
/** The fields of a bill and how sure each is, in basis points, for LynkAcc's draft. currencies: the decimal places of each. What is not there is left out. */
export function rpBill(rows: readonly (readonly RpPiece[])[], currencies: Readonly<Record<string, number>>): { fields: Partial<Record<RpBillField, string | number>>; sure: Partial<Record<RpBillField, number>> } {
  const b = RP.bill, fields: Partial<Record<RpBillField, string | number>> = {}, sure: Partial<Record<RpBillField, number>> = {}, put = (k: RpBillField, v: string | number, bp: number): void => { if (fields[k] === undefined) { fields[k] = v; sure[k] = bp; } };
  const said = rows.map((r) => ` ${r.map((w) => w.text).join(" ")} `.toLowerCase()), edge = (w: string): string => w.replace(/^[()[\].,:;]+|[()[\].,:;]+$/g, ""), bpOf = (w: RpPiece): number => (w.why === "sum" ? b.sum_bp : w.why === "both" ? b.both_bp : b.look_bp);
  const holds = (line: string, words: readonly string[]): boolean => words.some((w) => { if (/[^\u0000-\u007f]/.test(w) || w.includes(" ")) return line.includes(w); for (let at = line.indexOf(w); at >= 0; at = line.indexOf(w, at + 1)) if (!/[a-z0-9]/.test(line[at - 1] ?? "") && !/[a-z0-9]/.test(line[at + w.length] ?? "")) return true; return false; });
  for (const w of rows.flat()) { const c = edge(w.text); if (/^[A-Z]{3}$/.test(c) && Object.hasOwn(currencies, c)) put("currency", c, bpOf(w)); }
  const places = currencies[String(fields.currency ?? "")], amount = (r: readonly RpPiece[]): [number, number] | null => { const f = r.filter((w) => !/[%\u066a\uff05]/.test(w.text) && rpValue(w.text) !== null), l = f[f.length - 1]; if (!l || places === undefined) return null; const v = rpValue(l.text)! * 10 ** places; return v % 100 === 0 ? [v / 100, bpOf(l)] : null; };
  const name = (rows[0] ?? []).map((w) => w.text).join(" ").trim(); if (/\p{L}/u.test(name)) put("supplier", name, b.look_bp);
  for (const r of rows) r.forEach((w, i) => { const day = rpDay(w.text); if (day) put("date", day[0], Math.min(bpOf(w), day[1] ? b.both_bp : b.look_bp)); if (i && rpHasDigit(w.text) && !day && (b.number as readonly string[]).includes(r[i - 1]!.text.toLowerCase().replace(/^:+|:+$/g, ""))) put("number", w.text.replace(/^[.,:;]+|[.,:;]+$/g, ""), b.look_bp); });
  for (let i = rows.length - 1; i >= 0; i--) {   // from the foot: the last total is the one to pay
    const net = holds(said[i]!, b.net), a = amount(rows[i]!); if (net && a) put("net", ...a); else if (a && !net && holds(said[i]!, b.total)) put("total", ...a);
    if (!net && holds(said[i]!, b.tax)) for (const w of rows[i]!) { const m = /^\(?([0-9]{1,2})(?:[.,]([0-9]{1,2}))?[%\u066a\uff05]\)?$/.exec(w.text.replace(/^[:;,]+|[:;,]+$/g, "")); if (m) put("tax_bp", Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")), bpOf(w)); }
  }
  return { fields, sure };
}
