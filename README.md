# Snag AI: Upwork proposal writer

One repo, three parts:

```
proWise/
├── worker/          ← NEW server on Cloudflare: accounts, credits, payments and the AI features (replaces server/)
│   ├── src/         ← index.ts (addresses), auth.ts (accounts), billing.ts (Stripe), credits.ts, email.ts
│   │   └── ai/      ← letter.ts, job-audit.ts, profile-audit.ts; which AI model each uses is in claude.ts
│   ├── scripts/     ← stripe-setup.mjs: creates the credit packs in Stripe
│   ├── migrations/  ← Database tables
│   └── test/        ← npm test
├── server/          ← Node.js backend (deploy to Render)
│   └── server.js
├── extension/       ← Chrome extension (no build step)
│   ├── background.js   ← Talks to the server; the only part that does
│   ├── upwork/         ← On Upwork: reads jobs and profiles, fills in the form, shows the panel (panel.js)
│   ├── dashboard/      ← Profile, Alerts, Letters, Profile audit, Credits, Settings
│   ├── popup/          ← The window behind the toolbar button
│   └── shared/         ← ui.css (the look), kit.js (the parts), match.js (filters and score), store.js (what is remembered)
├── landing/         ← Website, built with Astro (deployed by Netlify, see netlify.toml)
│   ├── public/      ← Files served as they are: logos, images, sitemap
│   └── src/
│       ├── pages/       ← One file per page
│       ├── components/  ← Header, footer, chat, checkout; home/ has the homepage sections
│       ├── data/        ← Prices, questions, chat answers, links
│       ├── scripts/     ← Behaviour, one file per job
│       ├── styles/      ← One file per section; colours and page width in base.css
│       └── config.js    ← Live or local server
└── README.md
```

## Deploy

**Server** → Render.com (connect this repo, root dir: `server`)
**Landing** → Netlify (builds `landing/` with `npm run build`). The pricing and account pages need `worker/`, so keep this off `main` until it is live on Cloudflare
**Extension** → `scripts/pack-extension.sh` makes the zip for the Chrome Web Store

## Run the website on this computer

```
cd landing
npm install      # first time only
npm run dev      # http://localhost:5500
```

Sign-in needs the new server too, in a second terminal. Emails are not sent on
this computer: their links are printed in that terminal.

```
cd worker
npm install      # first time only
npm run dev      # http://localhost:8787
```

### Payments (Stripe)

There are no plans: people buy credits once. Packs, prices and what each feature uses are set in `landing/src/data/credits.js`, for the site and the server. Stripe (Managed Payments) charges and pays the sales tax.

1. In the "Snag AI" sandbox in Stripe, copy the secret key into `worker/.dev.vars` (`STRIPE_SECRET_KEY=`).
2. `cd worker && npm run stripe` creates the credit packs in Stripe. Run it again after changing a price.
3. Pay with card `4242 4242 4242 4242`, any future date and any code.

### AI features

Put a Claude API key in `worker/.dev.vars` (`ANTHROPIC_API_KEY=`), from https://platform.claude.com/settings/keys, then restart the server.

### The extension

1. Start the website and the server (both commands above).
2. In Chrome, open `chrome://extensions`, switch on Developer mode, choose **Load unpacked** and pick the `extension/` folder.
3. Its id must be in `EXTENSION_IDS` in `worker/.dev.vars`, or the server refuses it. Restart the server after changing that.

Loaded from the folder it uses http://localhost:5500; from the store it uses https://snagai.pro. Nothing to switch.
After changing the logo, run `scripts/render-icons.sh`.

## Environment variables (Render)

```
ANTHROPIC_API_KEY=sk-ant-...
LICENSE_SECRET=your-secret
RESEND_API_KEY=re_...        (from resend.com — free email sending)
PADDLE_WEBHOOK_SECRET=...    (from Paddle dashboard)
PADDLE_PRICE_STARTER=pri_... (Paddle price ID for $19 plan)
PADDLE_PRICE_PRO=pri_...     (Paddle price ID for $35 plan)
PADDLE_PRICE_AGENCY=pri_...  (Paddle price ID for $55 plan)
```
