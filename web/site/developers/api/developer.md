# LynkDev

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| developer:apps.read | Reads only |
| developer:apps.write | Makes changes |
| developer:usage.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/developer/apps | developer:apps.read |
| GET /v1/developer/apps/{record} | developer:apps.read |
| POST /v1/developer/apps | developer:apps.write |
| PATCH /v1/developer/apps/{record} | developer:apps.write |

```
curl "https://api.lynkomni.com/v1/developer/apps" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## developer:apps.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| on | yesno | No |
| permissions | list | No |
| made_at | time | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
