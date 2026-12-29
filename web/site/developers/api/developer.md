# LynkDev

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| developer:apps.read | Reads only |
| developer:apps.write | Makes changes |
| developer:plans.read | Reads only |
| developer:usage.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/developer/apps | developer:apps.read |
| GET /v1/developer/apps/{record} | developer:apps.read |
| POST /v1/developer/apps | developer:apps.write |
| PATCH /v1/developer/apps/{record} | developer:apps.write |
| GET /v1/developer/plans | developer:plans.read |
| GET /v1/developer/plans/{record} | developer:plans.read |

```
curl "https://api.lynkomni.com/v1/developer/apps" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/developer/apps?after= |
| only | GET /v1/developer/apps?only= |

## developer:apps.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| on | yesno | No |
| permissions | list | No |
| made_at | time | No |

## developer:plans.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| tier | text | No |
| every | text | No |
| normal_minor | money | No |
| pay_minor | money | No |
| currency | text | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
