# LynkAcademy

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| academy:courses.read | Reads only |
| academy:courses.write | Makes changes |
| academy:learners.read | Reads only |
| academy:results.read | Reads only |
| academy:webhooks | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/academy/courses | academy:courses.read |
| GET /v1/academy/courses/{record} | academy:courses.read |
| POST /v1/academy/courses | academy:courses.write |
| GET /v1/academy/learners | academy:learners.read |
| GET /v1/academy/learners/{record} | academy:learners.read |
| GET /v1/academy/results | academy:results.read |
| GET /v1/academy/results/{record} | academy:results.read |

```
curl "https://api.lynkomni.com/v1/academy/courses" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/academy/courses" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"title":"Sample: fire safety","lang":"en","lessons":[{"title":"Get out first","text":"Leave at once and close the door behind you.","minutes":3}]}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/academy/courses?after= |
| only | GET /v1/academy/courses?only= |

## academy:courses.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| title | text | No |
| state | text | No |
| version | whole | No |
| langs | list | No |
| lessons | whole | No |

## academy:courses.write

| Field | Type | Optional |
|---|---|---|
| title | text | No |
| lang | text | No |
| lessons | list | No |

## academy:learners.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| course | text | No |
| learner | text | No |
| started | day | No |
| done | day | Yes |
| lessons_done | whole | No |
| lessons_all | whole | No |

## academy:results.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| course | text | No |
| learner | text | No |
| kind | text | No |
| lesson | text | Yes |
| mark_bp | whole | Yes |
| passed | yesno | No |
| day | day | No |
| until | day | Yes |
| certificate | text | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| CourseCompleted | completion_id |
| CertificateIssued | certificate_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
