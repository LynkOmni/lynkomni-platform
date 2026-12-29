export function sfState(H, c, now, online, L) {
    if (c.step === "resolved" || c.step === "closed")
        return c.asked === null ? null : { state: "solved", values: {} };
    if (c.step === "assistant" || c.step === "joined")
        return null; // LynkAssist is always there
    if (!online)
        return { state: "offline", values: {} };
    if (c.step === "waiting") {
        if (c.incident !== null)
            return null; // a known problem: nobody is looked for
        if (!H.openFor(c.id, now))
            return { state: "closed", values: { when: L.when(c.promise) } };
        const last = [...c.audit].reverse().find((a) => a.what === "back_in_line" || a.what === "wrong_said");
        if (last?.what === "back_in_line")
            return { state: "lost", values: { name: L.name(last.why) } };
        if (last)
            return { state: "team", values: { team: L.team(c.desk) } };
        return { state: H.place(c.id, now)?.position === 1 ? "next" : "looking", values: {} };
    }
    const h = H.helpers.find((x) => x.id === c.helper), name = c.helper ? L.name(c.helper) : "";
    if (!h)
        return null;
    if (h.lost !== undefined)
        return { state: "back", values: { name } };
    if (c.on === null && c.answered === null)
        return { state: "reading", values: { name } };
    const lead = c.with[0] ?? (h.lead ? h.id : "");
    return lead ? { state: "supervisor", values: { name: L.name(lead) } } : { state: "online", values: { name } };
}
/** The step of a ticket in the person's words. */
export const sfStep = (c) => ({ assistant: "sup_s_received", waiting: "ch_find_looking", assigned: c.on === null && c.answered === null ? "ch_find_looking" : "sup_s_with", waiting_for_person: "sup_s_waiting_for_you", resolved: "sup_s_resolved", closed: "sup_s_closed", joined: "sup_s_closed" })[c.step];
export const sfOpen = (c) => !["resolved", "closed", "joined"].includes(c.step);
/** A person's own tickets, newest first: never a joined copy, never work between teams. */
export function sfMine(H, account, show = "all", words = "") {
    const w = words.trim().toLowerCase(), fit = (c) => w === "" || c.ref.toLowerCase().includes(w) || c.text.toLowerCase().includes(w) || c.messages.some((m) => m.from !== "note" && m.text.toLowerCase().includes(w));
    return H.cases.filter((c) => (c.account === account || H.isMate(c, account)) && c.step !== "joined" && c.task === null && (show === "all" || (show === "open") === sfOpen(c)) && fit(c)).reverse();
}
