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
| PATCH /v1/academy/courses/{record} | academy:courses.write |
| GET /v1/academy/learners | academy:learners.read |
| GET /v1/academy/learners/{record} | academy:learners.read |
| GET /v1/academy/results | academy:results.read |
| GET /v1/academy/results/{record} | academy:results.read |

```
curl "https://api.lynkomni.com/v1/academy/courses" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
