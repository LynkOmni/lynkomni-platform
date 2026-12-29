# LynkSchool

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| school:classes.read | Reads only |
| school:timetable.read | Reads only |
| school:attendance.read | Reads only |
| school:marks.read | Reads only |
| school:fees.read | Reads only |
| school:webhooks | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/school/classes | school:classes.read |
| GET /v1/school/classes/{record} | school:classes.read |
| GET /v1/school/timetable | school:timetable.read |
| GET /v1/school/timetable/{record} | school:timetable.read |
| GET /v1/school/attendance | school:attendance.read |
| GET /v1/school/attendance/{record} | school:attendance.read |
| GET /v1/school/marks | school:marks.read |
| GET /v1/school/marks/{record} | school:marks.read |
| GET /v1/school/fees | school:fees.read |
| GET /v1/school/fees/{record} | school:fees.read |

```
curl "https://api.lynkomni.com/v1/school/classes" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
