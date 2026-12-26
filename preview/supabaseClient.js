// Always signed in, as Harold. Sign out shows the sign-in screen.
let session = { access_token: "x", user: { id: "1", email: "harold@goddijn.net", user_metadata: { full_name: "Harold Goddijn" } } };
const signedIn = session;
let tell = () => {};
const become = (next) => { session = next; tell("change", next); return { error: null }; };
export const supabase = {
  auth: {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange: (fn) => { tell = fn; return { data: { subscription: { unsubscribe() {} } } }; },
    signOut: async () => become(null),
    signInWithOAuth: async () => become(signedIn),
  },
};
