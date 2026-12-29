const EX_MANY = 3, EX_MAX = 60;
/** The kind of thing an act does: everything before its last part, or before its number (d1, d2), and drawn the same way (a bell and a list row that both open a page are not one kind). */
const exFamily = (r) => { const f = r.act.includes(":") ? r.act.slice(0, r.act.lastIndexOf(":")) : /^\D+\d+$/.test(r.act) ? r.act.replace(/\d+$/, "#") : ""; return f && `${r.kind}|${r.look ?? ""}|${f}`; };
/** The lines of a screen, in the screen's own order: the same thing twice is said once, and more than three of one family are one line. */
export function explainLines(raw) {
    const seen = new Set(), rows = raw.filter((r) => { const k = `${r.kind}|${r.label}`; if (r.label === "" || seen.has(k))
        return false; seen.add(k); return true; });
    const n = new Map();
    for (const r of rows) {
        const f = exFamily(r);
        if (f)
            n.set(f, (n.get(f) ?? 0) + 1);
    }
    const done = new Set(), out = [];
    for (const r of rows) {
        const f = exFamily(r), many = f !== "" && n.get(f) > EX_MANY;
        if (many && done.has(f))
            continue;
        if (many)
            done.add(f);
        out.push({ ...r, more: many ? n.get(f) - 1 : 0 });
    }
    return out.slice(0, EX_MAX);
}
const EX_ALL = "button, a[href], [data-act], input, select, textarea", EX_SKIP = ".dsh-scrim, .dsh-bar, .mo-part, .mo-strip, .crumbs, [aria-hidden='true'], [hidden], [inert]";
const exWords = (s) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
/** Everything on the screen a person can use, in order. The same screen always gives the same list. */
export function explainFind(root) {
    return Array.from(root.querySelectorAll(EX_ALL)).filter((e) => e.getAttribute("tabindex") !== "-1" && e.getAttribute("type") !== "hidden" && !e.closest(EX_SKIP) && e.dataset["act"] !== "" && e.getClientRects().length > 0);
}
function exLabel(e) {
    const own = exWords(e.getAttribute("aria-label"));
    if (own)
        return own;
    const by = e.getAttribute("aria-labelledby");
    if (by) {
        const t = exWords(by.split(/\s+/).map((id) => e.ownerDocument.getElementById(id)?.textContent ?? "").join(" "));
        if (t)
            return t;
    }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) {
        const l = e.labels?.[0];
        return exWords(l?.querySelector("span")?.textContent ?? l?.textContent ?? e.getAttribute("placeholder"));
    } // its label, never what is typed
    return exWords(e.innerText);
}
export function explainRead(root) {
    return explainLines(explainFind(root).map((e, at) => ({ at, look: `${e.tagName}.${e.classList[0] ?? ""}`, label: exLabel(e), act: e.dataset["act"] ?? "", off: e.hasAttribute("disabled") || e.getAttribute("aria-disabled") === "true" ? exWords(e.dataset["why"]) : "",
        kind: /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || /^(combobox|switch|checkbox|radio|slider)$/.test(e.getAttribute("role") ?? "") || e.getAttribute("aria-haspopup") === "listbox" ? "fill" : "press" })));
}
/** The panel. Each line is dsh:show:<place in the list>. */
export function explainHtml(lines, t, esc) {
    const part = (kind, key) => { const rows = lines.filter((l) => l.kind === kind); return rows.length === 0 ? "" : `<h3>${esc(t(key))}</h3><ul class="articles" data-order="fixed" data-why="own_order">${rows.map((l) => `<li><a href="#show" data-act="dsh:show:${l.at}"><span>${esc(l.label)}${l.more ? ` <small>${esc(t("ex_more", { n: l.more }))}</small>` : ""}${l.off ? ` <small>${esc(t("ex_off", { why: l.off }))}</small>` : ""}</span></a></li>`).join("")}</ul>`; };
    return `<aside class="help-panel" role="dialog" aria-label="${esc(t("ex_title"))}"><h2>${esc(t("ex_title"))}</h2><p>${esc(t(lines.length ? "ex_tap" : "ex_none"))}</p>${part("press", "ex_press")}${part("fill", "ex_fill")}</aside>`;
}
/** Show me how: the real one comes into view, is outlined for a moment and takes the focus; it is never pressed. */
export function explainShow(root, at) {
    const e = explainFind(root)[at];
    if (!e)
        return false;
    e.scrollIntoView({ block: "center", inline: "nearest" });
    e.classList.add("mo-found");
    e.focus({ preventScroll: true });
    setTimeout(() => e.classList.remove("mo-found"), 4000);
    return true;
}
