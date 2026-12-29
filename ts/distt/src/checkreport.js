const CTR_GROUP = { people: "ctr_g_people", businesses: "ctr_g_businesses", documents: "ctr_g_documents", tickets: "ctr_g_tickets", results: "ctr_g_results", devices: "ctr_g_devices", things: "ctr_g_things" };
export const ctrGroup = (g) => CTR_GROUP[g] ?? "ctr_g_things";
const ctrDay = (L, day) => new Intl.DateTimeFormat(L.lang, { dateStyle: "medium", timeZone: "UTC" }).format(day * 86_400_000);
/** public: with its day and edition; without them it is a draft (the page around it says so). */
export function checkReportHtml(L, r, p) {
    const { t, esc } = L, num = (n) => esc(n === null ? t("ctr_few") : new Intl.NumberFormat(L.lang).format(n)), row = (w, n) => `<li><span>${esc(w)}</span><strong>${num(n)}</strong></li>`;
    const box = (w, rows) => `<section class="ctr-box"><h3>${esc(w)}</h3><ul>${rows}</ul></section>`;
    const checks = Object.keys(r.checks).map((g) => box(t(ctrGroup(g)), row(t("ctr_passed"), r.checks[g].passed) + row(t("ctr_not"), r.checks[g].not_passed) + row(t("ctr_looked"), r.checks[g].look))).join("");
    const places = Object.entries(r.authority.countries).map(([c, n]) => row(L.country(c), n)).join("");
    return `<section class="ctr" aria-labelledby="ctrTitle"><h2 id="ctrTitle">${esc(t("ctr_title", { year: String(r.year) }))}</h2><p>${esc(t("ctr_lead"))}</p>
    ${p ? `<p class="ctr-small">${esc(t("ctr_public", { d: ctrDay(L, p.day) }))}${p.edition > 1 ? ` · ${esc(t("ctr_edition", { n: p.edition, why: p.reason }))}` : ""}</p>` : ""}
    <div class="ctr-cols">${checks}${box(t("ctr_wrong"), row(t("ctr_all"), r.wrong.asked) + row(t("ctr_changed"), r.wrong.changed) + row(t("ctr_in_time"), r.wrong.in_time))}${box(t("ctr_auth"), row(t("ctr_received"), r.authority.total.received) + row(t("ctr_answered"), r.authority.total.answered) + row(t("ctr_refused"), r.authority.total.refused) + places)}
    ${box(t("ctr_fair"), row(t("ctr_fair_n"), r.fairness.looked) + row(t("ctr_changed_things"), r.fairness.mended) + row(t("ctr_stolen"), r.stolen))}</div><p class="ctr-small">${esc(t("ctr_rule"))}</p></section>`;
}
