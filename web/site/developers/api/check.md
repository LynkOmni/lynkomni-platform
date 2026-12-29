# LynkCheck

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| check:checks.write | Makes changes |
| check:checks.read | Reads only |
| check:codes.write | Makes changes |
| check:codes.read | Reads only |
| check:helpers.ask | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/check/checks | check:checks.write |
| GET /v1/check/checks | check:checks.read |
| GET /v1/check/checks/{record} | check:checks.read |
| POST /v1/check/codes | check:codes.write |
| PATCH /v1/check/codes/{record} | check:codes.write |
| GET /v1/check/codes | check:codes.read |
| GET /v1/check/codes/{record} | check:codes.read |
| POST /v1/check/helpers | check:helpers.ask |

```
curl "https://api.lynkomni.com/v1/check/checks" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/check/checks" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"question":"adult","country":"RW"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/check/checks?after= |
| only | GET /v1/check/checks?only= |

## check:checks.write

| Field | Type | Optional |
|---|---|---|
| country | text | No |
| flow | text | Yes |
| person | text | Yes |
| purpose | text | Yes |
| question | text | Yes |

## check:checks.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| service | text | No |
| kind | text | No |
| result | text | No |
| reasons | list | No |

## check:codes.write

| Field | Type | Optional |
|---|---|---|
| sha256 | text | No |

## check:codes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| sha256 | text | No |
| issuer | text | No |
| state | text | No |
| made_at | time | No |

## check:helpers.ask

| Field | Type | Optional |
|---|---|---|
| shown | text | No |
| nonce | text | No |
| to | text | No |
| act | text | No |
| minor | money | Yes |
| currency | text | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| CheckResultRecorded | check |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
