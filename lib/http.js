import { verifyCaller, isAuthorizedCreator } from "./auth.js";

/** An error whose message is written for the person using the app. */
export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Every endpoint: right method, signed in, allowed, and one place for errors. */
export function endpoint(methods, run) {
  return async function handler(req, res) {
    try {
      if (!methods.includes(req.method)) throw new Problem(405, "Method not allowed");
      const caller = await verifyCaller(req.headers.authorization);
      if (!caller) throw new Problem(401, "Your sign-in has expired. Sign in again.");
      if (!(await isAuthorizedCreator(caller.email))) throw new Problem(403, "This account may not manage visits.");
      res.status(200).json(await run(req, caller));
    } catch (err) {
      if (err instanceof Problem) {
        res.status(err.status).json({ error: err.message });
      } else {
        console.error(`${req.method} ${req.url} failed:`, err);
        res.status(502).json({ error: req.method === "GET" ? "This could not be loaded. Try again in a minute." : "Something went wrong, so check what changed before you try again." });
      }
    }
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function readName(value) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 200) throw new Problem(400, "Fill in a name.");
  return name;
}

export function readEmail(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!EMAIL.test(email)) throw new Problem(400, email ? `"${email}" is not a full email address.` : "Fill in an email address.");
  return email;
}

export function readDates(start, end) {
  const real = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
  if (!real(start) || !real(end)) throw new Problem(400, "Choose a full date.");
  if (end < start) throw new Problem(400, "The last day is before the arrival.");
}

export function readIds(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 30 || !ids.every((i) => /^\d+$/.test(String(i)))) {
    throw new Problem(400, "No visit was chosen.");
  }
  return ids.map(Number);
}
