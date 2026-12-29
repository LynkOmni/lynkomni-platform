/** Finished results as files and print (owner rule 2026-12-02: every finished process can be exported, printed and sent). One
 *  document model for every service: a title, who and what period it is for, when it was made, and sections of tables or lines,
 *  built only from the service's real figures. From it come a Word document (.docx), an Excel workbook (.xlsx), a CSV file and a
 *  page laid out for print (and Save as PDF in the print dialog). Files are made on the device with no network and no outside
 *  library: Office Open XML parts in a plain zip. Text keeps its own script and direction (dir "rtl" sets right-to-left in every
 *  format). Amounts arrive already formatted for people plus their whole minor units for spreadsheets, never as floats. */

export interface DocTable { head: readonly string[]; rows: readonly (readonly DocCell[])[]; num?: readonly number[] }
/** A cell: the text people read, and for an amount its whole minor units and the number of decimals (for spreadsheets). */
export type DocCell = string | { text: string; minor: number; decimals: number };
export interface DocSection { heading: string; table?: DocTable; lines?: readonly string[] }
export interface OutDoc { title: string; about: readonly string[]; sections: readonly DocSection[]; lang: string; dir: "ltr" | "rtl"; file: string; /** The business's own logo (a picture inside the page) and colour on print and PDF, where its look applies. */ mark?: { logo: string | null; colour: string | null } }
export const OUTPUT_KINDS = ["print", "pdf", "docx", "xlsx", "csv"] as const;
export type OutputKind = typeof OUTPUT_KINDS[number];

const outText = (c: DocCell): string => (typeof c === "string" ? c : c.text);
const outXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
/** A file name people can keep: letters and digits of any script, others become hyphens. */
export const fileName = (base: string, ext: string): string => `${base.normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "lynkomni"}.${ext}`;

// ---- CSV ----------------------------------------------------------------------------------------------------------------------
/** CSV of every table, one block per section, with a byte order mark so spreadsheets read every script correctly. */
export function toCsv(d: OutDoc): string {
  const safe = (s: string): string => (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-[\d\p{Sc}]/u.test(s)) ? `'${s}` : s);   // a cell never runs as a formula
  const q = (raw: string): string => { const s = safe(raw); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const out: string[] = [q(d.title), ...d.about.map(q)];
  for (const s of d.sections) {
    out.push("", q(s.heading));
    if (s.table) { out.push(s.table.head.map(q).join(",")); for (const r of s.table.rows) out.push(r.map((c) => q(outText(c))).join(",")); }
    for (const l of s.lines ?? []) out.push(q(l));
  }
  return "﻿" + out.join("\r\n");
}

