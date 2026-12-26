// The email wordings kept in Directus, whole, so the form can show the email.
import { endpoint } from "../lib/http.js";
import { listTemplates } from "../lib/directus.js";

export default endpoint(["GET"], async () => ({ templates: await listTemplates() }));
