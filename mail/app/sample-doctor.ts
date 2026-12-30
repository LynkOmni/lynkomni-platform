/** How the emails of the made-up company arrive, judged by the same rules as the real page. */
import { advise, type Health, type Standing } from "../src/doctor.js"; import type { Answer } from "./door.js"; import type { DoctorPage } from "./doctoring.js";
export function sampleDoctor(domain: string, days: number): Answer {
  const DAY = 86_400_000, at = (n: number): number => Math.floor(Date.now() / DAY - n) * DAY, k = days / 30, n = (x: number): number => Math.max(1, Math.round(x * k));
  const services: Health["services"] = [
    { domain: "bigmail.example", there: n(8410), back: n(212), late: 0, causes: [{ cause: "nobody", n: n(151), last: at(1), words: "550 5.1.1 … The email account that you tried to reach does not exist." }, { cause: "spam", n: n(48), last: at(2), words: "550 5.7.1 Our system has detected that this message is likely unsolicited mail." }, { cause: "full", n: n(13), last: at(3), words: "552 5.2.2 … The recipient's inbox is out of storage space." }] },
    { domain: "townhall.example", there: n(6), back: n(19), late: 0, causes: [{ cause: "blocked", n: n(19), last: at(1), words: "554 5.7.1 Service unavailable. Sender not on our list." }] },
    { domain: "boxes.example", there: n(3120), back: n(44), late: 12, causes: [{ cause: "nobody", n: n(44), last: at(1), words: "550 5.1.1 … User unknown." }, { cause: "fast", n: 12, last: 0, words: "421 4.7.28 Our system has detected an unusual rate of mail. Please slow down." }] }];
  const sum = (f: (s: Health["services"][0]) => number): number => services.reduce((t, s) => t + f(s), 0), causes = new Map<string, Health["causes"][0]>(); for (const s of services) for (const c of s.causes) { const x = causes.get(c.cause) ?? { cause: c.cause, n: 0, services: [] }; causes.set(c.cause, x); x.n += c.n; x.services.push(s.domain); }
  const h: Health = { days, there: sum((s) => s.there) + n(5890), back: sum((s) => s.back), late: 12, services, more: 0, causes: [...causes.values()].sort((a, b) => b.n - a.n), complaints: [{ org: "bigmail.example", n: n(9) }], moaned: n(9) }, own: Standing[] = [{ domain, wrong: [], step: "sort" }];
  return { v: { ...h, own, says: advise(h, own) } satisfies DoctorPage };
}
