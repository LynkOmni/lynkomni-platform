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

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
