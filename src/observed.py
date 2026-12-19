"""Counts the vehicles that really passed each stop, next to the number planned.

Reads a sibling checkout of gtfs-eta: where every vehicle was along its trip, and the timetable those
trips came from. Writes data/observed.json, which build.js turns into the page's "plan and fact" tab.
Needs pandas and pyarrow.

    python3 src/observed.py ../gtfs-eta
"""

import json
import pickle
import sys
from collections import defaultdict
from datetime import date, timedelta
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import pandas as pd

# Two full weeks whose trip ids match gtfs-eta's copy of the timetable (97-100% of trips). Later weeks
# drift from it, and a trip that cannot be matched would look like one that never ran.
DAYS = [date(2026, 9, 14) + timedelta(d) for d in range(14)]
SERVICE_DAYS = ["wednesday", "saturday", "sunday"]
NEAR_M = 60  # a vehicle first or last seen this close to a stop still counts as having been there

ETA = Path(sys.argv[1] if len(sys.argv) > 1 else "../gtfs-eta").resolve()
STATIC = ETA / "data/gtfs_static"


def day_type(day):
    return max(0, day.weekday() - 4)  # 0 weekday, 1 Saturday, 2 Sunday


def load_trips():
    """trip_id -> (mode, [(stop_id, metres along the shape)]), as gtfs-eta placed the stops."""
    sys.path.insert(0, str(ETA))  # the cache pickles gtfs-eta's own classes
    with open(STATIC / "_cache.pkl", "rb") as f:
        distances = pickle.load(f)["stop_distances"]
    read = lambda name: pd.read_csv(STATIC / f"{name}.txt", dtype=str)
    routes, trips, times, calendar = map(read, ["routes", "trips", "stop_times", "calendar"])
    trolley = routes.route_short_name.str.startswith("Тр")
    routes["mode"] = np.where(routes.route_type == "0", 2, np.where(trolley, 1, 0))
    trips = trips.merge(routes[["route_id", "mode"]], on="route_id").merge(calendar, on="service_id")
    return trips, times.merge(trips, on="trip_id"), distances


def passes_of(day):
    """{(stop, mode, hour): passes} on one day. Each planned trip counts once per stop."""
    fixes = pd.read_parquet(ETA / f"data/training/side/{day}.pos.parquet").sort_values("t", kind="stable")
    clock = pd.to_datetime(fixes.t, unit="s", utc=True).dt.tz_convert("Europe/Kyiv")
    fixes["hour"] = clock.dt.hour
    seen = {}
    for (_, trip_id, _), run in fixes.groupby(["vehicle_id", "trip_id", "run"], sort=False):
        if trip_id not in STOPS:
            continue
        along, hour = run.dist_along_m.to_numpy(), run.hour.to_numpy()
        reached = np.maximum.accumulate(along)  # GPS jitter must not undo progress
        mode, stops = STOPS[trip_id]
        for stop_id, at in stops:
            if along[0] - NEAR_M <= at <= reached[-1] + NEAR_M:
                # The last fix before it leaves, so waiting at a terminus does not shift the hour.
                i = max(0, np.searchsorted(reached, at + NEAR_M / 2, side="right") - 1)
                seen.setdefault((trip_id, stop_id), (stop_id, mode, int(hour[i])))
    counts = defaultdict(int)
    for key in seen.values():
        counts[key] += 1
    return day, dict(counts)


def init():
    global STOPS
    _, times, distances = load_trips()
    STOPS = {
        trip_id: (int(g["mode"].iloc[0]), [(s, distances[sh, s]) for s, sh in zip(g.stop_id, g.shape_id) if (sh, s) in distances])
        for trip_id, g in times.groupby("trip_id", sort=False)
    }


def main():
    days_of = [sum(day_type(d) == t for d in DAYS) for t in range(3)]
    empty = lambda: [[[[0] * 24, [0] * 24] for _ in range(3)] for _ in range(3)]
    stops = defaultdict(empty)  # stop -> [day type][mode][planned, observed][hour]

    _, times, _ = load_trips()
    times["hour"] = times.departure_time.str.split(":").str[0].astype(int) % 24
    for t, service_day in enumerate(SERVICE_DAYS):
        for (stop, mode, hour), n in times[times[service_day] == "1"].groupby(["stop_id", "mode", "hour"]).size().items():
            stops[stop][t][mode][0][hour] = int(n)

    with Pool(4, init) as pool:
        for day, counts in pool.imap_unordered(passes_of, DAYS):
            print(day, sum(counts.values()), flush=True)
            for (stop, mode, hour), n in counts.items():
                stops[stop][day_type(day)][mode][1][hour] += n
    for stop in stops.values():
        for t, modes in enumerate(stop):
            for mode, (planned, observed) in enumerate(modes):
                modes[mode] = [planned, [round(n / days_of[t], 1) for n in observed]] if any(planned) or any(observed) else 0

    out = {"from": str(DAYS[0]), "to": str(DAYS[-1]), "days": days_of, "stops": dict(sorted(stops.items()))}
    path = Path(__file__).parent.parent / "data/observed.json"
    path.write_text(json.dumps(out, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
