// Everything the server talks to, in memory: Directus, 2N, Cloudflare, Resend
// and the sign-in check. The real files in api/ run against it unchanged, in
// the tests and in the preview. Any other address is refused, so neither can
// reach a real door, guest or inbox. All people are invented.
import { addDays, todayISO } from "../src/guests/visits.js";
import { STANDING, VISITS } from "../lib/cloudflare.js";

export const ENV = {
  SUPABASE_URL: "https://auth.test", SUPABASE_ANON_KEY: "x", DIRECTUS_VISIT_MANAGER_TOKEN: "x",
  CLOUDFLARE_ACCESS_TOKEN: "x", RESEND_API_KEY: "x", AC_API_URL: "https://doors.test", AC_API_TOKEN: "x",
};

const LOVELAND = "1 Example Road, Mougins, France", CASTELLAS = "2 Example Road, Mougins, France";
const HOUSES = [
  ["Gardien", "Mougins", "Loveland", LOVELAND], ["Pavillon", "Mougins", "Loveland", LOVELAND],
  ["Maison Invités (Loveland)", "Mougins", "Loveland", LOVELAND], ["Parfumeur", "Mougins", "Loveland", LOVELAND],
  ["Maison Principale (Castellas)", "Mougins", "Castellas", CASTELLAS], ["Maison Invités (Castellas)", "Mougins", "Castellas", CASTELLAS],
  ["Les Petits Loups", "Courchevel", null, "3 Example Road, Courchevel, France"],
  ["Amsterdam", "Amsterdam", null, "4 Example Canal, Amsterdam, Netherlands"], ["Rome", "Rome", null, "5 Example Street, Rome, Italy"],
].map(([house, location, domain, address]) => ({ house, location, domain, address, directions: null, two_n_group_id: house === "Rome" ? null : `door ${domain || house}` }));

const SIGN = '<p>See you soon,<br/>{{creatorName}}</p>';
const TEMPLATES = [
  { id: 1, name: "Standard invitation", template_type: "invitation", is_default: true, subject: "Welcome to {{propertyName}} — {{startDate}} to {{endDate}}", body: `<p>Hi {{guestName}},</p>\n<p>Looking forward to having you at <strong>{{propertyName}}</strong> from <strong>{{startDate}}</strong> to <strong>{{endDate}}</strong>.</p>\n<p>Sign in at <a href="https://www.goddijn.net">www.goddijn.net</a> with this email ({{guestEmail}}) for Wi-Fi, arrival details, and everything you'll need.</p>\n<p>Your door code is <strong>{{doorCode}}</strong>.</p>\n<p><strong>Address:</strong> {{address}}</p>\n${SIGN}` },
  { id: 2, name: "Door access only", template_type: "door_only", is_default: true, subject: "Your door code for {{propertyName}}", body: "<p>Hi {{guestName}},</p>\n<p>Your door code for <strong>{{propertyName}}</strong> is <strong>{{doorCode}}</strong>.</p>\n<p>Enter it on the keypad at the gate to unlock the door.</p>\n<p><strong>Address:</strong> {{address}}</p>\n<p>Valid from <strong>{{startDate}}</strong> until <strong>{{endDate}}</strong>.</p>\n<p>Any questions, just reply to this email.</p>\n<p>Best regards,<br/>{{creatorName}}</p>" },
  { id: 3, name: "Visit extended", template_type: "extension", is_default: true, subject: "Your stay at {{propertyName}} has been extended", body: `<p>Hi {{guestName}},</p>\n<p>Your access to <strong>{{propertyName}}</strong> has been extended through <strong>{{endDate}}</strong>.</p>\n<p>Sign in at <a href="https://www.goddijn.net">www.goddijn.net</a> with this email ({{guestEmail}}) for everything you need.</p>\n<p>Your door code <strong>{{doorCode}}</strong> stays the same.</p>\n${SIGN}` },
  { id: 4, name: "Access revoked", template_type: "revocation", is_default: true, subject: "Your access to {{propertyName}}", body: "<p>Hi {{guestName}},</p>" },
];

