/** The page for today and the promises in the made-up emails, found by the same rules as in the engine. */
import type { Answer } from "./door.js"; import type { SampleDoor } from "./sample.js"; import type { Today } from "../src/mailbox.js"; import { freshWords, vowsIn, type Promised } from "../src/promise.js"; import { DAY } from "../src/when.js"; import { dawn, dayOf } from "./dates.js";
type Say = (name: string, a: Record<string, unknown>) => Answer | null;
export function sampleDay(door: SampleDoor | undefined, dates: Say): Say {
  const said = new Map<string, Promised["state"]>(), moved = new Map<string, number>(); let at: number | null = null, vows = true;
  const plain = (html: string): string => html.replace(/<\/p>|<br>/g, "\n").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&");
  const all = (box: string, now: number): (Promised & { subject: string })[] => !vows || !door ? [] : door.all.filter((c) => c.box === box && !["spam", "held", "trash", "door"].includes(c.place)).flatMap((c) => c.msgs.flatMap((m) => m.auto ? [] : vowsIn(freshWords(plain(m.html)), dayOf(m.at)).map((v, i) => { const id = `${m.id}:${i}`, mine = m.from.email === door.me.email, w = mine ? m.to[0]! : m.from, due = moved.get(id) ?? (v.day === null ? null : dawn(v.day) + 18 * 3_600_000); return { id, thread: door.thread(c.id), family: m.id, mine, name: w.name, address: w.email, words: v.words, due, made: m.at, state: said.get(id) ?? "open" as const, late: due !== null && due < now, subject: c.subject }; }))).filter((p) => p.state === "open");
  return (name, a) => {
    const box = String(a["box"] ?? "me"), id = String(a["id"] ?? ""), now = Date.now(), v = (x: unknown = null): Answer => ({ v: JSON.parse(JSON.stringify(x)) as unknown }); switch (name) {
      case "promises": return v({ on: vows, now, rows: all(box, now).filter((p) => a["thread"] === undefined || p.thread === a["thread"]) }); case "promises.say": said.set(id, a["state"] as "kept"); return v(); case "promises.move": moved.set(id, dawn(Number(a["day"])) + 18 * 3_600_000); return v(); case "promises.look": vows = Boolean(a["on"]); return v(); case "today.at": at = typeof a["at"] === "number" ? a["at"] : null; return v();
      case "today": {
        const day = dayOf(now), end = dawn(day + DAY), mine = door?.all.filter((c) => c.box === box) ?? [], me = door?.me.email, row = (c: (typeof mine)[number]): Today["quiet"][number] => { const m = c.msgs.at(-1)!; return { id: m.id, from: { name: m.from.name, address: m.from.email }, subject: c.subject, at: m.at, thread: door!.thread(c.id) }; };
        const wait = mine.filter((c) => c.place === "inbox" && !c.answered && c.msgs.at(-1)!.from.email !== me && !c.msgs.at(-1)!.auto && !c.msgs.at(-1)!.code && c.msgs.at(-1)!.proven !== "no" && door!.tabOf(c) === "main").map(row), tasks = (dates("todo", { box, from: 0, to: day + DAY })?.v as { open: { id: string; title: string; due: number; zone: string }[] } | undefined)?.open ?? [];
        const events = (dates("cal.range", { box, from: dawn(day), to: end })?.v as Today["events"] | undefined ?? []).filter((e) => e.id);
        return v({ day, waiting: { count: wait.length, rows: wait.slice(0, 5) }, quiet: mine.filter((c) => c.waits?.late).map(row), promises: all(box, now).filter((p) => p.due !== null && p.due < end), tasks: box === "me" ? tasks.map((t) => ({ id: t.id, title: t.title, due: t.due, zone: t.zone, late: t.zone ? t.due < now : t.due < day })) : [], events: events.sort((x, y) => x.start - y.start), later: [], calm: mine.filter((c) => c.place === "inbox" && c.unread && door!.tabOf(c) !== "main").length, at, vows } satisfies Today);
      }
      default: return null;
    }
  };
}
