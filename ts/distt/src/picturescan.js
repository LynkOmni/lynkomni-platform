// LynkOmni's own picture scanner on the device (owner request 2026-12-01): the port of core/picture_scan.py. Writing, watermarks,
// codes, frames, blank, too dark, too bright and blurry pictures, and a fingerprint for doubles. Whole numbers only, so it gives
// exactly the Python answer (contract/vectors/picture-scan.v1.json). The device checks first so nothing is sent for nothing; the
// cloud checks again and only its answer counts. It never recognises a face or a person and keeps nothing.
import { BRANDING } from "./branding.generated.js";
const SC = BRANDING.pictures.scan;
const fl = Math.floor;
const lex = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++)
    if ((a[i] ?? 0) !== (b[i] ?? 0))
        return (a[i] ?? 0) - (b[i] ?? 0); return a.length - b.length; };
function greyOf(w, h, px) {
    const g = new Array(w * h);
    for (let i = 0; i < w * h; i++) {
        let r = px[4 * i] ?? 0, gg = px[4 * i + 1] ?? 0, b = px[4 * i + 2] ?? 0;
        const a = px[4 * i + 3] ?? 255;
        if (a < 255) {
            r = fl((r * a + 255 * (255 - a) + 127) / 255);
            gg = fl((gg * a + 255 * (255 - a) + 127) / 255);
            b = fl((b * a + 255 * (255 - a) + 127) / 255);
        }
        g[i] = fl((299 * r + 587 * gg + 114 * b + 500) / 1000);
    }
    return g;
}
function shrink(w, h, g, size) {
    const f = fl((Math.max(w, h) + size - 1) / size);
    if (f <= 1)
        return [w, h, g];
    const W = Math.max(1, fl(w / f)), H = Math.max(1, fl(h / f));
    const out = new Array(W * H);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            let t = 0;
            for (let yy = y * f; yy < y * f + f; yy++)
                for (let xx = x * f; xx < x * f + f; xx++)
                    t += g[yy * w + xx] ?? 0;
            out[y * W + x] = fl(t / (f * f));
        }
    return [W, H, out];
}
function localMeans(W, H, g) {
    const r = Math.max(SC.window_min, fl(Math.max(W, H) / SC.window_div));
    const ii = new Array((W + 1) * (H + 1)).fill(0);
    for (let y = 0; y < H; y++) {
        let run = 0;
        for (let x = 0; x < W; x++) {
            run += g[y * W + x] ?? 0;
            ii[(y + 1) * (W + 1) + x + 1] = (ii[y * (W + 1) + x + 1] ?? 0) + run;
        }
    }
    const m = new Array(W * H);
    for (let y = 0; y < H; y++) {
        const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
        for (let x = 0; x < W; x++) {
            const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
            const t = (ii[y1 * (W + 1) + x1] ?? 0) - (ii[y0 * (W + 1) + x1] ?? 0) - (ii[y1 * (W + 1) + x0] ?? 0) + (ii[y0 * (W + 1) + x0] ?? 0);
            m[y * W + x] = fl(t / ((y1 - y0) * (x1 - x0)));
        }
    }
    return m;
}
function components(W, H, mask) {
    const seen = new Uint8Array(W * H), out = [];
    for (let start = 0; start < W * H; start++) {
        if (!mask[start] || seen[start])
            continue;
        seen[start] = 1;
        const stack = [start];
        let x0 = start % W, x1 = x0, y0 = fl(start / W), y1 = y0, n = 0;
        while (stack.length) {
            const i = stack.pop();
            n++;
            const x = i % W, y = fl(i / W);
            if (x < x0)
                x0 = x;
            if (x > x1)
                x1 = x;
            if (y < y0)
                y0 = y;
            if (y > y1)
                y1 = y;
            for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
                if (j >= 0 && mask[j] && !seen[j]) {
                    seen[j] = 1;
                    stack.push(j);
                }
            }
        }
        out.push([x0, y0, x1, y1, n]);
    }
    return out;
}
function letters(W, H, comps) {
    const c = SC.char, out = [];
    for (const [x0, y0, x1, y1, n] of comps) {
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        if (bh < c.min_h || bh * 100 > H * c.max_h_pct || bw * 10 > bh * c.max_w_x10 || n < c.min_area)
            continue;
        const fill = fl(n * 100 / (bw * bh));
        if (c.fill_pct[0] <= fill && fill <= c.fill_pct[1])
            out.push([x0, y0, x1, y1]);
    }
    return out.sort(lex);
}
function lines(W, H, chars, minChars) {
    const L = SC.line, n = chars.length, parent = Array.from({ length: n }, (_, i) => i);
    const find = (a) => { while (parent[a] !== a) {
        parent[a] = parent[parent[a]];
        a = parent[a];
    } return a; };
    const reach = fl(fl(H * SC.char.max_h_pct / 100) * L.gap_x10 / 10) + 1;
    for (let i = 0; i < n; i++) {
        const [ax0, ay0, ax1, ay1] = chars[i], ah = ay1 - ay0 + 1;
        for (let j = i + 1; j < n; j++) {
            const [bx0, by0, , by1] = chars[j];
            if (bx0 > ax1 + reach)
                break;
            const bh = by1 - by0 + 1, hi = Math.max(ah, bh), lo = Math.min(ah, bh);
            if (hi * 10 > lo * L.height_x10)
                continue;
            if (Math.abs((ay0 + ay1) - (by0 + by1)) * 10 > 2 * hi * L.centre_x10)
                continue;
            const gap = bx0 - ax1 - 1;
            if (gap * 10 > hi * L.gap_x10 || gap < -2)
                continue;
            parent[find(j)] = find(i);
        }
    }
    const groups = new Map();
    for (let i = 0; i < n; i++) {
        const k = find(i);
        const g = groups.get(k) ?? [];
        g.push(chars[i]);
        groups.set(k, g);
    }
    const out = [];
    for (const g of groups.values()) {
        if (g.length < minChars || new Set(g.map((c) => c[2] - c[0])).size < L.widths)
            continue;
        const x0 = Math.min(...g.map((c) => c[0])), y0 = Math.min(...g.map((c) => c[1]));
        const x1 = Math.max(...g.map((c) => c[2])), y1 = Math.max(...g.map((c) => c[3]));
        out.push([x0, y0, x1 - x0 + 1, y1 - y0 + 1, g.length]);
    }
    return out.sort(lex);
}
function inCorner(W, H, b) {
    const [x, y, w, h] = b, p = SC.corner_pct;
    const side = x + w <= fl(W * p / 100) || x >= fl(W * (100 - p) / 100);
    const end = y + h <= fl(H * p / 100) || y >= fl(H * (100 - p) / 100);
    return side && end && h * 100 <= H * SC.corner_height_pct;
}
function finders(W, H, dark) {
    const q = SC.qr;
    const runs = (get, n) => {
        const rl = [], hits = [];
        let start = 0, cur = get(0);
        for (let i = 1; i <= n; i++) {
            const v = i < n ? get(i) : -1;
            if (v !== cur) {
                rl.push([cur, start, i - start]);
                start = i;
                cur = v;
            }
        }
        for (let k = 0; k < rl.length - 4; k++) {
            if (rl[k][0] !== 1 || rl[k + 1][0] !== 0 || rl[k + 2][0] !== 1 || rl[k + 3][0] !== 0 || rl[k + 4][0] !== 1)
                continue;
            const lens = [0, 1, 2, 3, 4].map((t) => rl[k + t][2]), total = lens.reduce((a, b) => a + b, 0);
            if (total < q.min_total)
                continue;
            if ([1, 1, 3, 1, 1].every((e, t) => Math.abs(lens[t] * 7 - e * total) <= total))
                hits.push([rl[k][1] + fl(total / 2), total]);
        }
        return hits;
    };
    const across = [];
    for (let y = 0; y < H; y++)
        for (const [cx, total] of runs((i) => dark[y * W + i], W))
            across.push([cx, y, total]);
    const down = [];
    for (let x = 0; x < W; x++)
        for (const [cy, total] of runs((i) => dark[i * W + x], H))
            down.push([x, cy, total]);
    const found = [];
    for (const [cx, y, total] of across) {
        const u = Math.max(1, fl(total / 7));
        if (!down.some(([dx, dy, dt]) => Math.abs(dx - cx) <= u && Math.abs(dy - y) <= u && Math.abs(dt - total) * 10 <= total * 3))
            continue;
        if (!found.some((f) => Math.abs(f[0] - cx) * 2 <= total && Math.abs(f[1] - y) * 2 <= total))
            found.push([cx, y, total]);
    }
    return found;
}
function qrTriple(found) {
    const q = SC.qr, n = found.length;
    for (let a = 0; a < n; a++)
        for (let b = a + 1; b < n; b++)
            for (let c = b + 1; c < n; c++) {
                const p = [found[a], found[b], found[c]], ts = p.map((f) => f[2]);
                if (Math.max(...ts) * 10 > Math.min(...ts) * q.size_x10)
                    continue;
                for (let k = 0; k < 3; k++) {
                    const o = p[k], u = p[(k + 1) % 3], v = p[(k + 2) % 3];
                    const d1 = (u[0] - o[0]) ** 2 + (u[1] - o[1]) ** 2, d2 = (v[0] - o[0]) ** 2 + (v[1] - o[1]) ** 2, d3 = (u[0] - v[0]) ** 2 + (u[1] - v[1]) ** 2;
                    if (Math.min(d1, d2) * 4 < (3 * Math.max(...ts)) ** 2)
                        continue;
                    if (Math.abs(d1 - d2) * 100 <= Math.max(d1, d2) * q.square_x100 && Math.abs(d1 + d2 - d3) * 100 <= d3 * q.corner_x100)
                        return p;
                }
            }
    return null;
}
function barcode(W, H, dark) {
    const b = SC.barcode, R = b.rows, boxes = [];
    for (let y0 = 0; y0 <= H - R; y0 += fl(R / 2)) {
        const cst = [];
        for (let x = 0; x < W; x++) {
            const v = dark[y0 * W + x];
            let ok = v !== 2;
            for (let r = 0; ok && r < R; r++)
                if (dark[(y0 + r) * W + x] !== v)
                    ok = false;
            cst.push(ok);
        }
        let x = 0;
        while (x < W) {
            if (!cst[x]) {
                x++;
                continue;
            }
            const s = x;
            while (x < W && cst[x])
                x++;
            const widths = [];
            let cur = dark[y0 * W + s], run = 0;
            for (let xx = s; xx < x; xx++) {
                const v = dark[y0 * W + xx];
                if (v === cur)
                    run++;
                else {
                    widths.push(run);
                    cur = v;
                    run = 1;
                }
            }
            widths.push(run);
            const inner = widths.slice(1, -1);
            if (x - s >= b.min_width && widths.length - 1 >= b.stripes && new Set(inner).size >= b.widths && Math.max(0, ...inner) * 4 <= x - s)
                boxes.push([s, y0, x - s, R]);
        }
    }
    return boxes;
}
function dhash(W, H, g) {
    let v = 0n;
    for (let j = 0; j < 8; j++) {
        const y0 = fl(j * H / 8), y1 = Math.max(y0 + 1, fl((j + 1) * H / 8)), row = [];
        for (let i = 0; i < 9; i++) {
            const x0 = fl(i * W / 9), x1 = Math.max(x0 + 1, fl((i + 1) * W / 9));
            let t = 0, n = 0;
            for (let y = y0; y < Math.min(y1, H); y++)
                for (let x = x0; x < Math.min(x1, W); x++) {
                    t += g[y * W + x] ?? 0;
                    n++;
                }
            row.push(fl(t / Math.max(1, n)));
        }
        for (let i = 0; i < 8; i++)
            v = (v << 1n) | (row[i] > row[i + 1] ? 1n : 0n);
    }
    return v.toString(16).padStart(16, "0");
}
/** How many of the 64 bits differ between two fingerprints. */
export function fingerprintDistance(a, b) {
    let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`), n = 0;
    while (x) {
        n += Number(x & 1n);
        x >>= 1n;
    }
    return n;
}
function frame(W, H, g) {
    const tol = SC.frame_tolerance;
    const uniform = (vals) => [Math.max(...vals) - Math.min(...vals) <= tol, fl(vals.reduce((a, b) => a + b, 0) / vals.length)];
    const count = (get, n) => {
        const [ok0, first] = uniform(get(0));
        if (!ok0)
            return [0, first];
        let k = 0;
        while (k < n) {
            const [ok, mean] = uniform(get(k));
            if (!ok || Math.abs(mean - first) > tol)
                break;
            k++;
        }
        return [k, first];
    };
    const row = (y) => g.slice(y * W, (y + 1) * W);
    const col = (x) => { const o = []; for (let y = 0; y < H; y++)
        o.push(g[y * W + x]); return o; };
    const [top, ct] = count(row, H), [bottom, cb] = count((k) => row(H - 1 - k), H);
    const [left, cl] = count(col, W), [right, cr] = count((k) => col(W - 1 - k), W);
    const p = SC.frame_pct;
    const tb = top * 100 >= H * p && bottom * 100 >= H * p && Math.abs(ct - cb) <= tol && top + bottom < H;
    const lr = left * 100 >= W * p && right * 100 >= W * p && Math.abs(cl - cr) <= tol && left + right < W;
    if (tb && lr)
        return null;
    if (tb)
        return [0, top, W, H - top - bottom];
    if (lr)
        return [left, 0, W - left - right, H];
    return null;
}
/** Scan a picture of this kind (RGBA pixels, row by row). Boxes are in the scanned picture's pixels (size). */
export function scanPicture(kind, w, h, rgba) {
    const checks = SC.checks[kind] ?? [];
    const [W, H, g] = shrink(w, h, greyOf(w, h, rgba), SC.size);
    const n = W * H;
    let total = 0, sq = 0;
    for (const v of g) {
        total += v;
        sq += v * v;
    }
    const varN2 = n * sq - total * total, mean = fl(total / n);
    const problems = [];
    const add = (reason, boxes = []) => { if (checks.includes(reason))
        problems.push({ reason, boxes: boxes.map((b) => b.slice(0, 4)) }); };
    const done = () => ({ problems, fingerprint: dhash(W, H, g), size: [W, H] });
    if (mean < SC.dark_mean)
        add("too_dark");
    else if (mean > SC.bright_mean && varN2 < SC.bright_var * n * n)
        add("too_bright");
    else if (varN2 < SC.blank_var * n * n)
        add("blank");
    if (problems.length)
        return done();
    if (checks.includes("blurry") && W > 2 && H > 2) {
        let active = 0, energy = 0;
        for (let y = 1; y < H - 1; y++)
            for (let x = 1; x < W - 1; x++) {
                const i = y * W + x, lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W];
                if (Math.abs(lap) >= SC.blur_active) {
                    active++;
                    energy += lap * lap;
                }
            }
        const inner = (W - 2) * (H - 2);
        if (active * 1000 >= inner * SC.blur_min_active_per_mille && energy < SC.blur_energy * active)
            add("blurry");
    }
    if (checks.includes("frame")) {
        const f = frame(W, H, g);
        if (f)
            add("frame", [f]);
    }
    const m = localMeans(W, H, g), clear = SC.qr.clear;
    const tri = new Uint8Array(n);
    for (let i = 0; i < n; i++)
        tri[i] = m[i] - g[i] > clear ? 1 : g[i] - m[i] > clear ? 0 : 2;
    const qr = qrTriple(finders(W, H, tri)) ?? [];
    const bars = barcode(W, H, tri);
    const codes = [];
    if (qr.length) {
        const x0 = Math.max(0, Math.min(...qr.map(([cx, , t]) => cx - fl(t / 2)))), y0 = Math.max(0, Math.min(...qr.map(([, cy, t]) => cy - fl(t / 2))));
        const x1 = Math.min(W, Math.max(...qr.map(([cx, , t]) => cx + fl(t / 2)))), y1 = Math.min(H, Math.max(...qr.map(([, cy, t]) => cy + fl(t / 2))));
        codes.push([x0, y0, x1 - x0, y1 - y0]);
    }
    if (bars.length) {
        const x0 = Math.min(...bars.map((b) => b[0])), y0 = Math.min(...bars.map((b) => b[1]));
        codes.push([x0, y0, Math.max(...bars.map((b) => b[0] + b[2])) - x0, Math.max(...bars.map((b) => b[1] + b[3])) - y0]);
    }
    const inCode = (b) => codes.some((c) => {
        const ox = Math.min(b[0] + b[2], c[0] + c[2]) - Math.max(b[0], c[0]), oy = Math.min(b[1] + b[3], c[1] + c[3]) - Math.max(b[1], c[1]);
        return ox > 0 && oy > 0 && ox * oy * 2 >= b[2] * b[3];
    });
    const C = SC.contrast, F0 = SC.faint[0], F1 = SC.faint[1];
    let strong = [], faint = [];
    for (const sign of [1, -1]) {
        const hard = new Uint8Array(n), soft = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
            const d = (m[i] - g[i]) * sign;
            if (d > C)
                hard[i] = 1;
            else if (F0 < d && d <= F1)
                soft[i] = 1;
        }
        strong = strong.concat(lines(W, H, letters(W, H, components(W, H, hard)), SC.line.min_chars));
        faint = faint.concat(lines(W, H, letters(W, H, components(W, H, soft)), SC.line.faint_min_chars).filter((b) => b[2] * 100 >= W * SC.line.faint_min_width_pct));
    }
    strong = strong.filter((b) => !inCode(b)).sort(lex);
    faint = faint.filter((b) => !inCode(b)).sort(lex);
    const marks = strong.filter((b) => inCorner(W, H, b) && b[4] >= SC.corner_min_chars).concat(faint);
    let writing = strong.filter((b) => !inCorner(W, H, b));
    if (kind === "logo" && writing.length <= SC.logo_lettering_lines)
        writing = [];
    if (writing.length)
        add("text", writing);
    if (marks.length)
        add("watermark", marks);
    if (codes.length)
        add("code", codes);
    return done();
}
