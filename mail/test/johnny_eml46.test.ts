/** EML-46, The needle. One mailbox, 1,000 searches in ten languages, also inside files. EMAILS=5000000 is the size of the plan; the ordinary run is small. Worked out before it runs:
 *  Email n is written in language n mod 10. Its common word is number (row mod 7), row = floor(n / 10). Every language has 80 needles of its own; needle q stands in 1 + q mod 5 emails, those of rows q + 80 * step * j.
 *  Needles 0 to 19 stand in the text, 20 to 39 in the subject, 40 to 59 only inside a file, 60 to 79 in the text and are asked together with the sender and a day. Sum of the needles of one language: 80 needles, 16 of each length 1 to 5, so 16 * 15 = 240 finds, 2,400 in all ten.
 *  Searches 80 to 89 ask one common word: a seventh of the language has it, and the newest fifty come first. 90 to 99 ask for a common word without another word, or one of two words, before a day. */
import { test } from "node:test"; import assert from "node:assert/strict"; import { existsSync, rmSync, statSync } from "node:fs"; import { FileSql } from "../hosts/node/store.js"; import { Mailbox, type Arrival } from "../src/mailbox.js"; import { toParcel, type Parcel } from "../src/parcel.js"; import { Hush, HushSql } from "../src/hush.js"; import type { Sql } from "../src/store.js"; import { mail, PASS, T0, who } from "./help.js";
const ALL = Number(process.env["EMAILS"] ?? 8000), ROWS = Math.floor(ALL / 10), STEP = Math.floor(ROWS / 80 / 5), DAY = 86_400_000, EVERY = Math.floor(6 * 365 * DAY / ALL), DISK = process.env["MAIL_TEST_DISK"];
/** Seven common words, filling, the beginning of a needle, and the letters it is told apart by. */
const L: [string, string[], string, string, string][] = [
  ["en", "meeting invoice garden window coffee letter holiday".split(" "), "we talked about this yesterday and will come back to it soon", "Walnut", "abcdefghij"], ["fr", "réunion facture jardin fenêtre café lettre été".split(" "), "nous en avons parlé hier et nous y reviendrons bientôt", "Éclatée", "abcdefghij"],
  ["de", "Besprechung Rechnung Garten Fenster Straße Brief Übung".split(" "), "wir haben gestern darüber gesprochen und kommen bald zurück", "Grünspecht", "abcdefghij"], ["es", "encuentro factura huerto ventana mañana carta año".split(" "), "hablamos de esto ayer y volveremos pronto sobre el tema", "Cigüeña", "abcdefghij"],
  ["ar", "اجتماع فاتورة حديقة نافذة قهوة رسالة عطلة".split(" "), "تحدثنا عن هذا أمس وسنعود إليه قريبا", "زمرد", "ابتثجحخدذر"], ["ru", "встреча счёт сад окно кофе письмо отпуск".split(" "), "мы говорили об этом вчера и скоро вернёмся", "Снегирь", "абвгдежзик"],
  ["hi", "बैठक चालान बगीचा खिड़की कॉफ़ी पत्र छुट्टी".split(" "), "हमने कल इस पर बात की थी और जल्द लौटेंगे", "नीलकंठ", "कखगघचछजझटठ"], ["ja", "会議 請求書 庭園 窓口 珈琲 手紙 休暇".split(" "), "昨日この件について話しましたので近いうちにまた連絡します", "翡翠", "松竹梅桜菊蘭藤桐楓柳"],
  ["zh", "开会 发票 花园 玻璃 咖啡 信件 假期".split(" "), "我们昨天谈过这件事很快会再联系", "麒麟", "甲乙丙丁戊己庚辛壬癸"], ["ko", "회의 송장 정원 창문 커피 편지 휴가".split(" "), "어제 이야기했고 곧 다시 연락드리겠습니다", "호랑이", "가나다라마바사아자차"]];
const needle = (l: number, q: number): string => L[l]![3] + L[l]![4][Math.floor(q / 10)]! + L[l]![4][q % 10]!, tight = (l: number): boolean => ["ja", "zh"].includes(L[l]![0]), at = (n: number): number => T0 - (ALL - n) * EVERY;
/** Which needle of its language stands in this row, or -1. */
const inRow = (row: number): number => { const q = row % 80, block = (row - q) / 80; return STEP > 0 && block % STEP === 0 && block / STEP < 1 + q % 5 ? q : -1; };
const planted = (l: number, q: number): number[] => Array.from({ length: 1 + q % 5 }, (_x, j) => l + 10 * (q + 80 * STEP * j)).sort((a, b) => b - a);
const at95 = (t: number[]): number => [...t].sort((a, b) => a - b)[Math.ceil(t.length * 0.95) - 1]!;

