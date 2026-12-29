export const SEND_FILES = ["pdf", "docx", "xlsx", "csv"];
/** A plain first check of an email address (the shared email field checks it further while it is typed). */
export const sendEmailOk = (s) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s.trim());
export class SendOut {
    items = [];
    seq = 0;
    /** Asks to send; returns a word key saying why not, or null. Nothing is sent before the person presses Send. */
    ask(a) {
        if (!SEND_FILES.includes(a.file))
            return "of_send_why_file";
        const to = a.to.trim();
        if (a.way === "email" && !sendEmailOk(to))
            return "of_send_why_email";
        if (a.way === "chat" && (!to || !a.card))
            return "of_send_why_chat";
        this.items.unshift({ id: `s${++this.seq}`, page: a.page, file: a.file, way: a.way, to, card: a.way === "chat" ? a.card ?? null : null, state: a.online ? "sent" : "queued" });
        return null;
    }
    /** The connection came back: what waited is sent now (the cloud then writes accepted, confirmed or failed). */
    online() { let n = 0; for (const i of this.items)
        if (i.state === "queued") {
            i.state = "sent";
            n++;
        } return n; }
    /** The cloud's answer for one item (sandbox cloud in the emulators; never written by the device itself). */
    cloudAnswer(id, state) {
        const i = this.items.find((x) => x.id === id);
        if (i && i.state !== "queued")
            i.state = state;
    }
}
