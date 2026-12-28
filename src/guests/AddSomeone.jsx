import { useState } from "react";
import HouseSelect from "./HouseSelect.jsx";
import NameField from "./NameField.jsx";
import Question from "./Question.jsx";
import { isEmail } from "./visits.js";

/** Lasting access to the guide of one house, without a visit or a door code. */
export default function AddSomeone({ houses, people, onAdd, onClose }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [house, setHouse] = useState("");
  return (
    <Question
      title="Who should always have access?"
      yes="Give access"
      no="Cancel"
      canConfirm={!!name.trim() && isEmail(email) && !!house}
      onClose={onClose}
      onYes={async () => {
        await onAdd({ name: name.trim(), email: email.trim(), house });
        onClose();
      }}
    >
      <div className="g-fields">
        <label>Name<NameField value={name} people={people} onChange={setName} onPick={(p) => { setName(p.name); setEmail(p.email); }} /></label>
        <label>Email<input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="g-wide"><span id="which-guide">Which guide</span><HouseSelect houses={houses} value={house} onChange={setHouse} aria-labelledby="which-guide" /></label>
      </div>
      <div className="g-lines">
        <p>They can sign in to goddijn.net with this email address until you end it. They don't get a door code.</p>
        <p>No email is sent, so tell them yourself.</p>
      </div>
    </Question>
  );
}
