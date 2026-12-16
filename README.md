# HowdoI.ai

[Ask a question](https://howdoi.ai/) or [edit a draft](https://howdoi.ai/write). The app runs on Cloudflare Workers with static assets and Llama 3.1 8B via the Workers AI binding. It has no live search or external tool integrations.

## Run and deploy

Use Node 24+ and Wrangler 4. Install with Yarn Classic (`yarn --cwd vite install --frozen-lockfile`) and run `yarn --cwd vite build` before local testing or deployment. Run `npx wrangler@4 login`, then `npx wrangler@4 dev`. Workers AI calls use your Cloudflare account even during development. Run `node --test worker.test.mjs` for offline checks.

For your own deployment, pick a unique Worker name and an unused rate limit namespace in a copy of wrangler.jsonc named wrangler.production.json. Deploy with `npx wrangler@4 deploy -c wrangler.production.json`. The default publishes to workers.dev. For an existing proxied domain, set workers_dev to false and add your zone's Worker routes to that local config. Keep using the same config for updates. Only vite/dist/ is served. No API key belongs in the project.

## Privacy and cost

The browser keeps recent chat turns in memory and sends a bounded context with each follow-up. Write sends the draft and instruction. Cloudflare processes those requests. The app stores only a UTC day and request count in a SQLite-backed Durable Object. The rate limiter uses client IP. Avoid entering sensitive information.

The Worker allows eight requests per minute per IP per Cloudflare location and reserves at most 180 inference attempts globally per UTC day, including failed calls. Each generation is capped at 600 output tokens. These limits reduce exposure but cannot guarantee a zero bill on a paid account. Check [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and account-wide usage.
