/** LynkAssist for a business that hires (build section 8B; catalog/jobs.v1.json assist; actions jobs_draft_ad, jobs_better_ad and
 *  jobs_interview_ready in catalog/assist.v1.json): a draft of a job's words from what the person filled in, what would make the job
 *  easier to answer, and the same questions for everybody before an interview. It works on the device, without internet. It never
 *  ranks, scores, refuses or hires anybody, and nothing is used until a person takes it. Words jh_ in web/jobhelp. */
import { JOBS } from "./jobs.generated.js";
import type { JbApp, JbDraft, JbJob, LiveJobs } from "./jobslive.js";
import type { JuLook } from "./jobsui.js";

const JA = JOBS.assist;
/** The words of a job, made only from its own facts; "" while it has no name. Nothing a person did not fill in is ever said. */
export function jaDraft(L: JuLook, business: string, d: JbDraft): string {
  if (!d.title.trim()) return ""; const place = [d.town.trim(), L.country(d.country)].filter(Boolean).join(", "), say = (key: string, v: Record<string, string> = {}): string => L.t(key, v);
  return [say("jh_a_need", { business: d.client?.trim() || business, job: d.title.trim() }), d.where === "remote" ? say("jh_a_home") : d.town.trim() ? say("jh_a_place", { place }) : "", d.hours ? say("jh_a_hours", { n: L.num(d.hours) }) : "", d.start && /^\d{4}-\d\d-\d\d$/.test(d.start) ? say("jh_a_start", { day: L.date(d.start) }) : "",
    d.must.length ? say("jh_a_must", { skills: d.must.join(", ") }) : "", d.nice.length ? say("jh_a_nice", { skills: d.nice.join(", ") }) : "", d.free ? say("jh_a_free") : ""].filter(Boolean).join("\n");
}
/** What would make it easier for people to answer: one word for each, only about the job, never about who should apply. */
export function jaBetter(d: JbDraft): { key: string; n?: number }[] {
  const n = [...d.words.trim()].length, out: { key: string; n?: number }[] = [];
  if (d.must.length >= JA.many_skills) out.push({ key: "jh_t_many", n: d.must.length }); if (d.pay.per !== "none" && d.pay.min > 0 && d.pay.max > d.pay.min * JA.wide_times) out.push({ key: "jh_t_wide" });
  if (d.hours === null) out.push({ key: "jh_t_hours" }); if (!d.start) out.push({ key: "jh_t_start" }); if (n > 0 && n < JA.short_letters) out.push({ key: "jh_t_short" }); if (n > JA.long_letters) out.push({ key: "jh_t_long" }); return out;
}
/** The questions for an interview: made only from what this job judges, so they are the same for everybody who is asked. */
export function jaQuestions(L: JuLook, j: Pick<JbJob, "criteria">): string[] { return j.criteria.length ? [...j.criteria.flatMap((what) => [L.t("jh_q_did", { what }), L.t("jh_q_how", { what })]), L.t("jh_q_ask")] : []; }
/** An application in short, for somebody who may see it: facts with where they come from, never a judgement and never a comparison. */
export function jaShort(L: JuLook, H: LiveJobs, by: string, app: string): string[] {
  const v = H.view(by, app); if (!v || v.gone) return []; const a = H.app(app) as JbApp, j = H.job(a.job)!, miss = H.misses(app).skills, has = j.must.filter((s) => !miss.includes(s)), sure = has.filter((s) => (v.gave.proved ?? []).includes(s));
  return [...(j.must.length ? [L.t("jh_s_has", { n: L.num(has.length), of: L.num(j.must.length) })] : []), ...(sure.length ? [L.t("jh_s_proved", { skills: sure.join(", ") })] : []), L.t("jh_s_from", { day: L.date(a.day) })];
}
