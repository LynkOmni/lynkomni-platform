/** A booking as a calendar file (section 8; the open iCalendar standard, RFC 5545; core/calendar_file.py is the same for whole days). The file is handed over on the
 *  person's own device and never as an address that somebody else could open. The same booking always has the same id, so a newer file changes the entry. */
export interface CalEntry { ref: string; title: string; from: number; to: number; where: string; note: string }
const calText = (v: string): string => v.replace(/([\\;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n"), calAt = (t: number): string => new Date(t * 1000).toISOString().replace(/[-:]|\.\d{3}/g, "");
/** A line holds at most 75 bytes; the rest goes on in the next one, and no letter is cut in two. */
function calFold(l: string): string { const E = new TextEncoder(), out: string[] = []; let now = "", n = 0; for (const c of l) { const b = E.encode(c).length; if (n + b > (out.length ? 74 : 75)) { out.push(now); now = ""; n = 0; } now += c; n += b; } return [...out, now].join("\r\n "); }
export function calFile(x: CalEntry, made: number): string {
  if (!(x.to > x.from) || !x.title.trim() || !x.ref) throw new RangeError("a calendar entry needs a name, an id and an end after its start");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LynkOmni//LynkBooking//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:${calText(x.ref)}@lynkomni.com`, `DTSTAMP:${calAt(made)}`, `DTSTART:${calAt(x.from)}`, `DTEND:${calAt(x.to)}`, `SUMMARY:${calText(x.title)}`, ...(x.where ? [`LOCATION:${calText(x.where)}`] : []), ...(x.note ? [`DESCRIPTION:${calText(x.note)}`] : []), "END:VEVENT", "END:VCALENDAR"].map(calFold).join("\r\n") + "\r\n";
}
export function calKeep(name: string, text: string): void { const u = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = `${name}.ics`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
