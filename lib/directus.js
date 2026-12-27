// Reads and writes gd_ collections with the Visit Manager's own token
// (create, read and update on gd_visits; read on the rest; no delete).

const DIRECTUS = "https://cms.goddijn.net";

export async function directus(path, { method = "GET", body } = {}) {
  const res = await fetch(`${DIRECTUS}/items/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.DIRECTUS_VISIT_MANAGER_TOKEN}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`Directus ${method} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).data;
}

// house (the gd_visits value) -> what a visit needs to know about it.
let cache = { map: null, at: 0 };
export async function getHouses() {
  if (cache.map && Date.now() - cache.at < 5 * 60 * 1000) return cache.map;
  try {
    const rows = await directus("gd_houses?limit=-1&sort=sort&fields=house,location,domain,two_n_group_id,address,directions");
    cache = {
      at: Date.now(),
      map: new Map(rows.map((r) => [r.house, {
        house: r.house, location: r.location, domain: r.domain || r.location,
        propertyName: r.domain || r.house || r.location,
        address: r.address || "", directions: r.directions || "", twoNGroupId: r.two_n_group_id || null,
      }])),
    };
  } catch (err) {
    if (!cache.map) throw err;
    console.error("House list could not be refreshed, using the last one:", err.message);
  }
  return cache.map;
}

const VISIT_FIELDS = "id,guest_name,guest_email,house,visit_type,start_date,end_date,status,door_code,ac_visitor_id,visit_group_id,website_access";
export const listVisits = (filter = "") => directus(`gd_visits?fields=${VISIT_FIELDS}&sort=-start_date&limit=-1${filter}`);
export const updateVisit = (id, body) => directus(`gd_visits/${encodeURIComponent(id)}`, { method: "PATCH", body });
export const createVisit = (body) => directus("gd_visits", { method: "POST", body });

export const listTemplates = () => directus("gd_email_templates?limit=-1&sort=sort&fields=id,name,template_type,subject,body,is_default");

export const startStamp = (date) => `${date}T00:00:00.000Z`;
export const endStamp = (date) => `${date}T23:59:59.000Z`;
export const dayOf = (stamp) => String(stamp).slice(0, 10);
