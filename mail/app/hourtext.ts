/** Days and hours in one line, in the reader's own way of writing them. */
import type { Word } from "./words.js"; import type { Hours } from "../src/fences.js";
const at = (n: number): string => new Date(Date.UTC(2023, 0, 1, Math.floor(n / 60) % 24, n % 60)).toLocaleTimeString([], { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
/** 0 is Sunday. 1 January 2023 was one. */
export const dayName = (d: number, how: "short" | "long" = "long"): string => new Date(Date.UTC(2023, 0, 1 + d)).toLocaleDateString([], { timeZone: "UTC", weekday: how });
export function daysText(l: number[], t: (w: Word) => string): string { if (l.length === 7) return t("fr_every_day"); const week = [1, 2, 3, 4, 5, 6, 0].filter((d) => l.includes(d)), i = week.map((d) => (d + 6) % 7); return i.length > 2 && i.at(-1)! - i[0]! === i.length - 1 ? `${dayName(week[0]!, "short")} – ${dayName(week.at(-1)!, "short")}` : week.map((d) => dayName(d, "short")).join(", "); }
export const hoursText = (h: Hours, t: (w: Word, x?: Record<string, string | number>) => string): string => t("fr_hours_text", { d: daysText(h.days, t), a: at(h.from), b: at(h.to), z: h.zone.replace(/_/g, " ") });
export const clockOf = (n: number): string => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`; export const minutesOf = (s: string): number => { const m = /^(\d{1,2}):(\d{2})$/.exec(s); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
