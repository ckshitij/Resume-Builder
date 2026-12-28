import type { ChatRequest, ChatTurn } from './generate';
import { type AIConnection, recipient } from './providers';

class ApiError extends Error {
  constructor(readonly status: number, readonly detail: string, message: string) {
    super(message);
  }
}

async function call(connection: AIConnection, path: string, init: RequestInit = {}): Promise<unknown> {
  const name = recipient(connection);
  let response: Response;
  try {
    response = await fetch(`${connection.baseUrl}${path}`, {
      ...init,
      // Never follow a redirect: it could carry the resume to another host.
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: {
        'Content-Type': 'application/json',
        ...(connection.apiKey && { Authorization: `Bearer ${connection.apiKey}` }),
      },
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new Error(connection.provider === 'custom'
      ? `Could not reach ${name}. Check the address, and that the service allows requests from browser apps.`
      : `Could not reach ${name}. Check your internet connection.`);
  }
  const body = await response.json().catch(() => null);
  // The answer can still be on its way when the request is stopped.
  init.signal?.throwIfAborted();
  if (response.ok) return body;

  // Google wraps its error object in an array.
  const { error } = (Array.isArray(body) ? body[0] : body) ?? {};
  const detail = String(error?.message ?? error ?? response.statusText);
  if (response.status === 401) {
    throw new ApiError(401, detail, `${name} rejected this API key. Check it and connect again.`);
  }
  throw new ApiError(response.status, detail, `${name} could not complete the request: ${detail}`);
}

interface ListedModel { id: string; supported_parameters?: string[] }

/** Models that don't write text are left out; the user can still type any name. */
const NOT_CHAT = /embed|whisper|tts|audio|realtime|transcri|image|dall-e|moderation|sora|veo|imagen|lyria|babbage|davinci|aqa/i;

/** Checks the key and lists the models it can use. Empty when the service has no list. */
export async function listModels(connection: AIConnection): Promise<string[]> {
  // OpenRouter's model list is public, so it says nothing about the key.
  if (connection.provider === 'openrouter') await call(connection, '/key');
  let body: unknown;
  try {
    body = await call(connection, '/models');
  } catch (error) {
    if (connection.provider === 'custom' && error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
  return ((body as { data?: ListedModel[] } | null)?.data ?? [])
    .filter((m) => !NOT_CHAT.test(m.id))
    .filter((m) => !m.supported_parameters || m.supported_parameters.includes('structured_outputs'))
    .map((m) => m.id)
    .sort();
}

interface Completion {
  choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
}

export function toMessages({ system, turns, schema }: Pick<ChatRequest, 'system' | 'turns' | 'schema'>) {
  return [
    // Repeated in the prompt for services that ignore or lack response_format.
    { role: 'system', content: `${system}\n\nRespond with only a JSON object that matches this JSON Schema:\n${JSON.stringify(schema)}` },
    ...turns.map(({ role, text }) => ({ role, content: text })),
  ];
}

export const toResponseFormat = (schema: ChatRequest['schema']) =>
  ({ type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } });

export async function generateWithOpenAICompatible(
  connection: AIConnection,
  { system, turns, schema, signal }: ChatRequest,
): Promise<ChatTurn> {
  const body = {
    model: connection.model,
    messages: toMessages({ system, turns, schema }),
  };
  const send = (extra: object) =>
    call(connection, '/chat/completions', { method: 'POST', body: JSON.stringify({ ...body, ...extra }), signal });

  let completion: Completion;
  try {
    completion = await send({ response_format: toResponseFormat(schema) }) as Completion;
  } catch (error) {
    const unsupported = error instanceof ApiError && [400, 422].includes(error.status)
      && /response_format|json_schema|schema|structured/i.test(error.detail);
    if (!unsupported) throw error;
    completion = await send({}) as Completion;
  }

  const choice = completion?.choices?.[0];
  if (choice?.message?.refusal || choice?.finish_reason === 'content_filter') {
    throw new Error(`${recipient(connection)} declined this request.`);
  }
  if (!choice?.message?.content || choice.finish_reason === 'length') {
    throw new Error('The model returned an incomplete answer. Please try again, or choose another model.');
  }
  return { role: 'assistant', text: choice.message.content };
}
