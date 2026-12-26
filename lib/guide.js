// The guide on www.goddijn.net is open for a guest when their address is on the
// "Visit guests" policy and their visit is live. goddijn.net itself stops
// showing the house two days after the last day of the visit.

import { listVisits } from "./directus.js";
import { VISITS, allowEmail, removeEmail, signOutEverywhere } from "./cloudflare.js";

const GRACE_MS = 2 * 86400000;

export const openGuide = (email) => allowEmail(VISITS, email);

/** Closes the guide, unless a visit other than `exceptIds` still needs it. */
export async function closeGuide(email, exceptIds = []) {
  const rows = await listVisits(`&filter[guest_email][_eq]=${encodeURIComponent(email)}&filter[status][_nin]=Revoked,Expired,Draft`);
  const needed = rows.some((r) => !exceptIds.includes(r.id) && r.website_access !== false && new Date(r.end_date).getTime() + GRACE_MS > Date.now());
  if (!needed) await removeEmail(VISITS, email);
  await signOutEverywhere(email);
}
