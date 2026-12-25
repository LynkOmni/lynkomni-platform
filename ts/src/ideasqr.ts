/** The code that opens LynkOmni's suggestion form on the person's own phone (FEEDBACK UPDATE 115.2; catalog/ideas.v1.json qr_places: kiosks,
 *  customer screens and shared staff devices). Nothing is typed on the shared screen, and the code holds nothing about the place or the
 *  person. On somebody's own phone it is not shown (web/device/ideasqr.css): there the form itself is one tap away. */
import { IDEAS_QR } from "./ideasqr.generated.js";

const iqEsc = (x: string): string => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const ideasQrHtml = (t: (k: string) => string): string => `<aside class="fk-qr" data-names="off"><svg viewBox="0 0 ${IDEAS_QR.size} ${IDEAS_QR.size}" role="img" aria-label="${IDEAS_QR.address.slice(8)}" shape-rendering="crispEdges"><path d="${IDEAS_QR.path}"/></svg><p>${iqEsc(t("fk_qr"))}</p></aside>`;
