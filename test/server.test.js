// The real files in api/ against the stand-in world: node --test
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { ENV, createWorld, run } from "../preview/world.js";
import { STANDING, VISITS } from "../lib/cloudflare.js";
import { addDays, todayISO } from "../src/guests/visits.js";
import create from "../api/create-visit.js";
import update from "../api/update-visit.js";
import revoke from "../api/revoke-visit.js";
import access from "../api/website-access.js";
import list from "../api/list-visits.js";
import { buildVisits } from "../src/guests/fromServer.js";

Object.assign(process.env, ENV);
console.error = () => {}; // failures below are provoked on purpose
const today = todayISO(), day = (n) => addDays(today, n), noon = (n) => new Date(`${day(n)}T12:00:00Z`);
let w;
beforeEach(() => { w = createWorld(today); globalThis.fetch = w.fetch; });
const soon = () => new Date(Date.now() + 1000); // a stopped code's window ends at this very moment
const row = (id) => w.visits.find((v) => v.id === id);
const emails = (policy) => w.policies[policy].include.map((r) => r.email?.email).filter(Boolean);
const doorsDown = (method) => { w.fail = (c) => c.service === "doors" && (!method || c.method === method); };
const plan = (guests, extra = {}) => run(create, "POST", { guests, house: "Parfumeur", startDate: day(20), endDate: day(25), visitType: "stay", guide: true, ...extra });

test("only signed-in, allowed people get in", async () => {
  w.fail = (c) => c.service === "auth";
  assert.equal((await run(list, "GET")).status, 401);
  w.fail = () => false;
  const inner = w.fetch;
  globalThis.fetch = (u, o) => (String(u).includes("auth.test") ? new Response(JSON.stringify({ email: "stranger@example.com" })) : inner(u, o));
  for (const [h, m] of [[list, "GET"], [create, "POST"], [update, "PATCH"], [revoke, "POST"], [access, "DELETE"]]) assert.equal((await run(h, m, {})).status, 403);
});

