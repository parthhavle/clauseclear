# ClauseClear

Plain-language guide to contracts and forms, powered by Gemini and deployed on **Cloudflare Workers with Static Assets**.

> Plain-language guide, not formal legal advice.

## Features

- **Scan and audit** — upload or photograph multi-page documents (images or PDF) plus an optional reference ID to get a safety score (`0-100`), 3-sentence plain summary, verbatim red flags with counter-proposal scripts, character-by-character ID mismatch checks, and a step-by-step fill guide.
- **Live voice and camera** — point your camera at a clause and ask questions out loud using Gemini Live (`gemini-live-1`).
- **Multilingual** — explains results in English, Hindi, Marathi, Spanish, or Tamil while keeping exact quotes and fill-in text in the document's original language.
- **Trap demo + Offline mode** — built-in rental agreement + mismatched ID demo, plus an **Offline demo** toggle if API quota runs out.
- **Server-side API key protection** — your `GEMINI_API_KEY` stays strictly in Cloudflare Worker Secrets and is never sent to the browser.

## Live URL

- **Production:** `https://clauseclear.parthhavle.cv`

## Deploy on Cloudflare Workers

1. Go to **Cloudflare Dashboard → Workers & Pages → Create → Workers → Import a repository** and select `parthhavle/clauseclear`.
2. Use these build settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
3. Deploy once, then add your Gemini API key as a **Secret**:
   - **Dashboard:** **Workers & Pages → clauseclear → Settings → Variables and Secrets → Add**
     - **Type:** `Secret`
     - **Name:** `GEMINI_API_KEY`
     - **Value:** your Gemini API key
   - **Or via CLI:** `npx wrangler secret put GEMINI_API_KEY`
4. Save and redeploy.

> **Important:** Do **not** set `VITE_GEMINI_API_KEY` in Cloudflare build variables. Anything prefixed with `VITE_` is compiled into the public browser bundle.

### Custom domain (`clauseclear.parthhavle.cv`)

`wrangler.jsonc` configures the domain automatically:

```jsonc
"routes": [
  {
    "pattern": "clauseclear.parthhavle.cv",
    "custom_domain": true
  }
]
```

Cloudflare automatically creates the DNS record and provisions the SSL/TLS certificate on deploy. Do **not** add a manual CNAME record for `clauseclear` (it will conflict with the Worker Custom Domain).

## Worker API endpoints

When no custom key is entered in the browser's **API key** modal, the frontend calls the Worker on the same origin:

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/config` | `GET` | Reports whether `GEMINI_API_KEY` is configured on the server (`{ hasServerKey }`). |
| `/api/audit` | `POST` | Validates uploaded parts (allowed MIME types, max 24 parts, 15 MB limit), applies the server-side prompt/schema/language allowlist, and calls Gemini with `429` retry + fallback (`gemini-helium` → `gemini-3.5-flash-lite`). |
| `/api/live-token` | `POST` | Mints a single-use, short-lived ephemeral token via `POST /v1alpha/auth_tokens` with locked `bidiGenerateContentSetup` (`models/gemini-live-1`, audio response, system instruction) for `BidiGenerateContentConstrained`. |

An optional custom key entered in the UI (**API key** button) is stored only in `sessionStorage` for that tab and calls Gemini directly as a per-tab override.

## Local development

```bash
npm install
cp .env.example .env   # add VITE_GEMINI_API_KEY for local Vite dev only
npm run dev
```

Verify types and production build before pushing:

```bash
npm run typecheck:worker
npm run build
```

> Never commit `.env` or `.dev.vars` (both are ignored in `.gitignore`).

## Project layout

```text
src/
  App.tsx                  # Main UI, uploads, trap demo, offline toggle, optional key override
  components/Dashboard.tsx # Audit report rendering
  components/LiveMode.tsx    # Live camera + voice session UI
  services/auditSpec.ts    # Shared models, JSON schema, prompts, language allowlist
  services/geminiAudit.ts  # Calls /api/audit (or direct SDK when local key is set)
  services/geminiLive.ts   # Connects via /api/live-token ephemeral token (or direct key)
  utils/imageCompress.ts   # Client-side image compression + SHA-256 caching key
  data/mockTrapDemo.ts     # Offline demo snapshot + demo document renderer
worker/
  index.ts                 # Cloudflare Worker API proxy + static asset fallback
wrangler.jsonc             # Workers Static Assets + custom domain configuration
tsconfig.worker.json       # Worker TypeScript check config
```
