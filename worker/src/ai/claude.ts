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
  letter: { model: 'claude-haiku-5-5', effort: 'medium' }, // low takes 11 seconds instead of 20, but wrote the worst letter for 9 of 14 jobs
  repair: { model: 'claude-haiku-5-5', effort: 'low' }, // mends the parts of a letter that failed a check
  style: { model: 'claude-haiku-5-5', effort: 'medium' }, // reads somebody's own letter, once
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

/** `maxTokens` covers the thinking too, so leave plenty of room: only what is used is paid for. `hear` gets the answer while it is being written. */
export interface Ask { env: Env; job: Job; system: string; user: string; maxTokens: number; signal?: AbortSignal; cache?: boolean; hear?: (soFar: string) => void }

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
  const request = { ...requestFor(ask), output_config: { effort: MODELS[ask.job].effort, format: jsonSchemaOutputFormat(schema as never) } }, { hear } = ask;
  const reply = hear ? await listen() : await clientFor(ask.env).messages.parse(request, { signal: ask.signal });
  finished(reply.stop_reason);
  if (!reply.parsed_output) throw new AiFailed('AI_FAILED', 'empty answer');
  return reply.parsed_output as T;

  async function listen() {
    // The client's own time limit ends when the first words arrive, so the whole answer gets one here.
    const late = AbortSignal.timeout(TIMEOUT), stream = clientFor(ask.env).messages.stream(request, { signal: ask.signal ? AbortSignal.any([ask.signal, late]) : late });
    stream.on('text', (_, soFar) => hear!(soFar));
    try {
      return await stream.finalMessage();
    } catch (error) {
      // Trouble in the middle of an answer comes without a status, only with its kind.
      const busy = error instanceof Anthropic.APIError && !error.status && ['overloaded_error', 'rate_limit_error', 'api_error'].includes(error.type ?? '');
      if (busy || (late.aborted && !ask.signal?.aborted)) throw new AiFailed('AI_BUSY', error instanceof Error ? error.message : String(error));
      throw error;
    }
  }
});
