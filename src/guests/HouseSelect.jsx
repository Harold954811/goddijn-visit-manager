import { estates, stayingAt } from "../houses.js";

export default function HouseSelect({ houses, day, value, onChange, ...rest }) {
  const options = day ? estates(houses) : houses.map(stayingAt);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      <option value="" disabled>Choose a house</option>
      {options.map((h) => <option key={h.house} value={h.house}>{h.place}</option>)}
    </select>
  );
}
