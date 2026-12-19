// Downloads the Lviv GTFS timetable and writes public/stops.json and public/hours.json (the page), and
// public/stops.csv (QGIS, Excel). Observed passes come from data/observed.json, see src/observed.py.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildTable, toCsv } from "./table.js";

const FEED = "https://track.ua-gis.com/gtfs/lviv/static.zip";
const COLUMNS = {
  fid: "fid",
  code: "Код",
  name: "Назва",
  x: "x",
  y: "y",
  buses: "Автобуси",
  trolleys: "Тролейбус",
  trams: "Трамвай",
  busPerHour: "Інтенсивність_Автобус",
  trolleyPerHour: "Інтенсивність_Тролейбус",
  tramPerHour: "Інтенсивність_Трамвай",
  modes: "Вид транспорту",
};

const res = await fetch(FEED);
if (!res.ok) throw new Error(`Feed download failed: ${res.status}`);
const dir = mkdtempSync(join(tmpdir(), "gtfs-"));
try {
  const zip = join(dir, "static.zip");
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  const read = (name) => execFileSync("unzip", ["-p", zip, `${name}.txt`], { encoding: "utf8", maxBuffer: 1 << 29 });

  const { peakHour, rows, stopIds, hours } = buildTable({
    stops: read("stops"),
    routes: read("routes"),
    calendar: read("calendar"),
    trips: read("trips"),
    stopTimes: read("stop_times"),
  });
  const keys = Object.keys(COLUMNS);
  const cells = rows.map((row) => keys.map((k) => row[k]));
  const updated = new Date().toLocaleDateString("sv", { timeZone: "Europe/Kyiv" });

  const out = (name, body) => writeFileSync(new URL(`../public/${name}`, import.meta.url), body);
  out("stops.json", JSON.stringify({ peakHour, updated, columns: Object.values(COLUMNS), rows: cells }));
  const { stops: seen, ...period } = JSON.parse(readFileSync(new URL("../data/observed.json", import.meta.url), "utf8"));
  out("hours.json", JSON.stringify({
    hours: hours.map((days) => days.map((modes) => modes.map((byHour) => (byHour.some(Boolean) ? byHour : 0)))),
    observed: { ...period, stops: stopIds.map((id) => seen[id] ?? null) },
  }));
  out("stops.csv", toCsv([Object.values(COLUMNS), ...cells]));
  console.log(`${rows.length} stops, peak ${peakHour}:00-${peakHour + 1}:00`);
} finally {
  rmSync(dir, { recursive: true });
}
