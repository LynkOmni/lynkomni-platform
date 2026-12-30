/** Made-up rooms, the same for the calendar and for running the company. */
import type { Answer } from "./door.js"; import type { Room } from "../src/meet.js"; import type { Taken } from "../src/suits.js";
export interface Use { room: string; uid: string; who: string; start: number; end: number }
let rooms: Room[] = [{ id: "hall", name: "Hall", seats: 40, where: "Ground floor", has: "Screen, microphone" }, { id: "harbour", name: "Harbour room", seats: 6, where: "2nd floor, left", has: "Screen, whiteboard" }, { id: "booth", name: "Phone booth", seats: 1, where: "2nd floor, by the stairs", has: "" }];
let uses: (from: number, to: number) => Use[] = () => [], out: (uid: string, room: string) => void = () => {};
export const roomsNow = (): Room[] => rooms, roomTimes = (id: string, from: number, to: number, but = ""): Taken[] => uses(from, to).filter((u) => u.room === id && u.uid !== but).map((u) => [u.start, u.end]);
/** The calendar tells what stands in it, and how an event loses its room. */
export function roomsFrom(f: typeof uses, g: typeof out): void { uses = f; out = g; }
export function sampleRooms(name: string, a: Record<string, unknown>): Answer | null {
  const v = (x: unknown = null): Answer => ({ v: structuredClone(x) }), id = String(a["id"] ?? ""), now = Date.now(), next = (): { home: string; uid: string; start: number; end: number; name: string }[] => uses(now, now + 30 * 86_400_000).filter((u) => u.room === id).map((u) => ({ home: "me", uid: u.uid, start: u.start, end: u.end, name: u.who })); switch (name) {
    case "run.rooms": return v({ rooms, next: id ? next() : [] }); case "run.rooms.save": { const r = a["room"] as Omit<Room, "id">; if (rooms.some((x) => x.id !== id && x.name.toLowerCase() === r.name.toLowerCase())) return { error: "name_taken" }; const k = id || `r${Date.now()}`; rooms = [...rooms.filter((x) => x.id !== id), { id: k, ...r }].sort((x, y) => x.name.localeCompare(y.name)); return v({ id: k }); }
    case "run.rooms.drop": { const l = new Set(next().map((u) => u.uid)); for (const u of l) out(u, id); rooms = rooms.filter((r) => r.id !== id); return v({ count: l.size }); } case "run.rooms.free": out(String(a["uid"]), id); return v(); default: return null;
  }
}
