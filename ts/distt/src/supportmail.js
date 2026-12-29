export const SPM_KIND = { received: "support_request_received", answered: "support_answered", solved: "support_solved" };
/** The notification's title and, for email, the whole message. */
export function supportMail(step, f, t) {
    const title = step === "received" ? t("spm_received") : step === "answered" ? t("spm_answered", { name: f.helper }) : t("spm_solved");
    const lines = step === "received" ? [t("spm_number", { id: f.id, when: f.when })] : step === "solved" ? [t("spm_again", { days: f.days })] : [];
    return { kind: SPM_KIND[step], title, mail: { title, lines, record: f.id, button: { label: t("spm_open"), href: "https://lynkomni.com/support" }, reason: t("spm_reason"), optIn: false, lang: f.lang, dir: f.dir, from: { who: "support", ...(step === "answered" ? { agent: f.helper } : {}) } } };
}
