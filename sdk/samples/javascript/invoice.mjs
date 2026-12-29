// Makes an invoice, even without internet: the change waits in a file and is sent the next time, only once.
import { LynkOmni } from "./lynkomni.mjs";

const [customer = "sample-4", amount = "1500"] = process.argv.slice(2);
const kit = new LynkOmni({ base: process.env.LYNKOMNI_BASE || undefined });
const box = kit.outbox("waiting.json"), before = box.refused.length;
box.put("POST", "/v1/invoicing/invoices", { customer, lines: [{ quantity_thousandths: 1000, unit_minor: Number(amount) }] });
const sent = await box.send();
for (const { answer } of sent.accepted) console.log(`Made ${answer.number}: ${answer.total_minor} ${answer.currency}`);
for (const no of box.refused.slice(before)) console.log(`Refused: ${no.why}`);
if (sent.waiting) console.log(`No internet. Kept, and sent next time: ${sent.waiting}`);
