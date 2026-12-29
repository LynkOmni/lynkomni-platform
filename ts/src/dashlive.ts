/** LynkMotion's dashcams (section 7B, leader gap dashcam_video; rules in catalog/motion.v1.json dashcam), on LiveMotion's trips and
 *  LiveCoach's events. Works on its own; where clips are kept, how faces are blurred and what a code looks like are doors handed in
 *  (LynkCCTV is one). The camera itself is reached through LynkDriver's camera kind; nothing here ever hears a sound or decides about
 *  a person. Whole numbers only; times are UTC seconds, lengths milliseconds, sizes bytes. */
import { MOTION } from "./motion.generated.js";
import type { LiveCoach } from "./coachlive.js";
import type { LiveMotion, MoRes, MoTrip } from "./motionlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { readVideo } from "./videoread.js";

const DSC = MOTION.dashcam;
export type DcSide = (typeof DSC.sides)[number];
export type DcReason = (typeof DSC.reasons)[number];
export type DcReceiver = (typeof DSC.receivers)[number];
export type DcState = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export type DcNet = "wifi" | "mobile" | "none";
export interface DcCamera { id: string; unit: string; side: DcSide; since: number; off: number | null; beats: { t: number; covered: boolean }[] }
export interface DcClip { id: string; camera: string; unit: string; driver: string; side: DcSide; from: number; to: number; why: DcReason; event: string | null; by: string; t: number; state: DcState; fail: string; bytes: number; mobile: boolean; sent: number | null; sha: string; hold: { by: string; t: number; reason: string } | null; gone: number | null }
export interface DcLook { t: number; who: string; clip: string; what: "looked" | "refused" | "saved" | "shared" | "opened" | "held" | "let_go" | "deleted" }
export interface DcShare { id: string; clips: string[]; to: DcReceiver; reason: string; by: string; t: number; clear: boolean; ok: { by: string; t: number } | null; code: string; ends: number; wrong: number; stopped: boolean }
/** Doors. Without a store a clip stays on the phone or gateway that fetched it; without a blur nothing goes out blurred, so nothing goes out. */
export interface DcDoors { store?: (clip: DcClip, data: Uint8Array) => boolean; drop?: (clip: string) => void; blur?: (clip: string) => boolean; code?: () => string; tell?: (who: string, what: "crash_clip" | "clip_ready", clip: string) => void }

const dcNo = (why: string): MoRes => ({ ok: false, why });
const dcDigest = (s: string): string => shaHex(sha256(shaUtf8(s)));
/** What a clip will weigh, from the camera's own rate: kilobits a second, eight bits to a byte. */
export const dcWeight = (seconds: number): number => (seconds * DSC.kbps * 1000) / 8;

export class LiveDash {
  cameras: DcCamera[] = []; clips: DcClip[] = []; looks: DcLook[] = []; shares: DcShare[] = [];
  yes: { driver: string; from: number; to: number | null }[] = [];
  private n = 0;
  constructor(public motion: LiveMotion, public coach: LiveCoach, public doors: DcDoors = {}) {}
  private id(p: string): string { return `${p}${++this.n}`; }
  private now(): number { return this.motion.now(); }
  private boss(who: string): boolean { const r = this.motion.people.find((p) => p.id === who)?.role; return !!r && (DSC.set as readonly string[]).includes(r); }
  private log(who: string, clip: string, what: DcLook["what"]): void { this.looks.push({ t: this.now(), who, clip, what }); }
  private trip(unit: string, t: number): MoTrip | undefined { return this.motion.trips.find((x) => x.unit === unit && x.start <= t && t <= x.end); }
  clip(id: string): DcClip | undefined { return this.clips.find((c) => c.id === id); }

