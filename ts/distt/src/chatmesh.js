/** LynkChat's answers without internet through LynkMesh (catalog/chat-world.v1.json 5): each waiting answer goes, sealed for the cloud, to a
 *  device nearby that may reach the internet first. The device that carries it cannot read it. An answer stays queued or sent until the cloud's
 *  own signed word comes back. LynkMesh is a door handed in (ts/src/meshlive.ts LiveMesh fits it); services/chat_world.py from_mesh is the cloud's side. */
import { CHAT } from "./chat.generated.js";
import { mask } from "./chat.js";
import { OfflineDesk } from "./chatreach.js";
const cqId = (ref) => `chat-${ref}`.slice(0, 80);
/** Gives LynkMesh what waits and was not given yet; how many packets were made. */
export function cqGive(d, m) {
    let n = 0;
    const give = (ref, p) => { if (m.state(cqId(ref)) !== null)
        return; m.batch(cqId(ref), JSON.stringify(p)); n += 1; }, safe = (x) => ({ ...x, text: mask(CHAT, x.text).text });
    for (const a of d.waiting)
        give(a.ref, { v: 1, answers: d.waiting.slice(0, d.waiting.indexOf(a) + 1).filter((x) => x.conv === a.conv).map(safe), heard: d.heard.filter((h) => h.conv === a.conv).map(safe) });
    for (const h of d.heard)
        if (!d.waiting.some((a) => a.conv === h.conv))
            give(h.ref, { v: 1, answers: [], heard: [safe(h)] });
    return n;
}
/** Takes the cloud's answers that came back through the mesh: what is in leaves the list, what a colleague answered meanwhile is held. */
export function cqHear(d, m) { let sent = 0, held = 0; for (const a of [...d.waiting]) {
    const s = m.state(cqId(a.ref));
    if (s !== "accepted" && s !== "failed")
        continue;
    d.arrived(a.ref, s === "accepted");
    if (s === "accepted")
        sent += 1;
    else
        held += 1;
} return { sent, held }; }
/** The word beside a waiting answer. */
export const cqWord = (m, ref) => (m.state(cqId(ref)) === "sent" ? "sent" : "queued");
const cqText = (x) => typeof x === "string" && x.length > 0 && x.length <= 4000;
/** The cloud's side on the shared inbox: true when the packet is in, false when its answer is held for its writer. Brought twice, it changes nothing. */
export function cqTake(I, text, at) {
    let p;
    try {
        p = JSON.parse(text);
    }
    catch {
        return false;
    }
    if (p?.v !== 1 || !Array.isArray(p.heard) || !Array.isArray(p.answers))
        return false;
    const d = new OfflineDesk();
    for (const h of p.heard) {
        if (![h?.ref, h?.conv, h?.text].every(cqText) || !Number.isInteger(h.at))
            return false;
        d.hear(h);
    }
    if (d.restore(p.answers.map((a) => JSON.stringify(a))) !== p.answers.length)
        return false;
    OfflineDesk.settle(I, [d], at);
    const last = p.answers.at(-1);
    return !last || !d.held.some((x) => x.ref === last.ref);
}
