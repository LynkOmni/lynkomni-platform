# LynkStat

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| analytics:reports.read | Reads only |
| analytics:exports.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/analytics/exports | analytics:exports.read |
| GET /v1/analytics/exports/{record} | analytics:exports.read |

```
curl "https://api.lynkomni.com/v1/analytics/exports" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/analytics/exports?after= |
| only | GET /v1/analytics/exports?only= |

## analytics:exports.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| every | text | No |
| format | text | No |
| next_days | list | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
