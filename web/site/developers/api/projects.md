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

## What your server can hear about

| Notice | Record |
|---|---|
| TaskCreated | task_id |
| TaskStateChanged | task_id |
| MilestoneReached | milestone_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
