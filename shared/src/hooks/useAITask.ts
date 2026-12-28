import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs one cancellable request at a time and tracks its progress and error. */
export function useAITask() {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async <T,>(
    task: (signal: AbortSignal) => Promise<T>,
    onDone: (result: T) => void,
  ) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setRunning(true);
    setError(null);
    try {
      const result = await task(current.signal);
      if (!current.signal.aborted) onDone(result);
    } catch (e) {
      if (!current.signal.aborted) setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      if (controller.current === current) setRunning(false);
    }
  }, []);

  const cancel = useCallback(() => controller.current?.abort(), []);

  return { running, error, run, cancel };
}
