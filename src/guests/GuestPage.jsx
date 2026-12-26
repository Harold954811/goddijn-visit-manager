import { useState } from "react";
import Question, { Switch } from "./Question.jsx";
import {
  activeGuests, dateChange, dateRange, firstName, firstNames, fullNames,
  lengthOfStay, nearDay, untilMidnight, visitState, whereAndWhen,
} from "./visits.js";

// One visit: when, door codes, guide. Every change goes through a question.
// `actions` does the work and throws when it fails: changeDates, setGuide, endAccess.
export default function GuestPage({ visit, visits, today, actions, onBack }) {
  const [asking, setAsking] = useState(null); // "dates" | "guide" | "end"
  const [done, setDone] = useState(null);
  const state = visitState(visit, today);
  const guests = activeGuests(visit);
  const open = state !== "ended";
  const several = guests.length > 1;
  const who = firstNames(guests);

  const finish = (message) => { setAsking(null); setDone(message); };
  const ask = (what) => { setDone(null); setAsking(what); };
  const close = () => setAsking(null);

  return (
    <main className="g-page">
      <div className="g-main">
        <button type="button" className="g-back" onClick={onBack}><Chevron />Guests</button>
        <h1>{fullNames(visit.guests)}</h1>
        <p className="g-lead">{whereAndWhen(visit, today)}</p>
        <p className="g-done" role="status">{done}</p>

        <section className="g-section">
          <h2>When</h2>
          <div className="g-content">
            <span className="g-strong">{visit.end ? dateRange(visit.start, visit.end) : "No end date"}</span>
            {visit.end && open && <span className="g-soft">{lengthOfStay(visit, today)}</span>}
          </div>
          {visit.end && open && <button type="button" className="g-link g-action" onClick={() => ask("dates")}>Change dates</button>}
        </section>

        <section className="g-section">
          <h2>{visit.guests.length > 1 ? "Door codes" : "Door code"}</h2>
          <div className="g-content g-people">
            {visit.guests.map((g) => <Person key={g.id} guest={g} open={open && !g.ended} />)}
            {open && guests.some((g) => g.code) && (
              <span className="g-soft">
                {several ? (guests.length === 2 ? "Both codes work " : "All codes work ") : `${firstName(guests[0].name)}'s code works `}
                {visit.start > today ? `from ${nearDay(visit.start, today)} at 05:00 ` : ""}{untilMidnight(visit.end, today)}.
              </span>
            )}
          </div>
        </section>

        <section className="g-section">
          <h2>Guide</h2>
          <div className="g-content">
            <span className="g-strong" id="guide-label">
              {open && visit.guide ? `Open for ${several ? (guests.length === 2 ? "both" : "everyone") : who} on goddijn.net` : "Closed"}
            </span>
            {open && <span className="g-soft">{visit.house ? `Arrival, Wi-Fi and the house. ${visit.houseName} only.` : "All houses."}</span>}
          </div>
          {open && visit.end && (
            <button type="button" role="switch" aria-checked={visit.guide} aria-labelledby="guide-label" className="g-switch g-action" onClick={() => ask("guide")}><span /></button>
          )}
        </section>
      </div>

      {open && (
        <aside className="g-end">
          <h2>{state === "here" ? "End access early" : "End access"}</h2>
          <p className="g-soft">
            {several ? (guests.length === 2 ? "For both of them, or only one. " : "For all of them, or only one. ") : ""}
            {visit.end ? endsByItself(visit.end, today) : `${who} keeps access until you end it.`}
          </p>
          <button type="button" className="g-button outline" onClick={() => ask("end")}>End access</button>
        </aside>
      )}

      {asking === "dates" && <DatesQuestion {...{ visit, visits, today, actions, finish, close }} />}
      {asking === "guide" && <GuideQuestion {...{ visit, today, actions, finish, close }} />}
      {asking === "end" && <EndQuestion {...{ visit, today, actions, finish, close }} />}
    </main>
  );
}

function endsByItself(end, today) {
  const day = nearDay(end, today);
  if (day === "today") return "It ends by itself at midnight tonight.";
  return `It ends by itself at midnight ${day === "tomorrow" ? day : `on ${day}`}.`;
}

