/** LynkAttend's door counts for a class in a room (automation attend-course-sessions, blueprint 63.4; catalog/academy.v1.json live):
 *  a check-in at the door of the room a class is held in puts the person on that class's attendance, a check-out ends it, and when the
 *  class is over those who were there for most of it have the lesson done, and with the last lesson their certificate, by LynkAcademy's
 *  own rules. Off until the business switches it on. Only people booked on the class count; a check-in for anything else changes
 *  nothing here. The same check-in read twice counts once. No position is read or kept, only which door device it was. */
import { ACADEMY_RULES } from "./academy.generated.js";
import type { AcLive, LiveAcademy } from "./academylive.js";

const MIN = 60000;
export class ClassDoor {
  on = false; private seen = new Set<string>(); private doors = new Map<string, string>();
  constructor(readonly A: LiveAcademy) {}
  /** Which room a registered door device stands at. */
  place(device: string, room: string): void { this.doors.set(device, room); }
  private live(person: string, device: string, at: number): AcLive | undefined {
    const room = this.doors.get(device); if (!room) return undefined;
    return this.A.lives.filter((l) => !l.over && l.approved && l.place === room && l.going.includes(person) && at >= l.start - ACADEMY_RULES.live.door_early_minutes * MIN && at < l.start + l.minutes * MIN).sort((a, b) => a.start - b.start)[0];
  }
  /** From the event CheckedIn: the class it counted for, or why it changed nothing. */
  checkIn(record: string, person: string, device: string, at: number): { live: string | null; why?: "off" | "again" | "no_class" | "alone" } {
    if (!this.on) return { live: null, why: "off" }; if (this.seen.has(record)) return { live: null, why: "again" }; const l = this.live(person, device, at); if (!l) return { live: null, why: "no_class" };
    const r = this.A.enter(person, l.id, at); if (!r.ok) return { live: null, why: "alone" }; this.seen.add(record); return { live: l.id };
  }
  /** From the event CheckedOut. */
  checkOut(person: string, at: number): void { if (this.on) for (const l of this.A.lives) if (!l.over && l.place && l.there[person]) this.A.leave(person, l.id, at); }
  /** On the minute clock: every class in a room that is over is closed once. */
  close(at: number, day: string): { live: string; present: string[]; absent: string[] }[] { return !this.on ? [] : this.A.lives.filter((l) => !l.over && l.place && at >= l.start + l.minutes * MIN).map((l) => ({ live: l.id, ...this.A.endLive(l.id, l.start + l.minutes * MIN, day) })); }
}
