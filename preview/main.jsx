// Private preview: the real app and the real files in api/, on the stand-in
// world in world.js. The browser's own network is replaced before anything
// starts, so nothing here can reach a door, an inbox or a real visit.
// Never part of the app build.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import App from "../src/App.jsx";
import { createWorld, run } from "./world.js";
import "../src/guests/guests.css";
import "./preview.css";

const API = Object.fromEntries(Object.entries(import.meta.glob("../api/*.js", { eager: true, import: "default" }))
  .map(([file, handler]) => [file.slice("../api/".length, -".js".length), handler]));
let world = createWorld();
let doorsDown = false;
const doorsFail = (call) => doorsDown && call.service === "doors";
world.fail = doorsFail;

window.fetch = async (address, options = {}) => {
  if (!String(address).startsWith("/api/")) return world.fetch(address, options);
  await new Promise((r) => setTimeout(r, 250));
  const { status, body } = await run(API[address.slice("/api/".length)], options.method || "GET", options.body ? JSON.parse(options.body) : undefined);
  return new Response(JSON.stringify(body), { status });
};
window.crypto.randomUUID ||= () => "00000000-0000-4000-8000-" + String(Date.now()).slice(-12);
window.world = () => world; // for the checks

// Some viewers show this file without a web address of its own.
for (const name of ["pushState", "replaceState"]) {
  const real = window.history[name].bind(window.history);
  window.history[name] = (...args) => { try { real(...args); } catch { /* no address to change */ } };
}

function Preview() {
  const [round, setRound] = useState(0);
  const [down, setDown] = useState(false);
  const [mail, setMail] = useState(null);
  const restart = () => { world = createWorld(); world.fail = doorsFail; window.history.replaceState(null, "", window.location.pathname); setMail(null); setRound(round + 1); };
  return (
    <>
      <div className="p-note">
        <span>Preview with invented guests. Nothing is sent.</span>
        <button type="button" onClick={() => setMail(mail ? null : [...world.sent].reverse())}>{mail ? "Hide emails" : "See emails"}</button>
        <button type="button" aria-pressed={down} onClick={() => { doorsDown = !down; setDown(!down); }}>{down ? "Door system: down" : "Door system: working"}</button>
        <button type="button" onClick={restart}>Start again</button>
      </div>
      {mail && (
        <div className="p-mail">
          {!mail.length && <p>No emails yet. Plan a visit or change someone's dates, and look here again.</p>}
          {mail.map((m, i) => (
            <article key={i}><strong>{m.subject}</strong><small>To {m.to[0]}, copy to Harold and Corinne</small><div dangerouslySetInnerHTML={{ __html: m.html }} /></article>
          ))}
        </div>
      )}
      <App key={round} />
    </>
  );
}
createRoot(document.getElementById("root")).render(<Preview />);
