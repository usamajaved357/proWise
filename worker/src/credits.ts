// Credits. Every change is one line in credit_entry; the database applies it to the
// balance in the same step, so a balance can't be wrong, go below zero or count twice.
import { COSTS, FREE_CREDITS } from '../../landing/src/data/plans.js';
import type { Env } from './env';

export type Use = keyof typeof COSTS;
export interface Balance { monthly: number; extra: number; allowance: number }
export interface Entry { kind: string; amount: number; at: number }

async function scramble(secret: string, text: string): Promise<string> {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The balance, opened with the free credits the first time it is asked for. */
export async function balance(env: Env, user: { id: string; email: string }): Promise<Balance> {
  const read = () => env.DB.prepare('select monthly, extra, allowance from credits where userId = ?').bind(user.id).first<Balance>();
  const found = await read();
  if (found) return found;
  const hash = await scramble(env.BETTER_AUTH_SECRET, `welcome:${user.email.toLowerCase()}`);
  await env.DB.batch([
    env.DB.prepare('insert into credits (userId) values (?) on conflict do nothing').bind(user.id),
    env.DB.prepare('insert into welcomed (emailHash, userId) values (?, ?) on conflict do nothing').bind(hash, user.id),
    env.DB.prepare(
      `insert into credit_entry (userId, ref, kind, extra, createdAt)
       select userId, 'welcome:' || userId, 'welcome', ?, ? from welcomed where emailHash = ? and userId = ?
       on conflict (ref) do nothing`
    ).bind(FREE_CREDITS, Date.now(), hash, user.id)
  ]);
  return (await read())!;
}

/**
 * Take the credits for one letter or audit, monthly ones first. `id` names this one
 * request: asking again with the same id gives "repeat" and takes nothing more.
 */
export async function spend(env: Env, user: { id: string; email: string }, use: Use, id: string): Promise<'ok' | 'repeat' | 'empty'> {
  await balance(env, user);
  const cost = COSTS[use], ref = `use:${user.id}:${id}`;
  const taken = await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, monthly, extra, createdAt)
     select userId, ?1, ?2, -min(monthly, ?3), min(monthly, ?3) - ?3, ?4 from credits where userId = ?5 and monthly + extra >= ?3
     on conflict (ref) do nothing returning id`
  ).bind(ref, use, cost, Date.now(), user.id).first();
  if (taken) return 'ok';
  return (await env.DB.prepare('select 1 from credit_entry where ref = ?').bind(ref).first()) ? 'repeat' : 'empty';
}

/** Give them back when the letter or audit failed. Safe to call twice. */
export async function giveBack(env: Env, userId: string, id: string): Promise<void> {
  await env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, monthly, extra, createdAt)
     select userId, 'back:' || ref, 'back', -monthly, -extra, ? from credit_entry where ref = ?
     on conflict (ref) do nothing`
  ).bind(Date.now(), `use:${userId}:${id}`).run();
}

// The rest is only called with what Stripe confirmed (see billing.ts).
const change = (env: Env, userId: string, ref: string, kind: string, amounts: string, where: string, ...values: (string | number)[]) =>
  env.DB.prepare(
    `insert into credit_entry (userId, ref, kind, monthly, extra, createdAt)
     select userId, ?1, ?2, ${amounts}, ?3 from credits where userId = ?4 and ${where} on conflict (ref) do nothing`
  ).bind(ref, kind, Date.now(), userId, ...values).run();

/** A paid month: last month's leftovers are replaced, not added to. */
export const startMonth = (env: Env, userId: string, invoice: string, credits: number) =>
  change(env, userId, `invoice:${invoice}`, 'plan', '?5 - monthly, 0', 'true', credits);

/** A paid upgrade in the middle of a month. */
export const topUpMonth = (env: Env, userId: string, invoice: string, credits: number) =>
  change(env, userId, `invoice:${invoice}`, 'upgrade', '?5, 0', 'true', credits);

export const addPack = (env: Env, userId: string, session: string, credits: number) =>
  change(env, userId, `pack:${session}`, 'pack', '0, ?5', 'true', credits);

/** The plan has stopped: its monthly credits stop too. Extra credits stay. */
export const endPlan = (env: Env, userId: string, id: string) => change(env, userId, `end:${id}`, 'end', '-monthly, 0', 'monthly > 0');

/** A refunded payment: take back what is left of the credits it gave. */
export const takeBack = (env: Env, userId: string, ref: string, from: 'monthly' | 'extra', credits: number) =>
  change(env, userId, `refund:${ref}`, 'refund', from === 'monthly' ? '-min(monthly, ?5), 0' : '0, -min(extra, ?5)',
    'exists (select 1 from credit_entry where ref = ?6)', credits, ref);

export async function history(env: Env, userId: string, limit = 8): Promise<Entry[]> {
  const { results } = await env.DB.prepare(
    'select kind, monthly + extra as amount, createdAt as at from credit_entry where userId = ? and monthly + extra <> 0 order by id desc limit ?'
  ).bind(userId, limit).all<Entry>();
  return results;
}
