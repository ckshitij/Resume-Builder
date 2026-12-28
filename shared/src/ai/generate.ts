import { generateWithClaude } from './claude';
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

/** Asks the connected model for JSON, and checks it before returning it. */
export async function generateJson<T>(
  connection: AIConnection,
  request: ChatRequest,
): Promise<{ value: T; turn: ChatTurn }> {
  const turn = connection.provider === 'anthropic'
    ? await generateWithClaude(connection, request)
    : await generateWithOpenAICompatible(connection, request);

  let value: unknown;
  try {
    value = JSON.parse(turn.text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    value = undefined;
  }
  if (!matchesSchema(value, request.schema)) {
    throw new Error('The model returned an answer this app could not use. Please try again, or choose another model.');
  }
  return { value: value as T, turn };
}
