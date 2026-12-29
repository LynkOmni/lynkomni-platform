/** Reads a QR code from one camera picture (INTERFACE UPDATE 73.3, the one Scan), for browsers that have no reader of their own.
 *  LynkOmni's own reader after ISO/IEC 18004: every version (1 to 40) and correction level, turned or tilted codes, numbers,
 *  capitals and any text. Works on the device alone: no picture is kept or sent. ts/src/qr.ts draws codes, this reads them;
 *  ts/test/qrread.test.ts proves it on drawn codes that are turned, tilted, noisy, shaded and damaged. */
// Correction codewords in each block and the number of blocks, by level (L, M, Q, H) and version 1 to 40.
const QRR_EC = [
    [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
];
const QRR_BLOCKS = [
    [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
];
function qrrAlign(v) {
    if (v === 1)
        return [];
    const n = Math.floor(v / 7) + 2, step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2, out = [6];
    for (let i = n - 2; i >= 0; i--)
        out.push(v * 4 + 10 - i * step);
    return out;
}
// ---- Black or white: each pixel against the light around it, so a shadow or a lamp across the code does not matter --------------------
function qrrGray(p) {
    const g = new Float64Array(p.width * p.height);
    for (let i = 0, j = 0; i < g.length; i++, j += 4)
        g[i] = p.data[j] * 0.299 + p.data[j + 1] * 0.587 + p.data[j + 2] * 0.114;
    return g;
}
function qrrDark(g, w, h, reach) {
    const sum = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        let row = 0;
        for (let x = 0; x < w; x++) {
            row += g[y * w + x];
            sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
        }
    }
    for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - reach), y1 = Math.min(h, y + reach + 1);
        for (let x = 0; x < w; x++) {
            const x0 = Math.max(0, x - reach), x1 = Math.min(w, x + reach + 1);
            const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
            out[y * w + x] = g[y * w + x] < mean * 0.94 - 2 ? 1 : 0;
        }
    }
    return out;
}
const qrrRatio = (c) => {
    const m = (c[0] + c[1] + c[2] + c[3] + c[4]) / 7, slack = m * 0.7;
    return m >= 1 && Math.abs(c[0] - m) < slack && Math.abs(c[1] - m) < slack && Math.abs(c[2] - 3 * m) < 3 * slack && Math.abs(c[3] - m) < slack && Math.abs(c[4] - m) < slack ? m : 0;
};
function qrrCross(d, w, h, x, y, dx, dy) {
    const on = (k) => { const px = x + dx * k, py = y + dy * k; return px < 0 || py < 0 || px >= w || py >= h ? -1 : d[py * w + px]; };
    if (on(0) !== 1)
        return null;
    const run = (from, step, want) => { let k = from; while (on(k) === want)
        k += step; return k; };
    const a = run(0, -1, 1), b = run(a, -1, 0), c = run(b, -1, 1), e = run(0, 1, 1), f = run(e, 1, 0), g = run(f, 1, 1);
    const m = qrrRatio([b - c, a - b, e - a - 1, f - e, g - f]);
    return m ? { at: (a + e) / 2, m } : null;
}
function qrrCorners(d, w, h) {
    const out = [];
    for (let y = 0; y < h; y++) {
        const c = [0, 0, 0, 0, 0];
        let last = 0;
        for (let x = 0; x <= w; x++) {
            const v = x < w ? d[y * w + x] : 1 - last;
            if (v === last && x > 0) {
                c[4]++;
                continue;
            }
            if (last === 1 && qrrRatio(c)) {
                const cx = Math.round(x - c[4] - c[3] - c[2] / 2), down = qrrCross(d, w, h, cx, y, 0, 1);
                if (down) {
                    const cy = y + down.at, side = qrrCross(d, w, h, cx, Math.round(cy), 1, 0);
                    if (side) {
                        const px = cx + side.at, m = (side.m + down.m) / 2, near = out.find((o) => Math.hypot(o.x - px, o.y - cy) < m * 2.5 && Math.abs(o.m - m) < m * 0.6);
                        if (near) {
                            near.x = (near.x * near.n + px) / (near.n + 1);
                            near.y = (near.y * near.n + cy) / (near.n + 1);
                            near.m = (near.m * near.n + m) / (near.n + 1);
                            near.n++;
                        }
                        else
                            out.push({ x: px, y: cy, m, n: 1 });
                    }
                }
            }
            c.shift();
            c.push(1);
            last = v;
        }
    }
    return out.filter((o) => o.n >= 2).sort((a, b) => b.n - a.n).slice(0, 12);
}
/** Every likely set of three corners, best first: about the same size, two equal sides and a right angle. */
function qrrSets(cs) {
    const found = [];
    for (let i = 0; i < cs.length; i++)
        for (let j = 0; j < cs.length; j++)
            for (let k = j + 1; k < cs.length; k++) {
                if (i === j || i === k)
                    continue;
                const o = cs[i], a = cs[j], b = cs[k], la = Math.hypot(a.x - o.x, a.y - o.y), lb = Math.hypot(b.x - o.x, b.y - o.y);
                const size = (o.m + a.m + b.m) / 3, cos = Math.abs(((a.x - o.x) * (b.x - o.x) + (a.y - o.y) * (b.y - o.y)) / (la * lb || 1));
                const uneven = Math.abs(la - lb) / Math.max(la, lb, 1), sizes = (Math.max(o.m, a.m, b.m) - Math.min(o.m, a.m, b.m)) / size;
                if (cos > 0.45 || uneven > 0.45 || sizes > 0.8 || Math.min(la, lb) < size * 9)
                    continue;
                const right = (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x) > 0;
                found.push({ s: cos + uneven + sizes, set: right ? [o, a, b] : [o, b, a] });
            }
    return found.sort((x, y) => x.s - y.s).slice(0, 8).map((f) => f.set);
}
function qrrMap(from, to) {
    const a = [];
    for (let i = 0; i < 4; i++) {
        const [x, y] = from[i], [u, v] = to[i];
        a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
        let p = c;
        for (let r = c + 1; r < 8; r++)
            if (Math.abs(a[r][c]) > Math.abs(a[p][c]))
                p = r;
        if (Math.abs(a[p][c]) < 1e-9)
            return null;
        [a[c], a[p]] = [a[p], a[c]];
        for (let r = 0; r < 8; r++)
            if (r !== c) {
                const f = a[r][c] / a[c][c];
                if (f)
                    for (let k = c; k < 9; k++)
                        a[r][k] = a[r][k] - f * a[c][k];
            }
    }
    const h = a.map((r, i) => r[8] / r[i]);
    return (x, y) => { const z = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; };
}
/** The small square near the fourth corner, looked for around where it should be: the place that looks most like it. */
function qrrSmall(d, w, h, map, c, reach) {
    const at = (x, y) => { const [px, py] = map(x, y), ix = Math.round(px), iy = Math.round(py); return ix < 0 || iy < 0 || ix >= w || iy >= h ? -1 : d[iy * w + ix]; };
    let best = 0, sx = 0, sy = 0, hits = 0;
    for (let oy = -reach; oy <= reach; oy += 0.25)
        for (let ox = -reach; ox <= reach; ox += 0.25) {
            let s = 0;
            for (let j = -2; j <= 2; j++)
                for (let i = -2; i <= 2; i++)
                    if (at(c + ox + i, c + oy + j) === (Math.max(Math.abs(i), Math.abs(j)) === 1 ? 0 : 1))
                        s++;
            if (s > best) {
                best = s;
                sx = 0;
                sy = 0;
                hits = 0;
            }
            if (s === best) {
                sx += ox;
                sy += oy;
                hits++;
            }
        }
    return best >= 22 ? map(c + sx / hits, c + sy / hits) : null;
}
// ---- What the squares say ------------------------------------------------------------------------------------------------------------------
const QRR_MASKS = [
    (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
];
const qrrFormats = Array.from({ length: 32 }, (_, d) => { let r = d; for (let i = 0; i < 10; i++)
    r = (r << 1) ^ ((r >>> 9) * 0x537); return ((d << 10) | r) ^ 0x5412; });
const qrrOnes = (n) => { let c = 0; for (let v = n; v; v &= v - 1)
    c++; return c; };
const QRR_EXP = [], QRR_LOG = new Array(256).fill(0);
for (let i = 0, x = 1; i < 255; i++) {
    QRR_EXP[i] = x;
    QRR_LOG[x] = i;
    x <<= 1;
    if (x & 0x100)
        x ^= 0x11d;
}
const qrrMul = (a, b) => (a && b ? QRR_EXP[(QRR_LOG[a] + QRR_LOG[b]) % 255] : 0);
const qrrInv = (a) => QRR_EXP[(255 - QRR_LOG[a]) % 255];
/** Puts damaged codewords right (Reed-Solomon), or null when there is more damage than the code can carry. */
function qrrRepair(block, ec) {
    const n = block.length, syn = [];
    for (let i = 0; i < ec; i++) {
        let s = 0;
        for (const b of block)
            s = qrrMul(s, QRR_EXP[i]) ^ b;
        syn.push(s);
    }
    if (syn.every((s) => s === 0))
        return block.slice(0, n - ec);
    let loc = [1], old = [1], len = 0, gap = 1, was = 1; // Berlekamp-Massey: the error locator, lowest power first
    for (let i = 0; i < ec; i++) {
        let diff = syn[i];
        for (let j = 1; j <= len; j++)
            diff ^= qrrMul(loc[j] ?? 0, syn[i - j]);
        if (!diff) {
            gap++;
            continue;
        }
        const keep = loc, f = qrrMul(diff, qrrInv(was)), next = [...loc];
        for (let j = 0; j < old.length; j++)
            next[j + gap] = (next[j + gap] ?? 0) ^ qrrMul(f, old[j]);
        for (let j = 0; j < next.length; j++)
            next[j] ??= 0;
        loc = next;
        if (2 * len <= i) {
            len = i + 1 - len;
            old = keep;
            was = diff;
            gap = 1;
        }
        else
            gap++;
    }
    if (len * 2 > ec)
        return null;
    const out = [...block], spots = [];
    const val = (p, x) => p.reduceRight((s, c) => qrrMul(s, x) ^ c, 0);
    for (let i = 0; i < n; i++)
        if (val(loc, QRR_EXP[(255 - i) % 255]) === 0)
            spots.push(i);
    if (spots.length !== len)
        return null;
    const omega = new Array(ec).fill(0);
    for (let i = 0; i < ec; i++)
        for (let j = 0; j <= i && j < loc.length; j++)
            omega[i] = omega[i] ^ qrrMul(loc[j], syn[i - j]);
    for (const i of spots) {
        const xi = QRR_EXP[(255 - i) % 255];
        let slope = 0;
        for (let j = 1; j < loc.length; j += 2)
            slope ^= qrrMul(loc[j], QRR_EXP[((255 - i) * (j - 1)) % 255]);
        if (!slope)
            return null;
        out[n - 1 - i] = out[n - 1 - i] ^ qrrMul(QRR_EXP[i % 255], qrrMul(val(omega, xi), qrrInv(slope)));
    }
    for (let i = 0; i < ec; i++) {
        let s = 0;
        for (const b of out)
            s = qrrMul(s, QRR_EXP[i]) ^ b;
        if (s)
            return null;
    }
    return out.slice(0, n - ec);
}
function qrrUtf8(b) {
    let s = "";
    for (let i = 0; i < b.length;) {
        const c = b[i], more = c < 0x80 ? 0 : c >= 0xf0 ? 3 : c >= 0xe0 ? 2 : c >= 0xc2 ? 1 : -1, tail = b.slice(i + 1, i + 1 + more);
        if (more < 0 || tail.length < more || tail.some((x) => (x & 0xc0) !== 0x80))
            return b.map((x) => String.fromCharCode(x)).join(""); // not UTF-8: read as Latin-1
        s += String.fromCodePoint(tail.reduce((v, x) => (v << 6) | (x & 63), more === 0 ? c : c & (63 >> more)));
        i += more + 1;
    }
    return s;
}
function qrrText(data, v) {
    let at = 0;
    const total = data.length * 8, band = v < 10 ? 0 : v < 27 ? 1 : 2;
    const take = (n) => { let r = 0; for (let i = 0; i < n; i++, at++)
        r = r * 2 + ((data[at >> 3] >> (7 - (at & 7))) & 1); return r; };
    let out = "";
    const CAP = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
    while (total - at >= 4) {
        const mode = take(4);
        if (mode === 0)
            break;
        if (mode === 7) {
            const first = take(8);
            if (first & 0x80)
                take(first & 0x40 ? 16 : 8);
            continue;
        } // which alphabet: text is read as UTF-8
        const bits = mode === 1 ? [10, 12, 14][band] : mode === 2 ? [9, 11, 13][band] : mode === 4 ? [8, 16, 16][band] : 0;
        if (!bits || total - at < bits)
            return null;
        let n = take(bits);
        if (total - at < (mode === 4 ? n * 8 : mode === 2 ? Math.floor(n / 2) * 11 + (n % 2) * 6 : Math.floor(n / 3) * 10 + [0, 4, 7][n % 3]))
            return null;
        if (mode === 1)
            for (; n > 0; n -= 3) {
                const k = Math.min(3, n), t = take([0, 4, 7, 10][k]);
                if (t >= 10 ** k)
                    return null;
                out += String(t).padStart(k, "0");
            }
        else if (mode === 2)
            for (; n > 0; n -= 2) {
                const t = take(n > 1 ? 11 : 6);
                if (t >= (n > 1 ? 2025 : 45))
                    return null;
                out += n > 1 ? CAP[Math.floor(t / 45)] + CAP[t % 45] : CAP[t];
            }
        else {
            const b = [];
            for (; n > 0; n--)
                b.push(take(8));
            out += qrrUtf8(b);
        }
    }
    return out;
}
/** The text of a code whose squares are known (true is dark), or null. */
export function qrDecode(dark) {
    const n = dark.length, v = (n - 17) / 4;
    if (!Number.isInteger(v) || v < 1 || v > 40)
        return null;
    const on = (x, y) => (dark[y][x] ? 1 : 0);
    let a = 0, b = 0;
    for (let i = 0; i < 15; i++) {
        a |= (i < 6 ? on(8, i) : i === 6 ? on(8, 7) : i === 7 ? on(8, 8) : i === 8 ? on(7, 8) : on(14 - i, 8)) << i;
        b |= (i < 8 ? on(n - 1 - i, 8) : on(8, n - 15 + i)) << i;
    }
    let kind = -1, off = 4;
    qrrFormats.forEach((f, d) => { const e = Math.min(qrrOnes(f ^ a), qrrOnes(f ^ b)); if (e < off) {
        off = e;
        kind = d;
    } });
    if (kind < 0)
        return null;
    const level = [1, 0, 3, 2][kind >> 3], mask = QRR_MASKS[kind & 7], al = qrrAlign(v), last = al.length - 1;
    const fixed = (x, y) => x === 6 || y === 6 || (x < 9 && y < 9) || (x > n - 9 && y < 9) || (x < 9 && y > n - 9)
        || (v >= 7 && ((x > n - 12 && y < 6) || (y > n - 12 && x < 6)))
        || al.some((ax, i) => Math.abs(ax - x) < 3 && al.some((ay, j) => Math.abs(ay - y) < 3 && !((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))));
    const words = [];
    let bits = 0, count = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
        if (right === 6)
            right = 5;
        for (let k = 0; k < n; k++)
            for (let j = 0; j < 2; j++) {
                const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - k : k;
                if (fixed(x, y))
                    continue;
                bits = (bits << 1) | (on(x, y) ^ (mask(x, y) ? 1 : 0));
                if (++count === 8) {
                    words.push(bits);
                    bits = 0;
                    count = 0;
                }
            }
    }
    const ec = QRR_EC[level][v - 1], blocks = QRR_BLOCKS[level][v - 1], short = Math.floor(words.length / blocks), long = words.length % blocks;
    const parts = Array.from({ length: blocks }, () => []);
    let w = 0;
    for (let i = 0; i < short - ec + 1; i++)
        for (let k = 0; k < blocks; k++)
            if (i < short - ec || k >= blocks - long)
                parts[k].push(words[w++]);
    for (let i = 0; i < ec; i++)
        for (let k = 0; k < blocks; k++)
            parts[k].push(words[w++]);
    const data = [];
    for (const p of parts) {
        const good = qrrRepair(p, ec);
        if (!good)
            return null;
        data.push(...good);
    }
    return qrrText(data, v);
}
/** Where the fourth corner lies on a tilted code. A corner's size in the picture falls with its distance from the camera, so the three
 *  sizes give the three depths, and the fourth depth follows because the code is flat. */
