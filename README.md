# ClauseClear

A plain-language guide to contracts and forms, powered by Gemini.

**Live demo:** https://clauseclear.parthhavle.cv

> Plain-language guide, not formal legal advice.

## About

Contracts, rental agreements, and official forms are often written in dense legalese that hides costly traps or conflicts with your ID details. **ClauseClear** lets you photograph or upload any document—or point your camera at a clause in real time—and explains what it means, what it could cost you, and exactly what to write in each box, in plain everyday language.

No API key is required to try the live app.

## Features

- **Scan and audit** — upload or photograph multi-page documents (images or PDF) along with an optional reference ID to receive:
  - A **safety score** (`0–100`, lower is riskier)
  - A **3-sentence plain-language summary**
  - **Red flags** with severity (`CRITICAL`, `WARNING`, `INFO`), verbatim quotes, page references, financial impact, and ready-to-send polite counter-proposal scripts
  - **Character-by-character ID mismatch checks** and expired ID warnings
  - A **step-by-step fill guide** showing what to write, check, leave blank, or sign in every section
- **Live voice and camera** — point your camera at any paragraph and ask questions out loud for short, spoken explanations from Gemini Live (`gemini-live-1`).
- **Multilingual explanations** — choose **English**, **Hindi**, **Marathi**, **Spanish**, or **Tamil**. Exact quotes and fill-in text stay in the document's original language.
- **Built-in trap demo & offline fallback** — test immediately with a sample rental agreement + mismatched ID, or toggle **Offline demo** to preview a complete audit without making an API call.
- **Quota-friendly by design** — client-side image compression, content-hash caching, automatic `429` retry/fallback, and a 2-second frame cap (with pause/resume) in Live Mode.

## How to Use

1. Open **https://clauseclear.parthhavle.cv** (no login or API key needed).
2. Choose your preferred language under **Explain in**.
3. **Quickest test:** click **Load trap demo (rental agreement + mismatched ID)** to run an audit on a sample contract and ID. Turn on **Offline demo** if you want to view the pre-computed report instantly.
4. **Scan and audit your own document:**
   - Add every page under **1. The document** (take a photo, upload, or drag & drop images/PDFs).
   - Optionally add an ID under **2. Your ID** to check for spelling/date mismatches.
   - Click **Check pages** to generate the full report.
5. **Live voice and camera:**
   - Switch to the **Live voice and camera** tab.
   - Click **Start live session**, allow camera and microphone access, point at a paragraph, and ask your question out loud.
   - Use **Pause live feed** when idle and **End session** when finished.

## How We Use Cloudflare

ClauseClear runs end-to-end on **Cloudflare** so judges can use both document audits and real-time voice/camera mode immediately without entering an API key—while keeping our `GEMINI_API_KEY` completely hidden on the server.

```mermaid
flowchart LR
  U["Browser (clauseclear.parthhavle.cv)"] -->|"Static SPA"| A["Workers Static Assets (./dist)"]
  U -->|"POST /api/audit"| W["Cloudflare Worker (worker/index.ts)"]
  U -->|"POST /api/live-token"| W
  W -->|"GEMINI_API_KEY Secret"| G["Gemini API (generateContent)"]
  W -->|"Mint ephemeral token"| T["Gemini Auth Tokens (v1alpha)"]
  U -->|"WebSocket (access_token only)"| L["Gemini Live (BidiGenerateContentConstrained)"]
```

- **Cloudflare Workers (`worker/index.ts`) — Zero-Exposure API Proxy**
  - `POST /api/audit`: validates uploaded pages (MIME allowlist, max 24 parts, 15 MB cap), applies the server-side prompt, JSON schema, and language allowlist, and calls Gemini with `429` retry + model fallback (`gemini-helium` → `gemini-3.5-flash-lite`).
  - `POST /api/live-token`: mints single-use, short-lived ephemeral tokens (`POST /v1alpha/auth_tokens`) with locked session settings (`models/gemini-live-1`, audio responses, system prompt) so the browser connects directly to Gemini Live over WebSocket without ever seeing the master key.
  - `GET /api/config`: reports whether the server-side Gemini key is configured.
- **Worker Secrets — Secure Key Storage**
  - `GEMINI_API_KEY` is stored exclusively as an encrypted Cloudflare Worker Secret—never committed to Git and never bundled into frontend JavaScript.
- **Workers Static Assets (`wrangler.jsonc`) — Same-Origin Edge Hosting**
  - Serves the compiled React + Vite app (`./dist`) directly from the same Worker with SPA fallback (`single-page-application`) and `run_worker_first: ["/api/*"]`, keeping static assets fast at the edge with zero CORS overhead.
- **Custom Domain & Edge TLS**
  - Serves the app at `https://clauseclear.parthhavle.cv` through a Worker Custom Domain (`custom_domain: true`) with Cloudflare-managed DNS and SSL/TLS certificates.
