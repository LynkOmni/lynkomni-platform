/** The picture: a ring of services, one of them being worked on. Decorative; the words beside it say it all. */
const mtArt = () => {
    const at = (i) => { const a = (i * Math.PI) / 4; return `cx="${(160 + 88 * Math.cos(a)).toFixed(1)}" cy="${(110 + 88 * Math.sin(a)).toFixed(1)}"`; };
    return `<svg class="mt-art" viewBox="0 0 320 220" aria-hidden="true" focusable="false"><circle class="mt-line" cx="160" cy="110" r="88"/><g class="mt-ring">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<circle class="${i === 1 ? "mt-now" : "mt-dot"}" ${at(i)} r="${i === 1 ? 15 : 11}"/>`).join("")}</g><circle class="mt-mid" cx="160" cy="110" r="34"/><path class="mt-tool" d="M174 100a10.5 10.5 0 0 1-14 12.500l-12 12a4.500 4.500 0 0 1-6.500-6.500l12-12a10.500 10.500 0 0 1 12.500-14l-7 7 1.500 6.500 6.500 1.500z"/></svg>`;
};
/** p: LiveSwitches.page(); null means it is back. told: the person asked to be told. */
export function maintenanceHtml(p, told, online, L) {
    const { t, esc } = L;
    if (!p)
        return `<section class="mt" role="status"><div class="mt-logo">${L.logo}</div><h1>${esc(t("sw_ready"))}</h1></section>`;
    const all = p.what === "everything", site = p.what === "website", works = [...(all ? [] : ["sw_w_others"]), "sw_w_sell", "sw_w_cash", "sw_w_sos", "sw_w_sent"];
    return `<section class="mt" data-maintenance="${p.position}"><div class="mt-logo">${L.logo}</div>${mtArt()}<h1>${esc(t("sw_better", { name: L.name(p.what) }))}</h1>
    <p class="mt-lead">${esc(t(p.position === "look" ? "sw_look" : "sw_off"))}</p><p class="mt-why" dir="auto">${esc(p.why)}</p>
    <p class="mt-back" role="status">${p.late || p.back_at === null ? esc(t("sw_late")) : `<span>${esc(t("sw_back"))}</span> <strong>${esc(L.time(p.back_at))}</strong>`}</p><p class="mt-note">${esc(t("sw_self"))}</p>
    <div class="mt-acts">${told ? `<p class="mt-told" role="status">${L.icon("ui-check")}<span>${esc(t("sw_told"))}</span></p>` : `<button type="button" class="mt-go" data-act="mt:tell"${online ? "" : ` disabled data-why="${esc(t("sw_offline"))}"`}>${esc(t("sw_tell"))}</button>`}<button type="button" class="mt-see" data-act="mt:status">${esc(t("sw_status"))}</button></div>
    <div class="mt-works"><h2>${esc(t("sw_works"))}</h2><ul>${(site ? works.slice(0, 4) : works).map((w) => `<li>${esc(t(w))}</li>`).join("")}</ul></div></section>`;
}
