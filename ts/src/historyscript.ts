/** Runs the shared cases of contract/vectors/history.v1.json on ts/src/history.ts and wayback.ts. For the tests only: no page carries it. */
import { addressProblems, Trail, type HistoryRules, type Result, type Start, type ViewState } from "./history.js";
import { trailBackTo } from "./wayback.js";

/** The same path as wayArrive builds on a real page, on the bare trail. */
function arrive(h: Trail, behind: readonly string[]): Result {
  const here = h.here.address, up = behind.filter((a) => a !== here);
  for (const a of behind) { const names = addressProblems(h.R, a); if (names.length) return { did: "refused", why: "secret_in_address", names }; }
  const [first, ...rest] = [...up, here]; h.clear("next_pin", first!); for (const a of rest) h.move("step", a);
  return { did: "arrived", behind: up };
}
export interface Step { op: string; [k: string]: unknown }
/** Run a scripted case of the shared vectors. */
export function runScript(R: HistoryRules, script: { start: Start; steps: Step[] }) {
  const h = new Trail(R, script.start);
  return script.steps.map((s) => {
    let r: Result;
    switch (s.op) {
      case "move": r = h.move(s.kind as string, s.address as string, s.state as ViewState | undefined, s.flow as string | undefined); break;
      case "save": r = { did: "saved", kept: h.saveState(s.state as ViewState) }; break;
      case "popup": r = h.openPopup(s.name as string); break;
      case "back": r = h.back((s.screen as string) ?? null, (s.dirty as boolean) ?? false, (s.confirmed as boolean) ?? false); break;
      case "forward": r = h.forward(); break;
      case "complete": r = h.complete(s.flow as string, s.address as string); break;
      case "arrive": r = arrive(h, s.behind as string[]); break;
      case "clear": r = h.clear(s.reason as string, s.landing as string); break;
      default: throw new Error(s.op);
    }
    return { result: r, ...h.snapshot(), can_back: h.canBack(), can_forward: h.canForward(), back_to: trailBackTo(h) };
  });
}

