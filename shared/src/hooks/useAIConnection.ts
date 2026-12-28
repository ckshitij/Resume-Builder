import { useCallback, useEffect, useState } from 'react';
import type { AIConnection } from '../ai/providers';
import type { AIConnectionStore } from '../ai/types';

export function useAIConnection(store?: AIConnectionStore) {
  const [connection, setConnection] = useState<AIConnection | null>(null);
  /** True when an encrypted key is saved and needs the passphrase. */
  const [locked, setLocked] = useState(false);

  /** False until the saved connection has been looked up. */
  const [ready, setReady] = useState(false);

  useEffect(() => {
    store?.load().then((state) => {
      setConnection(state.connection);
      setLocked(state.locked);
    }).catch(() => undefined).finally(() => setReady(true));
  }, [store]);

  const connect = useCallback(async (next: AIConnection, passphrase: string | null) => {
    await store?.save(next, passphrase);
    setConnection(next);
    setLocked(false);
  }, [store]);

  const unlock = useCallback(async (passphrase: string) => {
    if (!store) return;
    setConnection(await store.unlock(passphrase));
    setLocked(false);
  }, [store]);

  const disconnect = useCallback(async () => {
    await store?.clear();
    const state = await store?.load();
    setConnection(state?.connection ?? null);
    setLocked(state?.locked ?? false);
  }, [store]);

  return { connection, locked, ready, connect, unlock, disconnect };
}
