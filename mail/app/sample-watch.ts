/** The hours, the people on duty and who waits in the made-up shared mailbox, counted by the same rules as in the engine. */
import type { Answer } from "./door.js"; import type { SampleDoor } from "./sample.js"; import { dueAfter, NO_CLOCK, nextDuty, onDuty, openBetween, type Clock, type Waiter } from "../src/rota.js"; import { dayOf, DAY, myZone } from "./dates.js";
type Say = (name: string, a: Record<string, unknown>) => Answer | null;
export function sampleWatch(door: SampleDoor | undefined, desk: Say): Say {
  const every = [0, 1, 2, 3, 4, 5, 6], clocks = new Map<string, Clock>(), clock = (box: string): Clock => clocks.get(box) ?? (box === "me" ? NO_CLOCK : { on: true, within: 240, week: Array.from({ length: 7 }, () => ({ from: 360, to: 1320 })), shut: [dayOf(Date.now()) + 5 * DAY], turns: true, shifts: [{ person: "ama", days: [1, 2, 3, 4, 5], from: 360, to: 840 }, { person: "kofi", days: every, from: 0, to: 1440 }, { person: "lena", days: [5, 6], from: 1200, to: 360 }] });
  return (name, a) => {
    const box = String(a["box"] ?? "me"), c = clock(box), now = Date.now(), zone = myZone(), v = (x: unknown = null): Answer => ({ v: JSON.parse(JSON.stringify(x)) as unknown }); switch (name) {
      case "clock": return v({ clock: c, duty: onDuty(c, now, zone), next: nextDuty(c, now, zone), zone, now, may: true, people: desk("people.here", { box })?.v });
      case "clock.save": clocks.set(box, a["clock"] as Clock); return v();
      case "clock.waiting": {
        const me = door?.me.email, rows = !c.on || !door ? [] : door.all.filter((x) => x.box === box && x.place === "inbox" && !x.answered && x.msgs.at(-1)!.from.email !== me && !x.msgs.at(-1)!.auto).map((x) => { const m = x.msgs.at(-1)!, thread = door.thread(x.id), waited = openBetween(c, m.at, now, zone); return { thread, family: m.id, since: m.at, due: dueAfter(c, m.at, c.within, zone), waited, left: c.within - waited, subject: x.subject, from: { name: m.from.name, address: m.from.email }, given: (desk("beside", { box, thread })?.v as { given: { person: string } | null } | undefined)?.given ?? null } satisfies Waiter & Record<string, unknown>; }).sort((x, y) => x.left - y.left);
        return a["thread"] !== undefined ? v({ on: c.on, one: rows.find((r) => r.thread === a["thread"]) ?? null }) : v({ count: rows.length, late: rows.filter((r) => r.left <= 0).length, rows, kept: { answered: 42, late: 3, usual: 80 } });
      }
      default: return null;
    }
  };
}
