# LynkSurvey

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| survey:surveys.read | Reads only |
| survey:surveys.write | Makes changes |
| survey:answers.read | Reads only |
| survey:results.read | Reads only |
| survey:webhooks | Reads only |
| survey:tracking.read | Reads only |
| survey:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/survey/surveys | survey:surveys.read |
| GET /v1/survey/surveys/{record} | survey:surveys.read |
| POST /v1/survey/surveys | survey:surveys.write |
| GET /v1/survey/answers | survey:answers.read |
| GET /v1/survey/answers/{record} | survey:answers.read |
| GET /v1/survey/results | survey:results.read |
| GET /v1/survey/results/{record} | survey:results.read |

```
curl "https://api.lynkomni.com/v1/survey/surveys" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/survey/surveys" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"contact":"person@example.com"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/survey/surveys?after= |
| only | GET /v1/survey/surveys?only= |

## survey:surveys.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| state | text | No |

## survey:surveys.write

| Field | Type | Optional |
|---|---|---|
| contact | text | No |

## survey:answers.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| survey | text | No |
| way | text | No |
| at | time | No |
| answers | list | No |

## What your server can hear about

| Notice | Record |
|---|---|
| SurveyAnswerReceived | answer_id |
| SurveyResultsVerified | survey_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
