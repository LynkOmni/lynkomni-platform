# LynkMotion API (Air)

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| motion-air:units.read | Reads only |
| motion-air:flights.read | Reads only |
| motion-air:places.read | Reads only |
| motion-air:maps.read | Reads only |
| motion-air:zones.events | Reads only |
| motion-air:tracking.read | Reads only |
| motion-air:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/motion-air/units | motion-air:units.read |
| GET /v1/motion-air/units/{record} | motion-air:units.read |
| GET /v1/motion-air/flights | motion-air:flights.read |
| GET /v1/motion-air/flights/{record} | motion-air:flights.read |
| GET /v1/motion-air/places | motion-air:places.read |
| GET /v1/motion-air/places/{record} | motion-air:places.read |
| GET /v1/motion-air/maps | motion-air:maps.read |
| GET /v1/motion-air/maps/{record} | motion-air:maps.read |
| GET /v1/motion-air/zones | motion-air:zones.events |
| GET /v1/motion-air/zones/{record} | motion-air:zones.events |

```
curl "https://api.lynkomni.com/v1/motion-air/units" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/motion-air/units?after= |
| only | GET /v1/motion-air/units?only= |

## motion-air:units.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| kind | text | No |
| airframe_s | whole | No |
| landings | whole | No |

## motion-air:flights.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| aircraft | text | No |
| ref | text | No |
| leaves_from | text | No |
| goes_to | text | No |
| state | text | No |
| leave | time | No |
| deadline | time | No |
| took_off | time | Yes |
| landed | time | Yes |
| late | yesno | No |

## What your server can hear about

| Notice | Record |
|---|---|
| FlightPlanFiled | flight_id |
| FlightOverdue | flight_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
