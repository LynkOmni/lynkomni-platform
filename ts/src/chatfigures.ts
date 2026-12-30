/** LynkChat's figures (rules in catalog/chat-world.v1.json team.figures): the port of core/chat_figures.py. A row is one chat or call; nobody
 *  of the team is in it, so these figures can never rank them. A group of fewer than five customers is hidden, and when hiding one group would
 *  give it away, the next smallest is hidden too. Times are whole minutes, at is on the business's own clock. */
import { CHAT_WORLD } from "./chatworld.generated.js";

const FI = CHAT_WORLD.team.figures, FI_DAY = 1440;
export interface FigRow { person: string; at: number; channel: string; lang: string; waited: number; promised: number; answered: boolean }
export interface FigGroup { chats: number; people: number; answered: number; late: number; half: number; most: number }
export interface FigKeyed<K> extends FigGroup { key: K }
export interface ChatFigures { all: FigGroup | null; before: FigGroup | null; hidden: Record<string, number>; slots: { weekday: number; hour: number; late: number; chats: number }[]; day?: FigKeyed<number>[]; hour?: FigKeyed<number>[]; channel?: FigKeyed<string>[]; lang?: FigKeyed<string>[] }

const figPeople = (rows: readonly FigRow[]): number => new Set(rows.map((r) => r.person)).size;
/** The wait that n of 100 customers did not go over: always a wait that really happened. */
const figPart = (rows: readonly FigRow[], n: number): number => rows.map((r) => r.waited).sort((a, b) => a - b)[Math.ceil((rows.length * n) / 100) - 1]!;
const figGroup = (rows: readonly FigRow[]): FigGroup => ({ chats: rows.length, people: figPeople(rows), answered: rows.filter((r) => r.answered).length, late: rows.filter((r) => r.waited > r.promised).length, half: figPart(rows, 50), most: figPart(rows, FI.most_of_100) });
const figOrder = <K extends string | number>(a: K, b: K): number => (a < b ? -1 : a > b ? 1 : 0);
function figBy<K extends string | number>(rows: readonly FigRow[], f: (r: FigRow) => K): [FigKeyed<K>[], number] {
  const got = new Map<K, FigRow[]>(); for (const r of rows) { const k = f(r); (got.get(k) ?? got.set(k, []).get(k)!).push(r); }
  const size = new Map([...got].map(([k, v]) => [k, figPeople(v)] as [K, number])), hidden = new Set([...size].filter(([, n]) => n < FI.smallest).map(([k]) => k));
  if (hidden.size === 1 && got.size > 1) hidden.add([...size].filter(([k]) => !hidden.has(k)).sort((a, b) => a[1] - b[1] || figOrder(a[0], b[0]))[0]![0]);
  return [[...got].filter(([k]) => !hidden.has(k)).sort((a, b) => figOrder(a[0], b[0])).map(([key, v]) => ({ key, ...figGroup(v) })), hidden.size];
}
/** 1 Monday to 7 Sunday. */
export const figWeekday = (at: number): number => ((Math.floor(at / FI_DAY) + 3) % 7) + 1;
/** All figures of the time from since to before to, beside the same length of time just before it. */
export function chatFigures(rows: readonly FigRow[], since: number, to: number): ChatFigures {
  const now = rows.filter((r) => r.at >= since && r.at < to), old = rows.filter((r) => r.at >= 2 * since - to && r.at < since), out: ChatFigures = { all: figPeople(now) >= FI.smallest ? figGroup(now) : null, before: figPeople(old) >= FI.smallest ? figGroup(old) : null, hidden: {}, slots: [] };
  if (!out.all) return out; const hour = (r: FigRow): number => Math.floor((r.at % FI_DAY) / 60);
  [out.day, out.hidden["day"]] = figBy(now, (r) => Math.floor(r.at / FI_DAY)); [out.hour, out.hidden["hour"]] = figBy(now, hour); [out.channel, out.hidden["channel"]] = figBy(now, (r) => r.channel); [out.lang, out.hidden["lang"]] = figBy(now, (r) => r.lang);
  const rate = (s: FigGroup): number => Math.floor((s.late * 1_000_000) / s.chats);
  out.slots = figBy(now, (r) => figWeekday(r.at) * 100 + hour(r))[0].filter((s) => s.late).sort((a, b) => rate(b) - rate(a) || b.late - a.late || a.key - b.key).slice(0, FI.slots_shown).map((s) => ({ weekday: Math.floor(s.key / 100), hour: s.key % 100, late: s.late, chats: s.chats }));
  return out;
}
export interface FigStaff { weekday: number; since: number; to: number; people: number; least: number; most: number }
/** People needed through a week, hours that need the same number together; null while one of the last weeks has no chat or call. today is a
 *  whole day since 1970. An estimate, never who should work. */
export function chatStaff(rows: readonly FigRow[], today: number, anHour: number): FigStaff[] | null {
  const weeks = FI.staff_weeks, got = new Map<number, number[]>(), week = new Array<number>(weeks).fill(0), out: FigStaff[] = [];
  for (const r of rows) { const back = today - 1 - Math.floor(r.at / FI_DAY); if (back < 0 || back >= weeks * 7) continue; const k = figWeekday(r.at) * 100 + Math.floor((r.at % FI_DAY) / 60), w = Math.floor(back / 7); (got.get(k) ?? got.set(k, new Array<number>(weeks).fill(0)).get(k)!)[w]! += 1; week[w]! += 1; }
  if (week.includes(0)) return null;
  for (const [k, n] of [...got].sort((a, b) => a[0] - b[0])) {
    const weekday = Math.floor(k / 100), since = k % 100, up = (a: number, b = 1): number => Math.ceil(a / (b * anHour)), people = up(n.reduce((a, b) => a + b, 0), weeks), least = up(Math.min(...n)), most = up(Math.max(...n)), last = out.at(-1);
    if (last && last.weekday === weekday && last.to === since && last.people === people) Object.assign(last, { to: since + 1, least: Math.min(last.least, least), most: Math.max(last.most, most) }); else out.push({ weekday, since, to: since + 1, people, least, most });
  }
  return out;
}
/** The customers' own answers to "How good was the help?" (services/chat_automations.py ratings): one entry for each time it was asked, null while
 *  not answered. How many gave each score only from five answers up, never who. */
export function chatRatings(asked: readonly (number | null)[]): { asked: number; answered: number; scores: number[] | null } {
  const R = CHAT_WORLD.team.rating, got = asked.filter((x): x is number => x !== null);
  return { asked: asked.length, answered: got.length, scores: got.length >= R.min_answers ? Array.from({ length: R.scale }, (_, i) => got.filter((x) => x === i + 1).length) : null };
}
