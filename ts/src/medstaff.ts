/** Who works at a health place (MED, section 121; services/health.py staff, staff_set): the owner adds somebody by their username, gives and
 *  changes a role, and ends it. Only the cloud's answer shows as done, and the person is told. Gone from the tablet at Lock. */
import { noticeHtml } from "./errorbox.js";
import { HEALTH_REG } from "./health.generated.js";
import { medMinuteDraw } from "./medalert.js";
import { HANDLE_HINT, handleFieldHtml, normalize } from "./usernames.js";

export interface MedStaffRow { person: string; role: string; since: number; name: string | null; username: string | null }
export interface MedStaffDoor { staff(by: string): Promise<MedStaffRow[]>; staffSet(by: string, person: string, role: string): Promise<void> }
/** The roles a person can have; a check-in screen's own role is not one of them. */
export const MED_STAFF_ROLES = Object.keys(HEALTH_REG.roles).filter((r) => r !== "kiosk");

/** A stand-in for the cloud in demos and tests: the same answers as services/health.py, in memory only. */
export class MedSandStaff implements MedStaffDoor {
  constructor(private readonly net: () => boolean, private readonly now: () => number, public all: MedStaffRow[], private readonly accounts: Record<string, { person: string; name: string }> = {}) {}
  private may(by: string): void { if (!this.net()) throw new Error("offline"); if (this.all.find((x) => x.person === by)?.role !== "owner") throw new Error("role"); }
  async staff(by: string): Promise<MedStaffRow[]> { this.may(by); return structuredClone(this.all); }
  async staffSet(by: string, person: string, role: string): Promise<void> {
    this.may(by); const u = person.startsWith("@") ? person.slice(1) : "", a = u ? this.accounts[u] : undefined, id = u ? a?.person ?? this.all.find((x) => x.username === u)?.person : person, old = this.all.find((x) => x.person === id);
    if (!id || (!u && !old)) throw new Error("unknown"); if (id === by) throw new Error("role"); if (!role) { this.all = this.all.filter((x) => x.person !== id); return; } if (!MED_STAFF_ROLES.includes(role)) throw new Error("unknown");
    if (old) old.role = role; else this.all = [...this.all, { person: id, role, since: this.now(), name: a!.name, username: u }];
  }
}

