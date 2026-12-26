/** A sample shop with one camera at the door and one at the counter, for the page behind its sign (ts/src/camvisitview.ts) until real sites
 *  are joined. Names are samples; the steps go through the real engines. */
import { LiveCameras } from "./camlive.js";
import { LiveVisitor } from "./camvisitor.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export function visitSample(who: string, words: (k: string) => string): { V: LiveVisitor; site: string; midnight: () => number; now: () => number; done: (how: "yes" | "no" | "wait") => string } {
  const now = (): number => Math.floor(Date.now() / 1000), midnight = (): number => { const d = new Date(); d.setHours(0, 0, 0, 0); return Math.floor(d.getTime() / 1000); }, C = new LiveCameras([{ id: "o1", role: "owner" }], "sample", now); let n = 0;
  const site = C.addSite({ name: who, keep_days: 14 }, "o1").id!, r = C.addRecorder({ site, disk: 10 ** 12, room: 8 }, "o1").id!, [door, till] = ["cv_s_door", "cv_s_till"].map((name) => C.addCamera({ site, name, place: "public", kbps: 1000, recorder: r }, "o1").id!) as [string, string];
  for (const c of [door, till]) for (let h = 48; h > 0; h--) C.piece({ camera: c, start: now() - h * 3600, end: now() - (h - 1) * 3600, bytes: 1000, digest: shaHex(sha256(shaUtf8(`${c}:${h}`))) });
  const V = new LiveVisitor(C, now, () => `SAMP LE00 CODE ${String(1000 + ++n)}`); V.setSign(site, { who, why: words("cv_v_why_eg"), contact: words("cv_v_contact_eg"), places: [{ id: "door", name: words("cv_s_door"), cameras: [door] }, { id: "till", name: words("cv_s_till"), cameras: [till] }] }, "o1");
  /** A request already answered, or still waiting; gives its code. */
  const done = (how: "yes" | "no" | "wait"): string => {
    const start = now() - 3 * 3600, a = V.ask(site, { kind: "see", places: ["till"], start, end: start + 3600, wear: words("cv_v_wear_eg") }); if (how === "wait") return a.code!;
    if (how === "no") V.reply(a.id!, false, words("cv_v_no_eg"), "o1"); else V.give(a.id!, C.pack({ cameras: [till], start: start + 60, end: start + 360, reason: "sample", only: "1" }, "o1").id!, words("cv_v_yes_eg"), "o1"); return a.code!;
  };
  return { V, site, midnight, now, done };
}
