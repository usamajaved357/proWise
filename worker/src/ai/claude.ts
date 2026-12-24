// Talking to Claude, the AI behind every feature.
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { Env } from '../env';

/**
 * Which Claude model each feature uses, and how hard it thinks: the one place to change it.
 * Chosen by comparing real letters and audits. Haiku 4.5 invented experience the freelancer
 * didn't have; Haiku 5.5 sticks to the profile and costs less. Compare again before switching.
 */
export const MODELS = {
  letter: { model: 'claude-haiku-5-5', effort: 'medium' },
  name: { model: 'claude-haiku-5-5', effort: 'low' },
  job: { model: 'claude-haiku-5-5', effort: 'low' }, // same verdicts as medium, three times faster
  feed: { model: 'claude-haiku-5-5', effort: 'medium' },
  profile: { model: 'claude-sonnet-5-6', effort: 'medium' }
} as const;
export type Job = keyof typeof MODELS;

/** The AI couldn't answer. The credits go back and the person sees a clear message. */
export class AiFailed extends Error {
  constructor(public code: 'AI_OFF' | 'AI_BUSY' | 'AI_FAILED', reason: string) { super(reason); }
}

/** `maxTokens` covers the thinking too, so leave plenty of room: only what is used is paid for. */
export interface Ask { env: Env; job: Job; system: string; user: string; maxTokens: number; signal?: AbortSignal; cache?: boolean }

const TIMEOUT = 90_000;
function clientFor(env: Env) {
  if (!env.ANTHROPIC_API_KEY) throw new AiFailed('AI_OFF', 'ANTHROPIC_API_KEY is not set.');
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: TIMEOUT, maxRetries: 1 });
}

const requestFor = ({ job, system, user, maxTokens, cache }: Ask) => ({
  model: MODELS[job].model,
  max_tokens: maxTokens,
  output_config: { effort: MODELS[job].effort },
  // The long instructions are the same every time, so Claude can remember them for an hour at a tenth of the price.
  system: cache ? [{ type: 'text' as const, text: system, cache_control: { type: 'ephemeral' as const, ttl: '1h' as const } }] : system,
  messages: [{ role: 'user' as const, content: user }]
});

/** Turns whatever went wrong into one of our three reasons. The details go to the log, never to the visitor. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AiFailed) throw error;
    const busy = error instanceof Anthropic.RateLimitError || error instanceof Anthropic.APIConnectionError || (error instanceof Anthropic.APIError && (error.status ?? 0) >= 500);
    throw new AiFailed(busy ? 'AI_BUSY' : 'AI_FAILED', error instanceof Error ? error.message : String(error));
  }
}

function finished(reason: string | null) {
  if (reason !== 'end_turn') throw new AiFailed('AI_FAILED', `stopped early: ${reason}`);
}

export const askForText = (ask: Ask) => guarded(async () => {
  const reply = await clientFor(ask.env).messages.create(requestFor(ask), { signal: ask.signal });
  finished(reply.stop_reason);
  return reply.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
});

/** An answer in a fixed shape. Claude's API makes sure it fits the schema. */
export const askForJson = <T>(ask: Ask, schema: Record<string, unknown>) => guarded(async () => {
  const reply = await clientFor(ask.env).messages.parse(
    { ...requestFor(ask), output_config: { effort: MODELS[ask.job].effort, format: jsonSchemaOutputFormat(schema as never) } }, { signal: ask.signal });
  finished(reply.stop_reason);
  if (!reply.parsed_output) throw new AiFailed('AI_FAILED', 'empty answer');
  return reply.parsed_output as T;
});
