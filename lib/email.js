// The emails guests get. renderEmail is also used by the New visit form, so
// what is shown there before sending is the email itself, not a likeness.

import { dateRange, firstName, longDate } from "../src/guests/visits.js";

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const dropParagraphs = (html, test) => html.replace(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*<\/p>\s*/g, (p) => (test(p) ? "" : p));
const FROM_TO = /from (<strong>)?\{\{startDate\}\}(<\/strong>)? (?:to|until) (<strong>)?\{\{endDate\}\}(<\/strong>)?/g;

// "Hi James", but "Hi Mr Reed" when that is how the name was written.
const TITLE = /^(mr|mrs|ms|miss|dr|prof|sir|lady|dhr|mevr|mw|mme|mlle|m)\.?$/i;
const greeting = (name) => (TITLE.test(firstName(name)) ? name.trim() : firstName(name));

/**
 * Fills a template from Directus. A paragraph about something this guest does
 * not get (a door code, an address we lack, a closed guide) is left out whole.
 */
export function renderEmail(template, { name, email, house, start, end, code, guide, creatorName }) {
  const values = {
    guestName: greeting(name), guestEmail: email, creatorName,
    propertyName: house.propertyName, houseName: house.propertyName, house: house.propertyName,
    address: house.address, directions: house.directions, doorCode: code,
    startDate: longDate(start), endDate: longDate(end),
  };
  let body = dropParagraphs(template.body || "", (p) =>
    (!guide && /goddijn\.net/.test(p)) || ["doorCode", "address", "directions"].some((k) => !values[k] && p.includes(`{{${k}}}`)));
  let subject = template.subject || "";
  if (start === end) body = body.replace(FROM_TO, (_all, open = "", close = "") => `on ${open}{{startDate}}${close}`);
  subject = subject.replace("{{startDate}} to {{endDate}}", dateRange(start, end));
  const fill = (text, clean) => text.replace(/\{\{(\w+)\}\}/g, (_token, key) => (values[key] ? clean(values[key]) : ""));
  return { subject: fill(subject, String), html: fill(body, escapeHtml) };
}

/** Which wording fits: the door-code one is only for a day visitor without the guide. */
export function templateFor(templates, { templateId, day, guide, doors }) {
  const chosen = templateId && templates.find((t) => String(t.id) === String(templateId));
  if (chosen) return chosen;
  const type = day && !guide && doors ? "door_only" : "invitation";
  return templates.find((t) => t.template_type === type && t.is_default)
    || templates.find((t) => t.template_type === type)
    || FALLBACK;
}

const FALLBACK = {
  subject: "Welcome to {{propertyName}}: {{startDate}} to {{endDate}}",
  body: `<p>Hi {{guestName}},</p>
<p>Looking forward to having you at <strong>{{propertyName}}</strong> from <strong>{{startDate}}</strong> to <strong>{{endDate}}</strong>.</p>
<p>Sign in at <a href="https://www.goddijn.net">www.goddijn.net</a> with this email address ({{guestEmail}}) for Wi-Fi, arrival details and everything you'll need.</p>
<p>Your door code is <strong>{{doorCode}}</strong>.</p>
<p>See you soon,<br/>{{creatorName}}</p>`,
};

/** For dates that moved or got shorter. A longer stay uses the "extension" template from Directus. */
export const DATES_CHANGED = {
  subject: "New dates for {{propertyName}}: {{startDate}} to {{endDate}}",
  body: `<p>Hi {{guestName}},</p>
<p>Your visit to <strong>{{propertyName}}</strong> is now from <strong>{{startDate}}</strong> to <strong>{{endDate}}</strong>.</p>
<p>Your door code <strong>{{doorCode}}</strong> stays the same and works on the new dates.</p>
<p>See you soon,<br/>{{creatorName}}</p>`,
};

/** Sent in the name of whoever is signed in; replies go to them. */
export async function sendEmail({ creator, to, subject, html }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    body: JSON.stringify({
      from: `${creator.name.replace(/[<>"\r\n]/g, "")} <stay@goddijn.net>`,
      reply_to: creator.email,
      to: [to],
      bcc: ["harold@goddijn.net", "corinne@goddijn.net"],
      subject,
      html,
    }),
  });
  if (!res.ok) throw new Error(`Resend failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
}
