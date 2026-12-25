# LynkCheck

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| check:checks.write | Makes changes |
| check:checks.read | Reads only |
| check:codes.write | Makes changes |
| check:codes.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/check/checks | check:checks.write |
| PATCH /v1/check/checks/{record} | check:checks.write |
| GET /v1/check/checks | check:checks.read |
| GET /v1/check/checks/{record} | check:checks.read |
| POST /v1/check/codes | check:codes.write |
| PATCH /v1/check/codes/{record} | check:codes.write |
| GET /v1/check/codes | check:codes.read |
| GET /v1/check/codes/{record} | check:codes.read |

```
curl "https://api.lynkomni.com/v1/check/checks" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/check/codes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"sha256":"9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"}'
```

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

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
