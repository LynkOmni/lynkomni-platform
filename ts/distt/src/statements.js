/** Bank statement files, read in the layouts banks give them (LynkAcc test 001, fix 4): the port of core/statements.py; both
 *  agree on contract/vectors/statements.v1.json (python3 tools/statements_vectors.py after a change). A file becomes rows of the
 *  Move in kind bank_statement (date, amount, reference, description, kind) that the same check report decides on; an Excel
 *  file is turned into rows by readXlsx first. Nothing is guessed: a value that cannot be read stays as written. */
export const ST_HEADER = ["date", "amount", "reference", "description", "kind"];
const ST_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const ST_NAMES = {
    date: ["DATE", "BOOKINGDATE", "TRANSACTIONDATE", "POSTINGDATE", "VALUEDATE", "TXNDATE", "POSTED", "DATUM", "BUCHUNGSDATUM", "BUCHUNGSTAG", "FECHA", "DATEOPERATION", "DATEDOPERATION", "DATA", "DATAOPERAZIONE", "DATUMBOEKING", "TARIKH"],
    amount: ["AMOUNT", "TRANSACTIONAMOUNT", "VALUE", "AMT", "BETRAG", "IMPORTE", "MONTANT", "VALOR", "IMPORTO", "BEDRAG", "MONTO", "JUMLAH", "KIASI"],
    in: ["MONEYIN", "CREDIT", "CREDITS", "DEPOSIT", "DEPOSITS", "PAIDIN", "CR", "RECEIPTS"],
    out: ["MONEYOUT", "DEBIT", "DEBITS", "WITHDRAWAL", "WITHDRAWALS", "PAIDOUT", "DR", "PAYMENTS"],
    reference: ["REFERENCE", "REF", "CHEQUE", "CHEQUENO", "CHECK", "CHECKNO", "CHECKNUMBER", "DOCUMENT", "TRANSACTIONID", "FITID", "REFERENZ", "REFERENCIA", "REFERENCE2", "RIFERIMENTO", "KENMERK"],
    description: ["DESCRIPTION", "DETAILS", "NARRATIVE", "NARRATION", "MEMO", "PARTICULARS", "PAYEE", "NAME", "TEXT", "VERWENDUNGSZWECK", "BUCHUNGSTEXT", "CONCEPTO", "DESCRIPCION", "LIBELLE", "DESCRICAO", "DESCRIZIONE", "OMSCHRIJVING", "KETERANGAN", "MAELEZO"],
    kind: ["TYPE", "KIND", "TRANSACTIONTYPE", "TRNTYPE"],
    balance: ["BALANCE", "RUNNINGBALANCE"],
};
const ST_KINDS = { CHECK: "cheque", CHEQUE: "cheque", CHQ: "cheque", DIRECTDEBIT: "direct_debit", DIRECTDEP: "transfer", XFER: "transfer",
    TRANSFER: "transfer", TRF: "transfer", CASH: "cash", ATM: "cash", POS: "card", CARD: "card", FEE: "other", SRVCHG: "other", INT: "other", DD: "direct_debit", DIRECTDEBITS: "direct_debit", MOBILE: "mobile" };
