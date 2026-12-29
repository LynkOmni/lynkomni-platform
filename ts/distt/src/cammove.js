/** Coming from another camera system (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvement 25; catalog/cctv.v1.json moving_in):
 *  a list of cameras, or of who may see them, is read, checked row by row and shown before anything is added. Passwords in the file are
 *  left alone. The site's own network is judged as core/onvif.py home() judges it. */
import { CCTV_RULES } from "./cctv.generated.js";
import { cmNo } from "./camlive.js";
import { splitCsv } from "./statements.js";
const M = CCTV_RULES.moving_in;
const key = (s) => s.trim().toLowerCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ");
/** An address of the site's own network, written alone or inside a web address; never a name, never this computer, never outside. */
export function mvHome(text) {
    const m = /^(?:[a-z]+:\/\/)?(?:[^@/\s]*@)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::\d+)?(?:\/.*)?$/i.exec(text.trim());
    if (!m)
        return null;
    const [a, b, c, d] = m.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255))
        return null;
    return (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254 && !(c === 169 && d === 254))) ? `${a}.${b}.${c}.${d}` : null;
}
const day = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim()); if (!m)
    return null; const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return new Date(t).toISOString().slice(0, 10) === s.trim() ? t / 1000 + 86_400 : null; };
export class LiveMovingIn {
    c;
    staff;
    names;
    own;
    report = null;
    /** Cameras the business added to its plan. */
    extra = 0;
    /** Addresses of cameras that were added and wait for their password. */
    waiting = {};
    constructor(c, staff, names, own = () => ({})) {
        this.c = c;
        this.staff = staff;
        this.names = names;
        this.own = own;
    }
    /** Reads and checks; nothing is added. */
    read(text, kind, site, recorder) {
        const all = splitCsv(text.slice(0, 2_000_000)), head = (all[0] ?? []).map(key), mine = this.own(), at = (names, w) => head.findIndex((h) => names.includes(h) || (!!w && !!mine[w] && h === key(mine[w]))), cell = (r, i) => (i < 0 ? "" : (r[i] ?? "").trim());
        const passwords = head.some((h) => M.never.includes(h)), body = all.slice(1, M.rows_max + 1), yes = (s) => M.yes.includes(key(s)), here = this.c.cameras.filter((q) => q.site === site);
        const N = at(M[kind].name, "name"), first = kind === "cameras" ? at(M.cameras.address, "address") : at(M.people.cameras, "cameras"), missing = N < 0 ? "name" : first < 0 ? (kind === "cameras" ? "address" : "cameras") : null;
        if (missing)
            return (this.report = { kind, rows: [], good: 0, passwords, missing });
        let room = Math.min(this.c.recorders.find((r) => r.id === recorder).room - this.c.cameras.filter((q) => q.recorder === recorder).length, this.c.limit("cameras") + this.extra - this.c.cameras.length);
        const seen = new Set(), known = new Set([...here.map((q) => key(this.names(q.id))), ...Object.values(this.waiting)]);
        const rows = body.map((r, i) => {
            const name = cell(r, N), x = { row: i + 2, name, address: "", place: "public", cameras: null, live: false, recorded: false, until: null, who: "", problem: null, added: false }, bad = (p) => ({ ...x, problem: p });
            if (!name)
                return bad("name_missing");
            if (kind === "cameras") {
                const raw = cell(r, first), p = key(cell(r, at(M.cameras.place, "place")));
                if (!raw)
                    return bad("address_missing");
                const a = mvHome(raw);
                if (!a)
                    return bad("not_home");
                x.address = a;
                if (["toilet", "changing room", "wc"].includes(p))
                    return bad("never_here");
                if (p && p !== "public" && p !== "staff")
                    return bad("unknown_place");
                if (p === "staff")
                    x.place = "staff";
                if (seen.has(a) || seen.has(key(name)))
                    return bad("twice");
                seen.add(a);
                seen.add(key(name));
                if (known.has(key(name)) || known.has(a))
                    return bad("there_already");
                if (room <= 0)
                    return bad("no_room");
                room -= 1;
                return x;
            }
            const who = this.staff().find((s) => key(s.name) === key(name));
            if (!who)
                return bad("unknown_person");
            x.who = who.id;
            if (seen.has(who.id))
                return bad("twice");
            seen.add(who.id);
            const list = cell(r, first);
            if (list && !["all", "*"].includes(key(list))) {
                const L = list.split(/[;|]/).map((n) => here.find((q) => key(this.names(q.id)) === key(n))?.id);
                if (L.some((q) => !q))
                    return bad("unknown_camera");
                x.cameras = L;
            }
            else if (!list)
                return bad("unknown_camera");
            else
                x.cameras = here.map((q) => q.id);
            x.live = yes(cell(r, at(M.people.live)));
            x.recorded = yes(cell(r, at(M.people.recorded)));
            const u = cell(r, at(M.people.until));
            if (u) {
                x.until = day(u);
                if (x.until === null)
                    return bad("unknown_date");
            }
            return x;
        });
        return (this.report = { kind, rows, good: rows.filter((r) => !r.problem).length, passwords, missing: null });
    }
    /** The good rows, once each. A camera waits for its password and says "not recording" until its picture came. */
    join(site, recorder, by, named) {
        const R = this.report;
        if (!R || !R.good)
            return cmNo("nothing");
        if (!this.c.may(by, R.kind === "cameras" ? "set_up" : "decide"))
            return cmNo("not_allowed");
        let added = 0;
        for (const r of R.rows) {
            if (r.problem || r.added)
                continue;
            if (R.kind === "cameras") {
                const a = this.c.addCamera({ site, name: r.name, place: r.place, kbps: CCTV_RULES.quality.kbps.mid, share_bp: 4000, recorder }, by, this.extra);
                if (!a.ok) {
                    r.problem = "no_room";
                    continue;
                }
                this.c.waits(a.id);
                this.waiting[a.id] = r.address;
                named(a.id, r.name);
            }
            else {
                const g = this.c.give({ who: r.who, cameras: r.cameras ?? [], live: r.live, recorded: r.recorded, export: false, ...(r.until === null ? {} : { until: r.until }) }, by);
                if (!g.ok) {
                    r.problem = "unknown_person";
                    continue;
                }
            }
            r.added = true;
            added += 1;
        }
        R.good = 0;
        return { ok: true, added };
    }
}
