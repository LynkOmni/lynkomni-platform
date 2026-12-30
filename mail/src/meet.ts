/** The rooms of a company, which nobody can take twice, and the hours somebody works. */
import { mustBe as need } from "./deeds.js"; import { one, shape, type Row, type Sql } from "./store.js"; import { randomName } from "./bytes.js";
import { between, DAY, lastOf, momentOf, readRepeat, wallOf } from "./when.js"; import { joined, type Hours, type Taken } from "./suits.js";

export const MOST_ROOMS = 1000, MOST_ASKED = 50, AHEAD = 400 * DAY;
export function hoursOf(x: unknown): Hours {
  const h = x as Partial<Hours> | null, days = Array.isArray(h?.days) ? [...new Set(h.days)].sort((a, b) => a - b) : []; need(h && days.length && days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) && Number.isInteger(h.from) && Number.isInteger(h.to) && h.from! >= 0 && h.to! <= 1440 && h.to! - h.from! >= 30, "hours_wrong"); return { days, from: h!.from!, to: h!.to! };
}
// ---- the rooms of a company ---------------------------------------------------------------------------------------------------------------
export interface Room { id: string; name: string; /** 0: not said. */ seats: number; where: string; has: string }
export interface RoomName { id: string; name: string }
/** One event that takes rooms, with the times it comes back; start and end are wall times in `zone`. */
export interface RoomUse { rooms: string[]; start: number; end: number; zone: string; day: boolean; repeat: string; but: number[]; also: number[] }
const text = (s: unknown, most: number): string => typeof s === "string" ? s.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, most) : "";
function usedIn(u: RoomUse, from: number, to: number): Taken[] {
  const z = u.zone, r = u.repeat ? readRepeat(u.repeat, u.day ? "UTC" : z) : null, long = u.end - u.start, a = wallOf(from, z) - long, b = wallOf(to, z), but = new Set(u.but); return [...new Set([...between(u.start, r, a, b, 1000), ...u.also.filter((t) => t >= a && t < b)])].filter((t) => !but.has(t)).map((t): Taken => [momentOf(t, z), momentOf(t + long, z)]).filter((t) => t[1] > from && t[0] < to).sort((p, q) => p[0] - q[0]);
}
export class Rooms {
  constructor(private s: Sql) { shape(s, "rooms", [["CREATE TABLE rooms (id TEXT PRIMARY KEY, data TEXT NOT NULL)", "CREATE TABLE room_uses (room TEXT NOT NULL, home TEXT NOT NULL, uid TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER, data TEXT NOT NULL)", "CREATE INDEX room_uses_room ON room_uses (room, first)", "CREATE INDEX room_uses_uid ON room_uses (home, uid)"]]); }
  all(): Room[] { return this.s.all<Row>("SELECT data FROM rooms").map((r) => JSON.parse(r["data"] as string) as Room).sort((a, b) => a.name.localeCompare(b.name)); }
  save(x: Partial<Room>, id = ""): string {
    const l = this.all(), old = l.find((r) => r.id === id); need(!id || old, "room_unknown"); const name = text(x.name, 100), seats = Number(x.seats ?? 0); need(name, "name_missing"); need(Number.isInteger(seats) && seats >= 0 && seats <= 100_000, "seats_wrong"); need(!l.some((r) => r.id !== id && r.name.toLowerCase() === name.toLowerCase()), "name_taken"); need(old || l.length < MOST_ROOMS, "too_many");
    const r: Room = { id: id || randomName(6), name, seats, where: text(x.where, 200), has: text(x.has, 300) }; this.s.run("INSERT INTO rooms (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data", r.id, JSON.stringify(r)); return r.id;
  }
  /** Takes a room away. Its times are given back, so the events that had it can be told. */
  drop(id: string): { home: string; uid: string }[] { need(this.all().some((r) => r.id === id), "room_unknown"); return this.s.tx(() => { const l = this.s.all<{ home: string; uid: string }>("SELECT DISTINCT home, uid FROM room_uses WHERE room = ?", id); this.s.run("DELETE FROM room_uses WHERE room = ?", id); this.s.run("DELETE FROM rooms WHERE id = ?", id); return l; }); }
  named(ids: string[]): RoomName[] { const l = this.all(); return [...new Set(ids)].map((id) => { const r = l.find((x) => x.id === id); need(r, "room_unknown"); return { id, name: r!.name }; }); }
  private uses(room: string, from: number, to: number, but?: { home: string; uids: string[] }): { home: string; uid: string; taken: Taken[] }[] { return this.s.all<Row>("SELECT * FROM room_uses WHERE room = ? AND first < ? AND (last IS NULL OR last > ?) AND home NOT IN (SELECT id FROM mailboxes WHERE state = 'closed')", room, to, from).filter((r) => !(but && r["home"] === but.home && but.uids.includes(r["uid"] as string))).map((r) => ({ home: r["home"] as string, uid: r["uid"] as string, taken: usedIn(JSON.parse(r["data"] as string) as RoomUse, from, to) })); }
  taken(from: number, to: number, but?: { home: string; uids: string[] }): Map<string, Taken[]> { return new Map(this.all().map((r) => [r.id, joined(this.uses(r.id, from, to, but).flatMap((u) => u.taken))])); }
  /** What stands in a room from now on, for whoever looks after the rooms. */
  next(room: string, now: number, most = 50): { home: string; uid: string; start: number; end: number }[] { return this.uses(room, now, now + 60 * DAY).flatMap((u) => u.taken.map((t) => ({ home: u.home, uid: u.uid, start: t[0], end: t[1] }))).sort((a, b) => a.start - b.start).slice(0, most); }
  /** Takes the rooms of these events, or none at all when one of them is taken; an event without rooms gives its back. `soft`: rather give a taken room up than refuse. Answers with the events that lost one. */
  keep(home: string, l: { uid: string; uses: RoomUse[] }[], now: number, soft = false): string[] {
    return this.s.tx(() => {
      const uids = l.map((x) => x.uid), lost: string[] = []; for (const u of uids) this.s.run("DELETE FROM room_uses WHERE home = ? AND uid = ?", home, u); this.s.run("DELETE FROM room_uses WHERE last < ?", now - 60 * DAY);
      for (const x of l) for (const u of x.uses) for (const room of u.rooms) {
        const from = now - DAY, mine = usedIn(u, from, now + AHEAD), last = mine.at(-1)?.[1] ?? 0; if (mine.length) for (const o of this.uses(room, mine[0]![0], last, { home, uids })) { let k = 0; for (const t of o.taken) { while (k < mine.length && mine[k]![1] <= t[0]) k++; if (k < mine.length && mine[k]![0] < t[1]) { if (soft) { lost.push(x.uid); break; } need(false, "room_taken", `${room} ${mine[k]![0]}`); } } if (lost.at(-1) === x.uid) break; }
        if (lost.at(-1) === x.uid) continue; const r = u.repeat ? readRepeat(u.repeat, u.day ? "UTC" : u.zone) : null, end = lastOf(u.start, r), long = u.end - u.start; this.s.run("INSERT INTO room_uses (room, home, uid, first, last, data) VALUES (?, ?, ?, ?, ?, ?)", room, home, x.uid, momentOf(Math.min(u.start, ...u.also), u.zone), end === null ? null : momentOf(Math.max(end, ...u.also) + long, u.zone), JSON.stringify(u));
      }
      for (const u of lost) this.s.run("DELETE FROM room_uses WHERE home = ? AND uid = ?", home, u); return [...new Set(lost)];
    });
  }
  free(room: string, home: string, uid: string): void { this.s.run("DELETE FROM room_uses WHERE room = ? AND home = ? AND uid = ?", room, home, uid); }
  /** The rooms of a closed mailbox are free for the others. Opened again, it has them back, but not those somebody took meanwhile: the events that lost one. */
  back(home: string, now: number): string[] { const l = this.s.all<Row>("SELECT uid, room, data FROM room_uses WHERE home = ? ORDER BY uid", home), by = new Map<string, RoomUse[]>(); for (const r of l) by.set(r["uid"] as string, [...(by.get(r["uid"] as string) ?? []), { ...JSON.parse(r["data"] as string) as RoomUse, rooms: [r["room"] as string] }]); return by.size ? this.keep(home, [...by].map(([uid, uses]) => ({ uid, uses })), now, true) : []; }
}
