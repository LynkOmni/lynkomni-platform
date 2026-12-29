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
| GET /v1/jobs/applications | jobs:applications.read |
| GET /v1/jobs/applications/{record} | jobs:applications.read |
| POST /v1/jobs/offers | jobs:offers.write |

```
curl "https://api.lynkomni.com/v1/jobs/jobs" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/jobs/jobs" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"title":"Sample baker","words":"Sample job: you bake bread in the early morning.","kind":"full_time","where":"on_site","country":"RW","town":"Riverside","pay_min_minor":42000,"pay_max_minor":56000,"currency":"RWF","per":"month","must":["Baking"],"places":1,"last_day":"2027-03-01","free_for_people":true}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/jobs/jobs?after= |
| only | GET /v1/jobs/jobs?only= |

## jobs:jobs.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| title | text | No |
| kind | text | No |
| where | text | No |
| country | text | No |
| town | text | No |
| pay_min_minor | money | No |
| pay_max_minor | money | No |
| currency | text | No |
| per | text | No |
| places | whole | No |
| places_left | whole | No |
| state | text | No |
| last_day | day | No |
| opened_day | day | Yes |
| applied | whole | No |

## jobs:jobs.write

| Field | Type | Optional |
|---|---|---|
| title | text | No |
| words | text | No |
| kind | text | No |
| where | text | No |
| country | text | Yes |
| town | text | Yes |
| pay_min_minor | money | Yes |
| pay_max_minor | money | Yes |
| currency | text | Yes |
| per | text | No |
| must | list | Yes |
| nice | list | Yes |
| languages | list | Yes |
| criteria | list | Yes |
| hours_week | whole | Yes |
| start_day | day | Yes |
| hide_names | yesno | Yes |
| places | whole | Yes |
| last_day | day | No |
| free_for_people | yesno | No |

## jobs:applications.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| job | text | No |
| stage | text | No |
| ended | text | Yes |
| reason | text | Yes |
| way | text | No |
| sent_day | day | No |
| answer_by | day | No |
| changed_day | day | No |

## jobs:offers.write

| Field | Type | Optional |
|---|---|---|
| application | text | No |
| amount_minor | money | No |
| start_day | day | No |
| open_days | whole | Yes |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
