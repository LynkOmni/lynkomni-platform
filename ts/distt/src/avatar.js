/** A person's picture and a business's logo, small (PROFILE AND BRAND UPDATE 106): the one part every screen draws them with. It is on
 *  its own so that a customer's page carries it without the picture checks and the Brand look page (ts/src/brandview.ts). */
import { initials } from "./branding.js";
import { pictureHtml } from "./placeholder.js";
export const bdEsc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
let BD_ART = null;
export function setBrandPlaceholders(p) { BD_ART = p; }
export const brandArt = () => BD_ART;
export const changeBtn = (act, label, word = true) => act && label ? `<button class="bd-change" data-act="${bdEsc(act)}" aria-label="${bdEsc(label)}" title="${bdEsc(label)}">${BD_ART?.edit ?? ""}${word ? `<span class="bd-change-word">${bdEsc(label)}</span>` : ""}</button>` : "";
/** A person's picture (a circle) or a business's logo (a rounded square). Without a picture, or for a viewer who may not see it,
 *  the placeholder shows: the person placeholder, or the LynkOmni emblem for a business (the name is always written beside it).
 *  The owner's own picture carries a Change button (changeAct). Only a picture carried in the page (data:) is ever drawn. */
export function avatarHtml(o) {
    const size = o.size ?? "m", shape = o.shape ?? "circle", label = o.label ?? o.name;
    const kind = o.kind ?? (shape === "square" ? "business" : "person");
    const cls = `bd-av bd-av-${size} bd-av-${shape}`, edit = changeBtn(o.changeAct, o.changeLabel, false); // a small badge: its name is the label
    const wrap = (inner) => (edit ? `<span class="bd-av-wrap">${inner}${edit}</span>` : inner);
    if (o.src && o.src.startsWith("data:image/"))
        return wrap(`<span class="${cls}">${pictureHtml(o.src, label, "1 / 1")}</span>`);
    const art = BD_ART ? (kind === "business" ? BD_ART.business : BD_ART.person) : "";
    if (art)
        return wrap(`<span class="${cls} bd-av-ph bd-av-ph-${kind}" role="img" aria-label="${bdEsc(label)}"><span aria-hidden="true">${art}</span></span>`);
    return wrap(`<span class="${cls} bd-av-initials" role="img" aria-label="${bdEsc(label)}"><span aria-hidden="true" dir="auto">${bdEsc(initials(o.name))}</span></span>`);
}