  // ---- cameras and the driver's yes
  addCamera(unit: string, side: DcSide, who: string): MoRes {
    if (!this.boss(who)) return dcNo("not_allowed");
    if (!this.motion.units.some((u) => u.id === unit) || !(DSC.sides as readonly string[]).includes(side)) return dcNo("unit");
    if (this.cameras.some((c) => c.unit === unit && c.side === side && c.off === null)) return dcNo("already");
    const id = this.id("cam"); this.cameras.push({ id, unit, side, since: this.now(), off: null, beats: [] });
    return { ok: true, id };
  }
  removeCamera(id: string, who: string): MoRes {
    const c = this.cameras.find((x) => x.id === id && x.off === null);
    if (!this.boss(who)) return dcNo("not_allowed");
    if (!c) return dcNo("camera");
    c.off = this.now(); return { ok: true };
  }
  /** A driver says yes to the camera inside, or takes the yes back. Only the driver, for themself. */
  sayYes(driver: string, on: boolean, who: string): MoRes {
    if (who !== driver) return dcNo("not_yours");
    const is = this.yes.find((y) => y.driver === driver && y.to === null);
    if (on && !is) this.yes.push({ driver, from: this.now(), to: null });
    if (!on && is) { is.to = this.now(); for (const c of this.clips) if (c.driver === driver && c.side === "cab" && c.state === "queued") this.fail(c, "no_yes"); }
    return { ok: true };
  }
  saidYes(driver: string, from: number, to: number): boolean { return this.yes.some((y) => y.driver === driver && y.from <= from && (y.to === null || y.to >= to)); }
  /** The camera says it is there, and whether something covers it. */
  beat(id: string, covered: boolean, t = this.now()): void { const c = this.cameras.find((x) => x.id === id && x.off === null); if (c && t <= this.now() && t >= (c.beats.at(-1)?.t ?? 0)) c.beats.push({ t, covered }); }
  /** Cameras that need somebody: the vehicle drove for ten minutes and the camera said nothing, or said it is covered. A fact about a device. */
  health(): { camera: string; unit: string; what: "silent" | "covered" }[] {
    const out: { camera: string; unit: string; what: "silent" | "covered" }[] = [];
    for (const c of this.cameras) {
      if (c.off !== null) continue;
      const last = this.motion.trips.filter((t) => t.unit === c.unit && t.purpose === "business" && t.end - Math.max(t.start, c.since) >= DSC.alive_s && (c.side === "road" || (t.driver !== null && this.saidYes(t.driver, t.start, t.end)))).sort((a, b) => a.end - b.end).at(-1);
      if (!last) continue;
      const b = c.beats.filter((x) => x.t >= last.start && x.t <= last.end + DSC.alive_s).at(-1), later = c.beats.at(-1);
      if (!b && !(later && later.t > last.end)) out.push({ camera: c.id, unit: c.unit, what: "silent" }); else if ((later ?? b)?.covered) out.push({ camera: c.id, unit: c.unit, what: "covered" });
    }
    return out;
  }

