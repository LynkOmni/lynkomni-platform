# LynkEssential

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| essentials:purchases.request | Makes changes |
| essentials:purchases.read | Reads only |
| essentials:tracking.read | Reads only |
| essentials:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/essentials/purchases | essentials:purchases.request |
| PATCH /v1/essentials/purchases/{record} | essentials:purchases.request |
| GET /v1/essentials/purchases | essentials:purchases.read |
| GET /v1/essentials/purchases/{record} | essentials:purchases.read |

```
curl "https://api.lynkomni.com/v1/essentials/purchases" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/essentials/purchases?after= |
| only | GET /v1/essentials/purchases?only= |

## essentials:purchases.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| service | text | No |
| country | text | No |
| state | text | No |
| amount_minor | money | No |
| amount_currency | text | No |
| total_minor | money | No |
| currency | text | No |
| made_at | time | No |
| delivered_at | time | Yes |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
