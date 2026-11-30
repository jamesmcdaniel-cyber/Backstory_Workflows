# Backstory Platform — React app (migration in progress)

The new platform UI, rebuilt with **React + Vite + Tailwind CSS + Radix UI**. This
lives alongside the legacy static site (repo-root `index.html`) and does **not**
replace it until you cut over (see Deploy).

## Run

```bash
cd web
npm install
npm run dev      # http://localhost:5173/Backstory_Workflows/
npm run build    # outputs web/dist
npm run preview  # serve the production build
```

Data (`workflows.json`, `openapi.json`, `skills.json`) and `assets/` are synced
from the repo root into `web/public/` automatically before `dev`/`build`
(`scripts/sync-data.mjs`), so the repo root stays the single source of truth.

## Stack & conventions

- **Routing:** `react-router-dom` HashRouter (keeps `#/...` URLs; no server config needed on GitHub Pages).
- **Styling:** Tailwind, with the Backstory palette exposed as theme tokens (`ac-*`, `wf-*`) in `tailwind.config.js`.
- **Primitives:** Radix UI — `ToggleGroup` (filters), `Tabs`, `Dialog`, `Tooltip`. Wrappers live in `src/components/ui/`.
- **Base path:** `/Backstory_Workflows/` (set in `vite.config.js`).

## Routes

The AI assistant ("Assistant") is the primary experience:

| Route | Page |
| --- | --- |
| `/` | **Assistant** — assistant home: greeting, composer, and thread. The brain of the platform: it answers about anything on the site, builds workflows, and talks strategy. |
| `/library` | Catalogue landing (section cards) |
| `/flows`, `/workflow/:id` | Auto flows catalogue + detail |
| `/signals`, `/signals/:id` | Signals catalogue + detail |
| `/mcp` | MCP Capabilities |
| `/api-docs` | API Docs |
| `/guides` | Setup Guides (legacy content embedded in-app) |
| `/about` | About |

All navigation lives in a right-side **hamburger sheet** (Radix Dialog) at every
viewport size. The assistant is one shared conversation: a floating widget on
every page except `/`, the full page at `/`, both over a single store persisted
to `localStorage` (`backstory.chat.v1`). The Assistant answers over a build-time
**knowledge index** (`api/_knowledge-index.js`, emitted by `sync-data.mjs` from
every workflow, signal, MCP tool, API-doc group, and setup guide) with per-turn
BM25-lite retrieval (`api/_retrieval.js`).

## Deploy (cutover)

Deployment is **manual** via `.github/workflows/deploy-web.yml`
(`workflow_dispatch`). Running it builds `web/` and publishes `web/dist` to Pages.
Switching the repo's **Settings → Pages → Source** to **GitHub Actions** is the
actual cutover from the legacy static site. Do this only once the pages above are
all migrated, so nothing regresses.

## Deploy to Vercel (with the AI assistant)

The same app deploys to Vercel with two serverless functions in `web/api/`:

1. Import the repo in Vercel and set **Root Directory → `web`** (so `web/api/*` become
   functions and `web/dist` is the output). Framework auto-detects as Vite.
2. Set env vars (see `.env.example`): `ANTHROPIC_API_KEY` (required), `ANTHROPIC_MODEL`
   (optional), the Backstory OAuth and session variables (required for Skill Builder),
   and `GITHUB_TOKEN` + `GITHUB_REPO` (for marketplace submissions).
3. Deploy. The build sets base path `/` automatically (Vercel sets `VERCEL=1`).

### Skill Builder access

`/#/skill-builder` and `/api/plugin-builder` are protected by Backstory OAuth.
The browser is redirected to Backstory's own sign-in page, so this app never
receives a Backstory password. A successful OAuth exchange creates a signed,
HTTP-only, Secure, SameSite=Lax session that expires after four hours. Set the
five values documented under “Backstory sign-in for Skill Builder” in
`.env.example`; do not place their values in source control.

GitHub Pages is unaffected — `deploy-web.yml` builds with the default base `/Backstory_Workflows/`
and never publishes `web/api/`.

## Generated workflow formats and health gate

The Assistant generates artifacts in the format the target actually supports:

- n8n: importable workflow JSON.
- Workato: native-first Markdown implementation guide; importable package ZIPs must be exported from a real Workato workspace.
- Zapier: editor/template Markdown implementation guide; no fake reusable workflow JSON.
- Claude and OpenAI: orchestrator instruction Markdown.

Copy and download stay disabled until `/api/health-check` completes both the
platform-specific static preflight and a representative sandbox execution through
`WORKFLOW_VERIFIER_URL`. The runner must return a receipt bound to the artifact's
SHA-256 hash and test plan. Without that receipt, preflight results remain visible
but the artifact stays locked.

Every generated artifact also includes a fictional representative input, expected
outcome, and verification steps. The health gate rejects artifacts without this
portable test plan.

## Assistant controls and measurement

Users can choose Brief, Guided, or Technical response detail. The API enforces
100, 180, and 400-word conversational limits respectively; artifact bodies and
workflow plans are not truncated.

`/api/events` records allowlisted operational metadata such as intent, latency,
recommendation count, health outcomes, downloads, and helpful/unhelpful votes.
It never accepts prompt text, conversation text, attachments, or artifact content.
Events go to Vercel logs by default. Set `ANALYTICS_WEBHOOK_URL` to forward the
same sanitized event envelope to an analytics collector.
