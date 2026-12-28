import { useState } from 'react';

interface Props {
  onUnlock: (passphrase: string) => Promise<void>;
  onForget: () => Promise<void>;
}

export function AIUnlock({ onUnlock, onForget }: Props) {
  const [passphrase, setPassphrase] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setError(null);
    try {
      await onUnlock(passphrase);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock');
      setChecking(false);
    }
  };

  return (
    <form className="ai-block" onSubmit={submit}>
      <h3>Unlock the AI assistant</h3>
      <p className="panel-hint">Your API key is saved here in encrypted form. Enter your passphrase to use it until Chrome closes.</p>
      <label className="ai-field">
        Passphrase
        <input type="password" autoComplete="off" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
      </label>
      {error && <p className="ai-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary btn-sm" disabled={!passphrase || checking}>
        {checking ? 'Unlocking…' : 'Unlock'}
      </button>{' '}
      <button type="button" className="btn-text" onClick={() => void onForget()}>Forgot it? Remove the saved key</button>
    </form>
  );
}
