/** Calendar files, as every calendar in the world reads and writes them (RFC 5545 and 5546): an invitation, a change, an answer, a cancelled meeting, or a whole calendar moved from another service.
 * What a stranger wrote is only ever words and numbers here: nothing in it is opened, and it is cut to a size that can't hurt. */
import { isAddress, plain, type Person } from "./address.js";
import { utf8 } from "./bytes.js";
import { DAY, MINUTE, momentOf, offsetAt, readRepeat, stamp, wallOf, writeRepeat, zoneLike, zoneNamed } from "./when.js";

export type Says = "none" | "yes" | "no" | "maybe";
export interface Guest extends Person { says: Says; /** A room or a thing that was booked. */ room?: boolean; /** May stay away. */ may?: boolean }
/** One event. start and end are wall times in `zone`; an event of whole days has no zone, and its end is the day after the last one. */
export interface Happening {
  uid: string; /** For one time of a series that differs from the others: the wall time it would have had. */ of: number | null; seq: number;
  title: string; place: string; notes: string; /** Where to join on a screen. */ link: string;
  day: boolean; start: number; end: number; zone: string; /** The rule, as calendars write it, or "". */ repeat: string; /** It comes back in a way we don't follow. */ odd: boolean; but: number[]; also: number[];
  by: Person | null; guests: Guest[]; state: "fixed" | "maybe" | "off"; /** Others may still book this time. */ free: boolean; secret: boolean; /** Minutes before it, for a reminder. */ remind: number[]; /** Rooms of our own company that it takes; other calendars read their names with the place. */ rooms?: { id: string; name: string }[];
}
export type Method = "PUBLISH" | "REQUEST" | "REPLY" | "CANCEL" | "COUNTER" | "DECLINECOUNTER" | "REFRESH" | "ADD";
export interface IcsFile { method: Method | ""; name: string; events: Happening[]; /** How many were left out because they made no sense. */ bad: number }
export const MOST_EVENTS = 20_000, MOST_GUESTS = 500, MOST_REMIND = 5;

