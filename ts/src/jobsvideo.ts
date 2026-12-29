/** An interview by video in LynkJobs (section 8B; rules in catalog/jobs.v1.json interview.video; core/job_video.py is the reference, the cases
 *  contract/vectors/jobvideo.v1.json). One room for the person and the interviewers named, each with their own account and on one device at a
 *  time. It opens shortly before the time and closes by itself. Nothing is recorded or kept. Real video runs only through the partner signed for
 *  the country (ledger live_video); the practice room here shows the steps and uses no camera. Drawn on the person's page and the team's. */
import { JOBS } from "./jobs.generated.js";
import type { JbMeet, LiveJobs } from "./jobslive.js";
import { juBtn, juP, juRow } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";

const JV = JOBS.interview.video, JV_EARLY = JV.early_minutes * 60, JV_LATE = JV.late_minutes * 60;
export type JvSays = "early" | "empty" | "waiting" | "open" | "over";
export class JvRoom {
  on = new Map<string, string>(); over = false;
  constructor(readonly person: string, readonly panel: readonly string[], readonly start: number, readonly endAt: number) {}
  says(now: number): JvSays { if (this.over || now >= this.endAt + JV_LATE) return "over"; if (now < this.start - JV_EARLY) return "early"; return !this.on.size ? "empty" : this.on.has(this.person) && this.on.size > 1 ? "open" : "waiting"; }
  enter(who: string, device: string, now: number): "in" | "no" | "early" | "over" | "other_device" {
    if (who !== this.person && !this.panel.includes(who)) return "no"; const s = this.says(now); if (s === "early" || s === "over") return s; if ((this.on.get(who) ?? device) !== device) return "other_device"; this.on.set(who, device); return "in";
  }
  leave(who: string): boolean { return this.on.delete(who); }
  /** An interviewer ends it for everybody; the person just leaves. */
  end(who: string): boolean { if (!this.panel.includes(who) || this.over) return false; this.on.clear(); this.over = true; return true; }
}
/** The rooms of one page. A room follows its interview: another time or another panel makes a new one. */
export class JvRooms {
  private rooms = new Map<string, JvRoom>();
  constructor(readonly H: LiveJobs, readonly ready: () => boolean) {}
  room(id: string): JvRoom | null {
    const m = this.H.meets.find((x) => x.id === id), a = m && this.H.app(m.app); if (!m || !a || m.off || a.end || m.picked === null || m.how !== "video") { this.rooms.delete(id); return null; }
    const t = m.times[m.picked]!, panel = m.panel.filter((p) => !this.H.tied(m.app, p)), had = this.rooms.get(id); if (had && had.start === t.from && had.endAt === t.to && had.panel.join() === panel.join()) return had; const r = new JvRoom(a.person, panel, t.from, t.to); this.rooms.set(id, r); return r;
  }
}
/** How and where people meet, in one line; nothing where the business did not say it. */
export const jvHow = (L: JuLook, m: JbMeet): string => (m.how ? `<p><strong>${L.esc(L.t(`jf_how_${m.how}`))}</strong>${m.place ? ` · <span data-names="off" dir="auto">${L.esc(m.place)}</span>` : ""}</p>` : "");
export function jvHtml(L: JuLook, V: JvRooms | undefined, m: JbMeet, who: string): string {
  const r = V?.room(m.id); if (!V || !r || (who !== r.person && !r.panel.includes(who))) return ""; if (!V.ready()) return juP(L, `${L.t("jf_v_title")}: ${L.t("coming_soon")}`); const s = r.says(V.H.now()), mine = r.on.has(who);
  if (s === "over") return juP(L, L.t("jf_v_over"), ""); if (s === "early") return juP(L, L.t("jf_v_opens", { n: L.num(JV.early_minutes) }), "");
  return `<div class="jo-help" role="group" aria-label="${L.esc(L.t("jf_v_title"))}">${mine ? `<p role="status"><strong>${L.esc(L.t(s === "open" ? "qv_open" : "jf_v_alone"))}</strong></p>${juRow([juBtn(L, `jv:out:${m.id}`, "qv_away"), who === r.person ? "" : juBtn(L, `jv:end:${m.id}`, "jf_v_end")])}` : juRow([juBtn(L, `jv:in:${m.id}`, "qv_join", "jo-main")])}${juP(L, L.t("jf_v_rule"))}${juP(L, L.t("jf_v_practice"))}</div>`;
}
/** Returns true when it was one of these. Without internet nobody comes in. */
export function jvAct(L: Pick<JuLook, "online">, V: JvRooms | undefined, who: string, act: string): boolean {
  if (!act.startsWith("jv:")) return false; const [, k = "", id = ""] = act.split(":"), r = V?.room(id); if (!V || !r || !V.ready() || !L.online) return true; if (k === "in") r.enter(who, "this", V.H.now()); else if (k === "out") r.leave(who); else if (k === "end") r.end(who); return true;
}
