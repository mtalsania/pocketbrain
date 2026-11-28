# Pocketbrain

A private Telegram bot for voice notes. Send it a voice memo during the day. It transcribes the memo, tags it, and lets you search everything you've said ("what did I decide about the car?"). Every Sunday it sends you a digest.

It runs entirely on Cloudflare's developer platform, on the free plan. I'm building it one module at a time to learn the Cloudflare stack by using it for real.

> **Status:** Module 1 of 13 done. The Worker is deployed with health, metadata and secret-check routes. The Telegram bot itself arrives in Module 2.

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
| 2 | Telegram webhook with secret check; web dashboard; Git deploys | Workers static assets, Workers Builds | Next |
| 3 | Store voice files, memos and settings | R2, D1, KV | |
| 4 | Answer fast, process in the background | Queues, Workflows | |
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
| `WEBHOOK_SECRET` | secret | Cloudflare, encrypted; `.dev.vars` locally | Proves a webhook call really came from Telegram (Module 2) |

## Free-tier notes

Everything here is meant to fit Cloudflare's free plan. The limits that matter most: about 10 ms of CPU per request (waiting on network calls doesn't count), 10,000 Workers AI neurons a day, and R2 requiring a card on file. Limits change, so check Cloudflare's pricing pages before relying on a number.
