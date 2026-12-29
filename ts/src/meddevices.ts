/** The devices of a health place (MED, blueprint section 121; services/health_door.py is the cloud's side): the owner and the clinical lead
 *  add one with a code that works once, see when each was last used, and take a lost one out at once. A new device shows only the page
 *  where that code is typed. The list and the code belong to the person signed in: gone at Lock and for the next person. */
import { noticeHtml } from "./errorbox.js";
import { medMinuteDraw } from "./medalert.js";

export interface MedDevice { device: string; name: string; kind: "staff" | "kiosk"; code: string; since: number; seen: number }
export interface MedDevicesDoor { devices(by: string): Promise<MedDevice[]>; deviceInvite(by: string, kind: "staff" | "kiosk", name: string): Promise<string>; deviceEnd(by: string, device: string): Promise<void> }

/** A stand-in for the cloud in demos and tests: the same answers as services/health_door.py, in memory only. */
export class MedSandDevices implements MedDevicesDoor {
  private codes = new Map<string, { kind: "staff" | "kiosk"; name: string; ends: number }>();
  constructor(private readonly role: (by: string) => string | null, private readonly now: () => number, private readonly newCode: () => string, public all: MedDevice[] = [], private readonly self = "") {}
  private lead(by: string): void { if (!["owner", "clinical_lead"].includes(this.role(by) ?? "")) throw new Error("role"); }
  async devices(by: string): Promise<MedDevice[]> { this.lead(by); return [...this.all]; }
  async deviceInvite(by: string, kind: "staff" | "kiosk", name: string): Promise<string> { this.lead(by); const c = this.newCode(); this.codes.set(c, { kind, name: name.trim(), ends: this.now() + 600 }); return c; }
  async deviceEnd(by: string, device: string): Promise<void> { this.lead(by); if (device === this.self) throw new Error("device_itself"); if (!this.all.some((x) => x.device === device)) throw new Error("unknown"); this.all = this.all.filter((x) => x.device !== device); }
  /** The new device's side. */
  async join(code: string): Promise<void> {
    const c = this.codes.get(code); if (!c || c.ends <= this.now()) throw new Error("unknown"); this.codes.delete(code);
    const n = Math.max(0, ...this.all.map((x) => Number(x.code.slice(1)))) + 1; this.all = [...this.all, { device: `new-${n}`, name: c.name, kind: c.kind, code: `d${n}`, since: this.now(), seen: this.now() }];
  }
}

export interface MedDevicesHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (x: string) => string; moment: (seconds: number) => string;
  me: () => string; open: () => boolean; hidden: () => boolean; online: () => boolean; screen: () => HTMLElement | null; draw: () => void; f: () => Record<string, string>; saved: (text: string) => void; hint: () => string;
}
const HD_KINDS = ["staff", "kiosk"] as const, HD_WORD: Readonly<Record<"staff" | "kiosk", string>> = { staff: "hd_staff", kiosk: "hd_kiosk" };
const hdPlain = (x: string): string => x.normalize("NFKC").replace(/[\s-]/g, "").toUpperCase();
const hdField = (h: MedDevicesHost, id: string, label: string, hint: string, max: number, more = ""): string => `<label class="field" for="f_${id}"><span>${h.esc(h.t(label))}</span><input id="f_${id}" data-field="${id}" value="${h.esc(h.f()[id] ?? "")}"${hint ? ` placeholder="${h.esc(hint)}"` : ""} maxlength="${max}" autocomplete="off"${more}></label>`;

