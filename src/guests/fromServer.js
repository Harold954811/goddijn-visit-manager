// Turns what the server knows into what the screens show: one entry per
// visit, with everyone who came together, and one per person who always has
// access. No React and no network here.
import { stayingAt, visiting } from "../houses.js";

const day = (stamp) => String(stamp).slice(0, 10);
const low = (email) => String(email || "").toLowerCase();

export function buildVisits(rows, people, houses) {
  const standing = new Set(people.map((p) => low(p.email)));
  const groups = [];
  const together = (a, b) => a.visit_group_id && a.visit_group_id === b.visit_group_id && a.house === b.house;
  const sameDays = (a, b) => day(a.start_date) === day(b.start_date) && day(a.end_date) === day(b.end_date);
  const inOrder = rows.filter((r) => r.visit_type !== "Standing access" && r.status !== "Draft").sort((a, b) => a.id - b.id);
  // People still on the visit first. If their dates differ they are shown
  // apart, or one of them would be wrong. Whoever has ended keeps old dates,
  // and stays listed with the others.
  for (const row of [...inOrder.filter((r) => !over(r)), ...inOrder.filter(over)]) {
    const group = groups.find((g) => together(g[0], row) && (sameDays(g[0], row) || (over(row) && !over(g[0]))));
    if (group) group.push(row);
    else groups.push([row]);
  }
  const visits = groups.map((group) => {
    const [first] = group;
    const members = [...group].sort((a, b) => a.id - b.id);
    const isDay = first.visit_type === "Day visit";
    const known = houses.find((h) => h.house === first.house) || { house: first.house, domain: first.house, location: first.house, doors: true };
    const at = isDay ? visiting(known) : stayingAt(known);
    const live = members.filter((r) => !over(r));
    return {
      id: String(members[0].id), house: first.house, houseName: at.name, place: at.place, day: isDay,
      start: day(first.start_date), end: day(first.end_date),
      guide: (live.length ? live : members).some((r) => r.website_access !== false),
      guests: members.map((r) => ({
        id: r.id, name: r.guest_name || r.guest_email, email: r.guest_email, code: r.door_code || null,
        byHand: !!r.door_code && !r.ac_visitor_id, ended: over(r), codeSaved: over(r) && !!r.ac_visitor_id,
        standing: standing.has(low(r.guest_email)),
      })),
    };
  });

  const names = new Map();
  for (const r of [...rows].sort((x, y) => x.id - y.id)) if (r.guest_name) names.set(low(r.guest_email), r.guest_name); // newest wins
  const always = people.map((p) => {
    const row = rows.find((r) => r.visit_type === "Standing access" && !over(r) && low(r.guest_email) === low(p.email));
    const house = row && houses.find((h) => h.house === row.house);
    return {
      id: `always ${p.email}`, always: true, family: p.family, guide: p.allHouses || !!row,
      houseName: p.allHouses ? null : house ? stayingAt(house).name : row?.house || null,
      guests: [{ id: p.email, name: names.get(low(p.email)) || p.email, email: p.email, code: null }],
    };
  });
  return [...visits, ...always];
}

const over = (row) => row.status === "Revoked" || row.status === "Expired";

/** Everyone the app has met, for filling in a name: latest spelling wins. */
export function buildPeople(rows, visitors) {
  const met = new Map();
  for (const v of visitors) if (v.email && v.name) met.set(low(v.email), v.name);
  for (const r of [...rows].sort((a, b) => a.id - b.id)) if (r.guest_email && r.guest_name) met.set(low(r.guest_email), r.guest_name);
  return [...met].map(([email, name]) => ({ email, name })).sort((a, b) => a.name.localeCompare(b.name));
}
