/** Where the person is, for LynkMap (MAP, when location is off; catalog/permissions.v1.json place). It is asked for only by a tap, through
 *  LynkOmni's own card first; the map never waits for it. Every reason it is missing has its own words and its own way out, and a place can
 *  always be chosen by hand. A rough position finds what is near and never guides. The position stays here: nothing is kept or sent. */
import { AccessGate, accessState, pmPlaceSays, watchPlace } from "./permissions.js";
import { PERMISSIONS } from "./permissions.generated.js";
/** The real device's own door. */
export const mwDevice = (root, t) => {
    const gate = new AccessGate({ root, t, device: "own" });
    return { need: () => gate.need("location"), state: () => accessState("location"), watch: watchPlace };
};
export class MapWhere {
    door;
    changed;
    says = "off";
    fix = null;
    stopIt = null;
    turn = 0;
    constructor(door, changed) {
        this.door = door;
        this.changed = changed;
    }
    set(s) { const was = this.says; this.says = s; this.changed(was); }
    get guides() { return PERMISSIONS.place.guides.includes(this.says); }
    get near() { return PERMISSIONS.place.finds_near.includes(this.says); }
    /** Asked for by a tap. The answer comes through changed(). */
    async find() {
        this.stop();
        const n = ++this.turn, d = this.door();
        this.set("finding");
        const got = await d.need();
        if (n !== this.turn)
            return;
        if (got === "manager") {
            this.set("manager");
            return;
        }
        if (got !== "use") {
            const s = await d.state();
            if (n === this.turn)
                this.set(s === "allowed" ? "switched_off" : pmPlaceSays(s, s === "ask" ? 1 : 0));
            return;
        }
        this.stopIt = d.watch((f) => { if (n !== this.turn)
            return; this.fix = f; this.set(pmPlaceSays("allowed", 0, f.acc_m)); }, (e) => { void d.state().then((s) => { if (n !== this.turn)
            return; this.fix = null; this.set(pmPlaceSays(s === "ask" && e !== 1 ? "allowed" : s, e)); }); });
    }
    /** Stops following at once and forgets the last position. */
    stop() { this.turn++; this.stopIt?.(); this.stopIt = null; this.fix = null; this.says = "off"; }
}
