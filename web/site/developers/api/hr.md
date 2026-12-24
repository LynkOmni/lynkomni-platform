# LynkHR

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| hr:staff.read | Reads only |
| hr:staff.write | Makes changes |
| hr:leave.read | Reads only |
| hr:leave.write | Makes changes |
| hr:webhooks | Reads only |
| hr:tracking.read | Reads only |
| hr:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/hr/staff | hr:staff.read |
| GET /v1/hr/staff/{record} | hr:staff.read |
| POST /v1/hr/staff | hr:staff.write |
| PATCH /v1/hr/staff/{record} | hr:staff.write |
| GET /v1/hr/leave | hr:leave.read |
| GET /v1/hr/leave/{record} | hr:leave.read |
| POST /v1/hr/leave | hr:leave.write |
| PATCH /v1/hr/leave/{record} | hr:leave.write |

```
curl "https://api.lynkomni.com/v1/hr/staff" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
