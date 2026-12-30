# Identity check

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| identity:identity.start | Makes changes |
| identity:identity.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/identity/identity | identity:identity.start |
| PATCH /v1/identity/identity/{record} | identity:identity.start |
| GET /v1/identity/identity | identity:identity.read |
| GET /v1/identity/identity/{record} | identity:identity.read |

```
curl "https://api.lynkomni.com/v1/identity/identity" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/identity/identity?after= |
| only | GET /v1/identity/identity?only= |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
