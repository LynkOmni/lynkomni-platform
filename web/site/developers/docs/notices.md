# Notices

LynkOmni tells your server when a record is new or has changed. A notice carries the record's number only.

Check the signature of every notice before you trust it. Refuse one that is more than 5 minutes old.

```
import { createHmac, timingSafeEqual } from "node:crypto";

export function trusted(secret, header, body) {
  const parts = header.split(",").map((p) => p.split("="));
  const t = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!/^[0-9]+$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${t}.${body}`).digest("hex"));
  return parts.some(([k, v = ""]) => k === "v1" && v.length === want.length && timingSafeEqual(Buffer.from(v), want));
}
```

Answer with a status from 200 to 299 at once, and do the work afterwards. Otherwise LynkOmni tries again for 72 hours.

This address failed for three days, so it was stopped.

The same notice can come twice, or in another order. Keep the numbers you have seen.

Or the address of a queue, bus, stream or topic in your own cloud. LynkOmni never asks for its key.

Each request's number, time, permission and answer go there, never its content.

```json
{"type":"requests","app":"app_...","live":true,"sequence":7,"requests":[
  {"request_id":"req_...","at":"2026-12-29T14:02:11Z","method":"GET","permission":"pos:sales.read","status":200,"reason":null,"ms":38,
   "key_id":"...","business":"...","place":null,"address":"203.0.113.7"}]}
```

Read next: https://lynkomni.com/developers/docs/events.md https://lynkomni.com/developers/docs/practice.md
