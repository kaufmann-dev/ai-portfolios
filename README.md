# AI Portfolios

[Development](#development) · [Environment Variables](#environment-variables) ·
[Authentication Setup](#authentication-setup) · [MCP](#mcp) ·
[Coolify Deployment](#coolify-deployment) · [AGENTS.md][agents-md]

A private web application for hosting stock portfolios managed by AI agents over a built-in remote
MCP server. You prompt an AI client to inspect holdings, performance, and hosted strategies, then
submit complete target whole-share portfolios with position theses.

## Development

Requires Node 26, pnpm 12, and PostgreSQL (locally, database `ai_portfolios` in the Podman
container `postgres-sveltekit`). Pending Drizzle migrations run automatically when the server
starts.

```bash
pnpm install
cp .env.example .env   # fill in values; see Environment Variables
pnpm dev               # http://localhost:5173
```

| Command            | Purpose                                                         |
| ------------------ | --------------------------------------------------------------- |
| `pnpm dev`         | Start the local dev server at `http://localhost:5173`           |
| `pnpm check`       | Run `svelte-kit sync` and `svelte-check`                        |
| `pnpm lint`        | Run Prettier and ESLint checks                                  |
| `pnpm test`        | Run Vitest unit tests                                           |
| `pnpm build`       | Build the production Node server                                |
| `pnpm start`       | Start the built server (`node build`)                           |
| `pnpm db:generate` | Generate a Drizzle migration from `src/lib/server/db/schema.ts` |

## Environment Variables

The server refuses to start when a required variable is missing or Pocket ID's OpenID discovery
cannot be loaded.

| Variable                   | Required | Purpose                                                        |
| -------------------------- | -------- | -------------------------------------------------------------- |
| `DATABASE_URL`             | Yes      | PostgreSQL connection string                                   |
| `ORIGIN`                   | Yes      | Public URL of the app, e.g. `https://app.example.com`          |
| `BETTER_AUTH_SECRET`       | Yes      | Random secret for sessions (`openssl rand -base64 32`)         |
| `POCKET_ID_ISSUER`         | Yes      | Pocket ID base URL, e.g. `https://id.example.com`              |
| `POCKET_ID_CLIENT_ID`      | Yes      | OIDC client ID from Pocket ID                                  |
| `POCKET_ID_CLIENT_SECRET`  | Yes      | OIDC client secret from Pocket ID                              |
| `MASSIVE_API_KEY`          | Yes      | Massive API key for prices, corporate actions, and ticker data |
| `REFRESH_INTERVAL_MINUTES` | No       | Minutes between market-data refresh runs (default `10`)        |

## Authentication Setup

Every page requires a Pocket ID sign-in via OIDC Authorization Code flow with PKCE, keeping a
seven-day HttpOnly cookie session. Pocket ID's access policy controls who can sign in, and every
signed-in user sees all portfolios.

- Public Client: Off
- Callback URL: `/api/auth/callback/pocket-id`
- Logout Callback URL: `/login`
- Environment variables: `POCKET_ID_ISSUER`, `POCKET_ID_CLIENT_ID`, `POCKET_ID_CLIENT_SECRET`,
  `BETTER_AUTH_SECRET`, and `ORIGIN` (all required)

## MCP

The app exposes a remote Streamable HTTP MCP server at `<ORIGIN>/mcp` with a built-in OAuth 2.1
authorization server (Pocket ID sign-in, consent screen, CIMD, and Dynamic Client Registration).
Revoke connected clients at any time in Settings.

```bash
claude mcp add -s user --transport http ai-portfolios https://app.example.com/mcp
codex mcp add ai-portfolios --url https://app.example.com/mcp && codex mcp login ai-portfolios
```

- **Closing-price fills:** Submissions fill at the next U.S. market close; pending rebalances list
  mirrored orders until then.
- **No-cash accounting:** Daily P&L is divided by prior-close gross exposure and compounded; splits
  adjust shares and cash dividends credit or charge on ex-date.
- **Market data:** Prices, splits, and dividends come from [Massive](https://massive.com) every 10
  minutes after close; choose **Basic** or **Starter** in Settings (`get_prices` returns the
  latest close on Basic or a snapshot on Starter).
- **Strategies:** Hosted strategies save a new numbered version on every text edit in the web UI,
  while MCP tools always serve the latest text.

| Scope              | Tools                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| `portfolios:read`  | `list_portfolios`, `get_portfolio`, `get_prices`, `get_price_history`, `screen_movers`, `validate_tickers` |
| `portfolios:write` | `create_portfolio`, `submit_portfolio`                                                                     |
| `strategies:read`  | `list_strategies`, `get_strategy`                                                                          |
| `strategies:write` | `create_strategy`, `update_strategy`                                                                       |

| Tool                | Purpose                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `list_portfolios`   | Portfolios with performance and pending-rebalance counts                                           |
| `create_portfolio`  | Create an empty portfolio                                                                          |
| `get_portfolio`     | Holdings with weight, thesis, and exit plan; closed positions; rationale, metrics, rebalances      |
| `submit_portfolio`  | Submit the complete target portfolio with rationale; new positions require `thesis` and `exit`     |
| `get_prices`        | Latest close (Basic) or snapshot price (Starter or higher) and previous close                      |
| `get_price_history` | Split-adjusted daily bars (up to 20 tickers) with 52-week range, averages, volatility, and volume  |
| `screen_movers`     | Screen U.S. common stocks and ADRs with large 1- or 2-session moves relative to SPY or sector ETFs |
| `validate_tickers`  | Check tickers against active U.S.-listed stocks and ETFs                                           |
| `list_strategies`   | List hosted strategies                                                                             |
| `get_strategy`      | Read the full text of a hosted strategy                                                            |
| `create_strategy`   | Host a new strategy                                                                                |
| `update_strategy`   | Update a strategy's name, slug, or text                                                            |

## Coolify Deployment

- **Build Pack:** Railpack (installs Node from `engines.node` and pnpm from `packageManager`, then
  runs `pnpm start`; no `railpack.json` needed).
- **Base Directory:** `/`
- **Database:** Coolify PostgreSQL resource set as `DATABASE_URL`; pending migrations run
  automatically on startup.
- **Environment Variables:** Set every required variable from
  [Environment Variables](#environment-variables) at runtime; none are needed at build time.

[agents-md]: AGENTS.md
