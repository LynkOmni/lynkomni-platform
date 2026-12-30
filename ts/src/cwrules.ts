/** LynkChat's page "Rules": when this happens in a chat, do that. It adds to ts/src/cwfigures.ts and uses only ts/src/chatrules.ts, which is
 *  LynkFlow's builder on the team inbox. A rule is written on one form, tried on past chats with nothing sent, and a second person switches it on. */
import { FLOW_BUILDER } from "./flows.generated.js";
import { CR_OWNER, CR_WHENS, ChatRules } from "./chatrules.js";
import type { CrRule, CrWhen } from "./chatrules.js";
import type { FwStep, FwVersion } from "./flowlive.js";
import { CwFigures } from "./cwfigures.js";
import { cwEsc } from "./cwview.js";

const RU_CH: readonly string[] = ["chat", "email", "text", "phone", "portal", "in_app"], RU_PRIO = ["low", "normal", "high", "urgent"] as const;
const RU_WHY: Record<string, string> = { role: "cw_ru_why_role", own: "cw_ru_why_own", name: "fw_why_name", nothing: "cw_ru_then_rule", solved: "cw_ru_why_solved", reply: "cw_ru_why_blank", blanks: "cw_ru_why_blank", simulate: "cw_why_try" };

export class CwRules extends CwFigures {
  private RU: ChatRules | null = null;
  get rules(): ChatRules { return (this.RU ??= new ChatRules(this.c.inbox, this.c.now)); }
  protected override more(page: string): string { return page === "cht_rules" ? this.rulesPage() : super.more(page); }
  private ruWho(): string { const p = this.rules.people(), w = this.f["ruwho"] ?? ""; return p.includes(w) ? w : p.find((x) => x !== CR_OWNER) ?? CR_OWNER; }
  private seat(id: string): string { return id === CR_OWNER ? this.t("fw_role_owner") : this.c.person?.(id) ?? id; }
  private groupWord(g: string): string { const k = `cc_group_${g}`, w = this.t(k); return w === k ? g : w; }
  private langWord(l: string): string { return new Intl.DisplayNames([this.c.lang()], { type: "language" }).of(l) ?? l; }
  private replyWord(id: string): string { return this.c.inbox().saved.find((s) => s.id === id)?.title ?? "–"; }
  private rulesPage(): string {
    const R = this.rules, I = this.c.inbox(), any: [string, string] = ["", this.t("cw_ru_any")], no: [string, string] = ["", this.t("cw_ru_nothing")], when = (this.f["ruwhen"] ?? CR_WHENS[0]) as CrWhen; R.look();
    const who = `<div class="acl-form">${this.f["ruwho"] = this.ruWho(), this.select("ruwho", "acl_working_as", R.people().map((p) => [p, this.seat(p)] as [string, string]))}</div>`;
    const rows = R.list(), mine = rows.length ? `<ul class="of-list cw-rules">${rows.map((r) => `<li><p><strong dir="auto">${cwEsc(r.name)}</strong> · ${cwEsc(this.t(r.v.state === "published" ? "pp_e_is_on" : `fw_state_${r.v.state}`))}${r.ran ? ` · ${cwEsc(this.t("cw_ru_ran", { n: r.ran }))}` : ""}</p>${this.sentence(r.v)}<div class="acl-acts">${this.nextSteps(r.id, r.v)}</div></li>`).join("")}</ul>` : this.none();
    const langs = [...new Set(["en", ...I.convs.map((c) => c.lang), ...I.agents.flatMap((a) => a.langs)])].filter((l) => /^[a-z]{2,3}(-\w+)?$/.test(l)), groups = [...new Set(I.agents.filter((a) => !a.gone).flatMap((a) => a.groups))];
    const head = `<div class="acl-form">${this.field("runame", "crl_f_name", this.t("cw_ru_name_eg"))}${this.select("ruwhen", "fw_when", CR_WHENS.map((w) => [w, this.t(`fw_trigger_${w}`)] as [string, string]))}${when === "chat_waiting" ? this.select("rumin", "cw_ru_for", FLOW_BUILDER.chat.wait_minutes.map((n) => [String(n), this.t("sd_minutes", { n })] as [string, string])) : ""}</div>`;
    const ifs = `<h3>${cwEsc(this.t("fw_step_condition"))}</h3><p class="note">${cwEsc(this.t("cw_ru_if_rule"))}</p><div class="acl-form">${when === "chat_solved" ? "" : this.field("ruwords", "cw_ru_words", this.t("cw_ru_words_eg"))}${this.field("rulabel", "cw_ru_label", this.t("cw_ru_label_eg"))}${this.select("ruch", "sd_col_channel", [any, ...RU_CH.map((c) => [c, this.t(`sd_ch_${c}`)] as [string, string])])}${this.select("rulang", "crl_f_lang", [any, ...langs.map((l) => [l, this.langWord(l)] as [string, string])])}${this.select("ruprio", "of_col_priority", [any, ...RU_PRIO.map((p) => [p, this.t(`sd_prio_${p}`)] as [string, string])])}${this.select("ruopen", "cc_hrs", [any, ["yes", this.t("cw_ru_in")], ["no", this.t("cw_ru_out")]])}</div>`;
    const then = `<h3>${cwEsc(this.t("cw_ru_then"))}</h3><p class="note">${cwEsc(this.t("cw_ru_then_rule"))}</p><div class="acl-form">${when === "chat_solved" ? "" : `${this.select("rureply", "fw_step_chat_reply", [no, ...I.saved.filter((s) => s.owner === null).map((s) => [s.id, s.title] as [string, string])])}${this.select("rugroup", "fw_step_chat_give", [no, ...groups.map((g) => [g, this.groupWord(g)] as [string, string])])}${this.select("ruset", "fw_step_chat_priority", [no, ...RU_PRIO.map((p) => [p, this.t(`sd_prio_${p}`)] as [string, string])])}`}${this.field("ruput", "fw_step_chat_label", this.t("cw_ru_label_eg"))}${this.field("runote", "fw_step_chat_note", this.t("cw_ru_note_eg"))}</div><p class="note">${cwEsc(this.t("cw_ru_reply_rule"))}</p>`;
    const runs = R.F.runs.filter((r) => r.log.some((l) => l.step.startsWith("chat_"))).slice(-10).reverse(), did = runs.length ? `<ul class="of-list">${runs.map((r) => { const c = I.conv(r.event.record.split("|")[0]!); return `<li><bdi>${cwEsc(R.F.flow(r.flow)?.name ?? "")}</bdi> · ${cwEsc(this.t("cw_ru_chat", { n: (c?.seq ?? 0) + 1 }))} · ${r.log.filter((l) => l.step.startsWith("chat_")).map((l) => cwEsc(this.t(`fw_step_${l.step}`))).join(", ")}</li>`; }).join("")}</ul>` : `<p class="note">${cwEsc(this.t("cw_ru_none"))}</p>`;
    return `${this.top("cht_rules")}${who}${this.section("rc_rules", mine)}${this.section("cw_ru_new", `${head}${ifs}${then}<div class="acl-acts">${this.btn("ruadd", "acl_save", "primary")}</div>`)}${this.section("cw_ru_did", did)}`;
  }
  /** The rule in words: when, only if, then. */
  private sentence(v: FwVersion): string {
    const val = (s: FwStep): string => { const x = String(s.value ?? ""); return s.field === "channel" ? this.t(`sd_ch_${x}`) : s.field === "lang" ? this.langWord(x) : s.field === "priority" || s.kind === "chat_priority" ? this.t(`sd_prio_${x}`) : s.field === "open" ? this.t(s.value ? "cw_ru_in" : "cw_ru_out") : s.kind === "chat_give" ? this.groupWord(x) : s.kind === "chat_reply" ? this.replyWord(s.template ?? "") : s.kind === "chat_note" ? s.text ?? "" : x; };
    const word: Record<string, string> = { words: "cw_ru_words", label: "cw_ru_label", channel: "sd_col_channel", lang: "crl_f_lang", priority: "of_col_priority", open: "cc_hrs" }, line = (s: FwStep): string => `<li>${cwEsc(this.t(s.kind === "condition" ? word[s.field ?? ""] ?? "fw_step_condition" : `fw_step_${s.kind}`))}: <bdi>${cwEsc(val(s))}</bdi></li>`;
    const ifs = v.steps.filter((s) => s.kind === "condition"), acts = v.steps.filter((s) => s.kind !== "condition");
    return `<p><strong>${cwEsc(this.t("fw_when"))}:</strong> ${cwEsc(this.t(`fw_trigger_${v.trigger}`))}${v.on?.minutes ? ` · ${cwEsc(this.t("sd_minutes", { n: v.on.minutes }))}` : ""}</p>${ifs.length ? `<p><strong>${cwEsc(this.t("fw_step_condition"))}:</strong></p><ul>${ifs.map(line).join("")}</ul>` : ""}<p><strong>${cwEsc(this.t("cw_ru_then"))}:</strong></p><ul>${acts.map(line).join("")}</ul>`;
  }
  private nextSteps(id: string, v: FwVersion): string {
    const out: string[] = []; if (v.state === "draft") { out.push(this.btn(`rutry:${id}`, "cw_ru_try", v.simulated ? "secondary" : "primary")); if (v.simulated) out.push(this.btn(`ruask:${id}`, "cw_ru_ask", "primary")); }
    if (v.state === "in_review") out.push(this.btn(`ruyes:${id}`, "cw_ru_on", "primary")); if (v.state === "published") out.push(this.btn(`rupause:${id}`, "fw_pause")); if (v.state === "paused") out.push(this.btn(`rugo:${id}`, "fw_resume", "primary"));
    out.push(this.btn(`rudrop:${id}`, "of_grid_remove_short")); return out.join("");
  }
  private ruSaid(r: { ok: boolean; why?: string }, word: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(word, vars) } : { ok: false, text: this.t(RU_WHY[r.why ?? ""] ?? "sd_why_state", { n: FLOW_BUILDER.chat.words_chars }) }; return r.ok; }
  override act(a: string): boolean {
    const m = /^of:cw:(ruadd|rutry|ruask|ruyes|rupause|rugo|rudrop)(?::(.+))?$/.exec(a); if (!m) return super.act(a);
    const R = this.rules, by = this.ruWho(), f = this.f, id = m[2] ?? "", g = (k: string): string => f[k] ?? ""; this.note = null;
    if (m[1] === "ruadd") {
      const when = (f["ruwhen"] ?? CR_WHENS[0]) as CrWhen, gone = when === "chat_solved";
      const r: CrRule = { name: g("runame"), when, minutes: Number(f["rumin"] ?? FLOW_BUILDER.chat.wait_minutes[0]), if: { words: gone ? "" : g("ruwords"), label: g("rulabel"), channel: g("ruch"), lang: g("rulang"), priority: g("ruprio"), open: g("ruopen") as "" | "yes" | "no" }, then: { reply: gone ? "" : g("rureply"), group: gone ? "" : g("rugroup"), priority: gone ? "" : g("ruset"), label: g("ruput"), note: g("runote") } };
      if (this.ruSaid(R.add(by, r), "cw_ru_ok_saved")) for (const k of ["runame", "ruwords", "rulabel", "ruch", "rulang", "ruprio", "ruopen", "rureply", "rugroup", "ruset", "ruput", "runote"]) delete f[k];
    } else if (m[1] === "rutry") { const r = R.try(by, id); this.ruSaid(r, "cw_ru_tried", { runs: r.runs ?? 0, acts: r.acts ?? 0 }); }
    else if (m[1] === "ruask") this.ruSaid(R.ask(by, id), "cw_ru_ok_ask"); else if (m[1] === "ruyes") this.ruSaid(R.yes(by, id), "cw_ru_ok_on");
    else if (m[1] === "rupause") this.ruSaid(R.pause(by, id), "fw_ok_paused"); else if (m[1] === "rugo") this.ruSaid(R.resume(by, id), "cw_ru_ok_on"); else this.ruSaid(R.remove(by, id), "cw_ru_ok_gone");
    return true;
  }
}
