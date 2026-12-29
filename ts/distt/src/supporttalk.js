const ST_DESK = { general: "sud_d_general", account: "sud_d_account", billing: "sud_d_billing", payments: "sud_d_payments", technical: "sud_d_technical", storefront: "sud_d_storefront", ads_report: "sud_d_ads_report", advertisers: "sud_d_advertisers", organisations: "sud_d_organisations", health: "sud_d_health", developers: "sud_d_developers", complaints: "sud_d_complaints", safety: "sud_d_safety", security: "sud_d_security" };
const ST_PRODUCT = { motion: "LynkMotion", trace: "LynkTrace", guard: "LynkGuard", sentry: "LynkSentry" };
/** A team's name: its own word, or its product's name. */
export const supTeam = (t, d) => ST_PRODUCT[d] ?? t(ST_DESK[d]);
export function supportTalk(H, c, o) {
    const msgs = [], said = c.messages.filter((m) => m.from !== "note"), waits = o.queued ?? 0, lead = (who) => !!H.helpers.find((h) => h.id === who)?.lead;
    const line = (key, at, kind, values) => { msgs.push({ id: `${c.id}-${key}`, author: "system", out: false, text: "", at, state: "accepted", line: { kind, values } }); };
    /** Who is in the conversation: one helper at a time, and the leads who joined, who stay. */
    let helper = "";
    const leads = new Set();
    const here = (who) => who === helper || leads.has(who);
    const join = (who, at, key, stays = false) => { if (stays)
        leads.add(who);
    else
        helper = who; line(`j-${key}`, at, lead(who) ? "supervisor_joined" : "joined", { name: o.name(who) }); };
    let k = 0;
    const upTo = (at) => {
        for (; k < c.lines.length && c.lines[k].at <= at; k++) {
            const l = c.lines[k];
            if (l.kind === "supervisor_joined") {
                join(l.who, l.at, `s${k}`, true);
                continue;
            }
            if (l.kind === "supervisor_left") {
                leads.delete(l.who);
                line(`l-${k}`, l.at, l.kind, { name: o.name(l.who), next: o.name(l.to) });
                continue;
            }
            if (l.kind === "solved" || l.kind === "reopened") {
                line(`l-${k}`, l.at, l.kind, {});
                continue;
            }
            if (!here(l.who))
                join(l.who, l.at, `b${k}`);
            line(`l-${k}`, l.at, l.kind, l.kind === "passed" ? { from: o.name(l.who), to: o.name(l.to), team: o.team?.(l.desk) ?? "" } : { name: o.name(l.who), next: o.name(l.to) });
            helper = l.to;
            leads.clear();
        }
    };
    said.forEach((m, i) => {
        upTo(m.from === "helper" ? m.at : m.at - 1);
        if (m.from === "helper" && !here(m.who))
            join(m.who, m.at, String(i));
        const hid = m.covered ? o.covered?.(c.messages.indexOf(m)) : null, other = m.from === "person" && m.who !== c.account && m.who !== o.me && o.esc ? `<span class="ch-note" dir="auto">${o.esc(o.name(m.who))}</span>` : "";
        msgs.push({ id: `${c.id}-${i}`, author: m.from === "assist" ? "assistant" : m.from === "person" ? "customer" : "support", out: m.who === o.me, text: hid ? hid.text : m.text, at: m.at, ...(hid || other ? { noteHtml: hid ? hid.noteHtml + other : other } : {}),
            state: i < said.length - waits ? "accepted" : "queued", times: { written: m.at }, ...(m.from === "helper" ? { from: { name: o.name(m.who), supervisor: lead(m.who) } } : {}) });
    });
    upTo(Number.MAX_SAFE_INTEGER);
    const live = (c.step === "assigned" || c.step === "waiting_for_person") && c.helper && (c.on !== null || c.answered !== null) ? c.helper : ""; // still reading: not in the chat yet
    if (live && !here(live))
        join(live, o.now, "now");
    return { msgs, live, lead };
}