test("EML-46: the size is the size of the plan", () => { let s = 0; for (let l = 0; l < 10; l++) for (let q = 0; q < 80; q++) s += planted(l, q).length; assert.equal(s, 2400); assert.equal(new Set(L.flatMap((_x, l) => Array.from({ length: 80 }, (_y, q) => needle(l, q)))).size, 800); });
test("EML-46: 1,000 searches in ten languages find exactly the emails they should, also inside files, and none of them takes long", async () => {
  const file = DISK ? `${DISK}/needle.sqlite` : ":memory:", again = !!process.env["AGAIN"] && !!DISK && existsSync(file); /* AGAIN searches the mailbox that a run left lying there */ for (const x of ["", "-wal", "-shm"]) if (!again && DISK && existsSync(file + x)) rmSync(file + x); const plainSql = new FileSql(file, false), /** MAIL_HUSH=1: the lists under our own lock. */ sql: Sql = process.env["MAIL_HUSH"] === "1" ? new HushSql(plainSql, new Hush(new Uint8Array(32).fill(6))) : plainSql, b = new Mailbox(sql, "ama"), ps: Parcel[] = [];
  for (let l = 0; l < 10; l++) ps.push({ ...(await toParcel(mail({ from: who("x@out.example"), to: [who("ama@x.example")], subject: "x", text: "x", date: T0 }), "x@out.example", PASS, T0)).parcel });
  const how: Arrival = { wroteTo: "ama@x.example", steps: [], path: [], up: "", answered: false, bill: false, mine: ["ama@x.example"], now: T0 }; let files = again ? 600 : 0; const began = Date.now();
  for (let from = again ? ALL : 0; from < ALL; from += 1000) sql.tx(() => { for (let n = from; n < Math.min(ALL, from + 1000); n++) {
    const l = n % 10, row = Math.floor(n / 10), q = inRow(row), w = L[l]!, gap = tight(l) ? "" : " ", common = w[1][row % 7]!, k = q < 0 ? "" : needle(l, q), body = [w[2], common, q >= 0 && (q < 20 || q >= 60) ? k : "", w[2]].filter(Boolean).join(gap), subject = `${common} ${n}${q >= 20 && q < 40 ? ` ${k}` : ""}`, s = `s${n % 997}@out.example`, f = q >= 40 && q < 60;
    b.deliver({ ...ps[l]!, family: `f${n}`, raw: `co/c/raw/${n}`, mid: `m${n}@out.example`, size: 50_000, at: at(n), date: at(n), from: who(s, `Sender ${n % 997}`), subject, preview: body.slice(0, 80), words: body, files: f ? [{ name: `paper-${n}.pdf`, type: "application/pdf", size: 4000, inline: false, cid: "", path: "1", risk: "" }] : [] }, { ...how, now: at(n) });
    if (f) { files++; b.keepInside(`f${n}`, [{ name: `paper-${n}.pdf`, text: `${w[2]}${gap}${k}${gap}${w[2]}` }], at(n)); }
  } });
  assert.equal(files, 600); console.log(`${ALL} emails in ${Math.round((Date.now() - began) / 1000)} s`); const took: number[] = [], slow: string[] = [];
  const find = (words: string): number[] => { const a = performance.now(), r = b.search(words, { now: T0, limit: 50, inside: true }), ms = performance.now() - a; took.push(ms); if (ms > 100) slow.push(`${ms.toFixed(0)} ms: ${words}`); assert.deepEqual(r.wrong, []); return r.rows.map((x) => Number(x.id.slice(1))); };
  const newest = (l: number, ok: (row: number) => boolean, before = Infinity): number[] => { const out: number[] = []; for (let row = ROWS - 1; row >= 0 && out.length < 50; row--) { const n = l + 10 * row; if (at(n) < before && ok(row)) out.push(n); } return out; };
  for (let q = 0; q < 100; q++) for (let l = 0; l < 10; l++) {
    const w = L[l]![1];
    if (q < 60) assert.deepEqual(find(needle(l, q)), planted(l, q), needle(l, q));
    else if (q < 80) { const all = planted(l, q), one = all[0]!, day = new Date(at(one) - DAY).toISOString().slice(0, 10); assert.deepEqual(find(`${needle(l, q)} from:s${one % 997}@out.example after:${day}`), all.filter((n) => n % 997 === one % 997 && at(n) >= at(one) - 2 * DAY)); }
    else if (q < 90) { const k = q % 7; assert.deepEqual(find(w[k]!), newest(l, (r) => r % 7 === k), w[k]); }
    else { const k = q % 7, o = (q + 3) % 7, half = at(Math.floor(ALL / 2)), day = new Date(half).toISOString().slice(0, 10), before = Date.parse(day); assert.deepEqual(q % 2 ? find(`${w[k]} -${w[o]} before:${day}`) : find(`${w[k]} OR ${w[o]} before:${day}`), newest(l, (r) => r % 7 === k || q % 2 === 0 && r % 7 === o, before)); }
  }
  console.log(`${took.length} searches: 95 of 100 under ${at95(took).toFixed(1)} ms, the slowest ${Math.max(...took).toFixed(1)} ms`); for (const x of slow.slice(0, 20)) console.log(x);
  for (const [name, f] of [["the inbox", () => b.list("inbox", { limit: 50 })], ["all mail", () => b.list("all", { limit: 50 })], ["the numbers beside the lists", () => b.counts()]] as [string, () => unknown][]) { const a = performance.now(); f(); const ms = performance.now() - a; console.log(`${name}: ${ms.toFixed(1)} ms`); assert.ok(ms < 1000, name); }
  const c = b.counts(); assert.deepEqual([c.emails, c.bytes], [ALL, ALL * 50_000]); if (DISK) console.log(`the mailbox takes ${Math.round(statSync(file).size / 1e6)} MB beside the emails themselves`);
  assert.equal(took.length, 1000); assert.ok(at95(took) < 500); assert.ok(Math.max(...took) < 2000); for (const x of ["", "-wal", "-shm"]) if (DISK && existsSync(file + x)) rmSync(file + x);
});
