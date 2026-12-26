// Plans a visit. Per guest: a door code, the guide if wanted, a gd_visits row,
// and last the invitation. A guest whose code or row fails gets nothing at all,
// so nobody is emailed a promise that does not hold. The answer says per guest
// what happened, and the form can try the others again in the same visit.
//
// Env vars required (set in the Vercel project), here and in the other files:
//   SUPABASE_URL, SUPABASE_ANON_KEY   -- to verify the caller's session
//   DIRECTUS_VISIT_MANAGER_TOKEN      -- create+read+update on gd_visits only
//   CLOUDFLARE_ACCESS_TOKEN           -- Access: Apps and Policies edit, scoped to one account
//   RESEND_API_KEY                    -- sending access on the goddijn.net domain
//   AC_API_URL, AC_API_TOKEN          -- 2N Access Commander

import { endpoint, Problem, readDates, readEmail, readName } from "../lib/http.js";
import { createVisit, endStamp, getHouses, listTemplates, startStamp } from "../lib/directus.js";
import { createVisitor, deleteVisitor, keepCode, listVisitors } from "../lib/2n.js";
import { codePlan } from "../lib/returning.js";
import { openGuide } from "../lib/guide.js";
import { renderEmail, sendEmail, templateFor } from "../lib/email.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

export default endpoint(["POST"], async (req, creator) => {
  const { guests: input, house: houseId, startDate, endDate, visitType, guide, templateId, visitGroupId } = req.body || {};
  if (!Array.isArray(input) || !input.length || input.length > 20) throw new Problem(400, "Add at least one guest.");
  const guests = input.map((g) => ({ name: readName(g?.name), email: readEmail(g?.email) }));
  if (new Set(guests.map((g) => g.email)).size < guests.length) {
    throw new Problem(400, "Two guests have the same email address. Each guest needs their own.");
  }
  readDates(startDate, endDate);
  const house = (await getHouses()).get(houseId);
  if (!house) throw new Problem(400, "Choose a house.");

  const day = visitType === "day";
  const doors = !!house.twoNGroupId;
  const group = UUID.test(visitGroupId || "") ? visitGroupId : crypto.randomUUID();
  const templates = await listTemplates().catch((err) => {
    console.error("Email templates unavailable, using the built-in one:", err);
    return [];
  });
  const visitors = !doors ? [] : await listVisitors().catch((err) => {
    console.error("2N visitor list failed:", err);
    throw new Problem(502, "The door system isn't answering, so nobody was invited. Try again in a minute.");
  });

  const results = [];
  for (const guest of guests) {
    try {
      results.push({ ...guest, ok: true, ...(await invite(guest)) });
    } catch (err) {
      console.error(`Inviting ${guest.email} failed:`, err);
      results.push({ ...guest, ok: false, error: err instanceof Problem ? err.message : "Something went wrong." });
    }
  }
  return { visitGroupId: group, results };

  async function invite({ name, email }) {
    const door = doors ? await giveCode({ name, email }) : null;

    // On its own this opens nothing: goddijn.net also asks for a live visit.
    const guideOpen = guide === true && await openGuide(email).then(() => true, (err) => {
      console.error("Opening the guide failed:", err);
      return false;
    });

    let row;
    try {
      row = await createVisit({
        guest_name: name,
        guest_email: email,
        visit_type: day ? "Day visit" : "Multi-day stay",
        house: houseId,
        start_date: startStamp(startDate),
        end_date: endStamp(endDate),
        status: "Active",
        door_code: door?.pin || null,
        ac_visitor_id: door?.visitorId || null,
        visit_group_id: group,
        website_access: guideOpen,
      });
    } catch (err) {
      console.error("Saving the visit failed, taking the door code back:", err);
      if (door) await takeBack(door, { name, email });
      throw new Problem(502, "The visit could not be saved.");
    }

    const template = templateFor(templates, { templateId, day, guide: guideOpen, doors });
    const emailed = await sendEmail({
      creator,
      to: email,
      ...renderEmail(template, { name, email, house, start: startDate, end: endDate, code: door?.pin, guide: guideOpen, creatorName: creator.name }),
    }).then(() => true, (err) => {
      console.error("Sending the invitation failed:", err);
      return false;
    });
    return { id: row.id, code: door?.pin || null, guide: guideOpen, emailed };
  }

  async function giveCode({ name, email }) {
    const wanted = { name, email, groupId: house.twoNGroupId, startDate, endDate };
    const plan = codePlan(visitors, email);
    try {
      if (plan.kind !== "keeps") return await createVisitor(wanted);
      const { id, pin } = plan.visitor;
      await deleteVisitor(id);
      try {
        return { ...(await createVisitor({ ...wanted, pin })), returning: true };
      } catch (err) {
        await fileAgain({ name, email, pin });
        throw err;
      }
    } catch (err) {
      console.error("2N did not give a code:", err);
      throw new Problem(502, "The door system didn't make a code.");
    }
  }

  async function takeBack(door, guest) {
    try {
      await deleteVisitor(door.visitorId);
    } catch (err) {
      console.error("Taking the code back failed:", err);
      throw new Problem(502, `The visit could not be saved, but door code ${door.pin} may already work. Remove it in 2N.`);
    }
    if (door.returning) await fileAgain({ ...guest, pin: door.pin });
  }

  // Back to a code that opens nothing but is there for a next visit.
  async function fileAgain(guest) {
    await keepCode({ ...guest, groupId: house.twoNGroupId }).catch((err) => console.error("The code is no longer on file:", err));
  }
});
