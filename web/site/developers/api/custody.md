# Custody check

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| custody:custody.check | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/custody/custody | custody:custody.check |
| GET /v1/custody/custody/{record} | custody:custody.check |

```
curl "https://api.lynkomni.com/v1/custody/custody" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
