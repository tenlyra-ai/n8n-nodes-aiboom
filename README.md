# n8n-nodes-aiboom — Official aiboom AI Studio Community Node

> **[Start Free at aiboom.ai (45 Free Credits — No Card Required) →](https://aiboom.ai/?utm_source=npm&utm_medium=readme&utm_campaign=n8n_nodes_aiboom)**
>
> Run **Seedance 2.6** (15s cinema with native audio), **Kling 4.5**, **HappyWan**, **Nano Banana 3**, **Ideogram 4.6**, **4K Upscale**, and **Suno V6** inside any n8n workflow or AI Agent — at **Wholesale Club (`$9/mo`, 250 credits included, 60–80% cheaper than retail, 100% auto-refund on failed jobs)**.
>
> **[Get Your Free API Key in 30 Seconds →](https://aiboom.ai/?utm_source=npm&utm_medium=readme&utm_campaign=n8n_nodes_aiboom#s-mcp)** · **[Live Model Prices →](https://aiboom.ai/prices/?utm_source=npm&utm_medium=readme&utm_campaign=n8n_nodes_aiboom)**

Free, zero-commission n8n community node connected directly to the live **aiboom AI Studio** REST API v1 (`https://aiboom.ai/api/v1`) — automate AI video, 2K/4K photo, 4K upscale, and Suno V6 music models inside any n8n workflow or AI Agent.

## 3-Step Setup

1. **Create a free account at [aiboom.ai](https://aiboom.ai/?utm_source=npm&utm_medium=readme&utm_campaign=n8n_nodes_aiboom)** — sign in with Google, ChatGPT, Telegram, or Email and get **45 free credits** immediately (no card required).
2. **Generate your personal API token:** Go to **Account → MCP / API** at [aiboom.ai/#s-mcp](https://aiboom.ai/?utm_source=npm&utm_medium=readme&utm_campaign=n8n_nodes_aiboom#s-mcp), issue a token with **Read + Generate** scope, and copy it.
3. **Add credentials in n8n:** Create a new **Aiboom AI Studio API** credential, paste your token, keep `https://aiboom.ai`, and click **Test** (verifies via zero-cost `GET https://aiboom.ai/api/v1/ping`).

## Installation

### In n8n UI (Community Nodes)
1. Open **Settings → Community Nodes**.
2. Click **Install a community node**.
3. Enter `n8n-nodes-aiboom` and click **Install**.

### Via npm (self-hosted)
```bash
npm install n8n-nodes-aiboom
```

## 10 Ready-to-Import n8n Workflows (Free MIT Blueprints)

Import production-ready templates with upfront credit quotes, clamped `maxCredits` spend caps, and auto-refund checks from **[tenlyra-ai/aiboom-automation-blueprints](https://github.com/tenlyra-ai/aiboom-automation-blueprints)**:

| # | Workflow | Direct JSON Template |
|---|---|---|
| 01 | **YouTube Shorts Auto Factory** (video + Suno V6 soundtrack) | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/01-youtube-shorts-auto-factory.json) |
| 02 | **Shopify Product Photo → 9:16 Video Ad** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/02-shopify-product-photo-to-video-ad.json) |
| 03 | **Blog Post → 2K OpenGraph Cover** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/03-blog-post-to-2k-og-cover.json) |
| 04 | **Telegram Bot AI Video Studio** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/04-telegram-bot-ai-video-studio.json) |
| 05 | **Slack Creative Team Bot** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/05-slack-creative-team-bot.json) |
| 06 | **RSS News → Daily Explainer Reel** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/06-rss-news-to-daily-explainer.json) |
| 07 | **Real Estate Photo → 5s Cinematic Tour** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/07-real-estate-photo-to-cinematic-tour.json) |
| 08 | **Podcast Episode → Suno V6 Intro & 2K Cover** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/08-podcast-episode-to-suno-intro-and-cover.json) |
| 09 | **Google Sheets Bulk Ad Generator** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/09-google-sheets-bulk-ad-generator.json) |
| 10 | **Webhook Media Pipeline + Auto-Refund Check** | [Import JSON](https://github.com/tenlyra-ai/aiboom-automation-blueprints/blob/main/n8n/10-webhook-media-pipeline-with-refund-check.json) |

## Supported Operations

| Operation | REST API v1 Endpoint(s) | Description |
| --- | --- | --- |
| **List Models (Catalog)** | `GET /api/v1/models` | Lists all 58 live models & tools (29 video, 27 photo, Suno V6, 4K Upscale) with credit rates, durations, and formats. |
| **Quote Price** | `POST /api/v1/quotes` | Fetches exact server-side credits and a single-use signed `quoteToken` (valid 10 min) without spending credits. |
| **Generate Video / Photo / Music** | `POST /api/v1/quotes` → `POST /api/v1/generations` (→ `GET /api/v1/generations/:jobId`) | Starts generation only when authorized by a positive `maxCredits >= quotedCredits` cap (with optional `approvedQuoteToken` pinning). Prompt limits: Suno V6 ≤ 500 UTF-16 chars, Vivix W1.2 ≤ 4000 code points, Kling 4.5 / FLUX 3.1 ≤ 5000 code points, other models ≤ 2500 UTF-16 chars. |
| **Check Job Status** | `GET /api/v1/generations/:jobId` | Checks an async `jobId` (or polls until done) and returns syntactically validated `https://` media URLs (`urls`, `tracks`, `mediaUrls`, `primaryUrl`). |

> **Billing & Idempotency Note:** Generations draw from your aiboom credit balance with 100% automatic refund on failed jobs. For multi-item batch workflows where partial failures might be retried, prefer `Wait for Completion = false` followed by a separate `Check Job Status` step (or pass an explicit `approvedQuoteToken`) so earlier items are not re-submitted on retry.

## Security & Reliability

- **Zero external runtime dependencies** (uses n8n's built-in `helpers.httpRequest` with `disableFollowRedirect: true` and `sleepWithAbort`).
- **Scoped credentials (no HTTP Request token spraying):** `AiboomApi` intentionally omits generic `authenticate` and hardcodes `GET https://aiboom.ai/api/v1/ping` with `disableFollowRedirect: true` in its credential test, ensuring Bearer tokens are never sent to untrusted hosts or across redirects.
- **Fail-closed spend guard:** `Generate` defaults to `maxCredits = 0` and refuses to spend credits unless `maxCredits >= quotedCredits` — even when a pre-approved `approvedQuoteToken` is provided (critical when used as an n8n AI Agent tool).
- **Syntactic HTTPS URL validation:** Input reference URLs and every output URL field (`urls`, `resultUrls`, `tracks`, `signedUrl`, `sourceUrl`) are syntactically validated (`https://` port 443 only, no credentials, private/loopback/link-local/IPv4-mapped IPv6 literals rejected). Because this node does not download media itself, downstream HTTP download nodes should still apply DNS/redirect SSRF protections before fetching returned URLs.
- **Cancellation & structured errors:** Honors n8n execution cancellation signals between items and during polling; `continueOnFail` preserves structured `code`, `statusCode`, `jobId`, `refunded`, `refundPending`, and `retryAfterSec` fields.

## Build & Test

```bash
npm install
npm test
```
