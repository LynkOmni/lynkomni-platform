# LynkAttend

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| attendance:people.read | Reads only |
| attendance:people.write | Makes changes |
| attendance:checkins.read | Reads only |
| attendance:visitors.read | Reads only |
| attendance:hours.read | Reads only |
| attendance:webhooks | Reads only |
| attendance:tracking.read | Reads only |
| attendance:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/attendance/people | attendance:people.read |
| GET /v1/attendance/people/{record} | attendance:people.read |
| POST /v1/attendance/people | attendance:people.write |
| PATCH /v1/attendance/people/{record} | attendance:people.write |
| GET /v1/attendance/checkins | attendance:checkins.read |
| GET /v1/attendance/checkins/{record} | attendance:checkins.read |
| GET /v1/attendance/visitors | attendance:visitors.read |
| GET /v1/attendance/visitors/{record} | attendance:visitors.read |
| GET /v1/attendance/hours | attendance:hours.read |
| GET /v1/attendance/hours/{record} | attendance:hours.read |

```
curl "https://api.lynkomni.com/v1/attendance/people" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/attendance/people?after= |
| only | GET /v1/attendance/people?only= |

## attendance:people.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| place | text | No |
| state | text | No |

## attendance:checkins.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| person | text | No |
| place | text | No |
| in_at | time | No |
| out_at | time | Yes |
| minutes | whole | Yes |

## attendance:visitors.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| place | text | No |
| in_at | time | No |

## attendance:hours.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| from_day | day | No |
| to_day | day | No |
| minutes | whole | No |

## What your server can hear about

| Notice | Record |
|---|---|
| CheckedIn | record_id |
| CheckedOut | record_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
