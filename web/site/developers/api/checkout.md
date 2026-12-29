# LynkCart

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| checkout:paylinks.write | Makes changes |
| checkout:paylinks.read | Reads only |
| checkout:tracking.read | Reads only |
| checkout:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/checkout/paylinks | checkout:paylinks.write |
| PATCH /v1/checkout/paylinks/{record} | checkout:paylinks.write |
| GET /v1/checkout/paylinks | checkout:paylinks.read |
| GET /v1/checkout/paylinks/{record} | checkout:paylinks.read |

```
curl "https://api.lynkomni.com/v1/checkout/paylinks" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/checkout/paylinks" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"kind":"pay_link","amount_minor":2500}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/checkout/paylinks?after= |
| only | GET /v1/checkout/paylinks?only= |

## checkout:paylinks.write

| Field | Type | Optional |
|---|---|---|
| kind | text | No |
| amount_minor | money | Yes |
| days | whole | Yes |
| ref | text | Yes |

## checkout:paylinks.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| currency | text | No |
| total_minor | money | Yes |
| paid_minor | money | No |
| state | text | No |
| made_at | time | No |
| ends_at | time | No |
| ref | text | Yes |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
