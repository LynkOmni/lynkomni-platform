/** The public page "How LynkAssist works" (ASSIST UPDATE, master blueprint 75.7; build section 6): in plain words what it may do, what it
 *  never does, how sure it is, who sees what, and what has changed. Every figure comes from the registers (tools/assist_how.py). Words in
 *  the help page's pack (prefix ah_) and web/assist (at_sure_). */
import { ASSIST_HOW } from "./assisthow.generated.js";

export interface AhLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; date: (day: string) => string;
  /** LynkRian's real scores by language (core/rian_release.py public). Left out until catalog/rian-release.v1.json public.on_page says yes: then the page says nothing of it. */
  rian?: { version: string; day: string; rows: readonly { lang: string; enough: boolean; asked: number; right?: number; unsure?: number; wrong?: number }[] } }
/** The words an answer uses to say how sure it is (catalog/assist-trust.v1.json certainty; tests/test_assist_how.py keeps them the same). */
export const SURE_WORDS = ["at_sure_certain", "at_sure_likely", "at_sure_not_sure", "at_sure_dont_know"];
export const ASSIST_HOW_PATH = "/faq/how-lynkassist-works";

export function assistHowHtml(L: AhLook): string {
  const { t, esc } = L, n = (x: number): string => new Intl.NumberFormat(L.lang).format(x), k = ASSIST_HOW.kinds;
  const sec = (head: string, ...body: string[]): string => `<section class="ah-sec"><h3>${esc(t(head))}</h3>${body.join("")}</section>`, p = (key: string, v?: Record<string, string | number>): string => `<p>${esc(t(key, v))}</p>`;
  const does = ([["ah_a", k.A], ["ah_b", k.B], ["ah_c", k.C], ["ah_d", k.D]] as const).map(([w, x]) => `<li>${esc(t(w, { confirm: t("at_confirm") }))} <strong>${esc(t("ah_kinds", { n: n(x) }))}</strong></li>`).join("");
  return `<article class="ah-page"><div class="hp-btns"><button type="button" data-act="hp:how:close">${esc(t("hp_all"))}</button></div><h2>${esc(t("hp_a_assist_how_t"))}</h2><p class="hp-sum">${esc(t("ah_intro"))}</p>
    ${sec("ah_h_does", `<ol>${does}</ol>`)}
    ${sec("ah_h_never", p("ah_never"))}
    ${sec("ah_h_sure", p("ah_sure"), `<ul>${SURE_WORDS.map((w) => `<li>${esc(t(w))}</li>`).join("")}</ul>`)}
    ${L.rian ? rianHtml(L, L.rian, sec, p) : ""}
    ${sec("ah_h_sees", p("ah_sees"), p("ah_secrets"))}
    ${sec("ah_h_reads", p("ah_reads"))}
    ${sec("ah_h_memory", p("ah_memory"))}
    ${sec("ah_h_person", p("ah_person"), p("ah_wrong", { button: t("aw_btn"), n: n(ASSIST_HOW.hours.normal), urgent: n(ASSIST_HOW.hours.urgent) }))}
    ${sec("ah_h_log", `<ul>${ASSIST_HOW.log.map((x) => `<li><strong>${esc(L.date(x.day))}</strong>: ${esc(t(x.words))}</li>`).join("")}</ul>`)}</article>`;
}
function rianHtml(L: AhLook, R: NonNullable<AhLook["rian"]>, sec: (head: string, ...body: string[]) => string, p: (key: string, v?: Record<string, string | number>) => string): string {
  const n = (x: number): string => new Intl.NumberFormat(L.lang).format(x), name = (code: string): string => { try { return new Intl.DisplayNames([L.lang], { type: "language" }).of(code) ?? code; } catch { return code; } };
  const row = (r: (typeof R.rows)[number]): string => L.t(r.enough ? "ah_rian_score" : "ah_rian_few", { lang: name(r.lang), n: n(r.asked), right: n(r.right ?? 0), unsure: n(r.unsure ?? 0), wrong: n(r.wrong ?? 0) });
  return sec("ah_h_rian", p("ah_rian", { name: "LynkRian" }), p("ah_rian_sums"), p("ah_rian_private"), p("ah_rian_version", { v: R.version, day: L.date(R.day) }), `<ul>${R.rows.map((r) => `<li>${L.esc(row(r))}</li>`).join("")}</ul>`);
}
