/** 'free' is OpenRouter's free models, through the user's own free account. */
export type ProviderId = 'free' | 'anthropic' | 'openai' | 'gemini' | 'openrouter' | 'custom';

/** Added wherever the app says what is about to be sent. Empty for the user's own key. */
export const freeAIWarning = (connection: AIConnection) => (connection.provider === 'free'
  ? ' The company running the free model may keep it or use it for training.' : '');

/** The AI service the user connected, with a key of their own. */
export interface AIConnection {
  provider: ProviderId;
  apiKey: string;
  model: string;
  /** Root of the OpenAI-compatible API. Unused for Claude. */
  baseUrl: string;
}

interface Provider {
  label: string;
  /** Who receives the data, as named to the user. */
  company: string;
  baseUrl: string;
  keyUrl: string;
}

export const CLAUDE_MODEL = 'claude-opus-5-6';

export const PROVIDERS: Record<ProviderId, Provider> = {
  free: { label: 'Free AI', company: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', keyUrl: '' },
  anthropic: {
    label: 'Claude (Anthropic)', company: 'Anthropic', baseUrl: '',
    keyUrl: 'https://platform.claude.com/settings/keys',
  },
  openai: {
    label: 'OpenAI', company: 'OpenAI', baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
  },
  gemini: {
    label: 'Google Gemini', company: 'Google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  openrouter: {
    label: 'OpenRouter (many models)', company: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/settings/keys',
  },
  custom: { label: 'Other (OpenAI-compatible)', company: '', baseUrl: '', keyUrl: '' },
};

/** Names who the user's data goes to. */
export function recipient(connection: AIConnection): string {
  return PROVIDERS[connection.provider].company || new URL(connection.baseUrl).host;
}

/** Checks a custom address; plain http is allowed only for this computer. */
export function normalizeBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Enter the full API address, such as https://api.example.com/v1');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('The API address must start with https://');
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}
