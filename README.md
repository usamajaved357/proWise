# PropWise — Upwork AI Proposal Writer

One repo, three parts:

```
propwise/
├── worker/          ← NEW server on Cloudflare: accounts now, credits and AI later (replaces server/)
│   ├── src/         ← index.ts (addresses), auth.ts (accounts), email.ts
│   ├── migrations/  ← Database tables
│   └── test/        ← npm test
├── server/          ← Node.js backend (deploy to Render)
│   └── server.js
├── extension/       ← Chrome extension
│   ├── manifest.json
│   ├── background/
│   ├── content/
│   ├── popup/
│   └── icons/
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
**Landing** → Netlify (builds `landing/` with `npm run build`; the PADDLE_* variables are set in Netlify)
**Extension** → Load unpacked from `extension/` folder in Chrome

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
