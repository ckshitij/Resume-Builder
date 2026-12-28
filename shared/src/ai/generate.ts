import { generateWithClaude } from './claude';
import { generateWithFreeAI } from './freeChat';
import { generateWithOpenAICompatible } from './openaiCompatible';
import type { AIConnection } from './providers';

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  /** Claude only: a PDF sent with this turn. */
  pdfBase64?: string;
  /** Claude only: the reply exactly as received, which must be sent back unchanged. */
  claudeContent?: unknown;
}

export interface ChatRequest {
  system: string;
  turns: ChatTurn[];
  schema: Record<string, unknown>;
  signal: AbortSignal;
}

interface SchemaNode {
  type?: string;
  enum?: unknown[];
  anyOf?: SchemaNode[];
  items?: SchemaNode;
  properties?: Record<string, SchemaNode>;
}

/** Checks the subset of JSON Schema used in schemas.ts. Not every service enforces it. */
export function matchesSchema(value: unknown, schema: SchemaNode): boolean {
  if (schema.anyOf) return schema.anyOf.some((option) => matchesSchema(value, option));
  if (schema.enum && !schema.enum.includes(value)) return false;
  switch (schema.type) {
    case 'null': return value === null;
    case 'array': return Array.isArray(value) && value.every((item) => matchesSchema(item, schema.items ?? {}));
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value)
        && Object.entries(schema.properties ?? {})
          .every(([key, node]) => matchesSchema((value as Record<string, unknown>)[key], node));
    case undefined: return true;
    default: return typeof value === schema.type;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return undefined;
  }
}

function generate(connection: AIConnection, request: ChatRequest): Promise<ChatTurn> {
  switch (connection.provider) {
    case 'anthropic': return generateWithClaude(connection, request);
    case 'free': return generateWithFreeAI(connection, request);
    default: return generateWithOpenAICompatible(connection, request);
  }
}

/** Asks the connected model for JSON, and checks it before returning it. */
export async function generateJson<T>(
  connection: AIConnection,
  request: ChatRequest,
): Promise<{ value: T; turn: ChatTurn }> {
  // Free models vary, so an unusable answer gets one more try, often from another model.
  for (let attempt = connection.provider === 'free' ? 2 : 1; ; attempt--) {
    const turn = await generate(connection, request);
    const value = parseJson(turn.text);
    if (matchesSchema(value, request.schema)) return { value: value as T, turn };
    if (attempt <= 1) {
      throw new Error(connection.provider === 'free'
        ? 'The free AI returned an answer this app could not use. Please try again.'
        : 'The model returned an answer this app could not use. Please try again, or choose another model.');
    }
  }
}
