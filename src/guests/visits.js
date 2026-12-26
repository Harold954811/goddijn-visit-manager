// Wording and date rules for the Guests screens. No React and no network here,
// so every sentence a person reads before saying yes can be tested on its own.
// Dates are plain "YYYY-MM-DD" strings; arithmetic runs at UTC noon so a clock
// change can never move a day.

const DAY = 86400000;
const at = (iso) => new Date(`${iso}T12:00:00Z`);
const fmt = (iso, options) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(at(iso));

export function todayISO(now = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
export const addDays = (iso, n) => new Date(at(iso).getTime() + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((at(b) - at(a)) / DAY);
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "") && !Number.isNaN(at(v).getTime());

export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v || "").trim());

export const weekday = (iso) => fmt(iso, { weekday: "long" });
const monthOf = (iso) => fmt(iso, { month: "long" });
const dayOf = (iso) => fmt(iso, { day: "numeric" });
export const dayMonth = (iso) => `${dayOf(iso)} ${monthOf(iso)}`;
export const longDate = (iso) => `${weekday(iso)} ${dayMonth(iso)}`;

/** "Thursday 24 to Wednesday 30 December" */
export function dateRange(start, end) {
  if (start === end) return longDate(start);
  const from = monthOf(start) === monthOf(end) ? `${weekday(start)} ${dayOf(start)}` : longDate(start);
  return `${from} to ${longDate(end)}`;
}
/** The nearest unambiguous name for a day: "today", "Wednesday", "9 January". */
export function nearDay(iso, today) {
  const n = daysBetween(today, iso);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  return n > 1 && n < 7 ? weekday(iso) : dayMonth(iso);
}
export const untilMidnight = (iso, today) => {
  const day = nearDay(iso, today);
  return day === "today" ? "until midnight tonight" : day === "tomorrow" ? "until midnight tomorrow" : `until midnight on ${day}`;
};
export const nights = (n) => `${n} ${n === 1 ? "night" : "nights"}`;

export const joinNames = (names) =>
  names.length < 2 ? names[0] || "" : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
export const firstName = (name) => name.trim().split(/\s+/)[0];
const surname = (name) => name.trim().split(/\s+/).slice(1).join(" ");

/** One surname is written once: "Anna and Tom Visser". */
export function fullNames(guests) {
  const last = surname(guests[0].name);
  const shared = last && guests.every((g) => surname(g.name) === last);
  return shared ? `${joinNames(guests.map((g) => firstName(g.name)))} ${last}` : joinNames(guests.map((g) => g.name));
}
export const firstNames = (guests) => joinNames(guests.map((g) => firstName(g.name)));

export const activeGuests = (visit) => visit.guests.filter((g) => !g.ended);

/** here | arriving | ended | always */
export function visitState(visit, today) {
  if (activeGuests(visit).length === 0) return "ended";
  if (!visit.end) return "always";
  if (visit.end < today) return "ended";
  return visit.start > today ? "arriving" : "here";
}

export function whereAndWhen(visit, today) {
  const state = visitState(visit, today);
  const place = visit.place ? `${visit.place}. ` : "";
  if (state === "always") return `Always has access to ${visit.houseName ? `the guide of ${visit.houseName}` : "the guide of every house"}.`;
  if (state === "ended") return `${place}Access has ended.`;
  if (state === "arriving") return `${place}Arriving ${nearDay(visit.start, today) === "tomorrow" ? "tomorrow" : `on ${longDate(visit.start)}`}.`;
  if (visit.end === today) return `${place}${visit.start === today ? "Here for the day" : "Leaving today"}.`;
  return `${place}Here until ${nearDay(visit.end, today)}.`;
}

export function lengthOfStay(visit, today) {
  const total = daysBetween(visit.start, visit.end);
  if (total === 0) return "Day visit";
  if (visitState(visit, today) === "arriving") {
    const wait = daysBetween(today, visit.start);
    return `${nights(total)}, starting ${wait === 1 ? "tomorrow" : `in ${wait} days`}`;
  }
  const left = daysBetween(today, visit.end);
  return left > 0 ? `${nights(total)}, ${left} still to come` : `${nights(total)}, leaving today`;
}

/** Everyone else staying in the same house on any night. Day visitors don't take up a house. */
export function overlapping(visit, start, end, visits) {
  if (visit.day) return [];
  return visits.filter((v) => v.id !== visit.id && v.house === visit.house && v.end && !v.day && activeGuests(v).length &&
    (v.start === v.end || start === end ? v.start <= end && start <= v.end : v.start < end && start < v.end));
}
/** "James and Kate Reed are also at Parfumeur on some of these days." */
export function alsoThere(others, houseName) {
  const are = others.length > 1 || activeGuests(others[0]).length > 1 ? "are" : "is";
  return `${others.map((v) => fullNames(activeGuests(v))).join(", ")} ${are} also at ${houseName} on some of these days.`;
}

