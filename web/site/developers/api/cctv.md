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

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/cctv/cameras?after= |
| only | GET /v1/cctv/cameras?only= |

## cctv:cameras.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| site | text | No |
| name | text | No |
| place | text | No |
| state | text | No |
| since | time | No |
| off | yesno | No |

## cctv:clips.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| camera | text | No |
| start | time | No |
| end | time | No |
| size | whole | No |
| sha256 | text | No |

## cctv:alarms.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| site | text | No |
| camera | text | Yes |
| kind | text | No |
| level | text | No |
| at | time | No |
| times | whole | No |
| seen | yesno | No |
| done | yesno | No |
| outcome | text | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| CameraHealthChanged | camera_id |
| CameraAlarmRaised | alarm_id |
| CameraAlarmClosed | alarm_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