  // ---- clips
  private make(cam: DcCamera, trip: MoTrip, t: number, why: DcReason, event: string | null, by: string): MoRes {
    const from = Math.max(trip.start, t - DSC.before_s[why]), to = Math.min(trip.end, t + DSC.after_s[why]);
    if (cam.side === "cab" && !this.saidYes(trip.driver!, from, to)) return dcNo("no_yes");
    if (from < this.now() - DSC.ring_h * 3600) return dcNo("written_over");
    const was = this.clips.find((c) => c.camera === cam.id && c.state !== "failed" && c.gone === null && c.from <= from && c.to >= to);
    if (was) return { ok: true, id: was.id };
    const id = this.id("clip");
    this.clips.push({ id, camera: cam.id, unit: cam.unit, driver: trip.driver!, side: cam.side, from, to, why, event, by, t: this.now(), state: "queued", fail: "", bytes: 0, mobile: false, sent: null, sha: "", hold: null, gone: null });
    return { ok: true, id };
  }
  private at(unit: string, t: number, crash = false): MoTrip | null { const x = this.trip(unit, t); return x?.driver && (x.purpose === "business" || (crash && x.purpose === null)) ? x : null; }
  private cams(unit: string, t: number): DcCamera[] { return this.cameras.filter((c) => c.unit === unit && c.since <= t && (c.off === null || c.off > t)); }
  /** A clip for each hard brake or turn the coach kept, once each. Nothing for a private trip: the coach keeps no event there. */
  fromEvents(): number {
    let n = 0;
    for (const e of this.coach.seen) {
      if (!(DSC.events as readonly string[]).includes(e.kind) || this.clips.some((c) => c.event === e.id)) continue;
      const trip = this.at(e.unit, e.t); if (!trip) continue;
      for (const c of this.cams(e.unit, e.t)) { const before = this.clips.length, r = this.make(c, trip, e.t, "event", e.id, "lynkmotion"); if (r.ok && this.clips.length > before) n++; }
    }
    return n;
  }
  /** A crash was felt: every camera that may, at once, and the driver is told. A trip nobody named yet counts; if the driver says it was
   *  private, the clip is deleted (tick). */
  crash(unit: string, t: number): string[] {
    const trip = this.at(unit, t, true); if (!trip) return [];
    const ids = this.cams(unit, t).map((c) => this.make(c, trip, t, "crash", null, "lynkmotion")).flatMap((r) => (r.ok && r.id ? [r.id] : []));
    for (const id of ids) { const c = this.clip(id)!; if (c.why !== "crash") c.why = "crash"; this.doors.tell?.(trip.driver!, "crash_clip", id); }
    return ids;
  }
  /** The driver asks for their own moment: the road shows what really happened. */
  askOwn(unit: string, t: number, who: string): MoRes {
    const trip = this.at(unit, t);
    if (!trip || trip.driver !== who) return dcNo("not_yours");
    if (this.clips.filter((c) => c.by === who && c.t > this.now() - 86_400).length >= DSC.driver_asks_day) return dcNo("too_many");
    const cam = this.cams(unit, t).find((c) => c.side === "road"); if (!cam) return dcNo("camera");
    return this.make(cam, trip, t, "driver", null, who);
  }
  private monthOf(t: number): string { return new Date(t * 1000).toISOString().slice(0, 7); }
  /** Mobile data a vehicle's clips took this month. */
  mobileUsed(unit: string): number { const m = this.monthOf(this.now()); return this.clips.filter((c) => c.unit === unit && c.mobile && c.sent !== null && this.monthOf(c.sent) === m).reduce((s, c) => s + (c.bytes || dcWeight(c.to - c.from)), 0); }
  /** What may travel now: a crash always and first; the rest on mobile data only within the month's allowance, else it waits for Wi-Fi. */
  due(unit: string, net: DcNet): DcClip[] {
    if (net === "none") return [];
    const l = this.clips.filter((c) => c.unit === unit && c.state === "queued").sort((a, b) => Number(b.why === "crash") - Number(a.why === "crash") || a.t - b.t); if (net === "wifi") return l;
    let left = DSC.mobile_mb * 1_000_000 - this.mobileUsed(unit);
    return l.filter((c) => { const w = dcWeight(c.to - c.from); if (c.why === "crash") { left -= w; return true; } if (w > left) return false; left -= w; return true; });
  }
  sent(id: string, net: Exclude<DcNet, "none">): MoRes { const c = this.clip(id); if (!c || c.state !== "queued" || !this.due(c.unit, net).includes(c)) return dcNo("not_now"); c.state = "sent"; c.sent = this.now(); c.mobile = net === "mobile"; return { ok: true }; }
  private fail(c: DcClip, why: string): void { c.state = "failed"; c.fail = why; }
  /** The file arrived. It is read by its own bytes: a real video, no sound, as long as what was asked. */
  came(id: string, data: Uint8Array): MoRes {
    const c = this.clip(id); if (!c || c.state !== "sent") return dcNo("not_now");
    const v = readVideo(data), ms = (c.to - c.from) * 1000;
    if ("refused" in v) { this.fail(c, "not_a_video"); return dcNo("not_a_video"); }
    if (v.sound) { this.fail(c, "sound"); return dcNo("sound"); }
    if (Math.abs(v.ms - ms) > DSC.slack_ms) { this.fail(c, "length"); return dcNo("length"); }
    c.bytes = data.length; c.sha = shaHex(sha256(data)); c.state = "accepted";
    if (this.doors.store && !this.doors.store(c, data)) return { ok: true, id };
    this.kept(id); return { ok: true, id };
  }
  /** Where clips are kept says it has it. */
  kept(id: string): void { const c = this.clip(id); if (c?.state === "accepted") { c.state = "confirmed"; this.doors.tell?.(c.driver, "clip_ready", id); } }
  /** The camera could not send it; it is tried again while the camera still holds it. */
  lost(id: string): void { const c = this.clip(id); if (c?.state === "sent") { if (c.from < this.now() - DSC.ring_h * 3600) this.fail(c, "written_over"); else { c.state = "queued"; c.sent = null; c.mobile = false; } } }