const stKey = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, "");
function stReal(y, m, d) {
    if (!Number.isInteger(y) || m < 1 || m > 12 || d < 1 || y < 1)
        return null;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d)
        return null;
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
/** A statement date in the common layouts; YYYY-MM-DD or null. */
export function readDate(text, monthFirst = false, year = null) {
    const t = String(text).trim();
    let m = /^(\d{4})-?(\d{2})-?(\d{2})(?:[T ].*)?$/.exec(t) ?? /^(\d{4})(\d{2})(\d{2})\d*(?:\[.*\])?(?:\.\d+)?$/.exec(t);
    if (m)
        return stReal(+m[1], +m[2], +m[3]);
    m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(t);
    if (m) {
        const a = +m[1], b = +m[2];
        let y = +m[3];
        if (y < 100)
            y += 2000;
        return monthFirst ? stReal(y, a, b) : stReal(y, b, a);
    }
    const mm = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?(?:\s+(\d{4}))?$/.exec(t), dd = /^(\d{1,2})[\s\-]([A-Za-z]{3})[a-z]*\.?[\s\-]?(\d{4}|\d{2})?$/.exec(t);
    let mon, day, yr;
    if (mm) {
        mon = mm[1];
        day = mm[2];
        yr = mm[3];
    }
    else if (dd) {
        mon = dd[2];
        day = dd[1];
        yr = dd[3];
    }
    else
        return null;
    if (!ST_MONTHS.includes(mon.toUpperCase()))
        return null;
    const y = yr ? +yr + (yr.length === 2 ? 2000 : 0) : year;
    return y ? stReal(y, ST_MONTHS.indexOf(mon.toUpperCase()) + 1, +day) : null;
}
/** A statement amount as a plain signed decimal string, or null. */
export function readAmount(text) {
    let t = String(text).trim().replace(/ /g, "").replace(/ /g, "");
    if (!t)
        return null;
    let neg = false;
    const u = t.toUpperCase();
    if (u.endsWith("DR") || u.endsWith("CR")) {
        neg = u.endsWith("DR");
        t = t.slice(0, -2);
    }
    if (t.startsWith("(") && t.endsWith(")")) {
        neg = true;
        t = t.slice(1, -1);
    }
    t = t.replace(/^[^\d\-+(]+/, "").replace(/[^\d.,\-]+$/, "");
    if (t.endsWith("-")) {
        neg = true;
        t = t.slice(0, -1);
    }
    if (t.startsWith("-")) {
        neg = true;
        t = t.slice(1);
    }
    else if (t.startsWith("+"))
        t = t.slice(1);
    t = t.replace(/^[^\d]+/, "");
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t))
        t = t.replace(/\./g, "").replace(",", ".");
    else if (/^\d+,\d{1,2}$/.test(t))
        t = t.replace(",", ".");
    else
        t = t.replace(/,/g, "");
    if (!/^\d+(\.\d+)?$/.test(t))
        return null;
    if (/^0+(\.0+)?$/.test(t))
        return t;
    return (neg ? "-" : "") + t;
}
const stKind = (text) => { const k = stKey(text); return k ? ST_KINDS[k] ?? "other" : ""; };
/** CSV rows with the delimiter found in the header (tab, semicolon or comma) and quoted cells kept whole. */
export function splitCsv(text) {
    const lines = String(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim());
    if (!lines.length)
        return [];
    const head = lines[0], count = (c) => head.split(c).length - 1;
    const sep = head.includes("\t") ? "\t" : count(";") > count(",") ? ";" : ",";
    return lines.map((line) => {
        const cells = [];
        let cur = "", q = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (q) {
                if (ch === '"' && line[i + 1] === '"') {
                    cur += '"';
                    i++;
                }
                else if (ch === '"')
                    q = false;
                else
                    cur += ch;
            }
            else if (ch === '"')
                q = true;
            else if (ch === sep) {
                cells.push(cur);
                cur = "";
            }
            else
                cur += ch;
        }
        cells.push(cur);
        return cells.map((c) => c.trim());
    });
}
function stKindFrom(ref, desc) {
    for (const w of `${ref} ${desc}`.toUpperCase().match(/[A-Z]+/g) ?? []) {
        if (["CHQ", "CHEQUE", "CHECK"].includes(w))
            return "cheque";
        if (w === "DD")
            return "direct_debit";
        if (["TRF", "TRANSFER", "XFER"].includes(w))
            return "transfer";
    }
    return "other";
}
/** Rows with a header (CSV or a sheet): the columns are found by their names. */
export function fromTable(rows, monthFirst = false, year = null) {
    if (!rows.length)
        return { format: "csv", header: [...ST_HEADER], rows: [], opening: null, closing: null, missing: ["date", "amount"] };
    const columns = (row) => { const head = row.map(stKey), found = {}; for (const [name, words] of Object.entries(ST_NAMES))
        head.forEach((h, i) => { if (words.includes(h) && !(name in found))
            found[name] = i; }); return found; };
    // a bank's export often starts with a title and the account before its header row: the header is the first of the first ten rows
    // that names a date and an amount (or money in and out); without one, the first row
    const found = rows.slice(0, 10).findIndex((r) => { const c = columns(r); return "date" in c && ("amount" in c || "in" in c || "out" in c); }), start = found < 0 ? 0 : found;
    const col = columns(rows[start]);
    const missing = [...("date" in col ? [] : ["date"]), ...("amount" in col || "in" in col || "out" in col ? [] : ["amount"])];
    const out = [];
    let closing = null;
    for (const r of rows.slice(start + 1)) {
        const g = (c) => (c in col && col[c] < r.length ? (r[col[c]] ?? "").trim() : "");
        if (!r.some((x) => x.trim()))
            continue;
        let amount, raw;
        if ("amount" in col) {
            amount = readAmount(g("amount"));
            raw = g("amount");
        }
        else {
            const ain = g("in") ? readAmount(g("in")) : null, aout = g("out") ? readAmount(g("out")) : null;
            amount = ain && !aout ? ain : aout && !ain ? `-${aout.replace(/^-+/, "")}` : null;
            raw = g("in") || g("out");
        }
        const date = readDate(g("date"), monthFirst, year);
        out.push([date ?? g("date"), amount ?? raw, g("reference"), g("description"), stKind(g("kind")) || stKindFrom(g("reference"), g("description"))]);
        if (g("balance"))
            closing = readAmount(g("balance"));
    }
    return { format: "csv", header: [...ST_HEADER], rows: out, opening: null, closing, missing };
}
const stTag = (block, name) => (new RegExp(`<${name}>\\s*([^<\\r\\n]*)`).exec(block)?.[1] ?? "").trim();
export function fromOfx(text) {
    const rows = [];
    for (const m of text.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/g)) {
        const b = m[1], date = readDate(stTag(b, "DTPOSTED").slice(0, 8)), ref = stTag(b, "CHECKNUM") || stTag(b, "REFNUM") || stTag(b, "FITID");
        rows.push([date ?? stTag(b, "DTPOSTED"), readAmount(stTag(b, "TRNAMT")) ?? stTag(b, "TRNAMT"), ref, [stTag(b, "NAME"), stTag(b, "MEMO")].filter(Boolean).join(" "), stTag(b, "CHECKNUM") ? "cheque" : stKind(stTag(b, "TRNTYPE")) || "other"]);
    }
    const led = /<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|$)/.exec(text);
    return { format: "ofx", header: [...ST_HEADER], rows, opening: null, closing: led ? readAmount(stTag(led[1], "BALAMT")) : null, missing: [] };
}
export function fromCamt(text) {
    const rows = [];
    for (const m of text.matchAll(/<Ntry>([\s\S]*?)<\/Ntry>/g)) {
        const b = m[1], amt = /<Amt[^>]*>([^<]+)<\/Amt>/.exec(b), ind = /<CdtDbtInd>([^<]+)<\/CdtDbtInd>/.exec(b), dt = /<BookgDt>\s*<Dt(?:Tm)?>([^<]+)<\/Dt(?:Tm)?>/.exec(b);
        const ref = /<(?:NtryRef|AcctSvcrRef|EndToEndId|ChqNb)>([^<]+)<\//.exec(b), desc = /<(?:Ustrd|AddtlNtryInf)>([^<]+)<\//.exec(b);
        let a = amt ? readAmount(amt[1]) : null;
        if (a !== null && ind && ind[1].trim() === "DBIT" && !a.startsWith("-"))
            a = `-${a}`;
        const chq = /<ChqNb>/.test(b) || /<Cd>CHK<\/Cd>/.test(b);
        rows.push([dt ? readDate(dt[1].slice(0, 10)) ?? "" : "", a ?? (amt ? amt[1] : ""), ref ? ref[1].trim() : "", desc ? desc[1].trim() : "", chq ? "cheque" : "other"]);
    }
    const bal = (code) => {
        for (const m of text.matchAll(/<Bal>([\s\S]*?)<\/Bal>/g)) {
            const b = m[1];
            if (new RegExp(`<Cd>${code}</Cd>`).test(b)) {
                const amt = /<Amt[^>]*>([^<]+)<\/Amt>/.exec(b), ind = /<CdtDbtInd>([^<]+)<\/CdtDbtInd>/.exec(b), a = amt ? readAmount(amt[1]) : null;
                return a && ind && ind[1].trim() === "DBIT" ? `-${a}` : a;
            }
        }
        return null;
    };
    return { format: "camt.053", header: [...ST_HEADER], rows, opening: bal("OPBD"), closing: bal("CLBD"), missing: [] };
}
export function fromMt940(text) {
    const rows = [];
    let opening = null, closing = null, last = null;
    const parts = `\n${text.replace(/\r\n/g, "\n")}`.split(/\r?\n(?=:\d{2}[A-Z]?:)/);
    const dec = (raw) => readAmount((raw.split(",").length - 1) === 1 ? raw.replace(",", ".") : raw);
    const bal = (v) => { const m = /^([CD])\d{6}[A-Z]{3}([\d,]+)/.exec(v); if (!m)
        return null; const a = dec(m[2]); return a && m[1] === "D" ? `-${a}` : a; };
    for (const raw of parts) {
        const p = raw.trim(), m = /^:(\d{2}[A-Z]?):([\s\S]*)$/.exec(p);
        if (!m)
            continue;
        const tag = m[1], v = m[2].trim();
        if (tag === "60F" || tag === "60M")
            opening = bal(v);
        else if (tag === "62F" || tag === "62M")
            closing = bal(v);
        else if (tag === "61") {
            const t = /^(\d{6})(\d{4})?(R?[CD])[A-Z]?([\d,]+)[NFS]([A-Z0-9]{3})([^/\n]*)(?:\/\/([^\n]*))?/.exec(v);
            if (!t) {
                last = [v.slice(0, 6), "", "", v, "other"];
                rows.push(last);
                continue;
            }
            const y = 2000 + +t[1].slice(0, 2), mo = +t[1].slice(2, 4), d = +t[1].slice(4, 6);
            let a = dec(t[4]);
            if (a !== null && (t[3] === "D" || t[3] === "RC") && a !== "0")
                a = `-${a}`;
            let ref = (t[6] ?? "").trim();
            if (ref.toUpperCase() === "NONREF")
                ref = "";
            last = [stReal(y, mo, d) ?? t[1], a ?? t[4], ref, (t[7] ?? "").trim(), t[5] === "CHK" ? "cheque" : stKind(t[5]) || "other"];
            rows.push(last);
        }
        else if (tag === "86" && last) {
            const t86 = v.split("\n").map((x) => x.trim()).join(" ");
            last[3] = last[3] ? `${last[3]} ${t86}`.trim() : t86;
        }
    }
    return { format: "mt940", header: [...ST_HEADER], rows, opening, closing, missing: [] };
}
/** A QIF statement (Quicken Interchange Format): records of D (date), T or U (amount), N (number), P (payee) and M (memo)
 *  lines, each record ending with ^. Dates may be M/D/Y (the usual order) or D/M/Y, found from the file itself: a first number above
 *  12 means day first. An apostrophe before a two-digit year means 20YY. */
