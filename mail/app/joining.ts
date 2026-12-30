/** Company sign-in, as an owner sets it up: the page of the company's accounts, who came in with it, and the company's list that adds and removes people by itself. */
import { esc } from "./app.js"; import { Alikes } from "./alikes.js"; import type { View } from "./laws.js"; import type { Word } from "./words.js"; import type { ScimSeen, SsoRules, SsoSeen } from "../src/sso.js";
interface Page { rules: SsoSeen; who: { person: string; name: string; at: number }[]; list: ScimSeen; /** Where the company's page sends people back to. */ back: string; /** Where the company's list writes to. */ scim: string; /** This owner came in with the company's account. */ here: boolean }
const VIEWS: View[] = ["sso", "sso_who", "sso_list"];
export abstract class Joining extends Alikes {
  private jn: Page | null = null; private set: SsoRules | null = null; private once = "";
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["sso"] && this.run!.owner ? [...super.lawLines(), ["sso", "people", "jn_title", this.t("jn_row")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); this.once = ""; if (VIEWS.includes(v)) { if (v === "sso") this.set = null; if (this.jn) { this.took_(this.jn); this.draw(); } void this.gets<Page>("run.sso", {}, (x) => { this.took_(x); }); } }
  private took_(x: Page): void { const r = x.rules; this.jn = x; this.set ??= { on: r.on, issuer: r.issuer, client: r.client, only: r.only, trusts: r.trusts }; this.v["jn_issuer"] ??= r.issuer; this.v["jn_client"] ??= r.client; this.v["jn_most"] ??= String(x.list.on ? x.list.most : 25); }
  private async after(w: Word): Promise<void> { const a = await this.ask("run.sso"); if (!a.error) { this.set = null; for (const k of ["jn_issuer", "jn_client", "jn_secret", "jn_most"]) delete this.v[k]; this.took_(a.v as Page); } this.note = { level: "success", text: this.t(w) }; }
  private keeps_(act: string, on: boolean): void {
    const s = this.set!, p = this.jn!.rules, issuer = (this.v["jn_issuer"] ?? "").trim(), client = (this.v["jn_client"] ?? "").trim(), secret = (this.v["jn_secret"] ?? "").trim(); if (on) { if (!issuer) { this.need("jn_issuer", "jn_v_issuer"); return; } if (!client) { this.need("jn_client", "jn_v_client"); return; } if (!secret && !(p.secret && issuer === p.issuer && client === p.client)) { this.need("jn_secret", "jn_v_secret"); return; } }
    this.proves("company_sign_in", () => void this.go(act, "run.sso.save", { on, issuer, client, only: on && s.only, trusts: s.trusts, secret }, "", () => this.after(on ? "jn_is_on" : "jn_is_off")).then(() => { const e = this.note?.field; if (e) this.root.querySelector<HTMLElement>(`#${e}`)?.focus(); }));
  }
  private most(): number | null { const x = (this.v["jn_most"] ?? "").trim(), n = Number(x); if (!x || !Number.isInteger(n) || n < 0 || n > 1_000_000) { this.need("jn_most", "jn_v_most"); return null; } return n; }
  protected override lawDrop(kind: string, id: string): boolean {
    if (kind === "sso_who") { void this.go("drop", "run.sso.forget", { person: id }, "", () => this.after("jn_let_go")); return true; } if (kind !== "sso_list") return super.lawDrop(kind, id);
    void this.go("drop", "run.sso.list.off", {}, "", () => { this.once = ""; return this.after("jn_list_is_off"); }); return true;
  }
  protected override lawAct(a: string, v: string): boolean {
    if (!VIEWS.includes(this.view) || !this.jn || !this.set) return super.lawAct(a, v); const s = this.set, again = (k: string): void => { this.note = null; this.draw(); this.root.querySelector<HTMLElement>(`[data-act=${k}]`)?.focus({ preventScroll: true }); }; switch (a) {
      case "sso": case "sso_who": case "sso_list": this.to(a); return true; case "sso_only": if (!s.only && !this.jn.rules.used) { this.need("", "x_sso_try_first"); return true; } s.only = !s.only; again(a); return true; case "sso_trusts": s.trusts = !s.trusts; again(a); return true;
      case "sso_try": { const issuer = (this.v["jn_issuer"] ?? "").trim(); if (!issuer) { this.need("jn_issuer", "jn_v_issuer"); return true; } void this.go(a, "run.sso.try", { issuer }, "jn_issuer", () => { this.note = { level: "success", text: this.t("jn_answers") }; }); return true; }
      case "sso_go": this.keeps_(a, true); return true; case "sso_off": this.keeps_(a, false); return true;
      case "sso_key": { const most = this.most(); if (most === null) return true; this.proves("company_sign_in", () => void this.go(a, "run.sso.list.key", { most }, "jn_most", async (x: { key: string }) => { await this.after("jn_key_made"); this.once = x.key; })); return true; }
      case "sso_most": { const most = this.most(); if (most === null) return true; void this.go(a, "run.sso.list.most", { most }, "jn_most", () => this.after("tl_kept")); return true; }
    } return super.lawAct(a, v);
  }
  /** A line to copy into the company's own page of accounts. */
  private gives(label: Word, x: string, main = false): string { return `<div class="made"><b>${this.t(label)}</b><p class="key" dir="ltr">${esc(x)}</p><button type="button" class="btn ${main ? "main" : ""}" data-act="copy" data-v="${esc(x)}">${this.t("g_copy")}</button></div>`; }
  protected override lawBody(): string | null {
    const t = this.t, p = this.jn, s = this.set; if (!VIEWS.includes(this.view)) return super.lawBody(); if (!p || !s) return this.note?.level === "error" ? "" : `<p class="hint" role="status">${t("sx_loading")}</p>`; const r = p.rules, l = p.list, when = (n: number): string => new Date(n).toLocaleString([], { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }), plain = 'autocapitalize="off" spellcheck="false" dir="ltr"';
    if (this.view === "sso_who") return `<p class="hint">${t("jn_who_say")}</p>${p.who.length ? `<ul class="lines" data-order="fixed" data-why="time_size">${p.who.map((x) => `<li>${this.i("user")}<span class="goto"><b>${esc(x.name)}</b><small>${t("jn_since", { t: when(x.at) })}</small></span>${this.bin("sso_who", x.person, x.name, "jn_let")}</li>`).join("")}</ul>` : this.none("jn_who_none")}`;
    if (this.view === "sso_list") return `<p class="hint">${t("jn_list_say")}</p>${l.on ? `<div class="note">${this.i("check")}<span>${l.used ? t("jn_list_used", { t: when(l.used) }) : t("jn_list_first")}</span></div>` : ""}${l.on && l.full ? `<div class="note bad">${this.i("warning")}<span>${t("jn_full", { t: when(l.full) })}</span></div>` : ""}
${this.once ? `<h3>${t("jn_paste")}</h3>${this.gives("jn_list_at", p.scim)}${this.gives("jn_list_key", this.once, true)}<p class="hint">${t("jn_key_once")}</p>` : l.on ? this.gives("jn_list_at", p.scim) : ""}
${this.line("jn_most", t("jn_most"), "25", 'type="number" inputmode="numeric" min="0" max="1000000" dir="ltr"')}<p class="hint">${t("jn_most_say")}${l.on ? ` ${t("jn_most_now", { n: l.added })}` : ""}</p>
<h3>${t("jn_does")}</h3><ul class="says4" data-order="fixed" data-why="steps"><li>${t("jn_d1")}</li><li>${t("jn_d2")}</li><li>${t("jn_d3")}</li></ul><p class="hint">${t("jn_never")}</p>
${l.on ? `<div class="two">${this.btn("sso_most", t("sx_save"), true)}${this.btn("sso_key", t("jn_key_new"))}</div><ul class="lines"><li>${this.i("trash")}<span class="goto"><b>${t("jn_list_off")}</b><small>${t("jn_list_off_say")}</small></span>${this.bin("sso_list", "1", t("jn_list_off"), "jn_off")}</li></ul>` : `<div class="two">${this.btn("sso_key", t("jn_key_go"), true)}</div>`}`;
    return `<p class="hint">${t("jn_page_say")}</p>${r.on ? `<div class="note">${this.i("check")}<span>${t("jn_on")} ${r.used ? t(r.used === 1 ? "jn_used_one" : "jn_used_n", { n: r.used }) : t("jn_used_none")}</span></div>` : ""}
<h3>${t("jn_s1")}</h3><p class="hint">${t("jn_s1_say")}</p>${this.gives("jn_back", p.back)}
<h3>${t("jn_s2")}</h3>${this.line("jn_issuer", t("jn_issuer"), "https://accounts.example.com", `type="url" inputmode="url" ${plain}`)}<p class="adds">${this.btn("sso_try", t("jn_try"))}</p>${this.line("jn_client", t("jn_client"), "", plain)}${this.line("jn_secret", t("jn_secret"), r.secret ? t("jn_secret_kept") : "", `type="password" data-sensitive autocomplete="new-password" maxlength="1000" ${plain}`)}
<h3>${t("jn_s3")}</h3>${this.tick("sso_trusts", s.trusts, t("jn_trusts"))}<p class="hint">${t("jn_trusts_say")}</p>${this.tick("sso_only", s.only, t("jn_only"))}<p class="hint">${t(r.used || s.only ? "jn_only_say" : "x_sso_try_first")}</p>
<div class="two">${this.btn("sso_go", t(r.on ? "sx_save" : "jn_go"), true)}${r.on ? this.btn("sso_off", t("jn_off")) : ""}</div>
<h3>${t("jn_more")}</h3><ul class="lines" data-order="fixed" data-why="steps">${this.item("people", t("jn_list"), l.on ? t("jn_list_on") : t("jn_list_row"), "sso_list", "")}${r.used ? this.item("user", t("jn_who"), t(r.used === 1 ? "jn_used_one" : "jn_used_n", { n: r.used }), "sso_who", "") : ""}</ul>`;
  }
}
