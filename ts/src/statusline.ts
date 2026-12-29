/** The service line inside every service and device (build section 6; leaders register status: in_product). It says only what touches this person
 *  now and what still works, in words the cloud made in the reader's language (ts/src/statussay.ts), and draws nothing at all while all is well.
 *  Every page draws it in the same way, because ts/src/placeholder.ts puts it at the top of the page's content after each draw. It never shows
 *  on a PIN pad, on a display nobody touches (data-alone), or on a screen marked data-status="off" (customers' displays and kiosks, a ballot, a
 *  signature, a basic phone, which says it in its own menu), and never while offline: it would only be an old answer. */
export interface SlSaid { level: "planned_work" | "slow" | "partly_down" | "down"; state: string; head: string; more: readonly string[]; works: string; list: readonly string[]; address: string }
let slNow: SlSaid | null = null, slOpen = false;
/** What the cloud last said for this person; null when nothing touches them. */
export function setStatusLine(x: SlSaid | null): void { if (!x || x.head !== slNow?.head || x.state !== slNow.state) slOpen = false; slNow = x; }
const slEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export const statusLineHtml = (x: SlSaid, open = false): string => `<details class="sl sl-${x.level}" data-sl${open ? " open" : ""}><summary><strong>${slEsc(x.state)}</strong>${x.head ? `<span>${slEsc(x.head)}</span>` : ""}</summary>${x.more.map((m) => `<p>${slEsc(m)}</p>`).join("")}<p><strong>${slEsc(x.works)}</strong></p><ul>${x.list.map((w) => `<li>${slEsc(w)}</li>`).join("")}</ul><p class="sl-at" dir="ltr">${slEsc(x.address)}</p></details>`;
/** After a draw: the line at the top of the area, once. */
export function drawStatusLine(screen: HTMLElement, area: string, online: boolean): void {
  screen.querySelectorAll("[data-sl]").forEach((e) => e.remove()); if (!slNow || !online || screen.dataset["alone"] !== undefined || screen.dataset["status"] === "off" || screen.querySelector('.pinpad, [data-status="off"]')) return;
  const at = screen.querySelector<HTMLElement>(area) ?? screen; at.insertAdjacentHTML("afterbegin", statusLineHtml(slNow, slOpen));
  at.querySelector<HTMLDetailsElement>("[data-sl]")!.addEventListener("toggle", (e) => { slOpen = (e.target as HTMLDetailsElement).open; });
}
