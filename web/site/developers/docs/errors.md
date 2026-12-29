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

Read next: https://lynkomni.com/developers/docs/repeat.md https://lynkomni.com/developers/docs/limits.md
