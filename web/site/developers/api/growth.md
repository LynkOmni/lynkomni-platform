# LynkGrow

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| growth:campaigns.read | Reads only |
| growth:audiences.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/growth/campaigns | growth:campaigns.read |
| GET /v1/growth/campaigns/{record} | growth:campaigns.read |
| GET /v1/growth/audiences | growth:audiences.read |
| GET /v1/growth/audiences/{record} | growth:audiences.read |

```
curl "https://api.lynkomni.com/v1/growth/campaigns" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
