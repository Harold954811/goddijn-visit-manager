// Door codes. Every guest is a temporary "visitor" in 2N Access Commander with
// a PIN that opens the door group of one house between two moments. The API
// (v3) is reached through the Cloudflare Tunnel at ac.goddijn.net. The door
// group of a house comes from gd_houses.two_n_group_id in Directus.
//
// Env vars required (set in the Vercel project):
//   AC_API_URL   -- e.g. https://ac.goddijn.net
//   AC_API_TOKEN -- the read+write token from AC's web UI

// The company ID in Access Commander (verified 2026-09-16).
const COMPANY = { Id: 2, Name: "Goddijn & Vigreux" };

// Build an ISO timestamp for a given date at a specific local time in the
// Europe/Paris timezone (CET/CEST — covers Amsterdam, Mougins, Courchevel,
// Rome). The 2N box stores times in local time, so we must send local time
// with the correct UTC offset, not bare UTC.
//
// The offset is determined by checking whether the date falls in CET
// (UTC+1, last Sun Oct → last Sun Mar) or CEST (UTC+2, last Sun Mar →
// last Sun Oct). This avoids depending on a timezone library.
function cetIsoTimestamp(dateStr, hhmmss) {
  const d = new Date(dateStr + "T12:00:00Z");
  const year = d.getUTCFullYear();
  const lastSunMar = new Date(Date.UTC(year, 2, 31));
  lastSunMar.setUTCDate(lastSunMar.getUTCDate() - lastSunMar.getUTCDay());
  const lastSunOct = new Date(Date.UTC(year, 9, 31));
  lastSunOct.setUTCDate(lastSunOct.getUTCDate() - lastSunOct.getUTCDay());
  const isCEST = d >= lastSunMar && d < lastSunOct;
  return `${dateStr}T${hhmmss}${isCEST ? "+02:00" : "+01:00"}`;
}

/** Six random digits. 2N accepts 2 to 15. */
function generatePin() {
  const [number] = globalThis.crypto.getRandomValues(new Uint32Array(1));
  return String(number % 1000000).padStart(6, "0");
}

async function call(method, path, body) {
  const res = await fetch(`${process.env.AC_API_URL}/api/v3/Visitors${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.AC_API_TOKEN}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (path && res.status === 404) return null; // that visitor is already gone
  if (!res.ok) throw new Error(`2N ${method} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return method === "DELETE" ? true : res.json();
}

const normalize = (v) => ({
  id: v.Id || v.id,
  name: v.Name || v.name,
  email: v.Email || v.email || null,
  visitFrom: v.VisitFrom || v.visitFrom || null,
  visitTo: v.VisitTo || v.visitTo || null,
  pin: v.Credentials?.Pin || v.credentials?.pin || null,
});

/** Every visitor the door system knows, past ones included. */
export async function listVisitors() {
  const data = await call("GET", "");
  const rows = Array.isArray(data) ? data : data.items || data.data || data.Result || data.Visitors;
  if (!Array.isArray(rows)) throw new Error("2N answered with a list in an unknown shape");
  return rows.map(normalize);
}

async function add({ name, email, groupId, pin, from, to }) {
  const data = await call("POST", "", {
    Name: name || "Guest",
    Company: COMPANY,
    Email: email || null,
    VisitFrom: from,
    VisitTo: to,
    Groups: [{ Id: groupId, Name: "" }],
    Credentials: { Pin: pin },
  });
  return { visitorId: data.Id || data.id, pin };
}

/** A code that works from 05:00 on the first day until the end of the last. */
export const createVisitor = ({ name, email, groupId, startDate, endDate, pin }) => add({
  name, email, groupId, pin: pin || generatePin(),
  from: cetIsoTimestamp(startDate, "05:00:00.000"),
  to: cetIsoTimestamp(endDate, "23:59:59.000"),
});

/**
 * Files a code with a window that is already over: it opens nothing, but the
 * guest can have it again next time. 2N wants the end later than the start.
 */
export function keepCode(visitor) {
  const now = Date.now();
  return add({ ...visitor, from: new Date(now - 1000).toISOString(), to: new Date(now).toISOString() });
}

/** Removes a visitor, and with it the code. Already gone counts as done. */
export const deleteVisitor = (visitorId) => call("DELETE", `/${encodeURIComponent(visitorId)}`);

/**
 * Changes a visitor but keeps the code. 2N refuses changes through PUT (400,
 * then 500), so this removes the visitor and adds it again. In between the
 * code does not work, so if adding fails the old visitor is put back. The
 * error says which it was: `restored` (the visitor now there) or `lost`.
 */
export async function replaceVisitor(visitorId, before, after) {
  const current = await call("GET", `/${encodeURIComponent(visitorId)}`);
  const pin = (current && normalize(current).pin) || before.pin;
  if (!pin) throw new Error("2N did not return this visitor's code");
  await deleteVisitor(visitorId);
  try {
    return await createVisitor({ ...after, pin });
  } catch (err) {
    try {
      err.restored = await createVisitor({ ...before, pin });
    } catch (again) {
      console.error("2N could not put the old visitor back:", again);
      err.lost = true;
    }
    throw err;
  }
}
