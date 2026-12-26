import { supabase } from "./supabaseClient";

/** Calls our own server as the person who is signed in. Throws a readable error. */
export async function api(path, method = "GET", body) {
  const { data } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${data.session?.access_token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error("There is no connection. Check your internet and try again.");
  }
  const answer = await res.json().catch(() => null);
  if (!res.ok || !answer) {
    throw new Error(answer?.error || (method === "GET"
      ? "This could not be loaded. Try again in a minute."
      : "No answer came back, so check what changed before you try again."));
  }
  return answer;
}
