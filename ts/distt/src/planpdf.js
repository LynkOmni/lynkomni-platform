const PX_BYTES = 30_000_000, PX_OPEN = 60_000_000, PX_STEPS = 2_000_000, PX_DEEP = 6;
const pxIsD = (v) => !!v && typeof v === "object" && "d" in v, pxIsN = (v) => !!v && typeof v === "object" && "n" in v, pxIsR = (v) => !!v && typeof v === "object" && "r" in v;
/** Reads values one after another from the text of a PDF. */
class PxRead {
    s;
    i;
    constructor(s, i = 0) {
        this.s = s;
        this.i = i;
    }
    gap() { for (;;) {
        const c = this.s.charCodeAt(this.i);
        if (c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0)
            this.i++;
        else if (c === 37) {
            while (this.i < this.s.length && !"\r\n".includes(this.s[this.i]))
                this.i++;
        }
        else
            return;
    } }
    /** The next value, or undefined at the end. */
    next(deep = 0) {
        this.gap();
        const s = this.s, c = s[this.i];
        if (c === undefined || deep > 40)
            return undefined;
        if (c === "/") {
            const m = this.word(/[^\s()<>[\]{}/%]*/y, 1);
            return { n: m.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) };
        }
        if (c === "(") {
            let d = 0;
            const a = this.i;
            do {
                const x = s[this.i++];
                if (x === "\\")
                    this.i++;
                else if (x === "(")
                    d++;
                else if (x === ")")
                    d--;
            } while (d && this.i < s.length);
            return s.slice(a, this.i);
        }
        if (s.startsWith("<<", this.i)) {
            this.i += 2;
            const d = new Map();
            for (;;) {
                this.gap();
                if (s.startsWith(">>", this.i)) {
                    this.i += 2;
                    break;
                }
                const k = this.next(deep + 1);
                if (k === undefined)
                    break;
                if (!pxIsN(k))
                    continue;
                const v = this.next(deep + 1);
                if (v === undefined)
                    break;
                d.set(k.n, v);
            }
            return { d };
        }
        if (c === "<") {
            const e = s.indexOf(">", this.i), a = this.i;
            this.i = e < 0 ? s.length : e + 1;
            return s.slice(a, this.i);
        }
        if (c === "[") {
            this.i++;
            const l = [];
            for (;;) {
                this.gap();
                if (s[this.i] === "]") {
                    this.i++;
                    break;
                }
                const v = this.next(deep + 1);
                if (v === undefined)
                    break;
                l.push(v);
            }
            return l;
        }
        if (c === "]" || c === ">" || c === ")" || c === "{" || c === "}") {
            this.i++;
            return { op: c };
        }
        const w = this.word(/[^\s()<>[\]{}/%]+/y, 0);
        if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
            const r = /\s+(\d+)\s+R(?![A-Za-z])/y;
            r.lastIndex = this.i;
            if (/^\d+$/.test(w)) {
                const m = r.exec(s);
                if (m) {
                    this.i = r.lastIndex;
                    return { r: Number(w) };
                }
            }
            return Number(w);
        }
        return w === "true" ? true : w === "false" ? false : w === "null" ? null : { op: w };
    }
    word(re, skip) { this.i += skip; re.lastIndex = this.i; const m = re.exec(this.s); this.i += m ? m[0].length : skip ? 0 : 1; return m ? m[0] : ""; }
}
const pxText = (b) => { let s = ""; for (let i = 0; i < b.length; i += 32768)
    s += String.fromCharCode(...b.subarray(i, i + 32768)); return s; };
