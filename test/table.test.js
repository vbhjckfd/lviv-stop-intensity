import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTable, toCsv } from "../src/table.js";

// Two stops. On a weekday the 08 hour is busiest; Sunday trips must not count.
const feed = {
  stops: `stop_id,stop_code,stop_name,stop_lat,stop_lon
s1,0576,"Ринок, площа (576)",49.8,24.03
s2,,Опера (12),49.9,24.04
s3,,Порожня (77-01),49.7,24.05`,
  routes: `route_id,route_short_name,route_type
1,А10,3
2,А02,3
3,Тр33,3
4,Т01,0`,
  calendar: `service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday
wd,1,1,1,1,1,0,0
su,0,0,0,0,0,0,1`,
  trips: `route_id,service_id,trip_id
1,wd,a
1,wd,b
2,wd,c
3,wd,d
4,su,e`,
  stopTimes: `trip_id,arrival_time,departure_time,stop_id,stop_sequence
a,08:00:00,08:00:00,s1,1
a,09:00:00,09:00:00,s2,2
b,08:59:00,08:59:00,s1,1
c,07:59:00,07:59:00,s1,1
d,08:30:00,08:30:00,s1,1
d,17:00:00,17:00:00,s2,2
d,17:01:00,17:01:00,s2,3
d,17:02:00,17:02:00,s2,4
d,17:03:00,17:03:00,s2,5
e,08:10:00,08:10:00,s1,1
e,07:10:00,07:10:00,s2,2`,
};

test("counts weekday passes per mode in the busiest morning hour", () => {
  const { peakHour, rows } = buildTable(feed);
  assert.equal(peakHour, 8); // not 17, which has more passes but is not morning
  assert.deepEqual(rows, [
    { fid: 1, code: "12", name: "Опера", x: 49.9, y: 24.04, buses: "А10", trolleys: "Тр33", trams: "Т01", busPerHour: 0, trolleyPerHour: 0, tramPerHour: 0, modes: "А/Тр/Т" },
    { fid: 2, code: "77-01", name: "Порожня", x: 49.7, y: 24.05, buses: "", trolleys: "", trams: "", busPerHour: 0, trolleyPerHour: 0, tramPerHour: 0, modes: "" },
    { fid: 3, code: "576", name: "Ринок, площа", x: 49.8, y: 24.03, buses: "А02 А10", trolleys: "Тр33", trams: "Т01", busPerHour: 2, trolleyPerHour: 1, tramPerHour: 0, modes: "А/Тр/Т" },
  ]);
});

test("rejects a feed with no weekday morning service", () => {
  assert.throws(() => buildTable({ ...feed, stopTimes: "trip_id,departure_time,stop_id" }), /morning/);
});

test("CSV quotes names that contain commas or quotes", () => {
  const csv = toCsv([["a", "b"], ["Ринок, площа", 'К-тр "Львів"']]);
  assert.equal(csv, 'a,b\n"Ринок, площа","К-тр ""Львів"""\n');
});

test("uses the stop's own code when its name repeats a neighbour's", () => {
  const stops = `stop_id,stop_code,stop_name,stop_lat,stop_lon
s1,125,Центр (125),49.8,24.03
s2,127,Центр (125),49.8,24.04
s3,0074-01,Соборна,49.8,24.05`;
  assert.deepEqual(buildTable({ ...feed, stops }).rows.map((r) => r.code), ["74-01", "125", "127"]);
});

test("gives every stop its passes by day type, mode and hour", () => {
  const { stopIds, hours } = buildTable(feed);
  assert.deepEqual(stopIds, ["s2", "s3", "s1"]); // same order as rows
  const at = (stop, day, mode) => Object.entries(hours[stopIds.indexOf(stop)][day][mode]).filter(([, n]) => n);
  assert.deepEqual(at("s1", 0, 0), [["7", 1], ["8", 2]]); // weekday buses
  assert.deepEqual(at("s2", 0, 1), [["17", 4]]); // weekday trolleybuses
  assert.deepEqual(at("s1", 2, 2), [["8", 1]]); // Sunday trams
  assert.deepEqual(at("s1", 1, 0), []); // nothing on Saturday
});

test("counts a pass after midnight in the small hours", () => {
  const { stopIds, hours } = buildTable({ ...feed, stopTimes: feed.stopTimes + "\nd,24:10:00,24:10:00,s3,6" });
  assert.equal(hours[stopIds.indexOf("s3")][0][1][0], 1);
});