interface Line { name: string; about: Record<string, string>; value: string }
function lineOf(raw: string): Line | null {
  const m = /^([A-Za-z0-9-]{1,80})((?:;[A-Za-z0-9-]+=(?:"[^"]*"|[^":;,]*)(?:,(?:"[^"]*"|[^":;,]*))*)*):([\s\S]*)$/.exec(raw); if (!m) return null; const about: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const p of m[2]!.matchAll(/;([A-Za-z0-9-]+)=((?:"[^"]*"|[^":;])*)/g)) about[p[1]!.toUpperCase()] = p[2]!.replace(/^"([^"]*)"$/, "$1"); return { name: m[1]!.toUpperCase(), about, value: m[3]! };
}
const un = (s: string): string => s.replace(/\\([nN,;:"\\])/g, (_m, c: string) => c === "n" || c === "N" ? "\n" : c);
const words = (s: string, most: number, lines = false): string => un(s).replace(/\r\n?/g, "\n").replace(/[\u202a-\u202e\u2066-\u2069]+/g, "").replace(lines ? /[\x00-\x09\x0b-\x1f\x7f]+/g : /[\x00-\x1f\x7f]+/g, " ").trim().slice(0, most);
export const httpsIn = (s: string): string => { const m = /https:\/\/[^\s<>"'\\]{4,1500}/.exec(s)?.[0]?.replace(/[).,;\]]+$/, "") ?? ""; try { return m && !new URL(m).username ? m : ""; } catch { return ""; } };
/** The places people meet on a screen. Only used to find which of the links in a text is the one to join with. */
const MEET = /(^|\.)(meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|zoom\.us|webex\.com|whereby\.com|meet\.jit\.si|gotomeeting\.com|bluejeans\.com|chime\.aws|meet\.proton\.me)$/;
function meetingIn(l: string[]): string { for (const s of l) for (const m of s.matchAll(/https:\/\/[^\s<>"'\\]{4,1500}/g)) { const u = httpsIn(m[0]); try { if (u && MEET.test(new URL(u).hostname)) return u; } catch { /* not an address */ } } return ""; }
const person = (l: Line): Person | null => { const a = plain(l.value.replace(/^mailto:/i, "").trim()) || plain((l.about["EMAIL"] ?? "").replace(/^mailto:/i, "")); return isAddress(a) ? { address: a, name: words(l.about["CN"] ?? "", 200) } : null; };
const SAYS: Record<string, Says> = { ACCEPTED: "yes", DECLINED: "no", TENTATIVE: "maybe" };
export function minutesOf(s: string): number | null { const m = /^([+-])?P(?:(\d{1,4})W)?(?:(\d{1,5})D)?(?:T(?:(\d{1,5})H)?(?:(\d{1,6})M)?(?:(\d{1,7})S)?)?$/i.exec(s.trim()); return m && s.length > 2 ? (m[1] === "-" ? -1 : 1) * (Number(m[2] ?? 0) * 10_080 + Number(m[3] ?? 0) * 1440 + Number(m[4] ?? 0) * 60 + Number(m[5] ?? 0) + Math.floor(Number(m[6] ?? 0) / 60)) : null; }

/** Reads a calendar file. `home` is the zone of whoever reads it, for times that name none. */
export function readIcs(file: string, home = "UTC"): IcsFile {
  const out: IcsFile = { method: "", name: "", events: [], bad: 0 }, zones = new Map<string, string>(), lines = file.slice(0, 40_000_000).replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  // the zones first, because they may stand after the events that use them
  { let id = "", loc = "", part = "", std = "", day = "", from = ""; for (const raw of lines) { const l = /^(BEGIN|END|TZID|X-LIC-LOCATION|TZOFFSETTO|TZOFFSETFROM)[:;]/i.test(raw) ? lineOf(raw) : null; if (!l) continue; const v = l.value.trim(), up = v.toUpperCase();
    if (l.name === "BEGIN") { if (up === "VTIMEZONE") { id = loc = std = day = from = ""; part = "Z"; } else if (part) part = up; } else if (!part) continue; else if (l.name === "TZID") id ||= v; else if (l.name === "X-LIC-LOCATION") loc = v; else if (l.name === "TZOFFSETTO") { if (part === "DAYLIGHT") day ||= v; else std ||= v; } else if (l.name === "TZOFFSETFROM") from ||= v;
    else if (l.name === "END" && up === "VTIMEZONE") { const ms = (s: string): number => { const m = /^([+-])(\d\d)(\d\d)/.exec(s); return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * MINUTE : 0; }; if (id) zones.set(id, zoneNamed(loc) || zoneNamed(id) || (std || day ? !day ? zoneLike(ms(std), ms(std), 2026) : ((): string => { const n = zoneLike(ms(std), ms(day), 2026); return /^[+-]/.test(n) ? zoneLike(ms(day), ms(std), 2026) : n; })() : "")); part = ""; } } }
  const zoneOf = (l: Line): string => { const id = l.about["TZID"]; return id ? zones.get(id) || zoneNamed(id) || home : home; };
  const at = (l: Line, one = l.value): { wall: number; zone: string; day: boolean } | null => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(one.trim()); if (!m) return null; const mo = Number(m[2]), d = Number(m[3]), h = Number(m[4] ?? 0), mi = Number(m[5] ?? 0); if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(2000, mo, 0)).getUTCDate() || h > 24 || mi > 59 || Number(m[1]) < 1900 || Number(m[1]) > 2200) return null; const wall = Date.UTC(Number(m[1]), mo - 1, d, h, mi); return m[4] === undefined ? { wall, zone: "", day: true } : { wall, zone: m[7] ? "UTC" : zoneOf(l), day: false }; };
  let ev: Line[] | null = null, alarm: Line[] | null = null, alarms: Line[][] = [], skip = "";
  for (const raw of lines) {
    if (!raw.trim()) continue; const l = lineOf(raw.length > 400_000 ? raw.slice(0, 400_000) : raw); if (!l) continue; const up = l.value.trim().toUpperCase();
    if (skip) { if (l.name === "END" && up === skip) skip = ""; continue; }
    if (l.name === "BEGIN") { if (up === "VEVENT" && !ev) { ev = []; alarms = []; } else if (up === "VALARM" && ev) alarm = []; else if (up !== "VCALENDAR") skip = up; continue; }
    if (l.name === "END") { if (up === "VALARM" && alarm) { alarms.push(alarm); alarm = null; } else if (up === "VEVENT" && ev) { const e = make(ev, alarms); if (e && out.events.length < MOST_EVENTS) out.events.push(e); else out.bad++; ev = null; } continue; }
    if (alarm) alarm.push(l); else if (ev) { if (ev.length < 3000) ev.push(l); } else if (l.name === "METHOD") out.method = /^(PUBLISH|REQUEST|REPLY|CANCEL|COUNTER|DECLINECOUNTER|REFRESH|ADD)$/.test(up) ? up as Method : ""; else if (l.name === "X-WR-CALNAME") out.name = words(l.value, 100);
  }
  return out;

  function make(e: Line[], al: Line[][]): Happening | null {
    const get = (n: string): Line | undefined => e.find((x) => x.name === n), all = (n: string): Line[] => e.filter((x) => x.name === n), v = (n: string): string => get(n)?.value.trim() ?? "", uid = words(v("UID"), 500), s0 = get("DTSTART"), s = s0 ? at(s0) : null; if (!s || !uid) return null;
    const e0 = get("DTEND"), z = e0 ? at(e0) : null, dur = minutesOf(v("DURATION")); let end = z ? s.day || z.zone === s.zone ? z.wall : wallOf(momentOf(z.wall, z.zone), s.zone) : dur !== null && dur >= 0 ? s.wall + dur * MINUTE : s.wall + (s.day ? DAY : 0); if (end < s.wall) end = s.wall; if (s.day && end < s.wall + DAY) end = s.wall + DAY; if (end - s.wall > 400 * DAY) end = s.wall + 400 * DAY;
    const same = (l: Line): number[] => l.value.split(",").map((x) => at(l, x.split("/")[0]!)).filter((x) => x !== null).map((x) => s.day || x.day ? x.wall + (x.day && !s.day ? s.wall % DAY : 0) : x.zone === s.zone ? x.wall : wallOf(momentOf(x.wall, x.zone), s.zone)), rid = get("RECURRENCE-ID"), rule = v("RRULE").slice(0, 1000), r = rule ? readRepeat(rule, s.day ? "UTC" : s.zone) : null;
    const place = words(v("LOCATION"), 1000), notes = words(v("DESCRIPTION"), 20_000, true), guests: Guest[] = [], org = get("ORGANIZER");
    for (const a of all("ATTENDEE")) { const p = person(a); if (!p || guests.length >= MOST_GUESTS || guests.some((g) => g.address === p.address)) continue; const kind = (a.about["CUTYPE"] ?? "").toUpperCase(), role = (a.about["ROLE"] ?? "").toUpperCase(); guests.push({ ...p, says: SAYS[(a.about["PARTSTAT"] ?? "").toUpperCase()] ?? "none", ...(kind === "ROOM" || kind === "RESOURCE" ? { room: true } : {}), ...(role === "OPT-PARTICIPANT" ? { may: true } : {}) }); }
    const remind = [...new Set(al.filter((x) => !/^EMAIL$/i.test(x.find((y) => y.name === "ACTION")?.value ?? "")).map((x) => { const t = x.find((y) => y.name === "TRIGGER"); if (!t || /END/i.test(t.about["RELATED"] ?? "")) return null; if (/^DATE-TIME$/i.test(t.about["VALUE"] ?? "")) { const w = at(t); return w ? Math.round((momentOf(s.wall, s.day ? home : s.zone) - momentOf(w.wall, w.zone)) / MINUTE) : null; } const m = minutesOf(t.value); return m === null ? null : -m; }).filter((m): m is number => m !== null && m >= -1440 && m <= 60 * 24 * 60))].slice(0, MOST_REMIND);
    return { uid, of: rid ? same(rid)[0] ?? null : null, seq: Math.max(0, Math.min(1e9, Math.trunc(Number(v("SEQUENCE")) || 0))), title: words(v("SUMMARY"), 500), place, notes, link: httpsIn(v("X-GOOGLE-CONFERENCE")) || httpsIn(v("X-MICROSOFT-SKYPETEAMSMEETINGURL")) || httpsIn(v("CONFERENCE")) || meetingIn([un(v("URL")), place, notes]), day: s.day, start: s.wall, end, zone: s.day ? "" : s.zone, repeat: r ? writeRepeat(r, s.day ? "UTC" : s.zone, s.day) : "", odd: !!rule && !r, but: [...new Set(all("EXDATE").flatMap(same))].slice(0, 2000), also: [...new Set(all("RDATE").flatMap(same))].slice(0, 2000),
      by: org ? person(org) : null, guests, state: /^CANCELLED$/i.test(v("STATUS")) ? "off" : /^TENTATIVE$/i.test(v("STATUS")) ? "maybe" : "fixed", free: /^TRANSPARENT$/i.test(v("TRANSP")), secret: /^(PRIVATE|CONFIDENTIAL)$/i.test(v("CLASS")), remind };
  }
}

const esc = (s: string): string => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r\n?|\n/g, "\\n").replace(/[\x00-\x1f\x7f]/g, " "), quote = (s: string): string => `"${s.replace(/["\x00-\x1f\x7f]/g, "'")}"`;
/** Lines of at most 75 bytes, cut between letters. */
export function foldIcs(l: string): string { let out = "", line = "", n = 0; for (const ch of l) { const b = utf8(ch).length; if (n + b > 74) { out += line + "\r\n "; line = ""; n = 1; } line += ch; n += b; } return out + line + "\r\n"; }
const gap = (ms: number): string => { const m = Math.round(Math.abs(ms) / MINUTE); return `${ms < 0 ? "-" : "+"}${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}`; };
/** What a zone does with its clocks, written out, because some calendars don't know its name. */
function zoneBlock(zone: string, year: number): string[] {
  const out = ["BEGIN:VTIMEZONE", `TZID:${zone}`, `X-LIC-LOCATION:${zone}`], turns = (y: number): { at: number; from: number; to: number }[] => { const l: { at: number; from: number; to: number }[] = []; for (let d = Date.UTC(y, 0, 1); d < Date.UTC(y + 1, 0, 1); d += DAY) { const a = offsetAt(d, zone), b = offsetAt(d + DAY, zone); if (a !== b) { let lo = d, hi = d + DAY; while (hi - lo > MINUTE) { const mid = lo + Math.floor((hi - lo) / MINUTE / 2) * MINUTE; if (offsetAt(mid, zone) === a) lo = mid; else hi = mid; } l.push({ at: hi, from: a, to: b }); } } return l; }, here = turns(year), next = turns(year + 1);
  if (!here.length) { const o = offsetAt(Date.UTC(year, 0, 1), zone); return [...out, "BEGIN:STANDARD", "DTSTART:19700101T000000", `TZOFFSETFROM:${gap(o)}`, `TZOFFSETTO:${gap(o)}`, "END:STANDARD", "END:VTIMEZONE"]; }
  const rule = (t: { at: number; from: number }): string[] => { const d = new Date(t.at + t.from), last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(), n = Math.ceil(d.getUTCDate() / 7), day = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][d.getUTCDay()]!; return [...(d.getUTCDate() + 7 > last ? [`BYMONTH=${d.getUTCMonth() + 1};BYDAY=-1${day}`] : []), `BYMONTH=${d.getUTCMonth() + 1};BYDAY=${n}${day}`]; };
  here.forEach((t, i) => { const kind = t.to > t.from ? "DAYLIGHT" : "STANDARD", same = next[i] && next.length === here.length ? rule(t).find((r) => rule(next[i]!).includes(r)) : undefined; out.push(`BEGIN:${kind}`, `DTSTART:${stamp(t.at + t.from)}`, `TZOFFSETFROM:${gap(t.from)}`, `TZOFFSETTO:${gap(t.to)}`, ...(same ? [`RRULE:FREQ=YEARLY;${same}`] : next[i] ? [`RDATE:${stamp(next[i]!.at + next[i]!.from)}`] : []), `END:${kind}`); });
  // before the first change of this year the clocks stood as the last change of the year before left them
  const o = offsetAt(Date.UTC(year, 0, 1), zone); return [...out.slice(0, 3), `BEGIN:${here[0]!.to > here[0]!.from ? "STANDARD" : "DAYLIGHT"}`, `DTSTART:${year - 1}1231T000000`, `TZOFFSETFROM:${gap(o)}`, `TZOFFSETTO:${gap(o)}`, `END:${here[0]!.to > here[0]!.from ? "STANDARD" : "DAYLIGHT"}`, ...out.slice(3), "END:VTIMEZONE"];
}
export function writeIcs(x: { method?: Method; name?: string; events: Happening[]; now: number }): string {
  const o = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mail//Calendar//EN", "CALSCALE:GREGORIAN", ...(x.method ? [`METHOD:${x.method}`] : []), ...(x.name ? [`X-WR-CALNAME:${esc(x.name)}`] : [])], zones = new Map<string, number>(); for (const e of x.events) if (!e.day && e.zone.includes("/")) zones.set(e.zone, Math.min(zones.get(e.zone) ?? 9999, new Date(e.start).getUTCFullYear())); for (const [z, y] of zones) o.push(...zoneBlock(z, y));
  for (const e of x.events) {
    const when = (n: string, w: number[]): string => e.day ? `${n};VALUE=DATE:${w.map((t) => stamp(t, true)).join(",")}` : e.zone.includes("/") ? `${n};TZID=${e.zone}:${w.map((t) => stamp(t)).join(",")}` : `${n}:${w.map((t) => stamp(momentOf(t, e.zone)) + "Z").join(",")}`, who = (g: Person): string => g.name ? `;CN=${quote(g.name)}` : "";
    o.push("BEGIN:VEVENT", `UID:${esc(e.uid)}`, `DTSTAMP:${stamp(x.now)}Z`, `SEQUENCE:${e.seq}`, when("DTSTART", [e.start]), when("DTEND", [e.end]), ...(e.of !== null ? [when("RECURRENCE-ID", [e.of])] : []), ...(e.repeat ? [`RRULE:${e.repeat}`] : []), ...(e.but.length ? [when("EXDATE", e.but)] : []), ...(e.also.length ? [when("RDATE", e.also)] : []), `SUMMARY:${esc(e.title)}`, ...(e.place || e.rooms?.length ? [`LOCATION:${esc([...(e.rooms ?? []).map((r) => r.name), e.place].filter(Boolean).join(", "))}`] : []), ...(e.notes || e.link && !e.notes.includes(e.link) ? [`DESCRIPTION:${esc([e.notes, e.link && !e.notes.includes(e.link) ? e.link : ""].filter(Boolean).join("\n\n"))}`] : []), ...(e.link ? [`URL:${e.link}`] : []), `STATUS:${e.state === "off" ? "CANCELLED" : e.state === "maybe" ? "TENTATIVE" : "CONFIRMED"}`, `TRANSP:${e.free ? "TRANSPARENT" : "OPAQUE"}`, ...(e.secret ? ["CLASS:PRIVATE"] : []),
      ...(e.by ? [`ORGANIZER${who(e.by)}:mailto:${e.by.address}`] : []), ...e.guests.map((g) => `ATTENDEE;CUTYPE=${g.room ? "ROOM" : "INDIVIDUAL"};ROLE=${g.may ? "OPT-PARTICIPANT" : "REQ-PARTICIPANT"};PARTSTAT=${g.says === "yes" ? "ACCEPTED" : g.says === "no" ? "DECLINED" : g.says === "maybe" ? "TENTATIVE" : "NEEDS-ACTION"}${x.method === "REQUEST" && g.says === "none" ? ";RSVP=TRUE" : ""}${who(g)}:mailto:${g.address}`), ...(x.method === "REPLY" || x.method === "CANCEL" ? [] : e.remind.flatMap((m) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title || "-")}`, `TRIGGER:${m > 0 ? "-" : ""}PT${Math.abs(m)}M`, "END:VALARM"])), "END:VEVENT");
  }
  o.push("END:VCALENDAR"); return o.map(foldIcs).join("");
}
