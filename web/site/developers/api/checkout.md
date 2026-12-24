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

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
