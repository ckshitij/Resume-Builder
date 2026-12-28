import { useEffect, useState } from 'react';
import { type FreeUsage, freeUsage } from '../ai/freeAI';
import type { AIConnection } from '../ai/providers';

interface Props {
  connection: AIConnection;
  /** Changes after each answer, to count again. */
  refreshKey: number;
  onUseOwnKey: () => void;
  onSignOut: () => void;
}

export function FreeAIStatus({ connection, refreshKey, onUseOwnKey, onSignOut }: Props) {
  const [usage, setUsage] = useState<FreeUsage | null>(null);

  useEffect(() => {
    let current = true;
    void freeUsage(connection).then((result) => { if (current) setUsage(result); });
    return () => { current = false; };
  }, [connection, refreshKey]);

  return (
    <>
      <p className="panel-hint">
        <strong>Free AI is on.</strong>
        {usage && ` ${usage.remaining} of ${usage.limit} free requests left today.`}
      </p>
      <button type="button" className="btn-text" onClick={onUseOwnKey}>Use my own AI key</button>
      <button type="button" className="btn-text" onClick={onSignOut}>Sign out of free AI</button>
    </>
  );
}
