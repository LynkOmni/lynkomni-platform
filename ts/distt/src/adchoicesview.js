export function adChoiceNoteHtml(L, ways, name) {
    const of = (w) => new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(Object.keys(ways).filter((k) => ways[k][0] === w).map(name)), hint = of("hint"), no = of("no");
    return `${hint ? `<p class="sv-note">${L.esc(L.t("adp_ch_hint", { name: hint }))}</p>` : ""}${no ? `<p class="sv-note">${L.esc(L.t("adp_ch_no", { name: no }))}</p>` : ""}`;
}
