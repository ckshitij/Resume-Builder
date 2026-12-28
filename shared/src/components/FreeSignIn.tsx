import { useState } from 'react';
import type { AIConnection } from '../ai/providers';

interface Props {
  /** Opens the sign-in page and resolves once the user has approved. */
  onSignIn: () => Promise<AIConnection>;
  onConnect: (connection: AIConnection, passphrase: null) => Promise<void>;
}

/** The button, steps and notice for turning on the free AI. */
export function FreeSignIn({ onSignIn, onConnect }: Props) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await onConnect(await onSignIn(), null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <>
      <ol className="free-ai-steps">
        <li>Click <strong>Turn on free AI</strong>. OpenRouter opens in a new window.</li>
        <li>Sign in, or create a free account. No card is needed.</li>
        <li>Approve access. The window closes and the AI is ready.</li>
      </ol>
      <button type="button" className="btn btn-accent" disabled={signingIn} onClick={() => void signIn()}>
        {signingIn ? 'Waiting for sign-in…' : 'Turn on free AI'}
      </button>
      {error && <p className="ai-error" role="alert">{error}</p>}
      <p className="panel-hint">
        You do this once. The account includes a number of free requests each day. When you ask the AI something, your resume goes to
        OpenRouter and the company running the free model, without your name, email, phone or links from Contact. Some of these companies
        may keep it or use it for training. For more privacy, use your own key.
      </p>
    </>
  );
}
