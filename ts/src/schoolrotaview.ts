/** LynkSchool's supervision rota on screen (build section 9B; catalog/school.v1.json rota), a part of the timetable page, drawn with the
 *  parts of ts/src/schoolview.ts from ts/src/schoolrota.ts. Words live in web/office (prefix sch_ro_). */
import { LiveRota, sroWeekday } from "./schoolrota.js";
import type { SroTurn } from "./schoolrota.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";

export const srvMin = (s: string): number => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
export const srvClock = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export class SchoolRotaView {
  R: LiveRota;
  constructor(private v: SchoolView) { this.R = new LiveRota(v.E, (who, day, from, to) => v.wide.W.teaches(who, sroWeekday(day), from, to)); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  why(w: string): string | null { const W: Record<string, string> = { not_free: "sch_ro_why_free", days_taken: "sch_ro_why_taken", no_duty: "sch_ro_why_duty", time: "sch_why_time", figure: "sch_why_figure" }; return W[w] ?? null; }
  private turnRow(x: SroTurn, draft: boolean): string[] {
    const v = this.v, d = this.R.duty(x.duty)!, all = this.R.rotas.find((r) => r.turns.includes(x))!.turns, free = this.R.free(x.duty, x.day, all, x.id).filter((y) => y !== x.who), key = `ro-${x.id}`, lead = v.E.can(v.who, ["owner", "head", "office"]);
    if (!free.includes(v.f[key] ?? "")) v.f[key] = free[0] ?? ""; const pick = `<select aria-label="${shEsc(this.t("sch_ro_swap"))}" data-in="of:sch:f:${key}">${free.map((y) => `<option value="${y}"${y === v.f[key] ? " selected" : ""}>${shEsc(v.name(y))}</option>`).join("")}</select>`;
    const does = x.swap ? `<span class="note">${shEsc(this.t("sch_ro_asked", { name: v.name(x.swap.to) }))}</span>${x.swap.to === v.who && !x.swap.yes ? v.btn(`royes:${x.id}`, "sch_ro_ok") : x.swap.yes && v.E.can(v.who, ["owner", "head"]) ? v.btn(`rodo:${x.id}`, "ag_confirm") : ""}` : !free.length ? "–" : lead && (draft || !x.who) ? `${pick}${v.btn(`roput:${x.id}`, "acl_save")}` : !draft && x.who === v.who ? `${pick}${v.btn(`roask:${x.id}`, "sch_ro_ask")}` : "–";
    return [`<bdi class="sch-day">${shEsc(x.day)}</bdi>`, `<strong dir="auto">${shEsc(d.name)}</strong><br><span class="note"><bdi dir="ltr">${srvClock(d.from)}–${srvClock(d.to)}</bdi></span>`, x.who ? shEsc(v.name(x.who)) : `<strong>${shEsc(this.t("sch_ro_open"))}</strong>`, `<div class="acl-acts">${does}</div>`];
  }
  html(): string {
    const v = this.v, R = this.R, on = R.duties.filter((d) => !d.ended), draft = R.rotas.find((r) => !r.approved), now = [...R.rotas].reverse().find((r) => r.approved), show = draft ?? now, today = v.E.today(), m = show ? Object.entries(R.minutes(show.turns)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) : [];
    const turns = (show?.turns ?? []).filter((x) => draft || x.day >= today).slice(0, 25), wd = (d: number): string => this.t(`fw_wd_${d + 1}`);
    return v.section(this.t("sch_ro_title"), `<p class="note">${shEsc(this.t("sch_ro_rule"))}</p>${on.length ? `<ul class="rows">${on.map((d) => `<li><span dir="auto">${shEsc(d.name)}<br><span class="note"><bdi dir="ltr">${srvClock(d.from)}–${srvClock(d.to)}</bdi> · ${shEsc(d.days.length === 5 ? this.t("sch_ro_every") : d.days.map(wd).join(", "))} · ${shEsc(`${this.t("sch_ro_need")}: ${d.people}`)}</span></span>${v.btn(`roend:${d.id}`, "gl_remove")}</li>`).join("")}</ul>` : ""}
      ${turns.length ? `${v.table(["of_col_date", "sch_ro_duty", "of_col_who", "of_col_action"], turns.map((x) => this.turnRow(x, !!draft)))}<h3>${shEsc(this.t("sch_ro_share"))}</h3><ul class="rows">${m.map(([w, n]) => `<li><span><bdi>${shEsc(v.name(w))}</bdi></span><span>${n}</span></li>`).join("")}</ul>` : ""}${draft ? `<div class="acl-acts">${v.btn(`rook:${draft.id}`, "of_do_approve", "primary")}</div>` : now ? `<p class="note">${shEsc(this.t("sch_approved_by", { name: v.name(now.approved!) }))}</p>` : ""}
      <div class="acl-form">${v.field("roA", "rofrom", "acl_f_from", shAdd(today, 1))}${v.field("roB", "roto", "acl_f_to", shAdd(today, 7))}</div><div class="acl-acts">${v.btn("romake", "sch_ro_make")}</div>
      <h3>${shEsc(this.t("sch_ro_add"))}</h3><div class="acl-form">${v.field("roN", "roname", "crl_f_name", this.t("sch_ro_eg"))}${v.select("roD", "roday", "prp_days", [["", this.t("sch_ro_every")], ...[0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), wd(d)] as [string, string])])}${v.field("roS", "rostart", "acl_f_from", "07:30")}${v.field("roE", "rostop", "acl_f_to", "08:00")}${v.field("roP", "ropeople", "sch_ro_need", "2", "numeric")}</div><div class="acl-acts">${v.btn("roadd", "acl_save")}</div>`);
  }
  act(rest: string): boolean {
    const [k = "", a = ""] = rest.split(":"), v = this.v, f = v.f, R = this.R, said = (r: Parameters<SchoolView["said"]>[0]): boolean => v.said(r, "acl_ok_kept"), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; };
    const acts: Record<string, () => void> = {
      roadd: () => { if (said(R.addDuty(v.who, { name: f["roname"] ?? "", days: f["roday"] ? [Number(f["roday"])] : [0, 1, 2, 3, 4], from: srvMin(f["rostart"] ?? ""), to: srvMin(f["rostop"] ?? ""), people: shInt(f["ropeople"] ?? "") }))) wipe("roname", "rostart", "rostop", "ropeople"); }, roend: () => said(R.endDuty(v.who, a)),
      romake: () => { if (said(R.propose(v.who, (f["rofrom"] ?? "").trim(), (f["roto"] ?? "").trim()))) wipe("rofrom", "roto"); }, rook: () => said(R.approve(v.who, a)), roput: () => said(R.put(v.who, a, f[`ro-${a}`] ?? "")), roask: () => said(R.askSwap(v.who, a, f[`ro-${a}`] ?? "")), royes: () => said(R.saySwap(v.who, a, true)), rodo: () => said(R.confirmSwap(v.who, a)),
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
  /** The labelled sample: two duties and the next days, waiting for a head who did not make them. */
  sample(): void { const R = this.R, d = this.v.E.today(); R.addDuty("omar", { name: this.t("sch_ro_eg"), days: [0, 1, 2, 3, 4], from: 450, to: 480, people: 2 }); R.addDuty("omar", { name: this.t("ex_meal_lunch"), days: [0, 1, 2, 3, 4], from: 720, to: 765, people: 1 }); R.propose("omar", d, shAdd(d, 4)); }
}
