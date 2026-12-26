import { useState } from "react";
import Copy from "./Copy.jsx";
import Chevron from "./Chevron.jsx";
import Question, { Switch } from "./Question.jsx";
import {
  activeGuests, dateChange, dateRange, firstName, firstNames, fullNames, isEmail,
  lengthOfStay, nearDay, untilMidnight, visitState, whereAndWhen,
} from "./visits.js";

// One visit: when, door codes, guide. Every change goes through a question.
// `actions` does the work and throws when it fails: changeDates, setGuide,
// endAccess, correctGuest.
export default function GuestPage({ visit, visits, today, actions, onBack }) {
  const [asking, setAsking] = useState(null); // "dates" | "guide" | "end" | the guest to correct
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
        <button type="button" className="g-back" onClick={onBack}><Chevron left />Guests</button>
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
            {visit.guests.map((g) => <Person key={g.id} guest={g} open={open && !g.ended} onEdit={visit.always ? null : () => ask(g)} />)}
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
            {open && <span className="g-soft">{visit.houseName ? `Arrival, Wi-Fi and the house. ${visit.houseName} only.` : "All houses."}</span>}
            {open && !visit.always && guests.some((g) => g.standing) && (
              <span className="g-soft">{firstNames(guests.filter((g) => g.standing))} can always sign in to goddijn.net, with or without this visit.</span>
            )}
          </div>
          {open && visit.end && (
            <button type="button" role="switch" aria-checked={visit.guide} aria-labelledby="guide-label" className="g-switch g-action" onClick={() => ask("guide")}><span /></button>
          )}
        </section>
      </div>

      {open && visit.family && (
        <aside className="g-end">
          <h2>Family account</h2>
          <p className="g-soft">This access belongs to a Goddijn Microsoft account and is managed there, not here.</p>
        </aside>
      )}
      {open && !visit.family && (
        <aside className="g-end">
          <h2>{state === "here" ? "End access early" : "End access"}</h2>
          <p className="g-soft">
            {several ? (guests.length === 2 ? "For both of them, or only one. " : "For all of them, or only one. ") : ""}
            {visit.end ? endsByItself(visit, guests, today) : `${who} keeps access until you end it.`}
          </p>
          <button type="button" className="g-button outline" onClick={() => ask("end")}>End access</button>
        </aside>
      )}

      {asking?.id && <CorrectQuestion {...{ visit, actions, finish, close }} guest={asking} />}
      {asking === "dates" && <DatesQuestion {...{ visit, visits, today, actions, finish, close }} />}
      {asking === "guide" && <GuideQuestion {...{ visit, today, actions, finish, close }} />}
      {asking === "end" && <EndQuestion {...{ visit, today, actions, finish, close }} />}
    </main>
  );
}

function endsByItself(visit, guests, today) {
  const day = nearDay(visit.end, today);
  const when = day === "today" ? "tonight" : day === "tomorrow" ? day : `on ${day}`;
  if (!guests.some((g) => g.code)) return "The guide closes by itself two days after the visit.";
  return `The ${guests.length > 1 ? "codes stop" : "code stops"} by ${guests.length > 1 ? "themselves" : "itself"} at midnight ${when}${visit.guide ? ", and the guide closes two days later" : ""}.`;
}

function Person({ guest, open, onEdit }) {
  return (
    <div className={`g-person ${open ? "" : "off"}`}>
      <div className="g-who"><span className="g-strong">{guest.name}</span>{guest.name !== guest.email && <span className="g-soft">{guest.email}</span>}
        {open && onEdit && <button type="button" className="g-link g-edit" aria-label={`Edit ${guest.name}`} onClick={onEdit}>Edit</button>}</div>
      {!guest.code ? <span className="g-soft">No door code</span>
        : open ? (
          <>
            <span className="g-code">{guest.code}</span>
            <Copy text={guest.code} label={`Copy ${firstName(guest.name)}'s door code`} />
          </>
        ) : <span className="g-soft g-stopped">{guest.codeSaved ? "Stopped, saved for a next visit" : "Stopped"}</span>}
    </div>
  );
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
        const { notEmailed = [], byHand = [] } = await actions.changeDates(visit, { start, end, email });
        finish([
          "The dates are changed.",
          email && !notEmailed.length && `${who} ${activeGuests(visit).length > 1 ? "get" : "gets"} an email.`,
          notEmailed.length > 0 && `The email to ${notEmailed.join(" and ")} could not be sent, so tell them yourself.`,
          byHand.length > 0 && `The door code of ${byHand.join(" and ")} was set by hand, so change it in 2N as well.`,
        ].filter(Boolean).join(" "));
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
  const until = untilMidnight(visit.end, today);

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
            <p>{they} can sign in to goddijn.net with {several ? "their own email addresses" : "this email address"} and see {visit.houseName}, until two days after {several ? "they leave" : "the visit"}.</p>
            <p>{they} {several ? "don't" : "doesn't"} get an email about this, so mention it yourself.</p>
          </>
        ) : (
          <>
            <p>{they} {several ? "are" : "is"} signed out of goddijn.net now and can't see the Wi-Fi or the house notes any more.</p>
            <p>{codes ? `${several ? "Their door codes keep" : "The door code keeps"} working ${until}. ` : ""}{they} {several ? "don't" : "doesn't"} get an email about this.</p>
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
        const { notSaved = [], byHand = [] } = await actions.endAccess(visit, chosen.map((g) => g.id), save);
        finish([
          `Access has ended for ${who}.`,
          notSaved.length > 0 && `The code of ${notSaved.join(" and ")} could not be saved, so a next visit gets a new one.`,
          byHand.length > 0 && `The door code of ${byHand.join(" and ")} was set by hand and still works. Remove it in 2N.`,
        ].filter(Boolean).join(" "));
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
          {codes && visit.guide ? ", and the guide closes." : codes ? "." : visit.guide ? "The guide closes." : "The visit ends."}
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

function CorrectQuestion({ visit, guest, actions, finish, close }) {
  const [name, setName] = useState(guest.name);
  const [email, setEmail] = useState(guest.email);
  const [send, setSend] = useState(true);
  const moved = email.trim().toLowerCase() !== guest.email.toLowerCase();
  const changed = moved || name.trim() !== guest.name;
  const again = moved && send;

  return (
    <Question
      title={`Correct ${firstName(guest.name)}'s details`}
      yes="Save"
      no="Cancel"
      canConfirm={changed && !!name.trim() && isEmail(email)}
      onClose={close}
      onYes={async () => {
        const { notEmailed = [] } = await actions.correctGuest(visit, guest, { name: name.trim(), email: email.trim(), send: again });
        finish(!again ? "The details are changed." : notEmailed.length
          ? "The details are changed, but the invitation could not be sent."
          : `The details are changed, and the invitation went to ${email.trim()}.`);
      }}
    >
      <div className="g-fields">
        <label>Name<input value={name} maxLength={200} autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
        <label>Email<input type="email" value={email} autoComplete="off" onChange={(e) => setEmail(e.target.value)} /></label>
      </div>
      {guest.code && <p className="g-soft">The door code stays the same.</p>}
      {moved && visit.guide && <p className="g-soft">The guide opens for the new address and closes for {guest.email}.</p>}
      {moved && <Switch label="Send the invitation to the new address" on={send} onChange={setSend} />}
    </Question>
  );
}
