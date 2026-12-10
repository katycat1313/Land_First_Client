# Land First Client — Opportunity Radar

Land First Client is a founder-operated lead discovery and sales-assist application. Its public site is branded Missed Revenue; the private dashboard is Opportunity Radar/P.A.C. The app helps review public business-problem signals, organize inquiries, prepare human-reviewed outreach and content, and manage follow-up.

## What the app currently does

- Searches configured public RSS, Discourse (`n8n`, `FreePBX`, `Asterisk`, `Square`, `SuiteCRM`, `ERPNext`, `Make`, `Webflow`, `Bubble`, `UiPath`), Stack Exchange (`workplace` / `freelancing`), Mastodon public hashtags, and Google News-indexed sources (including Voice Receptionist missed-call, answering-service, and front-desk feeds). It does not search private Facebook or LinkedIn content and does not use a Reddit commercial data feed.
- Includes a 100% free OpenStreetMap (Nominatim) local business lookup (`HVAC`, `plumbing`, `dental`, `vet`, `auto repair`, `towing`, `locksmith`, `salon`, `law office`, etc.) with phone numbers, websites, opening hours, and free research shortcuts (receptionist job listings, Chamber of Commerce, BBB). Can also query Google Places when a server-side key is configured. Those results are transient and should be verified before acting.
- Stores opportunity and conversation data through configured Supabase services; local development may use file-backed fallback data.
- Uses AI to summarize source material and prepare drafts. Lead scores are triage heuristics, not verified buyer intent, business facts, or conversion predictions.
- Supports PAC text and optional Deepgram Voice Agent conversations. P.A.C. can inspect and direct the bot fleet (`rss`, `discourse`, `stackexchange`, `mastodon`, `hn`), run autonomous multi-platform discovery or free OpenStreetMap local searches, and optionally drive desktop mouse/keyboard actions via the opt-in `g14-slingshot.cjs` OpenClaw bridge (`ENABLE_DESKTOP_CONTROL=true` + `SLINGSHOT_DESKTOP_TOKEN`, armed only with explicit owner approval). A short-lived Deepgram token is minted server-side; do not put an administrator key in a `VITE_` variable or browser code. Wade uses the `flux-wade-en` voice model.
- Provides campaign and email drafts, a calendar, and manual publishing links. Social content is not automatically posted or scheduled by this app.
- Supports commercial email through the dashboard only after business identity, monitored reply address, postal address, and durable suppression storage are configured. Email requires an explicit owner send action.

## Security and launch requirements

- Set a long, unique `APP_PASSWORD` in the production secret store. Production dashboard/API access is disabled when it is missing.
- Keep provider credentials server-side. Use hosting secrets for Gemini, Deepgram, Google Places, Supabase, Mailgun, and other configured services.
- Configure `BUSINESS_DISPLAY_NAME`, `EMAIL_REPLY_TO`, `BUSINESS_POSTAL_ADDRESS`, and the verified Mailgun sender before enabling commercial email.
- Apply `supabase/migrations/20261204120000_create_email_suppressions.sql` before using email preflight or opt-out handling. If the suppression list cannot be checked, commercial email is blocked.
- Keep the background scanner disabled until its targets and interval are reviewed. It gathers candidates only; it does not send messages or publish posts.
- Use original public source links and quotes to verify each suggestion. Review recipients, source facts, message content, and platform rules before outreach.
- Privacy and Terms pages are available at `/privacy` and `/terms`. Review these disclosures against the exact providers, retention settings, and jurisdictions in use before public launch; this repository does not certify legal compliance.

## Environment setup

Copy `.env.example` to `.env` for local development and fill only the services you intend to use. Never commit `.env` or paste credentials into source files. In production, set secrets in the hosting provider rather than relying on local files.

For Cloudflare Workers, add each required secret with `wrangler secret put SECRET_NAME` and deploy. Do not place private values under `vars` in `wrangler.jsonc`.

Deepgram voice setup uses `DEEPGRAM_API_KEY`, optional `DEEPGRAM_PROJECT_ID`, and optional `DEEPGRAM_AGENT_ID`. The server uses the API key to mint a short-lived session token. The browser sends `Settings` after Deepgram's `Welcome` and begins audio only after `SettingsApplied`. Wade Flux TTS and Flux STT are selected by default. The managed Google think model is billed through Deepgram, separately from the app's direct Gemini API calls.

## Local development

Requirements: a current Node.js release and npm (or Bun if preferred).

```bash
npm install
npm run dev
```

The development server uses the port configured by the app (normally `3001`). For a production build:

```bash
npm run lint
npm run build
npm start
```

`npm run test` runs the repository's existing test suite. Run it when explicitly needed for a change or release check.

## Deployment

The repository includes a Vite frontend, an Express/TypeScript server, and Cloudflare Worker deployment configuration. Review the target environment variables and run the Supabase migration before enabling email features. A successful local build does not apply database migrations or deploy code.