export interface MedStaffHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (x: string) => string; date: (seconds: number) => string; me: () => string; open: () => boolean; hidden: () => boolean; online: () => boolean; screen: () => HTMLElement | null; draw: () => void; f: () => Record<string, string>; saved: () => void; role: (r: string) => string }
export class MedStaffView {
  private list: MedStaffRow[] | null = null; private who = ""; private asked = 0; private turn = 0; private off = false; private edit = ""; private why: "" | "need" | "unknown" | "offline" = ""; private busy = false;
  constructor(private readonly h: MedStaffHost, private readonly door: () => MedStaffDoor) {}
  clear(): void { this.turn++; this.list = null; this.who = this.edit = this.why = ""; this.asked = 0; this.off = this.busy = false; for (const k of ["st_user", "st_role", "st_new"]) delete this.h.f()[k]; }
  tick(now: number, may: boolean): void {
    const h = this.h, me = h.open() && !h.hidden() && may ? h.me() : ""; if (me !== this.who) { this.clear(); this.who = me; } if (!me || !h.online() || now - this.asked < 60_000) return;
    this.asked = now; const was = JSON.stringify(this.list); void this.load(me).then(() => { const el = h.screen(); if (this.who === me && JSON.stringify(this.list) !== was && el && !medMinuteDraw(el, h.draw)) this.asked = 0; });
  }
  private async load(me: string): Promise<void> { const turn = this.turn; try { const l = await this.door().staff(me); if (turn === this.turn) { this.list = l; this.off = false; } } catch { if (turn === this.turn) this.off = true; } }
  private roles(id: string, was: string): string { const { t, esc, role } = this.h, v = this.h.f()[id] ?? was; return `<label class="field" for="f_${id}"><span>${esc(t("md_role"))}</span><select id="f_${id}" data-field="${id}">${MED_STAFF_ROLES.map((r) => `<option value="${esc(r)}"${r === v ? " selected" : ""}>${esc(role(r))}</option>`).join("")}</select></label>`; }
  private btn(a: string, word: string, main = false): string { return `<button class="${main ? "primary" : "secondary"}" data-act="st:${this.h.esc(a)}" data-saves${this.busy ? " disabled" : ""}>${this.h.esc(this.h.t(word))}</button>`; }
  html(): string {
    const { t, esc } = this.h, h = this.h, l = !h.hidden() && this.who === h.me() ? this.list : null, head = `<h2>${esc(t("md_staff"))}</h2>${this.off || !h.online() ? `<p class="sub" role="status">${esc(t("fd_go_online"))}</p>` : ""}`; if (!l) return head;
    const one = (x: MedStaffRow): string => { const title = x.name ?? (x.username ? `@${x.username}` : ""), sub = [x.name && x.username ? `@${x.username}` : "", h.role(x.role), `${t("md_since")} ${h.date(x.since)}`].filter(Boolean).join(" · ");
      return this.edit === x.person ? `<li class="mb-one"><p><strong>${esc(title)}</strong></p><div class="inline">${this.roles("st_role", x.role)}${this.btn(`set:${x.person}`, "md_role_change", true)}</div><div class="acts">${this.btn(`end:${x.person}`, "hd_remove")}${this.btn("back", "back")}</div></li>` : `<li class="row"><div><strong>${esc(title)}</strong><span class="sub">${esc(sub)}</span></div>${x.person === h.me() ? "" : `<button class="secondary" data-act="st:edit:${esc(x.person)}" aria-label="${esc(`${t("mb_change")}: ${title}`)}">${esc(t("mb_change"))}</button>`}</li>`; };
    return `${head}<ul data-order="fixed" data-why="most_used">${l.map(one).join("")}</ul><section class="card" aria-labelledby="st_add"><h3 id="st_add">${esc(t("md_add"))}</h3>${handleFieldHtml({ id: "f_st_user", kind: "user", value: h.f()["st_user"] ?? "", label: t("md_username"), attrs: `data-field="st_user"${this.why ? ' aria-invalid="true"' : ""}` })}${this.roles("st_new", "reception")}${this.why ? noticeHtml(t, { level: "error", text: t(this.why === "need" ? "hc_need" : this.why === "unknown" ? "md_nobody" : "offline"), how: t(this.why === "offline" ? "fd_go_online" : "md_username"), field: "f_st_user" }) : ""}<div class="acts">${this.btn("add", "md_add", true)}</div></section>`;
  }
  /** Nothing shows as done before the cloud says so. */
  act(a: string): boolean {
    if (!a.startsWith("st:")) return false; const h = this.h, [, k = "", ...rest] = a.split(":"), x = rest.join(":"), me = h.me(), f = h.f(); if (this.busy) return true; this.why = "";
    if (k === "edit" || k === "back") { this.edit = k === "edit" ? x : ""; delete f["st_role"]; h.draw(); return true; } if (!this.list) return true;
    const u = normalize(f["st_user"] ?? ""); if (k === "add" && (!u || u === HANDLE_HINT.user)) { this.why = "need"; h.draw(); return true; } if (!h.online()) { this.why = "offline"; h.draw(); return true; }
    const was = this.list.find((y) => y.person === x), job = k === "add" ? this.door().staffSet(me, `@${u}`, f["st_new"] ?? "reception") : was && k === "set" ? this.door().staffSet(me, x, f["st_role"] ?? was.role) : was && k === "end" ? this.door().staffSet(me, x, "") : null; if (!job) return true;
    const turn = this.turn; this.busy = true; h.draw();
    void job.then(() => "", (e: unknown) => (e instanceof Error && e.message === "unknown" ? "unknown" : e instanceof Error && e.message === "role" ? "unknown" : "offline")).then(async (why) => { if (turn !== this.turn) return; if (!why) await this.load(me); if (turn !== this.turn) return; this.busy = false; this.why = why as typeof this.why; if (!why) { this.edit = ""; for (const y of ["st_user", "st_role", "st_new"]) delete f[y]; h.saved(); } h.draw(); });
    return true;
  }
}
