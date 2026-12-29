export function xpHtml(p, need, L) {
    const t = L.t, row = (k, v, note = "") => `<div><dt>${L.esc(t(k))}</dt><dd>${L.esc(v)}${note ? `<span class="xp-note">${L.esc(note)}</span>` : ""}</dd></div>`;
    return `<dl class="xp">${row("xp_licence", p.licence)}${row("xp_until", L.date(p.until), t("xp_checked"))}${p.regulator ? row("xp_watch", p.regulator) : ""}${need ? row("xp_one", `${L.money(need.least, need.cur)} – ${L.money(need.most, need.cur)}`) : ""}${row("xp_money", t("xc_kept"), p.protects)}${row("xp_wrong", t("xp_wrong_how", { name: p.name }))}</dl>`;
}
