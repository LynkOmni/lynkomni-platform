/** LynkJobs with LynkMap (build section 8B; link jobs-map): how long the way to a job takes, by each way of travelling, over the real roads
 *  the device already has. Worked out here, so a person's home never leaves the device. A job with no road to it says nothing; no straight
 *  line is ever shown as a travel time. */
import { JOBS } from "./jobs.generated.js";
import type { JbSpot } from "./jobslive.js";
import type { LocPlace } from "./location.js";
import type { MpNet } from "./mapnet.js";

export type JyWay = (typeof JOBS.links.ways)[number];
export interface JyTime { way: JyWay; minutes: number; /** Every point of the way, from door to door, for the map. */ line: LocPlace[] }
/** Metres from a door to its nearest crossing that still count as beside the road; they are walked at a metre a second. */
const JY_DOOR = 1_000;

export function jobWay(net: Pick<MpNet, "nearest" | "route" | "line">, home: JbSpot, job: JbSpot, at: number): JyTime[] {
  return JOBS.links.ways.flatMap((way) => {
    const a = net.nearest([home.lat, home.lon], way), b = net.nearest([job.lat, job.lon], way); if (!a || !b || a.m > JY_DOOR || b.m > JY_DOOR) return [];
    const r = a.node === b.node ? { ok: true as const, s: 0, legs: [] } : net.route({ from: a.node, to: b.node, mode: way, at }); if (!r.ok) return [];
    const minutes = Math.max(1, Math.ceil((r.s + a.m + b.m) / 60)); return minutes > JOBS.links.travel_most_minutes ? [] : [{ way, minutes, line: [[home.lat, home.lon], ...r.legs.flatMap((l) => net.line(l)), [job.lat, job.lon]] }];
  });
}

/** One interview as a calendar file at its exact hour, the same as the cloud writes (core/calendar_file.py). */
export function jobCalendar(x: { ref: string; title: string; from: number; to: number }, made: number): string {
  const z = (s: number): string => new Date(s * 1000).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z", txt = (v: string): string => v.replace(/([\\;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n");
  const fold = (l: string): string => { const out: string[] = []; let now = "", n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > (out.length ? 74 : 75)) { out.push(now); now = ""; n = 0; } now += c; n += b; } return [...out, now].join("\r\n "); };
  return [...["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LynkOmni//Calendar file 1//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:LynkOmni", "BEGIN:VEVENT", `UID:${txt(x.ref)}@lynkomni.com`, `DTSTAMP:${z(made)}`, `DTSTART:${z(x.from)}`, `DTEND:${z(x.to)}`, `SUMMARY:${txt(x.title)}`, "END:VEVENT", "END:VCALENDAR"].map(fold), ""].join("\r\n");
}
export function jobCalendarKeep(text: string): void { const u = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = "interview.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
