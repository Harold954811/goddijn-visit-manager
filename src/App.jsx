import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import "./apps-menu.js";
import { api } from "./api.js";
import GuestList from "./guests/GuestList.jsx";
import GuestPage from "./guests/GuestPage.jsx";
import NewVisit from "./guests/NewVisit.jsx";
import { buildVisits } from "./guests/fromServer.js";
import { fullNames, todayISO } from "./guests/visits.js";

const signInWithMicrosoft = () => supabase.auth.signInWithOAuth({ provider: "azure", options: { scopes: "email openid profile" } });

export default function App() {
  const [session, setSession] = useState(undefined); // undefined while we look
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      // Opened from the Apps menu (?sso=1): straight to Microsoft, no button to
      // press first. The address it returns to has no ?sso, so a failed sign-in
      // ends on the normal screen instead of going round.
      if (!data.session && new URLSearchParams(window.location.search).has("sso")) {
        signInWithMicrosoft().then(({ error }) => { if (error) setSession(null); });
        return;
      }
      setSession(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <Shell><p className="g-loading">One moment…</p></Shell>;
  if (!session) return <SignIn />;
  const { user } = session;
  return <Visits key={user.id} creatorName={user.user_metadata?.full_name || user.user_metadata?.name || user.email} />;
}

function Shell({ signedIn, children }) {
  return (
    <div className="g-app">
      <header className="g-top">
        <span className="g-logo">Goddijn</span>
        {signedIn && (
          <nav>
            <button type="button" onClick={() => supabase.auth.signOut()}>Sign out</button>
            <goddijn-apps current="guests" />
          </nav>
        )}
      </header>
      {children}
    </div>
  );
}

function SignIn() {
  const [error, setError] = useState(null);
  async function signIn() {
    setError(null);
    const { error: failed } = await signInWithMicrosoft();
    if (failed) setError(failed.message);
  }
  return (
    <Shell>
      <main className="g-signin">
        <h1>Guests</h1>
        <p className="g-lead">Door codes and house guides for the people who visit.</p>
        <button type="button" className="g-button" onClick={signIn}>Sign in with Microsoft</button>
        {error && <p className="g-problem" role="alert">{error}</p>}
      </main>
    </Shell>
  );
}

// The page is in the address, so Back works and a guest can be reloaded.
function readRoute() {
  const q = new URLSearchParams(window.location.search);
  return q.has("new") ? { page: "new" } : q.has("visit") ? { page: "visit", id: q.get("visit") } : { page: "guests" };
}
function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const back = () => setRoute(readRoute());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const go = useCallback((next) => {
    const query = next.page === "new" ? "?new" : next.page === "visit" ? `?visit=${encodeURIComponent(next.id)}` : "";
    window.history.pushState(null, "", window.location.pathname + query);
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);
  return [route, go];
}

function Visits({ creatorName }) {
  const [route, go] = useRoute();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const today = todayISO();

  const load = useCallback(async () => {
    try {
      const [list, places, access] = await Promise.all([
        api("list-visits"),
        api("houses"),
        api("website-access").catch(() => null),
      ]);
      setData({
        houses: places.houses,
        visits: buildVisits(list.visits, access?.people || [], places.houses),
        rows: list.visits,
        accessMissing: !access,
      });
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const open = (page, id) => { setNotice(null); go({ page, id }); };
  const home = (message = null) => { go({ page: "guests" }); setNotice(message); load(); };
  const act = (work) => async (...args) => {
    // Load again after a failure too: part of it may have happened.
    try { return await work(...args); } finally { await load(); }
  };
  const actions = {
    changeDates: act((visit, { start, end, email }) => api("update-visit", "PATCH", { ids: live(visit), startDate: start, endDate: end, sendEmail: email })),
    setGuide: act((visit, guide) => api("update-visit", "PATCH", { ids: live(visit), guide })),
    correctGuest: act((_visit, guest, { name, email, send }) => api("update-visit", "PATCH", { ids: [guest.id], guestName: name, guestEmail: email, sendEmail: send })),
    endAccess: async (visit, ids, saveCodes) => {
      if (!visit.always) return act(() => api("revoke-visit", "POST", { ids, saveCodes }))();
      await api("website-access", "DELETE", { email: visit.guests[0].email });
      home(`Access has ended for ${fullNames(visit.guests)}.`);
      return {};
    },
  };

  if (!data) {
    return (
      <Shell signedIn>
        {error
          ? <main className="g-signin"><h1>Guests</h1><p className="g-problem" role="alert">{error}</p><button type="button" className="g-button" onClick={() => { setError(null); load(); }}>Try again</button></main>
          : <p className="g-loading">One moment…</p>}
      </Shell>
    );
  }

  const visit = route.page === "visit" && data.visits.find((v) => v.id === route.id);
  return (
    <Shell signedIn>
      {(error || data.accessMissing) && (
        <p className="g-bar" role="alert">{error ? `${error} What you see may be out of date.` : "The people who always have access could not be loaded. The visits are complete."}</p>
      )}
      {route.page === "new" ? (
        <NewVisit {...data} today={today} creatorName={creatorName} onBack={() => home()} onSent={load} />
      ) : visit ? (
        <GuestPage key={visit.id} visit={visit} visits={data.visits} today={today} actions={actions} onBack={() => home()} />
      ) : (
        <GuestList
          {...data} today={today} notice={notice} onNew={() => open("new")} onOpen={(id) => open("visit", id)}
          onAdd={act(async (person) => {
            const { allHouses } = await api("website-access", "POST", person);
            setNotice(`${person.name} now always has access${allHouses ? " to the guide of every house" : ""}.`);
          })}
        />
      )}
    </Shell>
  );
}

const live = (visit) => visit.guests.filter((g) => !g.ended).map((g) => g.id);
