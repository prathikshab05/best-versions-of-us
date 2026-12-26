# Us in 2027

A goal tracker for two people in different time zones: weekly goals, daily check-ins, streaks by category, a duo streak, messages and a punishment deck.

- `public/` is the site. `public/logic.js` holds the date, streak and punishment rules.
- `api/index.js` is the only server function. `lib/app.js` checks who may change what.
- Data lives in Upstash Redis, connected to the project in Vercel under Storage. It adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` by itself.
- There are no accounts. Each person has a private link, and whoever opens the site first starts it.

`npm run dev` runs it locally with an in-memory database. `npm test` runs the tests.
