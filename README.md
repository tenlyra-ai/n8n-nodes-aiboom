# n8n-nodes-aiboom — Official aiboom AI Studio Community Node

Free, zero-commission n8n community node connected directly to the live **aiboom AI Studio** MCP JSON-RPC 2.0 API (`https://aiboom.ai/mcp`) — automate **58 MCP-callable AI video, 2K/4K photo, 4K upscale, and Suno V6 music models** inside any n8n workflow or AI Agent.

## 3-Step Setup

1. **Create a free account at [https://aiboom.ai](https://aiboom.ai)** (free credits included after sign-in).
2. **Generate your personal MCP token:** Go to **Account → MCP** at [https://aiboom.ai](https://aiboom.ai), issue a token with **Read + Generate** scope, and copy it.
3. **Add credentials in n8n:** Create a new **aiboom AI Studio API** credential, paste your token, keep `https://aiboom.ai/mcp`, and click **Test** (verifies via zero-cost JSON-RPC `ping` directly against `https://aiboom.ai/mcp`).

## Installation

### In n8n UI (Community Nodes)
1. Open **Settings → Community Nodes**.
2. Click **Install a community node**.
3. Enter `n8n-nodes-aiboom` and click **Install**.

### Via npm (self-hosted)
```bash
npm install n8n-nodes-aiboom
```

## Supported Operations

| Operation | MCP Tool(s) | Description |
| --- | --- | --- |
| **List Models (Catalog)** | `catalog` | Lists all 58 live MCP models & tools (29 video, 27 photo, Suno V6, 4K Upscale) with credit rates, durations, and formats. |
| **Quote Price** | `quote` | Fetches exact server-side credits and a single-use signed `quoteToken` (valid 10 min) without spending credits. |
| **Generate Video / Photo / Music** | `quote` → `start` (→ `status`) | Starts generation only when authorized by a positive `maxCredits >= quotedCredits` cap (with optional `approvedQuoteToken` pinning). Prompt limits: Suno V6 ≤ 500 UTF-16 chars, Vivix W1.2 ≤ 4000 code points, Kling 4.5 / FLUX 3.1 ≤ 5000 code points, other models ≤ 2500 UTF-16 chars. |
| **Check Job Status** | `status` | Checks an async `jobId` (or polls until done) and returns syntactically validated `https://` media URLs (`urls`, `tracks`, `mediaUrls`, `primaryUrl`). |

> **Billing & Idempotency Note:** MCP generations draw from your aiboom credit balance. For multi-item batch workflows where partial failures might be retried, prefer `Wait for Completion = false` followed by a separate `Check Job Status` step (or pass an explicit `approvedQuoteToken`) so earlier items are not re-submitted on retry.

## Security & Reliability

- **Zero external runtime dependencies** (uses n8n's built-in `helpers.httpRequest` with `disableFollowRedirect: true`).
- **Scoped credentials (no HTTP Request token spraying):** `AiboomApi` intentionally omits generic `authenticate` and hardcodes `https://aiboom.ai/mcp` with `disableFollowRedirect: true` in its credential test, ensuring Bearer tokens are never sent to untrusted hosts or across redirects.
- **Fail-closed spend guard:** `Generate` defaults to `maxCredits = 0` and refuses to spend credits unless `maxCredits >= quotedCredits` — even when a pre-approved `approvedQuoteToken` is provided (critical when used as an n8n AI Agent tool).
- **Syntactic HTTPS URL validation:** Input reference URLs and every output URL field (`urls`, `resultUrls`, `tracks`, `signedUrl`, `sourceUrl`) are syntactically validated (`https://` port 443 only, no credentials, private/loopback/link-local/IPv4-mapped IPv6 literals rejected). Because this node does not download media itself, downstream HTTP download nodes should still apply DNS/redirect SSRF protections before fetching returned URLs.
- **Cancellation & structured errors:** Honors n8n execution cancellation signals between items and during polling; `continueOnFail` preserves structured `code`, `statusCode`, `jobId`, `refunded`, `refundPending`, and `retryAfterSec` fields.

## Build & Test

```bash
npm install
npm test
```
