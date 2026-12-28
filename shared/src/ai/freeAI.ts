import type { AIConnection } from './providers';

export const FREE_AI_URL = 'https://openrouter.ai/api/v1';

export interface FreeUsage { remaining: number; limit: number }

interface ListedModel {
  id: string;
  context_length?: number;
  supported_parameters?: string[];
  pricing?: { prompt?: string; completion?: string };
  reasoning?: { mandatory?: boolean };
}

export interface FreeModel {
  id: string;
  /** Thinking first makes a short answer take a minute, so it is turned off where the model allows. */
  canSkipThinking: boolean;
}

/** Picks any free model that can answer, for when the others are unavailable. */
const ANY_FREE: FreeModel = { id: 'openrouter/free', canSkipThinking: false };
/** Larger general models first. Only an order: whatever is free at the moment is used. */
const PREFERRED = [/^nvidia\/nemotron.*(super|ultra)/, /^z-ai\/glm/, /^prime-intellect\//, /^(qwen|deepseek|openai|meta-llama|mistralai|google)\//];
/** Too small or too specialised to write a resume. */
const UNSUITABLE = /toolcall|coder|guard|safety|nano|mini|\blfm|[-_](?:[0-9]|1[0-4])(?:\.\d+)?b\b/i;
const MIN_CONTEXT = 32_000;
const MAX_MODELS = 4;
const CACHE_MS = 60 * 60 * 1000;
let cached: { models: FreeModel[]; at: number } | null = null;

const isFree = ({ id, pricing }: ListedModel) => id.endsWith(':free')
  && Number(pricing?.prompt) === 0 && Number(pricing?.completion) === 0;

export function chooseFreeModels(listed: ListedModel[]): FreeModel[] {
  const rank = ({ id, canSkipThinking }: FreeModel) => {
    const i = PREFERRED.findIndex((pattern) => pattern.test(id));
    return (canSkipThinking ? 0 : 100) + (i < 0 ? PREFERRED.length : i);
  };
  const chosen = listed
    .filter((m) => isFree(m) && !m.id.startsWith('~') && !UNSUITABLE.test(m.id)
      && (m.context_length ?? 0) >= MIN_CONTEXT && m.supported_parameters?.includes('structured_outputs'))
    .map((m) => ({ id: m.id, canSkipThinking: m.reasoning?.mandatory !== true }))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, MAX_MODELS);
  return [...chosen, ANY_FREE];
}

/** Every entry is free, so a request can never be charged. The list is public and is fetched without the key. */
export async function freeModels(): Promise<FreeModel[]> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.models;
  try {
    const response = await fetch(`${FREE_AI_URL}/models`, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
    const { data } = await response.json() as { data: ListedModel[] };
    cached = { models: chooseFreeModels(data), at: Date.now() };
    return cached.models;
  } catch {
    return [ANY_FREE];
  }
}

/** Null when OpenRouter doesn't say. */
export async function freeUsage(connection: AIConnection): Promise<FreeUsage | null> {
  try {
    const response = await fetch(`${FREE_AI_URL}/key`, {
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      headers: { Authorization: `Bearer ${connection.apiKey}` },
    });
    const { data } = await response.json() as { data?: { free_model_daily_requests?: Partial<FreeUsage> } };
    const usage = data?.free_model_daily_requests;
    return typeof usage?.remaining === 'number' && typeof usage.limit === 'number'
      ? { remaining: usage.remaining, limit: usage.limit } : null;
  } catch {
    return null;
  }
}

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));

/**
 * Signs in to OpenRouter with PKCE, which needs no server and no secret of ours.
 * authorize opens the page and resolves with the address it returned to.
 */
export async function signInToFreeAI(
  callbackUrl: string,
  authorize: (url: string) => Promise<string | undefined>,
): Promise<AIConnection> {
  const verifier = randomToken();
  const state = randomToken();
  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const url = new URL('https://openrouter.ai/auth');
  url.search = new URLSearchParams({
    callback_url: callbackUrl,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    key_label: 'Resume Builder',
    // Only free models are used. These limit the harm if the key were ever stolen.
    limit: '1',
    expiration: '90-days',
  }).toString();

  const returned = await authorize(url.href);
  const params = returned ? new URL(returned).searchParams : null;
  const code = params?.get('code');
  if (!code || params?.get('state') !== state) throw new Error('Sign-in was not completed. Please try again.');

  const response = await fetch(`${FREE_AI_URL}/auth/keys`, {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
  }).catch(() => null);
  const key = (await response?.json().catch(() => null) as { key?: unknown } | null)?.key;
  if (!response?.ok || typeof key !== 'string' || !key) {
    throw new Error('OpenRouter did not complete the sign-in. Please try again.');
  }
  return { provider: 'free', apiKey: key, model: '', baseUrl: FREE_AI_URL };
}
