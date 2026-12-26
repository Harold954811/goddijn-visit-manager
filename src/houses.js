// What a house is called on screen. The list itself comes from Directus
// (gd_houses, through /api/houses); a house added there appears by itself.
//
// Loveland's "Maison Principale" is the family's own home and must never be
// offered here, so it must not be added to gd_houses. Castellas's "Maison
// Principale" is a different house, and guests do stay there.
const NAMES = { Gardien: "Maison Gardien", Pavillon: "Le Pavillon" };

const inTown = (name, town) => (name === town ? name : `${name}, ${town}`);

/** { house, name, place, propertyName, address, doors } for staying over. */
export const stayingAt = (h) => ({ ...h, name: NAMES[h.house] || h.house, place: inTown(NAMES[h.house] || h.house, h.location) });

/** A day visitor comes to the estate; its first house stands for the gate. */
export const visiting = (h) => ({ ...h, name: h.domain, place: inTown(h.domain, h.location) });

export function estates(houses) {
  const first = new Map();
  for (const h of houses) if (!first.has(h.domain)) first.set(h.domain, h);
  return [...first.values()].map(visiting);
}
