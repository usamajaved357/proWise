// Credits. Every change is one line in credit_entry; the database applies it to the
// balance in the same step, so a balance can't be wrong, go below zero or count twice.
import { COSTS, FREE_CREDITS } from '../../landing/src/data/credits.js';
import type { Env } from './env';

export type Use = keyof typeof COSTS;
export interface Entry { kind: string; amount: number; at: number }
type User = { id: string; email: string };

async function scramble(secret: string, text: string): Promise<string> {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** How many credits someone has. The first time it is asked for, the free ones are added. */
export async function balance(env: Env, user: User): Promise<number> {
  const read = () => env.DB.prepare('select balance from credits where userId = ?').bind(user.id).first<number>('balance');
  const found = await read();
  if (found !== null) return found;
  const hash = await scramble(env.BETTER_AUTH_SECRET, `welcome:${user.email.toLowerCase()}`);
  await env.DB.batch([
    env.DB.prepare('insert into credits (userId) values (?) on conflict do nothing').bind(user.id),
    env.DB.prepare('insert into welcomed (emailHash, userId) values (?, ?) on conflict do nothing').bind(hash, user.id),
    env.DB.prepare(
      `insert into credit_entry (userId, ref, kind, amount, createdAt)
       select userId, 'welcome:' || userId, 'welcome', ?, ? from welcomed where emailHash = ? and userId = ?
       on conflict (ref) do nothing`
    ).bind(FREE_CREDITS, Date.now(), hash, user.id)
  ]);
  return (await read()) ?? 0;
}

/**
 * Take the credits for one use of a feature. `id` names this one request: asking
 * again with the same id gives "repeat" and takes nothing more.
 */
export async function spend(env: Env, user: User, use: Use, id: string): Promise<'ok' | 'repeat' | 'empty'> {
  await balance(env, user);
  const ref = `use:${user.id}:${id}`;
  const taken = await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, amount, createdAt)
     select userId, ?1, ?2, -?3, ?4 from credits where userId = ?5 and balance >= ?3
     on conflict (ref) do nothing returning id`
  ).bind(ref, use, COSTS[use], Date.now(), user.id).first();
  if (taken) return 'ok';
  return (await env.DB.prepare('select 1 from credit_entry where ref = ?').bind(ref).first()) ? 'repeat' : 'empty';
}

/** Give them back when the feature failed. Safe to call twice. */
export async function giveBack(env: Env, userId: string, id: string): Promise<void> {
  await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, amount, createdAt)
     select userId, 'back:' || ref, 'back', -amount, ? from credit_entry where ref = ?
     on conflict (ref) do nothing`
  ).bind(Date.now(), `use:${userId}:${id}`).run();
}

/**
 * The first change to a letter is free. "ok" claims it, "used" means it is gone (or this
 * isn't a letter they paid for), "repeat" means this same click already claimed it.
 * Seeing the same letter written the other way is free once too: that is the "switch".
 */
export async function freeChange(env: Env, userId: string, letterId: string, id: string, what: 'free' | 'switch' = 'free'): Promise<'ok' | 'used' | 'repeat'> {
  const letter = `use:${userId}:${letterId}`, ref = `${what}:${letter}`;
  const claimed = await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, amount, createdAt)
     select userId, ?1, ?2, 0, ?3 from credit_entry
     where ref = ?4 and kind = 'letter' and not exists (select 1 from credit_entry where ref = 'back:' || ?4)
     on conflict (ref) do nothing returning id`
  ).bind(ref, `change:${id}`, Date.now(), letter).first();
  if (claimed) return 'ok';
  const before = await env.DB.prepare('select kind from credit_entry where ref = ?').bind(ref).first<string>('kind');
  return before === `change:${id}` ? 'repeat' : 'used';
}

/** The free change failed, so it is still there to use. */
export async function undoFreeChange(env: Env, userId: string, letterId: string, what: 'free' | 'switch' = 'free'): Promise<void> {
  await env.DB.prepare('delete from credit_entry where ref = ? and amount = 0').bind(`${what}:use:${userId}:${letterId}`).run();
}

/** Reading an own letter and trying it out costs nothing, so it has a limit for each day. */
export const TRIES = 15;
export async function freeTry(env: Env, userId: string): Promise<boolean> {
  const now = Date.now();
  return !!(await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, amount, createdAt)
     select ?1, ?2, 'try', 0, ?3 where (select count(*) from credit_entry where userId = ?1 and kind = 'try' and createdAt > ?4) < ?5 returning id`
  ).bind(userId, `try:${userId}:${crypto.randomUUID()}`, now, now - 86_400_000, TRIES).first());
}

/** Credits somebody paid for. Only called with what Stripe confirmed (see billing.ts). */
export async function addBought(env: Env, userId: string, checkout: string, credits: number): Promise<void> {
  await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, amount, createdAt) values (?, ?, 'bought', ?, ?) on conflict (ref) do nothing`
  ).bind(userId, `bought:${checkout}`, credits, Date.now()).run();
}

/** The payment was refunded or disputed: take back what is left of the credits it gave. */
export async function takeBack(env: Env, userId: string, checkout: string, credits: number): Promise<void> {
  await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, amount, createdAt)
     select userId, ?1, 'refund', -min(balance, ?2), ?3 from credits
     where userId = ?4 and exists (select 1 from credit_entry where ref = ?5)
     on conflict (ref) do nothing`
  ).bind(`refund:${checkout}`, credits, Date.now(), userId, `bought:${checkout}`).run();
}

/** Credits used on each feature in the last days, without the ones that were given back. */
export async function used(env: Env, userId: string, days = 30): Promise<Record<Use, number>> {
  const { results } = await env.DB.prepare(
    `select kind, -sum(amount) as total from credit_entry e where userId = ? and createdAt > ? and kind in ('letter', 'job', 'feed', 'profile')
     and not exists (select 1 from credit_entry where ref = 'back:' || e.ref) group by kind`
  ).bind(userId, Date.now() - days * 86_400_000).all<{ kind: Use; total: number }>();
  return { letter: 0, job: 0, feed: 0, profile: 0, ...Object.fromEntries(results.map((r) => [r.kind, r.total])) };
}

export async function history(env: Env, userId: string, limit = 60): Promise<Entry[]> {
  const { results } = await env.DB.prepare(
    'select kind, amount, createdAt as at from credit_entry where userId = ? and amount <> 0 order by id desc limit ?'
  ).bind(userId, limit).all<Entry>();
  return results;
}
