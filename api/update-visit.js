// Changes a running or planned visit. One request does one of three things:
//   { ids, startDate, endDate, sendEmail }           new dates
//   { ids, guide: true | false }                     open or close the guide
//   { ids: [id], guestName, guestEmail, sendEmail }  correct one guest
//
// `ids` are the gd_visits rows of the visit, one per guest. New dates apply to
// every door code or to none: if one fails, the ones already done go back.

import { endpoint, Problem, readDates, readEmail, readIds, readName } from "../lib/http.js";
import { dayOf, endStamp, getHouses, listTemplates, listVisits, startStamp, updateVisit } from "../lib/directus.js";
import { replaceVisitor } from "../lib/2n.js";
import { closeGuide, openGuide } from "../lib/guide.js";
import { DATES_CHANGED, renderEmail, sendEmail, templateFor } from "../lib/email.js";

export default endpoint(["PATCH"], async (req, creator) => {
  const body = req.body || {};
  const ids = readIds(body.ids);
  const rows = await listVisits(`&filter[id][_in]=${ids.join(",")}`);
  if (rows.length !== new Set(ids).size || rows.some((r) => r.status === "Revoked")) {
    throw new Problem(409, "This visit has changed in the meantime. Go back to Guests and open it again.");
  }
  const houses = await getHouses();
  const context = { rows, houses, creator };
  if (body.startDate !== undefined) return changeDates(context, body);
  if (typeof body.guide === "boolean") return setGuide(context, body.guide);
  if (body.guestName !== undefined && rows.length === 1) return correctGuest(context, body);
  throw new Problem(400, "Nothing to change.");
});

// A code typed in by hand has no visitor in 2N, so the app cannot change it.
const inTwoN = (row) => !!row.ac_visitor_id;
const byHand = (rows) => rows.filter((r) => r.door_code && !r.ac_visitor_id).map((r) => r.guest_name);

function door(row, houses, change = {}) {
  const groupId = houses.get(row.house)?.twoNGroupId;
  if (!groupId) throw new Problem(409, "This house has no doors in 2N, so its codes can't be changed here.");
  return {
    name: row.guest_name, email: row.guest_email, groupId, pin: row.door_code,
    startDate: dayOf(row.start_date), endDate: dayOf(row.end_date), ...change,
  };
}

/** Moves one door code and records the visitor that now carries it. */
async function changeDoor(row, houses, change) {
  const before = door(row, houses);
  try {
    const now = await replaceVisitor(row.ac_visitor_id, before, { ...before, ...change });
    return { ac_visitor_id: now.visitorId, door_code: now.pin };
  } catch (err) {
    console.error(`2N change for visit ${row.id} failed:`, err);
    if (err.restored) await updateVisit(row.id, { ac_visitor_id: err.restored.visitorId });
    throw new Problem(502, err.lost
      ? `The door system failed halfway. ${row.guest_name}'s code ${row.door_code} does not work now. Try again, or add it by hand in 2N.`
      : "The door system didn't answer, so nothing has changed. Try again in a minute.");
  }
}

async function changeDates({ rows, houses, creator }, { startDate, endDate, sendEmail: wantsEmail }) {
  readDates(startDate, endDate);
  const done = [];
  try {
    for (const row of rows) {
      const moved = inTwoN(row) ? await changeDoor(row, houses, { startDate, endDate }) : {};
      const now = { ...row, ...moved, start_date: startStamp(startDate), end_date: endStamp(endDate) };
      done.push({ row, now, moved: inTwoN(row) });
      await updateVisit(row.id, { ...moved, start_date: now.start_date, end_date: now.end_date });
    }
  } catch (err) {
    await putBack(done, houses);
    throw err;
  }

  const notEmailed = [];
  if (wantsEmail) {
    const longer = rows.every((r) => dayOf(r.start_date) === startDate && dayOf(r.end_date) < endDate);
    const templates = longer ? await listTemplates().catch(() => []) : [];
    const template = templates.find((t) => t.template_type === "extension") || DATES_CHANGED;
    for (const { now } of done) {
      try {
        await sendEmail({ creator, to: now.guest_email, ...message(template, now, houses, creator) });
      } catch (err) {
        console.error("Sending the new dates failed:", err);
        notEmailed.push(now.guest_name);
      }
    }
  }
  return { ok: true, notEmailed, byHand: byHand(rows) };
}

async function putBack(done, houses) {
  for (const { row, now, moved } of done.reverse()) {
    try {
      const old = { startDate: dayOf(row.start_date), endDate: dayOf(row.end_date) };
      const back = moved ? await changeDoor(now, houses, old) : {};
      await updateVisit(row.id, { ...back, start_date: row.start_date, end_date: row.end_date });
    } catch (err) {
      console.error(`Putting visit ${row.id} back failed:`, err);
      throw new Problem(502, `Only part of this worked. Check ${row.guest_name}'s dates and door code before you try again.`);
    }
  }
}

async function setGuide({ rows }, open) {
  for (const row of rows) {
    if (open) await openGuide(row.guest_email);
    else await closeGuide(row.guest_email, rows.map((r) => r.id));
    await updateVisit(row.id, { website_access: open });
  }
  return { ok: true };
}

async function correctGuest({ rows: [row], houses, creator }, { guestName, guestEmail, sendEmail: wantsEmail }) {
  const change = { name: readName(guestName), email: readEmail(guestEmail) };
  const old = row.guest_email.toLowerCase();
  const moved = inTwoN(row) ? await changeDoor(row, houses, change) : {};
  const now = { ...row, ...moved, guest_name: change.name, guest_email: change.email };
  await updateVisit(row.id, { ...moved, guest_name: now.guest_name, guest_email: now.guest_email });
  if (change.email !== old && row.website_access !== false) {
    await openGuide(change.email);
    await closeGuide(old);
  }
  let notEmailed = [];
  if (wantsEmail) {
    const template = templateFor(await listTemplates().catch(() => []), {
      day: row.visit_type === "Day visit", guide: row.website_access !== false, doors: !!row.door_code,
    });
    await sendEmail({ creator, to: change.email, ...message(template, now, houses, creator) }).catch((err) => {
      console.error("Sending the invitation again failed:", err);
      notEmailed = [change.name];
    });
  }
  return { ok: true, notEmailed };
}

const message = (template, row, houses, creator) => renderEmail(template, {
  name: row.guest_name, email: row.guest_email,
  house: houses.get(row.house) || { propertyName: row.house },
  start: dayOf(row.start_date), end: dayOf(row.end_date),
  code: row.door_code, guide: row.website_access !== false, creatorName: creator.name,
});
