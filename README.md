# Pocketbrain

A private Telegram bot for voice notes. Send it a voice memo during the day. It transcribes the memo, tags it, and lets you search everything you've said ("what did I decide about the car?"). Every Sunday it sends you a digest.

It runs entirely on Cloudflare's developer platform, on the free plan. I'm building it one module at a time to learn the Cloudflare stack by using it for real.

> **Status:** Modules 1 to 3 of 13 done. The bot answers only allowlisted chats, saves every text and voice memo in D1, and stores voice audio in R2. Transcription arrives in Module 5.

## How it works

```mermaid
flowchart LR
    TG[Telegram] -->|webhook| W[Worker]
    W -->|ack in under 1s| TG
    W -->|enqueue| Q[Queues]
    Q --> WF[Workflow]
    WF -->|download voice file| R2[(R2)]
    WF -->|transcribe + tag| AI[Workers AI]
    WF -->|save memo| D1[(D1)]
    WF -->|embed| V[(Vectorize)]
    W -->|/search| V
    W --- DO[Durable Object<br/>per-chat state + quota]
    W --- KV[(KV<br/>allowlist + settings)]
    C[Cron] -->|Sunday digest| W
```

The webhook answers Telegram immediately and hands the slow work (download, transcription, tagging) to a queue. Telegram resends any update that isn't answered quickly, so answering fast and deduplicating on `update_id` is what keeps memos from being saved twice.

## Roadmap

Modules 1 to 7 run on `workers.dev` with no domain. Modules 8 to 13 need a domain on Cloudflare.

| # | Module | Cloudflare products | Status |
| --- | --- | --- | --- |
| 1 | Worker skeleton: routes, vars, secrets, logs, rollback | Workers, Wrangler | Done |
| 2 | Telegram webhook with secret check; web dashboard; Git deploys | Workers static assets, Workers Builds | Done |
| 3 | Store voice files, memos and settings | R2, D1, KV | Done |
| 4 | Answer fast, process in the background | Queues, Workflows | Next |
| 5 | Transcribe, tag, summarize, search by meaning | Workers AI, Vectorize, AI Gateway | |
| 6 | Per-chat state and demo-bot quota | Durable Objects | |
| 7 | Sunday digest; public demo bot | Cron Triggers | |
| 8 | Custom domain | DNS, proxy, SSL/TLS | |
| 9 | Private dashboard behind a login; laptop backup | Access, Tunnel | |
| 10 | Only Telegram may call the webhook | WAF, rate limiting, Turnstile, Bot Fight Mode | |
| 11 | Forwarded emails become memos | Email Routing, Email Workers | |
| 12 | Edge caching and security headers | Cache Rules, Transform Rules | |
| 13 | Analytics and write-up | Web Analytics, GraphQL Analytics API | |

A visual guide to every product above, with an analogy and a request-flow diagram for each, is in [`docs/cloudflare-lab-explained.html`](docs/cloudflare-lab-explained.html). Download it and open it in a browser; GitHub shows HTML files as source code.

## Current routes

| Route | Returns |
| --- | --- |
| `GET /health` | `{ ok: true, bot: "Pocketbrain" }` |
| `GET /whoami` | The Cloudflare data center (`colo`), country, city and network (ASN) that served the request |
| `GET /secret-check` | Whether `WEBHOOK_SECRET` is set, without revealing it |
| `POST /telegram/webhook` | Telegram updates. Checks the secret header and the allowlist, saves the memo, stores voice audio, replies |
| `GET /`, `GET /guide` | Static landing page and the visual product guide (served as static assets) |

## Run it yourself

Requires Node.js 20 or newer and a free Cloudflare account.

```sh
npm install
cp .dev.vars.example .dev.vars   # local secrets, never committed
npx wrangler types               # generate the Env type from config
npx wrangler dev                 # http://localhost:8787
npm test
```

Deploy to your own account:

```sh
npx wrangler login
npx wrangler deploy
npx wrangler secret put WEBHOOK_SECRET
```

Useful while it's live:

```sh
npx wrangler tail            # stream live logs
npx wrangler versions list   # see past deploys
npx wrangler rollback        # undo a bad deploy in seconds
```

## Configuration

| Name | Kind | Where it lives | Purpose |
| --- | --- | --- | --- |
| `BOT_NAME` | var | `wrangler.jsonc` (plain text, in Git) | Display name |
| `WEBHOOK_SECRET` | secret | Cloudflare, encrypted; `.dev.vars` locally | Proves a webhook call really came from Telegram |
| `TELEGRAM_BOT_TOKEN` | secret | Cloudflare, encrypted; `.dev.vars` locally | Lets the Worker call Telegram's API |
| `KV` | KV namespace | `wrangler.jsonc` | Allowlist: key `allow:<chat_id>` |
| `DB` | D1 database | `wrangler.jsonc`, schema in `migrations/` | The `memos` table |
| `AUDIO` | R2 bucket | `wrangler.jsonc` | Voice files at `voice/<chat_id>/<memo_id>.ogg` |

Preview builds get their own KV namespace, D1 database and R2 bucket through the `previews` block in `wrangler.jsonc`, under the same binding names.

## Storage

| Store | Holds | Why this store |
| --- | --- | --- |
| KV | Allowlist | Read on every message, almost never written; a single key lookup |
| D1 | One row per memo: chat, `update_id`, kind, text, duration, Telegram `file_id`, `r2_key` | Real queries (by chat, by date), and `update_id UNIQUE` stops Telegram retries from saving duplicates |
| R2 | The audio files | Files don't belong in rows; R2 is cheap and free to read back |

Allow a chat:

```sh
npx wrangler kv key put --binding KV "allow:<chat_id>" "1" --remote
```

Apply schema changes before deploying code that depends on them:

```sh
npx wrangler d1 migrations apply pocketbrain --remote
```

Every memo is tagged with its `chat_id`, so several people can share one bot. Every query must filter by `chat_id`.

## Free-tier notes

Everything here is meant to fit Cloudflare's free plan. The limits that matter most: about 10 ms of CPU per request (waiting on network calls doesn't count), 10,000 Workers AI neurons a day, and R2 requiring a card on file. Limits change, so check Cloudflare's pricing pages before relying on a number.
