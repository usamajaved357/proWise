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
}