export function fromQif(text) {
    const rows = [], firsts = [...text.matchAll(/^D\s*(\d{1,2})[/.-](\d{1,2})/gm)].map((m) => [+m[1], +m[2]]);
    const monthFirst = !firsts.some(([a]) => a > 12) || firsts.some(([, b]) => b > 12);
    for (const rec of text.replace(/\r/g, "").split(/\n\^\s*(?:\n|$)/)) {
        const f = {};
        for (const ln of rec.split("\n")) {
            const k = ln.charAt(0), v = ln.slice(1).trim();
            if (k && !ln.startsWith("!") && !(k in f))
                f[k] = v;
        }
        if (!("D" in f) || !(("T" in f) || ("U" in f)))
            continue;
        const rawDate = (f["D"] ?? "").replace(/'\s*/, "/20").replace(/\s+/g, ""), amt = f["T"] ?? f["U"] ?? "";
        const date = readDate(rawDate, monthFirst), ref = f["N"] ?? "", desc = [f["P"], f["M"]].filter(Boolean).join(" ");
        rows.push([date ?? rawDate, readAmount(amt) ?? amt, ref, desc, /^\d+$/.test(ref) ? "cheque" : stKindFrom(ref, desc)]);
    }
    return { format: "qif", header: [...ST_HEADER], rows, opening: null, closing: null, missing: [] };
}
export function detectFormat(text) {
    const t = String(text).replace(/^\s+/, "");
    if (/^!Type:/i.test(t))
        return "qif";
    if (t.includes("<Document") && (t.includes("camt.053") || t.includes("<BkToCstmrStmt>")))
        return "camt.053";
    if (t.slice(0, 200).includes("OFXHEADER") || t.includes("<OFX>"))
        return "ofx";
    if (/(^|\n):20:/.test(t) && t.includes(":61:"))
        return "mt940";
    return "csv";
}
/** Any statement text: the format is found from its content. */
export function readStatement(text, monthFirst = false, year = null) {
    const f = detectFormat(text);
    return f === "qif" ? fromQif(text) : f === "camt.053" ? fromCamt(text) : f === "ofx" ? fromOfx(text) : f === "mt940" ? fromMt940(text) : fromTable(splitCsv(text), monthFirst, year);
}
/** The first sheet (or the one at path) of an Excel (.xlsx) file as rows of text, read in the browser with its own unzip (no outside library). Dates
 *  stored as day numbers become YYYY-MM-DD when their cell is styled as a date; everything else stays as shown. */
export async function readXlsx(bytes, path = "xl/worksheets/sheet1.xml", percent = false) {
    const files = await stUnzip(bytes, (n) => n === "xl/sharedStrings.xml" || n === path || n === "xl/styles.xml");
    const shared = [...(files["xl/sharedStrings.xml"] ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => stXml(x[1])).join(""));
    const styles = files["xl/styles.xml"] ?? "", xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? "";
    const dateStyle = [...xfs.matchAll(/<xf [^>]*numFmtId="(\d+)"/g)].map((m) => { const id = +m[1]; return (id >= 14 && id <= 22) || new RegExp(`<numFmt numFmtId="${id}" formatCode="[^"]*(d|y)[^"]*"`, "i").test(styles); });
    const percentStyle = [...xfs.matchAll(/<xf [^>]*numFmtId="(\d+)"/g)].map((m) => percent && (m[1] === "9" || m[1] === "10" || new RegExp(`<numFmt numFmtId="${m[1]}" formatCode="[^"]*%`).test(styles))); // 0.18 shown as 18%
    const sheet = files[path] ?? "", rows = [];
    for (const rm of sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
        const row = [];
        for (const cm of rm[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
            const attrs = cm[1], body = cm[2] ?? "", ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1] ?? "", t = (/(?:^| )t="(\w+)"/.exec(attrs)?.[1] ?? "").replace(/^n$/, ""), s = +(/(?:^| )s="(\d+)"/.exec(attrs)?.[1] ?? "0");
            let idx = 0;
            for (const ch of ref)
                idx = idx * 26 + ch.charCodeAt(0) - 64;
            idx = Math.max(0, idx - 1);
            const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "", inl = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1];
            let text = t === "s" ? shared[+v] ?? "" : t === "inlineStr" ? stXml(inl ?? "") : t === "str" ? stXml(v) : v;
            if (!t && dateStyle[s] && /^\d+(\.\d+)?$/.test(v)) {
                const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 86400000);
                text = d.toISOString().slice(0, 10);
            }
            if (!t && percentStyle[s] && /^-?\d+(\.\d+)?$/.test(v))
                text = `${+(+v * 100).toPrecision(12)}%`;
            while (row.length < idx)
                row.push("");
            row[idx] = text;
        }
        rows.push(row);
    }
    return rows;
}
export const stXml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
/** The named files of a zip (stored or deflated), read with the browser's own DecompressionStream. */
export async function stUnzip(bytes, want, most = 200_000_000) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = {};
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
        if (dv.getUint32(i, true) === 0x06054b50) {
            eocd = i;
            break;
        }
    if (eocd < 0)
        throw new Error("not_a_zip");
    let p = dv.getUint32(eocd + 16, true);
    const n = dv.getUint16(eocd + 10, true);
    for (let k = 0; k < n; k++) {
        if (dv.getUint32(p, true) !== 0x02014b50)
            break;
        const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), comment = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
        if (want(name)) {
            const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true), data = bytes.subarray(start, start + size);
            const D = new TextDecoder(), r = method === 0 ? null : new Blob([data.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
            let text = r ? "" : D.decode(data);
            if (r)
                for (let x = await r.read(); !x.done; x = await r.read()) {
                    most -= x.value.length;
                    if (most < 0)
                        throw new Error("too_big");
                    text += D.decode(x.value, { stream: true });
                } // a small file that opens into a huge one stops here
            out[name] = text + (r ? D.decode() : "");
        }
        p += 46 + nameLen + extra + comment;
    }
    return out;
}
