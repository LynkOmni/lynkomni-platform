/** Reaching a customer, on screen (claude/lynkomni-options-lynkcrm.md piece 4), drawn only here on ts/src/crmreach.ts: the email and
 *  the call on a person's page, the buttons that do several steps, the page where a person sets them and their signature, and the photo
 *  of a business card. Acts are of:crx:…. The partners are practice partners until one is signed: their answers are pressed as Sample. */
import { CX_LIMITS, LiveCrmReach } from "./crmreach.js";
import type { CxCard, CxStep } from "./crmreach.js";
import { CRM_LIFECYCLES } from "./crmlive.js";
import type { LiveCRM } from "./crmlive.js";
import { CD_TYPES } from "./crmday.js";
import type { LiveCrmDay } from "./crmday.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import { sniffType } from "./drivers.js";
import { DataGrid } from "./datagrid.js";

type CxT = (k: string, v?: Record<string, string | number>) => string;
export interface CrxCtx { t: CxT; today: () => string; crm: () => LiveCRM; day: () => LiveCrmDay; who: () => string; people: () => string; name: (id: string) => string;
  /** This person joined their own mailbox (ts/src/dealroomlive.ts), and whether the partners are signed or a sample is shown. */
  mailbox: (who: string) => boolean; open: () => boolean; toMailbox: () => void; openPerson: (id: string) => void }
export const CRX_PAGES = ["crm_quick"] as const;
const cxEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CX_DO: Record<CxStep["do"], string> = { write: "crd_write", task: "crd_add_task", label: "crw_put_on", stage: "crx_do_stage", follow: "crd_follow" };

