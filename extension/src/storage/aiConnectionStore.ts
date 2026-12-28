import type { AIConnection } from '@shared/ai/providers';
import type { AIConnectionStore } from '@shared/ai/types';
import { deviceKey } from './deviceKey';

const KEY = 'aiConnection';
const FREE_KEY = 'freeAIConnection';
/** OWASP's recommended minimum for PBKDF2 with SHA-256. */
const ITERATIONS = 600_000;

interface EncryptedConnection {
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

async function encrypt(connection: AIConnection, passphrase: string): Promise<EncryptedConnection> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(connection)),
  );
  return {
    iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)),
  };
}

async function decrypt(saved: EncryptedConnection, passphrase: string): Promise<AIConnection> {
  const key = await deriveKey(passphrase, fromBase64(saved.salt), saved.iterations);
  let data: ArrayBuffer;
  try {
    data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(saved.iv) }, key, fromBase64(saved.data));
  } catch {
    throw new Error('That passphrase is not correct.');
  }
  return JSON.parse(new TextDecoder().decode(data)) as AIConnection;
}

async function saveFree(connection: AIConnection) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, await deviceKey(), new TextEncoder().encode(JSON.stringify(connection)),
  );
  await chrome.storage.local.set({ [FREE_KEY]: { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) } });
}

async function loadFree(): Promise<AIConnection | null> {
  const saved = (await chrome.storage.local.get(FREE_KEY))[FREE_KEY] as { iv: string; data: string } | undefined;
  if (!saved) return null;
  try {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(saved.iv) }, await deviceKey(), fromBase64(saved.data));
    return JSON.parse(new TextDecoder().decode(data)) as AIConnection;
  } catch {
    await chrome.storage.local.remove(FREE_KEY);
    return null;
  }
}

/**
 * The usable key lives in storage.session, which Chrome keeps in memory and clears when it closes.
 * storage.local, which is on disk, only ever holds it encrypted with the user's passphrase.
 * The free AI's key is encrypted with this Chrome profile's own key instead, so the user signs in only once.
 */
export const aiConnectionStore: AIConnectionStore = {
  async load() {
    const session = await chrome.storage.session.get(KEY);
    if (session[KEY]) return { connection: session[KEY] as AIConnection, locked: false };
    const local = await chrome.storage.local.get(KEY);
    if (local[KEY]) return { connection: null, locked: true };
    return { connection: await loadFree(), locked: false };
  },
  async save(connection, passphrase) {
    if (connection.provider === 'free') {
      await saveFree(connection);
      return;
    }
    if (passphrase) await chrome.storage.local.set({ [KEY]: await encrypt(connection, passphrase) });
    else await chrome.storage.local.remove(KEY);
    await chrome.storage.session.set({ [KEY]: connection });
  },
  async unlock(passphrase) {
    const local = await chrome.storage.local.get(KEY);
    const connection = await decrypt(local[KEY] as EncryptedConnection, passphrase);
    await chrome.storage.session.set({ [KEY]: connection });
    return connection;
  },
  async clear() {
    const [session, local] = await Promise.all([chrome.storage.session.get(KEY), chrome.storage.local.get(KEY)]);
    if (!session[KEY] && !local[KEY]) await chrome.storage.local.remove(FREE_KEY);
    await Promise.all([chrome.storage.session.remove(KEY), chrome.storage.local.remove(KEY)]);
  },
};
