# lviv-stop-intensity

**English** · [Українська](README.uk.md)

Table of every Lviv public transport stop: its routes and how many buses, trolleybuses and trams pass in the busiest morning hour.

Page: <https://lviv-stop-intensity.vbhjckfd.workers.dev>

Tabs: the table, a map with dots sized by intensity, passes for any hour and day type, average minutes between vehicles, and planned against observed passes. The address always describes the view on screen, so any of them can be shared as a link.

- **Source:** the city's GTFS timetable, `https://track.ua-gis.com/gtfs/lviv/static.zip`. Planned trips, not observed vehicles, on every tab but the last.
- **Intensity:** scheduled weekday passes per stop within one clock hour. The hour is the same for all stops: the one between 06:00 and 11:00 with the most passes across the network.
- **Observed passes:** `data/observed.json`, counted by `src/observed.py` from the vehicle positions recorded by `gtfs-eta` on 14-27 September 2026 and compared with the timetable of that time. A trip counts once per stop, in the hour it really passed. It is a fixed sample: `make deploy` does not refresh it. Fewer than planned can mean a skipped trip, a delay into the next hour or a vehicle without GPS; buses often drop out of GPS late in the evening.
- **Routes:** every route that serves the stop on any day, so a weekend-only route can be listed with no effect on intensity.
- **x / y:** latitude / longitude (WGS 84), as in the original QGIS layer. In QGIS pick `y` as the X field and `x` as the Y field when importing `stops.csv`.

```bash
make deploy   # download the timetable, rebuild public/stops.* and public/hours.json, publish to Cloudflare Workers
make test
make observed # recount observed passes; needs ../gtfs-eta, pandas and pyarrow
```

Needs Node 26+ and `unzip`; no npm dependencies. Data refreshes only when you run `make deploy`.