export class MedDevicesView {
  private list: MedDevice[] | null = null; private who = ""; private asked = 0; private turn = 0; private off = false;
  private kind: "staff" | "kiosk" = "staff"; private code = ""; private sure = "";
  constructor(private readonly h: MedDevicesHost, private door: MedDevicesDoor, private readonly self: string) {}
  use(d: MedDevicesDoor): void { this.door = d; this.clear(); }
  clear(): void { this.turn++; this.list = null; this.who = ""; this.asked = 0; this.off = false; this.kind = "staff"; this.code = ""; this.sure = ""; delete this.h.f()["hd_name"]; }
  tick(now: number, may: boolean): void {
    const h = this.h, me = h.open() && !h.hidden() && may ? h.me() : ""; if (me !== this.who) { this.clear(); this.who = me; }
    if (!me || !h.online() || now - this.asked < 60_000) return;
    this.asked = now; const was = JSON.stringify(this.list); void this.load(me).then(() => { const el = h.screen(); if (this.who === me && JSON.stringify(this.list) !== was && el && !medMinuteDraw(el, h.draw)) this.asked = 0; });
  }
  private async load(me: string): Promise<void> { const turn = this.turn; try { const l = await this.door.devices(me); if (turn === this.turn) { this.list = l; this.off = false; } } catch { if (turn === this.turn) this.off = true; } }
  html(): string {
    const { t, esc } = this.h, l = !this.h.hidden() && this.who === this.h.me() ? this.list : null, off = this.off || !this.h.online();
    const head = `<h2>${esc(t("hd_tab"))}</h2>${off ? `<p class="sub" role="status">${esc(t("fd_go_online"))}</p>` : ""}`; if (!l) return head;
    const one = (x: MedDevice): string => {
      const self = x.device === this.self, title = [x.name || t(HD_WORD[x.kind]), x.code].join(" · "), sub = [x.name ? t(HD_WORD[x.kind]) : "", `${t("hd_used")}: ${this.h.moment(x.seen)}`].filter(Boolean).join(" · ");
      if (this.sure === x.device) return `<li class="card"><p><strong>${esc(title)}</strong></p><p>${esc(t("hd_sure"))}</p><div class="acts"><button class="primary" data-act="hd:end:${esc(x.device)}">${esc(t("hd_remove"))}</button><button class="secondary" data-act="hd:back">${esc(t("back"))}</button></div></li>`;
      return `<li class="row"><div><strong>${esc(title)}</strong><span class="sub">${esc(sub)}</span></div>${self ? `<span class="sub">${esc(t("hd_this"))}</span>` : `<button class="secondary" data-act="hd:sure:${esc(x.device)}" aria-label="${esc(`${t("hd_lost")}: ${title}`)}">${esc(t("hd_lost"))}</button>`}</li>`;
    };
    const add = this.code ? `<p>${esc(t("hd_type"))}</p><p class="hd-code" data-names="off"><strong>${esc(`${this.code.slice(0, 5)} ${this.code.slice(5)}`)}</strong></p><p class="sub">${esc(t("hd_note"))}</p><div class="acts"><button class="secondary" data-act="hd:back">${esc(t("back"))}</button></div>`
      : `${hdField(this.h, "hd_name", "hd_name", this.h.hint(), 40)}<div class="acts" role="group" aria-label="${esc(t("hd_add"))}">${HD_KINDS.map((k) => `<button class="secondary" data-act="hd:kind:${k}" aria-pressed="${this.kind === k}">${esc(t(HD_WORD[k]))}</button>`).join("")}</div><div class="acts"><button class="primary" data-act="hd:add" data-saves>${esc(t("hd_add"))}</button></div>`;
    return `${head}${l.length ? `<ul class="td-list" data-order="fixed" data-why="time_size">${l.map(one).join("")}</ul>` : `<p class="sub">${esc(t("hd_none"))}</p>`}<section class="card" aria-labelledby="hd_t"><h3 id="hd_t">${esc(t("hd_add"))}</h3>${add}</section>`;
  }
  /** Handles this page's own buttons; false when the button was not one of them. Nothing shows as done before the cloud says so. */
  act(a: string): boolean {
    if (!a.startsWith("hd:")) return false;
    const h = this.h, [, k = "", ...rest] = a.split(":"), x = rest.join(":"), me = h.me();
    if (k === "sure" || k === "back" || k === "kind") { if (k === "kind") this.kind = x === "kiosk" ? "kiosk" : "staff"; else this.sure = k === "sure" ? x : ""; if (k === "back" && this.code) { this.code = ""; this.asked = 0; } h.draw(); return true; }
    if (!this.list || (k !== "add" && k !== "end")) { h.draw(); return true; }
    if (!h.online()) { this.off = true; h.draw(); return true; }
    const turn = this.turn, job = k === "add" ? this.door.deviceInvite(me, this.kind, h.f()["hd_name"] ?? "").then((c) => { if (turn === this.turn) { this.code = c; delete h.f()["hd_name"]; } }) : this.door.deviceEnd(me, x);
    void job.then(() => true, () => false).then(async (ok) => { if (turn !== this.turn) return; this.sure = ""; await this.load(me); if (turn !== this.turn) return; if (!ok) this.off = true; else if (k === "end") h.saved(h.t("hc_saved")); h.draw(); });
    return true;
  }
}

/** The page of a device that belongs to no place yet: one code, one button, nothing else. */
export class MedJoinView {
  on = false; private why: "" | "need" | "unknown" | "offline" = ""; private busy = false;
  constructor(private readonly h: MedDevicesHost, private readonly join: (code: string) => Promise<void>, private readonly joined: () => void) {}
  start(): void { this.on = true; this.why = ""; this.busy = false; delete this.h.f()["hd_code"]; }
  html(sample = ""): string {
    const { t, esc } = this.h, text = this.why === "need" ? t("hc_need") : this.why === "unknown" ? t("hd_unknown") : t("offline");
    return `<h2>${esc(t("hd_register"))}</h2><section class="card" aria-label="${esc(t("hd_register"))}">${hdField(this.h, "hd_code", "hd_code", "", 14, ` data-sensitive autocapitalize="characters" spellcheck="false"${this.why ? ' aria-invalid="true"' : ""}`)}<p class="sub">${esc(t("hd_note"))}</p>${this.why ? noticeHtml(t, { level: "error", text, how: this.why === "offline" ? t("fd_go_online") : t("hd_code"), field: "f_hd_code" }) : ""}<div class="acts"><button class="primary" data-act="hd:join"${this.busy ? " disabled" : ""}>${esc(t("hd_register"))}</button>${sample}</div></section>`;
  }
  act(a: string): boolean {
    if (!this.on || a !== "hd:join") return false; if (this.busy) return true;
    const code = hdPlain(this.h.f()["hd_code"] ?? ""); this.why = code ? "" : "need"; if (this.why) { this.h.draw(); document.getElementById("f_hd_code")?.focus(); return true; }
    if (!this.h.online()) { this.why = "offline"; this.h.draw(); return true; }
    this.busy = true; void this.join(code).then(() => { this.on = false; delete this.h.f()["hd_code"]; this.joined(); }, (e: unknown) => { this.why = e instanceof Error && e.message === "unknown" ? "unknown" : "offline"; }).then(() => { this.busy = false; this.h.draw(); });
    return true;
  }
}
