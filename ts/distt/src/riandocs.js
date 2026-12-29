/** LynkRian reads a document on the person's own device (owner, 25 December 2026): Word (.docx), Excel (.xlsx), PDF with real text, and plain
 *  text. No outside library and nothing leaves the device. The type comes from the bytes, never from the name. What cannot be read is said:
 *  a locked file, a scan (pictures of pages), a kind it does not know. It never guesses a word. */
import { readXlsx, stUnzip, stXml } from "./statements.js";
const RF_BYTES = 40_000_000, RF_PAGES = 500, RF_OPEN = 120_000_000;
export async function rfRead(bytes) {
    if (bytes.length > RF_BYTES)
        return { ok: false, why: "too_big" };
    const head = rfLatin(bytes.subarray(0, 1024));
    try {
        if (head.includes("%PDF-"))
            return await rfPdf(bytes);
        if (head.startsWith("PK\u0003\u0004"))
            return await rfOffice(bytes);
        if (head.startsWith("\u00d0\u00cf\u0011\u00e0"))
            return { ok: false, why: "locked" }; // an old Office file, or a new one with a password
        if (/[\u0000-\u0008\u000e-\u001a]/.test(head.replace(/^\u00ff\u00fe|^\u00fe\u00ff/, "").slice(0, head.startsWith("\u00ff\u00fe") || head.startsWith("\u00fe\u00ff") ? 0 : 1024)))
            return { ok: false, why: "kind" };
        const text = head.startsWith("\u00ff\u00fe") ? new TextDecoder("utf-16le").decode(bytes) : head.startsWith("\u00fe\u00ff") ? new TextDecoder("utf-16be").decode(bytes) : rfPlain(bytes);
        return text.trim() ? { ok: true, text, pages: 1, left_out: 0 } : { ok: false, why: "broken" };
    }
    catch (e) {
        return { ok: false, why: e instanceof RfStop ? e.why : e instanceof Error && e.message === "too_big" ? "too_big" : "broken" };
    }
}
class RfStop extends Error {
    why;
    constructor(why) {
        super(why);
        this.why = why;
    }
}
function rfPlain(b) { try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
}
catch {
    return new TextDecoder("windows-1252").decode(b);
} }
function rfLatin(b) { let s = ""; for (let i = 0; i < b.length; i += 8192)
    s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; }
const rfBytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
// ---- Word and Excel ----
async function rfOffice(bytes) {
    const names = [], files = await stUnzip(bytes, (n) => { names.push(n); return /^(word\/(document|footnotes|endnotes)\.xml|xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels)$/.test(n); });
    if (files["word/document.xml"] !== undefined) {
        const text = ["word/document.xml", "word/footnotes.xml", "word/endnotes.xml"].map((n) => rfWord(files[n] ?? "")).filter((x) => x).join("\n");
        return text ? { ok: true, text, pages: Math.max(1, Math.ceil(text.length / 3000)), left_out: 0 } : { ok: false, why: "scan" };
    }
    const book = files["xl/workbook.xml"];
    if (book === undefined)
        return { ok: false, why: "kind" };
    const rels = new Map([...(files["xl/_rels/workbook.xml.rels"] ?? "").matchAll(/<Relationship [^>]*>/g)].map((m) => [/ Id="([^"]*)"/.exec(m[0])?.[1] ?? "", (/ Target="([^"]*)"/.exec(m[0])?.[1] ?? "").replace(/^\/?(xl\/)?/, "xl/")])), out = [];
    for (const m of book.matchAll(/<sheet [^>]*>/g)) {
        const path = rels.get(/ r:id="([^"]*)"/.exec(m[0])?.[1] ?? "") ?? "", rows = names.includes(path) ? await readXlsx(bytes, path, true) : [], lines = rows.map((r) => r.map((c) => (c ?? "").trim()).join(" | ").replace(/( \| )+$/, "")).filter((l) => /[^\s|]/.test(l));
        if (lines.length)
            out.push(`${stXml(/ name="([^"]*)"/.exec(m[0])?.[1] ?? "")}\n${lines.join("\n")}`);
    }
    return out.length ? { ok: true, text: out.join("\n\n"), pages: out.length, left_out: 0 } : { ok: false, why: "broken" };
}
/** The text of a Word part: a line for each paragraph, a table row on one line. Words taken out by tracked changes are not in it. */
function rfWord(xml) {
    let out = "", inText = false, skip = 0, cells = 0;
    for (const m of xml.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g)) {
        const [, close, tag, , self, text] = m;
        if (text !== undefined) {
            if (inText && !skip)
                out += stXml(text).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
            continue;
        }
        if (tag === "mc:Fallback" || tag === "w:del" || tag === "w:moveFrom") {
            if (!self)
                skip += close ? -1 : 1;
        }
        if (skip)
            continue;
        if (tag === "w:t")
            inText = !close && !self;
        else if (tag === "w:tab")
            out += "\t";
        else if (tag === "w:br" || tag === "w:cr")
            out += "\n";
        else if (tag === "w:noBreakHyphen")
            out += "-";
        else if (tag === "w:tc") {
            if (close)
                out = out.replace(/\n+$/, "") + " | ";
            cells += close ? 0 : 1;
        }
        else if (tag === "w:tr" && close)
            out = out.replace(/[ |]+$/, "") + "\n";
        else if (tag === "w:p" && (close || self))
            out += "\n";
    }
    return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