function Person({ guest, open }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (await copyText(guest.code)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }
  return (
    <div className={`g-person ${open ? "" : "off"}`}>
      <div className="g-who"><span className="g-strong">{guest.name}</span><span className="g-soft">{guest.email}</span></div>
      {!guest.code ? <span className="g-soft">No door code</span>
        : open ? (
          <>
            <span className="g-code">{guest.code}</span>
            <button type="button" className="g-link" aria-label={`Copy ${firstName(guest.name)}'s door code`} onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          </>
        ) : <span className="g-soft g-stopped">{guest.codeSaved ? "Stopped, saved for a next visit" : "Stopped"}</span>}
    </div>
  );
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

function DatesQuestion({ visit, visits, today, actions, finish, close }) {
  const [start, setStart] = useState(visit.start);
  const [end, setEnd] = useState(visit.end);
  const [email, setEmail] = useState(true);
  const change = dateChange(visit, start, end, visits, today);
  const arrived = visit.start <= today;
  const who = firstNames(activeGuests(visit));

  return (
    <Question
      title={change.title}
      yes="Change the dates"
      no={change.keep || "Cancel"}
      canConfirm={change.ok}
      onClose={close}
      onYes={async () => {
        await actions.changeDates(visit, { start, end, email });
        finish(`The dates are changed.${email ? ` ${who} ${activeGuests(visit).length > 1 ? "get" : "gets"} an email.` : ""}`);
      }}
    >
      <div className="g-dates">
        <label>{arrived ? "Arrived" : "Arrive"}<input type="date" value={start} min={today} disabled={arrived} onChange={(e) => setStart(e.target.value)} /></label>
        <label>Leave<input type="date" value={end} min={start > today ? start : today} onChange={(e) => setEnd(e.target.value)} /></label>
      </div>
      {change.warning && <p className="g-warning">{change.warning}</p>}
      {change.problem && <p className="g-problem" role="alert">{change.problem}</p>}
      {change.ok
        ? <div className="g-lines">{change.lines.map((l) => <p key={l}>{l}</p>)}</div>
        : !change.problem && <p className="g-soft">Pick a new date to see what changes.</p>}
      <Switch label={activeGuests(visit).length > 1 ? "Email them the new dates" : `Email ${who} the new dates`} on={email} onChange={setEmail} />
    </Question>
  );
}

function GuideQuestion({ visit, today, actions, finish, close }) {
  const guests = activeGuests(visit);
  const who = firstNames(guests);
  const several = guests.length > 1;
  const opening = !visit.guide;
  const they = several ? "They" : who;
  const codes = guests.some((g) => g.code);
  const day = nearDay(visit.end, today);
  const until = day === "today" ? "tonight" : day;

  return (
    <Question
      title={`${opening ? "Open" : "Close"} the guide for ${who}?`}
      yes={`${opening ? "Open" : "Close"} the guide`}
      no={opening ? "Leave it closed" : "Keep it open"}
      onClose={close}
      onYes={async () => {
        await actions.setGuide(visit, opening);
        finish(`The guide is ${opening ? "open" : "closed"} for ${who}.`);
      }}
    >
      <div className="g-lines">
        {opening ? (
          <>
            <p>{they} can sign in to goddijn.net with {several ? "their own email addresses" : "this email address"} and see {visit.houseName}, until {until}.</p>
            <p>{they} {several ? "don't" : "doesn't"} get an email about this, so mention it yourself.</p>
          </>
        ) : (
          <>
            <p>{they} {several ? "are" : "is"} signed out of goddijn.net now and can't see the Wi-Fi or the house notes any more.</p>
            <p>{codes ? `${several ? "Their door codes keep" : "The door code keeps"} working until ${until}. ` : ""}{they} {several ? "don't" : "doesn't"} get an email about this.</p>
          </>
        )}
      </div>
    </Question>
  );
}

function EndQuestion({ visit, today, actions, finish, close }) {
  const guests = activeGuests(visit);
  const [only, setOnly] = useState(null); // null = everyone, else a guest id
  const [save, setSave] = useState(true);
  const chosen = only === null ? guests : guests.filter((g) => g.id === only);
  const who = firstNames(chosen);
  const several = chosen.length > 1;
  const codes = chosen.some((g) => g.code);
  const arriving = visitState(visit, today) === "arriving";

  return (
    <Question
      danger
      title={`End access for ${who} now?`}
      yes="End access now"
      no="Keep access"
      onClose={close}
      onYes={async () => {
        await actions.endAccess(visit, chosen.map((g) => g.id), save);
        finish(`Access has ended for ${who}.`);
      }}
    >
      {guests.length > 1 && (
        <div className="g-choice" role="radiogroup" aria-label="For whom">
          {[{ id: null, label: guests.length === 2 ? "Both" : "All" }, ...guests.map((g) => ({ id: g.id, label: `Only ${firstName(g.name)}` }))].map((c) => (
            <label key={String(c.id)}><input type="radio" name="for-whom" checked={only === c.id} onChange={() => setOnly(c.id)} /><span>{c.label}</span></label>
          ))}
        </div>
      )}
      <div className="g-lines">
        <p>
          {codes && `${several ? "Their door codes" : `${who}'s door code`} ${arriving ? "won't work" : several ? "stop working" : "stops working"}${visit.houseName ? ` at ${visit.houseName}` : ""}`}
          {codes && visit.guide ? ", and the guide closes." : codes ? "." : "The guide closes."}
        </p>
        <p>{several ? "They don't get an email, so tell them yourself." : `No email is sent, so tell ${who} yourself.`}</p>
      </div>
      {codes && <Switch
        label={several ? "Save their codes for a next visit" : "Save the code for a next visit"}
        hint={several ? "If off, they get new codes next time." : "If off, a next visit gets a new code."}
        on={save} onChange={setSave}
      />}
    </Question>
  );
}

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
);