test("new visit: a code each, the guide, and an email with the right code", async () => {
  const { status, body } = await plan([{ name: "Lotte Smit", email: "Lotte@Example.com " }, { name: "Mr Jansen", email: "jansen@example.com" }]);
  assert.equal(status, 200);
  const [lotte, jansen] = body.results;
  assert.match(lotte.code, /^\d{6}$/); assert.notEqual(lotte.code, jansen.code);
  assert.ok(w.opens(lotte.code, noon(22)) && !w.opens(lotte.code, noon(0)) && !w.opens(lotte.code, noon(26)));
  assert.ok(w.mayReadGuide("lotte@example.com") && w.mayReadGuide("jansen@example.com"));
  assert.equal(w.sent.length, 2);
  assert.match(w.sent[0].html, new RegExp(`Hi Lotte,[\\s\\S]*${lotte.code}`)); assert.match(w.sent[1].html, /Hi Mr Jansen,/);
  assert.doesNotMatch(w.sent[0].html + w.sent[0].subject, /\{\{|\d{4}-\d\d-\d\d/);
  assert.deepEqual(w.sent[0].bcc, ["harold@goddijn.net", "corinne@goddijn.net"]);
  assert.equal(row(lotte.id).visit_group_id, row(jansen.id).visit_group_id);
});

test("a returning guest keeps the code; one with a running visit gets a second and the first keeps working", async () => {
  const { body } = await plan([{ name: "Peter Bakker", email: "peter@example.com" }, { name: "Anna Visser", email: "anna@example.com" }]);
  assert.equal(body.results[0].code, "640218"); assert.ok(w.opens("640218", noon(22)));
  assert.notEqual(body.results[1].code, "482107"); assert.ok(w.opens("482107"));
});

test("no doors, no guide: the email mentions neither", async () => {
  const { body } = await plan([{ name: "Lotte Smit", email: "lotte@example.com" }], { house: "Rome", guide: false });
  assert.equal(body.results[0].code, null);
  assert.doesNotMatch(w.sent[0].html, /door code|goddijn\.net|\{\{/); assert.match(w.sent[0].html, /Example Street/);
  assert.ok(!emails(VISITS).includes("lotte@example.com"));
});

test("day visit: door wording, one date", async () => {
  await plan([{ name: "Lotte Smit", email: "lotte@example.com" }], { house: "Gardien", startDate: today, endDate: today, visitType: "day", guide: false });
  assert.equal(w.sent[0].subject, "Your door code for Loveland");
  await plan([{ name: "Eva Smit", email: "eva@example.com" }], { house: "Gardien", startDate: today, endDate: today, visitType: "day", guide: true });
  assert.match(w.sent[1].html, /at <strong>Loveland<\/strong> on <strong>/); assert.match(w.sent[1].subject, /^Welcome to Loveland — \w+ \d+ \w+$/);
});

test("door system down: nobody is invited, nothing is saved or sent", async () => {
  doorsDown();
  const { status, body } = await plan([{ name: "Lotte Smit", email: "lotte@example.com" }]);
  assert.equal(status, 502); assert.match(body.error, /nobody was invited/);
  assert.equal(w.visits.length, 7); assert.equal(w.sent.length, 0);
});

test("one of two fails: she gets nothing, and trying again joins the same visit", async () => {
  let n = 0;
  w.fail = (c) => c.service === "doors" && c.method === "POST" && ++n === 2;
  const { body } = await plan([{ name: "Lotte Smit", email: "lotte@example.com" }, { name: "Eva Smit", email: "eva@example.com" }]);
  assert.deepEqual(body.results.map((r) => r.ok), [true, false]);
  assert.equal(w.sent.length, 1); assert.ok(!emails(VISITS).includes("eva@example.com"));
  const again = await plan([{ name: "Eva Smit", email: "eva@example.com" }], { visitGroupId: body.visitGroupId });
  assert.equal(row(again.body.results[0].id).visit_group_id, body.visitGroupId);
});

test("a returning guest's old code never comes alive because something failed", async () => {
  let n = 0;
  w.fail = (c) => c.service === "doors" && c.method === "POST" && ++n === 1;
  assert.equal((await plan([{ name: "Peter Bakker", email: "peter@example.com" }])).body.results[0].ok, false);
  assert.ok(!w.opens("640218", soon())); assert.ok(w.visitors.some((v) => v.pin === "640218"));
  w.fail = (c) => c.service === "directus" && c.method === "POST";
  assert.equal((await plan([{ name: "Peter Bakker", email: "peter@example.com" }])).body.results[0].ok, false);
  assert.ok(!w.opens("640218", noon(22))); assert.equal(w.sent.length, 0);
});

test("email or guide failing is reported, not hidden", async () => {
  w.fail = (c) => c.service === "email" || c.service === "cloudflare";
  const [r] = (await plan([{ name: "Lotte Smit", email: "lotte@example.com" }])).body.results;
  assert.deepEqual([r.ok, r.emailed, r.guide], [true, false, false]); assert.equal(row(r.id).website_access, false);
});

test("bad input is refused before anything happens", async () => {
  const ok = { name: "Lotte Smit", email: "lotte@example.com" };
  for (const [guests, extra] of [[[]], [[{ name: "", email: ok.email }]], [[{ name: "L", email: "lotte@" }]], [[ok, ok]], [[ok], { house: "Loveland Maison Principale" }], [[ok], { endDate: day(19) }], [[ok], { startDate: "2027-02-30" }]]) {
    assert.equal((await plan(guests, extra)).status, 400);
  }
  assert.ok(!w.calls.some((c) => c.method !== "GET"));
});

const move = (extra = {}) => run(update, "PATCH", { ids: [2, 3], startDate: day(-2), endDate: day(6), sendEmail: true, ...extra });

test("longer stay: the same codes work on the new last day, and both hear about it", async () => {
  assert.ok(!w.opens("482107", noon(6)));
  assert.equal((await move()).status, 200);
  for (const pin of ["482107", "615390"]) assert.ok(w.opens(pin) && w.opens(pin, noon(6)) && !w.opens(pin, noon(7)));
  assert.equal(row(2).end_date, `${day(6)}T23:59:59.000Z`);
  assert.ok(w.visitors.some((v) => v.id === row(2).ac_visitor_id));
  assert.deepEqual(w.sent.map((m) => m.to[0]), ["anna@example.com", "tom@example.com"]); assert.match(w.sent[0].subject, /has been extended/);
});

test("shorter stay: codes stop earlier, plain wording, no email if not wanted", async () => {
  await move({ endDate: day(1) });
  assert.ok(w.opens("482107") && !w.opens("482107", noon(3))); assert.match(w.sent[0].subject, /^New dates for Loveland/);
  await move({ endDate: day(2), sendEmail: false }); assert.equal(w.sent.length, 2);
});

for (const [name, nth] of [["first", 1], ["second", 2]]) {
  test(`new dates fail at the ${name} code: both keep the old dates and codes`, async () => {
    let n = 0;
    w.fail = (c) => c.service === "doors" && c.method === "POST" && ++n === nth;
    const { status, body } = await move();
    assert.equal(status, 502); assert.match(body.error, /nothing has changed/);
    for (const pin of ["482107", "615390"]) assert.ok(w.opens(pin) && w.opens(pin, noon(4)) && !w.opens(pin, noon(5)));
    for (const id of [2, 3]) { assert.equal(row(id).end_date, `${day(4)}T23:59:59.000Z`); assert.ok(w.visitors.some((v) => v.id === row(id).ac_visitor_id)); }
    assert.equal(w.sent.length, 0);
    w.fail = () => false;
    assert.equal((await move()).status, 200); assert.ok(w.opens("615390", noon(6)));
  });
}

test("database fails after the door moved: the door goes back", async () => {
  let n = 0;
  w.fail = (c) => c.service === "directus" && c.method === "PATCH" && ++n === 1;
  assert.equal((await move()).status, 502);
  assert.ok(w.opens("482107") && !w.opens("482107", noon(6)));
});

test("a code that got lost halfway is named, and trying again repairs it", async () => {
  doorsDown("POST");
  const { body } = await move();
  assert.match(body.error, /Anna Visser's code 482107 does not work now/);
  w.fail = () => false;
  assert.equal((await move()).status, 200); assert.ok(w.opens("482107"));
});

test("guide: closing signs out and shuts it, opening brings it back; doors untouched", async () => {
  await run(update, "PATCH", { ids: [2, 3], guide: false });
  assert.ok(!w.mayReadGuide("anna@example.com") && !w.mayReadGuide("tom@example.com") && w.opens("482107"));
  assert.deepEqual(w.signedOut, ["anna@example.com", "tom@example.com"]);
  await run(update, "PATCH", { ids: [2, 3], guide: true });
  assert.ok(w.mayReadGuide("tom@example.com"));
});

test("a mistyped address: the new one gets the invitation and the guide, the old one loses it", async () => {
  await run(update, "PATCH", { ids: [2], guestName: "Anna Visser", guestEmail: "anna.visser@example.com", sendEmail: true });
  assert.deepEqual(w.sent.map((m) => m.to[0]), ["anna.visser@example.com"]); assert.match(w.sent[0].html, /482107/);
  assert.ok(w.mayReadGuide("anna.visser@example.com")); assert.ok(!emails(VISITS).includes("anna@example.com"));
  assert.equal(w.visitors.find((v) => v.pin === "482107").email, "anna.visser@example.com"); assert.ok(w.opens("482107"));
});

test("end access for one: his code stops, hers does not; the saved code returns next time", async () => {
  assert.equal((await run(revoke, "POST", { ids: [3], saveCodes: true })).status, 200);
  assert.ok(!w.opens("615390", soon()) && w.opens("482107")); assert.ok(!w.mayReadGuide("tom@example.com") && w.mayReadGuide("anna@example.com"));
  assert.equal(row(3).status, "Revoked");
  assert.equal((await plan([{ name: "Tom Visser", email: "tom@example.com" }])).body.results[0].code, "615390");
});

test("end access without saving: the code is gone everywhere", async () => {
  await run(revoke, "POST", { ids: [2, 3], saveCodes: false });
  assert.ok(!w.visitors.some((v) => ["482107", "615390"].includes(v.pin))); assert.equal(row(2).door_code, null);
});

test("end access while the door system is down: says the code still works, and never shows it as ended", async () => {
  doorsDown();
  const { status, body } = await run(revoke, "POST", { ids: [2, 3], saveCodes: true });
  assert.equal(status, 502); assert.match(body.error, /Anna Visser and Tom Visser still works\..*The guide is closed\./);
  assert.equal(row(2).status, "Active"); assert.ok(!w.mayReadGuide("anna@example.com"));
  w.fail = () => false;
  assert.equal((await run(revoke, "POST", { ids: [2, 3], saveCodes: true })).status, 200); assert.ok(!w.opens("482107", soon()));
});

test("ending one visit leaves another visit's guide open", async () => {
  await plan([{ name: "Anna Visser", email: "anna@example.com" }]);
  await run(revoke, "POST", { ids: [2], saveCodes: true });
  assert.ok(emails(VISITS).includes("anna@example.com"));
});

test("lasting access: the family's Microsoft sign-in rule survives adding and ending", async () => {
  const microsoft = () => w.policies[STANDING].include.some((r) => r.azureAD);
  assert.equal((await run(access, "POST", { name: "Lotte Smit", email: "lotte@example.com", house: "Rome" })).status, 200);
  assert.ok(microsoft() && emails(STANDING).includes("lotte@example.com")); assert.equal(w.visits.at(-1).visit_type, "Standing access");
  assert.equal((await run(access, "POST", { name: "Lotte Smit", email: "lotte@example.com", house: "Rome" })).status, 409);
  assert.equal((await run(access, "DELETE", { email: "lotte@example.com" })).status, 200);
  assert.ok(microsoft() && !emails(STANDING).includes("lotte@example.com")); assert.equal(w.visits.at(-1).status, "Revoked");
  assert.equal(w.policies[STANDING].session_duration, "720h");
  assert.equal((await run(access, "DELETE", { email: "corinne@goddijn.net" })).status, 400); assert.ok(emails(STANDING).includes("corinne@goddijn.net"));
});

test("someone who always has access is called what their newest visit says, in any order", () => {
  const rows = [1, 2, 3].map((id) => ({ id, guest_name: `Name ${id}`, guest_email: "Sophie@example.com", house: "Rome", start_date: day(-9), end_date: day(-8), status: "Active" }));
  for (const order of [rows, [...rows].reverse(), [rows[2], rows[0], rows[1]]]) {
    assert.equal(buildVisits(order, [{ email: "sophie@example.com", allHouses: true }], []).find((v) => v.always).guests[0].name, "Name 3");
  }
});
