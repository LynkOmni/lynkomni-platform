# LynkGuard

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| guard:assets.read | Reads only |
| guard:rules.read | Reads only |
| guard:zones.events | Reads only |
| guard:tracking.read | Reads only |
| guard:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/guard/assets | guard:assets.read |
| GET /v1/guard/assets/{record} | guard:assets.read |
| GET /v1/guard/rules | guard:rules.read |
| GET /v1/guard/rules/{record} | guard:rules.read |
| GET /v1/guard/zones | guard:zones.events |
| GET /v1/guard/zones/{record} | guard:zones.events |

```
curl "https://api.lynkomni.com/v1/guard/assets" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/guard/assets?after= |
| only | GET /v1/guard/assets?only= |

## guard:assets.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| kind | text | No |
| watched | yesno | No |
| stolen | yesno | No |
| stolen_since | time | Yes |

## guard:rules.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| moved_m | whole | Yes |
| from_minute | whole | Yes |
| to_minute | whole | Yes |
| has_zone | yesno | No |

## What your server can hear about

| Notice | Record |
|---|---|
| TheftModeOn | subject_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
