/** Who a booking is for, as the desks of the business read it (LynkBooking section 8; catalog/details.v1.json; services/booking_people.py): names, where to reach them and what they said. A document's
 *  number is never here; only whether it is there. Words bc_who_ and bc_f_ (web/bookcust). */
import { DETAILS } from "./details.generated.js";

export interface WkPeople { svc: string; n: number; people: { given: string; family: string; paper: "yes" | "later" | null }[]; names: string; names_later: boolean; land: string; tel: string; mail: string; plate?: string; arrive?: string; occasion?: string; what?: string; note?: string }
export interface WkLook { t: (k: string, v?: Record<string, string>) => string; e: (s: string) => string; num: (n: number) => string; locale: string; /** A phone number as people write it, with its country. */ tel?: (digits: string, land: string) => string }
const WK_OCCASION: Record<string, string> = { birthday: "bc_who_o_birthday", anniversary: "bc_who_o_anniversary", date: "bc_who_o_date", business: "bc_who_o_business", celebration: "bc_who_o_celebration" };
const wkArrives = (v: string, k: WkLook): string => { if (!v || v === "unknown") return ""; if (v === "after") return k.t("bc_who_a_after"); const [a, b] = v.split("-").map((h) => new Intl.DateTimeFormat(k.locale, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(Number(h) * 3_600_000)); return `${a} – ${b}`; };
/** The part under a booking's own title. */
export function whoDeskHtml(x: WkPeople, k: WkLook): string {
  const { t, e } = k, row = (w: string, v: string | undefined): string => (v ? `<li><span>${e(t(w))}</span><span data-names="off">${e(v)}</span></li>` : ""), rest = x.names.split(/\r?\n/).map((n) => n.trim()).filter(Boolean), more = x.n - x.people.length - rest.length, doc = (p: WkPeople["people"][number]): string => (p.paper === "later" ? ` · ${e(t("bc_who_none"))}` : "");
  return `<ul class="rows">${x.people.map((p) => `<li><span><strong data-names="off">${e(`${p.given} ${p.family}`)}</strong>${doc(p)}</span></li>`).join("")}${rest.map((n) => `<li><span data-names="off">${e(n)}</span></li>`).join("")}${more > 0 ? `<li><span>${e(t("bc_who_plus", { n: k.num(more) }))}</span></li>` : ""}${row("bc_f_phone", x.tel && (k.tel?.(x.tel, x.land) ?? x.tel))}${row("bc_f_mail", x.mail)}${row("bc_who_plate", x.plate)}${row("bc_who_t_arrive", wkArrives(x.arrive ?? "", k))}${row("bc_who_t_occasion", x.occasion && DETAILS.occasions.includes(x.occasion as (typeof DETAILS.occasions)[number]) ? t(WK_OCCASION[x.occasion]!) : "")}${row("bc_who_t_what", x.what)}${row("bc_who_t_note", x.note)}</ul>`;
}
/** Several bookings, each one opened by its name. At most twenty, the ones the desk looks at first. */
export function whoFoldsHtml(l: readonly { name: string; id: string }[], real: ReadonlyMap<string, WkPeople> | undefined, k: WkLook, sample = false): string {
  const whos = real ?? (sample && l[0] ? new Map([[l[0].id, { ...whoSample(k.t), n: 1, arrive: "", note: "" }]]) : undefined), on = l.filter((x) => whos?.has(x.id)).slice(0, 20); return on.length ? `<h3>${k.e(k.t("bc_who_title"))}</h3>${on.map((x) => `<details class="wk-who"><summary data-names="off">${k.e(x.name)}</summary>${whoDeskHtml(whos!.get(x.id)!, k)}</details>`).join("")}` : "";
}
/** A sample guest for the preview. */
export const whoSample = (t: WkLook["t"]): WkPeople => ({ svc: "hotel", n: 2, people: [{ given: "Maria", family: "Silva", paper: null }], names: "", names_later: false, land: "", tel: "", mail: "maria.silva@example.com", arrive: "18-20", note: t("bc_who_note_eg") });
