/** The waiting room screen (MED, section 121.12): which number goes to which room. Staff call from their own tablet; the screen only
 *  follows. It shows numbers and rooms, never a name, never why anybody comes and never how ill anybody is. Somebody in danger is never
 *  called by a screen: staff go to them, and no room calls the next person until somebody has. Whoever does not come is never dropped: the
 *  number goes on a list of people to look for. The order is LiveCheckIn.order. Rules in catalog/health.v1.json "board". */
import { HEALTH_REG } from "./health.generated.js";
import { waitMinutes } from "./queue.js";
const BO = HEALTH_REG.board, boNo = (why) => ({ ok: false, why });
export class LiveBoard {
    M;
    C;
    rule;
    constructor(M, C, rule) {
        this.M = M;
        this.C = C;
        this.rule = rule;
    }
    say(by, p, d) { this.M.put(by, p, "call", d); }
    // ---- rooms
    setRoom(by, room, state) {
        if (!this.M.can(by, "call"))
            return boNo("role");
        if (!this.rule.rooms.includes(room))
            return boNo("unknown");
        if (state !== "open" && this.at(room))
            return boNo("somebody_here");
        this.M.put(by, "", "room", { room, state });
        return { ok: true };
    }
    roomState(room) { return this.M.kinds("room").filter((o) => o.d.room === room).at(-1)?.d.state ?? "closed"; }
    rooms() { return this.rule.rooms.map((room) => ({ room, state: this.roomState(room), now: this.at(room) })); }
    openRooms() { return this.rule.rooms.filter((r) => this.roomState(r) === "open").length; }
    // ---- where everybody stands
    people() {
        const all = this.M.kinds("call"), by = new Map();
        for (const o of all)
            by.set(String(o.d.number), [...(by.get(String(o.d.number)) ?? []), o]);
        return this.C.arrivals().map((a) => {
            const l = by.get(a.number) ?? [], last = l.at(-1), how = String(last?.d.how ?? "");
            let calls = 0;
            for (const o of l)
                calls = o.d.how === "called" ? Number(o.d.n) : o.d.how === "back" || o.d.how === "ready" ? 0 : calls;
            const state = how === "called" ? "called" : how === "in" || how === "later" || how === "missed" || how === "fetched" ? how : "waiting";
            return { number: a.number, p: a.p, room: String(last?.d.room ?? ""), state, calls, at: last?.at ?? a.at, seq: last ? all.indexOf(last) : -1, lang: a.lang, needs: a.needs };
        });
    }
    at(room) { return this.people().find((x) => x.room === room && (x.state === "called" || x.state === "in" || x.state === "fetched")) ?? null; }
    one(number) { return this.people().find((x) => x.number === number); }
    /** Put back after not being there: behind the next few, never behind everybody. Back from a test: at once. */
    held(x) {
        const all = this.M.kinds("call"), i = all.map((o) => o.d.number === x.number && o.d.how === "back").lastIndexOf(true);
        return i >= 0 && all.slice(i + 1).filter((o) => o.d.how === "called" && o.d.n === 1).length < BO.put_back_after && !all.slice(i + 1).some((o) => o.d.number === x.number);
    }
    /** In the order they will be called. Whoever asked for help and has somebody with them waits outside it until that is done. */
    waiting() {
        const by = new Map(this.people().filter((x) => x.state === "waiting").map((x) => [x.p, x])), helped = new Set(this.C.arrivals().filter((a) => a.st?.state === "going").map((a) => a.p));
        const l = this.C.order().map((p) => by.get(p)).filter((x) => !!x && !helped.has(x.p)), ready = (x) => this.M.kinds("call").filter((o) => o.d.number === x.number).at(-1)?.d.how === "ready", rank = (x) => (this.danger(x.p) ? 0 : ready(x) ? 1 : this.held(x) ? 3 : 2);
        return l.map((x, i) => ({ x, i, r: rank(x) })).sort((a, b) => a.r - b.r || a.i - b.i).map((o) => o.x);
    }
    danger(p) { return this.M.line().some((l) => l.p === p && l.colour === "red") || this.C.arrivals().some((a) => a.p === p && a.st?.state === "open"); }
    // ---- calling
    /** The next person, never one that somebody chose. In danger: the number to go to, and nobody is called until somebody goes. */
    next(by, room) {
        if (!this.M.can(by, "call"))
            return boNo("role");
        if (this.roomState(room) !== "open")
            return boNo("room_closed");
        if (this.at(room))
            return boNo("somebody_here");
        const x = this.waiting()[0];
        if (!x)
            return boNo("nobody");
        if (this.danger(x.p))
            return { ok: false, why: "go_to", number: x.number };
        this.say(by, x.p, { number: x.number, room, how: "called", n: 1 });
        return { ok: true, called: this.at(room) };
    }
    again(by, room) { const x = this.mine(by, room, "called"); if (typeof x === "string")
        return boNo(x); if (x.calls >= BO.call_times)
        return boNo("enough"); this.say(by, x.p, { number: x.number, room, how: "called", n: x.calls + 1 }); return { ok: true }; }
    came(by, room) { const x = this.mine(by, room, "called", "fetched"); if (typeof x === "string")
        return boNo(x); this.say(by, x.p, { number: x.number, room, how: "in" }); return { ok: true }; }
    /** Only after every call. The number then stands on the list of people to look for. */
    missed(by, room) { const x = this.mine(by, room, "called"); if (typeof x === "string")
        return boNo(x); if (x.calls < BO.call_times)
        return boNo("call_again"); this.say(by, x.p, { number: x.number, room: "", how: "missed" }); return { ok: true }; }
    /** Sent for a test: the room is free, and the person comes back in front of the others. */
    later(by, room) { const x = this.mine(by, room, "in"); if (typeof x === "string")
        return boNo(x); this.say(by, x.p, { number: x.number, room: "", how: "later" }); return { ok: true }; }
    /** A member of staff walks to the person and brings them to the room. */
    bring(by, room, number) { if (!this.M.can(by, "call"))
        return boNo("role"); if (!this.rule.rooms.includes(room))
        return boNo("unknown"); if (this.at(room))
        return boNo("somebody_here"); const x = this.one(number); if (!x || x.state === "in" || x.state === "fetched")
        return boNo("unknown"); this.say(by, x.p, { number, room, how: "fetched" }); return { ok: true }; }
    mine(by, room, ...s) { if (!this.M.can(by, "call"))
        return "role"; const x = this.at(room); return x && s.includes(x.state) ? x : "nobody"; }
    // ---- nobody is dropped
    lookFor() { return this.people().filter((x) => x.state === "missed").sort((a, b) => a.at - b.at); }
    away() { return this.people().filter((x) => x.state === "later").sort((a, b) => a.at - b.at); }
    back(by, number) { if (!this.M.can(by, "arrivals"))
        return boNo("role"); const x = this.one(number); if (!x || (x.state !== "missed" && x.state !== "later"))
        return boNo("unknown"); this.say(by, x.p, { number, room: "", how: x.state === "missed" ? "back" : "ready" }); return { ok: true }; }
    // ---- what the screen may show, and nothing else
    board() {
        const calls = this.people().filter((x) => x.state === "called").sort((a, b) => b.seq - a.seq).slice(0, BO.show_calls).map((x) => ({ number: x.number, room: x.room, calls: x.calls, at: x.at, lang: x.lang }));
        const waiting = this.waiting().length;
        return { calls, rooms: this.rule.rooms.map((room) => ({ room, state: this.roomState(room) })).filter((r) => r.state !== "closed"), waiting, wait: waiting ? waitMinutes(waiting, this.rule.minutes, this.openRooms()) : 0 };
    }
}
/** A screen that heard nothing for a while says so: an old number on the wall sends people to the wrong room. */
export const medBoardOld = (heard, nowSeconds) => nowSeconds - heard > BO.old_after_seconds;
/** Read aloud in the place's language, then in the person's own; without one, in the place's second. Never more than two. */
export const medVoices = (place, person) => [...new Set([place[0] ?? "en", person, ...place.slice(1)].filter(Boolean))].slice(0, BO.voices);
