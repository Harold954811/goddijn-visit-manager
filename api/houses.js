// The houses a visit can be planned for, from Directus. "doors" says whether
// 2N has a door group for the house, so whether a visit there gets a code.
import { endpoint } from "../lib/http.js";
import { getHouses } from "../lib/directus.js";

export default endpoint(["GET"], async () => ({
  houses: [...(await getHouses()).values()].map(({ twoNGroupId, ...house }) => ({ ...house, doors: !!twoNGroupId })),
}));
