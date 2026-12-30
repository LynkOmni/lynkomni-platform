/** The office's side of ts/src/homedesk.ts (build section 9B): what tenants ask to change, the papers of a house, an association's
 *  meetings, and money asked of the owners; drawn with the parts of ts/src/propertyview.ts. */
import { hdType, LiveHomeDesk } from "./homedesk.js";
import type { HdPaper } from "./homedesk.js";
import { saveFile } from "./outputs.js";
import { uploadHtml } from "./placeholder.js";
import { PROPERTY } from "./property.generated.js";
import { pqEsc } from "./propertyview.js";
import type { PropertyView } from "./propertyview.js";

export class HomeDeskView {
  private kept: LiveHomeDesk | null = null; private file: { name: string; data: Uint8Array } | null = null;
  constructor(private v: PropertyView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  get D(): LiveHomeDesk { const v = this.v; return this.kept?.h === v.H ? this.kept : (this.file = null, this.kept = new LiveHomeDesk(v.H, () => v.now())); }
  sample(place: string, tenant: string, lease: string): void {
    const v = this.v, D = this.D; D.ask(tenant, lease, this.t("prp_dk_wish_eg")); const p = D.addPaper("leo", place, { title: this.t("prp_dk_house_eg"), text: this.t("prp_dk_house_text") }).id; if (p) D.okPaper("mia", p);
    D.call("mia", v.more.G, { what: this.t("prp_dk_meet_eg"), where: this.t("prp_party_room"), at: Math.floor(v.now() / 3600) * 3600 + 14 * 86_400, agenda: [this.t("prp_new_roof"), this.t("prp_garden")] }); v.H.askOwners("bea", place, 200_000, this.t("prp_new_roof"), v.H.today());
  }
  wishBox(): string {
    const v = this.v, l = this.D.wishesAt(v.P.id), open = l.filter((x) => x.state === "asked");
    const rows = l.map((x) => [v.two(x.what, `${v.leaseName(v.H.lease(x.lease)!)} · ${x.day}`), x.state === "asked" ? pqEsc(this.t("prp_dk_waits")) : v.two(this.t(x.state === "yes" ? "prp_dk_yes" : "prp_dk_no"), x.words), x.state === "asked" ? `<div class="acl-acts">${v.btn(`dkyes:${x.id}`, "acl_yes", "link")}${v.btn(`dkno:${x.id}`, "acl_no", "link")}</div>` : ""]);
    return v.section(this.t("prp_dk_wishes"), `${v.table(["of_col_what", "of_col_state", "of_col_action"], rows)}${open.length ? `<div class="acl-form">${v.field("dkwords", "prp_dk_say", this.t("prp_dk_say_eg"))}</div>` : ""}`);
  }
  paperBox(): string {
    const v = this.v, rows = this.D.papersAt(v.P.id).map((x: HdPaper) => [v.two(x.title, [x.day, x.file?.name ?? ""].filter(Boolean).join(" · ")), pqEsc(this.t(x.ok ? "of_agreed" : "of_claim_submitted")), `<div class="acl-acts">${x.ok ? "" : v.btn(`dkok:${x.id}`, "of_do_approve", "link")}${x.file ? v.btn(`dkopen:${x.id}`, "gl_open_view", "link") : ""}${v.btn(`dkend:${x.id}`, "gl_remove", "link")}</div>`]);
    return v.section(this.t("prp_dk_house"), `<p class="note">${pqEsc(this.t("prp_dk_house_note"))}</p>${v.table(["of_col_what", "of_col_state", "of_col_action"], rows)}${v.form(`${v.field("dktitle", "crl_f_name", this.t("prp_dk_house_eg"))}${v.field("dktext", "sd_col_text", this.t("prp_dk_house_text"))}<label class="of-field" for="prpHouse"><span>${pqEsc(this.t("prp_dk_file"))}</span><input id="prpHouse" type="file" data-file="of:prp:house" accept=".pdf,.png,.jpg,.jpeg,.webp"></label>${this.file ? `${uploadHtml(this.file.name, 100, "queued", v.t)}${v.btn("dknofile", "gl_remove", "link")}` : ""}`, v.btn("dkadd", "acl_save"))}`);
  }
  fileIn(key: string, bytes: Uint8Array, name: string): boolean { if (key !== "of:prp:house") return false; if (!hdType(bytes) || bytes.length > PROPERTY.desk.file_bytes) { this.v.said({ ok: false, why: "file_kind" }); return true; } this.file = { name, data: bytes }; this.v.note = null; return true; }
  meetBox(): string {
    const v = this.v, D = this.D, G = v.more.G, now = v.now(), us = v.H.units.filter((u) => u.place === v.P.id && G.weights[u.id]);
    const one = D.meetings.filter((m) => m.place === v.P.id).sort((a, b) => a.at - b.at).map((m) => {
      const head = `<h3>${pqEsc(m.what)}</h3><p>${pqEsc(`${v.c.time(m.at)} · ${m.where}`)}</p><ul class="of-points" data-order="fixed" data-why="steps">${m.agenda.map((x) => `<li dir="auto">${pqEsc(x)}</li>`).join("")}</ul>`; if (m.at > now) return `${head}<div class="acl-acts">${v.btn(`dkdrop:${m.id}`, "gl_remove")}</div>`;
      const there = m.notes?.ok ? "" : `<div class="acl-form" role="group" aria-label="${pqEsc(this.t("prp_dk_there"))}">${us.map((u) => `<label class="of-check"><input type="checkbox" data-act="of:prp:dkhere:${m.id}:${u.id}"${m.here.includes(u.id) ? " checked" : ""}><span>${pqEsc(u.name)}</span></label>`).join("")}</div>`;
      return `${head}${there}<p role="status">${pqEsc(this.t("prp_dk_here", { p: v.c.share(D.shareHere(m, G)) }))}</p>${m.notes ? `<p dir="auto">${pqEsc(m.notes.text)}</p>${m.notes.ok ? "" : `<div class="acl-acts">${v.btn(`dkagree:${m.id}`, "of_do_approve")}</div>`}` : v.form(v.field(`dkn_${m.id}`, "prp_dk_notes", this.t("prp_dk_notes_eg")), v.btn(`dknotes:${m.id}`, "acl_save"))}`;
    }).join("");
    return v.section(this.t("prp_dk_meet"), `${one}${v.form(v.field("dkwhat", "of_col_what", this.t("prp_dk_meet_eg")) + v.field("dkwhere", "wh_col_where", this.t("prp_party_room")) + v.field("dkday", "sc_f_day", v.H.today(), "numeric") + v.field("dkhour", "prp_hour_0_23", "18", "numeric") + v.field("dkagenda", "prp_dk_agenda", `${this.t("prp_new_roof")}; ${this.t("prp_garden")}`), v.btn("dkcall", "prp_dk_call"))}`);
  }
  putBox(): string {
    const v = this.v, H = v.H, rows = H.putins.filter((x) => x.place === v.P.id).map((x) => [v.two(x.owner, `${x.why} · ${x.due}`), pqEsc(v.m(x.amount)), pqEsc(this.t(x.state === "prepared" ? "of_claim_submitted" : x.state === "asked" ? "prp_dk_asked" : x.state === "sent" ? "iv_waiting_provider" : "prp_payment_confirmed")), `<div class="acl-acts">${x.state === "prepared" ? v.btn(`dkpok:${x.id}`, "of_do_approve", "link") : ""}${x.state === "prepared" || x.state === "asked" ? v.btn(`dkpend:${x.id}`, "gl_remove", "link") : ""}</div>`]);
    return v.section(this.t("prp_dk_owner_ask"), `<p class="note">${pqEsc(this.t("prp_dk_owner_note"))}</p>${v.table(["of_role_owner", "of_col_amount", "of_col_state", "of_col_action"], rows, [1])}${v.form(v.field("dkwhy", "of_col_what", this.t("prp_new_roof")) + v.field("dkamount", "of_col_amount", "2000.00", "decimal") + v.field("dkdue", "cs_f_due", H.today(), "numeric"), v.btn("dkask", "prp_dk_owner_do"))}`);
  }
  act(rest: string): boolean {
    const v = this.v, D = this.D, H = v.H, G = v.more.G, f = v.f, w = v.who, P = v.P.id, [k = "", x = "", y = ""] = rest.split(":"); if (!k.startsWith("dk")) return false; v.note = null; const F = (a: string): string => (f[a] ?? "").trim();
    if (k === "dkyes" || k === "dkno") { if (v.said(D.answer(w, x, k === "dkyes", F("dkwords")))) v.clear("dkwords"); }
    else if (k === "dkok") v.said(D.okPaper(w, x)); else if (k === "dkend") v.said(D.endPaper(w, x)); else if (k === "dknofile") this.file = null;
    else if (k === "dkopen") { const p = D.papers.find((z) => z.id === x)?.file; if (p) saveFile(p.name, p.type, p.data); }
    else if (k === "dkadd") { if (v.said(D.addPaper(w, P, { title: F("dktitle"), text: F("dktext"), file: this.file }))) { v.clear("dktitle", "dktext"); this.file = null; } }
    else if (k === "dkcall") { const d = F("dkday"), h = F("dkhour"), at = /^\d{4}-\d\d-\d\d$/.test(d) && /^\d{1,2}$/.test(h) && Number(h) < 24 ? Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000) + Number(h) * 3600 - v.c.offset() : NaN; if (v.said(D.call(w, G, { what: F("dkwhat"), where: F("dkwhere"), at, agenda: F("dkagenda").split(/[;；؛\n]/) }))) v.clear("dkwhat", "dkwhere", "dkday", "dkhour", "dkagenda"); }
    else if (k === "dkdrop") v.said(D.drop(w, x)); else if (k === "dkhere") { const r = D.here(w, x, y, G); if (!r.ok) v.said(r); }
    else if (k === "dknotes") { if (v.said(D.write(w, x, F(`dkn_${x}`)))) v.clear(`dkn_${x}`); } else if (k === "dkagree") v.said(D.okNotes(w, x));
    else if (k === "dkask") { if (v.said(H.askOwners(w, P, v.amount("dkamount"), F("dkwhy"), F("dkdue")))) v.clear("dkamount", "dkwhy", "dkdue"); } else if (k === "dkpok") v.said(H.approveAsk(x, w)); else if (k === "dkpend") v.said(H.dropAsk(x, w));
    return true;
  }
}
