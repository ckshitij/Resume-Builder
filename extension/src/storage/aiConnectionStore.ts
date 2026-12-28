import type { AIConnection } from '@shared/ai/providers';
import type { AIConnectionStore } from '@shared/ai/types';

const KEY = 'aiConnection';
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

/**
 * The usable key lives in storage.session, which Chrome keeps in memory and clears when it closes.
 * storage.local, which is on disk, only ever holds it encrypted with the user's passphrase.
 */
export const aiConnectionStore: AIConnectionStore = {
  async load() {
    const session = await chrome.storage.session.get(KEY);
    if (session[KEY]) return { connection: session[KEY] as AIConnection, locked: false };
    const local = await chrome.storage.local.get(KEY);
    return { connection: null, locked: Boolean(local[KEY]) };
  },
  async save(connection, passphrase) {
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
    await Promise.all([chrome.storage.session.remove(KEY), chrome.storage.local.remove(KEY)]);
  },
};
