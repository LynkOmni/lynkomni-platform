/** LynkMesh on a screen (section 14, lane M4): which devices are nearby, what waits for the cloud, and carrying for others. Drawn only
 *  here, from ts/src/meshlive.ts, in every app that shows it (words mh_ in web/pos, styles web/shell/mesh.css). Devices are shown by the
 *  name their owner gave them, never by a person or a place. */
import { MESH } from "./mesh.generated.js";
import type { MeWay } from "./mesh.js";
import type { LiveMesh } from "./meshlive.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface MeshLook { t: Tf; icon: (id: string) => string; time: (t: number) => string; btn: string; prefix: string; owner: boolean; keeper?: string | null; saysOk?: string; online?: ReadonlySet<string> }
/** Bluetooth is a name: the same in every language. */
const meWayWord = (w: MeWay, t: Tf): string => (w === "lan" ? t("mh_way_lan") : w === "wifi_direct" ? t("mh_way_wifi") : "Bluetooth");
const meEsc = (x: unknown): string => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function meshHtml(m: LiveMesh, o: MeshLook, now: number): string {
  const t = o.t, h = m.health(), list = m.near(), ids = new Map([...m.heard.values()].map((x) => [x.name, x.id]));
  const rows = list.map((x) => { const id = ids.get(x.name)!, more = [meWayWord(x.way, t), x.word === "here" ? "" : t("mh_quiet"), x.same ? "" : t("mh_carries"), o.keeper === id && x.same ? t("mh_keeper") : "", o.online?.has(id) ? t("mh_internet") : ""].filter(Boolean).join(" · "); return `<li><span class="mh-dot mh-${x.word}" aria-hidden="true"></span><span class="mh-main"><strong>${meEsc(x.name)}</strong><span class="mh-sub">${meEsc(more)}</span></span>${o.owner && x.same ? `<button class="${o.btn}" data-act="${o.prefix}out:${meEsc(id)}">${meEsc(t("mh_out"))}</button>` : ""}</li>`; }).join("");
  const told = m.told.filter((x) => x.what === "left_out").at(-1);
  return `<section class="mh"><h2>${meEsc(t("mh_title"))}</h2><p class="mh-sub">${meEsc(t("mh_rule"))}</p>${m.out ? `<p class="mh-told">${meEsc(t("mh_removed"))}</p>` : ""}${o.saysOk ? `<p class="mh-told" role="status">${meEsc(o.saysOk)}</p>` : ""}${told ? `<p class="mh-told">${meEsc(t("mh_left", { name: m.heard.get(told.id)?.name ?? told.id }))}</p>` : ""}
    ${rows ? `<ul class="mh-list">${rows}</ul>` : `<p>${meEsc(t("mh_none"))}</p>`}
    <p>${meEsc(h.waiting ? t("mh_waiting", { n: h.waiting }) : t("mh_nothing"))}${h.waiting ? ` <span class="mh-sub">${meEsc(t("mh_since", { time: o.time(now - h.oldest_s) }))}</span>` : ""}</p>
    ${o.owner ? `<label class="mh-carry"><input type="checkbox" data-in="${o.prefix}carry"${m.carry ? " checked" : ""}> <span>${meEsc(t("mh_carry"))}</span></label><p class="mh-sub">${meEsc(t("mh_carry_rule", { mb: MESH.carry.mobile_bytes_day / 1_048_576 }))}</p>` : ""}<p class="mh-sub">${meEsc(t("mh_carried", { n: h.carried }))}</p></section>`;
}
