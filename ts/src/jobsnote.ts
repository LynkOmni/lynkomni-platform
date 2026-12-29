/** LynkAssist for a person who looks for work (build section 8B; action jobs_draft_note in catalog/assist.v1.json): a first draft of
 *  what they say about themselves, made only from their own profile and work passport, on their own device. It adds nothing they did
 *  not write or that nobody confirmed, and it is used only when they take it. Words jh_ in web/jobhelp. */
import type { LiveJobs } from "./jobslive.js";
import type { JsProfile, LiveSeek } from "./jobseek.js";
import type { JuLook } from "./jobsui.js";

export function jnDraft(L: JuLook, H: LiveJobs, S: LiveSeek, person: string, p: Pick<JsProfile, "skills" | "langs">): string {
  if (!p.skills.length) return ""; const did = S.passport(person).filter((l) => l.kind === "job" && !l.replaced && l.proof === "employer").slice(0, 3);
  return [L.t("jh_n_can", { skills: p.skills.join(", ") }), ...did.map((l) => L.t("jh_n_did", { what: l.what, business: (l.org && H.org(l.org)?.name) || l.by })), p.langs.length ? L.t("jh_n_lang", { langs: p.langs.map((x) => L.language(x)).join(", ") }) : ""].filter(Boolean).join("\n");
}
