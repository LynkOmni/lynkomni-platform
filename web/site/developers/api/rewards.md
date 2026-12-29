# LynkRewards

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| rewards:points.read | Reads only |
| rewards:points.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/rewards/points | rewards:points.read |
| GET /v1/rewards/points/{record} | rewards:points.read |
| POST /v1/rewards/points | rewards:points.write |
| PATCH /v1/rewards/points/{record} | rewards:points.write |

```
curl "https://api.lynkomni.com/v1/rewards/points" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/rewards/points" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"member":"practice-member","sale":"order-1001","total_minor":2500}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/rewards/points?after= |
| only | GET /v1/rewards/points?only= |

## rewards:points.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| points | whole | No |
| level | whole | Yes |
| since | day | No |
| vouchers | whole | No |

## rewards:points.write

| Field | Type | Optional |
|---|---|---|
| member | text | No |
| sale | text | No |
| total_minor | money | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
