import { activeGuests, dateRange, fullNames, nearDay, visitState } from "./visits.js";

const GROUPS = [["here", "Here now"], ["arriving", "Arriving"], ["always", "Always has access"], ["ended", "Access ended"]];

export default function GuestList({ visits, today, onOpen }) {
  return (
    <main className="g-page g-list">
      <div className="g-main">
        <h1>Guests</h1>
        {GROUPS.map(([state, label]) => {
          const rows = visits.filter((v) => visitState(v, today) === state);
          return rows.length > 0 && (
            <section key={state}>
              <h2>{label}</h2>
              {rows.map((v) => (
                <button type="button" key={v.id} className="g-row" onClick={() => onOpen(v.id)}>
                  <span className="g-row-name">{fullNames(activeGuests(v).length ? activeGuests(v) : v.guests)}</span>
                  <span className="g-soft">{v.end ? `${v.houseName}, ${state === "here" ? (v.end === today ? "today" : `until ${nearDay(v.end, today)}`) : dateRange(v.start, v.end)}` : "Guide to all houses"}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </main>
  );
}
