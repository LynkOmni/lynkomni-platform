# LynkProj

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| projects:projects.read | Reads only |
| projects:projects.write | Makes changes |
| projects:tasks.read | Reads only |
| projects:tasks.write | Makes changes |
| projects:time.read | Reads only |
| projects:webhooks | Reads only |
| projects:tracking.read | Reads only |
| projects:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/projects/projects | projects:projects.read |
| GET /v1/projects/projects/{record} | projects:projects.read |
| POST /v1/projects/projects | projects:projects.write |
| PATCH /v1/projects/projects/{record} | projects:projects.write |
| GET /v1/projects/tasks | projects:tasks.read |
| GET /v1/projects/tasks/{record} | projects:tasks.read |
| POST /v1/projects/tasks | projects:tasks.write |
| PATCH /v1/projects/tasks/{record} | projects:tasks.write |
| GET /v1/projects/time | projects:time.read |
| GET /v1/projects/time/{record} | projects:time.read |

```
curl "https://api.lynkomni.com/v1/projects/projects" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-8",
      "name": "Sample project",
      "method": "list"
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/projects/projects" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"name":"Sample project"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| project | GET /v1/projects/tasks?project= |
| project | GET /v1/projects/time?project= |
| after | GET /v1/projects/projects?after= |
| only | GET /v1/projects/projects?only= |

## projects:projects.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| method | text | No |

## projects:projects.write

| Field | Type | Optional |
|---|---|---|
| name | text | No |
| method | text | Yes |

## projects:tasks.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| project | text | No |
| title | text | No |
| state | text | No |
| priority | text | No |
| due_day | whole | Yes |
| days | whole | No |
| waits_on | list | No |

## projects:tasks.write

| Field | Type | Optional |
|---|---|---|
| project | text | No |
| title | text | No |
| priority | text | Yes |
| due_day | whole | Yes |
| days | whole | Yes |

## projects:time.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| project | text | No |
| minutes | whole | No |
| billable | yesno | No |
| approved | yesno | No |
| billed | yesno | No |

## What your server can hear about

| Notice | Record |
|---|---|
| TaskCreated | task_id |
| TaskStateChanged | task_id |
| MilestoneReached | milestone_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