// ---- print (and Save as PDF) ----------------------------------------------------------------------------------------------------
/** A complete page for printing: A4, the registered fonts of the page that prints it, tables that repeat their heading on each page. */
export function toPrintHtml(d: OutDoc): string {
  const table = (t: DocTable): string => `<table><thead><tr>${t.head.map((h, i) => `<th${t.num?.includes(i) ? ' class="n"' : ""}>${outXml(h)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c, i) => `<td${t.num?.includes(i) ? ' class="n"' : ""}>${outXml(outText(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const body = d.sections.map((s) => `<section><h2>${outXml(s.heading)}</h2>${s.table ? table(s.table) : ""}${(s.lines ?? []).map((l) => `<p>${outXml(l)}</p>`).join("")}</section>`).join("");
  return `<!DOCTYPE html><html lang="${outXml(d.lang)}" dir="${d.dir}"><head><meta charset="utf-8"><title>${outXml(d.title)}</title><style>
@page { size: A4; margin: 16mm; }
body { font: 11pt/1.4 var(--font-body, sans-serif); color: #000; margin: 0; }
h1 { font-size: 16pt; margin: 0 0 4pt; } h2 { font-size: 12pt; margin: 14pt 0 6pt; break-after: avoid; } .about { margin: 0; color: #333; }
table { border-collapse: collapse; inline-size: 100%; } thead { display: table-header-group; } tr { break-inside: avoid; }
th, td { text-align: start; padding: 4pt 6pt; border-block-end: 0.5pt solid #999; } th { font-weight: 700; } .n { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
${d.mark?.colour && /^#[0-9a-f]{6}$/i.test(d.mark.colour) ? `body { border-block-start: 4pt solid ${d.mark.colour}; padding-block-start: 8pt; }\n` : ""}.mark { display: block; inline-size: 48pt; block-size: 48pt; margin: 0 0 8pt; }
</style></head><body>${d.mark?.logo?.startsWith("data:image/") ? `<svg class="mark" role="img" aria-label="${outXml(d.title)}" viewBox="0 0 100 100"><image href="${outXml(d.mark.logo)}" width="100" height="100" preserveAspectRatio="xMidYMid meet"/></svg>` : ""}<h1>${outXml(d.title)}</h1>${d.about.map((a) => `<p class="about">${outXml(a)}</p>`).join("")}${body}</body></html>`;
}

// ---- a plain zip (stored, no compression) -------------------------------------------------------------------------------------
const CRC_TABLE = ((): number[] => { const t: number[] = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
export function crc32(b: Uint8Array): number { let c = 0xFFFFFFFF; for (const x of b) c = CRC_TABLE[(c ^ x) & 0xFF]! ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/** The bytes of a zip holding these files, stored as they are (Office opens stored parts like compressed ones). */
export function zip(files: readonly [string, string][]): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], central: Uint8Array[] = []; let offset = 0;
  const head = (size: number): [Uint8Array, DataView] => { const a = new Uint8Array(size); return [a, new DataView(a.buffer)]; };
  for (const [name, text] of files) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const [lh, lv] = head(30);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true); lv.setUint16(12, 0x21, true); lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, nm.length, true); lv.setUint16(28, 0, true);
    parts.push(lh, nm, data);
    const [ch, cv] = head(46);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true); cv.setUint16(14, 0x21, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, nm.length, true); cv.setUint32(42, offset, true);
    central.push(ch, nm);
    offset += 30 + nm.length + data.length;
  }
  const size = central.reduce((s, x) => s + x.length, 0), [eh, ev] = head(22);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, size, true); ev.setUint32(16, offset, true);
  const all = [...parts, ...central, eh], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0;
  for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

// ---- Word (.docx) -------------------------------------------------------------------------------------------------------------
const OUT_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
export function toDocx(d: OutDoc): Uint8Array {
  const rtl = d.dir === "rtl", bidi = rtl ? "<w:bidi/>" : "", rr = rtl ? "<w:rtl/>" : "";
  const run = (t: string, bold = false, size = 22): string => `<w:r><w:rPr>${bold ? "<w:b/>" : ""}${rr}<w:sz w:val="${size}"/><w:lang w:val="${outXml(d.lang)}"/></w:rPr><w:t xml:space="preserve">${outXml(t)}</w:t></w:r>`;
  const para = (t: string, bold = false, size = 22, end = false): string => `<w:p><w:pPr>${bidi}${end ? '<w:jc w:val="end"/>' : ""}</w:pPr>${run(t, bold, size)}</w:p>`;
  const table = (t: DocTable): string => {
    const cell = (c: string, i: number, bold: boolean): string => `<w:tc><w:tcPr><w:tcBorders><w:bottom w:val="single" w:sz="4" w:color="999999"/></w:tcBorders></w:tcPr>${para(c, bold, 20, !!t.num?.includes(i))}</w:tc>`;
    const colW = Math.floor(9900 / Math.max(1, t.head.length));
    return `<w:tbl><w:tblPr>${rtl ? "<w:bidiVisual/>" : ""}<w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>${t.head.map(() => `<w:gridCol w:w="${colW}"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>${t.head.map((h, i) => cell(h, i, true)).join("")}</w:tr>${t.rows.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, i) => cell(outText(c), i, false)).join("")}</w:tr>`).join("")}</w:tbl>`;
  };
  const body = [para(d.title, true, 32), ...d.about.map((a) => para(a, false, 20)),
    ...d.sections.map((s) => para(s.heading, true, 26) + (s.table ? table(s.table) : "") + (s.lines ?? []).map((l) => para(l)).join(""))].join("");
  return zip([
    ["[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ["_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ["word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${OUT_W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000"/>${bidi}</w:sectPr></w:body></w:document>`],
  ]);
}

// ---- Excel (.xlsx) ------------------------------------------------------------------------------------------------------------
/** One sheet per section with a table; amounts are real numbers (exact: whole minor units divided once by a power of ten). */
export function toXlsx(d: OutDoc): Uint8Array {
  const sheets = d.sections.filter((s) => s.table);
  const col = (i: number): string => { let s = "", n = i + 1; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const num = (c: { minor: number; decimals: number }): string => { const neg = c.minor < 0, a = String(Math.abs(c.minor)).padStart(c.decimals + 1, "0"); return (neg ? "-" : "") + (c.decimals ? `${a.slice(0, -c.decimals)}.${a.slice(-c.decimals)}` : a); };
  const cellXml = (c: DocCell, r: number, i: number, bold: boolean): string => typeof c === "string"
    ? `<c r="${col(i)}${r}" t="inlineStr"${bold ? ' s="1"' : ""}><is><t xml:space="preserve">${outXml(c)}</t></is></c>`
    : `<c r="${col(i)}${r}" s="2"><v>${num(c)}</v></c>`;
  const sheetXml = (s: DocSection): string => {
    const t = s.table!, rows = [`<row r="1">${cellXml(s.heading, 1, 0, true)}</row>`, `<row r="2">${t.head.map((h, i) => cellXml(h, 2, i, true)).join("")}</row>`,
      ...t.rows.map((r, j) => `<row r="${j + 3}">${r.map((c, i) => cellXml(c, j + 3, i, false)).join("")}</row>`)];
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${d.dir === "rtl" ? '<sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews>' : ""}<sheetData>${rows.join("")}</sheetData></worksheet>`;
  };
  const names = sheets.map((s, i) => (s.heading.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet") + (sheets.slice(0, i).some((x) => x.heading === s.heading) ? ` ${i + 1}` : ""));
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return zip([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${outXml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/></font><font><b/><sz val="11"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)] as [string, string]),
  ]);
}

/** The file for a kind: its name, type and bytes (or text). Print and PDF have no file here: the print window prints toPrintHtml
 *  and saves it as a PDF (a PDF made by LynkOmni's own renderer for email attachments is ledger later item pdf_renderer). */
export function outputFile(d: OutDoc, kind: Exclude<OutputKind, "print" | "pdf">): { name: string; type: string; data: Uint8Array | string } {
  if (kind === "csv") return { name: fileName(d.file, "csv"), type: "text/csv;charset=utf-8", data: toCsv(d) };
  if (kind === "docx") return { name: fileName(d.file, "docx"), type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", data: toDocx(d) };
  return { name: fileName(d.file, "xlsx"), type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", data: toXlsx(d) };
}

/** The row of output buttons under a finished result (acts "<act>:<kind>", words of_out_*). */
export function outputsHtml(t: (k: string) => string, esc: (s: string) => string, act = "out", cls = "secondary"): string {
  return `<div class="acl-acts out-row" role="group" aria-label="${esc(t("of_out_label"))}"><span class="out-label">${esc(t("of_out_label"))}</span>${OUTPUT_KINDS.map((k) => `<button class="${cls}" data-act="${act}:${k}">${esc(t(`of_out_${k}`))}</button>`).join("")}</div>`;
}

/** A whole page to the print window, through a hidden frame (the print dialog also saves as PDF). */
export function printPage(html: string): void {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true"); f.style.position = "fixed"; f.style.inlineSize = "0"; f.style.blockSize = "0"; f.style.border = "0";
  f.srcdoc = html; document.body.appendChild(f);
  f.onload = () => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60000); };
}
/** In a browser: save the file, or print the page through a hidden frame (the print dialog also saves as PDF). */
export function deliverOutput(d: OutDoc, kind: OutputKind): void {
  if (typeof document === "undefined") return;
  if (kind === "print" || kind === "pdf") {
    printPage(toPrintHtml(d));
    return;
  }
  const file = outputFile(d, kind), blob = new Blob([file.data as BlobPart], { type: file.type });
  const plain = (): void => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  // A page shown inside a host that saves files for it (the review viewer the owner opens) hands the file to the host;
  // the person still confirms there. Anywhere else, the browser's own download.
  const host = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  if (!host?.use) { plain(); return; }
  void host.use("downloads").then((dl) => {
    const save = (dl as { save?: (r: { filename: string; data: Blob }) => Promise<unknown> } | null)?.save;
    if (!save) { plain(); return; }
    save({ filename: file.name, data: blob }).catch(() => undefined);   // declined or not possible: nothing is saved and nothing else happens
  }, plain);
}

/** The outputs row for a page whose finished results are its tables: added only when the page shows a table (an editable grid
 *  is typing, not a result). The act is "<act>:<kind>"; the host turns it into a file with screenDoc. */
export function withOutputs(html: string, t: (k: string) => string, esc: (s: string) => string, act: string): string {
  return /<table class="of-table(?! dg)|<ul[^>]* data-out-head=/.test(html) ? `${html}${outputsHtml(t, esc, act)}` : html;
}

/** What a page shows as a result: a table, or a short list whose heads are in data-out-head and whose cells carry data-out. */
const OUT_SHOWN = "table.of-table:not(.dg), ul[data-out-head]";

/** One OutDoc from the very figures on screen: every result table of the page the pressed button belongs to, each under the
 *  heading above it, cells as shown (buttons and typing boxes left out). Amounts stay the text the page shows, never floats. */
export function screenDoc(act: string, title: string, about: readonly string[]): OutDoc | null {
  if (typeof document === "undefined") return null;
  const btn = document.querySelector(`[data-act^="${act}:"]`);
  let root: Element | null = btn?.parentElement ?? null;
  while (root && !root.querySelector(OUT_SHOWN)) root = root.parentElement;
  if (!root) return null;
  const text = (el: Element): string => { const c = el.cloneNode(true) as Element; c.querySelectorAll("button, input, select, textarea, .sr-only, .acl-acts").forEach((x) => x.remove()); return (c.textContent ?? "").replace(/\s+/g, " ").trim(); };
  const sections: DocSection[] = [];
  root.querySelectorAll(OUT_SHOWN).forEach((tb) => {
    if (tb.parentElement?.closest("ul[data-out-head]")) return;
    let h: Element | null = tb.closest(".dg-wrap") ?? tb, heading = "";
    while (h && !heading) { let p = h.previousElementSibling; while (p && !/^H[1-3]$/.test(p.tagName)) p = p.previousElementSibling; if (p) heading = text(p); h = h.parentElement; if (h === root.parentElement) break; }
    const list = tb.getAttribute("data-out-head");
    if (list !== null) { sections.push({ heading: heading || title, table: { head: list.split("|"), rows: [...tb.children].map((li) => [...li.querySelectorAll("[data-out]")].map(text)) } }); return; }
    const head = [...tb.querySelectorAll("thead th")].map(text), keep = head.map((x) => x !== "");
    const rows = [...tb.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map(text).filter((_, i) => keep[i] ?? true));
    sections.push({ heading: heading || title, table: { head: head.filter((x) => x !== ""), rows } });
  });
  const root2 = document.documentElement;
  return { title, about, sections, lang: root2.lang || "en", dir: root2.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${about[0] ?? ""}`.trim() };
}
