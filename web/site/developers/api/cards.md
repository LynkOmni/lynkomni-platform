# LynkVCard

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| cards:cards.freeze_request | Makes changes |
| cards:limits.write | Makes changes |
| cards:statements.read | Reads only |
| cards:tracking.read | Reads only |
| cards:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/cards/cards | cards:cards.freeze_request |
| PATCH /v1/cards/cards/{record} | cards:cards.freeze_request |
| POST /v1/cards/limits | cards:limits.write |
| PATCH /v1/cards/limits/{record} | cards:limits.write |
| GET /v1/cards/statements | cards:statements.read |
| GET /v1/cards/statements/{record} | cards:statements.read |

```
curl "https://api.lynkomni.com/v1/cards/statements" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/cards/statements?after= |
| only | GET /v1/cards/statements?only= |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
