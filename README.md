# Goddijn Visit Manager

Who is at the houses, who is coming, and who always has access. Sign in with a
Goddijn Microsoft account to plan a visit, change its dates, open or close the
house guide, or end access.

- **Visits** are rows in the `gd_visits` Directus collection, one per guest.
- **Door codes** are visitors in 2N Access Commander (`lib/2n.js`).
- **The guide** on www.goddijn.net opens for an address on a Cloudflare Access
  policy (`lib/cloudflare.js`) that has a live visit.
- **Emails** go through Resend from `stay@goddijn.net`, in the name of whoever
  is signed in, with the wordings kept in Directus (`lib/email.js`).

## Stack

React + Vite, deployed on Vercel. Supabase is used **only** for Microsoft
(Entra) sign-in — no visit data is stored there. See
`memory://projects/goddijn-visit-manager-app` for the full design and
`memory://facts/goddijn-entra-id-tenant` for the Entra app registration
details.

The **Apps** menu, top right (`src/apps-menu.js`), is the same file in all our apps. Change it in `Goddijn-net-launchpad` (`public/apps-menu.js`) and copy it here; the list of apps is `public/apps.json` there.

## Environment variables

| Name | Used by | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | frontend | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | frontend | Supabase anon/public key |
| `SUPABASE_URL` | `api/create-visit.js` | same project URL, server-side |
| `SUPABASE_ANON_KEY` | `api/create-visit.js` | used to verify the caller's session |
| `DIRECTUS_VISIT_MANAGER_TOKEN` | `api/create-visit.js` | create+read+update on `gd_visits` only |
| `CLOUDFLARE_ACCESS_TOKEN` | `api/create-visit.js` | Access: Apps and Policies edit |
| `RESEND_API_KEY` | `api/create-visit.js` | sending access on `goddijn.net` |
| `AC_API_URL`, `AC_API_TOKEN` | `lib/2n.js` | 2N Access Commander |

## Tests and preview

`npm test` runs the real files in `api/` against invented guests and stand-ins
for every outside service (`preview/world.js`). `node preview/build.mjs` puts
the whole app on the same stand-ins in one file,
`preview/dist/guests-preview.html`. Neither can reach a real door or inbox.

## Local dev

```
npm install
npm run dev
```

Needs a `.env.local` with the `VITE_*` vars above (never committed).
