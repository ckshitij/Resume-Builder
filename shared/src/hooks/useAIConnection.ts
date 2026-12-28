import { useCallback, useEffect, useState } from 'react';
import type { AIConnection } from '../ai/providers';
import type { AIConnectionStore } from '../ai/types';

export function useAIConnection(store?: AIConnectionStore) {
  const [connection, setConnection] = useState<AIConnection | null>(null);
  /** True when an encrypted key is saved and needs the passphrase. */
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    store?.load().then((state) => {
      setConnection(state.connection);
      setLocked(state.locked);
    }).catch(() => undefined);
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
    setConnection(null);
    setLocked(false);
  }, [store]);

  return { connection, locked, connect, unlock, disconnect };
}
