// Who may sign in to www.goddijn.net with an email code, on two Cloudflare
// Access policies:
//   VISITS    "Visit guests", filled by visits, sessions of a day
//   STANDING  "Invited guests", people who always have access. This one also
//             holds the rule that lets the family in with Microsoft.
//
// Cloudflare replaces a policy's whole include list on every write. So each
// write starts from what is there and keeps every rule except the one email
// being changed. Writing back only the emails would lock the family out.

const ACCESS = "https://api.cloudflare.com/client/v4/accounts/645dba8320bdeb991dfd3411324af9a2/access";
const POLICIES = `${ACCESS}/apps/dbfe011a-023f-4281-9e9a-0dc008978815/policies`;
export const VISITS = "213336b9-9a9f-4d12-a413-f9d59a0498cd";
export const STANDING = "51f851f5-2523-467f-846e-ac97051dbfa8";
const PLACEHOLDER = "no-active-guest@invalid.goddijn.net"; // an empty list is refused

async function call(url, method = "GET", body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CLOUDFLARE_ACCESS_TOKEN}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const answer = await res.json();
  if (!res.ok || !answer.success) {
    throw new Error(`Cloudflare ${method} failed (${res.status}): ${JSON.stringify(answer.errors || answer).slice(0, 300)}`);
  }
  return answer.result;
}

const emailOf = (rule) => rule.email?.email?.toLowerCase();

async function writeInclude(policyId, policy, include) {
  const { id, uid, created_at, updated_at, include: _old, ...rest } = policy;
  await call(`${POLICIES}/${policyId}`, "PUT", { ...rest, include });
}

export async function listEmails(policyId) {
  const policy = await call(`${POLICIES}/${policyId}`);
  return (policy.include || []).map(emailOf).filter((e) => e && e !== PLACEHOLDER);
}

export async function allowEmail(policyId, email) {
  const policy = await call(`${POLICIES}/${policyId}`);
  const include = policy.include || [];
  if (include.some((r) => emailOf(r) === email)) return;
  await writeInclude(policyId, policy, [...include.filter((r) => emailOf(r) !== PLACEHOLDER), { email: { email } }]);
}

export async function removeEmail(policyId, email) {
  const policy = await call(`${POLICIES}/${policyId}`);
  const before = policy.include || [];
  const include = before.filter((r) => emailOf(r) !== email);
  if (include.length === before.length) return;
  await writeInclude(policyId, policy, include.length ? include : [{ email: { email: PLACEHOLDER } }]);
}

/** Signs someone out everywhere. It denies nothing by itself: whoever is still allowed can sign in again. */
export const signOutEverywhere = (email) => call(`${ACCESS}/organizations/revoke_user`, "POST", { email });
