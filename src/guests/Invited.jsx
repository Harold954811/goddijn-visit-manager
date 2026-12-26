import { useState } from "react";
import Copy from "./Copy.jsx";
import { dateRange, firstName, firstNames, joinNames, longDate } from "./visits.js";

export default function Invited({ result, house, start, end, today, onRetry, onBack, onAnother }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const invited = result.results.filter((r) => r.ok);
  const failed = result.results.filter((r) => !r.ok);
  const codes = invited.filter((r) => r.code).length;
  const guided = invited.filter((r) => r.guide);

  async function retry() {
    setBusy(true);
    setError(null);
    try { await onRetry(failed); } catch (err) { setError(err.message); }
    setBusy(false);
  }

  return (
    <main className="g-invited">
      <h1>{firstNames(invited)} {invited.length > 1 ? "are" : "is"} invited</h1>
      <p className="g-lead">{house.place}. {dateRange(start, end)}.</p>
      {failed.length > 0 && (
        <div className="g-failed" role="alert">
          <h2>{joinNames(failed.map((r) => firstName(r.name)))} {failed.length > 1 ? "are" : "is"} not invited yet</h2>
          <p>{failed[0].error} {failed.length > 1 ? "They have" : `${firstName(failed[0].name)} has`} no access and got no email.</p>
          {error && <p className="g-problem">{error}</p>}
          <button type="button" className="g-button" disabled={busy} onClick={retry}>{busy ? "One moment…" : `Try ${failed.length > 1 ? "them" : firstName(failed[0].name)} again`}</button>
        </div>
      )}
      <div className="g-codes">
        {invited.map((r) => (
          <div key={r.email} className="g-codecard">
            <div className="g-codecard-head">
              <span className="g-strong">{firstName(r.name)}{r.code ? "'s door code" : ""}</span>
              {r.code && <Copy text={r.code} label={`Copy ${firstName(r.name)}'s door code`} />}
            </div>
            {r.code ? <span className="g-bigcode">{r.code}</span> : <span className="g-soft">No door code</span>}
            {r.emailed
              ? <span className="g-soft">Email sent to {r.email}</span>
              : <span className="g-problem">The email could not be sent. Tell {firstName(r.name)} yourself.</span>}
          </div>
        ))}
      </div>
      <div className="g-lines">
        {codes > 0 && <p>{codes > 1 ? "The codes work" : "The code works"} from {start === today ? "today" : longDate(start)} at 05:00 until midnight{start === end ? "" : ` on ${longDate(end)}`}.</p>}
        {guided.length > 0 && <p>{guided.length === 2 && invited.length === 2 ? "Both" : guided.length === invited.length && guided.length > 2 ? "All of them" : firstNames(guided)} can open the guide on goddijn.net.</p>}
        {result.guideWanted && guided.length < invited.length && <p className="g-problem">The guide could not be opened for {firstNames(invited.filter((r) => !r.guide))}. Open it from their page under Guests.</p>}
      </div>
      <div className="g-answers">
        <button type="button" className="g-button" onClick={onBack}>Back to guests</button>
        <button type="button" className="g-button quiet" onClick={onAnother}>Plan another visit</button>
      </div>
    </main>
  );
}
