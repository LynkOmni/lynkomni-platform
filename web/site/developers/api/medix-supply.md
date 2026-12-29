# LynkMedix Supply

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| medix-supply:orders.read | Reads only |
| medix-supply:orders.write | Makes changes |
| medix-supply:recalls.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/medix-supply/orders | medix-supply:orders.read |
| GET /v1/medix-supply/orders/{record} | medix-supply:orders.read |
| POST /v1/medix-supply/orders | medix-supply:orders.write |
| PATCH /v1/medix-supply/orders/{record} | medix-supply:orders.write |
| POST /v1/medix-supply/recalls | medix-supply:recalls.write |
| PATCH /v1/medix-supply/recalls/{record} | medix-supply:recalls.write |

```
curl "https://api.lynkomni.com/v1/medix-supply/orders" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/medix-supply/orders?after= |
| only | GET /v1/medix-supply/orders?only= |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
