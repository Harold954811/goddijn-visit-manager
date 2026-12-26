// Everyone the door system knows, so New visit can recognise a returning guest.
import { endpoint } from "../lib/http.js";
import { listVisitors } from "../lib/2n.js";

export default endpoint(["GET"], async () => ({ visitors: await listVisitors() }));
