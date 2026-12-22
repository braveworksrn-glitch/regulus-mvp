# Regulus — RFP Quick Reader

Upload a government RFP (PDF or DOCX) and get an at-a-glance summary: key
fields, a Go/No-Go read, three questions for the Contracting Officer, a draft
email, a starter timeline and the main risks.

Next.js 15 (App Router) · React 19 · Tailwind 4 · OpenAI · Supabase.

## How it works

1. The file is parsed **in the browser** (pdf.js for PDF, mammoth for DOCX).
   The file itself is never uploaded.
2. The first 60,000 characters of extracted text are posted to
   `/api/summarize`, which asks the model for strict JSON and coerces the
   reply into a fixed shape.
3. If no API key is configured, the quota is exhausted, or the model returns
   invalid JSON, a rule-based local summary is returned instead so the page
   never dead-ends.
4. `/api/waitlist` upserts an email into the Supabase `waitlist` table.

## Run locally

```bash
cp .env.example .env.local   # fill in what you have; every value is optional for a first run
npm install
npm run dev                  # http://localhost:3000
```

`npm run build` works without any environment variables.

## Environment variables

| Variable | Needed for | Notes |
|---|---|---|
| `OPENAI_API_KEY` | AI summaries | Without it the local fallback answers. |
| `OPENAI_MODEL` | — | Defaults to `gpt-4o-mini`. |
| `SUPABASE_URL` | Waitlist | Server-side. |
| `SUPABASE_SERVICE_ROLE_KEY` | Waitlist | Server-side only. Never expose to the client. |
| `NEXT_PUBLIC_GA_ID` | Analytics | GA4, loaded in production only. |
| `NEXT_PUBLIC_ADS_ENABLED` | Ad slots | `1` renders the slots; unset hides them. |

Expected `waitlist` columns: `email` (unique), `source`, `user_agent`, `ip`, `meta` (jsonb).

## Abuse protection

Both API routes reject cross-site browser requests and apply a per-IP rate
limit (`src/lib/guard.js`): 10 summaries per 10 minutes, 5 waitlist attempts
per hour. The limiter is in-memory and per serverless instance, so treat it as
a speed bump, not a quota. Before promoting the tool publicly, back it with a
shared store or a platform firewall rule, and set a spending limit on the
OpenAI key.

## Checks

```bash
npm run lint
npm run build
```
