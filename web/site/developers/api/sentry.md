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

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/sentry/alerts?after= |
| only | GET /v1/sentry/alerts?only= |

## sentry:alerts.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| alert | text | No |
| level | text | No |
| at | time | No |

## sentry:incidents.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| level | text | No |
| opened | time | No |
| taken | yesno | No |
| closed | time | Yes |
| outcome | text | Yes |
| alerts | whole | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
