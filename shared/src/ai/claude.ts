import type Anthropic from '@anthropic-ai/sdk';
import type { ChatRequest, ChatTurn } from './generate';
import type { AIConnection } from './providers';

async function createClient(apiKey: string): Promise<Anthropic> {
  // Loaded on first use so the editor starts without it.
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // Safe here only because the key belongs to the person using this browser.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, fetchOptions: { redirect: 'error', credentials: 'omit' } });
}

/** Turns SDK failures into messages a resume author can act on. */
async function describeError(error: unknown): Promise<Error> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  if (error instanceof Anthropic.APIUserAbortError) return new DOMException('Cancelled', 'AbortError');
  if (error instanceof Anthropic.AuthenticationError) {
    return new Error('Claude rejected this API key. Check it and connect again.');
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new Error('This API key is not allowed to do that. Check its permissions in the Claude Console.');
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new Error('Claude is rate limiting this key. Wait a minute and try again.');
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new Error('Could not reach Claude. Check your internet connection.');
  }
  if (error instanceof Anthropic.APIError) {
    const detail = (error.error as { error?: { message?: string } } | undefined)?.error?.message;
    return new Error(`Claude could not complete the request: ${detail ?? error.message}`);
  }
  return error instanceof Error ? error : new Error('The AI request failed');
}

/** Checks a key without spending tokens. */
export async function verifyClaudeKey(apiKey: string): Promise<void> {
  try {
    const client = await createClient(apiKey);
    await client.models.list({ limit: 1 });
  } catch (error) {
    throw await describeError(error);
  }
}

type ContentBlock = Anthropic.Beta.BetaContentBlockParam;

function toMessage({ role, text, pdfBase64, claudeContent }: ChatTurn): Anthropic.Beta.BetaMessageParam {
  if (claudeContent) return { role, content: claudeContent as ContentBlock[] };
  if (!pdfBase64) return { role, content: text };
  return {
    role,
    content: [
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } },
      { type: 'text', text },
    ],
  };
}

export async function generateWithClaude(
  { apiKey, model }: AIConnection,
  { system, turns, schema, signal }: ChatRequest,
): Promise<ChatTurn> {
  let message: Anthropic.Beta.BetaMessage;
  try {
    const client = await createClient(apiKey);
    message = await client.beta.messages.stream({
      model,
      max_tokens: 64000,
      system,
      messages: turns.map(toMessage),
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      // If a safety classifier wrongly declines, another model answers in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    }, { signal }).finalMessage();
  } catch (error) {
    throw await describeError(error);
  }

  if (message.stop_reason === 'refusal') throw new Error('Claude declined this request.');
  if (message.stop_reason !== 'end_turn') {
    throw new Error('Claude returned an incomplete answer. Please try again.');
  }
  let text = '';
  for (const block of message.content) if (block.type === 'text') text = block.text;
  return { role: 'assistant', text, claudeContent: message.content };
}
