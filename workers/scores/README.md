# Game leaderboards Worker

The world leaderboards for the games on tranmani.com. A Cloudflare Worker with one D1 database.
Players have no accounts: each browser keeps a random player id, and the database keeps that
player's best score per board.

- `GET /top?game=<slug>&board=<mode, daily:YYYY-MM-DD or weekly:YYYY-Www>&pid=<id>`: the top 20 and the caller's rank.
- `POST /score` with `{game, board, pid, name, score, detail}`: keeps the best score, always takes the new name.

Posts are only accepted from tranmani.com and localhost, plus any exact preview origins listed,
comma separated, in the `EXTRA_ORIGINS` variable in `wrangler.toml`, and
are rate limited per player id and per network address. Scores come from the browser, so this
keeps the boards tidy but cannot stop a determined cheater.

## Deploy

Live at https://tm-games-scores.tranmani.workers.dev (account 78e958, D1 `tm_games_scores`),
deployed 2026-12-12, last redeployed 2026-12-16 for the Night 4 to 6 boards and the renown board. The deploy token is `SCORES_CF_TOKEN` in the cred store; pass it as
`CLOUDFLARE_API_TOKEN` with `CLOUDFLARE_ACCOUNT_ID` set. To redeploy after a change, run only
`npx wrangler deploy`. A first-time setup on a new account is:

```sh
npx wrangler d1 create tm_games_scores          # put the id in wrangler.toml
npx wrangler d1 execute tm_games_scores --remote --file schema.sql
npx wrangler secret put SALT                    # any random string; salts the address hash
npx wrangler deploy
```

Then set `SCORES_API` in `src/games/core/online.ts` to the Worker's URL and add that URL to
`connect-src` in `vercel.json`.

## Local test

```sh
npx wrangler d1 execute tm_games_scores --local --file schema.sql
npx wrangler dev
```
