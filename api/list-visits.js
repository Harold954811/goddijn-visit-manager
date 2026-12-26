// Every gd_visits row, whatever its status.
import { endpoint } from "../lib/http.js";
import { listVisits } from "../lib/directus.js";

export default endpoint(["GET"], async () => ({ visits: await listVisits() }));