/** The two lines under "When" in the list, short enough to compare at a glance. */
export function whenInList(visit, today) {
  const state = visitState(visit, today);
  if (state === "always") return ["No end date", ""];
  const year = state === "ended" && visit.end.slice(0, 4) !== today.slice(0, 4) ? ` ${visit.end.slice(0, 4)}` : "";
  const days = shortRange(visit.start, visit.end) + year;
  if (state === "ended") return [days, visit.end >= today ? "Ended early" : ""];
  if (state === "arriving") {
    const n = daysBetween(visit.start, visit.end);
    const wait = daysBetween(today, visit.start);
    return [`${wait < 7 ? capital(nearDay(visit.start, today)) : `In ${wait} days`}${n ? `, for ${nights(n)}` : ", for the day"}`, days];
  }
  if (visit.end === today) return [visit.start === today ? "Today only" : "Leaves today", days];
  return [`Until ${nearDay(visit.end, today)}`, days];
}
/** "24 to 30 December" */
export function shortRange(start, end) {
  if (start === end) return dayMonth(start);
  return `${monthOf(start) === monthOf(end) ? dayOf(start) : dayMonth(start)} to ${dayMonth(end)}`;
}
const capital = (text) => text[0].toUpperCase() + text.slice(1);

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
/** "Two houses in use today. The next arrival is on Saturday 2 January." */
export function summary(visits, today) {
  const n = new Set(visits.filter((v) => visitState(v, today) === "here").map((v) => (v.day ? `day ${v.houseName}` : v.house))).size;
  const next = visits.filter((v) => visitState(v, today) === "arriving").map((v) => v.start).sort()[0];
  const use = `${COUNT[n] || n} ${n === 1 ? "house" : "houses"} in use today.`;
  if (!next) return `${use} No arrivals planned.`;
  return `${use} The next arrival is ${nearDay(next, today) === "tomorrow" ? "tomorrow" : `on ${longDate(next)}`}.`;
}

/** The question asked before dates change, and what follows from saying yes. */
export function dateChange(visit, start, end, visits, today) {
  const guests = activeGuests(visit);
  const who = firstNames(guests);
  const they = guests.length > 1 ? "They keep" : `${who} keeps`;
  const arrived = visit.start <= today;
  const title = arrived ? `When ${guests.length > 1 ? "do" : "does"} ${who} leave?` : `When ${guests.length > 1 ? "are" : "is"} ${who} staying?`;
  const stop = (problem) => ({ ok: false, title, problem });
  if (!isDate(start) || !isDate(end)) return stop("Choose a full date.");
  if (end < start) return stop("The last day is before the arrival.");
  if (end < today) return stop("The last day has already passed. To stop access now, use End access.");
  if (!arrived && start < today) return stop("The arrival has already passed.");
  if (start === visit.start && end === visit.end) return { ok: false, title };

  const diff = daysBetween(start, end) - daysBetween(visit.start, visit.end);
  const question = start !== visit.start
    ? `Move the visit to ${dateRange(start, end)}?`
    : end > visit.end ? `Let ${who} stay until ${longDate(end)}?` : `End the stay earlier, on ${longDate(end)}?`;
  const others = overlapping(visit, start, end, visits);
  const length = diff === 0 ? "The stay is just as long." : `${nights(Math.abs(diff))} ${diff > 0 ? "longer" : "shorter"}.`;
  const code = guests.length > 1 ? "door codes" : "door code";
  const hasCodes = guests.some((g) => g.code);
  const from = start > today ? `from ${longDate(start)} at 05:00 ` : "";
  const lines = [others.length || visit.day ? length : `${length} ${visit.houseName} is free.`];
  if (hasCodes) lines.push(`${they} the same ${code}, which will work ${from}${untilMidnight(end, today)}.`);
  if (visit.guide) lines.push(`The guide stays open until two days after ${guests.length > 1 ? "they leave" : `${who} leaves`}.`);
  return {
    ok: true, title: question, lines,
    warning: others.length ? alsoThere(others, visit.houseName) : null,
    keep: start !== visit.start ? "Keep the old dates" : `Keep ${nearDay(visit.end, today) === "today" ? "today" : nearDay(visit.end, today)}`,
  };
}
