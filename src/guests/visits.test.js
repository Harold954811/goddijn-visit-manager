import test from "node:test"; import assert from "node:assert/strict";
import * as v from "./visits.js";
const T = "2026-12-26";
const visit = (o = {}) => ({ id: "a", house: "Pavillon", houseName: "Le Pavillon", place: "Le Pavillon, Mougins", start: "2026-12-24", end: "2026-12-30", guide: true,
  guests: [{ id: 1, name: "Anna Visser", code: "482107" }, { id: 2, name: "Tom Visser", code: "615390" }], ...o });
test("names", () => {
  assert.equal(v.fullNames(visit().guests), "Anna and Tom Visser");
  assert.equal(v.fullNames([{ name: "Anna Visser" }, { name: "James Reed" }]), "Anna Visser and James Reed");
  assert.equal(v.fullNames([{ name: "Cher" }]), "Cher");
});
test("page heading lines", () => {
  assert.equal(v.whereAndWhen(visit(), T), "Le Pavillon, Mougins. Here until Wednesday.");
  assert.equal(v.dateRange("2026-12-24", "2026-12-30"), "Thursday 24 to Wednesday 30 December");
  assert.equal(v.dateRange("2026-12-24", "2027-01-01"), "Thursday 24 December to Friday 1 January");
  assert.equal(v.lengthOfStay(visit(), T), "6 nights, 4 still to come");
  assert.equal(v.whereAndWhen(visit({ start: T, end: T }), T), "Le Pavillon, Mougins. Here for the day.");
});
test("extending", () => {
  const c = v.dateChange(visit(), "2026-12-24", "2027-01-01", [visit()], T);
  assert.equal(c.title, "Let Anna and Tom stay until Friday 1 January?");
  assert.deepEqual(c.lines, ["2 nights longer. Le Pavillon is free.", "They keep the same door codes, which will work until midnight on Friday.", "The guide stays open until two days after they leave."]);
  assert.equal(c.keep, "Keep Wednesday");
});
test("shortening, unchanged and impossible dates", () => {
  assert.equal(v.dateChange(visit(), "2026-12-24", "2026-12-28", [], T).title, "End the stay earlier, on Monday 28 December?");
  assert.equal(v.dateChange(visit(), "2026-12-24", "2026-12-30", [], T).ok, false);
  assert.match(v.dateChange(visit(), "2026-12-24", "", [], T).problem, /full date/);
  assert.match(v.dateChange(visit(), "2026-12-24", "2026-12-25", [], T).problem, /already passed/);
});
test("another family in the house is named; same-day changeover is free", () => {
  const other = visit({ id: "b", start: "2026-12-31", end: "2027-01-05", guests: [{ id: 3, name: "James Reed" }] });
  assert.equal(v.dateChange(visit(), "2026-12-24", "2027-01-01", [other], T).warning, "James Reed is also at Le Pavillon on some of these days.");
  assert.equal(v.dateChange(visit(), "2026-12-24", "2026-12-31", [other], T).warning, null);
});
test("one guest left after the other's access ended", () => {
  const one = visit(); one.guests[1] = { ...one.guests[1], ended: true };
  assert.match(v.dateChange(one, one.start, "2027-01-01", [], T).lines[1], /^Anna keeps the same door code,/);
  assert.equal(v.visitState(one, T), "here");
});
test("moving a future visit", () => {
  const c = v.dateChange(visit({ start: "2027-01-02", end: "2027-01-09" }), "2027-01-03", "2027-01-10", [], T);
  assert.equal(c.title, "Move the visit to Sunday 3 to Sunday 10 January?");
  assert.match(c.lines[1], /from Sunday 3 January at 05:00 until midnight on 10 January/);
});
