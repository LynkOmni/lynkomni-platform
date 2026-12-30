/** Who sends in the name of the made-up company, judged by the same rules as the real page. */
import { liveOf, nextStep, type NameSender, type ShieldSum } from "../src/shield.js"; import type { Answer } from "./door.js"; import type { ShieldPage } from "./shielding.js";
const DAY = 86_400_000, HOME = "reports@mail.example";
export function sampleShield(): (domain: string, source?: string, says?: NameSender["says"]) => Answer {
  const said = new Map<string, NameSender["says"]>([["offers.letterhouse.example", "stranger"]]);
  return (domain, source, says) => {
    if (source !== undefined) { said.set(source, says ?? ""); return { v: null }; } const now = Date.now(), at = (n: number): number => now - n * DAY, one = (name: string, count: number, refused: number, first: number, last: number): NameSender => ({ source: name, kind: name.includes("/") ? "network" : "service", count, refused, first: at(first), last: at(last), says: said.get(name) ?? "" });
    const sum: ShieldSum = { days: 30, reporters: ["bigmail.example", "boxes.example", "postworld.example"], first: at(41), last: at(1), good: 18_420, bad: 1_263, refused: 97, senders: [one("bills.fastledger.example", 612, 0, 29, 1), one("203.0.113.0/24", 540, 82, 12, 2), one("offers.letterhouse.example", 111, 15, 26, 9)], since: { none: at(41), quarantine: 0, reject: 0 } }, live = liveOf("right", [`v=DMARC1; p=none; rua=mailto:${HOME}`], HOME);
    return { v: { ...sum, on: true, live, next: nextStep(live, sum, HOME, now), name: `_dmarc.${domain}` } satisfies ShieldPage };
  };
}
