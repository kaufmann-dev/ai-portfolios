# AI Portfolios

[How It Works](#how-it-works) · [Development](#development) ·
[Environment Variables](#environment-variables) · [Authentication Setup](#authentication-setup) ·
[MCP Server](#mcp-server) · [Coolify Deployment](#coolify-deployment) · [AGENTS.md][agents-md]

A private web application in which Claude manages stock portfolios by your strategies. After the
market closes, it reviews each portfolio that is due, looks up what it needs, and places orders that
fill at the next closing price. You see every review, every trade with its reasons, and the return
against the S&P 500.

## How It Works

- **Reviews:** Each strategy is reviewed daily, weekly on Monday, or monthly on the first Monday, or
  on the next trading day after a holiday. Reviews start three hours before the close, usually at
  13:00 New York time, and orders fill at that close. They run one after another through the Claude
  Agent SDK, and a failed one is tried again.
- **Closing-price fills:** Orders fill at the first close after the review. Holidays and early
  closes come from the exchange's calendar.
- **No-cash accounting:** Daily P&L is divided by prior-close gross exposure and compounded; splits
  adjust shares and cash dividends credit or charge on ex-date.
- **Market data:** Prices, splits, and dividends come from [Massive](https://massive.com), whose
  free plan is enough, and company results and announcements from the SEC. During a review, Claude
  also looks up accounts and estimates on Yahoo Finance. The first start loads a year of prices and
  1,000 companies, which takes a few hours.
- **Strategies:** Two come with the app, each with a portfolio: Winners Keep Winning, reviewed
  monthly, follows fixed rules. Best Judgment, reviewed weekly, is an experiment in which Claude
  decides by its own judgment. Add your own in the app; every change is saved as a version.

## Development

Requires Node 26, pnpm 12, and PostgreSQL (locally, database `ai_portfolios` in the Podman container
`ai-portfolios-postgres` on port 5443). Pending Drizzle migrations run automatically when the server starts.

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
cannot be loaded. Without a sign-in for Claude it starts, but reviews nothing.

| Variable                  | Required       | Purpose                                                         |
| ------------------------- | -------------- | --------------------------------------------------------------- |
| `DATABASE_URL`            | Yes            | PostgreSQL connection string                                    |
| `ORIGIN`                  | Yes            | Public URL of the app, e.g. `https://app.example.com`           |
| `BETTER_AUTH_SECRET`      | Yes            | Random secret for sessions (`openssl rand -base64 32`)          |
| `POCKET_ID_ISSUER`        | Yes            | Pocket ID base URL, e.g. `https://id.example.com`               |
| `POCKET_ID_CLIENT_ID`     | Yes            | OIDC client ID from Pocket ID                                   |
| `POCKET_ID_CLIENT_SECRET` | Yes            | OIDC client secret from Pocket ID                               |
| `MASSIVE_API_KEY`         | Yes            | Massive API key for prices, corporate actions, and company data |
| `CLAUDE_CODE_OAUTH_TOKEN` | One of the two | Token of a Claude plan, from `claude setup-token`               |
| `ANTHROPIC_API_KEY`       | One of the two | API key, billed by usage; used when there is no token           |

## Authentication Setup

Every page requires a Pocket ID sign-in via OIDC Authorization Code flow with PKCE, keeping a
30-day HttpOnly cookie session. Pocket ID's access policy controls who can sign in, and every
signed-in user sees all portfolios.

- Public Client: Off
- Callback URL: `/api/auth/callback/pocket-id`
- Logout Callback URL: `/login`
- Environment variables: `POCKET_ID_ISSUER`, `POCKET_ID_CLIENT_ID`, `POCKET_ID_CLIENT_SECRET`,
  `BETTER_AUTH_SECRET`, and `ORIGIN` (all required)

## MCP Server

AI apps such as claude.ai can manage the app at `<ORIGIN>/mcp`: write strategies, set up portfolios,
start reviews, and evaluate the results. They cannot trade; only the reviews inside the app do. Add
the address as a custom connector, sign in with Pocket ID, and approve the access. **Connected apps**
in the account menu shows the address and disconnects apps.

## Coolify Deployment

- **Build Pack:** Railpack (installs Node from `engines.node` and pnpm from `packageManager`, then
  runs `pnpm start`; no `railpack.json` needed).
- **Base Directory:** `/`
- **Database:** Coolify PostgreSQL resource set as `DATABASE_URL`; pending migrations run
  automatically on startup.
- **Environment Variables:** Set every required variable from
  [Environment Variables](#environment-variables) at runtime; none are needed at build time.
- **Memory:** Allow about 1 GiB on top of the app, because each review starts Claude Code (about 300
  MB on disk) as a child process.

[agents-md]: AGENTS.md