export function createWorld(today = todayISO()) {
  const world = { visits: [], visitors: [], sent: [], signedOut: [], calls: [], fail: () => false };
  const rule = (email) => ({ email: { email } });
  world.policies = {
    [VISITS]: { id: VISITS, name: "Visit guests", session_duration: "24h", include: [] },
    [STANDING]: { id: STANDING, name: "Invited guests", session_duration: "720h", include: [{ azureAD: { id: "family" } }, rule("corinne@goddijn.net"), rule("sophie@example.com")] },
  };
  let visitorId = 100;
  const addVisitor = (v) => { const id = `v${visitorId++}`; world.visitors.push({ id, ...v }); return id; };
  const visit = (group, house, from, to, people, extra = {}) => {
    for (const [name, pin] of people) {
      const email = `${name.split(" ")[0].toLowerCase()}@example.com`;
      const start = addDays(today, from), end = addDays(today, to), guide = extra.website_access !== false;
      const doors = HOUSES.find((h) => h.house === house).two_n_group_id;
      const id = doors && pin ? addVisitor({ name, email, pin, visitFrom: `${start}T05:00:00+01:00`, visitTo: `${end}T23:59:59+01:00`, groups: [doors] }) : null;
      world.visits.push({ id: world.visits.length + 1, guest_name: name, guest_email: email, house, visit_type: "Multi-day stay", start_date: `${start}T00:00:00.000Z`, end_date: `${end}T23:59:59.000Z`, status: "Active", door_code: pin, ac_visitor_id: id, visit_group_id: group, website_access: true, ...extra });
      if (guide) world.policies[VISITS].include.push(rule(email));
    }
  };
  visit("g1", "Parfumeur", -70, -66, [["Peter Bakker", "640218"]]);
  visit("g2", "Pavillon", -2, 4, [["Anna Visser", "482107"], ["Tom Visser", "615390"]]);
  visit("g3", "Amsterdam", 0, 0, [["Claire Martin", "930518"]], { visit_type: "Day visit", website_access: false });
  visit("g4", "Pavillon", 7, 14, [["James Reed", "175264"], ["Kate Reed", "308946"]]);
  visit("g5", "Rome", -40, -36, [["Sophie Laurent", null]]);

  const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });

  const directus = (method, url, body) => {
    const [, , collection, id] = url.pathname.split("/");
    if (method === "GET") {
      const all = { gd_visits: world.visits, gd_houses: HOUSES, gd_email_templates: TEMPLATES, gd_trusted_emails: [{ email: "sophie@example.com" }] }[collection];
      let rows = all.filter((row) => [...url.searchParams].every(([key, value]) => {
        const f = key.match(/^filter\[(\w+)\]\[_(\w+)\]$/);
        if (!f) return true;
        const mine = String(row[f[1]]);
        return { eq: mine === value, in: value.split(",").includes(mine), nin: !value.split(",").includes(mine) }[f[2]];
      }));
      if (url.searchParams.get("sort") === "-start_date") rows = [...rows].sort((a, b) => b.start_date.localeCompare(a.start_date));
      const limit = Number(url.searchParams.get("limit") || 100); // Directus gives 100 unless asked
      return json(200, { data: structuredClone(limit < 0 ? rows : rows.slice(0, limit)) });
    }
    if (collection !== "gd_visits" || method === "DELETE") return json(403, { errors: [{ message: "Forbidden" }] });
    if (method === "POST") { const row = { id: world.visits.length + 1, visit_group_id: null, door_code: null, ac_visitor_id: null, ...body }; world.visits.push(row); return json(200, { data: row }); }
    const row = world.visits.find((v) => String(v.id) === id);
    Object.assign(row, body);
    return json(200, { data: row });
  };

  const twoN = (method, url, body) => {
    const id = url.pathname.split("/Visitors/")[1];
    const shape = (v) => ({ Id: v.id, Name: v.name, Email: v.email, VisitFrom: v.visitFrom, VisitTo: v.visitTo, Credentials: { Pin: v.pin }, Groups: v.groups.map((Id) => ({ Id })) });
    if (method === "GET" && !id) return json(200, { items: world.visitors.map(shape) });
    if (method === "POST") {
      if (new Date(body.VisitTo) <= new Date(body.VisitFrom)) return json(412, "Visitor To-Time must be later than From-Time.");
      if (world.visitors.some((v) => v.pin === body.Credentials.Pin)) return json(409, "PIN is already in use");
      return json(201, { Id: addVisitor({ name: body.Name, email: body.Email, pin: body.Credentials.Pin, visitFrom: body.VisitFrom, visitTo: body.VisitTo, groups: body.Groups.map((g) => g.Id) }) });
    }
    const at = world.visitors.findIndex((v) => v.id === id);
    if (at < 0) return json(404, "Not found");
    if (method === "GET") return json(200, shape(world.visitors[at]));
    if (method === "DELETE") { world.visitors.splice(at, 1); return new Response(null, { status: 204 }); }
    return json(500, "Failed User operation(save user setting)");
  };

  const cloudflare = (method, url, body) => {
    if (url.pathname.endsWith("/revoke_user")) { world.signedOut.push(body.email); return json(200, { success: true, result: true }); }
    const policy = world.policies[url.pathname.split("/").pop()];
    if (method === "PUT") { if (!body.include.length) return json(400, { success: false, errors: ["empty include"] }); Object.assign(policy, body); }
    return json(200, { success: true, result: structuredClone(policy) });
  };

  const SERVICES = { "cms.goddijn.net": ["directus", directus], "doors.test": ["doors", twoN], "api.cloudflare.com": ["cloudflare", cloudflare], "api.resend.com": ["email", (_m, _u, body) => { world.sent.push(body); return json(200, { id: "e" }); }], "auth.test": ["auth", () => json(200, { email: "harold@goddijn.net", user_metadata: { full_name: "Harold Goddijn" } })] };

  world.fetch = async (address, { method = "GET", body } = {}) => {
    const url = new URL(address);
    const [name, answer] = SERVICES[url.host] || [];
    if (!name) throw new Error(`Refused: ${url.host} is not part of the stand-in world`);
    const parsed = body ? JSON.parse(body) : undefined;
    const call = { service: name, method, path: url.pathname, body: parsed };
    world.calls.push(call);
    if (world.fail(call)) return json(503, { success: false, errors: ["down"] });
    return answer(method, url, parsed);
  };

  /** Does this code open a door at this moment? */
  world.opens = (pin, when = new Date()) => world.visitors.some((v) => v.pin === pin && new Date(v.visitFrom) <= when && when <= new Date(v.visitTo));
  world.mayReadGuide = (email) => world.policies[VISITS].include.some((r) => r.email?.email === email) &&
    world.visits.some((v) => v.guest_email === email && v.status === "Active" && new Date(v.end_date).getTime() + 2 * 86400000 > Date.now());
  return world;
}

/** Runs one api/ file the way Vercel does. */
export async function run(handler, method, body) {
  const out = { status: 200, body: null };
  const res = { status: (s) => { out.status = s; return res; }, json: (b) => { out.body = b; } };
  await handler({ method, url: "/api", headers: { authorization: "Bearer x" }, body }, res);
  return out;
}
