import assert from "node:assert/strict";
import { test } from "node:test";
import { headway, passesAt, planAndFact, readState } from "../public/views.js";

const day = (at) => Array.from({ length: 24 }, (_, h) => at[h] ?? 0);
const limits = { tabs: ["table", "map"], hours: [5, 6, 7, 8], hour: 8 };

test("reads the passes of each mode in one hour, where 0 stands for a mode that never calls", () => {
  assert.deepEqual(passesAt([[day({ 8: 12 }), 0, day({ 8: 3 })]], 0, 8), [12, 0, 3]);
});

test("headway is minutes between vehicles, and blank when none come", () => {
  assert.equal(headway(12), 5);
  assert.equal(headway(7), 8.6);
  assert.equal(headway(0), null);
});

test("compares plan and fact for one mode or all of them", () => {
  const stop = [[[day({ 8: 10 }), day({ 8: 7.5 })], 0, [day({ 8: 6 }), day({ 8: 6.5 })]]];
  assert.deepEqual(planAndFact(stop, 0, 8, 0), [10, 7.5, -2.5, 75]);
  assert.deepEqual(planAndFact(stop, 0, 8, null), [16, 14, -2, 88]);
});

test("a stop GPS never saw has no fact, rather than zero vehicles", () => {
  const unseen = [[[day({ 8: 10 }), day({})], 0, [day({ 8: 6 }), day({ 8: 6 })]]];
  assert.deepEqual(planAndFact(unseen, 0, 8, 0), [10, null, null, null]);
  assert.deepEqual(planAndFact(unseen, 0, 8, null), [16, null, null, null]);
  assert.deepEqual(planAndFact(null, 0, 8, null), [null, null, null, null]);
});

test("an hour with nothing planned has no percentage", () => {
  assert.deepEqual(planAndFact([[[day({ 9: 1 }), day({ 8: 1, 9: 1 })], 0, 0]], 0, 8, 0), [0, 1, 1, null]);
});

test("restores a shared view from the address", () => {
  assert.deepEqual(readState("?tab=map&day=2&hour=7&mode=1&sort=3&desc=1&q=%D0%A230", limits),
    { tab: "map", day: 2, hour: 7, mode: 1, sort: 3, desc: true, q: "Т30" });
});

test("falls back to the defaults on a damaged address", () => {
  const defaults = { tab: "table", day: 0, hour: 8, mode: null, sort: null, desc: false, q: "" };
  assert.deepEqual(readState("", limits), defaults);
  assert.deepEqual(readState("?tab=x&day=9&hour=99&mode=-1&sort=1.5", limits), defaults);
});
