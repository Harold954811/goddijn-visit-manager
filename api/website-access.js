// People who always have access to www.goddijn.net, without a visit.
//   GET                          who they are
//   POST   { name, email, house} give someone lasting access
//   DELETE { email }             end it now
//
// Signing in is one thing, seeing a house another. Family (@goddijn.net) and
// the people in gd_trusted_emails see every house. Anyone else sees only the
// house of a visit, so lasting access for them is a "Standing access" row that
// runs ten years.

import { endpoint, Problem, readEmail, readName } from "../lib/http.js";
import { fetchTrustedEmails } from "../lib/auth.js";
import { createVisit, endStamp, getHouses, listVisits, startStamp, updateVisit } from "../lib/directus.js";
import { STANDING, allowEmail, listEmails, removeEmail } from "../lib/cloudflare.js";
import { closeGuide } from "../lib/guide.js";

const isFamily = (email) => email.endsWith("@goddijn.net");

export default endpoint(["GET", "POST", "DELETE"], async (req) => {
  if (req.method === "GET") {
    const [emails, trusted] = await Promise.all([listEmails(STANDING), fetchTrustedEmails()]);
    return { people: emails.map((email) => ({ email, family: isFamily(email), allHouses: isFamily(email) || trusted.has(email) })) };
  }

  const email = readEmail(req.body?.email);
  if (isFamily(email)) throw new Problem(400, "This is a family account. Its access is managed in Microsoft, not here.");

  if (req.method === "POST") {
    const name = readName(req.body.name);
    const allHouses = (await fetchTrustedEmails()).has(email);
    if (!allHouses) {
      if (!(await getHouses()).has(req.body.house)) throw new Problem(400, "Choose a house.");
      const standing = await listVisits(`&filter[guest_email][_eq]=${encodeURIComponent(email)}&filter[visit_type][_eq]=Standing access&filter[status][_eq]=Active&limit=1`);
      if (standing.length) throw new Problem(409, "This person already has lasting access.");
      const today = new Date().toISOString().slice(0, 10);
      await createVisit({
        guest_name: name, guest_email: email, visit_type: "Standing access", house: req.body.house,
        start_date: startStamp(today), end_date: endStamp(`${Number(today.slice(0, 4)) + 10}${today.slice(4)}`.replace("-02-29", "-02-28")),
        status: "Active", website_access: true,
      });
    }
    await allowEmail(STANDING, email);
    return { ok: true, allHouses };
  }

  await removeEmail(STANDING, email);
  for (const row of await listVisits(`&filter[guest_email][_eq]=${encodeURIComponent(email)}&filter[visit_type][_eq]=Standing access&filter[status][_eq]=Active`)) {
    await updateVisit(row.id, { status: "Revoked" });
  }
  await closeGuide(email); // a running visit keeps its own guide
  return { ok: true };
});