/** Bytes written as letters, five for every four. */
export function px85(b) {
    const out = [];
    let l = [];
    const put = (n) => { let v = 0; for (let i = 0; i < 5; i++)
        v = v * 85 + (l[i] ?? 84); for (let i = 0; i < n; i++)
        out.push(Math.floor(v / 256 ** (3 - i)) % 256); l = []; };
    for (const c of b) {
        if (c === 126)
            break;
        if (c === 122 && !l.length) {
            out.push(0, 0, 0, 0);
            continue;
        }
        if (c < 33 || c > 117)
            continue;
        l.push(c - 33);
        if (l.length === 5)
            put(4);
    }
    if (l.length > 1)
        put(l.length - 1);
    return Uint8Array.from(out);
}
async function pxOpen(b, left) {
    const out = [];
    let n = 0;
    const S = new DecompressionStream("deflate"), W = S.writable.getWriter();
    W.write(b).catch(() => undefined);
    W.close().catch(() => undefined);
    const R = S.readable.getReader();
    try {
        for (;;) {
            const { done, value } = await R.read();
            if (done)
                break;
            n += value.length;
            left.n -= value.length;
            if (left.n < 0) {
                void R.cancel();
                return null;
            }
            out.push(value);
        }
    }
    catch {
        if (!n)
            return null;
    } // what came before a small fault at the end is still good
    const all = new Uint8Array(n);
    let a = 0;
    for (const x of out) {
        all.set(x, a);
        a += x.length;
    }
    return all;
}
class PxFile {
    b;
    o = new Map();
    left = { n: PX_OPEN };
    s;
    steps = PX_STEPS;
    constructor(b) {
        this.b = b;
        this.s = pxText(b);
    }
    get(v) { for (let i = 0; i < 20 && pxIsR(v); i++)
        v = this.o.get(v.r); return pxIsR(v) ? undefined : v; }
    dict(v) { const x = this.get(v); return pxIsD(x) ? x : null; }
    async load() {
        const re = /(?:^|[\s>])(\d{1,9})\s+\d{1,5}\s+obj(?![a-z])/g, packed = [];
        if (/\/Encrypt\s*(\d+\s+\d+\s+R|<<)/.test(this.s))
            return false;
        for (let m = re.exec(this.s); m; m = re.exec(this.s)) {
            const R = new PxRead(this.s, re.lastIndex), v = R.next();
            if (v === undefined)
                continue;
            if (pxIsD(v)) {
                const st = /\s*stream(\r\n|\n|\r)/y;
                st.lastIndex = R.i;
                if (st.exec(this.s)) {
                    v.at = st.lastIndex;
                    const L = v.d.get("Length"), e = typeof L === "number" && /^\s*endstream/.test(this.s.slice(v.at + L, v.at + L + 20)) ? v.at + L : this.s.indexOf("endstream", v.at);
                    re.lastIndex = e < 0 ? this.s.length : e;
                    v.d.set(" end", re.lastIndex);
                    const T = v.d.get("Type");
                    if (pxIsN(T) && T.n === "ObjStm")
                        packed.push(v);
                }
                else
                    re.lastIndex = R.i;
            }
            else
                re.lastIndex = Math.max(re.lastIndex, R.i);
            this.o.set(Number(m[1]), v);
        }
        for (const p of packed) {
            const b = await this.data(p), n = this.get(p.d.get("N")), f = this.get(p.d.get("First"));
            if (!b || typeof n !== "number" || typeof f !== "number")
                continue;
            const s = pxText(b), R = new PxRead(s);
            for (let i = 0; i < n && i < 100000; i++) {
                const id = R.next(), at = R.next();
                if (typeof id !== "number" || typeof at !== "number")
                    break;
                const v = new PxRead(s, f + at).next();
                if (v !== undefined && !this.o.has(id))
                    this.o.set(id, v);
            }
        }
        return this.o.size > 0;
    }
    open(b) { return pxOpen(b, this.left); }
    filters(d) { const f = this.get(d.d.get("Filter")); return (Array.isArray(f) ? f.map((x) => this.get(x)) : [f]).filter(pxIsN).map((x) => x.n); }
    raw(d) { const e = d.d.get(" end"); return d.at === undefined || typeof e !== "number" ? null : this.b.subarray(d.at, e); }
    /** The content of a stream; null when it is packed in a way that is not read here. */
    async data(d) { let b = this.raw(d); if (!b)
        return null; for (const f of this.filters(d)) {
        if (f === "ASCII85Decode" || f === "A85") {
            b = px85(b);
            continue;
        }
        if (f === "ASCIIHexDecode" || f === "AHx") {
            b = Uint8Array.from((pxText(b).split(">")[0].replace(/[^0-9a-fA-F]/g, "").match(/../g) ?? []).map((x) => parseInt(x, 16)));
            continue;
        }
        if (f !== "FlateDecode" && f !== "Fl")
            return null;
        b = await pxOpen(b, this.left);
        if (!b)
            return null;
    } const P = this.dict(d.d.get("DecodeParms")), p = P && this.get(P.d.get("Predictor")); return typeof p === "number" && p > 1 ? null : b; }
    /** The first page: by the tree of pages, else the first page there is. */
    page() {
        const kind = (v, k) => pxIsD(v) && pxIsN(v.d.get("Type")) && v.d.get("Type").n === k, root = [...this.o.values()].filter((v) => kind(v, "Catalog")).at(-1);
        let at = pxIsD(root) ? this.dict(root.d.get("Pages")) : null;
        for (let i = 0; i < 50 && at; i++) {
            if (kind(at, "Page"))
                return at;
            const K = this.get(at.d.get("Kids"));
            at = Array.isArray(K) ? this.dict(K[0]) : null;
        }
        const p = [...this.o.values()].find((v) => kind(v, "Page"));
        return pxIsD(p) ? p : null;
    }
    up(p, k) { let at = p; for (let i = 0; i < 50 && at; i++) {
        const v = this.get(at.d.get(k));
        if (v !== undefined && v !== null)
            return v;
        at = this.dict(at.d.get("Parent"));
    } return undefined; }
}
/** The first page, its size in points, and how to draw it; null when the file cannot be read here. */
export async function pxPage(bytes) {
    if (bytes.length > PX_BYTES || !pxText(bytes.subarray(0, 1024)).includes("%PDF-"))
        return null;
    const F = new PxFile(bytes);
    if (!(await F.load()))
        return null;
    const p = F.page();
    if (!p)
        return null;
    const box = F.up(p, "CropBox") ?? F.up(p, "MediaBox"), B = Array.isArray(box) ? box.map((x) => F.get(x)) : [], nums = B.length === 4 && B.every((x) => typeof x === "number") ? B : [0, 0, 612, 792], x0 = Math.min(nums[0], nums[2]), x1 = Math.max(nums[0], nums[2]), y0 = Math.min(nums[1], nums[3]), y1 = Math.max(nums[1], nums[3]), W = x1 - x0, H = y1 - y0;
    if (!(W >= 10 && H >= 10 && W < 100000 && H < 100000))
        return null;
    const R = F.up(p, "Rotate"), turn = typeof R === "number" ? (((Math.round(R / 90) * 90) % 360) + 360) % 360 : 0, side = turn === 90 || turn === 270, C = F.get(p.d.get("Contents")), parts = (Array.isArray(C) ? C : [p.d.get("Contents")]).map((x) => F.dict(x)).filter((x) => !!x);
    return { w: side ? H : W, h: side ? W : H, draw: async (pen, k, picture) => {
            pen.save();
            if (turn === 0)
                pen.transform(k, 0, 0, -k, -x0 * k, y1 * k);
            else if (turn === 90)
                pen.transform(0, k, k, 0, -y0 * k, -x0 * k);
            else if (turn === 180)
                pen.transform(-k, 0, 0, k, x1 * k, -y0 * k);
            else
                pen.transform(0, -k, -k, 0, y1 * k, x1 * k);
            let s = "";
            for (const x of parts) {
                const b = await F.data(x);
                if (b)
                    s += pxText(b) + "\n";
            }
            const n = await pxRun(F, s, F.dict(F.up(p, "Resources")), pen, picture, 0);
            pen.restore();
            return n;
        } };
}
/** Draws what a page says; how many shapes and pictures there were. */
async function pxRun(F, s, res, pen, picture, deep) {
    const R = new PxRead(s), a = [];
    let shapes = 0, x = 0, y = 0, cut = "", saved = 0, fresh = true, sx = 0, sy = 0;
    const num = (n) => { const l = a.slice(-n); return l.length === n && l.every((v) => typeof v === "number" && Number.isFinite(v)) ? l : null; };
    const open = () => { if (fresh) {
        pen.beginPath();
        fresh = false;
    } }, done = () => { if (cut) {
        open();
        pen.clip(cut);
        cut = "";
    } fresh = true; }, shade = (l) => { const g = l.length === 1 ? [l[0], l[0], l[0]] : l.length === 3 ? l : l.length === 4 ? [0, 1, 2].map((i) => (1 - l[i]) * (1 - l[3])) : [0.92, 0.92, 0.92]; return `rgb(${g.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(",")})`; }, colour = () => shade(a.filter((v) => typeof v === "number"));
    for (;;) {
        const v = R.next();
        if (v === undefined || F.steps-- < 0)
            break;
        if (!(v && typeof v === "object" && "op" in v)) {
            if (a.length < 200)
                a.push(v);
            continue;
        }
        const o = v.op;
        let n;
        if (o === "q") {
            pen.save();
            saved++;
        }
        else if (o === "Q") {
            if (saved) {
                pen.restore();
                saved--;
            }
        }
        else if (o === "cm") {
            if ((n = num(6)))
                pen.transform(n[0], n[1], n[2], n[3], n[4], n[5]);
        }
        else if (o === "m") {
            if ((n = num(2))) {
                open();
                pen.moveTo((x = sx = n[0]), (y = sy = n[1]));
            }
        }
        else if (o === "l") {
            if ((n = num(2))) {
                open();
                pen.lineTo((x = n[0]), (y = n[1]));
            }
        }
        else if (o === "c") {
            if ((n = num(6))) {
                open();
                pen.bezierCurveTo(n[0], n[1], n[2], n[3], (x = n[4]), (y = n[5]));
            }
        }
        else if (o === "v") {
            if ((n = num(4))) {
                open();
                pen.bezierCurveTo(x, y, n[0], n[1], (x = n[2]), (y = n[3]));
            }
        }
        else if (o === "y") {
            if ((n = num(4))) {
                open();
                pen.bezierCurveTo(n[0], n[1], n[2], n[3], (x = n[2]), (y = n[3]));
            }
        }
        else if (o === "h") {
            open();
            pen.closePath();
            x = sx;
            y = sy;
        }
        else if (o === "re") {
            if ((n = num(4))) {
                open();
                const [X, Y, w, h] = n;
                pen.moveTo((x = sx = X), (y = sy = Y));
                pen.lineTo(X + w, Y);
                pen.lineTo(X + w, Y + h);
                pen.lineTo(X, Y + h);
                pen.closePath();
            }
        }
        else if (["S", "s", "f", "F", "f*", "B", "B*", "b", "b*"].includes(o)) {
            if (!fresh) {
                if (o === "s" || o[0] === "b")
                    pen.closePath();
                if (o !== "S" && o !== "s")
                    pen.fill(o.endsWith("*") ? "evenodd" : "nonzero");
                if (o[0] !== "f" && o !== "F")
                    pen.stroke();
                shapes++;
            }
            done();
        }
        else if (o === "n")
            done();
        else if (o === "W")
            cut = "nonzero";
        else if (o === "W*")
            cut = "evenodd";
        else if (o === "w") {
            if ((n = num(1)))
                pen.lineWidth = n[0] || 0.5;
        }
        else if (["G", "RG", "K", "SC", "SCN"].includes(o))
            pen.strokeStyle = colour();
        else if (["g", "rg", "k", "sc", "scn"].includes(o))
            pen.fillStyle = colour();
        else if (o === "BT") {
            const e = /\sET(?=\s|$)/g;
            e.lastIndex = R.i;
            R.i = e.exec(s) ? e.lastIndex : s.length;
        }
        else if (o === "BI") {
            const e = /\sEI(?=\s|$)/g;
            e.lastIndex = R.i;
            R.i = e.exec(s) ? e.lastIndex : s.length;
        }
        else if (o === "Do" && deep < PX_DEEP) {
            const nm = a.at(-1), X = pxIsN(nm) ? F.dict(F.dict(res?.d.get("XObject"))?.d.get(nm.n)) : null, S = X && F.get(X.d.get("Subtype"));
            if (X && pxIsN(S) && S.n === "Form") {
                const b = await F.data(X), M = F.get(X.d.get("Matrix"));
                if (b) {
                    pen.save();
                    if (Array.isArray(M) && M.length === 6 && M.every((z) => typeof z === "number"))
                        pen.transform(...M);
                    shapes += await pxRun(F, pxText(b), F.dict(X.d.get("Resources")) ?? res, pen, picture, deep + 1);
                    pen.restore();
                }
            }
            else if (X && pxIsN(S) && S.n === "Image") {
                const f = F.filters(X), r = F.raw(X), b = r && f.length === 2 && (f[0] === "ASCII85Decode" || f[0] === "A85") ? px85(r) : r && f.length === 2 && f[0] === "FlateDecode" ? await F.open(r) : f.length === 1 ? r : null, put = b && f.at(-1) === "DCTDecode" ? await picture(b) : null;
                if (put) {
                    put();
                    shapes++;
                }
            }
        }
        a.length = 0;
    }
    while (saved--)
        pen.restore();
    return shapes;
}
/** The first page as a picture of at most this many points wide or high; null when nothing on it can be shown. */
export async function pxPicture(bytes, most = 1600) {
    try {
        const p = await pxPage(bytes);
        if (!p)
            return null;
        const k = most / Math.max(p.w, p.h), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(p.w * k));
        c.height = Math.max(1, Math.round(p.h * k));
        const x = c.getContext("2d");
        if (!x)
            return null;
        x.fillStyle = "white";
        x.fillRect(0, 0, c.width, c.height);
        x.fillStyle = x.strokeStyle = "black";
        const n = await p.draw(x, k, async (jpeg) => { try {
            const im = await createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }));
            return () => { x.save(); x.transform(1, 0, 0, -1, 0, 1); x.drawImage(im, 0, 0, 1, 1); x.restore(); };
        }
        catch {
            return null;
        } });
        return n ? c.toDataURL("image/png") : null;
    }
    catch {
        return null;
    }
}
