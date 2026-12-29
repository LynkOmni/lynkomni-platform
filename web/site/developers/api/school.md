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

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/school/classes?after= |
| only | GET /v1/school/classes?only= |

## school:classes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| learners | whole | Yes |
| subjects | list | No |

## school:timetable.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| group | text | No |
| subject | text | No |
| room | text | No |
| weekday | whole | No |
| period | whole | No |

## school:attendance.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| group | text | No |
| day | day | No |
| part | whole | No |
| here | whole | Yes |
| away | whole | Yes |

## school:marks.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| group | text | No |
| subject | text | No |
| term | text | No |
| title | text | No |
| most | whole | No |
| marked | whole | Yes |
| mean_bp | whole | Yes |

## school:fees.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| term | text | No |
| total_minor | money | No |
| owed_minor | money | No |
| currency | text | No |
| next_due | day | Yes |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
