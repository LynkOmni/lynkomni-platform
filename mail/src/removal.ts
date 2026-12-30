/** The whole system moves to other servers while mail keeps coming. Two houses stand side by side and speak over one sealed line. Whoever is asked for something that lies in the other house asks there, so it doesn't matter to which of them an email or a person comes.
 * One company after another goes over with everything it has, compared row by row; last of all the sign-ins and the register of names. It can be turned back at any moment: whoever is over there comes back the same way, with all that came in meanwhile. No customer changes anything. */
import { one, shape, type Sql } from "./store.js"; import { carryOver, houseOf, regionIn, type Stage } from "./region.js"; import { mustBe as need } from "./deeds.js";

/** Machines that belong to no company. The register comes last. */ export type Centre = "SIGNIN" | "REGISTRY";
export interface HouseYard {
  now(): number; /** After this time every program has heard of a change in the register. */ told: number; /** This house, and the other one. */ here: string; there: string; /** Whether this is the house that everybody asks first about what belongs to no company. */ older: boolean; /** How many companies are on their way at once. */ many: number; signins: string[];
  registry: { regionHome(to: string, now: number): Promise<void>; regionsOutside(house: string, n: number): Promise<{ company: string; at: string; phase: string }[]>; regionsInside(house: string): Promise<{ in: number; all: number }>; byesAll(): Promise<{ company: string; at: number }[]> };
  ground(place: string, kind: Centre, name: string, what: string, ...a: unknown[]): Promise<unknown>;
  /** Sends one company on its way. */ go(company: string, to: string): Promise<void>; /** Whoever carries it hears of it once more. */ again(company: string): Promise<void>;
  /** The two houses must run the same program with the same keys: null if they do, or what differs. */ same(): Promise<string | null>;
  /** The other house stops its own work on a move. */ stop(): Promise<void>;
  /** An account that closes for good is closed from here now, and from there no more. */ bye(company: string, at: number): Promise<void>;
}
export interface HouseState { step: "" | "stop" | "home" | "companies" | "centre" | "rest" | "done"; since: number; ended: number; in: number; all: number; wrong: string }
interface Job extends HouseState { todo: [Centre, string][]; now: Record<string, Stage>; tries: number; wait: number; /** When the slow ones were last asked after. */ asked?: number }
const AT_ONCE = 8, /** At the very end the old one stays closed until it is taken down: never may two of them answer. */ NEVER = 9e15;
export class HouseMove {
  constructor(private s: Sql, private y: HouseYard) { shape(s, "housemove", [["CREATE TABLE housemove (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)"]]); }
  private get(): Job | null { const r = one<{ data: string }>(this.s, "SELECT data FROM housemove"); return r ? JSON.parse(r.data) as Job : null; }
  private set(j: Job): void { this.s.run("INSERT INTO housemove (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify(j)); }
  state(): HouseState { const j = this.get(); return j ? { step: j.step, since: j.since, ended: j.ended, in: j.in, all: j.all, wrong: j.wrong } : { step: "", since: 0, ended: 0, in: 0, all: 0, wrong: "" }; }
  /** Everything comes to this house. */
  async start(): Promise<HouseState> { const had = this.get(); if (had && had.step !== "done") return this.state(); const bad = await this.y.same(); need(!bad, "house_differs", bad ?? ""); this.set({ step: "stop", since: this.y.now(), ended: 0, in: 0, all: 0, wrong: "", todo: [], now: {}, tries: 0, wait: 0 }); return this.state(); }
  /** The other house takes over from here. */ stop(): void { this.s.run("DELETE FROM housemove"); }
  nextWake(): number | null { const j = this.get(); return j && j.step !== "done" ? Math.max(j.wait, this.y.now()) : null; }
  async work(until: number): Promise<void> {
    let first = true; for (let j = this.get(); j && j.step !== "done" && (first || this.y.now() < until) && j.wait <= this.y.now(); j = this.get()) {
      first = false; try { await this.next(j); j.tries = 0; j.wrong = ""; } catch (e) { j.tries++; j.wrong = e instanceof Error ? e.message.slice(0, 200) : String(e); j.wait = this.y.now() + Math.min(5 * 60_000, 1000 * 2 ** Math.min(j.tries, 9)); }
      if (this.get()) this.set(j);
    }
  }
  private async next(j: Job): Promise<void> {
    const y = this.y; switch (j.step) {
      case "stop": await y.stop(); j.step = "home"; return;
      case "home": await y.registry.regionHome(y.here, y.now()); j.step = "companies"; j.wait = y.now() + y.told; return;
      case "companies": case "rest": {
        const l = await y.registry.regionsOutside(y.here, y.many), n = await y.registry.regionsInside(y.here); j.in = n.in; j.all = n.all;
        if (l.length) { const out = l.filter((c) => !c.phase); await Promise.all(out.map((c) => y.go(c.company, y.here + regionIn(c.at)).catch((e: unknown) => { if (!/region_moving|region_same/.test(String(e))) throw e; }))); if (y.now() - (j.asked ?? 0) > 60_000) { j.asked = y.now(); await Promise.all(l.filter((c) => c.phase === "going").map((c) => y.again(c.company))); } j.wait = y.now() + 2000; return; }
        if (j.step === "companies") { j.step = "centre"; j.todo = [...y.signins.map((n2): [Centre, string] => ["SIGNIN", n2]), ["REGISTRY", "all"]]; return; }
        for (const b of await y.registry.byesAll()) await y.bye(b.company, b.at); j.step = "done"; j.ended = y.now(); return;
      }
      case "centre": {
        const some = j.todo.filter(([k]) => k === "SIGNIN").slice(0, AT_ONCE), l = some.length ? some : j.todo.slice(0, 1); if (!l.length) { j.step = "rest"; return; }
        const bad: unknown[] = []; await Promise.all(l.map(async ([k, n]) => {
          const id = `${k} ${n}`, at = async (place: string, what: string, ...a: unknown[]): Promise<unknown> => y.ground(place, k, n, what, ...a);
          try {
            let m: Stage | null = j.now[id] ?? null; if (!m) {                    // only one of the two ever counts: the older house's, until it says that it has moved
              const is = await at(y.older ? y.here : y.there, "found"); if (y.older ? is !== "moved" && is !== "half" : is === "moved") { await at(y.here, "reopen"); if (y.older) await at(y.there, "forget"); else await at(y.here, "wake"); j.todo = j.todo.filter(([a, b]) => a !== k || b !== n); return; } await at(y.there, "make");
            }
            m = await carryOver(at, y.there, y.here, n, m, NEVER); if (m) j.now[id] = m; else { delete j.now[id]; j.todo = j.todo.filter(([a, b]) => a !== k || b !== n); }
          } catch (e) { delete j.now[id]; bad.push(e); }
        })); if (bad.length) throw bad[0]; return;
      }
    }
  }
}
/** Whether two places lie in the same house. */ export const together = (a: string, b: string): boolean => houseOf(a) === houseOf(b);
