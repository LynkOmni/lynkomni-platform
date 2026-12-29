/** A joystick on the desk (catalog/cctv.v1.json "joystick"; LynkDriver kind joystick, the open USB HID way every browser reads): pushing it
 *  moves the open camera one step again and again while it is held, twisting it goes nearer or further, and its numbered buttons open the
 *  cameras. It only presses the same buttons as the screen, so every rule about who may move a camera stays where it is. */
import { CCTV_RULES } from "./cctv.generated.js";

export type StickWay = "left" | "right" | "up" | "down" | "near" | "far";
export class CamStick {
  private held = new Set<number>(); private last = 0;
  /** What the person does with it now: a way to move, or the number of a camera, counted from one. */
  read(x: { axes: readonly number[]; buttons: readonly boolean[] }, ms: number): { move: StickWay | ""; camera: number } {
    const dead = CCTV_RULES.joystick.dead_bp / 10_000, [a = 0, b = 0, c = 0] = x.axes, ways: [number, StickWay][] = [[-a, "left"], [a, "right"], [-b, "up"], [b, "down"], [c, "near"], [-c, "far"]], best = ways.reduce((p, q) => (q[0] > p[0] ? q : p));
    let camera = 0; x.buttons.forEach((on, i) => { if (on && !this.held.has(i) && !camera) camera = i + 1; if (on) this.held.add(i); else this.held.delete(i); });
    if (best[0] <= dead) { this.last = 0; return { move: "", camera }; } if (this.last && ms - this.last < CCTV_RULES.joystick.again_ms) return { move: "", camera }; this.last = ms; return { move: best[1], camera };
  }
}
/** The first joystick this device has now, or null. */
export function stickNow(): { axes: readonly number[]; buttons: readonly boolean[] } | null { const g = (navigator.getGamepads?.() ?? []).find((x) => x?.connected); return g ? { axes: g.axes, buttons: g.buttons.map((b) => b.pressed) } : null; }
