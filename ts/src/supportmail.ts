/** What LynkSupport writes to a person outside the chat (build section 6; CHAT IDENTITY, blueprint 119): the request was received, a
 *  helper answered, it is solved. Each is a kind of catalog/messages.v1.json in which LynkSupport speaks, so the notification and the
 *  email carry its picture; a helper shows by display name only. The answer itself never leaves the chat: the message only says that
 *  there is one. Words: prefix spm_ (web/shell). */
import type { Mail } from "./notify.js";

export type SpmStep = "received" | "answered" | "solved";
export interface SpmFacts { id: string; /** The promised time, already written in the reader's language. */ when: string; /** The helper's display name. */ helper: string; /** Days a solved request can be opened again. */ days: number; lang: string; dir: "ltr" | "rtl" }
type SpmT = (k: string, v?: Record<string, string | number>) => string;
export const SPM_KIND: Readonly<Record<SpmStep, string>> = { received: "support_request_received", answered: "support_answered", solved: "support_solved" };

/** The notification's title and, for email, the whole message. */
export function supportMail(step: SpmStep, f: SpmFacts, t: SpmT): { kind: string; title: string; mail: Mail } {
  const title = step === "received" ? t("spm_received") : step === "answered" ? t("spm_answered", { name: f.helper }) : t("spm_solved");
  const lines = step === "received" ? [t("spm_number", { id: f.id, when: f.when })] : step === "solved" ? [t("spm_again", { days: f.days })] : [];
  return { kind: SPM_KIND[step], title, mail: { title, lines, record: f.id, button: { label: t("spm_open"), href: "https://lynkomni.com/support" }, reason: t("spm_reason"), optIn: false, lang: f.lang, dir: f.dir, from: { who: "support", ...(step === "answered" ? { agent: f.helper } : {}) } } };
}
