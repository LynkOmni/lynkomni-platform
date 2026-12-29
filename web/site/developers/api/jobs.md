# LynkJobs

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| jobs:jobs.read | Reads only |
| jobs:jobs.write | Makes changes |
| jobs:applications.read | Reads only |
| jobs:offers.write | Makes changes |
| jobs:webhooks | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/jobs/jobs | jobs:jobs.read |
| GET /v1/jobs/jobs/{record} | jobs:jobs.read |
| POST /v1/jobs/jobs | jobs:jobs.write |
| PATCH /v1/jobs/jobs/{record} | jobs:jobs.write |
| GET /v1/jobs/applications | jobs:applications.read |
| GET /v1/jobs/applications/{record} | jobs:applications.read |
| POST /v1/jobs/offers | jobs:offers.write |
| PATCH /v1/jobs/offers/{record} | jobs:offers.write |

```
curl "https://api.lynkomni.com/v1/jobs/jobs" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/jobs/jobs?after= |
| only | GET /v1/jobs/jobs?only= |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
