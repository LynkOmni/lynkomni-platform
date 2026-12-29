# LynkMedix Cover

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| medix-cover:plans.write | Makes changes |
| medix-cover:members.write | Makes changes |
| medix-cover:cover.read | Reads only |
| medix-cover:claims.read | Reads only |
| medix-cover:claims.decide | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/medix-cover/plans | medix-cover:plans.write |
| PATCH /v1/medix-cover/plans/{record} | medix-cover:plans.write |
| POST /v1/medix-cover/members | medix-cover:members.write |
| PATCH /v1/medix-cover/members/{record} | medix-cover:members.write |
| GET /v1/medix-cover/cover | medix-cover:cover.read |
| GET /v1/medix-cover/cover/{record} | medix-cover:cover.read |
| GET /v1/medix-cover/claims | medix-cover:claims.read |
| GET /v1/medix-cover/claims/{record} | medix-cover:claims.read |
| POST /v1/medix-cover/claims | medix-cover:claims.decide |
| PATCH /v1/medix-cover/claims/{record} | medix-cover:claims.decide |

```
curl "https://api.lynkomni.com/v1/medix-cover/cover" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/medix-cover/cover?after= |
| only | GET /v1/medix-cover/cover?only= |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
