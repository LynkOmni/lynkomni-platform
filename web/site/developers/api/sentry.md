# LynkSentry

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| sentry:alerts.read | Reads only |
| sentry:alerts.events | Reads only |
| sentry:incidents.read | Reads only |
| sentry:tracking.read | Reads only |
| sentry:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/sentry/alerts | sentry:alerts.read |
| GET /v1/sentry/alerts/{record} | sentry:alerts.read |
| GET /v1/sentry/alerts | sentry:alerts.events |
| GET /v1/sentry/alerts/{record} | sentry:alerts.events |
| GET /v1/sentry/incidents | sentry:incidents.read |
| GET /v1/sentry/incidents/{record} | sentry:incidents.read |

```
curl "https://api.lynkomni.com/v1/sentry/alerts" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