const RF_SPACE = "\u0000\t\n\f\r ", RF_DELIM = "()<>[]{}/%";
class RfLex {
    t;
    i;
    constructor(t, i = 0) {
        this.t = t;
        this.i = i;
    }
    gap() { for (;;) {
        while (this.i < this.t.length && RF_SPACE.includes(this.t[this.i]))
            this.i++;
        if (this.t[this.i] !== "%")
            return;
        while (this.i < this.t.length && this.t[this.i] !== "\n" && this.t[this.i] !== "\r")
            this.i++;
    } }
    /** The next value; undefined at the end. refs: "12 0 R" is a reference (never in page content). */
    next(refs) {
        this.gap();
        const t = this.t, c = t[this.i];
        if (c === undefined)
            return undefined;
        if (c === "/") {
            let j = ++this.i;
            while (j < t.length && !RF_SPACE.includes(t[j]) && !RF_DELIM.includes(t[j]))
                j++;
            const n = t.slice(this.i, j);
            this.i = j;
            return "/" + n.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
        }
        if (c === "(")
            return { s: this.text() };
        if (c === "<" && t[this.i + 1] === "<") {
            this.i += 2;
            const d = new Map();
            for (;;) {
                this.gap();
                if (t.startsWith(">>", this.i)) {
                    this.i += 2;
                    return d;
                }
                const k = this.next(refs);
                if (k === undefined)
                    return d;
                const v = this.next(refs);
                if (v === undefined)
                    return d;
                if (typeof k === "string")
                    d.set(k.slice(1), v);
            }
        }
        if (c === "<") {
            const e = t.indexOf(">", this.i), h = t.slice(this.i + 1, e < 0 ? t.length : e).replace(/[^0-9A-Fa-f]/g, "");
            this.i = e < 0 ? t.length : e + 1;
            let s = "";
            for (let k = 0; k < h.length; k += 2)
                s += String.fromCharCode(parseInt(h.slice(k, k + 2).padEnd(2, "0"), 16));
            return { s };
        }
        if (c === "[") {
            this.i++;
            const a = [];
            for (;;) {
                this.gap();
                if (t[this.i] === "]") {
                    this.i++;
                    return a;
                }
                const v = this.next(refs);
                if (v === undefined)
                    return a;
                a.push(v);
            }
        }
        if (RF_DELIM.includes(c)) {
            this.i++;
            return { op: c };
        }
        let j = this.i;
        while (j < t.length && !RF_SPACE.includes(t[j]) && !RF_DELIM.includes(t[j]))
            j++;
        const w = t.slice(this.i, j);
        this.i = j;
        if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
            if (refs && /^\d+$/.test(w)) {
                const m = /^\s+\d+\s+R(?![A-Za-z])/.exec(t.slice(j, j + 24));
                if (m) {
                    this.i = j + m[0].length;
                    return { ref: Number(w) };
                }
            }
            return Number(w);
        }
        return w === "true" ? true : w === "false" ? false : w === "null" ? null : { op: w };
    }
    text() {
        const t = this.t;
        let s = "", deep = 1;
        this.i++;
        while (this.i < t.length) {
            const c = t[this.i++];
            if (c === "(")
                deep++;
            else if (c === ")" && --deep === 0)
                break;
            if (c !== "\\") {
                s += c;
                continue;
            }
            const e = t[this.i++] ?? "";
            if (e >= "0" && e <= "7") {
                let o = e;
                while (o.length < 3 && t[this.i] >= "0" && t[this.i] <= "7")
                    o += t[this.i++];
                s += String.fromCharCode(parseInt(o, 8) & 255);
            }
            else if (e === "\r") {
                if (t[this.i] === "\n")
                    this.i++;
            }
            else if (e !== "\n")
                s += { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[e] ?? e;
        }
        return s;
    }
}
class RfPdf {
    t;
    o = new Map();
    opened = 0;
    runs = 0;
    fonts = new Map();
    constructor(t) {
        this.t = t;
    }
    get(v) { let x = v ?? null; for (let k = 0; k < 20 && x !== null && typeof x === "object" && "ref" in x; k++)
        x = this.o.get(x.ref)?.v ?? null; return x; }
    dict(v) { const x = this.get(v); return x instanceof Map ? x : new Map(); }
    list(v) { const x = this.get(v); return Array.isArray(x) ? x : x === null ? [] : [x]; }
    /** Every object of the file; the newest one of a number counts. */
    async load() {
        const t = this.t, find = /(?:^|[^0-9])(\d{1,10})[\u0000\t\n\f\r ]+\d{1,5}[\u0000\t\n\f\r ]+obj(?![a-z])/g;
        let m;
        while ((m = find.exec(t))) {
            const L = new RfLex(t, m.index + m[0].length), v = L.next(true) ?? null;
            let raw = null;
            const at = /^[\u0000\t\n\f\r ]*stream(\r\n|\n|\r)?/.exec(t.slice(L.i, L.i + 40));
            if (v instanceof Map && at) {
                const from = L.i + at[0].length, n = v.get("Length");
                let end = typeof n === "number" ? from + n : -1;
                if (end < 0 || !/^[\u0000\t\n\f\r ]*endstream/.test(t.slice(end, end + 14))) {
                    end = t.indexOf("endstream", from);
                    if (end < 0)
                        end = t.length;
                    else if (t[end - 1] === "\n")
                        end -= t[end - 2] === "\r" ? 2 : 1;
                }
                raw = t.slice(from, end);
                L.i = end;
            }
            this.o.set(Number(m[1]), { v, raw });
            find.lastIndex = Math.max(L.i, m.index + m[0].length);
        }
        const tail = [...t.matchAll(/trailer[\u0000\t\n\f\r ]*(?=<<)/g)].map((x) => new RfLex(t, x.index + x[0].length).next(true)).filter((x) => x instanceof Map), cross = [...this.o.values()].filter((x) => x.v instanceof Map && x.v.get("Type") === "/XRef").map((x) => x.v);
        if ([...tail, ...cross].some((d) => d.has("Encrypt")))
            throw new RfStop("locked");
        for (const [, x] of [...this.o])
            if (x.v instanceof Map && x.v.get("Type") === "/ObjStm") {
                const s = await this.open(x), n = Number(this.get(x.v.get("N"))), first = Number(this.get(x.v.get("First"))), H = new RfLex(s), at = [];
                for (let k = 0; k < n; k++)
                    at.push([H.next(false), H.next(false)]);
                for (const [id, off] of at)
                    if (Number.isFinite(id) && !this.o.has(id))
                        this.o.set(id, { v: new RfLex(s, first + off).next(true) ?? null, raw: null });
            }
    }
    /** The bytes of a stream, opened. Pictures and unknown packings give nothing. */
    async open(x) {
        if (!x || x.raw === null || !(x.v instanceof Map))
            return "";
        let s = x.raw;
        for (const f of this.list(x.v.get("Filter") ?? x.v.get("F"))) {
            if (f === "/ASCII85Decode" || f === "/A85")
                s = rf85(s);
            else if (f === "/ASCIIHexDecode" || f === "/AHx")
                s = new RfLex("<" + s).next(false).s;
            else if (f === "/FlateDecode" || f === "/Fl") {
                s = await rfInflate(rfBytes(s), RF_OPEN - this.opened);
                this.opened += s.length;
            }
            else
                return "";
        }
        return s;
    }
    streamOf(v) { return v !== null && typeof v === "object" && "ref" in v ? this.o.get(v.ref) : undefined; }
    pages() {
        const out = [], seen = new Set(), walk = (v, up) => {
            const d = this.dict(v);
            if (!d.size || seen.has(d))
                return;
            seen.add(d);
            const own = new Map(d);
            if (!own.has("Resources") && up.has("Resources"))
                own.set("Resources", up.get("Resources"));
            if (d.has("Kids"))
                for (const k of this.list(d.get("Kids")))
                    walk(k, own);
            else
                out.push(own);
        };
        for (const x of this.o.values())
            if (x.v instanceof Map && x.v.get("Type") === "/Catalog") {
                out.length = 0;
                seen.clear();
                walk(x.v.get("Pages"), new Map());
            }
        return out.length ? out : [...this.o.values()].filter((x) => x.v instanceof Map && x.v.get("Type") === "/Page").map((x) => x.v);
    }
    async content(page) { const out = [], c = page.get("Contents") ?? null, all = Array.isArray(this.get(c)) ? this.get(c) : [c]; for (const x of all)
        out.push(await this.open(this.streamOf(x))); return out.join("\n"); }
    async font(v) {
        const f = this.dict(v), had = this.fonts.get(f);
        if (had)
            return had;
        const two = f.get("Subtype") === "/Type0", map = await this.unicode(f.get("ToUnicode") ?? null), wide = new Map();
        let base = (_) => "\ufffd", other = 500;
        if (two) {
            const d = this.dict(this.list(f.get("DescendantFonts"))[0]), w = this.list(d.get("W"));
            other = Number(this.get(d.get("DW") ?? 1000)) || 1000;
            for (let k = 0; k < w.length;) {
                const a = Number(this.get(w[k])), b = this.get(w[k + 1]);
                if (Array.isArray(b)) {
                    b.forEach((n, i) => wide.set(a + i, Number(this.get(n))));
                    k += 2;
                }
                else {
                    const n = Number(this.get(w[k + 2]));
                    for (let i = a; i <= Number(b) && i - a < 70000; i++)
                        wide.set(i, n);
                    k += 3;
                }
            }
        }
        else {
            const from = Number(this.get(f.get("FirstChar") ?? 0));
            this.list(f.get("Widths")).forEach((n, i) => wide.set(from + i, Number(this.get(n))));
            const e = this.get(f.get("Encoding")), names = new Map();
            if (e instanceof Map) {
                let at = 0;
                for (const x of this.list(e.get("Differences")))
                    if (typeof x === "number")
                        at = x;
                    else if (typeof x === "string")
                        names.set(at++, x.slice(1));
            }
            const kind = e instanceof Map ? e.get("BaseEncoding") : e, D = new TextDecoder(kind === "/MacRomanEncoding" ? "macintosh" : "windows-1252"), odd = /Symbol|Dingbats/i.test(String(this.get(f.get("BaseFont"))));
            base = (c) => (names.has(c) ? rfGlyph(names.get(c)) : odd ? "\ufffd" : D.decode(new Uint8Array([c])));
        }
        const got = { two, map, base, width: (c) => wide.get(c) ?? other };
        this.fonts.set(f, got);
        return got;
    }
    /** What each code of a font means, from the font's own table. */
    async unicode(v) {
        const out = new Map(), s = await this.open(this.streamOf(v));
        if (!s)
            return out;
        const L = new RfLex(s), text = (x) => { let r = ""; for (let i = 0; i + 1 < x.s.length; i += 2)
            r += String.fromCharCode(x.s.charCodeAt(i) * 256 + x.s.charCodeAt(i + 1)); return r; }, code = (x) => [...x.s].reduce((n, c) => n * 256 + c.charCodeAt(0), 0);
        let held = [];
        const str = (x) => !!x && typeof x === "object" && "s" in x;
        for (let x = L.next(false); x !== undefined; x = L.next(false)) {
            if (!(x !== null && typeof x === "object" && "op" in x)) {
                held.push(x);
                continue;
            }
            const op = x.op;
            if (op === "endbfchar")
                for (let i = 0; i + 1 < held.length; i += 2) {
                    const a = held[i], b = held[i + 1];
                    if (str(a) && str(b))
                        out.set(code(a), text(b));
                }
            if (op === "endbfrange")
                for (let i = 0; i + 2 < held.length; i += 3) {
                    const a = held[i], b = held[i + 1], c = held[i + 2];
                    if (!str(a) || !str(b))
                        continue;
                    const lo = code(a), hi = Math.min(code(b), lo + 65535);
                    if (Array.isArray(c))
                        c.forEach((y, k) => { if (str(y))
                            out.set(lo + k, text(y)); });
                    else if (str(c)) {
                        const t = text(c), last = t.charCodeAt(t.length - 1);
                        for (let k = lo; k <= hi; k++)
                            out.set(k, t.slice(0, -1) + String.fromCharCode(last + k - lo));
                    }
                }
            held = [];
        }
        return out;
    }
    /** Everything a page writes, with its place. */
    async marks(text, res, m0, out, deep = 0) {
        const L = new RfLex(text), fonts = this.dict(res.get("Font")), forms = this.dict(res.get("XObject"));
        let ctm = m0, tm = RF_ONE, tl = RF_ONE, f = null, size = 1, lead = 0, tc = 0, tw = 0, th = 1, a = [];
        const kept = [], spans = [];
        const show = (s) => {
            if (!f)
                return;
            const run = ++this.runs, step = f.two ? 2 : 1;
            for (let i = 0; i + step <= s.length; i += step) {
                const c = f.two ? s.charCodeAt(i) * 256 + s.charCodeAt(i + 1) : s.charCodeAt(i), p = rfTimes(tm, ctm), w = ((f.width(c) / 1000) * size + tc + (c === 32 && !f.two ? tw : 0)) * th, high = Math.hypot(p[2], p[3]) * size, up = Math.abs(p[1]) > Math.abs(p[0]) ? Math.sign(p[1]) : 0; // text written up or down the page is read along its own line
                out.push({ c: f.map.get(c) ?? f.base(c), x: up ? p[5] * up : p[4], y: up ? -p[4] * up : p[5], w: w * Math.hypot(p[0], p[1]), h: high || 1, run });
                tm = rfTimes([1, 0, 0, 1, w, 0], tm);
            }
        }, n = (i) => (typeof a[i] === "number" ? a[i] : 0), line = (x, y) => { tl = rfTimes([1, 0, 0, 1, x, y], tl); tm = tl; }, s = (i) => a[i]?.s ?? "";
        for (let x = L.next(false); x !== undefined; x = L.next(false)) {
            if (!(x !== null && typeof x === "object" && "op" in x)) {
                a.push(x);
                if (a.length > 5000)
                    a = [];
                continue;
            }
            switch (x.op) {
                case "q":
                    kept.push(ctm);
                    break;
                case "Q":
                    ctm = kept.pop() ?? ctm;
                    break;
                case "cm":
                    ctm = rfTimes([0, 1, 2, 3, 4, 5].map(n), ctm);
                    break;
                case "BT":
                    tm = tl = RF_ONE;
                    break;
                case "Tf":
                    f = typeof a[0] === "string" ? await this.font(fonts.get(a[0].slice(1)) ?? null) : null;
                    size = n(1);
                    break;
                case "TL":
                    lead = n(0);
                    break;
                case "Tc":
                    tc = n(0);
                    break;
                case "Tw":
                    tw = n(0);
                    break;
                case "Tz":
                    th = n(0) / 100;
                    break;
                case "Td":
                    line(n(0), n(1));
                    break;
                case "TD":
                    lead = -n(1);
                    line(n(0), n(1));
                    break;
                case "Tm":
                    tm = tl = [0, 1, 2, 3, 4, 5].map(n);
                    break;
                case "T*":
                    line(0, -lead);
                    break;
                case "Tj":
                    show(s(0));
                    break;
                case "'":
                    line(0, -lead);
                    show(s(0));
                    break;
                case "\"":
                    tw = n(0);
                    tc = n(1);
                    line(0, -lead);
                    show(s(2));
                    break;
                case "TJ":
                    for (const y of (Array.isArray(a[0]) ? a[0] : []))
                        if (typeof y === "number")
                            tm = rfTimes([1, 0, 0, 1, (-y / 1000) * size * th, 0], tm);
                        else if (y !== null && typeof y === "object" && "s" in y)
                            show(y.s);
                    break;
                case "BMC":
                    spans.push({ at: out.length, text: null });
                    break;
                case "BDC": {
                    const d = a[1] instanceof Map ? a[1] : new Map(), v = d.get("ActualText");
                    spans.push({ at: out.length, text: v !== null && typeof v === "object" && "s" in v ? rfText(v.s) : null });
                    break;
                }
                case "EMC": {
                    const p = spans.pop();
                    if (p && p.text !== null && out.length > p.at) {
                        const g = out.splice(p.at), first = g.reduce((m, q) => (q.x < m.x ? q : m)), end = Math.max(...g.map((q) => q.x + q.w));
                        out.push({ ...first, c: p.text, w: end - first.x });
                    }
                    break;
                } // the text the maker says stands here
                case "Do": {
                    const o = typeof a[0] === "string" ? this.streamOf(forms.get(a[0].slice(1)) ?? null) : undefined, d = o?.v;
                    if (o && d instanceof Map && d.get("Subtype") === "/Form" && deep < 8) {
                        const m = this.list(d.get("Matrix")).map(Number);
                        await this.marks(await this.open(o), d.has("Resources") ? this.dict(d.get("Resources")) : res, m.length === 6 ? rfTimes(m, ctm) : ctm, out, deep + 1);
                    }
                    break;
                }
                case "BI": {
                    const e = /[\s]EI(?=[\s]|$)/.exec(text.slice(L.i));
                    L.i = e ? L.i + e.index + 3 : text.length;
                    break;
                }
            }
            a = [];
        }
    }
}
/** A text value of a PDF: marked UTF-16, else one byte for each letter. */
const rfText = (s) => (s.startsWith("\u00fe\u00ff") ? new TextDecoder("utf-16be").decode(rfBytes(s.slice(2))) : s.startsWith("\u00ff\u00fe") ? new TextDecoder("utf-16le").decode(rfBytes(s.slice(2))) : new TextDecoder("windows-1252").decode(rfBytes(s)));
const RF_ONE = [1, 0, 0, 1, 0, 0];
const rfTimes = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
async function rfInflate(b, room) {
    const r = new Blob([b.slice()]).stream().pipeThrough(new DecompressionStream("deflate")).getReader(), out = [];
    let n = 0;
    try {
        for (;;) {
            const { done, value } = await r.read();
            if (done)
                break;
            n += value.length;
            if (n > room)
                throw new RfStop("too_big");
            out.push(rfLatin(value));
        }
    }
    catch (e) {
        if (e instanceof RfStop || !n)
            throw e;
    } // a stream with a loose end still gives what was read
    return out.join("");
}
function rf85(s) {
    let out = "", n = 0, k = 0;
    const t = s.replace(/^\s*<~/, "").split("~")[0];
    for (const c of t) {
        if (c === "z" && !k) {
            out += "\0\0\0\0";
            continue;
        }
        const v = c.charCodeAt(0) - 33;
        if (v < 0 || v > 84)
            continue;
        n = n * 85 + v;
        if (++k === 5) {
            for (let i = 3; i >= 0; i--)
                out += String.fromCharCode(Math.floor(n / 256 ** i) & 255);
            n = k = 0;
        }
    }
    if (k > 1) {
        const have = k - 1;
        for (; k < 5; k++)
            n = n * 85 + 84;
        for (let i = 3; i > 3 - have; i--)
            out += String.fromCharCode(Math.floor(n / 256 ** i) & 255);
    }
    return out;
}
const RF_ACCENT = { grave: "\u0300", acute: "\u0301", circumflex: "\u0302", tilde: "\u0303", dieresis: "\u0308", ring: "\u030a", cedilla: "\u0327", caron: "\u030c", ogonek: "\u0328", breve: "\u0306", macron: "\u0304", dotaccent: "\u0307", hungarumlaut: "\u030b" };
const RF_NAMED = { space: " ", nbspace: " ", exclam: "!", quotedbl: "\"", numbersign: "#", dollar: "$", percent: "%", ampersand: "&", quotesingle: "'", quoteright: "\u2019", quoteleft: "\u2018", parenleft: "(", parenright: ")", asterisk: "*", plus: "+", comma: ",", hyphen: "-", minus: "\u2212", period: ".", slash: "/", zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", colon: ":", semicolon: ";", less: "<", equal: "=", greater: ">", question: "?", at: "@", bracketleft: "[", backslash: "\\", bracketright: "]", underscore: "_", braceleft: "{", bar: "|", braceright: "}", quotedblleft: "\u201c", quotedblright: "\u201d", endash: "\u2013", emdash: "\u2014", bullet: "\u2022", ellipsis: "\u2026", fi: "fi", fl: "fl", ff: "ff", ffi: "ffi", ffl: "ffl", germandbls: "\u00df", ae: "\u00e6", AE: "\u00c6", oe: "\u0153", OE: "\u0152", oslash: "\u00f8", Oslash: "\u00d8", dotlessi: "\u0131", lslash: "\u0142", Lslash: "\u0141", Euro: "\u20ac", sterling: "\u00a3", yen: "\u00a5", cent: "\u00a2", degree: "\u00b0", multiply: "\u00d7", divide: "\u00f7", section: "\u00a7", copyright: "\u00a9", registered: "\u00ae", trademark: "\u2122", guillemotleft: "\u00ab", guillemotright: "\u00bb", exclamdown: "\u00a1", questiondown: "\u00bf", ordfeminine: "\u00aa", ordmasculine: "\u00ba" };
/** The letter a glyph's name means; a name that says nothing (g12) is a letter that cannot be read. */
function rfGlyph(name) {
    const n = name.split(".")[0];
    if (/^[A-Za-z]$/.test(n))
        return n;
    if (Object.hasOwn(RF_NAMED, n))
        return RF_NAMED[n];
    const u = /^uni([0-9A-F]{4})$|^u([0-9A-F]{4,6})$/.exec(n);
    if (u)
        return String.fromCodePoint(parseInt(u[1] ?? u[2], 16));
    const m = /^([A-Za-z])([a-z]+)$/.exec(n);
    return m && Object.hasOwn(RF_ACCENT, m[2]) ? (m[1] + RF_ACCENT[m[2]]).normalize("NFC") : "\ufffd";
}
const RF_RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
/** The pieces of a line from left to right; within a piece the page's own order stays. */
function rfInOrder(l) {
    const runs = [];
    for (const m of l) {
        const r = runs[runs.length - 1];
        if (r && r[0].run === m.run)
            r.push(m);
        else
            runs.push([m]);
    }
    return runs.some((r, i) => i > 0 && r[0].x < runs[i - 1][0].x - 0.05 * r[0].h) ? runs.sort((a, b) => a[0].x - b[0].x).flat() : l;
}
/** Some makers store the vowel signs that stand left of their letter where the eye sees them. Where a text shows that it does so (such a sign
 *  after a space or another vowel sign, which no word has), every one of them goes back behind its letters. */
function rfSigns(t) {
    const signs = "\u093f\u09bf\u09c7\u09c8\u0a3f\u0bc6\u0bc7\u0bc8\u0d46\u0d47\u0d48", letter = "[\u0915-\u0939\u0958-\u095f\u0995-\u09b9\u0a15-\u0a39\u0b95-\u0bb9\u0d15-\u0d39]", join = "[\u094d\u09cd\u0a4d\u0bcd\u0d4d]";
    return new RegExp(`(?:^|[\\s\u093e-\u094c\u09be-\u09cc])[${signs}]${letter}`).test(t) ? t.replace(new RegExp(`([${signs}])(${letter}(?:${join}${letter})*)`, "g"), "$2$1") : t;
}
/** The written marks as lines, in the order the page writes them; a gap between two words is a space. A line in a right-to-left script is
 *  put back in reading order, with its numbers and Latin words as they are. */
function rfLines(marks) {
    const lines = [];
    let cur = [];
    for (const m of marks) {
        const p = cur[cur.length - 1];
        if (p && Math.abs(m.y - p.y) > 0.45 * Math.max(m.h, p.h)) {
            lines.push(cur);
            cur = [];
        }
        cur.push(m);
    }
    if (cur.length)
        lines.push(cur);
    const join = (l, back) => l.reduce((s, m, i) => { const p = l[i - 1], gap = !p ? 0 : back ? p.x - (m.x + m.w) : m.x - (p.x + p.w); return s + (p && (gap > 0.17 * m.h || gap < -2 * m.h) && !/\s$/.test(s) && !/^\s/.test(m.c) ? (gap > 2.2 * m.h ? "  " : " ") : "") + m.c; }, "");
    const rtlPage = marks.filter((m) => RF_RTL.test(m.c)).length * 2 > marks.filter((m) => /\p{L}/u.test(m.c)).length; // there, a table row of figures starts at the right: the page's own order stays
    const rows = lines.map((l) => {
        const back = l.filter((m) => RF_RTL.test(m.c)).length * 2 > l.filter((m) => /\p{L}/u.test(m.c)).length, from = Math.min(...l.map((m) => m.x)), to = Math.max(...l.map((m) => m.x + m.w)), place = { from, to, y: l[0].y, h: Math.max(...l.map((m) => m.h)), back };
        if (!back)
            return { ...place, text: join(rtlPage ? l : rfInOrder(l), false).replace(/ {3,}/g, "  ").trim() };
        return { ...place, text: join([...l].sort((a, b) => b.x - a.x), true).normalize("NFKC").replace(/[0-9A-Za-z\u0660-\u0669\u06f0-\u06f9](?:[0-9A-Za-z\u0660-\u0669\u06f0-\u06f9.,:/%+@_-]*[0-9A-Za-z\u0660-\u0669\u06f0-\u06f9%])?(?: [A-Za-z][0-9A-Za-z.,-]*)*/g, (x) => Array.from(x).reverse().join("")).trim() };
    }), full = Math.max(...rows.map((r) => r.to)), edge = Math.min(...rows.map((r) => r.from));
    // A sentence that runs on in the next line is one line again: the line before is full, the next starts at the same place right under it. A word
    // cut with a hyphen stays cut, because nobody can tell whether the hyphen belongs to it.
    let out = "";
    rows.forEach((r, i) => {
        const p = rows[i - 1], on = !!p && !!r.text && p.y - r.y > 0.5 * r.h && p.y - r.y < 1.7 * Math.max(p.h, r.h) && Math.abs(p.h - r.h) < 0.2 * p.h && p.back === r.back && (p.back ? p.from < edge + 0.16 * (full - edge) && Math.abs(p.to - r.to) < 1.5 * r.h : p.to > full - 0.16 * (full - edge) && Math.abs(p.from - r.from) < 1.5 * r.h) && !/ {2}/.test(p.text + r.text) && !/[-\u2010]$/.test(p.text) && p.to - p.from > 12 * p.h;
        out += !p ? r.text : on ? (/[\u3000-\u9fff\uff00-\uffef]$/.test(p.text) && /^[\u3000-\u9fff\uff00-\uffef]/.test(r.text) ? "" : " ") + r.text : `\n${r.text}`;
    });
    return out.replace(/\n{3,}/g, "\n\n");
}
async function rfPdf(bytes) {
    const p = new RfPdf(rfLatin(bytes));
    await p.load();
    const pages = p.pages(), out = [];
    if (!pages.length)
        throw new RfStop("broken");
    for (const page of pages.slice(0, RF_PAGES)) {
        const marks = [];
        await p.marks(await p.content(page), p.dict(page.get("Resources")), RF_ONE, marks);
        out.push(rfLines(marks));
    }
    const by_page = out.map((x) => rfSigns(x.replace(/[\u0000-\u0008\u000b-\u001f\u00ad\t]/g, "").replace(/[\u2e80-\u2fdf]/g, (c) => c.normalize("NFKC"))).trim()), text = by_page.join("\n\n").trim(), letters = (text.match(/[\p{L}\p{N}]/gu) ?? []).length, lost = (text.match(/\ufffd/g) ?? []).length;
    if (letters < 3 * Math.min(pages.length, RF_PAGES) || lost * 20 > letters)
        throw new RfStop("scan");
    return { ok: true, text, pages: Math.min(pages.length, RF_PAGES), left_out: Math.max(0, pages.length - RF_PAGES), by_page };
}