export class CrxView {
  X: LiveCrmReach; private f: Record<string, string> = {}; private note: { ok: boolean; text: string } | null = null; private jump: string | null = null; private card: DataGrid | null = null; private cardFile = ""; private edit = ""; private steps: Record<string, string>[] = [{ do: "write" }];
  constructor(private c: CrxCtx) {
    this.X = new LiveCrmReach(c.crm(), c.day(), c.today, { mail: () => c.open(), mailboxOf: c.mailbox, call: () => c.open(),
      card: (bytes): CxCard | null => (c.open() && ["png", "jpeg", "webp"].includes(sniffType(bytes)) ? { name: "Ada Mensah", email: "ada@mensah.example", phone: "+233 30 555 0142", title: "Buyer", company: "Mensah Trading" } : null) });
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private btn(act: string, word: string, cls = "secondary", of = ""): string { return `<button class="${cls}" data-act="of:crx:${cxEsc(act)}"${of ? ` aria-label="${cxEsc(`${this.t(word)}: ${of}`)}"` : ""}>${cxEsc(this.t(word))}</button>`; }
  private field(key: string, label: string, hint: string, now = "", max = 0): string { return `<label class="of-field" for="crx_${key}"><span>${cxEsc(this.t(label))}</span><input id="crx_${key}" data-in="of:crx:f:${key}" autocomplete="off"${max ? ` maxlength="${max}"` : ""} value="${cxEsc(this.f[key] ?? now)}" placeholder="${cxEsc(this.t("of_grid_eg", { x: hint }))}"></label>`; }
  private area(key: string, label: string, hint: string, max: number, now = ""): string { return `<label class="of-field" for="crx_${key}"><span>${cxEsc(this.t(label))}</span><textarea id="crx_${key}" rows="4" maxlength="${max}" data-draft="crx-${key}" data-in="of:crx:f:${key}" placeholder="${cxEsc(this.t("of_grid_eg", { x: hint }))}">${cxEsc(this.f[key] ?? now)}</textarea></label>`; }
  private pick(id: string, key: string, label: string, opts: readonly (readonly [string, string])[], now: string): string { return `<label class="of-field" for="crx_${id}"><span>${cxEsc(this.t(label))}</span><select id="crx_${id}" data-in="of:crx:${key}">${opts.map(([v, w]) => `<option value="${cxEsc(v)}"${v === now ? " selected" : ""}>${cxEsc(w)}</option>`).join("")}</select></label>`; }
  noteHtml(): string { return this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : ""; }
  private say(r: { ok: boolean; why?: string }, word: string, v?: Record<string, string | number>): boolean { this.note = { ok: r.ok, text: r.ok ? this.t(word, v) : this.t(r.why ?? "crl_why_missing") }; return r.ok; }
  clear(): void { this.note = null; }

  // ---- on a person's page ------------------------------------------------------------------------------------------------------------
  /** Write or call, right on the page; where it cannot be done now the reason stands there. */
  personHtml(id: string): string {
    const who = this.c.who(), X = this.X, p = this.c.crm().contact(id)!, why = X.mailWhy(id, who), no = X.callWhy(id), ring = X.ringing(who), L = X.mailsTo(id), soon = `<p class="note">${cxEsc(this.t("gr_chan_soon"))}</p>`;
    const mail = why ? `<p class="note">${cxEsc(this.t(why))}</p>${why === "crx_why_mailbox" ? `<div class="acl-acts">${this.btn("mailbox", "crx_join")}</div>` : ""}` : this.c.open() ? `${this.field("subject", "ca_f_title", this.t("crd_eg_find"), "", CX_LIMITS.subject)}${this.area("text", "gw_fld_message", this.t("crx_eg_mail"), CX_LIMITS.text)}${X.signature(who) ? `<p class="note">${cxEsc(this.t("crx_signed"))}<br>${X.signature(who).split("\n").map((x) => `<bdi>${cxEsc(x)}</bdi>`).join("<br>")}</p>` : `<p class="note">${cxEsc(this.t("crx_no_sign"))} ${this.btn("page", "of_page_crm_quick", "link")}</p>`}<div class="acl-acts">${this.btn(`mail:${id}`, "of_send_open", "primary")}</div>` : soon;
    const call = no ? `<p class="note">${cxEsc(this.t(no))}</p>` : !this.c.open() ? soon : ring ? `<p role="status">${cxEsc(this.t("crx_calling", { name: this.c.crm().contact(ring.to)?.name ?? "" }))}</p><div class="acl-acts">${this.btn(`ended:${ring.id}`, "crx_sample_ended")}${this.btn(`missed:${ring.id}`, "crx_sample_missed")}</div>` : `<div class="acl-acts">${this.btn(`call:${id}`, "crd_t_call", "secondary", p.name)}</div><p class="note">${cxEsc(this.t("crx_call_how"))}</p>`;
    return `<details class="of-form"${this.f["subject"] || this.f["text"] ? " open" : ""}><summary>${cxEsc(this.t("crx_write"))}</summary>${mail}</details>
      ${L.length ? `<ul class="rows">${L.map((m) => `<li><span><bdi>${cxEsc(m.subject)}</bdi></span><span class="note">${cxEsc(`${m.at} · ${this.c.name(m.by)}`)}</span>${this.state(m.state)}${m.state === "sent" ? this.btn(`took:${m.id}`, "iv_sample_yes", "link") : ""}</li>`).join("")}</ul>` : ""}<section class="of-form" aria-label="${cxEsc(this.t("crx_ring"))}"><h3>${cxEsc(this.t("crx_ring"))}</h3>${call}</section>`;
  }
  private state(s: string): string { return `<span class="of-tag">${cxEsc(this.t(`crx_s_${s}`))}</span>`; }
  /** The buttons a person may press for a customer. */
  pressHtml(rec: string): string { const B = this.X.buttonsFor(this.c.who()); return B.length ? `<div class="acl-acts" role="group" aria-label="${cxEsc(this.t("crx_buttons"))}">${B.map((b) => `<button class="secondary" data-act="of:crx:press:${b.id}:${cxEsc(rec)}"><bdi>${cxEsc(b.name)}</bdi></button>`).join("")}</div>` : ""; }

  // ---- a photo of a business card ----------------------------------------------------------------------------------------------------
  cardHtml(): string {
    if (this.card) return `<h2>${cxEsc(this.t("crx_card"))}</h2><p>${uploadHtml(this.cardFile, 100, "confirmed", this.t)}</p><p class="note">${cxEsc(this.t("crx_card_check"))}</p>${this.card.html(this.t, cxEsc, "of:crx:grid")}<div class="acl-acts">${this.btn("cardkeep", "crl_check_add", "primary")}${this.btn("cardleave", "of_cancel", "link")}</div>`;
    return `<details class="of-form"><summary>${cxEsc(this.t("crx_card"))}</summary>${this.c.open() ? `<label class="of-field" for="crxCard"><span>${cxEsc(this.t("pp_under_file"))}</span><input id="crxCard" type="file" accept="image/png,image/jpeg,image/webp" data-file="of:crx:card"></label><p class="note">${cxEsc(this.t("crx_card_how"))}</p>` : `<p class="note">${cxEsc(this.t("gr_chan_soon"))}</p>`}</details>`;
  }
  fileIn(key: string, bytes: Uint8Array, name = ""): boolean {
    if (key !== "of:crx:card") return false; const r = this.X.read(bytes); if (!r.card) { this.say(r, ""); return true; } this.note = null; this.cardFile = name;
    this.card = new DataGrid("cxc", [{ key: "name", label: "crl_f_name", kind: "text", hint: "crl_hint_person" }, { key: "email", label: "crl_f_email", kind: "text", format: "email" }, { key: "phone", label: "crl_f_phone", kind: "text", format: "phone" }, { key: "title", label: "crl_f_title", kind: "text", hint: "crl_hint_title" }, { key: "company", label: "crl_f_account", kind: "text", hint: "crl_hint_company" }], 1); this.card.one = true; this.card.rows = [{ ...r.card }]; return true;
  }

  // ---- the page: signature and buttons -----------------------------------------------------------------------------------------------
  draw(_page: string): string {
    const who = this.c.who(), X = this.X, B = X.buttonsFor(who), D = this.c.day(), kinds: [string, string][] = [...CD_TYPES.map((k): [string, string] => [k, this.t(`crd_t_${k}`)]), ...D.kinds.map((k): [string, string] => [k, k])];
    const row = (s: Record<string, string>, i: number): string => { const d = s["do"] as CxStep["do"]; return `<div class="ivc-grid clv-when">${this.pick(`d${i}`, `s:${i}:do`, "crx_step", (Object.keys(CX_DO) as CxStep["do"][]).map((k) => [k, this.t(CX_DO[k])]), d)}${d === "write" ? this.pick(`k${i}`, `s:${i}:type`, "crl_f_kind", kinds, s["type"] ?? "note") : ""}${d === "stage" ? this.pick(`g${i}`, `s:${i}:stage`, "crl_f_lifecycle", CRM_LIFECYCLES.map((k) => [k, this.t(`crl_life_${k}`)]), s["stage"] ?? CRM_LIFECYCLES[0]) : ""}${["write", "task", "label"].includes(d) ? this.typed(`x${i}`, `s:${i}:text`, d === "label" ? "tc_pk_labels" : "crd_what", this.t(d === "label" ? "crx_eg_label" : d === "task" ? "crd_eg_task" : "crd_eg_note"), s["text"] ?? "") : ""}${d === "task" ? this.typed(`n${i}`, `s:${i}:days`, "cd_f_days", "3", s["days"] ?? "") : ""}${this.steps.length > 1 ? this.btn(`unstep:${i}`, "of_grid_remove_short", "link", String(i + 1)) : ""}</div>`; };
    const old = B.find((b) => b.id === this.edit); return `<h1>${cxEsc(this.t("of_page_crm_quick"))}</h1>${this.c.people()}${this.noteHtml()}
      <h2>${cxEsc(this.t("crx_sign"))}</h2><section class="of-form" aria-label="${cxEsc(this.t("crx_sign"))}">${this.area("sign", "crx_sign_how", this.t("crx_eg_sign"), CX_LIMITS.sign, X.signature(who))}<div class="acl-acts">${this.btn("sign", "acl_save", "primary")}</div></section>
      <h2>${cxEsc(this.t("crx_buttons"))}</h2><p class="note">${cxEsc(this.t("crx_buttons_how"))}</p>${B.length ? `<ul class="rows">${B.map((b) => `<li><span><bdi>${cxEsc(b.name)}</bdi></span><span class="note">${cxEsc([...b.steps.map((s) => this.t(CX_DO[s.do])), b.shared ? this.t("sd_aud_public") : ""].filter(Boolean).join(" · "))}</span><span class="acl-acts">${this.btn(`change:${b.id}`, "bu_change", "link", b.name)}${this.btn(`drop:${b.id}`, "of_grid_remove_short", "link", b.name)}</span></li>`).join("")}</ul>` : ""}
      <section class="of-form" aria-label="${cxEsc(this.t(old ? "bu_change" : "crx_new"))}"><h3>${cxEsc(this.t(old ? "bu_change" : "crx_new"))}</h3>${this.field("bname", "gl_f_name", this.t("crx_eg_button"), old?.name ?? "", CX_LIMITS.name)}${this.steps.map(row).join("")}<div class="acl-acts">${this.btn("step", "pl_add_step")}</div><label class="of-check"><input type="checkbox" data-act="of:crx:shared"${this.f["shared"] === "1" ? " checked" : ""}><span>${cxEsc(this.t("crw_shared"))}</span></label><div class="acl-acts">${this.btn("keep", "acl_save", "primary")}${old ? this.btn("leave", "of_cancel", "link") : ""}</div></section>`;
  }
  private typed(id: string, key: string, label: string, hint: string, now: string): string { return `<label class="of-field" for="crx_${id}"><span>${cxEsc(this.t(label))}</span><input id="crx_${id}" data-in="of:crx:${key}" autocomplete="off" value="${cxEsc(now)}" placeholder="${cxEsc(this.t("of_grid_eg", { x: hint }))}"></label>`; }
  private step(s: Record<string, string>): CxStep { const text = s["text"] ?? ""; return s["do"] === "task" ? { do: "task", text, days: /^\d{1,4}$/.test((s["days"] ?? "").trim() || "0") ? Number((s["days"] ?? "").trim() || "0") : -1 } : s["do"] === "label" ? { do: "label", label: text } : s["do"] === "stage" ? { do: "stage", stage: s["stage"] ?? CRM_LIFECYCLES[0] } : s["do"] === "follow" ? { do: "follow" } : { do: "write", type: s["type"] ?? "note", text }; }
  private fresh(): void { this.edit = ""; this.steps = [{ do: "write" }]; delete this.f["bname"]; delete this.f["shared"]; }
  private length(n: number): string { return this.t("crx_length", { m: Math.floor(n / 60), s: n % 60 }); }
  act(a: string): boolean {
    if (!a.startsWith("of:crx:")) return false; const [, , k = "", v = "", ...w] = a.split(":"), X = this.X, who = this.c.who(); if (k !== "grid") this.note = null;
    if (k === "grid") this.card?.act([v, ...w].join(":"));
    else if (k === "page") this.jump = "crm_quick"; else if (k === "mailbox") { this.c.toMailbox(); this.jump = "crm_mywork"; }
    else if (k === "mail") { if (this.say(X.mail({ to: v, subject: this.f["subject"] ?? "", text: this.f["text"] ?? "" }, who), "crx_ok_sent")) { delete this.f["subject"]; delete this.f["text"]; } }
    else if (k === "took") X.mailAnswer(v, "confirmed");
    else if (k === "call") { const r = X.call(v, who); if (!r.ok) this.say(r, ""); }
    else if (k === "ended") this.say(X.callAnswer(v, 185, this.length(185)), "crx_ok_written"); else if (k === "missed") this.say(X.callAnswer(v, null, this.t("crx_missed")), "crx_ok_written");
    else if (k === "press") { const r = X.press(v, [w.join(":")], who); this.say(r, "acl_ok_kept"); }
    else if (k === "sign") { if (this.say(X.sign(this.f["sign"] ?? X.signature(who), who), "acl_ok_kept")) delete this.f["sign"]; }
    else if (k === "step") { if (this.steps.length < CX_LIMITS.steps) this.steps.push({ do: "task" }); else this.say({ ok: false, why: "crx_why_steps" }, ""); } else if (k === "unstep") this.steps.splice(Number(v), 1);
    else if (k === "shared") this.f["shared"] = this.f["shared"] === "1" ? "0" : "1";
    else if (k === "change") { const b = X.buttons.find((x) => x.id === v); if (b) { this.edit = b.id; this.f["bname"] = b.name; this.f["shared"] = b.shared ? "1" : "0"; this.steps = b.steps.map((s): Record<string, string> => (s.do === "write" ? { do: "write", type: s.type, text: s.text } : s.do === "task" ? { do: "task", text: s.text, days: String(s.days) } : s.do === "label" ? { do: "label", text: s.label } : s.do === "stage" ? { do: "stage", stage: s.stage } : { do: "follow" })); } }
    else if (k === "leave") this.fresh(); else if (k === "drop") { if (this.say(X.dropButton(v, who), "gl_ok_removed") && this.edit === v) this.fresh(); }
    else if (k === "keep") { if (this.say(X.setButton({ ...(this.edit ? { id: this.edit } : {}), name: this.f["bname"] ?? "", shared: this.f["shared"] === "1", steps: this.steps.map((s) => this.step(s)) }, who), "acl_ok_kept")) this.fresh(); }
    else if (k === "cardkeep" && this.card) { const r0 = this.card.rows[0]!, r = X.keepCard({ name: r0["name"] ?? "", email: r0["email"] ?? "", phone: r0["phone"] ?? "", title: r0["title"] ?? "", company: r0["company"] ?? "" }, who); if (this.say(r, "acl_ok_kept")) { this.card = null; this.c.openPerson(r.id!); this.jump = "crm_person"; } }
    else if (k === "cardleave") this.card = null; return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:crx:")) return false; const r = key.slice(7); if (r.startsWith("grid:")) this.card?.input(r.slice(5), value); else if (r.startsWith("f:")) this.f[r.slice(2)] = value;
    else if (r.startsWith("s:")) { const [, i = "", k = ""] = r.split(":"), s = this.steps[Number(i)]; if (s) { if (k === "do") this.steps[Number(i)] = { do: value }; else s[k] = value; } } return true;
  }
}
