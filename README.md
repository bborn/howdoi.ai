# HowdoI.ai

[Ask a question](https://howdoi.ai/) or [edit a draft](https://howdoi.ai/write). The app runs on Cloudflare Workers with static assets and Llama 3.1 8B via the Workers AI binding. It has no live search or external tool integrations.

## Run and deploy

Use Node 24+ and Wrangler 4. Install with Yarn Classic (`yarn --cwd vite install --frozen-lockfile`) and run `yarn --cwd vite build` before local testing or deployment. Run `npx wrangler@4 login`, then `npx wrangler@4 dev`. Workers AI calls use your Cloudflare account even during development. Run `node --test worker.test.mjs` for offline checks.

For your own deployment, pick a unique Worker name and an unused rate limit namespace in a copy of wrangler.jsonc named wrangler.production.json. Deploy with `npx wrangler@4 deploy -c wrangler.production.json`. The default publishes to workers.dev. For an existing proxied domain, set workers_dev to false and add your zone's Worker routes to that local config. Keep using the same config for updates. Only vite/dist/ is served. No API key belongs in the project.

## Privacy and cost

The browser keeps recent chat turns in memory and sends a bounded context with each follow-up. Write sends the draft and instruction. Cloudflare processes those requests. The Durable Object stores a pause flag, the UTC day, a total counter and counts keyed by daily HMACs of visitor IP addresses. It replaces the daily counters on the first accepted request of the next UTC day. The rate limiter uses client IP. Avoid entering sensitive information.

The Worker allows eight requests per minute per IP per Cloudflare location and allows 25 attempts per IP per UTC day across chat and editing. It reserves at most 180 inference attempts globally per UTC day, including failed calls. Each generation is capped at 600 output tokens. These limits reduce exposure but cannot guarantee a zero bill on a paid account. Check [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and account-wide usage.


## Emergency switch

Create a random 256-bit secret for each deployment. Keep it outside Git and set it as the Worker secret `CONTROL_TOKEN` with Wrangler using the same configuration as the deployment. Local development requires a separate value in the ignored .dev.vars file.

For howdoi.ai operators, store the matching secret in `~/.config/howdoi.ai/control` with owner-only permissions. Run `node control.mjs off` to pause new AI calls across both domains, `node control.mjs status` to check, and `node control.mjs on` to resume. The flag persists across deployments. Pausing preserves the counters and does not interrupt in-flight requests. Forks must point control.mjs at their own domain before use.

## Bot protection

Create an invisible Cloudflare Turnstile widget scoped to your domain. Before building, put only its public key in `vite/.env.production.local` as `VITE_TURNSTILE_SITE_KEY`. Set the matching private `TURNSTILE_SECRET` with Wrangler using the production configuration. Use separate test keys for local development. The Worker verifies each single-use response against the requested hostname and action before reserving quota. Both endpoints fail closed if validation is unavailable. The [privacy policy](https://howdoi.ai/privacy) includes Cloudflare’s Turnstile Privacy Addendum.

The production zone also limits bursts across /chat and /editor to eight requests per IP per ten seconds. Cloudflare blocks excess traffic for ten seconds. Configure this separately in your zone's security rules. Account budget alerts cover all products and do not stop spending.
