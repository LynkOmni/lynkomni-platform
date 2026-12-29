/** An old phone or tablet as a camera (CCTV UPDATE, master blueprint section 89; rules in catalog/cctv.v1.json old_phone). It films only
 *  after its owner said yes to its camera, says on its own screen that it films, sends only still pictures on slow internet while the full
 *  video waits on it, and rests when it is too hot. It holds no picture itself: it says what the phone does now. */
import { CCTV_RULES } from "./cctv.generated.js";
import { cmNo, cmOk } from "./camlive.js";
export class LivePhoneCamera {
    c;
    camera;
    now;
    /** When it began to film, or null. */
    since = null;
    night = false;
    tell = true;
    hot = false;
    kbps = 2000;
    constructor(c, camera, now) {
        this.c = c;
        this.camera = camera;
        this.now = now;
    }
    start(by, allowed) { if (!allowed)
        return cmNo("no_camera_yes"); if (!this.c.may(by, "set_up"))
        return cmNo("not_allowed"); if (this.hot)
        return cmNo("hot"); if (this.since === null) {
        this.since = this.now();
        this.c.health(this.camera, "ok");
    } return { ok: true }; }
    stop(by) { if (!this.c.may(by, "set_up"))
        return cmNo("not_allowed"); this.since = null; this.c.health(this.camera, "offline"); return { ok: true }; }
    /** The phone's own thermometer, in tenths of a degree. It stops at the hot mark and starts again only below the cool one. */
    heat(tenths) { const R = CCTV_RULES.old_phone; if (!cmOk(tenths))
        return; if (tenths >= R.hot_tenths_c)
        this.hot = true;
    else if (tenths < R.cool_tenths_c)
        this.hot = false; }
    films() { return this.since !== null && !this.hot; }
    /** What leaves the phone now. */
    sends(online) { return !this.films() || !online ? "nothing" : this.kbps < CCTV_RULES.old_phone.weak_kbps ? "stills" : "video"; }
}
