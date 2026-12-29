# LynkRecover

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| recovery:retries.read | Reads only |
| recovery:retries.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/recovery/retries | recovery:retries.read |
| GET /v1/recovery/retries/{record} | recovery:retries.read |
| POST /v1/recovery/retries | recovery:retries.write |
| PATCH /v1/recovery/retries/{record} | recovery:retries.write |

```
curl "https://api.lynkomni.com/v1/recovery/retries" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/recovery/retries?after= |
| only | GET /v1/recovery/retries?only= |

## recovery:retries.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| ref | text | No |
| kind | text | No |
| amount_minor | money | No |
| currency | text | No |
| state | text | No |
| reason | text | No |
| tries | whole | No |
| next_at | time | Yes |
| opened_at | time | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
