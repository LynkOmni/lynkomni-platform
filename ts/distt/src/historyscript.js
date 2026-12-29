/** Runs the shared cases of contract/vectors/history.v1.json on ts/src/history.ts and wayback.ts. For the tests only: no page carries it. */
import { addressProblems, Trail } from "./history.js";
import { trailBackTo } from "./wayback.js";
/** The same path as wayArrive builds on a real page, on the bare trail. */
function arrive(h, behind) {
    const here = h.here.address, up = behind.filter((a) => a !== here);
    for (const a of behind) {
        const names = addressProblems(h.R, a);
        if (names.length)
            return { did: "refused", why: "secret_in_address", names };
    }
    const [first, ...rest] = [...up, here];
    h.clear("next_pin", first);
    for (const a of rest)
        h.move("step", a);
    return { did: "arrived", behind: up };
}
/** Run a scripted case of the shared vectors. */
export function runScript(R, script) {
    const h = new Trail(R, script.start);
    return script.steps.map((s) => {
        let r;
        switch (s.op) {
            case "move":
                r = h.move(s.kind, s.address, s.state, s.flow);
                break;
            case "save":
                r = { did: "saved", kept: h.saveState(s.state) };
                break;
            case "popup":
                r = h.openPopup(s.name);
                break;
            case "back":
                r = h.back(s.screen ?? null, s.dirty ?? false, s.confirmed ?? false);
                break;
            case "forward":
                r = h.forward();
                break;
            case "complete":
                r = h.complete(s.flow, s.address);
                break;
            case "arrive":
                r = arrive(h, s.behind);
                break;
            case "clear":
                r = h.clear(s.reason, s.landing);
                break;
            default: throw new Error(s.op);
        }
        return { result: r, ...h.snapshot(), can_back: h.canBack(), can_forward: h.canForward(), back_to: trailBackTo(h) };
    });
}
