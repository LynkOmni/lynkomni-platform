/** How a person shows to anyone else, on every page (REAL NAME UPDATE 103): the name they chose with their @username under it, the name
 *  they had before for two weeks after a change, and "Identity checked" only when they switched it on. Never the legal name, and never
 *  translated. The cloud sends it (identity/account.py shown_as). Words: web/shell (who_). */
export interface ShownName { name: string; username: string; was?: string | null; checked?: boolean }
const whoEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function personNameHtml(p: ShownName, t: (k: string, v?: Record<string, string | number>) => string, check = ""): string {
  const at = `@${p.username}`;
  return `<span class="who" data-names="off"><strong><bdi>${whoEsc(p.name)}</bdi></strong>${p.name === at ? "" : `<span class="who-at" dir="ltr">${whoEsc(at)}</span>`}${p.checked ? `<span class="who-ok">${check}<span>${whoEsc(t("who_checked"))}</span></span>` : ""}${p.was ? `<span class="who-was">${whoEsc(t("who_was", { name: p.was }).replace(/\.\.$/, "."))}</span>` : ""}</span>`;
}
