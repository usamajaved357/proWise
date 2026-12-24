export interface Env {
  DB: D1Database;
  EMAIL: SendEmail;
  /** Where the website lives, e.g. https://snagai.pro. Links in emails start with it. */
  SITE_URL: string;
  EMAIL_FROM: string;
  /** "send" for real emails, "log" to print them in the terminal instead. */
  EMAIL_MODE: string;
  /** Chrome extension ids allowed to use a signed-in account, separated by commas. */
  EXTENSION_IDS: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET?: string;
  BETTER_AUTH_SECRET: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** "on": Stripe is the seller and handles sales tax. Needs switching on in Stripe too. */
  STRIPE_MANAGED_PAYMENTS: string;
  ANTHROPIC_API_KEY?: string;
  /** Slows down anyone hammering the AI features. */
  AI_LIMIT: RateLimit;
  /** Slows down anyone hammering the payment buttons. */
  BILLING_LIMIT: RateLimit;
}
