/** LynkJobs and the services beside it on the hiring pages (build section 8B; rules in catalog/jobs.v1.json links): an offer letter to sign
 *  in LynkFiles, checks through LynkCheck, a new colleague for LynkHR, other job sites and an ad in LynkAds. Each door is handed in by the
 *  page and answers for its own service; a door that is not there is not shown. The cloud does the same in services/job_links.py. */
import { JOBS } from "./jobs.generated.js";
import type { JbApp, JbJob, JbOffer, JbRes } from "./jobslive.js";
import { juBtn, juCard, juP, juRow } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";

export type JlState = "none" | "soon" | "waits" | "yes" | "no" | "look";
export interface JlDoor { state: (id: string) => JlState; go: (id: string) => JbRes }
/** letter and hr are asked by an offer, check by an application, sites and ad by a job. */
export interface JlDoors { letter?: JlDoor; check?: JlDoor; hr?: JlDoor; sites?: JlDoor; ad?: JlDoor }
type JlKind = keyof JlDoors;

const JL_SAYS: Record<JlKind, Partial<Record<JlState, string>>> = {
  letter: { waits: "jd_l_letter_wait", yes: "jd_l_letter_signed", no: "jd_l_no" }, check: { soon: "jd_l_soon", waits: "jd_l_asked", yes: "jd_l_passed", no: "jd_l_no", look: "jd_l_look" }, hr: { yes: "jd_l_hr_done" },
  sites: { soon: "jd_l_soon", waits: "jd_l_sites_wait", yes: "jd_l_sites_on", no: "jd_l_no_site" }, ad: { yes: "jd_l_ad_on" },
};
const JL_DO: Record<JlKind, string> = { letter: "jd_l_letter", check: "jd_l_check", hr: "jd_l_hr", sites: "jd_l_sites", ad: "jd_l_ad" };
/** Whose answer a state is: the service by its name, or for the job sites what was asked. */
const JL_WHO: Record<JlKind, string> = { letter: "LynkFiles", check: "LynkCheck", hr: "LynkHR", sites: "", ad: "LynkAds" };
/** What is said right after a tap: the state the other service is in now. */
export const jlSaid = (d: JlDoors, k: string, id: string): string => JL_SAYS[k as JlKind]?.[d[k as JlKind]?.state(id) ?? "none"] ?? "jo_x_other";

function jlRows(L: JuLook, d: JlDoors, want: [JlKind, string][]): string {
  const at = want.filter(([k]) => d[k]).map(([k, id]) => ({ k, id, s: d[k]!.state(id) })); if (!at.length) return "";
  const says = at.filter((x) => x.s !== "none").map((x) => `<li><strong>${L.esc(JL_WHO[x.k] || L.t(JL_DO[x.k]))}</strong><br>${L.esc(L.t(JL_SAYS[x.k][x.s] ?? "jo_x_other"))}</li>`).join("");
  return juCard(`<h2>${L.esc(L.t("jd_l_title"))}</h2>${says ? `<ul class="jo-list">${says}</ul>` : ""}${juRow(at.map((x) => (x.s === "none" ? juBtn(L, `jd:l:${x.k}:${x.id}`, JL_DO[x.k]) : "")))}${want.some(([k]) => k === "check") && d.check ? juP(L, L.t("jd_l_check_rule")) : ""}`);
}
/** Beside an application: a check only once an offer is made, LynkHR only with the person's yes. */
export function jlPerson(L: JuLook, d: JlDoors, a: JbApp, o: JbOffer | undefined): string {
  if (a.end || !(JOBS.links.check_after as readonly string[]).includes(a.stage) || a.gone) return ""; const want: [JlKind, string][] = [];
  if (o && (o.state === "approved" || o.state === "accepted")) want.push(["letter", o.id]); want.push(["check", a.id]); if (o && o.state === "accepted" && o.share) want.push(["hr", o.id]); return jlRows(L, d, want);
}
export const jlJob = (L: JuLook, d: JlDoors, j: JbJob, today: string): string => (j.state === "open" && !(j.staffFirst !== null && today <= j.staffFirst) ? jlRows(L, d, [["sites", j.id], ["ad", j.id]]) : "");
