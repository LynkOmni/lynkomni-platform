---
name: lynkomni
description: Build on LynkOmni's APIs. Use it for any code that calls api.lynkomni.com or receives LynkOmni's signed notices.
---

# Your first request

Practice shops and a practice server. Nothing here reaches a real business.

1. Make an app and choose what it may do.

2. Make a practice place. It is a made-up business of your own.

3. Make a practice key for that place and copy it.

Put the key in LYNKOMNI_KEY on your computer, so it is never written in your code.

4. Send this request. It lists the products of your practice place.

```
curl "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

5. Now make a product of your own.

```
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"name":"Sample soap","price_minor":1500}'
```


# Keys

A practice key reaches sample data only. A live key reaches the businesses that said yes.

Send the key in the Authorization header of every request.

Never put a key in public code or in an app that people install. A key seen in public is stopped at once.

It is shown only this once. Copy it and keep it in a safe place.

When you replace a key, the old one works for 24 more hours.

Optional. The key then works only from these addresses.

A pass does part of what its key does and ends by itself. Give it to a program instead of the key.

```json
curl -X POST "https://api.lynkomni.com/v1/pass" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -d '{"scopes":["pos:sales.read"],"minutes":15}'

{"pass":"lk_pass_...","scopes":["pos:sales.read"],"ends":"2026-12-29T14:15:00Z"}
```

Every change to this app, its keys, team and addresses. Kept for one year.


# Send a change only once

If the connection breaks, send the same request again with the same Idempotency-Key. You get the first answer again, and nothing is done twice.

```
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"name":"Sample soap","price_minor":1500}'
```

LynkOmni remembers each Idempotency-Key for 30 days.


# Money, amounts and time

Money is a whole number in the smallest unit of its currency.

Quantities are whole thousandths: 2000 means 2.

Times are in UTC.

A list shows 50 records at a time. To get the next ones, send the last record's number as after.

```
curl "https://api.lynkomni.com/v1/pos/catalog?after=sample-1" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```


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


# How many requests you can send

When the status is 429, wait as many seconds as Retry-After says.

Each answer to a live key says how many requests are left today: RateLimit-Remaining.

You pay for calls above your plan only up to the limit you set.

No limit is set, so calls above the plan are refused and cost nothing.


# Permissions

An app asks for permissions, and each business allows them one by one.

Ask only for what the app needs.

A new permission waits until each business allows it.

A business can take a permission back at any time. After that, each request is refused with no_consent.

No API gives out card numbers, PINs, ID numbers or a customer's position. None moves money without a person's yes.


# Errors and how to fix them

| Error | Status | What to do |
|---|---|---|
| address_blocked | 403 | This address is blocked. The app's owner can take it off the list. |
| agent_day | 429 | This agent used all its calls for today. |
| agent_only | 403 | This key belongs to an AI agent. Use it only at the agents' door. |
| agent_stopped | 403 | Agents are stopped. |
| agent_waits | 429 | Too many changes wait for your yes. Answer those first. |
| app_stopped | 403 | The app is stopped. Its owner can switch it on. |
| bad_key | 401 | The key is not known. Copy the whole key again. |
| body_too_big | 413 | The body is too big or nested too deep. Send less in one request. |
| cap_reached | 402 | Your monthly limit is reached. Raise it or wait for next month. |
| coming_soon | 503 | Coming to your country soon. |
| day_used_up | 429 | The calls of today are used up. They start again at midnight UTC. |
| key_ended | 401 | The key has ended. Make a new one. |
| key_stopped | 401 | The key was stopped. Make a new one. |
| maintenance | 503 | We are working on it. Nothing you saved is lost. |
| never_changes | 409 | This kind of record never changes once it is made. Make a new one that corrects it. |
| never_here | 403 | This is never done through an API. The person does it themselves in LynkOmni. |
| no_consent | 403 | The business has not allowed this. Ask it to say yes under Connected apps. |
| no_fields | 422 | The request has no fields. Send at least one. |
| no_key | 401 | The request has no key. Send your key with it. |
| not_found | 404 | There is no such record in this practice place. Check its number. |
| our_side | 500 | Something went wrong on our side. Try again with the same Idempotency-Key. |
| place_gone | 404 | The practice place of this key is gone. Make a key for another place. |
| plan_needed | 402 | The plan does not include this. Move to a plan that includes it. |
| practice_only | 422 | This looks like a real card number. Practice places take made-up data only. |
| refused | 422 | The service itself said no. Read its reason and change the request. |
| repeat_key_changed | 409 | This Idempotency-Key was used for another request. Use a new value. |
| repeat_key_needed | 400 | A request that makes something needs an Idempotency-Key. Send a new value each time. |
| repeat_running | 409 | The first request with this Idempotency-Key is still running. Try again in a moment. |
| rule_day | 429 | This automation has run the most it may today. |
| scope_missing | 403 | The key does not have this permission. Make a key that has it. |
| too_big | 422 | This is more than a practice place holds. Send fewer or shorter fields. |
| too_fast | 429 | Too many requests in one second. Wait a moment. |
| unknown_api | 404 | There is no such API. Check the name. |
| unknown_scope | 400 | This API has no such permission. Choose one from the list. |
| unknown_version | 400 | There is no such version. Choose one from the list. |
| version_ended | 410 | This version has ended. Move to the current version. |
| wrong_fields | 422 | Some fields are missing, wrong or not known here. Look at the list of fields of this permission. |
| wrong_method | 405 | At this address, GET reads, POST makes and PATCH changes a record. |
| wrong_network | 403 | The key is not allowed from this network. Add the address to the key. |

## How to cause an error in practice

401 no_key

```json
curl "https://api.lynkomni.com/v1/pos/catalog"
```

401 bad_key

```json
curl "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer lk_test_wrong"
```

403 scope_missing

```json
curl "https://api.lynkomni.com/v1/hr/staff" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

404 not_found

```json
curl "https://api.lynkomni.com/v1/pos/catalog/none" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

400 repeat_key_needed

```json
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name":"Sample soap","price_minor":1500}'
```

409 repeat_key_changed

```json
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Idempotency-Key: try-1" \
  -H "Content-Type: application/json" \
  -d '{"name":"Sample soap","price_minor":1500}'
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Idempotency-Key: try-1" \
  -H "Content-Type: application/json" \
  -d '{"name":"Sample soap","price_minor":1600}'
```

422 wrong_fields

```json
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Idempotency-Key: try-2" \
  -H "Content-Type: application/json" \
  -d '{"name":"Sample soap","price_minor":"15.00"}'
```

422 practice_only

```json
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Idempotency-Key: try-3" \
  -H "Content-Type: application/json" \
  -d '{"name":"4111 1111 1111 1111","price_minor":1500}'
```


Every API: https://lynkomni.com/developers/openapi.json

