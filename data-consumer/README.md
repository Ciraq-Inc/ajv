# MedsGH Data Consumer Portal

Standalone Nuxt frontend for the read-only data consumer analytics portal. It calls the existing `rigel-medsgh` API and is intended to be served at `https://data.medsgh.com`.

## Local development

```sh
npm install
npm run dev
```

The app runs on port 4001. Set `NUXT_PUBLIC_API_BASE` in `.env` to the backend origin; use `http://localhost:3009` when running the API locally. Production defaults to `https://api.medsgh.com`.

## Deployment

Create a separate Vercel project with this directory as its project root, configure `NUXT_PUBLIC_API_BASE` for the target backend, and assign `data.medsgh.com` to that project. Data consumer sign-in uses the backend admin login and MFA endpoints. The session is stored under origin-scoped local storage on this domain.

The API currently reflects browser origins for CORS requests. If that policy is tightened, add `https://data.medsgh.com` to the allowed frontend origins before deploying this app.
