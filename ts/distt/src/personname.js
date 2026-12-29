const whoEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function personNameHtml(p, t, check = "") {
    const at = `@${p.username}`;
    return `<span class="who" data-names="off"><strong><bdi>${whoEsc(p.name)}</bdi></strong>${p.name === at ? "" : `<span class="who-at" dir="ltr">${whoEsc(at)}</span>`}${p.checked ? `<span class="who-ok">${check}<span>${whoEsc(t("who_checked"))}</span></span>` : ""}${p.was ? `<span class="who-was">${whoEsc(t("who_was", { name: p.was }).replace(/\.\.$/, "."))}</span>` : ""}</span>`;
}
