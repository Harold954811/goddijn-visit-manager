// Private preview: the real Guests screens on invented guests, kept in memory.
// It has no network code at all, so nothing here can reach a door, an inbox or
// the live list. Never part of the app build.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import GuestPage from "../src/guests/GuestPage.jsx";
import GuestList from "../src/guests/GuestList.jsx";
import { addDays, todayISO } from "../src/guests/visits.js";
import "../src/guests/guests.css";
import "./preview.css";

const today = todayISO();
const day = (n) => addDays(today, n);
const guest = (id, name, code) => ({ id, name, email: `${name.split(" ")[0].toLowerCase()}@example.com`, code });
const START = [
  { id: "visser", house: "Pavillon", houseName: "Le Pavillon", place: "Le Pavillon, Mougins", start: day(-2), end: day(4), guide: true, guests: [guest(1, "Anna Visser", "482107"), guest(2, "Tom Visser", "615390")] },
  { id: "martin", house: "Amsterdam", houseName: "Amsterdam", place: "Amsterdam", start: today, end: today, guide: false, guests: [guest(3, "Claire Martin", "930518")] },
  { id: "reed", house: "Pavillon", houseName: "Le Pavillon", place: "Le Pavillon, Mougins", start: day(7), end: day(14), guide: true, guests: [guest(4, "James Reed", "175264"), guest(5, "Kate Reed", "308946")] },
  { id: "laurent", guide: true, guests: [guest(6, "Sophie Laurent", null)] },
];
const pause = () => new Promise((r) => setTimeout(r, 450));

function Preview() {
  const [visits, setVisits] = useState(START);
  const [openId, setOpenId] = useState("visser");
  const [round, setRound] = useState(0);
  const update = async (visit, change) => { await pause(); setVisits((all) => all.map((v) => (v.id === visit.id ? { ...v, ...change(v) } : v))); };
  const actions = {
    changeDates: (visit, { start, end }) => update(visit, () => ({ start, end })),
    setGuide: (visit, guide) => update(visit, () => ({ guide })),
    endAccess: (visit, ids, save) => update(visit, (v) => ({ guests: v.guests.map((g) => (ids.includes(g.id) ? { ...g, ended: true, codeSaved: save } : g)) })),
  };
  const go = (id) => { setOpenId(id); window.scrollTo(0, 0); };
  const visit = visits.find((v) => v.id === openId);
  return (
    <div className="g-app">
      <div className="p-note"><span>Preview: invented guests, nothing is sent.</span>
        <button type="button" onClick={() => { setVisits(START); setRound(round + 1); go("visser"); }}>Start again</button></div>
      <div className="g-top">Goddijn</div>
      {visit
        ? <GuestPage key={`${visit.id}-${round}`} visit={visit} visits={visits} today={today} actions={actions} onBack={() => go(null)} />
        : <GuestList visits={visits} today={today} onOpen={go} />}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Preview />);
