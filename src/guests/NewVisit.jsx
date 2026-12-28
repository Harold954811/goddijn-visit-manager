import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { stayingAt, visiting } from "../houses.js";
import { renderEmail, templateFor } from "../../lib/email.js";
import { codePlan } from "../../lib/returning.js";
import Chevron from "./Chevron.jsx";
import { buildPeople } from "./fromServer.js";
import HouseSelect from "./HouseSelect.jsx";
import Invited from "./Invited.jsx";
import NameField from "./NameField.jsx";
import Picker from "./Picker.jsx";
import { Switch } from "./Question.jsx";
import { addDays, alsoThere, daysBetween, firstName, isDate, isEmail, nights, overlapping } from "./visits.js";

let nextKey = 1;
const blank = () => ({ key: nextKey++, name: "", email: "" });

export default function NewVisit({ visits, rows, houses, today, creatorName, onBack, onSent }) {
  const [houseId, setHouseId] = useState("");
  const [day, setDay] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [guests, setGuests] = useState(() => [blank()]);
  const [guide, setGuide] = useState(true);
  const [templateId, setTemplateId] = useState("");
  const [templates, setTemplates] = useState([]);
  const [visitors, setVisitors] = useState([]);
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const form = useRef(null);

  useEffect(() => {
    // Both only add comfort to the form; the server looks again when sending.
    api("email-templates").then((d) => setTemplates(d.templates), () => {});
    api("2n-visitors").then((d) => setVisitors(d.visitors), () => {});
  }, []);

  const people = useMemo(() => buildPeople(rows, visitors), [rows, visitors]);
  const known = houses.find((h) => h.house === houseId);
  const house = known && (day ? visiting(known) : stayingAt(known));
  const last = day ? start : end;
  const problems = check({ house, day, start, end: last, guests, today });
  const show = (key) => tried && problems[key];
  const change = (key, part) => setGuests((all) => all.map((g) => (g.key === key ? { ...g, ...part } : g)));

  function pickDay(on) {
    setDay(on);
    setGuide(!on);
    if (on && !start) setStart(today);
    if (on && known) setHouseId(houses.find((h) => h.domain === known.domain).house);
  }
  function pickStart(value) {
    // The stay keeps its length when the arrival moves past the last day.
    if (isDate(value) && isDate(end) && end <= value) setEnd(addDays(value, isDate(start) && end > start ? daysBetween(start, end) : 1));
    setStart(value);
  }

  async function send(list, visitGroupId) {
    return api("create-visit", "POST", {
      guests: list.map(({ name, email }) => ({ name: name.trim(), email: email.trim() })),
      house: houseId, startDate: start, endDate: last, visitType: day ? "day" : "stay", guide, templateId: templateId || undefined, visitGroupId,
    });
  }
  async function submit(e) {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (Object.keys(problems).length) {
      requestAnimationFrame(() => form.current.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    setSending(true);
    try {
      const answer = await send(guests);
      if (answer.results.every((r) => !r.ok)) throw new Error(`${answer.results[0].error} Nobody was invited, so you can try again.`);
      setResult({ ...answer, guideWanted: guide });
      window.scrollTo(0, 0);
      onSent();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  if (result) {
    return (
      <Invited
        {...{ result, house, start, end: last, today }}
        onRetry={async (failed) => {
          const again = await send(failed, result.visitGroupId);
          setResult({ ...result, results: result.results.map((r) => again.results.find((a) => a.email === r.email) || r) });
          onSent();
        }}
        onBack={onBack}
        onAnother={() => { setResult(null); setHouseId(""); setDay(false); setStart(""); setEnd(""); setGuests([blank()]); setGuide(true); setTemplateId(""); setTried(false); }}
      />
    );
  }

  const count = guests.length;
  return (
    <main>
      <form className="g-page g-form" ref={form} onSubmit={submit} noValidate>
        <div className="g-main">
          <button type="button" className="g-back" onClick={onBack}><Chevron left />Guests</button>
          <h1>New visit</h1>

          <section className="g-section">
            <h2 id="where">Where</h2>
            <div className="g-content">
              <HouseSelect houses={houses} day={day} value={houseId} onChange={setHouseId} aria-labelledby="where" aria-invalid={!!show("house")} />
              {show("house") && <p className="g-problem">{problems.house}</p>}
            </div>
          </section>

          <section className="g-section">
            <h2>When</h2>
            <div className="g-content">
              <div className="g-choice" role="radiogroup" aria-label="Kind of visit">
                {[[false, "Staying over"], [true, "Just for the day"]].map(([on, label]) => (
                  <label key={label}><input type="radio" name="kind" checked={day === on} onChange={() => pickDay(on)} /><span>{label}</span></label>
                ))}
              </div>
              <div className="g-fields">
                <label>{day ? "Day" : "Arrive"}<input type="date" value={start} aria-invalid={!!show("start")} onChange={(e) => pickStart(e.target.value)} /></label>
                {!day && <label>Leave<input type="date" value={end} min={isDate(start) ? start : today} aria-invalid={!!show("end")} onChange={(e) => setEnd(e.target.value)} /></label>}
              </div>
              <WhenLine {...{ house, day, start, visits }} end={last} problem={show("start") || show("end")} />
            </div>
          </section>

          <section className="g-section">
            <h2>Who</h2>
            <div className="g-content g-guests">
              {guests.map((g, i) => (
                <div key={g.key} className="g-guest" role="group" aria-label={count > 1 ? `Guest ${i + 1}` : "Guest"}>
                  <div className="g-fields">
                    <label>Name<NameField value={g.name} people={people} aria-invalid={!!show(`name ${g.key}`)} onChange={(name) => change(g.key, { name })} onPick={(p) => change(g.key, p)} /></label>
                    <label>Email<input type="email" autoComplete="off" value={g.email} aria-invalid={!!show(`email ${g.key}`)} onChange={(e) => change(g.key, { email: e.target.value })} /></label>
                  </div>
                  <div className="g-guest-foot">
                    {show(`name ${g.key}`) || show(`email ${g.key}`)
                      ? <p className="g-problem">{problems[`name ${g.key}`] || problems[`email ${g.key}`]}</p>
                      : <p className="g-soft">{house?.doors && codeLine(g, visitors)}</p>}
                    {count > 1 && <button type="button" className="g-link" aria-label={`Remove ${g.name || `guest ${i + 1}`}`} onClick={() => setGuests((all) => all.filter((x) => x.key !== g.key))}>Remove</button>}
                  </div>
                </div>
              ))}
              <button type="button" className="g-link g-add" onClick={() => setGuests((all) => [...all, blank()])}>Add another guest</button>
            </div>
          </section>

          <section className="g-section">
            <h2>Access</h2>
            <div className="g-content g-access">
              <div>
                <span className="g-strong">{house && !house.doors ? "No door code" : count > 1 ? "A door code each" : "A door code"}</span>
                <span className="g-soft">{house && !house.doors ? `${house.name} has no doors that work with a code.` : day ? "Works from 05:00 to midnight on the day." : "Works from 05:00 on arrival to midnight on the last day."}</span>
              </div>
              <Switch label="The guide on goddijn.net" hint={house ? `Arrival, Wi-Fi and the house. ${known && stayingAt(known).name} only. Open from today until two days after the visit.` : "Arrival, Wi-Fi and the house."} on={guide} onChange={setGuide} />
            </div>
          </section>
        </div>

        <aside className="g-send">
          <EmailPreview {...{ house, day, start, guests, guide, templates, templateId, setTemplateId, visitors, creatorName }} end={last} />
          {error && <p className="g-problem" role="alert">{error}</p>}
          {tried && Object.keys(problems).length > 0 && <p className="g-problem" role="alert">Something is still missing. Look at the lines in red.</p>}
          <button type="submit" className="g-button" disabled={sending}>{sending ? "One moment…" : count > 1 ? `Send ${count} invitations` : "Send the invitation"}</button>
          <p className="g-soft">Harold and Corinne get a copy.</p>
        </aside>
      </form>
    </main>
  );
}

function check({ house, day, start, end, guests, today }) {
  const p = {};
  if (!house) p.house = "Choose a house.";
  if (!isDate(start)) p.start = day ? "Choose the day." : "Choose the day they arrive.";
  else if (!isDate(end)) p.end = "Choose the day they leave.";
  else if (end < start) p.end = "The last day is before the arrival.";
  else if (end < today) p[day ? "start" : "end"] = "That day has already passed.";
  const seen = new Set();
  for (const g of guests) {
    const email = g.email.trim().toLowerCase();
    if (!g.name.trim()) p[`name ${g.key}`] = "Fill in a name.";
    if (!isEmail(email)) p[`email ${g.key}`] = email ? "This is not a full email address." : "Fill in an email address.";
    else if (seen.has(email)) p[`email ${g.key}`] = "Each guest needs their own email address.";
    seen.add(email);
  }
  return p;
}

function codeLine(guest, visitors) {
  if (!isEmail(guest.email)) return null;
  const { kind } = codePlan(visitors, guest.email.trim().toLowerCase());
  const who = guest.name.trim() ? firstName(guest.name) : "This guest";
  if (kind === "keeps") return `${who} has been before and keeps the same door code.`;
  if (kind === "second") return `${who} has another visit running or planned, so this one gets its own code.`;
  return null;
}

function WhenLine({ house, day, start, end, visits, problem }) {
  if (problem) return <p className="g-problem">{problem}</p>;
  if (!isDate(start) || !isDate(end) || end < start || day) return null;
  const n = daysBetween(start, end);
  const others = house ? overlapping({ house: house.house, day }, start, end, visits) : [];
  const length = n ? `${nights(n)}.` : "One day, no night.";
  if (others.length) return <p className="g-warning">{length} {alsoThere(others, house.name)}</p>;
  return <p className="g-soft">{length}{house ? ` ${house.name} is free on these dates.` : ""}</p>;
}

function EmailPreview({ house, day, start, end, guests, guide, templates, templateId, setTemplateId, visitors, creatorName }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false); // only matters on a phone, where it starts folded
  const [choosing, setChoosing] = useState(false);
  const guest = guests[index] || guests[0];
  const next = guests.length > 1 && guests[(guests.indexOf(guest) + 1) % guests.length];
  const who = guest.name.trim() ? firstName(guest.name) : "your guest";
  const ready = house && templates.length > 0 && isDate(start) && isDate(end) && end >= start;
  const email = guest.email.trim().toLowerCase();
  const plan = house?.doors ? codePlan(visitors, email) : null;
  const message = ready && renderEmail(templateFor(templates, { templateId, day, guide, doors: house.doors }), {
    name: guest.name.trim() || "…", email: email || "…", house, start, end, guide, creatorName,
    code: plan && (plan.visitor?.pin && plan.kind === "keeps" ? plan.visitor.pin : "••••••"),
  });
  const wordings = templates.filter((t) => !["extension", "revocation"].includes(t.template_type) && (house?.doors || t.template_type !== "door_only"));

  return (
    <div className={`g-email ${open ? "open" : ""}`}>
      <button type="button" className="g-email-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Read the email first<Chevron /></button>
      <div className="g-email-body">
        <div className="g-email-head">
          <h2>What {who} receives</h2>
          {next && <button type="button" className="g-link" onClick={() => setIndex(guests.indexOf(next))}>See {next.name.trim() ? `${firstName(next.name)}'s` : "the next"}</button>}
        </div>
        {!message ? <p className="g-letter g-soft">The email appears here once you choose a house and the dates.</p> : (
          <div className="g-letter">
            <p className="g-strong">{message.subject}</p>
            <p className="g-soft">From {creatorName}{email ? ` to ${email}` : ""}</p>
            <Letter html={message.html} />
          </div>
        )}
        {message && plan && plan.kind !== "keeps" && <p className="g-soft">The door code is made when you send.</p>}
        {wordings.length > 1 && (choosing
          ? (
            <label className="g-wording"><span id="wording">Wording</span>
              <Picker value={templateId} onChange={setTemplateId} aria-labelledby="wording" options={[{ value: "", name: "The usual one" }, ...wordings.map((t) => ({ value: t.id, name: t.name }))]} />
            </label>
          )
          : <button type="button" className="g-link" onClick={() => setChoosing(true)}>Choose other wording</button>)}
      </div>
    </div>
  );
}

/** The email in a closed frame: its links and any markup can't touch the app. */
function Letter({ html }) {
  const frame = useRef(null);
  const [height, setHeight] = useState(260);
  const fit = () => {
    const body = frame.current?.contentDocument?.body;
    if (body && frame.current.offsetWidth) setHeight(Math.ceil(body.getBoundingClientRect().height));
  };
  useEffect(() => {
    // Folded away it has no width to measure; it gets one when it is opened.
    const watch = new ResizeObserver(fit);
    watch.observe(frame.current);
    return () => watch.disconnect();
  }, []);
  const style = "body{margin:0;display:flow-root;font:16px/1.5 system-ui,-apple-system,sans-serif;color:#16201b;overflow-wrap:break-word}p{margin:0 0 14px}p:last-child{margin:0}a{color:#23483a}";
  return (
    <div className="g-letter-text">
      <iframe ref={frame} title="The email" sandbox="allow-same-origin" tabIndex={-1} style={{ height }} srcDoc={`<!doctype html><style>${style}</style>${html}`} onLoad={fit} />
    </div>
  );
}
