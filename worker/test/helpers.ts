import { env, exports } from 'cloudflare:workers';
import { vi } from 'vitest';

export const SITE = 'https://snagai.test';
export const DB = (env as unknown as { DB: D1Database }).DB;

/** Every email "sent" so far, read from the log. */
export const inbox: { to: string; subject: string; url: string }[] = [];
const print = console.log;
vi.spyOn(console, 'log').mockImplementation((...args) => {
  const m = /\[email to (.+?)\] (.+)\n(\S+)/.exec(String(args[0]));
  if (m) inbox.push({ to: m[1]!, subject: m[2]!, url: m[3]! });
  else print(...args);
});
export async function email(to: string, subject: RegExp) {
  return vi.waitFor(() => {
    const found = inbox.findLast((m) => m.to === to.toLowerCase() && subject.test(m.subject));
    if (!found) throw new Error(`No email to ${to} matching ${subject}`);
    return found;
  });
}

let nextIp = 1;
/** A browser: keeps its cookies and has its own internet address. */
export class Browser {
  cookies = new Map<string, string>();
  ip = `203.0.113.${nextIp++}`;
  constructor(public origin: string | null = SITE) {}
  async go(path: string, body?: unknown, headers: Record<string, string> = {}) {
    const response = await exports.default.fetch(path.startsWith('http') ? path : SITE + path, {
      method: body === undefined ? 'GET' : 'POST',
      redirect: 'manual',
      headers: {
        'cf-connecting-ip': this.ip,
        ...(this.origin ? { origin: this.origin } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        ...headers
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair = '', ...rest] = line.split(';');
      const at = pair.indexOf('=');
      if (rest.some((r) => /max-age=0/i.test(r))) this.cookies.delete(pair.slice(0, at));
      else this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await response.text();
    let data: any = text;
    try { data = JSON.parse(text); } catch {}
    return { status: response.status, headers: response.headers, data };
  }
  signUp = (address: string, password = 'correct horse') => this.go('/api/auth/sign-up/email', { name: 'Ann', email: address, password, callbackURL: '/account.html' });
  signIn = (address: string, password = 'correct horse') => this.go('/api/auth/sign-in/email', { email: address, password, callbackURL: '/account.html' });
  me = () => this.go('/api/me');
}

/** A confirmed, signed-in person. */
export async function member(address: string, password?: string) {
  const browser = new Browser();
  await browser.signUp(address, password);
  await browser.go((await email(address, /Confirm your email/)).url);
  return browser;
}
