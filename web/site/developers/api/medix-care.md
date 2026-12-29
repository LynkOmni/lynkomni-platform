# LynkMedix Care

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| medix-care:visits.read | Reads only |
| medix-care:visits.write | Makes changes |
| medix-care:records.read_with_consent | Makes changes |
| medix-care:counts.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/medix-care/visits | medix-care:visits.read |
| GET /v1/medix-care/visits/{record} | medix-care:visits.read |
| POST /v1/medix-care/visits | medix-care:visits.write |
| PATCH /v1/medix-care/visits/{record} | medix-care:visits.write |
| POST /v1/medix-care/records | medix-care:records.read_with_consent |
| PATCH /v1/medix-care/records/{record} | medix-care:records.read_with_consent |
| GET /v1/medix-care/counts | medix-care:counts.read |
| GET /v1/medix-care/counts/{record} | medix-care:counts.read |

```
curl "https://api.lynkomni.com/v1/medix-care/visits" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/medix-care/visits?after= |
| only | GET /v1/medix-care/visits?only= |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