  /** A wrong file was given by hand: the clip waits for the right one, while the camera still holds it. */
  again(id: string): void { const c = this.clip(id); if (c?.state === "failed" && ["sound", "length", "not_a_video"].includes(c.fail)) { c.state = "queued"; c.fail = ""; c.sent = null; c.mobile = false; } }

  // ---- who sees one
  private driverLooked(c: DcClip): boolean { return this.looks.some((l) => l.clip === c.id && l.who === c.driver && l.what === "looked"); }
  /** May this person see this clip now? The driver always; an owner or manager after the driver or three days, after a crash at once. */
  may(id: string, who: string): "yes" | "driver_first" | "no" {
    const c = this.clip(id); if (!c || c.state !== "confirmed" || c.gone !== null) return "no";
    if (who === c.driver) return "yes";
    if (!this.boss(who)) return "no";
    return c.why === "crash" || this.driverLooked(c) || this.now() >= c.t + DSC.first_look_s ? "yes" : "driver_first";
  }
  look(id: string, who: string): MoRes { const m = this.may(id, who); this.log(who, id, m === "yes" ? "looked" : "refused"); return m === "yes" ? { ok: true, id } : dcNo(m === "no" ? "not_allowed" : "driver_first"); }
  /** Somebody who may see it takes the file onto their own device: written down like a look. */
  saved(id: string, who: string): MoRes { const m = this.may(id, who); this.log(who, id, m === "yes" ? "saved" : "refused"); return m === "yes" ? { ok: true, id } : dcNo(m === "no" ? "not_allowed" : "driver_first"); }
  /** The clips a person sees in the list: their own, or a manager all, with what is still the driver's to see first. */
  list(who: string): DcClip[] { return this.clips.filter((c) => c.gone === null && (c.driver === who || this.boss(who))).sort((a, b) => b.from - a.from); }

  // ---- keeping and deleting
  hold(id: string, who: string, reason: string): MoRes {
    const c = this.clip(id); if (!this.boss(who)) return dcNo("not_allowed");
    if (!c || c.gone !== null || c.state !== "confirmed") return dcNo("not_now"); if (c.hold) return dcNo("already"); if (!reason.trim()) return dcNo("reason_missing");
    c.hold = { by: who, t: this.now(), reason: reason.trim() }; this.log(who, id, "held"); return { ok: true };
  }
  letGo(id: string, who: string): MoRes {
    const c = this.clip(id); if (!this.boss(who)) return dcNo("not_allowed"); if (!c?.hold) return dcNo("not_now"); if (c.hold.by === who) return dcNo("someone_else");
    c.hold = null; this.log(who, id, "let_go"); return { ok: true };
  }
  /** Holds older than half a year: is it still needed? */
  oldHolds(): DcClip[] { return this.clips.filter((c) => c.hold && c.gone === null && c.hold.t + DSC.hold_check_days * 86_400 <= this.now()); }
  /** What has had its thirty days is deleted, what turns out to be from a private trip at once, held or not, and nothing asked for is waited for once the camera has written over it. */
  tick(): number {
    let n = 0;
    for (const c of this.clips) {
      if (c.gone === null && this.trip(c.unit, c.from)?.purpose === "private") { if (c.state !== "confirmed") this.fail(c, "private"); c.gone = this.now(); this.doors.drop?.(c.id); this.log("lynkmotion", c.id, "deleted"); n++; continue; }
      if (c.state === "queued" && c.from < this.now() - DSC.ring_h * 3600) this.fail(c, "written_over");
      if (c.gone !== null || c.hold || c.state !== "confirmed" || c.t + DSC.keep_days * 86_400 > this.now()) continue;
      c.gone = this.now(); this.doors.drop?.(c.id); this.log("lynkmotion", c.id, "deleted"); n++;
    }
    return n;
  }