function qrrFourth(o, a, b) {
    const zo = 1, za = Math.cbrt((o.m / a.m) ** 2), zb = Math.cbrt((o.m / b.m) ** 2), z = Math.max(0.3, za + zb - zo);
    return [(a.x * za + b.x * zb - o.x * zo) / z, (a.y * za + b.y * zb - o.y * zo) / z];
}
function qrrTry(d, w, h) {
    for (const [o, a, b] of qrrSets(qrrCorners(d, w, h))) {
        const way = Math.atan2(a.y - o.y, a.x - o.x), turn = Math.abs(way - Math.round(way / (Math.PI / 2)) * (Math.PI / 2)); // a turned square measures longer across
        const m = ((o.m + a.m + b.m) / 3) * Math.cos(turn), est = ((Math.hypot(a.x - o.x, a.y - o.y) + Math.hypot(b.x - o.x, b.y - o.y)) / 2 / m + 7 - 17) / 4, mid = Math.round(est);
        for (const v of [mid, mid - 1, mid + 1, mid + 2, mid - 2]) {
            if (v < 1 || v > 40)
                continue;
            const n = v * 4 + 17, from = [[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5]], to = [[o.x, o.y], [a.x, a.y], [b.x, b.y]];
            const flat = qrrMap([...from, [n - 3.5, n - 3.5]], [...to, [a.x + b.x - o.x, a.y + b.y - o.y]]);
            if (!flat)
                continue;
            const lean = qrrMap([...from, [n - 3.5, n - 3.5]], [...to, qrrFourth(o, a, b)]);
            const small = v > 1 ? qrrSmall(d, w, h, flat, n - 6.5, Math.min(8, 3 + v / 4)) ?? (lean ? qrrSmall(d, w, h, lean, n - 6.5, Math.min(12, 4 + v / 2)) : null) : null;
            for (const map of [small ? qrrMap([...from, [n - 6.5, n - 6.5]], [...to, small]) : null, flat, lean]) {
                if (!map)
                    continue;
                const rows = Array.from({ length: n }, (_r, y) => Array.from({ length: n }, (_c, x) => { const [px, py] = map(x + 0.5, y + 0.5), ix = Math.round(px), iy = Math.round(py); return ix >= 0 && iy >= 0 && ix < w && iy < h && d[iy * w + ix] === 1; }));
                const text = qrDecode(rows);
                if (text)
                    return text;
            }
        }
    }
    return null;
}
/** The text of the QR code in a picture, or null when there is none that can be read. */
export function readQr(p) {
    const g = qrrGray(p), side = Math.min(p.width, p.height);
    for (const reach of [Math.round(side / 5), Math.round(side / 14), side]) {
        const text = qrrTry(qrrDark(g, p.width, p.height, Math.max(4, reach)), p.width, p.height);
        if (text)
            return text;
    }
    return null;
}
