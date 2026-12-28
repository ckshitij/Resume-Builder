import { FREE_AI_URL, type FreeModel, freeModels } from './freeAI';
import type { ChatRequest, ChatTurn } from './generate';
import { toMessages, toResponseFormat } from './openaiCompatible';
import type { AIConnection } from './providers';

/** How long a model may take to start writing, and then to pause. Another is usually quicker than waiting. */
const START_MS = { private: 8_000, any: 12_000 };
const PAUSE_MS = 12_000;
/** After this, no further model is tried. */
const GIVE_UP_MS = 45_000;
/** Enough for a whole resume. Stops a model that never finishes. */
const MAX_TOKENS = 8_000;

/** Models left out for a while after a failed request: `${mode} ${model id}` to when they may be tried again. */
const skip = new Map<string, number>();
const SLOW_FOR_MS = 10 * 60_000;
const UNAVAILABLE_FOR_MS = 60 * 60_000;

type Mode = keyof typeof START_MS;

class FreeAIError extends Error {
  constructor(message: string, readonly final = false) {
    super(message);
  }
}

const TOO_SLOW = 'The free AI is taking too long right now. Please try again in a few minutes, or use your own AI key.';

function toError(status: number, detail: string): FreeAIError {
  if (status === 401) {
    return new FreeAIError('Your free AI sign-in has ended. Sign out on the AI tab, then turn it on again.', true);
  }
  if (status === 429 && /per-day|daily/i.test(detail)) {
    return new FreeAIError("You've used today's free AI requests. More are available after midnight UTC, or you can use your own AI key.", true);
  }
  if (status === 404 && /data policy|privacy/i.test(detail)) {
    return new FreeAIError('Your OpenRouter privacy settings block the free models. You can allow them at openrouter.ai/settings/privacy.');
  }
  if (status === 429 || status >= 500) return new FreeAIError('The free AI is busy right now. Please try again in a minute.');
  return new FreeAIError(`The free AI could not complete the request: ${detail}`);
}

interface Chunk {
  error?: { code?: number; message?: string };
  choices?: { finish_reason?: string | null; delta?: { content?: string | null } }[];
}

/** Yields the JSON of each server-sent event. Comments, which only keep the connection open, are left out. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<Chunk> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (data && data !== '[DONE]') yield JSON.parse(data) as Chunk;
    }
  }
}

/** Asks one model and reads its answer as it is written, so a silent one can be left early. */
async function ask(connection: AIConnection, model: FreeModel, mode: Mode, request: ChatRequest): Promise<string> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  request.signal.addEventListener('abort', stop);
  let timer = setTimeout(stop, START_MS[mode]);
  try {
    const response = await fetch(`${FREE_AI_URL}/chat/completions`, {
      method: 'POST',
      // Never follow a redirect: it could carry the resume to another host.
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${connection.apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: model.id,
        messages: toMessages(request),
        response_format: toResponseFormat(request.schema),
        reasoning: model.canSkipThinking ? { enabled: false } : { effort: 'low' },
        max_tokens: MAX_TOKENS,
        stream: true,
        ...(mode === 'private' && { provider: { data_collection: 'deny' } }),
      }),
    });
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => null) as Chunk | null;
      // This model has no company that promises not to keep the text. That won't change soon.
      if (response.status === 404) skip.set(`${mode} ${model.id}`, Date.now() + UNAVAILABLE_FOR_MS);
      throw toError(response.status, body?.error?.message ?? response.statusText);
    }
    // A failure can also arrive as a plain reply that claims success.
    if (!response.headers.get('content-type')?.includes('event-stream')) {
      const body = await response.json().catch(() => null) as Chunk | null;
      throw toError(Number(body?.error?.code) || 502, body?.error?.message ?? '');
    }
    let text = '';
    let finish: string | null | undefined;
    for await (const { error, choices } of readEvents(response.body)) {
      if (error) throw toError(Number(error.code) || 502, error.message ?? '');
      const choice = choices?.[0];
      finish = choice?.finish_reason ?? finish;
      if (!choice?.delta?.content) continue;
      text += choice.delta.content;
      clearTimeout(timer);
      timer = setTimeout(stop, PAUSE_MS);
    }
    if (finish === 'content_filter') throw new FreeAIError('The free AI declined this request.');
    if (!text || finish === 'length') throw new FreeAIError('The free AI returned an incomplete answer. Please try again.');
    return text;
  } catch (error) {
    request.signal.throwIfAborted();
    if (controller.signal.aborted) {
      skip.set(`${mode} ${model.id}`, Date.now() + SLOW_FOR_MS);
      throw new FreeAIError(TOO_SLOW);
    }
    if (error instanceof FreeAIError) throw error;
    throw new FreeAIError('Could not reach the free AI. Check your internet connection.');
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener('abort', stop);
  }
}

/**
 * Tries free models one after another, because any of them can be busy or silent.
 * Companies that promise not to keep or train on the text come first.
 */
export async function generateWithFreeAI(connection: AIConnection, request: ChatRequest): Promise<ChatTurn> {
  const models = await freeModels();
  const all = (['private', 'any'] as const).flatMap((mode) => models.map((model) => ({ mode, model })));
  const usable = all.filter(({ mode, model }) => (skip.get(`${mode} ${model.id}`) ?? 0) < Date.now());
  if (!usable.some(({ mode }) => mode === 'any')) {
    // Everything was slow at some point, so start afresh.
    skip.clear();
    usable.splice(0, usable.length, ...all);
  }
  const started = Date.now();
  let failure = new FreeAIError(TOO_SLOW);
  for (const { mode, model } of usable) {
    if (Date.now() - started > GIVE_UP_MS) break;
    try {
      return { role: 'assistant', text: await ask(connection, model, mode, request) };
    } catch (error) {
      if (!(error instanceof FreeAIError) || error.final) throw error;
      failure = error;
    }
  }
  throw failure;
}