  // ---- outside the business
  /** Asked for by one person. Unblurred only for a lawyer or the police, who asked in writing: the reason says which paper. */
  askShare(clips: string[], to: DcReceiver, reason: string, clear: boolean, who: string): MoRes {
    if (!this.boss(who)) return dcNo("not_allowed"); if (!(DSC.receivers as readonly string[]).includes(to)) return dcNo("receiver"); if (!reason.trim()) return dcNo("reason_missing");
    if (!clips.length || clips.some((c) => this.may(c, who) !== "yes")) return dcNo("driver_first"); if (clear && !(DSC.clear_for as readonly string[]).includes(to)) return dcNo("blur_needed");
    const id = this.id("sh"); this.shares.push({ id, clips: [...clips], to, reason: reason.trim(), by: who, t: this.now(), clear, ok: null, code: "", ends: 0, wrong: 0, stopped: false }); return { ok: true, id };
  }
  /** Somebody else says yes; the code is shown once and kept only as a fingerprint. What is shared is held by itself until the link ends. */
  approveShare(id: string, who: string): MoRes & { code?: string } {
    const s = this.shares.find((x) => x.id === id); if (!this.boss(who)) return dcNo("not_allowed"); if (!s || s.ok || s.stopped) return dcNo("not_now"); if (s.by === who) return dcNo("someone_else");
    if (s.clips.some((c) => this.clip(c)?.gone !== null)) return dcNo("not_now"); if (!this.doors.code) return dcNo("not_now");
    if (!s.clear && !(this.doors.blur && s.clips.every((c) => this.doors.blur!(c)))) return dcNo("not_blurred");
    const code = this.doors.code(); s.code = dcDigest(code); s.ok = { by: who, t: this.now() }; s.ends = this.now() + DSC.share_days * 86_400;
    for (const c of s.clips) { const x = this.clip(c)!; x.hold ??= { by: s.by, t: this.now(), reason: s.reason }; this.log(who, c, "shared"); }
    return { ok: true, id, code };
  }
  stopShare(id: string, who: string): MoRes { const s = this.shares.find((x) => x.id === id); if (!this.boss(who)) return dcNo("not_allowed"); if (!s || s.stopped) return dcNo("not_now"); s.stopped = true; return { ok: true }; }
  /** The receiver opens the link: the clips with their fingerprints, never the driver's name. */
  open(id: string, code: string): { clips: { id: string; from: number; to: number; sha: string; blurred: boolean }[] } | null {
    const s = this.shares.find((x) => x.id === id); if (!s?.ok || s.stopped || s.wrong >= DSC.wrong_codes || this.now() >= s.ends) return null;
    if (dcDigest(code) !== s.code) { s.wrong++; return null; }
    s.wrong = 0; for (const c of s.clips) this.log(s.to, c, "opened");
    return { clips: s.clips.map((c) => this.clip(c)!).filter((c) => c.gone === null).map((c) => ({ id: c.id, from: c.from, to: c.to, sha: c.sha, blurred: !s.clear })) };
  }
  /** Business trips of a time that had a camera alive on them, and how many there were. */
  covered(from: number, to: number): { trips: number; with: number } {
    const l = this.motion.trips.filter((t) => t.purpose === "business" && t.start >= from && t.start < to);
    return { trips: l.length, with: l.filter((t) => this.cameras.some((c) => c.unit === t.unit && c.side === "road" && c.beats.some((b) => !b.covered && b.t >= t.start && b.t <= t.end))).length };
  }
}
