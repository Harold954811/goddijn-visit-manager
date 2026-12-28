import { estates, stayingAt } from "../houses.js";
import Picker from "./Picker.jsx";

export default function HouseSelect({ houses, day, ...rest }) {
  const options = (day ? estates(houses) : houses.map(stayingAt)).map((h) => ({
    value: h.house, name: h.name, note: h.location === h.name ? "" : h.location, label: h.place,
  }));
  return <Picker options={options} placeholder="Choose a house" {...rest} />;
}
