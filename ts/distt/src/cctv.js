/** LynkCCTV's shared rules (CCTV UPDATE, master blueprint section 89): the port of core/cctv.py on catalog/cctv.v1.json. Shared cases
 *  in contract/vectors/cctv.v1.json (python3 tools/cctv_vectors.py after a change). Whole numbers only; places in a picture are 0 to
 *  10 000 from the top left corner. */
import { CCTV_RULES } from "./cctv.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const cvWhole = (...v) => v.every((x) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0);
const cvSide = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
/** Why an area drawn on a picture cannot be used, or null. */
export function cvShapeProblem(points) {
    if (points.length < 3)
        return "points";
    if (!points.every((p) => p.length === 2 && cvWhole(...p) && Math.max(...p) <= CCTV_RULES.frame))
        return "outside";
    return points.reduce((n, p, i) => { const a = points.at(i - 1); return n + a[0] * p[1] - p[0] * a[1]; }, 0) ? null : "flat";
}
/** Is a place in the picture inside an area? Its edge counts as inside. */
export function cvInside(points, p) {
    let odd = false;
    for (let i = 0; i < points.length; i++) {
        const a = points.at(i - 1), b = points[i], s = cvSide(a, b, p);
        if (s === 0 && Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]))
            return true;
        if (a[1] > p[1] !== b[1] > p[1] && s > 0 === b[1] > a[1])
            odd = !odd;
    }
    return odd;
}
/** Did something moving from one place to the next cross the line a to b? "in" from its left to its right as drawn, "out" back. */
export function cvCrossed(a, b, before, after) {
    const s0 = cvSide(a, b, before), s1 = cvSide(a, b, after);
    if (s0 < 0 === s1 < 0)
        return null;
    const e0 = cvSide(before, after, a), e1 = cvSide(before, after, b);
    if ((e0 < 0 && e1 < 0) || (e0 > 0 && e1 > 0))
        return null;
    return s0 < 0 ? "in" : "out";
}
/** What a camera writes in a day: its stream, the minutes a day it records, and the share of them with something to record. */
export function cvBytesADay(kbps, minutes, shareBp) {
    if (!cvWhole(kbps, minutes, shareBp) || minutes > 1440 || shareBp > 10_000)
        throw new Error("not_whole");
    const n = BigInt(kbps) * 125n * BigInt(minutes) * 60n * BigInt(shareBp);
    return Number((n + 9999n) / 10000n);
}
export const cvDaysOnDisk = (disk, daily) => (daily ? Math.floor(disk / daily) : null);
/** How long video is kept: what the site asks, never above the country's limit nor above the register's. */
export const cvKeepDays = (site, country = null) => Math.min(site, CCTV_RULES.keep.days_max, country ?? Infinity);
/** The seal of a piece of video, tied to the one before it. */
export const cvSeal = (key, before, camera, start, end, digest) => shaHex(sha256(shaUtf8([key, before, camera, start, end, digest].join("|"))));
/** The first piece whose seal does not fit (changed, moved, or one before it taken out), or null. */
export function cvChainBreak(key, pieces) {
    let before = "";
    for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (cvSeal(key, before, p.camera, p.start, p.end, p.digest) !== p.seal)
            return i;
        before = p.seal;
    }
    return null;
}
/** The parts of a time with no video, from pieces in any order; breaks as short as join_s are not gaps. */
export function cvGaps(pieces, start, end) {
    const out = [], J = CCTV_RULES.record.join_s;
    let at = start;
    for (const [a, b] of [...pieces].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
        if (b <= at)
            continue;
        if (a >= end)
            break;
        if (a - at > J)
            out.push([at, a]);
        at = Math.max(at, b);
    }
    if (end - at > J)
        out.push([at, end]);
    return out;
}
/** One number for a site, 100 when all is well: what each problem costs, shared over its cameras, never below 0. */
export const cvScore = (problems, cameras) => (cameras ? Math.max(0, 100 - Math.ceil(problems.reduce((n, p) => n + CCTV_RULES.health.cost[p], 0) / cameras)) : 100);
export function cvLivePlan(line, tiles) {
    const L = CCTV_RULES.live, least = Math.ceil(L.still_kbit / L.still_max_s), order = tiles.map((_, i) => i).sort((a, b) => tiles[a].rank - tiles[b].rank || a - b), out = tiles.map(() => "still");
    let room = Math.floor((line * L.share_bp) / 10_000);
    if (room < least * tiles.length) {
        const fit = new Set(order.slice(0, Math.floor(room / least)));
        return tiles.map((_, i) => (fit.has(i) ? ["still", L.still_max_s] : ["off", null]));
    }
    room -= least * tiles.length;
    for (const i of order) {
        const more = tiles[i].small - least;
        if (more <= room) {
            out[i] = "small";
            room -= more;
        }
    }
    for (const i of order) {
        const t = tiles[i], more = t.full - t.small;
        if (t.rank < 2 && out[i] === "small" && more <= room) {
            out[i] = "full";
            room -= more;
        }
    }
    const n = out.filter((k) => k === "still").length, every = n ? Math.min(L.still_max_s, Math.max(L.still_min_s, Math.ceil((L.still_kbit * n) / (room + least * n)))) : null;
    return out.map((k) => [k, k === "still" ? every : null]);
}
export function cvKeeperHealth(f) {
    const K = CCTV_RULES.care.look, D = CCTV_RULES.care.danger, out = [];
    const see = (what, v, k) => { if (v !== null && v >= K[k])
        out.push([v >= D[k] ? "danger" : "look", what]); };
    if (!f.disk_ok)
        out.push(["danger", "disk_failing"]);
    see("disk_full", f.used_bp, "disk_bp");
    see("too_hot", f.heat_tenths_c, "hot_tenths_c");
    see("too_busy", f.busy_bp, "busy_bp");
    see("pictures_late", f.late_s, "late_s");
    see("pictures_lost", f.lost_bp, "lost_bp");
    if (f.spare_quiet_s === null)
        out.push(["look", "no_spare"]);
    else
        see("spare_quiet", f.spare_quiet_s, "alone_s");
    if (!f.clock_ok)
        out.push(["look", "clock_off"]);
    const L = [...out.filter((x) => x[0] === "danger"), ...out.filter((x) => x[0] === "look")];
    return { state: L.some((x) => x[0] === "danger") ? "danger" : L.some((x) => x[1] !== "no_spare") ? "look" : "ok", todo: L.map((x) => x[1]) };
}
