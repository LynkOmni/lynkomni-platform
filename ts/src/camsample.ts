/** The sample shop and warehouse every LynkCCTV screen shows until real cameras are joined (build section 9): two sites, seven cameras, a
 *  person in the yard now, a camera that lost its line, and what was seen earlier. Names and places are samples; nothing here is real. */
import { LivePower } from "./power.js";
import type { LocPlace } from "./location.js";
import { CameraDoor } from "./camdoor.js";
import { LiveCameras } from "./camlive.js";
import { LiveCameraAlarms, type CaSeen } from "./camalarmlive.js";
import { LiveCameraWatch } from "./camwatchlive.js";
import { LiveCameraAnswers } from "./camanswer.js";
import type { CvScene } from "./camview.js";
import { LiveCameraCases } from "./camcaselive.js";
import { LiveOwnAlerts } from "./camownlive.js";
import { LiveVisitor } from "./camvisitor.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export interface CamSample { cams: LiveCameras; alarms: LiveCameraAlarms; watch: LiveCameraWatch; answers: LiveCameraAnswers; scene: Record<string, CvScene>; cam: Record<string, string>; site: string; cases: LiveCameraCases; own: LiveOwnAlerts; visit: LiveVisitor; door: CameraDoor; power: LivePower }
/** g1 is a guard, m1 a manager, o1 the owner and c1 a cashier who only appears in alarms. */
export const CAM_PEOPLE = [{ id: "g1", role: "guard" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }, { id: "c1", role: "cashier" }] as const;
/** The colours of a sample sighting in thirds, as core/looks.py writes them: black, white, grey, red, orange, yellow, green, blue, purple. */
const sampleLook = (kind: CaSeen, colour: string | null): number[] => { const n = ["black", "white", "grey", "red", "orange", "yellow", "green", "blue", "purple"], i = Math.max(0, n.indexOf(colour ?? "blue")), part = (a: number): number[] => n.map((_, k) => (k === i ? a : 0) + (k === 0 ? 1000 - a : 0)); return kind === "person" ? [...part(1000), ...part(500), ...part(0)] : [...part(700), ...part(900), ...part(400)]; };
export function camSample(plateNote: string, wore = "", sign: { why: string; contact: string } = { why: "-", contact: "-" }): CamSample {
  const H = 3600; let SHIFT = 0;                                   // the sample's day began earlier
  const now = (): number => Math.floor(Date.now() / 1000) + SHIFT, SCENE: Record<string, CvScene> = {}, CAM: Record<string, string> = {};
  const CAMS = new LiveCameras(CAM_PEOPLE, "sample", now, "Max", -new Date().getTimezoneOffset() * 60), A = new LiveCameraAlarms(CAMS), Q = new LiveCameraWatch(A, "sample"), N = new LiveCameraAnswers(A), CASES = new LiveCameraCases(Q), OWN = new LiveOwnAlerts(Q), VISIT = new LiveVisitor(CAMS, now, () => "SAMP-LE00-CODE-1001"); let first = "";
  const base = now(); SHIFT = -20 * H;
  for (const [i, name] of ["Corner Shop", "Warehouse"].entries()) {
    const s = CAMS.addSite({ name, keep_days: 30 }, "o1").id!; if (!i) first = s; A.answers[s] = ["g1", "m1", "o1"]; const r = CAMS.addRecorder({ site: s, disk: 4_000_000_000_000, room: 16 }, "o1").id!; CAMS.recorders.at(-1)!.used = i ? 1_100_000_000_000 : 3_000_000_000_000;
    for (const [key, word, scene, ptz] of (i ? [["dock", "cv_s_gate", "gate", false], ["hall2", "cv_s_hall", "hall", false]] : [["door", "cv_s_door", "hall", false], ["floor", "cv_s_floor", "shop", false], ["till", "cv_s_till", "till", false], ["yard", "cv_s_yard", "yard", true], ["cars", "cv_s_parking", "parking", false]]) as [string, string, CvScene, boolean][]) { const c = CAMS.addCamera({ site: s, name: word, place: "public", kbps: 2000, share_bp: 4000, ptz, recorder: r, tools: key === "yard" ? ["talk", "siren", "light"] : key === "door" ? ["talk"] : [] }, "o1").id!; CAM[key] = c; SCENE[c] = scene; }
    const spot: LocPlace = i ? [-1_303_900, 36_851_600] : [-1_283_300, 36_823_500]; CAMS.placeSite(s, spot, "o1");
    CAMS.cameras.filter((c) => c.site === s).forEach((c, k) => { CAMS.placeCamera(c.id, { at: [spot[0] + [90, -60, -110, 200, 130][k]!, spot[1] + [-120, 60, -90, 150, -220][k]!], dir: [225, 45, 180, 45, 315][k]!, reach_m: [20, 20, 10, 50, 50][k]! }, "o1"); });
    CAMS.setMode(s, i ? "away" : "closed", "o1");
  }
  for (const who of ["g1", "m1"]) CAMS.give({ who, live: true, recorded: true, export: who === "m1" }, "o1");
  CAMS.credentials = true; CAMS.tells = (id, what) => { if (what === "restart") setTimeout(() => CAMS.arrived(id, "o1"), 12_000); };   // the sample camera needs twelve seconds to start again
  CAMS.mask(CAM["yard"]!, [[7800, 1200], [9900, 1200], [9900, 5200], [7800, 5200]], "o1");
  A.addZone({ camera: CAM["yard"]!, kind: "intrusion", points: [[500, 4000], [9500, 4000], [9500, 9900], [500, 9900]] }, "o1");
  SHIFT = 0; for (const r of CAMS.recorders) CAMS.beat(r.id); for (const c of CAMS.cameras) for (let h = 12; h > 0; h--) if (!(c.id === CAM["yard"] && h === 5)) CAMS.piece({ camera: c.id, start: base - h * H, end: base - (h - 1) * H, bytes: 360_000_000, digest: shaHex(sha256(shaUtf8(`${c.id}:${h}`))), ...([CAM["yard"], CAM["till"]].includes(c.id) ? { signed: "right" as const, signer: { maker: "Sample", serial: c.id, certificate: shaHex(sha256(shaUtf8(`certificate:${c.id}`))), known: c.id === CAM["till"] } } : {}) });
  Q.near = [{ a: CAM["cars"]!, b: CAM["yard"]!, least_s: 10, most_s: 600 }, { a: CAM["door"]!, b: CAM["floor"]!, least_s: 1, most_s: 120 }, { a: CAM["floor"]!, b: CAM["till"]!, least_s: 5, most_s: 300 }];
  const seen = (cam: string, back: number, kind: CaSeen, colour: string | null, at: [number, number], plate?: string, sub?: string): void => { Q.add({ id: `s${Q.seen.length + 1}`, camera: CAM[cam]!, from: base - back, to: base - back + 25, kind, colour, at, ...(kind === "animal" ? {} : { look: sampleLook(kind, colour) }), ...(plate ? { plate } : {}), ...(sub ? { sub } : {}) }); };
  Q.lookOut({ plate: "LK 317 B", note: plateNote, until: base + 30 * 24 * H }, "o1"); if (Q.plates[0]) Q.plates[0].from = base - 20 * H;
  seen("cars", 7 * H, "vehicle", "red", [4200, 8200], "LK 204 A", "car"); seen("yard", 7 * H - 180, "vehicle", "red", [3000, 8600], undefined, "car"); seen("cars", 3 * H, "vehicle", "white", [6800, 8000], "LK 317 B", "van"); seen("door", 4 * H, "person", null, [5200, 8800]); seen("floor", 4 * H - 40, "person", null, [4800, 8900]); seen("till", 4 * H - 150, "person", null, [5000, 8800]); CASES.others = [{ kind: "sale", t: base - 4 * H + 160, camera: CAM["till"]!, ref: "SALE-1042" }]; seen("yard", 2 * H, "animal", null, [6100, 9000]); seen("door", 4 * H - 900, "person", "yellow", [4700, 8800]);
  SHIFT = -26 * H; VISIT.setSign(first, { who: "Corner Shop", ...sign, places: [{ id: "door", name: "cv_s_door", cameras: [CAM["door"]!] }] }, "o1"); SHIFT = -2 * H; VISIT.ask(first, { kind: "see", places: ["door"], start: base - 4 * H, end: base - 3 * H, wear: wore || "Yellow raincoat" }); SHIFT = -150; A.sight({ id: "v1", camera: CAM["yard"]!, t: now(), track: "a", kind: "person", at: [5200, 8900], sure: 90, by: "Sample 1.0" }); A.sight({ id: "v0", camera: CAM["yard"]!, t: now(), track: "b", kind: "animal", at: [2000, 8000], sure: 62, by: "Sample 1.0", trial: true }); SHIFT = -40 * 60; A.camera(CAM["cars"]!, "offline"); SHIFT = 0;
  const POWER = new LivePower(CAMS.now); for (const x of CAMS.sites) POWER.says(x.id, { t: CAMS.now(), source: "mains", percent: 100, minutes: 90, low: false, worn: false });
  return { power: POWER, cams: CAMS, alarms: A, watch: Q, answers: N, scene: SCENE, cam: CAM, site: first, cases: CASES, own: OWN, visit: VISIT, door: new CameraDoor([{ id: "app1", name: "Sample Desk AI", ai: true, cameras: [CAM["door"]!], last: base - 40 * 60 }, { id: "app2", name: "Sample Reports", ai: false, cameras: [], last: null }], () => CAMS.cameras.map((c) => c.id)) };
}
/** A sample shop's day for the counts: a line at the door, people coming in and out, the till's sales, and where people stood. Made up. */
export function camFiguresSample(w: CamSample): void {
  const C = w.cams, now = C.now(), H = 3600, door = w.cam["door"]!, till = w.cam["till"]!, floor = w.cam["floor"]!, zone = w.alarms.addZone({ camera: door, kind: "line", points: [[1500, 6800], [8500, 6800]] }, "o1").id!;
  const cross = (t: number, way: "in" | "out"): void => { if (t <= now) w.alarms.counted.push({ camera: door, zone, t, way, kind: "person" }); }; for (let d = 0; d < 7; d++) for (let i = 0; i < 40 + ((d * 7) % 23); i++) { const t = now - d * 24 * H - Math.floor((i * 9 * H) / 40) - 60; cross(t, "in"); if (i > 5) cross(t + 35 * 60, "out"); }
  w.watch.tills[till] = [[2000, 1000], [9000, 1000], [9000, 9500], [2000, 9500]]; ([["sale", 1, "SALE-1051"], ["refund", 2, "BACK-0017"], ["sale", 3, "SALE-1049"], ["drawer", 5, "DRAWER"]] as const).forEach(([kind, h, ref], i) => { w.watch.sale({ id: `fs${i}`, camera: till, t: now - h * H, kind, ref }); });
  for (let i = 0; i < 9; i++) w.watch.seen.push({ id: `fh${i}`, camera: floor, from: now - 8 * H + i * 1700, to: now - 8 * H + i * 1700 + 30 + ((i * 37) % 120), kind: "person", colour: null, at: [1800 + ((i * 7) % 4) * 1900, 7600 + (i % 3) * 700], end: [2200 + ((i * 5) % 4) * 1800, 8200], plate: null });
}
