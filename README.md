# What's Wrong?

Learn from competitors’ unhappy customers before you ship. Start with a company URL, investigate comparable products, and see the three most frequent complaint topics, the platforms behind them, and the individual comments.

[Open the app](https://whats-wrong.icon-generator-edlee.workers.dev/) · [Keyboard stands](https://whats-wrong.icon-generator-edlee.workers.dev/?report=whalebone.shop) · [iPhone Duo competitors](https://whats-wrong.icon-generator-edlee.workers.dev/?report=apple.com/iphone-duo)

Both reports are saved research runs. For other URLs, use the generated agent request or import reviews. The public app holds new imports in the current browser session.

## From complaints to ads

Open a saved report and click an ad under a top complaint to compare it with the target product page or download a 1080 × 1080 PNG. AI drafts can change product details. Verify the image and claims before use.

For a new report, include the original company or product page as `targetUrl` in your review JSON. The site makes a free layout with the page’s preview photo and a question about each complaint. **Change photo** replaces that card’s image locally. For a generated draft, select **Use Micro → Copy brief**, send it to your Micro agent, approve its quote, then use **Import ad** to load the square result. Download edits before refreshing. No paid order runs on page load.

## Run locally

Use Node 22.12+ and npm.

```sh
npm ci
npm start
```

Open [the home page](http://localhost:4317/) or [the fictional travel mug report](http://localhost:4317/?sample=1). Run `npm test` for offline checks.

- **Company URL** reads the public homepage and suggests an editable search term. Copy the research request into an agent with the [skill](skills/whats-wrong/SKILL.md) and Micro connected. The website itself never buys data.
- **Import reviews** accepts a public Etsy or Amazon listing, rated comments pasted one per line, or the JSON from the [Micro collector](docs/sources.md). Some sites block HTML requests or hide reviews behind JavaScript. Use a permitted export when that happens.
- **Report** ranks complaint themes by comment count. Each card opens the comments behind it. Source links point to the review when supplied, otherwise the listing when available. Opportunities suggests product tests and separates market context from complaints.

Reports stay in server memory for the last 30 runs. Export a JSON copy before restarting. To pin a report to a domain locally, put the normalized evidence JSON in `.local-reports/example.com.json` and restart. Omit www. This directory is ignored by Git. Never commit raw reviews, credentials or customer data.

## Agent and API

Install the [skill folder](skills/whats-wrong) in your agent's skills directory. With Python 3 and the server running, try `python3 skills/whats-wrong/scripts/diagnose.py --example amazon`. The agent can use Micro MCP with its own sign-in. The optional standalone collector uses a separate API key.

POST JSON to `/api/market` with `{"query":"Keyboard stands","reviews":[{"product":"Example stand","rating":2,"source":"Etsy","text":"Missing screws"}]}`. Open the returned `reportPath` on the same server. POST `{"example":"all"}` to `/api/diagnose` for the demo.

The engine uses English keyword rules and assigns one topic per comment. Ratings of 1–3 stars count as negative. Reddit posts and YouTube comments can be flagged explicitly or matched by complaint phrases. Inspect source text for ambiguous matches. Exact repeated text within a product and platform counts once. Unknown platforms do not increase source counts. These are sample counts, not market estimates.

[Working pitch](docs/pitch.md) · [Build log](docs/build-log.md) · [Source guide](docs/sources.md)

## Journal

### 2026-12-12 12:36 — First interactive report

<img src="docs/journal/2026-12-12-overview.png" width="480" alt="Fictional travel mug competitor analysis">

## Deploy to Cloudflare Workers

After npm ci, sign in with `npx wrangler login`. Choose your own Worker name in wrangler.jsonc. Run `npm run deploy` for the fictional sample only. This replaces any saved examples on that Worker.

To republish the two hackathon reports from the original machine, run the following with the reviewed JSON files in .local-reports.

```sh
npm run build -- whalebone.shop apple.com/iphone-duo
npx wrangler deploy
```

The build includes selected complaint excerpts and product links. Raw reports stay outside Git and the public assets. The Worker needs no Micro key.
