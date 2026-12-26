# LynkCCTV

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| cctv:cameras.read | Reads only |
| cctv:clips.read | Reads only |
| cctv:alarms.read | Reads only |
| cctv:alarms.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/cctv/cameras | cctv:cameras.read |
| GET /v1/cctv/cameras/{record} | cctv:cameras.read |
| GET /v1/cctv/clips | cctv:clips.read |
| GET /v1/cctv/clips/{record} | cctv:clips.read |
| GET /v1/cctv/alarms | cctv:alarms.read |
| GET /v1/cctv/alarms/{record} | cctv:alarms.read |
| GET /v1/cctv/alarms | cctv:alarms.events |
| GET /v1/cctv/alarms/{record} | cctv:alarms.events |

```
curl "https://api.lynkomni.com/v1/cctv/cameras" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## cctv:cameras.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| site | text | No |
| place | text | Yes |
| state | text | No |
| since | time | No |

## cctv:clips.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| site | text | No |
| cameras | list | No |
| from_at | time | No |
| to_at | time | No |
| sha256 | text | No |
| made_at | time | No |

## cctv:alarms.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| site | text | No |
| camera | text | No |
| kind | text | No |
| level | text | No |
| state | text | No |
| outcome | text | Yes |
| at | time | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
