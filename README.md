# ClauseClear

Plain-language guide to contracts and forms, powered by Gemini and hosted on Cloudflare Workers with Static Assets.

## Deploy on Cloudflare Workers (keeps your API key hidden)

1. Go to **Cloudflare Dashboard → Workers & Pages → Create → Workers → Import a repository** and select `parthhavle/clauseclear`.
2. Configure build settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
3. Deploy once, then open the Worker's **Settings → Variables and Secrets → Add**:
   - **Type:** Secret
   - **Name:** `GEMINI_API_KEY`
   - **Value:** your Gemini API key
4. Save and redeploy. Cloudflare automatically creates the DNS record and SSL certificate for **`https://clauseclear.parthhavle.cv`** via `routes` (`custom_domain: true`) in `wrangler.jsonc` — do **not** add a conflicting manual CNAME for `clauseclear`.
5. Judges can now use both **Scan and audit** (`/api/audit`) and **Live voice and camera** (`/api/live-token` ephemeral tokens) without entering their own key.

> Do **not** set `VITE_GEMINI_API_KEY` in Cloudflare build variables — anything prefixed with `VITE_` gets bundled into public browser JS.

## Local development

- Copy `.env.example` to `.env` and add `VITE_GEMINI_API_KEY` for `npm run dev`.
- Verify types and build:
  - `npm run typecheck:worker`
  - `npm run build`
