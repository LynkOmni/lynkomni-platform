/** Paper letters: photos of the pages become one email. It shows the pages, holds their words so it can be found, and a PDF to pass on. It came from nobody's mailbox, and it always says so. */
import { join, utf8 } from "./bytes.js";
import { buildMail } from "./build.js";
import { NOWHERE } from "./address.js";
import type { Picture } from "./picture.js";
import { mustBe as need } from "./deeds.js";
export const PAGES = 20, PAGE_MOST = 4 * 1024 * 1024, PAPER_MOST = 20 * 1024 * 1024;
/** What a mailbox keeps about a letter on paper: who put it in, and when. */
export interface OnPaper { by: string; at: number }

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), flat = (s: string): string => s.normalize("NFC").replace(/[\u0000-\u001f\u007f\u200b\u202a-\u202e\u2060-\u2069\ufeff]+/g, " ").replace(/\s+/g, " ").trim();
/** The same sender on paper is always the same name here, so their letters stand together; nothing can ever be sent there. */
export async function paperName(name: string): Promise<string> {
  const key = flat(name).toLocaleLowerCase(), h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(key) as Uint8Array<ArrayBuffer>))].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join(""), word = key.normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, ""); return `${word ? `${word}-` : ""}${h}@${NOWHERE}`;
}

/** How many colours stand in a JPEG, and how it was held. */
function inside(b: Uint8Array): { parts: number; way: number; w: number; h: number } {
  let i = 2, way = 1; while (i + 9 < b.length) { if (b[i] !== 0xff) break; const k = b[i + 1]!, n = (b[i + 2]! << 8) | b[i + 3]!; if (k === 0xe1 && b[i + 4] === 0x45) way = b[i + 29] ?? 1; if (k >= 0xc0 && k <= 0xcf && k !== 0xc4 && k !== 0xc8 && k !== 0xcc) return { parts: b[i + 9]!, way, h: (b[i + 5]! << 8) | b[i + 6]!, w: (b[i + 7]! << 8) | b[i + 8]! }; i += 2 + n; } need(false, "picture_damaged"); return { parts: 0, way, w: 0, h: 0 };
}
/** The pages as one PDF, each filling an A4 sheet as far as it goes, upright. The pictures go in as they are, so nothing gets worse. */
export function pdfOf(pages: Picture[], title: string): Uint8Array {
  const out: Uint8Array[] = [], at: number[] = []; let size = 0; const put = (x: Uint8Array | string): void => { const b = typeof x === "string" ? Uint8Array.from(x, (c) => c.charCodeAt(0)) : x; out.push(b); size += b.length; }, obj = (n: number, head: string, body?: Uint8Array): void => { at[n] = size; put(`${n} 0 obj\n${head}`); if (body) { put("\nstream\n"); put(body); put("\nendstream"); } put("\nendobj\n"); };
  const words = `FEFF${Array.from(flat(title).slice(0, 200), (c) => [...Array(c.length).keys()].map((i) => c.charCodeAt(i).toString(16).padStart(4, "0")).join("")).join("").toUpperCase()}`; put("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"); obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_p, i) => `${4 + i * 3} 0 R`).join(" ")}] >>`); obj(3, `<< /Title <${words}> >>`);
  pages.forEach((p, i) => {
    const n = 4 + i * 3, j = inside(p.bytes), turn = j.way > 4, wide = p.width > p.height, [W, H] = wide ? [842, 595] : [595, 842], k = Math.min(W / p.width, H / p.height), w = p.width * k, h = p.height * k, x = (W - w) / 2, y = (H - h) / 2, f = (v: number): string => v.toFixed(2).replace(/\.?0+$/, "") || "0";
    const m = !turn ? j.way === 3 ? [-w, 0, 0, -h, x + w, y + h] : [w, 0, 0, h, x, y] : j.way === 6 || j.way === 5 ? [0, -h, w, 0, x, y + h] : [0, h, -w, 0, x + w, y], draw = utf8(`q ${m.map(f).join(" ")} cm /P Do Q`);
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`); obj(n + 1, `<< /Length ${draw.length} >>`, draw);
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${j.w} /Height ${j.h} /ColorSpace /${j.parts === 1 ? "DeviceGray" : j.parts === 4 ? "DeviceCMYK" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode${j.parts === 4 ? " /Decode [1 0 1 0 1 0 1 0]" : ""} /Length ${p.bytes.length} >>`, p.bytes);
  });
  const all = 4 + pages.length * 3, from = size; put(`xref\n0 ${all}\n0000000000 65535 f \n${Array.from({ length: all - 1 }, (_x, i) => `${String(at[i + 1]).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${all} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${from}\n%%EOF\n`); return join(out);
}
/** What the first words of a letter say about it. The person sees it before anything is kept, and can change it. */
export function letterSays(text: string): { from: string; subject: string } {
  const l = text.split("\n").map(flat).filter(Boolean), s = l.map((x) => /^(?:subject|re|regarding|betreff|betr\.?|objet|asunto|assunto|oggetto|onderwerp|konu|perihal)\s*[:.]\s*(.{3,})$/iu.exec(x)?.[1]).find(Boolean) ?? ""; return { from: (l.find((x) => /\p{L}{2}/u.test(x) && !/^(?:page|seite)\b/i.test(x)) ?? "").slice(0, 100), subject: s.slice(0, 200) };
}
export interface Letter { pages: Picture[]; from: string; subject: string; date: number; words: string; mid: string; to: { name: string; address: string }; say: { page: string; words: string } }
export async function paperMail(d: Letter): Promise<Uint8Array> {
  need(d.pages.length > 0, "paper_none"); need(d.pages.length <= PAGES, "paper_pages", String(PAGES)); need(d.pages.every((p) => p.type === "image/jpeg"), "picture_kind"); need(d.pages.reduce((n, p) => n + p.bytes.length, 0) <= PAPER_MOST, "paper_large"); const name = flat(d.from).slice(0, 100), subject = flat(d.subject).slice(0, 300), words = d.words.replace(/\r\n?/g, "\n").trim().slice(0, 100_000); need(name, "paper_from"); need(subject, "paper_subject");
  const n = (i: number): string => flat(d.say.page).slice(0, 60).replace("{n}", String(i + 1)), paras = words.split(/\n{2,}/).filter((x) => x.trim()).map((p) => `<p dir="auto">${esc(p.trim()).replace(/\n/g, "<br>")}</p>`).join(""), file = subject.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "letter";
  return buildMail({ from: { name, address: await paperName(name) }, to: [d.to], subject, date: d.date, mid: d.mid, text: words, html: `${d.pages.map((_p, i) => `<p><img src="cid:page${i + 1}" alt="${esc(n(i))}" style="max-width:100%;height:auto"></p>`).join("")}${paras ? `<h3>${esc(flat(d.say.words).slice(0, 60))}</h3>${paras}` : ""}`, files: [...d.pages.map((p, i) => ({ name: `page-${i + 1}.jpg`, type: "image/jpeg", bytes: p.bytes, cid: `page${i + 1}` })), { name: `${file}.pdf`, type: "application/pdf", bytes: pdfOf(d.pages, subject) }] });
}
