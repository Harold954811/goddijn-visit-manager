import { useState } from "react";
import AddSomeone from "./AddSomeone.jsx";
import Chevron from "./Chevron.jsx";
import { buildPeople } from "./fromServer.js";
import { activeGuests, firstName, fullNames, summary, visitState, whenInList } from "./visits.js";

const GROUPS = [["here", "Here now"], ["arriving", "Arriving"], ["always", "Always has access"]];

export default function GuestList({ visits, rows, houses, today, notice, onOpen, onNew, onAdd }) {
  const [past, setPast] = useState(false);
  const [adding, setAdding] = useState(false);
  const inState = (state) => visits.filter((v) => visitState(v, today) === state);
  const sorted = {
    here: inState("here").sort((a, b) => a.end.localeCompare(b.end)),
    arriving: inState("arriving").sort((a, b) => a.start.localeCompare(b.start)),
    always: inState("always").sort((a, b) => a.guests[0].name.localeCompare(b.guests[0].name)),
    ended: inState("ended").sort((a, b) => b.end.localeCompare(a.end)),
  };

  return (
    <main className="g-list">
      <header className="g-list-head">
        <div>
          <h1>Guests</h1>
          <p className="g-lead">{summary(visits, today)}</p>
        </div>
        <button type="button" className="g-button g-new" onClick={onNew}><Plus />New visit</button>
      </header>
      <p className="g-done" role="status">{notice}</p>

      <div className="g-columns" aria-hidden="true"><span>Who and where</span><span>When</span><span>Door code</span><span>Guide on goddijn.net</span></div>
      {GROUPS.map(([state, label]) => sorted[state].length > 0 && <Group key={state} {...{ label, today, onOpen }} visits={sorted[state]} />)}
      {past && <Group label="Past visits" visits={sorted.ended} {...{ today, onOpen }} />}

      <footer className="g-list-foot">
        <button type="button" className="g-link" onClick={() => setAdding(true)}>Add someone who always has access</button>
        {sorted.ended.length > 0 && <button type="button" className="g-link" aria-expanded={past} onClick={() => setPast(!past)}>{past ? "Hide past visits" : "Show past visits"}</button>}
      </footer>
      {adding && <AddSomeone houses={houses} people={buildPeople(rows, [])} onAdd={onAdd} onClose={() => setAdding(false)} />}
    </main>
  );
}

function Group({ label, visits, today, onOpen }) {
  return (
    <section className="g-group">
      <h2>{label}</h2>
      <ul>{visits.map((v) => <li key={v.id}><Row visit={v} today={today} onOpen={onOpen} /></li>)}</ul>
    </section>
  );
}

function Row({ visit, today, onOpen }) {
  const ended = visitState(visit, today) === "ended";
  const guests = ended ? visit.guests : activeGuests(visit);
  const coded = ended ? [] : guests.filter((g) => g.code);
  const [when, days] = whenInList(visit, today);
  const [{ name, email }] = guests;
  return (
    <button type="button" className={`g-row ${visit.always ? "always" : ""}`} onClick={() => onOpen(visit.id)}>
      <span className="g-row-who">
        <span className="g-row-name">{fullNames(guests)}</span>
        <span className="g-soft">{visit.place || (name === email ? "" : email)}</span>
      </span>
      <span className="g-row-when"><span className="g-strong">{when}</span><span className="g-soft">{days}</span></span>
      <span className="g-row-codes">
        {coded.map((g) => <span key={g.id}><span className="g-soft">{firstName(g.name)}</span> <span className="g-pin">{g.code}</span></span>)}
        {!coded.length && !ended && <span className="g-soft">No door code</span>}
      </span>
      <span className="g-row-guide g-soft">{visit.always && <span className="g-small">Guide: </span>}{ended ? "" : !visit.guide ? "No guide" : visit.houseName ? `${visit.houseName} only` : "All houses"}</span>
      <Chevron />
    </button>
  );
}

const Plus = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
