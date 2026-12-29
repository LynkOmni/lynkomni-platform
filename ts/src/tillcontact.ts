/** The phone and the email of a new customer at the till (ts/src/tillday.ts), with the shared fields: a selling device hands in how its
 *  own fields are drawn and passes on what they say. Either may stay empty; a number that is begun must be complete. */
import { emailFieldHtml } from "./emailfield.js";
import { phoneFieldHtml } from "./fields.js";
import type { FieldCtx, PhoneValue } from "./fields.js";

export class TillContact {
  private tel: PhoneValue = { country: "", digits: "", international: "", valid: false }; private mail = { text: "", ok: true };
  constructor(private readonly ctx: () => FieldCtx, private readonly country: () => string) {}
  html(): string { const c = this.ctx(); return `${phoneFieldHtml(c, { id: "tpBuyerTel", label: c.t("tp_phone"), country: this.tel.country || this.country(), digits: this.tel.digits })}${emailFieldHtml(c, { id: "tpBuyerMail", label: c.t("tp_email"), text: this.mail.text })}`; }
  /** What a field says; true when it is one of these two. */
  onPhone(id: string, v: PhoneValue): boolean { if (id !== "tpBuyerTel") return false; this.tel = v; return true; }
  onEmail(id: string, v: { text: string; valid: boolean }): boolean { if (id !== "tpBuyerMail") return false; this.mail = { text: v.text, ok: v.valid || !v.text.trim() }; return true; }
  get(): { phone: string; email: string; ok: boolean } { return { phone: this.tel.valid ? this.tel.international : "", email: this.mail.ok ? this.mail.text.trim() : "", ok: (this.tel.valid || !this.tel.digits) && this.mail.ok }; }
  clear(): void { this.tel = { country: "", digits: "", international: "", valid: false }; this.mail = { text: "", ok: true }; }
}
