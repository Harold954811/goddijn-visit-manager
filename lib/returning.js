// Shared by the server and the New visit form, so the form promises exactly
// what the server does.

/**
 * What happens to someone's door code on a new visit. A code from a past visit
 * is used again. While another visit is running or planned, that code must keep
 * its own dates, so the new visit gets a second one.
 */
export function codePlan(visitors, email, now = new Date()) {
  const mine = visitors.filter((v) => v.pin && v.email && v.email.toLowerCase() === email);
  if (!mine.length) return { kind: "new" };
  if (mine.some((v) => new Date(v.visitTo) > now)) return { kind: "second" };
  return { kind: "keeps", visitor: mine.reduce((a, b) => (new Date(b.visitTo) > new Date(a.visitTo) ? b : a)) };
}
