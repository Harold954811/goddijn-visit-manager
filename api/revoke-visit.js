// Ends access now, for the gd_visits rows in `ids`: { ids, saveCodes }.
//
// The door comes first. A row only becomes Revoked once its code has stopped,
// so the app never shows someone as gone while their code still opens a door.
// If 2N fails, the guide is closed anyway and the answer says whose code still
// works. Rows are kept, never deleted: they are the record of who had access.

import { endpoint, Problem, readIds } from "../lib/http.js";
import { getHouses, listVisits, updateVisit } from "../lib/directus.js";
import { deleteVisitor, keepCode } from "../lib/2n.js";
import { closeGuide } from "../lib/guide.js";

export default endpoint(["POST"], async (req) => {
  const ids = readIds(req.body?.ids);
  const save = req.body.saveCodes !== false;
  const houses = await getHouses();
  const rows = (await listVisits(`&filter[id][_in]=${ids.join(",")}`)).filter((r) => r.status !== "Revoked");
  const stillWorking = [];
  const notSaved = [];
  let guideClosed = false;

  for (const row of rows) {
    const change = { status: "Revoked" };
    let stopped = true;
    if (row.ac_visitor_id) {
      try {
        await deleteVisitor(row.ac_visitor_id);
        const kept = save && await file(row, houses.get(row.house)?.twoNGroupId);
        if (save && !kept) notSaved.push(row.guest_name);
        change.ac_visitor_id = kept ? kept.visitorId : null;
        if (!kept) change.door_code = null;
      } catch (err) {
        console.error(`2N could not stop the code of visit ${row.id}:`, err);
        stopped = false;
        guideClosed ||= row.website_access !== false;
        stillWorking.push(row.guest_name);
      }
    }
    await updateVisit(row.id, stopped ? change : { website_access: false });
    // A revoked visit already shows nothing on goddijn.net; this also ends the
    // sign-in. When the door failed it is the only thing that closes the guide.
    await closeGuide(row.guest_email.toLowerCase(), [row.id]).catch((err) => {
      console.error("Closing the guide failed:", err);
    });
  }

  if (stillWorking.length) {
    const names = stillWorking.join(" and ");
    throw new Problem(502, `The door system didn't answer, so the code of ${names} still works. Try again in a minute, or remove ${stillWorking.length > 1 ? "them" : "it"} in 2N.${guideClosed ? " The guide is closed." : ""}`);
  }
  return { ok: true, notSaved, byHand: rows.filter((r) => r.door_code && !r.ac_visitor_id).map((r) => r.guest_name) };
});

async function file(row, groupId) {
  if (!groupId || !row.door_code) return null;
  return keepCode({ name: row.guest_name, email: row.guest_email, groupId, pin: row.door_code }).catch((err) => {
    console.error("The code stopped but is not kept on file:", err);
    return null;
  });
}
