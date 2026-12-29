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

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/growth/campaigns?after= |
| only | GET /v1/growth/campaigns?only= |

## growth:campaigns.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| state | text | No |
| audience | text | No |
| sent | whole | Yes |
| reached | whole | Yes |
| launched | time | Yes |
| closed | time | Yes |

## growth:audiences.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| kind | text | No |
| people | whole | Yes |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
